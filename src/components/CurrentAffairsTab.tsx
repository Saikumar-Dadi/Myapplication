import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  BookMarked,
  BookOpen,
  Calendar,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Clock,
  ExternalLink,
  FileSpreadsheet,
  Globe,
  Headphones,
  Languages,
  Lightbulb,
  Link2,
  Loader2,
  Lock,
  MinusCircle,
  Pause,
  Play,
  RefreshCw,
  RotateCcw,
  Square,
  XCircle,
} from 'lucide-react';
import { AudioWaveform } from './AudioWaveform';
import { EXAM_CONFIGS } from '../data/exams';
import {
  AnyCurrentAffairsSubject,
  CurrentAffairsItem,
  CurrentAffairsSubject,
  ExamId,
  GroundingSource,
  MonthlyCompilationSubject,
  NoteLanguage,
  QuizPack,
  QuizQuestion,
  TestAttemptResult,
} from '../types';
import { NarrationSegment, useAudioNarrator } from '../utils/audioEngine';
import { AudioNoticeBanner } from './AudioNoticeBanner';
import { formatCacheTimestamp, getCached, setCached } from '../utils/cache';
import {
  getSupabaseClient,
  getTodayISTISO,
  readSharedCacheFromSupabase,
  writeSharedCacheToSupabase,
} from '../lib/supabase';
import {
  DAILY_CA_CACHE_VERSION,
  PROD_CACHE_VERSION,
  generateReliableAI,
  hasTargetLanguageScript,
  translateSectionToLanguage,
} from '../utils/geminiService';

const DAILY_SUBJECT_CHIPS: CurrentAffairsSubject[] = [
  'All Subjects',
  'Polity & Governance',
  'Economy & Banking',
  'Environment & Ecology',
  'Science & Tech',
  'International Relations',
  'AP/TS State Affairs',
];

const MONTHLY_SUBJECT_CHIPS: MonthlyCompilationSubject[] = [
  'Polity & Governance',
  'Economy & Banking',
  'Environment & Ecology',
  'Science & Tech',
  'International Relations',
  'AP/TS State Affairs',
];

const SUBJECT_KEY_SLUG: Record<AnyCurrentAffairsSubject, string> = {
  'All Subjects': 'All',
  'Polity & Governance': 'Polity',
  'Economy & Banking': 'Economy',
  'Science & Tech': 'ScienceTech',
  'Environment & Geography': 'EnvGeo',
  'Environment & Ecology': 'EnvEco',
  'International Relations': 'IR',
  'AP/TS State Affairs': 'APTS',
};

const SPEED_OPTIONS = [1, 1.25, 1.5] as const;

interface CachedSubjectFeed {
  items: CurrentAffairsItem[];
  sources: GroundingSource[];
  timestamp: number;
  isFallback?: boolean;
  tePureV17Translated?: boolean;
}

interface CurrentAffairsTabProps {
  selectedExam: ExamId;
  language: NoteLanguage;
  onChangeLanguage: (lang: NoteLanguage) => void;
  onSaveResult: (result: TestAttemptResult) => void;
  onDailyNewsRead?: () => void;
  accessToken?: string | null;
  isOwner?: boolean;
  isHardLocked?: boolean;
  onOpenUpgradeModal?: () => void;
  onOpenFreeNcert?: () => void;
}

function getLocalTodayISO(): string {
  return getTodayISTISO();
}

function shiftDateISO(baseISO: string, deltaDays: number): string {
  const [y, m, d] = baseISO.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + deltaDays));
  return dt.toISOString().slice(0, 10);
}

function formatShortDate(iso: string): string {
  const [y, m, d] = iso.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return dt.toLocaleDateString('en-IN', {
    day: 'numeric',
    month: 'short',
    timeZone: 'UTC',
  });
}

function formatFullDate(iso: string): string {
  const [y, m, d] = iso.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return dt.toLocaleDateString('en-IN', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  });
}

function formatChipWeekday(iso: string): string {
  const [y, m, d] = iso.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return dt.toLocaleDateString('en-IN', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    timeZone: 'UTC',
  });
}

function formatClock(totalSeconds: number): string {
  const mins = Math.floor(totalSeconds / 60);
  const secs = totalSeconds % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

function shiftMonthISO(baseISO: string, deltaMonths: number): string {
  const [y, m] = baseISO.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1 + deltaMonths, 1));
  const yy = dt.getUTCFullYear();
  const mm = String(dt.getUTCMonth() + 1).padStart(2, '0');
  return `${yy}-${mm}`;
}

function formatMonthChip(monthISO: string): string {
  const [y, m] = monthISO.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, 1));
  return dt.toLocaleDateString('en-IN', {
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC',
  });
}

function formatMonthFull(monthISO: string): string {
  const [y, m] = monthISO.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, 1));
  return dt.toLocaleDateString('en-IN', {
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  });
}

function getCaStorageKey(
  dateISO: string,
  exam: ExamId,
  lang: NoteLanguage = 'en'
): string {
  return `ca_daily_${dateISO}_${exam}_${lang}_${DAILY_CA_CACHE_VERSION}`;
}

function getMonthlyCaStorageKey(
  monthISO: string,
  subject: AnyCurrentAffairsSubject,
  exam: ExamId
): string {
  return `ca_monthly_${monthISO}_${SUBJECT_KEY_SLUG[subject]}_${exam}_${DAILY_CA_CACHE_VERSION}`;
}

function getCaQuizStorageKey(
  periodKey: string,
  subject: AnyCurrentAffairsSubject,
  exam: ExamId
): string {
  return `ca_quiz_${periodKey}_${SUBJECT_KEY_SLUG[subject]}_${exam}_${PROD_CACHE_VERSION}`;
}

function extractDomainLabel(url?: string, fallbackTitle?: string): string {
  if (url) {
    try {
      const host = new URL(url).hostname.replace(/^www\./i, '');
      if (host && host !== 'vertexaisearch.cloud.google.com') {
        return host;
      }
    } catch {
      // ignore invalid URL
    }
  }
  const cleanTitle = (fallbackTitle || '')
    .replace(/^(?:verify\s*)?source:\s*/i, '')
    .trim();
  return cleanTitle || 'Verified Source';
}

function itemsNeedTranslation(
  items: CurrentAffairsItem[],
  lang: NoteLanguage
): boolean {
  if (lang === 'en' || items.length === 0) return false;
  const regex = lang === 'hi' ? /[\u0900-\u097F]/ : /[\u0C00-\u0C7F]/;
  return items.some((item) => {
    const hl = lang === 'hi' ? item.headlineHi || '' : item.headlineTeEn || '';
    const ev =
      lang === 'hi'
        ? (item.coreEventHi || []).join(' ')
        : (item.coreEventTeEn || []).join(' ');
    return !regex.test(hl) || !regex.test(ev);
  });
}

async function translateCaItemsBatch(params: {
  items: CurrentAffairsItem[];
  targetLanguage: 'te_en' | 'hi';
  cacheKeyPrefix: string;
  sectionName: string;
  accessToken?: string | null;
}): Promise<CurrentAffairsItem[]> {
  const { items, targetLanguage, cacheKeyPrefix, sectionName, accessToken } = params;
  const chunkItems = items.map((item) => ({
    id: item.id,
    headline: item.headline,
    staticSyllabusLink: item.staticSyllabusLink,
    coreEvent: item.coreEventEn,
    prelimsFactSheet: item.prelimsFactSheetEn,
    prelimsTraps: item.prelimsTrapsEn || [],
    examTakeaway: item.examTakeawayEn,
    mainsPoints: item.mainsPointsEn || [],
  }));

  const batchSize = 5;
  const batches: Array<typeof chunkItems> = [];
  for (let i = 0; i < chunkItems.length; i += batchSize) {
    batches.push(chunkItems.slice(i, i + batchSize));
  }

  const batchResults = await Promise.all(
    batches.map((batch, bIdx) =>
      translateSectionToLanguage<typeof chunkItems>({
        cacheKey: `${cacheKeyPrefix}_b${bIdx}_${DAILY_CA_CACHE_VERSION}`,
        sectionName,
        payload: batch,
        targetLanguage,
        accessToken,
      })
    )
  );
  const translated = batchResults.flat();
  if (!Array.isArray(translated) || translated.length === 0) return items;
  if (!hasTargetLanguageScript(JSON.stringify(translated), targetLanguage)) {
    return items;
  }

  return items.map((orig, idx) => {
    const tr = translated[idx];
    if (!tr) return orig;
    if (targetLanguage === 'hi') {
      return {
        ...orig,
        headlineHi:
          typeof tr.headline === 'string' && tr.headline.trim()
            ? tr.headline.trim()
            : orig.headlineHi,
        staticSyllabusLinkHi:
          typeof tr.staticSyllabusLink === 'string' && tr.staticSyllabusLink.trim()
            ? tr.staticSyllabusLink.trim()
            : orig.staticSyllabusLinkHi,
        coreEventHi: Array.isArray(tr.coreEvent) ? tr.coreEvent : orig.coreEventHi,
        prelimsFactSheetHi: Array.isArray(tr.prelimsFactSheet)
          ? tr.prelimsFactSheet
          : orig.prelimsFactSheetHi,
        prelimsTrapsHi:
          Array.isArray(tr.prelimsTraps) && tr.prelimsTraps.length > 0
            ? tr.prelimsTraps
            : orig.prelimsTrapsHi,
        examTakeawayHi:
          typeof tr.examTakeaway === 'string' && tr.examTakeaway.trim()
            ? tr.examTakeaway
            : orig.examTakeawayHi,
        mainsPointsHi:
          Array.isArray(tr.mainsPoints) && tr.mainsPoints.length > 0
            ? tr.mainsPoints
            : orig.mainsPointsHi,
      };
    }
    return {
      ...orig,
      headlineTeEn:
        typeof tr.headline === 'string' && tr.headline.trim()
          ? tr.headline.trim()
          : orig.headlineTeEn,
      staticSyllabusLinkTeEn:
        typeof tr.staticSyllabusLink === 'string' && tr.staticSyllabusLink.trim()
          ? tr.staticSyllabusLink.trim()
          : orig.staticSyllabusLinkTeEn,
      coreEventTeEn: Array.isArray(tr.coreEvent)
        ? tr.coreEvent
        : orig.coreEventTeEn,
      prelimsFactSheetTeEn: Array.isArray(tr.prelimsFactSheet)
        ? tr.prelimsFactSheet
        : orig.prelimsFactSheetTeEn,
      prelimsTrapsTeEn:
        Array.isArray(tr.prelimsTraps) && tr.prelimsTraps.length > 0
          ? tr.prelimsTraps
          : orig.prelimsTrapsTeEn,
      examTakeawayTeEn:
        typeof tr.examTakeaway === 'string' && tr.examTakeaway.trim()
          ? tr.examTakeaway
          : orig.examTakeawayTeEn,
      mainsPointsTeEn:
        Array.isArray(tr.mainsPoints) && tr.mainsPoints.length > 0
          ? tr.mainsPoints
          : orig.mainsPointsTeEn,
    };
  });
}

