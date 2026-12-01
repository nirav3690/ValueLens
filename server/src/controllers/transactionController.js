const Transaction = require('../models/Transaction');
const UserCard = require('../models/UserCard');
const inMemoryStore = require('../models/inMemoryStore');
const currencyService = require('../services/currencyService');
const mappingEngine = require('../services/mappingEngine');
const { getDbStatus } = require('../config/db');

// @desc    Add a single transaction and map benefits
// @route   POST /api/transactions
// @access  Private
const addTransaction = async (req, res, next) => {
  try {
    const { userCardId, merchant, mcc, category, amount, currency, date } = req.body;
    const { isConnected } = getDbStatus();

    if (!userCardId || !merchant || amount === undefined) {
      return res.status(400).json({
        success: false,
        message: 'Please provide userCardId, merchant, and amount.',
      });
    }

    const txCurrency = (currency || 'USD').toUpperCase();
    const amountUSD = await currencyService.convertToUSD(amount, txCurrency);

    // Fetch the user card and its benefits to run mapping engine
    let userCard;
    if (isConnected) {
      userCard = await UserCard.findOne({ _id: userCardId, userId: req.user._id }).populate('cardId');
    } else {
      const uc = inMemoryStore.findUserCardById(userCardId);
      if (uc && uc.userId.toString() === req.user._id.toString()) {
        const cardObj = inMemoryStore.findCardById(uc.cardId);
        userCard = { ...uc, cardId: cardObj || uc.cardId };
      }
    }

    if (!userCard) {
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
      date: date ? new Date(date) : new Date(),
    };

    // Run Mapping Engine
    const mappingResult = mappingEngine.evaluateTransaction(txObj, availableBenefits, {});

    const newTxData = {
      userId: req.user._id,
      userCardId,
      transactionId: `TX_${Date.now()}_${Math.floor(Math.random() * 1000)}`,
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

    if (!Array.isArray(rawList) || rawList.length === 0) {
      return res.status(400).json({ success: false, message: 'Please provide an array of transactions.' });
    }

    // Get user cards
    let userCards;
    if (isConnected) {
      userCards = await UserCard.find({ userId: req.user._id }).populate('cardId');
    } else {
      userCards = inMemoryStore.getUserCards(req.user._id);
    }

    if (userCards.length === 0) {
      return res.status(400).json({ success: false, message: 'Please enroll at least one card first.' });
    }

    const defaultCardId = userCards[0]._id;
    const processed = [];

    for (const raw of rawList) {
      const cardId = raw.userCardId || defaultCardId;
      const targetCard = userCards.find(uc => uc._id.toString() === cardId.toString()) || userCards[0];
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
        date: raw.date ? new Date(raw.date) : new Date(),
      };

      const mappingResult = mappingEngine.evaluateTransaction(txObj, benefits, {});

      const item = {
        userId: req.user._id,
        userCardId: targetCard._id,
        transactionId: raw.transactionId || `TX_${Date.now()}_${Math.floor(Math.random() * 9999)}`,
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

      if (isConnected) {
        const saved = await Transaction.create(item);
        processed.push(saved);
      } else {
        const saved = inMemoryStore.addTransaction(item);
        processed.push(saved);
      }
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

