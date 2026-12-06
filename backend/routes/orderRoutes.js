const express = require('express');
const router = express.Router();
const {
  createOrder,
  getOrders,
  getOrderById,
  updateOrderStatus
} = require('../controllers/orderController');
const { protect, optionalAuth, adminOnly } = require('../middleware/authMiddleware');

router.route('/')
  .get(protect, getOrders)
  .post(optionalAuth, createOrder);

router.route('/:id')
  .get(protect, getOrderById);

router.route('/:id/status')
  .patch(protect, adminOnly, updateOrderStatus);

module.exports = router;