function buildFallbackQuizFromItems(
  exam: ExamId,
  subject: AnyCurrentAffairsSubject,
  periodLabel: string,
  items: CurrentAffairsItem[]
): QuizPack {
  return {
    id: 'current_affairs',
    title: `${subject} CA Quiz (5 Qs) — ${periodLabel}`,
    subtitle: `Quick check on ${subject} topics · ${EXAM_CONFIGS[exam].label}`,
    durationSeconds: 5 * 60,
    questions: items.slice(0, 5).map((item, idx) => ({
      id: `fb-caq-${idx}-${Date.now()}`,
      category: subject,
      question: `Which static syllabus area is directly linked to: "${item.headline}"?`,
      options: [
        item.staticSyllabusLink,
        '73rd Amendment Rural Local Bodies only',
        'Monetary Policy Standing Committee on Agriculture',
        'Indus Waters Treaty Permanent Arbitration',
      ],
      correctIndex: 0,
      explanation: `${item.headline} links to ${item.staticSyllabusLink}. Key fact: ${
        item.prelimsFactSheetEn[0] || item.coreEventEn[0] || ''
      }`,
    })),
  };
}

export const CurrentAffairsTab: React.FC<CurrentAffairsTabProps> = ({
  selectedExam,
  language,
  onChangeLanguage,
  onSaveResult,
  onDailyNewsRead,
  accessToken,
  isOwner = false,
  isHardLocked = false,
  onOpenUpgradeModal,
  onOpenFreeNcert,
}) => {
  const [todayISO, setTodayISO] = useState<string>(() => getLocalTodayISO());

  // Automatically roll over Today/Yesterday/Day Before Yesterday at local midnight or tab focus
  useEffect(() => {
    const syncDateRollover = () => {
      const latest = getLocalTodayISO();
      setTodayISO((prevToday) => {
        if (latest !== prevToday) {
          setSelectedDateISO((prevSel) => (prevSel === prevToday ? latest : prevSel));
          return latest;
        }
        return prevToday;
      });
    };
    const intervalId = window.setInterval(syncDateRollover, 60_000);
    window.addEventListener('focus', syncDateRollover);
    document.addEventListener('visibilitychange', syncDateRollover);
    return () => {
      window.clearInterval(intervalId);
      window.removeEventListener('focus', syncDateRollover);
      document.removeEventListener('visibilitychange', syncDateRollover);
    };
  }, []);

  const dateChips = useMemo(
    () =>
      [0, -1, -2, -3, -4, -5, -6].map((delta) => {
        const iso = shiftDateISO(todayISO, delta);
        const label =
          delta === 0
            ? `Today (${formatFullDate(iso)})`
            : delta === -1
            ? `Yesterday (${formatShortDate(iso)})`
            : delta === -2
            ? `Day Before Yesterday (${formatShortDate(iso)})`
            : formatChipWeekday(iso);
        return { iso, label };
      }),
    [todayISO]
  );

  const [caMode, setCaMode] = useState<'daily' | 'monthly'>('daily');
  const [selectedDateISO, setSelectedDateISO] = useState<string>(todayISO);
  const [selectedDailySubject, setSelectedDailySubject] =
    useState<CurrentAffairsSubject>('All Subjects');

  const monthOptions = useMemo(
    () =>
      [0, -1, -2, -3, -4, -5].map((delta) => {
        const monthISO = shiftMonthISO(todayISO, delta);
        return {
          monthISO,
          label: formatMonthChip(monthISO),
          fullLabel: formatMonthFull(monthISO),
        };
      }),
    [todayISO]
  );
  const [selectedMonthISO, setSelectedMonthISO] = useState<string>(() =>
    todayISO.slice(0, 7)
  );
  const [selectedMonthlySubject, setSelectedMonthlySubject] =
    useState<MonthlyCompilationSubject>('Polity & Governance');

  const activeSubject: AnyCurrentAffairsSubject =
    caMode === 'daily' ? selectedDailySubject : selectedMonthlySubject;
  const activePeriodKey = caMode === 'daily' ? selectedDateISO : selectedMonthISO;
  const activePeriodLabel =
    caMode === 'daily'
      ? formatShortDate(selectedDateISO)
      : formatMonthChip(selectedMonthISO);

  const [feedCache, setFeedCache] = useState<Record<string, CachedSubjectFeed>>(
    {}
  );
  const [feedErrors, setFeedErrors] = useState<Record<string, string | null>>({});
  const [feedErrorReasons, setFeedErrorReasons] = useState<Record<string, string | null>>({});
  const [isLoadingFeed, setIsLoadingFeed] = useState<boolean>(false);
  const [isTranslatingFeed, setIsTranslatingFeed] = useState<boolean>(false);

  // Heading-only tap-to-expand accordion state (collapsed by default)
  const [expandedBlocks, setExpandedBlocks] = useState<Record<string, boolean>>(
    {}
  );

  // Subject CA Quiz Runner & Scorecard state
  const [isGeneratingQuiz, setIsGeneratingQuiz] = useState<boolean>(false);
  const [activeQuiz, setActiveQuiz] = useState<QuizPack | null>(null);
  const [answers, setAnswers] = useState<(number | null)[]>([]);
  const [currentIndex, setCurrentIndex] = useState<number>(0);
  const [secondsLeft, setSecondsLeft] = useState<number>(0);
  const [quizResult, setQuizResult] = useState<TestAttemptResult | null>(null);

  const abortRef = useRef<AbortController | null>(null);
  const inFlightCaTranslateRef = useRef<Set<string>>(new Set());
  const attemptedTeCaRef = useRef<Set<string>>(new Set());
  const inFlightQuizTranslateRef = useRef<Set<string>>(new Set());

  const {
    audioStatus,
    playbackRate,
    currentSegmentIndex,
    speechSupported,
    audioNotice,
    clearAudioNotice,
    regenerateAudio,
    togglePlayPause,
    stop: stopSpeech,
    changeSpeed,
  } = useAudioNarrator(language);

  const examConfig = EXAM_CONFIGS[selectedExam];
  const cacheKey =
    caMode === 'daily'
      ? `daily::${selectedExam}::${selectedDateISO}`
      : `monthly::${selectedExam}::${selectedMonthISO}::${selectedMonthlySubject}`;
  const currentFeed = feedCache[cacheKey];

  const visibleFeedItems = useMemo(() => {
    const allItems = currentFeed?.items || [];
    if (caMode !== 'daily' || selectedDailySubject === 'All Subjects') {
      return allItems;
    }
    const targetLower = selectedDailySubject.toLowerCase();
    return allItems.filter((item) => {
      const itemSubj = (item.subject || '').trim().toLowerCase();
      if (!itemSubj) return false;
      if (itemSubj === targetLower) return true;
      if (
        targetLower === 'environment & ecology' &&
        itemSubj === 'environment & geography'
      ) {
        return true;
      }
      return itemSubj.includes(targetLower) || targetLower.includes(itemSubj);
    });
  }, [currentFeed, caMode, selectedDailySubject]);

  // Automatically record daily check-in when user reads Daily News articles
  useEffect(() => {
    if (!isLoadingFeed && visibleFeedItems.length > 0) {
      onDailyNewsRead?.();
    }
  }, [isLoadingFeed, visibleFeedItems.length, onDailyNewsRead]);

  // Stop speech & collapse accordions when switching mode/date/month/subject/exam/language
  useEffect(() => {
    stopSpeech();
    setExpandedBlocks({});
  }, [
    caMode,
    selectedDateISO,
    selectedMonthISO,
    selectedDailySubject,
    selectedMonthlySubject,
    selectedExam,
    language,
    stopSpeech,
  ]);

  useEffect(() => {
    return () => {
      abortRef.current?.abort();
    };
  }, []);

  const fetchDailyNews = useCallback(
    async (exam: ExamId, dateISO: string, forceRefresh = false) => {
      const memKey = `daily::${exam}::${dateISO}`;
      const baseStorageKey = getCaStorageKey(dateISO, exam, 'en');
      const langStorageKey = getCaStorageKey(dateISO, exam, language);
      const baseCloudKey = `${dateISO}_${exam}_en_${DAILY_CA_CACHE_VERSION}`;
      const langCloudKey = `${dateISO}_${exam}_${language}_${DAILY_CA_CACHE_VERSION}`;

      if (!forceRefresh) {
        const storedLang =
          language !== 'en'
            ? getCached<{
                items: CurrentAffairsItem[];
                sources: GroundingSource[];
                tePureV17Translated?: boolean;
              }>(langStorageKey)
            : null;
        const storedEn = getCached<{
          items: CurrentAffairsItem[];
          sources: GroundingSource[];
          tePureV17Translated?: boolean;
        }>(baseStorageKey);

        if (
          language === 'en' &&
          storedEn?.data?.items &&
          storedEn.data.items.length > 0
        ) {
          setFeedCache((prev) => ({
            ...prev,
            [memKey]: {
              items: storedEn.data.items,
              sources: storedEn.data.sources || [],
              timestamp: storedEn.timestamp,
              isFallback: false,
              tePureV17Translated: Boolean(storedEn.data.tePureV17Translated),
            },
          }));
          return;
        }

        if (
          language !== 'en' &&
          storedLang?.data?.items &&
          storedLang.data.items.length > 0 &&
          !itemsNeedTranslation(storedLang.data.items, language)
        ) {
          setFeedCache((prev) => ({
            ...prev,
            [memKey]: {
              items: storedLang.data.items,
              sources: storedLang.data.sources || [],
              timestamp: storedLang.timestamp,
              isFallback: false,
              tePureV17Translated: Boolean(storedLang.data.tePureV17Translated),
            },
          }));
          return;
        }

        if (language !== 'en') {
          try {
            const client = await getSupabaseClient();
            if (client) {
              const langCloud = await readSharedCacheFromSupabase<{
                items?: CurrentAffairsItem[];
                sources?: GroundingSource[];
                tePureV17Translated?: boolean;
              }>(client, langCloudKey);
              if (
                langCloud?.items &&
                langCloud.items.length > 0 &&
                !itemsNeedTranslation(langCloud.items, language)
              ) {
                const ts = setCached(langStorageKey, langCloud);
                setFeedCache((prev) => ({
                  ...prev,
                  [memKey]: {
                    items: langCloud.items!,
                    sources: langCloud.sources || [],
                    timestamp: ts,
                    isFallback: false,
                    tePureV17Translated: Boolean(langCloud.tePureV17Translated),
                  },
                }));
                return;
              }
            }
          } catch {
            // Fall through to fetch/translate
          }
        }
      }

      if (abortRef.current) {
        abortRef.current.abort();
      }
      const controller = new AbortController();
      abortRef.current = controller;

      setIsLoadingFeed(true);
      if (language !== 'en') {
        setIsTranslatingFeed(true);
      }
      setFeedErrors((prev) => ({ ...prev, [memKey]: null }));
      setFeedErrorReasons((prev) => ({ ...prev, [memKey]: null }));

      try {
        const result = await generateReliableAI<{
          items: CurrentAffairsItem[];
          sources: GroundingSource[];
          unavailable?: boolean;
        }>({
          cacheKey: language === 'en' ? baseStorageKey : langStorageKey,
          cloudCacheKey: language === 'en' ? baseCloudKey : langCloudKey,
          contentType: 'current_affairs',
          endpoint: '/api/current-affairs/fetch',
          body: { examId: exam, subject: 'All Subjects', dateISO, language },
          forceRefresh,
          accessToken,
          signal: controller.signal,
          validatePayload: (raw) => {
            if (!raw || typeof raw !== 'object') return null;
            const obj = raw as {
              items?: CurrentAffairsItem[];
              sources?: GroundingSource[];
            };
            if (Array.isArray(obj.items) && obj.items.length > 0) {
              return {
                items: obj.items,
                sources: Array.isArray(obj.sources) ? obj.sources : [],
              };
            }
            return null;
          },
          fallbackValue: () => ({ items: [], sources: [], unavailable: true }),
        });

        if (result.data.unavailable || result.data.items.length === 0) {
          if (result.errorMessage) {
            console.error('[CurrentAffairsTab] Daily CA fetch failed:', result.errorMessage);
          }
          setFeedErrors((prev) => ({
            ...prev,
            [memKey]: `No grounded updates were returned for ${formatFullDate(
              dateISO
            )} right now. Tap Retry to query live PIB / The Hindu / Indian Express feeds.`,
          }));
          setFeedErrorReasons((prev) => ({
            ...prev,
            [memKey]: result.errorMessage || null,
          }));
        } else {
          let finalItems = result.data.items;
          if (language !== 'en' && itemsNeedTranslation(finalItems, language)) {
            finalItems = await translateCaItemsBatch({
              items: finalItems,
              targetLanguage: language,
              cacheKeyPrefix: `ca_d_${exam}_${dateISO}_all`,
              sectionName: 'Daily Current Affairs',
              accessToken,
            });
          }
          const finalPayload = {
            items: finalItems,
            sources: result.data.sources,
            tePureV17Translated:
              language === 'te_en' && !itemsNeedTranslation(finalItems, 'te_en'),
          };
          setCached(
            language === 'en' ? baseStorageKey : langStorageKey,
            finalPayload
          );
          if (language !== 'en' && !itemsNeedTranslation(finalItems, language)) {
            void getSupabaseClient().then((client) => {
              if (client) {
                void writeSharedCacheToSupabase(
                  client,
                  langCloudKey,
                  finalPayload,
                  'current_affairs'
                );
              }
            });
          }
          setFeedCache((prev) => ({
            ...prev,
            [memKey]: {
              items: finalItems,
              sources: result.data.sources,
              timestamp: result.timestamp,
              isFallback: false,
              tePureV17Translated: finalPayload.tePureV17Translated,
            },
          }));
        }
      } catch (err: unknown) {
        if (err instanceof Error && err.name === 'AbortError') return;
        const errMsg = err instanceof Error ? err.message : String(err ?? 'Unknown error');
        console.error('[CurrentAffairsTab] Daily CA error:', errMsg);
        setFeedErrors((prev) => ({
          ...prev,
          [memKey]: `Live search connection interrupted for ${formatFullDate(
            dateISO
          )}. Tap Retry to reload verified updates.`,
        }));
        setFeedErrorReasons((prev) => ({
          ...prev,
          [memKey]: errMsg,
        }));
      } finally {
        if (abortRef.current === controller) {
          setIsLoadingFeed(false);
          setIsTranslatingFeed(false);
        }
      }
    },
    [accessToken, language]
  );

  const fetchMonthlyCompilation = useCallback(
    async (
      exam: ExamId,
      monthISO: string,
      subject: MonthlyCompilationSubject,
      forceRefresh = false
    ) => {
      const memKey = `monthly::${exam}::${monthISO}::${subject}`;
      const storageKey = getMonthlyCaStorageKey(monthISO, subject, exam);
      const subjectSlug = subject.toLowerCase().replace(/[^a-z0-9]+/g, '_');
      const cloudCacheKey = `monthly_${monthISO}_${exam}_${subjectSlug}_${DAILY_CA_CACHE_VERSION}`;

      if (!forceRefresh) {
        const stored = getCached<{
          items: CurrentAffairsItem[];
          sources: GroundingSource[];
          tePureV17Translated?: boolean;
        }>(storageKey);
        if (stored?.data?.items && stored.data.items.length > 0) {
          setFeedCache((prev) => ({
            ...prev,
            [memKey]: {
              items: stored.data.items,
              sources: stored.data.sources || [],
              timestamp: stored.timestamp,
              isFallback: false,
              tePureV17Translated: Boolean(stored.data.tePureV17Translated),
            },
          }));
          return;
        }
      }

      if (abortRef.current) {
        abortRef.current.abort();
      }
      const controller = new AbortController();
      abortRef.current = controller;

      setIsLoadingFeed(true);
      setFeedErrors((prev) => ({ ...prev, [memKey]: null }));
      setFeedErrorReasons((prev) => ({ ...prev, [memKey]: null }));

      try {
        const result = await generateReliableAI<{
          items: CurrentAffairsItem[];
          sources: GroundingSource[];
          unavailable?: boolean;
        }>({
          cacheKey: storageKey,
          cloudCacheKey,
          contentType: 'current_affairs',
          endpoint: '/api/current-affairs/monthly',
          body: { examId: exam, subject, monthISO },
          forceRefresh,
          accessToken,
          signal: controller.signal,
          validatePayload: (raw) => {
            if (!raw || typeof raw !== 'object') return null;
            const obj = raw as {
              items?: CurrentAffairsItem[];
              sources?: GroundingSource[];
            };
            if (Array.isArray(obj.items) && obj.items.length > 0) {
              return {
                items: obj.items,
                sources: Array.isArray(obj.sources) ? obj.sources : [],
              };
            }
            return null;
          },
          fallbackValue: () => ({ items: [], sources: [], unavailable: true }),
        });

        if (result.data.unavailable || result.data.items.length === 0) {
          if (result.errorMessage) {
            console.error('[CurrentAffairsTab] Monthly CA fetch failed:', result.errorMessage);
          }
          setFeedErrors((prev) => ({
            ...prev,
            [memKey]: `Could not load live ${formatMonthFull(
              monthISO
            )} compilation for ${subject}. Tap Retry to re-query verified sources.`,
          }));
          setFeedErrorReasons((prev) => ({
            ...prev,
            [memKey]: result.errorMessage || null,
          }));
        } else {
          setCached(storageKey, result.data);
          setFeedCache((prev) => ({
            ...prev,
            [memKey]: {
              items: result.data.items,
              sources: result.data.sources,
              timestamp: result.timestamp,
              isFallback: false,
            },
          }));
        }
      } catch (err: unknown) {
        if (err instanceof Error && err.name === 'AbortError') return;
        const errMsg = err instanceof Error ? err.message : String(err ?? 'Unknown error');
        console.error('[CurrentAffairsTab] Monthly CA error:', errMsg);
        setFeedErrors((prev) => ({
          ...prev,
          [memKey]: `Live search connection interrupted for ${formatMonthFull(
            monthISO
          )}. Tap Retry to reload verified updates.`,
        }));
        setFeedErrorReasons((prev) => ({
          ...prev,
          [memKey]: errMsg,
        }));
      } finally {
        if (abortRef.current === controller) {
          setIsLoadingFeed(false);
        }
      }
    },
    [accessToken]
  );

  useEffect(() => {
    if (caMode === 'daily') {
      void fetchDailyNews(selectedExam, selectedDateISO, false);
    } else {
      void fetchMonthlyCompilation(
        selectedExam,
        selectedMonthISO,
        selectedMonthlySubject,
        false
      );
    }
  }, [
    caMode,
    selectedExam,
    selectedDateISO,
    selectedMonthISO,
    selectedMonthlySubject,
    fetchDailyNews,
    fetchMonthlyCompilation,
  ]);

  // Auto-translate Daily or Monthly CA items when switching language to Telugu ('te_en') or Hindi ('hi')
  useEffect(() => {
    if (
      (language !== 'te_en' && language !== 'hi') ||
      !currentFeed?.items?.length ||
      isLoadingFeed
    ) {
      return;
    }

    if (!itemsNeedTranslation(currentFeed.items, language)) {
      return;
    }

    const translateKey = `${cacheKey}::${language}`;
    if (
      language === 'te_en' &&
      currentFeed.tePureV17Translated &&
      !itemsNeedTranslation(currentFeed.items, 'te_en')
    ) {
      return;
    }
    if (attemptedTeCaRef.current.has(translateKey) || inFlightCaTranslateRef.current.has(translateKey)) {
      return;
    }
    attemptedTeCaRef.current.add(translateKey);
    inFlightCaTranslateRef.current.add(translateKey);
    setIsTranslatingFeed(true);

    const subjectSlug =
      caMode === 'daily' ? 'all' : SUBJECT_KEY_SLUG[selectedMonthlySubject];
    const modePrefix = caMode === 'daily' ? 'ca_d' : 'ca_m';

    void translateCaItemsBatch({
      items: currentFeed.items,
      targetLanguage: language,
      cacheKeyPrefix: `${modePrefix}_${selectedExam}_${activePeriodKey}_${subjectSlug}`,
      sectionName: `${
        caMode === 'daily' ? 'Daily' : `${selectedMonthlySubject} Monthly`
      } Current Affairs`,
      accessToken,
    })
      .then((mergedItems) => {
        if (itemsNeedTranslation(mergedItems, language)) return;

        setFeedCache((prev) => {
          const existing = prev[cacheKey];
          if (!existing) return prev;
          const storageKey =
            caMode === 'daily'
              ? getCaStorageKey(selectedDateISO, selectedExam, language)
              : getMonthlyCaStorageKey(
                  selectedMonthISO,
                  selectedMonthlySubject,
                  selectedExam
                );
          const nextTePureFlag =
            language === 'te_en' ? true : existing.tePureV17Translated;
          const cachePayload = {
            items: mergedItems,
            sources: existing.sources,
            tePureV17Translated: nextTePureFlag,
          };
          setCached(storageKey, cachePayload);
          if (caMode === 'daily') {
            const cloudLangKey = `${selectedDateISO}_${selectedExam}_${language}_${DAILY_CA_CACHE_VERSION}`;
            void getSupabaseClient().then((client) => {
              if (client) {
                void writeSharedCacheToSupabase(
                  client,
                  cloudLangKey,
                  cachePayload,
                  'current_affairs'
                );
              }
            });
          }
          return {
            ...prev,
            [cacheKey]: {
              ...existing,
              items: mergedItems,
              tePureV17Translated: nextTePureFlag,
            },
          };
        });
      })
      .finally(() => {
        inFlightCaTranslateRef.current.delete(translateKey);
        setIsTranslatingFeed(false);
      });
  }, [
    language,
    currentFeed,
    isLoadingFeed,
    cacheKey,
    caMode,
    activePeriodKey,
    selectedExam,
    selectedDateISO,
    selectedMonthISO,
    selectedMonthlySubject,
    accessToken,
  ]);

  // Build spoken-style broadcast segments for "Listen to Today's News"
  const speechSegments: NarrationSegment[] = useMemo(() => {
    if (!visibleFeedItems.length) return [];
    return visibleFeedItems.map((item, idx) => {
      const events =
        language === 'te_en'
          ? item.coreEventTeEn
          : language === 'hi' && Array.isArray(item.coreEventHi) && item.coreEventHi.length > 0
          ? item.coreEventHi
          : item.coreEventEn;
      const facts =
        language === 'te_en'
          ? item.prelimsFactSheetTeEn
          : language === 'hi' && Array.isArray(item.prelimsFactSheetHi) && item.prelimsFactSheetHi.length > 0
          ? item.prelimsFactSheetHi
          : item.prelimsFactSheetEn;
      const traps =
        language === 'te_en'
          ? item.prelimsTrapsTeEn || item.prelimsTrapsEn || []
          : language === 'hi'
          ? item.prelimsTrapsHi || item.prelimsTrapsEn || []
          : item.prelimsTrapsEn || [];
      const takeaway =
        language === 'te_en'
          ? item.examTakeawayTeEn
          : language === 'hi' && item.examTakeawayHi
          ? item.examTakeawayHi
          : item.examTakeawayEn;
      const mainsPts =
        language === 'te_en'
          ? item.mainsPointsTeEn || item.mainsPointsEn || []
          : language === 'hi'
          ? item.mainsPointsHi || item.mainsPointsEn || []
          : item.mainsPointsEn || [];

      const displayHeadline =
        language === 'te_en'
          ? item.headlineTeEn || item.headline
          : language === 'hi'
          ? item.headlineHi || item.headline
          : item.headline;
      const displayStaticLink =
        language === 'te_en'
          ? item.staticSyllabusLinkTeEn || item.staticSyllabusLink
          : language === 'hi'
          ? item.staticSyllabusLinkHi || item.staticSyllabusLink
          : item.staticSyllabusLink;

      const hasTeHeadline = /[\u0C00-\u0C7F]/.test(displayHeadline);

      const body =
        language === 'te_en'
          ? [
              hasTeHeadline ? `వార్త ${idx + 1}: ${displayHeadline}.` : `వార్త ${idx + 1}:`,
              `ముఖ్య అంశం: ${events.join(' ')}`,
              /[\u0C00-\u0C7F]/.test(displayStaticLink)
                ? `సిలబస్ అనుసంధానం: ${displayStaticLink}.`
                : '',
              `ప్రిలిమ్స్ ముఖ్యాంశాలు: ${[...facts, ...traps].join(' ')}`,
              `మెయిన్స్ విశ్లేషణ: ${[takeaway, ...mainsPts].filter(Boolean).join(' ')}`,
            ]
              .filter(Boolean)
              .join(' ')
          : [
              `News ${idx + 1}: ${displayHeadline}.`,
              `Core Event: ${events.join(' ')}`,
              `Static Syllabus Linkage: ${displayStaticLink}.`,
              `Prelims Edge & Traps: ${[...facts, ...traps].join(' ')}`,
              `Mains Answer-Writing Blueprint: ${[takeaway, ...mainsPts].filter(Boolean).join(' ')}`,
            ].join(' ');

      return {
        label: `Item ${idx + 1}: ${displayHeadline}`,
        text: body,
      };
    });
  }, [visibleFeedItems, language]);

  const handleListenNewsToggle = () => {
    if (!speechSupported || speechSegments.length === 0) return;
    togglePlayPause(speechSegments);
  };

  const handleChangeSpeed = (nextSpeed: number) => {
    changeSpeed(nextSpeed, speechSegments);
  };

  const toggleBlock = (blockKey: string) => {
    setExpandedBlocks((prev) => ({
      ...prev,
      [blockKey]: !prev[blockKey],
    }));
  };

  const handleStartSubjectQuiz = async (forceRefreshQuiz = false) => {
    const quizSourceItems =
      visibleFeedItems.length > 0 ? visibleFeedItems : currentFeed?.items || [];
    if (quizSourceItems.length === 0) return;

    const quizStorageKey = getCaQuizStorageKey(
      activePeriodKey,
      activeSubject,
      selectedExam
    );
    const subjectSlug = activeSubject.toLowerCase().replace(/[^a-z0-9]+/g, '_');
    const cloudCacheKey = `ca_quiz_v8_${selectedExam}_${activePeriodKey}_${subjectSlug}_${PROD_CACHE_VERSION}`;

    setIsGeneratingQuiz(true);

    try {
      const result = await generateReliableAI<{ pack: QuizPack }>({
        cacheKey: quizStorageKey,
        cloudCacheKey,
        contentType: 'test_series',
        endpoint: '/api/current-affairs/quiz',
        body: {
          examId: selectedExam,
          subject: activeSubject,
          items: quizSourceItems.slice(0, 5),
        },
        forceRefresh: forceRefreshQuiz,
        accessToken,
        validatePayload: (raw) => {
          if (!raw || typeof raw !== 'object') return null;
          const obj = raw as { pack?: QuizPack };
          const pack = obj.pack ?? (raw as QuizPack);
          if (pack && Array.isArray(pack.questions) && pack.questions.length > 0) {
            return { pack };
          }
          return null;
        },
        fallbackValue: () => ({
          pack: buildFallbackQuizFromItems(
            selectedExam,
            activeSubject,
            activePeriodLabel,
            quizSourceItems
          ),
        }),
      });

      stopSpeech();
      setCached(quizStorageKey, result.data.pack);
      setQuizResult(null);
      setActiveQuiz(result.data.pack);
      setAnswers(Array(result.data.pack.questions.length).fill(null));
      setCurrentIndex(0);
      setSecondsLeft(result.data.pack.durationSeconds);
    } finally {
      setIsGeneratingQuiz(false);
    }
  };

  // Auto-translate active CA quiz into Telugu or Hindi when language !== 'en'
  useEffect(() => {
    if (
      (language !== 'te_en' && language !== 'hi') ||
      !activeQuiz ||
      !activeQuiz.questions.length
    ) {
      return;
    }
    const quizIdKey = `${activeQuiz.title}::${selectedExam}::${language}`;
    if (hasTargetLanguageScript(JSON.stringify(activeQuiz.questions), language)) {
      return;
    }
    if (inFlightQuizTranslateRef.current.has(quizIdKey)) return;

    inFlightQuizTranslateRef.current.add(quizIdKey);
    const chunk = activeQuiz.questions.map((q) => ({
      id: q.id,
      category: q.category,
      question: q.question,
      options: q.options,
      explanation: q.explanation,
    }));

    void translateSectionToLanguage<typeof chunk>({
      cacheKey: `ca_quiz_${selectedExam}_${activePeriodKey}_${SUBJECT_KEY_SLUG[activeSubject]}_${PROD_CACHE_VERSION}`,
      sectionName: `${activeSubject} CA Quiz`,
      payload: chunk,
      targetLanguage: language,
      accessToken,
    })
      .then((translated) => {
        if (!Array.isArray(translated)) return;
        if (!hasTargetLanguageScript(JSON.stringify(translated), language)) return;
        setActiveQuiz((prev) => {
          if (!prev) return prev;
          return {
            ...prev,
            questions: prev.questions.map((q, idx): QuizQuestion => {
              const tr = translated[idx];
              if (!tr) return q;
              const opts =
                Array.isArray(tr.options) && tr.options.length === 4
                  ? ([
                      String(tr.options[0]),
                      String(tr.options[1]),
                      String(tr.options[2]),
                      String(tr.options[3]),
                    ] as [string, string, string, string])
                  : q.options;
              return {
                ...q,
                question:
                  typeof tr.question === 'string' && tr.question.trim()
                    ? tr.question
                    : q.question,
                options: opts,
                explanation:
                  typeof tr.explanation === 'string' && tr.explanation.trim()
                    ? tr.explanation
                    : q.explanation,
              };
            }),
          };
        });
      })
      .finally(() => {
        inFlightQuizTranslateRef.current.delete(quizIdKey);
      });
  }, [
    language,
    activeQuiz,
    selectedExam,
    activePeriodKey,
    activeSubject,
    accessToken,
  ]);

  const finalizeQuiz = (
    pack: QuizPack,
    currentAnswers: (number | null)[],
    remainingSeconds: number
  ) => {
    let correctCount = 0;
    let wrongCount = 0;
    let unattemptedCount = 0;

    pack.questions.forEach((q, idx) => {
      const ans = currentAnswers[idx];
      if (ans === null) unattemptedCount += 1;
      else if (ans === q.correctIndex) correctCount += 1;
      else wrongCount += 1;
    });

    const pos = examConfig.positiveMarks;
    const neg = examConfig.negativeMarks;
    const netScore = Number((correctCount * pos - wrongCount * neg).toFixed(2));
    const maxScore = Number((pack.questions.length * pos).toFixed(2));
    const attempted = correctCount + wrongCount;
    const accuracyPercent =
      attempted > 0 ? Math.round((correctCount / attempted) * 100) : 0;
    const timeTakenSeconds = Math.max(1, pack.durationSeconds - remainingSeconds);

    const result: TestAttemptResult = {
      id: `ca-quiz-${Date.now()}`,
      packId: 'current_affairs',
      packTitle: pack.title,
      examId: selectedExam,
      completedAtISO: new Date().toISOString(),
      totalQuestions: pack.questions.length,
      correctCount,
      wrongCount,
      unattemptedCount,
      positiveMarksEach: pos,
      negativeMarksEach: neg,
      netScore,
      maxScore,
      accuracyPercent,
      timeTakenSeconds,
      answers: [...currentAnswers],
      questionsSnapshot: pack.questions,
      sources: currentFeed?.sources,
    };

    onSaveResult(result);
    setActiveQuiz(null);
    setQuizResult(result);
  };

  useEffect(() => {
    if (!activeQuiz) return;
    if (secondsLeft <= 0) {
      finalizeQuiz(activeQuiz, answers, 0);
      return;
    }
    const timer = window.setInterval(() => {
      setSecondsLeft((prev) => prev - 1);
    }, 1000);
    return () => window.clearInterval(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeQuiz, secondsLeft]);

  if (isHardLocked) {
    return (
      <div className="bg-white border border-amber-200 rounded-2xl p-6 sm:p-8 text-center space-y-4">
        <div className="w-12 h-12 rounded-2xl bg-amber-50 border border-amber-200 text-amber-700 flex items-center justify-center mx-auto">
          <Lock className="w-6 h-6" aria-hidden="true" />
        </div>
        <div className="space-y-1.5 max-w-md mx-auto">
          <h2 className="text-lg sm:text-xl font-bold text-slate-900">
            Daily News Locked · 7-Day Free Trial Ended
          </h2>
          <p className="text-xs sm:text-sm text-slate-600">
            Upgrade to Sankalp Prep Pro (₹99/month or ₹999/year · Save ₹189 · 2 Months Free) to unlock Daily &amp; Monthly Current Affairs digests, audio briefings, and CA quizzes.
          </p>
        </div>
        <div className="flex flex-wrap items-center justify-center gap-3 pt-1">
          <button
            type="button"
            onClick={() => onOpenUpgradeModal?.()}
            className="min-h-[44px] px-5 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-sm font-bold inline-flex items-center gap-2"
          >
            <Lock className="w-4 h-4 text-amber-400" aria-hidden="true" />
            <span>Unlock Pro Pass</span>
          </button>
          {onOpenFreeNcert && (
            <button
              type="button"
              onClick={onOpenFreeNcert}
              className="min-h-[44px] px-5 py-2.5 rounded-xl bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 text-emerald-900 text-sm font-semibold"
            >
              Explore Free NCERT Books
            </button>
          )}
        </div>
      </div>
    );
  }

  // 1. SUBJECT CA QUIZ SCORECARD VIEW
  if (quizResult) {
    const questions = quizResult.questionsSnapshot || [];
    return (
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <button
            type="button"
            onClick={() => setQuizResult(null)}
            className="min-h-[44px] px-3.5 py-2 rounded-xl bg-white border border-slate-200 text-sm font-semibold text-slate-700 hover:text-slate-900 inline-flex items-center gap-2 whitespace-nowrap"
          >
            <ChevronLeft className="w-4 h-4" aria-hidden="true" />
            <span>Back to {formatShortDate(selectedDateISO)} News</span>
          </button>

          <button
            type="button"
            disabled={isGeneratingQuiz}
            onClick={() => void handleStartSubjectQuiz(true)}
            className="min-h-[44px] px-4 py-2 rounded-xl bg-blue-700 text-white text-sm font-semibold hover:bg-blue-800 inline-flex items-center gap-2 whitespace-nowrap"
          >
            {isGeneratingQuiz ? (
              <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
            ) : (
              <RotateCcw className="w-4 h-4" aria-hidden="true" />
            )}
            <span>Refresh Quiz</span>
          </button>
        </div>

        <section className="bg-white border border-slate-200 rounded-2xl p-5 sm:p-6 space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-100 pb-4">
            <div>
              <div className="text-xs font-semibold text-blue-700">
                Subject CA Scorecard · {examConfig.label}
              </div>
              <h1 className="text-xl font-bold text-slate-900 mt-1">
                {quizResult.packTitle}
              </h1>
              <p className="text-xs text-slate-500 mt-1 tabular-nums">
                +{quizResult.positiveMarksEach} / -{quizResult.negativeMarksEach} marks · Time {formatClock(quizResult.timeTakenSeconds)}
              </p>
            </div>
            <div className="sm:text-right">
              <div className="text-xs text-slate-500 font-medium">Net Score</div>
              <div className="text-3xl font-bold font-mono text-slate-900 tabular-nums">
                {quizResult.netScore.toFixed(2)}{' '}
                <span className="text-base font-medium text-slate-400">
                  / {quizResult.maxScore.toFixed(2)}
                </span>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div className="p-3 rounded-xl bg-emerald-50/70 border border-emerald-200">
              <div className="flex items-center gap-1.5 text-xs font-semibold text-emerald-800">
                <CheckCircle2 className="w-4 h-4" aria-hidden="true" />
                <span>Correct</span>
              </div>
              <div className="text-xl font-bold text-emerald-900 tabular-nums mt-1">
                {quizResult.correctCount}
              </div>
            </div>
            <div className="p-3 rounded-xl bg-red-50/70 border border-red-200">
              <div className="flex items-center gap-1.5 text-xs font-semibold text-red-800">
                <XCircle className="w-4 h-4" aria-hidden="true" />
                <span>Wrong</span>
              </div>
              <div className="text-xl font-bold text-red-900 tabular-nums mt-1">
                {quizResult.wrongCount}
              </div>
            </div>
            <div className="p-3 rounded-xl bg-slate-50 border border-slate-200">
              <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-700">
                <MinusCircle className="w-4 h-4" aria-hidden="true" />
                <span>Skipped</span>
              </div>
              <div className="text-xl font-bold text-slate-900 tabular-nums mt-1">
                {quizResult.unattemptedCount}
              </div>
            </div>
            <div className="p-3 rounded-xl bg-blue-50/70 border border-blue-200">
              <div className="text-xs font-semibold text-blue-800">Accuracy</div>
              <div className="text-xl font-bold text-blue-900 tabular-nums mt-1">
                {quizResult.accuracyPercent}%
              </div>
            </div>
          </div>
        </section>

        <section className="space-y-3.5">
          <h2 className="text-lg font-bold text-slate-900">Solutions</h2>
          {questions.map((q, idx) => {
            const userAns = quizResult.answers[idx];
            const isCorrect = userAns === q.correctIndex;
            const isSkipped = userAns === null;
            return (
              <article
                key={q.id}
                className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 space-y-3"
              >
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="text-slate-500 font-medium">
                    Q{idx + 1} · {q.category}
                  </span>
                  {isSkipped ? (
                    <span className="font-semibold text-slate-600">Skipped</span>
                  ) : isCorrect ? (
                    <span className="font-semibold text-emerald-700">
                      Correct (+{quizResult.positiveMarksEach})
                    </span>
                  ) : (
                    <span className="font-semibold text-red-700">
                      Wrong (-{quizResult.negativeMarksEach})
                    </span>
                  )}
                </div>

                <h3 className="text-sm sm:text-base font-semibold text-slate-900">
                  {q.question}
                </h3>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {q.options.map((opt, optIdx) => {
                    const isRightOpt = optIdx === q.correctIndex;
                    const isUserWrong = optIdx === userAns && !isRightOpt;
                    return (
                      <div
                        key={optIdx}
                        className={`px-3 py-2 rounded-xl border text-xs sm:text-sm flex items-start gap-2 ${
                          isRightOpt
                            ? 'bg-emerald-50 border-emerald-300 text-emerald-950 font-semibold'
                            : isUserWrong
                            ? 'bg-red-50 border-red-300 text-red-950 font-medium'
                            : 'bg-slate-50 border-slate-200 text-slate-700'
                        }`}
                      >
                        <span className="font-mono font-semibold shrink-0">
                          {String.fromCharCode(65 + optIdx)}.
                        </span>
                        <span>{opt}</span>
                      </div>
                    );
                  })}
                </div>

                <p className="text-xs sm:text-sm text-slate-700 bg-slate-50 border border-slate-200 rounded-xl p-3 leading-relaxed">
                  <span className="font-semibold text-slate-900">Explanation: </span>
                  {q.explanation}
                </p>
              </article>
            );
          })}
        </section>
      </div>
    );
  }

  // 2. ACTIVE SUBJECT CA QUIZ RUNNER VIEW
  if (activeQuiz) {
    const currentQ = activeQuiz.questions[currentIndex];
    const selectedOpt = answers[currentIndex];
    const isLowTime = secondsLeft <= 45;

    return (
      <div className="space-y-4">
        <div className="bg-white border border-slate-200 rounded-2xl p-3.5 sm:p-4 flex flex-wrap items-center justify-between gap-3">
          <div className="min-w-0">
            <div className="text-xs text-slate-500">
              {examConfig.label} · {examConfig.negativeRatioLabel} marks
            </div>
            <div className="text-sm sm:text-base font-bold text-slate-900 truncate">
              {activeQuiz.title}
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <div
              className={`min-h-[40px] px-3 py-1.5 rounded-xl border font-mono text-sm font-bold tabular-nums inline-flex items-center gap-1.5 ${
                isLowTime
                  ? 'bg-red-50 border-red-300 text-red-700'
                  : 'bg-slate-50 border-slate-200 text-slate-900'
              }`}
            >
              <Clock className="w-4 h-4" aria-hidden="true" />
              <span>{formatClock(secondsLeft)}</span>
            </div>

            <button
              type="button"
              onClick={() => finalizeQuiz(activeQuiz, answers, secondsLeft)}
              className="min-h-[40px] px-4 py-2 rounded-xl bg-blue-700 text-white text-xs sm:text-sm font-semibold hover:bg-blue-800 whitespace-nowrap"
            >
              Submit Quiz
            </button>
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-2xl p-3 flex items-center gap-2 overflow-x-auto">
          {activeQuiz.questions.map((q, idx) => {
            const isCurrent = idx === currentIndex;
            const isAnswered = answers[idx] !== null;
            return (
              <button
                key={q.id}
                type="button"
                onClick={() => setCurrentIndex(idx)}
                className={`min-h-[44px] min-w-[44px] rounded-xl text-xs font-mono font-bold tabular-nums border transition-colors shrink-0 ${
                  isCurrent
                    ? 'bg-slate-900 border-slate-900 text-white'
                    : isAnswered
                    ? 'bg-emerald-50 border-emerald-300 text-emerald-900'
                    : 'bg-slate-50 border-slate-200 text-slate-600'
                }`}
              >
                {idx + 1}
              </button>
            );
          })}
        </div>

        <section className="bg-white border border-slate-200 rounded-2xl p-5 sm:p-6 space-y-5">
          <div className="text-xs text-slate-500 font-medium tabular-nums">
            Question {currentIndex + 1} of {activeQuiz.questions.length} ·{' '}
            <span className="text-blue-700 font-semibold">{currentQ.category}</span>
          </div>

          <h2 className="text-base sm:text-lg font-bold text-slate-900 leading-snug">
            {currentQ.question}
          </h2>

          <div className="space-y-2.5">
            {currentQ.options.map((opt, idx) => {
              const isSelected = selectedOpt === idx;
              return (
                <button
                  key={idx}
                  type="button"
                  onClick={() =>
                    setAnswers((prev) =>
                      prev.map((v, i) => (i === currentIndex ? idx : v))
                    )
                  }
                  className={`w-full min-h-[52px] px-4 py-3 rounded-xl border text-left text-sm flex items-start gap-3 transition-colors ${
                    isSelected
                      ? 'bg-blue-50 border-blue-600 text-blue-950 font-semibold'
                      : 'bg-slate-50/70 border-slate-200 text-slate-800 hover:bg-slate-100'
                  }`}
                >
                  <span
                    className={`w-6 h-6 rounded-lg text-xs font-mono font-bold flex items-center justify-center shrink-0 mt-0.5 ${
                      isSelected
                        ? 'bg-blue-700 text-white'
                        : 'bg-white border border-slate-300 text-slate-700'
                    }`}
                  >
                    {String.fromCharCode(65 + idx)}
                  </span>
                  <span className="leading-snug">{opt}</span>
                </button>
              );
            })}
          </div>

          <div className="flex items-center justify-between gap-2 pt-3 border-t border-slate-100">
            <button
              type="button"
              disabled={currentIndex === 0}
              onClick={() => setCurrentIndex((i) => Math.max(0, i - 1))}
              className="min-h-[44px] px-3.5 py-2 rounded-xl border border-slate-200 bg-white text-xs sm:text-sm font-semibold text-slate-700 disabled:opacity-40 inline-flex items-center gap-1 whitespace-nowrap"
            >
              <ChevronLeft className="w-4 h-4" aria-hidden="true" />
              <span>Prev</span>
            </button>

            {currentIndex < activeQuiz.questions.length - 1 ? (
              <button
                type="button"
                onClick={() =>
                  setCurrentIndex((i) =>
                    Math.min(activeQuiz.questions.length - 1, i + 1)
                  )
                }
                className="min-h-[44px] px-5 py-2 rounded-xl bg-slate-900 text-white text-xs sm:text-sm font-semibold hover:bg-slate-800 inline-flex items-center gap-1.5 whitespace-nowrap"
              >
                <span>Save & Next</span>
                <ChevronRight className="w-4 h-4" aria-hidden="true" />
              </button>
            ) : (
              <button
                type="button"
                onClick={() => finalizeQuiz(activeQuiz, answers, secondsLeft)}
                className="min-h-[44px] px-5 py-2 rounded-xl bg-blue-700 text-white text-xs sm:text-sm font-semibold hover:bg-blue-800 whitespace-nowrap"
              >
                Finish & View Scorecard
              </button>
            )}
          </div>
        </section>
      </div>
    );
  }

  // 3. DAILY DATE-WISE CURRENT AFFAIRS READER VIEW
  const activeNewsLabel =
    speechSegments[currentSegmentIndex]?.label ||
    "Reading today's exam digest";

  return (
    <div className="space-y-5">
      {/* Top Reader Header, Mode Switcher, Language Toggle, Listen Button & Date/Month Selector */}
      <section className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-6 space-y-4">
        {/* Top 2-Option Mode Switcher: Daily News vs Monthly Compilation */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-slate-100">
          <div
            role="tablist"
            aria-label="Current affairs reader mode"
            className="inline-flex items-center p-1 rounded-xl bg-slate-100 border border-slate-200 w-full sm:w-auto"
          >
            <button
              type="button"
              role="tab"
              aria-selected={caMode === 'daily'}
              onClick={() => setCaMode('daily')}
              className={`flex-1 sm:flex-initial min-h-[40px] px-4 py-2 rounded-lg text-xs sm:text-sm font-bold inline-flex items-center justify-center gap-2 transition-colors whitespace-nowrap ${
                caMode === 'daily'
                  ? 'bg-blue-700 text-white shadow-xs'
                  : 'text-slate-700 hover:text-slate-900'
              }`}
            >
              <Calendar className="w-4 h-4" aria-hidden="true" />
              <span>Daily News</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={caMode === 'monthly'}
              onClick={() => setCaMode('monthly')}
              className={`flex-1 sm:flex-initial min-h-[40px] px-4 py-2 rounded-lg text-xs sm:text-sm font-bold inline-flex items-center justify-center gap-2 transition-colors whitespace-nowrap ${
                caMode === 'monthly'
                  ? 'bg-slate-900 text-white shadow-xs'
                  : 'text-slate-700 hover:text-slate-900'
              }`}
            >
              <BookOpen className="w-4 h-4" aria-hidden="true" />
              <span>Monthly Compilation</span>
            </button>
          </div>

          <span className="text-xs font-medium text-slate-500">
            {caMode === 'daily'
              ? 'Grounded daily digest (PIB · The Hindu · Indian Express · RBI)'
              : 'Subject-wise monthly magazine (Top 8–10 developments)'}
          </span>
        </div>

        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div>
            <div className="flex items-center gap-1.5 text-xs font-semibold text-blue-700">
              <Globe className="w-3.5 h-3.5" aria-hidden="true" />
              <span>
                {caMode === 'daily'
                  ? `Daily CA Reader · ${formatFullDate(selectedDateISO)}`
                  : `Monthly Magazine · ${formatMonthFull(selectedMonthISO)}`}{' '}
                · {examConfig.label}
                {currentFeed && !currentFeed.isFallback
                  ? ` · ${formatCacheTimestamp(currentFeed.timestamp)}`
                  : ''}
              </span>
            </div>
            <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-slate-900 mt-1">
              {caMode === 'daily'
                ? 'Date-Wise Current Affairs Reader'
                : `${formatMonthChip(selectedMonthISO)} Subject-Wise Compilation`}
            </h1>
          </div>

          {/* Language Toggle, Listen Button & Owner Refresh */}
          <div className="flex flex-wrap items-center gap-2">
            <div
              role="group"
              aria-label="Current affairs language mode"
              className="inline-flex items-center p-1 rounded-xl bg-slate-100 border border-slate-200"
            >
              <button
                type="button"
                onClick={() => onChangeLanguage('en')}
                className={`min-h-[36px] px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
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
                className={`min-h-[36px] px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap inline-flex items-center gap-1.5 ${
                  language === 'te_en'
                    ? 'bg-indigo-700 text-white shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <Languages className="w-3.5 h-3.5" aria-hidden="true" />
                <span>తెలుగు</span>
              </button>
              <button
                type="button"
                onClick={() => onChangeLanguage('hi')}
                className={`min-h-[36px] px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
                  language === 'hi'
                    ? 'bg-amber-600 text-white shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                हिंदी
              </button>
            </div>

            <button
              type="button"
              disabled={!speechSupported || !visibleFeedItems.length || isLoadingFeed}
              onClick={handleListenNewsToggle}
              className={`min-h-[44px] px-3.5 py-2 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap transition-colors disabled:opacity-50 ${
                audioStatus === 'playing' || audioStatus === 'loading'
                  ? 'bg-slate-900 text-white'
                  : 'bg-blue-700 hover:bg-blue-800 text-white'
              }`}
            >
              {audioStatus === 'loading' ? (
                <>
                  <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                  <span>Preparing Voice...</span>
                </>
              ) : audioStatus === 'playing' ? (
                <>
                  <Pause className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Pause Audio</span>
                </>
              ) : (
                <>
                  <Headphones className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>
                    {audioStatus === 'paused'
                      ? 'Resume News Audio'
                      : caMode === 'daily'
                      ? "Listen to Today's News"
                      : 'Listen to Compilation'}
                  </span>
                </>
              )}
            </button>

            {isOwner && (
              <button
                type="button"
                disabled={isLoadingFeed}
                onClick={() => {
                  if (caMode === 'daily') {
                    void fetchDailyNews(selectedExam, selectedDateISO, true);
                  } else {
                    void fetchMonthlyCompilation(
                      selectedExam,
                      selectedMonthISO,
                      selectedMonthlySubject,
                      true
                    );
                  }
                }}
                aria-label={
                  caMode === 'daily'
                    ? "Refresh Today's News"
                    : 'Refresh Monthly Compilation'
                }
                title="Owner Pro: Re-fetch latest live updates"
                className="min-h-[40px] px-3 py-1.5 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 text-xs font-semibold text-slate-700 inline-flex items-center gap-1.5 whitespace-nowrap disabled:opacity-50"
              >
                <RefreshCw
                  className={`w-3.5 h-3.5 text-blue-700 ${isLoadingFeed ? 'animate-spin' : ''}`}
                  aria-hidden="true"
                />
                <span>
                  {caMode === 'daily' ? "Refresh Today's News" : 'Refresh Month'}
                </span>
              </button>
            )}
          </div>
        </div>

        {/* Date Bar (Daily News) OR Month Selector (Monthly Compilation) */}
        {caMode === 'daily' ? (
          <div className="space-y-1.5">
            <div className="text-xs font-semibold text-slate-600">
              Select News Date (Live Grounded Digest: PIB · The Hindu · Indian Express · RBI)
            </div>
            <div className="flex items-center gap-2 overflow-x-auto pb-1">
              {dateChips.map((chip) => {
                const active = chip.iso === selectedDateISO;
                const isCachedForDate = Boolean(
                  getCached(getCaStorageKey(chip.iso, selectedExam, language)) ||
                    getCached(getCaStorageKey(chip.iso, selectedExam, 'en'))
                );
                return (
                  <button
                    key={chip.iso}
                    type="button"
                    onClick={() => setSelectedDateISO(chip.iso)}
                    className={`min-h-[40px] px-3.5 py-2 rounded-xl text-xs font-semibold whitespace-nowrap shrink-0 transition-colors border inline-flex items-center gap-1.5 tabular-nums ${
                      active
                        ? 'bg-blue-700 border-blue-700 text-white'
                        : 'bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100'
                    }`}
                  >
                    <span>{chip.label}</span>
                    {isCachedForDate && !active && (
                      <span className="text-[10px] text-emerald-700 font-bold">
                        · Saved
                      </span>
                    )}
                  </button>
                );
              })}

              {/* Calendar Picker */}
              <label className="min-h-[40px] px-3 py-1.5 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 text-xs font-semibold text-slate-700 inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer">
                <Calendar className="w-3.5 h-3.5 text-blue-700" aria-hidden="true" />
                <input
                  type="date"
                  aria-label="Pick custom current affairs date"
                  value={selectedDateISO}
                  max={todayISO}
                  onChange={(e) => {
                    if (e.target.value) setSelectedDateISO(e.target.value);
                  }}
                  className="bg-transparent text-xs font-semibold text-slate-800 focus:outline-none tabular-nums cursor-pointer"
                />
              </label>
            </div>
          </div>
        ) : (
          <div className="space-y-1.5">
            <div className="text-xs font-semibold text-slate-600">
              Select Month for Subject-Wise Compilation Magazine
            </div>
            <div className="flex items-center gap-2 overflow-x-auto pb-1">
              {monthOptions.map((mOpt) => {
                const active = mOpt.monthISO === selectedMonthISO;
                const isCachedForMonth = Boolean(
                  getCached(
                    getMonthlyCaStorageKey(
                      mOpt.monthISO,
                      selectedMonthlySubject,
                      selectedExam
                    )
                  )
                );
                return (
                  <button
                    key={mOpt.monthISO}
                    type="button"
                    onClick={() => setSelectedMonthISO(mOpt.monthISO)}
                    className={`min-h-[40px] px-4 py-2 rounded-xl text-xs font-semibold whitespace-nowrap shrink-0 transition-colors border inline-flex items-center gap-1.5 tabular-nums ${
                      active
                        ? 'bg-blue-700 border-blue-700 text-white'
                        : 'bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100'
                    }`}
                  >
                    <span>{mOpt.label}</span>
                    {isCachedForMonth && !active && (
                      <span className="text-[10px] text-emerald-700 font-bold">
                        · Saved
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* Subject Filter Chips (5 for Daily, 6 for Monthly including AP/TS State Affairs) */}
        <div
          role="tablist"
          aria-label="Current Affairs subjects"
          className="flex items-center gap-2 overflow-x-auto pb-1 pt-1 border-t border-slate-100"
        >
          {(caMode === 'daily' ? DAILY_SUBJECT_CHIPS : MONTHLY_SUBJECT_CHIPS).map(
            (subject) => {
              const active =
                caMode === 'daily'
                  ? subject === selectedDailySubject
                  : subject === selectedMonthlySubject;
              return (
                <button
                  key={subject}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => {
                    if (caMode === 'daily') {
                      setSelectedDailySubject(subject as CurrentAffairsSubject);
                    } else {
                      setSelectedMonthlySubject(
                        subject as MonthlyCompilationSubject
                      );
                    }
                  }}
                  className={`min-h-[44px] px-4 py-2 rounded-xl text-xs sm:text-sm font-semibold whitespace-nowrap shrink-0 transition-colors border ${
                    active
                      ? 'bg-slate-900 border-slate-900 text-white'
                      : 'bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100'
                  }`}
                >
                  {subject}
                </button>
              );
            }
          )}
        </div>
      </section>

      {/* Active Audio Playback Strip when playing or paused */}
      {audioStatus !== 'idle' && (
        <section
          aria-label="News audio playback controls"
          className="sticky top-12 z-20 bg-slate-900 text-white rounded-2xl border border-slate-800 shadow-md p-3 sm:p-4 flex flex-wrap items-center justify-between gap-3"
        >
          <div className="flex items-center gap-2.5 min-w-0 flex-1">
            {audioStatus === 'loading' ? (
              <Loader2 className="w-4 h-4 animate-spin text-blue-300 shrink-0" aria-hidden="true" />
            ) : (
              <AudioWaveform status={audioStatus} barColorClass="text-blue-300 shrink-0" />
            )}
            <div className="min-w-0">
              <div className="text-xs font-bold text-white tabular-nums">
                {audioStatus === 'loading'
                  ? 'Preparing natural voice...'
                  : `Audio News Brief (${currentSegmentIndex + 1}/${speechSegments.length}) · ${playbackRate}x`}
              </div>
              <div className="text-[11px] text-slate-300 truncate">
                {activeNewsLabel}
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handleListenNewsToggle}
              className="min-h-[38px] px-3 py-1.5 rounded-xl bg-blue-600 hover:bg-blue-500 text-xs font-semibold inline-flex items-center gap-1.5"
            >
              {audioStatus === 'loading' ? (
                <>
                  <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                  <span>Loading</span>
                </>
              ) : audioStatus === 'playing' ? (
                <>
                  <Pause className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Pause</span>
                </>
              ) : (
                <>
                  <Play className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Resume</span>
                </>
              )}
            </button>

            <button
              type="button"
              onClick={stopSpeech}
              className="min-h-[38px] px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs font-semibold inline-flex items-center gap-1.5"
            >
              <Square className="w-3 h-3 fill-current" aria-hidden="true" />
              <span>Stop</span>
            </button>

            <div className="inline-flex items-center p-0.5 rounded-xl bg-slate-800 border border-slate-700">
              {SPEED_OPTIONS.map((spd) => (
                <button
                  key={spd}
                  type="button"
                  onClick={() => handleChangeSpeed(spd)}
                  className={`min-h-[32px] px-2.5 py-1 rounded-lg text-[11px] font-mono font-bold tabular-nums ${
                    playbackRate === spd
                      ? 'bg-white text-slate-900'
                      : 'text-slate-300 hover:text-white'
                  }`}
                >
                  {spd}x
                </button>
              ))}
            </div>
          </div>

          {audioNotice && (
            <div className="w-full pt-1">
              <AudioNoticeBanner
                notice={audioNotice}
                onRetry={() => regenerateAudio(speechSegments)}
                onDismiss={clearAudioNotice}
                dark
              />
            </div>
          )}
        </section>
      )}

      {audioStatus === 'idle' && audioNotice && (
        <AudioNoticeBanner
          notice={audioNotice}
          onRetry={() => regenerateAudio(speechSegments)}
          onDismiss={clearAudioNotice}
        />
      )}

      {(language === 'te_en' || language === 'hi') && isTranslatingFeed && (
        <div className="flex items-center gap-2 px-4 py-2.5 rounded-2xl bg-indigo-50 border border-indigo-200 text-xs font-semibold text-indigo-800">
          <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" aria-hidden="true" />
          <span>
            {language === 'hi'
              ? 'आज के समसामयिक समाचार का हिंदी में अनुवाद हो रहा है...'
              : 'నేటి కరెంట్ అఫైర్స్‌ను తెలుగులోకి అనువదిస్తోంది...'}
          </span>
        </div>
      )}

      {/* Loading / Translating Skeleton — never show untranslated English cards when తెలుగు or हिंदी is active & still translating */}
      {(isLoadingFeed && !currentFeed) ||
      ((language === 'te_en' || language === 'hi') &&
        isTranslatingFeed &&
        visibleFeedItems.length > 0 &&
        itemsNeedTranslation(visibleFeedItems, language)) ? (
        <div className="space-y-4">
          {[1, 2, 3, 4, 5].map((idx) => (
            <div
              key={idx}
              className="bg-white border border-slate-200 rounded-2xl p-5 space-y-3 animate-pulse"
            >
              <div className="h-3.5 w-44 bg-slate-200 rounded" />
              <div className="h-5 w-3/4 bg-slate-200 rounded" />
              <div className="h-16 w-full bg-slate-100 rounded-xl" />
              <div className="h-10 w-full bg-blue-50/70 rounded-xl" />
              <div className="h-14 w-full bg-slate-100 rounded-xl" />
            </div>
          ))}
        </div>
      ) : currentFeed && currentFeed.items.length > 0 ? (
        <div
          className={`space-y-4 transition-opacity ${
            isLoadingFeed ? 'opacity-60 pointer-events-none' : 'opacity-100'
          }`}
        >
          {visibleFeedItems.length === 0 ? (
            <section className="bg-white border border-slate-200 rounded-2xl p-6 text-center space-y-3">
              <div className="text-sm font-bold text-slate-900">
                No {selectedDailySubject} headlines in {formatShortDate(selectedDateISO)}&apos;s digest — {currentFeed.items.length} updates available across other subjects.
              </div>
              <button
                type="button"
                onClick={() => setSelectedDailySubject('All Subjects')}
                className="min-h-[40px] px-4 py-2 rounded-xl bg-blue-700 hover:bg-blue-800 text-white text-xs font-semibold inline-flex items-center gap-2"
              >
                <span>Show All Subjects ({currentFeed.items.length})</span>
              </button>
            </section>
          ) : (
            visibleFeedItems.map((item, idx) => {
            const coreEvents =
              language === 'te_en'
                ? item.coreEventTeEn
                : language === 'hi' && Array.isArray(item.coreEventHi) && item.coreEventHi.length > 0
                ? item.coreEventHi
                : item.coreEventEn;
            const prelimsFacts =
              language === 'te_en'
                ? item.prelimsFactSheetTeEn
                : language === 'hi' && Array.isArray(item.prelimsFactSheetHi) && item.prelimsFactSheetHi.length > 0
                ? item.prelimsFactSheetHi
                : item.prelimsFactSheetEn;
            const prelimsTraps =
              language === 'te_en'
                ? item.prelimsTrapsTeEn || item.prelimsTrapsEn || []
                : language === 'hi'
                ? item.prelimsTrapsHi || item.prelimsTrapsEn || []
                : item.prelimsTrapsEn || [];
            const examTakeaway =
              language === 'te_en'
                ? item.examTakeawayTeEn
                : language === 'hi' && item.examTakeawayHi
                ? item.examTakeawayHi
                : item.examTakeawayEn;
            const mainsPoints =
              language === 'te_en'
                ? item.mainsPointsTeEn || item.mainsPointsEn || []
                : language === 'hi'
                ? item.mainsPointsHi || item.mainsPointsEn || []
                : item.mainsPointsEn || [];
            const fallbackFeedSrc =
              currentFeed.sources && currentFeed.sources.length > 0
                ? currentFeed.sources[idx % currentFeed.sources.length]
                : undefined;
            const resolvedSourceUrl = item.sourceUrl || fallbackFeedSrc?.uri;
            const resolvedDomainLabel = extractDomainLabel(
              resolvedSourceUrl,
              item.sourceTitle || fallbackFeedSrc?.title || item.sourceName
            );

            const k1 = `${item.id}::1`;
            const k2 = `${item.id}::2`;
            const k3 = `${item.id}::3`;
            const k4 = `${item.id}::4`;

            const open1 = Boolean(expandedBlocks[k1]);
            const open2 = Boolean(expandedBlocks[k2]);
            const open3 = Boolean(expandedBlocks[k3]);
            const open4 = Boolean(expandedBlocks[k4]);

            const displayHeadline =
              language === 'te_en'
                ? item.headlineTeEn || item.headline
                : language === 'hi'
                ? item.headlineHi || item.headline
                : item.headline;
            const displayStaticLink =
              language === 'te_en'
                ? item.staticSyllabusLinkTeEn || item.staticSyllabusLink
                : language === 'hi'
                ? item.staticSyllabusLinkHi || item.staticSyllabusLink
                : item.staticSyllabusLink;

            return (
              <article
                key={item.id}
                className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-6 space-y-3"
              >
                {/* Clean Metadata, Published Date Badge, Clickable Verify Source Link & Headline */}
                <div className="space-y-1.5 pb-1">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500 tabular-nums">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono font-semibold text-slate-900">
                        {String(idx + 1).padStart(2, '0')}
                      </span>
                      <span className="inline-flex items-center px-2 py-0.5 rounded-md bg-emerald-50 border border-emerald-200 text-[11px] font-semibold text-emerald-800">
                        Published:{' '}
                        {caMode === 'daily'
                          ? item.date || formatFullDate(selectedDateISO)
                          : item.date}
                      </span>
                      <span className="font-medium text-indigo-700">
                        {item.subject || (activeSubject === 'All Subjects' ? 'General Studies' : activeSubject)}
                      </span>
                    </div>
                    {resolvedSourceUrl && (
                      <a
                        href={resolvedSourceUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        title={`Verify source on ${resolvedDomainLabel}`}
                        className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-blue-50 hover:bg-blue-100 border border-blue-200 text-[11px] font-semibold text-blue-800 transition-colors max-w-[280px]"
                      >
                        <Link2 className="w-3 h-3 shrink-0 text-blue-700" aria-hidden="true" />
                        <span className="truncate">
                          Verify Source: {resolvedDomainLabel}
                        </span>
                        <ExternalLink className="w-3 h-3 shrink-0 text-blue-700" aria-hidden="true" />
                      </a>
                    )}
                  </div>
                  <h2 className="text-base sm:text-lg font-bold text-slate-900 leading-snug">
                    {displayHeadline}
                  </h2>
                </div>

                {/* BLOCK 1: Core Event (Heading-Only Accordion) */}
                <div className="rounded-xl border border-slate-200 bg-slate-50/50 overflow-hidden">
                  <button
                    type="button"
                    aria-expanded={open1}
                    onClick={() => toggleBlock(k1)}
                    className="w-full min-h-[48px] px-4 py-3 flex items-center justify-between gap-3 text-left hover:bg-slate-50 transition-colors"
                  >
                    <span className="inline-flex items-center gap-2.5 text-sm font-bold text-slate-900">
                      <Globe className="w-4 h-4 text-indigo-700 shrink-0" aria-hidden="true" />
                      <span>1. Core Event</span>
                    </span>
                    <ChevronDown
                      className={`w-4 h-4 text-slate-400 shrink-0 transition-transform duration-200 ${
                        open1 ? 'rotate-180 text-indigo-700' : ''
                      }`}
                      aria-hidden="true"
                    />
                  </button>
                  <div
                    className="sankalp-accordion"
                    data-open={open1}
                    aria-hidden={!open1}
                  >
                    <div className="sankalp-accordion-inner">
                      <div className="px-4 pb-4 pt-1 border-t border-slate-200/70 bg-white">
                        <ul className="space-y-1.5 pt-2">
                          {coreEvents.map((pt, bIdx) => (
                            <li
                              key={bIdx}
                              className="flex items-start gap-2 text-sm sm:text-[15px] text-slate-800 leading-relaxed"
                            >
                              <span
                                aria-hidden="true"
                                className="font-mono text-xs font-bold text-indigo-700 mt-1 shrink-0"
                              >
                                •
                              </span>
                              <span>{pt}</span>
                            </li>
                          ))}
                        </ul>
                      </div>
                    </div>
                  </div>
                </div>

                {/* BLOCK 2: Static Syllabus Linkage (Heading-Only Accordion) */}
                <div className="rounded-xl border border-indigo-200/80 bg-indigo-50/40 overflow-hidden">
                  <button
                    type="button"
                    aria-expanded={open2}
                    onClick={() => toggleBlock(k2)}
                    className="w-full min-h-[48px] px-4 py-3 flex items-center justify-between gap-3 text-left hover:bg-indigo-50/70 transition-colors"
                  >
                    <span className="inline-flex items-center gap-2.5 text-sm font-bold text-indigo-950">
                      <BookMarked className="w-4 h-4 text-indigo-700 shrink-0" aria-hidden="true" />
                      <span>2. Static Syllabus Linkage</span>
                    </span>
                    <ChevronDown
                      className={`w-4 h-4 text-indigo-400 shrink-0 transition-transform duration-200 ${
                        open2 ? 'rotate-180 text-indigo-700' : ''
                      }`}
                      aria-hidden="true"
                    />
                  </button>
                  <div
                    className="sankalp-accordion"
                    data-open={open2}
                    aria-hidden={!open2}
                  >
                    <div className="sankalp-accordion-inner">
                      <div className="px-4 pb-3.5 pt-2.5 border-t border-indigo-200/70 bg-white text-sm font-semibold text-indigo-900">
                        {displayStaticLink}
                      </div>
                    </div>
                  </div>
                </div>

                {/* BLOCK 3: Prelims Edge & Traps (Heading-Only Accordion) */}
                <div className="rounded-xl border border-amber-200/80 bg-amber-50/35 overflow-hidden">
                  <button
                    type="button"
                    aria-expanded={open3}
                    onClick={() => toggleBlock(k3)}
                    className="w-full min-h-[48px] px-4 py-3 flex items-center justify-between gap-3 text-left hover:bg-amber-50/60 transition-colors"
                  >
                    <span className="inline-flex items-center gap-2.5 text-sm font-bold text-amber-950">
                      <FileSpreadsheet className="w-4 h-4 text-amber-700 shrink-0" aria-hidden="true" />
                      <span>3. Prelims Edge &amp; Traps</span>
                    </span>
                    <ChevronDown
                      className={`w-4 h-4 text-amber-500 shrink-0 transition-transform duration-200 ${
                        open3 ? 'rotate-180 text-amber-800' : ''
                      }`}
                      aria-hidden="true"
                    />
                  </button>
                  <div
                    className="sankalp-accordion"
                    data-open={open3}
                    aria-hidden={!open3}
                  >
                    <div className="sankalp-accordion-inner">
                      <div className="px-4 pb-4 pt-1 border-t border-amber-200/70 bg-white space-y-3">
                        <ul className="space-y-1.5 pt-2">
                          {prelimsFacts.map((fact, fIdx) => (
                            <li
                              key={fIdx}
                              className="flex items-start gap-2 text-xs sm:text-sm text-slate-800 leading-relaxed"
                            >
                              <span
                                aria-hidden="true"
                                className="font-mono text-xs font-bold text-amber-700 mt-0.5 shrink-0"
                              >
                                ▸
                              </span>
                              <span>{fact}</span>
                            </li>
                          ))}
                        </ul>
                        {prelimsTraps.length > 0 && (
                          <div className="rounded-lg bg-amber-50/80 border border-amber-200 p-3 space-y-1.5">
                            <div className="text-[11px] font-bold uppercase tracking-wide text-amber-900">
                              Examiner Traps to Watch
                            </div>
                            <ul className="space-y-1">
                              {prelimsTraps.map((trap, tIdx) => (
                                <li
                                  key={tIdx}
                                  className="flex items-start gap-2 text-xs text-amber-950 leading-relaxed"
                                >
                                  <span aria-hidden="true" className="font-bold text-amber-700 shrink-0">
                                    •
                                  </span>
                                  <span>{trap}</span>
                                </li>
                              ))}
                            </ul>
                          </div>
                        )}
                      </div>
                    </div>
                  </div>
                </div>

                {/* BLOCK 4: Mains Answer-Writing Blueprint (Heading-Only Accordion) */}
                <div className="rounded-xl border border-emerald-200/80 bg-emerald-50/35 overflow-hidden">
                  <button
                    type="button"
                    aria-expanded={open4}
                    onClick={() => toggleBlock(k4)}
                    className="w-full min-h-[48px] px-4 py-3 flex items-center justify-between gap-3 text-left hover:bg-emerald-50/60 transition-colors"
                  >
                    <span className="inline-flex items-center gap-2.5 text-sm font-bold text-emerald-950">
                      <Lightbulb className="w-4 h-4 text-emerald-700 shrink-0" aria-hidden="true" />
                      <span>4. Mains Answer-Writing Blueprint</span>
                    </span>
                    <ChevronDown
                      className={`w-4 h-4 text-emerald-500 shrink-0 transition-transform duration-200 ${
                        open4 ? 'rotate-180 text-emerald-800' : ''
                      }`}
                      aria-hidden="true"
                    />
                  </button>
                  <div
                    className="sankalp-accordion"
                    data-open={open4}
                    aria-hidden={!open4}
                  >
                    <div className="sankalp-accordion-inner">
                      <div className="px-4 pb-4 pt-2.5 border-t border-emerald-200/70 bg-white space-y-2.5">
                        <p className="text-xs sm:text-sm text-slate-800 leading-relaxed">
                          {examTakeaway}
                        </p>
                        {mainsPoints.length > 0 && (
                          <ul className="space-y-1.5 pt-1 border-t border-slate-100">
                            {mainsPoints.map((mp, mIdx) => (
                              <li
                                key={mIdx}
                                className="flex items-start gap-2 text-xs sm:text-sm text-emerald-950 leading-relaxed"
                              >
                                <span
                                  aria-hidden="true"
                                  className="font-mono text-xs font-bold text-emerald-700 mt-0.5 shrink-0"
                                >
                                  •
                                </span>
                                <span>{mp}</span>
                              </li>
                            ))}
                          </ul>
                        )}
                      </div>
                    </div>
                  </div>
                </div>
              </article>
            );
          })
          )}

          {/* Grounding Sources */}
          {currentFeed.sources.length > 0 && (
            <div className="bg-white border border-slate-200 rounded-2xl p-4 space-y-2">
              <div className="flex items-center gap-1.5 text-xs font-bold text-slate-800">
                <Globe className="w-3.5 h-3.5 text-blue-700" aria-hidden="true" />
                <span>Verified Sources</span>
              </div>
              <div className="flex flex-wrap gap-2">
                {currentFeed.sources.map((src, sIdx) => (
                  <a
                    key={`${src.uri}-${sIdx}`}
                    href={src.uri}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-50 border border-slate-200 hover:border-blue-300 text-xs text-blue-700 font-medium"
                  >
                    <span className="truncate max-w-[220px]">{src.title}</span>
                    <ExternalLink className="w-3 h-3 shrink-0" aria-hidden="true" />
                  </a>
                ))}
              </div>
            </div>
          )}

          {/* Subject CA Quiz CTA */}
          <div className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <div className="text-sm font-bold text-slate-900">
                Ready to test {activePeriodLabel} {activeSubject} updates?
              </div>
              <div className="text-xs text-slate-600 mt-0.5">
                5 targeted MCQs · {examConfig.label} ({examConfig.negativeRatioLabel}) negative marking
              </div>
            </div>

            <button
              type="button"
              disabled={isGeneratingQuiz || isLoadingFeed}
              onClick={() => void handleStartSubjectQuiz(false)}
              className="min-h-[48px] px-5 py-2.5 rounded-xl bg-blue-700 hover:bg-blue-800 disabled:opacity-60 text-white text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors whitespace-nowrap shrink-0"
            >
              {isGeneratingQuiz ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                  <span>Building 5-Q Quiz...</span>
                </>
              ) : (
                <>
                  <Play className="w-4 h-4" aria-hidden="true" />
                  <span>Take Subject CA Quiz (5 Qs)</span>
                </>
              )}
            </button>
          </div>
        </div>
      ) : (
        <section className="bg-white border border-slate-200 rounded-2xl p-6 text-center space-y-3">
          <div className="text-sm font-bold text-slate-900">
            {feedErrors[cacheKey] ||
              `No live-grounded ${activeSubject} updates loaded for ${activePeriodLabel} yet.`}
          </div>
          {feedErrorReasons[cacheKey] && (
            <p className="text-xs text-slate-500 font-mono max-w-lg mx-auto break-words">
              {feedErrorReasons[cacheKey]}
            </p>
          )}
          <p className="text-xs text-slate-600 max-w-lg mx-auto">
            Verified live news from PIB, The Hindu, Indian Express, and RBI is shown here.
          </p>
          <button
            type="button"
            disabled={isLoadingFeed}
            onClick={() => {
              if (caMode === 'daily') {
                void fetchDailyNews(selectedExam, selectedDateISO, true);
              } else {
                void fetchMonthlyCompilation(
                  selectedExam,
                  selectedMonthISO,
                  selectedMonthlySubject,
                  true
                );
              }
            }}
            className="min-h-[42px] px-4 py-2 rounded-xl bg-blue-700 hover:bg-blue-800 text-white text-xs sm:text-sm font-semibold inline-flex items-center gap-2 disabled:opacity-60"
          >
            <RefreshCw className={`w-4 h-4 ${isLoadingFeed ? 'animate-spin' : ''}`} aria-hidden="true" />
            <span>Retry Live Grounded Search</span>
          </button>
        </section>
      )}
    </div>
  );
};
