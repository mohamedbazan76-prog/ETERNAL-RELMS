import React, { useState } from 'react';
import { KeyRound, LogIn, ShieldCheck, UserPlus } from 'lucide-react';
import { portalApi, setPortalAuthToken, type AuthSessionResponse } from '../services/portalApi';
import { getBreadcrumbTrail } from '../shared/portalShowcase';
import { PageBannerHeader } from './portalHelpers';

interface AuthPageProps {
  mode: 'login' | 'register';
  onAuthenticated: (res: AuthSessionResponse, navigateTo?: string) => void;
  onGoogleSignIn: () => Promise<void>;
  onNavigate: (path: string) => void;
}

export const AuthPages: React.FC<AuthPageProps> = ({
  mode,
  onAuthenticated,
  onGoogleSignIn,
  onNavigate,
}) => {
  const [email, setEmail] = useState('');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [acceptTerms, setAcceptTerms] = useState(false);
  const [showReset, setShowReset] = useState(false);
  const [resetMethod, setResetMethod] = useState<'emailCode' | 'recoveryKey'>('emailCode');
  const [emailResetCode, setEmailResetCode] = useState('');
  const [resetPreviewCode, setResetPreviewCode] = useState<string | null>(null);
  const [recoveryCode, setRecoveryCode] = useState('');
  const [resetNewPassword, setResetNewPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [infoMsg, setInfoMsg] = useState<string | null>(null);
  const [issuedRecovery, setIssuedRecovery] = useState<string | null>(null);
  const [issuedVerifyPreview, setIssuedVerifyPreview] = useState<string | null>(null);

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (password !== confirmPassword) {
      setError('Passwords do not match.');
      return;
    }
    if (!acceptTerms) {
      setError('You must accept the Eternal Realms Terms of Service and Realm Rules.');
      return;
    }
    setBusy(true);
    try {
      const res = await portalApi.register({ email, username, password, acceptTerms: true });
      setPortalAuthToken(res.token);
      if (res.recoveryCode) {
        setIssuedRecovery(res.recoveryCode);
      }
      if (res.verifyPreviewCode) {
        setIssuedVerifyPreview(res.verifyPreviewCode);
      }
      onAuthenticated(res, res.recoveryCode ? undefined : '/account');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Registration failed.');
    } finally {
      setBusy(false);
    }
  };

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      const res = await portalApi.login({ email, password });
      setPortalAuthToken(res.token);
      onAuthenticated(res, '/account');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Sign-in failed.');
    } finally {
      setBusy(false);
    }
  };

  const handleRequestResetCode = async () => {
    setError(null);
    setInfoMsg(null);
    setResetPreviewCode(null);
    if (!email.trim()) {
      setError('Enter your verified account email first.');
      return;
    }
    setBusy(true);
    try {
      const res = await portalApi.requestResetCode(email);
      if (res.previewCode) {
        setResetPreviewCode(res.previewCode);
      }
      setInfoMsg(
        res.previewCode
          ? `Reset code issued (valid ${res.expiresInMinutes} min): ${res.previewCode}`
          : 'Reset code dispatched to your verified email address.'
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to send password reset code.');
    } finally {
      setBusy(false);
    }
  };

  const handleConfirmReset = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setInfoMsg(null);
    setBusy(true);
    try {
      const out = await portalApi.confirmPasswordReset({
        email,
        recoveryCode: resetMethod === 'recoveryKey' ? recoveryCode : undefined,
        emailCode: resetMethod === 'emailCode' ? emailResetCode : undefined,
        newPassword: resetNewPassword,
      });
      setInfoMsg(
        `Password updated! Your new rotated Account Recovery Key is: ${out.newRecoveryCode}. Save it securely, then sign in.`
      );
      setShowReset(false);
      setRecoveryCode('');
      setEmailResetCode('');
      setResetPreviewCode(null);
      setResetNewPassword('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Password reset failed.');
    } finally {
      setBusy(false);
    }
  };

  const handleGoogle = async () => {
    setError(null);
    setBusy(true);
    try {
      await onGoogleSignIn();
      onNavigate('/account');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Google Sign-In failed.');
    } finally {
      setBusy(false);
    }
  };

  if (issuedRecovery) {
    return (
      <div>
        <PageBannerHeader
          kicker="Account Created"
          title="Save Your Account Recovery Key"
          subtitle="Keep this recovery key somewhere safe. It allows you to reset your password if you ever lose access."
        />
        <div className="mx-auto max-w-lg px-4 py-12">
          <div className="rounded-xl border border-[#f6d365]/60 bg-[#101622] p-6 sm:p-8 space-y-5">
            <div className="flex items-center gap-2 text-[#f6d365]">
              <ShieldCheck className="h-5 w-5" />
              <h2 className="font-display text-lg font-bold">Account Registered</h2>
            </div>
            <p className="text-sm text-[#cbbda4]">
              Your account is active. Write down or store this one-time Recovery Key before continuing:
            </p>
            <div className="rounded-lg border border-slate-700 bg-[#080b10] px-4 py-3 text-center font-mono-num text-lg font-bold tracking-wider text-[#f6d365]">
              {issuedRecovery}
            </div>
            {issuedVerifyPreview && (
              <p className="rounded-lg border border-emerald-500/35 bg-emerald-950/25 px-3 py-2 text-xs text-emerald-200">
                Email verification code ready on your Account page: <strong className="font-mono-num">{issuedVerifyPreview}</strong>
              </p>
            )}
            <button
              type="button"
              data-testid="recovery-continue-btn"
              onClick={() => onNavigate('/account')}
              className="w-full min-h-[44px] rounded-lg bg-gradient-to-b from-[#e4be6d] to-[#b4893d] font-display text-sm font-bold text-[#0b0e14]"
            >
              Continue to Account Management
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div>
      <PageBannerHeader
        kicker={mode === 'register' ? 'Join Eldoria' : 'Adventurer Portal'}
        title={mode === 'register' ? 'Create Eternal Realms Account' : 'Account Login'}
        subtitle={
          mode === 'register'
            ? 'One account lets you create and manage multiple heroes, form guilds, and sync progression.'
            : 'Sign in with your Eternal Realms credentials or Google account.'
        }
        breadcrumbs={getBreadcrumbTrail(mode === 'register' ? '/register' : '/login')}
        onNavigate={onNavigate}
      />

      <div className="mx-auto max-w-md px-4 py-10 sm:py-14">
        <div className="rounded-xl border border-slate-800 bg-[#0e131d] p-6 sm:p-8 space-y-6 shadow-2xl">
          {error && (
            <div role="alert" className="rounded-lg border border-red-500/50 bg-red-950/40 px-3.5 py-2.5 text-xs text-red-200">
              {error}
            </div>
          )}
          {infoMsg && (
            <div className="rounded-lg border border-emerald-500/50 bg-emerald-950/40 px-3.5 py-2.5 text-xs text-emerald-200">
              {infoMsg}
            </div>
          )}

          {showReset ? (
            <form onSubmit={handleConfirmReset} className="space-y-4">
              <div className="flex items-center gap-2 text-sm font-semibold text-[#f6d365]">
                <KeyRound className="h-4 w-4" />
                <span>Reset Account Password</span>
              </div>
              <div className="grid grid-cols-2 gap-1.5 rounded-lg border border-slate-800 bg-[#080c12] p-1 text-xs">
                <button
                  type="button"
                  onClick={() => setResetMethod('emailCode')}
                  className={`rounded-md py-1.5 font-semibold ${
                    resetMethod === 'emailCode' ? 'bg-[#b8914c] text-[#090c12]' : 'text-slate-300'
                  }`}
                >
                  Verified Email Code
                </button>
                <button
                  type="button"
                  onClick={() => setResetMethod('recoveryKey')}
                  className={`rounded-md py-1.5 font-semibold ${
                    resetMethod === 'recoveryKey' ? 'bg-[#b8914c] text-[#090c12]' : 'text-slate-300'
                  }`}
                >
                  Recovery Key
                </button>
              </div>
              <div className="space-y-1.5">
                <label className="block text-xs font-medium text-slate-300" htmlFor="reset-email">
                  Account Email
                </label>
                <div className="flex gap-2">
                  <input
                    id="reset-email"
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    className="min-h-[42px] flex-1 rounded-lg border border-slate-700 bg-[#080c12] px-3.5 text-sm text-white outline-none focus:border-[#f6d365]"
                  />
                  {resetMethod === 'emailCode' && (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void handleRequestResetCode()}
                      className="rounded-lg border border-[#c5a059]/60 bg-[#141c2b] px-3 text-xs font-semibold text-[#f6d365] whitespace-nowrap"
                    >
                      Send Code
                    </button>
                  )}
                </div>
                {resetPreviewCode && resetMethod === 'emailCode' && (
                  <p className="font-mono-num text-[11px] text-emerald-300">
                    Reset Code: {resetPreviewCode}
                  </p>
                )}
              </div>
              {resetMethod === 'emailCode' ? (
                <div className="space-y-1.5">
                  <label className="block text-xs font-medium text-slate-300" htmlFor="reset-email-code">
                    6-Digit Reset Code
                  </label>
                  <input
                    id="reset-email-code"
                    type="text"
                    required
                    placeholder="123456"
                    value={emailResetCode}
                    onChange={(e) => setEmailResetCode(e.target.value)}
                    className="min-h-[42px] w-full rounded-lg border border-slate-700 bg-[#080c12] px-3.5 font-mono-num text-sm text-white outline-none focus:border-[#f6d365]"
                  />
                </div>
              ) : (
                <div className="space-y-1.5">
                  <label className="block text-xs font-medium text-slate-300" htmlFor="reset-key">
                    Account Recovery Key
                  </label>
                  <input
                    id="reset-key"
                    type="text"
                    required
                    placeholder="ER-XXXXXX-XXXXXX"
                    value={recoveryCode}
                    onChange={(e) => setRecoveryCode(e.target.value)}
                    className="min-h-[42px] w-full rounded-lg border border-slate-700 bg-[#080c12] px-3.5 font-mono-num text-sm text-white outline-none focus:border-[#f6d365]"
                  />
                </div>
              )}
              <div className="space-y-1.5">
                <label className="block text-xs font-medium text-slate-300" htmlFor="reset-pass">
                  New Password (8+ chars)
                </label>
                <input
                  id="reset-pass"
                  type="password"
                  minLength={8}
                  required
                  value={resetNewPassword}
                  onChange={(e) => setResetNewPassword(e.target.value)}
                  className="min-h-[42px] w-full rounded-lg border border-slate-700 bg-[#080c12] px-3.5 text-sm text-white outline-none focus:border-[#f6d365]"
                />
              </div>
              <div className="flex gap-2 pt-1">
                <button
                  type="submit"
                  disabled={busy}
                  className="flex-1 min-h-[42px] rounded-lg bg-[#b8914c] font-display text-sm font-bold text-[#090c12] hover:bg-[#cca358] disabled:opacity-60"
                >
                  {busy ? 'Resetting...' : 'Reset Password'}
                </button>
                <button
                  type="button"
                  onClick={() => setShowReset(false)}
                  className="min-h-[42px] rounded-lg border border-slate-700 px-4 text-xs text-slate-300"
                >
                  Cancel
                </button>
              </div>
            </form>
          ) : mode === 'register' ? (
            <form onSubmit={handleRegister} className="space-y-4">
              <div className="space-y-1.5">
                <label className="block text-xs font-medium text-slate-300" htmlFor="reg-username">
                  Account Display Name
                </label>
                <input
                  id="reg-username"
                  type="text"
                  required
                  minLength={2}
                  maxLength={24}
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  placeholder="Sir Aldric"
                  className="min-h-[42px] w-full rounded-lg border border-slate-700 bg-[#080c12] px-3.5 text-sm text-white outline-none focus:border-[#f6d365]"
                />
              </div>
              <div className="space-y-1.5">
                <label className="block text-xs font-medium text-slate-300" htmlFor="reg-email">
                  Email Address
                </label>
                <input
                  id="reg-email"
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="adventurer@example.com"
                  className="min-h-[42px] w-full rounded-lg border border-slate-700 bg-[#080c12] px-3.5 text-sm text-white outline-none focus:border-[#f6d365]"
                />
              </div>
              <div className="space-y-1.5">
                <label className="block text-xs font-medium text-slate-300" htmlFor="reg-password">
                  Password (minimum 8 characters)
                </label>
                <input
                  id="reg-password"
                  type="password"
                  required
                  minLength={8}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="min-h-[42px] w-full rounded-lg border border-slate-700 bg-[#080c12] px-3.5 text-sm text-white outline-none focus:border-[#f6d365]"
                />
              </div>
              <div className="space-y-1.5">
                <label className="block text-xs font-medium text-slate-300" htmlFor="reg-confirm">
                  Confirm Password
                </label>
                <input
                  id="reg-confirm"
                  type="password"
                  required
                  minLength={8}
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  className="min-h-[42px] w-full rounded-lg border border-slate-700 bg-[#080c12] px-3.5 text-sm text-white outline-none focus:border-[#f6d365]"
                />
              </div>
              <label className="flex items-start gap-2.5 text-xs text-slate-300 cursor-pointer pt-1">
                <input
                  type="checkbox"
                  data-testid="register-terms-checkbox"
                  checked={acceptTerms}
                  onChange={(e) => setAcceptTerms(e.target.checked)}
                  className="mt-0.5 accent-[#c5a059]"
                />
                <span>
                  I accept the Eternal Realms Terms of Service, Fair Play Rules, and authoritative server progression policy.
                </span>
              </label>
              <button
                type="submit"
                data-testid="register-submit-btn"
                disabled={busy}
                className="flex w-full min-h-[44px] items-center justify-center gap-2 rounded-lg bg-gradient-to-b from-[#e4be6d] to-[#b4893d] font-display text-sm font-bold text-[#0b0e14] hover:from-[#f0cd7e] hover:to-[#c59a4a] disabled:opacity-60"
              >
                <UserPlus className="h-4 w-4" />
                <span>{busy ? 'Creating Account...' : 'Create Account'}</span>
              </button>
            </form>
          ) : (
            <form onSubmit={handleLogin} className="space-y-4">
              <div className="space-y-1.5">
                <label className="block text-xs font-medium text-slate-300" htmlFor="login-email">
                  Email Address
                </label>
                <input
                  id="login-email"
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="min-h-[42px] w-full rounded-lg border border-slate-700 bg-[#080c12] px-3.5 text-sm text-white outline-none focus:border-[#f6d365]"
                />
              </div>
              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <label className="block text-xs font-medium text-slate-300" htmlFor="login-password">
                    Password
                  </label>
                  <button
                    type="button"
                    onClick={() => {
                      setError(null);
                      setShowReset(true);
                    }}
                    className="text-[11px] text-[#c5a059] hover:text-[#f6d365] hover:underline"
                  >
                    Forgot password?
                  </button>
                </div>
                <input
                  id="login-password"
                  type="password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="min-h-[42px] w-full rounded-lg border border-slate-700 bg-[#080c12] px-3.5 text-sm text-white outline-none focus:border-[#f6d365]"
                />
              </div>
              <button
                type="submit"
                data-testid="login-submit-btn"
                disabled={busy}
                className="flex w-full min-h-[44px] items-center justify-center gap-2 rounded-lg bg-gradient-to-b from-[#e4be6d] to-[#b4893d] font-display text-sm font-bold text-[#0b0e14] hover:from-[#f0cd7e] hover:to-[#c59a4a] disabled:opacity-60"
              >
                <LogIn className="h-4 w-4" />
                <span>{busy ? 'Signing in...' : 'Sign In'}</span>
              </button>
            </form>
          )}

          <div className="relative flex items-center py-1">
            <div className="flex-grow border-t border-slate-800" />
            <span className="mx-3 text-[11px] uppercase tracking-wider text-slate-500">or</span>
            <div className="flex-grow border-t border-slate-800" />
          </div>

          <button
            type="button"
            disabled={busy}
            onClick={() => void handleGoogle()}
            className="flex w-full min-h-[42px] items-center justify-center gap-2 rounded-lg border border-slate-700 bg-[#121926] text-xs font-semibold text-[#e5dcc9] hover:border-[#c5a059] disabled:opacity-60"
          >
            <LogIn className="h-3.5 w-3.5 text-[#f6d365]" />
            <span>Continue with Google Account</span>
          </button>

          <div className="text-center text-xs text-slate-400">
            {mode === 'register' ? (
              <>
                Already have an account?{' '}
                <button
                  type="button"
                  onClick={() => onNavigate('/login')}
                  className="font-semibold text-[#f6d365] hover:underline"
                >
                  Sign In
                </button>
              </>
            ) : (
              <>
                New to Eldoria?{' '}
                <button
                  type="button"
                  onClick={() => onNavigate('/register')}
                  className="font-semibold text-[#f6d365] hover:underline"
                >
                  Create Account
                </button>
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
