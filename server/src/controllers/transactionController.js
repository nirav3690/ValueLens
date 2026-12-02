const { randomUUID } = require('node:crypto');
const Transaction = require('../models/Transaction');
const UserCard = require('../models/UserCard');
const inMemoryStore = require('../models/inMemoryStore');
const currencyService = require('../services/currencyService');
const mappingEngine = require('../services/mappingEngine');
const { getDbStatus } = require('../config/db');

function isValidTransactionInput(input) {
  if (!input || typeof input.merchant !== 'string' || !input.merchant.trim()) return false;
  const { amount, currency, date, transactionId } = input;
  const numericAmount = typeof amount === 'number' || (typeof amount === 'string' && amount.trim());
  return Boolean(numericAmount && Number.isFinite(Number(amount))) &&
    (currency == null || (typeof currency === 'string' && /^[a-z]{3}$/i.test(currency))) &&
    (date == null || ((typeof date === 'string' || typeof date === 'number') && Number.isFinite(new Date(date).getTime()))) &&
    (transactionId == null || (typeof transactionId === 'string' && Boolean(transactionId.trim())));
}

// @desc    Add a single transaction and map benefits
// @route   POST /api/transactions
// @access  Private
const addTransaction = async (req, res, next) => {
  try {
    const { userCardId, merchant, mcc, category, amount, currency, date, transactionId } = req.body;
    const { isConnected } = getDbStatus();

    if (!userCardId || !isValidTransactionInput(req.body)) {
      return res.status(400).json({
        success: false,
        message: 'Please provide userCardId, a merchant, a finite amount, and valid optional transaction fields.',
      });
    }

    const txCurrency = (currency || 'USD').toUpperCase();
    const amountUSD = await currencyService.convertToUSD(amount, txCurrency);

    // Fetch the user card and its benefits to run mapping engine
    let userCard;
    if (isConnected) {
      userCard = await UserCard.findOne({ _id: userCardId, userId: req.user._id, status: { $ne: 'cancelled' } }).populate('cardId');
    } else {
      const uc = inMemoryStore.findUserCardById(userCardId);
      if (uc && uc.status !== 'cancelled' && uc.userId.toString() === req.user._id.toString()) {
        const cardObj = inMemoryStore.findCardById(uc.cardId);
        userCard = { ...uc, cardId: cardObj || uc.cardId };
      }
    }

    if (!userCard?.cardId?.benefits) {
      return res.status(404).json({ success: false, message: 'Enrolled card not found for this user.' });
    }

    const availableBenefits = userCard.cardId?.benefits || [];
    const txObj = {
      merchant,
      mcc: mcc || '0000',
      category: category || 'general',
      amount,
      currency: txCurrency,
      amountUSD,
      date: date == null ? new Date() : new Date(date),
    };

    // Run Mapping Engine
    const mappingResult = mappingEngine.evaluateTransaction(txObj, availableBenefits, {});

    const resolvedTransactionId = transactionId?.trim() || randomUUID();
    const newTxData = {
      userId: req.user._id,
      userCardId,
      transactionId: resolvedTransactionId,
      date: txObj.date,
      merchant,
      mcc: txObj.mcc,
      category: mappingResult.category || txObj.category,
      amount,
      currency: txCurrency,
      amountUSD,
      mappedBenefitId: mappingResult.matchedBenefit ? mappingResult.matchedBenefit.benefitId : null,
      benefitCreditApplied: mappingResult.benefitCreditApplied || 0,
      isProtectionEligible: mappingResult.isProtectionEligible || false,
      protectionExpiryDate: mappingResult.isProtectionEligible 
        ? new Date(Date.now() + 90 * 24 * 60 * 60 * 1000)
        : null,
      status: 'settled',
    };

    let savedTx;
    if (isConnected) {
      savedTx = await Transaction.create(newTxData);
    } else {
      const duplicate = inMemoryStore.getUserTransactions(req.user._id).some(
        t => String(t.userCardId) === String(userCardId) && t.transactionId === resolvedTransactionId
      );
      if (duplicate) {
        return res.status(400).json({ success: false, message: 'Duplicate transaction ID for an enrolled card.' });
      }
      savedTx = inMemoryStore.addTransaction(newTxData);
    }

    res.status(201).json({
      success: true,
      message: 'Transaction recorded and mapped against card benefits.',
      transaction: savedTx,
      mappingAnalysis: mappingResult,
    });
  } catch (err) {
    next(err);
  }
};

