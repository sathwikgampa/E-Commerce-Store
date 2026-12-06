const jwt = require('jsonwebtoken');
const mongoose = require('mongoose');
const User = require('../models/User');
const { getJwtSecret } = require('../utils/helpers');

const resolveUserFromToken = async (token) => {
  const decoded = jwt.verify(token, getJwtSecret());

  if (decoded.role === 'admin') {
    return {
      id: decoded.id,
      role: 'admin',
      email: decoded.email || process.env.ADMIN_EMAIL || 'admin'
    };
  }

  if (mongoose.connection.readyState === 1 && mongoose.Types.ObjectId.isValid(decoded.id)) {
    return await User.findById(decoded.id).select('-password');
  }

  return { id: decoded.id, role: decoded.role || 'customer' };
};

const protect = async (req, res, next) => {
  let token;

  if (req.headers.authorization && req.headers.authorization.startsWith('Bearer')) {
    try {
      token = req.headers.authorization.split(' ')[1];
      req.user = await resolveUserFromToken(token);
      return next();
    } catch (error) {
      return res.status(401).json({ message: 'Not authorized, token verification failed' });
    }
  }

  return res.status(401).json({ message: 'Not authorized, no token provided' });
};

const optionalAuth = async (req, res, next) => {
  if (req.headers.authorization && req.headers.authorization.startsWith('Bearer')) {
    try {
      const token = req.headers.authorization.split(' ')[1];
      req.user = await resolveUserFromToken(token);
    } catch {
      // Ignore invalid optional token and proceed as guest
    }
  }
  next();
};

const adminOnly = (req, res, next) => {
  if (req.user && req.user.role === 'admin') {
    next();
  } else {
    res.status(403).json({ message: 'Access denied: Admin privileges required' });
  }
};

module.exports = { protect, optionalAuth, adminOnly };
