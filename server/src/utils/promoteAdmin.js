const mongoose = require('mongoose');
const dotenv = require('dotenv');
const User = require('../models/User');
const { connectDB } = require('../config/db');

dotenv.config();

async function promote() {
  const email = process.argv[2]?.trim().toLowerCase();
  if (!email || !email.includes('@')) throw new Error('Usage: npm run admin:promote -- email@example.com');
  if (!(await connectDB())) throw new Error('Connect MongoDB before promoting an administrator.');
  const user = await User.findOneAndUpdate({ email }, { $set: { role: 'admin' } }, { new: true });
  if (!user) throw new Error('Register the account before assigning its admin role.');
  console.log('Administrator role assigned to ' + user.email);
}

promote().catch(error => {
  console.error(error.message);
  process.exitCode = 1;
}).finally(() => mongoose.disconnect());
