const jwt = require('jsonwebtoken');
const bcrypt = require('bcryptjs');
const User = require('../models/User');
const inMemoryStore = require('../models/inMemoryStore');
const { getDbStatus } = require('../config/db');
const getJwtSecret = require('../config/jwtSecret');

const generateToken = (id) => {
  return jwt.sign({ id }, getJwtSecret(), {
    expiresIn: process.env.JWT_EXPIRE || '30d',
  });
};

// @desc    Register a new user
// @route   POST /api/auth/register
// @access  Public
const register = async (req, res, next) => {
  try {
    const { name, email, password, preferredCurrency } = req.body;
    const { isConnected } = getDbStatus();

    let existingUser;
    if (isConnected) {
      existingUser = await User.findOne({ email });
    } else {
      existingUser = inMemoryStore.findUserByEmail(email);
    }

    if (existingUser) {
      return res.status(400).json({
        success: false,
        message: 'A user with this email already exists.',
      });
    }

    let user;
    if (isConnected) {
      user = await User.create({
        name,
        email,
        password,
        preferredCurrency: preferredCurrency || 'USD',
      });
    } else {
      const salt = await bcrypt.genSalt(10);
      const hashedPassword = await bcrypt.hash(password, salt);
      user = inMemoryStore.createUser({
        name,
        email,
        password: hashedPassword,
        preferredCurrency: preferredCurrency || 'USD',
      });
    }

    const token = generateToken(user._id);

    res.status(201).json({
      success: true,
      token,
      user: {
        id: user._id,
        name: user.name,
        email: user.email,
        role: user.role || 'user',
        preferredCurrency: user.preferredCurrency,
      },
    });
  } catch (err) {
    next(err);
  }
};

// @desc    Login user & return JWT token
// @route   POST /api/auth/login
// @access  Public
const login = async (req, res, next) => {
  try {
    const { email, password } = req.body;
    const { isConnected } = getDbStatus();

    let user;
    if (isConnected) {
      user = await User.findOne({ email }).select('+password');
    } else {
      user = inMemoryStore.findUserByEmail(email);
    }

    if (!user) {
      return res.status(401).json({
        success: false,
        message: 'Invalid credentials. User not found.',
      });
    }

    const isMatch = await bcrypt.compare(password, user.password);
    if (!isMatch) {
      return res.status(401).json({
        success: false,
        message: 'Invalid email or password.',
      });
    }

    const token = generateToken(user._id);

    res.status(200).json({
      success: true,
      token,
      user: {
        id: user._id,
        name: user.name,
        email: user.email,
        role: user.role || 'user',
        preferredCurrency: user.preferredCurrency,
      },
    });
  } catch (err) {
    next(err);
  }
};

// @desc    Get logged in user profile
// @route   GET /api/auth/me
// @access  Private
const getMe = async (req, res, next) => {
  try {
    res.status(200).json({
      success: true,
      user: {
        id: req.user._id,
        name: req.user.name,
        email: req.user.email,
        role: req.user.role || 'user',
        preferredCurrency: req.user.preferredCurrency,
        createdAt: req.user.createdAt,
      },
    });
  } catch (err) {
    next(err);
  }
};

const SUPPORTED_CURRENCIES = new Set(['USD', 'INR', 'EUR', 'GBP', 'CAD', 'AUD', 'SGD']);

// @desc    Update user preferences (currency, etc)
// @route   PUT /api/auth/preferences
// @access  Private
const updatePreferences = async (req, res, next) => {
  try {
    const { preferredCurrency } = req.body;
    const { isConnected } = getDbStatus();

    if (typeof preferredCurrency !== 'string' || !preferredCurrency.trim()) {
      return res.status(400).json({ success: false, message: 'Please provide preferredCurrency' });
    }

    const normalizedCurrency = preferredCurrency.trim().toUpperCase();
    if (!SUPPORTED_CURRENCIES.has(normalizedCurrency)) {
      return res.status(400).json({
        success: false,
        message: 'Unsupported currency. Choose one of USD, INR, EUR, GBP, CAD, AUD, SGD.',
      });
    }

    let updatedUser;
    if (isConnected) {
      updatedUser = await User.findByIdAndUpdate(
        req.user._id,
        { preferredCurrency: normalizedCurrency },
        { new: true, runValidators: true }
      );
    } else {
      updatedUser = inMemoryStore.updateUser(req.user._id, {
        preferredCurrency: normalizedCurrency,
      });
    }

    res.status(200).json({
      success: true,
      message: 'Preferences updated successfully',
      user: {
        id: updatedUser._id,
        name: updatedUser.name,
        email: updatedUser.email,
        role: updatedUser.role || 'user',
        preferredCurrency: updatedUser.preferredCurrency,
      },
    });
  } catch (err) {
    next(err);
  }
};

module.exports = {
  register,
  login,
  getMe,
  updatePreferences,
};

