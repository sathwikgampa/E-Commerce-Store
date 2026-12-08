import React, { useEffect, useRef, useState } from 'react';
import { CustomerProfile, getGoogleClientId, loginCustomerWithGoogle } from '../config/userAuth';

interface GoogleAccountsId {
  initialize: (options: {
    client_id: string;
    callback: (response: { credential?: string }) => void;
    auto_select?: boolean;
  }) => void;
  renderButton: (
    parent: HTMLElement,
    options: {
      theme?: 'outline' | 'filled_blue' | 'filled_black';
      size?: 'large' | 'medium' | 'small';
      text?: 'signin_with' | 'signup_with' | 'continue_with' | 'signin';
      shape?: 'rectangular' | 'pill' | 'circle' | 'square';
      width?: number;
      logo_alignment?: 'left' | 'center';
    }
  ) => void;
}

interface GoogleWindow extends Window {
  google?: {
    accounts?: {
      id?: GoogleAccountsId;
    };
  };
}

const loadGsiScript = (): Promise<boolean> =>
  new Promise((resolve) => {
    if ((window as GoogleWindow).google?.accounts?.id) return resolve(true);
    const existing = document.querySelector<HTMLScriptElement>('script[src="https://accounts.google.com/gsi/client"]');
    if (existing) {
      existing.addEventListener('load', () => resolve(true), { once: true });
      existing.addEventListener('error', () => resolve(false), { once: true });
      return;
    }
    const script = document.createElement('script');
    script.src = 'https://accounts.google.com/gsi/client';
    script.async = true;
    script.defer = true;
    script.onload = () => resolve(true);
    script.onerror = () => resolve(false);
    document.head.appendChild(script);
  });

const GoogleLogo: React.FC = () => (
  <svg className="h-4 w-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
    <path
      fill="#4285F4"
      d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z"
    />
    <path
      fill="#34A853"
      d="M12 24c3.3 0 6.08-1.09 8.1-2.96l-3.88-3.05c-1.09.73-2.48 1.16-4.22 1.16-3.24 0-5.98-2.19-6.96-5.14H1.05v3.14C3.06 21.14 7.21 24 12 24Z"
    />
    <path
      fill="#FBBC05"
      d="M5.04 14.01c-.25-.73-.39-1.52-.39-2.34s.14-1.61.39-2.34V6.19H1.05A11.97 11.97 0 0 0 0 11.67c0 1.93.46 3.76 1.05 5.48l3.99-3.14Z"
    />
    <path
      fill="#EA4335"
      d="M12 4.75c1.8 0 3.41.62 4.68 1.84l3.51-3.51C18.07 1.19 15.3 0 12 0 7.21 0 3.06 2.86 1.05 6.86l3.99 3.14c.98-2.95 3.72-5.25 6.96-5.25Z"
    />
  </svg>
);

interface GoogleSignInButtonProps {
  onSuccess: (profile: CustomerProfile) => void;
  onError: (message: string) => void;
  textMode?: 'signin_with' | 'continue_with';
}

const GoogleSignInButton: React.FC<GoogleSignInButtonProps> = ({
  onSuccess,
  onError,
  textMode = 'continue_with',
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const buttonHostRef = useRef<HTMLDivElement>(null);
  const callbacksRef = useRef({ onSuccess, onError });
  callbacksRef.current = { onSuccess, onError };

  const [clientId, setClientId] = useState<string | null>(null);
  const [gsiReady, setGsiReady] = useState(false);
  const [isVerifying, setIsVerifying] = useState(false);

  useEffect(() => {
    let cancelled = false;
    getGoogleClientId().then((id) => {
      if (!cancelled) setClientId(id);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (!clientId) return;
    let cancelled = false;

    const init = async () => {
      const loaded = await loadGsiScript();
      const gsi = (window as GoogleWindow).google?.accounts?.id;
      if (cancelled || !loaded || !gsi || !buttonHostRef.current) return;

      gsi.initialize({
        client_id: clientId,
        callback: async ({ credential }) => {
          if (!credential) {
            callbacksRef.current.onError('Google sign-in was cancelled.');
            return;
          }
          setIsVerifying(true);
          try {
            const profile = await loginCustomerWithGoogle(credential);
            callbacksRef.current.onSuccess(profile);
          } catch (err: unknown) {
            const msg =
              (err as { response?: { data?: { message?: string } } })?.response?.data?.message ||
              (err as Error)?.message ||
              'Google sign-in failed.';
            callbacksRef.current.onError(msg);
          } finally {
            setIsVerifying(false);
          }
        },
      });

      const hostWidth = containerRef.current?.offsetWidth || 320;
      buttonHostRef.current.innerHTML = '';
      gsi.renderButton(buttonHostRef.current, {
        theme: 'outline',
        size: 'large',
        text: textMode,
        shape: 'rectangular',
        width: Math.min(400, Math.max(240, hostWidth)),
        logo_alignment: 'left',
      });
      setGsiReady(true);
    };

    init();
    return () => {
      cancelled = true;
    };
  }, [clientId, textMode]);

  return (
    <div ref={containerRef} className="w-full">
      {clientId && (
        <div
          ref={buttonHostRef}
          className={gsiReady ? 'flex w-full justify-center' : 'hidden'}
          aria-busy={isVerifying}
        />
      )}

      {(!clientId || !gsiReady) && (
        <button
          type="button"
          disabled={isVerifying}
          onClick={() => {
            if (!clientId) {
              callbacksRef.current.onError(
                'Google Sign-In is not configured yet. Add GOOGLE_CLIENT_ID in Render and VITE_GOOGLE_CLIENT_ID in Vercel.'
              );
            }
          }}
          className="inline-flex h-11 w-full items-center justify-center gap-2.5 rounded-lg border border-store-line bg-white px-4 text-[14px] font-medium text-store-charcoal transition-colors hover:bg-store-accent disabled:opacity-60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-store-primary"
        >
          <GoogleLogo />
          {isVerifying ? 'Signing in with Google…' : 'Continue with Google'}
        </button>
      )}
    </div>
  );
};

export default GoogleSignInButton;
