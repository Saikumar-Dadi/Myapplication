import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  Calendar,
  CheckCircle2,
  Crown,
  Eye,
  EyeOff,
  Globe,
  KeyRound,
  Loader2,
  Lock,
  LogIn,
  LogOut,
  Mail,
  ShieldCheck,
  Sparkles,
  Target,
  User,
} from 'lucide-react';
import { EXAM_CONFIGS } from '../data/exams';
import {
  getSupabaseClient,
  grantProAccessToUserByEmail,
  GuestTrialStatus,
  TrialEntitlement,
  UserSubscription,
} from '../lib/supabase';
import { ExamId, NoteLanguage } from '../types';

interface AccountViewProps {
  username?: string | null;
  userEmail?: string | null;
  selectedExam: ExamId;
  language: NoteLanguage;
  isSignedIn: boolean;
  isOwner: boolean;
  isProMember: boolean;
  entitlement: TrialEntitlement;
  activeSubscription: UserSubscription | null;
  guestTrial: GuestTrialStatus;
  previewAsFreeUser: boolean;
  onTogglePreviewAsFreeUser: () => void;
  onSaveProfileDetails: (details: {
    username: string;
    selectedExam: ExamId;
    language: NoteLanguage;
  }) => Promise<{ success: boolean; error?: string }>;
  onOpenUpgradeModal: () => void;
  onSignOut: () => Promise<void>;
  onOpenAuth: () => void;
  onBackHome: () => void;
}

const TARGET_EXAM_OPTIONS: Array<{
  id: ExamId;
  shortLabel: string;
  fullLabel: string;
}> = [
  { id: 'UPSC', shortLabel: 'UPSC', fullLabel: 'UPSC CSE' },
  { id: 'APPSC_G1', shortLabel: 'APPSC Gr-1', fullLabel: 'APPSC Group 1' },
  { id: 'APPSC_G2', shortLabel: 'APPSC Gr-2', fullLabel: 'APPSC Group 2' },
  { id: 'TGPSC', shortLabel: 'TGPSC', fullLabel: 'TGPSC Gr 1 & 2' },
  { id: 'SSC_CGL', shortLabel: 'SSC', fullLabel: 'SSC CGL' },
  { id: 'RRB_NTPC', shortLabel: 'RRB', fullLabel: 'RRB NTPC' },
  { id: 'IBPS_PO', shortLabel: 'Banking', fullLabel: 'IBPS / SBI PO' },
];

const LANGUAGE_OPTIONS: Array<{ id: NoteLanguage; label: string }> = [
  { id: 'en', label: 'EN' },
  { id: 'te_en', label: 'తెలుగు' },
  { id: 'hi', label: 'हिंदी' },
];

function getInitials(username?: string | null): string {
  const clean = typeof username === 'string' ? username.trim() : '';
  if (!clean || clean.includes('@')) return 'A';
  const parts = clean.split(/\s+/).filter(Boolean);
  if (parts.length >= 2) {
    return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
  }
  return clean.slice(0, 2).toUpperCase();
}

