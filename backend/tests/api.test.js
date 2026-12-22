const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const jwt = require('jsonwebtoken');

const { generateToken, getJwtSecret, generateOrderId } = require('../utils/helpers');
const { persistProductImage } = require('../middleware/uploadMiddleware');
const { createProduct, updateProduct, deleteProduct, getProducts } = require('../controllers/productController');
const {
  registerUser,
  loginUser,
  googleLogin,
  getAuthConfig,
  unsubscribeEmail,
  deleteMyAccount,
  forgotPassword,
  resetPassword,
  requestDataDeletion,
  getAdminUsers,
  getDataDeletionRequests,
  processDataDeletionRequest
} = require('../controllers/authController');
const { protect, adminOnly, authRateLimit } = require('../middleware/authMiddleware');
const { createOrder, getOrders, updateOrderStatus, cancelOrder } = require('../controllers/orderController');
const { getTransactions } = require('../controllers/transactionController');
const { createProductReview, getProductReviews, markReviewHelpful } = require('../controllers/reviewController');
const { getPaymentConfig, verifyRazorpayPayment } = require('../controllers/paymentController');
const {
  sendOrderConfirmationEmail,
  sendLowStockNotification,
  createUnsubscribeToken
} = require('../utils/emailService');

const mockRes = () => {
  const res = {
    statusCode: 200,
    body: null,
    status(code) {
      this.statusCode = code;
      return this;
    },
    json(data) {
      this.body = data;
      return this;
    }
  };
  return res;
};

describe('Helpers & JWT Auth', () => {
  it('generates and verifies JWT tokens without hardcoded secret literals', () => {
    const secret = getJwtSecret();
    assert.ok(secret && secret.length >= 16);
    const token = generateToken('507f1f77bcf86cd799439011', 'customer');
    assert.equal(typeof token, 'string');
    assert.match(generateOrderId(), /^STM-\d{6}$/);

    const adminJwt = generateToken('admin-primary', 'admin');
    const decodedAdmin = jwt.verify(adminJwt, secret);
    const ttlSeconds = decodedAdmin.exp - decodedAdmin.iat;
    assert.equal(ttlSeconds, 24 * 60 * 60);
  });

  it('rejects unauthenticated requests and enforces adminOnly role', async () => {
    const r1 = mockRes();
    let calledNext = false;
    await protect({ headers: {} }, r1, () => {
      calledNext = true;
    });
    assert.equal(calledNext, false);
    assert.equal(r1.statusCode, 401);

    const adminToken = generateToken('admin-primary', 'admin');
    const reqAdmin = { headers: { authorization: `Bearer ${adminToken}` } };
    const r2 = mockRes();
    let adminPassed = false;
    await protect(reqAdmin, r2, () => {
      adminPassed = true;
    });
    assert.equal(adminPassed, true);
    assert.equal(reqAdmin.user.role, 'admin');

    const r3 = mockRes();
    let nonAdminAllowed = false;
    adminOnly({ user: { role: 'customer' } }, r3, () => {
      nonAdminAllowed = true;
    });
    assert.equal(nonAdminAllowed, false);
    assert.equal(r3.statusCode, 403);
  });

  it('blocks self-registration with admin role and enforces customer role', async () => {
    const adminAttempt = mockRes();
    await registerUser(
      { body: { name: 'Attacker', email: 'hack@example.com', password: 'password123', role: 'admin' } },
      adminAttempt
    );
    assert.equal(adminAttempt.statusCode, 403);

    const customerRes = mockRes();
    await registerUser(
      { body: { name: 'Normal Student', email: 'student@example.com', password: 'password123' } },
      customerRes
    );
    assert.equal(customerRes.statusCode, 201);
    assert.equal(customerRes.body.role, 'customer');
  });

  it('rejects offline password bypass on login and enforces auth rate limiting', async () => {
    const loginRes = mockRes();
    await loginUser({ body: { email: 'user@example.com', password: 'any' } }, loginRes);
    assert.equal(loginRes.statusCode, 503);

    const limiter = authRateLimit({ windowMs: 60_000, max: 2 });
    const ipReq = { ip: '10.0.0.99' };
    let passCount = 0;
    limiter(ipReq, mockRes(), () => { passCount += 1; });
    limiter(ipReq, mockRes(), () => { passCount += 1; });
    const blockedRes = mockRes();
    limiter(ipReq, blockedRes, () => { passCount += 1; });
    assert.equal(passCount, 2);
    assert.equal(blockedRes.statusCode, 429);
  });

  it('validates Google Sign-In configuration and verifies Google ID tokens', async () => {
    const prevClientId = process.env.GOOGLE_CLIENT_ID;
    const prevFetch = global.fetch;

    delete process.env.GOOGLE_CLIENT_ID;
    const unconfiguredCfg = mockRes();
    getAuthConfig({}, unconfiguredCfg);
    assert.equal(unconfiguredCfg.body.googleClientId, null);

    const unconfiguredRes = mockRes();
    await googleLogin({ body: { credential: 'tok' } }, unconfiguredRes);
    assert.equal(unconfiguredRes.statusCode, 503);

    process.env.GOOGLE_CLIENT_ID = 'google-client-123.apps.googleusercontent.com';
    const missingTok = mockRes();
    await googleLogin({ body: {} }, missingTok);
    assert.equal(missingTok.statusCode, 400);

    // Reject token minted for a different audience
    global.fetch = async () => ({
      ok: true,
      json: async () => ({
        iss: 'https://accounts.google.com',
        aud: 'wrong-client-id',
        sub: '1234567890',
        email: 'student.google@example.com',
        email_verified: 'true',
        name: 'Google Student'
      })
    });
    const badAudRes = mockRes();
    await googleLogin({ body: { credential: 'tampered-aud-token' } }, badAudRes);
    assert.equal(badAudRes.statusCode, 401);

    // Accept valid verified Google ID token and issue customer JWT
    global.fetch = async () => ({
      ok: true,
      json: async () => ({
        iss: 'https://accounts.google.com',
        aud: 'google-client-123.apps.googleusercontent.com',
        sub: '1234567890',
        email: 'student.google@example.com',
        email_verified: 'true',
        name: 'Google Student'
      })
    });
    const okRes = mockRes();
    await googleLogin({ body: { credential: 'valid-google-token' } }, okRes);
    assert.equal(okRes.statusCode, 200);
    assert.equal(okRes.body.email, 'student.google@example.com');
    assert.equal(okRes.body.role, 'customer');
    assert.ok(okRes.body.token);

    global.fetch = prevFetch;
    if (prevClientId === undefined) delete process.env.GOOGLE_CLIENT_ID;
    else process.env.GOOGLE_CLIENT_ID = prevClientId;
  });
});

