import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  BookMarked,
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
  MinusCircle,
  Pause,
  Play,
  RefreshCw,
  RotateCcw,
  Square,
  Volume2,
  XCircle,
} from 'lucide-react';
import { FALLBACK_CA_BY_SUBJECT } from '../data/currentAffairsFallback';
import { EXAM_CONFIGS } from '../data/exams';
import {
  CurrentAffairsItem,
  CurrentAffairsSubject,
  ExamId,
  GroundingSource,
  NoteLanguage,
  QuizPack,
  QuizQuestion,
  TestAttemptResult,
} from '../types';
import { NarrationSegment, useAudioNarrator } from '../utils/audioEngine';
import { formatCacheTimestamp, getCached, setCached } from '../utils/cache';
import {
  DAILY_CA_CACHE_VERSION,
  PROD_CACHE_VERSION,
  generateReliableAI,
  hasGenuineTeluguScript,
  translateSectionToTelugu,
} from '../utils/geminiService';

const SUBJECT_CHIPS: CurrentAffairsSubject[] = [
  'Polity & Governance',
  'Economy & Banking',
  'Science & Tech',
  'Environment & Geography',
  'International Relations',
];

const SUBJECT_KEY_SLUG: Record<CurrentAffairsSubject, string> = {
  'Polity & Governance': 'Polity',
  'Economy & Banking': 'Economy',
  'Science & Tech': 'ScienceTech',
  'Environment & Geography': 'EnvGeo',
  'International Relations': 'IR',
};

const SPEED_OPTIONS = [1, 1.25, 1.5] as const;

interface CachedSubjectFeed {
  items: CurrentAffairsItem[];
  sources: GroundingSource[];
  timestamp: number;
  isFallback?: boolean;
}

interface CurrentAffairsTabProps {
  selectedExam: ExamId;
  language: NoteLanguage;
  onChangeLanguage: (lang: NoteLanguage) => void;
  onSaveResult: (result: TestAttemptResult) => void;
  accessToken?: string | null;
  isOwner?: boolean;
}

