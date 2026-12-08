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
  forgotPassword,
  resetPassword,
  requestDataDeletion,
  getAdminUsers,
  getDataDeletionRequests,
  processDataDeletionRequest
} = require('../controllers/authController');
const { protect, adminOnly, authRateLimit } = require('../middleware/authMiddleware');

const loginLimiter = authRateLimit();

router.get('/config', getAuthConfig);
router.post('/register', loginLimiter, registerUser);
router.post('/login', loginLimiter, loginUser);
router.post('/google', loginLimiter, googleLogin);
router.post('/admin-login', loginLimiter, adminLogin);
router.post('/forgot-password', loginLimiter, forgotPassword);
router.post('/reset-password', loginLimiter, resetPassword);
router.get('/profile', protect, getUserProfile);
router.get('/users', protect, adminOnly, getAdminUsers);
router.route('/unsubscribe').get(unsubscribeEmail).post(unsubscribeEmail);
router.delete('/account', protect, deleteMyAccount);
router.route('/data-deletion')
  .get(protect, adminOnly, getDataDeletionRequests)
  .post(loginLimiter, requestDataDeletion);
router.patch('/data-deletion/:id', protect, adminOnly, processDataDeletionRequest);

module.exports = router;
