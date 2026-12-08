import React, { useState } from 'react';
import { useNavigate, Navigate, useLocation } from 'react-router-dom';
import { Eye, EyeOff, Heart, Package, Store } from 'lucide-react';
import { toast } from 'sonner';
import { Field, Input } from '../components/ui/Field';
import { Button } from '../components/ui/Button';
import { STORE } from '../components/landing/landingData';
import { isCustomerAuthenticated, loginCustomer, registerCustomer } from '../config/userAuth';
import GoogleSignInButton from '../components/GoogleSignInButton';
import { cn } from '../lib/utils';

type Errors = Partial<Record<'name' | 'email' | 'password' | 'form', string>>;

const UserLogin: React.FC = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const locationState = location.state as { from?: string; reason?: string } | null;
  const redirectTo = locationState?.from || '/account';
  const authReason = locationState?.reason;
  const [isLogin, setIsLogin] = useState(true);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [name, setName] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errors, setErrors] = useState<Errors>({});

  if (isCustomerAuthenticated()) return <Navigate to={redirectTo} replace />;

  const validate = (): Errors => {
    const next: Errors = {};
    if (!isLogin && !name.trim()) next.name = 'Enter your full name.';
    if (!email.trim()) next.email = 'Enter your email address.';
    else if (!/^\S+@\S+\.\S+$/.test(email)) next.email = 'Enter a valid email address.';
    if (!password) next.password = 'Enter your password.';
    else if (!isLogin && password.length < 6) next.password = 'Password must be at least 6 characters.';
    return next;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const found = validate();
    setErrors(found);
    if (Object.keys(found).length) return;

    setIsSubmitting(true);
    try {
      if (isLogin) {
        const profile = await loginCustomer(email, password);
        toast.success(`Welcome back, ${profile.name}!`);
        navigate(redirectTo, { replace: true });
      } else {
        const profile = await registerCustomer({ name, email, password });
        toast.success(`Account created — welcome, ${profile.name}!`);
        navigate(redirectTo, { replace: true });
      }
    } catch (err: unknown) {
      const msg =
        (err as { response?: { data?: { message?: string } } })?.response?.data?.message ||
        (isLogin ? 'Invalid email or password.' : 'Could not create account.');
      setErrors({ form: msg });
    } finally {
      setIsSubmitting(false);
    }
  };

  const switchMode = (login: boolean) => {
    setIsLogin(login);
    setErrors({});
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
        <div role="tablist" aria-label="Account" className="grid grid-cols-2 rounded-lg bg-store-accent-dark p-1">
          {[
            { label: 'Sign in', value: true },
            { label: 'Create account', value: false },
          ].map((tab) => (
            <button
              key={tab.label}
              type="button"
              role="tab"
              aria-selected={isLogin === tab.value}
              onClick={() => switchMode(tab.value)}
              className={cn(
                'h-10 rounded-md text-[14px] font-medium transition-colors',
                isLogin === tab.value ? 'bg-white text-store-charcoal shadow-card' : 'text-store-charcoal-light hover:text-store-charcoal'
              )}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <h1 className="mt-8 font-serif text-[32px] font-semibold tracking-tight text-store-charcoal">
          {isLogin ? 'Welcome back' : 'Create your account'}
        </h1>
        <p className="mt-2 text-[15px] text-store-charcoal-light">
          {authReason
            ? `Sign in or create an account to ${authReason}.`
            : redirectTo === '/checkout'
              ? 'Sign in or create an account to continue to checkout and place your order.'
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
          {!isLogin && (
            <Field label="Full name" required error={errors.name}>
              {(a) => <Input {...a} autoComplete="name" value={name} onChange={(e) => setName(e.target.value)} />}
            </Field>
          )}
          <Field label="Email address" required error={errors.email}>
            {(a) => (
              <Input {...a} type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@example.com" />
            )}
          </Field>
          <Field label="Password" required error={errors.password}>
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
          <Button type="submit" size="lg" fullWidth isLoading={isSubmitting}>
            {isLogin ? 'Sign in' : 'Create account'}
          </Button>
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
      </div>
    </div>
  );
};

export default UserLogin;
