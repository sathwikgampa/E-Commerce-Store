const express = require('express');
const router = express.Router();
const {
  createOrder,
  getOrders,
  getOrderById,
  updateOrderStatus,
  cancelOrder
} = require('../controllers/orderController');
const { protect, adminOnly } = require('../middleware/authMiddleware');

router.route('/')
  .get(protect, getOrders)
  .post(protect, createOrder);

router.route('/:id')
  .get(protect, getOrderById);

router.route('/:id/status')
  .patch(protect, adminOnly, updateOrderStatus);

router.route('/:id/cancel')
  .patch(protect, cancelOrder);

module.exports = router;
