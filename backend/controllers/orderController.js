const Order = require('../models/Order');
const Product = require('../models/Product');
const InventoryTransaction = require('../models/InventoryTransaction');
const Transaction = require('../models/Transaction');
const { generateOrderId } = require('../utils/helpers');
const { sendOrderConfirmationEmail } = require('../utils/emailService');
const { addInMemoryTransaction } = require('./transactionController');
const mongoose = require('mongoose');

let inMemoryOrders = [];

const resolveOrderUser = (req) => {
  const candidateId = req.user?._id || req.user?.id || req.body?.userId || req.body?.user;
  const userId = candidateId && mongoose.Types.ObjectId.isValid(candidateId) ? candidateId : null;
  const userSnapshot = {
    name: req.user?.name || req.body?.name || '',
    phone: req.user?.phone || req.body?.phone || '',
    email: req.user?.email || req.body?.email || '',
    role: req.user?.role || (userId ? 'customer' : 'guest')
  };
  return { userId, userSnapshot };
};

const buildGatewayFromMethod = (paymentMethod) => {
  if (paymentMethod === 'UPI') return 'UPI_DIRECT';
  if (paymentMethod === 'ONLINE') return 'RAZORPAY';
  return 'COD';
};

// @desc    Create new order and linked payment transaction
// @route   POST /api/orders
// @access  Public (attaches userId FK automatically if authenticated)
const createOrder = async (req, res) => {
  try {
    const { name, phone, address, pincode, deliveryType, deliveryFee, couponCode, discountAmount, paymentMethod, items, totalAmount, orderNotes } = req.body;

    if (!items || items.length === 0) {
      return res.status(400).json({ message: 'No order items found in request' });
    }

    const { userId, userSnapshot } = resolveOrderUser(req);
    const resolvedMethod = paymentMethod || 'COD';

    if (mongoose.connection.readyState === 1) {
      const orderPayload = {
        user: userId,
        userSnapshot: { name: userSnapshot.name, phone: userSnapshot.phone, email: userSnapshot.email },
        name,
        phone,
        address,
        pincode: pincode || '503111',
        deliveryType: deliveryType || 'pickup',
        deliveryFee: deliveryFee || 0,
        couponCode: couponCode || null,
        discountAmount: discountAmount || 0,
        orderNotes: orderNotes || '',
        paymentMethod: resolvedMethod,
        items,
        totalAmount,
        status: 'Pending',
        pickupVerificationCode: Math.floor(1000 + Math.random() * 9000).toString()
      };

      const persistOrderAndTransaction = async (session = null) => {
        const opts = session ? { session } : {};
        const order = new Order(orderPayload);
        await order.save(opts);

        // Deduct product stock and log OUTGOING inventory transactions atomically
        for (const item of items) {
          const itemRef = item.product || item.productId;
          let productDoc = null;
          if (itemRef && mongoose.Types.ObjectId.isValid(itemRef)) {
            productDoc = await Product.findById(itemRef).session(session);
          } else if (itemRef) {
            productDoc = await Product.findOne({ slug: String(itemRef) }).session(session);
          }
          if (!productDoc && item.title) {
            productDoc = await Product.findOne({ title: item.title }).session(session);
          }

          if (productDoc) {
            const qty = Math.max(1, Number(item.quantity) || 1);
            const prev = productDoc.stockQuantity || 0;
            const next = Math.max(0, prev - qty);
            productDoc.stockQuantity = next;
            productDoc.inStock = next > 0;
            await productDoc.save(opts);

            const invTxn = new InventoryTransaction({
              userId,
              product: productDoc._id,
              productIdString: productDoc.slug || String(productDoc._id),
              productTitle: productDoc.title,
              type: 'OUTGOING',
              quantity: qty,
              previousStock: prev,
              newStock: next,
              unitCost: item.price || productDoc.price,
              totalValue: (item.price || productDoc.price) * qty,
              reason: `Order #${order.orderId}`,
              performedBy: userSnapshot.name || 'Customer Checkout'
            });
            await invTxn.save(opts);
          }
        }

        const txn = new Transaction({
          userId,
          userSnapshot,
          orderId: order._id,
          orderCode: order.orderId,
          amount: totalAmount,
          currency: 'INR',
          type: resolvedMethod === 'COD' ? 'COD_COLLECTION' : 'PAYMENT',
          paymentMethod: resolvedMethod,
          gateway: buildGatewayFromMethod(resolvedMethod),
          status: 'PENDING'
        });
        await txn.save(opts);

        order.transactionId = txn._id;
        await order.save(opts);
        return order;
      };

      let savedOrder;
      const session = await mongoose.startSession();
      try {
        await session.withTransaction(async () => {
          savedOrder = await persistOrderAndTransaction(session);
        });
      } catch (txnErr) {
        const isStandalone = txnErr?.code === 20 || /Transaction numbers are only allowed/i.test(txnErr?.message || '');
        if (!isStandalone) throw txnErr;
        savedOrder = await persistOrderAndTransaction(null);
      } finally {
        await session.endSession();
      }

      // Trigger asynchronous email confirmation
      sendOrderConfirmationEmail({ to: userSnapshot.email || phone, order: savedOrder }).catch(() => {});

      return res.status(201).json(savedOrder);
    }

    // In-memory fallback
    const fallbackOrderId = generateOrderId();
    const fallbackTxnRef = `PAY-${Date.now().toString().slice(-8)}`;
    const fallbackOrder = {
      ...req.body,
      _id: fallbackOrderId,
      orderId: fallbackOrderId,
      user: userId,
      userSnapshot,
      transactionId: fallbackTxnRef,
      status: 'Pending',
      createdAt: new Date().toISOString(),
      pickupVerificationCode: Math.floor(1000 + Math.random() * 9000).toString()
    };
    inMemoryOrders.unshift(fallbackOrder);
    addInMemoryTransaction({
      _id: fallbackTxnRef,
      transactionRef: fallbackTxnRef,
      userId,
      userSnapshot,
      orderId: fallbackOrderId,
      orderCode: fallbackOrderId,
      amount: totalAmount,
      currency: 'INR',
      type: resolvedMethod === 'COD' ? 'COD_COLLECTION' : 'PAYMENT',
      paymentMethod: resolvedMethod,
      gateway: buildGatewayFromMethod(resolvedMethod),
      status: 'PENDING',
      createdAt: new Date().toISOString()
    });
    res.status(201).json(fallbackOrder);
  } catch (error) {
    res.status(400).json({ message: error.message });
  }
};

