import React, { useState } from 'react';
import {
  AlertCircle,
  Award,
  CalendarCheck2,
  CheckCircle2,
  Crown,
  Eye,
  Flame,
  KeyRound,
  Loader2,
  Lock,
  ShieldCheck,
  TrendingUp,
} from 'lucide-react';
import { EXAM_CONFIGS } from '../data/exams';
import {
  getOfficialSubjectForTopic,
  isTopicAllowedForExam,
  STUDY_NOTE_TOPICS,
} from '../data/notes';
import {
  getSupabaseClient,
  grantProAccessToUserByEmail,
} from '../lib/supabase';
import { DailyActivity, ExamId, StudyDay, TestAttemptResult } from '../types';
import { CircularProgressRing } from './CircularProgressRing';

interface ProgressTabProps {
  selectedExam: ExamId;
  streakDays: number;
  bestStreak: number;
  checkedInToday: boolean;
  onCheckInToday: () => void;
  weeklyActivity: DailyActivity[];
  completedNoteIds: string[];
  schedule: StudyDay[];
  testResults: TestAttemptResult[];
  userEmail?: string | null;
  isOwner: boolean;
  isProMember: boolean;
  previewAsFreeUser: boolean;
  onTogglePreviewAsFreeUser: () => void;
  onOpenUpgradeModal: () => void;
}

