const { randomUUID } = require('node:crypto');
const Transaction = require('../models/Transaction');
const UserCard = require('../models/UserCard');
const Card = require('../models/Card');
const BenefitClaim = require('../models/BenefitClaim');
const inMemoryStore = require('../models/inMemoryStore');
const currencyService = require('../services/currencyService');
const mappingEngine = require('../services/mappingEngine');
const claimService = require('../services/claimService');
const { getDbStatus } = require('../config/db');
const { NINETY_DAYS_MS } = require('../utils/cycleUtils');

function isValidTransactionInput(input) {
  if (!input || typeof input.merchant !== 'string' || !input.merchant.trim()) return false;
  const { amount, currency, date, transactionId } = input;
  const numericAmount = typeof amount === 'number' || (typeof amount === 'string' && amount.trim());
  return Boolean(numericAmount && Number.isFinite(Number(amount))) &&
    (currency == null || (typeof currency === 'string' && /^[a-z]{3}$/i.test(currency))) &&
    (date == null || ((typeof date === 'string' || typeof date === 'number') && Number.isFinite(new Date(date).getTime()))) &&
    (transactionId == null || (typeof transactionId === 'string' && Boolean(transactionId.trim())));
}

async function loadWalletContext(userId) {
  const { isConnected } = getDbStatus();
  if (isConnected) {
    const [userCards, transactions, claims] = await Promise.all([
      UserCard.find({ userId, status: { $ne: 'cancelled' } }).populate('cardId'),
      Transaction.find({ userId }),
      BenefitClaim.find({ userId }),
    ]);
    return { userCards, transactions, claims };
  }
  return {
    userCards: inMemoryStore.getUserCards(userId),
    transactions: inMemoryStore.getUserTransactions(userId),
    claims: inMemoryStore.getClaimsForUser(userId),
  };
}

function buildMappedTransactionData({
  userId,
  userCardId,
  transactionId,
  raw,
  amountUSD,
  availableBenefits,
  cardBalances,
  allUserCards,
  claimBalancesByCard,
}) {
  const txCurrency = (raw.currency || 'USD').toUpperCase();
  const txDate = raw.date == null ? new Date() : new Date(raw.date);
  const txObj = {
    merchant: raw.merchant,
    mcc: raw.mcc || '0000',
    category: raw.category || 'general',
    amount: raw.amount,
    currency: txCurrency,
    amountUSD,
    date: txDate,
  };
  const mappingResult = mappingEngine.evaluateTransaction(txObj, availableBenefits, cardBalances);
  const missedCardRecommendation = mappingEngine.findCrossCardOpportunity(
    txObj,
    userCardId,
    allUserCards,
    claimBalancesByCard,
    mappingResult.benefitCreditApplied
  );

  return {
    mappingResult,
    missedCardRecommendation,
    record: {
      userId,
      userCardId,
      transactionId,
      date: txDate,
      merchant: raw.merchant,
      mcc: txObj.mcc,
      category: mappingResult.category || txObj.category,
      amount: raw.amount,
      currency: txCurrency,
      amountUSD,
      mappedBenefitId: mappingResult.matchedBenefit ? mappingResult.matchedBenefit.benefitId : null,
      benefitCreditApplied: mappingResult.benefitCreditApplied || 0,
      isProtectionEligible: mappingResult.isProtectionEligible || false,
      protectionExpiryDate: mappingResult.isProtectionEligible
        ? new Date(txDate.getTime() + NINETY_DAYS_MS)
        : null,
      missedCardRecommendation,
      status: 'settled',
    },
  };
}

