import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  BookOpen,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  ChevronUp,
  ExternalLink,
  FilePenLine,
  Globe,
  Headphones,
  Languages,
  Lightbulb,
  Loader2,
  Pause,
  Play,
  RefreshCw,
  Search,
  ShieldCheck,
  Sparkles,
  Square,
  Target,
  Volume2,
  Zap,
} from 'lucide-react';
import { EXAM_CONFIGS } from '../data/exams';
import {
  STUDY_NOTE_TOPICS,
  buildBuiltinDeepStudyNote,
  getOfficialSubjectForTopic,
  isTopicAllowedForExam,
  normalizeDeepStudySections,
} from '../data/notes';
import {
  DeepStudyNote,
  DeepStudyNoteSections,
  ExamId,
  NoteLanguage,
  StudyNoteTopic,
} from '../types';
import { NarrationSegment, useAudioNarrator } from '../utils/audioEngine';
import {
  formatCacheTimestamp,
  getCached,
  removeCached,
  setCached,
} from '../utils/cache';
import {
  PROD_CACHE_VERSION,
  generateReliableAI,
  hasGenuineTeluguScript,
  translateSectionToTelugu,
} from '../utils/geminiService';

interface LearnTabProps {
  selectedExam: ExamId;
  onSelectExam: (exam: ExamId) => void;
  activeNoteId: string | null;
  onSelectNote: (noteId: string | null) => void;
  language: NoteLanguage;
  onChangeLanguage: (lang: NoteLanguage) => void;
  completedNoteIds: string[];
  onToggleCompleteNote: (noteId: string) => void;
  accessToken?: string | null;
}

type AccordionSectionKey =
  | 'staticFoundation'
  | 'dynamicCurrentLinkage'
  | 'prelimsEdge'
  | 'mainsBlueprint'
  | 'quickRevisionSummary';

const SPEED_OPTIONS = [1, 1.25, 1.5] as const;
const CUSTOM_TOPICS_STORAGE_KEY = `sankalp_custom_topics_${PROD_CACHE_VERSION}`;

function getDeepNoteStorageKey(exam: ExamId, topicId: string): string {
  return `sankalp_cache_learn_${PROD_CACHE_VERSION}_${exam}_${topicId}`;
}

