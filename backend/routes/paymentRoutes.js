const express = require('express');
const router = express.Router();
const {
  getPaymentConfig,
  createRazorpayOrder,
  verifyRazorpayPayment
} = require('../controllers/paymentController');
const { protect, authRateLimit } = require('../middleware/authMiddleware');

const paymentLimiter = authRateLimit({ windowMs: 15 * 60 * 1000, max: 30 });

router.get('/config', getPaymentConfig);
router.post('/create-order', protect, paymentLimiter, createRazorpayOrder);
router.post('/verify', protect, paymentLimiter, verifyRazorpayPayment);

module.exports = router;
