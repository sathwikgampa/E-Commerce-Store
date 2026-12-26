import React, { useEffect, useMemo, useState } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import * as z from 'zod';
import { toast } from 'sonner';
import { AlertCircle, Banknote, Check, CheckCircle2, CreditCard, MessageCircle, QrCode, Store, Truck } from 'lucide-react';
import useCartStore from '../store/cartStore';
import { useSubmitOrder, usePaymentConfig, createRazorpayOrder, verifyRazorpayPayment } from '../api/queries';
import { getUserProfile, isCustomerAuthenticated, logoutCustomer } from '../config/userAuth';
import { Order } from '../types';
import { Field, Input } from '../components/ui/Field';
import { buttonClasses } from '../components/ui/Button';
import { ButtonToProgress } from '../components/ui/MotionPrimitives';
import { ProductCover } from '../components/ProductCard';
import { STORE, formatPrice } from '../components/landing/landingData';
import {
  DeliveryType,
  FREE_DELIVERY_THRESHOLD,
  HOME_DELIVERY_FEE,
  SERVICEABLE_PINCODES,
  computeTotals,
  isServiceablePincode,
} from '../lib/pricing';
import { saveOrder } from '../lib/orderHistory';
import { cn } from '../lib/utils';

const baseCheckoutSchema = z.object({
  name: z.string().min(3, { message: 'Full name must be at least 3 characters long' }),
  phone: z.string().regex(/^[6-9]\d{9}$/, { message: 'Enter a valid 10-digit Indian mobile number' }),
  email: z.string().email({ message: 'Enter a valid email address' }).optional().or(z.literal('')),
  pincode: z.string().regex(/^\d{6}$/, { message: 'Pincode must be exactly 6 digits' }),
  address: z.string().optional().or(z.literal('')),
  orderNotes: z.string().optional(),
  acceptPolicies: z.boolean().refine((v) => v === true, {
    message: 'Please accept the Terms of Service, Privacy Policy, and Refund Policy to place an order',
  }),
});

const buildCheckoutSchema = (deliveryType: DeliveryType) =>
  baseCheckoutSchema.superRefine((val, ctx) => {
    if (deliveryType === 'delivery') {
      if (!val.address || val.address.trim().length < 10) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['address'],
          message: 'Please provide full street, house number, or school landmark',
        });
      }
      if (!isServiceablePincode(val.pincode)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['pincode'],
          message: `Home delivery is currently available only in Kamareddy (${SERVICEABLE_PINCODES.join(', ')}). Please select Store Pickup.`,
        });
      }
    }
  });

type CheckoutFormValues = z.infer<typeof baseCheckoutSchema>;
type PlacedOrder = Order & { _id: string; orderNotes?: string };

interface RazorpayCheckoutInstance {
  open: () => void;
}
interface RazorpayWindow extends Window {
  Razorpay?: new (options: Record<string, unknown>) => RazorpayCheckoutInstance;
}

const loadRazorpayScript = (): Promise<boolean> =>
  new Promise((resolve) => {
    if ((window as RazorpayWindow).Razorpay) return resolve(true);
    const script = document.createElement('script');
    script.src = 'https://checkout.razorpay.com/v1/checkout.js';
    script.onload = () => resolve(true);
    script.onerror = () => resolve(false);
    document.body.appendChild(script);
  });

const Steps: React.FC<{ current: 1 | 2 | 3 }> = ({ current }) => {
  const steps = ['Cart', 'Details & payment', 'Confirmation'];
  return (
    <ol className="flex items-center gap-2 text-[13px]" aria-label="Checkout progress">
      {steps.map((label, i) => {
        const n = i + 1;
        const done = n < current;
        const active = n === current;
        return (
          <li key={label} className="flex items-center gap-2" aria-current={active ? 'step' : undefined}>
            {i > 0 && <span aria-hidden="true" className="h-px w-5 bg-store-line sm:w-8" />}
            <span
              className={cn(
                'flex h-6 w-6 items-center justify-center rounded-full text-[12px] font-semibold',
                done ? 'bg-store-charcoal text-white' : active ? 'bg-store-primary text-white' : 'bg-store-muted text-store-charcoal-light'
              )}
            >
              {done ? <Check className="h-3.5 w-3.5" aria-hidden="true" /> : n}
            </span>
            <span className={cn(active ? 'font-medium text-store-charcoal' : 'text-store-charcoal-light', !active && 'max-sm:sr-only')}>
              {label}
            </span>
          </li>
        );
      })}
    </ol>
  );
};