describe('Orders, Foreign-Key Transactions & Pickup Verification', () => {
  it('creates an order linked to a Transaction and scopes orders by user', async () => {
    const userA = '507f1f77bcf86cd799439011';
    const userB = '507f1f77bcf86cd799439022';

    const resA = mockRes();
    await createOrder(
      {
        user: { _id: userA, name: 'Student A', phone: '9876543210', email: 'a@example.com', role: 'customer' },
        body: {
          name: 'Student A',
          phone: '9876543210',
          address: 'Station Road',
          paymentMethod: 'UPI',
          totalAmount: 250,
          items: [{ title: 'NCERT Physics Class 12 (Part 1 & 2)', price: 250, quantity: 1 }]
        }
      },
      resA
    );
    assert.equal(resA.statusCode, 201);
    assert.ok(resA.body.transactionId);
    assert.equal(resA.body.user, userA);
    assert.match(resA.body.pickupVerificationCode, /^\d{4}$/);

    const txnsRes = mockRes();
    await getTransactions({ user: { _id: userA, role: 'customer' }, query: {} }, txnsRes);
    assert.equal(txnsRes.statusCode, 200);
    assert.ok(txnsRes.body.some((t) => t.orderId === resA.body._id && t.userId === userA));

    // User B cannot see User A's orders
    const ordersB = mockRes();
    await getOrders({ user: { _id: userB, role: 'customer' }, query: {} }, ordersB);
    assert.equal(ordersB.body.some((o) => o._id === resA.body._id), false);

    // Invalid pickup code is rejected
    const badPickup = mockRes();
    await updateOrderStatus(
      { params: { id: resA.body._id }, body: { status: 'Delivered', pickupVerificationCode: '9999' } },
      badPickup
    );
    assert.equal(badPickup.statusCode, 400);

    // Last 4 digits of customer phone is accepted
    const goodPickup = mockRes();
    await updateOrderStatus(
      { params: { id: resA.body._id }, body: { status: 'Delivered', pickupVerificationCode: '3210' } },
      goodPickup
    );
    assert.equal(goodPickup.statusCode, 200);
    assert.equal(goodPickup.body.status, 'Delivered');

    // Unauthenticated order creation is rejected with HTTP 401
    const unauthOrder = mockRes();
    await createOrder(
      {
        body: {
          name: 'Guest User',
          phone: '9876543210',
          address: 'Station Road, Kamareddy',
          pincode: '503111',
          deliveryType: 'pickup',
          paymentMethod: 'COD',
          totalAmount: 250,
          items: [{ title: 'NCERT Physics Class 12 (Part 1 & 2)', price: 250, quantity: 1 }]
        }
      },
      unauthOrder
    );
    assert.equal(unauthOrder.statusCode, 401);

    // Out-of-zone pincode is rejected for home delivery
    const outOfZone = mockRes();
    await createOrder(
      {
        user: { _id: userA, name: 'Student A', phone: '9876543210', email: 'a@example.com', role: 'customer' },
        body: {
          name: 'Remote User',
          phone: '9876543210',
          address: '123 Outer Road',
          pincode: '110001',
          deliveryType: 'delivery',
          paymentMethod: 'COD',
          totalAmount: 250,
          items: [{ title: 'NCERT Physics Class 12 (Part 1 & 2)', price: 250, quantity: 1 }]
        }
      },
      outOfZone
    );
    assert.equal(outOfZone.statusCode, 400);

    // Oversell is rejected with HTTP 400
    const oversellRes = mockRes();
    await createOrder(
      {
        user: { _id: userA, name: 'Student A', phone: '9876543210', email: 'a@example.com', role: 'customer' },
        body: {
          name: 'Bulk Buyer',
          phone: '9876543210',
          address: 'Station Road, Kamareddy',
          pincode: '503111',
          deliveryType: 'pickup',
          paymentMethod: 'COD',
          totalAmount: 250000,
          items: [{ product: 'tb-1', title: 'NCERT Physics Class 12 (Part 1 & 2)', price: 250, quantity: 999 }]
        }
      },
      oversellRes
    );
    assert.equal(oversellRes.statusCode, 400);
    assert.match(oversellRes.body.message, /Insufficient stock/i);
  });
});

