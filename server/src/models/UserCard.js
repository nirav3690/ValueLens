const mongoose = require('mongoose');

const userCardSchema = new mongoose.Schema({
  userId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true,
  },
  cardId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Card',
    required: true,
  },
  lastFour: {
    type: String,
    default: '1234',
  },
  enrolledDate: {
    type: Date,
    default: Date.now,
  },
  renewalDate: {
    type: Date,
    default: () => new Date(Date.now() + 365 * 24 * 60 * 60 * 1000),
  },
  customNickname: {
    type: String,
    default: '',
  },
  status: {
    type: String,
    enum: ['active', 'paused', 'cancelled'],
    default: 'active',
  },
});

userCardSchema.index({ userId: 1, status: 1 });

module.exports = mongoose.model('UserCard', userCardSchema);

