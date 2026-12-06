import React, { useState } from 'react';
import {
  AlertCircle,
  BookOpenCheck,
  CheckCircle2,
  Clock,
  Eye,
  EyeOff,
  Loader2,
  Lock,
  Mail,
  ShieldAlert,
  Sparkles,
  User,
  UserPlus,
  X,
} from 'lucide-react';
import type { Session } from '@supabase/supabase-js';
import {
  clearPendingFreshSessionToken,
  clearStoredSessionState,
  getSupabaseClient,
  prepareFreshSessionToken,
  updateUserProfileSettings,
} from '../lib/supabase';

export interface SessionAlertBanner {
  type: 'other_device' | 'idle_timeout';
  message: string;
}

interface AuthScreenProps {
  guestTrialExpired: boolean;
  sessionAlert?: SessionAlertBanner | null;
  onDismissSessionAlert?: () => void;
  onAuthSuccess: (session?: Session | null) => void;
  onContinueAsGuest: () => void;
  onCancelModal?: () => void;
}

export const AuthScreen: React.FC<AuthScreenProps> = ({
  guestTrialExpired,
  sessionAlert,
  onDismissSessionAlert,
  onAuthSuccess,
  onContinueAsGuest,
  onCancelModal,
}) => {
  const [mode, setMode] = useState<'signin' | 'signup' | 'forgot'>('signin');
  const [username, setUsername] = useState<string>('');
  const [email, setEmail] = useState<string>('');
  const [password, setPassword] = useState<string>('');
  const [showPassword, setShowPassword] = useState<boolean>(false);
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [infoMsg, setInfoMsg] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setInfoMsg(null);

    const trimmedUsername = username.trim();
    const trimmedEmail = email.trim();
    if (mode === 'signup') {
      if (trimmedUsername.length < 2) {
        setErrorMsg('Please enter a username (at least 2 characters).');
        return;
      }
      if (trimmedUsername.includes('@')) {
        setErrorMsg('Please choose a display username rather than an email address.');
        return;
      }
    }
    if (!trimmedEmail || !trimmedEmail.includes('@')) {
      setErrorMsg('Please enter a valid email address.');
      return;
    }
    if (mode !== 'forgot' && password.length < 6) {
      setErrorMsg('Password must be at least 6 characters.');
      return;
    }

    setIsSubmitting(true);
    try {
      const supabase = await getSupabaseClient();
      if (!supabase) {
        setErrorMsg(
          'Supabase client is not configured. Please check environment settings.'
        );
        return;
      }

      if (mode === 'forgot') {
        const { error } = await supabase.auth.resetPasswordForEmail(
          trimmedEmail,
          { redirectTo: window.location.origin }
        );
        if (error) {
          const lowerErr = error.message.toLowerCase();
          if (lowerErr.includes('rate limit') || lowerErr.includes('too many') || error.status === 429) {
            setErrorMsg(
              'Too many email requests right now. Please wait a few minutes and try again, or use Continue as Guest.'
            );
          } else {
            setErrorMsg(error.message);
          }
          return;
        }
        try {
          window.localStorage.setItem(
            'sankalp_pending_password_reset_v1',
            String(Date.now())
          );
        } catch {
          // Ignore storage quota errors
        }
        setInfoMsg(
          'Password reset link sent to your email. Please check your Inbox or Spam folder.'
        );
        return;
      }

      if (mode === 'signin') {
        prepareFreshSessionToken();
        const { data, error } = await supabase.auth.signInWithPassword({
          email: trimmedEmail,
          password,
        });
        if (error) {
          clearPendingFreshSessionToken();
          clearStoredSessionState();
          const lowerErr = error.message.toLowerCase();
          if (lowerErr.includes('rate limit') || lowerErr.includes('too many') || error.status === 429) {
            setErrorMsg(
              'Too many sign-in attempts right now. Please wait a few minutes or use Continue as Guest.'
            );
          } else {
            setErrorMsg(error.message);
          }
          return;
        }
        if (data.session) {
          onDismissSessionAlert?.();
          onAuthSuccess(data.session);
        } else {
          clearPendingFreshSessionToken();
        }
      } else {
        prepareFreshSessionToken();
        const { data, error } = await supabase.auth.signUp({
          email: trimmedEmail,
          password,
          options: {
            data: {
              username: trimmedUsername,
            },
          },
        });
        if (error) {
          clearPendingFreshSessionToken();
          clearStoredSessionState();
          const lowerErr = error.message.toLowerCase();
          if (
            lowerErr.includes('rate limit') ||
            lowerErr.includes('rate_limit') ||
            lowerErr.includes('too many') ||
            error.status === 429
          ) {
            setErrorMsg(
              'Too many signup attempts right now. Please sign in with an existing account, use Continue as Guest, or try again in a few minutes.'
            );
          } else {
            setErrorMsg(error.message);
          }
          return;
        }
        if (data.session?.user) {
          await updateUserProfileSettings(supabase, data.session.user.id, {
            username: trimmedUsername,
          });
          onDismissSessionAlert?.();
          onAuthSuccess(data.session);
        } else {
          clearPendingFreshSessionToken();
          clearStoredSessionState();
          setInfoMsg(
            'Account created! Please check your email inbox to confirm your address, then sign in.'
          );
          setMode('signin');
        }
      }
    } catch (err: unknown) {
      clearPendingFreshSessionToken();
      clearStoredSessionState();
      const msg = err instanceof Error ? err.message : '';
      const lower = msg.toLowerCase();
      if (mode === 'signup' && (lower.includes('rate limit') || lower.includes('too many'))) {
        setErrorMsg(
          'Too many signup attempts right now. Please sign in with an existing account, use Continue as Guest, or try again in a few minutes.'
        );
      } else {
        setErrorMsg(
          msg || 'Unable to complete authentication. Please try again.'
        );
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F8FAFC] flex flex-col items-center justify-center px-4 py-8">
      <div className="w-full max-w-md space-y-5">
        {/* Brand Header */}
        <div className="text-center space-y-2">
          <div className="inline-flex items-center justify-center w-12 h-12 rounded-2xl bg-blue-700 text-white shadow-sm">
            <BookOpenCheck className="w-6 h-6" aria-hidden="true" />
          </div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Sankalp Prep
          </h1>
          <p className="text-sm text-slate-600">
            UPSC · APPSC Group 1 &amp; 2 · TGPSC Group 1 &amp; 2 · SSC · RRB · Banking
          </p>
        </div>

        {/* Auth Card */}
        <div className="bg-white border border-slate-200 rounded-2xl p-6 shadow-xs space-y-5">
          {sessionAlert && (
            <div
              role="alert"
              className={`p-3.5 rounded-xl border text-xs flex items-start justify-between gap-2.5 ${
                sessionAlert.type === 'other_device'
                  ? 'bg-red-50 border-red-200 text-red-950'
                  : 'bg-amber-50 border-amber-200 text-amber-950'
              }`}
            >
              <div className="flex items-start gap-2.5 min-w-0">
                {sessionAlert.type === 'other_device' ? (
                  <ShieldAlert
                    className="w-4 h-4 text-red-700 shrink-0 mt-0.5"
                    aria-hidden="true"
                  />
                ) : (
                  <Clock
                    className="w-4 h-4 text-amber-700 shrink-0 mt-0.5"
                    aria-hidden="true"
                  />
                )}
                <div className="space-y-0.5">
                  <div className="font-bold">
                    {sessionAlert.type === 'other_device'
                      ? 'Signed Out on This Device'
                      : 'Session Expired'}
                  </div>
                  <p className="leading-relaxed">{sessionAlert.message}</p>
                </div>
              </div>
              {onDismissSessionAlert && (
                <button
                  type="button"
                  onClick={onDismissSessionAlert}
                  aria-label="Dismiss session alert"
                  className="p-1 rounded-lg hover:bg-black/5 shrink-0"
                >
                  <X className="w-3.5 h-3.5" aria-hidden="true" />
                </button>
              )}
            </div>
          )}

          {guestTrialExpired && (
            <div
              role="alert"
              className="p-3.5 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-950 flex items-start gap-2.5"
            >
              <Clock className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" aria-hidden="true" />
              <div>
                <div className="font-bold">7-Day Free Trial Ended</div>
                <p className="mt-0.5 text-amber-900">
                  Your 7-day full-access guest trial has ended. Sign in or create an account to upgrade to Pro (₹99/mo or ₹999/yr) or continue accessing free NCERT Books.
                </p>
              </div>
            </div>
          )}

          {/* Mode Tabs */}
          <div className="grid grid-cols-2 p-1 rounded-xl bg-slate-100 border border-slate-200">
            <button
              type="button"
              onClick={() => {
                setMode('signin');
                setErrorMsg(null);
                setInfoMsg(null);
              }}
              className={`min-h-[40px] rounded-lg text-xs sm:text-sm font-semibold transition-colors ${
                mode === 'signin' || mode === 'forgot'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Sign In
            </button>
            <button
              type="button"
              onClick={() => {
                setMode('signup');
                setErrorMsg(null);
                setInfoMsg(null);
              }}
              className={`min-h-[40px] rounded-lg text-xs sm:text-sm font-semibold transition-colors ${
                mode === 'signup'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Create Account
            </button>
          </div>

          {errorMsg && (
            <div
              role="alert"
              className="p-3 rounded-xl bg-red-50 border border-red-200 text-xs text-red-900 flex items-start gap-2"
            >
              <AlertCircle className="w-4 h-4 text-red-700 shrink-0 mt-0.5" aria-hidden="true" />
              <span>{errorMsg}</span>
            </div>
          )}

          {infoMsg && (
            <div
              role="status"
              className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-xs text-emerald-950 flex items-start gap-2"
            >
              <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0 mt-0.5" aria-hidden="true" />
              <span>{infoMsg}</span>
            </div>
          )}

          <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
            {mode === 'signup' && (
              <div className="space-y-1.5">
                <label
                  htmlFor="auth-username"
                  className="block text-xs font-semibold text-slate-700"
                >
                  Username
                </label>
                <div className="relative">
                  <User
                    className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
                    aria-hidden="true"
                  />
                  <input
                    id="auth-username"
                    type="text"
                    required
                    minLength={2}
                    maxLength={40}
                    autoComplete="username"
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                    placeholder="e.g. Sai Kumar or Aspirant26"
                    className="w-full min-h-[46px] pl-10 pr-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-600"
                  />
                </div>
                <p className="text-[11px] text-slate-500">
                  Shown in your daily greeting instead of your email address.
                </p>
              </div>
            )}

            <div className="space-y-1.5">
              <label
                htmlFor="auth-email"
                className="block text-xs font-semibold text-slate-700"
              >
                Email Address
              </label>
              <div className="relative">
                <Mail
                  className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
                  aria-hidden="true"
                />
                <input
                  id="auth-email"
                  type="email"
                  required
                  autoComplete="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="aspirant@example.com"
                  className="w-full min-h-[46px] pl-10 pr-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
              </div>
            </div>

            {mode !== 'forgot' && (
              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <label
                    htmlFor="auth-password"
                    className="block text-xs font-semibold text-slate-700"
                  >
                    Password
                  </label>
                  {mode === 'signin' && (
                    <button
                      type="button"
                      onClick={() => {
                        setMode('forgot');
                        setErrorMsg(null);
                        setInfoMsg(null);
                      }}
                      className="text-xs font-semibold text-blue-700 hover:underline"
                    >
                      Forgot Password?
                    </button>
                  )}
                </div>
                <div className="relative">
                  <Lock
                    className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
                    aria-hidden="true"
                  />
                  <input
                    id="auth-password"
                    type={showPassword ? 'text' : 'password'}
                    required
                    minLength={6}
                    autoComplete={
                      mode === 'signin' ? 'current-password' : 'new-password'
                    }
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Minimum 6 characters"
                    className="w-full min-h-[46px] pl-10 pr-11 py-2.5 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-600"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                    className="absolute right-2 top-1/2 -translate-y-1/2 p-2 text-slate-500 hover:text-slate-800"
                  >
                    {showPassword ? (
                      <EyeOff className="w-4 h-4" aria-hidden="true" />
                    ) : (
                      <Eye className="w-4 h-4" aria-hidden="true" />
                    )}
                  </button>
                </div>
              </div>
            )}

            <button
              type="submit"
              disabled={isSubmitting}
              className="w-full min-h-[48px] px-4 py-2.5 rounded-xl bg-blue-700 hover:bg-blue-800 disabled:bg-blue-400 text-white text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors"
            >
              {isSubmitting ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                  <span>
                    {mode === 'forgot'
                      ? 'Sending Reset Link...'
                      : mode === 'signin'
                      ? 'Signing In...'
                      : 'Creating Account...'}
                  </span>
                </>
              ) : mode === 'forgot' ? (
                <span>Send Password Reset Link</span>
              ) : mode === 'signin' ? (
                <span>Sign In to Workspace</span>
              ) : (
                <>
                  <UserPlus className="w-4 h-4" aria-hidden="true" />
                  <span>Create Free Account</span>
                </>
              )}
            </button>

            {mode === 'forgot' && (
              <button
                type="button"
                onClick={() => {
                  setMode('signin');
                  setErrorMsg(null);
                  setInfoMsg(null);
                }}
                className="w-full text-center text-xs font-semibold text-blue-700 hover:underline py-1"
              >
                Back to Sign In
              </button>
            )}
          </form>

          {!guestTrialExpired && (
            <>
              <div className="relative flex items-center py-0.5">
                <div className="flex-grow border-t border-slate-200" />
                <span className="shrink mx-3 text-[11px] font-medium text-slate-400 uppercase tracking-wider">
                  or
                </span>
                <div className="flex-grow border-t border-slate-200" />
              </div>

              <button
                type="button"
                onClick={onContinueAsGuest}
                className="w-full min-h-[46px] px-4 py-2.5 rounded-xl bg-slate-50 hover:bg-slate-100 border border-slate-200 text-slate-800 text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors"
              >
                <Sparkles className="w-4 h-4 text-amber-600" aria-hidden="true" />
                <span>Continue as Guest (7-Day Free Trial)</span>
              </button>
            </>
          )}

          {onCancelModal && (
            <button
              type="button"
              onClick={onCancelModal}
              className="w-full text-center text-xs font-medium text-slate-500 hover:text-slate-800 py-1"
            >
              Return to Guest Workspace
            </button>
          )}
        </div>

        <p className="text-center text-xs text-slate-500 leading-relaxed">
          Sync your exam preferences, daily study schedule, and shared study notes securely across sessions.
        </p>
      </div>
    </div>
  );
};
