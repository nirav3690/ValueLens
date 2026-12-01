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
  },
  claimedValue: {
    type: Number,
    default: 0,
  },
  claimedUnits: {
    type: Number,
    default: 0,
  },
  transactionIds: [{
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Transaction',
  }],
  lastUpdated: {
    type: Date,
    default: Date.now,
  },
});

module.exports = mongoose.model('BenefitClaim', benefitClaimSchema);