// @desc    Add a single transaction and map benefits (with rolling cap + cross-card detection)
// @route   POST /api/transactions
// @access  Private
const addTransaction = async (req, res, next) => {
  try {
    const { userCardId, merchant, amount, currency, transactionId } = req.body;
    const { isConnected } = getDbStatus();

    if (!userCardId || !isValidTransactionInput(req.body)) {
      return res.status(400).json({
        success: false,
        message: 'Please provide userCardId, a merchant, a finite amount, and valid optional transaction fields.',
      });
    }

    const txCurrency = (currency || 'USD').toUpperCase();
    const amountUSD = await currencyService.convertToUSD(amount, txCurrency);

    const { userCards, transactions, claims } = await loadWalletContext(req.user._id);
    const userCard = userCards.find(uc => String(uc._id) === String(userCardId));

    if (!userCard?.cardId?.benefits) {
      return res.status(404).json({ success: false, message: 'Enrolled card not found for this user.' });
    }

    const claimBalancesByCard = claimService.buildClaimBalanceLookup(userCards, transactions, claims);
    const cardBalances = claimBalancesByCard.get(String(userCard._id)) || {};
    const availableBenefits = userCard.cardId.benefits || [];
    const resolvedTransactionId = transactionId?.trim() || randomUUID();

    const { mappingResult, missedCardRecommendation, record: newTxData } = buildMappedTransactionData({
      userId: req.user._id,
      userCardId: userCard._id,
      transactionId: resolvedTransactionId,
      raw: req.body,
      amountUSD,
      availableBenefits,
      cardBalances,
      allUserCards: userCards,
      claimBalancesByCard,
    });

    let savedTx;
    if (isConnected) {
      savedTx = await Transaction.create(newTxData);
    } else {
      const duplicate = transactions.some(
        t => String(t.userCardId) === String(userCard._id) && t.transactionId === resolvedTransactionId
      );
      if (duplicate) {
        return res.status(400).json({ success: false, message: 'Duplicate transaction ID for an enrolled card.' });
      }
      savedTx = inMemoryStore.addTransaction(newTxData);
    }

    // Sync BenefitClaim ledger when a benefit credit or lounge visit applies
    if (mappingResult.matchedBenefit) {
      const matchedDef = availableBenefits.find(b => b.benefitId === mappingResult.matchedBenefit.benefitId);
      if (matchedDef && mappingResult.matchedBenefit.category === 'lounge_visit') {
        await claimService.upsertBenefitClaim({
          userId: req.user._id,
          userCard,
          benefit: matchedDef,
          addedUnits: 1,
          transactionId: savedTx._id,
          referenceDate: newTxData.date,
        });
      } else if (matchedDef && newTxData.benefitCreditApplied > 0) {
        await claimService.upsertBenefitClaim({
          userId: req.user._id,
          userCard,
          benefit: matchedDef,
          addedValue: newTxData.benefitCreditApplied,
          transactionId: savedTx._id,
          referenceDate: newTxData.date,
        });
      }
    }

    res.status(201).json({
      success: true,
      message: 'Transaction recorded and mapped against card benefits.',
      transaction: savedTx,
      mappingAnalysis: {
        ...mappingResult,
        missedCardRecommendation,
      },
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
      transactions = inMemoryStore.getUserTransactions(req.user._id).map(transaction => {
        const enrolled = inMemoryStore.findUserCardById(transaction.userCardId);
        const card = enrolled && inMemoryStore.findCardById(enrolled.cardId);
        const benefit = card?.benefits?.find(row => row.benefitId === transaction.mappedBenefitId);
        return { ...transaction, mappedBenefitUnit: benefit?.unitType };
      }).sort((a, b) => new Date(b.date) - new Date(a.date));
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

    const { userCards, transactions: existingTxs, claims } = await loadWalletContext(req.user._id);
    if (userCards.length === 0) {
      return res.status(400).json({ success: false, message: 'Please enroll at least one card first.' });
    }

    const claimBalancesByCard = claimService.buildClaimBalanceLookup(userCards, existingTxs, claims);
    const defaultCardId = userCards[0]._id;
    const items = [];
    const matchedPairs = [];
    const cardsById = new Map(userCards.map(card => [String(card._id), card]));

    for (const raw of rawList) {
      const cardId = raw.userCardId ?? defaultCardId;
      const targetCard = cardsById.get(String(cardId));
      if (!targetCard?.cardId?.benefits) {
        return res.status(404).json({ success: false, message: 'Enrolled card not found for this user.' });
      }
      const currency = (raw.currency || 'USD').toUpperCase();
      const amountUSD = await currencyService.convertToUSD(raw.amount, currency);
      const benefits = targetCard.cardId.benefits || [];
      const cardBalances = claimBalancesByCard.get(String(targetCard._id)) || {};

      const { mappingResult, record: item } = buildMappedTransactionData({
        userId: req.user._id,
        userCardId: targetCard._id,
        transactionId: raw.transactionId?.trim() || randomUUID(),
        raw,
        amountUSD,
        availableBenefits: benefits,
        cardBalances,
        allUserCards: userCards,
        claimBalancesByCard,
      });

      // Accumulate rolling balance within this batch so caps aren't exceeded across rows
      if (mappingResult.matchedBenefit) {
        const bId = mappingResult.matchedBenefit.benefitId;
        if (mappingResult.matchedBenefit.category === 'lounge_visit') {
          cardBalances[bId] = (cardBalances[bId] || 0) + 1;
        } else if (item.benefitCreditApplied > 0) {
          cardBalances[bId] = Math.round(((cardBalances[bId] || 0) + item.benefitCreditApplied) * 100) / 100;
        }
        matchedPairs.push({ targetCard, mappingResult, item });
      } else {
        matchedPairs.push(null);
      }

      items.push(item);
    }

    let processed;
    if (isConnected) {
      await Transaction.init();
      try {
        processed = await Transaction.db.transaction(session => Transaction.insertMany(items, { session }));
      } catch (txErr) {
        if (txErr.code === 20 || /replica set|Transaction numbers are only allowed/i.test(txErr.message)) {
          processed = await Transaction.insertMany(items, { ordered: true });
        } else {
          throw txErr;
        }
      }
    } else {
      const key = item => JSON.stringify([item.userCardId, item.transactionId]);
      const existing = new Set(existingTxs.map(key));
      const keys = items.map(key);
      if (new Set(keys).size !== keys.length || keys.some(id => existing.has(id))) {
        return res.status(400).json({ success: false, message: 'Duplicate transaction ID for an enrolled card.' });
      }
      processed = items.map(item => inMemoryStore.addTransaction(item));
    }

    // Sync BenefitClaim ledger after successful batch insert
    for (let i = 0; i < processed.length; i += 1) {
      const meta = matchedPairs[i];
      if (!meta) continue;
      const saved = processed[i];
      const benefits = meta.targetCard.cardId.benefits || [];
      const benefitDef = benefits.find(b => b.benefitId === meta.mappingResult.matchedBenefit.benefitId);
      if (!benefitDef) continue;

      if (benefitDef.category === 'lounge_visit') {
        await claimService.upsertBenefitClaim({
          userId: req.user._id,
          userCard: meta.targetCard,
          benefit: benefitDef,
          addedUnits: 1,
          transactionId: saved._id,
          referenceDate: saved.date,
        });
      } else if (saved.benefitCreditApplied > 0) {
        await claimService.upsertBenefitClaim({
          userId: req.user._id,
          userCard: meta.targetCard,
          benefit: benefitDef,
          addedValue: saved.benefitCreditApplied,
          transactionId: saved._id,
          referenceDate: saved.date,
        });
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

// @desc    Seed a realistic 6-month multi-card demo portfolio for immediate evaluation
// @route   POST /api/transactions/demo-seed
// @access  Private
const seedDemoPortfolio = async (req, res, next) => {
  try {
    const { isConnected } = getDbStatus();
    const now = new Date();
    const monthsAgoDate = (monthsAgo, day = 12) =>
      new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - monthsAgo, day, 12, 0, 0));
    const sixMonthsAgo = monthsAgoDate(5, 1);

    const catalog = isConnected ? await Card.find() : inMemoryStore.getAllCards();
    let userCards = isConnected
      ? await UserCard.find({ userId: req.user._id, status: { $ne: 'cancelled' } }).populate('cardId')
      : inMemoryStore.getUserCards(req.user._id);

    const desiredNames = ['Chase Sapphire Reserve', 'American Express Platinum', 'Citi Strata Premier'];
    for (const cardName of desiredNames) {
      const catalogCard = catalog.find(c => c.name === cardName);
      if (!catalogCard) continue;
      const alreadyEnrolled = userCards.some(uc => String(uc.cardId?._id || uc.cardId) === String(catalogCard._id));
      if (!alreadyEnrolled) {
        const lastFour = cardName.includes('Sapphire') ? '4820' : cardName.includes('Platinum') ? '1008' : '9314';
        if (isConnected) {
          const created = await UserCard.create({
            userId: req.user._id,
            cardId: catalogCard._id,
            lastFour,
            enrolledDate: sixMonthsAgo,
            renewalDate: new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 6, 1)),
            customNickname: cardName.split(' ').slice(0, 2).join(' '),
          });
          await created.populate('cardId');
          userCards.push(created);
        } else {
          const created = inMemoryStore.addUserCard({
            userId: req.user._id,
            cardId: catalogCard._id,
            lastFour,
            enrolledDate: sixMonthsAgo,
            renewalDate: new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 6, 1)),
            customNickname: cardName.split(' ').slice(0, 2).join(' '),
          });
          userCards.push({ ...created, cardId: catalogCard });
        }
      }
    }

    const csr = userCards.find(uc => uc.cardId?.name === 'Chase Sapphire Reserve') || userCards[0];
    const amex = userCards.find(uc => uc.cardId?.name === 'American Express Platinum') || userCards[0];
    const citi = userCards.find(uc => uc.cardId?.name === 'Citi Strata Premier') || userCards[0];

    const demoRawTxs = [
      { transactionId: 'demo_tx_1', userCardId: csr._id, merchant: 'DoorDash Delivery', mcc: '5812', category: 'dining', amount: 35, currency: 'USD', date: monthsAgoDate(5, 10) },
      { transactionId: 'demo_tx_2', userCardId: csr._id, merchant: 'United Airlines', mcc: '4511', category: 'travel', amount: 220, currency: 'USD', date: monthsAgoDate(4, 15) },
      { transactionId: 'demo_tx_3', userCardId: amex._id, merchant: 'Disney+ Bundle', mcc: '4899', category: 'entertainment', amount: 24, currency: 'USD', date: monthsAgoDate(3, 8) },
      { transactionId: 'demo_tx_4', userCardId: csr._id, merchant: 'Apple Store Fifth Ave', mcc: '5732', category: 'electronics', amount: 650, currency: 'USD', date: monthsAgoDate(2, 14) },
      { transactionId: 'demo_tx_5', userCardId: amex._id, merchant: 'Uber Airport Ride', mcc: '4121', category: 'travel', amount: 42, currency: 'USD', date: monthsAgoDate(1, 19) },
      { transactionId: 'demo_tx_6', userCardId: citi._id, merchant: 'Uber Eats Dinner', mcc: '5814', category: 'dining', amount: 28, currency: 'USD', date: monthsAgoDate(0, Math.min(now.getUTCDate(), 5)) },
      { transactionId: 'demo_tx_7', userCardId: csr._id, merchant: 'Best Buy Sony Headphones', mcc: '5732', category: 'electronics', amount: 349, currency: 'USD', date: monthsAgoDate(0, Math.min(now.getUTCDate(), 8)) },
    ];

    const existingTxs = isConnected
      ? await Transaction.find({ userId: req.user._id })
      : inMemoryStore.getUserTransactions(req.user._id);
    const existingIds = new Set(existingTxs.map(t => t.transactionId));
    const pendingTxs = demoRawTxs.filter(t => !existingIds.has(t.transactionId));

    const claims = isConnected
      ? await BenefitClaim.find({ userId: req.user._id })
      : inMemoryStore.getClaimsForUser(req.user._id);
    const claimBalancesByCard = claimService.buildClaimBalanceLookup(userCards, existingTxs, claims);

    let insertedCount = 0;
    for (const raw of pendingTxs) {
      const targetCard = userCards.find(uc => String(uc._id) === String(raw.userCardId)) || userCards[0];
      const benefits = targetCard.cardId?.benefits || [];
      const cardBalances = claimBalancesByCard.get(String(targetCard._id)) || {};

      const { mappingResult, record: item } = buildMappedTransactionData({
        userId: req.user._id,
        userCardId: targetCard._id,
        transactionId: raw.transactionId,
        raw,
        amountUSD: raw.amount,
        availableBenefits: benefits,
        cardBalances,
        allUserCards: userCards,
        claimBalancesByCard,
      });

      const saved = isConnected ? await Transaction.create(item) : inMemoryStore.addTransaction(item);
      insertedCount += 1;

      if (mappingResult.matchedBenefit && saved.benefitCreditApplied > 0) {
        const bId = mappingResult.matchedBenefit.benefitId;
        cardBalances[bId] = Math.round(((cardBalances[bId] || 0) + saved.benefitCreditApplied) * 100) / 100;
        const benefitDef = benefits.find(b => b.benefitId === bId);
        if (benefitDef) {
          await claimService.upsertBenefitClaim({
            userId: req.user._id,
            userCard: targetCard,
            benefit: benefitDef,
            addedValue: saved.benefitCreditApplied,
            transactionId: saved._id,
            referenceDate: saved.date,
          });
        }
      }
    }

    // Seed 2 airport lounge visits on CSR if not yet logged
    const csrLounge = csr?.cardId?.benefits?.find(b => b.category === 'lounge_visit');
    if (csr && csrLounge) {
      const existingLoungeClaim = claims.find(
        c => String(c.userCardId) === String(csr._id) && c.benefitId === csrLounge.benefitId
      );
      if (!existingLoungeClaim) {
        await claimService.upsertBenefitClaim({
          userId: req.user._id,
          userCard: csr,
          benefit: csrLounge,
          addedUnits: 2,
          referenceDate: now,
        });
      }
    }

    res.status(201).json({
      success: true,
      message: `Demo portfolio ready (${userCards.length} cards, ${insertedCount} sample transactions added).`,
      enrolledCardsCount: userCards.length,
      addedTransactionsCount: insertedCount,
    });
  } catch (err) {
    next(err);
  }
};

module.exports = {
  addTransaction,
  getUserTransactions,
  batchImportTransactions,
  seedDemoPortfolio,
};
