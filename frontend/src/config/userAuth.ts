import axios from 'axios';
import { API_URL } from './api';
import { getAdminToken } from './adminAuth';

const USER_TOKEN_KEY = 'stm_user_token';
const USER_PROFILE_KEY = 'stm_user_profile';

export interface CustomerProfile {
  _id: string;
  name: string;
  email: string;
  phone?: string;
  role: string;
}

interface AuthResponse {
  _id: string;
  name: string;
  email: string;
  role: string;
  token: string;
}

const persistCustomerSession = (data: AuthResponse): CustomerProfile => {
  if (data.role === 'admin') {
    throw new Error('Administrator accounts must sign in through the staff admin portal.');
  }
  const profile: CustomerProfile = {
    _id: data._id,
    name: data.name,
    email: data.email,
    role: data.role,
  };
  localStorage.setItem(USER_TOKEN_KEY, data.token);
  localStorage.setItem(USER_PROFILE_KEY, JSON.stringify(profile));
  return profile;
};

export const loginCustomer = async (email: string, password: string): Promise<CustomerProfile> => {
  const res = await axios.post<AuthResponse>(`${API_URL}/auth/login`, {
    email: email.trim(),
    password,
  });
  return persistCustomerSession(res.data);
};

export const registerCustomer = async (payload: {
  name: string;
  email: string;
  password: string;
  phone?: string;
  ageConsent?: boolean;
  termsAccepted?: boolean;
  marketingOptIn?: boolean;
}): Promise<CustomerProfile> => {
  const res = await axios.post<AuthResponse>(`${API_URL}/auth/register`, {
    name: payload.name.trim(),
    email: payload.email.trim(),
    password: payload.password,
    phone: payload.phone?.trim() || '',
    ageConsent: Boolean(payload.ageConsent),
    termsAccepted: Boolean(payload.termsAccepted),
    marketingOptIn: Boolean(payload.marketingOptIn),
  });
  return persistCustomerSession(res.data);
};

export const loginCustomerWithGoogle = async (credential: string): Promise<CustomerProfile> => {
  const res = await axios.post<AuthResponse>(`${API_URL}/auth/google`, {
    credential,
    ageConsent: true,
    termsAccepted: true,
  });
  return persistCustomerSession(res.data);
};

export const deleteCustomerAccount = async (): Promise<void> => {
  await axios.delete(`${API_URL}/auth/account`, {
    headers: getCustomerAuthHeaders(),
  });
  logoutCustomer();
};

export const unsubscribeCustomerEmail = async (email: string): Promise<void> => {
  await axios.post(`${API_URL}/auth/unsubscribe`, { email });
};

export const requestPasswordReset = async (email: string): Promise<{ message: string }> => {
  const res = await axios.post<{ message: string }>(`${API_URL}/auth/forgot-password`, { email });
  return res.data;
};

export const resetCustomerPassword = async (payload: {
  token: string;
  password: string;
}): Promise<{ message: string }> => {
  const res = await axios.post<{ message: string }>(`${API_URL}/auth/reset-password`, payload);
  return res.data;
};

export const getGoogleClientId = async (): Promise<string | null> => {
  const envClientId = import.meta.env.VITE_GOOGLE_CLIENT_ID;
  if (envClientId && String(envClientId).trim()) {
    return String(envClientId).trim();
  }
  try {
    const res = await axios.get<{ googleClientId?: string | null }>(`${API_URL}/auth/config`);
    return res.data?.googleClientId || null;
  } catch {
    return null;
  }
};

const isJwtExpired = (token: string): boolean => {
  try {
    const part = token.split('.')[1];
    if (!part) return true;
    const decoded = JSON.parse(atob(part.replace(/-/g, '+').replace(/_/g, '/'))) as { exp?: number };
    return typeof decoded.exp === 'number' && Date.now() >= decoded.exp * 1000;
  } catch {
    return true;
  }
};

export const getUserToken = (): string | null => {
  const token = localStorage.getItem(USER_TOKEN_KEY);
  if (!token) return null;
  if (isJwtExpired(token)) {
    logoutCustomer();
    return null;
  }
  return token;
};

export const getUserProfile = (): CustomerProfile | null => {
  try {
    const raw = localStorage.getItem(USER_PROFILE_KEY);
    return raw ? (JSON.parse(raw) as CustomerProfile) : null;
  } catch {
    return null;
  }
};

export const isCustomerAuthenticated = (): boolean => Boolean(getUserToken());

export const logoutCustomer = (): void => {
  localStorage.removeItem(USER_TOKEN_KEY);
  localStorage.removeItem(USER_PROFILE_KEY);
};

export const getAdminAuthHeaders = (): Record<string, string> => {
  const token = getAdminToken();
  return token ? { Authorization: `Bearer ${token}` } : {};
};

export const getCustomerAuthHeaders = (): Record<string, string> => {
  const token = getUserToken();
  return token ? { Authorization: `Bearer ${token}` } : {};
};

export const getAnyAuthHeaders = (): Record<string, string> => {
  const token = getAdminToken() || getUserToken();
  return token ? { Authorization: `Bearer ${token}` } : {};
};
