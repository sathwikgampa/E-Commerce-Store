import React, { useState } from 'react';
import { useNavigate, Navigate, useLocation, useSearchParams, Link } from 'react-router-dom';
import { Eye, EyeOff, Heart, Package, Store } from 'lucide-react';
import { toast } from 'sonner';
import { Field, Input } from '../components/ui/Field';
import { Button } from '../components/ui/Button';
import { STORE } from '../components/landing/landingData';
import {
  isCustomerAuthenticated,
  loginCustomer,
  registerCustomer,
  requestPasswordReset,
  resetCustomerPassword,
} from '../config/userAuth';
import GoogleSignInButton from '../components/GoogleSignInButton';
import { cn } from '../lib/utils';

type Errors = Partial<Record<'name' | 'email' | 'password' | 'confirmPassword' | 'ageConsent' | 'termsAccepted' | 'form', string>>;
type AuthMode = 'login' | 'register' | 'forgot' | 'reset';

const UserLogin: React.FC = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const [searchParams] = useSearchParams();
  const locationState = location.state as { from?: string; reason?: string } | null;
  const redirectTo = locationState?.from || '/account';
  const authReason = locationState?.reason;
  const initialToken = searchParams.get('token') || '';
  const initialMode: AuthMode = searchParams.get('mode') === 'reset' && initialToken ? 'reset' : 'login';

  const [mode, setMode] = useState<AuthMode>(initialMode);
  const isLogin = mode === 'login';
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [resetToken, setResetToken] = useState(initialToken);
  const [name, setName] = useState('');
  const [ageConsent, setAgeConsent] = useState(false);
  const [termsAccepted, setTermsAccepted] = useState(false);
  const [marketingOptIn, setMarketingOptIn] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [resetDoneMsg, setResetDoneMsg] = useState<string | null>(null);
  const [errors, setErrors] = useState<Errors>({});

  if (isCustomerAuthenticated()) return <Navigate to={redirectTo} replace />;

  const validate = (): Errors => {
    const next: Errors = {};
    if (mode === 'forgot') {
      if (!email.trim() || !/^\S+@\S+\.\S+$/.test(email)) next.email = 'Enter a valid email address.';
      return next;
    }
    if (mode === 'reset') {
      if (!password || password.length < 6) next.password = 'New password must be at least 6 characters.';
      if (password !== confirmPassword) next.confirmPassword = 'Passwords do not match.';
      return next;
    }
    if (!isLogin && !name.trim()) next.name = 'Enter your full name.';
    if (!email.trim()) next.email = 'Enter your email address.';
    else if (!/^\S+@\S+\.\S+$/.test(email)) next.email = 'Enter a valid email address.';
    if (!password) next.password = 'Enter your password.';
    else if (!isLogin && password.length < 6) next.password = 'Password must be at least 6 characters.';
    if (!isLogin && !ageConsent) next.ageConsent = 'Confirm you are 18+ or have parent/guardian permission.';
    if (!isLogin && !termsAccepted) next.termsAccepted = 'Please accept the Terms of Service and Privacy Policy.';
    return next;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const found = validate();
    setErrors(found);
    if (Object.keys(found).length) return;

    setIsSubmitting(true);
    setResetDoneMsg(null);
    try {
      if (mode === 'forgot') {
        const res = await requestPasswordReset(email.trim());
        setResetDoneMsg(res.message);
      } else if (mode === 'reset') {
        const res = await resetCustomerPassword({ token: resetToken, password });
        toast.success(res.message);
        setPassword('');
        setConfirmPassword('');
        setMode('login');
      } else if (isLogin) {
        const profile = await loginCustomer(email, password);
        toast.success(`Welcome back, ${profile.name}!`);
        navigate(redirectTo, { replace: true });
      } else {
        const profile = await registerCustomer({
          name,
          email,
          password,
          ageConsent,
          termsAccepted,
          marketingOptIn,
        });
        toast.success(`Account created — welcome, ${profile.name}!`);
        navigate(redirectTo, { replace: true });
      }
    } catch (err: unknown) {
      const msg =
        (err as { response?: { data?: { message?: string } } })?.response?.data?.message ||
        (isLogin ? 'Invalid email or password.' : 'Request could not be completed.');
      setErrors({ form: msg });
    } finally {
      setIsSubmitting(false);
    }
  };

  const switchMode = (nextMode: AuthMode) => {
    setMode(nextMode);
    setErrors({});
    setResetDoneMsg(null);
  };

  return (
    <div className="mx-auto grid max-w-store gap-10 px-5 py-10 sm:px-8 lg:grid-cols-2 lg:gap-16 lg:px-12 lg:py-16">
      {/* Editorial side panel */}
      <aside className="hidden flex-col justify-between rounded-2xl bg-store-charcoal p-10 text-white lg:flex">
        <div>
          <p className="text-[11px] font-medium uppercase tracking-[0.18em] text-white/60">Sri Thirumala · Kamareddy</p>
          <h2 className="mt-6 text-balance font-serif text-[40px] font-semibold leading-[1.05] tracking-tight">
            Every textbook for the year, in one place.
          </h2>
        </div>
        <ul className="space-y-4 text-[15px] text-white/80">
          <li className="flex gap-3"><Package className="mt-0.5 h-5 w-5 shrink-0 text-store-coral" aria-hidden="true" /> Track your orders and pickups</li>
          <li className="flex gap-3"><Heart className="mt-0.5 h-5 w-5 shrink-0 text-store-coral" aria-hidden="true" /> Keep a wishlist for the new term</li>
          <li className="flex gap-3"><Store className="mt-0.5 h-5 w-5 shrink-0 text-store-coral" aria-hidden="true" /> Collect from {STORE.address.split(',')[0]}</li>
        </ul>
      </aside>

      {/* Form */}
      <div className="mx-auto w-full max-w-md lg:py-6">
        {(mode === 'login' || mode === 'register') && (
          <div role="tablist" aria-label="Account" className="grid grid-cols-2 rounded-lg bg-store-accent-dark p-1">
            {[
              { label: 'Sign in', value: 'login' as AuthMode },
              { label: 'Create account', value: 'register' as AuthMode },
            ].map((tab) => (
              <button
                key={tab.label}
                type="button"
                role="tab"
                aria-selected={mode === tab.value}
                onClick={() => switchMode(tab.value)}
                onKeyDown={(e) => {
                  if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
                    e.preventDefault();
                    switchMode(mode === 'login' ? 'register' : 'login');
                  }
                }}
                className={cn(
                  'h-10 rounded-md text-[14px] font-medium transition-colors',
                  mode === tab.value ? 'bg-white text-store-charcoal shadow-card' : 'text-store-charcoal-light hover:text-store-charcoal'
                )}
              >
                {tab.label}
              </button>
            ))}
          </div>
        )}

        <h1 className="mt-8 font-serif text-[32px] font-semibold tracking-tight text-store-charcoal">
          {mode === 'forgot'
            ? 'Reset your password'
            : mode === 'reset'
              ? 'Choose a new password'
              : isLogin
                ? 'Welcome back'
                : 'Create your account'}
        </h1>
        <p className="mt-2 text-[15px] text-store-charcoal-light">
          {mode === 'forgot'
            ? 'Enter the email address for your store account and we will send a password reset link.'
            : mode === 'reset'
              ? 'Enter your new password below (minimum 6 characters).'
              : authReason
                ? `Sign in or create an account to ${authReason}.`
                : redirectTo === '/checkout'
                  ? 'Sign in with Google or your account to complete your purchase.'
                  : isLogin
                    ? 'Sign in to see your orders, pickups and saved books.'
                    : 'Save textbooks and keep track of your orders.'}
        </p>

        <form onSubmit={handleSubmit} noValidate className="mt-8 space-y-5">
          {errors.form && (
            <div role="alert" className="rounded-lg bg-rose-50 px-3.5 py-2.5 text-[13px] text-rose-800 ring-1 ring-rose-200">
              {errors.form}
            </div>
          )}
          {resetDoneMsg && (
            <div role="status" className="rounded-lg bg-emerald-50 px-3.5 py-2.5 text-[13px] text-emerald-900 ring-1 ring-emerald-200">
              {resetDoneMsg}
            </div>
          )}
          {mode === 'register' && (
            <Field label="Full name" required error={errors.name}>
              {(a) => <Input {...a} autoComplete="name" value={name} onChange={(e) => setName(e.target.value)} />}
            </Field>
          )}
          {(mode === 'login' || mode === 'register' || mode === 'forgot') && (
            <Field label="Email address" required error={errors.email}>
              {(a) => (
                <Input {...a} type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@example.com" />
              )}
            </Field>
          )}
          {mode !== 'forgot' && (
            <Field label={mode === 'reset' ? 'New password' : 'Password'} required error={errors.password}>
              {(a) => (
                <div className="relative">
                  <Input
                    {...a}
                    type={showPassword ? 'text' : 'password'}
                    autoComplete={isLogin ? 'current-password' : 'new-password'}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    className="pr-12"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((s) => !s)}
                    className="absolute right-1 top-1/2 inline-flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-md text-store-charcoal-light hover:bg-store-accent hover:text-store-charcoal"
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                    aria-pressed={showPassword}
                  >
                    {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
              )}
            </Field>
          )}
          {mode === 'reset' && (
            <>
              <Field label="Confirm new password" required error={errors.confirmPassword}>
                {(a) => (
                  <Input
                    {...a}
                    type={showPassword ? 'text' : 'password'}
                    autoComplete="new-password"
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                  />
                )}
              </Field>
              {!initialToken && (
                <Field label="Reset token" required>
                  {(a) => <Input {...a} value={resetToken} onChange={(e) => setResetToken(e.target.value)} />}
                </Field>
              )}
            </>
          )}
          {mode === 'login' && (
            <div className="-mt-2 flex justify-end">
              <button
                type="button"
                onClick={() => switchMode('forgot')}
                className="text-[13px] font-medium text-store-primary hover:underline"
              >
                Forgot password?
              </button>
            </div>
          )}
          {mode === 'register' && (
            <div className="space-y-3 rounded-xl border border-store-line bg-white p-3.5 text-[13px] text-store-charcoal-light">
              <label className="flex cursor-pointer items-start gap-2.5">
                <input
                  type="checkbox"
                  checked={ageConsent}
                  onChange={(e) => {
                    setAgeConsent(e.target.checked);
                    setErrors((prev) => ({ ...prev, ageConsent: undefined }));
                  }}
                  className="mt-0.5 h-4 w-4 shrink-0 accent-store-primary"
                />
                <span>
                  I confirm I am at least <strong>18 years old</strong>, or I have a parent/guardian&apos;s consent to create an account and shop. <span className="text-rose-700">*</span>
                </span>
              </label>
              {errors.ageConsent && <p className="pl-6 text-[12px] font-medium text-rose-700">{errors.ageConsent}</p>}

              <label className="flex cursor-pointer items-start gap-2.5">
                <input
                  type="checkbox"
                  checked={termsAccepted}
                  onChange={(e) => {
                    setTermsAccepted(e.target.checked);
                    setErrors((prev) => ({ ...prev, termsAccepted: undefined }));
                  }}
                  className="mt-0.5 h-4 w-4 shrink-0 accent-store-primary"
                />
                <span>
                  I agree to the{' '}
                  <Link to="/terms" className="font-medium text-store-primary underline underline-offset-2">Terms of Service</Link>
                  {' '}and{' '}
                  <Link to="/privacy" className="font-medium text-store-primary underline underline-offset-2">Privacy Policy</Link>. <span className="text-rose-700">*</span>
                </span>
              </label>
              {errors.termsAccepted && <p className="pl-6 text-[12px] font-medium text-rose-700">{errors.termsAccepted}</p>}

              <label className="flex cursor-pointer items-start gap-2.5">
                <input
                  type="checkbox"
                  checked={marketingOptIn}
                  onChange={(e) => setMarketingOptIn(e.target.checked)}
                  className="mt-0.5 h-4 w-4 shrink-0 accent-store-primary"
                />
                <span>Optional: Send me exam-book restock updates (you can unsubscribe anytime).</span>
              </label>
            </div>
          )}
          <Button type="submit" size="lg" fullWidth isLoading={isSubmitting}>
            {mode === 'forgot'
              ? 'Send reset link'
              : mode === 'reset'
                ? 'Update password'
                : isLogin
                  ? 'Sign in'
                  : 'Create account'}
          </Button>
          {(mode === 'forgot' || mode === 'reset') && (
            <button
              type="button"
              onClick={() => switchMode('login')}
              className="w-full text-center text-[13px] font-medium text-store-charcoal-light hover:text-store-charcoal"
            >
              Back to sign in
            </button>
          )}
        </form>

        <div className="my-6 flex items-center gap-3 text-[12px] uppercase tracking-wider text-store-charcoal-light" role="separator">
          <span className="h-px flex-1 bg-store-line" />
          <span>or</span>
          <span className="h-px flex-1 bg-store-line" />
        </div>

        <GoogleSignInButton
          textMode={isLogin ? 'signin_with' : 'continue_with'}
          onSuccess={(profile) => {
            toast.success(`Welcome, ${profile.name}!`);
            navigate(redirectTo, { replace: true });
          }}
          onError={(msg) => setErrors({ form: msg })}
        />
        <p className="mt-3 text-center text-[12px] leading-relaxed text-store-charcoal-light">
          By continuing with Google, you confirm you are 18+ (or have parent/guardian permission) and agree to our{' '}
          <Link to="/terms" className="underline underline-offset-2 hover:text-store-charcoal">Terms</Link> &amp;{' '}
          <Link to="/privacy" className="underline underline-offset-2 hover:text-store-charcoal">Privacy Policy</Link>.
        </p>
      </div>
    </div>
  );
};

export default UserLogin;
