import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  Archive,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  ClipboardCheck,
  Clock,
  ExternalLink,
  Flag,
  Globe,
  Languages,
  Loader2,
  MinusCircle,
  Play,
  RefreshCw,
  RotateCcw,
  Search,
  XCircle,
} from 'lucide-react';
import { EXAM_CONFIGS } from '../data/exams';
import { buildBuiltinPyqPracticeQuestions } from '../data/pyqArchive';
import {
  FALLBACK_TEST_PACKS,
  QUIZ_PACK_TEMPLATES,
  QuizPackTemplate,
} from '../data/quizzes';
import {
  QUIZ_CATEGORY_TABS,
  getExpandedTestSeriesCatalog,
  getQuizCatalogForExam,
} from '../data/testSeriesCatalog';
import {
  ExamId,
  ExpandedQuizCatalogItem,
  NoteLanguage,
  QuizCategoryType,
  QuizPack,
  QuizPackId,
  TestAttemptResult,
} from '../types';
import { formatCacheTimestamp, getCached } from '../utils/cache';
import {
  generateReliableAI,
  hasTargetLanguageScript,
  PROD_CACHE_VERSION,
  TELUGU_CACHE_VERSION,
  translateSectionToLanguage,
} from '../utils/geminiService';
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
}

function formatClock(totalSeconds: number): string {
  const mins = Math.floor(totalSeconds / 60);
  const secs = totalSeconds % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

function getTestStorageKey(
  examId: ExamId,
  packId: QuizPackId,
  count: number
): string {
  return `sankalp_cache_test_${PROD_CACHE_VERSION}_${examId}_${packId}_${count}`;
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
}) => {
  const [subTab, setSubTab] = useState<'tests' | 'pyqs'>('tests');
  const [selectedCategory, setSelectedCategory] = useState<'All' | QuizCategoryType>('All');
  const [quizSearch, setQuizSearch] = useState<string>('');
  const [catalogPage, setCatalogPage] = useState<number>(1);
  const [loadingCatalogId, setLoadingCatalogId] = useState<string | null>(null);

  const [questionCount, setQuestionCount] = useState<number>(8);
  const [generatingId, setGeneratingId] = useState<QuizPackId | null>(null);
  const [isTranslatingTest, setIsTranslatingTest] = useState<boolean>(false);

  const [activePack, setActivePack] = useState<QuizPack | null>(null);
  const [answers, setAnswers] = useState<(number | null)[]>([]);
  const [markedForReview, setMarkedForReview] = useState<boolean[]>([]);
  const [currentIndex, setCurrentIndex] = useState<number>(0);
  const [secondsLeft, setSecondsLeft] = useState<number>(0);
  const [viewResult, setViewResult] = useState<TestAttemptResult | null>(null);
  const [reviewFilter, setReviewFilter] = useState<
    'all' | 'wrong' | 'correct' | 'skipped'
  >('all');
  const [cacheTick, setCacheTick] = useState<number>(0);

  const examConfig = EXAM_CONFIGS[selectedExam];
  const totalCatalogCount = useMemo(
    () => getExpandedTestSeriesCatalog().length,
    []
  );
  const examCatalog = useMemo(
    () => getQuizCatalogForExam(selectedExam),
    [selectedExam]
  );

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
  const totalCatalogPages = Math.max(
    1,
    Math.ceil(filteredCatalog.length / CATALOG_PAGE_SIZE)
  );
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

  const launchPack = (pack: QuizPack) => {
    setViewResult(null);
    setActivePack(pack);
    setAnswers(Array(pack.questions.length).fill(null));
    setMarkedForReview(Array(pack.questions.length).fill(false));
    setCurrentIndex(0);
    setSecondsLeft(pack.durationSeconds);
    setReviewFilter('all');
  };

  useEffect(() => {
    if (
      (language !== 'te_en' && language !== 'hi') ||
      !activePack ||
      activePack.questions.length === 0
    ) {
      return;
    }
    const sample = activePack.questions
      .slice(0, 2)
      .map((q) => `${q.question} ${q.options.join(' ')}`)
      .join(' ');
    if (hasTargetLanguageScript(sample, language)) return;

    let cancelled = false;
    setIsTranslatingTest(true);
    const titleSlug = activePack.title
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '_')
      .slice(0, 32);

    const run = async () => {
      try {
        const translated = await translateSectionToLanguage<{
          title?: string;
          questions?: QuizPack['questions'];
        }>({
          cacheKey: `test_${selectedExam}_${activePack.id}_${titleSlug}_${activePack.questions.length}_${PROD_CACHE_VERSION}`,
          sectionName: 'Mock Test Questions and Explanations',
          payload: {
            title: activePack.title,
            questions: activePack.questions,
          },
          targetLanguage: language,
          accessToken,
        });
        if (
          !cancelled &&
          Array.isArray(translated?.questions) &&
          translated.questions.length > 0 &&
          hasTargetLanguageScript(JSON.stringify(translated.questions), language)
        ) {
          setActivePack((prev) =>
            prev
              ? {
                  ...prev,
                  title: translated.title || prev.title,
                  questions: translated.questions!,
                }
              : prev
          );
        }
      } catch (err) {
        console.error('[TestSeriesTab] Silent trilingual translation skip:', err);
      } finally {
        if (!cancelled) setIsTranslatingTest(false);
      }
    };
    void run();
    return () => {
      cancelled = true;
    };
  }, [language, activePack, selectedExam, accessToken]);

  const startOrGenerateTest = async (
    templateId: QuizPackId,
    forceRefresh = false
  ) => {
    const storageKey = getTestStorageKey(
      selectedExam,
      templateId,
      questionCount
    );
    const cloudCacheKey = `test_v8_${selectedExam}_${templateId}_${questionCount}_${PROD_CACHE_VERSION}`;

    setGeneratingId(templateId);

    try {
      const result = await generateReliableAI<{ pack: QuizPack }>({
        cacheKey: storageKey,
        cloudCacheKey,
        contentType: 'test_series',
        endpoint: '/api/test-series/generate',
        body: {
          examId: selectedExam,
          testType: templateId,
          questionCount,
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
          pack: FALLBACK_TEST_PACKS[templateId],
        }),
      });

      setCacheTick((n) => n + 1);
      launchPack(result.data.pack);
    } catch (err: unknown) {
      console.error('[TestSeriesTab] Silent fallback:', err);
      launchPack(FALLBACK_TEST_PACKS[templateId]);
    } finally {
      setGeneratingId(null);
    }
  };

  const handleStartCatalogItem = async (item: ExpandedQuizCatalogItem) => {
    setLoadingCatalogId(item.id);
    const isPyq = item.category === 'PYQ Practice (1996-2026)';
    const endpoint = isPyq ? '/api/pyq/practice' : '/api/test-series/generate';
    const testType: QuizPackId =
      item.category === 'Daily CA Quizzes' ? 'current_affairs' : 'full_mock';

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
              yearRange: '1996-2026',
              language,
            }
          : {
              examId: selectedExam,
              testType,
              questionCount: Math.min(12, item.questionCount),
              subject: item.subject,
              topicTitle: item.title,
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
              },
        }),
      });

      launchPack({
        ...result.data.pack,
        title: item.title,
      });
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

    const pos = examConfig.positiveMarks;
    const neg = examConfig.negativeMarks;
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

    onSaveResult(result);
    setActivePack(null);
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

  // 1. SCORECARD VIEW
  if (viewResult) {
    const questions = viewResult.questionsSnapshot || [];
    const positiveTotal = Number(
      (viewResult.correctCount * viewResult.positiveMarksEach).toFixed(2)
    );
    const penaltyTotal = Number(
      (viewResult.wrongCount * viewResult.negativeMarksEach).toFixed(2)
    );

    const categoryMap = new Map<string, { total: number; correct: number }>();
    questions.forEach((q, idx) => {
      const entry = categoryMap.get(q.category) || { total: 0, correct: 0 };
      entry.total += 1;
      if (viewResult.answers[idx] === q.correctIndex) entry.correct += 1;
      categoryMap.set(q.category, entry);
    });

    const filteredQuestions = questions
      .map((q, idx) => ({ q, idx, userAns: viewResult.answers[idx] }))
      .filter(({ q, userAns }) => {
        if (reviewFilter === 'correct') return userAns === q.correctIndex;
        if (reviewFilter === 'wrong')
          return userAns !== null && userAns !== q.correctIndex;
        if (reviewFilter === 'skipped') return userAns === null;
        return true;
      });

    return (
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <button
            type="button"
            onClick={() => setViewResult(null)}
            className="min-h-[44px] px-3.5 py-2 rounded-xl bg-white border border-slate-200 text-sm font-semibold text-slate-700 hover:text-slate-900 inline-flex items-center gap-2 whitespace-nowrap"
          >
            <ChevronLeft className="w-4 h-4" aria-hidden="true" />
            <span>Test Series</span>
          </button>

          <button
            type="button"
            disabled={generatingId !== null}
            onClick={() => void startOrGenerateTest(viewResult.packId, true)}
            className="min-h-[44px] px-4 py-2 rounded-xl bg-blue-700 text-white text-sm font-semibold hover:bg-blue-800 disabled:opacity-60 inline-flex items-center gap-2 whitespace-nowrap"
          >
            {generatingId ? (
              <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
            ) : (
              <RotateCcw className="w-4 h-4" aria-hidden="true" />
            )}
            <span>Refresh & Retake</span>
          </button>
        </div>

        <section className="bg-white border border-slate-200 rounded-2xl p-5 sm:p-6 space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-100 pb-5">
            <div>
              <div className="text-xs font-semibold text-blue-700">
                Detailed Scorecard · {EXAM_CONFIGS[viewResult.examId].label}
              </div>
              <h1 className="text-xl sm:text-2xl font-bold text-slate-900 mt-1">
                {viewResult.packTitle}
              </h1>
              <p className="text-xs text-slate-500 mt-1 tabular-nums">
                Marking: +{viewResult.positiveMarksEach} correct, -
                {viewResult.negativeMarksEach} wrong · Time taken{' '}
                {formatClock(viewResult.timeTakenSeconds)}
              </p>
            </div>

            <div className="sm:text-right">
              <div className="text-xs text-slate-500 font-medium">Net Score</div>
              <div className="text-3xl font-bold text-slate-900 font-mono tabular-nums mt-0.5">
                {viewResult.netScore.toFixed(2)}{' '}
                <span className="text-base font-medium text-slate-400">
                  / {viewResult.maxScore.toFixed(2)}
                </span>
              </div>
              <div className="text-xs text-slate-600 mt-1 tabular-nums">
                (+{positiveTotal.toFixed(2)} earned, -{penaltyTotal.toFixed(2)}{' '}
                negative)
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

          {categoryMap.size > 0 && (
            <div className="space-y-2.5 pt-1">
              <h2 className="text-sm font-bold text-slate-900">
                Topic-wise Accuracy
              </h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {Array.from(categoryMap.entries()).map(([cat, stats]) => {
                  const pct = Math.round((stats.correct / stats.total) * 100);
                  return (
                    <div
                      key={cat}
                      className="p-3 rounded-xl bg-slate-50 border border-slate-200 space-y-1.5"
                    >
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-semibold text-slate-800">
                          {cat}
                        </span>
                        <span className="font-mono text-slate-600 tabular-nums">
                          {stats.correct}/{stats.total} ({pct}%)
                        </span>
                      </div>
                      <div className="h-2 rounded-full bg-slate-200 overflow-hidden">
                        <div
                          className="h-full bg-blue-700 rounded-full"
                          style={{ width: `${pct}%` }}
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
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <h2 className="text-lg font-bold text-slate-900">
                Solution Review
              </h2>
              <div className="flex items-center gap-1.5 overflow-x-auto p-1 rounded-xl bg-slate-100 border border-slate-200">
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
                    onClick={() => setReviewFilter(tab.id)}
                    className={`min-h-[36px] px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap transition-colors ${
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

            <div className="space-y-3.5">
              {filteredQuestions.map(({ q, idx, userAns }) => {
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

                    <h3 className="text-sm sm:text-base font-semibold text-slate-900 leading-snug whitespace-pre-line">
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

                    <p className="text-xs sm:text-sm text-slate-700 bg-slate-50 border border-slate-200 rounded-xl p-3 leading-relaxed">
                      <span className="font-semibold text-slate-900">
                        Explanation:{' '}
                      </span>
                      {q.explanation}
                    </p>
                  </article>
                );
              })}
            </div>
          </section>
        )}
      </div>
    );
  }

  // 2. ACTIVE TEST RUNNER VIEW
  if (activePack) {
    const currentQ = activePack.questions[currentIndex];
    const selectedOpt = answers[currentIndex];
    const isMarked = markedForReview[currentIndex];
    const isLowTime = secondsLeft <= 60;

    return (
      <div className="space-y-4">
        <div className="bg-white border border-slate-200 rounded-2xl p-3.5 sm:p-4 flex flex-wrap items-center justify-between gap-3">
          <div className="min-w-0">
            <div className="text-xs text-slate-500">
              {examConfig.label} · {examConfig.negativeRatioLabel} marks
            </div>
            <div className="text-sm sm:text-base font-bold text-slate-900 truncate">
              {activePack.title}
            </div>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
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
              {isLowTime && <span className="text-xs font-sans">Low</span>}
            </div>

            <button
              type="button"
              onClick={() => finalizeTest(activePack, answers, secondsLeft)}
              className="min-h-[40px] px-4 py-2 rounded-xl bg-blue-700 text-white text-xs sm:text-sm font-semibold hover:bg-blue-800 whitespace-nowrap"
            >
              Submit Test
            </button>
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-2xl p-3 flex items-center gap-2 overflow-x-auto">
          {activePack.questions.map((q, idx) => {
            const isCurrent = idx === currentIndex;
            const isAnswered = answers[idx] !== null;
            const isFlagged = markedForReview[idx];

            return (
              <button
                key={q.id}
                type="button"
                onClick={() => setCurrentIndex(idx)}
                className={`min-h-[44px] min-w-[44px] px-2 rounded-xl text-xs font-mono font-bold tabular-nums border transition-colors shrink-0 ${
                  isCurrent
                    ? 'bg-slate-900 border-slate-900 text-white'
                    : isFlagged
                    ? 'bg-amber-50 border-amber-300 text-amber-900'
                    : isAnswered
                    ? 'bg-emerald-50 border-emerald-300 text-emerald-900'
                    : 'bg-slate-50 border-slate-200 text-slate-600 hover:bg-slate-100'
                }`}
              >
                {idx + 1}
              </button>
            );
          })}
        </div>

        <section className="bg-white border border-slate-200 rounded-2xl p-5 sm:p-6 space-y-5">
          <div className="flex items-center justify-between gap-3">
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
              <span>{isMarked ? 'Marked' : 'Review Later'}</span>
            </button>
          </div>

          <h2 className="text-base sm:text-lg font-bold text-slate-900 leading-snug whitespace-pre-line">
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
            <div className="flex items-center gap-2">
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
                <span>Save & Next</span>
                <ChevronRight className="w-4 h-4" aria-hidden="true" />
              </button>
            ) : (
              <button
                type="button"
                onClick={() => finalizeTest(activePack, answers, secondsLeft)}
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

  // 3. LOBBY VIEW (900+ Categorized Tests | 30-Year PYQ Vault 1996-2026)
  return (
    <div className="space-y-6" data-cache-tick={cacheTick}>
      <section className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-slate-900">
              Mock Test Series & 30-Yr PYQ Vault
            </h1>
            <p className="text-sm text-slate-600 mt-1">
              {totalCatalogCount}+ categorized quizzes & 400+ official papers (1996–2026) with live EN | తెలుగు | हिंदी mode.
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
              {examConfig.negativeRatioLabel}
            </div>
            {subTab === 'tests' && (
              <div className="inline-flex items-center p-1 rounded-xl bg-slate-100 border border-slate-200">
                {[5, 8, 10].map((cnt) => (
                  <button
                    key={cnt}
                    type="button"
                    onClick={() => setQuestionCount(cnt)}
                    className={`min-h-[32px] px-2.5 py-1 rounded-lg text-xs font-mono font-semibold transition-colors ${
                      questionCount === cnt
                        ? 'bg-white text-slate-900 shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {cnt}Q
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Sub-Tab Switcher: Tests & Quizzes (900+) vs 30-Yr PYQ Vault (400+) */}
        <div
          role="tablist"
          aria-label="Test series and PYQ archive"
          className="grid grid-cols-2 gap-1.5 p-1 rounded-xl bg-slate-100 border border-slate-200"
        >
          <button
            type="button"
            role="tab"
            aria-selected={subTab === 'tests'}
            onClick={() => setSubTab('tests')}
            className={`min-h-[40px] px-3 py-2 rounded-lg text-xs sm:text-sm font-bold inline-flex items-center justify-center gap-1.5 whitespace-nowrap transition-colors ${
              subTab === 'tests'
                ? 'bg-blue-700 text-white shadow-xs'
                : 'text-slate-700 hover:text-slate-900'
            }`}
          >
            <ClipboardCheck className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>Tests & Quizzes ({totalCatalogCount}+)</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={subTab === 'pyqs'}
            onClick={() => setSubTab('pyqs')}
            className={`min-h-[40px] px-3 py-2 rounded-lg text-xs sm:text-sm font-bold inline-flex items-center justify-center gap-1.5 whitespace-nowrap transition-colors ${
              subTab === 'pyqs'
                ? 'bg-slate-900 text-white shadow-xs'
                : 'text-slate-700 hover:text-slate-900'
            }`}
          >
            <Archive className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>30-Yr PYQ Vault (400+ · 1996–2026)</span>
          </button>
        </div>

        <div className="flex items-center gap-2 overflow-x-auto pb-1">
          {Object.values(EXAM_CONFIGS).map((cfg) => {
            const active = cfg.id === selectedExam;
            return (
              <button
                key={cfg.id}
                type="button"
                disabled={generatingId !== null || loadingCatalogId !== null}
                onClick={() => onSelectExam(cfg.id)}
                className={`min-h-[40px] px-3.5 py-2 rounded-xl text-xs font-semibold whitespace-nowrap shrink-0 transition-colors ${
                  active
                    ? 'bg-slate-900 text-white'
                    : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                }`}
              >
                {cfg.label} ({cfg.negativeRatioLabel})
              </button>
            );
          })}
        </div>
      </section>

      {subTab === 'pyqs' ? (
        <PyqVaultView
          selectedExam={selectedExam}
          language={language}
          accessToken={accessToken}
          isOwner={isOwner}
          onLaunchQuizPack={launchPack}
        />
      ) : (
        <>
          {/* Flagship Quick-Launch Packs */}
          <section className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {QUIZ_PACK_TEMPLATES.map((template: QuizPackTemplate) => {
              const isThisGenerating = generatingId === template.id;
              const isAnyGenerating = generatingId !== null || loadingCatalogId !== null;
              const latestAttempt = pastResults.find(
                (r) => r.packId === template.id
              );
              const cachedPack = getCached<{ pack: QuizPack }>(
                getTestStorageKey(selectedExam, template.id, questionCount)
              );

              return (
                <article
                  key={template.id}
                  className="bg-white border border-slate-200 rounded-2xl p-5 flex flex-col justify-between gap-5"
                >
                  <div className="space-y-2">
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="inline-flex items-center gap-1.5 text-blue-700 font-semibold">
                        <Globe className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>{template.badgeText}</span>
                      </span>
                      {cachedPack && (
                        <span className="text-slate-500">
                          {formatCacheTimestamp(cachedPack.timestamp)}
                        </span>
                      )}
                    </div>
                    <div className="text-xs text-slate-500 tabular-nums">
                      {questionCount} MCQs · {template.durationMinutes} Mins ·{' '}
                      {examConfig.label} ({examConfig.negativeRatioLabel})
                    </div>
                    <h2 className="text-lg font-bold text-slate-900">
                      {template.title}
                    </h2>
                    <p className="text-sm text-slate-600 leading-relaxed">
                      {template.subtitle}
                    </p>
                  </div>

                  <div className="space-y-3">
                    {latestAttempt && (
                      <div className="flex items-center justify-between text-xs p-3 rounded-xl bg-slate-50 border border-slate-200">
                        <span className="text-slate-600">
                          Last Score:{' '}
                          <strong className="font-mono text-slate-900 tabular-nums">
                            {latestAttempt.netScore.toFixed(2)}/
                            {latestAttempt.maxScore.toFixed(2)}
                          </strong>{' '}
                          ({latestAttempt.accuracyPercent}% acc)
                        </span>
                        <button
                          type="button"
                          onClick={() => setViewResult(latestAttempt)}
                          className="font-semibold text-blue-700 hover:underline whitespace-nowrap"
                        >
                          Scorecard
                        </button>
                      </div>
                    )}

                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        disabled={isAnyGenerating}
                        onClick={() => void startOrGenerateTest(template.id, false)}
                        className="flex-1 min-h-[48px] px-4 py-2.5 rounded-xl bg-blue-700 hover:bg-blue-800 disabled:opacity-60 text-white text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors whitespace-nowrap"
                      >
                        {isThisGenerating ? (
                          <>
                            <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                            <span>Generating...</span>
                          </>
                        ) : (
                          <>
                            <Play className="w-4 h-4" aria-hidden="true" />
                            <span>
                              {cachedPack
                                ? 'Start Cached Test'
                                : 'Generate & Start Test'}
                            </span>
                          </>
                        )}
                      </button>

                      {cachedPack && (
                        <button
                          type="button"
                          disabled={isAnyGenerating}
                          onClick={() => void startOrGenerateTest(template.id, true)}
                          aria-label={`Refresh ${template.title}`}
                          title="Generate fresh questions"
                          className="min-h-[48px] min-w-[48px] px-3 py-2.5 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 disabled:opacity-60 text-slate-700 inline-flex items-center justify-center gap-1.5 text-xs font-semibold whitespace-nowrap"
                        >
                          <RefreshCw className="w-4 h-4" aria-hidden="true" />
                          <span className="hidden sm:inline">Refresh</span>
                        </button>
                      )}
                    </div>
                  </div>
                </article>
              );
            })}
          </section>

          {/* Categorized 900+ Quiz & Mock Explorer */}
          <section className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <h2 className="text-base sm:text-lg font-bold text-slate-900">
                  {examConfig.label} Categorized Test Bank ({examCatalog.length} Sets)
                </h2>
                <p className="text-xs text-slate-500">
                  Daily CA drills, subject sectional tests, topic micro-quizzes, PYQ sets & full-length mocks.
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
                        <span className="shrink-0">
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
                      disabled={generatingId !== null || loadingCatalogId !== null}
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
                          <span>Start Test</span>
                        </>
                      )}
                    </button>
                  </article>
                );
              })}
            </div>

            {totalCatalogPages > 1 && (
              <div className="flex items-center justify-between gap-3 pt-2 border-t border-slate-100 text-xs">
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
