import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Cookie } from 'lucide-react';
import { Button } from './ui/Button';
import {
  CookiePreference,
  OPEN_COOKIE_SETTINGS_EVENT,
  getCookieConsent,
  saveCookieConsent,
} from '../lib/cookieConsent';

const CookieConsentBanner: React.FC = () => {
  const [visible, setVisible] = useState(() => !getCookieConsent());

  useEffect(() => {
    const handleOpen = () => setVisible(true);
    window.addEventListener(OPEN_COOKIE_SETTINGS_EVENT, handleOpen);
    return () => window.removeEventListener(OPEN_COOKIE_SETTINGS_EVENT, handleOpen);
  }, []);

  if (!visible) return null;

  const choose = (choice: CookiePreference) => {
    saveCookieConsent(choice);
    setVisible(false);
  };

  return (
    <aside
      role="region"
      aria-label="Cookie and storage preferences"
      className="fixed inset-x-3 bottom-[4.5rem] z-50 mx-auto max-w-3xl rounded-2xl border border-store-line bg-white p-4 shadow-modal sm:p-5 md:bottom-4"
    >
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex gap-3">
          <span className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-store-accent-dark text-store-primary">
            <Cookie className="h-4 w-4" aria-hidden="true" />
          </span>
          <div className="text-[13px] leading-relaxed text-store-charcoal-light">
            <p className="font-semibold text-store-charcoal">Your privacy &amp; cookie choices</p>
            <p className="mt-0.5">
              We use essential browser storage for your cart, wishlist, and sign-in session — no ad trackers or analytics
              pixels. Optional third-party features (Google Sign-In or interactive maps) only load when you choose them.{' '}
              <Link to="/cookie-policy" className="font-medium text-store-primary underline underline-offset-4">
                Cookie policy
              </Link>
              .
            </p>
          </div>
        </div>
        <div className="flex shrink-0 flex-wrap gap-2 sm:flex-nowrap">
          <Button type="button" variant="secondary" size="sm" onClick={() => choose('essential')}>
            Essential only
          </Button>
          <Button type="button" variant="primary" size="sm" onClick={() => choose('all')}>
            Accept all
          </Button>
        </div>
      </div>
    </aside>
  );
};

export default CookieConsentBanner;
