const mongoose = require('mongoose');

const benefitSubSchema = new mongoose.Schema({
  benefitId: {
    type: String,
    required: true,
  },
  title: {
    type: String,
    required: true,
  },
  category: {
    type: String,
    required: true,
    enum: [
      'dining_credit',
      'travel_credit',
      'lounge_visit',
      'protection_coverage',
      'hotel_credit',
      'entertainment_credit',
      'retail_credit',
    ],
  },
  dollarValueCap: {
    type: Number,
    required: true,
    default: 0,
  },
  unitType: {
    type: String,
    enum: ['currency', 'passes', 'coverage'],
    default: 'currency',
  },
  totalUnits: {
    type: Number,
    default: 1,
  },
  unitValueEquivalent: {
    type: Number,
    default: 1, // e.g. $35 per lounge visit, or 1:1 for dollar credits
  },
  resetPeriod: {
    type: String,
    enum: ['monthly', 'quarterly', 'calendar_year', 'card_anniversary'],
    default: 'calendar_year',
  },
  matchingCriteria: {
    mccCodes: [{ type: String }],
    merchantKeywords: [{ type: String }],
    eligibleCategories: [{ type: String }],
    minTransactionAmount: { type: Number, default: 0 },
  },
  description: { type: String, default: '' },
  instructions: { type: String, default: '' },
});

const cardSchema = new mongoose.Schema({
  name: {
    type: String,
    required: true,
    unique: true,
  },
  issuer: {
    type: String,
    required: true,
  },
  network: {
    type: String,
    enum: ['Visa', 'Mastercard', 'Amex', 'Discover', 'RuPay'],
    default: 'Visa',
  },
  annualFee: {
    type: Number,
    default: 0,
  },
  tier: {
    type: String,
    enum: ['standard', 'premium', 'ultra_premium'],
    default: 'premium',
  },
  imageUrl: {
    type: String,
    default: '',
  },
  benefits: [benefitSubSchema],
  createdAt: {
    type: Date,
    default: Date.now,
  },
});

module.exports = mongoose.model('Card', cardSchema);

