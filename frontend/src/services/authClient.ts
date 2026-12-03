import { createClient, SupabaseClient } from '@supabase/supabase-js';
import type { AuthConfig, AuthProviderMode, AuthSessionResponse, AuthUser } from '../types';

const VITE_API_URL = import.meta.env.VITE_API_URL || '';
const API_BASE = VITE_API_URL ? `${VITE_API_URL.replace(/\/$/, '')}/api` : '/api';

const SUPABASE_URL = (import.meta.env.VITE_SUPABASE_URL || '').trim();
const SUPABASE_ANON_KEY = (import.meta.env.VITE_SUPABASE_ANON_KEY || '').trim();

const TOKEN_STORAGE_KEY = 'dairyguard_access_token';
const EXPIRES_STORAGE_KEY = 'dairyguard_token_expires_at';
const USER_STORAGE_KEY = 'dairyguard_auth_user';

let supabaseInstance: SupabaseClient | null = null;

export function isSupabaseClientConfigured(): boolean {
  return Boolean(SUPABASE_URL && SUPABASE_ANON_KEY);
}

export function getSupabaseClient(): SupabaseClient | null {
  if (!isSupabaseClientConfigured()) return null;
  if (!supabaseInstance) {
    supabaseInstance = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: true,
      },
    });
  }
  return supabaseInstance;
}

type ExpiryListener = (reason: string) => void;
const expiryListeners = new Set<ExpiryListener>();

export function subscribeSessionExpired(listener: ExpiryListener): () => void {
  expiryListeners.add(listener);
  return () => {
    expiryListeners.delete(listener);
  };
}

export function notifySessionExpired(reason = 'Your session expired or was signed out. Please sign in again.') {
  clearStoredSession();
  expiryListeners.forEach((fn) => fn(reason));
}

export function getStoredToken(): string | null {
  try {
    const token = localStorage.getItem(TOKEN_STORAGE_KEY);
    if (!token) return null;
    const expiresAt = localStorage.getItem(EXPIRES_STORAGE_KEY);
    if (expiresAt) {
      const expMs = Date.parse(expiresAt);
      if (!Number.isNaN(expMs) && Date.now() >= expMs) {
        clearStoredSession();
        return null;
      }
    }
    return token;
  } catch {
    return null;
  }
}

export function getStoredUser(): AuthUser | null {
  try {
    const raw = localStorage.getItem(USER_STORAGE_KEY);
    if (!raw) return null;
    return JSON.parse(raw) as AuthUser;
  } catch {
    return null;
  }
}

export function storeSession(session: AuthSessionResponse) {
  try {
    localStorage.setItem(TOKEN_STORAGE_KEY, session.access_token);
    localStorage.setItem(EXPIRES_STORAGE_KEY, session.expires_at);
    localStorage.setItem(USER_STORAGE_KEY, JSON.stringify(session.user));
  } catch {
    // Ignore storage quota issues cleanly
  }
}

export function updateStoredUser(user: AuthUser) {
  try {
    localStorage.setItem(USER_STORAGE_KEY, JSON.stringify(user));
  } catch {
    // Ignore
  }
}

export function clearStoredSession() {
  try {
    localStorage.removeItem(TOKEN_STORAGE_KEY);
    localStorage.removeItem(EXPIRES_STORAGE_KEY);
    localStorage.removeItem(USER_STORAGE_KEY);
  } catch {
    // Ignore
  }
}

export async function getActiveBearerToken(): Promise<string | null> {
  const client = getSupabaseClient();
  if (client) {
    const { data } = await client.auth.getSession();
    if (data.session?.access_token) {
      return data.session.access_token;
    }
  }
  return getStoredToken();
}

export async function fetchAuthConfig(): Promise<AuthConfig> {
  const res = await fetch(`${API_BASE}/auth/config`);
  if (!res.ok) {
    return {
      provider_mode: isSupabaseClientConfigured() ? 'SUPABASE_AUTH' : 'LOCAL_DEV_JWT',
      supabase_configured: isSupabaseClientConfigured(),
      local_dev_jwt_enabled: !isSupabaseClientConfigured(),
      valid_roles: ['consumer', 'maintenance_manager', 'plant_manager', 'quality_manager', 'sustainability_manager'],
      environment: 'development',
    };
  }
  return res.json();
}

async function parseAuthError(res: Response, fallback: string): Promise<never> {
  const data = await res.json().catch(() => null);
  const detail = data?.detail || fallback;
  throw new Error(typeof detail === 'string' ? detail : fallback);
}

