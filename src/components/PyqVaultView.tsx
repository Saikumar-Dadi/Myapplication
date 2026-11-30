import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  Award,
  BookOpen,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  ExternalLink,
  Eye,
  EyeOff,
  Languages,
  Loader2,
  Play,
  Plus,
  RefreshCw,
  RotateCcw,
  Search,
  Sparkles,
  Timer,
  Upload,
  XCircle,
} from 'lucide-react';
import { EXAM_CONFIGS } from '../data/exams';
import { getDefaultBlueprintForExam } from '../data/mockBlueprints';
import {
  OFFICIAL_COMMISSION_PORTALS,
  buildBuiltinPyqPracticeQuestions,
  getAllPyqArchivePapers,
  getSafeOfficialPortalUrl,
} from '../data/pyqArchive';
import {
  getSupabaseClient,
  loadCustomResourceList,
  saveCustomResourceList,
} from '../lib/supabase';
import {
  ExamId,
  NoteLanguage,
  PyqPaperItem,
  QuizPack,
  QuizQuestion,
  TestAttemptResult,
} from '../types';
import {
  generateReliableAI,
  hasTargetLanguageScript,
} from '../utils/geminiService';
import { translateQuestionsChunked } from '../utils/mockGenerator';

interface PyqVaultViewProps {
  selectedExam: ExamId;
  language: NoteLanguage;
  onChangeLanguage?: (lang: NoteLanguage) => void;
  accessToken?: string | null;
  isOwner?: boolean;
  onLaunchQuizPack: (pack: QuizPack) => void;
  onSaveResult?: (result: TestAttemptResult) => void;
}

type YearWindowId = 'all' | '2021-2026' | '2016-2020' | '2006-2015' | '1996-2005';
type ViewerMode = 'read' | 'test';

const YEAR_WINDOWS: Array<{ id: YearWindowId; label: string }> = [
  { id: 'all', label: 'All 30 Years (1996–2026)' },
  { id: '2021-2026', label: '2021–2026' },
  { id: '2016-2020', label: '2016–2020' },
  { id: '2006-2015', label: '2006–2015' },
  { id: '1996-2005', label: '1996–2005' },
];

const PAGE_SIZE = 24;
const PYQ_CACHE_VER = 'v26_authentic_pyq_key';

