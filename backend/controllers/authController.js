const crypto = require('crypto');
const User = require('../models/User');
const Order = require('../models/Order');
const Transaction = require('../models/Transaction');
const DataDeletionRequest = require('../models/DataDeletionRequest');
const { generateToken } = require('../utils/helpers');
const { verifyUnsubscribeToken, sendPasswordResetEmail } = require('../utils/emailService');
const mongoose = require('mongoose');

const inMemoryDeletionRequests = [];

const hashResetToken = (rawToken) =>
  crypto.createHash('sha256').update(String(rawToken)).digest('hex');

/**
 * Redact personal identifiers from a user's historical orders & transactions
 * before deleting their non-admin User document.
 */
const anonymizeCustomerRecords = async (userId) => {
  if (!userId || mongoose.connection.readyState !== 1 || !mongoose.Types.ObjectId.isValid(userId)) {
    return;
  }
  await Order.updateMany(
    { user: userId },
    {
      $set: {
        user: null,
        name: 'Deleted Customer',
        phone: 'Redacted',
        address: 'Redacted on user deletion request',
        orderNotes: '',
        'userSnapshot.name': 'Deleted Customer',
        'userSnapshot.phone': '',
        'userSnapshot.email': ''
      }
    }
  );
  await Transaction.updateMany(
    { userId },
    {
      $set: {
        userId: null,
        'userSnapshot.name': 'Deleted Customer',
        'userSnapshot.phone': '',
        'userSnapshot.email': ''
      }
    }
  );
  await User.findByIdAndDelete(userId);
};

