// Email notification service backed by Nodemailer SMTP when configured
const crypto = require('crypto');
const { getJwtSecret } = require('./helpers');

const createUnsubscribeToken = (email) => {
  const normalized = String(email || '').trim().toLowerCase();
  const payload = Buffer.from(normalized, 'utf8').toString('base64url');
  const sig = crypto.createHmac('sha256', getJwtSecret()).update(payload).digest('base64url');
  return `${payload}.${sig}`;
};

const verifyUnsubscribeToken = (token) => {
  if (!token || typeof token !== 'string' || !token.includes('.')) return null;
  const [payload, sig] = token.split('.');
  if (!payload || !sig) return null;
  const expected = crypto.createHmac('sha256', getJwtSecret()).update(payload).digest('base64url');
  const a = Buffer.from(sig, 'utf8');
  const b = Buffer.from(expected, 'utf8');
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
  return Buffer.from(payload, 'base64url').toString('utf8');
};

const escapeHtml = (value) =>
  String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');

const getClientOrigin = () => {
  const configured =
    process.env.CLIENT_URL ||
    (process.env.CORS_ORIGINS || 'http://localhost:5173').split(',')[0] ||
    'http://localhost:5173';
  return String(configured).trim().replace(/\/+$/, '');
};

const buildUnsubscribeUrl = (email) => {
  const token = createUnsubscribeToken(email);
  return `${getClientOrigin()}/unsubscribe?token=${encodeURIComponent(token)}`;
};

const getTransporter = () => {
  if (!process.env.SMTP_HOST || !process.env.SMTP_USER || !process.env.SMTP_PASS) {
    return null;
  }

  let nodemailer;
  try {
    nodemailer = require('nodemailer');
  } catch {
    return null;
  }

  const port = Number(process.env.SMTP_PORT) || 587;
  return nodemailer.createTransport({
    host: process.env.SMTP_HOST,
    port,
    secure: port === 465,
    auth: {
      user: process.env.SMTP_USER,
      pass: process.env.SMTP_PASS
    }
  });
};

const sendOrderConfirmationEmail = async ({ to, order, emailOptOut = false }) => {
  const orderRef = order.orderId || order._id;
  if (emailOptOut) {
    return { success: true, message: 'Skipped email send (customer opted out of emails)' };
  }
  console.log(`[EmailService] Preparing order confirmation for: ${to}`);
  console.log(`[EmailService] Order #${orderRef} - Total: INR ${order.totalAmount}`);

  const isEmailRecipient = typeof to === 'string' && /\S+@\S+\.\S+/.test(to);
  const transporter = getTransporter();
  const unsubscribeUrl = isEmailRecipient ? buildUnsubscribeUrl(to) : '';

  if (transporter && isEmailRecipient) {
    try {
      const itemsHtml = (order.items || [])
        .map((it) => `<li>${Number(it.quantity) || 1} × ${escapeHtml(it.title)} — ₹${Number(it.price) * Number(it.quantity)}</li>`)
        .join('');

      await transporter.sendMail({
        from: process.env.SMTP_FROM || `"Sri Thirumala Store" <${process.env.SMTP_USER}>`,
        to,
        headers: {
          'List-Unsubscribe': `<${unsubscribeUrl}>`,
          'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click'
        },
        subject: `Order Confirmed #${escapeHtml(orderRef)} — Sri Thirumala Store`,
        html: `
          <h2>Thank you for your order, ${escapeHtml(order.name)}!</h2>
          <p>Order Reference: <strong>#${escapeHtml(orderRef)}</strong></p>
          ${order.pickupVerificationCode ? `<p>Pickup Code: <strong>${escapeHtml(order.pickupVerificationCode)}</strong></p>` : ''}
          <ul>${itemsHtml}</ul>
          <p><strong>Total: ₹${Number(order.totalAmount)}</strong> (${escapeHtml(order.paymentMethod || 'COD')})</p>
          <p>Sri Thirumala Book &amp; Stationery Store, Station Road, Kamareddy.</p>
          <hr />
          <p style="font-size:12px;color:#555;">
            Do not want to receive email updates from us?
            <a href="${escapeHtml(unsubscribeUrl)}">Unsubscribe or manage email preferences</a>.
          </p>
        `
      });
      return { success: true, message: 'Email sent successfully' };
    } catch (err) {
      console.error('[EmailService] Error sending email:', err.message);
      return { success: false, error: err.message };
    }
  }

  return {
    success: true,
    unsubscribeUrl,
    message: transporter
      ? 'Skipped SMTP send (no customer email address provided)'
      : 'Mock email logged successfully (No SMTP configured)'
  };
};

const sendLowStockNotification = async ({ products }) => {
  console.log(`[EmailService] Low Stock Alert: ${products.length} items below minimum threshold`);
  const transporter = getTransporter();
  const adminEmail = process.env.ADMIN_EMAIL;

  if (transporter && adminEmail && products.length > 0) {
    try {
      const rows = products
        .map((p) => `<li>${escapeHtml(p.title)} — ${Number(p.stockQuantity ?? 0)} left (threshold ${Number(p.lowStockThreshold ?? 10)})</li>`)
        .join('');
      await transporter.sendMail({
        from: process.env.SMTP_FROM || `"Sri Thirumala Alerts" <${process.env.SMTP_USER}>`,
        to: adminEmail,
        subject: `Low Stock Alert (${products.length} items) — Sri Thirumala Store`,
        html: `<h3>Items requiring restock:</h3><ul>${rows}</ul>`
      });
      return { success: true, count: products.length };
    } catch (err) {
      console.error('[EmailService] Error sending low stock alert:', err.message);
      return { success: false, error: err.message };
    }
  }

  return { success: true, count: products.length };
};

const sendPasswordResetEmail = async ({ to, name, resetToken }) => {
  const resetUrl = `${getClientOrigin()}/login?mode=reset&token=${encodeURIComponent(resetToken)}`;
  console.log(`[EmailService] Password reset requested for: ${to}`);
  const transporter = getTransporter();

  if (transporter && to) {
    try {
      await transporter.sendMail({
        from: process.env.SMTP_FROM || `"Sri Thirumala Store" <${process.env.SMTP_USER}>`,
        to,
        subject: 'Reset your password — Sri Thirumala Store',
        html: `
          <h2>Password Reset Request</h2>
          <p>Hi ${escapeHtml(name || 'Customer')},</p>
          <p>We received a request to reset your Sri Thirumala Store password. This link expires in 30 minutes:</p>
          <p><a href="${escapeHtml(resetUrl)}">Reset Password</a></p>
          <p>If you did not request this, you can safely ignore this email.</p>
        `
      });
      return { success: true, sent: true };
    } catch (err) {
      console.error('[EmailService] Error sending password reset email:', err.message);
      return { success: false, error: err.message };
    }
  }

  console.log(`[EmailService] Password reset link (dev/no-SMTP): ${resetUrl}`);
  return { success: true, sent: false };
};

module.exports = {
  sendOrderConfirmationEmail,
  sendLowStockNotification,
  sendPasswordResetEmail,
  createUnsubscribeToken,
  verifyUnsubscribeToken,
  buildUnsubscribeUrl
};
