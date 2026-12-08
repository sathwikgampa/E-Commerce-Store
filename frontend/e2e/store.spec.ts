import { test, expect } from '@playwright/test';

const API_URL = process.env.E2E_API_URL || 'http://localhost:5000/api';
const ADMIN_EMAIL = process.env.E2E_ADMIN_EMAIL || 'admin@srithirumala.com';
const ADMIN_PASSWORD = process.env.E2E_ADMIN_PASSWORD || 'SriThirumala@2025!';

async function registerOnLoginPage(page: import('@playwright/test').Page, name: string) {
  await expect(page).toHaveURL(/\/login/);
  const uniqueEmail = `qa.${Date.now()}.${Math.floor(Math.random() * 1000)}@example.com`;
  await page.getByRole('tab', { name: /create account/i }).click();
  await page.getByLabel(/full name/i).fill(name);
  await page.getByLabel(/email address/i).fill(uniqueEmail);
  await page.getByLabel(/^password/i).fill('QaPass@123');
  await page.getByLabel(/18 years old/i).check();
  await page.getByLabel(/i agree to the/i).check();
  await page.getByRole('button', { name: /create account/i }).click();
}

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
  test('adds items as guest, updates quantity, persists across reload, and removes items', async ({ page }) => {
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
    // Amazon-style flow: guest adds to cart first, then signs in when proceeding to buy
    await page.goto('/book/tb-1');
    await page.getByRole('button', { name: /add to cart/i }).click();
    await page.goto('/cart');
    await page.getByRole('link', { name: /proceed to buy/i }).click();
    await registerOnLoginPage(page, 'QA Checkout Buyer');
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
    await page.locator('label', { hasText: 'Store pickup' }).click();
    await page.getByLabel(/pickup note|delivery address/i).fill('H.No 4-2-11, Near Bus Stand, Kamareddy');
    await page.getByText('Cash', { exact: true }).click();
    await page.getByLabel(/i agree to the/i).check();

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
    await page.goto('/login');
    await registerOnLoginPage(page, 'QA Sync Student');
    await expect(page).toHaveURL(/\/account/);

    const beforeProd = await (await request.get(`${API_URL}/products/tb-1`)).json();
    const initialStock = Number(beforeProd.stockQuantity ?? 0);

    await page.goto('/book/tb-1');
    await page.getByRole('button', { name: /increase quantity/i }).click();
    await page.getByRole('button', { name: /add to cart/i }).click();
    await page.goto('/checkout');

    await page.getByLabel(/mobile number/i).fill('9876543210');
    await page.getByLabel(/pickup note|delivery address/i).fill('College Road, Kamareddy');
    await page.getByText('Cash', { exact: true }).click();
    await page.getByLabel(/i agree to the/i).check();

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
    await page.goto('/cart');
    await page.getByRole('link', { name: /proceed to buy/i }).click();
    await registerOnLoginPage(page, 'QA XSS Buyer');
    await expect(page).toHaveURL(/\/checkout/);

    await page.getByLabel(/full name/i).fill(`QA XSS ${xssPayload}`);
    await page.getByLabel(/mobile number/i).fill('9876543210');
    await page.getByLabel(/pickup note|delivery address/i).fill(`Station Road ${xssPayload}`);
    await page.getByLabel(/i agree to the/i).check();
    await page.getByRole('button', { name: /place order/i }).click();

    await expect(page.getByRole('heading', { name: /Thank you/i })).toBeVisible();
    expect(dialogTriggered).toBe(false);
  });
});

test.describe('6. Mobile Responsiveness, Immediate Browse & Amazon-Style Checkout Auth', () => {
  test.use({ viewport: { width: 390, height: 844 } });

  test('lets guest browse categories and add to cart on mobile, then requires login on Proceed to buy', async ({ page }) => {
    // 1. Entering landing page & browsing categories immediately without login
    await page.goto('/');
    const hasLandingOverflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth);
    expect(hasLandingOverflow).toBe(false);

    await page.getByRole('link', { name: /browse by category/i }).click();
    await page.locator('#categories a', { hasText: 'Textbooks' }).click();
    await expect(page).toHaveURL(/\/books\?category=Textbooks/);

    // 2. Mobile category strip lets guest switch categories in 1 tap
    const mobileCatNav = page.getByRole('navigation', { name: 'Browse categories' });
    await expect(mobileCatNav).toBeVisible();
    await mobileCatNav.getByRole('button', { name: /All categories/i }).click();
    await expect(page).toHaveURL(/\/books$/);

    const hasCatalogOverflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth);
    expect(hasCatalogOverflow).toBe(false);

    // 3. Mobile Quick View button is visible, centered in 390px viewport, and closeable
    const firstCard = page.locator('section[aria-label="Products"] article').first();
    await firstCard.getByRole('button', { name: /quick view/i }).click();
    const dialog = page.getByRole('dialog');
    await expect(dialog).toBeVisible();
    const box = await dialog.boundingBox();
    expect(box).not.toBeNull();
    expect(box!.x).toBeGreaterThanOrEqual(0);
    expect(box!.y).toBeGreaterThanOrEqual(0);
    expect(box!.x + box!.width).toBeLessThanOrEqual(390);
    await dialog.getByRole('button', { name: /close/i }).click();
    await expect(dialog).toBeHidden();

    // 4. Guest can add to cart freely without login, then is prompted to sign in (with Google option) on Proceed to buy
    await firstCard.getByRole('button', { name: /add .* to cart/i }).click();
    await page.goto('/cart');
    await expect(page.getByRole('heading', { name: 'Your cart' })).toBeVisible();
    await page.getByRole('link', { name: /proceed to buy/i }).click();
    await expect(page).toHaveURL(/\/login/);
    await expect(page.getByRole('separator')).toBeVisible();
    await registerOnLoginPage(page, 'QA Mobile Buyer');
    await expect(page).toHaveURL(/\/checkout/);
  });
});