const OptionCard: React.FC<{
  name: string;
  value: string;
  checked: boolean;
  onChange: () => void;
  icon: React.ReactNode;
  title: string;
  meta?: React.ReactNode;
  description: string;
}> = ({ name, value, checked, onChange, icon, title, meta, description }) => (
  <label
    className={cn(
      'relative flex cursor-pointer gap-3 rounded-xl border bg-white p-4 transition-colors',
      'has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-store-primary',
      checked ? 'border-store-primary ring-1 ring-store-primary' : 'border-store-line hover:border-store-charcoal-light/50'
    )}
  >
    <input type="radio" name={name} value={value} checked={checked} onChange={onChange} className="sr-only" />
    <span className={cn('mt-0.5 shrink-0', checked ? 'text-store-primary' : 'text-store-charcoal-light')}>{icon}</span>
    <span className="min-w-0 flex-1">
      <span className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-[15px] font-semibold text-store-charcoal">{title}</span>
        {meta}
      </span>
      <span className="mt-1 block text-[13px] leading-relaxed text-store-charcoal-light">{description}</span>
    </span>
    <span
      aria-hidden="true"
      className={cn(
        'mt-1 flex h-4 w-4 shrink-0 items-center justify-center rounded-full border',
        checked ? 'border-store-primary' : 'border-store-charcoal-light/50'
      )}
    >
      {checked && <span className="h-2 w-2 rounded-full bg-store-primary" />}
    </span>
  </label>
);

