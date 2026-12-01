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
    required: true,
  },
  date: {
    type: Date,
    required: true,
    default: Date.now,
  },
  merchant: {
    type: String,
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
    required: true,
  },
  currency: {
    type: String,
    default: 'USD',
  },
  amountUSD: {
    type: Number,
    required: true,
  },
  mappedBenefitId: {
    type: String,
    default: null,
  },
  benefitCreditApplied: {
    type: Number,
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
  status: {
    type: String,
    enum: ['settled', 'pending'],
    default: 'settled',
  },
});

module.exports = mongoose.model('Transaction', transactionSchema);

