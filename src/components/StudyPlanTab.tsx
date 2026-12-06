import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowUpRight,
  Calendar,
  CheckCircle2,
  Clock,
  Crown,
  Languages,
  Loader2,
  Lock,
  RefreshCw,
  SlidersHorizontal,
} from 'lucide-react';
import { EXAM_CONFIGS, diffDaysISO, getOfficialSubjectSpec } from '../data/exams';
import { ExamId, NoteLanguage, PriorityBadge, StudyDay, StudyTask } from '../types';
import { formatCacheTimestamp } from '../utils/cache';
import {
  hasTargetLanguageScript,
  PROD_CACHE_VERSION,
  translateSectionToLanguage,
} from '../utils/geminiService';

interface StudyPlanTabProps {
  selectedExam: ExamId;
  onSelectExam: (exam: ExamId) => void;
  todayISO: string;
  examDateISO: string;
  onChangeExamDate: (dateISO: string) => void;
  dailyHours: number;
  onChangeDailyHours: (hours: number) => void;
  schedule: StudyDay[];
  planTimestamp: number | null;
  isGenerating: boolean;
  hasPendingConfigChanges: boolean;
  language: NoteLanguage;
  onChangeLanguage: (lang: NoteLanguage) => void;
  accessToken?: string | null;
  onGeneratePlan: () => void;
  onToggleDayStatus: (dayNumber: number, nextStatus: StudyDay['status']) => void;
  onRebalanceMissedDays: () => {
    rebalancedTaskCount: number;
    missedDaysCleared: number;
  };
  onOpenNote: (task: StudyTask) => void;
  isProMember: boolean;
  hasFullAccess?: boolean;
  isHardLocked?: boolean;
  onOpenUpgradeModal: () => void;
}

function formatReadableDate(iso: string): string {
  const [y, m, d] = iso.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return dt.toLocaleDateString('en-IN', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    timeZone: 'UTC',
  });
}

function getPriorityBadgeClasses(badge: PriorityBadge): string {
  if (badge === 'High Weightage 🔥') {
    return 'bg-amber-50 border-amber-300 text-amber-900';
  }
  if (badge === 'Medium Weightage') {
    return 'bg-blue-50 border-blue-200 text-blue-800';
  }
  return 'bg-slate-100 border-slate-200 text-slate-700';
}

