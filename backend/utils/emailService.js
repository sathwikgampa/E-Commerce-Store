// Email notification service backed by Nodemailer SMTP when configured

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

const sendOrderConfirmationEmail = async ({ to, order }) => {
  const orderRef = order.orderId || order._id;
  console.log(`[EmailService] Preparing order confirmation for: ${to}`);
  console.log(`[EmailService] Order #${orderRef} - Total: INR ${order.totalAmount}`);

  const isEmailRecipient = typeof to === 'string' && /\S+@\S+\.\S+/.test(to);
  const transporter = getTransporter();

  if (transporter && isEmailRecipient) {
    try {
      const itemsHtml = (order.items || [])
        .map((it) => `<li>${it.quantity} × ${it.title} — ₹${it.price * it.quantity}</li>`)
        .join('');

      await transporter.sendMail({
        from: process.env.SMTP_FROM || `"Sri Thirumala Store" <${process.env.SMTP_USER}>`,
        to,
        subject: `Order Confirmed #${orderRef} — Sri Thirumala Store`,
        html: `
          <h2>Thank you for your order, ${order.name}!</h2>
          <p>Order Reference: <strong>#${orderRef}</strong></p>
          ${order.pickupVerificationCode ? `<p>Pickup Code: <strong>${order.pickupVerificationCode}</strong></p>` : ''}
          <ul>${itemsHtml}</ul>
          <p><strong>Total: ₹${order.totalAmount}</strong> (${order.paymentMethod || 'COD'})</p>
          <p>Sri Thirumala Book &amp; Stationery Store, Station Road, Kamareddy.</p>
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
        .map((p) => `<li>${p.title} — ${p.stockQuantity ?? 0} left (threshold ${p.lowStockThreshold ?? 10})</li>`)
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

module.exports = {
  sendOrderConfirmationEmail,
  sendLowStockNotification
};
