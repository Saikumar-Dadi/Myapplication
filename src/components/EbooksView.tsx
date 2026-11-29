import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  BookMarked,
  BookOpen,
  CheckCircle2,
  Download,
  ExternalLink,
  FileText,
  Headphones,
  Loader2,
  Pause,
  Plus,
  RefreshCw,
  Search,
  Sparkles,
  Square,
  Upload,
  X,
} from 'lucide-react';
import { CURATED_EBOOKS_LIBRARY } from '../data/ebooksLibrary';
import { EXAM_CONFIGS } from '../data/exams';
import {
  getSupabaseClient,
  loadCustomResourceList,
  saveCustomResourceList,
} from '../lib/supabase';
import { EbookCategory, EbookItem, ExamId, NoteLanguage } from '../types';
import { NarrationSegment, useAudioNarrator } from '../utils/audioEngine';
import { getCached, setCached } from '../utils/cache';
import {
  PROD_CACHE_VERSION,
  TELUGU_CACHE_VERSION,
  generateReliableAI,
} from '../utils/geminiService';
import { AudioWaveform } from './AudioWaveform';

const EBOOK_CATEGORIES: Array<'All' | EbookCategory> = [
  'All',
  'NCERT Compilation',
  'Standard Reference',
  'Monthly Magazine',
  'State Special',
  'Quant & Practice',
];

interface EbookAiNotes {
  overview: string;
  chapterSummaries: string[];
  prelimsTraps: string[];
  mainsLinkage: string;
  revisionFormula?: string;
}

interface EbooksViewProps {
  selectedExam: ExamId;
  language: NoteLanguage;
  accessToken?: string | null;
  isOwner?: boolean;
}

function buildBuiltinEbookNotes(eb: EbookItem, lang: NoteLanguage): EbookAiNotes {
  if (lang === 'te_en') {
    return {
      overview: `${eb.title} (${eb.authorOrSource}) — ${eb.subject} పై సమగ్ర పరీక్షా సారాంశం: ${eb.summary}`,
      chapterSummaries: eb.highlights.map(
        (hl, idx) => `అధ్యాయం ${idx + 1}: ${hl}`
      ),
      prelimsTraps: [
        'ప్రాథమిక నిర్వచనాలు, రాజ్యాంగ ఆర్టికల్స్ మరియు కాలక్రమానుసార తేదీలను తప్పనిసరిగా సరిచూసుకోండి.',
        `${eb.subject} లోని చట్టబద్ధమైన సంస్థలు మరియు మినహాయింపులపై ప్రత్యేక దృష్టి పెట్టండి.`,
      ],
      mainsLinkage: `${eb.subject} మెయిన్స్ సమాధానాల్లో ప్రామాణిక NCERT/ప్రభుత్వ డేటా మరియు నివేదికలను ఉదాహరణలుగా ఉదహరించండి.`,
    };
  }
  if (lang === 'hi') {
    return {
      overview: `${eb.title} (${eb.authorOrSource}) — ${eb.subject} का परीक्षा-उपयोगी सारांश: ${eb.summary}`,
      chapterSummaries: eb.highlights.map(
        (hl, idx) => `अध्याय ${idx + 1}: ${hl}`
      ),
      prelimsTraps: [
        'प्रारंभिक परीक्षा (Prelims) के लिए मुख्य शब्दावली, अनुच्छेद और तिथियों का सटीक मिलान करें।',
        `${eb.subject} के अपवादों और सांविधिक निकायों पर विशेष ध्यान दें।`,
      ],
      mainsLinkage: `${eb.subject} मुख्य परीक्षा उत्तर-लेखन में प्रामाणिक NCERT अवधारणाओं और आंकड़ों का समावेश करें।`,
    };
  }
  return {
    overview: `${eb.title} (${eb.authorOrSource}): ${eb.summary}`,
    chapterSummaries: eb.highlights.map(
      (hl, idx) => `Chapter Focus ${idx + 1}: ${hl}`
    ),
    prelimsTraps: [
      `Verify verbatim terminology, statutory bodies, and dates in ${eb.subject} against NCERT definitions.`,
      'Watch out for extreme qualifiers ("only", "exclusively", "all") in Prelims statements.',
    ],
    mainsLinkage: `Integrate conceptual frameworks and official committees from ${eb.title} into Mains GS introductions and way-forward points.`,
  };
}

