import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  Archive,
  Award,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  ClipboardCheck,
  Clock,
  ExternalLink,
  Flag,
  Globe,
  Grid,
  Languages,
  Layers,
  Loader2,
  Lock,
  MinusCircle,
  Play,
  RefreshCw,
  RotateCcw,
  Search,
  Sparkles,
  X,
  XCircle,
} from 'lucide-react';
import { EXAM_CONFIGS } from '../data/exams';
import {
  getBlueprintsForExam,
  getDefaultBlueprintForExam,
  getSectionalMiniConfig,
  OFFICIAL_MOCK_BLUEPRINTS,
} from '../data/mockBlueprints';
import { buildBuiltinPyqPracticeQuestions } from '../data/pyqArchive';
import { FALLBACK_TEST_PACKS } from '../data/quizzes';
import {
  QUIZ_CATEGORY_TABS,
  getExpandedTestSeriesCatalog,
  getQuizCatalogForExam,
} from '../data/testSeriesCatalog';
import {
  ExamId,
  ExpandedQuizCatalogItem,
  MockBlueprintId,
  NoteLanguage,
  QuizCategoryType,
  QuizPack,
  QuizPackId,
  QuizQuestion,
  TestAttemptResult,
} from '../types';
import { formatCacheTimestamp, getCached } from '../utils/cache';
import {
  generateReliableAI,
  hasTargetLanguageScript,
  PROD_CACHE_VERSION,
  TELUGU_CACHE_VERSION,
} from '../utils/geminiService';
import {
  generateFullOfficialMock,
  generateSectionalMiniTest,
  getFullMockStorageKey,
  MockGenerationProgress,
  translateQuestionsChunked,
} from '../utils/mockGenerator';
import { PyqVaultView } from './PyqVaultView';

interface TestSeriesTabProps {
  selectedExam: ExamId;
  onSelectExam: (exam: ExamId) => void;
  pastResults: TestAttemptResult[];
  onSaveResult: (result: TestAttemptResult) => void;
  language: NoteLanguage;
  onChangeLanguage: (lang: NoteLanguage) => void;
  accessToken?: string | null;
  isOwner?: boolean;
  isHardLocked?: boolean;
  onOpenUpgradeModal?: () => void;
  onOpenFreeNcert?: () => void;
}

