import React, { useEffect, useMemo } from 'react';
import {
  BarChart3,
  BookOpenText,
  CalendarDays,
  ChevronRight,
  ClipboardCheck,
  Crown,
  Flame,
  Headphones,
  Loader2,
  Newspaper,
  Pause,
  Play,
  Square,
} from 'lucide-react';
import { FALLBACK_CA_BY_SUBJECT } from '../data/currentAffairsFallback';
import { EXAM_CONFIGS, diffDaysISO } from '../data/exams';
import {
  CurrentAffairsItem,
  ExamId,
  NoteLanguage,
  TabId,
} from '../types';
import { NarrationSegment, useAudioNarrator } from '../utils/audioEngine';
import { getCached } from '../utils/cache';
import {
  DAILY_CA_CACHE_VERSION,
  PROD_CACHE_VERSION,
} from '../utils/geminiService';

interface DashboardHomeProps {
  selectedExam: ExamId;
  todayISO: string;
  examDateISO: string;
  streakDays: number;
  userEmail?: string | null;
  isProMember: boolean;
  language: NoteLanguage;
  onChangeLanguage: (lang: NoteLanguage) => void;
  onNavigateTab: (tab: TabId) => void;
  onOpenUpgradeModal: () => void;
}

function getGreeting(): string {
  const hr = new Date().getHours();
  if (hr < 12) return 'Good morning';
  if (hr < 17) return 'Good afternoon';
  return 'Good evening';
}

function getDisplayName(email?: string | null): string {
  if (!email) return 'Aspirant';
  const local = email.split('@')[0] || 'Aspirant';
  const cleaned = local.replace(/[._0-9]+/g, ' ').trim();
  if (!cleaned) return 'Aspirant';
  return cleaned
    .split(/\s+/)
    .slice(0, 2)
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join(' ');
}

