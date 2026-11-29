/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useCallback, useEffect, useRef, useState } from 'react';
import type { Session, SupabaseClient } from '@supabase/supabase-js';
import {
  BarChart3,
  BookOpenText,
  CalendarDays,
  CheckCircle2,
  Crown,
  Flame,
  Home,
  Loader2,
  LogIn,
  LogOut,
  Newspaper,
  X,
} from 'lucide-react';
import { AuthScreen } from './components/AuthScreen';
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
  fetchOrCreateUserProfile,
  getGuestTrialStatus,
  getSupabaseClient,
  GuestTrialStatus,
  isOwnerEmail,
  loadStudyPlanFromCloud,
  saveStudyPlanToCloud,
  updateUserProfileSettings,
  UserProfile,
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
import { getCached, setCached } from './utils/cache';
import { generateReliableAI, PROD_CACHE_VERSION } from './utils/geminiService';

function detectVerificationRedirect(): boolean {
  if (typeof window === 'undefined') return false;
  const hash = window.location.hash || '';
  const search = window.location.search || '';
  const combined = `${hash}&${search}`;
  return (
    combined.includes('type=signup') ||
    combined.includes('type=email') ||
    (combined.includes('access_token=') && !combined.includes('type=recovery')) ||
    /[?&]code=/.test(search)
  );
}

function detectRecoveryRedirect(): boolean {
  if (typeof window === 'undefined') return false;
  const hash = window.location.hash || '';
  const search = window.location.search || '';
  return `${hash}&${search}`.includes('type=recovery');
}

function getTodayISTISO(): string {
  return new Date(Date.now() + 5.5 * 60 * 60 * 1000).toISOString().slice(0, 10);
}

const TODAY_ISO = getTodayISTISO();
const DEFAULT_EXAM_DATE_ISO = '2027-01-15';
const LANG_STORAGE_KEY = 'sankalp_lang_v16';

function buildInitialWeeklyActivity(todayISO: string): DailyActivity[] {
  const [y, m, d] = todayISO.split('-').map(Number);
  const sampleMins = [240, 300, 210, 360, 270, 320, 0];
  return [-6, -5, -4, -3, -2, -1, 0].map((offset, idx) => {
    const dt = new Date(Date.UTC(y, m - 1, d + offset));
    const dateISO = dt.toISOString().slice(0, 10);
    const label = dt.toLocaleDateString('en-IN', {
      weekday: 'short',
      timeZone: 'UTC',
    });
    return {
      dateISO,
      label,
      active: offset < 0,
      minutesStudied: sampleMins[idx],
    };
  });
}

const INITIAL_WEEKLY_ACTIVITY: DailyActivity[] = buildInitialWeeklyActivity(TODAY_ISO);

