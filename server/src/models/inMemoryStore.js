/**
 * In-Memory Fallback Data Store
 * Provides a self-contained persistence layer so Nirav's backend and analytics engine
 * can run, execute tests, and demonstrate full functionality 100% independently
 * without needing an active MongoDB daemon or waiting on Akshay's DB setup.
 */

class InMemoryStore {
  constructor() {
    this.users = [];
    this.cards = [];
    this.userCards = [];
    this.transactions = [];
    this.benefitClaims = [];
    this.rewardWallets = new Map();
    this.rewardOffers = require('../data/rewardOffers').offers.map(offer => ({ ...offer, archived: false }));
    this.nudges = [];
  }

  reset() {
    this.users = [];
    this.cards = [];
    this.userCards = [];
    this.transactions = [];
    this.benefitClaims = [];
    this.rewardWallets = new Map();
    this.rewardOffers = require('../data/rewardOffers').offers.map(offer => ({ ...offer, archived: false }));
    this.nudges = [];
  }

  // --- Users ---
  findUserByEmail(email) {
    return this.users.find(u => u.email.toLowerCase() === email.toLowerCase());
  }

  findUserById(id) {
    return this.users.find(u => u._id.toString() === id.toString());
  }

  createUser(userData) {
    const user = {
      _id: `user_${Date.now()}_${Math.random().toString(36).substr(2, 5)}`,
      createdAt: new Date(),
      preferredCurrency: 'USD',
      ...userData,
    };
    this.users.push(user);
    return user;
  }

  updateUser(id, updates) {
    const idx = this.users.findIndex(u => u._id.toString() === id.toString());
    if (idx !== -1) {
      this.users[idx] = { ...this.users[idx], ...updates };
      return this.users[idx];
    }
    return null;
  }

  // --- Cards Catalog ---
  createCard(cardData) {
    const card = {
      _id: `card_${Date.now()}_${Math.random().toString(36).substr(2, 5)}`,
      createdAt: new Date(),
      benefits: [],
      ...cardData,
    };
    this.cards.push(card);
    return card;
  }

  getAllCards() {
    return this.cards;
  }

  findCardById(id) {
    return this.cards.find(c => c._id.toString() === id.toString());
  }

  // --- User Cards ---
  addUserCard(userCardData) {
    const userCard = {
      _id: `uc_${Date.now()}_${Math.random().toString(36).substr(2, 5)}`,
      enrolledDate: new Date(),
      renewalDate: new Date(Date.now() + 365 * 24 * 60 * 60 * 1000),
      status: 'active',
      ...userCardData,
    };
    this.userCards.push(userCard);
    return userCard;
  }

  getUserCards(userId) {
    const userCards = this.userCards.filter(uc => uc.userId.toString() === userId.toString() && uc.status !== 'cancelled');
    return userCards.map(uc => {
      const card = this.findCardById(uc.cardId);
      return {
        ...uc,
        cardId: card || uc.cardId,
      };
    });
  }

  findUserCardById(id) {
    return this.userCards.find(uc => uc._id.toString() === id.toString());
  }

  // --- Transactions ---
  addTransaction(txData) {
    const tx = {
      _id: `tx_${Date.now()}_${Math.random().toString(36).substr(2, 5)}`,
      date: new Date(),
      status: 'settled',
      isProtectionEligible: false,
      benefitCreditApplied: 0,
      missedCardRecommendation: null,
      ...txData,
    };
    this.transactions.push(tx);
    return tx;
  }

  getUserTransactions(userId) {
    return this.transactions.filter(t => t.userId.toString() === userId.toString());
  }

  updateTransaction(id, updates) {
    const idx = this.transactions.findIndex(t => t._id.toString() === id.toString());
    if (idx !== -1) {
      this.transactions[idx] = { ...this.transactions[idx], ...updates };
      return this.transactions[idx];
    }
    return null;
  }

  // --- Benefit Claims ---
  getClaimsForUser(userId) {
    return this.benefitClaims.filter(c => c.userId.toString() === userId.toString());
  }

  findClaim(userId, userCardId, benefitId, cycleStart) {
    return this.benefitClaims.find(
      c => c.userId.toString() === userId.toString() &&
           c.userCardId.toString() === userCardId.toString() &&
           c.benefitId === benefitId &&
           (cycleStart == null || new Date(c.cycleStart).getTime() === new Date(cycleStart).getTime())
    );
  }

  upsertClaim(claimData) {
    const targetCycleStart = claimData.cycleStart ? new Date(claimData.cycleStart).getTime() : null;
    const existingIdx = this.benefitClaims.findIndex(c => {
      const sameKey = c.userId.toString() === claimData.userId.toString() &&
           c.userCardId.toString() === claimData.userCardId.toString() &&
           c.benefitId === claimData.benefitId;
      if (!sameKey) return false;
      if (targetCycleStart === null || !c.cycleStart) return true;
      return new Date(c.cycleStart).getTime() === targetCycleStart;
    });
    if (existingIdx !== -1) {
      this.benefitClaims[existingIdx] = {
        ...this.benefitClaims[existingIdx],
        ...claimData,
        lastUpdated: new Date(),
      };
      return this.benefitClaims[existingIdx];
    }
    const claim = {
      _id: `claim_${Date.now()}_${Math.random().toString(36).substr(2, 5)}`,
      lastUpdated: new Date(),
      ...claimData,
    };
    this.benefitClaims.push(claim);
    return claim;
  }

  // --- Nudges ---
  getNudgesForUser(userId) {
    return this.nudges.filter(n => n.userId.toString() === userId.toString());
  }

  addNudge(nudgeData) {
    const nudge = {
      _id: `nudge_${Date.now()}_${Math.random().toString(36).substr(2, 5)}`,
      status: 'active',
      createdAt: new Date(),
      ...nudgeData,
    };
    this.nudges.push(nudge);
    return nudge;
  }

  updateNudge(id, updates) {
    const idx = this.nudges.findIndex(n => n._id.toString() === id.toString());
    if (idx !== -1) {
      this.nudges[idx] = { ...this.nudges[idx], ...updates };
      return this.nudges[idx];
    }
    return null;
  }
}

// Singleton in-memory store
const inMemoryStore = new InMemoryStore();

module.exports = inMemoryStore;

