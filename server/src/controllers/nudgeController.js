const UserCard = require('../models/UserCard');
const Transaction = require('../models/Transaction');
const BenefitClaim = require('../models/BenefitClaim');
const Nudge = require('../models/Nudge');
const inMemoryStore = require('../models/inMemoryStore');
const nudgeEngine = require('../services/nudgeEngine');
const analyticsEngine = require('../services/analyticsEngine');
const claimService = require('../services/claimService');
const { getDbStatus } = require('../config/db');

// @desc    Get targeted nudges and recommendations for user
// @route   GET /api/nudges
// @access  Private
const getNudges = async (req, res, next) => {
  try {
    const { isConnected } = getDbStatus();

    let userCards;
    let transactions;
    let claims;

    if (isConnected) {
      userCards = await UserCard.find({ userId: req.user._id, status: { $ne: 'cancelled' } }).populate('cardId');
      transactions = await Transaction.find({ userId: req.user._id }).sort({ date: -1 });
      claims = await BenefitClaim.find({ userId: req.user._id });
    } else {
      userCards = inMemoryStore.getUserCards(req.user._id);
      transactions = inMemoryStore.getUserTransactions(req.user._id);
      claims = inMemoryStore.getClaimsForUser(req.user._id);
    }

    // Run quick analytics to feed into nudge heuristics
    const analytics = analyticsEngine.calculateUnderutilization(userCards, transactions, claims);

    // Generate dynamic nudges
    const generatedNudges = nudgeEngine.generateNudges(userCards, transactions, analytics);

    // Save or merge with existing nudges
    const results = [];
    for (const item of generatedNudges) {
      const nudgeDoc = {
        userId: req.user._id,
        userCardId: item.userCardId || null,
        benefitId: item.benefitId,
        type: item.type,
        title: item.title,
        message: item.message,
        potentialValue: item.potentialValue,
        urgency: item.urgency,
        actionPrompt: item.actionPrompt,
        status: 'active',
        expiresAt: item.expiresAt,
        createdAt: new Date(),
      };

      if (isConnected) {
        // Find existing to avoid duplicates
        const existing = await Nudge.findOne({ userId: req.user._id, title: item.title });
        if (existing) {
          results.push(existing);
        } else {
          const created = await Nudge.create(nudgeDoc);
          results.push(created);
        }
      } else {
        const existing = inMemoryStore.nudges.find(
          n => n.userId.toString() === req.user._id.toString() && n.title === item.title
        );
        if (existing) {
          results.push(existing);
        } else {
          const created = inMemoryStore.addNudge(nudgeDoc);
          results.push(created);
        }
      }
    }

    res.status(200).json({
      success: true,
      count: results.length,
      data: results,
    });
  } catch (err) {
    next(err);
  }
};

// @desc    Update nudge status (e.g., mark as read, dismissed, or redeemed)
// @route   PUT /api/nudges/:id/status
// @access  Private
const updateNudgeStatus = async (req, res, next) => {
  try {
    const { id } = req.params;
    const { status, syncClaim } = req.body;
    const { isConnected } = getDbStatus();

    if (!['active', 'read', 'dismissed', 'redeemed'].includes(status)) {
      return res.status(400).json({ success: false, message: 'Invalid status value.' });
    }

    const updateFields = { status, statusUpdatedAt: new Date() };
    let updatedNudge;
    if (isConnected) {
      updatedNudge = await Nudge.findOneAndUpdate(
        { _id: id, userId: req.user._id },
        updateFields,
        { new: true }
      );
    } else {
      const target = inMemoryStore.nudges.find(
        n => String(n._id) === String(id) && String(n.userId) === String(req.user._id)
      );
      updatedNudge = target ? inMemoryStore.updateNudge(id, updateFields) : null;
    }

    if (!updatedNudge) {
      return res.status(404).json({ success: false, message: 'Nudge not found.' });
    }

    // Optional claim synchronization when redeeming actionable nudges
    if (status === 'redeemed' && syncClaim === true && updatedNudge.userCardId && updatedNudge.benefitId) {
      const userCard = isConnected
        ? await UserCard.findOne({ _id: updatedNudge.userCardId, userId: req.user._id }).populate('cardId')
        : inMemoryStore.getUserCards(req.user._id).find(uc => String(uc._id) === String(updatedNudge.userCardId));
      const benefit = userCard?.cardId?.benefits?.find(b => b.benefitId === updatedNudge.benefitId);
      if (userCard && benefit) {
        await claimService.upsertBenefitClaim({
          userId: req.user._id,
          userCard,
          benefit,
          addedValue: benefit.category === 'lounge_visit' ? (benefit.unitValueEquivalent || 35) : (updatedNudge.potentialValue || 0),
          addedUnits: benefit.category === 'lounge_visit' ? 1 : 0,
        });
      }
    }

    res.status(200).json({
      success: true,
      message: `Nudge marked as ${status}`,
      data: updatedNudge,
    });
  } catch (err) {
    next(err);
  }
};

module.exports = {
  getNudges,
  updateNudgeStatus,
};

