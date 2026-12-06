const mongoose = require('mongoose');

const TransactionSchema = new mongoose.Schema(
  {
    transactionRef: {
      type: String,
      unique: true,
      default: () => `PAY-${Date.now().toString().slice(-8)}-${Math.random().toString(36).slice(2, 6).toUpperCase()}`
    },
    // Foreign key linking back to User collection (nullable for guest checkouts)
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      index: true,
      default: null
    },
    // Lightweight snapshot so transaction history remains fast at scale without cross-collection joins
    userSnapshot: {
      name: { type: String, default: '' },
      phone: { type: String, default: '' },
      email: { type: String, default: '' },
      role: { type: String, default: 'guest' }
    },
    // Foreign key linking to Order collection
    orderId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Order',
      index: true,
      required: [true, 'Transaction must belong to an order']
    },
    orderCode: {
      type: String,
      default: ''
    },
    amount: {
      type: Number,
      required: [true, 'Transaction amount is required'],
      min: 0
    },
    currency: {
      type: String,
      default: 'INR'
    },
    type: {
      type: String,
      enum: ['PAYMENT', 'REFUND', 'COD_COLLECTION'],
      default: 'PAYMENT'
    },
    paymentMethod: {
      type: String,
      enum: ['COD', 'UPI', 'ONLINE'],
      default: 'COD'
    },
    gateway: {
      type: String,
      enum: ['COD', 'UPI_DIRECT', 'RAZORPAY'],
      default: 'COD'
    },
    gatewayOrderId: {
      type: String,
      default: ''
    },
    gatewayPaymentId: {
      type: String,
      default: ''
    },
    gatewaySignature: {
      type: String,
      default: ''
    },
    status: {
      type: String,
      enum: ['PENDING', 'SUCCESS', 'FAILED', 'REFUNDED'],
      default: 'PENDING',
      index: true
    },
    metadata: {
      type: mongoose.Schema.Types.Mixed,
      default: {}
    }
  },
  {
    timestamps: true
  }
);

TransactionSchema.index({ userId: 1, createdAt: -1 });
TransactionSchema.index({ status: 1, createdAt: -1 });

module.exports = mongoose.model('Transaction', TransactionSchema);
