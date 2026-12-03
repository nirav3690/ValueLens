const RewardOffer = require('../models/RewardOffer');
const { offers } = require('../data/rewardOffers');
const store = require('../models/inMemoryStore');
const { getDbStatus } = require('../config/db');

let initialization;
async function initialize() {
  if (!initialization) {
    initialization = RewardOffer.init().then(() => Promise.all(offers.map(async offer => {
      try {
        await RewardOffer.updateOne({ id: offer.id }, { $setOnInsert: offer }, { upsert: true, runValidators: true });
      } catch (error) {
        if (error.code !== 11000) throw error;
      }
    }))).catch(error => {
      initialization = null;
      throw error;
    });
  }
  await initialization;
}

async function listOffers(includeArchived = false) {
  if (!getDbStatus().isConnected) {
    return store.rewardOffers.filter(offer => includeArchived || !offer.archived).map(offer => ({ ...offer }));
  }
  await initialize();
  return RewardOffer.find(includeArchived ? {} : { archived: { $ne: true } }).sort({ createdAt: 1, id: 1 }).lean();
}

async function saveOffer(id, fields, create) {
  await listOffers(true);
  if (getDbStatus().isConnected) {
    return create ? RewardOffer.create({ id, ...fields }) :
      RewardOffer.findOneAndUpdate({ id }, { $set: fields }, { new: true, runValidators: true }).lean();
  }
  const current = store.rewardOffers.find(offer => offer.id === id);
  if (create) {
    if (current) throw Object.assign(new Error('Offer already exists.'), { code: 11000 });
    const offer = { id, ...fields, archived: false };
    store.rewardOffers.push(offer);
    return offer;
  }
  return current ? Object.assign(current, fields) : null;
}

module.exports = { listOffers, saveOffer };