function formatExpiryDate(iso?: string): string | null {
  if (!iso) return null;
  const ms = Date.parse(iso);
  if (!Number.isFinite(ms)) return null;
  return new Date(ms).toLocaleDateString('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}

export const AccountView: React.FC<AccountViewProps> = ({
  username,
  userEmail,
  selectedExam,
  language,
  isSignedIn,
  isOwner,
  isProMember,
  entitlement,
  activeSubscription,
  guestTrial,
  previewAsFreeUser,
  onTogglePreviewAsFreeUser,
  onSaveProfileDetails,
  onOpenUpgradeModal,
  onSignOut,
  onOpenAuth,
  onBackHome,
}) => {
  const displayUsername =
    typeof username === 'string' && username.trim() && !username.includes('@')
      ? username.trim()
      : 'Aspirant';

  // Personal Details form state
  const [draftUsername, setDraftUsername] = useState<string>(
    typeof username === 'string' && !username.includes('@') ? username : ''
  );
  const [draftExam, setDraftExam] = useState<ExamId>(selectedExam);
  const [draftLanguage, setDraftLanguage] = useState<NoteLanguage>(language);
  const [isSavingProfile, setIsSavingProfile] = useState<boolean>(false);
  const [profileFeedback, setProfileFeedback] = useState<{
    type: 'success' | 'error';
    message: string;
  } | null>(null);

  useEffect(() => {
    setDraftUsername(
      typeof username === 'string' && !username.includes('@') ? username : ''
    );
  }, [username]);

  useEffect(() => {
    setDraftExam(selectedExam);
  }, [selectedExam]);

  useEffect(() => {
    setDraftLanguage(language);
  }, [language]);

  // Change Password form state
  const [newPassword, setNewPassword] = useState<string>('');
  const [confirmNewPassword, setConfirmNewPassword] = useState<string>('');
  const [showNewPassword, setShowNewPassword] = useState<boolean>(false);
  const [isChangingPassword, setIsChangingPassword] = useState<boolean>(false);
  const [passwordFeedback, setPasswordFeedback] = useState<{
    type: 'success' | 'error';
    message: string;
  } | null>(null);

  // Owner Admin Panel state (only for isOwner)
  const [studentEmail, setStudentEmail] = useState<string>('');
  const [isGrantingPro, setIsGrantingPro] = useState<boolean>(false);
  const [grantResult, setGrantResult] = useState<{
    type: 'success' | 'error';
    message: string;
    needsRlsPolicy?: boolean;
  } | null>(null);

  const handleSavePersonalDetails = async (e: React.FormEvent) => {
    e.preventDefault();
    setProfileFeedback(null);
    const trimmed = draftUsername.trim();
    if (trimmed.length < 2) {
      setProfileFeedback({
        type: 'error',
        message: 'Username must be at least 2 characters long.',
      });
      return;
    }
    if (trimmed.includes('@')) {
      setProfileFeedback({
        type: 'error',
        message: 'Please enter a display username rather than an email address.',
      });
      return;
    }

    setIsSavingProfile(true);
    try {
      const res = await onSaveProfileDetails({
        username: trimmed,
        selectedExam: draftExam,
        language: draftLanguage,
      });
      if (res.success) {
        setProfileFeedback({
          type: 'success',
          message: 'Personal details saved across your Sankalp Prep workspace.',
        });
      } else {
        setProfileFeedback({
          type: 'error',
          message: res.error || 'Could not update personal details right now.',
        });
      }
    } finally {
      setIsSavingProfile(false);
    }
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setPasswordFeedback(null);

    if (newPassword.length < 6) {
      setPasswordFeedback({
        type: 'error',
        message: 'New password must be at least 6 characters long.',
      });
      return;
    }
    if (newPassword !== confirmNewPassword) {
      setPasswordFeedback({
        type: 'error',
        message: 'Passwords do not match. Please check and try again.',
      });
      return;
    }

    setIsChangingPassword(true);
    try {
      const client = await getSupabaseClient();
      if (!client) {
        setPasswordFeedback({
          type: 'error',
          message: 'Authentication service is currently unavailable.',
        });
        return;
      }
      const { error } = await client.auth.updateUser({ password: newPassword });
      if (error) {
        setPasswordFeedback({
          type: 'error',
          message: error.message,
        });
        return;
      }
      setNewPassword('');
      setConfirmNewPassword('');
      setPasswordFeedback({
        type: 'success',
        message: 'Password updated successfully!',
      });
    } catch {
      setPasswordFeedback({
        type: 'error',
        message: 'Unable to update password right now. Please try again.',
      });
    } finally {
      setIsChangingPassword(false);
    }
  };

  const handleGrantProAccess = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = studentEmail.trim().toLowerCase();
    if (!cleaned || !cleaned.includes('@')) {
      setGrantResult({
        type: 'error',
        message: 'Please enter a valid student email address.',
      });
      return;
    }

    setIsGrantingPro(true);
    setGrantResult(null);

    try {
      const client = await getSupabaseClient();
      if (!client) {
        setGrantResult({
          type: 'error',
          message: 'Supabase client is not configured.',
        });
        return;
      }

      const result = await grantProAccessToUserByEmail(client, cleaned);
      setGrantResult({
        type: result.success ? 'success' : 'error',
        message: result.message,
        needsRlsPolicy: result.needsRlsPolicy,
      });
      if (result.success) {
        setStudentEmail('');
      }
    } catch {
      setGrantResult({
        type: 'error',
        message: 'Network error while updating student Pro access.',
      });
    } finally {
      setIsGrantingPro(false);
    }
  };

  // Resolve exact subscription label & expiry text
  const planStatusLabel = (() => {
    if (isOwner && !previewAsFreeUser) {
      return 'Owner Pro';
    }
    if (activeSubscription) {
      if (
        activeSubscription.plan_id === 'monthly' ||
        activeSubscription.amount_paise === 9900
      ) {
        return 'Pro Monthly ₹99';
      }
      return 'Pro Yearly ₹999';
    }
    if (isProMember) {
      return 'Pro Yearly ₹999';
    }
    if (entitlement.isTrialActive) {
      return entitlement.pillLabel;
    }
    return 'Trial Ended · NCERT Free';
  })();

  const formattedExpiry = formatExpiryDate(activeSubscription?.current_period_end);
  const formattedTrialEnd = formatExpiryDate(
    entitlement.trialEndDateISO ?? undefined
  );
  const trialExpiryText = (() => {
    if (isOwner && !previewAsFreeUser) {
      return 'Lifetime unlimited access (Owner account)';
    }
    if (formattedExpiry) {
      return `Valid until ${formattedExpiry}`;
    }
    if (isProMember) {
      return 'Active Pro Pass · Full syllabus & mocks unlocked';
    }
    if (entitlement.isTrialActive) {
      const endSuffix = formattedTrialEnd
        ? ` · Ends ${formattedTrialEnd}`
        : !isSignedIn && guestTrial.startedAt
        ? ` · Ends ${new Date(
            guestTrial.startedAt + 7 * 24 * 60 * 60 * 1000
          ).toLocaleDateString('en-IN', {
            day: 'numeric',
            month: 'short',
            year: 'numeric',
          })}`
        : '';
      return `7-Day Free Full-Access Trial · ${entitlement.daysRemaining} ${
        entitlement.daysRemaining === 1 ? 'day' : 'days'
      } remaining${endSuffix} · NCERT Books Free Forever`;
    }
    return '7-Day Free Trial ended · NCERT Books remain free forever · Upgrade for ₹99/mo or ₹999/yr';
  })();

  return (
    <div className="space-y-6">
      {/* Account Profile Header */}
      <section className="bg-white border border-slate-200 rounded-2xl p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-4 min-w-0">
          <div className="w-14 h-14 rounded-2xl bg-gradient-to-br from-blue-700 to-indigo-800 text-white font-bold text-lg flex items-center justify-center shrink-0 shadow-xs">
            {getInitials(displayUsername)}
          </div>
          <div className="min-w-0 space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-xl sm:text-2xl font-bold text-slate-900 truncate">
                {displayUsername}
              </h1>
              <span
                className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-lg text-[11px] font-bold border ${
                  isProMember
                    ? 'bg-amber-50 border-amber-300 text-amber-900'
                    : 'bg-slate-100 border-slate-200 text-slate-700'
                }`}
              >
                <Crown
                  className={`w-3 h-3 ${
                    isProMember ? 'text-amber-600' : 'text-slate-500'
                  }`}
                  aria-hidden="true"
                />
                <span>{planStatusLabel}</span>
              </span>
            </div>
            <p className="text-xs sm:text-sm text-slate-500 truncate">
              {EXAM_CONFIGS[selectedExam].label} ·{' '}
              {LANGUAGE_OPTIONS.find((l) => l.id === language)?.label || 'EN'}
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={onBackHome}
          className="min-h-[42px] px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-2 whitespace-nowrap shrink-0 transition-colors"
        >
          <ArrowLeft className="w-4 h-4" aria-hidden="true" />
          <span>Back to Home</span>
        </button>
      </section>

      {/* 1. Personal Details Card */}
      <section className="bg-white border border-slate-200 rounded-2xl p-5 sm:p-6 space-y-5">
        <div className="flex items-start gap-3">
          <div className="w-10 h-10 rounded-xl bg-blue-50 border border-blue-200 flex items-center justify-center shrink-0">
            <User className="w-5 h-5 text-blue-700" aria-hidden="true" />
          </div>
          <div>
            <h2 className="text-base sm:text-lg font-bold text-slate-900">
              Personal Details
            </h2>
            <p className="text-xs text-slate-600 mt-0.5">
              Customize your greeting name, primary exam goal, and study language.
            </p>
          </div>
        </div>

        <form onSubmit={(e) => void handleSavePersonalDetails(e)} className="space-y-5">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {/* Username */}
            <div className="space-y-1.5">
              <label
                htmlFor="account-username"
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
                  id="account-username"
                  type="text"
                  required
                  minLength={2}
                  maxLength={40}
                  value={draftUsername}
                  onChange={(e) => setDraftUsername(e.target.value)}
                  placeholder="Enter your display name"
                  className="w-full min-h-[46px] pl-10 pr-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
              </div>
              <p className="text-[11px] text-slate-500">
                Displayed on your Home greeting instead of your email ID.
              </p>
            </div>

            {/* Registered Email (Read-only) */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <label
                  htmlFor="account-email"
                  className="block text-xs font-semibold text-slate-700"
                >
                  Registered Email
                </label>
                <span className="text-[10px] font-semibold text-slate-500 uppercase tracking-wider">
                  Read-only
                </span>
              </div>
              <div className="relative">
                <Mail
                  className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
                  aria-hidden="true"
                />
                <input
                  id="account-email"
                  type="text"
                  readOnly
                  disabled
                  value={userEmail || 'Guest Session (Sign in to link an email)'}
                  className="w-full min-h-[46px] pl-10 pr-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-100 text-sm text-slate-600 cursor-not-allowed"
                />
              </div>
            </div>
          </div>

          {/* Target Exam */}
          <div className="space-y-2">
            <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-700">
              <Target className="w-3.5 h-3.5 text-blue-700" aria-hidden="true" />
              <span>Target Exam</span>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-2">
              {TARGET_EXAM_OPTIONS.map((exam) => {
                const selected = draftExam === exam.id;
                return (
                  <button
                    key={exam.id}
                    type="button"
                    onClick={() => setDraftExam(exam.id)}
                    className={`min-h-[46px] px-3 py-2 rounded-xl border text-left transition-colors ${
                      selected
                        ? 'bg-blue-700 border-blue-700 text-white shadow-xs'
                        : 'bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100'
                    }`}
                  >
                    <div className="text-xs font-bold leading-tight">
                      {exam.shortLabel}
                    </div>
                    <div
                      className={`text-[10px] mt-0.5 truncate ${
                        selected ? 'text-blue-100' : 'text-slate-500'
                      }`}
                    >
                      {exam.fullLabel}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Preferred Language */}
          <div className="space-y-2">
            <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-700">
              <Globe className="w-3.5 h-3.5 text-indigo-700" aria-hidden="true" />
              <span>Preferred Language</span>
            </div>
            <div
              role="group"
              aria-label="Preferred study language"
              className="grid grid-cols-3 gap-2 max-w-md"
            >
              {LANGUAGE_OPTIONS.map((opt) => {
                const selected = draftLanguage === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setDraftLanguage(opt.id)}
                    className={`min-h-[44px] px-3 py-2 rounded-xl border text-xs sm:text-sm font-bold transition-colors ${
                      selected
                        ? opt.id === 'te_en'
                          ? 'bg-indigo-700 border-indigo-700 text-white'
                          : opt.id === 'hi'
                          ? 'bg-amber-600 border-amber-600 text-white'
                          : 'bg-slate-900 border-slate-900 text-white'
                        : 'bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100'
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
          </div>

          {profileFeedback && (
            <div
              role="status"
              className={`p-3 rounded-xl text-xs font-medium border flex items-center gap-2 ${
                profileFeedback.type === 'success'
                  ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                  : 'bg-red-50 border-red-200 text-red-800'
              }`}
            >
              {profileFeedback.type === 'success' ? (
                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" aria-hidden="true" />
              ) : (
                <AlertCircle className="w-4 h-4 text-red-600 shrink-0" aria-hidden="true" />
              )}
              <span>{profileFeedback.message}</span>
            </div>
          )}

          <div className="flex justify-end">
            <button
              type="submit"
              disabled={isSavingProfile}
              className="min-h-[46px] px-5 py-2.5 rounded-xl bg-blue-700 hover:bg-blue-800 disabled:opacity-60 text-white text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors whitespace-nowrap"
            >
              {isSavingProfile ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                  <span>Saving Details...</span>
                </>
              ) : (
                <span>Save Personal Details</span>
              )}
            </button>
          </div>
        </form>
      </section>

      {/* 2. Change Password Section */}
      <section className="bg-white border border-slate-200 rounded-2xl p-5 sm:p-6 space-y-4">
        <div className="flex items-start gap-3">
          <div className="w-10 h-10 rounded-xl bg-slate-100 border border-slate-200 flex items-center justify-center shrink-0">
            <Lock className="w-5 h-5 text-slate-700" aria-hidden="true" />
          </div>
          <div>
            <h2 className="text-base sm:text-lg font-bold text-slate-900">
              Change Password
            </h2>
            <p className="text-xs text-slate-600 mt-0.5">
              {isSignedIn
                ? 'Set a strong new password (minimum 6 characters) for your account.'
                : 'Sign in or create an account to set and manage your login password.'}
            </p>
          </div>
        </div>

        {isSignedIn ? (
          <>
            <form
              onSubmit={(e) => void handleChangePassword(e)}
              className="grid grid-cols-1 sm:grid-cols-3 gap-3 items-end"
            >
              <div className="space-y-1">
                <label
                  htmlFor="account-new-password"
                  className="block text-xs font-semibold text-slate-700"
                >
                  New Password
                </label>
                <div className="relative">
                  <input
                    id="account-new-password"
                    type={showNewPassword ? 'text' : 'password'}
                    required
                    minLength={6}
                    autoComplete="new-password"
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    placeholder="Min 6 characters"
                    className="w-full min-h-[44px] pl-3.5 pr-10 py-2 rounded-xl border border-slate-200 bg-slate-50 text-sm text-slate-900 focus:bg-white focus:border-blue-600 focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => setShowNewPassword((prev) => !prev)}
                    aria-label={showNewPassword ? 'Hide password' : 'Show password'}
                    className="absolute right-2 top-1/2 -translate-y-1/2 p-1.5 text-slate-500 hover:text-slate-800"
                  >
                    {showNewPassword ? (
                      <EyeOff className="w-4 h-4" aria-hidden="true" />
                    ) : (
                      <Eye className="w-4 h-4" aria-hidden="true" />
                    )}
                  </button>
                </div>
              </div>

              <div className="space-y-1">
                <label
                  htmlFor="account-confirm-password"
                  className="block text-xs font-semibold text-slate-700"
                >
                  Confirm New Password
                </label>
                <input
                  id="account-confirm-password"
                  type={showNewPassword ? 'text' : 'password'}
                  required
                  minLength={6}
                  autoComplete="new-password"
                  value={confirmNewPassword}
                  onChange={(e) => setConfirmNewPassword(e.target.value)}
                  placeholder="Re-enter password"
                  className="w-full min-h-[44px] px-3.5 py-2 rounded-xl border border-slate-200 bg-slate-50 text-sm text-slate-900 focus:bg-white focus:border-blue-600 focus:outline-none"
                />
              </div>

              <button
                type="submit"
                disabled={isChangingPassword}
                className="min-h-[44px] px-4 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 disabled:opacity-60 text-white text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors whitespace-nowrap"
              >
                {isChangingPassword ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                    <span>Updating...</span>
                  </>
                ) : (
                  <span>Update Password</span>
                )}
              </button>
            </form>

            {passwordFeedback && (
              <div
                role="status"
                className={`p-3 rounded-xl text-xs font-medium border flex items-center gap-2 ${
                  passwordFeedback.type === 'success'
                    ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                    : 'bg-red-50 border-red-200 text-red-800'
                }`}
              >
                {passwordFeedback.type === 'success' ? (
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" aria-hidden="true" />
                ) : (
                  <AlertCircle className="w-4 h-4 text-red-600 shrink-0" aria-hidden="true" />
                )}
                <span>{passwordFeedback.message}</span>
              </div>
            )}
          </>
        ) : (
          <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <p className="text-xs text-slate-600">
              You are currently browsing in Guest Trial mode. Create a free account to protect your progress with an email &amp; password.
            </p>
            <button
              type="button"
              onClick={onOpenAuth}
              className="min-h-[42px] px-4 py-2 rounded-xl bg-blue-700 hover:bg-blue-800 text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0"
            >
              <LogIn className="w-4 h-4" aria-hidden="true" />
              <span>Sign In / Create Account</span>
            </button>
          </div>
        )}
      </section>

      {/* 3. Subscription & Logout Card */}
      <section className="bg-white border border-slate-200 rounded-2xl p-5 sm:p-6 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <div
              className={`w-10 h-10 rounded-xl border flex items-center justify-center shrink-0 ${
                isProMember
                  ? 'bg-amber-50 border-amber-300 text-amber-700'
                  : 'bg-indigo-50 border-indigo-200 text-indigo-700'
              }`}
            >
              {isProMember ? (
                <Crown className="w-5 h-5" aria-hidden="true" />
              ) : (
                <Sparkles className="w-5 h-5" aria-hidden="true" />
              )}
            </div>
            <div className="space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-base sm:text-lg font-bold text-slate-900">
                  Subscription &amp; Account Access
                </h2>
                <span
                  className={`px-2.5 py-0.5 rounded-lg text-[11px] font-bold border ${
                    isProMember
                      ? 'bg-amber-50 border-amber-300 text-amber-900'
                      : 'bg-slate-100 border-slate-200 text-slate-700'
                  }`}
                >
                  {planStatusLabel}
                </span>
              </div>
              <div className="flex items-center gap-1.5 text-xs text-slate-600">
                <Calendar className="w-3.5 h-3.5 text-slate-400 shrink-0" aria-hidden="true" />
                <span>{trialExpiryText}</span>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={onOpenUpgradeModal}
              className="min-h-[44px] px-4 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-2 whitespace-nowrap transition-colors"
            >
              <Crown className="w-4 h-4 text-amber-400" aria-hidden="true" />
              <span>{isProMember ? 'Manage Plan' : 'Upgrade / Manage Plan'}</span>
            </button>

            {isSignedIn ? (
              <button
                type="button"
                onClick={() => void onSignOut()}
                className="min-h-[44px] px-4 py-2 rounded-xl bg-red-50 hover:bg-red-100 border border-red-200 text-red-700 text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-2 whitespace-nowrap transition-colors"
              >
                <LogOut className="w-4 h-4" aria-hidden="true" />
                <span>Sign Out</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={onOpenAuth}
                className="min-h-[44px] px-4 py-2 rounded-xl bg-blue-700 hover:bg-blue-800 text-white text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-2 whitespace-nowrap transition-colors"
              >
                <LogIn className="w-4 h-4" aria-hidden="true" />
                <span>Sign In</span>
              </button>
            )}
          </div>
        </div>
      </section>

      {/* Hidden Owner Admin Panel — rendered ONLY for saikumardadi082@gmail.com */}
      {isOwner && (
        <section
          aria-label="Owner Admin Panel"
          className="bg-slate-900 text-white border border-slate-800 rounded-2xl p-5 sm:p-6 space-y-5 shadow-sm"
        >
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-slate-800">
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-xl bg-amber-500/20 border border-amber-400/40 flex items-center justify-center shrink-0">
                <ShieldCheck className="w-5 h-5 text-amber-400" aria-hidden="true" />
              </div>
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="text-base sm:text-lg font-bold text-white">
                    Owner Admin Panel
                  </h2>
                  <span className="px-2 py-0.5 rounded-md bg-amber-500/20 border border-amber-400/40 text-[11px] font-bold text-amber-300">
                    Permanent Owner Bypass
                  </span>
                </div>
                <p className="text-xs text-slate-300 mt-0.5">
                  Signed in as {userEmail} · Manage student Pro activations and test paywall views without coding.
                </p>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <form
              onSubmit={(e) => void handleGrantProAccess(e)}
              className="p-4 rounded-xl bg-slate-800/80 border border-slate-700 space-y-3"
            >
              <div className="flex items-center gap-2 text-sm font-bold text-white">
                <KeyRound className="w-4 h-4 text-amber-400" aria-hidden="true" />
                <span>Grant Free Pro Access to User</span>
              </div>
              <p className="text-xs text-slate-300">
                Enter any student&apos;s email ID to set <code className="font-mono text-amber-300">is_pro = true</code> in Supabase immediately.
              </p>

              <div className="flex flex-col sm:flex-row gap-2">
                <input
                  type="email"
                  required
                  value={studentEmail}
                  onChange={(e) => setStudentEmail(e.target.value)}
                  placeholder="student@example.com"
                  aria-label="Student email address"
                  className="flex-1 min-h-[44px] px-3.5 py-2 rounded-xl bg-slate-950 border border-slate-700 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-amber-400"
                />
                <button
                  type="submit"
                  disabled={isGrantingPro}
                  className="min-h-[44px] px-4 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 disabled:opacity-60 text-slate-950 text-xs sm:text-sm font-bold inline-flex items-center justify-center gap-1.5 whitespace-nowrap transition-colors"
                >
                  {isGrantingPro ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                      <span>Activating...</span>
                    </>
                  ) : (
                    <>
                      <Crown className="w-4 h-4" aria-hidden="true" />
                      <span>Activate Pro</span>
                    </>
                  )}
                </button>
              </div>

              {grantResult && (
                <div
                  role="status"
                  className={`p-3 rounded-xl text-xs space-y-1.5 border ${
                    grantResult.type === 'success'
                      ? 'bg-emerald-950/70 border-emerald-700 text-emerald-200'
                      : 'bg-red-950/70 border-red-800 text-red-200'
                  }`}
                >
                  <div className="flex items-start gap-2">
                    {grantResult.type === 'success' ? (
                      <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" aria-hidden="true" />
                    ) : (
                      <AlertCircle className="w-4 h-4 text-red-400 shrink-0 mt-0.5" aria-hidden="true" />
                    )}
                    <span>{grantResult.message}</span>
                  </div>
                  {grantResult.needsRlsPolicy && (
                    <pre className="p-2 rounded-lg bg-slate-950 text-[10px] font-mono text-amber-200 overflow-x-auto">
{`CREATE POLICY "Owner can update any profile" ON public.profiles
FOR UPDATE TO authenticated
USING ((auth.jwt() ->> 'email') = 'saikumardadi082@gmail.com')
WITH CHECK ((auth.jwt() ->> 'email') = 'saikumardadi082@gmail.com');`}
                    </pre>
                  )}
                </div>
              )}
            </form>

            <div className="p-4 rounded-xl bg-slate-800/80 border border-slate-700 flex flex-col justify-between gap-4">
              <div className="space-y-1.5">
                <div className="flex items-center gap-2 text-sm font-bold text-white">
                  <Eye className="w-4 h-4 text-blue-400" aria-hidden="true" />
                  <span>Preview App as Free User / Full Owner Mode</span>
                </div>
                <p className="text-xs text-slate-300 leading-relaxed">
                  Switch temporarily to Free User mode (Day 7+ Trial Ended) to inspect the content locks, free NCERT Books access, and Pro pricing paywall, then flip back to Full Owner Mode anytime.
                </p>
              </div>

              <div className="flex items-center justify-between gap-3 p-3 rounded-xl bg-slate-950/80 border border-slate-700">
                <div>
                  <div className="text-xs font-bold text-white">
                    {previewAsFreeUser
                      ? 'Previewing as Day 7+ Expired Free User'
                      : 'Full Owner Mode Active'}
                  </div>
                  <div className="text-[11px] text-slate-400">
                    {previewAsFreeUser
                      ? 'Day 7+ Hard Lock & Pro paywall visible (NCERT Books free)'
                      : 'All Pro features & unlimited access unlocked'}
                  </div>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={previewAsFreeUser}
                  onClick={onTogglePreviewAsFreeUser}
                  className={`min-h-[38px] px-3.5 py-1.5 rounded-xl text-xs font-bold whitespace-nowrap transition-colors ${
                    previewAsFreeUser
                      ? 'bg-amber-500 text-slate-950 hover:bg-amber-400'
                      : 'bg-emerald-600 text-white hover:bg-emerald-500'
                  }`}
                >
                  {previewAsFreeUser ? 'Switch to Full Owner Mode' : 'Preview as Free User'}
                </button>
              </div>
            </div>
          </div>
        </section>
      )}
    </div>
  );
};
