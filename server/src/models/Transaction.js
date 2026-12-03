const mongoose = require('mongoose');

const transactionSchema = new mongoose.Schema({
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
  transactionId: {
    type: String,
    trim: true,
    required: true,
  },
  date: {
    type: Date,
    required: true,
    default: Date.now,
  },
  merchant: {
    type: String,
    trim: true,
    required: true,
  },
  mcc: {
    type: String, // Merchant Category Code e.g. '5812', '4511'
    default: '0000',
  },
  category: {
    type: String,
    enum: ['dining', 'travel', 'groceries', 'entertainment', 'electronics', 'utilities', 'shopping', 'general'],
    default: 'general',
  },
  amount: {
    type: Number,
    validate: Number.isFinite,
    required: true,
  },
  currency: {
    type: String,
    default: 'USD',
  },
  amountUSD: {
    type: Number,
    validate: Number.isFinite,
    required: true,
  },
  mappedBenefitId: {
    type: String,
    default: null,
  },
  benefitCreditApplied: {
    type: Number,
    validate: Number.isFinite,
    min: 0,
    default: 0,
  },
  isProtectionEligible: {
    type: Boolean,
    default: false,
  },
  protectionExpiryDate: {
    type: Date,
    default: null,
  },
  missedCardRecommendation: {
    type: new mongoose.Schema({
      recommendedUserCardId: { type: mongoose.Schema.Types.ObjectId, ref: 'UserCard', default: null },
      recommendedCardName: { type: String, default: '' },
      benefitId: { type: String, default: '' },
      benefitTitle: { type: String, default: '' },
      potentialCreditUSD: { type: Number, min: 0, validate: Number.isFinite, default: 0 },
      reason: { type: String, default: '' },
    }, { _id: false }),
    default: null,
  },
  status: {
    type: String,
    enum: ['settled', 'pending'],
    default: 'settled',
  },
});

transactionSchema.index({ userId: 1, date: -1 });
transactionSchema.index({ userCardId: 1, transactionId: 1 }, { unique: true });

module.exports = mongoose.model('Transaction', transactionSchema);

