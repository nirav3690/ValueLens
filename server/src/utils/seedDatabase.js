const mongoose = require('mongoose');
const dotenv = require('dotenv');
const Card = require('../models/Card');
const inMemoryStore = require('../models/inMemoryStore');
const { SEED_CARDS } = require('../data/seedData');
const { connectDB, getDbStatus } = require('../config/db');

dotenv.config();

const seedCatalog = async () => {
  const isConnected = await connectDB();

  if (isConnected) {
    try {
      await Card.deleteMany();
      const inserted = await Card.insertMany(SEED_CARDS);
      console.log(`✓ [Seed] Successfully seeded ${inserted.length} credit cards into MongoDB!`);
      process.exit(0);
    } catch (err) {
      console.error(`✗ [Seed Error] ${err.message}`);
      process.exit(1);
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

