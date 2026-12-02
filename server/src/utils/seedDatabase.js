const mongoose = require('mongoose');
const dotenv = require('dotenv');
const Card = require('../models/Card');
const inMemoryStore = require('../models/inMemoryStore');
const { SEED_CARDS } = require('../data/seedData');
const { connectDB } = require('../config/db');

dotenv.config();

const seedCatalog = async () => {
  const isConnected = await connectDB();

  if (isConnected) {
    try {
      await Card.init();
      for (const seedCard of SEED_CARDS) {
        await new Card(seedCard).validate();
      }
      for (const seedCard of SEED_CARDS) {
        await Card.updateOne(
          { name: seedCard.name },
          { $setOnInsert: seedCard },
          { upsert: true, runValidators: true }
        );
      }
      console.log(`✓ [Seed] Verified ${SEED_CARDS.length} seed cards exist in MongoDB.`);
    } catch (err) {
      console.error(`✗ [Seed Error] ${err.message}`);
      process.exitCode = 1;
    } finally {
      await mongoose.disconnect();
    }
  } else {
    // Populate in-memory store
    for (const card of SEED_CARDS) {
      inMemoryStore.createCard(card);
    }
    console.log(`✓ [Seed] Seeded ${SEED_CARDS.length} cards into In-Memory catalog.`);
  }
};

if (require.main === module) {
  seedCatalog();
}

module.exports = { seedCatalog };