function getLocalTodayISO(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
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

function getCaStorageKey(
  dateISO: string,
  subject: CurrentAffairsSubject,
  exam: ExamId
): string {
  return `ca_${dateISO}_${SUBJECT_KEY_SLUG[subject]}_${exam}_${DAILY_CA_CACHE_VERSION}`;
}

function getCaQuizStorageKey(
  dateISO: string,
  subject: CurrentAffairsSubject,
  exam: ExamId
): string {
  return `ca_quiz_${dateISO}_${SUBJECT_KEY_SLUG[subject]}_${exam}_${PROD_CACHE_VERSION}`;
}

function buildFallbackQuizFromItems(
  exam: ExamId,
  subject: CurrentAffairsSubject,
  dateISO: string,
  items: CurrentAffairsItem[]
): QuizPack {
  return {
    id: 'current_affairs',
    title: `${subject} CA Quiz (5 Qs) — ${formatShortDate(dateISO)}`,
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
  accessToken,
  isOwner = false,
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

  const [selectedDateISO, setSelectedDateISO] = useState<string>(todayISO);
  const [selectedSubject, setSelectedSubject] = useState<CurrentAffairsSubject>(
    'Polity & Governance'
  );
  const [feedCache, setFeedCache] = useState<Record<string, CachedSubjectFeed>>(
    {}
  );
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
  const inFlightQuizTranslateRef = useRef<Set<string>>(new Set());

  const {
    audioStatus,
    playbackRate,
    currentSegmentIndex,
    speechSupported,
    togglePlayPause,
    stop: stopSpeech,
    changeSpeed,
  } = useAudioNarrator(language);

  const examConfig = EXAM_CONFIGS[selectedExam];
  const cacheKey = `${selectedExam}::${selectedDateISO}::${selectedSubject}`;
  const currentFeed = feedCache[cacheKey];

  // Stop speech & collapse accordions when switching date/subject/exam/language
  useEffect(() => {
    stopSpeech();
    setExpandedBlocks({});
  }, [selectedDateISO, selectedSubject, selectedExam, language, stopSpeech]);

  useEffect(() => {
    return () => {
      abortRef.current?.abort();
    };
  }, []);

  const fetchSubjectNews = useCallback(
    async (
      exam: ExamId,
      dateISO: string,
      subject: CurrentAffairsSubject,
      forceRefresh = false
    ) => {
      const memKey = `${exam}::${dateISO}::${subject}`;
      const storageKey = getCaStorageKey(dateISO, subject, exam);
      const subjectSlug = subject.toLowerCase().replace(/[^a-z0-9]+/g, '_');
      const cloudCacheKey = `${dateISO}_${exam}_${subjectSlug}_${DAILY_CA_CACHE_VERSION}`;

      if (!forceRefresh) {
        const stored = getCached<{
          items: CurrentAffairsItem[];
          sources: GroundingSource[];
        }>(storageKey);
        if (stored?.data?.items && stored.data.items.length > 0) {
          setFeedCache((prev) => ({
            ...prev,
            [memKey]: {
              items: stored.data.items,
              sources: stored.data.sources || [],
              timestamp: stored.timestamp,
              isFallback: false,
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

      try {
        const result = await generateReliableAI<{
          items: CurrentAffairsItem[];
          sources: GroundingSource[];
        }>({
          cacheKey: storageKey,
          cloudCacheKey,
          contentType: 'current_affairs',
          endpoint: '/api/current-affairs/fetch',
          body: { examId: exam, subject, dateISO },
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
          fallbackValue: () => {
            const fb = FALLBACK_CA_BY_SUBJECT[subject];
            return {
              items: fb.items.map((item) => ({
                ...item,
                date: formatShortDate(dateISO),
              })),
              sources: fb.sources,
            };
          },
        });

        setCached(storageKey, result.data);
        setFeedCache((prev) => ({
          ...prev,
          [memKey]: {
            ...result.data,
            timestamp: result.timestamp,
            isFallback: false,
          },
        }));
      } catch (err: unknown) {
        if (err instanceof Error && err.name === 'AbortError') return;
        const fb = FALLBACK_CA_BY_SUBJECT[subject];
        const builtinData = {
          items: fb.items.map((item) => ({
            ...item,
            date: formatShortDate(dateISO),
          })),
          sources: fb.sources,
        };
        setFeedCache((prev) => ({
          ...prev,
          [memKey]: {
            ...builtinData,
            timestamp: Date.now(),
            isFallback: false,
          },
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
    void fetchSubjectNews(selectedExam, selectedDateISO, selectedSubject, false);
  }, [selectedExam, selectedDateISO, selectedSubject, fetchSubjectNews]);

  // Auto-translate CA items into Telugu Akademi script (_te_v8) whenever Telugu mode is selected
  useEffect(() => {
    if (
      language !== 'te_en' ||
      !currentFeed?.items?.length ||
      isLoadingFeed
    ) {
      return;
    }

    const teSample = currentFeed.items
      .map((i) => [
        ...(i.coreEventTeEn || []),
        ...(i.prelimsFactSheetTeEn || []),
        ...(i.prelimsTrapsTeEn || []),
        ...(i.mainsPointsTeEn || []),
        i.examTakeawayTeEn || '',
      ])
      .flat()
      .join(' ');
    if (hasGenuineTeluguScript(teSample)) return;
    if (inFlightCaTranslateRef.current.has(cacheKey)) return;

    inFlightCaTranslateRef.current.add(cacheKey);
    setIsTranslatingFeed(true);

    const chunk = currentFeed.items.map((item) => ({
      id: item.id,
      headline: item.headline,
      staticSyllabusLink: item.staticSyllabusLink,
      coreEventTeEn: item.coreEventEn,
      prelimsFactSheetTeEn: item.prelimsFactSheetEn,
      prelimsTrapsTeEn: item.prelimsTrapsEn || [],
      examTakeawayTeEn: item.examTakeawayEn,
      mainsPointsTeEn: item.mainsPointsEn || [],
    }));

    void translateSectionToTelugu<typeof chunk>({
      cacheKey: `ca_${selectedExam}_${selectedDateISO}_${SUBJECT_KEY_SLUG[selectedSubject]}_${DAILY_CA_CACHE_VERSION}`,
      sectionName: `${selectedSubject} Daily Current Affairs`,
      payload: chunk,
      accessToken,
    })
      .then((translated) => {
        if (!Array.isArray(translated)) return;
        if (!hasGenuineTeluguScript(JSON.stringify(translated))) return;

        setFeedCache((prev) => {
          const existing = prev[cacheKey];
          if (!existing) return prev;
          const mergedItems = existing.items.map((orig, idx) => {
            const tr = translated[idx];
            if (!tr) return orig;
            return {
              ...orig,
              coreEventTeEn: Array.isArray(tr.coreEventTeEn)
                ? tr.coreEventTeEn
                : orig.coreEventTeEn,
              prelimsFactSheetTeEn: Array.isArray(tr.prelimsFactSheetTeEn)
                ? tr.prelimsFactSheetTeEn
                : orig.prelimsFactSheetTeEn,
              prelimsTrapsTeEn:
                Array.isArray(tr.prelimsTrapsTeEn) && tr.prelimsTrapsTeEn.length > 0
                  ? tr.prelimsTrapsTeEn
                  : orig.prelimsTrapsTeEn,
              examTakeawayTeEn:
                typeof tr.examTakeawayTeEn === 'string' &&
                tr.examTakeawayTeEn.trim()
                  ? tr.examTakeawayTeEn
                  : orig.examTakeawayTeEn,
              mainsPointsTeEn:
                Array.isArray(tr.mainsPointsTeEn) && tr.mainsPointsTeEn.length > 0
                  ? tr.mainsPointsTeEn
                  : orig.mainsPointsTeEn,
            };
          });
          const storageKey = getCaStorageKey(
            selectedDateISO,
            selectedSubject,
            selectedExam
          );
          setCached(storageKey, {
            items: mergedItems,
            sources: existing.sources,
          });
          return {
            ...prev,
            [cacheKey]: {
              ...existing,
              items: mergedItems,
            },
          };
        });
      })
      .finally(() => {
        inFlightCaTranslateRef.current.delete(cacheKey);
        setIsTranslatingFeed(false);
      });
  }, [
    language,
    currentFeed,
    isLoadingFeed,
    cacheKey,
    selectedExam,
    selectedDateISO,
    selectedSubject,
    accessToken,
  ]);

  // Build spoken-style broadcast segments for "Listen to Today's News"
  const speechSegments: NarrationSegment[] = useMemo(() => {
    if (!currentFeed?.items?.length) return [];
    return currentFeed.items.map((item, idx) => {
      const events = language === 'te_en' ? item.coreEventTeEn : item.coreEventEn;
      const facts =
        language === 'te_en'
          ? item.prelimsFactSheetTeEn
          : item.prelimsFactSheetEn;
      const traps =
        language === 'te_en'
          ? item.prelimsTrapsTeEn || item.prelimsTrapsEn || []
          : item.prelimsTrapsEn || [];
      const takeaway =
        language === 'te_en' ? item.examTakeawayTeEn : item.examTakeawayEn;
      const mainsPts =
        language === 'te_en'
          ? item.mainsPointsTeEn || item.mainsPointsEn || []
          : item.mainsPointsEn || [];

      const body = [
        `News ${idx + 1}: ${item.headline}.`,
        `Core Event: ${events.join(' ')}`,
        `Static Syllabus Linkage: ${item.staticSyllabusLink}.`,
        `Prelims Edge & Traps: ${[...facts, ...traps].join(' ')}`,
        `Mains Answer-Writing Blueprint: ${[takeaway, ...mainsPts].filter(Boolean).join(' ')}`,
      ].join(' ');

      return {
        label: `Item ${idx + 1}: ${item.headline}`,
        text: body,
      };
    });
  }, [currentFeed, language]);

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
    if (!currentFeed || currentFeed.items.length === 0) return;

    const quizStorageKey = getCaQuizStorageKey(
      selectedDateISO,
      selectedSubject,
      selectedExam
    );
    const subjectSlug = selectedSubject.toLowerCase().replace(/[^a-z0-9]+/g, '_');
    const cloudCacheKey = `ca_quiz_v8_${selectedExam}_${selectedDateISO}_${subjectSlug}_${PROD_CACHE_VERSION}`;

    setIsGeneratingQuiz(true);

    try {
      const result = await generateReliableAI<{ pack: QuizPack }>({
        cacheKey: quizStorageKey,
        cloudCacheKey,
        contentType: 'test_series',
        endpoint: '/api/current-affairs/quiz',
        body: {
          examId: selectedExam,
          subject: selectedSubject,
          items: currentFeed.items,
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
            selectedSubject,
            selectedDateISO,
            currentFeed.items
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

  // Auto-translate active CA quiz into Telugu when language === 'te_en'
  useEffect(() => {
    if (language !== 'te_en' || !activeQuiz || !activeQuiz.questions.length) {
      return;
    }
    const quizIdKey = `${activeQuiz.title}::${selectedExam}`;
    if (hasGenuineTeluguScript(JSON.stringify(activeQuiz.questions))) return;
    if (inFlightQuizTranslateRef.current.has(quizIdKey)) return;

    inFlightQuizTranslateRef.current.add(quizIdKey);
    const chunk = activeQuiz.questions.map((q) => ({
      id: q.id,
      category: q.category,
      question: q.question,
      options: q.options,
      explanation: q.explanation,
    }));

    void translateSectionToTelugu<typeof chunk>({
      cacheKey: `ca_quiz_${selectedExam}_${selectedDateISO}_${SUBJECT_KEY_SLUG[selectedSubject]}_${PROD_CACHE_VERSION}`,
      sectionName: `${selectedSubject} CA Quiz`,
      payload: chunk,
      accessToken,
    })
      .then((translated) => {
        if (!Array.isArray(translated)) return;
        if (!hasGenuineTeluguScript(JSON.stringify(translated))) return;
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
    selectedDateISO,
    selectedSubject,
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
      {/* Top Reader Header, Language Toggle, Listen Button & Date Selector */}
      <section className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-6 space-y-4">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div>
            <div className="flex items-center gap-1.5 text-xs font-semibold text-blue-700">
              <Globe className="w-3.5 h-3.5" aria-hidden="true" />
              <span>
                Daily CA Reader · {formatFullDate(selectedDateISO)} ·{' '}
                {examConfig.label}
                {currentFeed && !currentFeed.isFallback
                  ? ` · ${formatCacheTimestamp(currentFeed.timestamp)}`
                  : ''}
              </span>
            </div>
            <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-slate-900 mt-1">
              Date-Wise Current Affairs Reader
            </h1>
          </div>

          {/* Language Toggle, Listen to Today's News & Refresh */}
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
                English
              </button>
              <button
                type="button"
                onClick={() => onChangeLanguage('te_en')}
                className={`min-h-[36px] px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap inline-flex items-center gap-1.5 ${
                  language === 'te_en'
                    ? 'bg-blue-700 text-white shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <Languages className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Simple Telugu-English Mix</span>
              </button>
            </div>

            <button
              type="button"
              disabled={!speechSupported || !currentFeed?.items?.length || isLoadingFeed}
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
                      : "Listen to Today's News"}
                  </span>
                </>
              )}
            </button>

            {isOwner && (
              <button
                type="button"
                disabled={isLoadingFeed}
                onClick={() =>
                  void fetchSubjectNews(
                    selectedExam,
                    selectedDateISO,
                    selectedSubject,
                    true
                  )
                }
                aria-label="Refresh Today's News"
                title="Owner Pro: Re-fetch latest evening PIB, The Hindu, Indian Express & RBI updates"
                className="min-h-[40px] px-3 py-1.5 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 text-xs font-semibold text-slate-700 inline-flex items-center gap-1.5 whitespace-nowrap disabled:opacity-50"
              >
                <RefreshCw
                  className={`w-3.5 h-3.5 text-blue-700 ${isLoadingFeed ? 'animate-spin' : ''}`}
                  aria-hidden="true"
                />
                <span>Refresh Today&apos;s News</span>
              </button>
            )}
          </div>
        </div>

        {/* Horizontal Date Selector Bar + Calendar Picker */}
        <div className="space-y-1.5">
          <div className="text-xs font-semibold text-slate-600">
            Select News Date (PIB · The Hindu · Indian Express · RBI · Editorials)
          </div>
          <div className="flex items-center gap-2 overflow-x-auto pb-1">
            {dateChips.map((chip) => {
              const active = chip.iso === selectedDateISO;
              const isCachedForDate = Boolean(
                getCached(getCaStorageKey(chip.iso, selectedSubject, selectedExam))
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

        {/* 5 Subject Category Chips */}
        <div
          role="tablist"
          aria-label="Current Affairs subjects"
          className="flex items-center gap-2 overflow-x-auto pb-1 pt-1 border-t border-slate-100"
        >
          {SUBJECT_CHIPS.map((subject) => {
            const active = subject === selectedSubject;
            return (
              <button
                key={subject}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setSelectedSubject(subject)}
                className={`min-h-[44px] px-4 py-2 rounded-xl text-xs sm:text-sm font-semibold whitespace-nowrap shrink-0 transition-colors border ${
                  active
                    ? 'bg-slate-900 border-slate-900 text-white'
                    : 'bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100'
                }`}
              >
                {subject}
              </button>
            );
          })}
        </div>
      </section>

      {/* Active Audio Playback Strip when playing or paused */}
      {audioStatus !== 'idle' && (
        <section
          aria-label="News audio playback controls"
          className="sticky top-12 z-20 bg-slate-900 text-white rounded-2xl border border-slate-800 shadow-md p-3 sm:p-4 flex flex-wrap items-center justify-between gap-3"
        >
          <div className="flex items-center gap-2.5 min-w-0 flex-1">
            <Volume2 className="w-4 h-4 text-blue-300 shrink-0" aria-hidden="true" />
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
        </section>
      )}

      {language === 'te_en' && isTranslatingFeed && (
        <div className="flex items-center gap-2 px-4 py-2.5 rounded-2xl bg-indigo-50 border border-indigo-200 text-xs font-semibold text-indigo-800">
          <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" aria-hidden="true" />
          <span>నేటి కరెంట్ అఫైర్స్‌ను తెలుగులోకి అనువదిస్తోంది...</span>
        </div>
      )}

      {/* Loading Skeleton */}
      {isLoadingFeed && !currentFeed ? (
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
          {currentFeed.items.map((item, idx) => {
            const coreEvents =
              language === 'te_en' ? item.coreEventTeEn : item.coreEventEn;
            const prelimsFacts =
              language === 'te_en'
                ? item.prelimsFactSheetTeEn
                : item.prelimsFactSheetEn;
            const prelimsTraps =
              language === 'te_en'
                ? item.prelimsTrapsTeEn || item.prelimsTrapsEn || []
                : item.prelimsTrapsEn || [];
            const examTakeaway =
              language === 'te_en'
                ? item.examTakeawayTeEn
                : item.examTakeawayEn;
            const mainsPoints =
              language === 'te_en'
                ? item.mainsPointsTeEn || item.mainsPointsEn || []
                : item.mainsPointsEn || [];
            const fallbackFeedSrc =
              currentFeed.sources && currentFeed.sources.length > 0
                ? currentFeed.sources[idx % currentFeed.sources.length]
                : undefined;
            const resolvedSourceUrl = item.sourceUrl || fallbackFeedSrc?.uri;
            const resolvedSourceTitle =
              item.sourceTitle ||
              fallbackFeedSrc?.title ||
              (item.sourceName
                ? item.sourceName.replace(/^(?:verify\s*)?source:\s*/i, '')
                : 'Verified Web Source');

            const k1 = `${item.id}::1`;
            const k2 = `${item.id}::2`;
            const k3 = `${item.id}::3`;
            const k4 = `${item.id}::4`;

            const open1 = Boolean(expandedBlocks[k1]);
            const open2 = Boolean(expandedBlocks[k2]);
            const open3 = Boolean(expandedBlocks[k3]);
            const open4 = Boolean(expandedBlocks[k4]);

            return (
              <article
                key={item.id}
                className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-6 space-y-3"
              >
                {/* Clean Metadata, Clickable Grounding Source Badge & Headline */}
                <div className="space-y-1.5 pb-1">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500 tabular-nums">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono font-semibold text-slate-900">
                        {String(idx + 1).padStart(2, '0')}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>{item.date}</span>
                      <span aria-hidden="true">·</span>
                      <span className="font-medium text-indigo-700">
                        {selectedSubject}
                      </span>
                    </div>
                    {resolvedSourceUrl ? (
                      <a
                        href={resolvedSourceUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        title={`Verify source on ${resolvedSourceTitle}`}
                        className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-blue-50 hover:bg-blue-100 border border-blue-200 text-[11px] font-semibold text-blue-800 transition-colors max-w-[260px]"
                      >
                        <Link2 className="w-3 h-3 shrink-0 text-blue-700" aria-hidden="true" />
                        <span className="truncate">
                          Verify Source: {resolvedSourceTitle}
                        </span>
                        <ExternalLink className="w-3 h-3 shrink-0 text-blue-700" aria-hidden="true" />
                      </a>
                    ) : (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-slate-100 border border-slate-200 text-[11px] font-semibold text-slate-700">
                        {item.sourceName || 'Verified Reference'}
                      </span>
                    )}
                  </div>
                  <h2 className="text-base sm:text-lg font-bold text-slate-900 leading-snug">
                    {item.headline}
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
                  {open1 && (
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
                  )}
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
                  {open2 && (
                    <div className="px-4 pb-3.5 pt-2.5 border-t border-indigo-200/70 bg-white text-sm font-semibold text-indigo-900">
                      {item.staticSyllabusLink}
                    </div>
                  )}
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
                  {open3 && (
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
                  )}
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
                  {open4 && (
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
                  )}
                </div>
              </article>
            );
          })}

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
                Ready to test {formatShortDate(selectedDateISO)} {selectedSubject} updates?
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
      ) : null}
    </div>
  );
};
