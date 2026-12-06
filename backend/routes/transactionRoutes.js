const express = require('express');
const router = express.Router();
const {
  getTransactions,
  getMyTransactions,
  getTransactionById,
  updateTransactionStatus
} = require('../controllers/transactionController');
const { protect, adminOnly } = require('../middleware/authMiddleware');

router.get('/', protect, getTransactions);
router.get('/my', protect, getMyTransactions);
router.get('/:id', protect, getTransactionById);
router.patch('/:id/status', protect, adminOnly, updateTransactionStatus);

module.exports = router;
