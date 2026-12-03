const path = require('path');
const express = require('express');
const cors = require('cors');
const dotenv = require('dotenv');
const bcrypt = require('bcryptjs');
const { connectDB, getDbStatus } = require('./src/config/db');
const requestLogger = require('./src/middleware/requestLogger');
const errorHandler = require('./src/middleware/errorHandler');
const inMemoryStore = require('./src/models/inMemoryStore');
const { SEED_CARDS } = require('./src/data/seedData');

// Load environment variables
dotenv.config();

const app = express();
app.set('trust proxy', 1);

// Middlewares
const allowedOrigins = process.env.CORS_ORIGIN
  ? process.env.CORS_ORIGIN.split(',').map(origin => origin.trim()).filter(Boolean)
  : [];
app.use(cors({
  origin: allowedOrigins.length ? allowedOrigins : true,
  credentials: true,
}));
app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use(requestLogger);
app.use(express.static(path.join(__dirname, 'public')));

// Populate in-memory seed catalog so endpoints have data immediately
for (const card of SEED_CARDS) {
  inMemoryStore.createCard(card);
}

// Routes
const authRoutes = require('./src/routes/authRoutes');
const cardRoutes = require('./src/routes/cardRoutes');
const transactionRoutes = require('./src/routes/transactionRoutes');
const analyticsRoutes = require('./src/routes/analyticsRoutes');
const nudgeRoutes = require('./src/routes/nudgeRoutes');

app.use('/api/auth', authRoutes);
app.use('/api/cards', cardRoutes);
app.use('/api/transactions', transactionRoutes);
app.use('/api/analytics', analyticsRoutes);
app.use('/api/nudges', nudgeRoutes);
app.use('/api/admin', require('./src/routes/adminRoutes'));
app.use('/api/benefits', require('./src/routes/benefitRoutes'));
app.use('/api/rewards', require('./src/routes/rewardRoutes'));

// Health & System Status Endpoint
app.get('/api/health', (req, res) => {
  const dbStatus = getDbStatus();
  res.status(200).json({
    status: 'healthy',
    service: 'ValueLens Analytics & Backend Engine',
    moduleOwner: 'Nirav (Backend & Analytics)',
    database: dbStatus,
    timestamp: new Date().toISOString(),
  });
});

// Root welcome endpoint
app.get('/', (req, res) => {
  res.json({
    message: 'Welcome to ValueLens API Engine - Benefit Underutilization Analytics',
    documentation: '/api/health',
    apiGuide: '/api-guide.html',
    version: '1.0.0',
  });
});

// Catch-all 404
app.use((req, res) => {
  res.status(404).json({
    success: false,
    message: `API endpoint not found: ${req.method} ${req.originalUrl}`,
  });
});

// Centralized Error Handler
app.use(errorHandler);

const PORT = process.env.PORT || 5000;
const adminEmail = process.env.VALUELENS_LOCAL_ADMIN_EMAIL?.trim().toLowerCase();
const adminPassword = process.env.VALUELENS_LOCAL_ADMIN_PASSWORD;
const localAdmin = process.env.NODE_ENV === 'development' && adminEmail && adminPassword?.length >= 12;
if (localAdmin) {
  inMemoryStore.createUser({
    name: 'Local catalog administrator', email: adminEmail, role: 'admin',
    password: bcrypt.hashSync(adminPassword, 10),
  });
}

// Start Server and initialize DB
const server = app.listen(PORT, localAdmin ? '127.0.0.1' : undefined, async () => {
  console.log(`====================================================`);
  console.log(`🚀 ValueLens Backend Engine listening on Port ${PORT}`);
  console.log(`👤 Module Owner: Nirav (Backend & Analytics)`);
  console.log(`📡 Health Check: http://localhost:${PORT}/api/health`);
  console.log(`====================================================`);
  await connectDB();
});

module.exports = { app, server };

