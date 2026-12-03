const mongoose = require('mongoose');

const receiptSchema = new mongoose.Schema({
  id: { type: String, required: true },
  requestId: { type: String, required: true },
  offerId: { type: String, required: true },
  title: { type: String, required: true },
  points: { type: Number, required: true, min: 1 },
  currency: { type: String, required: true },
  value: { type: Number, required: true, min: 0 },
  claimedAt: { type: Date, required: true },
  status: { type: String, enum: ['claimed', 'reversed'], default: 'claimed' },
  reversedAt: Date,
}, { _id: false });

const walletSchema = new mongoose.Schema({
  userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, unique: true },
  spentPoints: { type: Number, min: 0, default: 0 },
  receipts: { type: [receiptSchema], default: [] },
});

module.exports = mongoose.model('RewardWallet', walletSchema);