function formatClock(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const hrs = Math.floor(safe / 3600);
  const mins = Math.floor((safe % 3600) / 60);
  const secs = safe % 60;
  if (hrs > 0) {
    return `${String(hrs).padStart(2, '0')}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  }
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

function getTestStorageKey(
  examId: ExamId,
  packId: QuizPackId,
  count: number,
  lang: NoteLanguage
): string {
  return `sankalp_cache_test_${PROD_CACHE_VERSION}_${examId}_${packId}_${count}_${lang}`;
}

export const TestSeriesTab: React.FC<TestSeriesTabProps> = ({
  selectedExam,
  onSelectExam,
  pastResults,
  onSaveResult,
  language,
  onChangeLanguage,
  accessToken,
  isOwner = false,
  isHardLocked = false,
  onOpenUpgradeModal,
  onOpenFreeNcert,
}) => {
  const [subTab, setSubTab] = useState<'tests' | 'pyqs'>('tests');
  const [selectedCategory, setSelectedCategory] = useState<'All' | QuizCategoryType>('All');
  const [quizSearch, setQuizSearch] = useState<string>('');
  const [catalogPage, setCatalogPage] = useState<number>(1);
  const [loadingCatalogId, setLoadingCatalogId] = useState<string | null>(null);

  // Blueprint & Mini-Test Launcher state
  const examBlueprints = useMemo(() => getBlueprintsForExam(selectedExam), [selectedExam]);
  const [selectedBlueprintId, setSelectedBlueprintId] = useState<MockBlueprintId>(
    () => getDefaultBlueprintForExam(selectedExam).id
  );
  const [mockSetSeed, setMockSetSeed] = useState<'set1' | 'set2' | 'set3'>('set1');
  const [miniSubject, setMiniSubject] = useState<string>(
    () => EXAM_CONFIGS[selectedExam].officialSubjects[0]?.name || 'Current Affairs 2026'
  );
  const [miniSetSeed, setMiniSetSeed] = useState<'mini1' | 'mini2' | 'mini3'>('mini1');
  const [caQuestionCount, setCaQuestionCount] = useState<number>(15);

  const [generatingMode, setGeneratingMode] = useState<string | null>(null);
  const [genProgress, setGenProgress] = useState<MockGenerationProgress | null>(null);
  const [genError, setGenError] = useState<string | null>(null);
  const [bgLoadProgress, setBgLoadProgress] = useState<MockGenerationProgress | null>(null);
  const [bgLoadError, setBgLoadError] = useState<string | null>(null);
  const [bgResumeCtx, setBgResumeCtx] = useState<{
    blueprintId: MockBlueprintId;
    setSeed: string;
    title?: string;
    language: NoteLanguage;
  } | null>(null);
  const abortControllerRef = useRef<AbortController | null>(null);

  // Active Exam Runner state
  const [activePack, setActivePack] = useState<QuizPack | null>(null);
  const [answers, setAnswers] = useState<(number | null)[]>([]);
  const [markedForReview, setMarkedForReview] = useState<boolean[]>([]);
  const [visitedQuestions, setVisitedQuestions] = useState<boolean[]>([]);
  const [currentIndex, setCurrentIndex] = useState<number>(0);
  const [secondsLeft, setSecondsLeft] = useState<number>(0);
  const [paletteDrawerOpen, setPaletteDrawerOpen] = useState<boolean>(false);
  const [paletteSectionFilter, setPaletteSectionFilter] = useState<string>('ALL');
  const [showSubmitConfirm, setShowSubmitConfirm] = useState<boolean>(false);
  const [isTranslatingTest, setIsTranslatingTest] = useState<boolean>(false);

  // Language snapshots for active or reviewed questions so switching EN/TE/HI is instant
  const questionsByLangRef = useRef<Partial<Record<NoteLanguage, QuizQuestion[]>>>({});

  // Scorecard / Post-Test Analytics state
  const [viewResult, setViewResult] = useState<TestAttemptResult | null>(null);
  const [reviewFilter, setReviewFilter] = useState<'all' | 'wrong' | 'correct' | 'skipped'>('all');
  const [reviewSubjectFilter, setReviewSubjectFilter] = useState<string>('ALL');
  const [reviewPage, setReviewPage] = useState<number>(1);
  const [cacheTick, setCacheTick] = useState<number>(0);

  const examConfig = EXAM_CONFIGS[selectedExam];
  const activeBlueprint = useMemo(
    () =>
      examBlueprints.find((b) => b.id === selectedBlueprintId) ??
      getDefaultBlueprintForExam(selectedExam),
    [examBlueprints, selectedBlueprintId, selectedExam]
  );

  // Sync blueprint & mini-test subject when active exam changes
  useEffect(() => {
    setSelectedBlueprintId(getDefaultBlueprintForExam(selectedExam).id);
    setMiniSubject(
      EXAM_CONFIGS[selectedExam].officialSubjects[0]?.name || 'Current Affairs 2026'
    );
    setGenError(null);
  }, [selectedExam]);

  const miniSubjectOptions = useMemo(
    () => [
      ...examConfig.officialSubjects.map((s) => s.name),
      'Current Affairs 2026',
    ],
    [examConfig.officialSubjects]
  );

  const totalCatalogCount = useMemo(() => getExpandedTestSeriesCatalog().length, []);
  const examCatalog = useMemo(() => getQuizCatalogForExam(selectedExam), [selectedExam]);

  const filteredCatalog = useMemo(() => {
    return examCatalog.filter((item) => {
      if (selectedCategory !== 'All' && item.category !== selectedCategory) {
        return false;
      }
      if (quizSearch.trim()) {
        const q = quizSearch.toLowerCase();
        const hit =
          item.title.toLowerCase().includes(q) ||
          item.subject.toLowerCase().includes(q) ||
          item.category.toLowerCase().includes(q);
        if (!hit) return false;
      }
      return true;
    });
  }, [examCatalog, selectedCategory, quizSearch]);

  const CATALOG_PAGE_SIZE = 18;
  const totalCatalogPages = Math.max(1, Math.ceil(filteredCatalog.length / CATALOG_PAGE_SIZE));
  const pagedCatalog = useMemo(
    () =>
      filteredCatalog.slice(
        (catalogPage - 1) * CATALOG_PAGE_SIZE,
        catalogPage * CATALOG_PAGE_SIZE
      ),
    [filteredCatalog, catalogPage]
  );

  useEffect(() => {
    setCatalogPage(1);
  }, [selectedExam, selectedCategory, quizSearch]);

  const launchPack = (pack: QuizPack, initialLang: NoteLanguage = language) => {
    setGenError(null);
    setViewResult(null);
    setActivePack(pack);
    setAnswers(Array(pack.questions.length).fill(null));
    setMarkedForReview(Array(pack.questions.length).fill(false));
    const initVisited = Array(pack.questions.length).fill(false);
    if (initVisited.length > 0) initVisited[0] = true;
    setVisitedQuestions(initVisited);
    setCurrentIndex(0);
    setSecondsLeft(pack.durationSeconds);
    setPaletteSectionFilter('ALL');
    setPaletteDrawerOpen(false);
    setShowSubmitConfirm(false);
    setReviewFilter('all');
    setReviewSubjectFilter('ALL');
    setReviewPage(1);
    questionsByLangRef.current = { [initialLang]: pack.questions };
  };

  // Mark current question as visited whenever user navigates
  useEffect(() => {
    if (!activePack) return;
    setVisitedQuestions((prev) => {
      if (prev[currentIndex]) return prev;
      const next = [...prev];
      next[currentIndex] = true;
      return next;
    });
  }, [activePack, currentIndex]);

  // Chunked Trilingual Translation inside Active Test Runner (supports 150-question papers!)
  useEffect(() => {
    const targetQuestions = activePack?.questions ?? viewResult?.questionsSnapshot;
    const targetId = activePack?.id ?? viewResult?.id;
    const targetTitle = activePack?.title ?? viewResult?.packTitle ?? 'test';
    if (!targetQuestions || targetQuestions.length === 0) return;

    const existingForLang = questionsByLangRef.current[language];
    if (existingForLang && existingForLang.length === targetQuestions.length) {
      if (activePack && activePack.questions !== existingForLang) {
        setActivePack((prev) => (prev ? { ...prev, questions: existingForLang } : prev));
      } else if (
        viewResult &&
        viewResult.questionsSnapshot &&
        viewResult.questionsSnapshot !== existingForLang
      ) {
        setViewResult((prev) =>
          prev ? { ...prev, questionsSnapshot: existingForLang } : prev
        );
      }
      return;
    }

    if (language !== 'te_en' && language !== 'hi') return;

    const sample = targetQuestions
      .slice(0, 2)
      .map((q) => `${q.question} ${q.options.join(' ')}`)
      .join(' ');
    if (hasTargetLanguageScript(sample, language)) {
      questionsByLangRef.current[language] = targetQuestions;
      return;
    }

    let cancelled = false;
    setIsTranslatingTest(true);
    const titleSlug = targetTitle
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '_')
      .slice(0, 28);

    const run = async () => {
      try {
        const finalList = await translateQuestionsChunked({
          cachePrefix: `test_${selectedExam}_${targetId}_${titleSlug}_${targetQuestions.length}`,
          questions: targetQuestions,
          targetLanguage: language,
          priorityIndex: activePack ? currentIndex : (reviewPage - 1) * 25,
          accessToken,
          isCancelled: () => cancelled,
          onProgressUpdate: (updated) => {
            if (cancelled) return;
            questionsByLangRef.current[language] = updated;
            if (activePack) {
              setActivePack((prev) => (prev ? { ...prev, questions: updated } : prev));
            } else if (viewResult) {
              setViewResult((prev) =>
                prev ? { ...prev, questionsSnapshot: updated } : prev
              );
            }
          },
        });
        if (!cancelled) {
          questionsByLangRef.current[language] = finalList;
        }
      } catch (err) {
        console.error('[TestSeriesTab] Chunked translation skip:', err);
      } finally {
        if (!cancelled) setIsTranslatingTest(false);
      }
    };
    void run();

    return () => {
      cancelled = true;
    };
  }, [language, activePack?.id, viewResult?.id, selectedExam, accessToken]);

  useEffect(() => {
    return () => {
      abortControllerRef.current?.abort();
    };
  }, []);

  const cancelGeneration = () => {
    abortControllerRef.current?.abort();
    abortControllerRef.current = null;
    setGeneratingMode(null);
    setGenProgress(null);
    setBgLoadProgress(null);
    setBgLoadError(null);
    setLoadingCatalogId(null);
  };

  const appendPackToActive = (updatedPack: QuizPack, targetLang: NoteLanguage) => {
    setActivePack((prev) => {
      if (!prev) return prev;
      if (updatedPack.questions.length <= prev.questions.length) return prev;
      return {
        ...prev,
        subtitle: updatedPack.subtitle,
        questions: updatedPack.questions,
      };
    });
    const nextLen = updatedPack.questions.length;
    setAnswers((prev) =>
      prev.length >= nextLen ? prev : [...prev, ...Array(nextLen - prev.length).fill(null)]
    );
    setMarkedForReview((prev) =>
      prev.length >= nextLen ? prev : [...prev, ...Array(nextLen - prev.length).fill(false)]
    );
    setVisitedQuestions((prev) =>
      prev.length >= nextLen ? prev : [...prev, ...Array(nextLen - prev.length).fill(false)]
    );
    if (
      !questionsByLangRef.current[targetLang] ||
      (questionsByLangRef.current[targetLang]?.length ?? 0) < nextLen
    ) {
      questionsByLangRef.current[targetLang] = updatedPack.questions;
    }
  };

  const handleLaunchFullOfficialMock = async (
    forceRefresh = false,
    overrideSetSeed?: string,
    overrideTitle?: string,
    resumeInPlace = false,
    overrideBlueprintId?: MockBlueprintId,
    overrideLanguage?: NoteLanguage
  ) => {
    const bp = OFFICIAL_MOCK_BLUEPRINTS[overrideBlueprintId || activeBlueprint.id];
    const seed = overrideSetSeed || mockSetSeed;
    const runLang = overrideLanguage || language;

    abortControllerRef.current?.abort();
    const controller = new AbortController();
    abortControllerRef.current = controller;

    setGenError(null);
    setBgLoadError(null);
    setBgResumeCtx({
      blueprintId: bp.id,
      setSeed: seed,
      title: overrideTitle,
      language: runLang,
    });

    const totalBatchesEst = Math.ceil(bp.totalQuestions / 10);

    if (!resumeInPlace) {
      setGeneratingMode(`full:${bp.id}`);
      setGenProgress({
        completedBatches: 0,
        totalBatches: totalBatchesEst,
        questionsReady: 0,
        totalTarget: bp.totalQuestions,
        label: `Preparing Questions 1–10 (instant start)...`,
      });
    } else {
      setBgLoadProgress((prev) =>
        prev
          ? { ...prev, label: `Resuming ${prev.questionsReady}/${bp.totalQuestions} Qs...` }
          : {
              completedBatches: 0,
              totalBatches: totalBatchesEst,
              questionsReady: 0,
              totalTarget: bp.totalQuestions,
              label: `Resuming mock generation...`,
            }
      );
    }

    let launchedTestScreen = resumeInPlace;

    try {
      await generateFullOfficialMock({
        blueprint: bp,
        language: runLang,
        setSeed: seed,
        overrideTitle,
        forceRefresh,
        accessToken,
        signal: controller.signal,
        onProgress: (prog) => {
          if (!launchedTestScreen) {
            setGenProgress(prog);
          } else if (prog.completedBatches < prog.totalBatches) {
            setBgLoadProgress(prog);
          }
        },
        onFirstBatchReady: (partialPack, prog) => {
          if (controller.signal.aborted) return;
          if (!resumeInPlace) {
            launchedTestScreen = true;
            setGeneratingMode(null);
            setGenProgress(null);
            setLoadingCatalogId(null);
            launchPack(partialPack, runLang);
          } else {
            appendPackToActive(partialPack, runLang);
          }
          if (prog.completedBatches < prog.totalBatches) {
            setBgLoadProgress(prog);
          } else {
            setBgLoadProgress(null);
            setBgLoadError(null);
          }
        },
        onBatchUpdate: (updatedPack, prog) => {
          if (controller.signal.aborted) return;
          appendPackToActive(updatedPack, runLang);
          if (prog.completedBatches < prog.totalBatches) {
            setBgLoadProgress(prog);
          } else {
            setBgLoadProgress(null);
            setBgLoadError(null);
          }
        },
        onBackgroundError: (message, prog) => {
          if (controller.signal.aborted) return;
          setBgLoadProgress(prog);
          setBgLoadError(message);
        },
      });
      if (!controller.signal.aborted) {
        setCacheTick((n) => n + 1);
      }
    } catch (err: unknown) {
      if (controller.signal.aborted || (err instanceof Error && err.name === 'AbortError')) {
        return;
      }
      const msg =
        err instanceof Error
          ? err.message
          : 'Could not complete full-length paper generation. Please retry.';
      if (launchedTestScreen) {
        setBgLoadError(msg);
      } else {
        setGenError(msg);
      }
    } finally {
      if (abortControllerRef.current === controller) {
        abortControllerRef.current = null;
      }
      if (!resumeInPlace) {
        setGeneratingMode(null);
        setGenProgress(null);
      }
    }
  };

  const handleLaunchSectionalMiniTest = async (
    forceRefresh = false,
    overrideSubject?: string,
    overrideSeed?: string,
    overrideTitle?: string
  ) => {
    const subj = overrideSubject || miniSubject;
    const seed = overrideSeed || miniSetSeed;
    const controller = new AbortController();
    abortControllerRef.current = controller;

    setGenError(null);
    setGeneratingMode('sectional_mini');
    setGenProgress({
      completedBatches: 0,
      totalBatches: 1,
      questionsReady: 0,
      totalTarget: 25,
      label: `Generating 25-Question ${subj} Mini-Test (30 Mins)...`,
    });

    try {
      const pack = await generateSectionalMiniTest({
        examId: selectedExam,
        subject: subj,
        title: overrideTitle,
        setSeed: seed,
        language,
        forceRefresh,
        accessToken,
        signal: controller.signal,
      });
      setCacheTick((n) => n + 1);
      launchPack(pack, language);
    } catch (err: unknown) {
      if (err instanceof Error && err.name === 'AbortError') return;
      const msg =
        err instanceof Error
          ? err.message
          : 'Could not generate 25-question Sectional Mini-Test. Please retry.';
      setGenError(msg);
    } finally {
      abortControllerRef.current = null;
      setGeneratingMode(null);
      setGenProgress(null);
    }
  };

  const handleLaunchCurrentAffairsTest = async (forceRefresh = false) => {
    const templateId: QuizPackId = 'current_affairs';
    const storageKey = getTestStorageKey(
      selectedExam,
      templateId,
      caQuestionCount,
      language
    );
    const cloudCacheKey = `test_v26_${selectedExam}_${templateId}_${caQuestionCount}_${language}`;

    setGenError(null);
    setGeneratingMode('current_affairs');
    setGenProgress({
      completedBatches: 0,
      totalBatches: 1,
      questionsReady: 0,
      totalTarget: caQuestionCount,
      label: `Generating ${caQuestionCount} Exam-Level 2026 Current Affairs MCQs...`,
    });

    try {
      const result = await generateReliableAI<{ pack: QuizPack }>({
        cacheKey: storageKey,
        cloudCacheKey,
        contentType: 'test_series',
        endpoint: 'test-series/generate',
        body: {
          examId: selectedExam,
          testType: templateId,
          questionCount: caQuestionCount,
          language,
        },
        forceRefresh,
        accessToken,
        validatePayload: (raw) => {
          if (!raw || typeof raw !== 'object') return null;
          const obj = raw as { pack?: QuizPack };
          if (obj.pack && Array.isArray(obj.pack.questions) && obj.pack.questions.length > 0) {
            return { pack: obj.pack };
          }
          return null;
        },
        fallbackValue: () => ({
          pack: {
            ...FALLBACK_TEST_PACKS.current_affairs,
            positiveMarks: activeBlueprint.positiveMarks,
            negativeMarks: activeBlueprint.negativeMarks,
          },
        }),
      });

      setCacheTick((n) => n + 1);
      launchPack(
        {
          ...result.data.pack,
          positiveMarks: activeBlueprint.positiveMarks,
          negativeMarks: activeBlueprint.negativeMarks,
        },
        language
      );
    } catch (err: unknown) {
      console.error('[TestSeriesTab] CA test fallback:', err);
      launchPack(FALLBACK_TEST_PACKS.current_affairs, 'en');
    } finally {
      setGeneratingMode(null);
      setGenProgress(null);
    }
  };

  const handleStartCatalogItem = async (item: ExpandedQuizCatalogItem) => {
    setGenError(null);
    if (item.category === 'Full-Length Prelims Mock Tests') {
      setLoadingCatalogId(item.id);
      try {
        await handleLaunchFullOfficialMock(false, item.id, item.title);
      } finally {
        setLoadingCatalogId(null);
      }
      return;
    }

    if (item.category === 'Subject-Wise Sectional Tests') {
      setLoadingCatalogId(item.id);
      try {
        await handleLaunchSectionalMiniTest(false, item.subject, item.id, item.title);
      } finally {
        setLoadingCatalogId(null);
      }
      return;
    }

    setLoadingCatalogId(item.id);
    const isPyq = item.category === 'PYQ Practice (1996-2026)';
    const endpoint = isPyq ? 'pyq/practice' : 'test-series/generate';
    const testType: QuizPackId =
      item.category === 'Daily CA Quizzes' ? 'current_affairs' : 'sectional_mini';
    const langCacheVer = language === 'te_en' ? TELUGU_CACHE_VERSION : PROD_CACHE_VERSION;

    try {
      const result = await generateReliableAI<{ pack: QuizPack }>({
        cacheKey: `qcat_${item.id}_${language}_${langCacheVer}`,
        cloudCacheKey: `qcat_${item.id}_${language}_${langCacheVer}`,
        contentType: 'test_series',
        endpoint,
        body: isPyq
          ? {
              examId: selectedExam,
              subject: item.subject,
              paperTitle: item.title,
              yearRange: '1996-2026',
              questionCount: Math.min(20, item.questionCount),
              language,
            }
          : {
              examId: selectedExam,
              testType,
              questionCount: Math.min(25, item.questionCount),
              subject: item.subject,
              topicTitle: item.title,
              language,
            },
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
          pack: isPyq
            ? {
                id: 'full_mock',
                title: item.title,
                subtitle: `${examConfig.label} · ${item.subject}`,
                durationSeconds: item.durationMinutes * 60,
                positiveMarks: activeBlueprint.positiveMarks,
                negativeMarks: activeBlueprint.negativeMarks,
                questions: buildBuiltinPyqPracticeQuestions(
                  selectedExam,
                  item.subject,
                  '1996-2026'
                ),
              }
            : {
                ...FALLBACK_TEST_PACKS[testType],
                title: item.title,
                subtitle: `${examConfig.label} · ${item.subject}`,
                durationSeconds: item.durationMinutes * 60,
                positiveMarks: activeBlueprint.positiveMarks,
                negativeMarks: activeBlueprint.negativeMarks,
              },
        }),
      });

      launchPack(
        {
          ...result.data.pack,
          title: item.title,
          positiveMarks: activeBlueprint.positiveMarks,
          negativeMarks: activeBlueprint.negativeMarks,
          durationSeconds: item.durationMinutes * 60,
        },
        language
      );
    } finally {
      setLoadingCatalogId(null);
    }
  };

  const finalizeTest = (
    pack: QuizPack,
    currentAnswers: (number | null)[],
    remainingSeconds: number
  ) => {
    let correctCount = 0;
    let wrongCount = 0;
    let unattemptedCount = 0;

    pack.questions.forEach((q, idx) => {
      const userAns = currentAnswers[idx];
      if (userAns === null) {
        unattemptedCount += 1;
      } else if (userAns === q.correctIndex) {
        correctCount += 1;
      } else {
        wrongCount += 1;
      }
    });

    const pos = pack.positiveMarks ?? activeBlueprint.positiveMarks ?? examConfig.positiveMarks;
    const neg = pack.negativeMarks ?? activeBlueprint.negativeMarks ?? examConfig.negativeMarks;
    const rawNet = correctCount * pos - wrongCount * neg;
    const netScore = Number(rawNet.toFixed(2));
    const maxScore = Number((pack.questions.length * pos).toFixed(2));
    const attempted = correctCount + wrongCount;
    const accuracyPercent =
      attempted > 0 ? Math.round((correctCount / attempted) * 100) : 0;
    const timeTakenSeconds = Math.max(1, pack.durationSeconds - remainingSeconds);

    const result: TestAttemptResult = {
      id: `res-${Date.now()}`,
      packId: pack.id,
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
      sources: pack.sources,
    };

    abortControllerRef.current?.abort();
    abortControllerRef.current = null;
    setBgLoadProgress(null);
    setBgLoadError(null);
    onSaveResult(result);
    setShowSubmitConfirm(false);
    setPaletteDrawerOpen(false);
    setActivePack(null);
    setReviewFilter('all');
    setReviewSubjectFilter('ALL');
    setReviewPage(1);
    setViewResult(result);
  };

  // Live countdown timer
  useEffect(() => {
    if (!activePack) return;
    if (secondsLeft <= 0) {
      finalizeTest(activePack, answers, 0);
      return;
    }

    const timer = window.setInterval(() => {
      setSecondsLeft((prev) => prev - 1);
    }, 1000);

    return () => window.clearInterval(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activePack, secondsLeft]);

  if (isHardLocked) {
    return (
      <div className="bg-white border border-amber-200 rounded-2xl p-6 sm:p-8 text-center space-y-4">
        <div className="w-12 h-12 rounded-2xl bg-amber-50 border border-amber-200 text-amber-700 flex items-center justify-center mx-auto">
          <Lock className="w-6 h-6" aria-hidden="true" />
        </div>
        <div className="space-y-1.5 max-w-md mx-auto">
          <h2 className="text-lg sm:text-xl font-bold text-slate-900">
            Test Series &amp; PYQs Locked · 7-Day Free Trial Ended
          </h2>
          <p className="text-xs sm:text-sm text-slate-600">
            Upgrade to Sankalp Prep Pro (₹99/month or ₹999/year · Save ₹189 · 2 Months Free) to unlock full-length mock tests, sectional tests, and 30-Year PYQ papers.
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

  // 1. SCORECARD & POST-TEST ANALYTICS VIEW
  if (viewResult) {
    const questions = viewResult.questionsSnapshot || [];
    const positiveTotal = Number(
      (viewResult.correctCount * viewResult.positiveMarksEach).toFixed(2)
    );
    const penaltyTotal = Number(
      (viewResult.wrongCount * viewResult.negativeMarksEach).toFixed(2)
    );
    const scorePercent =
      viewResult.maxScore > 0
        ? Math.max(0, Math.round((viewResult.netScore / viewResult.maxScore) * 100))
        : 0;
    const avgSecPerQ =
      viewResult.totalQuestions > 0
        ? Math.round(viewResult.timeTakenSeconds / viewResult.totalQuestions)
        : 0;

    const subjectStatsMap = new Map<
      string,
      { total: number; correct: number; wrong: number; skipped: number; net: number }
    >();
    questions.forEach((q, idx) => {
      const entry = subjectStatsMap.get(q.category) || {
        total: 0,
        correct: 0,
        wrong: 0,
        skipped: 0,
        net: 0,
      };
      entry.total += 1;
      const ans = viewResult.answers[idx];
      if (ans === null) {
        entry.skipped += 1;
      } else if (ans === q.correctIndex) {
        entry.correct += 1;
        entry.net += viewResult.positiveMarksEach;
      } else {
        entry.wrong += 1;
        entry.net -= viewResult.negativeMarksEach;
      }
      subjectStatsMap.set(q.category, entry);
    });

    const subjectNames = Array.from(subjectStatsMap.keys());

    const filteredQuestions = questions
      .map((q, idx) => ({ q, idx, userAns: viewResult.answers[idx] }))
      .filter(({ q, userAns }) => {
        if (reviewSubjectFilter !== 'ALL' && q.category !== reviewSubjectFilter) {
          return false;
        }
        if (reviewFilter === 'correct') return userAns === q.correctIndex;
        if (reviewFilter === 'wrong')
          return userAns !== null && userAns !== q.correctIndex;
        if (reviewFilter === 'skipped') return userAns === null;
        return true;
      });

    const REVIEW_PAGE_SIZE = 25;
    const totalReviewPages = Math.max(
      1,
      Math.ceil(filteredQuestions.length / REVIEW_PAGE_SIZE)
    );
    const safeReviewPage = Math.min(reviewPage, totalReviewPages);
    const pagedReviewQuestions = filteredQuestions.slice(
      (safeReviewPage - 1) * REVIEW_PAGE_SIZE,
      safeReviewPage * REVIEW_PAGE_SIZE
    );

    return (
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <button
            type="button"
            onClick={() => setViewResult(null)}
            className="min-h-[44px] px-3.5 py-2 rounded-xl bg-white border border-slate-200 text-sm font-semibold text-slate-700 hover:text-slate-900 inline-flex items-center gap-2 whitespace-nowrap"
          >
            <ChevronLeft className="w-4 h-4" aria-hidden="true" />
            <span>Back to Test Series</span>
          </button>

          <div className="flex flex-wrap items-center gap-2">
            <div
              role="group"
              aria-label="Solution review language"
              className="inline-flex items-center p-1 rounded-xl bg-slate-100 border border-slate-200"
            >
              <button
                type="button"
                onClick={() => onChangeLanguage('en')}
                className={`min-h-[34px] px-2.5 py-1 rounded-lg text-xs font-semibold transition-colors ${
                  language === 'en' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
                }`}
              >
                EN
              </button>
              <button
                type="button"
                onClick={() => onChangeLanguage('te_en')}
                className={`min-h-[34px] px-2.5 py-1 rounded-lg text-xs font-semibold transition-colors inline-flex items-center gap-1 ${
                  language === 'te_en' ? 'bg-indigo-700 text-white shadow-xs' : 'text-slate-600'
                }`}
              >
                {isTranslatingTest && language === 'te_en' && (
                  <Loader2 className="w-3 h-3 animate-spin" aria-hidden="true" />
                )}
                <span>తెలుగు</span>
              </button>
              <button
                type="button"
                onClick={() => onChangeLanguage('hi')}
                className={`min-h-[34px] px-2.5 py-1 rounded-lg text-xs font-semibold transition-colors inline-flex items-center gap-1 ${
                  language === 'hi' ? 'bg-amber-600 text-white shadow-xs' : 'text-slate-600'
                }`}
              >
                {isTranslatingTest && language === 'hi' && (
                  <Loader2 className="w-3 h-3 animate-spin" aria-hidden="true" />
                )}
                <span>हिंदी</span>
              </button>
            </div>

            <button
              type="button"
              onClick={() => {
                if (questions.length > 0) {
                  launchPack(
                    {
                      id: viewResult.packId,
                      title: viewResult.packTitle,
                      subtitle: `${EXAM_CONFIGS[viewResult.examId].label} Retake`,
                      durationSeconds:
                        viewResult.packId === 'upsc_csat'
                          ? 120 * 60
                          : viewResult.totalQuestions >= 80
                          ? activeBlueprint.durationMinutes * 60
                          : viewResult.packId === 'sectional_mini'
                          ? 30 * 60
                          : 15 * 60,
                      positiveMarks: viewResult.positiveMarksEach,
                      negativeMarks: viewResult.negativeMarksEach,
                      maxMarks: viewResult.maxScore,
                      questions,
                      sources: viewResult.sources,
                    },
                    language
                  );
                }
              }}
              className="min-h-[44px] px-4 py-2 rounded-xl bg-blue-700 text-white text-sm font-semibold hover:bg-blue-800 inline-flex items-center gap-2 whitespace-nowrap"
            >
              <RotateCcw className="w-4 h-4" aria-hidden="true" />
              <span>Retake This Paper</span>
            </button>
          </div>
        </div>

        <section className="bg-white border border-slate-200 rounded-2xl p-5 sm:p-6 space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-100 pb-5">
            <div>
              <div className="text-xs font-semibold text-blue-700">
                Post-Test Official Scorecard · {EXAM_CONFIGS[viewResult.examId].label}
              </div>
              <h1 className="text-xl sm:text-2xl font-bold text-slate-900 mt-1">
                {viewResult.packTitle}
              </h1>
              <p className="text-xs text-slate-500 mt-1 tabular-nums">
                Marking: +{viewResult.positiveMarksEach} correct, -
                {viewResult.negativeMarksEach} wrong · Time taken{' '}
                {formatClock(viewResult.timeTakenSeconds)} (~{avgSecPerQ}s/Q)
              </p>
            </div>

            <div className="sm:text-right">
              <div className="text-xs text-slate-500 font-medium">
                Net Score ({scorePercent}%)
              </div>
              <div className="text-3xl font-bold text-slate-900 font-mono tabular-nums mt-0.5">
                {viewResult.netScore.toFixed(2)}{' '}
                <span className="text-base font-medium text-slate-400">
                  / {viewResult.maxScore.toFixed(2)}
                </span>
              </div>
              <div className="text-xs text-slate-600 mt-1 tabular-nums">
                (+{positiveTotal.toFixed(2)} earned, -{penaltyTotal.toFixed(2)} negative)
              </div>
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div className="p-3.5 rounded-xl bg-emerald-50/70 border border-emerald-200">
              <div className="flex items-center gap-1.5 text-xs font-semibold text-emerald-800">
                <CheckCircle2 className="w-4 h-4" aria-hidden="true" />
                <span>Correct</span>
              </div>
              <div className="text-2xl font-bold text-emerald-900 tabular-nums mt-1">
                {viewResult.correctCount}
              </div>
            </div>

            <div className="p-3.5 rounded-xl bg-red-50/70 border border-red-200">
              <div className="flex items-center gap-1.5 text-xs font-semibold text-red-800">
                <XCircle className="w-4 h-4" aria-hidden="true" />
                <span>Wrong</span>
              </div>
              <div className="text-2xl font-bold text-red-900 tabular-nums mt-1">
                {viewResult.wrongCount}
              </div>
            </div>

            <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200">
              <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-700">
                <MinusCircle className="w-4 h-4" aria-hidden="true" />
                <span>Skipped</span>
              </div>
              <div className="text-2xl font-bold text-slate-900 tabular-nums mt-1">
                {viewResult.unattemptedCount}
              </div>
            </div>

            <div className="p-3.5 rounded-xl bg-blue-50/70 border border-blue-200">
              <div className="flex items-center gap-1.5 text-xs font-semibold text-blue-800">
                <AlertCircle className="w-4 h-4" aria-hidden="true" />
                <span>Accuracy</span>
              </div>
              <div className="text-2xl font-bold text-blue-900 tabular-nums mt-1">
                {viewResult.accuracyPercent}%
              </div>
            </div>
          </div>

          {subjectStatsMap.size > 0 && (
            <div className="space-y-3 pt-1">
              <h2 className="text-sm font-bold text-slate-900">
                Subject-Wise Performance Breakdown
              </h2>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {Array.from(subjectStatsMap.entries()).map(([cat, stats]) => {
                  const attemptedSub = stats.correct + stats.wrong;
                  const accPct =
                    attemptedSub > 0
                      ? Math.round((stats.correct / attemptedSub) * 100)
                      : 0;
                  const subMax = Number(
                    (stats.total * viewResult.positiveMarksEach).toFixed(2)
                  );
                  return (
                    <div
                      key={cat}
                      className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-2"
                    >
                      <div className="flex items-center justify-between gap-2 text-xs">
                        <span className="font-bold text-slate-900 truncate">{cat}</span>
                        <span className="font-mono font-bold text-blue-800 tabular-nums shrink-0">
                          {stats.net.toFixed(2)} / {subMax} M
                        </span>
                      </div>
                      <div className="flex items-center justify-between text-[11px] text-slate-600 tabular-nums">
                        <span>
                          {stats.correct} Correct · {stats.wrong} Wrong · {stats.skipped} Skipped
                        </span>
                        <span className="font-semibold text-slate-800">
                          {accPct}% Accuracy
                        </span>
                      </div>
                      <div className="h-2 rounded-full bg-slate-200 overflow-hidden">
                        <div
                          className="h-full bg-blue-700 rounded-full"
                          style={{ width: `${Math.round((stats.correct / stats.total) * 100)}%` }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {viewResult.sources && viewResult.sources.length > 0 && (
            <div className="space-y-2 pt-2 border-t border-slate-100">
              <div className="flex items-center gap-1.5 text-xs font-bold text-slate-800">
                <Globe className="w-3.5 h-3.5 text-blue-700" aria-hidden="true" />
                <span>Verified Google Search Grounding Sources</span>
              </div>
              <div className="flex flex-wrap gap-2">
                {viewResult.sources.map((src, sIdx) => (
                  <a
                    key={`${src.uri}-${sIdx}`}
                    href={src.uri}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-50 border border-slate-200 hover:border-blue-300 text-xs text-blue-700 font-medium max-w-full"
                  >
                    <span className="truncate max-w-[220px]">{src.title}</span>
                    <ExternalLink className="w-3 h-3 shrink-0" aria-hidden="true" />
                  </a>
                ))}
              </div>
            </div>
          )}
        </section>

        {questions.length > 0 && (
          <section className="space-y-4">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
              <div>
                <h2 className="text-lg font-bold text-slate-900">
                  Solution &amp; Trap Analysis Review ({filteredQuestions.length} Qs)
                </h2>
                {isTranslatingTest && (
                  <p className="text-xs text-indigo-700 mt-0.5 inline-flex items-center gap-1">
                    <Loader2 className="w-3 h-3 animate-spin" aria-hidden="true" />
                    <span>
                      Translating solutions into {language === 'te_en' ? 'తెలుగు' : 'हिंदी'}...
                    </span>
                  </p>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {subjectNames.length > 1 && (
                  <select
                    aria-label="Filter solutions by subject"
                    value={reviewSubjectFilter}
                    onChange={(e) => {
                      setReviewSubjectFilter(e.target.value);
                      setReviewPage(1);
                    }}
                    className="min-h-[38px] px-3 py-1.5 rounded-xl border border-slate-200 bg-white text-xs font-semibold text-slate-700"
                  >
                    <option value="ALL">All Subjects ({questions.length})</option>
                    {subjectNames.map((sub) => (
                      <option key={sub} value={sub}>
                        {sub}
                      </option>
                    ))}
                  </select>
                )}

                <div className="flex items-center gap-1 overflow-x-auto p-1 rounded-xl bg-slate-100 border border-slate-200">
                  {(
                    [
                      { id: 'all', label: 'All' },
                      { id: 'wrong', label: 'Wrong' },
                      { id: 'correct', label: 'Correct' },
                      { id: 'skipped', label: 'Skipped' },
                    ] as const
                  ).map((tab) => (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => {
                        setReviewFilter(tab.id);
                        setReviewPage(1);
                      }}
                      className={`min-h-[32px] px-3 py-1 rounded-lg text-xs font-semibold whitespace-nowrap transition-colors ${
                        reviewFilter === tab.id
                          ? 'bg-white text-slate-900 shadow-xs'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      {tab.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div className="space-y-3.5">
              {pagedReviewQuestions.map(({ q, idx, userAns }) => {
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
                        <span className="inline-flex items-center gap-1 font-semibold text-slate-600">
                          <MinusCircle className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>Skipped (0.00)</span>
                        </span>
                      ) : isCorrect ? (
                        <span className="inline-flex items-center gap-1 font-semibold text-emerald-700">
                          <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>Correct (+{viewResult.positiveMarksEach})</span>
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 font-semibold text-red-700">
                          <XCircle className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>Wrong (-{viewResult.negativeMarksEach})</span>
                        </span>
                      )}
                    </div>

                    <h3 className="text-sm sm:text-base font-semibold text-slate-900 leading-relaxed whitespace-pre-line">
                      {q.question}
                    </h3>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      {q.options.map((opt, optIdx) => {
                        const isRightOpt = optIdx === q.correctIndex;
                        const isUserWrong = optIdx === userAns && !isRightOpt;
                        return (
                          <div
                            key={optIdx}
                            className={`px-3 py-2.5 rounded-xl border text-xs sm:text-sm flex items-start gap-2 ${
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

                    <p className="text-xs sm:text-sm text-slate-700 bg-slate-50 border border-slate-200 rounded-xl p-3 leading-relaxed whitespace-pre-line">
                      <span className="font-semibold text-slate-900">
                        Solution &amp; Trap Analysis:{' '}
                      </span>
                      {q.explanation}
                    </p>
                  </article>
                );
              })}
            </div>

            {totalReviewPages > 1 && (
              <div className="flex items-center justify-between gap-3 bg-white border border-slate-200 rounded-2xl p-3.5 text-xs">
                <span className="text-slate-600 tabular-nums">
                  Showing Q{(safeReviewPage - 1) * REVIEW_PAGE_SIZE + 1}–
                  {Math.min(
                    safeReviewPage * REVIEW_PAGE_SIZE,
                    filteredQuestions.length
                  )}{' '}
                  of {filteredQuestions.length}
                </span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={safeReviewPage <= 1}
                    onClick={() => setReviewPage((p) => Math.max(1, p - 1))}
                    className="min-h-[36px] px-3 py-1.5 rounded-xl border border-slate-200 bg-slate-50 disabled:opacity-40 font-semibold text-slate-700 inline-flex items-center gap-1"
                  >
                    <ChevronLeft className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Prev</span>
                  </button>
                  <span className="font-mono font-bold text-slate-900 tabular-nums">
                    {safeReviewPage} / {totalReviewPages}
                  </span>
                  <button
                    type="button"
                    disabled={safeReviewPage >= totalReviewPages}
                    onClick={() =>
                      setReviewPage((p) => Math.min(totalReviewPages, p + 1))
                    }
                    className="min-h-[36px] px-3 py-1.5 rounded-xl border border-slate-200 bg-slate-50 disabled:opacity-40 font-semibold text-slate-700 inline-flex items-center gap-1"
                  >
                    <span>Next</span>
                    <ChevronRight className="w-3.5 h-3.5" aria-hidden="true" />
                  </button>
                </div>
              </div>
            )}
          </section>
        )}
      </div>
    );
  }

  // 2. REAL EXAM HALL INTERFACE (ACTIVE TEST RUNNER)
  if (activePack) {
    const currentQ = activePack.questions[currentIndex];
    const selectedOpt = answers[currentIndex];
    const isMarked = markedForReview[currentIndex];
    const isLowTime = secondsLeft <= 300;
    const packPos =
      activePack.positiveMarks ?? activeBlueprint.positiveMarks ?? examConfig.positiveMarks;
    const packNeg =
      activePack.negativeMarks ?? activeBlueprint.negativeMarks ?? examConfig.negativeMarks;

    let answeredCount = 0;
    let markedOnlyCount = 0;
    let answeredAndMarkedCount = 0;
    let notVisitedCount = 0;
    let visitedUnansweredCount = 0;

    activePack.questions.forEach((_, idx) => {
      const hasAns = answers[idx] !== null;
      const flagged = markedForReview[idx];
      const visited = visitedQuestions[idx];
      if (hasAns && flagged) answeredAndMarkedCount += 1;
      else if (hasAns) answeredCount += 1;
      else if (flagged) markedOnlyCount += 1;
      else if (visited) visitedUnansweredCount += 1;
      else notVisitedCount += 1;
    });

    const totalAnswered = answeredCount + answeredAndMarkedCount;
    const totalMarked = markedOnlyCount + answeredAndMarkedCount;
    const paletteSections = Array.from(
      new Set(activePack.questions.map((q) => q.category))
    );
    const paletteItems = activePack.questions
      .map((q, idx) => ({ q, idx }))
      .filter(({ q }) =>
        paletteSectionFilter === 'ALL' ? true : q.category === paletteSectionFilter
      );

    const renderPaletteContent = (onPicked?: () => void) => (
      <div className="space-y-3.5">
        <div className="grid grid-cols-2 gap-2 text-[11px] font-semibold">
          <div className="px-2.5 py-1.5 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-900 flex items-center justify-between">
            <span>Answered</span>
            <span className="font-mono font-bold">{answeredCount}</span>
          </div>
          <div className="px-2.5 py-1.5 rounded-lg bg-amber-50 border border-amber-200 text-amber-900 flex items-center justify-between">
            <span>Marked</span>
            <span className="font-mono font-bold">{markedOnlyCount}</span>
          </div>
          <div className="px-2.5 py-1.5 rounded-lg bg-indigo-50 border border-indigo-200 text-indigo-900 flex items-center justify-between">
            <span>Ans + Mark</span>
            <span className="font-mono font-bold">{answeredAndMarkedCount}</span>
          </div>
          <div className="px-2.5 py-1.5 rounded-lg bg-slate-100 border border-slate-200 text-slate-700 flex items-center justify-between">
            <span>Not Visited</span>
            <span className="font-mono font-bold">{notVisitedCount}</span>
          </div>
        </div>

        {paletteSections.length > 1 && (
          <select
            aria-label="Filter question palette by section"
            value={paletteSectionFilter}
            onChange={(e) => setPaletteSectionFilter(e.target.value)}
            className="w-full min-h-[36px] px-2.5 py-1.5 rounded-xl border border-slate-200 bg-slate-50 text-xs font-semibold text-slate-800"
          >
            <option value="ALL">
              All Sections ({activePack.questions.length} Qs)
            </option>
            {paletteSections.map((sec) => (
              <option key={sec} value={sec}>
                {sec}
              </option>
            ))}
          </select>
        )}

        <div className="grid grid-cols-5 gap-1.5 max-h-[360px] overflow-y-auto pr-1">
          {paletteItems.map(({ q, idx }) => {
            const isCurrent = idx === currentIndex;
            const hasAns = answers[idx] !== null;
            const isFlagged = markedForReview[idx];
            const isVisited = visitedQuestions[idx];

            let btnStyle =
              'bg-slate-50 border-slate-200 text-slate-600 hover:bg-slate-100';
            if (isCurrent) {
              btnStyle = 'bg-slate-900 border-slate-900 text-white';
            } else if (hasAns && isFlagged) {
              btnStyle = 'bg-indigo-100 border-indigo-400 text-indigo-950';
            } else if (isFlagged) {
              btnStyle = 'bg-amber-50 border-amber-300 text-amber-900';
            } else if (hasAns) {
              btnStyle = 'bg-emerald-50 border-emerald-400 text-emerald-900';
            } else if (isVisited) {
              btnStyle = 'bg-rose-50 border-rose-200 text-rose-800';
            }

            return (
              <button
                key={q.id}
                type="button"
                onClick={() => {
                  setCurrentIndex(idx);
                  onPicked?.();
                }}
                className={`min-h-[38px] rounded-xl text-xs font-mono font-bold tabular-nums border transition-colors ${btnStyle}`}
              >
                {idx + 1}
              </button>
            );
          })}
        </div>
      </div>
    );

    return (
      <div className="space-y-4">
        {/* Sticky Exam Header */}
        <div className="bg-white border border-slate-200 rounded-2xl p-3.5 sm:p-4 flex flex-wrap items-center justify-between gap-3">
          <div className="min-w-0">
            <div className="text-xs text-slate-500 tabular-nums">
              {examConfig.label} · +{packPos} / -{packNeg} marks ·{' '}
              <span className="font-semibold text-slate-700">
                {totalAnswered}/{activePack.questions.length} Answered
              </span>
            </div>
            <div className="text-sm sm:text-base font-bold text-slate-900 truncate flex flex-wrap items-center gap-2">
              <span className="truncate">{activePack.title}</span>
              {bgLoadProgress &&
                bgLoadProgress.completedBatches < bgLoadProgress.totalBatches &&
                !bgLoadError && (
                  <span
                    className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-indigo-50 border border-indigo-200 text-[11px] font-semibold text-indigo-800 tabular-nums shrink-0"
                    aria-live="polite"
                  >
                    <Loader2 className="w-3 h-3 animate-spin" aria-hidden="true" />
                    <span>
                      Loaded {activePack.questions.length}/{bgLoadProgress.totalTarget} Qs
                    </span>
                  </span>
                )}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <div
              role="group"
              aria-label="Test language mode"
              className="inline-flex items-center p-1 rounded-xl bg-slate-100 border border-slate-200"
            >
              <button
                type="button"
                onClick={() => onChangeLanguage('en')}
                className={`min-h-[32px] px-2.5 py-1 rounded-lg text-xs font-semibold transition-colors ${
                  language === 'en' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
                }`}
              >
                EN
              </button>
              <button
                type="button"
                onClick={() => onChangeLanguage('te_en')}
                className={`min-h-[32px] px-2.5 py-1 rounded-lg text-xs font-semibold transition-colors inline-flex items-center gap-1 ${
                  language === 'te_en' ? 'bg-indigo-700 text-white shadow-xs' : 'text-slate-600'
                }`}
              >
                {isTranslatingTest && language === 'te_en' && (
                  <Loader2 className="w-3 h-3 animate-spin" aria-hidden="true" />
                )}
                <span>తెలుగు</span>
              </button>
              <button
                type="button"
                onClick={() => onChangeLanguage('hi')}
                className={`min-h-[32px] px-2.5 py-1 rounded-lg text-xs font-semibold transition-colors inline-flex items-center gap-1 ${
                  language === 'hi' ? 'bg-amber-600 text-white shadow-xs' : 'text-slate-600'
                }`}
              >
                {isTranslatingTest && language === 'hi' && (
                  <Loader2 className="w-3 h-3 animate-spin" aria-hidden="true" />
                )}
                <span>हिंदी</span>
              </button>
            </div>

            <button
              type="button"
              onClick={() => setPaletteDrawerOpen(true)}
              className="lg:hidden min-h-[40px] px-3 py-1.5 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-800 text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap"
            >
              <Grid className="w-4 h-4 text-blue-700" aria-hidden="true" />
              <span>Palette ({totalAnswered}/{activePack.questions.length})</span>
            </button>

            <div
              className={`min-h-[40px] px-3 py-1.5 rounded-xl border font-mono text-sm font-bold tabular-nums inline-flex items-center gap-1.5 ${
                isLowTime
                  ? 'bg-red-50 border-red-300 text-red-700'
                  : 'bg-slate-50 border-slate-200 text-slate-900'
              }`}
              aria-live="polite"
            >
              <Clock className="w-4 h-4" aria-hidden="true" />
              <span>{formatClock(secondsLeft)}</span>
            </div>

            <button
              type="button"
              onClick={() => setShowSubmitConfirm(true)}
              className="min-h-[40px] px-4 py-2 rounded-xl bg-blue-700 text-white text-xs sm:text-sm font-semibold hover:bg-blue-800 whitespace-nowrap"
            >
              Submit Test
            </button>
          </div>
        </div>

        {bgLoadError && bgResumeCtx && (
          <div
            role="status"
            className="bg-amber-50 border border-amber-200 rounded-2xl px-4 py-3 flex flex-wrap items-center justify-between gap-2.5"
          >
            <div className="flex items-center gap-2 text-xs font-semibold text-amber-950 min-w-0">
              <AlertCircle className="w-4 h-4 text-amber-700 shrink-0" aria-hidden="true" />
              <span className="truncate">
                Load failed ({activePack.questions.length}/{bgLoadProgress?.totalTarget ?? activePack.questions.length} Qs ready). {bgLoadError}
              </span>
            </div>
            <button
              type="button"
              onClick={() =>
                void handleLaunchFullOfficialMock(
                  false,
                  bgResumeCtx.setSeed,
                  bgResumeCtx.title,
                  true,
                  bgResumeCtx.blueprintId,
                  bgResumeCtx.language
                )
              }
              className="min-h-[34px] px-3 py-1.5 rounded-xl bg-amber-700 hover:bg-amber-800 text-white text-xs font-semibold whitespace-nowrap shrink-0"
            >
              Resume Generation
            </button>
          </div>
        )}

        {/* Exam Hall Main Grid: Question Stage + Desktop Question Palette Panel */}
        <div className="grid grid-cols-1 lg:grid-cols-[1fr_320px] gap-4 items-start">
          <section className="bg-white border border-slate-200 rounded-2xl p-5 sm:p-6 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="text-xs text-slate-500 font-medium tabular-nums">
                Question {currentIndex + 1} of {activePack.questions.length} ·{' '}
                <span className="text-blue-700 font-semibold">
                  {currentQ.category}
                </span>
              </div>

              <button
                type="button"
                onClick={() =>
                  setMarkedForReview((prev) =>
                    prev.map((v, i) => (i === currentIndex ? !v : v))
                  )
                }
                className={`min-h-[36px] px-3 py-1.5 rounded-lg text-xs font-semibold border inline-flex items-center gap-1.5 whitespace-nowrap transition-colors ${
                  isMarked
                    ? 'bg-amber-50 border-amber-300 text-amber-800'
                    : 'bg-slate-50 border-slate-200 text-slate-600 hover:text-slate-900'
                }`}
              >
                <Flag className="w-3.5 h-3.5" aria-hidden="true" />
                <span>{isMarked ? 'Marked for Review' : 'Mark for Review'}</span>
              </button>
            </div>

            <h2 className="text-base sm:text-lg font-bold text-slate-900 leading-relaxed whitespace-pre-line">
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
                    className={`w-full min-h-[52px] px-4 py-3 rounded-xl border text-left text-sm flex items-start gap-3 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 ${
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

            <div className="flex flex-wrap items-center justify-between gap-2.5 pt-3 border-t border-slate-100">
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  disabled={currentIndex === 0}
                  onClick={() => setCurrentIndex((i) => Math.max(0, i - 1))}
                  className="min-h-[44px] px-3.5 py-2 rounded-xl border border-slate-200 bg-white text-xs sm:text-sm font-semibold text-slate-700 disabled:opacity-40 inline-flex items-center gap-1 whitespace-nowrap"
                >
                  <ChevronLeft className="w-4 h-4" aria-hidden="true" />
                  <span>Prev</span>
                </button>

                <button
                  type="button"
                  disabled={selectedOpt === null}
                  onClick={() =>
                    setAnswers((prev) =>
                      prev.map((v, i) => (i === currentIndex ? null : v))
                    )
                  }
                  className="min-h-[44px] px-3.5 py-2 rounded-xl border border-slate-200 bg-slate-50 text-xs sm:text-sm font-semibold text-slate-700 disabled:opacity-40 whitespace-nowrap"
                >
                  Clear
                </button>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {currentIndex < activePack.questions.length - 1 && (
                  <button
                    type="button"
                    onClick={() => {
                      setMarkedForReview((prev) =>
                        prev.map((v, i) => (i === currentIndex ? true : v))
                      );
                      setCurrentIndex((i) =>
                        Math.min(activePack.questions.length - 1, i + 1)
                      );
                    }}
                    className="min-h-[44px] px-3.5 py-2 rounded-xl border border-amber-200 bg-amber-50 hover:bg-amber-100 text-amber-900 text-xs sm:text-sm font-semibold whitespace-nowrap"
                  >
                    Mark &amp; Next
                  </button>
                )}

                {currentIndex < activePack.questions.length - 1 ? (
                  <button
                    type="button"
                    onClick={() =>
                      setCurrentIndex((i) =>
                        Math.min(activePack.questions.length - 1, i + 1)
                      )
                    }
                    className="min-h-[44px] px-5 py-2 rounded-xl bg-slate-900 text-white text-xs sm:text-sm font-semibold hover:bg-slate-800 inline-flex items-center gap-1.5 whitespace-nowrap"
                  >
                    <span>Save &amp; Next</span>
                    <ChevronRight className="w-4 h-4" aria-hidden="true" />
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => setShowSubmitConfirm(true)}
                    className="min-h-[44px] px-5 py-2 rounded-xl bg-blue-700 text-white text-xs sm:text-sm font-semibold hover:bg-blue-800 whitespace-nowrap"
                  >
                    Finish &amp; View Scorecard
                  </button>
                )}
              </div>
            </div>
          </section>

          {/* Desktop Question Palette Sidebar */}
          <aside className="hidden lg:block bg-white border border-slate-200 rounded-2xl p-4 sticky top-4 space-y-3">
            <div className="flex items-center justify-between border-b border-slate-100 pb-2.5">
              <div className="text-sm font-bold text-slate-900 flex items-center gap-1.5">
                <Grid className="w-4 h-4 text-blue-700" aria-hidden="true" />
                <span>Question Palette</span>
              </div>
              <span className="text-xs font-mono font-semibold text-slate-500 tabular-nums">
                {totalAnswered}/{activePack.questions.length}
              </span>
            </div>
            {renderPaletteContent()}
          </aside>
        </div>

        {/* Mobile / Tablet Question Palette Slide-Over Drawer */}
        {paletteDrawerOpen && (
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Question Palette Drawer"
            className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex justify-end"
          >
            <div className="w-full max-w-sm bg-white h-full p-5 overflow-y-auto space-y-4 shadow-2xl">
              <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                <div className="text-base font-bold text-slate-900 flex items-center gap-2">
                  <Grid className="w-4 h-4 text-blue-700" aria-hidden="true" />
                  <span>Question Palette</span>
                </div>
                <button
                  type="button"
                  onClick={() => setPaletteDrawerOpen(false)}
                  aria-label="Close Question Palette"
                  className="w-8 h-8 rounded-lg hover:bg-slate-100 flex items-center justify-center text-slate-600"
                >
                  <X className="w-4 h-4" aria-hidden="true" />
                </button>
              </div>
              {renderPaletteContent(() => setPaletteDrawerOpen(false))}
              <button
                type="button"
                onClick={() => {
                  setPaletteDrawerOpen(false);
                  setShowSubmitConfirm(true);
                }}
                className="w-full min-h-[44px] px-4 py-2.5 rounded-xl bg-blue-700 text-white text-sm font-semibold hover:bg-blue-800"
              >
                Submit Test ({totalAnswered} Answered)
              </button>
            </div>
          </div>
        )}

        {/* Pre-Submit Confirmation Modal */}
        {showSubmitConfirm && (
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="submit-confirm-title"
            className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4"
          >
            <div className="w-full max-w-md bg-white border border-slate-200 rounded-2xl shadow-xl p-5 sm:p-6 space-y-4">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h3
                    id="submit-confirm-title"
                    className="text-lg font-bold text-slate-900"
                  >
                    Submit Examination Paper?
                  </h3>
                  <p className="text-xs text-slate-500 mt-0.5">
                    {activePack.title} · Time remaining: {formatClock(secondsLeft)}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setShowSubmitConfirm(false)}
                  aria-label="Cancel submit"
                  className="w-8 h-8 rounded-lg hover:bg-slate-100 flex items-center justify-center text-slate-500"
                >
                  <X className="w-4 h-4" aria-hidden="true" />
                </button>
              </div>

              <div className="grid grid-cols-2 gap-2.5 text-xs">
                <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200">
                  <div className="text-emerald-800 font-semibold">Answered</div>
                  <div className="text-xl font-bold text-emerald-950 font-mono tabular-nums mt-0.5">
                    {totalAnswered}
                  </div>
                </div>
                <div className="p-3 rounded-xl bg-amber-50 border border-amber-200">
                  <div className="text-amber-800 font-semibold">Marked for Review</div>
                  <div className="text-xl font-bold text-amber-950 font-mono tabular-nums mt-0.5">
                    {totalMarked}
                  </div>
                </div>
                <div className="p-3 rounded-xl bg-rose-50 border border-rose-200">
                  <div className="text-rose-800 font-semibold">Skipped (Visited)</div>
                  <div className="text-xl font-bold text-rose-950 font-mono tabular-nums mt-0.5">
                    {visitedUnansweredCount}
                  </div>
                </div>
                <div className="p-3 rounded-xl bg-slate-50 border border-slate-200">
                  <div className="text-slate-600 font-semibold">Not Visited</div>
                  <div className="text-xl font-bold text-slate-900 font-mono tabular-nums mt-0.5">
                    {notVisitedCount}
                  </div>
                </div>
              </div>

              <div className="flex items-center justify-end gap-2.5 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setShowSubmitConfirm(false)}
                  className="min-h-[42px] px-4 py-2 rounded-xl border border-slate-200 bg-white text-xs sm:text-sm font-semibold text-slate-700 hover:bg-slate-50"
                >
                  Resume Exam
                </button>
                <button
                  type="button"
                  onClick={() => finalizeTest(activePack, answers, secondsLeft)}
                  className="min-h-[42px] px-4 py-2 rounded-xl bg-blue-700 hover:bg-blue-800 text-white text-xs sm:text-sm font-semibold"
                >
                  Confirm &amp; Submit
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    );
  }

  // 3. LOBBY VIEW (Official Prelims Mock Engine + Mini-Tests + 900+ Test Bank + PYQ Vault)
  const cachedFullMock = getCached<{ pack: QuizPack }>(
    getFullMockStorageKey(activeBlueprint.id, language, mockSetSeed)
  );
  const miniCfg = getSectionalMiniConfig(selectedExam, miniSubject);
  const latestFullAttempt = pastResults.find(
    (r) =>
      r.examId === selectedExam &&
      (r.packId === 'full_mock' || r.packId === 'upsc_csat')
  );
  const isBusyGenerating = generatingMode !== null || loadingCatalogId !== null;

  return (
    <div className="space-y-6" data-cache-tick={cacheTick}>
      <section className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-slate-900">
              Official Prelims Mock Engine &amp; 30-Yr PYQ Vault
            </h1>
            <p className="text-sm text-slate-600 mt-1">
              Full-length commission blueprints (80–150 Qs), 25Q subject mini-tests &amp; {totalCatalogCount}+ categorized sets in EN | తెలుగు | हिंदी.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <div
              role="group"
              aria-label="Test series language mode"
              className="inline-flex items-center p-1 rounded-xl bg-slate-100 border border-slate-200"
            >
              <button
                type="button"
                onClick={() => onChangeLanguage('en')}
                className={`min-h-[32px] px-2.5 py-1 rounded-lg text-xs font-semibold transition-colors ${
                  language === 'en' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
                }`}
              >
                EN
              </button>
              <button
                type="button"
                onClick={() => onChangeLanguage('te_en')}
                className={`min-h-[32px] px-2.5 py-1 rounded-lg text-xs font-semibold transition-colors inline-flex items-center gap-1 ${
                  language === 'te_en' ? 'bg-indigo-700 text-white shadow-xs' : 'text-slate-600'
                }`}
              >
                <Languages className="w-3.5 h-3.5" aria-hidden="true" />
                <span>తెలుగు</span>
              </button>
              <button
                type="button"
                onClick={() => onChangeLanguage('hi')}
                className={`min-h-[32px] px-2.5 py-1 rounded-lg text-xs font-semibold transition-colors ${
                  language === 'hi' ? 'bg-amber-600 text-white shadow-xs' : 'text-slate-600'
                }`}
              >
                हिंदी
              </button>
            </div>
            <div className="text-xs font-mono font-semibold text-slate-700 bg-slate-100 border border-slate-200 px-3 py-2 rounded-xl whitespace-nowrap tabular-nums">
              {activeBlueprint.markingLabel}
            </div>
          </div>
        </div>

        {/* Sub-Tab Switcher: Tests & Quizzes vs 30-Yr PYQ Vault */}
        <div
          role="tablist"
          aria-label="Test series and PYQ archive"
          className="flex items-center gap-1.5 p-1.5 rounded-xl bg-slate-100 border border-slate-200 overflow-x-auto no-scrollbar sm:grid sm:grid-cols-2"
        >
          <button
            type="button"
            role="tab"
            aria-selected={subTab === 'tests'}
            onClick={() => setSubTab('tests')}
            className={`min-h-[40px] px-3.5 py-2 rounded-lg text-xs sm:text-sm font-bold inline-flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 transition-colors ${
              subTab === 'tests'
                ? 'bg-blue-700 text-white shadow-xs'
                : 'text-slate-700 hover:text-slate-900'
            }`}
          >
            <ClipboardCheck className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>Mock Engine &amp; Tests ({totalCatalogCount}+)</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={subTab === 'pyqs'}
            onClick={() => setSubTab('pyqs')}
            className={`min-h-[40px] px-3.5 py-2 rounded-lg text-xs sm:text-sm font-bold inline-flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 transition-colors ${
              subTab === 'pyqs'
                ? 'bg-slate-900 text-white shadow-xs'
                : 'text-slate-700 hover:text-slate-900'
            }`}
          >
            <Archive className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>30-Yr PYQ Vault (400+ · 1996–2026)</span>
          </button>
        </div>

        <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-1">
          {Object.values(EXAM_CONFIGS).map((cfg) => {
            const active = cfg.id === selectedExam;
            const bp = getDefaultBlueprintForExam(cfg.id);
            return (
              <button
                key={cfg.id}
                type="button"
                disabled={isBusyGenerating}
                onClick={() => onSelectExam(cfg.id)}
                className={`min-h-[40px] px-3.5 py-2 rounded-xl text-xs font-semibold whitespace-nowrap shrink-0 transition-colors ${
                  active
                    ? 'bg-slate-900 text-white'
                    : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                }`}
              >
                {cfg.label} ({bp.totalQuestions}Q · {bp.markingLabel})
              </button>
            );
          })}
        </div>
      </section>

      {/* Batched Generation Progress & Error Banner */}
      {genProgress && (
        <section className="bg-indigo-50 border border-indigo-200 rounded-2xl p-4 sm:p-5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-sm font-bold text-indigo-950">
              <Loader2 className="w-4 h-4 animate-spin text-indigo-700" aria-hidden="true" />
              <span>{genProgress.label}</span>
            </div>
            <button
              type="button"
              onClick={cancelGeneration}
              className="min-h-[34px] px-3 py-1 rounded-xl border border-indigo-300 bg-white text-xs font-semibold text-indigo-900 hover:bg-indigo-100"
            >
              Cancel
            </button>
          </div>
          <div className="h-2.5 rounded-full bg-indigo-200/70 overflow-hidden">
            <div
              className="h-full bg-indigo-700 rounded-full transition-all duration-300"
              style={{
                width: `${Math.max(
                  6,
                  Math.round(
                    (genProgress.completedBatches / Math.max(1, genProgress.totalBatches)) * 100
                  )
                )}%`,
              }}
            />
          </div>
          <p className="text-xs text-indigo-900/80">
            Loading in fast 10-question batches with cloud caching — the test opens immediately once Questions 1–10 are ready.
          </p>
        </section>
      )}

      {genError && (
        <section className="bg-red-50 border border-red-200 rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2 text-xs sm:text-sm font-semibold text-red-900">
            <AlertCircle className="w-4 h-4 text-red-700 shrink-0" aria-hidden="true" />
            <span>{genError}</span>
          </div>
          <button
            type="button"
            onClick={() => void handleLaunchFullOfficialMock(false)}
            className="min-h-[36px] px-3.5 py-1.5 rounded-xl bg-red-700 hover:bg-red-800 text-white text-xs font-semibold"
          >
            Resume Generation
          </button>
        </section>
      )}

      {subTab === 'pyqs' ? (
        <PyqVaultView
          selectedExam={selectedExam}
          language={language}
          onChangeLanguage={onChangeLanguage}
          accessToken={accessToken}
          isOwner={isOwner}
          onLaunchQuizPack={launchPack}
          onSaveResult={onSaveResult}
        />
      ) : (
        <>
          {/* Flagship Full-Length Official Prelims Mock + Subject Mini-Test + Daily CA */}
          <section className="grid grid-cols-1 lg:grid-cols-3 gap-4">
            {/* 1. Full-Length Official Prelims Mock (Takes 2 cols on desktop) */}
            <article className="lg:col-span-2 bg-white border border-slate-200 rounded-2xl p-5 flex flex-col justify-between gap-4">
              <div className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                  <span className="inline-flex items-center gap-1.5 text-blue-700 font-bold">
                    <Award className="w-4 h-4" aria-hidden="true" />
                    <span>FULL-LENGTH OFFICIAL PRELIMS MOCK</span>
                  </span>
                  {cachedFullMock && (
                    <span className="text-slate-500">
                      Cached · {formatCacheTimestamp(cachedFullMock.timestamp)}
                    </span>
                  )}
                </div>

                {examBlueprints.length > 1 && (
                  <div className="flex flex-wrap items-center gap-2">
                    {examBlueprints.map((bp) => (
                      <button
                        key={bp.id}
                        type="button"
                        disabled={isBusyGenerating}
                        onClick={() => setSelectedBlueprintId(bp.id)}
                        className={`min-h-[36px] px-3 py-1.5 rounded-xl text-xs font-bold border transition-colors ${
                          activeBlueprint.id === bp.id
                            ? 'bg-slate-900 border-slate-900 text-white'
                            : 'bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100'
                        }`}
                      >
                        {bp.shortLabel}
                      </button>
                    ))}
                  </div>
                )}

                <div>
                  <h2 className="text-lg sm:text-xl font-bold text-slate-900">
                    {activeBlueprint.title}
                  </h2>
                  <p className="text-xs sm:text-sm text-slate-600 mt-1 leading-relaxed">
                    {activeBlueprint.subtitle}
                  </p>
                </div>

                {/* Official Blueprint Specs Grid */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
                  <div className="p-2.5 rounded-xl bg-slate-50 border border-slate-200">
                    <div className="text-slate-500 font-medium">Questions</div>
                    <div className="font-mono font-bold text-slate-900 text-sm tabular-nums">
                      {activeBlueprint.totalQuestions} Qs
                    </div>
                  </div>
                  <div className="p-2.5 rounded-xl bg-slate-50 border border-slate-200">
                    <div className="text-slate-500 font-medium">Max Marks</div>
                    <div className="font-mono font-bold text-slate-900 text-sm tabular-nums">
                      {activeBlueprint.maxMarks} Marks
                    </div>
                  </div>
                  <div className="p-2.5 rounded-xl bg-slate-50 border border-slate-200">
                    <div className="text-slate-500 font-medium">Marking</div>
                    <div className="font-mono font-bold text-slate-900 text-sm tabular-nums">
                      {activeBlueprint.markingLabel}
                    </div>
                  </div>
                  <div className="p-2.5 rounded-xl bg-slate-50 border border-slate-200">
                    <div className="text-slate-500 font-medium">Duration</div>
                    <div className="font-mono font-bold text-slate-900 text-sm tabular-nums">
                      {activeBlueprint.durationMinutes} Mins
                    </div>
                  </div>
                </div>

                {/* Section Blueprint Breakdown */}
                <div className="flex flex-wrap gap-1.5">
                  {activeBlueprint.sections.map((sec) => (
                    <span
                      key={sec.section}
                      className="px-2.5 py-1 rounded-lg bg-indigo-50/70 border border-indigo-200/80 text-[11px] font-semibold text-indigo-950"
                    >
                      {sec.section}: {sec.count}Q
                    </span>
                  ))}
                </div>
              </div>

              <div className="space-y-3 pt-2 border-t border-slate-100">
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                  <div className="inline-flex items-center gap-1 p-1 rounded-xl bg-slate-100 border border-slate-200">
                    {(['set1', 'set2', 'set3'] as const).map((s, idx) => (
                      <button
                        key={s}
                        type="button"
                        disabled={isBusyGenerating}
                        onClick={() => setMockSetSeed(s)}
                        className={`px-2.5 py-1 rounded-lg font-semibold transition-colors ${
                          mockSetSeed === s
                            ? 'bg-white text-slate-900 shadow-xs'
                            : 'text-slate-600 hover:text-slate-900'
                        }`}
                      >
                        Paper #{idx + 1}
                      </button>
                    ))}
                  </div>

                  {latestFullAttempt && (
                    <button
                      type="button"
                      onClick={() => setViewResult(latestFullAttempt)}
                      className="font-semibold text-blue-700 hover:underline tabular-nums"
                    >
                      Last: {latestFullAttempt.netScore.toFixed(2)}/{latestFullAttempt.maxScore} ({latestFullAttempt.accuracyPercent}%)
                    </button>
                  )}
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={isBusyGenerating}
                    onClick={() => void handleLaunchFullOfficialMock(false)}
                    className="flex-1 min-h-[48px] px-4 py-2.5 rounded-xl bg-blue-700 hover:bg-blue-800 disabled:opacity-60 text-white text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors whitespace-nowrap"
                  >
                    {generatingMode === `full:${activeBlueprint.id}` ? (
                      <>
                        <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                        <span>
                          Building {activeBlueprint.totalQuestions}Q Exam...
                        </span>
                      </>
                    ) : (
                      <>
                        <Play className="w-4 h-4" aria-hidden="true" />
                        <span>
                          {cachedFullMock
                            ? `Start Cached ${activeBlueprint.totalQuestions}Q Mock`
                            : `Start Full-Length Official Mock (${activeBlueprint.totalQuestions} Qs)`}
                        </span>
                      </>
                    )}
                  </button>

                  {cachedFullMock && (
                    <button
                      type="button"
                      disabled={isBusyGenerating}
                      onClick={() => void handleLaunchFullOfficialMock(true)}
                      aria-label={`Regenerate ${activeBlueprint.title}`}
                      title="Generate fresh official mock paper"
                      className="min-h-[48px] px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 disabled:opacity-60 text-slate-700 inline-flex items-center justify-center gap-1.5 text-xs font-semibold whitespace-nowrap"
                    >
                      <RefreshCw className="w-4 h-4" aria-hidden="true" />
                      <span>New Paper</span>
                    </button>
                  )}
                </div>
              </div>
            </article>

            {/* 2. Right Column: Subject/Sectional Mini-Test (25Q · 30m) + Latest CA Drill */}
            <div className="space-y-4">
              <article className="bg-white border border-slate-200 rounded-2xl p-5 flex flex-col justify-between gap-4">
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="inline-flex items-center gap-1.5 text-indigo-700 font-bold">
                      <Layers className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>SUBJECT / SECTIONAL MINI-TEST</span>
                    </span>
                    <span className="font-mono text-slate-500 tabular-nums">
                      25Q · 30m
                    </span>
                  </div>
                  <h2 className="text-base font-bold text-slate-900">
                    Sectional Mini-Test (25 Questions · 30 Mins)
                  </h2>
                  <p className="text-xs text-slate-600 leading-relaxed">
                    Targeted exam-hardness drill ({miniCfg.maxMarks} Marks · {miniCfg.markingLabel}) with multi-statement &amp; trap analysis.
                  </p>

                  <div className="space-y-2 pt-1">
                    <select
                      aria-label="Select subject for 25-question mini-test"
                      value={miniSubject}
                      disabled={isBusyGenerating}
                      onChange={(e) => setMiniSubject(e.target.value)}
                      className="w-full min-h-[40px] px-3 py-1.5 rounded-xl border border-slate-200 bg-slate-50 text-xs font-semibold text-slate-800"
                    >
                      {miniSubjectOptions.map((sub) => (
                        <option key={sub} value={sub}>
                          {sub}
                        </option>
                      ))}
                    </select>

                    <div className="inline-flex items-center gap-1 p-1 rounded-xl bg-slate-100 border border-slate-200">
                      {(['mini1', 'mini2', 'mini3'] as const).map((s, idx) => (
                        <button
                          key={s}
                          type="button"
                          disabled={isBusyGenerating}
                          onClick={() => setMiniSetSeed(s)}
                          className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold transition-colors ${
                            miniSetSeed === s
                              ? 'bg-white text-slate-900 shadow-xs'
                              : 'text-slate-600 hover:text-slate-900'
                          }`}
                        >
                          Set {idx + 1}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>

                <button
                  type="button"
                  disabled={isBusyGenerating}
                  onClick={() => void handleLaunchSectionalMiniTest(false)}
                  className="w-full min-h-[44px] px-4 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 disabled:opacity-60 text-white text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors"
                >
                  {generatingMode === 'sectional_mini' ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                      <span>Preparing 25Q...</span>
                    </>
                  ) : (
                    <>
                      <Play className="w-4 h-4" aria-hidden="true" />
                      <span>Start 25Q Mini-Test</span>
                    </>
                  )}
                </button>
              </article>

              <article className="bg-white border border-slate-200 rounded-2xl p-5 flex flex-col justify-between gap-3">
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="inline-flex items-center gap-1.5 text-emerald-700 font-bold">
                      <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>2026 CURRENT AFFAIRS DRILL</span>
                    </span>
                    <div className="inline-flex items-center gap-1 rounded-lg bg-slate-100 p-0.5">
                      {[10, 15, 25].map((c) => (
                        <button
                          key={c}
                          type="button"
                          onClick={() => setCaQuestionCount(c)}
                          className={`px-2 py-0.5 rounded-md text-[11px] font-mono font-bold ${
                            caQuestionCount === c
                              ? 'bg-white text-slate-900 shadow-xs'
                              : 'text-slate-600'
                          }`}
                        >
                          {c}Q
                        </button>
                      ))}
                    </div>
                  </div>
                  <h3 className="text-sm font-bold text-slate-900">
                    Latest Current Affairs Test (2026)
                  </h3>
                  <p className="text-xs text-slate-600">
                    Budget 2026-27, RBI MPC, ISRO &amp; SC rulings linked to static syllabus traps.
                  </p>
                </div>

                <button
                  type="button"
                  disabled={isBusyGenerating}
                  onClick={() => void handleLaunchCurrentAffairsTest(false)}
                  className="w-full min-h-[40px] px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 hover:bg-emerald-700 hover:text-white hover:border-emerald-700 disabled:opacity-50 text-slate-800 text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors"
                >
                  {generatingMode === 'current_affairs' ? (
                    <>
                      <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                      <span>Generating...</span>
                    </>
                  ) : (
                    <>
                      <Play className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Start {caQuestionCount}Q Current Affairs Test</span>
                    </>
                  )}
                </button>
              </article>
            </div>
          </section>

          {/* Categorized 900+ Quiz & Mock Explorer */}
          <section className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <h2 className="text-base sm:text-lg font-bold text-slate-900">
                  {examConfig.label} Categorized Test Bank ({examCatalog.length} Sets)
                </h2>
                <p className="text-xs text-slate-500">
                  Daily CA drills, 25Q subject sectional mini-tests, topic micro-quizzes, PYQ sets &amp; official {activeBlueprint.totalQuestions}Q full-length mocks.
                </p>
              </div>
              <div className="relative sm:w-72">
                <Search
                  className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                  aria-hidden="true"
                />
                <input
                  type="search"
                  value={quizSearch}
                  onChange={(e) => setQuizSearch(e.target.value)}
                  placeholder="Filter tests by topic or subject..."
                  className="w-full min-h-[40px] pl-9 pr-3 py-1.5 rounded-xl border border-slate-200 bg-slate-50 text-xs sm:text-sm text-slate-900 focus:bg-white focus:border-blue-600 focus:outline-none"
                />
              </div>
            </div>

            <div className="flex items-center gap-2 overflow-x-auto pb-1">
              {QUIZ_CATEGORY_TABS.map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setSelectedCategory(cat)}
                  className={`min-h-[38px] px-3.5 py-1.5 rounded-xl text-xs font-semibold whitespace-nowrap shrink-0 transition-colors ${
                    selectedCategory === cat
                      ? 'bg-slate-900 text-white'
                      : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                  }`}
                >
                  {cat}
                </button>
              ))}
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3.5">
              {pagedCatalog.map((item) => {
                const isLoadingThis = loadingCatalogId === item.id;
                return (
                  <article
                    key={item.id}
                    className="p-4 rounded-xl bg-slate-50/70 border border-slate-200 flex flex-col justify-between gap-3"
                  >
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between gap-2 text-[11px] text-slate-500 tabular-nums">
                        <span className="font-semibold text-blue-700 truncate">
                          {item.category}
                        </span>
                        <span className="shrink-0 font-mono">
                          {item.questionCount}Q · {item.durationMinutes}m
                        </span>
                      </div>
                      <h3 className="text-sm font-bold text-slate-900 leading-snug">
                        {item.title}
                      </h3>
                      <div className="text-xs text-slate-500 truncate">
                        {item.subject} · {item.difficulty}
                      </div>
                    </div>

                    <button
                      type="button"
                      disabled={isBusyGenerating}
                      onClick={() => void handleStartCatalogItem(item)}
                      className="w-full min-h-[40px] px-3 py-2 rounded-xl bg-white hover:bg-blue-700 hover:text-white border border-slate-200 hover:border-blue-700 disabled:opacity-50 text-slate-800 text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors"
                    >
                      {isLoadingThis ? (
                        <>
                          <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                          <span>Preparing Test...</span>
                        </>
                      ) : (
                        <>
                          <Play className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>Start Test ({item.questionCount}Q)</span>
                        </>
                      )}
                    </button>
                  </article>
                );
              })}
            </div>

            {totalCatalogPages > 1 && (
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-2 border-t border-slate-100 text-xs">
                <span className="text-slate-600 tabular-nums">
                  Showing {(catalogPage - 1) * CATALOG_PAGE_SIZE + 1}–
                  {Math.min(
                    catalogPage * CATALOG_PAGE_SIZE,
                    filteredCatalog.length
                  )}{' '}
                  of {filteredCatalog.length} tests
                </span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={catalogPage <= 1}
                    onClick={() => setCatalogPage((p) => Math.max(1, p - 1))}
                    className="min-h-[36px] px-3 py-1.5 rounded-xl border border-slate-200 bg-slate-50 disabled:opacity-40 font-semibold text-slate-700 inline-flex items-center gap-1"
                  >
                    <ChevronLeft className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Prev</span>
                  </button>
                  <span className="font-mono font-bold text-slate-900 tabular-nums">
                    {catalogPage} / {totalCatalogPages}
                  </span>
                  <button
                    type="button"
                    disabled={catalogPage >= totalCatalogPages}
                    onClick={() =>
                      setCatalogPage((p) => Math.min(totalCatalogPages, p + 1))
                    }
                    className="min-h-[36px] px-3 py-1.5 rounded-xl border border-slate-200 bg-slate-50 disabled:opacity-40 font-semibold text-slate-700 inline-flex items-center gap-1"
                  >
                    <span>Next</span>
                    <ChevronRight className="w-3.5 h-3.5" aria-hidden="true" />
                  </button>
                </div>
              </div>
            )}
          </section>
        </>
      )}
    </div>
  );
};
