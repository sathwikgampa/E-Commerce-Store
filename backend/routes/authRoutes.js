const express = require('express');
const router = express.Router();
const {
  registerUser,
  loginUser,
  googleLogin,
  getAuthConfig,
  adminLogin,
  getUserProfile
} = require('../controllers/authController');
const { protect, authRateLimit } = require('../middleware/authMiddleware');

const loginLimiter = authRateLimit();

router.get('/config', getAuthConfig);
router.post('/register', loginLimiter, registerUser);
router.post('/login', loginLimiter, loginUser);
router.post('/google', loginLimiter, googleLogin);
router.post('/admin-login', loginLimiter, adminLogin);
router.get('/profile', protect, getUserProfile);

module.exports = router;
