import React, { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import axios from 'axios';
import { CheckCircle2, MailX, ShieldCheck, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { API_URL } from '../config/api';
import { STORE } from '../components/landing/landingData';
import { Breadcrumb } from '../components/ui/Breadcrumb';
import { Button, buttonClasses } from '../components/ui/Button';
import { Field, Input } from '../components/ui/Field';
import { openCookieSettings } from '../lib/cookieConsent';
import { cn } from '../lib/utils';

export type PolicyKind = 'privacy' | 'terms' | 'refund' | 'cookies' | 'unsubscribe';

const POLICY_NAV: { kind: Exclude<PolicyKind, 'unsubscribe'>; to: string; label: string }[] = [
  { kind: 'privacy', to: '/privacy', label: 'Privacy Policy' },
  { kind: 'terms', to: '/terms', label: 'Terms of Service' },
  { kind: 'refund', to: '/refund-policy', label: 'Refund Policy' },
  { kind: 'cookies', to: '/cookie-policy', label: 'Cookie Policy' },
];

const LegalPolicyPage: React.FC<{ kind: PolicyKind }> = ({ kind }) => {
  const [searchParams] = useSearchParams();
  const [delEmail, setDelEmail] = useState('');
  const [delLoading, setDelLoading] = useState(false);
  const [delRef, setDelRef] = useState<string | null>(null);

  const [unsubEmail, setUnsubEmail] = useState('');
  const [unsubStatus, setUnsubStatus] = useState<'idle' | 'loading' | 'done' | 'error'>('idle');
  const [unsubMsg, setUnsubMsg] = useState('');

  const token = searchParams.get('token');

  useEffect(() => {
    if (kind !== 'unsubscribe' || !token) return;
    setUnsubStatus('loading');
    axios
      .get<{ email?: string; message?: string }>(`${API_URL}/auth/unsubscribe`, { params: { token } })
      .then((res) => {
        setUnsubStatus('done');
        setUnsubMsg(res.data?.message || 'You have been unsubscribed from optional store emails.');
      })
      .catch(() => {
        setUnsubStatus('error');
        setUnsubMsg('That unsubscribe link is invalid or expired. Enter your email below instead.');
      });
  }, [kind, token]);

  const handleDataDeletionRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!/^\S+@\S+\.\S+$/.test(delEmail.trim())) {
      toast.error('Please enter a valid email address');
      return;
    }
    setDelLoading(true);
    try {
      const res = await axios.post<{ reference?: string; message?: string }>(`${API_URL}/auth/data-deletion`, {
        email: delEmail.trim(),
      });
      setDelRef(res.data?.reference || 'RECEIVED');
      toast.success('Deletion request submitted', { description: res.data?.message });
      setDelEmail('');
    } catch {
      toast.error('Could not submit request right now. Please contact us directly by phone or WhatsApp.');
    } finally {
      setDelLoading(false);
    }
  };

  const handleManualUnsubscribe = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!/^\S+@\S+\.\S+$/.test(unsubEmail.trim())) {
      toast.error('Please enter a valid email address');
      return;
    }
    setUnsubStatus('loading');
    try {
      const res = await axios.post<{ message?: string }>(`${API_URL}/auth/unsubscribe`, { email: unsubEmail.trim() });
      setUnsubStatus('done');
      setUnsubMsg(res.data?.message || 'You have been unsubscribed.');
      setUnsubEmail('');
    } catch {
      setUnsubStatus('error');
      setUnsubMsg('Could not process unsubscribe right now. Please try again.');
    }
  };

  const titles: Record<PolicyKind, string> = {
    privacy: 'Privacy Policy',
    terms: 'Terms of Service',
    refund: 'Refund & Return Policy',
    cookies: 'Cookie & Storage Policy',
    unsubscribe: 'Email Preferences & Unsubscribe',
  };

  return (
    <div className="mx-auto max-w-store px-5 pb-20 pt-6 sm:px-8 lg:px-12">
      <Breadcrumb items={[{ label: 'Home', href: '/home' }, { label: titles[kind] }]} />

      <div className="mt-6 grid gap-10 lg:grid-cols-[15rem_1fr] lg:gap-12">
        <nav aria-label="Store policies" className="lg:sticky lg:top-24 lg:self-start">
          <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-store-charcoal-light">
            Legal &amp; Policies
          </p>
          <ul className="mt-3 flex gap-2 overflow-x-auto pb-1 hide-scrollbar lg:flex-col lg:gap-1">
            {POLICY_NAV.map((item) => (
              <li key={item.to} className="shrink-0">
                <Link
                  to={item.to}
                  aria-current={kind === item.kind ? 'page' : undefined}
                  className={cn(
                    'block rounded-lg px-3 py-2 text-[14px] font-medium transition-colors',
                    kind === item.kind
                      ? 'bg-store-charcoal text-white'
                      : 'text-store-charcoal-light hover:bg-store-accent-dark hover:text-store-charcoal'
                  )}
                >
                  {item.label}
                </Link>
              </li>
            ))}
            <li className="shrink-0">
              <Link
                to="/unsubscribe"
                aria-current={kind === 'unsubscribe' ? 'page' : undefined}
                className={cn(
                  'block rounded-lg px-3 py-2 text-[14px] font-medium transition-colors',
                  kind === 'unsubscribe'
                    ? 'bg-store-charcoal text-white'
                    : 'text-store-charcoal-light hover:bg-store-accent-dark hover:text-store-charcoal'
                )}
              >
                Email Unsubscribe
              </Link>
            </li>
          </ul>
        </nav>

        <article className="max-w-reading space-y-8 text-[15px] leading-[1.75] text-store-charcoal-light">
          <header className="border-b border-store-line pb-6">
            <h1 className="font-serif text-[34px] font-semibold tracking-tight text-store-charcoal sm:text-[42px]">
              {titles[kind]}
            </h1>
            <p className="mt-2 text-[13px] text-store-charcoal-light">
              Effective date: December 2026 · {STORE.legalName} ({STORE.tradeName}), {STORE.address}
            </p>
          </header>

          {kind === 'privacy' && (
            <>
              <section className="space-y-3">
                <h2 className="font-serif text-2xl font-semibold text-store-charcoal">1. Data We Collect (and Only What Is Needed)</h2>
                <p>
                  We practice strict data minimization. You can browse the catalog, search titles, and add items to your cart without creating an account. When you register or place an order, we collect only:
                </p>
                <ul className="list-disc space-y-1.5 pl-5">
                  <li><strong>Account identity:</strong> Full name, email address, and (when signing in with Google) your Google account ID and verified email.</li>
                  <li><strong>Order fulfillment:</strong> Mobile phone number for order confirmation and pickup verification, plus street address and pincode only if you select Kamareddy Home Delivery (walk-in Store Pickup does not require a street address).</li>
                  <li><strong>Order records:</strong> Purchased items, pricing, payment method (Cash/UPI/Online), and pickup verification code.</li>
                </ul>
              </section>

              <section className="space-y-3">
                <h2 className="font-serif text-2xl font-semibold text-store-charcoal">2. Children &amp; Student Age Consent</h2>
                <p>
                  Because textbooks and school supplies are used by students under 18, creating a customer account requires confirming that you are at least 18 years old or have a parent/guardian&apos;s consent. Parents or guardians may contact us anytime to review or delete a minor&apos;s account.
                </p>
              </section>

              <section className="space-y-3">
                <h2 className="font-serif text-2xl font-semibold text-store-charcoal">3. Third-Party Processors &amp; SDK Audit</h2>
                <p>
                  We use <strong>zero</strong> third-party analytics pixels, advertising trackers, or behavioral profiling SDKs. External services are limited strictly to infrastructure you interact with:
                </p>
                <ul className="list-disc space-y-1.5 pl-5">
                  <li><strong>Hosting &amp; Database:</strong> Vercel (frontend hosting), Render (API backend), and MongoDB Atlas (database storage).</li>
                  <li><strong>Authentication (optional):</strong> Google Identity Services loads only when visiting the sign-in page to verify Google Sign-In tokens.</li>
                  <li><strong>Payments (when enabled):</strong> Razorpay Checkout loads only if you explicitly choose online card/UPI payment.</li>
                  <li><strong>Media &amp; Licensing:</strong> Product images are served directly from our own store assets; no third-party stock-photo trackers are embedded.</li>
                </ul>
              </section>

              <section id="data-deletion" className="space-y-4 rounded-2xl bg-white p-6 ring-1 ring-store-line">
                <div className="flex items-start gap-3">
                  <Trash2 className="mt-1 h-5 w-5 shrink-0 text-store-primary" aria-hidden="true" />
                  <div>
                    <h2 className="font-serif text-xl font-semibold text-store-charcoal">4. Data Deletion Request</h2>
                    <p className="mt-1 text-[14px]">
                      Signed-in customers can permanently delete their account and anonymize personal details immediately under{' '}
                      <Link to="/account" className="font-medium text-store-primary underline underline-offset-4">
                        My account
                      </Link>
                      . If you no longer have access to your session, request deletion below:
                    </p>
                  </div>
                </div>
                <form onSubmit={handleDataDeletionRequest} className="flex flex-col gap-3 sm:flex-row sm:items-end" noValidate>
                  <div className="flex-1">
                    <Field label="Registered email address" required>
                      {(a) => (
                        <Input
                          {...a}
                          type="email"
                          value={delEmail}
                          onChange={(e) => setDelEmail(e.target.value)}
                          placeholder="you@example.com"
                        />
                      )}
                    </Field>
                  </div>
                  <Button type="submit" isLoading={delLoading}>Request data deletion</Button>
                </form>
                {delRef && (
                  <p role="status" className="rounded-lg bg-emerald-50 px-3.5 py-2.5 text-[13px] text-emerald-800 ring-1 ring-emerald-200">
                    Deletion request <strong>#{delRef}</strong> recorded. We will confirm removal within 7 business days.
                  </p>
                )}
              </section>

              <section className="space-y-2">
                <h2 className="font-serif text-2xl font-semibold text-store-charcoal">5. Business &amp; Grievance Contact</h2>
                <p>
                  {STORE.legalName} · {STORE.address} · Phone: {STORE.phoneDisplay} · Email: {STORE.email}
                </p>
              </section>
            </>
          )}

          {kind === 'terms' && (
            <>
              <section className="space-y-3">
                <h2 className="font-serif text-2xl font-semibold text-store-charcoal">1. Storefront &amp; Ordering</h2>
                <p>
                  {STORE.legalName} operates an online catalog and local order reservation storefront for textbooks, exam guides, notebooks, bags, and stationery from our store at {STORE.address}. Placing an order creates an order reservation confirmed by our staff via phone or WhatsApp.
                </p>
              </section>
              <section className="space-y-3">
                <h2 className="font-serif text-2xl font-semibold text-store-charcoal">2. Transparent Pricing &amp; No Hidden Fees</h2>
                <p>
                  All listed prices are inclusive of applicable taxes (GST). Store Pickup on Station Road is always <strong>free</strong>. Home Delivery within {STORE.serviceArea} is <strong>₹40</strong> on orders under ₹500 and <strong>free</strong> on orders of ₹500 or more. No platform fees, convenience fees, or surprise charges are added.
                </p>
              </section>
              <section className="space-y-3">
                <h2 className="font-serif text-2xl font-semibold text-store-charcoal">3. Pickup Verification &amp; Delivery</h2>
                <p>
                  Orders are verified at handover using your 4-digit pickup verification code or the last 4 digits of your order phone number. Home delivery applies exclusively to listed Kamareddy pincodes; orders outside those pincodes are eligible for Store Pickup.
                </p>
              </section>
              <section className="space-y-3">
                <h2 className="font-serif text-2xl font-semibold text-store-charcoal">4. Account Eligibility &amp; Governing Law</h2>
                <p>
                  Users must be 18+ or have parent/guardian permission to register an account. These terms are governed by the laws of India, with local jurisdiction in Kamareddy, Telangana.
                </p>
              </section>
            </>
          )}

          {kind === 'refund' && (
            <>
              <section className="space-y-3">
                <h2 className="font-serif text-2xl font-semibold text-store-charcoal">1. Returns &amp; Replacements (7 Days)</h2>
                <p>
                  If a textbook has missing/misprinted pages, wrong edition/medium, transit damage, or an item defect, bring it to our counter at {STORE.address} within <strong>7 days</strong> of pickup or delivery with your order reference (`#STM-...`). We will provide an immediate replacement or full refund.
                </p>
              </section>
              <section className="space-y-3">
                <h2 className="font-serif text-2xl font-semibold text-store-charcoal">2. Non-Returnable Conditions</h2>
                <p>
                  Unsealed notebook packs that have been written in, or items damaged due to customer misuse after handover, are not eligible for return unless defective from the publisher/manufacturer.
                </p>
              </section>
              <section className="space-y-3">
                <h2 className="font-serif text-2xl font-semibold text-store-charcoal">3. Cancellations &amp; Refund Timelines</h2>
                <p>
                  You can cancel any pending order before handover by calling {STORE.phoneDisplay} or messaging us on WhatsApp. Refunds for verified UPI or Cash payments are issued on the spot at our counter or via UPI within <strong>3–5 business days</strong>.
                </p>
              </section>
            </>
          )}

          {kind === 'cookies' && (
            <>
              <section className="space-y-3">
                <h2 className="font-serif text-2xl font-semibold text-store-charcoal">1. Strictly Necessary Browser Storage</h2>
                <p>
                  We do not run advertising, analytics, or cross-site tracking cookies. Our site uses minimal local browser storage solely to keep your shopping features working:
                </p>
                <div className="overflow-x-auto rounded-xl border border-store-line bg-white">
                  <table className="w-full text-left text-[13px]">
                    <thead className="border-b border-store-line bg-store-accent text-store-charcoal">
                      <tr>
                        <th className="px-4 py-3 font-semibold">Key</th>
                        <th className="px-4 py-3 font-semibold">Type</th>
                        <th className="px-4 py-3 font-semibold">Purpose</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-store-line">
                      <tr><td className="px-4 py-2.5 font-mono">bookstore-cart</td><td className="px-4 py-2.5">Essential</td><td className="px-4 py-2.5">Remembers cart items &amp; coupon code</td></tr>
                      <tr><td className="px-4 py-2.5 font-mono">bookstore-wishlist</td><td className="px-4 py-2.5">Essential</td><td className="px-4 py-2.5">Keeps saved wishlist items on this device</td></tr>
                      <tr><td className="px-4 py-2.5 font-mono">stm_user_token / profile</td><td className="px-4 py-2.5">Essential</td><td className="px-4 py-2.5">Keeps you signed in during checkout &amp; account views</td></tr>
                      <tr><td className="px-4 py-2.5 font-mono">stm_cookie_consent</td><td className="px-4 py-2.5">Essential</td><td className="px-4 py-2.5">Saves your cookie consent choice</td></tr>
                    </tbody>
                  </table>
                </div>
              </section>
              <section className="space-y-3">
                <h2 className="font-serif text-2xl font-semibold text-store-charcoal">2. Optional Third-Party Features</h2>
                <p>
                  Google Sign-In (`accounts.google.com/gsi/client`) and Google Maps previews only load when you visit the sign-in screen or explicitly request an interactive map.
                </p>
                <Button type="button" variant="secondary" onClick={openCookieSettings}>
                  Update cookie preferences
                </Button>
              </section>
            </>
          )}

          {kind === 'unsubscribe' && (
            <section className="space-y-5 rounded-2xl bg-white p-6 ring-1 ring-store-line">
              <div className="flex items-start gap-3">
                {unsubStatus === 'done' ? (
                  <CheckCircle2 className="mt-1 h-5 w-5 shrink-0 text-emerald-700" aria-hidden="true" />
                ) : (
                  <MailX className="mt-1 h-5 w-5 shrink-0 text-store-primary" aria-hidden="true" />
                )}
                <div>
                  <h2 className="font-serif text-xl font-semibold text-store-charcoal">Manage Email Preferences</h2>
                  <p className="mt-1 text-[14px]">
                    {unsubMsg || 'Opt out of optional store emails below.'}
                  </p>
                </div>
              </div>
              {unsubStatus !== 'done' && (
                <form onSubmit={handleManualUnsubscribe} className="flex flex-col gap-3 sm:flex-row sm:items-end" noValidate>
                  <div className="flex-1">
                    <Field label="Email address" required>
                      {(a) => (
                        <Input
                          {...a}
                          type="email"
                          value={unsubEmail}
                          onChange={(e) => setUnsubEmail(e.target.value)}
                          placeholder="you@example.com"
                        />
                      )}
                    </Field>
                  </div>
                  <Button type="submit" isLoading={unsubStatus === 'loading'}>Unsubscribe</Button>
                </form>
              )}
              <div className="pt-2">
                <Link to="/home" className={buttonClasses('secondary', 'sm')}>
                  <ShieldCheck className="h-4 w-4" aria-hidden="true" /> Return to store
                </Link>
              </div>
            </section>
          )}
        </article>
      </div>
    </div>
  );
};

export default LegalPolicyPage;
