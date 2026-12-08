export type CookiePreference = 'essential' | 'all';

const COOKIE_CONSENT_KEY = 'stm_cookie_consent';
export const OPEN_COOKIE_SETTINGS_EVENT = 'stm-open-cookie-settings';

export interface CookieConsentRecord {
  choice: CookiePreference;
  updatedAt: string;
}

export const getCookieConsent = (): CookieConsentRecord | null => {
  try {
    const raw = localStorage.getItem(COOKIE_CONSENT_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as CookieConsentRecord;
    if (parsed?.choice === 'essential' || parsed?.choice === 'all') return parsed;
    return null;
  } catch {
    return null;
  }
};

export const saveCookieConsent = (choice: CookiePreference): CookieConsentRecord => {
  const record: CookieConsentRecord = {
    choice,
    updatedAt: new Date().toISOString(),
  };
  try {
    localStorage.setItem(COOKIE_CONSENT_KEY, JSON.stringify(record));
  } catch {
    // ignore storage failures in private browsing
  }
  return record;
};

export const openCookieSettings = () => {
  window.dispatchEvent(new CustomEvent(OPEN_COOKIE_SETTINGS_EVENT));
};
