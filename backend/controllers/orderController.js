const Order = require('../models/Order');
const Product = require('../models/Product');
const InventoryTransaction = require('../models/InventoryTransaction');
const Transaction = require('../models/Transaction');
const { inMemoryProducts } = require('./productController');
const { generateOrderId } = require('../utils/helpers');
const { sendOrderConfirmationEmail } = require('../utils/emailService');
const { addInMemoryTransaction } = require('./transactionController');
const mongoose = require('mongoose');

let inMemoryOrders = [];

const resolveOrderUser = (req) => {
  const candidateId = req.user?._id || req.user?.id;
  const userId = candidateId && mongoose.Types.ObjectId.isValid(candidateId) ? candidateId : null;
  const rawUserId = candidateId ? String(candidateId) : null;
  const userSnapshot = {
    name: req.user?.name || req.body?.name || '',
    phone: req.user?.phone || req.body?.phone || '',
    email: req.user?.email || req.body?.email || '',
    role: req.user?.role || 'customer'
  };
  return { userId, rawUserId, userSnapshot };
};

const buildGatewayFromMethod = (paymentMethod) => {
  if (paymentMethod === 'UPI') return 'UPI_DIRECT';
  if (paymentMethod === 'ONLINE') return 'RAZORPAY';
  return 'COD';
};

const COUPON_PERCENTS = {
  STUDENT10: 10,
  KMRFREE: 5
};

const SERVICEABLE_PINCODES = new Set(['503111', '503110', '503114', '503122']);

const computeServerTotals = (verifiedItems, couponCode, deliveryType) => {
  const subtotal = verifiedItems.reduce((sum, it) => sum + it.price * it.quantity, 0);
  const code = couponCode ? String(couponCode).trim().toUpperCase() : '';
  const percent = COUPON_PERCENTS[code] || 0;
  const discountAmount = percent > 0 ? Math.round((subtotal * percent) / 100) : 0;
  const deliveryFee = deliveryType === 'delivery' && subtotal < 500 ? 40 : 0;
  const totalAmount = Math.max(0, subtotal - discountAmount + deliveryFee);
  return {
    couponCode: percent > 0 ? code : null,
    discountAmount,
    deliveryFee,
    totalAmount
  };
};

