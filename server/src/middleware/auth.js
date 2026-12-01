const jwt = require('jsonwebtoken');
const User = require('../models/User');
const inMemoryStore = require('../models/inMemoryStore');
const { getDbStatus } = require('../config/db');

const protect = async (req, res, next) => {
  let token;

  if (req.headers.authorization && req.headers.authorization.startsWith('Bearer')) {
    token = req.headers.authorization.split(' ')[1];
  }

  if (!token) {
    return res.status(401).json({
      success: false,
      message: 'Not authorized to access this route. Token missing.',
    });
  }

  try {
    const decoded = jwt.verify(token, process.env.JWT_SECRET || 'valuelens_super_secure_jwt_secret_nirav_2026');
    const { isConnected } = getDbStatus();

    let user;
    if (isConnected) {
      user = await User.findById(decoded.id).select('-password');
    } else {
      user = inMemoryStore.findUserById(decoded.id);
    }

    if (!user) {
      return res.status(401).json({
        success: false,
        message: 'The user belonging to this token no longer exists.',
      });
    }

    req.user = user;
    next();
  } catch (err) {
    return res.status(401).json({
      success: false,
      message: 'Token verification failed or token expired.',
      error: err.message,
    });
  }
};

module.exports = { protect };

