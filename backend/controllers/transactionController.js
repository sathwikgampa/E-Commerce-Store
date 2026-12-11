const Transaction = require('../models/Transaction');
const Order = require('../models/Order');
const mongoose = require('mongoose');

let inMemoryTransactions = [];

const addInMemoryTransaction = (txn) => {
  inMemoryTransactions.unshift(txn);
};

// @desc    Get all transactions (filterable by userId foreign key, status, paymentMethod, type)
// @route   GET /api/transactions
// @access  Admin / Public (scoped via query params)
const getTransactions = async (req, res) => {
  try {
    const status = typeof req.query.status === 'string' ? req.query.status : '';
    const paymentMethod = typeof req.query.paymentMethod === 'string' ? req.query.paymentMethod : '';
    const type = typeof req.query.type === 'string' ? req.query.type : '';
    const userId = typeof req.query.userId === 'string' ? req.query.userId : '';
    const isAdmin = req.user?.role === 'admin';
    const currentUserId = req.user?._id || req.user?.id;
    const scopedUserId = isAdmin ? userId : currentUserId;

    if (mongoose.connection.readyState === 1) {
      const filter = {};
      if (scopedUserId) {
        if (!mongoose.Types.ObjectId.isValid(scopedUserId)) {
          return res.json([]);
        }
        filter.userId = scopedUserId;
      }
      if (status) filter.status = status;
      if (paymentMethod) filter.paymentMethod = paymentMethod;
      if (type) filter.type = type;

      const transactions = await Transaction.find(filter)
        .populate('userId', 'name email phone role')
        .populate('orderId', 'orderId totalAmount status deliveryType')
        .sort({ createdAt: -1 });

      return res.json(transactions);
    }

    let filtered = [...inMemoryTransactions];
    if (scopedUserId) filtered = filtered.filter((t) => String(t.userId) === String(scopedUserId));
    if (status) filtered = filtered.filter((t) => t.status === status);
    if (paymentMethod) filtered = filtered.filter((t) => t.paymentMethod === paymentMethod);
    if (type) filtered = filtered.filter((t) => t.type === type);
    res.json(filtered);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// @desc    Get logged-in user's transactions via JWT userId foreign key
// @route   GET /api/transactions/my
// @access  Private
const getMyTransactions = async (req, res) => {
  try {
    const currentUserId = req.user?._id || req.user?.id;
    if (!currentUserId) {
      return res.status(401).json({ message: 'User context missing' });
    }

    if (mongoose.connection.readyState === 1 && mongoose.Types.ObjectId.isValid(currentUserId)) {
      const transactions = await Transaction.find({ userId: currentUserId })
        .populate('orderId', 'orderId totalAmount status deliveryType')
        .sort({ createdAt: -1 });
      return res.json(transactions);
    }

    res.json(inMemoryTransactions.filter((t) => String(t.userId) === String(currentUserId)));
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// @desc    Get single transaction by Mongo _id or transactionRef
// @route   GET /api/transactions/:id
// @access  Public / Admin
const getTransactionById = async (req, res) => {
  try {
    const { id } = req.params;
    const isAdmin = req.user?.role === 'admin';
    const currentUserId = String(req.user?._id || req.user?.id || '');

    if (mongoose.connection.readyState === 1) {
      const query = mongoose.Types.ObjectId.isValid(id)
        ? { _id: id }
        : { transactionRef: id };
      const transaction = await Transaction.findOne(query)
        .populate('userId', 'name email phone role')
        .populate('orderId', 'orderId totalAmount status deliveryType items');
      if (transaction) {
        const ownerId = String(transaction.userId?._id || transaction.userId || '');
        if (!isAdmin && ownerId !== currentUserId) {
          return res.status(403).json({ message: 'Not authorized to view this transaction' });
        }
        return res.json(transaction);
      }
    }

    const found = inMemoryTransactions.find((t) => t._id === id || t.transactionRef === id);
    if (found) {
      if (!isAdmin && String(found.userId || '') !== currentUserId) {
        return res.status(403).json({ message: 'Not authorized to view this transaction' });
      }
      return res.json(found);
    }

    res.status(404).json({ message: 'Transaction not found' });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// @desc    Update transaction status and sync parent Order payment state
// @route   PATCH /api/transactions/:id/status
// @access  Admin
const updateTransactionStatus = async (req, res) => {
  try {
    const { id } = req.params;
    const { status, gatewayPaymentId, gatewaySignature } = req.body;

    if (mongoose.connection.readyState === 1) {
      const query = mongoose.Types.ObjectId.isValid(id)
        ? { _id: id }
        : { transactionRef: id };
      const transaction = await Transaction.findOne(query);
      if (!transaction) {
        return res.status(404).json({ message: 'Transaction not found' });
      }

      if (status) transaction.status = status;
      if (gatewayPaymentId) transaction.gatewayPaymentId = gatewayPaymentId;
      if (gatewaySignature) transaction.gatewaySignature = gatewaySignature;

      const updated = await transaction.save();

      if (updated.orderId && updated.status === 'SUCCESS') {
        await Order.findByIdAndUpdate(updated.orderId, {
          isPaid: true,
          paidAt: new Date(),
          paymentResult: {
            id: updated.gatewayPaymentId || updated.transactionRef,
            status: updated.status,
            update_time: new Date().toISOString()
          }
        });
      }

      return res.json(updated);
    }

    const idx = inMemoryTransactions.findIndex((t) => t._id === id || t.transactionRef === id);
    if (idx !== -1) {
      if (status) inMemoryTransactions[idx].status = status;
      if (gatewayPaymentId) inMemoryTransactions[idx].gatewayPaymentId = gatewayPaymentId;
      return res.json(inMemoryTransactions[idx]);
    }

    res.status(404).json({ message: 'Transaction not found' });
  } catch (error) {
    res.status(400).json({ message: error.message });
  }
};

module.exports = {
  getTransactions,
  getMyTransactions,
  getTransactionById,
  updateTransactionStatus,
  addInMemoryTransaction
};