export const LearnTab: React.FC<LearnTabProps> = ({
  selectedExam,
  onSelectExam,
  activeNoteId,
  onSelectNote,
  language,
  onChangeLanguage,
  completedNoteIds,
  onToggleCompleteNote,
  accessToken,
}) => {
  const [selectedSubject, setSelectedSubject] = useState<string>('All');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [customTopics, setCustomTopics] = useState<StudyNoteTopic[]>(() => {
    const saved = getCached<StudyNoteTopic[]>(CUSTOM_TOPICS_STORAGE_KEY);
    return Array.isArray(saved?.data) ? saved.data : [];
  });

  // Deep note state for active topic
  const [deepNotesMap, setDeepNotesMap] = useState<
    Record<string, { note: DeepStudyNote; timestamp: number; isFallback: boolean }>
  >({});
  const [isLoadingNote, setIsLoadingNote] = useState<boolean>(false);

  // Per-section chunked Telugu translation state (_te_v8)
  const [translatedSectionsMap, setTranslatedSectionsMap] = useState<
    Record<string, Partial<DeepStudyNoteSections>>
  >({});
  const [translatingSections, setTranslatingSections] = useState<
    Record<string, boolean>
  >({});
  const inFlightTranslateRef = useRef<Set<string>>(new Set());

  // Heading-only tap-to-expand accordion state (collapsed by default)
  const [openSections, setOpenSections] = useState<
    Partial<Record<AccordionSectionKey, boolean>>
  >({});

  const abortRef = useRef<AbortController | null>(null);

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
  const officialSubjects = examConfig.officialSubjects;

  useEffect(() => {
    return () => {
      abortRef.current?.abort();
    };
  }, []);

  // Strict exam-scoped topics (curated + user-requested custom chapters)
  const examTopics = useMemo(
    () =>
      [...STUDY_NOTE_TOPICS, ...customTopics].filter((t) =>
        isTopicAllowedForExam(t, selectedExam)
      ),
    [selectedExam, customTopics]
  );

  const activeTopic: StudyNoteTopic | undefined = useMemo(
    () => examTopics.find((t) => t.id === activeNoteId),
    [examTopics, activeNoteId]
  );

  // Reset subject filter & close out-of-syllabus note if exam changes
  useEffect(() => {
    setSelectedSubject('All');
    if (activeNoteId && !examTopics.some((t) => t.id === activeNoteId)) {
      onSelectNote(null);
    }
  }, [selectedExam, activeNoteId, examTopics, onSelectNote]);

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
    async (exam: ExamId, topic: StudyNoteTopic, forceRefresh = false) => {
      const officialSubjectName =
        getOfficialSubjectForTopic(topic, exam) ||
        EXAM_CONFIGS[exam].officialSubjects[0].name;
      const subjectSlug = officialSubjectName
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '_');
      const memKey = `${exam}::${topic.id}`;
      const storageKey = getDeepNoteStorageKey(exam, topic.id);
      const cloudCacheKey = `learn_${exam}_${subjectSlug}_${topic.id}_${PROD_CACHE_VERSION}`;

      if (!forceRefresh) {
        const cached = getCached<DeepStudyNote>(storageKey);
        if (cached?.data?.en) {
          setDeepNotesMap((prev) => ({
            ...prev,
            [memKey]: {
              note: cached.data,
              timestamp: cached.timestamp,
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

      setIsLoadingNote(true);

      try {
        const result = await generateReliableAI<{ note: DeepStudyNote }>({
          cacheKey: storageKey,
          cloudCacheKey,
          contentType: 'learn_note',
          endpoint: '/api/learn/notes',
          body: {
            examId: exam,
            subject: officialSubjectName,
            topicId: topic.id,
            topicTitle: topic.title,
            referenceBook: topic.referenceBook,
          },
          forceRefresh,
          accessToken,
          signal: controller.signal,
          validatePayload: (raw) => {
            if (!raw || typeof raw !== 'object') return null;
            const obj = raw as { note?: DeepStudyNote };
            const note = obj.note ?? (raw as DeepStudyNote);
            if (note && typeof note === 'object' && note.en) {
              return { note };
            }
            return null;
          },
          fallbackValue: () => ({
            note: buildBuiltinDeepStudyNote(topic, EXAM_CONFIGS[exam].label),
          }),
        });

        setCached(storageKey, result.data.note);
        setDeepNotesMap((prev) => ({
          ...prev,
          [memKey]: {
            note: result.data.note,
            timestamp: result.timestamp,
            isFallback: result.source === 'builtin',
          },
        }));
      } catch (err: unknown) {
        if (err instanceof Error && err.name === 'AbortError') return;
        const builtin = buildBuiltinDeepStudyNote(topic, EXAM_CONFIGS[exam].label);
        setDeepNotesMap((prev) => ({
          ...prev,
          [memKey]: {
            note: builtin,
            timestamp: Date.now(),
            isFallback: true,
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
    const memKey = `${selectedExam}::${activeTopic.id}`;
    removeCached(getDeepNoteStorageKey(selectedExam, activeTopic.id));
    setTranslatedSectionsMap((prev) => {
      const next = { ...prev };
      delete next[memKey];
      return next;
    });
    stopSpeech();
    void fetchDeepTopicNote(selectedExam, activeTopic, true);
  }, [activeTopic, selectedExam, stopSpeech, fetchDeepTopicNote]);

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
    void fetchDeepTopicNote(selectedExam, activeTopic, false);
  }, [activeTopic, selectedExam, fetchDeepTopicNote]);

  const activeMemKey = activeTopic ? `${selectedExam}::${activeTopic.id}` : '';
  const activeEntry = activeMemKey ? deepNotesMap[activeMemKey] : undefined;
  const activeDeepNote = activeEntry?.note;

  const enSections = useMemo(() => {
    if (!activeTopic || !activeDeepNote) return undefined;
    return normalizeDeepStudySections(
      activeDeepNote.en,
      activeTopic.title,
      activeTopic.referenceBook,
      'en'
    );
  }, [activeDeepNote, activeTopic]);

  const activeSections = useMemo(() => {
    if (!activeTopic || !activeDeepNote) return undefined;
    const base = normalizeDeepStudySections(
      activeDeepNote[language],
      activeTopic.title,
      activeTopic.referenceBook,
      language
    );
    if (language !== 'te_en') return base;
    const overrides = translatedSectionsMap[activeMemKey];
    if (!overrides) return base;
    return {
      ...base,
      ...overrides,
    };
  }, [activeDeepNote, activeTopic, language, translatedSectionsMap, activeMemKey]);

  const triggerSectionTranslation = useCallback(
    async (
      sectionKey: AccordionSectionKey | 'summary',
      payload: unknown,
      sectionLabel: string
    ) => {
      if (!activeTopic || !activeMemKey) return;
      const trackKey = `${activeMemKey}::${sectionKey}`;
      if (inFlightTranslateRef.current.has(trackKey)) return;
      inFlightTranslateRef.current.add(trackKey);
      setTranslatingSections((prev) => ({ ...prev, [trackKey]: true }));

      try {
        const translated = await translateSectionToTelugu<Record<string, unknown>>({
          cacheKey: `learn_${selectedExam}_${activeTopic.id}_${sectionKey}_${PROD_CACHE_VERSION}`,
          sectionName: sectionLabel,
          payload: payload as Record<string, unknown>,
          accessToken,
        });

        if (translated && hasGenuineTeluguScript(JSON.stringify(translated))) {
          setTranslatedSectionsMap((prev) => {
            const existing = prev[activeMemKey] || {};
            if (sectionKey === 'summary') {
              const s = (translated as { summary?: string }).summary;
              return s
                ? { ...prev, [activeMemKey]: { ...existing, summary: s } }
                : prev;
            }
            if (sectionKey === 'quickRevisionSummary') {
              const q = translated as {
                quickRevisionSummary?: string[];
                memoryMnemonics?: DeepStudyNoteSections['memoryMnemonics'];
              };
              return {
                ...prev,
                [activeMemKey]: {
                  ...existing,
                  ...(Array.isArray(q.quickRevisionSummary)
                    ? { quickRevisionSummary: q.quickRevisionSummary }
                    : {}),
                  ...(Array.isArray(q.memoryMnemonics)
                    ? { memoryMnemonics: q.memoryMnemonics }
                    : {}),
                },
              };
            }
            return {
              ...prev,
              [activeMemKey]: {
                ...existing,
                [sectionKey]: translated,
              },
            };
          });
        }
      } finally {
        inFlightTranslateRef.current.delete(trackKey);
        setTranslatingSections((prev) => ({ ...prev, [trackKey]: false }));
      }
    },
    [activeTopic, activeMemKey, selectedExam, accessToken]
  );

  // Auto-translate topic summary when switching to Telugu-English Mix
  useEffect(() => {
    if (language !== 'te_en' || !activeSections || !enSections || !activeTopic) {
      return;
    }
    if (!hasGenuineTeluguScript(activeSections.summary)) {
      void triggerSectionTranslation(
        'summary',
        { summary: enSections.summary },
        'Topic Summary'
      );
    }
  }, [language, activeSections, enSections, activeTopic, triggerSectionTranslation]);

  // Auto-translate expanded accordion sections per-section when in Telugu mode (_te_v8)
  useEffect(() => {
    if (language !== 'te_en' || !activeSections || !enSections || !activeTopic) {
      return;
    }
    const keys: AccordionSectionKey[] = [
      'staticFoundation',
      'dynamicCurrentLinkage',
      'prelimsEdge',
      'mainsBlueprint',
      'quickRevisionSummary',
    ];
    for (const key of keys) {
      if (!openSections[key]) continue;
      if (key === 'quickRevisionSummary') {
        const currentChunk = {
          quickRevisionSummary: activeSections.quickRevisionSummary,
          memoryMnemonics: activeSections.memoryMnemonics,
        };
        if (!hasGenuineTeluguScript(JSON.stringify(currentChunk))) {
          void triggerSectionTranslation(
            'quickRevisionSummary',
            {
              quickRevisionSummary: enSections.quickRevisionSummary,
              memoryMnemonics: enSections.memoryMnemonics,
            },
            'Quick Revision Summary & Memory Hooks'
          );
        }
      } else {
        const currentVal = activeSections[key];
        if (!hasGenuineTeluguScript(JSON.stringify(currentVal))) {
          void triggerSectionTranslation(key, enSections[key], key);
        }
      }
    }
  }, [
    language,
    openSections,
    activeSections,
    enSections,
    activeTopic,
    triggerSectionTranslation,
  ]);

  const activeOfficialSubject = activeTopic
    ? getOfficialSubjectForTopic(activeTopic, selectedExam)
    : undefined;
  const activeSubjectSpec = activeOfficialSubject
    ? officialSubjects.find((s) => s.name === activeOfficialSubject)
    : undefined;

  // Build natural narration segments from the 5 sections
  const narrationSegments: NarrationSegment[] = useMemo(() => {
    if (!activeTopic || !activeSections) return [];
    const segments: NarrationSegment[] = [];

    segments.push({
      label: 'Topic Overview',
      text: `${activeTopic.title}. ${activeSections.summary}`,
    });

    segments.push({
      label: '1. Complete Static Foundation',
      text: [
        'Section 1: Complete Static Foundation.',
        activeSections.staticFoundation.overview,
        ...activeSections.staticFoundation.evolutionAndArticles,
        ...activeSections.staticFoundation.mechanismsAndPowers,
      ].join(' '),
    });

    if (activeSections.dynamicCurrentLinkage.length > 0) {
      segments.push({
        label: '2. Dynamic Current Linkage (2025–2026)',
        text: [
          'Section 2: Dynamic Current Linkage for 2025 and 2026.',
          ...activeSections.dynamicCurrentLinkage,
        ].join(' '),
      });
    }

    segments.push({
      label: '3. Prelims Edge & Examiner Traps',
      text: [
        'Section 3: Prelims Edge and Common Examiner Traps.',
        ...activeSections.prelimsEdge.highYieldFacts,
        ...activeSections.prelimsEdge.examinerTraps,
      ].join(' '),
    });

    segments.push({
      label: '4. Mains Answer-Writing Blueprint',
      text: [
        'Section 4: Mains Answer-Writing Blueprint.',
        activeSections.mainsBlueprint.gsPaper,
        ...activeSections.mainsBlueprint.significance,
        ...activeSections.mainsBlueprint.challenges,
        ...activeSections.mainsBlueprint.wayForward,
        activeSections.mainsBlueprint.introAndConclusion,
      ].join(' '),
    });

    segments.push({
      label: '5. Quick Revision Flash-Summary',
      text: [
        'Section 5: Quick Revision Flash-Summary.',
        ...activeSections.quickRevisionSummary,
        ...activeSections.memoryMnemonics.map(
          (m) => `${m.title}. ${m.trick}. ${m.breakdown}`
        ),
      ].join(' '),
    });

    return segments;
  }, [activeTopic, activeSections]);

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

  const groupedBySubject = useMemo(() => {
    return officialSubjects
      .map((subj) => ({
        spec: subj,
        topics: filteredTopics.filter(
          (t) => getOfficialSubjectForTopic(t, selectedExam) === subj.name
        ),
      }))
      .filter((g) => g.topics.length > 0);
  }, [officialSubjects, filteredTopics, selectedExam]);

  const renderLanguageToggle = () => (
    <div
      role="group"
      aria-label="Notes language mode"
      className="inline-flex items-center p-1 rounded-xl bg-slate-100 border border-slate-200 shrink-0"
    >
      <button
        type="button"
        onClick={() => onChangeLanguage('en')}
        className={`min-h-[36px] px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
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
        className={`min-h-[36px] px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 inline-flex items-center gap-1.5 ${
          language === 'te_en'
            ? 'bg-indigo-700 text-white shadow-xs'
            : 'text-slate-600 hover:text-slate-900'
        }`}
      >
        <Languages className="w-3.5 h-3.5" aria-hidden="true" />
        <span>Simple Telugu-English Mix</span>
      </button>
    </div>
  );

  // ============================================================================
  // READER VIEW (5 Heading-Only Tap-to-Expand Accordions + Natural Audio)
  // ============================================================================
  if (activeTopic) {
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
      <div className="space-y-4">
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
                ) : audioStatus === 'playing' ? (
                  <Volume2 className="w-4 h-4 text-amber-300" aria-hidden="true" />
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
        </section>

        {/* Shimmer Loading Skeleton (shown smoothly while building full textbook chapter) */}
        {(isLoadingNote || !activeSections) ? (
          <div className="bg-white border border-slate-200 rounded-2xl p-6 space-y-4">
            <div className="flex items-center gap-2.5 text-sm font-semibold text-indigo-700">
              <Loader2 className="w-5 h-5 animate-spin shrink-0" aria-hidden="true" />
              <span>
                Loading unabridged {examConfig.label} chapter ({activeTopic.referenceBook})...
              </span>
            </div>
            <div className="space-y-3 animate-pulse">
              {[1, 2, 3, 4, 5].map((n) => (
                <div
                  key={n}
                  className="h-14 rounded-2xl bg-slate-100 border border-slate-200"
                />
              ))}
            </div>
          </div>
        ) : activeSections ? (
          <article
            className={`space-y-4 transition-opacity ${
              isLoadingNote ? 'opacity-60 pointer-events-none' : 'opacity-100'
            }`}
          >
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
                {activeEntry && !activeEntry.isFallback && (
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

            {/* ACCORDION 1: Complete Static Foundation (Collapsed by default, ZERO preview lines) */}
            <section className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
              <button
                type="button"
                aria-expanded={Boolean(openSections.staticFoundation)}
                onClick={() => toggleSection('staticFoundation')}
                className="w-full min-h-[60px] px-5 py-4 flex items-center justify-between gap-3 text-left hover:bg-slate-50/70 transition-colors"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <span className="w-9 h-9 rounded-xl bg-indigo-50 border border-indigo-200 text-indigo-700 flex items-center justify-center shrink-0">
                    <BookOpen className="w-4 h-4" aria-hidden="true" />
                  </span>
                  <span className="text-sm sm:text-base font-bold text-slate-900">
                    1. Complete Static Foundation
                  </span>
                </div>
                {openSections.staticFoundation ? (
                  <ChevronUp className="w-5 h-5 text-slate-500 shrink-0" aria-hidden="true" />
                ) : (
                  <ChevronDown className="w-5 h-5 text-slate-400 shrink-0" aria-hidden="true" />
                )}
              </button>

              {openSections.staticFoundation && (
                <div className="px-5 pb-5 pt-2 border-t border-slate-100 space-y-5">
                  {language === 'te_en' &&
                    translatingSections[`${activeMemKey}::staticFoundation`] && (
                      <div className="flex items-center gap-2 px-3 py-2 rounded-xl bg-indigo-50 border border-indigo-200 text-xs font-semibold text-indigo-800">
                        <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" aria-hidden="true" />
                        <span>తెలుగు అకాడమీ ప్రామాణిక అనువాదం లోడ్ అవుతోంది...</span>
                      </div>
                    )}
                  <p className="text-[15px] text-slate-800 leading-relaxed whitespace-pre-line bg-slate-50 border border-slate-200 rounded-xl p-4">
                    {activeSections.staticFoundation.overview}
                  </p>

                  {activeSections.staticFoundation.evolutionAndArticles.length > 0 && (
                    <div className="space-y-2.5">
                      <h3 className="text-xs font-bold uppercase tracking-wide text-indigo-800">
                        Evolution, Articles, Schedules & Core Provisions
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

                  {activeSections.staticFoundation.mechanismsAndPowers.length > 0 && (
                    <div className="space-y-2.5">
                      <h3 className="text-xs font-bold uppercase tracking-wide text-slate-700">
                        Institutional Structure, Powers, Exceptions & Formulas
                      </h3>
                      <ul className="space-y-2.5">
                        {activeSections.staticFoundation.mechanismsAndPowers.map(
                          (point, idx) => (
                            <li
                              key={idx}
                              className="flex items-start gap-3 p-3.5 rounded-xl bg-white border border-slate-200"
                            >
                              <span className="font-mono text-xs font-semibold text-slate-600 mt-1 shrink-0 tabular-nums">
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
              )}
            </section>

            {/* ACCORDION 2: Dynamic Current Linkage (2025-2026) */}
            <section className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
              <button
                type="button"
                aria-expanded={Boolean(openSections.dynamicCurrentLinkage)}
                onClick={() => toggleSection('dynamicCurrentLinkage')}
                className="w-full min-h-[60px] px-5 py-4 flex items-center justify-between gap-3 text-left hover:bg-slate-50/70 transition-colors"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <span className="w-9 h-9 rounded-xl bg-blue-50 border border-blue-200 text-blue-700 flex items-center justify-center shrink-0">
                    <Globe className="w-4 h-4" aria-hidden="true" />
                  </span>
                  <span className="text-sm sm:text-base font-bold text-slate-900">
                    2. 🔄 Dynamic Current Linkage (2025–2026)
                  </span>
                </div>
                {openSections.dynamicCurrentLinkage ? (
                  <ChevronUp className="w-5 h-5 text-slate-500 shrink-0" aria-hidden="true" />
                ) : (
                  <ChevronDown className="w-5 h-5 text-slate-400 shrink-0" aria-hidden="true" />
                )}
              </button>

              {openSections.dynamicCurrentLinkage && (
                <div className="px-5 pb-5 pt-2 border-t border-slate-100 space-y-2.5">
                  {language === 'te_en' &&
                    translatingSections[`${activeMemKey}::dynamicCurrentLinkage`] && (
                      <div className="flex items-center gap-2 px-3 py-2 rounded-xl bg-indigo-50 border border-indigo-200 text-xs font-semibold text-indigo-800">
                        <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" aria-hidden="true" />
                        <span>తెలుగు అనువాదం లోడ్ అవుతోంది...</span>
                      </div>
                    )}
                  <ul className="space-y-2.5">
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
            </section>

            {/* ACCORDION 3: Prelims Edge & Examiner Traps (Amber Accent Card inside) */}
            <section className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
              <button
                type="button"
                aria-expanded={Boolean(openSections.prelimsEdge)}
                onClick={() => toggleSection('prelimsEdge')}
                className="w-full min-h-[60px] px-5 py-4 flex items-center justify-between gap-3 text-left hover:bg-slate-50/70 transition-colors"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <span className="w-9 h-9 rounded-xl bg-amber-50 border border-amber-200 text-amber-700 flex items-center justify-center shrink-0">
                    <Target className="w-4 h-4" aria-hidden="true" />
                  </span>
                  <span className="text-sm sm:text-base font-bold text-slate-900">
                    3. 🎯 Prelims Edge & Examiner Traps
                  </span>
                </div>
                {openSections.prelimsEdge ? (
                  <ChevronUp className="w-5 h-5 text-slate-500 shrink-0" aria-hidden="true" />
                ) : (
                  <ChevronDown className="w-5 h-5 text-slate-400 shrink-0" aria-hidden="true" />
                )}
              </button>

              {openSections.prelimsEdge && (
                <div className="px-5 pb-5 pt-2 border-t border-slate-100 space-y-4">
                  {language === 'te_en' &&
                    translatingSections[`${activeMemKey}::prelimsEdge`] && (
                      <div className="flex items-center gap-2 px-3 py-2 rounded-xl bg-indigo-50 border border-indigo-200 text-xs font-semibold text-indigo-800">
                        <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" aria-hidden="true" />
                        <span>తెలుగు అనువాదం లోడ్ అవుతోంది...</span>
                      </div>
                    )}
                  {activeSections.prelimsEdge.highYieldFacts.length > 0 && (
                    <div className="space-y-2.5">
                      <h3 className="text-xs font-bold uppercase tracking-wide text-slate-700">
                        High-Yield Prelims Facts & Numbers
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

                  {/* Distinct Amber Accent Card for Common Prelims Traps */}
                  {activeSections.prelimsEdge.examinerTraps.length > 0 && (
                    <div className="p-4 sm:p-5 rounded-2xl bg-amber-50/75 border border-amber-200 space-y-3">
                      <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wide text-amber-900">
                        <AlertTriangle className="w-4 h-4 text-amber-700" aria-hidden="true" />
                        <span>Common Prelims Traps</span>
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
              )}
            </section>

            {/* ACCORDION 4: Mains Answer-Writing Blueprint (Emerald/Indigo Accent Card inside) */}
            <section className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
              <button
                type="button"
                aria-expanded={Boolean(openSections.mainsBlueprint)}
                onClick={() => toggleSection('mainsBlueprint')}
                className="w-full min-h-[60px] px-5 py-4 flex items-center justify-between gap-3 text-left hover:bg-slate-50/70 transition-colors"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <span className="w-9 h-9 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-700 flex items-center justify-center shrink-0">
                    <FilePenLine className="w-4 h-4" aria-hidden="true" />
                  </span>
                  <span className="text-sm sm:text-base font-bold text-slate-900">
                    4. ✍️ Mains Answer-Writing Blueprint
                  </span>
                </div>
                {openSections.mainsBlueprint ? (
                  <ChevronUp className="w-5 h-5 text-slate-500 shrink-0" aria-hidden="true" />
                ) : (
                  <ChevronDown className="w-5 h-5 text-slate-400 shrink-0" aria-hidden="true" />
                )}
              </button>

              {openSections.mainsBlueprint && (
                <div className="px-5 pb-5 pt-2 border-t border-slate-100 space-y-4">
                  {language === 'te_en' &&
                    translatingSections[`${activeMemKey}::mainsBlueprint`] && (
                      <div className="flex items-center gap-2 px-3 py-2 rounded-xl bg-indigo-50 border border-indigo-200 text-xs font-semibold text-indigo-800">
                        <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" aria-hidden="true" />
                        <span>తెలుగు అనువాదం లోడ్ అవుతోంది...</span>
                      </div>
                    )}
                  {/* Emerald / Indigo Accent Card */}
                  {(activeSections.mainsBlueprint.gsPaper ||
                    activeSections.mainsBlueprint.significance.length > 0 ||
                    activeSections.mainsBlueprint.challenges.length > 0 ||
                    activeSections.mainsBlueprint.wayForward.length > 0 ||
                    activeSections.mainsBlueprint.introAndConclusion) && (
                    <div className="p-4 sm:p-5 rounded-2xl bg-emerald-50/45 border border-emerald-200 space-y-4">
                      {activeSections.mainsBlueprint.gsPaper && (
                        <div className="text-xs font-bold text-emerald-900">
                          GS Paper Mapping: {activeSections.mainsBlueprint.gsPaper}
                        </div>
                      )}

                      {(activeSections.mainsBlueprint.significance.length > 0 ||
                        activeSections.mainsBlueprint.challenges.length > 0) && (
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                          {activeSections.mainsBlueprint.significance.length > 0 && (
                            <div className="p-3.5 rounded-xl bg-white border border-emerald-200/80 space-y-2">
                              <div className="text-xs font-bold uppercase tracking-wide text-emerald-800">
                                Significance & Benefits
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
                                Key Challenges & Criticism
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

                  {/* Mains Practice Question & Model Answer Framework */}
                  {(activeSections.mainsBlueprint.practiceQuestion ||
                    activeSections.mainsBlueprint.modelAnswerFramework.length > 0) && (
                    <div className="p-4 sm:p-5 rounded-2xl bg-slate-50 border border-slate-200 space-y-3">
                      <div className="text-xs font-bold uppercase tracking-wide text-slate-700">
                        Mains Practice Question
                      </div>
                      {activeSections.mainsBlueprint.practiceQuestion && (
                        <p className="text-sm sm:text-[15px] font-semibold text-slate-900 leading-relaxed whitespace-pre-line">
                          {activeSections.mainsBlueprint.practiceQuestion}
                        </p>
                      )}
                      {activeSections.mainsBlueprint.modelAnswerFramework.length > 0 && (
                        <div className="pt-2 border-t border-slate-200 space-y-2">
                          <div className="text-xs font-bold uppercase tracking-wide text-indigo-800">
                            Model Answer Framework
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
                </div>
              )}
            </section>

            {/* ACCORDION 5: Quick Revision Flash-Summary */}
            <section className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
              <button
                type="button"
                aria-expanded={Boolean(openSections.quickRevisionSummary)}
                onClick={() => toggleSection('quickRevisionSummary')}
                className="w-full min-h-[60px] px-5 py-4 flex items-center justify-between gap-3 text-left hover:bg-slate-50/70 transition-colors"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <span className="w-9 h-9 rounded-xl bg-amber-50 border border-amber-200 text-amber-700 flex items-center justify-center shrink-0">
                    <Zap className="w-4 h-4" aria-hidden="true" />
                  </span>
                  <span className="text-sm sm:text-base font-bold text-slate-900">
                    5. ⚡ Quick Revision Flash-Summary
                  </span>
                </div>
                {openSections.quickRevisionSummary ? (
                  <ChevronUp className="w-5 h-5 text-slate-500 shrink-0" aria-hidden="true" />
                ) : (
                  <ChevronDown className="w-5 h-5 text-slate-400 shrink-0" aria-hidden="true" />
                )}
              </button>

              {openSections.quickRevisionSummary && (
                <div className="px-5 pb-5 pt-2 border-t border-slate-100 space-y-4">
                  {language === 'te_en' &&
                    translatingSections[`${activeMemKey}::quickRevisionSummary`] && (
                      <div className="flex items-center gap-2 px-3 py-2 rounded-xl bg-indigo-50 border border-indigo-200 text-xs font-semibold text-indigo-800">
                        <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" aria-hidden="true" />
                        <span>తెలుగు అనువాదం లోడ్ అవుతోంది...</span>
                      </div>
                    )}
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
              )}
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
  // STRICT EXAM-SCOPED STUDY MATERIAL HUB (Zero Out-of-Syllabus Topics)
  // ============================================================================
  return (
    <div className="space-y-5">
      {/* Header, Official Exam Switcher & Language Toggle */}
      <section className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <div className="flex items-center gap-1.5 text-xs font-semibold text-indigo-700">
              <ShieldCheck className="w-4 h-4" aria-hidden="true" />
              <span>Strict Official Notification Syllabus · {examConfig.label}</span>
            </div>
            <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-slate-900 mt-1">
              Study Hub & Audio Chapters
            </h1>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {renderLanguageToggle()}
          </div>
        </div>

        {/* 6-Exam Official Syllabus Switcher */}
        <div className="flex items-center gap-2 overflow-x-auto pb-1">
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
            placeholder={`Search official ${examConfig.label} chapters & books...`}
            aria-label={`Search ${examConfig.label} study material chapters`}
            className="w-full min-h-[44px] pl-10 pr-4 py-2 rounded-xl border border-slate-200 bg-slate-50 text-sm text-slate-900 placeholder:text-slate-400 focus:bg-white focus:border-indigo-600 focus:outline-none"
          />
        </div>

        {/* Official Subject Tabs ONLY for Selected Exam */}
        <div
          role="tablist"
          aria-label={`${examConfig.label} official syllabus subjects`}
          className="flex items-center gap-2 overflow-x-auto pb-1"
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
            All {examConfig.label} Subjects ({examTopics.length})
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
      </section>

      {/* Custom Topic Generator Card whenever searching a topic not yet listed */}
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

      {/* Subject-Grouped Chapters */}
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
                    {doneCount}/{topics.length} completed
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                  {topics.map((topic) => {
                    const isDone = completedNoteIds.includes(topic.id);
                    const hasCachedDeep = Boolean(
                      getCached<DeepStudyNote>(
                        getDeepNoteStorageKey(selectedExam, topic.id)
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
        </div>
      )}
    </div>
  );
};
