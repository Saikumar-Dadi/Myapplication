import React, { useEffect, useMemo } from 'react';
import {
  ArrowRight,
  Award,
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
import { EXAM_CONFIGS, diffDaysISO } from '../data/exams';
import { getDefaultBlueprintForExam } from '../data/mockBlueprints';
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
import { AudioWaveform } from './AudioWaveform';

interface DashboardHomeProps {
  selectedExam: ExamId;
  todayISO: string;
  examDateISO: string;
  streakDays: number;
  username?: string | null;
  isProMember: boolean;
  language: NoteLanguage;
  onChangeLanguage: (lang: NoteLanguage) => void;
  onNavigateTab: (tab: TabId) => void;
  onOpenUpgradeModal: () => void;
}

function getGreeting(lang: NoteLanguage): string {
  const hr = new Date().getHours();
  if (lang === 'te_en') {
    if (hr < 12) return 'శుభోదయం';
    if (hr < 17) return 'శుభ మధ్యాహ్నం';
    return 'శుభ సాయంత్రం';
  }
  if (lang === 'hi') {
    if (hr < 12) return 'सुप्रभात';
    if (hr < 17) return 'शुभ दोपहर';
    return 'शुभ संध्या';
  }
  if (hr < 12) return 'Good morning';
  if (hr < 17) return 'Good afternoon';
  return 'Good evening';
}

function getDisplayName(username?: string | null): string {
  const cleaned = typeof username === 'string' ? username.trim() : '';
  if (!cleaned || cleaned.includes('@')) return 'Aspirant';
  return cleaned;
}

export const DashboardHome: React.FC<DashboardHomeProps> = ({
  selectedExam,
  todayISO,
  examDateISO,
  streakDays,
  username,
  isProMember,
  language,
  onChangeLanguage,
  onNavigateTab,
  onOpenUpgradeModal,
}) => {
  const examConfig = EXAM_CONFIGS[selectedExam];
  const defaultBlueprint = getDefaultBlueprintForExam(selectedExam);
  const daysRemaining = diffDaysISO(todayISO, examDateISO);
  const greeting = getGreeting(language);
  const displayName = getDisplayName(username);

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

    const cachedDaily =
      getCached<{ items: CurrentAffairsItem[] }>(
        `ca_daily_${localISO}_${selectedExam}_${language}_${DAILY_CA_CACHE_VERSION}`
      ) ||
      getCached<{ items: CurrentAffairsItem[] }>(
        `ca_daily_${localISO}_${selectedExam}_en_${DAILY_CA_CACHE_VERSION}`
      ) ||
      getCached<{ items: CurrentAffairsItem[] }>(
        `ca_daily_${localISO}_Polity_${selectedExam}_${DAILY_CA_CACHE_VERSION}`
      ) ||
      getCached<{ items: CurrentAffairsItem[] }>(
        `ca_${localISO}_Polity_${selectedExam}_${PROD_CACHE_VERSION}`
      );
    const items =
      cachedDaily?.data?.items && cachedDaily.data.items.length > 0
        ? cachedDaily.data.items
        : [];

    return items.slice(0, 5).map((item, idx) => {
      const events =
        language === 'te_en'
          ? item.coreEventTeEn
          : language === 'hi' && Array.isArray(item.coreEventHi) && item.coreEventHi.length > 0
          ? item.coreEventHi
          : item.coreEventEn;
      const takeaway =
        language === 'te_en'
          ? item.examTakeawayTeEn
          : language === 'hi' && item.examTakeawayHi
          ? item.examTakeawayHi
          : item.examTakeawayEn;
      const displayHeadline =
        language === 'te_en'
          ? item.headlineTeEn || item.headline
          : language === 'hi'
          ? item.headlineHi || item.headline
          : item.headline;
      const hasTeHeadline = /[\u0C00-\u0C7F]/.test(displayHeadline);
      return {
        label: displayHeadline,
        text:
          language === 'te_en'
            ? `${hasTeHeadline ? `వార్త ${idx + 1}: ${displayHeadline}.` : `వార్త ${idx + 1}:`} ${events.join(' ')} ${takeaway}`
            : `News ${idx + 1}: ${displayHeadline}. ${events.join(' ')} ${takeaway}`,
      };
    });
  }, [language, selectedExam]);

  const idleListenLabel =
    language === 'te_en'
      ? 'నేటి వార్తలను వినండి'
      : language === 'hi'
      ? 'आज के मुख्य समाचार सुनें'
      : "Listen to Today's News";

  const activeHeadline =
    audioStatus === 'idle'
      ? idleListenLabel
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
      title:
        language === 'te_en'
          ? 'స్టడీ ప్లాన్'
          : language === 'hi'
          ? 'अध्ययन योजना'
          : 'Study Plan',
      icon: CalendarDays,
      tone: 'indigo',
      onClick: () => onNavigateTab('plan'),
    },
    {
      id: 'learn',
      title:
        language === 'te_en'
          ? 'నోట్స్ · NCERT Books · వీడియోలు'
          : language === 'hi'
          ? 'नोट्स · NCERT Books · वीडियो'
          : 'Study Hub · NCERT Books · Videos',
      icon: BookOpenText,
      tone: 'gold',
      onClick: () => onNavigateTab('learn'),
    },
    {
      id: 'ca',
      title:
        language === 'te_en'
          ? 'డైలీ & నెలవారీ వార్తలు'
          : language === 'hi'
          ? 'दैनिक व मासिक समाचार'
          : 'Daily & Monthly News',
      icon: Newspaper,
      tone: 'indigo',
      onClick: () => onNavigateTab('ca'),
    },
    {
      id: 'tests',
      title:
        language === 'te_en'
          ? 'టెస్ట్ సిరీస్ · 30-Yr PYQs'
          : language === 'hi'
          ? 'टेस्ट सीरीज़ · 30-Yr PYQ'
          : 'Test Series · 30-Yr PYQs',
      icon: ClipboardCheck,
      tone: 'gold',
      onClick: () => onNavigateTab('tests'),
    },
    {
      id: 'progress',
      title:
        language === 'te_en'
          ? 'నా ప్రోగ్రెస్'
          : language === 'hi'
          ? 'मेरी प्रगति'
          : 'My Progress',
      icon: BarChart3,
      tone: 'indigo',
      onClick: () => onNavigateTab('progress'),
    },
    {
      id: 'pro',
      title: isProMember
        ? language === 'te_en'
          ? 'ప్రో యాక్టివ్'
          : language === 'hi'
          ? 'प्रो सक्रिय'
          : 'Pro Active'
        : language === 'te_en'
        ? 'ప్రో పాస్'
        : language === 'hi'
        ? 'प्रो पास'
        : 'Pro Pass',
      icon: Crown,
      tone: 'gold',
      onClick: () => {
        if (isProMember) {
          onNavigateTab('account');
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
            disabled={!speechSupported && dailyNewsSegments.length > 0}
            onClick={() => {
              if (dailyNewsSegments.length === 0) {
                onNavigateTab('ca');
                return;
              }
              togglePlayPause(dailyNewsSegments);
            }}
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
            {(audioStatus === 'playing' || audioStatus === 'paused') && (
              <AudioWaveform
                status={audioStatus}
                barColorClass="text-amber-300 shrink-0"
              />
            )}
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
                    ? 'bg-indigo-600 text-white'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                తెలుగు
              </button>
              <button
                type="button"
                onClick={() => onChangeLanguage('hi')}
                className={`px-2 py-1 rounded-md text-[11px] font-bold transition-colors ${
                  language === 'hi'
                    ? 'bg-amber-400 text-slate-950'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                हिंदी
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* Prominent Full-Length Exam Test Series Quick-Launch Card */}
      <section aria-label="Full-Length Exam Test Series quick launch">
        <button
          type="button"
          onClick={() => onNavigateTab('tests')}
          className="w-full text-left group bg-gradient-to-br from-slate-900 via-indigo-950 to-blue-950 text-white rounded-2xl p-5 sm:p-6 border border-indigo-800/70 hover:border-amber-400/70 shadow-sm transition-all active:scale-[0.995] flex flex-col sm:flex-row sm:items-center justify-between gap-4 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600"
        >
          <div className="space-y-2 min-w-0">
            <div className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-amber-300">
              <Award className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>
                {language === 'te_en'
                  ? `పూర్తి-నిడివి మాక్ టెస్ట్ సిరీస్ · ${examConfig.label}`
                  : language === 'hi'
                  ? `फुल-लेंथ परीक्षा टेस्ट सीरीज़ · ${examConfig.label}`
                  : `Full-Length Exam Test Series · ${examConfig.label}`}
              </span>
            </div>
            <h2 className="text-lg sm:text-xl font-bold tracking-tight text-white">
              {language === 'te_en'
                ? 'Full-Length Exam Test Series & 25Q Sectional Tests'
                : language === 'hi'
                ? 'Full-Length Exam Test Series और 25Q सेक्शनल टेस्ट'
                : 'Full-Length Exam Test Series'}
            </h2>
            <p className="text-xs sm:text-sm text-indigo-100/90 tabular-nums">
              {defaultBlueprint.title} · {defaultBlueprint.totalQuestions} Questions ·{' '}
              {defaultBlueprint.maxMarks} Marks · {defaultBlueprint.durationMinutes} Mins (
              {defaultBlueprint.markingLabel}) + 25Q Sectional Tests
            </p>
          </div>

          <span className="min-h-[44px] px-4 py-2.5 rounded-xl bg-amber-400 group-hover:bg-amber-300 text-slate-950 text-xs sm:text-sm font-bold inline-flex items-center justify-center gap-2 whitespace-nowrap shrink-0 transition-colors">
            <ClipboardCheck className="w-4 h-4" aria-hidden="true" />
            <span>
              {language === 'te_en'
                ? 'టెస్ట్ సిరీస్ ప్రారంభించండి'
                : language === 'hi'
                ? 'टेस्ट सीरीज़ खोलें'
                : 'Open Test Series'}
            </span>
            <ArrowRight
              className="w-4 h-4 group-hover:translate-x-0.5 transition-transform"
              aria-hidden="true"
            />
          </span>
        </button>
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
