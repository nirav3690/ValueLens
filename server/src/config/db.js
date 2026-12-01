const mongoose = require('mongoose');

let isConnected = false;

const connectDB = async () => {
  const uri = process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/valuelens';
  try {
    const conn = await mongoose.connect(uri, {
      serverSelectionTimeoutMS: 3000,
    });
    isConnected = true;
    console.log(`✓ [MongoDB] Connected to database: ${conn.connection.name} @ ${conn.connection.host}`);
    return true;
  } catch (error) {
    console.warn(`! [MongoDB Warning] Unable to connect to MongoDB (${error.message}).`);
    console.warn(`! [Nirav Standalone Mode] Running with In-Memory Data Store so APIs & Analytics engine operate independently.`);
    isConnected = false;
    return false;
  }
};

const getDbStatus = () => ({
  isConnected,
  mode: isConnected ? 'MongoDB Mongoose' : 'Standalone In-Memory Mock'
});

module.exports = { connectDB, getDbStatus };

