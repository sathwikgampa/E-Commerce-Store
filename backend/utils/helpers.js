const jwt = require('jsonwebtoken');
const crypto = require('crypto');

const ephemeralSecret = crypto.randomBytes(32).toString('hex');

const getJwtSecret = () => {
  if (process.env.JWT_SECRET && process.env.JWT_SECRET.trim()) {
    return process.env.JWT_SECRET;
  }
  if (process.env.NODE_ENV === 'production') {
    throw new Error('JWT_SECRET environment variable must be set in production');
  }
  return ephemeralSecret;
};

// Generate JWT token (shorter TTL for privileged admin sessions)
const generateToken = (id, role = 'customer') => {
  return jwt.sign(
    { id, role },
    getJwtSecret(),
    { expiresIn: role === 'admin' ? '24h' : '30d' }
  );
};

// Format currency as INR
const formatCurrency = (amount) => {
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 0
  }).format(amount);
};

// Generate standard Order ID
const generateOrderId = () => {
  return `STM-${Date.now().toString().slice(-6)}`;
};

module.exports = {
  getJwtSecret,
  generateToken,
  formatCurrency,
  generateOrderId
};
