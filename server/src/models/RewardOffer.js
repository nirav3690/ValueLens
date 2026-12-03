const mongoose = require('mongoose');

const schema = new mongoose.Schema({
  id: { type: String, required: true, unique: true },
  title: { type: String, required: true, trim: true, maxlength: 120 },
  description: { type: String, required: true, trim: true, maxlength: 500 },
  category: { type: String, required: true, enum: ['travel', 'subscriptions', 'gift-cards', 'dining', 'cashback'] },
  valueUSD: { type: Number, required: true, min: 0.01, max: 1000000 },
  points: { type: Number, required: true, min: 1, max: 1000000000, validate: Number.isSafeInteger },
  archived: { type: Boolean, default: false },
}, { timestamps: true });

module.exports = mongoose.model('RewardOffer', schema);
