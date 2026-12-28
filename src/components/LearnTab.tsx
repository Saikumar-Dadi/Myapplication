import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  BookMarked,
  BookOpen,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ClipboardCheck,
  ExternalLink,
  FilePenLine,
  Globe,
  Headphones,
  Languages,
  Lightbulb,
  Loader2,
  Lock,
  Pause,
  Play,
  RefreshCw,
  Search,
  ShieldCheck,
  Sparkles,
  Square,
  Target,
  Video,
  Zap,
} from 'lucide-react';
import { EXAM_CONFIGS } from '../data/exams';
import {
  STUDY_NOTE_TOPICS,
  getOfficialSubjectForTopic,
  normalizeDeepStudySections,
} from '../data/notes';
import {
  getAllLearningCatalogTopics,
  getCatalogTopicsForExam,
} from '../data/syllabusCatalog';
import {
  DeepStudyNote,
  ExamId,
  NoteLanguage,
  PlanTopicNoteRequest,
  StudyNoteTopic,
  TestAttemptResult,
} from '../types';
import { NarrationSegment, useAudioNarrator } from '../utils/audioEngine';
import {
  formatCacheTimestamp,
  getCached,
  removeCached,
  setCached,
} from '../utils/cache';
import {
  buildChapterNoteId,
  buildChapterNotesCacheKey,
  getSupabaseClient,
  readChapterNoteFromCloud,
  writeChapterNoteToCloud,
} from '../lib/supabase';
import {
  LEARN_CACHE_VERSION,
  generateReliableAI,
  hasTargetLanguageScript,
} from '../utils/geminiService';
import { sanitizeUserErrorMessage } from '../utils/errorSanitizer';
import { AudioNoticeBanner } from './AudioNoticeBanner';
import { AudioWaveform } from './AudioWaveform';
import { ConceptVisualizer } from './ConceptVisualizer';
import { EbooksView } from './EbooksView';
import { TestSeriesTab } from './TestSeriesTab';
import { VideoLecturesView } from './VideoLecturesView';

interface LearnTabProps {
  selectedExam: ExamId;
  onSelectExam: (exam: ExamId) => void;
  activeNoteId: string | null;
  onSelectNote: (noteId: string | null) => void;
  planTopicRequest?: PlanTopicNoteRequest | null;
  onClearPlanTopicRequest?: () => void;
  language: NoteLanguage;
  onChangeLanguage: (lang: NoteLanguage) => void;
  completedNoteIds: string[];
  onToggleCompleteNote: (noteId: string) => void;
  pastResults?: TestAttemptResult[];
  onSaveResult?: (result: TestAttemptResult) => void;
  accessToken?: string | null;
  isOwner?: boolean;
  isHardLocked?: boolean;
  onOpenUpgradeModal?: () => void;
  requestedSubTab?: 'syllabus' | 'ebooks' | 'videos' | 'tests' | null;
  onClearRequestedSubTab?: () => void;
}

type AccordionSectionKey =
  | 'conceptualBreakdown'
  | 'technicalDepth'
  | 'examEdge'
  | 'analyticalFramework';

const SPEED_OPTIONS = [1, 1.25, 1.5] as const;
const CUSTOM_TOPICS_STORAGE_KEY = `sankalp_custom_topics_${LEARN_CACHE_VERSION}`;
const SYLLABUS_PAGE_SIZE = 24;

function getDeepNoteStorageKey(
  exam: ExamId,
  subject: string,
  chapterId: string,
  lang: NoteLanguage
): string {
  return `sankalp_chapter_notes_${buildChapterNoteId(exam, chapterId, lang)}`;
}

function getPrevDeepNoteStorageKey(
  subject: string,
  chapterId: string,
  lang: NoteLanguage
): string {
  return `sankalp_chapter_notes_${buildChapterNotesCacheKey(subject, chapterId, lang)}`;
}

function getLegacyDeepNoteStorageKey(
  exam: ExamId,
  topicId: string,
  lang: NoteLanguage
): string {
  return `sankalp_cache_learn_${LEARN_CACHE_VERSION}_${exam}_${topicId}_${lang}`;
}

function extractDeepNote(raw: unknown): DeepStudyNote | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const obj = raw as { note?: DeepStudyNote };
  if (obj.note && typeof obj.note === 'object') {
    return obj.note;
  }
  return raw as DeepStudyNote;
}

