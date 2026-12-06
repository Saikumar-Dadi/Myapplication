/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useCallback, useEffect, useRef, useState } from 'react';
import type { Session, SupabaseClient } from '@supabase/supabase-js';
import {
  AlertCircle,
  BarChart3,
  BookOpenCheck,
  BookOpenText,
  CalendarDays,
  CheckCircle2,
  Eye,
  EyeOff,
  Flame,
  Home,
  KeyRound,
  Loader2,
  Lock,
  LogIn,
  Newspaper,
  UserCircle2,
  X,
} from 'lucide-react';
import { AccountView } from './components/AccountView';
import { AuthScreen, SessionAlertBanner } from './components/AuthScreen';
import { CurrentAffairsTab } from './components/CurrentAffairsTab';
import { DashboardHome } from './components/DashboardHome';
import { LearnTab } from './components/LearnTab';
import { OfflineIndicator, PWAInstallButton } from './components/PWAInstallButton';
import { ProUpgradeModal } from './components/ProUpgradeModal';
import { ProgressTab } from './components/ProgressTab';
import { StudyPlanTab } from './components/StudyPlanTab';
import { TestSeriesTab } from './components/TestSeriesTab';
import {
  activateGuestTrial,
  applyDailyCheckin,
  clearGuestTrial,
  clearStoredSessionState,
  computeStreakMetrics,
  computeTrialEntitlement,
  consumePendingFreshSessionToken,
  EMPTY_USER_PROGRESS,
  fetchActiveSessionIdFromCloud,
  fetchActiveUserSubscription,
  fetchOrCreateUserProfile,
  getGuestTrialStatus,
  getLastActivityTimestamp,
  getStoredSessionToken,
  getSupabaseClient,
  getTodayISTISO,
  GuestTrialStatus,
  isOwnerEmail,
  isSessionIdleExpired,
  loadLocalAccountMeta,
  loadLocalUserProgress,
  loadStudyPlanFromCloud,
  loadUserProgressFromCloud,
  mergeUserProgressRecords,
  prepareFreshSessionToken,
  recordLastActivity,
  registerActiveSessionInCloud,
  saveLocalAccountMeta,
  saveLocalUserProgress,
  saveStudyPlanToCloud,
  saveUserProgressToCloud,
  updateUserAccountDetails,
  updateUserProfileSettings,
  UserProfile,
  UserProgressRecord,
  UserSubscription,
} from './lib/supabase';
import {
  EXAM_CONFIGS,
  generateStudySchedule,
  rebalanceMissedDays,
} from './data/exams';
import {
  DailyActivity,
  ExamId,
  NoteLanguage,
  PlanTopicNoteRequest,
  StudyDay,
  StudyTask,
  TabId,
  TestAttemptResult,
} from './types';
import { setCached } from './utils/cache';
import { generateReliableAI, PROD_CACHE_VERSION } from './utils/geminiService';

const PENDING_RESET_STORAGE_KEY = 'sankalp_pending_password_reset_v1';

function hasPendingPasswordReset(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    const raw = window.localStorage.getItem(PENDING_RESET_STORAGE_KEY);
    if (!raw) return false;
    const ts = Number(raw);
    return Number.isFinite(ts) && Date.now() - ts < 2 * 60 * 60 * 1000;
  } catch {
    return false;
  }
}

function clearPendingPasswordReset(): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.removeItem(PENDING_RESET_STORAGE_KEY);
  } catch {
    // Ignore storage quota errors
  }
}

function detectRecoveryRedirect(): boolean {
  if (typeof window === 'undefined') return false;
  const hash = window.location.hash || '';
  const search = window.location.search || '';
  const hashParams = new URLSearchParams(
    hash.startsWith('#') ? hash.slice(1) : hash
  );
  const searchParams = new URLSearchParams(search);
  const typeVal = (
    hashParams.get('type') ||
    searchParams.get('type') ||
    ''
  ).toLowerCase();

  if (typeVal === 'recovery' || `${hash}&${search}`.includes('type=recovery')) {
    return true;
  }

  const hasCode = searchParams.has('code') || hashParams.has('code');
  if (
    hasCode &&
    typeVal !== 'signup' &&
    typeVal !== 'email' &&
    hasPendingPasswordReset()
  ) {
    return true;
  }

  return false;
}

function detectVerificationRedirect(): boolean {
  if (typeof window === 'undefined') return false;
  if (detectRecoveryRedirect()) return false;
  const hash = window.location.hash || '';
  const search = window.location.search || '';
  const combined = `${hash}&${search}`;
  return (
    combined.includes('type=signup') ||
    combined.includes('type=email') ||
    combined.includes('access_token=') ||
    /[?&]code=/.test(search)
  );
}

const DEFAULT_EXAM_DATE_ISO = '2027-01-15';
const LANG_STORAGE_KEY = 'sankalp_lang_v16';
const LEGACY_DUMMY_PROGRESS_KEYS = [
  'sankalp_progress_completed_notes_v1',
  'sankalp_progress_test_results_v1',
  'sankalp_progress_streak_v1',
];

function getPlanStorageKey(
  exam: ExamId,
  examDate: string,
  hours: number
): string {
  return `sankalp_cache_plan_${PROD_CACHE_VERSION}_${exam}_${examDate}_${hours.toFixed(1)}`;
}

