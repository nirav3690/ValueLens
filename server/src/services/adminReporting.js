const mongoose = require('mongoose');
const User = require('../models/User');
const UserCard = require('../models/UserCard');
const Transaction = require('../models/Transaction');
const BenefitClaim = require('../models/BenefitClaim');
const RewardWallet = require('../models/RewardWallet');
const Card = require('../models/Card');
const store = require('../models/inMemoryStore');
const { getDbStatus } = require('../config/db');

function publicUser(user) {
  return {
    id: String(user._id), name: user.name, email: user.email,
    role: user.role || 'user', preferredCurrency: user.preferredCurrency || 'USD', createdAt: user.createdAt,
  };
}

async function overview() {
  if (!getDbStatus().isConnected) {
    return {
      users: store.users.length,
      administrators: store.users.filter(user => user.role === 'admin').length,
      activeCards: store.userCards.filter(card => card.status !== 'cancelled').length,
      transactions: store.transactions.length,
      demoClaims: [...store.rewardWallets.values()].reduce((sum, wallet) => sum + wallet.receipts.length, 0),
      catalogCards: store.cards.filter(card => !card.archived).length,
      recentUsers: store.users.toSorted((a, b) => new Date(b.createdAt) - new Date(a.createdAt)).slice(0, 5).map(publicUser),
    };
  }
  const [users, administrators, activeCards, transactions, rewards, catalogCards, recentUsers] = await Promise.all([
    User.countDocuments(), User.countDocuments({ role: 'admin' }),
    UserCard.countDocuments({ status: { $ne: 'cancelled' } }), Transaction.countDocuments(),
    RewardWallet.aggregate([{ $group: { _id: null, total: { $sum: { $size: { $ifNull: ['$receipts', []] } } } } }]),
    Card.countDocuments({ archived: { $ne: true } }),
    User.find().select('name email role preferredCurrency createdAt').sort({ createdAt: -1, _id: -1 }).limit(5).lean(),
  ]);
  return { users, administrators, activeCards, transactions, demoClaims: rewards[0]?.total || 0,
    catalogCards, recentUsers: recentUsers.map(publicUser) };
}

async function directory({ search, page, limit }) {
  if (!getDbStatus().isConnected) {
    const matching = store.users.filter(user => (user.name + ' ' + user.email).toLowerCase().includes(search.toLowerCase()))
      .toSorted((a, b) => new Date(b.createdAt) - new Date(a.createdAt) || String(b._id).localeCompare(String(a._id)));
    const users = matching.slice((page - 1) * limit, page * limit).map(user => ({
      ...publicUser(user),
      activeCards: store.userCards.filter(card => String(card.userId) === String(user._id) && card.status !== 'cancelled').length,
      transactions: store.getUserTransactions(user._id).length,
      demoClaims: store.rewardWallets.get(String(user._id))?.receipts.length || 0,
    }));
    return { users, total: matching.length, page, limit };
  }
  const escaped = search.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const filter = search ? { $or: [{ name: { $regex: escaped, $options: 'i' } }, { email: { $regex: escaped, $options: 'i' } }] } : {};
  const [users, total] = await Promise.all([
    User.find(filter).select('name email role preferredCurrency createdAt').sort({ createdAt: -1, _id: -1 })
      .skip((page - 1) * limit).limit(limit).lean(),
    User.countDocuments(filter),
  ]);
  const ids = users.map(user => user._id);
  const [cards, transactions, rewards] = await Promise.all([
    UserCard.aggregate([{ $match: { userId: { $in: ids }, status: { $ne: 'cancelled' } } }, { $group: { _id: '$userId', total: { $sum: 1 } } }]),
    Transaction.aggregate([{ $match: { userId: { $in: ids } } }, { $group: { _id: '$userId', total: { $sum: 1 } } }]),
    RewardWallet.find({ userId: { $in: ids } }).select('userId receipts').lean(),
  ]);
  const cardCounts = new Map(cards.map(row => [String(row._id), row.total]));
  const transactionCounts = new Map(transactions.map(row => [String(row._id), row.total]));
  const rewardCounts = new Map(rewards.map(row => [String(row.userId), row.receipts.length]));
  return { users: users.map(user => ({ ...publicUser(user), activeCards: cardCounts.get(String(user._id)) || 0,
    transactions: transactionCounts.get(String(user._id)) || 0, demoClaims: rewardCounts.get(String(user._id)) || 0 })), total, page, limit };
}

async function userDetails(id) {
  const connected = getDbStatus().isConnected;
  if (connected && !mongoose.isObjectIdOrHexString(id)) return null;
  const user = connected ? await User.findById(id).select('name email role preferredCurrency createdAt').lean() : store.findUserById(id);
  if (!user) return null;
  let cards, transactions, rewardWallet, benefitRecords;
  if (connected) {
    [cards, transactions, rewardWallet, benefitRecords] = await Promise.all([
      UserCard.find({ userId: id }).populate('cardId', 'name issuer').lean(),
      Transaction.find({ userId: id }).select('merchant date amount currency benefitCreditApplied mappedBenefitId')
        .sort({ date: -1, _id: -1 }).limit(10).lean(),
      RewardWallet.findOne({ userId: id }).select('receipts').lean(),
      BenefitClaim.countDocuments({ userId: id }),
    ]);
  } else {
    cards = store.userCards.filter(card => String(card.userId) === id).map(card => ({ ...card, cardId: store.findCardById(card.cardId) }));
    transactions = store.getUserTransactions(id).toSorted((a, b) => new Date(b.date) - new Date(a.date)).slice(0, 10);
    rewardWallet = store.rewardWallets.get(id);
    benefitRecords = store.getClaimsForUser(id).length;
  }
  return {
    user: publicUser(user), benefitRecords,
    cards: cards.map(card => ({ id: String(card._id), name: card.customNickname || card.cardId?.name || 'Card unavailable',
      issuer: card.cardId?.issuer, status: card.status, enrolledDate: card.enrolledDate })),
    recentTransactions: transactions.map(transaction => ({ id: String(transaction._id), merchant: transaction.merchant,
      date: transaction.date, amount: transaction.amount, currency: transaction.currency,
      matched: Boolean(transaction.mappedBenefitId) })),
    recentDemoClaims: (rewardWallet?.receipts || []).slice(-10).reverse().map(receipt => ({
      id: receipt.id, title: receipt.title, points: receipt.points, claimedAt: receipt.claimedAt, status: receipt.status || 'claimed',
    })),
  };
}

module.exports = { overview, directory, userDetails };
