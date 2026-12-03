const jwt = require('jsonwebtoken');
const User = require('../models/User');
const inMemoryStore = require('../models/inMemoryStore');
const { getDbStatus } = require('../config/db');
const getJwtSecret = require('../config/jwtSecret');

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
    const decoded = jwt.verify(token, getJwtSecret(), { algorithms: ['HS256'] });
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

function requireAdmin(req, res, next) {
  if (req.user?.role !== 'admin') {
    return res.status(403).json({ success: false, message: 'An administrator account is required.' });
  }
  next();
}

module.exports = { protect, requireAdmin };

