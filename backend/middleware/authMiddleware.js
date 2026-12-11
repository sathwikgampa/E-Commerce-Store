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
      email: decoded.email || process.env.ADMIN_EMAIL || 'admin',
      isActive: true
    };
  }

  if (mongoose.connection.readyState === 1 && mongoose.Types.ObjectId.isValid(decoded.id)) {
    return await User.findById(decoded.id).select('-password');
  }

  return { id: decoded.id, role: decoded.role || 'customer', isActive: true };
};

const protect = async (req, res, next) => {
  if (req.headers.authorization && req.headers.authorization.startsWith('Bearer')) {
    try {
      const token = req.headers.authorization.split(' ')[1];
      const resolved = await resolveUserFromToken(token);
      if (!resolved || resolved.isActive === false) {
        return res.status(401).json({ message: 'Not authorized, account inactive or not found' });
      }
      req.user = resolved;
      return next();
    } catch {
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

const authAttempts = new Map();

const authRateLimit = ({ windowMs = 15 * 60 * 1000, max = 25 } = {}) => (req, res, next) => {
  const ip = req.ip || req.socket?.remoteAddress || 'unknown';
  const now = Date.now();

  if (authAttempts.size > 500) {
    for (const [k, v] of authAttempts.entries()) {
      if (now > v.resetAt) authAttempts.delete(k);
    }
  }

  const entry = authAttempts.get(ip);

  if (!entry || now > entry.resetAt) {
    authAttempts.set(ip, { count: 1, resetAt: now + windowMs });
    return next();
  }

  entry.count += 1;
  if (entry.count > max) {
    return res.status(429).json({ message: 'Too many requests. Please try again later.' });
  }
  return next();
};

module.exports = { protect, optionalAuth, adminOnly, authRateLimit };