const isValidPickupCode = (order, providedCode) => {
  if (!providedCode) return false;
  const trimmed = String(providedCode).trim();
  const phoneDigits = String(order.phone || '').replace(/\D/g, '');
  const phoneLast4 = phoneDigits.slice(-4);
  return (
    (order.pickupVerificationCode && trimmed === String(order.pickupVerificationCode)) ||
    (phoneLast4.length === 4 && trimmed === phoneLast4)
  );
};

// @desc    Get all orders (admin sees all or ?userId=; customers see only their own)
// @route   GET /api/orders
// @access  Private
const getOrders = async (req, res) => {
  try {
    const { userId } = req.query;
    const isAdmin = req.user?.role === 'admin';
    const currentUserId = req.user?._id || req.user?.id;
    const scopedUserId = isAdmin ? userId : currentUserId;

    if (mongoose.connection.readyState === 1) {
      const filter = {};
      if (scopedUserId) {
        if (!mongoose.Types.ObjectId.isValid(scopedUserId)) {
          return res.json([]);
        }
        filter.user = scopedUserId;
      }
      const orders = await Order.find(filter)
        .populate('user', 'name email phone role')
        .populate('transactionId', 'transactionRef status paymentMethod gateway amount')
        .sort({ createdAt: -1 });
      return res.json(orders.length > 0 || scopedUserId ? orders : inMemoryOrders);
    }

    const filtered = scopedUserId
      ? inMemoryOrders.filter((o) => String(o.user) === String(scopedUserId))
      : inMemoryOrders;
    res.json(filtered);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// @desc    Get order by ID
// @route   GET /api/orders/:id
// @access  Private (owner or admin)
const getOrderById = async (req, res) => {
  try {
    const { id } = req.params;
    const isAdmin = req.user?.role === 'admin';
    const currentUserId = String(req.user?._id || req.user?.id || '');

    if (mongoose.connection.readyState === 1 && mongoose.Types.ObjectId.isValid(id)) {
      const order = await Order.findById(id);
      if (order) {
        if (!isAdmin && String(order.user || '') !== currentUserId) {
          return res.status(403).json({ message: 'Not authorized to view this order' });
        }
        return res.json(order);
      }
    }

    const found = inMemoryOrders.find((o) => o._id === id || o.orderId === id);
    if (found) {
      if (!isAdmin && String(found.user || '') !== currentUserId) {
        return res.status(403).json({ message: 'Not authorized to view this order' });
      }
      return res.json(found);
    }

    res.status(404).json({ message: 'Order not found' });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// @desc    Update order status (Pickup verification or delivery complete)
// @route   PATCH /api/orders/:id/status
// @access  Admin
const updateOrderStatus = async (req, res) => {
  try {
    const { id } = req.params;
    const { status, pickupVerificationCode } = req.body;

    if (mongoose.connection.readyState === 1 && mongoose.Types.ObjectId.isValid(id)) {
      const order = await Order.findById(id);
      if (order) {
        if (pickupVerificationCode !== undefined && !isValidPickupCode(order, pickupVerificationCode)) {
          return res.status(400).json({ message: 'Invalid pickup verification code or phone digits' });
        }
        order.status = status || order.status;
        if (status === 'Delivered') {
          order.deliveredAt = new Date();
          order.isPaid = true;
          order.paidAt = order.paidAt || new Date();
          if (order.transactionId) {
            await Transaction.findByIdAndUpdate(order.transactionId, { status: 'SUCCESS' });
          }
        }
        const updated = await order.save();
        return res.json(updated);
      }
    }

    const index = inMemoryOrders.findIndex((o) => o._id === id || o.orderId === id);
    if (index !== -1) {
      if (pickupVerificationCode !== undefined && !isValidPickupCode(inMemoryOrders[index], pickupVerificationCode)) {
        return res.status(400).json({ message: 'Invalid pickup verification code or phone digits' });
      }
      inMemoryOrders[index].status = status;
      if (status === 'Delivered') inMemoryOrders[index].deliveredAt = new Date().toISOString();
      return res.json(inMemoryOrders[index]);
    }

    res.status(404).json({ message: 'Order not found' });
  } catch (error) {
    res.status(400).json({ message: error.message });
  }
};

module.exports = {
  createOrder,
  getOrders,
  getOrderById,
  updateOrderStatus
};
