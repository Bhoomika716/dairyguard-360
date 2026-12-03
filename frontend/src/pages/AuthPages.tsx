import React, { useState } from 'react';
import type { AuthConfig, AuthUser } from '../types';
import {
  isSupabaseClientConfigured,
  signInWithCredentials,
  registerConsumerAccount,
  requestPasswordReset,
  completePasswordReset,
  updateOwnProfileName,
} from '../services/authClient';
import { ROLE_ALLOWED_TABS, ROLE_CODE_TO_LABEL } from '../utils/rbac';
import { IconArrowRight, IconCheck, IconShield } from '../components/ui/Icons';

interface AuthPagesProps {
  mode: 'login' | 'register' | 'forgot-password' | 'reset-password';
  authConfig: AuthConfig | null;
  sessionNotice: string | null;
  onClearNotice: () => void;
  onAuthenticated: (user: AuthUser) => void;
  onNavigate: (tab: string) => void;
}

const LOCAL_FIXTURE_ACCOUNTS = [
  { label: 'Plant Manager', email: 'manager@dairyguard.local', plant: 'Plant 1' },
  { label: 'Quality Manager', email: 'quality@dairyguard.local', plant: 'Plant 1' },
  { label: 'Maintenance Manager', email: 'maintenance@dairyguard.local', plant: 'Plant 1' },
  { label: 'Sustainability Manager', email: 'sustainability@dairyguard.local', plant: 'Plant 1' },
  { label: 'Consumer (Ananya)', email: 'ananya@dairyguard.local', plant: 'Public' },
];