const CheckoutPage: React.FC = () => {
  const { items, getTotalPrice, clearCart, couponCode } = useCartStore();
  const navigate = useNavigate();
  const submitOrderMutation = useSubmitOrder();
  const { data: paymentConfig } = usePaymentConfig();
  const profile = getUserProfile();

  const [deliveryType, setDeliveryType] = useState<DeliveryType>('pickup');
  const [paymentMethod, setPaymentMethod] = useState<'COD' | 'UPI' | 'ONLINE'>('COD');
  const [placedOrder, setPlacedOrder] = useState<PlacedOrder | null>(null);
  const [isPayingOnline, setIsPayingOnline] = useState(false);

  const subtotal = getTotalPrice();
  const totals = computeTotals(subtotal, couponCode, deliveryType);

  const resolver = useMemo(() => zodResolver(buildCheckoutSchema(deliveryType)), [deliveryType]);

  const { register, handleSubmit, clearErrors, formState: { errors } } = useForm<CheckoutFormValues>({
    resolver,
    defaultValues: {
      name: profile?.name ?? '',
      phone: profile?.phone ?? '',
      email: profile?.email ?? '',
      pincode: '503111',
      address: '',
      orderNotes: '',
      acceptPolicies: false,
    },
  });

  useEffect(() => {
    if (deliveryType === 'pickup') clearErrors(['pincode', 'address']);
  }, [deliveryType, clearErrors]);

  // Redirect if cart is empty and no order has just been placed
  useEffect(() => {
    if (items.length === 0 && !placedOrder) navigate('/cart');
  }, [items, placedOrder, navigate]);

  const finalizePlacedOrder = (placed: PlacedOrder, message: string) => {
    saveOrder({ ...placed, createdAt: placed.createdAt! });
    setPlacedOrder(placed);
    clearCart();
    window.scrollTo(0, 0);
    toast.success('Order placed', { description: message });
  };

  const onSubmit = (values: CheckoutFormValues) => {
    if (!isCustomerAuthenticated()) {
      toast.error('Please sign in to place your order');
      navigate('/login', { replace: true, state: { from: '/checkout' } });
      return;
    }

    const orderData: Order & { email?: string } = {
      name: values.name,
      phone: values.phone,
      ...(values.email ? { email: values.email } : {}),
      pincode: values.pincode,
      address:
        deliveryType === 'pickup'
          ? values.address?.trim()
            ? `Store Pickup: Station Road, Kamareddy (Note: ${values.address.trim()})`
            : 'Store Pickup: Station Road, Kamareddy'
          : values.address!.trim(),
      paymentMethod,
      items: items.map((item) => ({
        product: item.product._id,
        title: item.product.title,
        price: item.product.price,
        quantity: item.quantity,
      })),
      totalAmount: totals.total,
      status: 'Pending',
      deliveryType,
      deliveryFee: totals.deliveryFee,
      ...(totals.discount > 0 && couponCode ? { couponCode, discountAmount: totals.discount } : {}),
    };

    submitOrderMutation.mutate(orderData, {
      onSuccess: async (data) => {
        const placed: PlacedOrder = {
          ...orderData,
          _id: data?._id || `STM-${Date.now().toString().slice(-6)}`,
          orderId: data?.orderId,
          pickupVerificationCode: data?.pickupVerificationCode,
          createdAt: data?.createdAt || new Date().toISOString(),
          orderNotes: values.orderNotes,
        };

        if (paymentMethod === 'ONLINE' && paymentConfig?.razorpayEnabled) {
          setIsPayingOnline(true);
          try {
            const loaded = await loadRazorpayScript();
            const RzpCtor = (window as RazorpayWindow).Razorpay;
            if (!loaded || !RzpCtor) {
              throw new Error('Could not load Razorpay checkout.');
            }
            const rzpOrder = await createRazorpayOrder({
              amount: totals.total,
              orderId: placed._id,
              receipt: placed.orderId || placed._id,
            });
            const rzp = new RzpCtor({
              key: rzpOrder.keyId,
              amount: rzpOrder.amount,
              currency: rzpOrder.currency,
              name: paymentConfig.merchantName,
              description: `Order #${placed.orderId || placed._id}`,
              order_id: rzpOrder.id,
              prefill: {
                name: values.name,
                contact: values.phone,
                ...(values.email ? { email: values.email } : {}),
              },
              handler: async (resp: {
                razorpay_order_id: string;
                razorpay_payment_id: string;
                razorpay_signature: string;
              }) => {
                await verifyRazorpayPayment({ ...resp, orderId: placed._id });
                setIsPayingOnline(false);
                finalizePlacedOrder({ ...placed, status: 'Confirmed', isPaid: true }, 'Payment verified and order confirmed.');
              },
              modal: {
                ondismiss: () => {
                  setIsPayingOnline(false);
                  finalizePlacedOrder(placed, 'Order saved as pending — complete payment at pickup or retry.');
                },
              },
            });
            rzp.open();
            return;
          } catch {
            setIsPayingOnline(false);
            finalizePlacedOrder(placed, 'Online payment unavailable — saved order as pending.');
            return;
          }
        }

        finalizePlacedOrder(placed, 'The store will contact you to confirm.');
      },
      onError: (err) => {
        console.error(err);
        const status = (err as { response?: { status?: number; data?: { message?: string } } })?.response?.status;
        const msg = (err as { response?: { data?: { message?: string } } })?.response?.data?.message;
        if (status === 401) {
          logoutCustomer();
          toast.error('Please sign in to place your order');
          navigate('/login', { replace: true, state: { from: '/checkout' } });
          return;
        }
        toast.error(msg || 'We couldn’t place your order. Please try again.');
      },
    });
  };

  // ── Confirmation ──────────────────────────────────────────────────────────
  if (placedOrder) {
    const waText = encodeURIComponent(
      `Hi Sri Thirumala Store, I just placed Order #${placedOrder._id} for INR ${placedOrder.totalAmount}. Name: ${placedOrder.name}`
    );
    return (
      <div className="mx-auto max-w-2xl px-5 pb-16 pt-8 sm:px-8">
        <Steps current={3} />
        <div className="mt-10 text-center">
          <span className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200">
            <CheckCircle2 className="h-7 w-7" aria-hidden="true" />
          </span>
          <h1 className="mt-5 font-serif text-[32px] font-semibold tracking-tight text-store-charcoal">Thank you, {placedOrder.name}</h1>
          <p className="mt-2 text-[15px] text-store-charcoal-light">
            Your order reference is <strong className="font-mono font-semibold text-store-charcoal">#{placedOrder._id}</strong>.
            The store will call or WhatsApp you to confirm.
          </p>
        </div>

        <div className="mt-8 rounded-2xl bg-white p-6 ring-1 ring-store-line">
          <dl className="grid gap-4 text-[14px] sm:grid-cols-2">
            <div>
              <dt className="text-store-charcoal-light">Fulfilment</dt>
              <dd className="mt-0.5 font-medium text-store-charcoal">
                {placedOrder.deliveryType === 'delivery' ? 'Home delivery in Kamareddy' : 'Pickup — Station Road store'}
              </dd>
            </div>
            <div>
              <dt className="text-store-charcoal-light">Payment</dt>
              <dd className="mt-0.5 font-medium text-store-charcoal">
                {placedOrder.paymentMethod === 'UPI' ? 'UPI (pay once confirmed)' : placedOrder.paymentMethod === 'ONLINE' ? 'Online payment' : 'Cash on delivery / at counter'}
              </dd>
            </div>
            {placedOrder.pickupVerificationCode && (
              <div>
                <dt className="text-store-charcoal-light">Pickup verification code</dt>
                <dd className="mt-0.5 font-mono font-semibold text-store-charcoal">{placedOrder.pickupVerificationCode}</dd>
              </div>
            )}
          </dl>
          <ul className="mt-5 divide-y divide-store-line border-y border-store-line text-[14px]">
            {placedOrder.items.map((it, i) => (
              <li key={i} className="flex justify-between gap-4 py-2.5">
                <span className="min-w-0 truncate text-store-charcoal">
                  <span className="tabular text-store-charcoal-light">{it.quantity} ×</span> {it.title}
                </span>
                <span className="shrink-0 tabular">{formatPrice(it.price * it.quantity)}</span>
              </li>
            ))}
          </ul>
          <div className="mt-4 flex justify-between text-[15px] font-semibold">
            <span>Total</span>
            <span className="tabular">{formatPrice(placedOrder.totalAmount)}</span>
          </div>
        </div>

        <div className="mt-6 grid gap-3 sm:grid-cols-2">
          <a href={`https://wa.me/919949886640?text=${waText}`} target="_blank" rel="noreferrer" className={buttonClasses('secondary', 'lg', true)}>
            <MessageCircle className="h-4 w-4 text-[#128C7E]" aria-hidden="true" /> Confirm on WhatsApp
          </a>
          <Link to="/home" className={buttonClasses('primary', 'lg', true)}>Continue shopping</Link>
        </div>
        <p className="mt-4 text-center text-[13px] text-store-charcoal-light">
          You can find this order later under <Link to="/account" className="font-medium text-store-primary underline-offset-4 hover:underline">My account</Link>.
        </p>
      </div>
    );
  }

  if (items.length === 0) return null;

  const errorCount = Object.keys(errors).length;

  // ── Checkout form ─────────────────────────────────────────────────────────
  return (
    <div className="mx-auto max-w-store px-5 pb-16 pt-8 sm:px-8 lg:px-12">
      <Steps current={2} />
      <h1 className="mt-6 font-serif text-[32px] font-semibold tracking-tight text-store-charcoal sm:text-[38px]">Checkout</h1>

      <form onSubmit={handleSubmit(onSubmit)} noValidate className="mt-8 grid gap-10 lg:grid-cols-12 lg:gap-12">
        <div className="space-y-10 lg:col-span-7">
          {errorCount > 0 && (
            <div role="alert" className="flex gap-3 rounded-xl bg-rose-50 p-4 text-[14px] text-rose-800 ring-1 ring-rose-200">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
              Please fix the {errorCount === 1 ? 'highlighted field' : `${errorCount} highlighted fields`} below.
            </div>
          )}

          <fieldset>
            <legend className="font-sans text-lg font-semibold text-store-charcoal">1. How would you like to receive it?</legend>
            <div className="mt-4 grid gap-3 sm:grid-cols-2">
              <OptionCard
                name="delivery"
                value="pickup"
                checked={deliveryType === 'pickup'}
                onChange={() => setDeliveryType('pickup')}
                icon={<Store className="h-5 w-5" />}
                title="Store pickup"
                meta={<span className="text-[13px] font-semibold text-emerald-700">Free</span>}
                description={`Collect from Station Road, Kamareddy. Open ${STORE.hours}.`}
              />
              <OptionCard
                name="delivery"
                value="delivery"
                checked={deliveryType === 'delivery'}
                onChange={() => setDeliveryType('delivery')}
                icon={<Truck className="h-5 w-5" />}
                title="Home delivery"
                meta={
                  <span className="text-[13px] font-semibold tabular text-store-charcoal">
                    {subtotal >= FREE_DELIVERY_THRESHOLD ? <span className="text-emerald-700">Free</span> : formatPrice(HOME_DELIVERY_FEE)}
                  </span>
                }
                description="Within Kamareddy town, usually in 24–48 hours."
              />
            </div>
          </fieldset>

          <fieldset>
            <legend className="font-sans text-lg font-semibold text-store-charcoal">2. Contact details</legend>
            <div className="mt-4 grid gap-5 sm:grid-cols-2">
              <Field label="Full name" required error={errors.name?.message}>
                {(a) => <Input {...a} {...register('name')} autoComplete="name" placeholder="Student or parent name" />}
              </Field>
              <Field label="Mobile number" required error={errors.phone?.message} hint="We’ll confirm your order on this number.">
                {(a) => <Input {...a} {...register('phone')} type="tel" inputMode="numeric" autoComplete="tel-national" placeholder="10-digit mobile number" />}
              </Field>
              <Field
                label={deliveryType === 'pickup' ? 'Pickup note' : 'Delivery address'}
                optional={deliveryType === 'pickup'}
                required={deliveryType === 'delivery'}
                error={errors.address?.message}
                hint={deliveryType === 'pickup' ? 'Not required for walk-in pickup — no address data collected unless you add a note.' : undefined}
                className="sm:col-span-2"
              >
                {(a) => (
                  <Input
                    {...a}
                    {...register('address')}
                    autoComplete={deliveryType === 'delivery' ? 'street-address' : 'off'}
                    placeholder={deliveryType === 'pickup' ? 'e.g. Collecting after 5 PM (optional)' : 'House number, street, colony or school landmark'}
                  />
                )}
              </Field>
              {deliveryType === 'delivery' && (
                <Field label="Pincode" required error={errors.pincode?.message}>
                  {(a) => <Input {...a} {...register('pincode')} inputMode="numeric" autoComplete="postal-code" maxLength={6} />}
                </Field>
              )}
              <Field label="Order note" optional>
                {(a) => <Input {...a} {...register('orderNotes')} placeholder="e.g. Telugu medium edition" />}
              </Field>
              <Field label="Email address" optional error={errors.email?.message} hint="For order confirmation receipt">
                {(a) => <Input {...a} {...register('email')} type="email" autoComplete="email" placeholder="you@example.com" />}
              </Field>
            </div>
          </fieldset>

          <fieldset>
            <legend className="font-sans text-lg font-semibold text-store-charcoal">3. Payment</legend>
            <div className={cn('mt-4 grid gap-3', paymentConfig?.razorpayEnabled ? 'sm:grid-cols-3' : 'sm:grid-cols-2')}>
              <OptionCard
                name="payment"
                value="COD"
                checked={paymentMethod === 'COD'}
                onChange={() => setPaymentMethod('COD')}
                icon={<Banknote className="h-5 w-5" />}
                title="Cash"
                description="Pay at the counter on pickup, or to the delivery person."
              />
              <OptionCard
                name="payment"
                value="UPI"
                checked={paymentMethod === 'UPI'}
                onChange={() => setPaymentMethod('UPI')}
                icon={<QrCode className="h-5 w-5" />}
                title="UPI"
                description="GPay, PhonePe or Paytm. You pay after the store confirms your order."
              />
              {paymentConfig?.razorpayEnabled && (
                <OptionCard
                  name="payment"
                  value="ONLINE"
                  checked={paymentMethod === 'ONLINE'}
                  onChange={() => setPaymentMethod('ONLINE')}
                  icon={<CreditCard className="h-5 w-5" />}
                  title="Pay Online"
                  description="Card, UPI or Netbanking via Razorpay."
                />
              )}
            </div>
            {paymentMethod === 'UPI' && (
              <p className="mt-3 rounded-lg bg-white px-4 py-3 text-[13px] text-store-charcoal-light ring-1 ring-store-line">
                Store UPI ID: <strong className="font-mono font-semibold text-store-charcoal">{paymentConfig?.upiId || 'srithirumala@upi'}</strong>. No payment is taken on this page.
              </p>
            )}
          </fieldset>
        </div>

        {/* Summary */}
        <aside aria-labelledby="checkout-summary" className="lg:col-span-5">
          <div className="rounded-2xl bg-white p-6 ring-1 ring-store-line lg:sticky lg:top-24">
            <div className="flex items-center justify-between">
              <h2 id="checkout-summary" className="font-sans text-lg font-semibold text-store-charcoal">Order summary</h2>
              <Link to="/cart" className="text-[13px] font-medium text-store-primary underline-offset-4 hover:underline">Edit cart</Link>
            </div>
            <ul className="styled-scrollbar mt-4 max-h-72 space-y-3 overflow-y-auto pr-1">
              {items.map(({ product, quantity }) => (
                <li key={product._id} className="flex items-center gap-3">
                  <span className="relative h-14 w-12 shrink-0 overflow-hidden rounded-md bg-store-muted">
                    <ProductCover product={product} />
                    <span className="absolute -right-0 -top-0 flex h-5 min-w-5 items-center justify-center rounded-bl-md bg-store-charcoal px-1 text-[11px] font-semibold text-white tabular">
                      {quantity}
                    </span>
                  </span>
                  <span className="min-w-0 flex-1 truncate text-[14px] text-store-charcoal">{product.title}</span>
                  <span className="shrink-0 text-[14px] tabular">{formatPrice(product.price * quantity)}</span>
                </li>
              ))}
            </ul>

            <dl className="mt-5 space-y-2.5 border-t border-store-line pt-5 text-[14px]">
              <div className="flex justify-between">
                <dt className="text-store-charcoal-light">Subtotal</dt>
                <dd className="tabular">{formatPrice(totals.subtotal)}</dd>
              </div>
              {totals.discount > 0 && (
                <div className="flex justify-between text-emerald-800">
                  <dt>Coupon {couponCode} ({totals.discountPercent}%)</dt>
                  <dd className="tabular">−{formatPrice(totals.discount)}</dd>
                </div>
              )}
              <div className="flex justify-between">
                <dt className="text-store-charcoal-light">{deliveryType === 'pickup' ? 'Store pickup' : 'Home delivery'}</dt>
                <dd className="tabular">{totals.deliveryFee === 0 ? <span className="text-emerald-700">Free</span> : formatPrice(totals.deliveryFee)}</dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-store-charcoal-light">Taxes &amp; fees</dt>
                <dd className="text-emerald-700">Included (zero extra fees)</dd>
              </div>
              <div className="flex items-baseline justify-between border-t border-store-line pt-4">
                <dt className="font-semibold">Total to pay</dt>
                <dd className="text-xl font-semibold tabular">{formatPrice(totals.total)}</dd>
              </div>
            </dl>

            <div className="mt-5 rounded-xl border border-store-line bg-store-accent/60 p-3.5 text-[13px] text-store-charcoal-light">
              <label className="flex cursor-pointer items-start gap-2.5">
                <input
                  type="checkbox"
                  {...register('acceptPolicies')}
                  className="mt-0.5 h-4 w-4 shrink-0 accent-store-primary"
                />
                <span>
                  I agree to the{' '}
                  <Link to="/terms" className="font-medium text-store-primary underline underline-offset-2">Terms of Service</Link>,{' '}
                  <Link to="/privacy" className="font-medium text-store-primary underline underline-offset-2">Privacy Policy</Link>, and{' '}
                  <Link to="/refund-policy" className="font-medium text-store-primary underline underline-offset-2">Refund Policy</Link>. <span className="text-rose-700">*</span>
                </span>
              </label>
              {errors.acceptPolicies && (
                <p className="mt-1.5 pl-6 text-[12px] font-medium text-rose-700">{errors.acceptPolicies.message}</p>
              )}
            </div>

            <ButtonToProgress
              type="submit"
              size="lg"
              fullWidth
              className="mt-5"
              isLoading={submitOrderMutation.isPending || isPayingOnline}
              progressLabel={isPayingOnline ? 'Opening payment…' : 'Placing order…'}
            >
              {`Place order · ${formatPrice(totals.total)}`}
            </ButtonToProgress>
            <p className="mt-3 text-center text-[12px] text-store-charcoal-light">
              Orders are confirmed by phone or WhatsApp before pickup or dispatch.
            </p>
          </div>
        </aside>
      </form>
    </div>
  );
};

export default CheckoutPage;