test.describe('7. Legal Policies, Cookie Consent & Data Deletion', () => {
  test('renders cookie banner, policy pages, and allows account deletion', async ({ page }) => {
    await page.goto('/home');
    const cookieRegion = page.getByRole('region', { name: /cookie and storage preferences/i });
    await expect(cookieRegion).toBeVisible();
    await cookieRegion.getByRole('button', { name: /essential only/i }).click();
    await expect(cookieRegion).toBeHidden();

    for (const [path, title] of [
      ['/privacy', /Privacy Policy/i],
      ['/terms', /Terms of Service/i],
      ['/refund-policy', /Refund & Return Policy/i],
      ['/cookie-policy', /Cookie & Storage Policy/i],
    ] as const) {
      await page.goto(path);
      await expect(page.getByRole('heading', { name: title })).toBeVisible();
    }

    // Account self-deletion flow
    await page.goto('/login');
    await registerOnLoginPage(page, 'QA Delete Buyer');
    await expect(page).toHaveURL(/\/account/);
    await page.getByRole('tab', { name: /account/i }).click();
    await page.getByRole('button', { name: /delete my account/i }).click();
    await page.getByRole('button', { name: /confirm deletion/i }).click();
    await expect(page.getByText(/Sign in to sync your orders/i)).toBeVisible();
  });
});

test.describe('8. Password Reset UI, Self-Serve Order Cancel & Admin Users Tab', () => {
  test('supports forgot-password request, pending order cancellation, and admin users & privacy tab', async ({ page }) => {
    // 1. Forgot password request form
    await page.goto('/login');
    await page.getByRole('button', { name: /forgot password\?/i }).click();
    await expect(page.getByRole('heading', { name: /reset your password/i })).toBeVisible();
    await page.getByLabel(/email address/i).fill('student@example.com');
    await page.getByRole('button', { name: /send reset link/i }).click();
    await expect(page.getByRole('status')).toContainText(/if an account exists/i);
    await page.getByRole('button', { name: /back to sign in/i }).click();

    // 2. Customer creates an order and cancels it from /account
    await registerOnLoginPage(page, 'QA Cancel Buyer');
    await expect(page).toHaveURL(/\/account/);
    await page.goto('/book/nb-2');
    await page.getByRole('button', { name: /add to cart/i }).click();
    await page.goto('/checkout');
    await page.getByLabel(/mobile number/i).fill('9876543210');
    await page.getByText('Cash', { exact: true }).click();
    await page.getByLabel(/i agree to the/i).check();
    await Promise.all([
      page.waitForResponse((r) => r.url().includes('/api/orders') && r.request().method() === 'POST'),
      page.getByRole('button', { name: /place order/i }).click(),
    ]);

    await page.goto('/account');
    await page.getByRole('button', { name: /cancel order/i }).first().click();
    await page.getByRole('button', { name: /confirm cancellation/i }).click();
    await expect(page.getByText('Cancelled').first()).toBeVisible();

    // 3. Submit data deletion request & verify Admin Users & Privacy tab displays it
    await page.goto('/privacy');
    await page.getByLabel(/registered email address/i).fill('qa-deletion@example.com');
    await page.getByRole('button', { name: /request data deletion/i }).click();
    await expect(page.getByText(/deletion request #DEL-/i).first()).toBeVisible();

    await page.goto('/admin/login');
    await page.getByLabel(/administrator id or email/i).fill(ADMIN_EMAIL);
    await page.getByLabel(/^password$/i).fill(ADMIN_PASSWORD);
    await page.getByRole('button', { name: /sign in/i }).click();
    await expect(page).toHaveURL(/\/admin/);
    await page.getByRole('tab', { name: /users & privacy/i }).click();
    await expect(page.getByText('qa-deletion@example.com')).toBeVisible();
    await page.getByRole('button', { name: /complete & redact pii/i }).first().click();
    await expect(page.getByText('completed').first()).toBeVisible();
  });
});