export const EbooksView: React.FC<EbooksViewProps> = ({
  selectedExam,
  language,
  accessToken,
  isOwner = false,
}) => {
  const [customEbooks, setCustomEbooks] = useState<EbookItem[]>([]);
  const [categoryFilter, setCategoryFilter] = useState<'All' | EbookCategory>('All');
  const [examOnly, setExamOnly] = useState<boolean>(true);
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [activeEbook, setActiveEbook] = useState<EbookItem | null>(null);
  const [chapterPickerBook, setChapterPickerBook] = useState<EbookItem | null>(null);
  const [notesByKey, setNotesByKey] = useState<Record<string, EbookAiNotes>>({});
  const [isGeneratingNotes, setIsGeneratingNotes] = useState<boolean>(false);

  // Owner upload form state
  const [showUploadForm, setShowUploadForm] = useState<boolean>(false);
  const [title, setTitle] = useState<string>('');
  const [authorOrSource, setAuthorOrSource] = useState<string>('Sankalp Editorial');
  const [category, setCategory] = useState<EbookCategory>('Standard Reference');
  const [subject, setSubject] = useState<string>('Indian Polity & Constitution');
  const [pdfUrl, setPdfUrl] = useState<string>('');
  const [summary, setSummary] = useState<string>('');
  const [uploadSuccess, setUploadSuccess] = useState<string | null>(null);

  const {
    audioStatus,
    playbackRate,
    currentSegmentIndex,
    speechSupported,
    togglePlayPause,
    stop: stopSpeech,
    changeSpeed,
  } = useAudioNarrator(language);

  useEffect(() => {
    stopSpeech();
  }, [activeEbook?.id, language, stopSpeech]);

  useEffect(() => {
    let mounted = true;
    void getSupabaseClient().then(async (client) => {
      const list = await loadCustomResourceList<EbookItem>(client, 'ebooks_custom_v16');
      if (mounted && Array.isArray(list)) {
        setCustomEbooks(list);
      }
    });
    return () => {
      mounted = false;
    };
  }, []);

  const allEbooks = useMemo(
    () => [...customEbooks, ...CURATED_EBOOKS_LIBRARY],
    [customEbooks]
  );

  const filteredEbooks = useMemo(() => {
    return allEbooks.filter((eb) => {
      if (examOnly && !eb.exams.includes(selectedExam)) return false;
      if (categoryFilter !== 'All' && eb.category !== categoryFilter) return false;
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const hit =
          eb.title.toLowerCase().includes(q) ||
          eb.subject.toLowerCase().includes(q) ||
          eb.authorOrSource.toLowerCase().includes(q) ||
          eb.summary.toLowerCase().includes(q);
        if (!hit) return false;
      }
      return true;
    });
  }, [allEbooks, examOnly, selectedExam, categoryFilter, searchQuery]);

  const handleGenerateEbookNotes = useCallback(
    async (eb: EbookItem, forceRefresh = false) => {
      const key = `${eb.id}::${language}`;
      const langVer =
        language === 'te_en' ? TELUGU_CACHE_VERSION : PROD_CACHE_VERSION;
      const localKey = `sankalp_ebook_notes_${selectedExam}_${eb.id}_${language}_${langVer}`;
      const cloudKey = `ebook_notes_${selectedExam}_${eb.id}_${language}_${langVer}`;

      if (!forceRefresh) {
        const cached = getCached<EbookAiNotes>(localKey);
        if (cached?.data?.overview) {
          setNotesByKey((prev) => ({ ...prev, [key]: cached.data }));
          return;
        }
      }

      setIsGeneratingNotes(true);
      try {
        const result = await generateReliableAI<EbookAiNotes>({
          cacheKey: localKey,
          cloudCacheKey: cloudKey,
          contentType: 'learn_note',
          endpoint: '/api/ebooks/notes',
          body: {
            ebookId: eb.id,
            title: eb.title,
            authorOrSource: eb.authorOrSource,
            subject: eb.subject,
            category: eb.category,
            summary: eb.summary,
            highlights: eb.highlights,
            examId: selectedExam,
            language,
          },
          forceRefresh,
          accessToken,
          validatePayload: (raw) => {
            if (!raw || typeof raw !== 'object') return null;
            const obj = raw as Record<string, unknown>;
            const overview = String(obj.overview || obj.summary || '').trim();
            if (!overview) return null;
            const rawChapters = Array.isArray(obj.chapterSummaries)
              ? obj.chapterSummaries
              : Array.isArray(obj.keyTakeaways)
              ? obj.keyTakeaways
              : [];
            const chapterSummaries = rawChapters
              .map(String)
              .filter(Boolean);
            const rawTraps = Array.isArray(obj.prelimsTraps)
              ? obj.prelimsTraps
              : [];
            const prelimsTraps = rawTraps.map(String).filter(Boolean);
            const mainsLinkage = String(
              obj.mainsLinkage || obj.mainsFramework || ''
            ).trim();
            const revisionFormula = String(obj.revisionFormula || '').trim();
            if (chapterSummaries.length === 0) return null;
            return {
              overview,
              chapterSummaries,
              prelimsTraps,
              mainsLinkage,
              ...(revisionFormula ? { revisionFormula } : {}),
            };
          },
          fallbackValue: () => buildBuiltinEbookNotes(eb, language),
        });

        setCached(localKey, result.data);
        setNotesByKey((prev) => ({ ...prev, [key]: result.data }));
      } finally {
        setIsGeneratingNotes(false);
      }
    },
    [accessToken, language, selectedExam]
  );

  const handleOpenEbookSummary = (eb: EbookItem) => {
    setActiveEbook(eb);
    void handleGenerateEbookNotes(eb, false);
  };

  // Auto-load notes in new language if language switches while modal is open
  useEffect(() => {
    if (!activeEbook) return;
    const key = `${activeEbook.id}::${language}`;
    if (!notesByKey[key]) {
      void handleGenerateEbookNotes(activeEbook, false);
    }
  }, [activeEbook, language, notesByKey, handleGenerateEbookNotes]);

  const activeNotes = activeEbook
    ? notesByKey[`${activeEbook.id}::${language}`]
    : undefined;

  const speechSegments: NarrationSegment[] = useMemo(() => {
    if (!activeEbook || !activeNotes) return [];
    const includeTitle =
      language !== 'te_en' || /[\u0C00-\u0C7F]/.test(activeEbook.title);
    return [
      {
        label: 'Book Overview',
        text: includeTitle
          ? `${activeEbook.title}. ${activeNotes.overview}`
          : activeNotes.overview,
      },
      {
        label: 'Chapter-Wise Notes',
        text: activeNotes.chapterSummaries.join(' '),
      },
      {
        label: 'Prelims Traps & Mains Linkage',
        text: [...activeNotes.prelimsTraps, activeNotes.mainsLinkage]
          .filter(Boolean)
          .join(' '),
      },
    ];
  }, [activeEbook, activeNotes, language]);

  const getResolvedEbookUrl = useCallback(
    (eb: EbookItem): string => {
      if (eb.uploadedByOwner) return eb.pdfUrl;
      if (language === 'hi' && eb.pdfUrlHi) return eb.pdfUrlHi;
      return eb.pdfUrl;
    },
    [language]
  );

  const handleDownloadStudySheet = (eb: EbookItem) => {
    const notes = notesByKey[`${eb.id}::${language}`];
    const officialBookUrl = getResolvedEbookUrl(eb);
    const content = [
      `SANKALP PREP — OFFLINE EBOOK REVISION SHEET`,
      `Title: ${eb.title}`,
      `Source: ${eb.authorOrSource} (${eb.editionYear})`,
      `Subject: ${eb.subject} · ${eb.category}`,
      `Official Reference URL: ${officialBookUrl}`,
      ``,
      `OVERVIEW:`,
      notes?.overview || eb.summary,
      ``,
      `CHAPTER-WISE SUMMARY & HIGHLIGHTS:`,
      ...(notes?.chapterSummaries || eb.highlights).map(
        (h, i) => `${i + 1}. ${h}`
      ),
      ...(notes?.prelimsTraps?.length
        ? ['', 'PRELIMS EDGE & TRAPS:', ...notes.prelimsTraps.map((t) => `- ${t}`)]
        : []),
      ...(notes?.mainsLinkage
        ? ['', 'MAINS LINKAGE:', notes.mainsLinkage]
        : []),
      ``,
    ].join('\n');
    const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${eb.id}-revision-sheet.txt`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const handleOwnerUpload = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !pdfUrl.trim()) return;
    const newBook: EbookItem = {
      id: `eb-custom-${Date.now()}`,
      title: title.trim(),
      authorOrSource: authorOrSource.trim() || 'Owner Upload',
      category,
      subject: subject.trim() || 'General Studies',
      exams: [selectedExam, 'UPSC', 'APPSC_G1', 'APPSC_G2', 'TGPSC'].filter(
        (v, idx, arr) => arr.indexOf(v) === idx
      ) as ExamId[],
      pages: 120,
      editionYear: '2026',
      pdfUrl: pdfUrl.trim(),
      summary:
        summary.trim() ||
        `Owner curated reference eBook for ${EXAM_CONFIGS[selectedExam].label}.`,
      highlights: [
        `Directly aligned with ${EXAM_CONFIGS[selectedExam].label} official syllabus`,
        'Verified owner PDF resource for rapid revision',
      ],
      uploadedByOwner: true,
    };
    const nextList = [newBook, ...customEbooks];
    setCustomEbooks(nextList);
    const client = await getSupabaseClient();
    await saveCustomResourceList(client, 'ebooks_custom_v16', nextList);
    setTitle('');
    setPdfUrl('');
    setSummary('');
    setShowUploadForm(false);
    setUploadSuccess(`Added "${newBook.title}" to cloud NCERT Books library.`);
  };

  const examLabel = EXAM_CONFIGS[selectedExam].label;
  const activeLangBadge =
    language === 'te_en' ? 'తెలుగు' : language === 'hi' ? 'हिंदी' : 'EN';
  const isNcertBook = (eb: EbookItem) =>
    eb.category === 'NCERT Compilation' || /ncert/i.test(eb.authorOrSource);

  return (
    <div className="space-y-4">
      <section className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-bold text-slate-900">
              {language === 'te_en'
                ? 'NCERT Books & స్టడీ లైబ్రరీ'
                : language === 'hi'
                ? 'NCERT Books एवं अध्ययन लाइब्रेरी'
                : 'NCERT Books & Study Library'}{' '}
              ({allEbooks.length})
            </h2>
            <p className="text-xs text-slate-600 mt-0.5">
              Official NCERT Class 6–12 direct chapter PDFs, AP/TS SCERT, PIB compilations &amp; instant trilingual AI chapter summaries.
            </p>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setExamOnly((v) => !v)}
              className={`min-h-[38px] px-3 py-1.5 rounded-xl text-xs font-semibold border whitespace-nowrap transition-colors ${
                examOnly
                  ? 'bg-indigo-50 border-indigo-200 text-indigo-800'
                  : 'bg-slate-50 border-slate-200 text-slate-700'
              }`}
            >
              {examOnly ? `${examLabel} Only` : 'All Exams'}
            </button>

            {isOwner && (
              <button
                type="button"
                onClick={() => setShowUploadForm((v) => !v)}
                className="min-h-[38px] px-3.5 py-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap"
              >
                <Upload className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Add Book PDF</span>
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

        {isOwner && showUploadForm && (
          <form
            onSubmit={(e) => void handleOwnerUpload(e)}
            className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-3"
          >
            <div className="text-xs font-bold text-slate-900 flex items-center gap-1.5">
              <Plus className="w-3.5 h-3.5 text-indigo-700" aria-hidden="true" />
              <span>Owner Upload · Add PDF / Book Resource</span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <input
                type="text"
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Book / PDF Title (e.g., APPSC Group-2 Economy Notes)"
                className="min-h-[42px] px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs sm:text-sm"
              />
              <input
                type="url"
                required
                value={pdfUrl}
                onChange={(e) => setPdfUrl(e.target.value)}
                placeholder="PDF or Official Share URL (https://...)"
                className="min-h-[42px] px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs sm:text-sm"
              />
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value as EbookCategory)}
                className="min-h-[42px] px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs sm:text-sm"
              >
                {EBOOK_CATEGORIES.filter((c) => c !== 'All').map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>
              <input
                type="text"
                value={subject}
                onChange={(e) => setSubject(e.target.value)}
                placeholder="Subject (e.g., Indian Economy)"
                className="min-h-[42px] px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs sm:text-sm"
              />
              <input
                type="text"
                value={authorOrSource}
                onChange={(e) => setAuthorOrSource(e.target.value)}
                placeholder="Author / Source"
                className="min-h-[42px] px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs sm:text-sm"
              />
              <input
                type="text"
                value={summary}
                onChange={(e) => setSummary(e.target.value)}
                placeholder="Short summary (optional)"
                className="min-h-[42px] px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs sm:text-sm"
              />
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowUploadForm(false)}
                className="min-h-[38px] px-3 py-1.5 rounded-xl border border-slate-200 bg-white text-xs font-semibold text-slate-700"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="min-h-[38px] px-4 py-1.5 rounded-xl bg-indigo-700 hover:bg-indigo-800 text-white text-xs font-semibold"
              >
                Save to Library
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
            placeholder="Search NCERT Class 6–12, Sociology, Polity, Economy, AP/TS SCERT..."
            className="w-full min-h-[44px] pl-10 pr-4 py-2 rounded-xl border border-slate-200 bg-slate-50 text-sm text-slate-900 focus:bg-white focus:border-indigo-600 focus:outline-none"
          />
        </div>

        <div className="flex items-center gap-2 overflow-x-auto pb-1">
          {EBOOK_CATEGORIES.map((cat) => {
            const active = categoryFilter === cat;
            return (
              <button
                key={cat}
                type="button"
                onClick={() => setCategoryFilter(cat)}
                className={`min-h-[38px] px-3.5 py-1.5 rounded-xl text-xs font-semibold whitespace-nowrap shrink-0 transition-colors ${
                  active
                    ? 'bg-slate-900 text-white'
                    : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                }`}
              >
                {cat}
              </button>
            );
          })}
        </div>
      </section>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {filteredEbooks.map((eb) => {
          const ncert = isNcertBook(eb);
          const hasChapters = Boolean(eb.chapters && eb.chapters.length > 0);
          const bookUrl = getResolvedEbookUrl(eb);
          const resolvedZipUrl =
            language === 'hi' && eb.zipUrlHi ? eb.zipUrlHi : eb.zipUrl;
          return (
            <article
              key={eb.id}
              className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 flex flex-col justify-between gap-4 hover:border-indigo-300 transition-colors"
            >
              <div className="space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
                  <span className="font-semibold text-indigo-700">
                    {eb.classLevel ? `${eb.classLevel} · ${eb.category}` : eb.category}
                  </span>
                  <span className="tabular-nums">
                    {hasChapters && eb.chapters
                      ? `${eb.chapters.length} chapters · `
                      : ''}
                    {eb.pages} pages · {eb.editionYear}
                  </span>
                </div>
                <h3 className="text-base font-bold text-slate-900 leading-snug">
                  {eb.title}
                </h3>
                <div className="text-xs text-slate-500">
                  {eb.authorOrSource} · {eb.subject}
                </div>
                <p className="text-xs sm:text-sm text-slate-600 leading-relaxed line-clamp-2">
                  {eb.summary}
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => handleOpenEbookSummary(eb)}
                  className="flex-1 min-h-[42px] px-3 py-2 rounded-xl bg-indigo-700 hover:bg-indigo-800 text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5"
                >
                  <Sparkles className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  <span className="truncate">
                    Instant AI Chapter Summary &amp; Notes ({activeLangBadge})
                  </span>
                </button>
                {hasChapters ? (
                  <>
                    <button
                      type="button"
                      onClick={() => setChapterPickerBook(eb)}
                      className="min-h-[42px] px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-800 text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap"
                    >
                      <BookOpen className="w-3.5 h-3.5 text-indigo-700" aria-hidden="true" />
                      <span>Open Chapters &amp; PDFs</span>
                    </button>
                    {resolvedZipUrl && (
                      <a
                        href={resolvedZipUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        aria-label={`Download complete ${eb.title} ZIP`}
                        title="Download Complete Book (.ZIP)"
                        className="min-h-[42px] px-3 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold inline-flex items-center justify-center gap-1 whitespace-nowrap"
                      >
                        <Download className="w-3.5 h-3.5" aria-hidden="true" />
                      </a>
                    )}
                  </>
                ) : (
                  <>
                    <a
                      href={bookUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="min-h-[42px] px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-800 text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap"
                    >
                      <span>
                        {eb.uploadedByOwner
                          ? 'Open Uploaded PDF'
                          : ncert
                          ? 'Open NCERT PDF'
                          : 'Open Official Portal'}
                      </span>
                      <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
                    </a>
                    {(ncert || eb.uploadedByOwner) && (
                      <a
                        href={bookUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        aria-label={`Open or download ${eb.title} PDF`}
                        title="Open uploaded PDF"
                        className="min-h-[42px] px-3 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold inline-flex items-center justify-center gap-1 whitespace-nowrap"
                      >
                        <Download className="w-3.5 h-3.5" aria-hidden="true" />
                      </a>
                    )}
                  </>
                )}
              </div>
            </article>
          );
        })}
      </div>

      {activeEbook && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="ebook-reader-title"
          className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4"
        >
          <div className="w-full max-w-2xl bg-white border border-slate-200 rounded-2xl shadow-xl p-5 sm:p-6 space-y-4 max-h-[88vh] overflow-y-auto">
            <div className="flex items-start justify-between gap-3">
              <div className="space-y-1">
                <div className="text-xs font-semibold text-indigo-700">
                  {activeEbook.category} · {activeEbook.subject} · {activeEbook.pages} pages
                </div>
                <h3
                  id="ebook-reader-title"
                  className="text-lg sm:text-xl font-bold text-slate-900"
                >
                  {activeEbook.title}
                </h3>
                <div className="text-xs text-slate-500">
                  Source: {activeEbook.authorOrSource} ({activeEbook.editionYear})
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  stopSpeech();
                  setActiveEbook(null);
                }}
                aria-label="Close eBook viewer"
                className="w-8 h-8 rounded-lg hover:bg-slate-100 flex items-center justify-center text-slate-500 shrink-0"
              >
                <X className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>

            {/* Action Bar inside Modal: Regenerate AI Notes + Listen */}
            <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-slate-100">
              <button
                type="button"
                disabled={isGeneratingNotes}
                onClick={() => void handleGenerateEbookNotes(activeEbook, true)}
                className="min-h-[38px] px-3 py-1.5 rounded-xl bg-indigo-50 hover:bg-indigo-100 border border-indigo-200 text-indigo-800 text-xs font-semibold inline-flex items-center gap-1.5 disabled:opacity-60"
              >
                {isGeneratingNotes ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                ) : (
                  <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
                )}
                <span>
                  {isGeneratingNotes
                    ? `Generating ${activeLangBadge} Notes...`
                    : `Refresh Chapter Summary (${activeLangBadge})`}
                </span>
              </button>

              {activeNotes && speechSupported && (
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => togglePlayPause(speechSegments)}
                    className="min-h-[38px] px-3 py-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold inline-flex items-center gap-1.5"
                  >
                    {audioStatus === 'loading' ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                    ) : audioStatus === 'playing' ? (
                      <Pause className="w-3.5 h-3.5" aria-hidden="true" />
                    ) : (
                      <Headphones className="w-3.5 h-3.5 text-amber-300" aria-hidden="true" />
                    )}
                    <span>
                      {audioStatus === 'playing'
                        ? 'Pause Audio'
                        : audioStatus === 'paused'
                        ? 'Resume Audio'
                        : `Listen (${currentSegmentIndex + 1}/${speechSegments.length})`}
                    </span>
                    {audioStatus === 'playing' && (
                      <AudioWaveform status="playing" barColorClass="text-amber-300" />
                    )}
                  </button>
                  <div className="inline-flex items-center rounded-xl border border-slate-200 bg-slate-50 p-0.5">
                    {[1, 1.25, 1.5].map((spd) => (
                      <button
                        key={spd}
                        type="button"
                        onClick={() => changeSpeed(spd, speechSegments)}
                        className={`px-2 py-1 rounded-lg text-[11px] font-bold transition-colors ${
                          playbackRate === spd
                            ? 'bg-slate-900 text-white'
                            : 'text-slate-600 hover:text-slate-900'
                        }`}
                      >
                        {spd}x
                      </button>
                    ))}
                  </div>
                  {audioStatus !== 'idle' && (
                    <button
                      type="button"
                      onClick={stopSpeech}
                      className="min-h-[38px] px-2.5 py-1.5 rounded-xl bg-slate-100 text-slate-700 text-xs font-semibold inline-flex items-center gap-1"
                    >
                      <Square className="w-3 h-3 fill-current" aria-hidden="true" />
                      <span>Stop</span>
                    </button>
                  )}
                </div>
              )}
            </div>

            {isGeneratingNotes && !activeNotes ? (
              <div className="p-6 rounded-xl bg-slate-50 border border-slate-200 flex items-center justify-center gap-2 text-xs font-semibold text-indigo-700">
                <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                <span>
                  Preparing AI Chapter Summary &amp; Exam Notes ({activeLangBadge})...
                </span>
              </div>
            ) : activeNotes ? (
              <div className="space-y-4">
                <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-1.5">
                  <div className="text-xs font-bold uppercase tracking-wide text-slate-700 flex items-center gap-1.5">
                    <BookMarked className="w-3.5 h-3.5 text-indigo-700" aria-hidden="true" />
                    <span>Book &amp; Exam Overview ({activeLangBadge})</span>
                  </div>
                  <p className="text-sm text-slate-800 leading-relaxed">
                    {activeNotes.overview}
                  </p>
                </div>

                <div className="space-y-2">
                  <div className="text-xs font-bold uppercase tracking-wide text-indigo-800">
                    Chapter-Wise Summary &amp; High-Yield Notes
                  </div>
                  <ul className="space-y-2">
                    {activeNotes.chapterSummaries.map((chap, idx) => (
                      <li
                        key={idx}
                        className="flex items-start gap-2.5 p-3 rounded-xl bg-indigo-50/50 border border-indigo-200/80 text-sm text-slate-800 leading-relaxed"
                      >
                        <FileText className="w-4 h-4 text-indigo-700 shrink-0 mt-0.5" aria-hidden="true" />
                        <span>{chap}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                {activeNotes.prelimsTraps.length > 0 && (
                  <div className="p-4 rounded-xl bg-amber-50/70 border border-amber-200 space-y-1.5">
                    <div className="text-xs font-bold uppercase tracking-wide text-amber-900">
                      Prelims Edge &amp; Examiner Traps
                    </div>
                    <ul className="space-y-1">
                      {activeNotes.prelimsTraps.map((tr, tIdx) => (
                        <li key={tIdx} className="text-xs sm:text-sm text-amber-950 leading-relaxed">
                          • {tr}
                        </li>
                      ))}
                    </ul>
                  </div>
                )}

                {activeNotes.mainsLinkage && (
                  <div className="p-4 rounded-xl bg-emerald-50/70 border border-emerald-200 space-y-1">
                    <div className="text-xs font-bold uppercase tracking-wide text-emerald-900">
                      Mains Answer-Writing Linkage
                    </div>
                    <p className="text-xs sm:text-sm text-emerald-950 leading-relaxed">
                      {activeNotes.mainsLinkage}
                    </p>
                  </div>
                )}
              </div>
            ) : (
              <>
                <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-2">
                  <div className="text-xs font-bold uppercase tracking-wide text-slate-700">
                    Book Overview
                  </div>
                  <p className="text-sm text-slate-800 leading-relaxed">
                    {activeEbook.summary}
                  </p>
                </div>

                <div className="space-y-2">
                  <div className="text-xs font-bold uppercase tracking-wide text-indigo-800">
                    High-Yield Exam Chapters &amp; Takeaways
                  </div>
                  <ul className="space-y-2">
                    {activeEbook.highlights.map((hl, idx) => (
                      <li
                        key={idx}
                        className="flex items-start gap-2.5 p-3 rounded-xl bg-indigo-50/50 border border-indigo-200/80 text-sm text-slate-800"
                      >
                        <FileText className="w-4 h-4 text-indigo-700 shrink-0 mt-0.5" aria-hidden="true" />
                        <span>{hl}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              </>
            )}

            <div className="flex flex-wrap items-center justify-end gap-2.5 pt-2 border-t border-slate-100">
              <button
                type="button"
                onClick={() => handleDownloadStudySheet(activeEbook)}
                className="min-h-[42px] px-4 py-2 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-800 text-xs sm:text-sm font-semibold inline-flex items-center gap-1.5"
              >
                <Download className="w-4 h-4" aria-hidden="true" />
                <span>Download Revision Sheet</span>
              </button>
              {activeEbook.chapters && activeEbook.chapters.length > 0 ? (
                <button
                  type="button"
                  onClick={() => {
                    const targetBook = activeEbook;
                    stopSpeech();
                    setActiveEbook(null);
                    setChapterPickerBook(targetBook);
                  }}
                  className="min-h-[42px] px-4 py-2 rounded-xl bg-indigo-700 hover:bg-indigo-800 text-white text-xs sm:text-sm font-semibold inline-flex items-center gap-1.5"
                >
                  <BookOpen className="w-4 h-4" aria-hidden="true" />
                  <span>Open Chapters &amp; PDFs</span>
                </button>
              ) : (
                <a
                  href={getResolvedEbookUrl(activeEbook)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="min-h-[42px] px-4 py-2 rounded-xl bg-indigo-700 hover:bg-indigo-800 text-white text-xs sm:text-sm font-semibold inline-flex items-center gap-1.5"
                >
                  <span>
                    {isNcertBook(activeEbook)
                      ? 'Open NCERT PDF'
                      : activeEbook.uploadedByOwner
                      ? 'Open Uploaded PDF'
                      : 'Open Official Portal'}
                  </span>
                  <ExternalLink className="w-4 h-4" aria-hidden="true" />
                </a>
              )}
            </div>
          </div>
        </div>
      )}

      {chapterPickerBook && chapterPickerBook.chapters && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="chapter-picker-title"
          className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4"
        >
          <div className="w-full max-w-2xl bg-white border border-slate-200 rounded-2xl shadow-xl p-5 sm:p-6 space-y-4 max-h-[88vh] flex flex-col">
            <div className="flex items-start justify-between gap-3 shrink-0">
              <div className="space-y-1">
                <div className="text-xs font-semibold text-indigo-700">
                  {chapterPickerBook.classLevel
                    ? `${chapterPickerBook.classLevel} · `
                    : ''}
                  {chapterPickerBook.subject}
                  {chapterPickerBook.bookCode
                    ? ` · ${chapterPickerBook.bookCode}`
                    : ''}{' '}
                  · {chapterPickerBook.chapters.length} Chapters
                </div>
                <h3
                  id="chapter-picker-title"
                  className="text-lg sm:text-xl font-bold text-slate-900"
                >
                  {chapterPickerBook.title}
                </h3>
                <p className="text-xs text-slate-500">
                  Tap any chapter below to open the direct official NCERT PDF file directly without redirects.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setChapterPickerBook(null)}
                aria-label="Close NCERT chapters dialog"
                className="w-8 h-8 rounded-lg hover:bg-slate-100 flex items-center justify-center text-slate-500 shrink-0"
              >
                <X className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-2 pb-3 border-b border-slate-100 shrink-0">
              <button
                type="button"
                onClick={() => {
                  const book = chapterPickerBook;
                  setChapterPickerBook(null);
                  handleOpenEbookSummary(book);
                }}
                className="min-h-[40px] px-3.5 py-2 rounded-xl bg-indigo-700 hover:bg-indigo-800 text-white text-xs font-semibold inline-flex items-center gap-1.5"
              >
                <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Instant AI Chapter Summary ({activeLangBadge})</span>
              </button>
              {(language === 'hi' && chapterPickerBook.zipUrlHi
                ? chapterPickerBook.zipUrlHi
                : chapterPickerBook.zipUrl) && (
                <a
                  href={
                    language === 'hi' && chapterPickerBook.zipUrlHi
                      ? chapterPickerBook.zipUrlHi
                      : chapterPickerBook.zipUrl
                  }
                  target="_blank"
                  rel="noopener noreferrer"
                  className="min-h-[40px] px-3.5 py-2 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-800 text-xs font-semibold inline-flex items-center gap-1.5"
                >
                  <Download className="w-3.5 h-3.5 text-indigo-700" aria-hidden="true" />
                  <span>Download Complete Book (.ZIP)</span>
                </a>
              )}
            </div>

            <div className="overflow-y-auto space-y-2 pr-1">
              {chapterPickerBook.chapters.map((ch) => {
                const chapterPdfUrl =
                  language === 'hi' && ch.pdfUrlHi ? ch.pdfUrlHi : ch.pdfUrl;
                return (
                  <a
                    key={ch.number}
                    href={chapterPdfUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex items-center justify-between gap-3 p-3 rounded-xl border border-slate-200 bg-slate-50/70 hover:bg-indigo-50/60 hover:border-indigo-300 transition-colors group"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <span className="px-2.5 py-1 rounded-lg bg-white border border-slate-200 text-xs font-bold text-indigo-700 tabular-nums shrink-0">
                        Ch {ch.number}
                      </span>
                      <span className="text-xs sm:text-sm font-semibold text-slate-900 truncate">
                        {ch.title}
                      </span>
                    </div>
                    <span className="text-xs font-semibold text-indigo-700 group-hover:text-indigo-900 inline-flex items-center gap-1 shrink-0">
                      <span>Open PDF</span>
                      <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
                    </span>
                  </a>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
