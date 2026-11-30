import React from 'react';
import {
  Award,
  CalendarCheck2,
  CheckCircle2,
  Flame,
  TrendingUp,
} from 'lucide-react';
import { EXAM_CONFIGS } from '../data/exams';
import {
  getOfficialSubjectForTopic,
  isTopicAllowedForExam,
  STUDY_NOTE_TOPICS,
} from '../data/notes';
import { DailyActivity, ExamId, StudyDay, TestAttemptResult } from '../types';
import { CircularProgressRing } from './CircularProgressRing';

interface ProgressTabProps {
  selectedExam: ExamId;
  todayISO?: string;
  streakDays: number;
  bestStreak: number;
  checkedInToday: boolean;
  onCheckInToday: () => void;
  weeklyActivity: DailyActivity[];
  completedNoteIds: string[];
  schedule: StudyDay[];
  testResults: TestAttemptResult[];
}

export const ProgressTab: React.FC<ProgressTabProps> = ({
  selectedExam,
  todayISO,
  streakDays,
  bestStreak,
  checkedInToday,
  onCheckInToday,
  weeklyActivity,
  completedNoteIds,
  schedule,
  testResults,
}) => {
  const examConfig = EXAM_CONFIGS[selectedExam];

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
                Personal best: {bestStreak} {bestStreak === 1 ? 'Day' : 'Days'} · {examConfig.label}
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
              {weeklyActivity.map((day) => {
                const isToday = Boolean(todayISO && day.dateISO === todayISO);
                return (
                  <div
                    key={day.dateISO}
                    className={`py-2 px-1 rounded-xl border text-center flex flex-col items-center justify-center gap-1 ${
                      day.active
                        ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                        : isToday
                        ? 'bg-blue-50/40 border-blue-300 text-slate-700'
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
                );
              })}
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
    </div>
  );
};