// @desc    Register a new customer account
// @route   POST /api/auth/register
// @access  Public
const registerUser = async (req, res) => {
  try {
    const { name, email, password, phone, role, ageConsent, termsAccepted, marketingOptIn } = req.body;

    if (!name || !email || !password) {
      return res.status(400).json({ message: 'Please provide name, email and password' });
    }

    if (String(password).length < 6) {
      return res.status(400).json({ message: 'Password must be at least 6 characters long' });
    }

    if (role === 'admin') {
      return res.status(403).json({ message: 'Administrator accounts cannot be self-registered' });
    }

    if (ageConsent === false || termsAccepted === false) {
      return res.status(400).json({ message: 'Age/guardian confirmation and acceptance of Terms & Privacy Policy are required' });
    }

    const safeRole = role === 'student' ? 'student' : 'customer';
    const normalizedEmail = String(email).trim().toLowerCase();
    const consentTimestamp = new Date();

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
        role: safeRole,
        ageConsentAcceptedAt: ageConsent ? consentTimestamp : null,
        termsAcceptedAt: termsAccepted ? consentTimestamp : null,
        marketingOptIn: Boolean(marketingOptIn)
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

const safeStringEqual = (a, b) => {
  const hashA = crypto.createHash('sha256').update(String(a || '')).digest();
  const hashB = crypto.createHash('sha256').update(String(b || '')).digest();
  return crypto.timingSafeEqual(hashA, hashB);
};

// @desc    Admin Portal Login
// @route   POST /api/auth/admin-login
// @access  Public
const adminLogin = async (req, res) => {
  try {
    const { email, password } = req.body;

    const envEmail = process.env.ADMIN_EMAIL;
    const envPassword = process.env.ADMIN_PASSWORD;

    // Check configured environment credentials from backend/.env using constant-time comparison
    const validEnvCredentials =
      Boolean(envEmail && envPassword && typeof password === 'string') &&
      String(email || '').trim().toLowerCase() === envEmail.trim().toLowerCase() &&
      safeStringEqual(password, envPassword);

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
          role: 'customer',
          ageConsentAcceptedAt: req.body?.ageConsent ? new Date() : null,
          termsAcceptedAt: req.body?.termsAccepted ? new Date() : null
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

// @desc    Unsubscribe email notifications via signed link or request
// @route   GET|POST /api/auth/unsubscribe
// @access  Public (signed token required for GET)
const unsubscribeEmail = async (req, res) => {
  try {
    const token = req.query?.token || req.body?.token;
    const rawEmail = token ? verifyUnsubscribeToken(token) : req.body?.email;
    const normalizedEmail = rawEmail ? String(rawEmail).trim().toLowerCase() : '';

    if (!normalizedEmail || !/^\S+@\S+\.\S+$/.test(normalizedEmail)) {
      return res.status(400).json({ message: 'Valid unsubscribe token or email address is required' });
    }

    if (mongoose.connection.readyState === 1) {
      await User.findOneAndUpdate(
        { email: normalizedEmail },
        { emailOptOut: true, marketingOptIn: false }
      );
    }

    return res.json({
      success: true,
      email: normalizedEmail,
      message: 'You have been unsubscribed from optional store emails.'
    });
  } catch (error) {
    return res.status(500).json({ message: error.message });
  }
};

// @desc    Delete authenticated customer account & anonymize personal PII
// @route   DELETE /api/auth/account
// @access  Private
const deleteMyAccount = async (req, res) => {
  try {
    const currentUserId = req.user?._id || req.user?.id;
    if (!currentUserId) {
      return res.status(401).json({ message: 'Authentication required' });
    }
    if (req.user?.role === 'admin') {
      return res.status(403).json({ message: 'Administrator accounts cannot be self-deleted from the storefront.' });
    }

    await anonymizeCustomerRecords(currentUserId);

    return res.json({
      success: true,
      message: 'Your account and personal contact details have been deleted.'
    });
  } catch (error) {
    return res.status(500).json({ message: error.message });
  }
};

// @desc    Request a password reset email link
// @route   POST /api/auth/forgot-password
// @access  Public
const forgotPassword = async (req, res) => {
  try {
    const email = String(req.body?.email || '').trim().toLowerCase();
    if (!email || !/^\S+@\S+\.\S+$/.test(email)) {
      return res.status(400).json({ message: 'Please provide a valid email address' });
    }

    if (mongoose.connection.readyState === 1) {
      const user = await User.findOne({ email, role: { $ne: 'admin' } });
      if (user) {
        const rawToken = crypto.randomBytes(24).toString('hex');
        user.resetPasswordTokenHash = hashResetToken(rawToken);
        user.resetPasswordExpiresAt = new Date(Date.now() + 30 * 60 * 1000);
        await user.save({ validateBeforeSave: false });
        await sendPasswordResetEmail({
          to: user.email,
          name: user.name,
          resetToken: rawToken
        });
      }
    }

    return res.json({
      success: true,
      message: 'If an account exists with that email, a password reset link has been sent.'
    });
  } catch (error) {
    return res.status(500).json({ message: error.message });
  }
};

// @desc    Reset customer password using valid token
// @route   POST /api/auth/reset-password
// @access  Public
const resetPassword = async (req, res) => {
  try {
    const token = String(req.body?.token || '').trim();
    const password = String(req.body?.password || '');

    if (!token) {
      return res.status(400).json({ message: 'Reset token is required' });
    }
    if (password.length < 6) {
      return res.status(400).json({ message: 'Password must be at least 6 characters long' });
    }

    if (mongoose.connection.readyState !== 1) {
      return res.status(503).json({ message: 'Password reset requires database connectivity' });
    }

    const user = await User.findOne({
      resetPasswordTokenHash: hashResetToken(token),
      resetPasswordExpiresAt: { $gt: new Date() },
      role: { $ne: 'admin' }
    }).select('+resetPasswordTokenHash +resetPasswordExpiresAt');

    if (!user) {
      return res.status(400).json({ message: 'Reset link is invalid or has expired' });
    }

    user.password = password;
    if (user.authProvider === 'google') {
      user.authProvider = 'local';
    }
    user.resetPasswordTokenHash = null;
    user.resetPasswordExpiresAt = null;
    await user.save();

    return res.json({
      success: true,
      message: 'Password updated successfully. You can now sign in.'
    });
  } catch (error) {
    return res.status(500).json({ message: error.message });
  }
};

// @desc    Submit a data deletion request by email
// @route   POST /api/auth/data-deletion
// @access  Public
const requestDataDeletion = async (req, res) => {
  try {
    const email = String(req.body?.email || '').trim().toLowerCase();
    if (!email || !/^\S+@\S+\.\S+$/.test(email)) {
      return res.status(400).json({ message: 'Please provide a valid email address' });
    }
    const reference = `DEL-${Date.now().toString().slice(-6)}`;

    if (mongoose.connection.readyState === 1) {
      await DataDeletionRequest.create({ reference, email, status: 'pending' });
    } else {
      inMemoryDeletionRequests.unshift({
        _id: reference,
        reference,
        email,
        status: 'pending',
        createdAt: new Date().toISOString()
      });
    }

    console.log(`[Privacy] Data deletion request #${reference} logged for ${email}`);
    return res.status(202).json({
      success: true,
      reference,
      message: `Data deletion request #${reference} received for ${email}. We will process and confirm within 7 business days.`
    });
  } catch (error) {
    return res.status(500).json({ message: error.message });
  }
};

// @desc    List registered non-admin users for Admin dashboard
// @route   GET /api/auth/users
// @access  Admin
const getAdminUsers = async (req, res) => {
  try {
    if (mongoose.connection.readyState !== 1) {
      return res.json([]);
    }
    const users = await User.find({ role: { $ne: 'admin' } })
      .select('name email phone role authProvider ageConsentAcceptedAt termsAcceptedAt marketingOptIn emailOptOut isActive createdAt')
      .sort({ createdAt: -1 })
      .lean();
    return res.json(users);
  } catch (error) {
    return res.status(500).json({ message: error.message });
  }
};

// @desc    List data deletion requests for Admin review
// @route   GET /api/auth/data-deletion
// @access  Admin
const getDataDeletionRequests = async (req, res) => {
  try {
    if (mongoose.connection.readyState === 1) {
      const list = await DataDeletionRequest.find().sort({ createdAt: -1 }).lean();
      return res.json(list);
    }
    return res.json(inMemoryDeletionRequests);
  } catch (error) {
    return res.status(500).json({ message: error.message });
  }
};

// @desc    Complete (anonymize & delete customer) or dismiss a data deletion request
// @route   PATCH /api/auth/data-deletion/:id
// @access  Admin
const processDataDeletionRequest = async (req, res) => {
  try {
    const { id } = req.params;
    const status = req.body?.status === 'dismissed' ? 'dismissed' : 'completed';

    if (mongoose.connection.readyState === 1) {
      const filter = mongoose.Types.ObjectId.isValid(id) ? { _id: id } : { reference: id };
      const reqDoc = await DataDeletionRequest.findOne(filter);
      if (!reqDoc) {
        return res.status(404).json({ message: 'Deletion request not found' });
      }
      if (status === 'completed') {
        const matchedUser = await User.findOne({ email: reqDoc.email, role: { $ne: 'admin' } });
        if (matchedUser) {
          await anonymizeCustomerRecords(matchedUser._id);
        }
      }
      reqDoc.status = status;
      reqDoc.completedAt = new Date();
      reqDoc.processedBy = req.user?.email || 'admin';
      await reqDoc.save();
      return res.json(reqDoc);
    }

    const idx = inMemoryDeletionRequests.findIndex((r) => r._id === id || r.reference === id);
    if (idx === -1) {
      return res.status(404).json({ message: 'Deletion request not found' });
    }
    inMemoryDeletionRequests[idx].status = status;
    inMemoryDeletionRequests[idx].completedAt = new Date().toISOString();
    return res.json(inMemoryDeletionRequests[idx]);
  } catch (error) {
    return res.status(500).json({ message: error.message });
  }
};

module.exports = {
  registerUser,
  loginUser,
  googleLogin,
  getAuthConfig,
  adminLogin,
  getUserProfile,
  unsubscribeEmail,
  deleteMyAccount,
  forgotPassword,
  resetPassword,
  requestDataDeletion,
  getAdminUsers,
  getDataDeletionRequests,
  processDataDeletionRequest,
  hashResetToken,
  inMemoryDeletionRequests
};