export default function App() {
  const [authReady, setAuthReady] = useState<boolean>(false);
  const [userSession, setUserSession] = useState<Session | null>(null);
  const [userProfile, setUserProfile] = useState<UserProfile | null>(null);
  const [activeSubscription, setActiveSubscription] =
    useState<UserSubscription | null>(null);
  const [guestUsername, setGuestUsername] = useState<string | null>(
    () => loadLocalAccountMeta(null).username ?? null
  );
  const [guestTrial, setGuestTrial] = useState<GuestTrialStatus>(() =>
    getGuestTrialStatus()
  );
  const [showAuthOverlay, setShowAuthOverlay] = useState<boolean>(false);
  const [sessionAlert, setSessionAlert] = useState<SessionAlertBanner | null>(null);
  const [previewAsFreeUser, setPreviewAsFreeUser] = useState<boolean>(false);
  const [showUpgradeModal, setShowUpgradeModal] = useState<boolean>(false);
  const [profileLoaded, setProfileLoaded] = useState<boolean>(false);
  const [learnRequestedSubTab, setLearnRequestedSubTab] = useState<
    'syllabus' | 'ebooks' | 'videos' | 'tests' | null
  >(null);
  const [emailVerifiedToast, setEmailVerifiedToast] = useState<boolean>(false);

  // Supabase Password Recovery ("Create New Password" screen)
  const [showRecoveryModal, setShowRecoveryModal] = useState<boolean>(() =>
    detectRecoveryRedirect()
  );
  const [recoveryPassword, setRecoveryPassword] = useState<string>('');
  const [recoveryConfirmPassword, setRecoveryConfirmPassword] = useState<string>('');
  const [showRecoveryPassword, setShowRecoveryPassword] = useState<boolean>(false);
  const [showRecoveryConfirmPassword, setShowRecoveryConfirmPassword] =
    useState<boolean>(false);
  const [isUpdatingRecoveryPassword, setIsUpdatingRecoveryPassword] =
    useState<boolean>(false);
  const [recoveryError, setRecoveryError] = useState<string | null>(null);
  const [passwordUpdatedToast, setPasswordUpdatedToast] = useState<boolean>(false);

  const [activeTab, setActiveTab] = useState<TabId>('home');
  const [selectedExam, setSelectedExam] = useState<ExamId>('UPSC');
  const [examDateISO, setExamDateISO] = useState<string>(DEFAULT_EXAM_DATE_ISO);
  const [dailyHours, setDailyHours] = useState<number>(6);

  const [schedule, setSchedule] = useState<StudyDay[]>([]);
  const [planTimestamp, setPlanTimestamp] = useState<number | null>(null);
  const [isGeneratingPlan, setIsGeneratingPlan] = useState<boolean>(false);
  const [hasPendingConfigChanges, setHasPendingConfigChanges] =
    useState<boolean>(false);

  const hadRecoveryRedirectRef = useRef<boolean>(detectRecoveryRedirect());
  const hadVerificationRedirectRef = useRef<boolean>(
    detectVerificationRedirect()
  );
  const autoPaywallShownKeyRef = useRef<string | null>(null);
  const activePlanRequestRef = useRef<AbortController | null>(null);
  const isForcingLogoutRef = useRef<boolean>(false);
  const sessionRegistrationPromiseRef = useRef<Promise<void> | null>(null);
  const lastActivityWriteRef = useRef<number>(0);
  const userSessionRef = useRef<Session | null>(null);
  userSessionRef.current = userSession;
  const selectedExamRef = useRef<ExamId>(selectedExam);
  selectedExamRef.current = selectedExam;
  const examDateRef = useRef<string>(examDateISO);
  examDateRef.current = examDateISO;
  const dailyHoursRef = useRef<number>(dailyHours);
  dailyHoursRef.current = dailyHours;

  // Global trilingual preference (EN | తెలుగు | हिंदी) persisted in localStorage
  const [noteLanguage, setNoteLanguage] = useState<NoteLanguage>(() => {
    if (typeof window === 'undefined') return 'en';
    const saved = window.localStorage.getItem(LANG_STORAGE_KEY);
    return saved === 'te_en' || saved === 'hi' ? saved : 'en';
  });

  const handleChangeLanguage = useCallback((lang: NoteLanguage) => {
    setNoteLanguage(lang);
    try {
      window.localStorage.setItem(LANG_STORAGE_KEY, lang);
    } catch {
      // Ignore storage quota errors
    }
    const activeUserId = userSessionRef.current?.user?.id;
    saveLocalAccountMeta(activeUserId ?? null, { preferred_language: lang });
    if (activeUserId) {
      void getSupabaseClient().then((client) => {
        if (client) {
          void updateUserProfileSettings(client, activeUserId, {
            preferred_language: lang,
          });
        }
      });
    }
  }, []);

  const [todayISO, setTodayISO] = useState<string>(() => getTodayISTISO());
  const [activeNoteId, setActiveNoteId] = useState<string | null>(null);
  const [planTopicRequest, setPlanTopicRequest] =
    useState<PlanTopicNoteRequest | null>(null);

  // Real Per-User Progress & Streak state (starts at 0 Days, 0 Best, 0/7d, 0% Syllabus)
  const [progressRecord, setProgressRecord] = useState<UserProgressRecord>(() =>
    getGuestTrialStatus().active ? loadLocalUserProgress(null) : { ...EMPTY_USER_PROGRESS }
  );
  const progressRecordRef = useRef<UserProgressRecord>(progressRecord);
  progressRecordRef.current = progressRecord;

  const streakMetrics = computeStreakMetrics(
    progressRecord.activeDates,
    progressRecord.bestStreak,
    todayISO,
    progressRecord.currentStreak,
    progressRecord.lastCheckinDate
  );
  const streakDays = streakMetrics.streakDays;
  const bestStreak = streakMetrics.bestStreak;
  const checkedInToday = streakMetrics.checkedInToday;
  const weeklyActivity: DailyActivity[] = streakMetrics.weeklyActivity;
  const completedNoteIds = progressRecord.completedNoteIds;
  const testResults = progressRecord.testResults;

  // Purge legacy hardcoded dummy v1 localStorage keys & refresh IST date across midnight
  useEffect(() => {
    try {
      LEGACY_DUMMY_PROGRESS_KEYS.forEach((k) => window.localStorage.removeItem(k));
    } catch {
      // Ignore storage errors
    }
    const syncDate = () => {
      const current = getTodayISTISO();
      setTodayISO((prev) => (prev !== current ? current : prev));
    };
    const timer = window.setInterval(syncDate, 60 * 1000);
    window.addEventListener('focus', syncDate);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener('focus', syncDate);
    };
  }, []);

  const fetchAiStudyPlan = useCallback(
    async (
      exam: ExamId,
      targetDate: string,
      hours: number,
      forceRefresh = false,
      syncUserId?: string
    ) => {
      const currentToday = getTodayISTISO();
      const storageKey = getPlanStorageKey(exam, targetDate, hours);
      const cloudCacheKey = `plan_v8_${exam}_${currentToday}_${targetDate}_${hours.toFixed(1)}_${PROD_CACHE_VERSION}`;
      const effectiveUserId = syncUserId ?? userSessionRef.current?.user?.id;
      const accessToken = userSessionRef.current?.access_token ?? null;

      if (activePlanRequestRef.current) {
        activePlanRequestRef.current.abort();
      }
      const controller = new AbortController();
      activePlanRequestRef.current = controller;

      setIsGeneratingPlan(true);

      try {
        const result = await generateReliableAI<{ schedule: StudyDay[] }>({
          cacheKey: storageKey,
          cloudCacheKey,
          contentType: 'study_plan',
          endpoint: '/api/study-plan/generate',
          body: {
            examId: exam,
            startDateISO: currentToday,
            examDateISO: targetDate,
            dailyHours: hours,
          },
          forceRefresh,
          accessToken,
          signal: controller.signal,
          validatePayload: (raw) => {
            if (!raw || typeof raw !== 'object') return null;
            const obj = raw as { schedule?: unknown };
            if (Array.isArray(obj.schedule) && obj.schedule.length > 0) {
              return { schedule: obj.schedule as StudyDay[] };
            }
            return null;
          },
          fallbackValue: () => ({
            schedule: generateStudySchedule(exam, currentToday, targetDate, hours, false),
          }),
        });

        const safeSchedule = Array.isArray(result.data.schedule)
          ? result.data.schedule
          : generateStudySchedule(exam, currentToday, targetDate, hours, false);

        setSchedule(safeSchedule);
        setPlanTimestamp(result.timestamp);
        setHasPendingConfigChanges(false);

        if (effectiveUserId) {
          const client = await getSupabaseClient();
          if (client) {
            void updateUserProfileSettings(client, effectiveUserId, {
              selected_exam: exam,
              target_date: targetDate,
              daily_hours: hours,
            });
            void saveStudyPlanToCloud(
              client,
              effectiveUserId,
              exam,
              targetDate,
              hours,
              safeSchedule
            );
          }
        }
      } catch (err: unknown) {
        if (err instanceof Error && err.name === 'AbortError') return;
        console.error('[StudyPlan] Falling back silently:', err);
        setSchedule((prev) =>
          Array.isArray(prev) && prev.length > 0
            ? prev
            : generateStudySchedule(exam, currentToday, targetDate, hours, false)
        );
      } finally {
        if (activePlanRequestRef.current === controller) {
          setIsGeneratingPlan(false);
        }
      }
    },
    []
  );

  const syncFromCloud = useCallback(
    async (
      client: SupabaseClient,
      userId: string,
      email: string | undefined,
      metadataUsername?: string
    ) => {
      // Immediately load this specific user's local progress (or clean 0s for a new user)
      const localProgress = loadLocalUserProgress(userId);
      progressRecordRef.current = localProgress;
      setProgressRecord(localProgress);

      const [profile, activeSub, cloudProgress] = await Promise.all([
        fetchOrCreateUserProfile(client, userId, email, {
          selectedExam: selectedExamRef.current,
          targetDate: examDateRef.current,
          dailyHours: dailyHoursRef.current,
          username: metadataUsername,
        }),
        fetchActiveUserSubscription(client, userId),
        loadUserProgressFromCloud(client, userId),
      ]);

      setActiveSubscription(activeSub);

      const mergedProgress = mergeUserProgressRecords(localProgress, cloudProgress);
      progressRecordRef.current = mergedProgress;
      setProgressRecord(mergedProgress);
      saveLocalUserProgress(userId, mergedProgress);
      if (
        mergedProgress.activeDates.length > 0 &&
        (!cloudProgress ||
          mergedProgress.activeDates.length > cloudProgress.activeDates.length ||
          mergedProgress.currentStreak !== cloudProgress.currentStreak)
      ) {
        void saveUserProgressToCloud(client, userId, mergedProgress);
      }

      const targetExam = profile?.selected_exam ?? selectedExamRef.current;
      const targetDate = profile?.target_date ?? examDateRef.current;
      const targetHours = profile?.daily_hours ?? dailyHoursRef.current;

      if (profile) {
        setUserProfile(profile);
        setSelectedExam(targetExam);
        setExamDateISO(targetDate);
        setDailyHours(targetHours);
        if (profile.preferred_language) {
          setNoteLanguage(profile.preferred_language);
          try {
            window.localStorage.setItem(
              LANG_STORAGE_KEY,
              profile.preferred_language
            );
          } catch {
            // Ignore storage quota errors
          }
        }
      }

      const cloudPlan = await loadStudyPlanFromCloud(client, userId, targetExam);
      if (cloudPlan && Array.isArray(cloudPlan.schedule) && cloudPlan.schedule.length > 0) {
        const effectiveDate = cloudPlan.targetDate ?? targetDate;
        const effectiveHours = cloudPlan.dailyHours ?? targetHours;
        setSchedule(cloudPlan.schedule);
        setPlanTimestamp(cloudPlan.updatedAt ?? Date.now());
        setHasPendingConfigChanges(false);
        setCached(
          getPlanStorageKey(targetExam, effectiveDate, effectiveHours),
          cloudPlan.schedule
        );
      } else {
        await fetchAiStudyPlan(targetExam, targetDate, targetHours, false, userId);
      }
    },
    [fetchAiStudyPlan]
  );

  const forceLogoutWithReason = useCallback(
    async (reason: 'other_device' | 'idle_timeout') => {
      if (isForcingLogoutRef.current) return;
      isForcingLogoutRef.current = true;
      try {
        clearStoredSessionState();
        const client = await getSupabaseClient();
        if (client) {
          await client.auth.signOut({ scope: 'local' });
        }
        setUserSession(null);
        setUserProfile(null);
        setActiveSubscription(null);
        setPreviewAsFreeUser(false);
        setActiveTab('home');
        setGuestUsername(loadLocalAccountMeta(null).username ?? null);
        const guestProgress = loadLocalUserProgress(null);
        progressRecordRef.current = guestProgress;
        setProgressRecord(guestProgress);
        setGuestTrial(getGuestTrialStatus());
        setSessionAlert({
          type: reason,
          message:
            reason === 'other_device'
              ? 'Logged out because your account was signed in on another device.'
              : 'Session expired due to 30 minutes of inactivity. Please log in again.',
        });
        setShowAuthOverlay(true);
      } finally {
        window.setTimeout(() => {
          isForcingLogoutRef.current = false;
        }, 500);
      }
    },
    []
  );

  const ensureOrVerifyDeviceSession = useCallback(
    async (
      client: SupabaseClient,
      userId: string,
      freshTokenOverride?: string | null
    ): Promise<boolean> => {
      if (freshTokenOverride) {
        const reg = registerActiveSessionInCloud(
          client,
          userId,
          freshTokenOverride
        ).then(() => undefined);
        sessionRegistrationPromiseRef.current = reg;
        await reg;
        if (sessionRegistrationPromiseRef.current === reg) {
          sessionRegistrationPromiseRef.current = null;
        }
        return true;
      }

      if (sessionRegistrationPromiseRef.current) {
        await sessionRegistrationPromiseRef.current;
      }

      if (isSessionIdleExpired()) {
        await forceLogoutWithReason('idle_timeout');
        return false;
      }
      if (!getLastActivityTimestamp()) {
        recordLastActivity(Date.now());
      }

      const { activeSessionId } = await fetchActiveSessionIdFromCloud(
        client,
        userId
      );
      const localToken = getStoredSessionToken();

      if (activeSessionId && activeSessionId !== localToken) {
        await forceLogoutWithReason('other_device');
        return false;
      }

      if (!activeSessionId) {
        const claimed = localToken || prepareFreshSessionToken();
        consumePendingFreshSessionToken();
        const reg = registerActiveSessionInCloud(client, userId, claimed).then(
          () => undefined
        );
        sessionRegistrationPromiseRef.current = reg;
        await reg;
        if (sessionRegistrationPromiseRef.current === reg) {
          sessionRegistrationPromiseRef.current = null;
        }
      }

      return true;
    },
    [forceLogoutWithReason]
  );

  // Initialize Supabase Auth listener & hydrate user or active guest session
  useEffect(() => {
    let mounted = true;
    let unsubscribe: (() => void) | undefined;

    const bootstrapAuth = async () => {
      const client = await getSupabaseClient();
      if (!mounted) return;

      if (!client) {
        setProfileLoaded(true);
        setAuthReady(true);
        if (getGuestTrialStatus().active) {
          void fetchAiStudyPlan('UPSC', DEFAULT_EXAM_DATE_ISO, 6, false);
        }
        return;
      }

      const { data: sub } = client.auth.onAuthStateChange((event, nextSession) => {
        if (!mounted) return;
        if (isForcingLogoutRef.current) return;

        if (event === 'PASSWORD_RECOVERY' && nextSession?.user) {
          hadRecoveryRedirectRef.current = true;
          hadVerificationRedirectRef.current = false;
          clearPendingPasswordReset();
          const freshToken = prepareFreshSessionToken();
          consumePendingFreshSessionToken();
          clearGuestTrial();
          setGuestTrial(getGuestTrialStatus());
          setUserSession(nextSession);
          setSessionAlert(null);
          setShowAuthOverlay(false);
          setShowRecoveryModal(true);
          void ensureOrVerifyDeviceSession(
            client,
            nextSession.user.id,
            freshToken
          );
        } else if (event === 'SIGNED_IN' && nextSession?.user) {
          const isRecovery =
            hadRecoveryRedirectRef.current || detectRecoveryRedirect();
          if (isRecovery) {
            hadRecoveryRedirectRef.current = true;
            hadVerificationRedirectRef.current = false;
            clearPendingPasswordReset();
          }

          const pendingToken = consumePendingFreshSessionToken();
          const isRedirectLogin =
            isRecovery || hadVerificationRedirectRef.current;
          const freshToken =
            pendingToken || (isRedirectLogin ? prepareFreshSessionToken() : null);
          if (isRedirectLogin && !pendingToken) {
            consumePendingFreshSessionToken();
          }

          clearGuestTrial();
          setGuestTrial(getGuestTrialStatus());
          setProfileLoaded(false);
          setUserSession(nextSession);
          setSessionAlert(null);
          setShowAuthOverlay(false);

          if (isRecovery) {
            setShowRecoveryModal(true);
          } else if (hadVerificationRedirectRef.current) {
            hadVerificationRedirectRef.current = false;
            setEmailVerifiedToast(true);
            window.history.replaceState(
              {},
              document.title,
              window.location.pathname
            );
          }

          const metaUsername =
            typeof nextSession.user.user_metadata?.username === 'string'
              ? nextSession.user.user_metadata.username
              : undefined;

          void ensureOrVerifyDeviceSession(
            client,
            nextSession.user.id,
            freshToken
          )
            .then(async (valid) => {
              if (valid && mounted) {
                await syncFromCloud(
                  client,
                  nextSession.user.id,
                  nextSession.user.email,
                  metaUsername
                );
              }
            })
            .finally(() => {
              if (mounted) setProfileLoaded(true);
            });
        } else if (event === 'SIGNED_OUT') {
          setUserSession(null);
          setUserProfile(null);
          setActiveSubscription(null);
          setProfileLoaded(true);
          setGuestUsername(loadLocalAccountMeta(null).username ?? null);
          const guestProgress = loadLocalUserProgress(null);
          progressRecordRef.current = guestProgress;
          setProgressRecord(guestProgress);
          setGuestTrial(getGuestTrialStatus());
        } else if (nextSession) {
          setUserSession(nextSession);
        }
      });

      unsubscribe = () => sub.subscription.unsubscribe();

      const { data } = await client.auth.getSession();
      if (!mounted) return;

      const isRecoveryBoot =
        hadRecoveryRedirectRef.current || detectRecoveryRedirect();

      if (data.session?.user) {
        const isRedirectLogin =
          isRecoveryBoot || hadVerificationRedirectRef.current;
        const freshToken = isRedirectLogin ? prepareFreshSessionToken() : null;
        if (isRedirectLogin) {
          consumePendingFreshSessionToken();
        }

        const sessionValid = await ensureOrVerifyDeviceSession(
          client,
          data.session.user.id,
          freshToken
        );
        if (!mounted) return;

        if (sessionValid) {
          clearGuestTrial();
          setGuestTrial(getGuestTrialStatus());
          setUserSession(data.session);
          setShowAuthOverlay(false);
          if (isRecoveryBoot) {
            clearPendingPasswordReset();
            setShowRecoveryModal(true);
          } else if (hadVerificationRedirectRef.current) {
            hadVerificationRedirectRef.current = false;
            setEmailVerifiedToast(true);
            window.history.replaceState(
              {},
              document.title,
              window.location.pathname
            );
          }
          const metaUsername =
            typeof data.session.user.user_metadata?.username === 'string'
              ? data.session.user.user_metadata.username
              : undefined;
          await syncFromCloud(
            client,
            data.session.user.id,
            data.session.user.email,
            metaUsername
          );
        }
      } else {
        if (isRecoveryBoot) {
          setShowRecoveryModal(true);
        } else if (getGuestTrialStatus().active) {
          void fetchAiStudyPlan('UPSC', DEFAULT_EXAM_DATE_ISO, 6, false);
        }
      }

      if (mounted) {
        setProfileLoaded(true);
        setAuthReady(true);
      }
    };

    void bootstrapAuth();

    return () => {
      mounted = false;
      unsubscribe?.();
      activePlanRequestRef.current?.abort();
    };
  }, [ensureOrVerifyDeviceSession, fetchAiStudyPlan, syncFromCloud]);

  // Single Active Session Enforcement (Realtime + visibilitychange) & 30-Minute Idle Timeout
  useEffect(() => {
    const userId = userSession?.user?.id;
    if (!userId) return;

    let cancelled = false;
    let channel: ReturnType<SupabaseClient['channel']> | null = null;

    if (!getLastActivityTimestamp()) {
      const now = Date.now();
      lastActivityWriteRef.current = now;
      recordLastActivity(now);
    }

    const updateActivityThrottled = () => {
      const now = Date.now();
      if (now - lastActivityWriteRef.current >= 10_000) {
        lastActivityWriteRef.current = now;
        recordLastActivity(now);
      }
    };

    const runSessionChecks = async () => {
      if (cancelled || isForcingLogoutRef.current) return;
      if (isSessionIdleExpired()) {
        await forceLogoutWithReason('idle_timeout');
        return;
      }
      const client = await getSupabaseClient();
      if (!client || cancelled) return;
      if (sessionRegistrationPromiseRef.current) {
        await sessionRegistrationPromiseRef.current;
      }
      const { activeSessionId } = await fetchActiveSessionIdFromCloud(
        client,
        userId
      );
      if (cancelled) return;
      const localToken = getStoredSessionToken();
      if (activeSessionId && activeSessionId !== localToken) {
        await forceLogoutWithReason('other_device');
      }
    };

    const handleVisibilityOrFocus = () => {
      if (document.visibilityState === 'hidden') return;
      void runSessionChecks();
    };

    const activityEvents: Array<keyof WindowEventMap> = [
      'mousedown',
      'keydown',
      'touchstart',
      'scroll',
      'click',
    ];
    activityEvents.forEach((evt) =>
      window.addEventListener(evt, updateActivityThrottled, { passive: true })
    );
    document.addEventListener('visibilitychange', handleVisibilityOrFocus);
    window.addEventListener('focus', handleVisibilityOrFocus);

    const intervalId = window.setInterval(() => {
      if (isSessionIdleExpired()) {
        void forceLogoutWithReason('idle_timeout');
        return;
      }
      if (document.visibilityState === 'visible') {
        void runSessionChecks();
      }
    }, 30 * 1000);

    void getSupabaseClient().then((client) => {
      if (!client || cancelled) return;
      channel = client
        .channel(`profile-session-${userId}`)
        .on(
          'postgres_changes',
          {
            event: '*',
            schema: 'public',
            table: 'profiles',
            filter: `id=eq.${userId}`,
          },
          (payload) => {
            if (cancelled || isForcingLogoutRef.current) return;
            const nextRow = (payload.new || {}) as Record<string, unknown>;
            const remoteId =
              typeof nextRow.active_session_id === 'string'
                ? nextRow.active_session_id.trim()
                : '';
            const localToken = getStoredSessionToken();
            if (remoteId && remoteId !== localToken) {
              void forceLogoutWithReason('other_device');
            }
          }
        )
        .subscribe();
    });

    return () => {
      cancelled = true;
      activityEvents.forEach((evt) =>
        window.removeEventListener(evt, updateActivityThrottled)
      );
      document.removeEventListener('visibilitychange', handleVisibilityOrFocus);
      window.removeEventListener('focus', handleVisibilityOrFocus);
      window.clearInterval(intervalId);
      if (channel) {
        void getSupabaseClient().then((client) => {
          if (client && channel) {
            void client.removeChannel(channel);
          }
        });
      }
    };
  }, [userSession?.user?.id, forceLogoutWithReason]);

  // Persist schedule status edits back into localStorage + Supabase study_plans
  const persistSchedule = (nextSchedule: StudyDay[]) => {
    const safeNext = Array.isArray(nextSchedule) ? nextSchedule : [];
    setSchedule(safeNext);
    if (safeNext.length > 0) {
      const storageKey = getPlanStorageKey(
        selectedExam,
        examDateISO,
        dailyHours
      );
      const ts = setCached(storageKey, safeNext);
      setPlanTimestamp(ts);

      const activeUserId = userSessionRef.current?.user?.id;
      if (activeUserId) {
        void getSupabaseClient().then((client) => {
          if (client) {
            void saveStudyPlanToCloud(
              client,
              activeUserId,
              selectedExam,
              examDateISO,
              dailyHours,
              safeNext
            );
          }
        });
      }
    }
  };

  const commitProgressUpdate = useCallback(
    (updater: (prev: UserProgressRecord) => UserProgressRecord) => {
      const currentToday = getTodayISTISO();
      setTodayISO((prev) => (prev !== currentToday ? currentToday : prev));
      const prev = progressRecordRef.current;
      const draft = updater(prev);
      const metrics = computeStreakMetrics(
        draft.activeDates,
        draft.bestStreak,
        currentToday,
        draft.currentStreak,
        draft.lastCheckinDate
      );
      const next: UserProgressRecord = {
        ...draft,
        currentStreak: metrics.streakDays,
        bestStreak: metrics.bestStreak,
        lastCheckinDate: metrics.lastCheckinDate,
        weeklyCheckins: metrics.weeklyCheckins,
        activeDates: metrics.cleanDates,
        updatedAt: new Date().toISOString(),
      };
      progressRecordRef.current = next;
      setProgressRecord(next);

      const activeUserId = userSessionRef.current?.user?.id ?? null;
      saveLocalUserProgress(activeUserId, next);
      if (activeUserId) {
        void getSupabaseClient().then((client) => {
          if (client) {
            void saveUserProgressToCloud(client, activeUserId, next);
          }
        });
      }
    },
    []
  );

  const markTodayActive = useCallback(() => {
    const currentToday = getTodayISTISO();
    const currentMetrics = computeStreakMetrics(
      progressRecordRef.current.activeDates,
      progressRecordRef.current.bestStreak,
      currentToday,
      progressRecordRef.current.currentStreak,
      progressRecordRef.current.lastCheckinDate
    );
    if (currentMetrics.checkedInToday) return;
    commitProgressUpdate((prev) => applyDailyCheckin(prev, currentToday));
  }, [commitProgressUpdate]);

  const handleSelectExam = (exam: ExamId) => {
    setSelectedExam(exam);
    const activeUserId = userSessionRef.current?.user?.id;
    if (activeUserId) {
      void getSupabaseClient().then(async (client) => {
        if (!client) {
          void fetchAiStudyPlan(exam, examDateISO, dailyHours, false);
          return;
        }
        void updateUserProfileSettings(client, activeUserId, {
          selected_exam: exam,
        });
        const cloudPlan = await loadStudyPlanFromCloud(client, activeUserId, exam);
        if (cloudPlan && Array.isArray(cloudPlan.schedule) && cloudPlan.schedule.length > 0) {
          setSchedule(cloudPlan.schedule);
          setPlanTimestamp(cloudPlan.updatedAt ?? Date.now());
          setHasPendingConfigChanges(false);
          setCached(
            getPlanStorageKey(exam, examDateISO, dailyHours),
            cloudPlan.schedule
          );
        } else {
          void fetchAiStudyPlan(exam, examDateISO, dailyHours, false, activeUserId);
        }
      });
    } else {
      void fetchAiStudyPlan(exam, examDateISO, dailyHours, false);
    }
  };

  const handleChangeExamDate = (nextDate: string) => {
    setExamDateISO(nextDate);
    setHasPendingConfigChanges(true);
    const activeUserId = userSessionRef.current?.user?.id;
    if (activeUserId) {
      void getSupabaseClient().then((client) => {
        if (client) {
          void updateUserProfileSettings(client, activeUserId, {
            target_date: nextDate,
          });
        }
      });
    }
  };

  const handleChangeDailyHours = (nextHours: number) => {
    setDailyHours(nextHours);
    setHasPendingConfigChanges(true);
    const activeUserId = userSessionRef.current?.user?.id;
    if (activeUserId) {
      void getSupabaseClient().then((client) => {
        if (client) {
          void updateUserProfileSettings(client, activeUserId, {
            daily_hours: nextHours,
          });
        }
      });
    }
  };

  const handleContinueAsGuest = () => {
    const nextTrial = activateGuestTrial();
    setGuestTrial(nextTrial);
    setShowAuthOverlay(false);
    if (!Array.isArray(schedule) || schedule.length === 0) {
      void fetchAiStudyPlan(selectedExam, examDateISO, dailyHours, false);
    }
  };

  const handleSignOut = async () => {
    clearStoredSessionState();
    setSessionAlert(null);
    const client = await getSupabaseClient();
    if (client) {
      await client.auth.signOut({ scope: 'local' });
    }
    setUserSession(null);
    setUserProfile(null);
    setActiveSubscription(null);
    setPreviewAsFreeUser(false);
    setActiveTab('home');
    setGuestUsername(loadLocalAccountMeta(null).username ?? null);
    const guestProgress = loadLocalUserProgress(null);
    progressRecordRef.current = guestProgress;
    setProgressRecord(guestProgress);
    setGuestTrial(getGuestTrialStatus());
  };

  const handleSaveProfileDetails = async (details: {
    username: string;
    selectedExam: ExamId;
    language: NoteLanguage;
  }): Promise<{ success: boolean; error?: string }> => {
    const cleanUsername = details.username.trim();
    const activeUserId = userSessionRef.current?.user?.id;

    handleChangeLanguage(details.language);
    if (details.selectedExam !== selectedExam) {
      handleSelectExam(details.selectedExam);
    }

    if (!activeUserId) {
      saveLocalAccountMeta(null, {
        username: cleanUsername,
        preferred_language: details.language,
      });
      setGuestUsername(cleanUsername);
      return { success: true };
    }

    const client = await getSupabaseClient();
    if (!client) {
      return {
        success: false,
        error: 'Cloud account service is currently unavailable.',
      };
    }

    const res = await updateUserAccountDetails(client, activeUserId, {
      username: cleanUsername,
      selected_exam: details.selectedExam,
      preferred_language: details.language,
    });

    if (res.success) {
      setUserProfile((prev) =>
        prev
          ? {
              ...prev,
              username: cleanUsername,
              selected_exam: details.selectedExam,
              preferred_language: details.language,
            }
          : {
              id: activeUserId,
              email: userSessionRef.current?.user?.email,
              username: cleanUsername,
              selected_exam: details.selectedExam,
              target_date: examDateRef.current,
              daily_hours: dailyHoursRef.current,
              preferred_language: details.language,
              is_pro: isOwnerEmail(userSessionRef.current?.user?.email),
            }
      );
    }

    return res;
  };

  const handleCompletePasswordRecovery = async (e: React.FormEvent) => {
    e.preventDefault();
    setRecoveryError(null);
    if (recoveryPassword.length < 6) {
      setRecoveryError('Password must be at least 6 characters long.');
      return;
    }
    if (recoveryPassword !== recoveryConfirmPassword) {
      setRecoveryError('Passwords do not match. Please re-enter carefully.');
      return;
    }

    setIsUpdatingRecoveryPassword(true);
    try {
      const client = await getSupabaseClient();
      if (!client) {
        setRecoveryError('Authentication service is currently unavailable.');
        return;
      }
      const { data: sessionSnapshot } = await client.auth.getSession();
      if (!sessionSnapshot.session?.user) {
        setRecoveryError(
          'Your password reset link has expired or is invalid. Please return to Sign In and request a fresh reset link.'
        );
        return;
      }

      const { error } = await client.auth.updateUser({
        password: recoveryPassword,
      });
      if (error) {
        setRecoveryError(error.message);
        return;
      }

      const { data: refreshed } = await client.auth.getSession();
      const activeSession = refreshed.session ?? sessionSnapshot.session;
      if (activeSession?.user) {
        const freshToken = prepareFreshSessionToken();
        consumePendingFreshSessionToken();
        await ensureOrVerifyDeviceSession(
          client,
          activeSession.user.id,
          freshToken
        );
        setUserSession(activeSession);
        const metaUsername =
          typeof activeSession.user.user_metadata?.username === 'string'
            ? activeSession.user.user_metadata.username
            : undefined;
        await syncFromCloud(
          client,
          activeSession.user.id,
          activeSession.user.email,
          metaUsername
        );
        setProfileLoaded(true);
      }

      hadRecoveryRedirectRef.current = false;
      clearPendingPasswordReset();
      setRecoveryPassword('');
      setRecoveryConfirmPassword('');
      setShowRecoveryPassword(false);
      setShowRecoveryConfirmPassword(false);
      setShowAuthOverlay(false);
      setShowRecoveryModal(false);
      setPasswordUpdatedToast(true);
      window.history.replaceState({}, document.title, window.location.pathname);
    } catch {
      setRecoveryError('Unable to update password right now. Please try again.');
    } finally {
      setIsUpdatingRecoveryPassword(false);
    }
  };

  const handleRefreshProStatus = async (): Promise<boolean> => {
    const activeUser = userSessionRef.current?.user;
    if (!activeUser) return false;
    if (isOwnerEmail(activeUser.email)) return true;

    const client = await getSupabaseClient();
    if (!client) return false;

    const metaUsername =
      typeof activeUser.user_metadata?.username === 'string'
        ? activeUser.user_metadata.username
        : undefined;

    const [freshProfile, freshSub] = await Promise.all([
      fetchOrCreateUserProfile(client, activeUser.id, activeUser.email, {
        selectedExam: selectedExamRef.current,
        targetDate: examDateRef.current,
        dailyHours: dailyHoursRef.current,
        username: metaUsername,
      }),
      fetchActiveUserSubscription(client, activeUser.id),
    ]);
    setActiveSubscription(freshSub);
    if (freshProfile) {
      setUserProfile(freshProfile);
      return freshProfile.is_pro;
    }
    return false;
  };

  const handleToggleDayStatus = (
    dayNumber: number,
    nextStatus: StudyDay['status']
  ) => {
    const safeSchedule = Array.isArray(schedule) ? schedule : [];
    const nextSchedule = safeSchedule.map((d) =>
      d.dayNumber === dayNumber ? { ...d, status: nextStatus } : d
    );
    persistSchedule(nextSchedule);
    if (nextStatus === 'completed') {
      markTodayActive();
    }
  };

  const handleRebalanceMissedDays = () => {
    const safeSchedule = Array.isArray(schedule) ? schedule : [];
    const result = rebalanceMissedDays(safeSchedule);
    if (result.missedDaysCleared > 0) {
      persistSchedule(result.updatedSchedule);
    }
    return {
      rebalancedTaskCount: result.rebalancedTaskCount,
      missedDaysCleared: result.missedDaysCleared,
    };
  };

  const handleOpenNoteFromPlan = (task: StudyTask) => {
    setPlanTopicRequest({
      requestId: Date.now(),
      examId: selectedExam,
      subject: task.subject,
      title: task.topicTitle,
      description: task.focusDetail,
      noteId: task.noteId,
    });
    setActiveTab('learn');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleToggleCompleteNote = (noteId: string) => {
    const currentToday = getTodayISTISO();
    commitProgressUpdate((prev) => {
      const exists = prev.completedNoteIds.includes(noteId);
      const nextNotes = exists
        ? prev.completedNoteIds.filter((id) => id !== noteId)
        : [...prev.completedNoteIds, noteId];
      const baseNext: UserProgressRecord = {
        ...prev,
        completedNoteIds: nextNotes,
      };
      return !exists ? applyDailyCheckin(baseNext, currentToday) : baseNext;
    });
  };

  const handleSaveTestResult = (result: TestAttemptResult) => {
    const currentToday = getTodayISTISO();
    commitProgressUpdate((prev) =>
      applyDailyCheckin(
        {
          ...prev,
          testResults: [result, ...prev.testResults],
        },
        currentToday
      )
    );
  };

  const navItems: {
    id: TabId;
    label: string;
    icon: typeof Home;
  }[] = [
    { id: 'home', label: 'Home', icon: Home },
    { id: 'plan', label: 'Study Plan', icon: CalendarDays },
    { id: 'learn', label: 'Learn', icon: BookOpenText },
    { id: 'ca', label: 'Daily News', icon: Newspaper },
    { id: 'progress', label: 'Progress', icon: BarChart3 },
  ];

  const activeExamLabel = EXAM_CONFIGS[selectedExam].label;
  const accessToken = userSession?.access_token ?? null;
  const userEmail = userSession?.user?.email ?? null;
  const metaUsername =
    typeof userSession?.user?.user_metadata?.username === 'string'
      ? userSession.user.user_metadata.username.trim()
      : '';
  const resolvedUsername = userSession
    ? userProfile?.username ||
      metaUsername ||
      loadLocalAccountMeta(userSession.user.id).username ||
      null
    : guestUsername;
  const isOwner = isOwnerEmail(userEmail);
  const rawIsPro = isOwner
    ? !previewAsFreeUser
    : Boolean(userProfile?.is_pro) || Boolean(activeSubscription);
  const entitlement = computeTrialEntitlement({
    isSignedIn: Boolean(userSession),
    userId: userSession?.user?.id,
    userCreatedAt: userSession?.user?.created_at ?? null,
    profileCreatedAt: userProfile?.created_at ?? null,
    isPro: rawIsPro,
    guestTrial,
    forceExpiredPreview: isOwner && previewAsFreeUser,
  });
  const isProMember = entitlement.isPro;
  const hasFullAccess = entitlement.hasFullAccess;
  const isHardLocked = entitlement.isHardLocked;

  const handleOpenFreeNcert = useCallback(() => {
    setShowUpgradeModal(false);
    setActiveNoteId(null);
    setLearnRequestedSubTab('ebooks');
    setActiveTab('learn');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  // Automatically pop up the blocking Pro Upgrade Modal on app open (or owner preview) when Day 7+ hard lock is active
  useEffect(() => {
    if (!authReady || showAuthOverlay || showRecoveryModal) return;
    if (userSession && !profileLoaded) return;

    const stateKey = `${userSession?.user?.id || 'guest'}:${
      isHardLocked ? 'locked' : 'open'
    }:${previewAsFreeUser ? 'preview' : 'live'}`;

    if (isHardLocked) {
      if (autoPaywallShownKeyRef.current !== stateKey) {
        autoPaywallShownKeyRef.current = stateKey;
        setShowUpgradeModal(true);
      }
    } else {
      autoPaywallShownKeyRef.current = stateKey;
    }
  }, [
    authReady,
    profileLoaded,
    userSession,
    showAuthOverlay,
    showRecoveryModal,
    isHardLocked,
    previewAsFreeUser,
  ]);

  if (!authReady) {
    return (
      <div className="min-h-screen bg-[#F8FAFC] flex items-center justify-center p-6">
        <div className="inline-flex items-center gap-2.5 text-sm font-semibold text-slate-600">
          <Loader2 className="w-5 h-5 animate-spin text-blue-700" aria-hidden="true" />
          <span>Loading Sankalp Prep...</span>
        </div>
      </div>
    );
  }

  if (showRecoveryModal) {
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
              Account Security · Password Recovery
            </p>
          </div>

          <form
            onSubmit={(e) => void handleCompletePasswordRecovery(e)}
            className="bg-white border border-slate-200 rounded-2xl shadow-xs p-6 space-y-4"
          >
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-xl bg-blue-50 border border-blue-200 text-blue-700 flex items-center justify-center shrink-0">
                <KeyRound className="w-5 h-5" aria-hidden="true" />
              </div>
              <div>
                <h2
                  id="recovery-modal-title"
                  className="text-lg font-bold text-slate-900"
                >
                  Create New Password
                </h2>
                <p className="text-xs text-slate-600 mt-0.5">
                  Enter a new password (minimum 6 characters) to finish resetting your account and sign in.
                </p>
              </div>
            </div>

            {recoveryError && (
              <div
                role="alert"
                className="p-3 rounded-xl bg-red-50 border border-red-200 text-xs text-red-900 flex items-start gap-2"
              >
                <AlertCircle className="w-4 h-4 text-red-700 shrink-0 mt-0.5" aria-hidden="true" />
                <span>{recoveryError}</span>
              </div>
            )}

            <div className="space-y-3.5">
              <div className="space-y-1.5">
                <label
                  htmlFor="recovery-new-password"
                  className="block text-xs font-semibold text-slate-700"
                >
                  New Password
                </label>
                <div className="relative">
                  <Lock
                    className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
                    aria-hidden="true"
                  />
                  <input
                    id="recovery-new-password"
                    type={showRecoveryPassword ? 'text' : 'password'}
                    required
                    minLength={6}
                    autoComplete="new-password"
                    value={recoveryPassword}
                    onChange={(e) => setRecoveryPassword(e.target.value)}
                    placeholder="Minimum 6 characters"
                    className="w-full min-h-[46px] pl-10 pr-11 py-2.5 rounded-xl border border-slate-200 bg-slate-50 text-sm text-slate-900 placeholder:text-slate-400 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-600"
                  />
                  <button
                    type="button"
                    onClick={() => setShowRecoveryPassword((prev) => !prev)}
                    aria-label={
                      showRecoveryPassword ? 'Hide new password' : 'Show new password'
                    }
                    className="absolute right-2 top-1/2 -translate-y-1/2 p-2 text-slate-500 hover:text-slate-800"
                  >
                    {showRecoveryPassword ? (
                      <EyeOff className="w-4 h-4" aria-hidden="true" />
                    ) : (
                      <Eye className="w-4 h-4" aria-hidden="true" />
                    )}
                  </button>
                </div>
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="recovery-confirm-password"
                  className="block text-xs font-semibold text-slate-700"
                >
                  Confirm New Password
                </label>
                <div className="relative">
                  <Lock
                    className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
                    aria-hidden="true"
                  />
                  <input
                    id="recovery-confirm-password"
                    type={showRecoveryConfirmPassword ? 'text' : 'password'}
                    required
                    minLength={6}
                    autoComplete="new-password"
                    value={recoveryConfirmPassword}
                    onChange={(e) => setRecoveryConfirmPassword(e.target.value)}
                    placeholder="Re-enter new password"
                    className="w-full min-h-[46px] pl-10 pr-11 py-2.5 rounded-xl border border-slate-200 bg-slate-50 text-sm text-slate-900 placeholder:text-slate-400 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-600"
                  />
                  <button
                    type="button"
                    onClick={() => setShowRecoveryConfirmPassword((prev) => !prev)}
                    aria-label={
                      showRecoveryConfirmPassword
                        ? 'Hide confirm password'
                        : 'Show confirm password'
                    }
                    className="absolute right-2 top-1/2 -translate-y-1/2 p-2 text-slate-500 hover:text-slate-800"
                  >
                    {showRecoveryConfirmPassword ? (
                      <EyeOff className="w-4 h-4" aria-hidden="true" />
                    ) : (
                      <Eye className="w-4 h-4" aria-hidden="true" />
                    )}
                  </button>
                </div>
              </div>
            </div>

            <button
              type="submit"
              disabled={isUpdatingRecoveryPassword}
              className="w-full min-h-[48px] px-4 py-2.5 rounded-xl bg-blue-700 hover:bg-blue-800 disabled:bg-blue-400 text-white text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors"
            >
              {isUpdatingRecoveryPassword ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                  <span>Updating Password...</span>
                </>
              ) : (
                <span>Update Password</span>
              )}
            </button>

            <button
              type="button"
              onClick={() => {
                hadRecoveryRedirectRef.current = false;
                clearPendingPasswordReset();
                setRecoveryError(null);
                setRecoveryPassword('');
                setRecoveryConfirmPassword('');
                setShowRecoveryModal(false);
                setShowAuthOverlay(true);
                window.history.replaceState(
                  {},
                  document.title,
                  window.location.pathname
                );
              }}
              className="w-full text-center text-xs font-semibold text-blue-700 hover:underline py-1"
            >
              Back to Sign In
            </button>
          </form>
        </div>
      </div>
    );
  }

  if ((!userSession && !guestTrial.active) || showAuthOverlay) {
    return (
      <AuthScreen
        guestTrialExpired={guestTrial.expired}
        sessionAlert={sessionAlert}
        onDismissSessionAlert={() => setSessionAlert(null)}
        onAuthSuccess={(session) => {
          if (session) {
            setUserSession(session);
          }
          setSessionAlert(null);
          setShowAuthOverlay(false);
        }}
        onContinueAsGuest={() => {
          setSessionAlert(null);
          handleContinueAsGuest();
        }}
        onCancelModal={
          guestTrial.active && !sessionAlert
            ? () => setShowAuthOverlay(false)
            : undefined
        }
      />
    );
  }

  return (
    <div className="min-h-screen bg-[#F8FAFC] text-slate-900 flex flex-col">
      {/* Compact Sticky Top App Bar (48px) */}
      <header className="sticky top-0 z-30 h-12 bg-white/95 backdrop-blur-md border-b border-slate-200">
        <div className="max-w-6xl mx-auto h-full px-2.5 sm:px-6 flex items-center justify-between gap-2 sm:gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <a
              href="#top"
              onClick={(e) => {
                e.preventDefault();
                setActiveTab('home');
              }}
              className="text-sm sm:text-base font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0"
            >
              Sankalp Prep
            </a>
            <span className="hidden lg:inline text-xs font-medium text-slate-500 truncate">
              · {activeExamLabel}
            </span>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            {/* Global 3-Language Switcher: EN | తెలుగు | हिंदी */}
            <div
              role="group"
              aria-label="Global app language"
              className="inline-flex items-center p-0.5 rounded-lg bg-slate-100 border border-slate-200 shrink-0"
            >
              <button
                type="button"
                onClick={() => handleChangeLanguage('en')}
                className={`px-1.5 sm:px-2 py-1 rounded-md text-[11px] font-bold whitespace-nowrap transition-colors ${
                  noteLanguage === 'en'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                EN
              </button>
              <button
                type="button"
                onClick={() => handleChangeLanguage('te_en')}
                className={`px-1.5 sm:px-2 py-1 rounded-md text-[11px] font-bold whitespace-nowrap transition-colors ${
                  noteLanguage === 'te_en'
                    ? 'bg-indigo-700 text-white shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                తెలుగు
              </button>
              <button
                type="button"
                onClick={() => handleChangeLanguage('hi')}
                className={`px-1.5 sm:px-2 py-1 rounded-md text-[11px] font-bold whitespace-nowrap transition-colors ${
                  noteLanguage === 'hi'
                    ? 'bg-amber-600 text-white shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                हिंदी
              </button>
            </div>

            <PWAInstallButton />

            <button
              type="button"
              onClick={() => setActiveTab('progress')}
              className="min-h-[34px] px-2 py-1 rounded-lg hover:bg-slate-100 text-xs font-semibold text-slate-800 inline-flex items-center gap-1 whitespace-nowrap shrink-0 tabular-nums transition-colors"
              aria-label={`Current study streak ${streakDays} days`}
            >
              <Flame className="w-4 h-4 text-amber-600" aria-hidden="true" />
              <span className="hidden sm:inline">{streakDays}d streak</span>
              <span className="sm:hidden">{streakDays}d</span>
            </button>

            {userSession ? (
              <div className="flex items-center gap-1.5">
                {isOwner && previewAsFreeUser && (
                  <button
                    type="button"
                    onClick={() => setPreviewAsFreeUser(false)}
                    title="Click to return to Full Owner Mode"
                    className="min-h-[30px] px-2 py-1 rounded-lg border bg-amber-100 border-amber-300 text-amber-950 text-[11px] font-bold inline-flex items-center gap-1 whitespace-nowrap hover:bg-amber-200 transition-colors"
                  >
                    <span>Preview: Free</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    setActiveTab('account');
                    window.scrollTo({ top: 0, behavior: 'smooth' });
                  }}
                  aria-label="Open Account and Profile settings"
                  aria-current={activeTab === 'account' ? 'page' : undefined}
                  className={`min-h-[34px] px-2.5 py-1 rounded-lg border text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap transition-colors ${
                    activeTab === 'account'
                      ? 'bg-blue-700 border-blue-700 text-white'
                      : 'bg-slate-100 border-slate-200 hover:bg-slate-200 text-slate-800'
                  }`}
                >
                  <UserCircle2 className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span className="hidden sm:inline max-w-[96px] truncate">
                    {resolvedUsername && !resolvedUsername.includes('@')
                      ? resolvedUsername
                      : 'Account'}
                  </span>
                </button>
              </div>
            ) : (
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    setActiveTab('account');
                    window.scrollTo({ top: 0, behavior: 'smooth' });
                  }}
                  aria-label="Open Account and Profile settings"
                  aria-current={activeTab === 'account' ? 'page' : undefined}
                  className={`min-h-[34px] px-2 py-1 rounded-lg border text-xs font-semibold inline-flex items-center gap-1 whitespace-nowrap transition-colors ${
                    activeTab === 'account'
                      ? 'bg-blue-700 border-blue-700 text-white'
                      : 'bg-slate-100 border-slate-200 hover:bg-slate-200 text-slate-800'
                  }`}
                >
                  <UserCircle2 className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span className="hidden sm:inline">Account</span>
                </button>
                <button
                  type="button"
                  onClick={() => setShowAuthOverlay(true)}
                  className="min-h-[34px] px-2.5 py-1 rounded-lg bg-blue-700 hover:bg-blue-800 text-white text-xs font-semibold inline-flex items-center gap-1 whitespace-nowrap transition-colors"
                >
                  <LogIn className="w-3.5 h-3.5" aria-hidden="true" />
                  <span className="hidden sm:inline">Sign In</span>
                </button>
              </div>
            )}
          </div>
        </div>
      </header>

      {/* Main Content Canvas */}
      <main className="flex-1 w-full max-w-6xl mx-auto px-4 sm:px-6 pt-5 pb-28 space-y-5">
        {emailVerifiedToast && (
          <div
            role="status"
            className="flex items-center justify-between gap-3 px-4 py-3 rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-950 text-xs sm:text-sm font-semibold shadow-xs"
          >
            <div className="flex items-center gap-2 min-w-0">
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" aria-hidden="true" />
              <span>✅ Email verified successfully! Welcome to Sankalp Prep.</span>
            </div>
            <button
              type="button"
              onClick={() => setEmailVerifiedToast(false)}
              aria-label="Dismiss verification banner"
              className="w-7 h-7 rounded-lg hover:bg-emerald-100 flex items-center justify-center text-emerald-800 shrink-0"
            >
              <X className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>
        )}

        {passwordUpdatedToast && (
          <div
            role="status"
            className="flex items-center justify-between gap-3 px-4 py-3 rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-950 text-xs sm:text-sm font-semibold shadow-xs"
          >
            <div className="flex items-center gap-2 min-w-0">
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" aria-hidden="true" />
              <span>Password updated successfully! You are now logged in.</span>
            </div>
            <button
              type="button"
              onClick={() => setPasswordUpdatedToast(false)}
              aria-label="Dismiss password updated banner"
              className="w-7 h-7 rounded-lg hover:bg-emerald-100 flex items-center justify-center text-emerald-800 shrink-0"
            >
              <X className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>
        )}

        {activeTab === 'home' && (
          <DashboardHome
            selectedExam={selectedExam}
            todayISO={todayISO}
            examDateISO={examDateISO}
            streakDays={streakDays}
            username={resolvedUsername}
            isProMember={isProMember}
            entitlement={entitlement}
            language={noteLanguage}
            onChangeLanguage={handleChangeLanguage}
            onNavigateTab={(tab) => {
              if (isHardLocked && (tab === 'plan' || tab === 'ca' || tab === 'tests')) {
                setShowUpgradeModal(true);
                return;
              }
              if (isHardLocked && tab === 'learn') {
                handleOpenFreeNcert();
                return;
              }
              setActiveTab(tab);
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
            onOpenFreeNcert={handleOpenFreeNcert}
            onOpenUpgradeModal={() => setShowUpgradeModal(true)}
            onDailyNewsRead={markTodayActive}
          />
        )}

        {activeTab === 'plan' && (
          <StudyPlanTab
            selectedExam={selectedExam}
            onSelectExam={handleSelectExam}
            todayISO={todayISO}
            examDateISO={examDateISO}
            onChangeExamDate={handleChangeExamDate}
            dailyHours={dailyHours}
            onChangeDailyHours={handleChangeDailyHours}
            schedule={Array.isArray(schedule) ? schedule : []}
            planTimestamp={planTimestamp}
            isGenerating={isGeneratingPlan}
            hasPendingConfigChanges={hasPendingConfigChanges}
            language={noteLanguage}
            onChangeLanguage={handleChangeLanguage}
            accessToken={accessToken}
            onGeneratePlan={() =>
              void fetchAiStudyPlan(selectedExam, examDateISO, dailyHours, true)
            }
            onToggleDayStatus={handleToggleDayStatus}
            onRebalanceMissedDays={handleRebalanceMissedDays}
            onOpenNote={handleOpenNoteFromPlan}
            isProMember={isProMember}
            hasFullAccess={hasFullAccess}
            isHardLocked={isHardLocked}
            onOpenUpgradeModal={() => setShowUpgradeModal(true)}
          />
        )}

        {activeTab === 'learn' && (
          <LearnTab
            selectedExam={selectedExam}
            onSelectExam={handleSelectExam}
            activeNoteId={activeNoteId}
            onSelectNote={setActiveNoteId}
            planTopicRequest={planTopicRequest}
            onClearPlanTopicRequest={() => setPlanTopicRequest(null)}
            language={noteLanguage}
            onChangeLanguage={handleChangeLanguage}
            completedNoteIds={completedNoteIds}
            onToggleCompleteNote={handleToggleCompleteNote}
            pastResults={testResults}
            onSaveResult={handleSaveTestResult}
            accessToken={accessToken}
            isOwner={isOwner}
            isHardLocked={isHardLocked}
            onOpenUpgradeModal={() => setShowUpgradeModal(true)}
            requestedSubTab={learnRequestedSubTab}
            onClearRequestedSubTab={() => setLearnRequestedSubTab(null)}
          />
        )}

        {activeTab === 'ca' && (
          <CurrentAffairsTab
            selectedExam={selectedExam}
            language={noteLanguage}
            onChangeLanguage={handleChangeLanguage}
            onSaveResult={handleSaveTestResult}
            onDailyNewsRead={markTodayActive}
            accessToken={accessToken}
            isOwner={isOwner}
            isHardLocked={isHardLocked}
            onOpenUpgradeModal={() => setShowUpgradeModal(true)}
            onOpenFreeNcert={handleOpenFreeNcert}
          />
        )}

        {activeTab === 'tests' && (
          <TestSeriesTab
            selectedExam={selectedExam}
            onSelectExam={handleSelectExam}
            pastResults={testResults}
            onSaveResult={handleSaveTestResult}
            language={noteLanguage}
            onChangeLanguage={handleChangeLanguage}
            accessToken={accessToken}
            isOwner={isOwner}
            isHardLocked={isHardLocked}
            onOpenUpgradeModal={() => setShowUpgradeModal(true)}
            onOpenFreeNcert={handleOpenFreeNcert}
          />
        )}

        {activeTab === 'progress' && (
          <ProgressTab
            selectedExam={selectedExam}
            todayISO={todayISO}
            streakDays={streakDays}
            bestStreak={bestStreak}
            checkedInToday={checkedInToday}
            onCheckInToday={markTodayActive}
            weeklyActivity={weeklyActivity}
            completedNoteIds={completedNoteIds}
            schedule={Array.isArray(schedule) ? schedule : []}
            testResults={testResults}
          />
        )}

        {activeTab === 'account' && (
          <AccountView
            username={resolvedUsername}
            userEmail={userEmail}
            selectedExam={selectedExam}
            language={noteLanguage}
            isSignedIn={Boolean(userSession)}
            isOwner={isOwner}
            isProMember={isProMember}
            entitlement={entitlement}
            activeSubscription={activeSubscription}
            guestTrial={guestTrial}
            previewAsFreeUser={previewAsFreeUser}
            onTogglePreviewAsFreeUser={() =>
              setPreviewAsFreeUser((prev) => !prev)
            }
            onSaveProfileDetails={handleSaveProfileDetails}
            onOpenUpgradeModal={() => setShowUpgradeModal(true)}
            onSignOut={handleSignOut}
            onOpenAuth={() => setShowAuthOverlay(true)}
            onBackHome={() => {
              setActiveTab('home');
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
          />
        )}
      </main>

      <ProUpgradeModal
        isOpen={showUpgradeModal}
        onClose={() => setShowUpgradeModal(false)}
        userEmail={userEmail}
        accessToken={accessToken}
        isGuest={!userSession}
        trialExpired={isHardLocked}
        trialDaysRemaining={entitlement.daysRemaining}
        onOpenFreeNcert={handleOpenFreeNcert}
        onSignInClick={() => setShowAuthOverlay(true)}
        onRefreshProStatus={handleRefreshProStatus}
      />

      <OfflineIndicator />

      {/* Fixed 5-Tab Bottom Navigation Bar (64px) */}
      <nav
        aria-label="Primary bottom navigation"
        className="fixed bottom-0 left-0 right-0 z-40 bg-white/95 backdrop-blur-md border-t border-slate-200 pb-safe"
      >
        <div className="max-w-4xl mx-auto grid grid-cols-5 h-16">
          {navItems.map((item) => {
            const Icon = item.icon;
            const isActive = activeTab === item.id;
            const isNavLocked =
              isHardLocked && (item.id === 'plan' || item.id === 'ca');
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  if (isNavLocked) {
                    setShowUpgradeModal(true);
                    return;
                  }
                  if (isHardLocked && item.id === 'learn') {
                    handleOpenFreeNcert();
                    return;
                  }
                  setActiveTab(item.id);
                  window.scrollTo({ top: 0, behavior: 'smooth' });
                }}
                aria-current={isActive ? 'page' : undefined}
                className={`relative min-h-[44px] min-w-0 px-1 flex flex-col items-center justify-center gap-1 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-blue-600 ${
                  isActive
                    ? 'text-blue-700'
                    : isNavLocked
                    ? 'text-slate-400 hover:text-slate-700'
                    : 'text-slate-500 hover:text-slate-900'
                }`}
              >
                <span className="relative inline-flex">
                  <Icon
                    className={`w-5 h-5 ${isActive ? 'stroke-[2.25]' : 'stroke-[1.75]'}`}
                    aria-hidden="true"
                  />
                  {isNavLocked && (
                    <Lock
                      className="w-3 h-3 text-amber-600 bg-white rounded-full p-[1px] absolute -top-1 -right-1.5"
                      aria-hidden="true"
                    />
                  )}
                </span>
                <span className="text-[10px] sm:text-[11px] font-semibold tracking-tight whitespace-nowrap truncate max-w-full">
                  {item.label}
                </span>
              </button>
            );
          })}
        </div>
      </nav>
    </div>
  );
}