export const StudyPlanTab: React.FC<StudyPlanTabProps> = ({
  selectedExam,
  onSelectExam,
  todayISO,
  examDateISO,
  onChangeExamDate,
  dailyHours,
  onChangeDailyHours,
  schedule,
  planTimestamp,
  isGenerating,
  hasPendingConfigChanges,
  language,
  onChangeLanguage,
  accessToken,
  onGeneratePlan,
  onToggleDayStatus,
  onRebalanceMissedDays,
  onOpenNote,
  isProMember,
  hasFullAccess,
  isHardLocked = false,
  onOpenUpgradeModal,
}) => {
  const effectiveFullAccess = hasFullAccess ?? (isProMember && !isHardLocked);
  const [rebalanceBanner, setRebalanceBanner] = useState<string | null>(null);
  const [translatedTasksByKey, setTranslatedTasksByKey] = useState<
    Record<string, Array<{ topicTitle: string; focusDetail?: string }>>
  >({});
  const [isTranslatingPlan, setIsTranslatingPlan] = useState<boolean>(false);

  const safeSchedule = useMemo(
    () => (Array.isArray(schedule) ? schedule : []),
    [schedule]
  );

  useEffect(() => {
    setTranslatedTasksByKey({});
  }, [selectedExam, examDateISO, dailyHours, planTimestamp]);

  useEffect(() => {
    if ((language !== 'te_en' && language !== 'hi') || safeSchedule.length === 0) return;
    let cancelled = false;

    const visibleDays = safeSchedule.slice(0, effectiveFullAccess ? 12 : 0);
    const untranslated = visibleDays.filter((d) => {
      const tasks = Array.isArray(d?.tasks) ? d.tasks : [];
      const memKey = `${language}::${d.dayNumber}`;
      if (tasks.length === 0 || translatedTasksByKey[memKey]) return false;
      const sample = tasks.map((t) => `${t.topicTitle} ${t.focusDetail || ''}`).join(' ');
      return !hasTargetLanguageScript(sample, language);
    });

    if (untranslated.length === 0) return;

    setIsTranslatingPlan(true);
    const run = async () => {
      try {
        const dayBatches: Array<typeof untranslated> = [];
        for (let i = 0; i < untranslated.length; i += 3) {
          dayBatches.push(untranslated.slice(i, i + 3));
        }

        for (const batch of dayBatches) {
          if (cancelled) return;
          const chunkPayload = {
            days: batch.map((d) => ({
              dayNumber: d.dayNumber,
              tasks: (Array.isArray(d.tasks) ? d.tasks : []).map((t) => ({
                topicTitle: t.topicTitle,
                focusDetail: t.focusDetail || '',
              })),
            })),
          };
          const keySignature = `${selectedExam}_${examDateISO}_${dailyHours.toFixed(1)}_${batch.map((d) => d.dayNumber).join('_')}_${PROD_CACHE_VERSION}`;
          const translated = await translateSectionToLanguage<typeof chunkPayload>({
            cacheKey: `plan_${keySignature}`,
            sectionName: 'Adaptive Study Plan Tasks',
            payload: chunkPayload,
            targetLanguage: language,
            accessToken,
          });

          if (cancelled) return;
          const translatedDays = Array.isArray(translated?.days) ? translated.days : [];
          if (translatedDays.length > 0 && hasTargetLanguageScript(JSON.stringify(translatedDays), language)) {
            setTranslatedTasksByKey((prev) => {
              const next = { ...prev };
              translatedDays.forEach((td) => {
                if (td && typeof td.dayNumber === 'number' && Array.isArray(td.tasks)) {
                  next[`${language}::${td.dayNumber}`] = td.tasks;
                }
              });
              return next;
            });
          }
        }
      } catch (err) {
        console.error('[StudyPlanTab] Silent trilingual translation skip:', err);
      } finally {
        if (!cancelled) setIsTranslatingPlan(false);
      }
    };

    void run();
    return () => {
      cancelled = true;
    };
  }, [language, safeSchedule, isProMember, selectedExam, examDateISO, dailyHours, accessToken, translatedTasksByKey]);

  const examList = Object.values(EXAM_CONFIGS);
  const currentConfig = EXAM_CONFIGS[selectedExam];
  const daysRemaining = diffDaysISO(todayISO, examDateISO);

  const completedCount = safeSchedule.filter((d) => d?.status === 'completed').length;
  const missedCount = safeSchedule.filter((d) => d?.status === 'missed').length;
  const pendingCount = safeSchedule.filter((d) => d?.status === 'pending').length;

  // Compute actual allocated days & hours per official subject from current schedule
  const subjectAllocationStats = currentConfig.officialSubjects.map((spec) => {
    const daySet = new Set<number>();
    let totalTaskHours = 0;
    let blockCount = 0;

    safeSchedule.forEach((day) => {
      const tasks = Array.isArray(day?.tasks) ? day.tasks : [];
      tasks.forEach((task) => {
        if (task?.subject === spec.name && (task.hours ?? 0) > 0) {
          daySet.add(day.dayNumber);
          totalTaskHours += task.hours;
          blockCount += 1;
        }
      });
    });

    return {
      spec,
      daysAllocated: daySet.size,
      blockCount,
      hoursAllocated: Number(totalTaskHours.toFixed(1)),
    };
  });

  const handleRebalance = () => {
    const result = onRebalanceMissedDays();
    if (result.missedDaysCleared > 0) {
      setRebalanceBanner(
        `Re-balanced ${result.missedDaysCleared} missed day${
          result.missedDaysCleared > 1 ? 's' : ''
        } (${result.rebalancedTaskCount} study modules shifted into upcoming slots).`
      );
    } else {
      setRebalanceBanner('No missed days pending — your schedule is already balanced.');
    }
  };

  return (
    <div className="space-y-6">
      {/* Top Planner Configuration */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-7 bg-white border border-slate-200 rounded-2xl p-4 sm:p-6 space-y-5">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-slate-900">
                Adaptive Study Plan
              </h1>
              <p className="text-xs sm:text-sm text-slate-600 mt-1">
                Weightage-driven schedule{planTimestamp ? ` · ${formatCacheTimestamp(planTimestamp)}` : ''}
              </p>
            </div>
            <div className="flex items-center gap-3 shrink-0">
              <div
                role="group"
                aria-label="Study plan language mode"
                className="inline-flex items-center p-1 rounded-xl bg-slate-100 border border-slate-200"
              >
                <button
                  type="button"
                  onClick={() => onChangeLanguage('en')}
                  className={`min-h-[32px] px-2.5 py-1 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
                    language === 'en'
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  EN
                </button>
                <button
                  type="button"
                  onClick={() => onChangeLanguage('te_en')}
                  className={`min-h-[32px] px-2.5 py-1 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap inline-flex items-center gap-1 ${
                    language === 'te_en'
                      ? 'bg-indigo-700 text-white shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <Languages className="w-3 h-3" aria-hidden="true" />
                  <span>తెలుగు</span>
                </button>
                <button
                  type="button"
                  onClick={() => onChangeLanguage('hi')}
                  className={`min-h-[32px] px-2.5 py-1 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
                    language === 'hi'
                      ? 'bg-amber-600 text-white shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  हिंदी
                </button>
              </div>
              <div className="text-right">
                <div className="text-2xl font-bold text-blue-700 tabular-nums leading-none">
                  {daysRemaining}
                </div>
                <div className="text-xs text-slate-500 mt-1">Days to Exam</div>
              </div>
            </div>
          </div>

          {/* 7-Exam Official Selector */}
          <div className="space-y-2">
            <label className="block text-xs font-semibold text-slate-700">
              Target Examination (Official Notification Syllabus)
            </label>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
              {examList.map((exam) => {
                const active = exam.id === selectedExam;
                return (
                  <button
                    key={exam.id}
                    type="button"
                    onClick={() => {
                      onSelectExam(exam.id);
                      setRebalanceBanner(null);
                    }}
                    className={`min-h-[44px] px-3 py-2.5 rounded-xl text-left transition-colors border focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 ${
                      active
                        ? 'bg-blue-700 border-blue-700 text-white'
                        : 'bg-slate-50 border-slate-200 text-slate-800 hover:bg-slate-100'
                    }`}
                  >
                    <div className="text-sm font-semibold whitespace-nowrap truncate">
                      {exam.label}
                    </div>
                    <div
                      className={`text-[11px] truncate mt-0.5 ${
                        active ? 'text-blue-100' : 'text-slate-500'
                      }`}
                    >
                      {exam.negativeRatioLabel} marks
                    </div>
                  </button>
                );
              })}
            </div>
            <p className="text-xs text-slate-600 leading-relaxed">
              <span className="font-semibold text-slate-800">
                {currentConfig.fullName}:
              </span>{' '}
              {currentConfig.strictSyllabusNote}
            </p>
          </div>

          {/* Date & Hours Controls */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-1">
            <div className="space-y-1.5">
              <label
                htmlFor="exam-date-input"
                className="flex items-center gap-1.5 text-xs font-semibold text-slate-700"
              >
                <Calendar className="w-3.5 h-3.5 text-slate-500" aria-hidden="true" />
                <span>Target Exam Date</span>
              </label>
              <input
                id="exam-date-input"
                type="date"
                value={examDateISO}
                min={todayISO}
                onChange={(e) => {
                  if (e.target.value) {
                    onChangeExamDate(e.target.value);
                    setRebalanceBanner(null);
                  }
                }}
                className="w-full min-h-[44px] px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 text-sm font-medium text-slate-900 tabular-nums focus:bg-white focus:border-blue-600 focus:outline-none"
              />
            </div>

            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-xs font-semibold text-slate-700">
                <label htmlFor="daily-hours-range" className="flex items-center gap-1.5">
                  <SlidersHorizontal className="w-3.5 h-3.5 text-slate-500" aria-hidden="true" />
                  <span>Daily Study Hours</span>
                </label>
                <span className="font-mono text-blue-700 tabular-nums">
                  {dailyHours.toFixed(1)} hrs / day
                </span>
              </div>
              <div className="flex items-center gap-3 min-h-[44px] px-3 rounded-xl border border-slate-200 bg-slate-50">
                <input
                  id="daily-hours-range"
                  type="range"
                  min={2}
                  max={10}
                  step={0.5}
                  value={dailyHours}
                  onChange={(e) => {
                    onChangeDailyHours(parseFloat(e.target.value));
                    setRebalanceBanner(null);
                  }}
                  className="w-full accent-blue-700 cursor-pointer"
                />
              </div>
            </div>
          </div>

          <div className="pt-1 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <button
              type="button"
              disabled={isGenerating}
              onClick={() => {
                if (isHardLocked) {
                  onOpenUpgradeModal();
                  return;
                }
                setRebalanceBanner(null);
                onGeneratePlan();
              }}
              className="min-h-[48px] px-5 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 disabled:opacity-60 text-white text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors whitespace-nowrap"
            >
              {isGenerating ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                  <span>Generating {currentConfig.label} Plan...</span>
                </>
              ) : isHardLocked ? (
                <>
                  <Lock className="w-4 h-4 text-amber-400" aria-hidden="true" />
                  <span>Unlock Plan Generator · Pro</span>
                </>
              ) : (
                <>
                  <RefreshCw className="w-4 h-4" aria-hidden="true" />
                  <span>
                    {hasPendingConfigChanges
                      ? 'Apply & Generate Plan'
                      : 'Refresh Schedule'}
                  </span>
                </>
              )}
            </button>

            {hasPendingConfigChanges && !isGenerating && (
              <span className="text-xs font-medium text-blue-700">
                Parameters updated — tap Apply & Generate Plan.
              </span>
            )}
          </div>
        </div>

        {/* Schedule Health & Re-balance Control Card */}
        <div className="lg:col-span-5 bg-white border border-slate-200 rounded-2xl p-4 sm:p-6 flex flex-col justify-between gap-4">
          <div className="space-y-3">
            <h2 className="text-base font-semibold text-slate-900">
              Schedule Status & Recovery
            </h2>
            <p className="text-sm text-slate-600 leading-relaxed">
              Mark any day as Done or Missed. If you fall behind, use Re-balance Missed Days to distribute missed modules smoothly across upcoming days.
            </p>

            <div className="grid grid-cols-3 gap-3 pt-1">
              <div className="p-3 rounded-xl bg-emerald-50/70 border border-emerald-200">
                <div className="text-lg font-bold text-emerald-800 tabular-nums">
                  {completedCount}
                </div>
                <div className="text-xs font-medium text-emerald-700">Done</div>
              </div>
              <div className="p-3 rounded-xl bg-red-50/70 border border-red-200">
                <div className="text-lg font-bold text-red-700 tabular-nums">
                  {missedCount}
                </div>
                <div className="text-xs font-medium text-red-700">Missed</div>
              </div>
              <div className="p-3 rounded-xl bg-slate-50 border border-slate-200">
                <div className="text-lg font-bold text-slate-800 tabular-nums">
                  {pendingCount}
                </div>
                <div className="text-xs font-medium text-slate-600">Upcoming</div>
              </div>
            </div>
          </div>

          <div className="space-y-2.5">
            <button
              type="button"
              onClick={handleRebalance}
              disabled={isGenerating || missedCount === 0 || pendingCount === 0}
              className={`w-full min-h-[48px] px-4 py-2.5 rounded-xl text-sm font-semibold flex items-center justify-center gap-2 transition-colors whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 ${
                !isGenerating && missedCount > 0 && pendingCount > 0
                  ? 'bg-blue-700 text-white hover:bg-blue-800 active:scale-[0.99]'
                  : 'bg-slate-100 text-slate-400 cursor-not-allowed'
              }`}
            >
              <RefreshCw className="w-4 h-4" aria-hidden="true" />
              <span>
                Re-balance Missed Days{missedCount > 0 ? ` (${missedCount})` : ''}
              </span>
            </button>
            {missedCount === 0 && (
              <p className="text-xs text-slate-500 text-center">
                Mark any day as "Missed" below to redistribute its tasks.
              </p>
            )}
          </div>
        </div>
      </section>

      {rebalanceBanner && (
        <div
          role="status"
          className="flex items-start justify-between gap-3 p-4 rounded-2xl bg-blue-50 border border-blue-200 text-sm text-blue-900"
        >
          <div className="flex items-start gap-2.5">
            <CheckCircle2 className="w-4 h-4 text-blue-700 shrink-0 mt-0.5" aria-hidden="true" />
            <span>{rebalanceBanner}</span>
          </div>
          <button
            type="button"
            onClick={() => setRebalanceBanner(null)}
            className="text-xs font-semibold text-blue-700 hover:underline whitespace-nowrap shrink-0"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Official Exam Syllabus Weightage & Day Allocation Breakdown */}
      <section className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h2 className="text-base sm:text-lg font-bold text-slate-900">
              Official {currentConfig.label} Syllabus Weightage & Day Allocation
            </h2>
            <p className="text-xs text-slate-600 mt-0.5">
              Study days and hours scale directly with official marks & 5-year PYQ trends (zero out-of-syllabus topics).
            </p>
          </div>
          <span className="text-xs font-mono font-semibold text-blue-700 bg-blue-50 border border-blue-200 px-2.5 py-1 rounded-lg whitespace-nowrap self-start sm:self-auto">
            100% Official Pattern
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
          {subjectAllocationStats.map(({ spec, daysAllocated, hoursAllocated }) => (
            <div
              key={spec.id}
              className="p-3.5 rounded-xl bg-slate-50/80 border border-slate-200 flex flex-col justify-between gap-2.5"
            >
              <div className="space-y-1.5">
                <div className="flex items-start justify-between gap-2">
                  <div className="text-xs sm:text-sm font-bold text-slate-900 leading-snug">
                    {spec.name} — {spec.weightagePercent}% Weightage
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-1.5">
                  <span
                    className={`inline-flex items-center px-2 py-0.5 rounded-md border text-[11px] font-semibold whitespace-nowrap ${getPriorityBadgeClasses(
                      spec.priorityBadge
                    )}`}
                  >
                    {spec.priorityBadge}
                  </span>
                  <span className="text-[11px] text-slate-500">
                    {spec.marksNote}
                  </span>
                </div>
              </div>

              <div className="space-y-1">
                <div className="h-1.5 rounded-full bg-slate-200 overflow-hidden">
                  <div
                    className={`h-full rounded-full ${
                      spec.priorityTier === 'high'
                        ? 'bg-blue-700'
                        : spec.priorityTier === 'medium'
                        ? 'bg-blue-500'
                        : 'bg-slate-400'
                    }`}
                    style={{ width: `${Math.min(100, spec.weightagePercent * 2.2)}%` }}
                  />
                </div>
                <div className="flex items-center justify-between text-[11px] font-mono text-slate-600 tabular-nums">
                  <span>{daysAllocated} study days</span>
                  <span>{hoursAllocated.toFixed(1)}h allocated</span>
                </div>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Day-wise Study Schedule */}
      <section className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-lg font-bold text-slate-900">
            Day-wise Study Schedule
          </h2>
          <div className="text-xs text-slate-500 tabular-nums">
            {isGenerating
              ? `Building ${currentConfig.label} weighted syllabus...`
              : isTranslatingPlan && language === 'te_en'
              ? 'Translating plan to తెలుగు...'
              : isTranslatingPlan && language === 'hi'
              ? 'Translating plan to हिंदी...'
              : `${safeSchedule.length} planned days · ${dailyHours.toFixed(1)} hrs target/day`}
          </div>
        </div>

        {isHardLocked && (
          <div className="p-4 rounded-2xl bg-slate-900 text-white flex flex-col sm:flex-row sm:items-center justify-between gap-3 border border-amber-500/40">
            <div className="flex items-start gap-3">
              <div className="w-9 h-9 rounded-xl bg-amber-500/20 border border-amber-400/40 flex items-center justify-center shrink-0">
                <Lock className="w-4 h-4 text-amber-400" aria-hidden="true" />
              </div>
              <div>
                <div className="text-sm font-bold flex items-center gap-2">
                  <span>Study Plan Locked · Your 7-Day Free Trial Has Ended</span>
                </div>
                <p className="text-xs text-slate-300 mt-0.5">
                  Upgrade to Sankalp Prep Pro (₹99/month or ₹999/year · Save ₹189 · 2 Months Free) to restore Day 1+ adaptive schedules and missed-day recovery. NCERT Books remain free forever in Learn.
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={onOpenUpgradeModal}
              className="min-h-[42px] px-4 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs sm:text-sm font-bold whitespace-nowrap shrink-0 transition-colors"
            >
              Unlock Pro Pass
            </button>
          </div>
        )}

        {isGenerating && safeSchedule.length === 0 ? (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {[1, 2, 3, 4].map((skeleton) => (
              <div
                key={skeleton}
                className="bg-white border border-slate-200 rounded-2xl p-4 space-y-3 animate-pulse"
              >
                <div className="h-4 w-40 bg-slate-200 rounded" />
                <div className="h-12 bg-slate-100 rounded-xl" />
                <div className="h-12 bg-slate-100 rounded-xl" />
                <div className="h-10 bg-slate-100 rounded-xl" />
              </div>
            ))}
          </div>
        ) : (
          <div
            className={`grid grid-cols-1 md:grid-cols-2 gap-4 transition-opacity ${
              isGenerating ? 'opacity-60 pointer-events-none' : 'opacity-100'
            }`}
          >
            {safeSchedule.map((day) => {
              const dayTasks = Array.isArray(day?.tasks) ? day.tasks : [];
              const translatedDayTasks =
                language === 'te_en' || language === 'hi'
                  ? translatedTasksByKey[`${language}::${day.dayNumber}`]
                  : undefined;
              const isCompleted = day.status === 'completed';
              const isMissed = day.status === 'missed';
              const isDayLocked = isHardLocked || !effectiveFullAccess;

              if (isDayLocked) {
                const firstTask = dayTasks[0];
                return (
                  <article
                    key={day.dayNumber}
                    className="bg-white border border-slate-200 rounded-2xl p-4 flex flex-col justify-between gap-3 relative overflow-hidden"
                  >
                    <div className="flex items-center justify-between gap-3">
                      <div className="flex items-center gap-2 text-xs text-slate-500 tabular-nums">
                        <span className="font-semibold text-slate-900">
                          Day {String(day.dayNumber).padStart(2, '0')}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span>{formatReadableDate(day.dateISO)}</span>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono">{day.totalHours.toFixed(1)}h</span>
                      </div>
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-amber-50 border border-amber-200 text-[11px] font-bold text-amber-900">
                        <Lock className="w-3 h-3" aria-hidden="true" />
                        <span>Pro Locked</span>
                      </span>
                    </div>

                    <div className="p-3.5 rounded-xl bg-slate-50 border border-dashed border-slate-300 space-y-2">
                      {firstTask && (
                        <div className="text-xs text-slate-400 blur-[2px] select-none pointer-events-none">
                          {firstTask.subject} · {firstTask.topicTitle}
                        </div>
                      )}
                      <div className="flex items-center gap-2 text-xs font-semibold text-slate-800">
                        <Lock className="w-4 h-4 text-amber-600 shrink-0" aria-hidden="true" />
                        <span>
                          Day {day.dayNumber} schedule is part of Sankalp Prep Pro.
                        </span>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={onOpenUpgradeModal}
                      className="w-full min-h-[44px] px-4 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors"
                    >
                      <Crown className="w-3.5 h-3.5 text-amber-400" aria-hidden="true" />
                      <span>Unlock Day {day.dayNumber}+ · Pro Pass</span>
                    </button>
                  </article>
                );
              }

              return (
                <article
                  key={day.dayNumber}
                  className={`bg-white border rounded-2xl p-4 flex flex-col justify-between gap-3 transition-colors ${
                    isMissed
                      ? 'border-red-200 bg-red-50/20'
                      : isCompleted
                      ? 'border-emerald-200 bg-emerald-50/15'
                      : 'border-slate-200'
                  }`}
                >
                  {/* Card Header */}
                  <div className="flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 text-xs text-slate-500 tabular-nums">
                        <span className="font-semibold text-slate-900">
                          Day {String(day.dayNumber).padStart(2, '0')}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span>{formatReadableDate(day.dateISO)}</span>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono">{day.totalHours.toFixed(1)}h</span>
                      </div>
                      {day.isRebalanced && (
                        <div className="text-[11px] font-medium text-blue-700 mt-0.5">
                          Adjusted by Re-balance
                        </div>
                      )}
                    </div>

                    {/* Dual-coded status indicator */}
                    <div className="flex items-center gap-1.5 shrink-0 text-xs font-semibold">
                      {isCompleted && (
                        <span className="inline-flex items-center gap-1 text-emerald-700">
                          <CheckCircle2 className="w-4 h-4" aria-hidden="true" />
                          <span>Done</span>
                        </span>
                      )}
                      {isMissed && (
                        <span className="inline-flex items-center gap-1 text-red-700">
                          <AlertTriangle className="w-4 h-4" aria-hidden="true" />
                          <span>Missed</span>
                        </span>
                      )}
                      {!isCompleted && !isMissed && (
                        <span className="inline-flex items-center gap-1 text-slate-600">
                          <Clock className="w-4 h-4" aria-hidden="true" />
                          <span>Planned</span>
                        </span>
                      )}
                    </div>
                  </div>

                  {/* Tasks */}
                  <ul className="divide-y divide-slate-100">
                    {dayTasks.map((task, tIdx) => {
                      const matchedSpec = getOfficialSubjectSpec(
                        selectedExam,
                        task.subject
                      );
                      const weightPct =
                        task.weightagePercent ?? matchedSpec?.weightagePercent;
                      const badge =
                        task.priorityBadge ?? matchedSpec?.priorityBadge;
                      const teTask = translatedDayTasks?.[tIdx];
                      const displayTitle = teTask?.topicTitle || task.topicTitle;
                      const displayFocus = teTask?.focusDetail || task.focusDetail;

                      return (
                        <li
                          key={task.id}
                          className="py-2.5 first:pt-1 last:pb-1 flex items-start justify-between gap-3"
                        >
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span className="text-xs font-semibold text-slate-700">
                                {task.subject}
                                {weightPct ? ` — ${weightPct}% Weightage` : ''}
                              </span>
                              {badge && (
                                <span
                                  className={`inline-flex items-center px-1.5 py-0.5 rounded border text-[10px] font-semibold whitespace-nowrap ${getPriorityBadgeClasses(
                                    badge
                                  )}`}
                                >
                                  {badge}
                                </span>
                              )}
                            </div>
                            <div className="text-sm font-semibold text-slate-900 leading-snug mt-1">
                              {displayTitle}
                            </div>
                            {displayFocus && (
                              <p className="text-xs text-slate-600 mt-0.5 leading-relaxed">
                                {displayFocus}
                              </p>
                            )}
                          </div>
                          <div className="flex items-center gap-2 shrink-0">
                            <span className="text-xs font-mono text-slate-500 tabular-nums">
                              {task.hours > 0 ? `${task.hours.toFixed(1)}h` : 'Shifted'}
                            </span>
                            <button
                              type="button"
                              onClick={() => onOpenNote(task)}
                              className="min-h-[36px] px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-blue-50 text-xs font-semibold text-blue-700 inline-flex items-center gap-1 whitespace-nowrap transition-colors"
                            >
                              <span>Notes</span>
                              <ArrowUpRight className="w-3.5 h-3.5" aria-hidden="true" />
                            </button>
                          </div>
                        </li>
                      );
                    })}
                  </ul>

                  {/* Interactive Status Actions */}
                  <div className="flex items-center gap-2 pt-2 border-t border-slate-100">
                    <button
                      type="button"
                      onClick={() =>
                        onToggleDayStatus(
                          day.dayNumber,
                          isCompleted ? 'pending' : 'completed'
                        )
                      }
                      className={`flex-1 min-h-[44px] px-3 py-2 rounded-xl text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap ${
                        isCompleted
                          ? 'bg-emerald-700 text-white hover:bg-emerald-800'
                          : 'bg-slate-100 text-slate-700 hover:bg-emerald-50 hover:text-emerald-800'
                      }`}
                    >
                      <CheckCircle2 className="w-4 h-4" aria-hidden="true" />
                      <span>{isCompleted ? 'Completed' : 'Mark Done'}</span>
                    </button>

                    <button
                      type="button"
                      onClick={() =>
                        onToggleDayStatus(
                          day.dayNumber,
                          isMissed ? 'pending' : 'missed'
                        )
                      }
                      className={`flex-1 min-h-[44px] px-3 py-2 rounded-xl text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap ${
                        isMissed
                          ? 'bg-red-600 text-white hover:bg-red-700'
                          : 'bg-slate-100 text-slate-700 hover:bg-red-50 hover:text-red-700'
                      }`}
                    >
                      <AlertTriangle className="w-4 h-4" aria-hidden="true" />
                      <span>{isMissed ? 'Marked Missed' : 'Mark Missed'}</span>
                    </button>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
};