export const LearnTab: React.FC<LearnTabProps> = ({
  selectedExam,
  onSelectExam,
  activeNoteId,
  onSelectNote,
  planTopicRequest = null,
  onClearPlanTopicRequest,
  language,
  onChangeLanguage,
  completedNoteIds,
  onToggleCompleteNote,
  pastResults = [],
  onSaveResult,
  accessToken,
  isOwner = false,
  isHardLocked = false,
  onOpenUpgradeModal,
  requestedSubTab = null,
  onClearRequestedSubTab,
}) => {
  const [hubSubTab, setHubSubTab] = useState<'syllabus' | 'ebooks' | 'videos' | 'tests'>(
    isHardLocked ? 'ebooks' : 'syllabus'
  );
  const [syllabusPage, setSyllabusPage] = useState<number>(1);
  const [selectedSubject, setSelectedSubject] = useState<string>('All');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [customTopics, setCustomTopics] = useState<StudyNoteTopic[]>(() => {
    const saved = getCached<StudyNoteTopic[]>(CUSTOM_TOPICS_STORAGE_KEY);
    return Array.isArray(saved?.data) ? saved.data : [];
  });

  // Per-language deep textbook note state (_v25_full_textbook_mastery)
  const [deepNotesMap, setDeepNotesMap] = useState<
    Record<
      string,
      {
        note: DeepStudyNote;
        timestamp: number;
        source?: 'local' | 'library' | 'generated';
      }
    >
  >({});
  const [noteErrorMap, setNoteErrorMap] = useState<
    Record<string, { message: string; reason?: string } | null>
  >({});
  const [isLoadingNote, setIsLoadingNote] = useState<boolean>(false);

  // Heading-only tap-to-expand accordion state (collapsed by default)
  const [openSections, setOpenSections] = useState<
    Partial<Record<AccordionSectionKey, boolean>>
  >({});

  // Smooth GPU reading-progress indicator when viewing a chapter
  const [readProgress, setReadProgress] = useState<number>(0);

  const abortRef = useRef<AbortController | null>(null);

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
  const officialSubjects = examConfig.officialSubjects;
  const totalPlatformModules = useMemo(
    () => getAllLearningCatalogTopics().length,
    []
  );

  useEffect(() => {
    return () => {
      abortRef.current?.abort();
    };
  }, []);

  useEffect(() => {
    if (!activeNoteId) {
      setReadProgress(0);
      return;
    }

    let rafId = 0;
    const updateProgress = () => {
      rafId = 0;
      const docEl = document.documentElement;
      const maxScroll = Math.max(0, docEl.scrollHeight - window.innerHeight);
      if (maxScroll <= 16) {
        setReadProgress(0);
        return;
      }
      const ratio = Math.max(0, Math.min(1, window.scrollY / maxScroll));
      setReadProgress(ratio);
    };

    const handleScroll = () => {
      if (rafId) return;
      rafId = window.requestAnimationFrame(updateProgress);
    };

    updateProgress();
    window.addEventListener('scroll', handleScroll, { passive: true });
    window.addEventListener('resize', handleScroll, { passive: true });
    return () => {
      if (rafId) window.cancelAnimationFrame(rafId);
      window.removeEventListener('scroll', handleScroll);
      window.removeEventListener('resize', handleScroll);
    };
  }, [activeNoteId]);

  // Strict exam-scoped topics (1,200+ catalog + curated + user-requested custom chapters)
  const examTopics = useMemo(
    () => getCatalogTopicsForExam(selectedExam, customTopics),
    [selectedExam, customTopics]
  );

  const activeTopic: StudyNoteTopic | undefined = useMemo(
    () => examTopics.find((t) => t.id === activeNoteId),
    [examTopics, activeNoteId]
  );

  const prevExamRef = useRef<ExamId>(selectedExam);
  const handledPlanReqIdRef = useRef<number | null>(null);

  // Reset subject filter, pagination & close out-of-syllabus note only when exam changes
  useEffect(() => {
    if (prevExamRef.current !== selectedExam) {
      prevExamRef.current = selectedExam;
      setSelectedSubject('All');
      setSyllabusPage(1);
      if (activeNoteId && !examTopics.some((t) => t.id === activeNoteId)) {
        onSelectNote(null);
      }
    }
  }, [selectedExam, activeNoteId, examTopics, onSelectNote]);

  // Force NCERT Books view and close active chapter/audio when Day 7+ hard lock activates
  useEffect(() => {
    if (isHardLocked) {
      if (hubSubTab !== 'ebooks') {
        setHubSubTab('ebooks');
      }
      if (activeNoteId) {
        onSelectNote(null);
      }
    }
  }, [isHardLocked, hubSubTab, activeNoteId, onSelectNote]);

  // Handle explicit sub-tab navigation requests (e.g., Explore Free NCERT Books)
  useEffect(() => {
    if (!requestedSubTab) return;
    if (isHardLocked && requestedSubTab !== 'ebooks') {
      setHubSubTab('ebooks');
      onOpenUpgradeModal?.();
    } else {
      setHubSubTab(requestedSubTab);
    }
    onClearRequestedSubTab?.();
  }, [requestedSubTab, isHardLocked, onClearRequestedSubTab, onOpenUpgradeModal]);

  // Resolve incoming Study Plan task request -> open matching Learn topic or dynamically synthesize custom chapter
  useEffect(() => {
    if (!planTopicRequest) return;
    if (isHardLocked) {
      onClearPlanTopicRequest?.();
      onOpenUpgradeModal?.();
      return;
    }
    if (handledPlanReqIdRef.current === planTopicRequest.requestId) return;
    handledPlanReqIdRef.current = planTopicRequest.requestId;

    const cleanTitle = planTopicRequest.title.trim();
    const cleanSubject = planTopicRequest.subject.trim();
    const cleanDesc = (planTopicRequest.description || '').trim();
    const normalize = (s: string) =>
      s
        .toLowerCase()
        .replace(/[^a-z0-9\s]+/g, ' ')
        .replace(/\s+/g, ' ')
        .trim();

    const targetTopics = getCatalogTopicsForExam(planTopicRequest.examId, customTopics);

    let matched: StudyNoteTopic | undefined = planTopicRequest.noteId
      ? targetTopics.find((t) => t.id === planTopicRequest.noteId)
      : undefined;

    if (!matched && cleanTitle) {
      const normReq = normalize(cleanTitle);
      matched =
        targetTopics.find((t) => normalize(t.title) === normReq) ||
        targetTopics.find((t) => {
          const normT = normalize(t.title);
          return (
            normT.length >= 6 &&
            normReq.length >= 6 &&
            (normT.includes(normReq) || normReq.includes(normT))
          );
        });
    }

    if (matched) {
      setHubSubTab('syllabus');
      setSearchQuery('');
      onSelectNote(matched.id);
      onClearPlanTopicRequest?.();
      return;
    }

    const reqExamSpecs = EXAM_CONFIGS[planTopicRequest.examId].officialSubjects;
    const normSub = normalize(cleanSubject);
    const targetSpec =
      reqExamSpecs.find((s) => normalize(s.name) === normSub) ||
      reqExamSpecs.find((s) => {
        const ns = normalize(s.name);
        return (
          ns.includes(normSub) ||
          normSub.includes(ns) ||
          normSub.split(' ').some((w) => w.length >= 4 && ns.includes(w))
        );
      }) ||
      reqExamSpecs[0];

    const slug = (cleanTitle || cleanSubject)
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '')
      .slice(0, 48);
    const dynamicId = `plan-${planTopicRequest.examId.toLowerCase()}-${slug || Date.now()}`;

    const existingDynamic = targetTopics.find((t) => t.id === dynamicId);
    if (existingDynamic) {
      setHubSubTab('syllabus');
      setSearchQuery('');
      onSelectNote(existingDynamic.id);
      onClearPlanTopicRequest?.();
      return;
    }

    const examLabel = EXAM_CONFIGS[planTopicRequest.examId].label;
    const subtitleText = cleanDesc
      ? `${cleanSubject} · ${cleanDesc}`
      : `Study Plan ${examLabel} Chapter · ${targetSpec.name}`;

    const dynamicTopic: StudyNoteTopic = {
      id: dynamicId,
      subject: targetSpec.name,
      chapterCode: 'Study Plan Topic',
      referenceBook: targetSpec.books,
      title: cleanTitle || cleanSubject,
      subtitle: subtitleText,
      exams: [planTopicRequest.examId],
      examMappings: {
        [planTopicRequest.examId]: targetSpec.name,
      },
      readMinutes: 12,
      highYieldTag: targetSpec.priorityBadge,
      en: {
        summary: `${cleanTitle || cleanSubject} — Complete ${examLabel} textbook chapter mapped to ${targetSpec.name}${cleanDesc ? ` (${cleanDesc})` : ''}.`,
        bulletPoints: [
          `Foundational concepts, mechanisms, and standard textbook coverage of ${cleanTitle || cleanSubject} (${targetSpec.books}).`,
          cleanDesc
            ? `Study Plan focus areas: ${cleanDesc}.`
            : `Exam-oriented facts, Prelims traps, and 2025–2026 developments for ${examLabel}.`,
        ],
        memoryTricks: [],
      },
      te_en: {
        summary: `${cleanTitle || cleanSubject} — ${examLabel} పరీక్షకు సంబంధించిన పూర్తి స్థాయి పాఠ్యపుస్తక నోట్స్ (${targetSpec.name}).`,
        bulletPoints: [
          `${cleanTitle || cleanSubject} ప్రధాన భావనలు, చట్టబద్ధ నిబంధనలు మరియు 2025–2026 తాజా పరిణామాలు.`,
        ],
        memoryTricks: [],
      },
    };

    const updated = [dynamicTopic, ...customTopics.filter((t) => t.id !== dynamicId)].slice(
      0,
      30
    );
    setCustomTopics(updated);
    setCached(CUSTOM_TOPICS_STORAGE_KEY, updated);
    setHubSubTab('syllabus');
    setSearchQuery('');
    onSelectNote(dynamicId);
    onClearPlanTopicRequest?.();
  }, [planTopicRequest, customTopics, onSelectNote, onClearPlanTopicRequest]);

  useEffect(() => {
    setSyllabusPage(1);
  }, [selectedSubject, searchQuery]);

  // Collapse all accordion sections by default & stop audio when switching topic/exam/language
  useEffect(() => {
    setOpenSections({});
  }, [activeNoteId, selectedExam]);

  useEffect(() => {
    stopSpeech();
  }, [activeNoteId, language, selectedExam, stopSpeech]);

  const toggleSection = (key: AccordionSectionKey) => {
    setOpenSections((prev) => ({
      ...prev,
      [key]: !prev[key],
    }));
  };

  const fetchDeepTopicNote = useCallback(
    async (
      exam: ExamId,
      topic: StudyNoteTopic,
      targetLang: NoteLanguage,
      forceRefresh = false
    ) => {
      const officialSubjectName =
        getOfficialSubjectForTopic(topic, exam) ||
        EXAM_CONFIGS[exam].officialSubjects[0].name;
      const memKey = `${exam}::${topic.id}::${targetLang}`;
      const storageKey = getDeepNoteStorageKey(
        exam,
        officialSubjectName,
        topic.id,
        targetLang
      );
      const prevStorageKey = getPrevDeepNoteStorageKey(
        officialSubjectName,
        topic.id,
        targetLang
      );
      const legacyStorageKey = getLegacyDeepNoteStorageKey(
        exam,
        topic.id,
        targetLang
      );

      const hasValidLanguageNote = (note: DeepStudyNote | undefined): boolean => {
        if (!note || typeof note !== 'object') return false;
        const langSec = note[targetLang] ?? (targetLang === 'en' ? note.en : undefined);
        if (!langSec || typeof langSec !== 'object') return false;
        if (targetLang === 'te_en' || targetLang === 'hi') {
          return hasTargetLanguageScript(JSON.stringify(langSec), targetLang);
        }
        return Boolean(
          langSec.staticFoundation?.overview ||
            (Array.isArray(langSec.staticFoundation?.evolutionAndArticles) &&
              langSec.staticFoundation.evolutionAndArticles.length > 0)
        );
      };

      if (!forceRefresh) {
        // 1. Instant replay from localStorage mirror (0ms on mobile LTE)
        const primaryHit = getCached<unknown>(storageKey);
        const prevHit = !primaryHit ? getCached<unknown>(prevStorageKey) : null;
        const legacyHit =
          !primaryHit && !prevHit ? getCached<unknown>(legacyStorageKey) : null;
        const cachedHit = primaryHit || prevHit || legacyHit;
        const cachedNote = extractDeepNote(cachedHit?.data);
        if (cachedHit && cachedNote && hasValidLanguageNote(cachedNote)) {
          if (!primaryHit) {
            setCached(storageKey, cachedNote);
          }
          setNoteErrorMap((prev) => ({ ...prev, [memKey]: null }));
          setDeepNotesMap((prev) => ({
            ...prev,
            [memKey]: {
              note: cachedNote,
              timestamp: cachedHit.timestamp,
              source: 'local',
            },
          }));
          return;
        }

        // 2. Check Supabase `chapter_notes` table by `${exam}-${topicSlug}-${lang}` before calling Gemini
        try {
          const client = await getSupabaseClient();
          if (client) {
            const cloudRaw = await readChapterNoteFromCloud<unknown>(
              client,
              officialSubjectName,
              topic.id,
              targetLang,
              exam
            );
            const cloudNote = extractDeepNote(cloudRaw);
            if (cloudNote && hasValidLanguageNote(cloudNote)) {
              const ts = setCached(storageKey, cloudNote);
              setNoteErrorMap((prev) => ({ ...prev, [memKey]: null }));
              setDeepNotesMap((prev) => ({
                ...prev,
                [memKey]: {
                  note: cloudNote,
                  timestamp: ts,
                  source: 'library',
                },
              }));
              return;
            }
          }
        } catch {
          // Gracefully continue if Supabase chapter cache table is unavailable
        }
      }

      if (abortRef.current) {
        abortRef.current.abort();
      }
      const controller = new AbortController();
      abortRef.current = controller;

      setIsLoadingNote(true);
      setNoteErrorMap((prev) => ({ ...prev, [memKey]: null }));

      try {
        // 3. Only call Gemini if missing from cache or user explicitly clicked Regenerate Full Notes
        const result = await generateReliableAI<{ note: DeepStudyNote | null }>({
          cacheKey: storageKey,
          readCloudCache: (client) =>
            readChapterNoteFromCloud(
              client,
              officialSubjectName,
              topic.id,
              targetLang,
              exam
            ),
          writeCloudCache: (client, valid) =>
            valid.note
              ? writeChapterNoteToCloud(
                  client,
                  officialSubjectName,
                  topic.id,
                  targetLang,
                  valid.note,
                  exam
                )
              : Promise.resolve(),
          contentType: 'learn_note',
          endpoint: 'learn/notes',
          body: {
            examId: exam,
            subject: officialSubjectName,
            topicId: topic.id,
            topicTitle: topic.title,
            topicDescription: topic.subtitle,
            referenceBook: topic.referenceBook,
            language: targetLang,
          },
          forceRefresh,
          accessToken,
          signal: controller.signal,
          validatePayload: (raw) => {
            const note = extractDeepNote(raw);
            if (note && hasValidLanguageNote(note)) {
              return { note };
            }
            return null;
          },
          fallbackValue: () => ({ note: null }),
        });

        if (result.source === 'builtin' || !result.data.note) {
          removeCached(storageKey);
          const errReason =
            result.errorMessage || 'No valid textbook notes payload was returned.';
          console.error('[LearnTab] Chapter notes generation failed:', errReason);
          setNoteErrorMap((prev) => ({
            ...prev,
            [memKey]: {
              message: 'Unable to generate full textbook notes right now',
              reason: sanitizeUserErrorMessage(errReason),
            },
          }));
          return;
        }

        const resolvedNote = result.data.note;
        setCached(storageKey, resolvedNote);

        // Immediately upsert generated/regenerated JSON into Supabase `chapter_notes`
        try {
          const client = await getSupabaseClient();
          if (client) {
            await writeChapterNoteToCloud(
              client,
              officialSubjectName,
              topic.id,
              targetLang,
              resolvedNote,
              exam
            );
          }
        } catch {
          // Non-fatal: localStorage backup already saved the chapter
        }

        setDeepNotesMap((prev) => ({
          ...prev,
          [memKey]: {
            note: resolvedNote,
            timestamp: result.timestamp,
            source:
              result.source === 'supabase'
                ? 'library'
                : result.source === 'local'
                ? 'local'
                : 'generated',
          },
        }));
      } catch (err: unknown) {
        if (err instanceof Error && err.name === 'AbortError') return;
        const errReason = err instanceof Error ? err.message : String(err ?? 'Unknown error');
        console.error('[LearnTab] Chapter notes error:', errReason);
        setNoteErrorMap((prev) => ({
          ...prev,
          [memKey]: {
            message: 'Unable to generate full textbook notes right now',
            reason: sanitizeUserErrorMessage(errReason),
          },
        }));
      } finally {
        if (abortRef.current === controller) {
          setIsLoadingNote(false);
        }
      }
    },
    [accessToken]
  );

  const handleRegenerateFullNotes = useCallback(() => {
    if (!activeTopic) return;
    const officialSubjectName =
      getOfficialSubjectForTopic(activeTopic, selectedExam) ||
      EXAM_CONFIGS[selectedExam].officialSubjects[0].name;
    removeCached(
      getDeepNoteStorageKey(selectedExam, officialSubjectName, activeTopic.id, language)
    );
    removeCached(getPrevDeepNoteStorageKey(officialSubjectName, activeTopic.id, language));
    removeCached(getLegacyDeepNoteStorageKey(selectedExam, activeTopic.id, language));
    stopSpeech();
    void fetchDeepTopicNote(selectedExam, activeTopic, language, true);
  }, [activeTopic, selectedExam, language, stopSpeech, fetchDeepTopicNote]);

  const handleCreateCustomTopic = useCallback(
    (rawTitle: string) => {
      const cleanTitle = rawTitle.trim();
      if (cleanTitle.length < 3) return;
      const targetSpec =
        officialSubjects.find((s) => s.name === selectedSubject) ||
        officialSubjects[0];
      const slug = cleanTitle
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-|-$/g, '')
        .slice(0, 40);
      const id = `custom-${selectedExam.toLowerCase()}-${slug || Date.now()}`;

      const existing = [...STUDY_NOTE_TOPICS, ...customTopics].find(
        (t) => t.id === id
      );
      if (existing) {
        setSearchQuery('');
        onSelectNote(existing.id);
        return;
      }

      const newTopic: StudyNoteTopic = {
        id,
        subject: targetSpec.name,
        chapterCode: 'Custom Chapter',
        referenceBook: targetSpec.books,
        title: cleanTitle,
        subtitle: `Custom ${examConfig.label} chapter · ${targetSpec.name}`,
        exams: [selectedExam],
        examMappings: {
          [selectedExam]: targetSpec.name,
        },
        readMinutes: 10,
        highYieldTag: 'Custom AI Textbook',
        en: {
          summary: `${cleanTitle} — comprehensive ${examConfig.label} textbook notes mapped to ${targetSpec.name}.`,
          bulletPoints: [
            `Foundational concepts, institutional framework, and standard textbook coverage of ${cleanTitle} (${targetSpec.books}).`,
            `Exam-oriented facts, comparison points, and 2025–2026 developments for ${examConfig.label}.`,
          ],
          memoryTricks: [],
        },
        te_en: {
          summary: `${cleanTitle} — ${examConfig.label} పరీక్షకు సంబంధించిన పూర్తి స్థాయి పాఠ్యపుస్తక నోట్స్ (${targetSpec.name}).`,
          bulletPoints: [
            `${cleanTitle} ప్రధాన అంశాలు, చట్టబద్ధ నిబంధనలు మరియు 2025–2026 తాజా పరిణామాలు.`,
          ],
          memoryTricks: [],
        },
      };

      const updated = [newTopic, ...customTopics].slice(0, 20);
      setCustomTopics(updated);
      setCached(CUSTOM_TOPICS_STORAGE_KEY, updated);
      setSearchQuery('');
      onSelectNote(newTopic.id);
    },
    [
      officialSubjects,
      selectedSubject,
      selectedExam,
      customTopics,
      examConfig.label,
      onSelectNote,
    ]
  );

  useEffect(() => {
    if (!activeTopic) return;
    void fetchDeepTopicNote(selectedExam, activeTopic, language, false);
  }, [activeTopic, selectedExam, language, fetchDeepTopicNote]);

  const activeMemKey = activeTopic
    ? `${selectedExam}::${activeTopic.id}::${language}`
    : '';
  const activeEntry = activeMemKey ? deepNotesMap[activeMemKey] : undefined;
  const activeDeepNote = activeEntry?.note;
  const activeNoteError = activeMemKey ? noteErrorMap[activeMemKey] : null;

  const activeSections = useMemo(() => {
    if (!activeTopic || !activeDeepNote) return undefined;
    const rawLangSection =
      activeDeepNote[language] ?? (language === 'en' ? activeDeepNote.en : undefined);
    if (!rawLangSection) return undefined;
    return normalizeDeepStudySections(
      rawLangSection,
      activeTopic.title,
      activeTopic.referenceBook,
      language
    );
  }, [activeDeepNote, activeTopic, language]);

  const activeOfficialSubject = activeTopic
    ? getOfficialSubjectForTopic(activeTopic, selectedExam)
    : undefined;
  const activeSubjectSpec = activeOfficialSubject
    ? officialSubjects.find((s) => s.name === activeOfficialSubject)
    : undefined;

  // Build natural narration segments from the 4 Deep Concept Teaching sections
  const narrationSegments: NarrationSegment[] = useMemo(() => {
    if (!activeTopic || !activeSections) return [];
    const isTe = language === 'te_en';
    const isHi = language === 'hi';
    const segments: NarrationSegment[] = [];

    segments.push({
      label: 'Topic Overview',
      text: isTe
        ? activeSections.summary
        : `${activeTopic.title}. ${activeSections.summary}`,
    });

    segments.push({
      label: '1. Complete Conceptual Breakdown & Definitions',
      text: [
        isTe
          ? 'మొదటి విభాగం: పూర్తి భావనాత్మక వివరణ మరియు నిర్వచనాలు.'
          : isHi
          ? 'पहला भाग: संपूर्ण अवधारणात्मक व्याख्या और परिभाषाएँ।'
          : 'Section 1: Complete Conceptual Breakdown and Definitions.',
        activeSections.staticFoundation.overview,
        ...activeSections.staticFoundation.evolutionAndArticles,
      ].join(' '),
    });

    segments.push({
      label: '2. Technical Depth: Articles, Formulas & Mechanisms',
      text: [
        isTe
          ? 'రెండవ విభాగం: సాంకేతిక లోతు, ఆర్టికల్స్, సూత్రాలు మరియు సంస్థాగత విధానాలు.'
          : isHi
          ? 'दूसरा भाग: तकनीकी गहराई, अनुच्छेद, सूत्र और संस्थागत तंत्र।'
          : 'Section 2: Technical Depth, Articles, Formulas, Chronology, and Mechanisms.',
        ...activeSections.staticFoundation.mechanismsAndPowers,
      ].join(' '),
    });

    segments.push({
      label: '3. Exam Edge: Exceptions, Updates & Prelims Traps',
      text: [
        isTe
          ? 'మూడవ విభాగం: పరీక్షా కోణం, మినహాయింపులు మరియు ప్రిలిమ్స్ జాగ్రత్తలు.'
          : isHi
          ? 'तीसरा भाग: परीक्षा दृष्टिकोण, अपवाद और प्रारंभिक परीक्षा सावधानियाँ।'
          : 'Section 3: Exam Edge, Exceptions, Current Updates, and Prelims Traps.',
        ...activeSections.prelimsEdge.highYieldFacts,
        ...activeSections.dynamicCurrentLinkage,
        ...activeSections.prelimsEdge.examinerTraps,
      ].join(' '),
    });

    segments.push({
      label: '4. Analytical Framework, Quick Revision & PYQ Patterns',
      text: [
        isTe
          ? 'నాల్గవ విభాగం: విశ్లేషణాత్మక చట్రం, త్వరిత పునశ్చరణ మరియు మునుపటి ప్రశ్నల నమూనాలు.'
          : isHi
          ? 'चौथा भाग: विश्लेषणात्मक ढाँचा, त्वरित पुनरावृत्ति और पिछले वर्षों के प्रश्न पैटर्न।'
          : 'Section 4: Analytical Framework, Quick Revision, and Previous Year Question Patterns.',
        activeSections.mainsBlueprint.gsPaper,
        ...activeSections.mainsBlueprint.significance,
        ...activeSections.mainsBlueprint.challenges,
        ...activeSections.mainsBlueprint.wayForward,
        activeSections.mainsBlueprint.introAndConclusion,
        ...activeSections.quickRevisionSummary,
        ...activeSections.memoryMnemonics.map(
          (m) => `${m.title}. ${m.trick}. ${m.breakdown}`
        ),
      ].join(' '),
    });

    return segments;
  }, [activeTopic, activeSections, language]);

  // Filtered chapters strictly inside selectedExam's official notification syllabus
  const filteredTopics = useMemo(() => {
    return examTopics.filter((topic) => {
      const mappedSubject = getOfficialSubjectForTopic(topic, selectedExam);
      if (!mappedSubject) return false;
      if (selectedSubject !== 'All' && mappedSubject !== selectedSubject) {
        return false;
      }
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const matches =
          topic.title.toLowerCase().includes(q) ||
          topic.subtitle.toLowerCase().includes(q) ||
          mappedSubject.toLowerCase().includes(q) ||
          topic.referenceBook.toLowerCase().includes(q);
        if (!matches) return false;
      }
      return true;
    });
  }, [examTopics, selectedSubject, selectedExam, searchQuery]);

  const totalSyllabusPages = Math.max(
    1,
    Math.ceil(filteredTopics.length / SYLLABUS_PAGE_SIZE)
  );
  const pagedTopics = useMemo(
    () =>
      filteredTopics.slice(
        (syllabusPage - 1) * SYLLABUS_PAGE_SIZE,
        syllabusPage * SYLLABUS_PAGE_SIZE
      ),
    [filteredTopics, syllabusPage]
  );

  const groupedBySubject = useMemo(() => {
    return officialSubjects
      .map((subj) => ({
        spec: subj,
        topics: pagedTopics.filter(
          (t) => getOfficialSubjectForTopic(t, selectedExam) === subj.name
        ),
      }))
      .filter((g) => g.topics.length > 0);
  }, [officialSubjects, pagedTopics, selectedExam]);

  const renderLanguageToggle = () => (
    <div
      role="group"
      aria-label="Notes language mode"
      className="inline-flex items-center p-1 rounded-xl bg-slate-100 border border-slate-200 shrink-0"
    >
      <button
        type="button"
        onClick={() => onChangeLanguage('en')}
        className={`min-h-[34px] px-2.5 py-1 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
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
        className={`min-h-[34px] px-2.5 py-1 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 inline-flex items-center gap-1 ${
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
        className={`min-h-[34px] px-2.5 py-1 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
          language === 'hi'
            ? 'bg-amber-600 text-white shadow-xs'
            : 'text-slate-600 hover:text-slate-900'
        }`}
      >
        हिंदी
      </button>
    </div>
  );

  // ============================================================================
  // READER VIEW (4 Deep Concept Teaching Accordions + Natural Audio)
  // ============================================================================
  if (activeTopic && !isHardLocked) {
    const isDone = completedNoteIds.includes(activeTopic.id);
    const activeSectionLabel =
      narrationSegments[currentSegmentIndex]?.label || 'Ready to listen';
    const audioProgressPct =
      narrationSegments.length > 0 && audioStatus !== 'idle'
        ? Math.min(
            100,
            Math.round(((currentSegmentIndex + 1) / narrationSegments.length) * 100)
          )
        : 0;

    return (
      <div className="space-y-4 pb-28">
        {/* Thin GPU-Accelerated Top Reading Progress Bar */}
        <div
          aria-hidden="true"
          className="fixed top-0 left-0 right-0 h-[3px] z-50 bg-slate-200/40 pointer-events-none"
        >
          <div
            className="h-full bg-indigo-600 origin-left transition-transform duration-100 ease-out"
            style={{ transform: `scaleX(${readProgress})` }}
          />
        </div>

        {/* Top Reader Navigation + Language Toggle + Refresh */}
        <div className="flex flex-wrap items-center justify-between gap-2.5">
          <button
            type="button"
            onClick={() => {
              stopSpeech();
              onSelectNote(null);
            }}
            className="min-h-[44px] px-3.5 py-2 rounded-xl bg-white border border-slate-200 text-sm font-semibold text-slate-700 hover:text-slate-900 hover:bg-slate-50 inline-flex items-center gap-2 whitespace-nowrap"
          >
            <ArrowLeft className="w-4 h-4" aria-hidden="true" />
            <span>{examConfig.label} Syllabus</span>
          </button>

          <div className="flex flex-wrap items-center gap-2">
            {renderLanguageToggle()}
            {!isLoadingNote && activeEntry?.source && (
              <span
                className="min-h-[34px] px-3 py-1 rounded-xl border border-emerald-200 bg-emerald-50 text-[11px] font-semibold text-emerald-800 inline-flex items-center gap-1.5 whitespace-nowrap"
                title="Stored in shared library and local cache for instant loads"
              >
                <CheckCircle2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span>
                  {activeEntry.source === 'library'
                    ? 'Loaded from Library'
                    : activeEntry.source === 'generated'
                    ? 'Saved to Library'
                    : 'Saved'}
                </span>
              </span>
            )}
            <button
              type="button"
              disabled={isLoadingNote}
              onClick={handleRegenerateFullNotes}
              aria-label="Regenerate full textbook study notes"
              className="min-h-[44px] px-3.5 py-2 rounded-xl border border-indigo-200 bg-indigo-50/70 hover:bg-indigo-100 text-xs font-semibold text-indigo-800 inline-flex items-center gap-1.5 whitespace-nowrap disabled:opacity-50"
            >
              <RefreshCw
                className={`w-3.5 h-3.5 ${isLoadingNote ? 'animate-spin' : ''}`}
                aria-hidden="true"
              />
              <span>🔄 Regenerate Full Notes</span>
            </button>
          </div>
        </div>

        {/* Compact Audio Player Bar */}
        <section
          aria-label="Audio learning player"
          className="sticky top-12 z-20 bg-slate-900 text-white rounded-2xl border border-slate-800 shadow-md p-3 sm:p-4 space-y-2.5"
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-9 h-9 rounded-xl bg-indigo-600/30 border border-indigo-400/40 flex items-center justify-center shrink-0">
                {audioStatus === 'loading' ? (
                  <Loader2 className="w-4 h-4 animate-spin text-amber-300" aria-hidden="true" />
                ) : audioStatus === 'playing' || audioStatus === 'paused' ? (
                  <AudioWaveform status={audioStatus} barColorClass="text-amber-300" />
                ) : (
                  <Headphones className="w-4 h-4 text-indigo-300" aria-hidden="true" />
                )}
              </div>
              <div className="min-w-0">
                <div className="text-xs font-bold text-white flex items-center gap-1.5">
                  <span>Listen While Working</span>
                  {audioStatus !== 'idle' && (
                    <span className="text-[11px] font-mono text-amber-300 tabular-nums">
                      · {playbackRate}x
                    </span>
                  )}
                </div>
                <div className="text-[11px] text-slate-300 truncate">
                  {!speechSupported
                    ? 'Audio playback unavailable in this browser'
                    : audioStatus === 'idle'
                    ? `${activeOfficialSubject || activeTopic.subject} · Tap Play for natural audio`
                    : audioStatus === 'loading'
                    ? `Preparing voice: ${activeSectionLabel}`
                    : `${audioStatus === 'paused' ? 'Paused' : 'Reading'}: ${activeSectionLabel}`}
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <button
                type="button"
                disabled={!speechSupported || !activeSections || isLoadingNote}
                onClick={() => togglePlayPause(narrationSegments)}
                className="min-h-[40px] px-3.5 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-white text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap"
              >
                {audioStatus === 'playing' ? (
                  <>
                    <Pause className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Pause</span>
                  </>
                ) : audioStatus === 'loading' ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                    <span>Loading</span>
                  </>
                ) : (
                  <>
                    <Play className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>{audioStatus === 'paused' ? 'Resume' : 'Play'}</span>
                  </>
                )}
              </button>

              <button
                type="button"
                disabled={!speechSupported || audioStatus === 'idle'}
                onClick={stopSpeech}
                aria-label="Stop audio playback"
                className="min-h-[40px] px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 disabled:opacity-40 text-slate-100 text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap"
              >
                <Square className="w-3 h-3 fill-current" aria-hidden="true" />
                <span>Stop</span>
              </button>

              <div
                role="group"
                aria-label="Audio playback speed"
                className="inline-flex items-center p-0.5 rounded-xl bg-slate-800 border border-slate-700"
              >
                {SPEED_OPTIONS.map((spd) => {
                  const active = playbackRate === spd;
                  return (
                    <button
                      key={spd}
                      type="button"
                      disabled={!speechSupported}
                      onClick={() => changeSpeed(spd, narrationSegments)}
                      className={`min-h-[34px] px-2.5 py-1 rounded-lg text-[11px] font-mono font-bold tabular-nums transition-colors ${
                        active
                          ? 'bg-white text-slate-900'
                          : 'text-slate-300 hover:text-white'
                      }`}
                    >
                      {spd}x
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {audioStatus !== 'idle' && (
            <div className="h-1.5 rounded-full bg-slate-800 overflow-hidden">
              <div
                className="h-full bg-amber-400 rounded-full transition-all duration-300"
                style={{ width: `${audioProgressPct}%` }}
              />
            </div>
          )}

          <AudioNoticeBanner
            notice={audioNotice}
            onRetry={() => regenerateAudio(narrationSegments)}
            onDismiss={clearAudioNotice}
            dark
          />
        </section>

        {/* Shimmer Loading Skeleton / Retry Card / 4 Deep Concept Teaching Accordions */}
        {isLoadingNote ? (
          <div className="bg-white border border-slate-200 rounded-2xl p-6 space-y-4">
            <div className="flex items-center gap-2.5 text-sm font-semibold text-indigo-700">
              <Loader2 className="w-5 h-5 animate-spin shrink-0" aria-hidden="true" />
              <span>
                {language === 'te_en'
                  ? `పూర్తి పాఠ్యపుస్తక అధ్యాయం తయారవుతోంది (${activeTopic.referenceBook})...`
                  : language === 'hi'
                  ? `संपूर्ण मानक पाठ्यपुस्तक अध्याय तैयार हो रहा है (${activeTopic.referenceBook})...`
                  : `Preparing full ${examConfig.label} textbook chapter (${activeTopic.referenceBook})...`}
              </span>
            </div>
            <div className="space-y-3 animate-pulse">
              {[1, 2, 3, 4].map((n) => (
                <div
                  key={n}
                  className="h-14 rounded-2xl bg-slate-100 border border-slate-200"
                />
              ))}
            </div>
          </div>
        ) : activeNoteError && !activeSections ? (
          <div className="bg-white border border-amber-200 rounded-2xl p-6 space-y-3">
            <div className="flex items-start gap-2.5">
              <AlertTriangle className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" aria-hidden="true" />
              <div className="space-y-1 min-w-0">
                <div className="text-sm font-bold text-slate-900">
                  {activeNoteError.message}
                </div>
                {activeNoteError.reason && (
                  <p className="text-xs text-slate-500 font-mono break-words">
                    {activeNoteError.reason}
                  </p>
                )}
              </div>
            </div>
            <button
              type="button"
              onClick={handleRegenerateFullNotes}
              className="min-h-[42px] px-4 py-2 rounded-xl bg-indigo-700 hover:bg-indigo-800 text-white text-xs font-semibold inline-flex items-center gap-2"
            >
              <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Retry Chapter Generation</span>
            </button>
          </div>
        ) : activeSections ? (
          <article className="space-y-4">
            {/* Clean Topic Header Card */}
            <header className="bg-white border border-slate-200 rounded-2xl p-5 sm:p-6 space-y-2.5">
              <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 tabular-nums">
                <span className="font-semibold text-indigo-700">
                  {activeOfficialSubject || activeTopic.subject}
                  {activeSubjectSpec
                    ? ` · ${activeSubjectSpec.weightagePercent}% Weightage`
                    : ''}
                </span>
                {activeSubjectSpec && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span className="font-semibold text-amber-800">
                      {activeSubjectSpec.priorityBadge}
                    </span>
                  </>
                )}
                <span aria-hidden="true">·</span>
                <span>{activeTopic.referenceBook}</span>
                {activeEntry && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span>{formatCacheTimestamp(activeEntry.timestamp)}</span>
                  </>
                )}
              </div>
              <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-slate-900">
                {activeTopic.title}
              </h1>
              <p className="text-sm sm:text-[15px] text-slate-700 leading-relaxed">
                {activeSections.summary}
              </p>
              <div className="pt-1 text-xs font-medium text-slate-500">
                Tap any section below to expand full textbook notes.
              </div>
            </header>

            {/* Compact Interactive Conceptual SVG Flow Card */}
            <ConceptVisualizer
              subject={activeOfficialSubject || activeTopic.subject}
              topicTitle={activeTopic.title}
              language={language}
            />

            {/* SECTION 1: Complete Conceptual Breakdown & Definitions */}
            <section className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
              <button
                type="button"
                aria-expanded={Boolean(openSections.conceptualBreakdown)}
                onClick={() => toggleSection('conceptualBreakdown')}
                className="w-full min-h-[60px] px-5 py-4 flex items-center justify-between gap-3 text-left hover:bg-slate-50/70 transition-colors"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <span className="w-9 h-9 rounded-xl bg-indigo-50 border border-indigo-200 text-indigo-700 flex items-center justify-center shrink-0">
                    <BookOpen className="w-4 h-4" aria-hidden="true" />
                  </span>
                  <span className="text-sm sm:text-base font-bold text-slate-900">
                    1. Complete Conceptual Breakdown & Definitions
                  </span>
                </div>
                <ChevronDown
                  className={`w-5 h-5 shrink-0 transition-transform duration-200 ${
                    openSections.conceptualBreakdown
                      ? 'rotate-180 text-indigo-700'
                      : 'text-slate-400'
                  }`}
                  aria-hidden="true"
                />
              </button>

              <div
                className="sankalp-accordion"
                data-open={Boolean(openSections.conceptualBreakdown)}
                aria-hidden={!openSections.conceptualBreakdown}
              >
                <div className="sankalp-accordion-inner">
                  <div className="px-5 pb-5 pt-2 border-t border-slate-100 space-y-5">
                    <p className="text-[15px] text-slate-800 leading-relaxed whitespace-pre-line bg-slate-50 border border-slate-200 rounded-xl p-4">
                      {activeSections.staticFoundation.overview}
                    </p>

                    {activeSections.staticFoundation.evolutionAndArticles.length > 0 && (
                      <div className="space-y-2.5">
                        <h3 className="text-xs font-bold uppercase tracking-wide text-indigo-800">
                          Core Concepts, Definitions & Indian Examples
                        </h3>
                        <ul className="space-y-2.5">
                          {activeSections.staticFoundation.evolutionAndArticles.map(
                            (point, idx) => (
                              <li
                                key={idx}
                                className="flex items-start gap-3 p-3.5 rounded-xl bg-slate-50/80 border border-slate-200/80"
                              >
                                <span className="font-mono text-xs font-semibold text-indigo-700 mt-1 shrink-0 tabular-nums">
                                  {String(idx + 1).padStart(2, '0')}.
                                </span>
                                <span className="text-[15px] text-slate-800 leading-relaxed whitespace-pre-line">
                                  {point}
                                </span>
                              </li>
                            )
                          )}
                        </ul>
                      </div>
                    )}
                  </div>
                </div>
              </div>
            </section>

            {/* SECTION 2: Technical Depth: Articles, Formulas, Chronology & Mechanisms */}
            <section className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
              <button
                type="button"
                aria-expanded={Boolean(openSections.technicalDepth)}
                onClick={() => toggleSection('technicalDepth')}
                className="w-full min-h-[60px] px-5 py-4 flex items-center justify-between gap-3 text-left hover:bg-slate-50/70 transition-colors"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <span className="w-9 h-9 rounded-xl bg-blue-50 border border-blue-200 text-blue-700 flex items-center justify-center shrink-0">
                    <ShieldCheck className="w-4 h-4" aria-hidden="true" />
                  </span>
                  <span className="text-sm sm:text-base font-bold text-slate-900">
                    2. Technical Depth: Articles, Formulas, Chronology & Mechanisms
                  </span>
                </div>
                <ChevronDown
                  className={`w-5 h-5 shrink-0 transition-transform duration-200 ${
                    openSections.technicalDepth
                      ? 'rotate-180 text-blue-700'
                      : 'text-slate-400'
                  }`}
                  aria-hidden="true"
                />
              </button>

              <div
                className="sankalp-accordion"
                data-open={Boolean(openSections.technicalDepth)}
                aria-hidden={!openSections.technicalDepth}
              >
                <div className="sankalp-accordion-inner">
                  <div className="px-5 pb-5 pt-2 border-t border-slate-100 space-y-5">
                    {activeSections.staticFoundation.mechanismsAndPowers.length > 0 && (
                      <ul className="space-y-2.5">
                        {activeSections.staticFoundation.mechanismsAndPowers.map(
                          (point, idx) => (
                            <li
                              key={idx}
                              className="flex items-start gap-3 p-3.5 rounded-xl bg-white border border-slate-200"
                            >
                              <span className="font-mono text-xs font-semibold text-blue-700 mt-1 shrink-0 tabular-nums">
                                {String(idx + 1).padStart(2, '0')}.
                              </span>
                              <span className="text-[15px] text-slate-800 leading-relaxed whitespace-pre-line">
                                {point}
                              </span>
                            </li>
                          )
                        )}
                      </ul>
                    )}

                    {activeSections.staticFoundation.comparisonTable && (
                      <div className="space-y-2">
                        <h3 className="text-xs font-bold uppercase tracking-wide text-slate-700">
                          {activeSections.staticFoundation.comparisonTable.title}
                        </h3>
                        <div className="overflow-x-auto rounded-xl border border-slate-200">
                          <table className="w-full text-left border-collapse text-xs sm:text-sm">
                            <thead>
                              <tr className="bg-slate-100 border-b border-slate-200">
                                {activeSections.staticFoundation.comparisonTable.headers.map(
                                  (h, hIdx) => (
                                    <th
                                      key={hIdx}
                                      className="px-3.5 py-2.5 font-bold text-slate-900 whitespace-nowrap"
                                    >
                                      {h}
                                    </th>
                                  )
                                )}
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-100 bg-white">
                              {activeSections.staticFoundation.comparisonTable.rows.map(
                                (row, rIdx) => (
                                  <tr key={rIdx}>
                                    {row.map((cell, cIdx) => (
                                      <td
                                        key={cIdx}
                                        className={`px-3.5 py-2.5 text-slate-800 align-top ${
                                          cIdx === 0 ? 'font-semibold text-slate-900' : ''
                                        }`}
                                      >
                                        {cell}
                                      </td>
                                    ))}
                                  </tr>
                                )
                              )}
                            </tbody>
                          </table>
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              </div>
            </section>

            {/* SECTION 3: Exam Edge: Exceptions, Comparisons, 2025–26 Updates & Prelims Traps */}
            <section className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
              <button
                type="button"
                aria-expanded={Boolean(openSections.examEdge)}
                onClick={() => toggleSection('examEdge')}
                className="w-full min-h-[60px] px-5 py-4 flex items-center justify-between gap-3 text-left hover:bg-slate-50/70 transition-colors"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <span className="w-9 h-9 rounded-xl bg-amber-50 border border-amber-200 text-amber-700 flex items-center justify-center shrink-0">
                    <Target className="w-4 h-4" aria-hidden="true" />
                  </span>
                  <span className="text-sm sm:text-base font-bold text-slate-900">
                    3. Exam Edge: Exceptions, Comparisons & Prelims Traps
                  </span>
                </div>
                <ChevronDown
                  className={`w-5 h-5 shrink-0 transition-transform duration-200 ${
                    openSections.examEdge
                      ? 'rotate-180 text-amber-700'
                      : 'text-slate-400'
                  }`}
                  aria-hidden="true"
                />
              </button>

              <div
                className="sankalp-accordion"
                data-open={Boolean(openSections.examEdge)}
                aria-hidden={!openSections.examEdge}
              >
                <div className="sankalp-accordion-inner">
                  <div className="px-5 pb-5 pt-2 border-t border-slate-100 space-y-4">
                    {activeSections.prelimsEdge.highYieldFacts.length > 0 && (
                      <div className="space-y-2.5">
                        <h3 className="text-xs font-bold uppercase tracking-wide text-slate-700">
                          Key Exceptions, Comparisons & High-Yield Facts
                        </h3>
                        <ul className="space-y-2">
                          {activeSections.prelimsEdge.highYieldFacts.map((fact, idx) => (
                            <li
                              key={idx}
                              className="flex items-start gap-3 p-3.5 rounded-xl bg-slate-50 border border-slate-200"
                            >
                              <span className="font-mono text-xs font-bold text-indigo-700 mt-1 shrink-0 tabular-nums">
                                {String(idx + 1).padStart(2, '0')}.
                              </span>
                              <span className="text-[15px] text-slate-800 leading-relaxed whitespace-pre-line">
                                {fact}
                              </span>
                            </li>
                          ))}
                        </ul>
                      </div>
                    )}

                    {activeSections.dynamicCurrentLinkage.length > 0 && (
                      <div className="space-y-2.5">
                        <h3 className="text-xs font-bold uppercase tracking-wide text-blue-800">
                          2025–2026 Current Developments & Policy Linkage
                        </h3>
                        <ul className="space-y-2">
                          {activeSections.dynamicCurrentLinkage.map((point, idx) => (
                            <li
                              key={idx}
                              className="flex items-start gap-3 p-3.5 rounded-xl bg-blue-50/45 border border-blue-200/80"
                            >
                              <span className="font-mono text-xs font-semibold text-blue-800 mt-1 shrink-0 tabular-nums">
                                2026
                              </span>
                              <span className="text-[15px] text-slate-800 leading-relaxed whitespace-pre-line">
                                {point}
                              </span>
                            </li>
                          ))}
                        </ul>
                      </div>
                    )}

                    {activeSections.prelimsEdge.examinerTraps.length > 0 && (
                      <div className="p-4 sm:p-5 rounded-2xl bg-amber-50/75 border border-amber-200 space-y-3">
                        <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wide text-amber-900">
                          <AlertTriangle className="w-4 h-4 text-amber-700" aria-hidden="true" />
                          <span>Common Exam Traps</span>
                        </div>
                        <ul className="space-y-2">
                          {activeSections.prelimsEdge.examinerTraps.map((trap, idx) => (
                            <li
                              key={idx}
                              className="flex items-start gap-2.5 p-3 rounded-xl bg-white/90 border border-amber-200/80 text-sm sm:text-[15px] text-slate-800 leading-relaxed whitespace-pre-line"
                            >
                              <span className="font-mono text-xs font-bold text-amber-800 mt-1 shrink-0">
                                TRAP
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
            </section>

            {/* SECTION 4: Subjective / Analytical Framework, Quick Revision & PYQ Patterns */}
            <section className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
              <button
                type="button"
                aria-expanded={Boolean(openSections.analyticalFramework)}
                onClick={() => toggleSection('analyticalFramework')}
                className="w-full min-h-[60px] px-5 py-4 flex items-center justify-between gap-3 text-left hover:bg-slate-50/70 transition-colors"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <span className="w-9 h-9 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-700 flex items-center justify-center shrink-0">
                    <FilePenLine className="w-4 h-4" aria-hidden="true" />
                  </span>
                  <span className="text-sm sm:text-base font-bold text-slate-900">
                    4. Analytical Framework, Quick Revision & PYQ Patterns
                  </span>
                </div>
                <ChevronDown
                  className={`w-5 h-5 shrink-0 transition-transform duration-200 ${
                    openSections.analyticalFramework
                      ? 'rotate-180 text-emerald-700'
                      : 'text-slate-400'
                  }`}
                  aria-hidden="true"
                />
              </button>

              <div
                className="sankalp-accordion"
                data-open={Boolean(openSections.analyticalFramework)}
                aria-hidden={!openSections.analyticalFramework}
              >
                <div className="sankalp-accordion-inner">
                  <div className="px-5 pb-5 pt-2 border-t border-slate-100 space-y-4">
                    {(activeSections.mainsBlueprint.gsPaper ||
                      activeSections.mainsBlueprint.significance.length > 0 ||
                      activeSections.mainsBlueprint.challenges.length > 0 ||
                      activeSections.mainsBlueprint.wayForward.length > 0 ||
                      activeSections.mainsBlueprint.introAndConclusion) && (
                      <div className="p-4 sm:p-5 rounded-2xl bg-emerald-50/45 border border-emerald-200 space-y-4">
                        {activeSections.mainsBlueprint.gsPaper && (
                          <div className="text-xs font-bold text-emerald-900">
                            Paper / Stage Mapping: {activeSections.mainsBlueprint.gsPaper}
                          </div>
                        )}

                        {(activeSections.mainsBlueprint.significance.length > 0 ||
                          activeSections.mainsBlueprint.challenges.length > 0) && (
                          <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                            {activeSections.mainsBlueprint.significance.length > 0 && (
                              <div className="p-3.5 rounded-xl bg-white border border-emerald-200/80 space-y-2">
                                <div className="text-xs font-bold uppercase tracking-wide text-emerald-800">
                                  Significance & Multi-Dimensional Impact
                                </div>
                                <ul className="space-y-1.5 text-sm text-slate-800 leading-relaxed whitespace-pre-line">
                                  {activeSections.mainsBlueprint.significance.map((pt, i) => (
                                    <li key={i} className="flex items-start gap-2">
                                      <span className="text-emerald-700 font-bold">•</span>
                                      <span>{pt}</span>
                                    </li>
                                  ))}
                                </ul>
                              </div>
                            )}

                            {activeSections.mainsBlueprint.challenges.length > 0 && (
                              <div className="p-3.5 rounded-xl bg-white border border-slate-200 space-y-2">
                                <div className="text-xs font-bold uppercase tracking-wide text-slate-800">
                                  Key Challenges & Structural Gaps
                                </div>
                                <ul className="space-y-1.5 text-sm text-slate-800 leading-relaxed whitespace-pre-line">
                                  {activeSections.mainsBlueprint.challenges.map((pt, i) => (
                                    <li key={i} className="flex items-start gap-2">
                                      <span className="text-amber-700 font-bold">•</span>
                                      <span>{pt}</span>
                                    </li>
                                  ))}
                                </ul>
                              </div>
                            )}
                          </div>
                        )}

                        {activeSections.mainsBlueprint.wayForward.length > 0 && (
                          <div className="p-3.5 rounded-xl bg-white border border-indigo-200 space-y-2">
                            <div className="text-xs font-bold uppercase tracking-wide text-indigo-800">
                              Way Forward & Committee Recommendations
                            </div>
                            <ul className="space-y-1.5 text-sm text-slate-800 leading-relaxed whitespace-pre-line">
                              {activeSections.mainsBlueprint.wayForward.map((pt, i) => (
                                <li key={i} className="flex items-start gap-2">
                                  <span className="text-indigo-700 font-bold">▸</span>
                                  <span>{pt}</span>
                                </li>
                              ))}
                            </ul>
                          </div>
                        )}

                        {activeSections.mainsBlueprint.introAndConclusion && (
                          <div className="p-3.5 rounded-xl bg-indigo-50/70 border border-indigo-200 text-sm text-indigo-950 leading-relaxed whitespace-pre-line">
                            <span className="font-bold">Intro & Conclusion Hook: </span>
                            {activeSections.mainsBlueprint.introAndConclusion}
                          </div>
                        )}
                      </div>
                    )}

                    {(activeSections.mainsBlueprint.practiceQuestion ||
                      activeSections.mainsBlueprint.modelAnswerFramework.length > 0) && (
                      <div className="p-4 sm:p-5 rounded-2xl bg-slate-50 border border-slate-200 space-y-3">
                        <div className="text-xs font-bold uppercase tracking-wide text-slate-700">
                          Previous Year Question Pattern & Practice Prompt
                        </div>
                        {activeSections.mainsBlueprint.practiceQuestion && (
                          <p className="text-sm sm:text-[15px] font-semibold text-slate-900 leading-relaxed whitespace-pre-line">
                            {activeSections.mainsBlueprint.practiceQuestion}
                          </p>
                        )}
                        {activeSections.mainsBlueprint.modelAnswerFramework.length > 0 && (
                          <div className="pt-2 border-t border-slate-200 space-y-2">
                            <div className="text-xs font-bold uppercase tracking-wide text-indigo-800">
                              Model Approach Points
                            </div>
                            <ul className="space-y-1.5">
                              {activeSections.mainsBlueprint.modelAnswerFramework.map(
                                (step, idx) => (
                                  <li
                                    key={idx}
                                    className="text-sm text-slate-800 leading-relaxed whitespace-pre-line flex items-start gap-2"
                                  >
                                    <span className="font-mono text-xs font-bold text-indigo-700 mt-1 shrink-0">
                                      {idx + 1}.
                                    </span>
                                    <span>{step}</span>
                                  </li>
                                )
                              )}
                            </ul>
                          </div>
                        )}
                      </div>
                    )}

                    {activeSections.quickRevisionSummary.length > 0 && (
                      <div className="space-y-2.5">
                        <div className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-amber-800">
                          <Zap className="w-4 h-4 text-amber-600" aria-hidden="true" />
                          <span>Rapid Revision Takeaways</span>
                        </div>
                        <ul className="space-y-2">
                          {activeSections.quickRevisionSummary.map((pt, idx) => (
                            <li
                              key={idx}
                              className="flex items-start gap-2.5 p-3 rounded-xl bg-slate-50 border border-slate-200 text-sm sm:text-[15px] text-slate-800 leading-relaxed whitespace-pre-line"
                            >
                              <span className="font-mono text-xs font-bold text-amber-700 mt-1 shrink-0">
                                ⚡
                              </span>
                              <span>{pt}</span>
                            </li>
                          ))}
                        </ul>
                      </div>
                    )}

                    {activeSections.memoryMnemonics.length > 0 && (
                      <div className="space-y-2.5">
                        <div className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-amber-900">
                          <Lightbulb className="w-4 h-4 text-amber-600" aria-hidden="true" />
                          <span>Memory Hooks</span>
                        </div>
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                          {activeSections.memoryMnemonics.map((item, idx) => (
                            <div
                              key={idx}
                              className="p-4 rounded-2xl bg-amber-50/50 border border-amber-200/80 space-y-2"
                            >
                              <div className="text-xs font-semibold text-amber-900">
                                {item.title}
                              </div>
                              <div className="text-sm sm:text-base font-bold text-slate-900 font-mono bg-white border border-amber-200 rounded-xl px-3 py-2">
                                {item.trick}
                              </div>
                              <p className="text-sm text-slate-700 leading-relaxed">
                                {item.breakdown}
                              </p>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              </div>
            </section>

            {/* Verified Grounding Sources */}
            {activeDeepNote?.sources && activeDeepNote.sources.length > 0 && (
              <section className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 space-y-2">
                <div className="flex items-center gap-1.5 text-xs font-bold text-slate-800">
                  <Globe className="w-3.5 h-3.5 text-indigo-700" aria-hidden="true" />
                  <span>Verified Search Sources</span>
                </div>
                <div className="flex flex-wrap gap-2">
                  {activeDeepNote.sources.map((src, sIdx) => (
                    <a
                      key={`${src.uri}-${sIdx}`}
                      href={src.uri}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-50 border border-slate-200 hover:border-indigo-300 text-xs text-indigo-700 font-medium"
                    >
                      <span className="truncate max-w-[220px]">{src.title}</span>
                      <ExternalLink className="w-3 h-3 shrink-0" aria-hidden="true" />
                    </a>
                  ))}
                </div>
              </section>
            )}

            {/* Completion Footer */}
            <footer className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="text-xs text-slate-500">
                Marking complete updates your {examConfig.label} Syllabus Completion bar in Progress.
              </div>
              <button
                type="button"
                onClick={() => onToggleCompleteNote(activeTopic.id)}
                className={`min-h-[48px] px-5 py-2.5 rounded-xl text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors whitespace-nowrap ${
                  isDone
                    ? 'bg-emerald-700 text-white hover:bg-emerald-800'
                    : 'bg-indigo-700 text-white hover:bg-indigo-800'
                }`}
              >
                <CheckCircle2 className="w-4 h-4" aria-hidden="true" />
                <span>{isDone ? 'Chapter Completed' : 'Mark Chapter Completed'}</span>
              </button>
            </footer>
          </article>
        ) : null}
      </div>
    );
  }

  // ============================================================================
  // STRICT EXAM-SCOPED 4-PILLAR STUDY HUB (Chapters | Test Series | Videos | NCERT Books)
  // ============================================================================
  return (
    <div className="space-y-5 pb-28">
      {/* Header, 4-Pillar Sub-Switcher, Official Exam Switcher & Language Toggle */}
      <section className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <div className="flex items-center gap-1.5 text-xs font-semibold text-indigo-700">
              <ShieldCheck className="w-4 h-4" aria-hidden="true" />
              <span>
                Strict Official Syllabus · {examConfig.label} · {totalPlatformModules}+ Modules
              </span>
            </div>
            <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-slate-900 mt-1">
              Chapters, Test Series, Videos &amp; NCERT Books
            </h1>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {renderLanguageToggle()}
          </div>
        </div>

        {isHardLocked && (
          <div className="p-3.5 rounded-xl bg-amber-50 border border-amber-200 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
            <div className="flex items-start gap-2 text-xs text-amber-950">
              <Lock className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" aria-hidden="true" />
              <span>
                <strong className="font-bold">7-Day Trial Ended:</strong> Chapters &amp; Audio Revision, Test Series, and Videos require Pro.{' '}
                <strong className="text-emerald-800">NCERT Books (Classes 6–12) remain 100% free forever!</strong>
              </span>
            </div>
            <button
              type="button"
              onClick={() => onOpenUpgradeModal?.()}
              className="min-h-[36px] px-3.5 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold whitespace-nowrap shrink-0"
            >
              Upgrade to Pro
            </button>
          </div>
        )}

        {/* 4-Pillar Single-Row Horizontal Scrollable Sub-Tab Switcher */}
        <div
          role="tablist"
          aria-label="Study Hub resources"
          className="flex items-center gap-1.5 p-1.5 rounded-xl bg-slate-100 border border-slate-200 overflow-x-auto no-scrollbar sm:grid sm:grid-cols-4"
        >
          <button
            type="button"
            role="tab"
            aria-selected={hubSubTab === 'syllabus'}
            onClick={() => {
              if (isHardLocked) {
                onOpenUpgradeModal?.();
                return;
              }
              setHubSubTab('syllabus');
            }}
            className={`min-h-[40px] px-3.5 py-2 rounded-lg text-xs sm:text-sm font-bold inline-flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 transition-colors ${
              hubSubTab === 'syllabus' && !isHardLocked
                ? 'bg-indigo-700 text-white shadow-xs'
                : isHardLocked
                ? 'text-slate-500 hover:text-slate-800 bg-white/60'
                : 'text-slate-700 hover:text-slate-900'
            }`}
          >
            {isHardLocked ? (
              <Lock className="w-3.5 h-3.5 text-amber-600 shrink-0" aria-hidden="true" />
            ) : (
              <BookOpen className="w-4 h-4 shrink-0" aria-hidden="true" />
            )}
            <span>Chapters ({examTopics.length})</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={hubSubTab === 'tests'}
            onClick={() => {
              if (isHardLocked) {
                onOpenUpgradeModal?.();
                return;
              }
              setHubSubTab('tests');
            }}
            className={`min-h-[40px] px-3.5 py-2 rounded-lg text-xs sm:text-sm font-bold inline-flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 transition-colors ${
              hubSubTab === 'tests' && !isHardLocked
                ? 'bg-blue-700 text-white shadow-xs'
                : isHardLocked
                ? 'text-slate-500 hover:text-slate-800 bg-white/60'
                : 'text-slate-700 hover:text-slate-900'
            }`}
          >
            {isHardLocked ? (
              <Lock className="w-3.5 h-3.5 text-amber-600 shrink-0" aria-hidden="true" />
            ) : (
              <ClipboardCheck className="w-4 h-4 shrink-0" aria-hidden="true" />
            )}
            <span>Test Series</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={hubSubTab === 'videos'}
            onClick={() => {
              if (isHardLocked) {
                onOpenUpgradeModal?.();
                return;
              }
              setHubSubTab('videos');
            }}
            className={`min-h-[40px] px-3.5 py-2 rounded-lg text-xs sm:text-sm font-bold inline-flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 transition-colors ${
              hubSubTab === 'videos' && !isHardLocked
                ? 'bg-indigo-700 text-white shadow-xs'
                : isHardLocked
                ? 'text-slate-500 hover:text-slate-800 bg-white/60'
                : 'text-slate-700 hover:text-slate-900'
            }`}
          >
            {isHardLocked ? (
              <Lock className="w-3.5 h-3.5 text-amber-600 shrink-0" aria-hidden="true" />
            ) : (
              <Video className="w-4 h-4 shrink-0" aria-hidden="true" />
            )}
            <span>Videos (2,000+)</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={hubSubTab === 'ebooks'}
            onClick={() => setHubSubTab('ebooks')}
            className={`min-h-[40px] px-3.5 py-2 rounded-lg text-xs sm:text-sm font-bold inline-flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 transition-colors ${
              hubSubTab === 'ebooks'
                ? 'bg-emerald-700 text-white shadow-xs'
                : 'text-slate-700 hover:text-slate-900'
            }`}
          >
            <BookMarked className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>NCERT Books{isHardLocked ? ' · Free' : ''}</span>
          </button>
        </div>

        {/* 7-Exam Official Syllabus Switcher (TestSeriesTab includes its own blueprint switcher) */}
        {hubSubTab !== 'tests' && (
          <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-1">
            {Object.values(EXAM_CONFIGS).map((cfg) => {
              const active = cfg.id === selectedExam;
              return (
                <button
                  key={cfg.id}
                  type="button"
                  onClick={() => onSelectExam(cfg.id)}
                  className={`min-h-[40px] px-3.5 py-2 rounded-xl text-xs font-semibold whitespace-nowrap shrink-0 transition-colors border ${
                    active
                      ? 'bg-indigo-700 border-indigo-700 text-white'
                      : 'bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100'
                  }`}
                >
                  {cfg.label}
                </button>
              );
            })}
          </div>
        )}

        {hubSubTab === 'syllabus' && (
          <>
            {/* Search Official Chapters */}
            <div className="relative">
              <Search
                className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
                aria-hidden="true"
              />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder={`Search ${examTopics.length} ${examConfig.label} chapters & standard books...`}
                aria-label={`Search ${examConfig.label} study material chapters`}
                className="w-full min-h-[44px] pl-10 pr-4 py-2 rounded-xl border border-slate-200 bg-slate-50 text-sm text-slate-900 placeholder:text-slate-400 focus:bg-white focus:border-indigo-600 focus:outline-none"
              />
            </div>

            {/* Official Subject Tabs ONLY for Selected Exam */}
            <div
              role="tablist"
              aria-label={`${examConfig.label} official syllabus subjects`}
              className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-1"
            >
              <button
                type="button"
                role="tab"
                aria-selected={selectedSubject === 'All'}
                onClick={() => setSelectedSubject('All')}
                className={`min-h-[40px] px-3.5 py-2 rounded-xl text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                  selectedSubject === 'All'
                    ? 'bg-slate-900 text-white'
                    : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                }`}
              >
                All {examConfig.label} ({examTopics.length})
              </button>

              {officialSubjects.map((subj) => {
                const active = subj.name === selectedSubject;
                const count = examTopics.filter(
                  (t) => getOfficialSubjectForTopic(t, selectedExam) === subj.name
                ).length;
                return (
                  <button
                    key={subj.id}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => setSelectedSubject(subj.name)}
                    className={`min-h-[40px] px-3.5 py-2 rounded-xl text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                      active
                        ? 'bg-slate-900 text-white'
                        : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                    }`}
                  >
                    {subj.name} ({subj.weightagePercent}% · {count})
                  </button>
                );
              })}
            </div>
          </>
        )}
      </section>

      {hubSubTab === 'tests' ? (
        <TestSeriesTab
          selectedExam={selectedExam}
          onSelectExam={onSelectExam}
          pastResults={pastResults}
          onSaveResult={onSaveResult ?? (() => {})}
          language={language}
          onChangeLanguage={onChangeLanguage}
          accessToken={accessToken}
          isOwner={isOwner}
        />
      ) : hubSubTab === 'ebooks' ? (
        <EbooksView
          selectedExam={selectedExam}
          language={language}
          accessToken={accessToken}
          isOwner={isOwner}
        />
      ) : hubSubTab === 'videos' ? (
        <VideoLecturesView
          selectedExam={selectedExam}
          language={language}
          accessToken={accessToken}
          isOwner={isOwner}
        />
      ) : (
        <>
          {/* Custom Topic Generator Card whenever searching a topic */}
          {searchQuery.trim().length >= 3 && (
            <section className="bg-indigo-50/70 border border-indigo-200 rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="space-y-0.5">
                <div className="text-xs font-bold text-indigo-800 inline-flex items-center gap-1.5">
                  <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Custom {examConfig.label} Chapter Generator</span>
                </div>
                <div className="text-sm font-semibold text-slate-900">
                  Generate complete textbook notes for “{searchQuery.trim()}”
                </div>
              </div>
              <button
                type="button"
                onClick={() => handleCreateCustomTopic(searchQuery)}
                className="min-h-[42px] px-4 py-2 rounded-xl bg-indigo-700 hover:bg-indigo-800 text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0"
              >
                <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Generate Full Chapter</span>
              </button>
            </section>
          )}

          {/* Subject-Grouped Chapters (Paginated) */}
          {groupedBySubject.length === 0 ? (
            <div className="bg-white border border-slate-200 rounded-2xl p-8 text-center space-y-3">
              <div className="text-sm font-semibold text-slate-800">
                No built-in {examConfig.label} chapter matched “{searchQuery.trim()}”
              </div>
              <p className="text-xs text-slate-500">
                Tap Generate Full Chapter above to create a full unabridged chapter on this topic, or clear your search.
              </p>
            </div>
          ) : (
            <div className="space-y-6">
              {groupedBySubject.map(({ spec, topics }) => {
                const doneCount = topics.filter((t) =>
                  completedNoteIds.includes(t.id)
                ).length;

                return (
                  <section key={spec.id} className="space-y-3">
                    <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2 px-1">
                      <div className="space-y-0.5">
                        <div className="flex flex-wrap items-center gap-2 text-xs font-semibold text-amber-800">
                          <span>{spec.priorityBadge}</span>
                          <span aria-hidden="true">·</span>
                          <span className="text-slate-500 font-medium">{spec.books}</span>
                        </div>
                        <h2 className="text-base sm:text-lg font-bold text-slate-900">
                          {spec.name} — {spec.weightagePercent}% Weightage
                        </h2>
                      </div>
                      <div className="text-xs font-mono font-semibold text-slate-600 tabular-nums shrink-0">
                        {doneCount}/{topics.length} on page
                      </div>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                      {topics.map((topic) => {
                        const isDone = completedNoteIds.includes(topic.id);
                        const topicSubject =
                          getOfficialSubjectForTopic(topic, selectedExam) ||
                          officialSubjects[0].name;
                        const hasCachedDeep = Boolean(
                          getCached<unknown>(
                            getDeepNoteStorageKey(selectedExam, topicSubject, topic.id, language)
                          ) ||
                            getCached<unknown>(
                              getPrevDeepNoteStorageKey(topicSubject, topic.id, language)
                            ) ||
                            getCached<unknown>(
                              getLegacyDeepNoteStorageKey(selectedExam, topic.id, language)
                            )
                        );

                        return (
                          <button
                            key={topic.id}
                            type="button"
                            onClick={() => onSelectNote(topic.id)}
                            className="w-full text-left bg-white border border-slate-200 hover:border-indigo-300 rounded-2xl p-4 sm:p-5 flex items-center justify-between gap-4 transition-colors group focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600"
                          >
                            <div className="min-w-0 space-y-1">
                              <div className="flex flex-wrap items-center gap-1.5 text-xs text-slate-500 tabular-nums">
                                <span className="font-mono font-semibold text-indigo-700">
                                  {topic.chapterCode}
                                </span>
                                <span aria-hidden="true">·</span>
                                <span className="truncate max-w-[200px]">
                                  {topic.referenceBook}
                                </span>
                                {hasCachedDeep && (
                                  <>
                                    <span aria-hidden="true">·</span>
                                    <span className="text-emerald-700 font-medium">
                                      Saved
                                    </span>
                                  </>
                                )}
                              </div>
                              <h3 className="text-base font-bold text-slate-900 group-hover:text-indigo-700 transition-colors">
                                {topic.title}
                              </h3>
                            </div>

                            <div className="flex items-center gap-2 shrink-0">
                              {isDone && (
                                <CheckCircle2
                                  className="w-4 h-4 text-emerald-700"
                                  aria-label="Completed"
                                />
                              )}
                              <ChevronRight
                                className="w-5 h-5 text-slate-400 group-hover:text-indigo-700 transition-colors"
                                aria-hidden="true"
                              />
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  </section>
                );
              })}

              {totalSyllabusPages > 1 && (
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-white border border-slate-200 rounded-2xl p-4 text-xs">
                  <span className="text-slate-600 tabular-nums">
                    Showing {(syllabusPage - 1) * SYLLABUS_PAGE_SIZE + 1}–
                    {Math.min(
                      syllabusPage * SYLLABUS_PAGE_SIZE,
                      filteredTopics.length
                    )}{' '}
                    of {filteredTopics.length} chapters
                  </span>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      disabled={syllabusPage <= 1}
                      onClick={() => {
                        setSyllabusPage((p) => Math.max(1, p - 1));
                        window.scrollTo({ top: 0, behavior: 'smooth' });
                      }}
                      className="min-h-[36px] px-3 py-1.5 rounded-xl border border-slate-200 bg-slate-50 disabled:opacity-40 font-semibold text-slate-700 inline-flex items-center gap-1"
                    >
                      <ChevronLeft className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Prev</span>
                    </button>
                    <span className="font-mono font-bold text-slate-900 tabular-nums">
                      {syllabusPage} / {totalSyllabusPages}
                    </span>
                    <button
                      type="button"
                      disabled={syllabusPage >= totalSyllabusPages}
                      onClick={() => {
                        setSyllabusPage((p) => Math.min(totalSyllabusPages, p + 1));
                        window.scrollTo({ top: 0, behavior: 'smooth' });
                      }}
                      className="min-h-[36px] px-3 py-1.5 rounded-xl border border-slate-200 bg-slate-50 disabled:opacity-40 font-semibold text-slate-700 inline-flex items-center gap-1"
                    >
                      <span>Next</span>
                      <ChevronRight className="w-3.5 h-3.5" aria-hidden="true" />
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}
        </>
      )}
    </div>
  );
};
