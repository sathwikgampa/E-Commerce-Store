const express = require('express');
const router = express.Router();
const {
  registerUser,
  loginUser,
  googleLogin,
  getAuthConfig,
  adminLogin,
  getUserProfile,
  unsubscribeEmail,
  deleteMyAccount,
  requestDataDeletion
} = require('../controllers/authController');
const { protect, authRateLimit } = require('../middleware/authMiddleware');

const loginLimiter = authRateLimit();

router.get('/config', getAuthConfig);
router.post('/register', loginLimiter, registerUser);
router.post('/login', loginLimiter, loginUser);
router.post('/google', loginLimiter, googleLogin);
router.post('/admin-login', loginLimiter, adminLogin);
router.get('/profile', protect, getUserProfile);
router.route('/unsubscribe').get(unsubscribeEmail).post(unsubscribeEmail);
router.delete('/account', protect, deleteMyAccount);
router.post('/data-deletion', loginLimiter, requestDataDeletion);

module.exports = router;