// @desc    Create new order and linked payment transaction
// @route   POST /api/orders
// @access  Private (authenticated user required)
const createOrder = async (req, res) => {
  try {
    if (!req.user) {
      return res.status(401).json({ message: 'Please sign in to place an order' });
    }

    const { name, phone, address, pincode, deliveryType, couponCode, paymentMethod, items, totalAmount, orderNotes } = req.body;

    if (!Array.isArray(items) || items.length === 0) {
      return res.status(400).json({ message: 'No order items found in request' });
    }

    for (const item of items) {
      const qty = Number(item.quantity);
      const price = Number(item.price);
      if (!Number.isFinite(qty) || qty < 1 || !Number.isFinite(price) || price < 0) {
        return res.status(400).json({ message: 'Invalid item quantity or price' });
      }
    }

    const { userId, rawUserId, userSnapshot } = resolveOrderUser(req);
    const resolvedMethod = paymentMethod || 'COD';
    const resolvedDelivery = deliveryType === 'delivery' ? 'delivery' : 'pickup';
    const safeAddress =
      address && String(address).trim()
        ? String(address).trim()
        : resolvedDelivery === 'pickup'
          ? 'Store Pickup: Station Road, Kamareddy'
          : '';

    if (resolvedDelivery === 'delivery') {
      const normalizedPin = String(pincode || '').trim();
      if (!SERVICEABLE_PINCODES.has(normalizedPin)) {
        return res.status(400).json({
          message: 'Home delivery is currently available only in Kamareddy (503111, 503110, 503114, 503122). Please select Store Pickup.'
        });
      }
      if (!safeAddress) {
        return res.status(400).json({ message: 'Please provide a delivery street address' });
      }
    }

    if (mongoose.connection.readyState === 1) {
      const persistOrderAndTransaction = async (session = null) => {
        const opts = session ? { session } : {};
        const verifiedItems = [];
        const stockAdjustments = [];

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

          if (!productDoc) {
            const unknownErr = new Error(`Product "${item.title || itemRef || 'unknown'}" was not found in the store catalog`);
            unknownErr.statusCode = 400;
            throw unknownErr;
          }

          const qty = Math.max(1, Math.floor(Number(item.quantity) || 1));
          const authoritativePrice = Number(productDoc.price);

          verifiedItems.push({
            product: productDoc._id,
            title: productDoc.title,
            price: authoritativePrice,
            quantity: qty,
            ...(item.image ? { image: item.image } : {})
          });

          stockAdjustments.push({ productDoc, qty, authoritativePrice });
        }

        const orderCode = generateOrderId();
        const pricing = computeServerTotals(verifiedItems, couponCode, resolvedDelivery);

        for (const { productDoc, qty, authoritativePrice } of stockAdjustments) {
          const updatedProduct = await Product.findOneAndUpdate(
            {
              _id: productDoc._id,
              inStock: true,
              stockQuantity: { $gte: qty }
            },
            { $inc: { stockQuantity: -qty } },
            { returnDocument: 'after', ...opts }
          );

          if (!updatedProduct) {
            const stockErr = new Error(`Insufficient stock for "${productDoc.title}"`);
            stockErr.statusCode = 400;
            throw stockErr;
          }

          if (updatedProduct.stockQuantity <= 0 && updatedProduct.inStock) {
            updatedProduct.inStock = false;
            await updatedProduct.save(opts);
          }

          const next = updatedProduct.stockQuantity;
          const prev = next + qty;

          const invTxn = new InventoryTransaction({
            userId,
            product: productDoc._id,
            productIdString: productDoc.slug || String(productDoc._id),
            productTitle: productDoc.title,
            type: 'OUTGOING',
            quantity: qty,
            previousStock: prev,
            newStock: next,
            unitCost: authoritativePrice,
            totalValue: authoritativePrice * qty,
            reason: `Order #${orderCode}`,
            performedBy: userSnapshot.name || 'Customer Checkout'
          });
          await invTxn.save(opts);
        }

        const order = new Order({
          orderId: orderCode,
          user: userId,
          userSnapshot: { name: userSnapshot.name, phone: userSnapshot.phone, email: userSnapshot.email },
          name,
          phone,
          address: safeAddress,
          pincode: pincode || '503111',
          deliveryType: resolvedDelivery,
          deliveryFee: pricing.deliveryFee,
          couponCode: pricing.couponCode,
          discountAmount: pricing.discountAmount,
          orderNotes: orderNotes || '',
          paymentMethod: resolvedMethod,
          items: verifiedItems,
          totalAmount: pricing.totalAmount,
          status: 'Pending',
          pickupVerificationCode: Math.floor(1000 + Math.random() * 9000).toString()
        });
        await order.save(opts);

        const txn = new Transaction({
          userId,
          userSnapshot,
          orderId: order._id,
          orderCode: order.orderId,
          amount: pricing.totalAmount,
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
      sendOrderConfirmationEmail({
        to: userSnapshot.email || phone,
        order: savedOrder,
        emailOptOut: Boolean(req.user?.emailOptOut)
      }).catch(() => {});

      return res.status(201).json(savedOrder);
    }

    // In-memory fallback (enforce catalog match, stock check, and authoritative server pricing)
    const fallbackDeductions = [];
    const verifiedFallbackItems = [];
    for (const item of items) {
      const itemRef = item.product || item.productId;
      const matched = inMemoryProducts.find(
        (p) => (itemRef && (p._id === String(itemRef) || p.slug === String(itemRef))) || (item.title && p.title === item.title)
      );
      if (!matched) {
        return res.status(400).json({ message: `Product "${item.title || itemRef || 'unknown'}" was not found in the store catalog` });
      }
      const qty = Math.max(1, Math.floor(Number(item.quantity) || 1));
      const available = matched.inStock ? (matched.stockQuantity ?? 0) : 0;
      if (available < qty) {
        return res.status(400).json({ message: `Insufficient stock for "${matched.title}"` });
      }
      fallbackDeductions.push({ matched, qty });
      verifiedFallbackItems.push({
        product: matched._id,
        title: matched.title,
        price: Number(matched.price),
        quantity: qty
      });
    }

    const fallbackPricing = computeServerTotals(verifiedFallbackItems, couponCode, resolvedDelivery);

    for (const { matched, qty } of fallbackDeductions) {
      matched.stockQuantity = Math.max(0, (matched.stockQuantity ?? 0) - qty);
      if (matched.stockQuantity <= 0) matched.inStock = false;
    }

    // In-memory fallback
    const fallbackOrderId = generateOrderId();
    const fallbackTxnRef = `PAY-${Date.now().toString().slice(-8)}`;
    const fallbackOrder = {
      ...req.body,
      _id: fallbackOrderId,
      orderId: fallbackOrderId,
      user: rawUserId,
      userSnapshot,
      transactionId: fallbackTxnRef,
      items: verifiedFallbackItems,
      couponCode: fallbackPricing.couponCode,
      discountAmount: fallbackPricing.discountAmount,
      deliveryFee: fallbackPricing.deliveryFee,
      totalAmount: fallbackPricing.totalAmount,
      status: 'Pending',
      createdAt: new Date().toISOString(),
      pickupVerificationCode: Math.floor(1000 + Math.random() * 9000).toString()
    };
    inMemoryOrders.unshift(fallbackOrder);
    addInMemoryTransaction({
      _id: fallbackTxnRef,
      transactionRef: fallbackTxnRef,
      userId: rawUserId,
      userSnapshot,
      orderId: fallbackOrderId,
      orderCode: fallbackOrderId,
      amount: fallbackPricing.totalAmount,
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

// @desc    Cancel a Pending order (customer owner or admin) and restore stock
// @route   PATCH /api/orders/:id/cancel
// @access  Private (owner or admin)
const cancelOrder = async (req, res) => {
  try {
    const { id } = req.params;
    const isAdmin = req.user?.role === 'admin';
    const currentUserId = String(req.user?._id || req.user?.id || '');

    if (mongoose.connection.readyState === 1 && mongoose.Types.ObjectId.isValid(id)) {
      const order = await Order.findById(id);
      if (order) {
        if (!isAdmin && String(order.user || '') !== currentUserId) {
          return res.status(403).json({ message: 'Not authorized to cancel this order' });
        }
        if (order.status !== 'Pending') {
          return res.status(400).json({ message: `Only Pending orders can be cancelled (current status: ${order.status})` });
        }

        for (const item of order.items || []) {
          const qty = Math.max(1, Math.floor(Number(item.quantity) || 1));
          const productDoc = item.product
            ? await Product.findById(item.product)
            : await Product.findOne({ title: item.title });
          if (productDoc) {
            const prev = Number(productDoc.stockQuantity || 0);
            productDoc.stockQuantity = prev + qty;
            productDoc.inStock = productDoc.stockQuantity > 0;
            await productDoc.save();

            await InventoryTransaction.create({
              userId: order.user || null,
              product: productDoc._id,
              productIdString: productDoc.slug || String(productDoc._id),
              productTitle: productDoc.title,
              type: 'INCOMING',
              quantity: qty,
              previousStock: prev,
              newStock: productDoc.stockQuantity,
              unitCost: item.price || productDoc.price || 0,
              totalValue: (item.price || productDoc.price || 0) * qty,
              reason: `Order Cancelled #${order.orderId || order._id}`,
              performedBy: req.user?.name || 'Customer Cancel'
            });
          }
        }

        order.status = 'Cancelled';
        if (order.transactionId) {
          await Transaction.findByIdAndUpdate(order.transactionId, {
            status: order.isPaid ? 'REFUNDED' : 'FAILED'
          });
        }
        const saved = await order.save();
        return res.json(saved);
      }
    }

    const index = inMemoryOrders.findIndex((o) => o._id === id || o.orderId === id);
    if (index !== -1) {
      const target = inMemoryOrders[index];
      if (!isAdmin && String(target.user || '') !== currentUserId) {
        return res.status(403).json({ message: 'Not authorized to cancel this order' });
      }
      if (target.status !== 'Pending') {
        return res.status(400).json({ message: `Only Pending orders can be cancelled (current status: ${target.status})` });
      }

      for (const item of target.items || []) {
        const itemRef = item.product || item.productId;
        const matched = inMemoryProducts.find(
          (p) => (itemRef && (p._id === String(itemRef) || p.slug === String(itemRef))) || (item.title && p.title === item.title)
        );
        if (matched) {
          const qty = Math.max(1, Math.floor(Number(item.quantity) || 1));
          matched.stockQuantity = (matched.stockQuantity ?? 0) + qty;
          matched.inStock = matched.stockQuantity > 0;
        }
      }

      target.status = 'Cancelled';
      return res.json(target);
    }

    return res.status(404).json({ message: 'Order not found' });
  } catch (error) {
    return res.status(400).json({ message: error.message });
  }
};

module.exports = {
  createOrder,
  getOrders,
  getOrderById,
  updateOrderStatus,
  cancelOrder
};