describe('Reviews API', () => {
  it('validates inputs, creates a review, and increments helpfulness', async () => {
    const badRes = mockRes();
    await createProductReview({ params: { id: 'tb-1' }, body: { userName: '', rating: 6, comment: '' } }, badRes);
    assert.equal(badRes.statusCode, 400);

    const createRes = mockRes();
    await createProductReview(
      { params: { id: 'tb-1' }, body: { userName: 'Kiran', rating: 5, title: 'Useful', comment: 'Great print' } },
      createRes
    );
    assert.equal(createRes.statusCode, 201);
    assert.equal(createRes.body.helpfulCount, 0);

    const listRes = mockRes();
    await getProductReviews({ params: { id: 'tb-1' } }, listRes);
    assert.ok(listRes.body.some((r) => r._id === createRes.body._id));

    const helpRes = mockRes();
    await markReviewHelpful({ params: { reviewId: createRes.body._id } }, helpRes);
    assert.equal(helpRes.statusCode, 200);
    assert.equal(helpRes.body.helpfulCount, 1);
  });
});

describe('Payments & Email Service', () => {
  it('returns public payment config without secrets and verifies Razorpay HMAC signature', async () => {
    const cfgRes = mockRes();
    getPaymentConfig({}, cfgRes);
    assert.equal(cfgRes.statusCode, 200);
    assert.equal('keySecret' in cfgRes.body, false);

    const prevId = process.env.RAZORPAY_KEY_ID;
    const prevSecret = process.env.RAZORPAY_KEY_SECRET;
    process.env.RAZORPAY_KEY_ID = 'rzp_test_123';
    process.env.RAZORPAY_KEY_SECRET = 'secret_test_abc';

    // Re-require paymentConfig module cache isn't needed if payment.js reads env once; update exported config for test
    const paymentConfig = require('../config/payment');
    paymentConfig.razorpay.keyId = 'rzp_test_123';
    paymentConfig.razorpay.keySecret = 'secret_test_abc';

    const badSig = mockRes();
    await verifyRazorpayPayment(
      {
        body: {
          razorpay_order_id: 'order_123',
          razorpay_payment_id: 'pay_456',
          razorpay_signature: 'tampered_sig'
        }
      },
      badSig
    );
    assert.equal(badSig.statusCode, 400);

    const validSig = crypto
      .createHmac('sha256', 'secret_test_abc')
      .update('order_123|pay_456')
      .digest('hex');

    const goodSig = mockRes();
    await verifyRazorpayPayment(
      {
        body: {
          razorpay_order_id: 'order_123',
          razorpay_payment_id: 'pay_456',
          razorpay_signature: validSig
        }
      },
      goodSig
    );
    assert.equal(goodSig.statusCode, 200);
    assert.equal(goodSig.body.verified, true);

    process.env.RAZORPAY_KEY_ID = prevId || '';
    process.env.RAZORPAY_KEY_SECRET = prevSecret || '';
    paymentConfig.razorpay.keyId = prevId || '';
    paymentConfig.razorpay.keySecret = prevSecret || '';
  });

  it('logs email notifications safely when SMTP is not configured', async () => {
    const res1 = await sendOrderConfirmationEmail({
      to: 'student@example.com',
      order: { orderId: 'STM-111111', name: 'Raju', totalAmount: 300, items: [] }
    });
    assert.equal(res1.success, true);
    assert.match(res1.unsubscribeUrl, /\/unsubscribe\?token=/);

    const optedOut = await sendOrderConfirmationEmail({
      to: 'student@example.com',
      order: { orderId: 'STM-111111', name: 'Raju', totalAmount: 300, items: [] },
      emailOptOut: true
    });
    assert.match(optedOut.message, /opted out/i);

    const res2 = await sendLowStockNotification({ products: [{ title: 'Book', stockQuantity: 2 }] });
    assert.equal(res2.success, true);
  });

  it('enforces age/terms consent, supports email unsubscribe, and handles data/account deletion', async () => {
    const missingConsent = mockRes();
    await registerUser(
      { body: { name: 'Kid User', email: 'kid@example.com', password: 'password123', ageConsent: false, termsAccepted: true } },
      missingConsent
    );
    assert.equal(missingConsent.statusCode, 400);

    const badUnsub = mockRes();
    await unsubscribeEmail({ query: { token: 'tampered.token' } }, badUnsub);
    assert.equal(badUnsub.statusCode, 400);

    const validToken = createUnsubscribeToken('buyer@example.com');
    const goodUnsub = mockRes();
    await unsubscribeEmail({ query: { token: validToken } }, goodUnsub);
    assert.equal(goodUnsub.statusCode, 200);
    assert.equal(goodUnsub.body.email, 'buyer@example.com');

    const badDel = mockRes();
    await requestDataDeletion({ body: { email: 'not-an-email' } }, badDel);
    assert.equal(badDel.statusCode, 400);

    const goodDel = mockRes();
    await requestDataDeletion({ body: { email: 'buyer@example.com' } }, goodDel);
    assert.equal(goodDel.statusCode, 202);
    assert.match(goodDel.body.reference, /^DEL-\d+$/);

    const unauthAcct = mockRes();
    await deleteMyAccount({}, unauthAcct);
    assert.equal(unauthAcct.statusCode, 401);

    const adminAcct = mockRes();
    await deleteMyAccount({ user: { id: 'admin-primary', role: 'admin' } }, adminAcct);
    assert.equal(adminAcct.statusCode, 403);

    const custAcct = mockRes();
    await deleteMyAccount({ user: { id: 'user-123', role: 'customer' } }, custAcct);
    assert.equal(custAcct.statusCode, 200);
    assert.equal(custAcct.body.success, true);

    // Admin data deletion queue list & status completion
    const delListRes = mockRes();
    await getDataDeletionRequests({}, delListRes);
    assert.equal(delListRes.statusCode, 200);
    assert.ok(delListRes.body.some((r) => r.reference === goodDel.body.reference));

    const processRes = mockRes();
    await processDataDeletionRequest(
      { params: { id: goodDel.body.reference }, body: { status: 'completed' }, user: { email: 'admin@srithirumala.com' } },
      processRes
    );
    assert.equal(processRes.statusCode, 200);
    assert.equal(processRes.body.status, 'completed');

    // Admin users list fallback & password reset validation
    const usersRes = mockRes();
    await getAdminUsers({}, usersRes);
    assert.equal(usersRes.statusCode, 200);
    assert.ok(Array.isArray(usersRes.body));

    const badForgot = mockRes();
    await forgotPassword({ body: { email: 'bad' } }, badForgot);
    assert.equal(badForgot.statusCode, 400);

    const goodForgot = mockRes();
    await forgotPassword({ body: { email: 'student@example.com' } }, goodForgot);
    assert.equal(goodForgot.statusCode, 200);

    const shortReset = mockRes();
    await resetPassword({ body: { token: 'abc', password: '123' } }, shortReset);
    assert.equal(shortReset.statusCode, 400);
  });

  it('cancels a Pending order for owner and restores product stock', async () => {
    const orderRes = mockRes();
    await createOrder(
      {
        user: { _id: 'cust-cancel-1', name: 'Sita', email: 'sita@example.com', role: 'customer' },
        body: {
          name: 'Sita',
          phone: '9876543210',
          deliveryType: 'pickup',
          paymentMethod: 'COD',
          items: [{ product: 'nb-2', title: 'Sri Thirumala Hard Bound Practical Register - 120 Pages', price: 85, quantity: 2 }],
          totalAmount: 170
        }
      },
      orderRes
    );
    assert.equal(orderRes.statusCode, 201);
    const createdId = orderRes.body._id;

    // Cross-user cancel blocked
    const forbiddenRes = mockRes();
    await cancelOrder(
      { params: { id: createdId }, user: { _id: 'other-user', role: 'customer' } },
      forbiddenRes
    );
    assert.equal(forbiddenRes.statusCode, 403);

    // Owner cancels Pending order
    const cancelRes = mockRes();
    await cancelOrder(
      { params: { id: createdId }, user: { _id: 'cust-cancel-1', name: 'Sita', role: 'customer' } },
      cancelRes
    );
    assert.equal(cancelRes.statusCode, 200);
    assert.equal(cancelRes.body.status, 'Cancelled');

    // Second cancel on Cancelled order rejected
    const repeatRes = mockRes();
    await cancelOrder(
      { params: { id: createdId }, user: { _id: 'cust-cancel-1', role: 'customer' } },
      repeatRes
    );
    assert.equal(repeatRes.statusCode, 400);

    // Unknown catalog item is rejected instead of trusting client price
    const fakeItemRes = mockRes();
    await createOrder(
      {
        user: { _id: 'cust-cancel-1', name: 'Sita', role: 'customer' },
        body: {
          name: 'Sita',
          phone: '9876543210',
          deliveryType: 'pickup',
          paymentMethod: 'COD',
          items: [{ product: 'non-existent-id', title: 'Tampered Fake Book', price: 1, quantity: 1 }],
          totalAmount: 1
        }
      },
      fakeItemRes
    );
    assert.equal(fakeItemRes.statusCode, 400);

    // Spoofed upload payload without valid JPEG/PNG/WEBP magic bytes is rejected
    await assert.rejects(
      () =>
        persistProductImage({
          originalname: 'evil.png',
          mimetype: 'image/png',
          buffer: Buffer.from('<script>alert(1)</script>', 'utf8')
        }),
      /Invalid image binary content/i
    );
  });
});

