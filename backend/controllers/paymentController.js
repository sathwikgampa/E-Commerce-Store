const crypto = require('crypto');
const mongoose = require('mongoose');
const paymentConfig = require('../config/payment');
const Order = require('../models/Order');
const Transaction = require('../models/Transaction');

const isRazorpayConfigured = () =>
  Boolean(paymentConfig.razorpay.keyId && paymentConfig.razorpay.keySecret);

// @desc    Get public payment configuration (never exposes keySecret)
// @route   GET /api/payments/config
// @access  Public
const getPaymentConfig = (req, res) => {
  res.json({
    razorpayEnabled: isRazorpayConfigured(),
    keyId: paymentConfig.razorpay.keyId || null,
    currency: paymentConfig.razorpay.currency,
    upiId: paymentConfig.storeUpi.upiId,
    merchantName: paymentConfig.storeUpi.merchantName,
    allowedMethods: paymentConfig.allowedMethods
  });
};

const isOrderOwnerOrAdmin = (orderDoc, req) => {
  if (req.user?.role === 'admin') return true;
  const currentUserId = String(req.user?._id || req.user?.id || '');
  return Boolean(currentUserId && orderDoc?.user && String(orderDoc.user) === currentUserId);
};

// @desc    Create a Razorpay order and link gatewayOrderId to Transaction
// @route   POST /api/payments/create-order
// @access  Private (owner or admin)
const createRazorpayOrder = async (req, res) => {
  try {
    const { amount, orderId, receipt } = req.body;
    let numericAmount = Number(amount);

    if (orderId && mongoose.connection.readyState === 1 && mongoose.Types.ObjectId.isValid(orderId)) {
      const orderDoc = await Order.findById(orderId);
      if (!orderDoc) {
        return res.status(404).json({ message: 'Order not found' });
      }
      if (!isOrderOwnerOrAdmin(orderDoc, req)) {
        return res.status(403).json({ message: 'Not authorized to initiate payment for this order' });
      }
      numericAmount = Number(orderDoc.totalAmount);
    }

    if (!Number.isFinite(numericAmount) || numericAmount <= 0) {
      return res.status(400).json({ message: 'Valid positive amount is required' });
    }

    if (!isRazorpayConfigured()) {
      return res.status(503).json({
        message: 'Razorpay is not configured on the server. Set RAZORPAY_KEY_ID and RAZORPAY_KEY_SECRET in backend/.env.'
      });
    }

    const authHeader = Buffer.from(
      `${paymentConfig.razorpay.keyId}:${paymentConfig.razorpay.keySecret}`
    ).toString('base64');

    const rzpRes = await fetch('https://api.razorpay.com/v1/orders', {
      method: 'POST',
      headers: {
        Authorization: `Basic ${authHeader}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        amount: Math.round(numericAmount * 100), // INR paise
        currency: paymentConfig.razorpay.currency,
        receipt: receipt || `stm_${Date.now()}`
      })
    });

    const rzpData = await rzpRes.json();
    if (!rzpRes.ok) {
      return res.status(rzpRes.status).json({
        message: rzpData?.error?.description || 'Failed to create Razorpay order'
      });
    }

    if (orderId && mongoose.connection.readyState === 1 && mongoose.Types.ObjectId.isValid(orderId)) {
      await Transaction.findOneAndUpdate(
        { orderId },
        { gateway: 'RAZORPAY', gatewayOrderId: rzpData.id }
      );
    }

    res.status(201).json({
      id: rzpData.id,
      amount: rzpData.amount,
      currency: rzpData.currency,
      keyId: paymentConfig.razorpay.keyId
    });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// @desc    Verify Razorpay HMAC-SHA256 payment signature & mark Order/Transaction paid
// @route   POST /api/payments/verify
// @access  Private (owner or admin)
const verifyRazorpayPayment = async (req, res) => {
  try {
    const {
      razorpay_order_id,
      razorpay_payment_id,
      razorpay_signature,
      orderId
    } = req.body;

    if (!razorpay_order_id || !razorpay_payment_id || !razorpay_signature) {
      return res.status(400).json({ message: 'Missing Razorpay verification fields' });
    }

    if (!isRazorpayConfigured()) {
      return res.status(503).json({ message: 'Razorpay is not configured on the server' });
    }

    if (mongoose.connection.readyState === 1 && orderId && mongoose.Types.ObjectId.isValid(orderId)) {
      const targetOrder = await Order.findById(orderId);
      if (!targetOrder) {
        return res.status(404).json({ message: 'Order not found' });
      }
      if (!isOrderOwnerOrAdmin(targetOrder, req)) {
        return res.status(403).json({ message: 'Not authorized to verify payment for this order' });
      }
    }

    const expectedSignature = crypto
      .createHmac('sha256', paymentConfig.razorpay.keySecret)
      .update(`${razorpay_order_id}|${razorpay_payment_id}`)
      .digest('hex');

    const expectedBuf = Buffer.from(expectedSignature, 'utf8');
    const actualBuf = Buffer.from(String(razorpay_signature), 'utf8');
    const signatureValid =
      expectedBuf.length === actualBuf.length && crypto.timingSafeEqual(expectedBuf, actualBuf);

    if (!signatureValid) {
      if (orderId && mongoose.connection.readyState === 1 && mongoose.Types.ObjectId.isValid(orderId)) {
        await Transaction.findOneAndUpdate({ orderId }, { status: 'FAILED' });
      }
      return res.status(400).json({ message: 'Invalid payment signature' });
    }

    if (mongoose.connection.readyState === 1) {
      const txnFilter = orderId && mongoose.Types.ObjectId.isValid(orderId)
        ? { orderId }
        : { gatewayOrderId: razorpay_order_id };

      const existingTxn = await Transaction.findOne(txnFilter);
      if (existingTxn?.gatewayOrderId && existingTxn.gatewayOrderId !== razorpay_order_id) {
        return res.status(400).json({ message: 'Razorpay order ID mismatch' });
      }

      const updatedTxn = await Transaction.findOneAndUpdate(
        txnFilter,
        {
          gateway: 'RAZORPAY',
          gatewayOrderId: razorpay_order_id,
          gatewayPaymentId: razorpay_payment_id,
          gatewaySignature: razorpay_signature,
          status: 'SUCCESS'
        },
        { returnDocument: 'after' }
      );

      const targetOrderId = orderId || updatedTxn?.orderId;
      if (targetOrderId && mongoose.Types.ObjectId.isValid(targetOrderId)) {
        const orderDoc = await Order.findById(targetOrderId);
        if (orderDoc && !isOrderOwnerOrAdmin(orderDoc, req)) {
          return res.status(403).json({ message: 'Not authorized to verify payment for this order' });
        }
        await Order.findByIdAndUpdate(targetOrderId, {
          isPaid: true,
          paidAt: new Date(),
          status: 'Confirmed',
          paymentMethod: 'ONLINE',
          paymentResult: {
            id: razorpay_payment_id,
            status: 'SUCCESS',
            update_time: new Date().toISOString()
          }
        });
      }
    }

    res.json({ verified: true, paymentId: razorpay_payment_id });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

module.exports = {
  getPaymentConfig,
  createRazorpayOrder,
  verifyRazorpayPayment
};