// @desc    Get user's transactions
// @route   GET /api/transactions
// @access  Private
const getUserTransactions = async (req, res, next) => {
  try {
    const { isConnected } = getDbStatus();
    let transactions;

    if (isConnected) {
      transactions = await Transaction.find({ userId: req.user._id })
        .populate({ path: 'userCardId', populate: { path: 'cardId' } })
        .sort({ date: -1 });
    } else {
      transactions = inMemoryStore.getUserTransactions(req.user._id);
    }

    res.status(200).json({
      success: true,
      count: transactions.length,
      data: transactions,
    });
  } catch (err) {
    next(err);
  }
};

// @desc    Batch import transactions (statement upload / bulk sync)
// @route   POST /api/transactions/batch
// @access  Private
const batchImportTransactions = async (req, res, next) => {
  try {
    const { transactions: rawList } = req.body;
    const { isConnected } = getDbStatus();

    if (!Array.isArray(rawList) || rawList.length === 0 || !rawList.every(isValidTransactionInput)) {
      return res.status(400).json({ success: false, message: 'Please provide a non-empty array of valid transactions.' });
    }

    // Get user cards
    let userCards;
    if (isConnected) {
      userCards = await UserCard.find({ userId: req.user._id, status: { $ne: 'cancelled' } }).populate('cardId');
    } else {
      userCards = inMemoryStore.getUserCards(req.user._id);
    }

    if (userCards.length === 0) {
      return res.status(400).json({ success: false, message: 'Please enroll at least one card first.' });
    }

    const defaultCardId = userCards[0]._id;
    const items = [];
    const cardsById = new Map(userCards.map(card => [String(card._id), card]));

    for (const raw of rawList) {
      const cardId = raw.userCardId ?? defaultCardId;
      const targetCard = cardsById.get(String(cardId));
      if (!targetCard?.cardId?.benefits) {
        return res.status(404).json({ success: false, message: 'Enrolled card not found for this user.' });
      }
      const currency = (raw.currency || 'USD').toUpperCase();
      const amountUSD = await currencyService.convertToUSD(raw.amount, currency);

      const benefits = targetCard.cardId?.benefits || [];
      const txObj = {
        merchant: raw.merchant,
        mcc: raw.mcc || '0000',
        category: raw.category || 'general',
        amount: raw.amount,
        currency,
        amountUSD,
        date: raw.date == null ? new Date() : new Date(raw.date),
      };

      const mappingResult = mappingEngine.evaluateTransaction(txObj, benefits, {});

      const item = {
        userId: req.user._id,
        userCardId: targetCard._id,
        transactionId: raw.transactionId?.trim() || randomUUID(),
        date: txObj.date,
        merchant: raw.merchant,
        mcc: txObj.mcc,
        category: mappingResult.category || txObj.category,
        amount: raw.amount,
        currency,
        amountUSD,
        mappedBenefitId: mappingResult.matchedBenefit ? mappingResult.matchedBenefit.benefitId : null,
        benefitCreditApplied: mappingResult.benefitCreditApplied || 0,
        isProtectionEligible: mappingResult.isProtectionEligible || false,
        protectionExpiryDate: mappingResult.isProtectionEligible 
          ? new Date(Date.now() + 90 * 24 * 60 * 60 * 1000)
          : null,
        status: 'settled',
      };

      items.push(item);
    }

    let processed;
    if (isConnected) {
      await Transaction.init();
      try {
        processed = await Transaction.db.transaction(session => Transaction.insertMany(items, { session }));
      } catch (txErr) {
        // Standalone mongod without a replica set does not support multi-document transactions
        if (txErr.code === 20 || /replica set|Transaction numbers are only allowed/i.test(txErr.message)) {
          processed = await Transaction.insertMany(items, { ordered: true });
        } else {
          throw txErr;
        }
      }
    } else {
      const key = item => JSON.stringify([item.userCardId, item.transactionId]);
      const existing = new Set(inMemoryStore.getUserTransactions(req.user._id).map(key));
      const keys = items.map(key);
      if (new Set(keys).size !== keys.length || keys.some(id => existing.has(id))) {
        return res.status(400).json({ success: false, message: 'Duplicate transaction ID for an enrolled card.' });
      }
      processed = items.map(item => inMemoryStore.addTransaction(item));
    }

    res.status(201).json({
      success: true,
      message: `Successfully imported and mapped ${processed.length} transactions.`,
      count: processed.length,
      data: processed,
    });
  } catch (err) {
    next(err);
  }
};

module.exports = {
  addTransaction,
  getUserTransactions,
  batchImportTransactions,
};