describe('Self-Service Product Management API', () => {
  it('validates required fields, creates, toggles stock, updates, and deletes a product', async () => {
    const missingImg = mockRes();
    await createProduct({ body: { title: 'Test Book', price: 120, image: '' } }, missingImg);
    assert.equal(missingImg.statusCode, 400);

    const badPrice = mockRes();
    await createProduct({ body: { title: 'Test Book', price: 0, image: '/uploads/test.webp' } }, badPrice);
    assert.equal(badPrice.statusCode, 400);

    const createdRes = mockRes();
    await createProduct(
      {
        body: {
          title: 'Organic Chemistry Volume 1',
          price: 340,
          image: '/uploads/chem-vol1.webp',
          inStock: false
        }
      },
      createdRes
    );
    assert.equal(createdRes.statusCode, 201);
    assert.equal(createdRes.body.title, 'Organic Chemistry Volume 1');
    assert.equal(createdRes.body.inStock, false);
    assert.equal(createdRes.body.stockQuantity, 0);

    const id = createdRes.body._id;

    // Toggle back to In Stock -> bumps stockQuantity from 0 so users can buy it
    const toggleRes = mockRes();
    await updateProduct({ params: { id }, body: { inStock: true } }, toggleRes);
    assert.equal(toggleRes.statusCode, 200);
    assert.equal(toggleRes.body.inStock, true);
    assert.ok(toggleRes.body.stockQuantity > 0);

    // Appears in public product list
    const listRes = mockRes();
    await getProducts({ query: {} }, listRes);
    assert.equal(listRes.statusCode, 200);
    assert.ok(listRes.body.some((p) => p._id === id));

    // Delete removes it cleanly
    const delRes = mockRes();
    await deleteProduct({ params: { id } }, delRes);
    assert.equal(delRes.statusCode, 200);

    const afterDelRes = mockRes();
    await getProducts({ query: {} }, afterDelRes);
    assert.equal(afterDelRes.body.some((p) => p._id === id), false);
  });
});
