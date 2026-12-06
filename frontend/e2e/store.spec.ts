import { test, expect } from '@playwright/test';

const API_URL = process.env.E2E_API_URL || 'http://localhost:5000/api';
const ADMIN_EMAIL = process.env.E2E_ADMIN_EMAIL || 'admin@srithirumala.com';
const ADMIN_PASSWORD = process.env.E2E_ADMIN_PASSWORD || 'SriThirumala@2025!';

test.describe('1. Product Discovery & Edge Cases', () => {
  test('supports exact, partial, empty search, category filtering, and price sorting', async ({ page }) => {
    await page.goto('/books');

    const searchInput = page.getByLabel('Search the catalog');
    await expect(searchInput).toBeVisible();

    // Exact match
    await searchInput.fill('NCERT Physics Class 12');
    await expect(page.getByRole('link', { name: /NCERT Physics Class 12/i }).first()).toBeVisible();

    // Partial author match
    await searchInput.fill('Aggarwal');
    await expect(page.getByRole('link', { name: /Quantitative Aptitude/i }).first()).toBeVisible();

    // Invalid / no-match query
    await searchInput.fill('zzz-nonexistent-sku-999');
    await expect(page.getByText(/^0 results$/i)).toBeVisible();

    // Clear search
    await searchInput.fill('');
    await expect(page.getByText(/results$/i)).not.toHaveText('0 results');

    // Category filter + price sorting
    await page.getByRole('button', { name: /Textbooks/i }).click();
    await expect(page).toHaveURL(/category=Textbooks/);

    await page.locator('#catalog-sort').selectOption('price-low');
    const lowCards = await page.locator('section[aria-label="Products"] article').allTextContents();
    expect(lowCards.length).toBeGreaterThan(0);

    await page.locator('#catalog-sort').selectOption('price-high');
    await expect(page.locator('#catalog-sort')).toHaveValue('price-high');

    // Quick View dialog opens centered within viewport and can be closed
    const firstCard = page.locator('section[aria-label="Products"] article').first();
    await firstCard.hover();
    await firstCard.getByRole('button', { name: /quick view/i }).click();
    const dialog = page.getByRole('dialog');
    await expect(dialog).toBeVisible();
    const box = await dialog.boundingBox();
    expect(box).not.toBeNull();
    expect(box!.x).toBeGreaterThan(0);
    expect(box!.y).toBeGreaterThan(0);
    await dialog.getByRole('button', { name: /close/i }).click();
    await expect(dialog).toBeHidden();
  });
});

test.describe('2. Cart & Inventory Logic', () => {
  test('adds items, updates quantity, persists across reload, and removes items', async ({ page }) => {
    await page.goto('/book/tb-1');
    await expect(page.getByRole('heading', { name: /NCERT Physics Class 12/i })).toBeVisible();

    await page.getByRole('button', { name: /add to cart/i }).click();
    await page.goto('/cart');

    await expect(page.getByRole('heading', { name: 'Your cart' })).toBeVisible();
    await expect(page.getByText(/NCERT Physics Class 12/i)).toBeVisible();

    // Increase quantity 1 -> 2 and verify persistence across reload
    await page.getByRole('button', { name: /increase quantity of/i }).click();
    await expect(page.locator('output')).toHaveText('2');
    await expect(page.getByText('₹500').first()).toBeVisible();

    await page.reload();
    await expect(page.locator('output')).toHaveText('2');

    // Decrease quantity 2 -> 1
    await page.getByRole('button', { name: /decrease quantity of/i }).click();
    await expect(page.locator('output')).toHaveText('1');

    // Remove item -> empty cart state
    await page.getByRole('button', { name: /remove .* from cart/i }).click();
    await expect(page.getByRole('heading', { name: /your cart is empty/i })).toBeVisible();
  });

  test('enforces inventory stock cap so user cannot exceed available stock', async ({ page, request }) => {
    const prodRes = await request.get(`${API_URL}/products/bag-2`);
    const product = await prodRes.json();
    const stockLimit = Number(product.stockQuantity ?? 10);

    await page.goto('/book/bag-2');
    const incBtn = page.getByRole('button', { name: /increase quantity/i });

    for (let i = 1; i < stockLimit; i++) {
      if (await incBtn.isDisabled()) break;
      await incBtn.click();
    }

    await expect(incBtn).toBeDisabled();
    const selectedQty = Number(await page.locator('output').first().textContent());
    expect(selectedQty).toBeLessThanOrEqual(stockLimit);
  });
});

