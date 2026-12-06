import axios from 'axios';
import { API_URL } from './api';

const DEFAULT_SESSION_SECONDS = 86400;
const parsedTimeout = Number(import.meta.env.VITE_ADMIN_SESSION_TIMEOUT);
const sessionDurationMs =
  (Number.isFinite(parsedTimeout) && parsedTimeout > 0 ? parsedTimeout : DEFAULT_SESSION_SECONDS) * 1000;

export const ADMIN_CONFIG = {
  tokenKey: 'stm_admin_secure_token',
  sessionExpiryKey: 'stm_admin_session_expiry',
  emailKey: 'stm_admin_email',
};

export const loginAdmin = async (email: string, password: string): Promise<string> => {
  const response = await axios.post<{ token: string; user?: { email?: string; role?: string } }>(
    `${API_URL}/auth/admin-login`,
    { email: email.trim(), password }
  );

  const token = response.data.token;
  if (!token || response.data.user?.role !== 'admin') {
    throw new Error('Unauthorized: Administrator role required');
  }

  const expiry = Date.now() + sessionDurationMs;
  localStorage.setItem(ADMIN_CONFIG.tokenKey, token);
  localStorage.setItem(ADMIN_CONFIG.sessionExpiryKey, expiry.toString());
  localStorage.setItem(ADMIN_CONFIG.emailKey, response.data.user?.email || email.trim());
  return token;
};

export const getAdminToken = (): string | null => {
  return isAdminAuthenticated() ? localStorage.getItem(ADMIN_CONFIG.tokenKey) : null;
};

export const getAdminEmail = (): string => {
  return localStorage.getItem(ADMIN_CONFIG.emailKey) || 'Store Admin';
};

export const isAdminAuthenticated = (): boolean => {
  const token = localStorage.getItem(ADMIN_CONFIG.tokenKey);
  const expiry = localStorage.getItem(ADMIN_CONFIG.sessionExpiryKey);
  if (!token || !expiry) return false;
  if (Date.now() > parseInt(expiry, 10)) {
    clearAdminSession();
    return false;
  }
  return true;
};

export const clearAdminSession = (): void => {
  localStorage.removeItem(ADMIN_CONFIG.tokenKey);
  localStorage.removeItem(ADMIN_CONFIG.sessionExpiryKey);
  localStorage.removeItem(ADMIN_CONFIG.emailKey);
  localStorage.removeItem('admin_token'); // clear legacy token
};
