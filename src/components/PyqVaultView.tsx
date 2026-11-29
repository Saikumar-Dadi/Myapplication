import React, { useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  FileText,
  Loader2,
  Play,
  Plus,
  Search,
  Upload,
} from 'lucide-react';
import { EXAM_CONFIGS } from '../data/exams';
import {
  buildBuiltinPyqPracticeQuestions,
  getAllPyqArchivePapers,
} from '../data/pyqArchive';
import {
  getSupabaseClient,
  loadCustomResourceList,
  saveCustomResourceList,
} from '../lib/supabase';
import { ExamId, NoteLanguage, PyqPaperItem, QuizPack } from '../types';
import {
  PROD_CACHE_VERSION,
  TELUGU_CACHE_VERSION,
  generateReliableAI,
} from '../utils/geminiService';

interface PyqVaultViewProps {
  selectedExam: ExamId;
  language: NoteLanguage;
  accessToken?: string | null;
  isOwner?: boolean;
  onLaunchQuizPack: (pack: QuizPack) => void;
}

type YearWindowId = 'all' | '2021-2026' | '2016-2020' | '2006-2015' | '1996-2005';

const YEAR_WINDOWS: Array<{ id: YearWindowId; label: string }> = [
  { id: 'all', label: 'All 30 Years (1996–2026)' },
  { id: '2021-2026', label: '2021–2026' },
  { id: '2016-2020', label: '2016–2020' },
  { id: '2006-2015', label: '2006–2015' },
  { id: '1996-2005', label: '1996–2005' },
];

const PAGE_SIZE = 24;

export const PyqVaultView: React.FC<PyqVaultViewProps> = ({
  selectedExam,
  language,
  accessToken,
  isOwner = false,
  onLaunchQuizPack,
}) => {
  const [customPapers, setCustomPapers] = useState<PyqPaperItem[]>([]);
  const [yearWindow, setYearWindow] = useState<YearWindowId>('all');
  const [stageFilter, setStageFilter] = useState<string>('All');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [page, setPage] = useState<number>(1);
  const [loadingPaperId, setLoadingPaperId] = useState<string | null>(null);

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

  useEffect(() => {
    setStageFilter('All');
    setPage(1);
  }, [selectedExam]);

  useEffect(() => {
    setPage(1);
  }, [yearWindow, stageFilter, searchQuery]);

  const examConfig = EXAM_CONFIGS[selectedExam];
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

  const handlePracticeInteractivePyq = async (paper: PyqPaperItem) => {
    setLoadingPaperId(paper.id);
    const yearRange = String(paper.year);
    const langCacheVer = language === 'te_en' ? TELUGU_CACHE_VERSION : PROD_CACHE_VERSION;
    try {
      const res = await generateReliableAI<{ pack: QuizPack }>({
        cacheKey: `pyq_practice_${paper.id}_${language}_${langCacheVer}`,
        cloudCacheKey: `pyq_practice_${paper.id}_${language}_${langCacheVer}`,
        contentType: 'test_series',
        endpoint: '/api/pyq/practice',
        body: {
          examId: selectedExam,
          subject: paper.subject,
          yearRange,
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
          pack: {
            id: 'full_mock',
            title: `${paper.title} · Interactive PYQ Practice`,
            subtitle: `${examConfig.label} · ${paper.subject} (${yearRange})`,
            durationSeconds: 10 * 60,
            questions: buildBuiltinPyqPracticeQuestions(
              selectedExam,
              paper.subject,
              yearRange
            ),
          },
        }),
      });

      onLaunchQuizPack({
        ...res.data.pack,
        title: `${paper.title} — Practice Drill`,
      });
    } finally {
      setLoadingPaperId(null);
    }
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
      officialPdfUrl: newUrl.trim() || undefined,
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

  return (
    <div className="space-y-4">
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
              Official archive PDFs & interactive negative-marking PYQ practice for {examConfig.label} ({examPapers.length} papers).
            </p>
          </div>

          {isOwner && (
            <button
              type="button"
              onClick={() => setShowAddForm((v) => !v)}
              className="min-h-[38px] px-3.5 py-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
            >
              <Upload className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Upload Official PYQ PDF</span>
            </button>
          )}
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
                placeholder="Official PDF / Drive URL (https://...)"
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
            placeholder={`Search ${examConfig.label} papers by year (e.g., 2018, 2024) or subject...`}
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

      <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
        {pagedPapers.map((paper) => {
          const isLoadingThis = loadingPaperId === paper.id;
          return (
            <article
              key={paper.id}
              className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 flex flex-col justify-between gap-3.5"
            >
              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-2 text-xs text-slate-500 tabular-nums">
                  <span className="font-mono font-bold text-blue-700">
                    {paper.year} · {paper.stage}
                  </span>
                  <span>{paper.totalQuestions} Questions</span>
                </div>
                <h3 className="text-sm sm:text-base font-bold text-slate-900 leading-snug">
                  {paper.title}
                </h3>
                <div className="text-xs text-slate-600">{paper.subject}</div>
              </div>

              <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  disabled={loadingPaperId !== null}
                  onClick={() => void handlePracticeInteractivePyq(paper)}
                  className="flex-1 min-h-[42px] px-3.5 py-2 rounded-xl bg-blue-700 hover:bg-blue-800 disabled:opacity-60 text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 whitespace-nowrap"
                >
                  {isLoadingThis ? (
                    <>
                      <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                      <span>Preparing PYQs...</span>
                    </>
                  ) : (
                    <>
                      <Play className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Practice Interactive PYQs</span>
                    </>
                  )}
                </button>

                {paper.officialPdfUrl && (
                  <a
                    href={paper.officialPdfUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="min-h-[42px] px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-800 text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap"
                  >
                    <FileText className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Official Archive</span>
                    <ExternalLink className="w-3 h-3" aria-hidden="true" />
                  </a>
                )}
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