const COMPLETED_NOTES_KEY = 'sankalp_progress_completed_notes_v1';
const TEST_RESULTS_KEY = 'sankalp_progress_test_results_v1';
const STREAK_KEY = 'sankalp_progress_streak_v1';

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
  const [guestTrial, setGuestTrial] = useState<GuestTrialStatus>(() =>
    getGuestTrialStatus()
  );
  const [showAuthOverlay, setShowAuthOverlay] = useState<boolean>(false);
  const [previewAsFreeUser, setPreviewAsFreeUser] = useState<boolean>(false);
  const [showUpgradeModal, setShowUpgradeModal] = useState<boolean>(false);
  const [emailVerifiedToast, setEmailVerifiedToast] = useState<boolean>(false);

  // Supabase Password Recovery ("Set New Password" modal)
  const [showRecoveryModal, setShowRecoveryModal] = useState<boolean>(() =>
    detectRecoveryRedirect()
  );
  const [recoveryPassword, setRecoveryPassword] = useState<string>('');
  const [recoveryConfirmPassword, setRecoveryConfirmPassword] = useState<string>('');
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

  const hadVerificationRedirectRef = useRef<boolean>(
    detectVerificationRedirect()
  );
  const activePlanRequestRef = useRef<AbortController | null>(null);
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
  }, []);

  const [activeNoteId, setActiveNoteId] = useState<string | null>(null);
  const [planTopicRequest, setPlanTopicRequest] =
    useState<PlanTopicNoteRequest | null>(null);
  const [completedNoteIds, setCompletedNoteIds] = useState<string[]>(() => {
    const cached = getCached<string[]>(COMPLETED_NOTES_KEY);
    return cached?.data ?? ['polity-schedules', 'history-gandhi', 'current-affairs-2026'];
  });

  // Test Series results persisted in localStorage
  const [testResults, setTestResults] = useState<TestAttemptResult[]>(() => {
    const cached = getCached<TestAttemptResult[]>(TEST_RESULTS_KEY);
    return cached?.data ?? [];
  });

  // Progress & Streak state persisted in localStorage
  const initialStreak = getCached<{
    streakDays: number;
    bestStreak: number;
    checkedInToday: boolean;
    weeklyActivity: DailyActivity[];
  }>(STREAK_KEY)?.data;

  const [streakDays, setStreakDays] = useState<number>(
    initialStreak?.streakDays ?? 12
  );
  const [bestStreak, setBestStreak] = useState<number>(
    initialStreak?.bestStreak ?? 18
  );
  const [checkedInToday, setCheckedInToday] = useState<boolean>(
    initialStreak?.checkedInToday ?? false
  );
  const [weeklyActivity, setWeeklyActivity] = useState<DailyActivity[]>(
    initialStreak?.weeklyActivity ?? INITIAL_WEEKLY_ACTIVITY
  );

  const fetchAiStudyPlan = useCallback(
    async (
      exam: ExamId,
      targetDate: string,
      hours: number,
      forceRefresh = false,
      syncUserId?: string
    ) => {
      const storageKey = getPlanStorageKey(exam, targetDate, hours);
      const cloudCacheKey = `plan_v8_${exam}_${TODAY_ISO}_${targetDate}_${hours.toFixed(1)}_${PROD_CACHE_VERSION}`;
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
            startDateISO: TODAY_ISO,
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
            schedule: generateStudySchedule(exam, TODAY_ISO, targetDate, hours, true),
          }),
        });

        const safeSchedule = Array.isArray(result.data.schedule)
          ? result.data.schedule
          : generateStudySchedule(exam, TODAY_ISO, targetDate, hours, true);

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
            : generateStudySchedule(exam, TODAY_ISO, targetDate, hours, true)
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
    async (client: SupabaseClient, userId: string, email: string | undefined) => {
      const profile = await fetchOrCreateUserProfile(client, userId, email, {
        selectedExam: selectedExamRef.current,
        targetDate: examDateRef.current,
        dailyHours: dailyHoursRef.current,
      });

      const targetExam = profile?.selected_exam ?? selectedExamRef.current;
      const targetDate = profile?.target_date ?? examDateRef.current;
      const targetHours = profile?.daily_hours ?? dailyHoursRef.current;

      if (profile) {
        setUserProfile(profile);
        setSelectedExam(targetExam);
        setExamDateISO(targetDate);
        setDailyHours(targetHours);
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

  // Initialize Supabase Auth listener & hydrate user or active guest session
  useEffect(() => {
    let mounted = true;
    let unsubscribe: (() => void) | undefined;

    const bootstrapAuth = async () => {
      const client = await getSupabaseClient();
      if (!mounted) return;

      if (!client) {
        setAuthReady(true);
        if (getGuestTrialStatus().active) {
          void fetchAiStudyPlan('UPSC', DEFAULT_EXAM_DATE_ISO, 6, false);
        }
        return;
      }

      const { data } = await client.auth.getSession();
      if (!mounted) return;

      if (data.session?.user) {
        setUserSession(data.session);
        setShowAuthOverlay(false);
        if (detectRecoveryRedirect()) {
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
        await syncFromCloud(client, data.session.user.id, data.session.user.email);
      } else if (getGuestTrialStatus().active) {
        void fetchAiStudyPlan('UPSC', DEFAULT_EXAM_DATE_ISO, 6, false);
      }

      if (mounted) {
        setAuthReady(true);
      }

      const { data: sub } = client.auth.onAuthStateChange((event, nextSession) => {
        if (!mounted) return;
        setUserSession(nextSession);
        if (event === 'PASSWORD_RECOVERY') {
          setShowAuthOverlay(false);
          setShowRecoveryModal(true);
        } else if (event === 'SIGNED_IN' && nextSession?.user) {
          setShowAuthOverlay(false);
          if (detectRecoveryRedirect()) {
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
          void syncFromCloud(client, nextSession.user.id, nextSession.user.email);
        } else if (event === 'SIGNED_OUT') {
          setUserProfile(null);
          setGuestTrial(getGuestTrialStatus());
        }
      });

      unsubscribe = () => sub.subscription.unsubscribe();
    };

    void bootstrapAuth();

    return () => {
      mounted = false;
      unsubscribe?.();
      activePlanRequestRef.current?.abort();
    };
  }, [fetchAiStudyPlan, syncFromCloud]);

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

  const persistStreakState = (
    nextStreak: number,
    nextBest: number,
    nextCheckedIn: boolean,
    nextActivity: DailyActivity[]
  ) => {
    setCached(STREAK_KEY, {
      streakDays: nextStreak,
      bestStreak: nextBest,
      checkedInToday: nextCheckedIn,
      weeklyActivity: nextActivity,
    });
  };

  const markTodayActive = () => {
    if (checkedInToday) return;
    const nextStreak = streakDays + 1;
    const nextBest = Math.max(bestStreak, nextStreak);
    const nextActivity = weeklyActivity.map((d) =>
      d.dateISO === TODAY_ISO
        ? { ...d, active: true, minutesStudied: Math.round(dailyHours * 60) }
        : d
    );
    setCheckedInToday(true);
    setStreakDays(nextStreak);
    setBestStreak(nextBest);
    setWeeklyActivity(nextActivity);
    persistStreakState(nextStreak, nextBest, true, nextActivity);
  };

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
    const client = await getSupabaseClient();
    if (client) {
      await client.auth.signOut();
    }
    setUserSession(null);
    setUserProfile(null);
    setPreviewAsFreeUser(false);
    setGuestTrial(getGuestTrialStatus());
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
      const { error } = await client.auth.updateUser({
        password: recoveryPassword,
      });
      if (error) {
        setRecoveryError(error.message);
        return;
      }
      setRecoveryPassword('');
      setRecoveryConfirmPassword('');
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

    const freshProfile = await fetchOrCreateUserProfile(
      client,
      activeUser.id,
      activeUser.email,
      {
        selectedExam: selectedExamRef.current,
        targetDate: examDateRef.current,
        dailyHours: dailyHoursRef.current,
      }
    );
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
    setCompletedNoteIds((prev) => {
      const exists = prev.includes(noteId);
      const next = exists
        ? prev.filter((id) => id !== noteId)
        : [...prev, noteId];
      if (!exists) {
        markTodayActive();
      }
      setCached(COMPLETED_NOTES_KEY, next);
      return next;
    });
  };

  const handleSaveTestResult = (result: TestAttemptResult) => {
    setTestResults((prev) => {
      const next = [result, ...prev];
      setCached(TEST_RESULTS_KEY, next);
      return next;
    });
    markTodayActive();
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
  const isOwner = isOwnerEmail(userEmail);
  const isProMember = isOwner ? !previewAsFreeUser : Boolean(userProfile?.is_pro);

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

  if ((!userSession && !guestTrial.active) || showAuthOverlay) {
    return (
      <AuthScreen
        guestTrialExpired={guestTrial.expired}
        onAuthSuccess={() => setShowAuthOverlay(false)}
        onContinueAsGuest={handleContinueAsGuest}
        onCancelModal={
          guestTrial.active ? () => setShowAuthOverlay(false) : undefined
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
                {isOwner && previewAsFreeUser ? (
                  <button
                    type="button"
                    onClick={() => setPreviewAsFreeUser(false)}
                    title="Click to return to Full Owner Mode"
                    className="min-h-[30px] px-2 py-1 rounded-lg border bg-amber-100 border-amber-300 text-amber-950 text-[11px] font-bold inline-flex items-center gap-1 whitespace-nowrap hover:bg-amber-200 transition-colors"
                  >
                    <span>Preview: Free</span>
                  </button>
                ) : isProMember ? (
                  <span
                    title={userEmail || 'Signed in'}
                    className="hidden sm:inline-flex px-2 py-1 rounded-lg border bg-amber-50 border-amber-300 text-amber-900 text-[11px] font-bold items-center gap-1 whitespace-nowrap"
                  >
                    <Crown className="w-3 h-3 text-amber-600" aria-hidden="true" />
                    <span>{isOwner ? 'Owner Pro' : 'Pro'}</span>
                  </span>
                ) : (
                  <button
                    type="button"
                    onClick={() => setShowUpgradeModal(true)}
                    className="min-h-[30px] px-2 py-1 rounded-lg border bg-slate-100 border-slate-200 hover:bg-amber-50 hover:border-amber-200 text-slate-700 hover:text-amber-900 text-[11px] font-bold inline-flex items-center gap-1 whitespace-nowrap transition-colors"
                  >
                    <span>Pro</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => void handleSignOut()}
                  aria-label="Sign out"
                  className="min-h-[34px] px-2 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-xs font-semibold text-slate-700 inline-flex items-center gap-1 whitespace-nowrap transition-colors"
                >
                  <LogOut className="w-3.5 h-3.5" aria-hidden="true" />
                  <span className="hidden md:inline">Sign Out</span>
                </button>
              </div>
            ) : (
              <div className="flex items-center gap-1.5">
                <span className="hidden lg:inline-flex px-2 py-1 rounded-lg bg-amber-50 border border-amber-200 text-[11px] font-semibold text-amber-900 whitespace-nowrap tabular-nums">
                  Trial · {guestTrial.daysRemaining}d
                </span>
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
      <main className="flex-1 w-full max-w-6xl mx-auto px-4 sm:px-6 pt-5 pb-24 space-y-5">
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
              <span>✅ Password updated successfully! You are now logged in.</span>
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
            todayISO={TODAY_ISO}
            examDateISO={examDateISO}
            streakDays={streakDays}
            userEmail={userEmail}
            isProMember={isProMember}
            language={noteLanguage}
            onChangeLanguage={handleChangeLanguage}
            onNavigateTab={(tab) => {
              setActiveTab(tab);
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
            onOpenUpgradeModal={() => setShowUpgradeModal(true)}
          />
        )}

        {activeTab === 'plan' && (
          <StudyPlanTab
            selectedExam={selectedExam}
            onSelectExam={handleSelectExam}
            todayISO={TODAY_ISO}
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
            accessToken={accessToken}
            isOwner={isOwner}
          />
        )}

        {activeTab === 'ca' && (
          <CurrentAffairsTab
            selectedExam={selectedExam}
            language={noteLanguage}
            onChangeLanguage={handleChangeLanguage}
            onSaveResult={handleSaveTestResult}
            accessToken={accessToken}
            isOwner={isOwner}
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
          />
        )}

        {activeTab === 'progress' && (
          <ProgressTab
            selectedExam={selectedExam}
            streakDays={streakDays}
            bestStreak={bestStreak}
            checkedInToday={checkedInToday}
            onCheckInToday={markTodayActive}
            weeklyActivity={weeklyActivity}
            completedNoteIds={completedNoteIds}
            schedule={Array.isArray(schedule) ? schedule : []}
            testResults={testResults}
            userEmail={userEmail}
            isOwner={isOwner}
            isProMember={isProMember}
            previewAsFreeUser={previewAsFreeUser}
            onTogglePreviewAsFreeUser={() =>
              setPreviewAsFreeUser((prev) => !prev)
            }
            onOpenUpgradeModal={() => setShowUpgradeModal(true)}
          />
        )}
      </main>

      {showRecoveryModal && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="recovery-modal-title"
          className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4"
        >
          <form
            onSubmit={(e) => void handleCompletePasswordRecovery(e)}
            className="w-full max-w-md bg-white border border-slate-200 rounded-2xl shadow-xl p-6 space-y-4"
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2
                  id="recovery-modal-title"
                  className="text-lg font-bold text-slate-900"
                >
                  Set New Password
                </h2>
                <p className="text-xs text-slate-600 mt-0.5">
                  Choose a strong new password (at least 6 characters) to finish resetting your account.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowRecoveryModal(false)}
                aria-label="Close password reset modal"
                className="w-8 h-8 rounded-lg hover:bg-slate-100 flex items-center justify-center text-slate-500"
              >
                <X className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>

            <div className="space-y-3">
              <div className="space-y-1">
                <label
                  htmlFor="recovery-new-password"
                  className="block text-xs font-semibold text-slate-700"
                >
                  New Password
                </label>
                <input
                  id="recovery-new-password"
                  type="password"
                  required
                  minLength={6}
                  value={recoveryPassword}
                  onChange={(e) => setRecoveryPassword(e.target.value)}
                  placeholder="Minimum 6 characters"
                  className="w-full min-h-[44px] px-3.5 py-2 rounded-xl border border-slate-200 bg-slate-50 text-sm text-slate-900 focus:bg-white focus:border-blue-600 focus:outline-none"
                />
              </div>

              <div className="space-y-1">
                <label
                  htmlFor="recovery-confirm-password"
                  className="block text-xs font-semibold text-slate-700"
                >
                  Confirm New Password
                </label>
                <input
                  id="recovery-confirm-password"
                  type="password"
                  required
                  minLength={6}
                  value={recoveryConfirmPassword}
                  onChange={(e) => setRecoveryConfirmPassword(e.target.value)}
                  placeholder="Re-enter new password"
                  className="w-full min-h-[44px] px-3.5 py-2 rounded-xl border border-slate-200 bg-slate-50 text-sm text-slate-900 focus:bg-white focus:border-blue-600 focus:outline-none"
                />
              </div>
            </div>

            {recoveryError && (
              <p role="alert" className="text-xs font-medium text-red-700">
                {recoveryError}
              </p>
            )}

            <button
              type="submit"
              disabled={isUpdatingRecoveryPassword}
              className="w-full min-h-[46px] px-4 py-2.5 rounded-xl bg-blue-700 hover:bg-blue-800 disabled:opacity-60 text-white text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors"
            >
              {isUpdatingRecoveryPassword ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                  <span>Updating Password...</span>
                </>
              ) : (
                <span>Update Password & Sign In</span>
              )}
            </button>
          </form>
        </div>
      )}

      <ProUpgradeModal
        isOpen={showUpgradeModal}
        onClose={() => setShowUpgradeModal(false)}
        userEmail={userEmail}
        isGuest={!userSession}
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
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setActiveTab(item.id);
                  window.scrollTo({ top: 0, behavior: 'smooth' });
                }}
                aria-current={isActive ? 'page' : undefined}
                className={`min-h-[44px] min-w-0 px-1 flex flex-col items-center justify-center gap-1 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-blue-600 ${
                  isActive
                    ? 'text-blue-700'
                    : 'text-slate-500 hover:text-slate-900'
                }`}
              >
                <Icon
                  className={`w-5 h-5 ${isActive ? 'stroke-[2.25]' : 'stroke-[1.75]'}`}
                  aria-hidden="true"
                />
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
