const express = require('express');
const router = express.Router();
const {
  createOrder,
  getOrders,
  getOrderById,
  updateOrderStatus,
  cancelOrder
} = require('../controllers/orderController');
const { protect, adminOnly, authRateLimit } = require('../middleware/authMiddleware');

const orderLimiter = authRateLimit({ windowMs: 15 * 60 * 1000, max: 30 });

router.route('/')
  .get(protect, getOrders)
  .post(protect, orderLimiter, createOrder);

router.route('/:id')
  .get(protect, getOrderById);

router.route('/:id/status')
  .patch(protect, adminOnly, updateOrderStatus);

router.route('/:id/cancel')
  .patch(protect, cancelOrder);

module.exports = router;