export const DashboardHome: React.FC<DashboardHomeProps> = ({
  selectedExam,
  todayISO,
  examDateISO,
  streakDays,
  userEmail,
  isProMember,
  language,
  onChangeLanguage,
  onNavigateTab,
  onOpenUpgradeModal,
}) => {
  const examConfig = EXAM_CONFIGS[selectedExam];
  const daysRemaining = diffDaysISO(todayISO, examDateISO);
  const greeting = getGreeting();
  const displayName = getDisplayName(userEmail);

  const {
    audioStatus,
    currentSegmentIndex,
    speechSupported,
    togglePlayPause,
    stop,
  } = useAudioNarrator(language);

  useEffect(() => {
    stop();
  }, [selectedExam, language, stop]);

  const dailyNewsSegments: NarrationSegment[] = useMemo(() => {
    const todayLocal = new Date();
    const localISO = `${todayLocal.getFullYear()}-${String(
      todayLocal.getMonth() + 1
    ).padStart(2, '0')}-${String(todayLocal.getDate()).padStart(2, '0')}`;

    const cachedPolity =
      getCached<{ items: CurrentAffairsItem[] }>(
        `ca_${localISO}_Polity_${selectedExam}_${DAILY_CA_CACHE_VERSION}`
      ) ||
      getCached<{ items: CurrentAffairsItem[] }>(
        `ca_${localISO}_Polity_${selectedExam}_${PROD_CACHE_VERSION}`
      ) ||
      getCached<{ items: CurrentAffairsItem[] }>(
        `ca_${localISO}_Polity_${selectedExam}`
      );
    const items =
      cachedPolity?.data?.items && cachedPolity.data.items.length > 0
        ? cachedPolity.data.items
        : FALLBACK_CA_BY_SUBJECT['Polity & Governance'].items;

    return items.slice(0, 5).map((item, idx) => {
      const events = language === 'te_en' ? item.coreEventTeEn : item.coreEventEn;
      const takeaway =
        language === 'te_en' ? item.examTakeawayTeEn : item.examTakeawayEn;
      return {
        label: item.headline,
        text: `News ${idx + 1}: ${item.headline}. ${events.join(' ')} ${takeaway}`,
      };
    });
  }, [language, selectedExam]);

  const activeHeadline =
    audioStatus === 'idle'
      ? "Listen to Today's News"
      : dailyNewsSegments[currentSegmentIndex]?.label || "Today's Exam Brief";

  const cards: Array<{
    id: string;
    title: string;
    icon: typeof CalendarDays;
    tone: 'indigo' | 'gold';
    onClick: () => void;
  }> = [
    {
      id: 'plan',
      title: 'Study Plan',
      icon: CalendarDays,
      tone: 'indigo',
      onClick: () => onNavigateTab('plan'),
    },
    {
      id: 'learn',
      title: 'Study Hub',
      icon: BookOpenText,
      tone: 'gold',
      onClick: () => onNavigateTab('learn'),
    },
    {
      id: 'ca',
      title: 'Daily News',
      icon: Newspaper,
      tone: 'indigo',
      onClick: () => onNavigateTab('ca'),
    },
    {
      id: 'tests',
      title: 'Mock Tests',
      icon: ClipboardCheck,
      tone: 'gold',
      onClick: () => onNavigateTab('tests'),
    },
    {
      id: 'progress',
      title: 'My Progress',
      icon: BarChart3,
      tone: 'indigo',
      onClick: () => onNavigateTab('progress'),
    },
    {
      id: 'pro',
      title: isProMember ? 'Pro Active' : 'Pro Pass',
      icon: Crown,
      tone: 'gold',
      onClick: () => {
        if (isProMember) {
          onNavigateTab('progress');
        } else {
          onOpenUpgradeModal();
        }
      },
    },
  ];

  return (
    <div className="space-y-6 sm:space-y-8 py-1">
      {/* Compact Top Status Header */}
      <section className="space-y-4">
        <div className="flex items-center justify-between gap-3">
          <div className="min-w-0">
            <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-slate-900 truncate">
              {greeting}, {displayName}
            </h1>
            <div className="text-xs sm:text-sm font-medium text-slate-500 mt-0.5 tabular-nums">
              {examConfig.label} · {daysRemaining}d to Exam
            </div>
          </div>

          <button
            type="button"
            onClick={() => onNavigateTab('progress')}
            className="min-h-[40px] px-3 py-1.5 rounded-xl bg-white border border-slate-200 hover:border-amber-300 inline-flex items-center gap-1.5 text-xs font-bold text-slate-800 whitespace-nowrap shrink-0 tabular-nums transition-colors"
          >
            <Flame className="w-4 h-4 text-amber-600" aria-hidden="true" />
            <span>{streakDays}d Streak</span>
          </button>
        </div>

        {/* Sleek 1-Line Mini Audio Bar */}
        <div className="bg-slate-900 text-white rounded-2xl px-3.5 py-2.5 flex items-center justify-between gap-3">
          <button
            type="button"
            disabled={!speechSupported || dailyNewsSegments.length === 0}
            onClick={() => togglePlayPause(dailyNewsSegments)}
            className="flex items-center gap-2.5 min-w-0 flex-1 text-left min-h-[36px] disabled:opacity-50"
          >
            <span className="w-8 h-8 rounded-xl bg-indigo-600 flex items-center justify-center shrink-0">
              {audioStatus === 'loading' ? (
                <Loader2 className="w-4 h-4 animate-spin text-white" aria-hidden="true" />
              ) : audioStatus === 'playing' ? (
                <Pause className="w-4 h-4 text-white" aria-hidden="true" />
              ) : audioStatus === 'paused' ? (
                <Play className="w-4 h-4 text-white" aria-hidden="true" />
              ) : (
                <Headphones className="w-4 h-4 text-amber-300" aria-hidden="true" />
              )}
            </span>
            <span className="text-xs sm:text-sm font-semibold text-white truncate">
              {activeHeadline}
            </span>
          </button>

          <div className="flex items-center gap-1.5 shrink-0">
            {audioStatus !== 'idle' && (
              <button
                type="button"
                onClick={stop}
                aria-label="Stop news audio"
                className="w-8 h-8 rounded-lg bg-slate-800 hover:bg-slate-700 flex items-center justify-center text-slate-200"
              >
                <Square className="w-3 h-3 fill-current" aria-hidden="true" />
              </button>
            )}
            <div
              role="group"
              aria-label="Audio language"
              className="inline-flex items-center p-0.5 rounded-lg bg-slate-800 border border-slate-700"
            >
              <button
                type="button"
                onClick={() => onChangeLanguage('en')}
                className={`px-2 py-1 rounded-md text-[11px] font-bold transition-colors ${
                  language === 'en'
                    ? 'bg-white text-slate-900'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                EN
              </button>
              <button
                type="button"
                onClick={() => onChangeLanguage('te_en')}
                className={`px-2 py-1 rounded-md text-[11px] font-bold transition-colors ${
                  language === 'te_en'
                    ? 'bg-amber-400 text-slate-950'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                తెలుగు
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* Spacious 2-Column Conceptual Card Grid (Icon + 2–3 Word Title + Chevron ONLY) */}
      <section aria-label="Study workspace sections">
        <div className="grid grid-cols-2 lg:grid-cols-3 gap-3.5 sm:gap-5">
          {cards.map((card) => {
            const Icon = card.icon;
            const isGold = card.tone === 'gold';
            return (
              <button
                key={card.id}
                type="button"
                onClick={card.onClick}
                className="group bg-white border border-slate-200 hover:border-indigo-300 rounded-2xl p-5 sm:p-6 min-h-[124px] sm:min-h-[140px] flex flex-col justify-between text-left transition-all hover:shadow-sm active:scale-[0.99] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600"
              >
                <div className="flex items-start justify-between gap-2 w-full">
                  <div
                    className={`w-11 h-11 rounded-xl border flex items-center justify-center shrink-0 ${
                      isGold
                        ? 'bg-amber-50 border-amber-200 text-amber-700'
                        : 'bg-indigo-50 border-indigo-200 text-indigo-700'
                    }`}
                  >
                    <Icon className="w-5 h-5" aria-hidden="true" />
                  </div>
                  <ChevronRight
                    className="w-4 h-4 text-slate-300 group-hover:text-indigo-600 group-hover:translate-x-0.5 transition-all shrink-0 mt-1"
                    aria-hidden="true"
                  />
                </div>

                <div className="text-sm sm:text-base font-bold text-slate-900 tracking-tight pt-3">
                  {card.title}
                </div>
              </button>
            );
          })}
        </div>
      </section>
    </div>
  );
};
