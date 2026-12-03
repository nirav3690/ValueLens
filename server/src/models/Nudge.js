const mongoose = require('mongoose');

const nudgeSchema = new mongoose.Schema({
  userId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true,
  },
  userCardId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'UserCard',
    default: null,
  },
  benefitId: {
    type: String,
    required: true,
  },
  type: {
    type: String,
    enum: [
      'URGENT_EXPIRY',
      'CATEGORY_OPPORTUNITY',
      'UNCLAIMED_MILESTONE',
      'PROTECTION_ALERT',
      'LOUNGE_REMINDER',
      'STATEMENT_CREDIT_GAP',
    ],
    required: true,
  },
  title: {
    type: String,
    required: true,
  },
  message: {
    type: String,
    required: true,
  },
  potentialValue: {
    type: Number,
    required: true,
    default: 0,
  },
  urgency: {
    type: String,
    enum: ['high', 'medium', 'low'],
    default: 'medium',
  },
  actionPrompt: {
    type: String,
    default: 'View Details',
  },
  status: {
    type: String,
    enum: ['active', 'read', 'dismissed', 'redeemed'],
    default: 'active',
  },
  statusUpdatedAt: {
    type: Date,
    default: null,
  },
  expiresAt: {
    type: Date,
    default: () => new Date(Date.now() + 14 * 24 * 60 * 60 * 1000), // 14 days default
  },
  createdAt: {
    type: Date,
    default: Date.now,
  },
});

nudgeSchema.index({ userId: 1, title: 1 });

module.exports = mongoose.model('Nudge', nudgeSchema);