export const ProgressTab: React.FC<ProgressTabProps> = ({
  selectedExam,
  streakDays,
  bestStreak,
  checkedInToday,
  onCheckInToday,
  weeklyActivity,
  completedNoteIds,
  schedule,
  testResults,
  userEmail,
  isOwner,
  isProMember,
  previewAsFreeUser,
  onTogglePreviewAsFreeUser,
  onOpenUpgradeModal,
}) => {
  const examConfig = EXAM_CONFIGS[selectedExam];

  // Owner Admin Panel state (only used when isOwner === true)
  const [studentEmail, setStudentEmail] = useState<string>('');
  const [isGrantingPro, setIsGrantingPro] = useState<boolean>(false);
  const [grantResult, setGrantResult] = useState<{
    type: 'success' | 'error';
    message: string;
    needsRlsPolicy?: boolean;
  } | null>(null);

  const [newPassword, setNewPassword] = useState<string>('');
  const [confirmNewPassword, setConfirmNewPassword] = useState<string>('');
  const [isChangingPassword, setIsChangingPassword] = useState<boolean>(false);
  const [passwordChangeFeedback, setPasswordChangeFeedback] = useState<{
    type: 'success' | 'error';
    message: string;
  } | null>(null);

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setPasswordChangeFeedback(null);
    if (newPassword.length < 6) {
      setPasswordChangeFeedback({
        type: 'error',
        message: 'New password must be at least 6 characters long.',
      });
      return;
    }
    if (newPassword !== confirmNewPassword) {
      setPasswordChangeFeedback({
        type: 'error',
        message: 'Passwords do not match. Please check and try again.',
      });
      return;
    }

    setIsChangingPassword(true);
    try {
      const client = await getSupabaseClient();
      if (!client) {
        setPasswordChangeFeedback({
          type: 'error',
          message: 'Authentication service is currently unavailable.',
        });
        return;
      }
      const { error } = await client.auth.updateUser({ password: newPassword });
      if (error) {
        setPasswordChangeFeedback({
          type: 'error',
          message: error.message,
        });
        return;
      }
      setNewPassword('');
      setConfirmNewPassword('');
      setPasswordChangeFeedback({
        type: 'success',
        message: '✅ Password updated successfully!',
      });
    } catch {
      setPasswordChangeFeedback({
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

  const safeSchedule = Array.isArray(schedule) ? schedule : [];
  const safeCompletedIds = Array.isArray(completedNoteIds) ? completedNoteIds : [];
  const examNotes = STUDY_NOTE_TOPICS.filter((n) =>
    isTopicAllowedForExam(n, selectedExam)
  );
  const completedExamNotesCount = examNotes.filter((n) =>
    safeCompletedIds.includes(n.id)
  ).length;

  // Match dynamically generated Gemini task subjects to official exam subjects
  const subjectMatches = (taskSubject: string, officialSubject: string): boolean => {
    const t = taskSubject.toLowerCase();
    const c = officialSubject.toLowerCase();
    if (t === c || t.includes(c) || c.includes(t)) return true;
    const keywords = c
      .split(/[\s&/,-]+/)
      .filter((w) => w.length >= 4 && w !== 'indian' && w !== 'general' && w !== 'special');
    return keywords.some((kw) => t.includes(kw));
  };

  // Calculate subject-wise syllabus completion strictly from officialSubjects + allowed notes
  const subjectStats = examConfig.officialSubjects.map((spec) => {
    const notesInSubject = examNotes.filter(
      (n) => getOfficialSubjectForTopic(n, selectedExam) === spec.name
    );
    const doneNotesInSubject = notesInSubject.filter((n) =>
      safeCompletedIds.includes(n.id)
    );

    const scheduleTasksInSubject = safeSchedule.flatMap((d) =>
      (Array.isArray(d?.tasks) ? d.tasks : [])
        .filter(
          (t) =>
            (t?.hours ?? 0) > 0 &&
            (t.subject === spec.name || subjectMatches(t.subject || '', spec.name))
        )
        .map((t) => ({ task: t, done: d.status === 'completed' }))
    );

    const totalItems = notesInSubject.length + scheduleTasksInSubject.length;
    const completedItems =
      doneNotesInSubject.length +
      scheduleTasksInSubject.filter((x) => x.done).length;

    const percent =
      totalItems > 0 ? Math.round((completedItems / totalItems) * 100) : 0;

    return {
      subject: spec.name,
      weightagePercent: spec.weightagePercent,
      priorityTier: spec.priorityTier,
      priorityBadge: spec.priorityBadge,
      completedItems,
      totalItems,
      percent,
    };
  });

  const overallTotal = subjectStats.reduce((s, x) => s + x.totalItems, 0);
  const overallDone = subjectStats.reduce((s, x) => s + x.completedItems, 0);
  const overallPercent =
    overallTotal > 0 ? Math.round((overallDone / overallTotal) * 100) : 0;

  const avgAccuracy =
    testResults.length > 0
      ? Math.round(
          testResults.reduce((sum, r) => sum + r.accuracyPercent, 0) /
            testResults.length
        )
      : 0;

  return (
    <div className="space-y-6">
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
            {/* 1. Grant Free Pro Access to Any Student */}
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

            {/* 2. Preview App as Free User / Full Owner Mode Toggle */}
            <div className="p-4 rounded-xl bg-slate-800/80 border border-slate-700 flex flex-col justify-between gap-4">
              <div className="space-y-1.5">
                <div className="flex items-center gap-2 text-sm font-bold text-white">
                  <Eye className="w-4 h-4 text-blue-400" aria-hidden="true" />
                  <span>Preview App as Free User / Full Owner Mode</span>
                </div>
                <p className="text-xs text-slate-300 leading-relaxed">
                  Switch temporarily to Free User mode to inspect the Day 3+ locks and Pro pricing paywall, then flip back to Full Owner Mode anytime.
                </p>
              </div>

              <div className="flex items-center justify-between gap-3 p-3 rounded-xl bg-slate-950/80 border border-slate-700">
                <div>
                  <div className="text-xs font-bold text-white">
                    {previewAsFreeUser
                      ? 'Previewing as Free User'
                      : 'Full Owner Mode Active'}
                  </div>
                  <div className="text-[11px] text-slate-400">
                    {previewAsFreeUser
                      ? 'Day 3+ locks & Pro paywall visible'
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

      {/* Paywall Upgrade Prompt for non-Pro users (or Owner in Free Preview mode) */}
      {!isProMember && (
        <section className="bg-amber-50 border border-amber-200 rounded-2xl p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start gap-3">
            <div className="w-9 h-9 rounded-xl bg-amber-100 border border-amber-300 flex items-center justify-center shrink-0">
              <Crown className="w-4 h-4 text-amber-700" aria-hidden="true" />
            </div>
            <div>
              <div className="text-sm font-bold text-slate-900">
                Free Plan · Unlock Full Pro Access (From ₹499)
              </div>
              <p className="text-xs text-slate-700 mt-0.5">
                Get unlimited Day 3+ adaptive schedules, missed-day rebalancing, and priority cloud sync — 50% OFF Annual Pass.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onOpenUpgradeModal}
            className="min-h-[42px] px-4 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs sm:text-sm font-semibold whitespace-nowrap shrink-0 transition-colors"
          >
            Unlock Pro Pass
          </button>
        </section>
      )}

      {/* Top Hero Metrics: Streak Counter + Overall Syllabus Completion */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Streak Counter Card */}
        <div className="lg:col-span-5 bg-white border border-slate-200 rounded-2xl p-5 sm:p-6 flex flex-col justify-between gap-5">
          <div className="flex items-start justify-between gap-4">
            <div>
              <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-500">
                <Flame className="w-3.5 h-3.5 text-amber-600" aria-hidden="true" />
                <span>Daily Study Streak</span>
              </div>
              <div className="flex items-baseline gap-2 mt-1">
                <span className="text-4xl font-bold text-slate-900 font-mono tabular-nums">
                  {streakDays}
                </span>
                <span className="text-base font-semibold text-slate-600">
                  Days
                </span>
              </div>
              <div className="text-xs text-slate-500 mt-1 tabular-nums">
                Personal best: {bestStreak} days · {examConfig.label}
              </div>
            </div>

            <CircularProgressRing
              percent={Math.round(
                (weeklyActivity.filter((d) => d.active).length /
                  Math.max(1, weeklyActivity.length)) *
                  100
              )}
              size={64}
              strokeWidth={5.5}
              trackClassName="text-amber-100"
              progressClassName="text-amber-500"
              centerLabel={`${weeklyActivity.filter((d) => d.active).length}/7d`}
              centerClassName="text-[11px] font-bold text-slate-900 font-mono tabular-nums"
              ariaLabel="Weekly study check-in progress"
            />
          </div>

          {/* 7-Day Activity Strip */}
          <div className="space-y-2">
            <div className="text-xs font-semibold text-slate-700">
              Last 7 Days Check-ins
            </div>
            <div className="grid grid-cols-7 gap-1.5">
              {weeklyActivity.map((day) => (
                <div
                  key={day.dateISO}
                  className={`py-2 px-1 rounded-xl border text-center flex flex-col items-center justify-center gap-1 ${
                    day.active
                      ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                      : 'bg-slate-50 border-slate-200 text-slate-400'
                  }`}
                >
                  <span className="text-[11px] font-semibold">{day.label}</span>
                  {day.active ? (
                    <CheckCircle2 className="w-4 h-4 text-emerald-700" aria-hidden="true" />
                  ) : (
                    <span className="w-4 h-4 rounded-full border border-slate-300" />
                  )}
                </div>
              ))}
            </div>
          </div>

          <button
            type="button"
            disabled={checkedInToday}
            onClick={onCheckInToday}
            className={`w-full min-h-[48px] px-4 py-2.5 rounded-xl text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors whitespace-nowrap ${
              checkedInToday
                ? 'bg-emerald-50 border border-emerald-200 text-emerald-800 cursor-default'
                : 'bg-blue-700 hover:bg-blue-800 text-white'
            }`}
          >
            <CalendarCheck2 className="w-4 h-4" aria-hidden="true" />
            <span>
              {checkedInToday ? 'Checked In Today' : "Log Today's Study Check-in"}
            </span>
          </button>
        </div>

        {/* Overall Syllabus Completion Bar Card */}
        <div className="lg:col-span-7 bg-white border border-slate-200 rounded-2xl p-5 sm:p-6 flex flex-col justify-between gap-5">
          <div className="space-y-4">
            <div className="flex items-start justify-between gap-4">
              <div>
                <div className="text-xs font-semibold text-slate-500">
                  Syllabus Completion · {examConfig.label}
                </div>
                <h1 className="text-xl sm:text-2xl font-bold text-slate-900 mt-1">
                  {overallPercent}% Syllabus Covered
                </h1>
                <p className="text-xs text-slate-600 mt-1 tabular-nums">
                  {overallDone} of {overallTotal} study modules & exam notes completed
                </p>
              </div>
              <CircularProgressRing
                percent={overallPercent}
                size={72}
                strokeWidth={6}
                trackClassName="text-slate-100"
                progressClassName="text-blue-700"
                centerLabel={`${overallPercent}%`}
                centerClassName="text-xs font-bold text-slate-900 font-mono tabular-nums"
                ariaLabel={`${overallPercent}% syllabus covered`}
              />
            </div>

            {/* Primary Syllabus Completion Progress Bar */}
            <div className="space-y-1.5">
              <div
                role="progressbar"
                aria-valuenow={overallPercent}
                aria-valuemin={0}
                aria-valuemax={100}
                aria-label="Overall syllabus completion"
                className="h-4 rounded-full bg-slate-100 border border-slate-200 overflow-hidden"
              >
                <div
                  className="h-full bg-blue-700 rounded-full transition-all duration-300"
                  style={{ width: `${overallPercent}%` }}
                />
              </div>
              <div className="flex items-center justify-between text-xs text-slate-500 tabular-nums">
                <span>0% Start</span>
                <span>50% Milestone</span>
                <span>100% Exam Ready</span>
              </div>
            </div>
          </div>

          {/* Quick Stats Strip */}
          <div className="grid grid-cols-3 gap-3 pt-2 border-t border-slate-100">
            <div>
              <div className="text-xs text-slate-500">Notes Read</div>
              <div className="text-lg font-bold text-slate-900 font-mono tabular-nums mt-0.5">
                {completedExamNotesCount}/{examNotes.length}
              </div>
            </div>
            <div>
              <div className="text-xs text-slate-500">Mocks Taken</div>
              <div className="text-lg font-bold text-slate-900 font-mono tabular-nums mt-0.5">
                {testResults.length}
              </div>
            </div>
            <div>
              <div className="text-xs text-slate-500">Avg Accuracy</div>
              <div className="flex items-center gap-2 mt-0.5">
                {testResults.length > 0 && (
                  <CircularProgressRing
                    percent={avgAccuracy}
                    size={28}
                    strokeWidth={3.5}
                    trackClassName="text-slate-200"
                    progressClassName={
                      avgAccuracy >= 70 ? 'text-emerald-600' : 'text-blue-700'
                    }
                  />
                )}
                <span className="text-lg font-bold text-slate-900 font-mono tabular-nums">
                  {testResults.length > 0 ? `${avgAccuracy}%` : '—'}
                </span>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Subject-wise Syllabus Bars */}
      <section className="bg-white border border-slate-200 rounded-2xl p-5 sm:p-6 space-y-4">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <TrendingUp className="w-4 h-4 text-blue-700" aria-hidden="true" />
            <h2 className="text-base sm:text-lg font-bold text-slate-900">
              Subject-wise Syllabus Breakdown
            </h2>
          </div>
          <span className="text-xs text-slate-500">{examConfig.label}</span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {subjectStats.map((item) => (
            <div
              key={item.subject}
              className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-2.5"
            >
              <div className="flex items-center justify-between gap-3 text-xs">
                <div className="min-w-0 space-y-1">
                  <div className="font-semibold text-slate-900 truncate">
                    {item.subject}
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="text-[11px] font-mono text-slate-600 tabular-nums">
                      {item.weightagePercent}% Weightage
                    </span>
                    <span
                      className={`text-[10px] font-semibold px-1.5 py-0.5 rounded border ${
                        item.priorityTier === 'high'
                          ? 'bg-amber-50 border-amber-200 text-amber-900'
                          : item.priorityTier === 'medium'
                          ? 'bg-blue-50 border-blue-200 text-blue-800'
                          : 'bg-slate-100 border-slate-200 text-slate-700'
                      }`}
                    >
                      {item.priorityBadge}
                    </span>
                  </div>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <span className="font-mono text-slate-600 tabular-nums">
                    {item.completedItems}/{item.totalItems}
                  </span>
                  <CircularProgressRing
                    percent={item.percent}
                    size={38}
                    strokeWidth={3.5}
                    trackClassName="text-slate-200"
                    progressClassName={
                      item.percent >= 70 ? 'text-emerald-600' : 'text-blue-700'
                    }
                    centerLabel={`${item.percent}%`}
                    centerClassName="text-[10px] font-bold text-slate-800 font-mono tabular-nums"
                  />
                </div>
              </div>
              <div className="h-2 rounded-full bg-slate-200 overflow-hidden">
                <div
                  className={`h-full rounded-full transition-all duration-300 ${
                    item.percent >= 70 ? 'bg-emerald-600' : 'bg-blue-700'
                  }`}
                  style={{ width: `${item.percent}%` }}
                />
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Recent Mock Test Attempts */}
      <section className="bg-white border border-slate-200 rounded-2xl p-5 sm:p-6 space-y-4">
        <div className="flex items-center gap-2">
          <Award className="w-4 h-4 text-blue-700" aria-hidden="true" />
          <h2 className="text-base sm:text-lg font-bold text-slate-900">
            Recent Mock Test Scorecards
          </h2>
        </div>

        {testResults.length === 0 ? (
          <p className="text-sm text-slate-500">
            No mock tests submitted yet. Attempt Latest Current Affairs or Static GK in the Test Series tab.
          </p>
        ) : (
          <div className="divide-y divide-slate-100">
            {testResults.slice(0, 5).map((res) => (
              <div
                key={res.id}
                className="py-3 first:pt-0 last:pb-0 flex items-center justify-between gap-4"
              >
                <div className="min-w-0">
                  <div className="text-sm font-semibold text-slate-900 truncate">
                    {res.packTitle}
                  </div>
                  <div className="text-xs text-slate-500 mt-0.5 tabular-nums">
                    {EXAM_CONFIGS[res.examId].label} · {res.correctCount} correct, {res.wrongCount} wrong
                  </div>
                </div>
                <div className="text-right shrink-0">
                  <div className="text-sm font-bold font-mono text-slate-900 tabular-nums">
                    {res.netScore.toFixed(2)} / {res.maxScore.toFixed(2)}
                  </div>
                  <div className="text-xs font-semibold text-emerald-700 tabular-nums">
                    {res.accuracyPercent}% accuracy
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Account Settings: Change Password (visible for signed-in users) */}
      {userEmail && (
        <section className="bg-white border border-slate-200 rounded-2xl p-5 sm:p-6 space-y-4">
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-xl bg-slate-100 border border-slate-200 flex items-center justify-center shrink-0">
              <Lock className="w-5 h-5 text-slate-700" aria-hidden="true" />
            </div>
            <div>
              <h2 className="text-base sm:text-lg font-bold text-slate-900">
                Account Settings · Change Password
              </h2>
              <p className="text-xs text-slate-600 mt-0.5">
                Signed in as <span className="font-semibold text-slate-800">{userEmail}</span> · Update your account password anytime.
              </p>
            </div>
          </div>

          <form
            onSubmit={(e) => void handleChangePassword(e)}
            className="grid grid-cols-1 sm:grid-cols-3 gap-3 items-end"
          >
            <div className="space-y-1">
              <label
                htmlFor="profile-new-password"
                className="block text-xs font-semibold text-slate-700"
              >
                New Password
              </label>
              <input
                id="profile-new-password"
                type="password"
                required
                minLength={6}
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                placeholder="Min 6 characters"
                className="w-full min-h-[44px] px-3.5 py-2 rounded-xl border border-slate-200 bg-slate-50 text-sm text-slate-900 focus:bg-white focus:border-blue-600 focus:outline-none"
              />
            </div>

            <div className="space-y-1">
              <label
                htmlFor="profile-confirm-password"
                className="block text-xs font-semibold text-slate-700"
              >
                Confirm New Password
              </label>
              <input
                id="profile-confirm-password"
                type="password"
                required
                minLength={6}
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

          {passwordChangeFeedback && (
            <div
              role="status"
              className={`p-3 rounded-xl text-xs font-medium border flex items-center gap-2 ${
                passwordChangeFeedback.type === 'success'
                  ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                  : 'bg-red-50 border-red-200 text-red-800'
              }`}
            >
              {passwordChangeFeedback.type === 'success' ? (
                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" aria-hidden="true" />
              ) : (
                <AlertCircle className="w-4 h-4 text-red-600 shrink-0" aria-hidden="true" />
              )}
              <span>{passwordChangeFeedback.message}</span>
            </div>
          )}
        </section>
      )}
    </div>
  );
};