test.describe('3. Checkout & Local Delivery Validation (COD Only)', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/book/tb-1');
    await page.getByRole('button', { name: /add to cart/i }).click();

    // Unauthenticated user clicking checkout is redirected to /login and returned after sign-up
    await page.goto('/checkout');
    await expect(page).toHaveURL(/\/login/);
    const uniqueEmail = `qa.checkout.${Date.now()}@example.com`;
    await page.getByRole('tab', { name: /create account/i }).click();
    await page.getByLabel(/full name/i).fill('QA Checkout Buyer');
    await page.getByLabel(/email address/i).fill(uniqueEmail);
    await page.getByLabel(/^password/i).fill('QaPass@123');
    await page.getByRole('button', { name: /create account/i }).click();
    await expect(page).toHaveURL(/\/checkout/);
  });

  test('validates required fields, Kamareddy pincodes, and calculates coupon + delivery fees', async ({ page }) => {
    await page.goto('/cart');

    // Apply STUDENT10 (10% off ₹250 = ₹25 off -> ₹225)
    await page.locator('#coupon').fill('STUDENT10');
    await page.getByRole('button', { name: 'Apply' }).click();
    await expect(page.getByText(/STUDENT10 · 10% off/i)).toBeVisible();

    await page.goto('/checkout');

    // Trigger empty form validation
    await page.getByRole('button', { name: /place order/i }).click();
    await expect(page.getByRole('alert')).toContainText(/highlighted/i);

    // Invalid phone & out-of-zone pincode on Home delivery
    await page.getByText('Home delivery').click();
    await page.getByLabel(/full name/i).fill('Ravi Kumar');
    await page.getByLabel(/mobile number/i).fill('12345');
    await page.getByLabel(/pincode/i).fill('110001');
    await page.getByLabel(/delivery address/i).fill('12-34 Station Road, Kamareddy');
    await page.getByRole('button', { name: /place order/i }).click();

    await expect(page.getByText(/10-digit Indian mobile number/i)).toBeVisible();
    await expect(page.getByText(/Home delivery is currently available only in Kamareddy/i)).toBeVisible();

    // Valid Kamareddy pincode (503111) + delivery fee check: ₹250 - ₹25 + ₹40 = ₹265
    await page.getByLabel(/pincode/i).fill('503111');
    const summary = page.getByRole('complementary');
    await expect(summary.getByText('₹40', { exact: true })).toBeVisible();
    await expect(summary.getByText('₹265', { exact: true })).toBeVisible();

    // Switch to Store pickup (Free -> ₹225)
    await page.locator('label', { hasText: 'Store pickup' }).click();
    await expect(summary.getByText('₹225', { exact: true })).toBeVisible();
  });

  test('completes full COD checkout and renders order confirmation', async ({ page }) => {
    await page.goto('/checkout');

    await page.getByLabel(/full name/i).fill('QA COD Buyer');
    await page.getByLabel(/mobile number/i).fill('9876543210');
    await page.getByLabel(/address or landmark|delivery address/i).fill('H.No 4-2-11, Near Bus Stand, Kamareddy');
    await page.getByLabel(/pincode/i).fill('503111');
    await page.locator('label', { hasText: 'Store pickup' }).click();
    await page.getByText('Cash', { exact: true }).click();

    const [orderResponse] = await Promise.all([
      page.waitForResponse((res) => res.url().includes('/api/orders') && res.request().method() === 'POST'),
      page.getByRole('button', { name: /place order/i }).click(),
    ]);

    expect(orderResponse.status()).toBe(201);
    const createdOrder = await orderResponse.json();
    expect(createdOrder.paymentMethod).toBe('COD');

    await expect(page.getByRole('heading', { name: /Thank you, QA COD Buyer/i })).toBeVisible();
    await expect(page.getByText(/Pickup verification code/i)).toBeVisible();
  });
});

test.describe('4. Inventory & Order State Sync', () => {
  test('COD order deducts stock, appears in user account, and verifies in admin dashboard', async ({ page, request }) => {
    const uniqueEmail = `qa.${Date.now()}@example.com`;
    await page.goto('/login');
    await page.getByRole('tab', { name: /create account/i }).click();
    await page.getByLabel(/full name/i).fill('QA Sync Student');
    await page.getByLabel(/email address/i).fill(uniqueEmail);
    await page.getByLabel(/^password/i).fill('QaPass@123');
    await page.getByRole('button', { name: /create account/i }).click();
    await expect(page).toHaveURL(/\/account/);

    const beforeProd = await (await request.get(`${API_URL}/products/tb-1`)).json();
    const initialStock = Number(beforeProd.stockQuantity ?? 0);

    await page.goto('/book/tb-1');
    await page.getByRole('button', { name: /increase quantity/i }).click();
    await page.getByRole('button', { name: /add to cart/i }).click();
    await page.goto('/checkout');

    await page.getByLabel(/mobile number/i).fill('9876543210');
    await page.getByLabel(/address or landmark|delivery address/i).fill('College Road, Kamareddy');
    await page.getByLabel(/pincode/i).fill('503111');
    await page.getByText('Cash', { exact: true }).click();

    const [orderRes] = await Promise.all([
      page.waitForResponse((r) => r.url().includes('/api/orders') && r.request().method() === 'POST'),
      page.getByRole('button', { name: /place order/i }).click(),
    ]);
    expect(orderRes.status()).toBe(201);
    const order = await orderRes.json();

    const afterProd = await (await request.get(`${API_URL}/products/tb-1`)).json();
    expect(Number(afterProd.stockQuantity)).toBe(initialStock - 2);

    await page.goto('/account');
    await expect(page.getByText(/NCERT Physics Class 12/i).first()).toBeVisible();

    await page.goto('/admin/login');
    await page.getByLabel(/administrator id or email/i).fill(ADMIN_EMAIL);
    await page.getByLabel(/^password$/i).fill(ADMIN_PASSWORD);
    await page.getByRole('button', { name: /sign in/i }).click();
    await expect(page).toHaveURL(/\/admin/);

    await expect(page.getByText('QA Sync Student').first()).toBeVisible();
    const row = page.locator('li', { hasText: 'QA Sync Student' }).first();
    await row.getByRole('button', { name: /verify & hand over/i }).click();
    await page.getByLabel(/pickup token or last 4 digits/i).fill(order.pickupVerificationCode || '3210');
    await page.getByRole('button', { name: /confirm handover/i }).click();
    await expect(page.getByText(/handed over/i)).toBeVisible();
  });
});