export async function signInWithCredentials(email: string, password: string): Promise<{ user: AuthUser; providerMode: AuthProviderMode }> {
  const client = getSupabaseClient();
  if (client) {
    const { data, error } = await client.auth.signInWithPassword({ email, password });
    if (error || !data.session?.access_token) {
      throw new Error(error?.message || 'Supabase sign-in failed.');
    }
    const meRes = await fetch(`${API_BASE}/auth/me`, {
      headers: { Authorization: `Bearer ${data.session.access_token}` },
    });
    if (!meRes.ok) return parseAuthError(meRes, 'Failed to load authenticated profile.');
    const user: AuthUser = await meRes.json();
    updateStoredUser(user);
    return { user, providerMode: 'SUPABASE_AUTH' };
  }

  const res = await fetch(`${API_BASE}/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password }),
  });
  if (!res.ok) return parseAuthError(res, 'Sign-in failed.');
  const session: AuthSessionResponse = await res.json();
  storeSession(session);
  return { user: session.user, providerMode: session.provider_mode };
}

export async function registerConsumerAccount(fullName: string, email: string, password: string): Promise<{ user: AuthUser | null; needsEmailVerification?: boolean; providerMode: AuthProviderMode }> {
  const client = getSupabaseClient();
  if (client) {
    const emailRedirectTo = typeof window !== 'undefined' ? `${window.location.origin}/login` : undefined;
    const { data, error } = await client.auth.signUp({
      email,
      password,
      options: {
        data: { full_name: fullName },
        ...(emailRedirectTo ? { emailRedirectTo } : {}),
      },
    });
    if (error) {
      throw new Error(error.message);
    }
    if (!data.session?.access_token) {
      return { user: null, needsEmailVerification: true, providerMode: 'SUPABASE_AUTH' };
    }
    const meRes = await fetch(`${API_BASE}/auth/me`, {
      headers: { Authorization: `Bearer ${data.session.access_token}` },
    });
    if (!meRes.ok) return parseAuthError(meRes, 'Failed to synchronize Consumer profile.');
    const user: AuthUser = await meRes.json();
    updateStoredUser(user);
    return { user, providerMode: 'SUPABASE_AUTH' };
  }

  const res = await fetch(`${API_BASE}/auth/register`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ full_name: fullName, email, password }),
  });
  if (!res.ok) return parseAuthError(res, 'Consumer registration failed.');
  const session: AuthSessionResponse = await res.json();
  storeSession(session);
  return { user: session.user, providerMode: session.provider_mode };
}

export async function signOutCurrentSession(): Promise<void> {
  const token = await getActiveBearerToken();
  if (token) {
    try {
      await fetch(`${API_BASE}/auth/logout`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
      });
    } catch {
      // Clear local session regardless of network hiccup
    }
  }
  const client = getSupabaseClient();
  if (client) {
    await client.auth.signOut().catch(() => null);
  }
  clearStoredSession();
}

export async function requestPasswordReset(email: string): Promise<{ message: string; local_reset_token_preview?: string }> {
  const client = getSupabaseClient();
  if (client) {
    const redirectTo = `${window.location.origin}/reset-password`;
    const { error } = await client.auth.resetPasswordForEmail(email, { redirectTo });
    if (error) throw new Error(error.message);
    return { message: 'Password recovery email requested via Supabase Auth.' };
  }

  const res = await fetch(`${API_BASE}/auth/forgot-password`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email }),
  });
  if (!res.ok) return parseAuthError(res, 'Failed to initiate password reset.');
  return res.json();
}

export async function completePasswordReset(token: string, newPassword: string): Promise<{ message: string }> {
  const client = getSupabaseClient();
  if (client) {
    const { error } = await client.auth.updateUser({ password: newPassword });
    if (error) throw new Error(error.message);
    return { message: 'Password updated successfully.' };
  }

  const res = await fetch(`${API_BASE}/auth/reset-password`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ token, new_password: newPassword }),
  });
  if (!res.ok) return parseAuthError(res, 'Failed to reset password.');
  return res.json();
}

export async function fetchAuthenticatedUser(): Promise<AuthUser | null> {
  const token = await getActiveBearerToken();
  if (!token) return null;
  const res = await fetch(`${API_BASE}/auth/me`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  if (res.status === 401) {
    clearStoredSession();
    return null;
  }
  if (!res.ok) return null;
  const user: AuthUser = await res.json();
  updateStoredUser(user);
  return user;
}

export async function updateOwnProfileName(fullName: string): Promise<AuthUser> {
  const token = await getActiveBearerToken();
  if (!token) throw new Error('Authentication required.');
  const res = await fetch(`${API_BASE}/auth/profile`, {
    method: 'PATCH',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({ full_name: fullName }),
  });
  if (!res.ok) return parseAuthError(res, 'Failed to update profile.');
  const user: AuthUser = await res.json();
  updateStoredUser(user);
  return user;
}
