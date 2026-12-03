const mongoose = require('mongoose');

const benefitClaimSchema = new mongoose.Schema({
  userId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true,
  },
  userCardId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'UserCard',
    required: true,
  },
  benefitId: {
    type: String,
    required: true,
  },
  cycleStart: {
    type: Date,
    required: true,
  },
  cycleEnd: {
    type: Date,
    required: true,
    validate: {
      validator(end) { return end >= this.cycleStart; },
      message: 'Cycle end must be on or after cycle start.',
    },
  },
  claimedValue: {
    type: Number,
    min: 0,
    validate: Number.isFinite,
    default: 0,
  },
  claimedUnits: {
    type: Number,
    min: 0,
    validate: Number.isFinite,
    default: 0,
  },
  visits: [{
    _id: false,
    requestId: { type: String, required: true },
    recordedAt: { type: Date, required: true },
    units: { type: Number, min: 1, default: 1 },
  }],
  transactionIds: [{
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Transaction',
  }],
  lastUpdated: {
    type: Date,
    default: Date.now,
  },
});

benefitClaimSchema.index({ userId: 1 });
benefitClaimSchema.index({ userId: 1, userCardId: 1, benefitId: 1, cycleStart: 1 }, { unique: true });

module.exports = mongoose.model('BenefitClaim', benefitClaimSchema);