function formatClock(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export const PyqVaultView: React.FC<PyqVaultViewProps> = ({
  selectedExam,
  language,
  onChangeLanguage,
  accessToken,
  isOwner = false,
  onLaunchQuizPack,
  onSaveResult,
}) => {
  const [customPapers, setCustomPapers] = useState<PyqPaperItem[]>([]);
  const [yearWindow, setYearWindow] = useState<YearWindowId>('all');
  const [stageFilter, setStageFilter] = useState<string>('All');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [page, setPage] = useState<number>(1);

  // In-App PYQ Paper Viewer & Practice Sheet state
  const [activePaper, setActivePaper] = useState<PyqPaperItem | null>(null);
  const [viewerMode, setViewerMode] = useState<ViewerMode>('read');
  const [loadedQuestions, setLoadedQuestions] = useState<QuizQuestion[]>([]);
  const [loadedSetCount, setLoadedSetCount] = useState<number>(1);
  const [isLoadingPaper, setIsLoadingPaper] = useState<boolean>(false);
  const [isLoadingMore, setIsLoadingMore] = useState<boolean>(false);
  const [isTranslatingPaper, setIsTranslatingPaper] = useState<boolean>(false);
  const [showAllAnswers, setShowAllAnswers] = useState<boolean>(true);
  const [readSelfPicks, setReadSelfPicks] = useState<Record<number, number>>({});
  const [revealedQuestions, setRevealedQuestions] = useState<Record<number, boolean>>({});
  const [paperNotice, setPaperNotice] = useState<string | null>(null);
  const questionsByLangRef = useRef<Partial<Record<NoteLanguage, QuizQuestion[]>>>({});

  // Timed PYQ Test mode state (inside In-App Viewer)
  const [testCurrentIdx, setTestCurrentIdx] = useState<number>(0);
  const [testAnswers, setTestAnswers] = useState<(number | null)[]>([]);
  const [testSecondsLeft, setTestSecondsLeft] = useState<number>(0);
  const [testInitialSeconds, setTestInitialSeconds] = useState<number>(0);
  const [testSubmittedResult, setTestSubmittedResult] = useState<TestAttemptResult | null>(null);

  // Owner PDF upload state
  const [showAddForm, setShowAddForm] = useState<boolean>(false);
  const [newTitle, setNewTitle] = useState<string>('');
  const [newYear, setNewYear] = useState<number>(2026);
  const [newSubject, setNewSubject] = useState<string>('');
  const [newUrl, setNewUrl] = useState<string>('');
  const [uploadSuccess, setUploadSuccess] = useState<string | null>(null);

  useEffect(() => {
    let mounted = true;
    void getSupabaseClient().then(async (client) => {
      const list = await loadCustomResourceList<PyqPaperItem>(
        client,
        'pyqs_custom_v16'
      );
      if (mounted && Array.isArray(list)) {
        setCustomPapers(list);
      }
    });
    return () => {
      mounted = false;
    };
  }, []);

  // Reset active viewer cleanly if user switches main exam tab
  useEffect(() => {
    setStageFilter('All');
    setPage(1);
    setActivePaper(null);
    setLoadedQuestions([]);
  }, [selectedExam]);

  useEffect(() => {
    setPage(1);
  }, [yearWindow, stageFilter, searchQuery]);

  const examConfig = EXAM_CONFIGS[selectedExam];
  const blueprint = useMemo(() => getDefaultBlueprintForExam(selectedExam), [selectedExam]);
  const rootPortal = OFFICIAL_COMMISSION_PORTALS[selectedExam];
  const allPapers = useMemo(() => getAllPyqArchivePapers(), []);

  const examPapers = useMemo(
    () =>
      [...customPapers, ...allPapers].filter((p) => p.examId === selectedExam),
    [customPapers, allPapers, selectedExam]
  );

  const stageOptions = useMemo(() => {
    const set = new Set<string>(examPapers.map((p) => p.stage));
    return ['All', ...Array.from(set)];
  }, [examPapers]);

  const filteredPapers = useMemo(() => {
    return examPapers.filter((p) => {
      if (stageFilter !== 'All' && p.stage !== stageFilter) return false;
      if (yearWindow === '2021-2026' && (p.year < 2021 || p.year > 2026)) return false;
      if (yearWindow === '2016-2020' && (p.year < 2016 || p.year > 2020)) return false;
      if (yearWindow === '2006-2015' && (p.year < 2006 || p.year > 2015)) return false;
      if (yearWindow === '1996-2005' && (p.year < 1996 || p.year > 2005)) return false;

      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const hit =
          p.title.toLowerCase().includes(q) ||
          p.subject.toLowerCase().includes(q) ||
          String(p.year).includes(q) ||
          p.stage.toLowerCase().includes(q);
        if (!hit) return false;
      }
      return true;
    });
  }, [examPapers, stageFilter, yearWindow, searchQuery]);

  const totalPages = Math.max(1, Math.ceil(filteredPapers.length / PAGE_SIZE));
  const pagedPapers = useMemo(
    () => filteredPapers.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE),
    [filteredPapers, page]
  );

  const initializeTimedSession = (qs: QuizQuestion[]) => {
    const duration = Math.max(10 * 60, qs.length * 72);
    setTestAnswers(Array(qs.length).fill(null));
    setTestCurrentIdx(0);
    setTestSecondsLeft(duration);
    setTestInitialSeconds(duration);
    setTestSubmittedResult(null);
  };

  const fetchPaperQuestionsSet = async (
    paper: PyqPaperItem,
    targetLang: NoteLanguage,
    setIndex: number,
    forceRefresh = false
  ): Promise<{ questions: QuizQuestion[]; isBuiltin: boolean }> => {
    const yearRange = String(paper.year);
    const cacheKey = `pyq_paper_${paper.id}_s${setIndex}_${targetLang}_${PYQ_CACHE_VER}`;
    const res = await generateReliableAI<{ pack: QuizPack }>({
      cacheKey,
      cloudCacheKey: cacheKey,
      contentType: 'test_series',
      endpoint: '/api/pyq/practice',
      body: {
        examId: selectedExam,
        paperId: paper.id,
        paperTitle: paper.title,
        stage: paper.stage,
        subject: paper.subject,
        yearRange,
        language: targetLang,
        questionCount: 15,
        setIndex,
      },
      forceRefresh,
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
        pack: {
          id: 'full_mock',
          title: paper.title,
          subtitle: `${examConfig.label} · ${paper.stage} (${yearRange})`,
          durationSeconds: 15 * 60,
          positiveMarks: blueprint.positiveMarks,
          negativeMarks: blueprint.negativeMarks,
          questions: buildBuiltinPyqPracticeQuestions(
            selectedExam,
            paper.subject,
            yearRange,
            paper.title
          ),
        },
      }),
    });

    return {
      questions: res.data.pack.questions,
      isBuiltin: res.source === 'builtin',
    };
  };

  const openInAppPaper = async (
    paper: PyqPaperItem,
    initialMode: ViewerMode = 'read',
    forceRefresh = false
  ) => {
    setActivePaper(paper);
    setViewerMode(initialMode);
    setLoadedSetCount(1);
    setReadSelfPicks({});
    setRevealedQuestions({});
    setShowAllAnswers(true);
    setPaperNotice(null);
    setIsLoadingPaper(true);
    questionsByLangRef.current = {};

    try {
      const { questions, isBuiltin } = await fetchPaperQuestionsSet(
        paper,
        language,
        1,
        forceRefresh
      );
      setLoadedQuestions(questions);
      questionsByLangRef.current = { [language]: questions };
      initializeTimedSession(questions);
      if (isBuiltin) {
        setPaperNotice(
          'Showing built-in offline PYQ sample set. Tap "Refresh Paper" anytime for full 15-question live archive generation.'
        );
      }
    } finally {
      setIsLoadingPaper(false);
    }
  };

  const handleLoadNextSet = async () => {
    if (!activePaper || isLoadingMore || loadedSetCount >= 5) return;
    const nextSet = loadedSetCount + 1;
    setIsLoadingMore(true);
    setPaperNotice(null);
    try {
      const { questions: moreQs, isBuiltin } = await fetchPaperQuestionsSet(
        activePaper,
        language,
        nextSet,
        false
      );
      if (!isBuiltin && moreQs.length > 0) {
        const merged = [...loadedQuestions, ...moreQs];
        setLoadedQuestions(merged);
        setLoadedSetCount(nextSet);
        questionsByLangRef.current = { [language]: merged };
        if (viewerMode === 'test' && !testSubmittedResult) {
          setTestAnswers((prev) => [...prev, ...Array(moreQs.length).fill(null)]);
          setTestSecondsLeft((s) => s + moreQs.length * 72);
          setTestInitialSeconds((s) => s + moreQs.length * 72);
        }
      } else {
        setPaperNotice('Unable to load additional questions right now. Please try again in a moment.');
      }
    } finally {
      setIsLoadingMore(false);
    }
  };

  // Preserve 1-to-1 question parity when switching EN / తెలుగు / हिंदी inside an open PYQ paper
  useEffect(() => {
    if (!activePaper || loadedQuestions.length === 0 || isLoadingPaper) return;

    const cachedLang = questionsByLangRef.current[language];
    if (cachedLang && cachedLang.length === loadedQuestions.length) {
      if (cachedLang !== loadedQuestions) {
        setLoadedQuestions(cachedLang);
      }
      return;
    }

    if (language !== 'te_en' && language !== 'hi') return;

    const sample = loadedQuestions
      .slice(0, 2)
      .map((q) => `${q.question} ${q.options.join(' ')}`)
      .join(' ');
    if (hasTargetLanguageScript(sample, language)) {
      questionsByLangRef.current[language] = loadedQuestions;
      return;
    }

    let cancelled = false;
    setIsTranslatingPaper(true);
    const run = async () => {
      try {
        const translated = await translateQuestionsChunked({
          cachePrefix: `pyq_view_${activePaper.id}_s${loadedSetCount}_${loadedQuestions.length}`,
          questions: loadedQuestions,
          targetLanguage: language,
          priorityIndex: viewerMode === 'test' ? testCurrentIdx : 0,
          accessToken,
          isCancelled: () => cancelled,
          onProgressUpdate: (updated) => {
            if (cancelled) return;
            questionsByLangRef.current[language] = updated;
            setLoadedQuestions(updated);
          },
        });
        if (!cancelled) {
          questionsByLangRef.current[language] = translated;
          setLoadedQuestions(translated);
        }
      } catch (err) {
        console.warn('[PyqVaultView] Translation fallback:', err);
      } finally {
        if (!cancelled) setIsTranslatingPaper(false);
      }
    };
    void run();

    return () => {
      cancelled = true;
    };
  }, [language, activePaper?.id, loadedQuestions.length, isLoadingPaper]);

  const handleSubmitTimedTest = () => {
    if (!activePaper || loadedQuestions.length === 0 || testSubmittedResult) return;
    let correct = 0;
    let wrong = 0;
    let unattempted = 0;

    loadedQuestions.forEach((q, idx) => {
      const ans = testAnswers[idx];
      if (ans === null || ans === undefined) {
        unattempted += 1;
      } else if (ans === q.correctIndex) {
        correct += 1;
      } else {
        wrong += 1;
      }
    });

    const pos = blueprint.positiveMarks;
    const neg = blueprint.negativeMarks;
    const netScore = Number((correct * pos - wrong * neg).toFixed(2));
    const maxScore = Number((loadedQuestions.length * pos).toFixed(2));
    const attempted = correct + wrong;
    const accuracyPercent = attempted > 0 ? Math.round((correct / attempted) * 100) : 0;
    const timeTakenSeconds = Math.max(1, testInitialSeconds - testSecondsLeft);

    const result: TestAttemptResult = {
      id: `pyq-attempt-${activePaper.id}-${Date.now()}`,
      packId: 'full_mock',
      packTitle: `${activePaper.title} (PYQ Timed Test)`,
      examId: selectedExam,
      completedAtISO: new Date().toISOString(),
      totalQuestions: loadedQuestions.length,
      correctCount: correct,
      wrongCount: wrong,
      unattemptedCount: unattempted,
      positiveMarksEach: pos,
      negativeMarksEach: neg,
      netScore,
      maxScore,
      accuracyPercent,
      timeTakenSeconds,
      answers: [...testAnswers],
      questionsSnapshot: loadedQuestions,
    };

    setTestSubmittedResult(result);
    onSaveResult?.(result);
  };

  // Live countdown timer when in Attempt as Timed PYQ Test mode
  useEffect(() => {
    if (
      !activePaper ||
      viewerMode !== 'test' ||
      isLoadingPaper ||
      testSubmittedResult !== null ||
      loadedQuestions.length === 0
    ) {
      return;
    }
    const timer = window.setInterval(() => {
      setTestSecondsLeft((prev) => {
        if (prev <= 1) {
          window.clearInterval(timer);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(timer);
  }, [activePaper?.id, viewerMode, isLoadingPaper, testSubmittedResult, loadedQuestions.length]);

  useEffect(() => {
    if (
      viewerMode === 'test' &&
      testSecondsLeft === 0 &&
      testInitialSeconds > 0 &&
      loadedQuestions.length > 0 &&
      testSubmittedResult === null
    ) {
      handleSubmitTimedTest();
    }
  }, [testSecondsLeft, viewerMode, testInitialSeconds, loadedQuestions.length, testSubmittedResult]);

  const handleSwitchMode = (nextMode: ViewerMode) => {
    setViewerMode(nextMode);
    if (nextMode === 'test' && loadedQuestions.length > 0 && testAnswers.length !== loadedQuestions.length) {
      initializeTimedSession(loadedQuestions);
    }
  };

  const handleOpenFullCbtRunner = () => {
    if (!activePaper || loadedQuestions.length === 0) return;
    onLaunchQuizPack({
      id: 'full_mock',
      title: `${activePaper.title} · Timed PYQ Test`,
      subtitle: `${examConfig.label} · ${activePaper.stage} (${activePaper.year})`,
      durationSeconds: Math.max(10 * 60, loadedQuestions.length * 72),
      positiveMarks: blueprint.positiveMarks,
      negativeMarks: blueprint.negativeMarks,
      questions: loadedQuestions,
    });
  };

  const handleOwnerAddPyq = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTitle.trim()) return;
    const item: PyqPaperItem = {
      id: `pyq-custom-${Date.now()}`,
      title: newTitle.trim(),
      examId: selectedExam,
      year: Math.min(2026, Math.max(1996, Number(newYear) || 2026)),
      stage: 'Prelims',
      subject:
        newSubject.trim() ||
        examConfig.officialSubjects[0]?.name ||
        'Complete General Studies',
      totalQuestions: 100,
      officialPdfUrl: getSafeOfficialPortalUrl(selectedExam, newUrl.trim(), true),
      uploadedByOwner: true,
    };
    const nextList = [item, ...customPapers];
    setCustomPapers(nextList);
    const client = await getSupabaseClient();
    await saveCustomResourceList(client, 'pyqs_custom_v16', nextList);
    setNewTitle('');
    setNewUrl('');
    setShowAddForm(false);
    setUploadSuccess(`Added "${item.title}" to 30-Year PYQ Vault.`);
  };

  // ============================================================================
  // IN-APP PYQ PAPER VIEWER & PRACTICE SHEET
  // ============================================================================
  if (activePaper) {
    const portalUrl = getSafeOfficialPortalUrl(
      selectedExam,
      activePaper.officialPdfUrl,
      Boolean(activePaper.uploadedByOwner)
    );
    const answeredCount = testAnswers.filter((a) => a !== null).length;
    const currentQ = loadedQuestions[testCurrentIdx];

    return (
      <div className="space-y-4 pb-24">
        {/* Top Paper Control Header */}
        <section className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2.5">
            <button
              type="button"
              onClick={() => {
                setActivePaper(null);
                setLoadedQuestions([]);
                setTestSubmittedResult(null);
              }}
              className="min-h-[38px] px-3 py-1.5 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 text-xs font-bold text-slate-800 inline-flex items-center gap-1.5"
            >
              <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Back to PYQ Vault</span>
            </button>

            <div className="flex flex-wrap items-center gap-2">
              {onChangeLanguage && (
                <div
                  className="inline-flex items-center p-1 rounded-xl bg-slate-100 border border-slate-200"
                  role="group"
                  aria-label="PYQ Language Switcher"
                >
                  {(
                    [
                      { id: 'en', label: 'EN' },
                      { id: 'te_en', label: 'తెలుగు' },
                      { id: 'hi', label: 'हिंदी' },
                    ] as const
                  ).map((l) => (
                    <button
                      key={l.id}
                      type="button"
                      onClick={() => onChangeLanguage(l.id)}
                      className={`min-h-[30px] px-2.5 py-1 rounded-lg text-xs font-bold transition-colors ${
                        language === l.id
                          ? 'bg-blue-700 text-white'
                          : 'text-slate-700 hover:text-slate-900'
                      }`}
                    >
                      {l.label}
                    </button>
                  ))}
                </div>
              )}

              <a
                href={portalUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="min-h-[38px] px-3 py-1.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 inline-flex items-center gap-1.5 whitespace-nowrap"
              >
                <span>{rootPortal.commissionName}</span>
                <ExternalLink className="w-3 h-3" aria-hidden="true" />
              </a>
            </div>
          </div>

          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center gap-2 text-xs font-mono font-bold text-blue-700">
              <span>{examConfig.label}</span>
              <span>·</span>
              <span>{activePaper.year}</span>
              <span>·</span>
              <span>{activePaper.stage}</span>
              <span>·</span>
              <span className="text-slate-600">{blueprint.markingLabel} Marks</span>
            </div>
            <h2 className="text-lg sm:text-xl font-bold text-slate-900 leading-snug">
              {activePaper.title}
            </h2>
            <p className="text-xs text-slate-600">
              In-App PYQ Reader &amp; Practice Sheet · {activePaper.subject} · Official Answer Keys &amp; Explanations
            </p>
          </div>

          {/* Primary Toggle: Read with Answers vs Attempt as Timed PYQ Test */}
          <div
            role="tablist"
            aria-label="PYQ Viewer Mode"
            className="grid grid-cols-1 sm:grid-cols-2 gap-2 p-1.5 rounded-xl bg-slate-100 border border-slate-200"
          >
            <button
              type="button"
              role="tab"
              aria-selected={viewerMode === 'read'}
              onClick={() => handleSwitchMode('read')}
              className={`min-h-[42px] px-4 py-2 rounded-lg text-xs sm:text-sm font-bold inline-flex items-center justify-center gap-2 transition-colors ${
                viewerMode === 'read'
                  ? 'bg-blue-700 text-white shadow-xs'
                  : 'text-slate-700 hover:text-slate-900'
              }`}
            >
              <BookOpen className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>Read with Answers</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={viewerMode === 'test'}
              onClick={() => handleSwitchMode('test')}
              className={`min-h-[42px] px-4 py-2 rounded-lg text-xs sm:text-sm font-bold inline-flex items-center justify-center gap-2 transition-colors ${
                viewerMode === 'test'
                  ? 'bg-slate-900 text-white shadow-xs'
                  : 'text-slate-700 hover:text-slate-900'
              }`}
            >
              <Timer className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>Attempt as Timed PYQ Test</span>
            </button>
          </div>

          {isTranslatingPaper && (
            <div className="flex items-center gap-2 px-3 py-2 rounded-xl bg-blue-50 border border-blue-200 text-xs font-semibold text-blue-900">
              <Loader2 className="w-3.5 h-3.5 animate-spin text-blue-700" aria-hidden="true" />
              <span>
                Translating this PYQ paper into{' '}
                {language === 'te_en' ? 'తెలుగు' : 'हिंदी'} while keeping exact question numbering...
              </span>
            </div>
          )}

          {paperNotice && (
            <div className="flex items-center justify-between gap-2 px-3.5 py-2.5 rounded-xl bg-amber-50 border border-amber-200 text-xs font-medium text-amber-950">
              <span>{paperNotice}</span>
              <button
                type="button"
                onClick={() => void openInAppPaper(activePaper, viewerMode, true)}
                className="font-bold text-amber-900 underline shrink-0"
              >
                Refresh Paper
              </button>
            </div>
          )}
        </section>

        {/* Loading State */}
        {isLoadingPaper ? (
          <section className="bg-white border border-slate-200 rounded-2xl p-8 text-center space-y-3">
            <Loader2 className="w-8 h-8 animate-spin text-blue-700 mx-auto" aria-hidden="true" />
            <div className="space-y-1">
              <h3 className="text-sm sm:text-base font-bold text-slate-900">
                Preparing {activePaper.title}...
              </h3>
              <p className="text-xs text-slate-600 max-w-md mx-auto">
                Generating verified {activePaper.year} Previous Year Questions with official answer keys and detailed{' '}
                {language === 'te_en' ? 'Telugu' : language === 'hi' ? 'Hindi' : 'English'} explanations.
              </p>
            </div>
          </section>
        ) : viewerMode === 'read' ? (
          /* ================================================================ */
          /* MODE 1: READ WITH ANSWERS (IN-APP PYQ READER & SELF-CHECK)       */
          /* ================================================================ */
          <div className="space-y-4">
            <div className="bg-white border border-slate-200 rounded-2xl px-4 py-3 flex flex-wrap items-center justify-between gap-2.5">
              <div className="flex items-center gap-2 text-xs font-semibold text-slate-700">
                <Sparkles className="w-4 h-4 text-blue-700" aria-hidden="true" />
                <span>{loadedQuestions.length} Questions Loaded (Set {loadedSetCount})</span>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => setShowAllAnswers((prev) => !prev)}
                  className={`min-h-[36px] px-3 py-1.5 rounded-xl border text-xs font-bold inline-flex items-center gap-1.5 transition-colors ${
                    showAllAnswers
                      ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                      : 'bg-slate-50 border-slate-200 text-slate-800'
                  }`}
                >
                  {showAllAnswers ? (
                    <>
                      <EyeOff className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Hide Keys (Self-Test)</span>
                    </>
                  ) : (
                    <>
                      <Eye className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Show All Official Keys</span>
                    </>
                  )}
                </button>

                <button
                  type="button"
                  onClick={() => void openInAppPaper(activePaper, 'read', true)}
                  className="min-h-[36px] px-3 py-1.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 inline-flex items-center gap-1.5"
                >
                  <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Regenerate</span>
                </button>
              </div>
            </div>

            {loadedQuestions.map((q, qIdx) => {
              const pickedIdx = readSelfPicks[qIdx];
              const hasPicked = pickedIdx !== undefined;
              const isAnswerVisible = showAllAnswers || Boolean(revealedQuestions[qIdx]) || hasPicked;

              return (
                <article
                  key={q.id}
                  className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 space-y-4"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                    <span className="font-mono font-bold text-blue-700">
                      Q{qIdx + 1} · {q.category}
                    </span>
                    {!showAllAnswers && (
                      <button
                        type="button"
                        onClick={() =>
                          setRevealedQuestions((prev) => ({
                            ...prev,
                            [qIdx]: !prev[qIdx],
                          }))
                        }
                        className="text-xs font-semibold text-blue-700 hover:underline inline-flex items-center gap-1"
                      >
                        {isAnswerVisible ? 'Hide Answer Key' : 'Reveal Official Key'}
                      </button>
                    )}
                  </div>

                  <p className="text-sm sm:text-base font-semibold text-slate-900 leading-relaxed whitespace-pre-line">
                    {q.question}
                  </p>

                  <div className="grid grid-cols-1 gap-2">
                    {q.options.map((opt, optIdx) => {
                      const letter = String.fromCharCode(65 + optIdx);
                      const isCorrect = optIdx === q.correctIndex;
                      const isUserWrongPick = hasPicked && pickedIdx === optIdx && !isCorrect;

                      let rowStyle =
                        'border-slate-200 bg-slate-50/70 text-slate-800 hover:bg-slate-100';
                      if (isAnswerVisible && isCorrect) {
                        rowStyle =
                          'border-emerald-300 bg-emerald-50 text-emerald-950 font-semibold';
                      } else if (isAnswerVisible && isUserWrongPick) {
                        rowStyle = 'border-red-300 bg-red-50 text-red-900';
                      }

                      return (
                        <button
                          key={optIdx}
                          type="button"
                          onClick={() => {
                            if (!showAllAnswers) {
                              setReadSelfPicks((prev) => ({ ...prev, [qIdx]: optIdx }));
                              setRevealedQuestions((prev) => ({ ...prev, [qIdx]: true }));
                            }
                          }}
                          className={`w-full text-left px-3.5 py-2.5 rounded-xl border text-xs sm:text-sm flex items-start justify-between gap-3 transition-colors ${rowStyle} ${
                            showAllAnswers ? 'cursor-default' : 'cursor-pointer'
                          }`}
                        >
                          <div className="flex items-start gap-2.5">
                            <span className="font-mono font-bold shrink-0">({letter})</span>
                            <span>{opt}</span>
                          </div>
                          {isAnswerVisible && isCorrect && (
                            <span className="inline-flex items-center gap-1 text-[11px] font-bold text-emerald-700 shrink-0 whitespace-nowrap">
                              <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                              Official Key
                            </span>
                          )}
                          {isAnswerVisible && isUserWrongPick && (
                            <span className="inline-flex items-center gap-1 text-[11px] font-bold text-red-700 shrink-0 whitespace-nowrap">
                              <XCircle className="w-3.5 h-3.5" aria-hidden="true" />
                              Your Pick
                            </span>
                          )}
                        </button>
                      );
                    })}
                  </div>

                  {isAnswerVisible && (
                    <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-1">
                      <div className="text-xs font-bold text-emerald-800 flex items-center gap-1.5">
                        <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" aria-hidden="true" />
                        <span>
                          Official Answer Key: Option ({String.fromCharCode(65 + q.correctIndex)})
                        </span>
                      </div>
                      <p className="text-xs sm:text-sm text-slate-700 leading-relaxed whitespace-pre-line">
                        {q.explanation}
                      </p>
                    </div>
                  )}
                </article>
              );
            })}

            {loadedSetCount < 5 && (
              <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
                <button
                  type="button"
                  disabled={isLoadingMore}
                  onClick={() => void handleLoadNextSet()}
                  className="min-h-[44px] px-5 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 disabled:opacity-60 text-white text-xs sm:text-sm font-bold inline-flex items-center gap-2"
                >
                  {isLoadingMore ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                      <span>Loading Next 15 Questions...</span>
                    </>
                  ) : (
                    <>
                      <Plus className="w-4 h-4" aria-hidden="true" />
                      <span>Load Next 15 Questions from {activePaper.year} Paper</span>
                    </>
                  )}
                </button>
              </div>
            )}
          </div>
        ) : testSubmittedResult ? (
          /* ================================================================ */
          /* MODE 2B: TIMED PYQ TEST SCORECARD & FULL REVIEW                  */
          /* ================================================================ */
          <div className="space-y-4">
            <section className="bg-white border border-slate-200 rounded-2xl p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                  <Award className="w-5 h-5 text-blue-700" aria-hidden="true" />
                  <h3 className="text-base sm:text-lg font-bold text-slate-900">
                    PYQ Timed Test Scorecard
                  </h3>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => initializeTimedSession(loadedQuestions)}
                    className="min-h-[38px] px-3.5 py-1.5 rounded-xl bg-blue-700 hover:bg-blue-800 text-white text-xs font-bold inline-flex items-center gap-1.5"
                  >
                    <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Retake Timed Test</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setViewerMode('read')}
                    className="min-h-[38px] px-3.5 py-1.5 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-800 text-xs font-bold inline-flex items-center gap-1.5"
                  >
                    <BookOpen className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Back to Read Mode</span>
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div className="p-3.5 rounded-xl bg-blue-50 border border-blue-200">
                  <div className="text-[11px] font-semibold text-blue-800">Net Score</div>
                  <div className="text-lg font-bold text-blue-950 tabular-nums mt-0.5">
                    {testSubmittedResult.netScore} / {testSubmittedResult.maxScore}
                  </div>
                </div>
                <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200">
                  <div className="text-[11px] font-semibold text-emerald-800">Correct</div>
                  <div className="text-lg font-bold text-emerald-950 tabular-nums mt-0.5">
                    {testSubmittedResult.correctCount}
                  </div>
                </div>
                <div className="p-3.5 rounded-xl bg-red-50 border border-red-200">
                  <div className="text-[11px] font-semibold text-red-800">Wrong</div>
                  <div className="text-lg font-bold text-red-950 tabular-nums mt-0.5">
                    {testSubmittedResult.wrongCount}
                  </div>
                </div>
                <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200">
                  <div className="text-[11px] font-semibold text-slate-600">Accuracy · Time</div>
                  <div className="text-lg font-bold text-slate-900 tabular-nums mt-0.5">
                    {testSubmittedResult.accuracyPercent}% · {formatClock(testSubmittedResult.timeTakenSeconds)}
                  </div>
                </div>
              </div>
            </section>

            {loadedQuestions.map((q, idx) => {
              const userAns = testSubmittedResult.answers[idx];
              const isCorrect = userAns === q.correctIndex;
              const isSkipped = userAns === null || userAns === undefined;
              return (
                <article
                  key={q.id}
                  className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 space-y-3"
                >
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="font-mono font-bold text-slate-700">
                      Q{idx + 1} · {q.category}
                    </span>
                    <span
                      className={`font-bold ${
                        isSkipped
                          ? 'text-slate-500'
                          : isCorrect
                          ? 'text-emerald-700'
                          : 'text-red-700'
                      }`}
                    >
                      {isSkipped
                        ? 'Unattempted'
                        : isCorrect
                        ? `+${blueprint.positiveMarks} Correct`
                        : `-${blueprint.negativeMarks} Wrong`}
                    </span>
                  </div>
                  <p className="text-sm font-semibold text-slate-900 leading-relaxed whitespace-pre-line">
                    {q.question}
                  </p>
                  <div className="grid grid-cols-1 gap-1.5 text-xs">
                    {q.options.map((opt, oIdx) => {
                      const letter = String.fromCharCode(65 + oIdx);
                      const isKey = oIdx === q.correctIndex;
                      const isPicked = oIdx === userAns;
                      return (
                        <div
                          key={oIdx}
                          className={`px-3 py-2 rounded-xl border flex items-start justify-between gap-2 ${
                            isKey
                              ? 'border-emerald-300 bg-emerald-50 text-emerald-950 font-semibold'
                              : isPicked
                              ? 'border-red-300 bg-red-50 text-red-900'
                              : 'border-slate-200 bg-slate-50 text-slate-700'
                          }`}
                        >
                          <span>
                            ({letter}) {opt}
                          </span>
                          {isKey && <span className="text-emerald-700 font-bold shrink-0">Official Key ✓</span>}
                          {!isKey && isPicked && <span className="text-red-700 font-bold shrink-0">Your Choice</span>}
                        </div>
                      );
                    })}
                  </div>
                  <p className="text-xs text-slate-700 bg-slate-50 border border-slate-200 rounded-xl p-3 leading-relaxed">
                    {q.explanation}
                  </p>
                </article>
              );
            })}
          </div>
        ) : currentQ ? (
          /* ================================================================ */
          /* MODE 2A: ATTEMPT AS TIMED PYQ TEST (INTERACTIVE RUNNER)          */
          /* ================================================================ */
          <div className="space-y-4">
            <section className="bg-white border border-slate-200 rounded-2xl p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2.5">
                <div className="flex items-center gap-2 text-xs font-bold text-slate-900 tabular-nums">
                  <Clock className="w-4 h-4 text-blue-700" aria-hidden="true" />
                  <span>Time Left: {formatClock(testSecondsLeft)}</span>
                  <span className="text-slate-400">·</span>
                  <span className="text-slate-600">
                    Answered {answeredCount} / {loadedQuestions.length}
                  </span>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={handleOpenFullCbtRunner}
                    className="min-h-[34px] px-3 py-1 rounded-lg border border-slate-200 bg-slate-50 hover:bg-slate-100 text-[11px] font-semibold text-slate-700"
                  >
                    Full CBT Screen
                  </button>
                  <button
                    type="button"
                    onClick={handleSubmitTimedTest}
                    className="min-h-[36px] px-4 py-1.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold"
                  >
                    Submit PYQ Test
                  </button>
                </div>
              </div>

              {/* Quick Question Number Strip */}
              <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
                {loadedQuestions.map((_, idx) => {
                  const isCurrent = idx === testCurrentIdx;
                  const isAnswered = testAnswers[idx] !== null && testAnswers[idx] !== undefined;
                  return (
                    <button
                      key={idx}
                      type="button"
                      onClick={() => setTestCurrentIdx(idx)}
                      className={`min-w-[34px] h-[34px] rounded-lg text-xs font-mono font-bold shrink-0 border transition-colors ${
                        isCurrent
                          ? 'bg-slate-900 border-slate-900 text-white'
                          : isAnswered
                          ? 'bg-emerald-50 border-emerald-300 text-emerald-800'
                          : 'bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100'
                      }`}
                    >
                      {idx + 1}
                    </button>
                  );
                })}
              </div>
            </section>

            <section className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-6 space-y-4">
              <div className="flex items-center justify-between gap-2 text-xs">
                <span className="font-mono font-bold text-blue-700">
                  Question {testCurrentIdx + 1} of {loadedQuestions.length} · {currentQ.category}
                </span>
                <span className="text-slate-500 font-medium">{blueprint.markingLabel}</span>
              </div>

              <p className="text-sm sm:text-base font-semibold text-slate-900 leading-relaxed whitespace-pre-line">
                {currentQ.question}
              </p>

              <div className="grid grid-cols-1 gap-2.5">
                {currentQ.options.map((opt, oIdx) => {
                  const letter = String.fromCharCode(65 + oIdx);
                  const selected = testAnswers[testCurrentIdx] === oIdx;
                  return (
                    <button
                      key={oIdx}
                      type="button"
                      onClick={() =>
                        setTestAnswers((prev) => {
                          const next = [...prev];
                          next[testCurrentIdx] = oIdx;
                          return next;
                        })
                      }
                      className={`w-full text-left px-4 py-3 rounded-xl border text-xs sm:text-sm flex items-start gap-3 transition-colors ${
                        selected
                          ? 'border-blue-700 bg-blue-50 text-blue-950 font-semibold'
                          : 'border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-800'
                      }`}
                    >
                      <span className="font-mono font-bold shrink-0">({letter})</span>
                      <span>{opt}</span>
                    </button>
                  );
                })}
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-slate-100">
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={testCurrentIdx === 0}
                    onClick={() => setTestCurrentIdx((i) => Math.max(0, i - 1))}
                    className="min-h-[40px] px-3.5 py-2 rounded-xl border border-slate-200 bg-white disabled:opacity-40 text-xs font-bold text-slate-700 inline-flex items-center gap-1"
                  >
                    <ChevronLeft className="w-4 h-4" aria-hidden="true" />
                    <span>Prev</span>
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setTestAnswers((prev) => {
                        const next = [...prev];
                        next[testCurrentIdx] = null;
                        return next;
                      })
                    }
                    className="min-h-[40px] px-3.5 py-2 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 text-xs font-semibold text-slate-700"
                  >
                    Clear Response
                  </button>
                </div>

                {testCurrentIdx < loadedQuestions.length - 1 ? (
                  <button
                    type="button"
                    onClick={() =>
                      setTestCurrentIdx((i) => Math.min(loadedQuestions.length - 1, i + 1))
                    }
                    className="min-h-[40px] px-4 py-2 rounded-xl bg-blue-700 hover:bg-blue-800 text-white text-xs font-bold inline-flex items-center gap-1"
                  >
                    <span>Next Question</span>
                    <ChevronRight className="w-4 h-4" aria-hidden="true" />
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={handleSubmitTimedTest}
                    className="min-h-[40px] px-4 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold"
                  >
                    Finish &amp; Check Score
                  </button>
                )}
              </div>
            </section>
          </div>
        ) : null}
      </div>
    );
  }

  // ============================================================================
  // VAULT LISTING VIEW (30-YEAR ARCHIVE 1996–2026)
  // ============================================================================
  return (
    <div className="space-y-4 pb-24">
      <section className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-bold text-slate-900">
              {language === 'te_en'
                ? '30 సంవత్సరాల PYQ వాల్ట్ (1996–2026)'
                : language === 'hi'
                ? '30-वर्षीय PYQ संग्रह (1996–2026)'
                : '30-Year PYQ Vault (1996–2026)'}{' '}
              · {allPapers.length + customPapers.length}+ Papers
            </h2>
            <p className="text-xs text-slate-600 mt-0.5">
              Tap any paper to open our In-App PYQ Reader with Official Answer Keys, EN/తెలుగు/हिंदी explanations, or attempt as a Timed PYQ Test ({examConfig.label}: {examPapers.length} papers).
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <a
              href={rootPortal.url}
              target="_blank"
              rel="noopener noreferrer"
              className="min-h-[38px] px-3.5 py-1.5 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-800 text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap"
            >
              <span>{rootPortal.commissionName}</span>
              <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
            </a>

            {isOwner && (
              <button
                type="button"
                onClick={() => setShowAddForm((v) => !v)}
                className="min-h-[38px] px-3.5 py-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap"
              >
                <Upload className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Add Paper</span>
              </button>
            )}
          </div>
        </div>

        {uploadSuccess && (
          <div className="flex items-center justify-between gap-2 px-3.5 py-2.5 rounded-xl bg-emerald-50 border border-emerald-200 text-xs font-semibold text-emerald-900">
            <span className="inline-flex items-center gap-1.5">
              <CheckCircle2 className="w-4 h-4 text-emerald-600" aria-hidden="true" />
              {uploadSuccess}
            </span>
            <button
              type="button"
              onClick={() => setUploadSuccess(null)}
              className="text-emerald-800 hover:underline"
            >
              Dismiss
            </button>
          </div>
        )}

        {isOwner && showAddForm && (
          <form
            onSubmit={(e) => void handleOwnerAddPyq(e)}
            className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-3"
          >
            <div className="text-xs font-bold text-slate-900 flex items-center gap-1.5">
              <Plus className="w-3.5 h-3.5 text-indigo-700" aria-hidden="true" />
              <span>Owner Upload · Add Official Previous Paper</span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <input
                type="text"
                required
                value={newTitle}
                onChange={(e) => setNewTitle(e.target.value)}
                placeholder="Paper Title (e.g., APPSC Group-2 Screening 2025 Set A)"
                className="min-h-[42px] px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs sm:text-sm"
              />
              <input
                type="url"
                value={newUrl}
                onChange={(e) => setNewUrl(e.target.value)}
                placeholder="Optional External Portal URL (https://...)"
                className="min-h-[42px] px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs sm:text-sm"
              />
              <input
                type="number"
                min={1996}
                max={2026}
                value={newYear}
                onChange={(e) => setNewYear(Number(e.target.value))}
                placeholder="Year (1996–2026)"
                className="min-h-[42px] px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs sm:text-sm tabular-nums"
              />
              <input
                type="text"
                value={newSubject}
                onChange={(e) => setNewSubject(e.target.value)}
                placeholder="Subject (e.g., Indian Polity & Economy)"
                className="min-h-[42px] px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs sm:text-sm"
              />
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowAddForm(false)}
                className="min-h-[38px] px-3 py-1.5 rounded-xl border border-slate-200 bg-white text-xs font-semibold text-slate-700"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="min-h-[38px] px-4 py-1.5 rounded-xl bg-blue-700 hover:bg-blue-800 text-white text-xs font-semibold"
              >
                Save Paper
              </button>
            </div>
          </form>
        )}

        <div className="relative">
          <Search
            className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
            aria-hidden="true"
          />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder={`Search ${examConfig.label} papers by year (e.g., 2024, 2023) or subject...`}
            className="w-full min-h-[44px] pl-10 pr-4 py-2 rounded-xl border border-slate-200 bg-slate-50 text-sm text-slate-900 focus:bg-white focus:border-blue-600 focus:outline-none"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {YEAR_WINDOWS.map((win) => (
            <button
              key={win.id}
              type="button"
              onClick={() => setYearWindow(win.id)}
              className={`min-h-[36px] px-3 py-1.5 rounded-xl text-xs font-semibold whitespace-nowrap transition-colors ${
                yearWindow === win.id
                  ? 'bg-blue-700 text-white'
                  : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
              }`}
            >
              {win.label}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2 overflow-x-auto pb-1">
          {stageOptions.map((st) => (
            <button
              key={st}
              type="button"
              onClick={() => setStageFilter(st)}
              className={`min-h-[34px] px-3 py-1 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 transition-colors ${
                stageFilter === st
                  ? 'bg-slate-900 text-white'
                  : 'bg-slate-50 border border-slate-200 text-slate-700 hover:bg-slate-100'
              }`}
            >
              {st}
            </button>
          ))}
        </div>
      </section>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {pagedPapers.map((paper) => {
          const safePortalUrl = getSafeOfficialPortalUrl(
            selectedExam,
            paper.officialPdfUrl,
            Boolean(paper.uploadedByOwner)
          );
          return (
            <article
              key={paper.id}
              className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 flex flex-col justify-between gap-3.5 hover:border-blue-300 transition-colors"
            >
              <button
                type="button"
                onClick={() => void openInAppPaper(paper, 'read')}
                className="text-left space-y-1.5 group"
              >
                <div className="flex items-center justify-between gap-2 text-xs text-slate-500 tabular-nums">
                  <span className="font-mono font-bold text-blue-700">
                    {paper.year} · {paper.stage}
                  </span>
                  <span>{paper.totalQuestions} Questions</span>
                </div>
                <h3 className="text-sm sm:text-base font-bold text-slate-900 group-hover:text-blue-700 leading-snug transition-colors">
                  {paper.title}
                </h3>
                <div className="text-xs text-slate-600">{paper.subject}</div>
              </button>

              <div className="grid grid-cols-2 gap-2 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => void openInAppPaper(paper, 'read')}
                  className="min-h-[42px] px-3 py-2 rounded-xl bg-blue-700 hover:bg-blue-800 text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 whitespace-nowrap"
                >
                  <BookOpen className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  <span>Open PYQ Paper</span>
                </button>

                <button
                  type="button"
                  onClick={() => void openInAppPaper(paper, 'test')}
                  className="min-h-[42px] px-3 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 whitespace-nowrap"
                >
                  <Play className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  <span>Timed Test</span>
                </button>

                <a
                  href={safePortalUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="col-span-2 min-h-[36px] px-3 py-1.5 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-700 text-xs font-semibold inline-flex items-center justify-center gap-1.5 whitespace-nowrap"
                >
                  <Languages className="w-3.5 h-3.5 text-slate-500 shrink-0" aria-hidden="true" />
                  <span>Official Commission Portal</span>
                  <ExternalLink className="w-3 h-3 shrink-0" aria-hidden="true" />
                </a>
              </div>
            </article>
          );
        })}
      </div>

      {totalPages > 1 && (
        <div className="flex items-center justify-between gap-3 bg-white border border-slate-200 rounded-2xl px-4 py-3 text-xs">
          <span className="text-slate-600 tabular-nums">
            Showing {(page - 1) * PAGE_SIZE + 1}–
            {Math.min(page * PAGE_SIZE, filteredPapers.length)} of{' '}
            {filteredPapers.length} papers
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={page <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              className="min-h-[36px] px-3 py-1.5 rounded-xl border border-slate-200 bg-slate-50 disabled:opacity-40 font-semibold text-slate-700 inline-flex items-center gap-1"
            >
              <ChevronLeft className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Prev</span>
            </button>
            <span className="font-mono font-bold text-slate-900 tabular-nums">
              {page} / {totalPages}
            </span>
            <button
              type="button"
              disabled={page >= totalPages}
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              className="min-h-[36px] px-3 py-1.5 rounded-xl border border-slate-200 bg-slate-50 disabled:opacity-40 font-semibold text-slate-700 inline-flex items-center gap-1"
            >
              <span>Next</span>
              <ChevronRight className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
