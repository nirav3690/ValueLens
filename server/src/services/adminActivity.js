const mongoose = require('mongoose');
const Transaction = require('../models/Transaction');
const RewardWallet = require('../models/RewardWallet');
const store = require('../models/inMemoryStore');
const { getDbStatus } = require('../config/db');

function identity(user) {
  return { id: String(user?._id || ''), name: user?.name || 'Deleted account', email: user?.email || '' };
}

async function activity(kind, { search, userId, page, limit }) {
  const claims = kind === 'claims';
  if (!getDbStatus().isConnected) {
    const records = claims ? [...store.rewardWallets.entries()].flatMap(([id, wallet]) =>
      wallet.receipts.map(receipt => ({ ...receipt, userId: id }))) : store.transactions;
    const rows = records.filter(row => !userId || String(row.userId) === userId).map(row => ({
      id: String(row.id || row._id), user: identity(store.findUserById(row.userId)),
      date: claims ? row.claimedAt : row.date,
      title: claims ? row.title : row.merchant, amount: claims ? row.value : row.amount,
      currency: row.currency, points: row.points, status: claims ? row.status || 'claimed' : row.status || 'settled',
    })).filter(row => (row.title + ' ' + row.user.name + ' ' + row.user.email).toLowerCase().includes(search.toLowerCase()))
      .toSorted((a, b) => new Date(b.date) - new Date(a.date) || b.id.localeCompare(a.id));
    return { data: rows.slice((page - 1) * limit, page * limit), total: rows.length, page, limit };
  }
  if (userId && !mongoose.isObjectIdOrHexString(userId)) return { data: [], total: 0, page, limit };
  const pipeline = [];
  if (userId) pipeline.push({ $match: { userId: new mongoose.Types.ObjectId(userId) } });
  if (claims) pipeline.push({ $unwind: '$receipts' });
  pipeline.push(
    { $lookup: { from: 'users', localField: 'userId', foreignField: '_id', as: 'account' } },
    { $unwind: { path: '$account', preserveNullAndEmptyArrays: true } },
    { $project: {
      _id: 0, id: claims ? '$receipts.id' : { $toString: '$_id' },
      user: { id: { $toString: '$userId' }, name: { $ifNull: ['$account.name', 'Deleted account'] }, email: { $ifNull: ['$account.email', ''] } },
      date: claims ? '$receipts.claimedAt' : '$date', title: claims ? '$receipts.title' : '$merchant',
      amount: claims ? '$receipts.value' : '$amount', currency: claims ? '$receipts.currency' : '$currency',
      points: claims ? '$receipts.points' : { $literal: null },
      status: { $ifNull: [claims ? '$receipts.status' : '$status', claims ? 'claimed' : 'settled'] },
    } },
  );
  if (search) {
    const escaped = search.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    pipeline.push({ $match: { $or: ['title', 'user.name', 'user.email'].map(field => ({ [field]: { $regex: escaped, $options: 'i' } })) } });
  }
  pipeline.push({ $facet: {
    data: [{ $sort: { date: -1, id: -1 } }, { $skip: (page - 1) * limit }, { $limit: limit }],
    count: [{ $count: 'total' }],
  } });
  const [result] = await (claims ? RewardWallet : Transaction).aggregate(pipeline);
  return { data: result.data, total: result.count[0]?.total || 0, page, limit };
}

async function reverseClaim(userId, id) {
  const connected = getDbStatus().isConnected;
  if (connected && !mongoose.isObjectIdOrHexString(userId)) return null;
  const wallet = connected ? await RewardWallet.findOne({ userId }).lean() : store.rewardWallets.get(userId);
  const receipt = wallet?.receipts.find(row => row.id === id);
  if (!receipt) return null;
  if (receipt.status === 'reversed') return { id, status: 'reversed' };
  if (connected) {
    const updated = await RewardWallet.findOneAndUpdate({
      userId, spentPoints: { $gte: receipt.points },
      receipts: { $elemMatch: { id, status: { $ne: 'reversed' } } },
    }, { $inc: { spentPoints: -receipt.points }, $set: { 'receipts.$.status': 'reversed', 'receipts.$.reversedAt': new Date() } }, { new: true }).lean();
    if (!updated) {
      const current = await RewardWallet.findOne({ userId, receipts: { $elemMatch: { id, status: 'reversed' } } }).lean();
      if (!current) throw Object.assign(new Error('The claim balance could not be updated.'), { statusCode: 409 });
    }
  } else {
    if (wallet.spentPoints < receipt.points) throw Object.assign(new Error('The claim balance could not be updated.'), { statusCode: 409 });
    wallet.spentPoints -= receipt.points;
    receipt.status = 'reversed';
    receipt.reversedAt = new Date();
  }
  return { id, status: 'reversed' };
}

module.exports = { activity, reverseClaim };