export const AuthPages: React.FC<AuthPagesProps> = ({
  mode,
  authConfig,
  sessionNotice,
  onClearNotice,
  onAuthenticated,
  onNavigate,
}) => {
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [resetToken, setResetToken] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [devPreviewToken, setDevPreviewToken] = useState<string | null>(null);

  const isLocalDevMode = Boolean(
    !isSupabaseClientConfigured() &&
      authConfig?.provider_mode === 'LOCAL_DEV_JWT' &&
      authConfig?.local_dev_jwt_enabled &&
      ['development', 'dev', 'local', 'test'].includes((authConfig?.environment || '').toLowerCase())
  );

  const switchMode = (nextTab: string) => {
    setErrorMsg(null);
    setSuccessMsg(null);
    setPassword('');
    setConfirmPassword('');
    if (nextTab !== 'reset-password') {
      setDevPreviewToken(null);
    }
    onNavigate(nextTab);
  };

  const handleLoginSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    onClearNotice();
    if (!email.trim() || !password) {
      setErrorMsg('Please enter both your email address and password.');
      return;
    }
    setLoading(true);
    try {
      const { user } = await signInWithCredentials(email.trim(), password);
      onAuthenticated(user);
    } catch (err: any) {
      setErrorMsg(err?.message || 'Unable to verify credentials.');
    } finally {
      setLoading(false);
    }
  };

  const handleRegisterSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSuccessMsg(null);
    onClearNotice();
    if (fullName.trim().length < 2) {
      setErrorMsg('Please enter your full name (minimum 2 characters).');
      return;
    }
    if (!email.trim()) {
      setErrorMsg('Please enter a valid email address.');
      return;
    }
    if (password.length < 8) {
      setErrorMsg('Password must be at least 8 characters long.');
      return;
    }
    if (password !== confirmPassword) {
      setErrorMsg('Passwords do not match.');
      return;
    }

    setLoading(true);
    try {
      const res = await registerConsumerAccount(fullName.trim(), email.trim(), password);
      if (res.needsEmailVerification) {
        setSuccessMsg('Account created. Check your email inbox to confirm your address before signing in.');
      } else if (res.user) {
        onAuthenticated(res.user);
      }
    } catch (err: any) {
      setErrorMsg(err?.message || 'Registration failed.');
    } finally {
      setLoading(false);
    }
  };

  const handleForgotSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSuccessMsg(null);
    setDevPreviewToken(null);
    if (!email.trim()) {
      setErrorMsg('Enter your account email address.');
      return;
    }
    setLoading(true);
    try {
      const res = await requestPasswordReset(email.trim());
      setSuccessMsg(res.message);
      if (res.local_reset_token_preview) {
        setDevPreviewToken(res.local_reset_token_preview);
      }
    } catch (err: any) {
      setErrorMsg(err?.message || 'Failed to request password reset.');
    } finally {
      setLoading(false);
    }
  };

  const handleResetSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSuccessMsg(null);
    if (!resetToken.trim() && isLocalDevMode) {
      setErrorMsg('Please paste your password reset token.');
      return;
    }
    if (password.length < 8) {
      setErrorMsg('New password must be at least 8 characters long.');
      return;
    }
    if (password !== confirmPassword) {
      setErrorMsg('Passwords do not match.');
      return;
    }
    setLoading(true);
    try {
      const res = await completePasswordReset(resetToken.trim(), password);
      setSuccessMsg(res.message);
      setTimeout(() => switchMode('login'), 1000);
    } catch (err: any) {
      setErrorMsg(err?.message || 'Password reset failed.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F5F5F0] text-[#17231F] flex flex-col">
      <header className="bg-[#FAFAF7] border-b border-[#DCE1DA] px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between">
        <button
          type="button"
          onClick={() => onNavigate('landing')}
          className="flex items-center gap-2.5 text-left"
        >
          <div className="h-8 w-8 rounded-lg bg-[#176B50] flex items-center justify-center text-white font-heading font-bold text-xs">
            DG
          </div>
          <div>
            <div className="font-heading font-bold text-sm text-[#17231F] leading-none">
              DairyGuard 360
            </div>
            <div className="text-[11px] font-mono text-[#626C65] mt-0.5">
              AUTHENTICATED ACCESS GATEWAY
            </div>
          </div>
        </button>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => switchMode('landing')}
            className="px-3 py-1.5 rounded-lg border border-[#DCE1DA] bg-[#F5F5F0] hover:bg-[#ECEEE9] text-xs font-semibold text-[#17231F] transition"
          >
            Back to Overview
          </button>
          {mode !== 'login' && (
            <button
              type="button"
              onClick={() => switchMode('login')}
              className="px-3 py-1.5 rounded-lg bg-[#176B50] hover:bg-[#11543E] text-white text-xs font-semibold transition"
            >
              Sign In
            </button>
          )}
        </div>
      </header>

      <main className="flex-1 flex items-center justify-center p-4 sm:p-8">
        <div className="w-full max-w-md space-y-5">
          <div className="dg-card p-6 sm:p-8 space-y-6">
            <div className="space-y-1.5">
              <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded bg-[#ECEEE9] border border-[#DCE1DA] text-[10px] font-mono uppercase tracking-wider text-[#176B50] font-semibold">
                <IconShield className="h-3 w-3" />
                <span>
                  {isLocalDevMode ? 'Local Dev JWT Mode' : 'Supabase Auth Mode'}
                </span>
              </div>

              <h1 className="text-2xl font-bold text-[#17231F] tracking-tight pt-1">
                {mode === 'login' && 'Sign in to DairyGuard 360'}
                {mode === 'register' && 'Create Consumer Account'}
                {mode === 'forgot-password' && 'Recover Account Access'}
                {mode === 'reset-password' && 'Set New Password'}
              </h1>

              <p className="text-xs text-[#626C65] leading-relaxed">
                {mode === 'login' &&
                  'Access plant intelligence, operational alerts, or your circular packaging portal based on your server-assigned role.'}
                {mode === 'register' &&
                  'Self-registration provisions a Consumer account for packaging return tracking and circular sustainability rewards. Plant operator roles are provisioned by administrators.'}
                {mode === 'forgot-password' &&
                  'Enter the email address associated with your account to generate a single-use password reset token.'}
                {mode === 'reset-password' &&
                  'Apply your password reset token and configure a strong replacement password.'}
              </p>
            </div>

            {sessionNotice && (
              <div
                role="status"
                className="p-3 rounded-lg bg-[#C98A1C]/15 border border-[#C98A1C]/35 text-xs text-[#17231F]"
              >
                {sessionNotice}
              </div>
            )}

            {errorMsg && (
              <div
                role="alert"
                className="p-3 rounded-lg bg-[#B63A3A]/10 border border-[#B63A3A]/30 text-xs text-[#B63A3A] font-medium"
              >
                {errorMsg}
              </div>
            )}

            {successMsg && (
              <div
                role="status"
                className="p-3 rounded-lg bg-[#247A50]/10 border border-[#247A50]/30 text-xs text-[#176B50] font-medium space-y-2"
              >
                <div className="flex items-start gap-2">
                  <IconCheck className="h-4 w-4 shrink-0 mt-0.5" />
                  <span>{successMsg}</span>
                </div>
                {devPreviewToken && (
                  <div className="pt-2 border-t border-[#247A50]/20 space-y-1.5">
                    <div className="font-mono text-[11px] text-[#17231F] break-all">
                      Local Dev Reset Token: {devPreviewToken}
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setResetToken(devPreviewToken);
                        switchMode('reset-password');
                      }}
                      className="px-2.5 py-1 rounded bg-[#176B50] text-white text-[11px] font-semibold"
                    >
                      Proceed with Reset Token
                    </button>
                  </div>
                )}
              </div>
            )}

            {mode === 'login' && (
              <form onSubmit={handleLoginSubmit} className="space-y-4">
                <div>
                  <label htmlFor="auth-login-email" className="block text-xs font-medium text-[#626C65] mb-1">
                    Email Address
                  </label>
                  <input
                    id="auth-login-email"
                    type="email"
                    autoComplete="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="name@dairyguard.local"
                    className="dg-input w-full px-3 py-2 text-sm"
                  />
                </div>

                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label htmlFor="auth-login-password" className="block text-xs font-medium text-[#626C65]">
                      Password
                    </label>
                    <button
                      type="button"
                      onClick={() => switchMode('forgot-password')}
                      className="text-xs font-medium text-[#176B50] hover:underline"
                    >
                      Forgot password?
                    </button>
                  </div>
                  <div className="relative">
                    <input
                      id="auth-login-password"
                      type={showPassword ? 'text' : 'password'}
                      autoComplete="current-password"
                      required
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="Enter your password"
                      className="dg-input w-full px-3 py-2 pr-16 text-sm"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((v) => !v)}
                      aria-label={showPassword ? 'Hide password' : 'Show password'}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[11px] font-mono text-[#626C65] hover:text-[#17231F]"
                    >
                      {showPassword ? 'Hide' : 'Show'}
                    </button>
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={loading}
                  className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-[#176B50] hover:bg-[#11543E] text-white text-sm font-semibold transition disabled:opacity-60"
                >
                  <span>{loading ? 'Verifying Credentials...' : 'Sign In'}</span>
                  <IconArrowRight className="h-4 w-4" />
                </button>
              </form>
            )}

            {mode === 'register' && (
              <form onSubmit={handleRegisterSubmit} className="space-y-4">
                <div>
                  <label htmlFor="auth-reg-name" className="block text-xs font-medium text-[#626C65] mb-1">
                    Full Name
                  </label>
                  <input
                    id="auth-reg-name"
                    type="text"
                    required
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder="e.g., Meera Krishnan"
                    className="dg-input w-full px-3 py-2 text-sm"
                  />
                </div>

                <div>
                  <label htmlFor="auth-reg-email" className="block text-xs font-medium text-[#626C65] mb-1">
                    Email Address
                  </label>
                  <input
                    id="auth-reg-email"
                    type="email"
                    autoComplete="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="you@example.com"
                    className="dg-input w-full px-3 py-2 text-sm"
                  />
                </div>

                <div>
                  <label htmlFor="auth-reg-password" className="block text-xs font-medium text-[#626C65] mb-1">
                    Password (minimum 8 characters)
                  </label>
                  <div className="relative">
                    <input
                      id="auth-reg-password"
                      type={showPassword ? 'text' : 'password'}
                      autoComplete="new-password"
                      required
                      minLength={8}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      className="dg-input w-full px-3 py-2 pr-16 text-sm"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((v) => !v)}
                      aria-label={showPassword ? 'Hide password' : 'Show password'}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[11px] font-mono text-[#626C65] hover:text-[#17231F]"
                    >
                      {showPassword ? 'Hide' : 'Show'}
                    </button>
                  </div>
                </div>

                <div>
                  <label htmlFor="auth-reg-confirm" className="block text-xs font-medium text-[#626C65] mb-1">
                    Confirm Password
                  </label>
                  <input
                    id="auth-reg-confirm"
                    type={showPassword ? 'text' : 'password'}
                    autoComplete="new-password"
                    required
                    minLength={8}
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    className="dg-input w-full px-3 py-2 text-sm"
                  />
                </div>

                <div className="p-2.5 rounded-lg bg-[#ECEEE9] border border-[#DCE1DA] text-[11px] text-[#626C65]">
                  Account role assigned by server: <strong className="text-[#17231F]">Consumer</strong>
                </div>

                <button
                  type="submit"
                  disabled={loading}
                  className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-[#176B50] hover:bg-[#11543E] text-white text-sm font-semibold transition disabled:opacity-60"
                >
                  <span>{loading ? 'Creating Consumer Account...' : 'Create Consumer Account'}</span>
                  <IconArrowRight className="h-4 w-4" />
                </button>
              </form>
            )}

            {mode === 'forgot-password' && (
              <form onSubmit={handleForgotSubmit} className="space-y-4">
                <div>
                  <label htmlFor="auth-forgot-email" className="block text-xs font-medium text-[#626C65] mb-1">
                    Registered Email Address
                  </label>
                  <input
                    id="auth-forgot-email"
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="you@example.com"
                    className="dg-input w-full px-3 py-2 text-sm"
                  />
                </div>
                <button
                  type="submit"
                  disabled={loading}
                  className="w-full px-4 py-2.5 rounded-lg bg-[#176B50] hover:bg-[#11543E] text-white text-sm font-semibold transition disabled:opacity-60"
                >
                  {loading ? 'Requesting Reset...' : 'Send Password Reset Instructions'}
                </button>
              </form>
            )}

            {mode === 'reset-password' && (
              <form onSubmit={handleResetSubmit} className="space-y-4">
                {isLocalDevMode && (
                  <div>
                    <label htmlFor="auth-reset-token" className="block text-xs font-medium text-[#626C65] mb-1">
                      Reset Token
                    </label>
                    <input
                      id="auth-reset-token"
                      type="text"
                      required
                      value={resetToken}
                      onChange={(e) => setResetToken(e.target.value)}
                      className="dg-input w-full px-3 py-2 font-mono text-xs"
                    />
                  </div>
                )}
                <div>
                  <label htmlFor="auth-reset-pw" className="block text-xs font-medium text-[#626C65] mb-1">
                    New Password (minimum 8 characters)
                  </label>
                  <input
                    id="auth-reset-pw"
                    type="password"
                    required
                    minLength={8}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    className="dg-input w-full px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label htmlFor="auth-reset-confirm" className="block text-xs font-medium text-[#626C65] mb-1">
                    Confirm New Password
                  </label>
                  <input
                    id="auth-reset-confirm"
                    type="password"
                    required
                    minLength={8}
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    className="dg-input w-full px-3 py-2 text-sm"
                  />
                </div>
                <button
                  type="submit"
                  disabled={loading}
                  className="w-full px-4 py-2.5 rounded-lg bg-[#176B50] hover:bg-[#11543E] text-white text-sm font-semibold transition disabled:opacity-60"
                >
                  {loading ? 'Updating Password...' : 'Confirm Password Reset'}
                </button>
              </form>
            )}

            <div className="pt-4 border-t border-[#DCE1DA] flex flex-wrap items-center justify-between gap-2 text-xs text-[#626C65]">
              {mode === 'login' ? (
                <>
                  <span>New sustainability participant?</span>
                  <button
                    type="button"
                    onClick={() => switchMode('register')}
                    className="font-semibold text-[#176B50] hover:underline"
                  >
                    Create Consumer Account
                  </button>
                </>
              ) : (
                <>
                  <span>Already have an account?</span>
                  <button
                    type="button"
                    onClick={() => switchMode('login')}
                    className="font-semibold text-[#176B50] hover:underline"
                  >
                    Return to Sign In
                  </button>
                </>
              )}
            </div>
          </div>

          {mode === 'login' && isLocalDevMode && (
            <section className="p-4 rounded-xl bg-[#ECEEE9] border border-[#DCE1DA] space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="font-mono text-[11px] font-semibold uppercase tracking-wider text-[#17231F]">
                  Local Dev Test Fixtures
                </span>
                <span className="text-[10px] font-mono text-[#626C65]">
                  SQLite Isolated Mode
                </span>
              </div>
              <p className="text-[11px] text-[#626C65] leading-snug">
                Select a seeded role email below to populate the login field, then enter the password configured in <code className="font-mono text-[#17231F]">LOCAL_DEV_TEST_PASSWORD</code>.
              </p>
              <div className="flex flex-wrap gap-1.5">
                {LOCAL_FIXTURE_ACCOUNTS.map((acct) => (
                  <button
                    key={acct.email}
                    type="button"
                    onClick={() => setEmail(acct.email)}
                    className="px-2.5 py-1 rounded border border-[#DCE1DA] bg-[#FAFAF7] hover:border-[#176B50] text-[11px] font-medium text-[#17231F] transition"
                  >
                    {acct.label}
                  </button>
                ))}
              </div>
            </section>
          )}
        </div>
      </main>
    </div>
  );
};

interface AuthProfilePageProps {
  user: AuthUser;
  onUserUpdated: (user: AuthUser) => void;
  onSignOut: () => void;
  onNavigate: (tab: string) => void;
}

export const AuthProfilePage: React.FC<AuthProfilePageProps> = ({
  user,
  onUserUpdated,
  onSignOut,
  onNavigate,
}) => {
  const [draftName, setDraftName] = useState<string | null>(null);
  const fullName = draftName ?? user.full_name;
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setNotice(null);
    setErrorMsg(null);
    setSaving(true);
    try {
      const updated = await updateOwnProfileName(fullName.trim());
      setDraftName(null);
      onUserUpdated(updated);
      setNotice('Profile display name saved.');
    } catch (err: any) {
      setErrorMsg(err?.message || 'Unable to update profile.');
    } finally {
      setSaving(false);
    }
  };

  const allowedModules = (ROLE_ALLOWED_TABS[user.role] || []).filter(
    (t) => !['landing', 'privacy', 'terms', 'profile'].includes(t)
  );

  return (
    <div className="space-y-6 max-w-3xl">
      <div className="flex flex-wrap items-start justify-between gap-4 pb-4 border-b border-[#DCE1DA]">
        <div>
          <h1 className="text-2xl font-bold text-[#17231F] tracking-tight">
            Account &amp; Role Profile
          </h1>
          <p className="text-sm text-[#626C65] mt-1">
            View server-verified RBAC assignment, plant scope, and manage your display name.
          </p>
        </div>
        <button
          type="button"
          onClick={onSignOut}
          className="px-3.5 py-2 rounded-lg border border-[#B63A3A]/35 bg-[#B63A3A]/10 hover:bg-[#B63A3A]/15 text-xs font-semibold text-[#9E2A2A] transition"
        >
          Sign Out
        </button>
      </div>

      {notice && (
        <div role="status" className="p-3 rounded-lg bg-[#247A50]/10 border border-[#247A50]/30 text-xs text-[#176B50] font-medium flex items-center gap-2">
          <IconCheck className="h-4 w-4" />
          <span>{notice}</span>
        </div>
      )}
      {errorMsg && (
        <div role="alert" className="p-3 rounded-lg bg-[#B63A3A]/10 border border-[#B63A3A]/30 text-xs text-[#B63A3A] font-medium">
          {errorMsg}
        </div>
      )}

      <section className="dg-card p-6 space-y-4">
        <h2 className="text-base font-bold text-[#17231F]">Server-Verified Identity &amp; Authorization</h2>
        <div className="grid sm:grid-cols-2 gap-4 text-xs">
          <div className="p-3 rounded-lg bg-[#F5F5F0] border border-[#DCE1DA]">
            <div className="font-mono uppercase text-[#626C65]">Email</div>
            <div className="font-mono font-semibold text-[#17231F] mt-1">{user.email}</div>
          </div>
          <div className="p-3 rounded-lg bg-[#F5F5F0] border border-[#DCE1DA]">
            <div className="font-mono uppercase text-[#626C65]">Assigned Role</div>
            <div className="font-semibold text-[#176B50] mt-1">
              {ROLE_CODE_TO_LABEL[user.role] || user.role_label} ({user.role})
            </div>
          </div>
          <div className="p-3 rounded-lg bg-[#F5F5F0] border border-[#DCE1DA]">
            <div className="font-mono uppercase text-[#626C65]">Plant Scope</div>
            <div className="font-mono font-semibold text-[#17231F] mt-1">
              {user.plant_id ? `Plant ID #${user.plant_id}` : 'Public Consumer Network'}
            </div>
          </div>
          <div className="p-3 rounded-lg bg-[#F5F5F0] border border-[#DCE1DA]">
            <div className="font-mono uppercase text-[#626C65]">Auth Provider Mode</div>
            <div className="font-mono font-semibold text-[#17231F] mt-1">
              {user.provider_mode || 'LOCAL_DEV_JWT'}
            </div>
          </div>
        </div>

        <div className="space-y-1.5 pt-2">
          <div className="text-xs font-medium text-[#626C65]">Authorized Workspace Modules</div>
          <div className="flex flex-wrap gap-1.5">
            {allowedModules.map((mod) => (
              <button
                key={mod}
                type="button"
                onClick={() => onNavigate(mod)}
                className="px-2.5 py-1 rounded bg-[#ECEEE9] border border-[#DCE1DA] hover:border-[#176B50] text-xs font-mono text-[#17231F] transition"
              >
                {mod}
              </button>
            ))}
          </div>
        </div>
      </section>

      <section className="dg-card p-6 space-y-4">
        <h2 className="text-base font-bold text-[#17231F]">Update Display Name</h2>
        <form onSubmit={handleSave} className="space-y-3 max-w-sm">
          <div>
            <label htmlFor="profile-full-name" className="block text-xs font-medium text-[#626C65] mb-1">
              Full Name
            </label>
            <input
              id="profile-full-name"
              type="text"
              required
              minLength={2}
              value={fullName}
              onChange={(e) => setDraftName(e.target.value)}
              className="dg-input w-full px-3 py-2 text-sm"
            />
          </div>
          <p className="text-[11px] text-[#626C65]">
            Role and plant assignment changes require an administrator and cannot be altered via self-service.
          </p>
          <button
            type="submit"
            disabled={saving}
            className="px-4 py-2 rounded-lg bg-[#176B50] hover:bg-[#11543E] text-white text-xs font-semibold transition disabled:opacity-60"
          >
            {saving ? 'Saving...' : 'Save Display Name'}
          </button>
        </form>
      </section>
    </div>
  );
};
