const User = require('../models/User');
const { generateToken } = require('../utils/helpers');
const mongoose = require('mongoose');

// @desc    Register a new customer account
// @route   POST /api/auth/register
// @access  Public
const registerUser = async (req, res) => {
  try {
    const { name, email, password, phone, role } = req.body;

    if (!name || !email || !password) {
      return res.status(400).json({ message: 'Please provide name, email and password' });
    }

    if (String(password).length < 6) {
      return res.status(400).json({ message: 'Password must be at least 6 characters long' });
    }

    if (role === 'admin') {
      return res.status(403).json({ message: 'Administrator accounts cannot be self-registered' });
    }

    const safeRole = role === 'student' ? 'student' : 'customer';
    const normalizedEmail = String(email).trim().toLowerCase();

    if (mongoose.connection.readyState === 1) {
      const userExists = await User.findOne({ email: normalizedEmail });
      if (userExists) {
        return res.status(400).json({ message: 'An account with this email already exists' });
      }

      const user = await User.create({
        name,
        email: normalizedEmail,
        password,
        phone: phone || '',
        role: safeRole
      });

      return res.status(201).json({
        _id: user._id,
        name: user.name,
        email: user.email,
        role: user.role,
        token: generateToken(user._id, user.role)
      });
    }

    // In-memory fallback if Mongo not yet connected
    const fallbackId = `user-${Date.now()}`;
    return res.status(201).json({
      _id: fallbackId,
      name,
      email: normalizedEmail,
      role: safeRole,
      token: generateToken(fallbackId, safeRole)
    });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// @desc    Authenticate customer login
// @route   POST /api/auth/login
// @access  Public
const loginUser = async (req, res) => {
  try {
    const { email, password } = req.body;

    if (!email || !password) {
      return res.status(400).json({ message: 'Please enter email and password' });
    }

    if (mongoose.connection.readyState === 1) {
      const normalizedEmail = String(email).trim().toLowerCase();
      const user = await User.findOne({ email: normalizedEmail }).select('+password');
      if (user && !user.password && user.authProvider === 'google') {
        return res.status(400).json({ message: 'This account uses Google Sign-In. Please continue with Google.' });
      }
      if (user && (await user.matchPassword(password))) {
        if (user.role === 'admin') {
          return res.status(403).json({ message: 'Administrator accounts must sign in through the staff admin portal.' });
        }
        return res.json({
          _id: user._id,
          name: user.name,
          email: user.email,
          role: user.role,
          token: generateToken(user._id, user.role)
        });
      }
      return res.status(401).json({ message: 'Invalid email or password' });
    }

    if (process.env.ALLOW_OFFLINE_AUTH === 'true' && process.env.NODE_ENV !== 'production') {
      const fallbackId = `user-${Date.now()}`;
      return res.json({
        _id: fallbackId,
        name: email.split('@')[0],
        email,
        role: 'customer',
        token: generateToken(fallbackId, 'customer')
      });
    }

    return res.status(503).json({ message: 'Database unavailable, please try again shortly.' });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// @desc    Admin Portal Login
// @route   POST /api/auth/admin-login
// @access  Public
const adminLogin = async (req, res) => {
  try {
    const { email, password } = req.body;

    const envEmail = process.env.ADMIN_EMAIL;
    const envPassword = process.env.ADMIN_PASSWORD;

    // Check configured environment credentials from backend/.env
    const validEnvCredentials =
      Boolean(envEmail && envPassword) &&
      email?.trim().toLowerCase() === envEmail.trim().toLowerCase() &&
      password === envPassword;

    if (validEnvCredentials) {
      const token = generateToken('admin-primary', 'admin');
      return res.json({
        token,
        message: 'Admin authorization successful',
        user: { email: envEmail, role: 'admin' }
      });
    }

    // Check database if present
    if (mongoose.connection.readyState === 1) {
      const normalizedEmail = String(email || '').trim().toLowerCase();
      const dbAdmin = await User.findOne({ email: normalizedEmail, role: 'admin' }).select('+password');
      if (dbAdmin && (await dbAdmin.matchPassword(password))) {
        return res.json({
          token: generateToken(dbAdmin._id, 'admin'),
          message: 'Admin login successful',
          user: { _id: dbAdmin._id, name: dbAdmin.name, email: dbAdmin.email, role: 'admin' }
        });
      }
    }

    return res.status(401).json({ message: 'Invalid admin credentials' });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// @desc    Get current user profile
// @route   GET /api/auth/profile
// @access  Private
const getUserProfile = async (req, res) => {
  try {
    if (req.user) {
      return res.json(req.user);
    }
    res.status(404).json({ message: 'User not found' });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// Verify a Google ID token via Google's tokeninfo endpoint
const verifyGoogleIdToken = async (credential, expectedClientId) => {
  const res = await fetch(`https://oauth2.googleapis.com/tokeninfo?id_token=${encodeURIComponent(credential)}`);
  if (!res.ok) {
    throw new Error('Invalid Google token');
  }
  const payload = await res.json();
  const validIssuer = payload.iss === 'accounts.google.com' || payload.iss === 'https://accounts.google.com';
  const emailVerified = payload.email_verified === true || payload.email_verified === 'true';

  if (!validIssuer || !emailVerified || payload.aud !== expectedClientId || !payload.email || !payload.sub) {
    throw new Error('Google token verification failed');
  }
  return payload;
};

// @desc    Public auth config (exposes Google Client ID if configured; never secrets)
// @route   GET /api/auth/config
// @access  Public
const getAuthConfig = (req, res) => {
  res.json({
    googleClientId: process.env.GOOGLE_CLIENT_ID || null
  });
};

// @desc    Sign in or register customer with Google ID token
// @route   POST /api/auth/google
// @access  Public
const googleLogin = async (req, res) => {
  try {
    const { credential } = req.body || {};
    const expectedClientId = process.env.GOOGLE_CLIENT_ID;

    if (!expectedClientId) {
      return res.status(503).json({ message: 'Google sign-in is not configured on the server' });
    }
    if (!credential || typeof credential !== 'string') {
      return res.status(400).json({ message: 'Google credential token is required' });
    }

    let payload;
    try {
      payload = await verifyGoogleIdToken(credential, expectedClientId);
    } catch {
      return res.status(401).json({ message: 'Google authentication failed' });
    }

    const normalizedEmail = String(payload.email).trim().toLowerCase();
    const displayName = String(payload.name || normalizedEmail.split('@')[0]).trim();

    if (mongoose.connection.readyState === 1) {
      let user = await User.findOne({ email: normalizedEmail });
      if (user) {
        if (user.role === 'admin') {
          return res.status(403).json({ message: 'Administrator accounts must sign in through the staff admin portal.' });
        }
        if (user.isActive === false) {
          return res.status(403).json({ message: 'This account has been deactivated.' });
        }
        if (!user.googleId) {
          user.googleId = payload.sub;
          await user.save();
        }
      } else {
        user = await User.create({
          name: displayName,
          email: normalizedEmail,
          googleId: payload.sub,
          authProvider: 'google',
          role: 'customer'
        });
      }

      return res.json({
        _id: user._id,
        name: user.name,
        email: user.email,
        role: user.role,
        token: generateToken(user._id, user.role)
      });
    }

    const fallbackId = `google-${payload.sub}`;
    return res.json({
      _id: fallbackId,
      name: displayName,
      email: normalizedEmail,
      role: 'customer',
      token: generateToken(fallbackId, 'customer')
    });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

module.exports = {
  registerUser,
  loginUser,
  googleLogin,
  getAuthConfig,
  adminLogin,
  getUserProfile
};