test.describe('5. Security, Route Protection & Input Sanitization', () => {
  test('blocks unauthenticated access to admin routes and cross-user order access', async ({ page, request }) => {
    await page.goto('/admin');
    await expect(page).toHaveURL(/\/admin\/login/);

    await page.goto('/admin/inventory');
    await expect(page).toHaveURL(/\/admin\/login/);

    const adminApiRes = await request.get(`${API_URL}/inventory/stats`);
    expect(adminApiRes.status()).toBe(401);

    // Unauthenticated users cannot access /checkout UI or POST /api/orders API
    await page.goto('/checkout');
    await expect(page).toHaveURL(/\/login/);

    const guestOrderRes = await request.post(`${API_URL}/orders`, {
      data: {
        name: 'Guest Attacker',
        phone: '9876543210',
        address: 'Kamareddy',
        paymentMethod: 'COD',
        totalAmount: 250,
        items: [{ title: 'NCERT Physics Class 12 (Part 1 & 2)', price: 250, quantity: 1 }],
      },
    });
    expect(guestOrderRes.status()).toBe(401);

    const escRes = await request.post(`${API_URL}/auth/register`, {
      data: { name: 'Bad Actor', email: `bad.${Date.now()}@example.com`, password: 'password123', role: 'admin' },
    });
    expect(escRes.status()).toBe(403);

    const regA = await request.post(`${API_URL}/auth/register`, {
      data: { name: 'User A', email: `ua.${Date.now()}@example.com`, password: 'password123' },
    });
    const { token: tokenA } = await regA.json();

    const orderARes = await request.post(`${API_URL}/orders`, {
      headers: { Authorization: `Bearer ${tokenA}` },
      data: {
        name: 'User A',
        phone: '9876543210',
        address: 'Kamareddy',
        paymentMethod: 'COD',
        totalAmount: 250,
        items: [{ title: 'NCERT Physics Class 12 (Part 1 & 2)', price: 250, quantity: 1 }],
      },
    });
    const orderA = await orderARes.json();

    const regB = await request.post(`${API_URL}/auth/register`, {
      data: { name: 'User B', email: `ub.${Date.now()}@example.com`, password: 'password123' },
    });
    const { token: tokenB } = await regB.json();

    const crossRes = await request.get(`${API_URL}/orders/${orderA._id}`, {
      headers: { Authorization: `Bearer ${tokenB}` },
    });
    expect(crossRes.status()).toBe(403);
  });

  test('neutralizes script payloads in search and checkout inputs (no XSS execution)', async ({ page }) => {
    let dialogTriggered = false;
    page.on('dialog', async (dialog) => {
      dialogTriggered = true;
      await dialog.dismiss();
    });

    const xssPayload = '<img src=x onerror=alert("xss")>';
    await page.goto('/books');
    await page.getByLabel('Search the catalog').fill(xssPayload);
    expect(dialogTriggered).toBe(false);

    await page.goto('/book/tb-1');
    await page.getByRole('button', { name: /add to cart/i }).click();
    await page.goto('/checkout');
    await expect(page).toHaveURL(/\/login/);
    await page.getByRole('tab', { name: /create account/i }).click();
    await page.getByLabel(/full name/i).fill('QA XSS Buyer');
    await page.getByLabel(/email address/i).fill(`qa.xss.${Date.now()}@example.com`);
    await page.getByLabel(/^password/i).fill('QaPass@123');
    await page.getByRole('button', { name: /create account/i }).click();
    await expect(page).toHaveURL(/\/checkout/);

    await page.getByLabel(/full name/i).fill(`QA XSS ${xssPayload}`);
    await page.getByLabel(/mobile number/i).fill('9876543210');
    await page.getByLabel(/address or landmark|delivery address/i).fill(`Station Road ${xssPayload}`);
    await page.getByLabel(/pincode/i).fill('503111');
    await page.getByRole('button', { name: /place order/i }).click();

    await expect(page.getByRole('heading', { name: /Thank you/i })).toBeVisible();
    expect(dialogTriggered).toBe(false);
  });
});
