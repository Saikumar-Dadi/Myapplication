import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  Headphones,
  Loader2,
  Pause,
  Play,
  Plus,
  Search,
  Sparkles,
  Square,
  Upload,
  Video,
} from 'lucide-react';
import { EXAM_CONFIGS } from '../data/exams';
import {
  extractYouTubeVideoId,
  getAllVideoLecturesCatalog,
} from '../data/videoLecturesCatalog';
import {
  getSupabaseClient,
  loadCustomResourceList,
  saveCustomResourceList,
} from '../lib/supabase';
import { ExamId, NoteLanguage, VideoLectureItem } from '../types';
import { NarrationSegment, useAudioNarrator } from '../utils/audioEngine';
import {
  PROD_CACHE_VERSION,
  TELUGU_CACHE_VERSION,
  generateReliableAI,
} from '../utils/geminiService';
import { AudioNoticeBanner } from './AudioNoticeBanner';
import { AudioWaveform } from './AudioWaveform';

interface GeneratedVideoNotes {
  overview: string;
  keyTakeaways: string[];
  prelimsTraps: string[];
  mainsLinkage: string;
}

interface VideoLecturesViewProps {
  selectedExam: ExamId;
  language: NoteLanguage;
  accessToken?: string | null;
  isOwner?: boolean;
}

const PAGE_SIZE = 24;

function buildFallbackVideoNotes(
  video: VideoLectureItem,
  examLabel: string,
  lang: NoteLanguage
): GeneratedVideoNotes {
  if (lang === 'te_en') {
    return {
      overview: `${video.title} (${video.channelName}) — ${examLabel} పరీక్షకు ${video.subject} విభాగంలో అత్యంత కీలకమైన లెక్చర్ సారాంశం.`,
      keyTakeaways: [
        `${video.topicTag} ప్రధాన భావనలు, ప్రామాణిక నిర్వచనాలు మరియు రాజ్యాంగ/చట్టబద్ధ నిబంధనలు.`,
        `గత ప్రశ్నాపత్రాల (PYQs) సరళి మరియు 2025–2026 తాజా విధానపరమైన అప్‌డేట్లు.`,
        `${examLabel} ప్రిలిమ్స్ & మెయిన్స్ కోసం ముఖ్యమైన పోలిక పట్టికలు మరియు ఉదాహరణలు.`,
      ],
      prelimsTraps: [
        `${video.topicTag} అంశంలో "Only / Always" వంటి కఠినమైన పదాలపై ప్రిలిమ్స్ స్టేట్‌మెంట్లలో జాగ్రత్త వహించండి.`,
      ],
      mainsLinkage: `${video.subject} మెయిన్స్ సమాధానాలలో ${video.topicTag} ప్రాముఖ్యత, సవాళ్లు మరియు సంస్కరణలను ఉదాహరణలతో జోడించండి.`,
    };
  }
  if (lang === 'hi') {
    return {
      overview: `${video.title} (${video.channelName}) — ${examLabel} परीक्षा के ${video.subject} विषय के लिए उच्च-उपयोगी व्याख्यान सार।`,
      keyTakeaways: [
        `${video.topicTag} की मूल अवधारणाएँ, प्रमुख अनुच्छेद/प्रावधान और मानक पाठ्यपुस्तक तथ्य।`,
        `पिछले वर्षों के प्रश्नों (PYQs) की प्रवृत्ति और 2025–2026 के समसामयिक संदर्भ।`,
        `${examLabel} प्रारंभिक एवं मुख्य परीक्षा के लिए त्वरित पुनरीक्षण बिंदु।`,
      ],
      prelimsTraps: [
        `${video.topicTag} से जुड़े कथनों में "केवल" या "सभी" जैसे चरम शब्दों की सावधानीपूर्वक जाँच करें।`,
      ],
      mainsLinkage: `${video.subject} मुख्य परीक्षा के उत्तरों में ${video.topicTag} के संस्थागत महत्व, चुनौतियों और सुधारों को शामिल करें।`,
    };
  }
  return {
    overview: `${video.title} (${video.channelName}) — Structured ${examLabel} lecture digest covering high-yield concepts in ${video.subject}.`,
    keyTakeaways: [
      `Foundational conceptual architecture of ${video.topicTag} aligned with ${examLabel} standard textbooks.`,
      `High-frequency Prelims triggers, institutional roles, and numerical/chronological benchmarks.`,
      `2025–2026 current affairs linkage and integrated Prelims + Mains revision hooks.`,
    ],
    prelimsTraps: [
      `Watch carefully for swapped statutory vs constitutional powers and absolute qualifiers ("Only", "Never") in ${video.topicTag}.`,
    ],
    mainsLinkage: `Integrate ${video.topicTag} case studies, constitutional articles, and balanced committee recommendations into ${video.subject} Mains answers.`,
  };
}

export const VideoLecturesView: React.FC<VideoLecturesViewProps> = ({
  selectedExam,
  language,
  accessToken,
  isOwner = false,
}) => {
  const [customVideos, setCustomVideos] = useState<VideoLectureItem[]>([]);
  const [selectedSubject, setSelectedSubject] = useState<string>('All');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [page, setPage] = useState<number>(1);
  const [expandedEmbedId, setExpandedEmbedId] = useState<string | null>(null);
  const [activeVideo, setActiveVideo] = useState<VideoLectureItem | null>(null);

  const [notesByKey, setNotesByKey] = useState<Record<string, GeneratedVideoNotes>>({});
  const [isGeneratingNotes, setIsGeneratingNotes] = useState<boolean>(false);

  // Owner add form
  const [showAddForm, setShowAddForm] = useState<boolean>(false);
  const [newTitle, setNewTitle] = useState<string>('');
  const [newChannel, setNewChannel] = useState<string>('Sankalp Faculty');
  const [newSubject, setNewSubject] = useState<string>('');
  const [newUrl, setNewUrl] = useState<string>('');
  const [addSuccess, setAddSuccess] = useState<string | null>(null);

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

  useEffect(() => {
    let mounted = true;
    void getSupabaseClient().then(async (client) => {
      const list = await loadCustomResourceList<VideoLectureItem>(
        client,
        'videos_custom_v16'
      );
      if (mounted && Array.isArray(list)) {
        setCustomVideos(list);
      }
    });
    return () => {
      mounted = false;
    };
  }, []);

  useEffect(() => {
    setSelectedSubject('All');
    setPage(1);
    setExpandedEmbedId(null);
    setActiveVideo(null);
    stopSpeech();
  }, [selectedExam, stopSpeech]);

  useEffect(() => {
    setPage(1);
    setExpandedEmbedId(null);
  }, [selectedSubject, searchQuery]);

  useEffect(() => {
    stopSpeech();
  }, [language, activeVideo, stopSpeech]);

  const examConfig = EXAM_CONFIGS[selectedExam];
  const allCatalog = useMemo(() => getAllVideoLecturesCatalog(), []);

  const examVideos = useMemo(
    () =>
      [...customVideos, ...allCatalog]
        .filter((v) => v.examId === selectedExam)
        .sort((a, b) => Number(Boolean(b.youtubeId)) - Number(Boolean(a.youtubeId))),
    [customVideos, allCatalog, selectedExam]
  );

  const filteredVideos = useMemo(() => {
    return examVideos.filter((v) => {
      if (selectedSubject !== 'All' && v.subject !== selectedSubject) {
        return false;
      }
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const hit =
          v.title.toLowerCase().includes(q) ||
          v.subject.toLowerCase().includes(q) ||
          v.topicTag.toLowerCase().includes(q) ||
          v.channelName.toLowerCase().includes(q);
        if (!hit) return false;
      }
      return true;
    });
  }, [examVideos, selectedSubject, searchQuery]);

  const totalPages = Math.max(1, Math.ceil(filteredVideos.length / PAGE_SIZE));
  const pagedVideos = useMemo(
    () => filteredVideos.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE),
    [filteredVideos, page]
  );

  const handleGenerateVideoNotes = async (
    video: VideoLectureItem,
    forceRefresh = false
  ) => {
    const noteKey = `${video.id}::${language}`;
    const langCacheVer = language === 'te_en' ? TELUGU_CACHE_VERSION : PROD_CACHE_VERSION;
    setIsGeneratingNotes(true);
    try {
      const res = await generateReliableAI<GeneratedVideoNotes>({
        cacheKey: `vidnotes_${video.id}_${language}_${langCacheVer}`,
        cloudCacheKey: `vidnotes_${video.id}_${language}_${langCacheVer}`,
        contentType: 'learn_note',
        endpoint: '/api/videos/notes',
        body: {
          examId: selectedExam,
          subject: video.subject,
          videoTitle: video.title,
          topicTag: video.topicTag,
          language,
        },
        forceRefresh,
        accessToken,
        validatePayload: (raw) => {
          if (!raw || typeof raw !== 'object') return null;
          const obj = raw as { notes?: GeneratedVideoNotes } & Partial<GeneratedVideoNotes>;
          const candidate = obj.notes ?? obj;
          if (
            candidate &&
            typeof candidate.overview === 'string' &&
            Array.isArray(candidate.keyTakeaways) &&
            candidate.keyTakeaways.length > 0
          ) {
            return {
              overview: candidate.overview,
              keyTakeaways: candidate.keyTakeaways,
              prelimsTraps: Array.isArray(candidate.prelimsTraps)
                ? candidate.prelimsTraps
                : [],
              mainsLinkage: String(candidate.mainsLinkage || ''),
            };
          }
          return null;
        },
        fallbackValue: () =>
          buildFallbackVideoNotes(video, examConfig.label, language),
      });

      setNotesByKey((prev) => ({
        ...prev,
        [noteKey]: res.data,
      }));
    } finally {
      setIsGeneratingNotes(false);
    }
  };

  const activeNotes = activeVideo
    ? notesByKey[`${activeVideo.id}::${language}`]
    : undefined;

  const speechSegments: NarrationSegment[] = useMemo(() => {
    if (!activeVideo || !activeNotes) return [];
    const includeTitle =
      language !== 'te_en' || /[\u0C00-\u0C7F]/.test(activeVideo.title);
    return [
      {
        label: 'Overview',
        text: includeTitle
          ? `${activeVideo.title}. ${activeNotes.overview}`
          : activeNotes.overview,
      },
      {
        label: 'Key Lecture Takeaways',
        text: activeNotes.keyTakeaways.join(' '),
      },
      {
        label: 'Prelims Traps & Mains Linkage',
        text: [...activeNotes.prelimsTraps, activeNotes.mainsLinkage]
          .filter(Boolean)
          .join(' '),
      },
    ];
  }, [activeVideo, activeNotes, language]);

  const handleOwnerAddVideo = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTitle.trim() || !newUrl.trim()) return;
    const ytId = extractYouTubeVideoId(newUrl);
    const subj =
      newSubject.trim() || examConfig.officialSubjects[0]?.name || 'General Studies';
    const item: VideoLectureItem = {
      id: `vid-custom-${Date.now()}`,
      title: newTitle.trim(),
      channelName: newChannel.trim() || 'Sankalp Faculty',
      examId: selectedExam,
      subject: subj,
      topicTag: newTitle.trim().slice(0, 32),
      durationLabel: '35m',
      youtubeUrl: newUrl.trim(),
      youtubeId: ytId,
      languageTag:
        language === 'te_en' ? 'TE' : language === 'hi' ? 'HI' : 'EN',
      uploadedByOwner: true,
    };
    const nextList = [item, ...customVideos];
    setCustomVideos(nextList);
    const client = await getSupabaseClient();
    await saveCustomResourceList(client, 'videos_custom_v16', nextList);
    setNewTitle('');
    setNewUrl('');
    setShowAddForm(false);
    setAddSuccess(`Added "${item.title}" to ${examConfig.label} Video Hub.`);
  };

  // PLAYER & AI NOTES VIEW
  if (activeVideo) {
    return (
      <div className="space-y-4 pb-28">
        <div className="flex flex-wrap items-center justify-between gap-2.5">
          <button
            type="button"
            onClick={() => {
              stopSpeech();
              setActiveVideo(null);
            }}
            className="min-h-[42px] px-3.5 py-2 rounded-xl bg-white border border-slate-200 text-xs sm:text-sm font-semibold text-slate-700 hover:text-slate-900 inline-flex items-center gap-2"
          >
            <ArrowLeft className="w-4 h-4" aria-hidden="true" />
            <span>Back to {examConfig.label} Videos</span>
          </button>

          <a
            href={
              activeVideo.youtubeId
                ? `https://www.youtube.com/watch?v=${activeVideo.youtubeId}`
                : `https://www.youtube.com/results?search_query=${encodeURIComponent(
                    `${examConfig.label} ${activeVideo.subject} ${activeVideo.topicTag} lecture`
                  )}`
            }
            target="_blank"
            rel="noopener noreferrer"
            className="min-h-[42px] px-3.5 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs sm:text-sm font-semibold text-blue-700 inline-flex items-center gap-1.5"
          >
            <span>
              {activeVideo.youtubeId
                ? 'Watch on YouTube'
                : 'Search Best Lecture on YouTube'}
            </span>
            <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
          </a>
        </div>

        <section className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-6 space-y-4">
          <div className="space-y-1">
            <div className="text-xs font-semibold text-indigo-700">
              {examConfig.label} · {activeVideo.subject} · {activeVideo.channelName}
            </div>
            <h2 className="text-lg sm:text-xl font-bold text-slate-900">
              {activeVideo.title}
            </h2>
          </div>

          {activeVideo.youtubeId ? (
            <div className="aspect-video w-full rounded-xl overflow-hidden bg-slate-950 border border-slate-200">
              <iframe
                title={activeVideo.title}
                src={`https://www.youtube-nocookie.com/embed/${activeVideo.youtubeId}?rel=0`}
                className="w-full h-full"
                allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                allowFullScreen
              />
            </div>
          ) : (
            <div className="w-full rounded-xl bg-slate-50 border border-slate-200 p-6 sm:p-8 flex flex-col items-center justify-center text-center gap-3">
              <div className="w-12 h-12 rounded-2xl bg-indigo-50 border border-indigo-200 flex items-center justify-center text-indigo-700">
                <Video className="w-6 h-6" aria-hidden="true" />
              </div>
              <div className="space-y-1 max-w-lg">
                <h3 className="text-sm sm:text-base font-bold text-slate-900">
                  {activeVideo.topicTag}
                </h3>
                <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
                  Open live YouTube search for verified lectures on this topic, or generate instant structured AI lecture notes below.
                </p>
              </div>
              <a
                href={`https://www.youtube.com/results?search_query=${encodeURIComponent(
                  `${examConfig.label} ${activeVideo.subject} ${activeVideo.topicTag} lecture`
                )}`}
                target="_blank"
                rel="noopener noreferrer"
                className="min-h-[42px] px-4 py-2 rounded-xl bg-slate-900 hover:bg-indigo-700 text-white text-xs sm:text-sm font-semibold inline-flex items-center gap-2 transition-colors"
              >
                <Search className="w-4 h-4" aria-hidden="true" />
                <span>Search Best Lecture on YouTube</span>
                <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
              </a>
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-100">
            <button
              type="button"
              disabled={isGeneratingNotes}
              onClick={() => void handleGenerateVideoNotes(activeVideo, Boolean(activeNotes))}
              className="min-h-[44px] px-4 py-2 rounded-xl bg-indigo-700 hover:bg-indigo-800 disabled:opacity-60 text-white text-xs sm:text-sm font-semibold inline-flex items-center gap-2"
            >
              {isGeneratingNotes ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                  <span>Generating Lecture Notes...</span>
                </>
              ) : (
                <>
                  <Sparkles className="w-4 h-4" aria-hidden="true" />
                  <span>
                    {activeNotes
                      ? `Regenerate AI Notes (${language === 'te_en' ? 'తెలుగు' : language === 'hi' ? 'हिंदी' : 'EN'})`
                      : `Generate AI Lecture Notes (${language === 'te_en' ? 'తెలుగు' : language === 'hi' ? 'हिंदी' : 'EN'})`}
                  </span>
                </>
              )}
            </button>

            {activeNotes && speechSupported && (
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => togglePlayPause(speechSegments)}
                  className="min-h-[40px] px-3.5 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold inline-flex items-center gap-1.5"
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
                      ? 'Pause Notes Audio'
                      : audioStatus === 'paused'
                      ? 'Resume Notes Audio'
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
                    aria-label="Stop lecture notes audio"
                    className="min-h-[40px] px-3 py-2 rounded-xl bg-slate-100 text-slate-700 text-xs font-semibold inline-flex items-center gap-1"
                  >
                    <Square className="w-3 h-3 fill-current" aria-hidden="true" />
                    <span>Stop</span>
                  </button>
                )}
              </div>
            )}
          </div>

          <AudioNoticeBanner
            notice={audioNotice}
            onRetry={() => regenerateAudio(speechSegments)}
            onDismiss={clearAudioNotice}
          />

          {activeNotes && (
            <div className="space-y-4 pt-2">
              <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 text-sm text-slate-800 leading-relaxed">
                {activeNotes.overview}
              </div>

              <div className="space-y-2">
                <h3 className="text-xs font-bold uppercase tracking-wide text-indigo-800">
                  Key Lecture Takeaways
                </h3>
                <ul className="space-y-2">
                  {activeNotes.keyTakeaways.map((pt, idx) => (
                    <li
                      key={idx}
                      className="flex items-start gap-2.5 p-3 rounded-xl bg-white border border-slate-200 text-sm text-slate-800"
                    >
                      <span className="font-mono text-xs font-bold text-indigo-700 mt-0.5 shrink-0">
                        {String(idx + 1).padStart(2, '0')}.
                      </span>
                      <span>{pt}</span>
                    </li>
                  ))}
                </ul>
              </div>

              {activeNotes.prelimsTraps.length > 0 && (
                <div className="p-4 rounded-xl bg-amber-50/75 border border-amber-200 space-y-1.5">
                  <div className="text-xs font-bold uppercase tracking-wide text-amber-900">
                    Prelims Edge & Traps
                  </div>
                  <ul className="space-y-1 text-xs sm:text-sm text-amber-950">
                    {activeNotes.prelimsTraps.map((t, i) => (
                      <li key={i}>• {t}</li>
                    ))}
                  </ul>
                </div>
              )}

              {activeNotes.mainsLinkage && (
                <div className="p-4 rounded-xl bg-emerald-50/60 border border-emerald-200 text-xs sm:text-sm text-emerald-950 leading-relaxed">
                  <span className="font-bold">Mains Linkage: </span>
                  {activeNotes.mainsLinkage}
                </div>
              )}
            </div>
          )}
        </section>
      </div>
    );
  }

  return (
    <div className="space-y-4 pb-28">
      <section className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-bold text-slate-900">
              {language === 'te_en'
                ? `${examConfig.label} వీడియో లెక్చర్స్ హబ్`
                : language === 'hi'
                ? `${examConfig.label} वीडियो व्याख्यान हब`
                : `${examConfig.label} Video Lectures Hub`}{' '}
              ({allCatalog.length + customVideos.length}+)
            </h2>
            <p className="text-xs text-slate-600 mt-0.5">
              Structured by Exam → Subject → Topic · {examVideos.length} lectures in {examConfig.label} with AI Lecture Notes.
            </p>
          </div>

          {isOwner && (
            <button
              type="button"
              onClick={() => setShowAddForm((v) => !v)}
              className="min-h-[38px] px-3.5 py-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
            >
              <Upload className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Add YouTube Lecture</span>
            </button>
          )}
        </div>

        {addSuccess && (
          <div className="flex items-center justify-between gap-2 px-3.5 py-2.5 rounded-xl bg-emerald-50 border border-emerald-200 text-xs font-semibold text-emerald-900">
            <span className="inline-flex items-center gap-1.5">
              <CheckCircle2 className="w-4 h-4 text-emerald-600" aria-hidden="true" />
              {addSuccess}
            </span>
            <button
              type="button"
              onClick={() => setAddSuccess(null)}
              className="text-emerald-800 hover:underline"
            >
              Dismiss
            </button>
          </div>
        )}

        {isOwner && showAddForm && (
          <form
            onSubmit={(e) => void handleOwnerAddVideo(e)}
            className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-3"
          >
            <div className="text-xs font-bold text-slate-900 flex items-center gap-1.5">
              <Plus className="w-3.5 h-3.5 text-indigo-700" aria-hidden="true" />
              <span>Owner Upload · Add Embedded YouTube Lecture</span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <input
                type="text"
                required
                value={newTitle}
                onChange={(e) => setNewTitle(e.target.value)}
                placeholder="Lecture Title"
                className="min-h-[42px] px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs sm:text-sm"
              />
              <input
                type="url"
                required
                value={newUrl}
                onChange={(e) => setNewUrl(e.target.value)}
                placeholder="YouTube Video URL (https://youtu.be/... or watch?v=...)"
                className="min-h-[42px] px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs sm:text-sm"
              />
              <select
                value={newSubject || examConfig.officialSubjects[0]?.name || ''}
                onChange={(e) => setNewSubject(e.target.value)}
                className="min-h-[42px] px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs sm:text-sm"
              >
                {examConfig.officialSubjects.map((s) => (
                  <option key={s.id} value={s.name}>
                    {s.name}
                  </option>
                ))}
              </select>
              <input
                type="text"
                value={newChannel}
                onChange={(e) => setNewChannel(e.target.value)}
                placeholder="Channel / Faculty Name"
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
                className="min-h-[38px] px-4 py-1.5 rounded-xl bg-indigo-700 hover:bg-indigo-800 text-white text-xs font-semibold"
              >
                Publish Lecture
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
            placeholder={`Search ${examConfig.label} video topics, faculty or PYQ marathons...`}
            className="w-full min-h-[44px] pl-10 pr-4 py-2 rounded-xl border border-slate-200 bg-slate-50 text-sm text-slate-900 focus:bg-white focus:border-indigo-600 focus:outline-none"
          />
        </div>

        <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-1">
          <button
            type="button"
            onClick={() => setSelectedSubject('All')}
            className={`min-h-[38px] px-3.5 py-1.5 rounded-xl text-xs font-semibold whitespace-nowrap shrink-0 transition-colors ${
              selectedSubject === 'All'
                ? 'bg-slate-900 text-white'
                : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
            }`}
          >
            All Subjects ({examVideos.length})
          </button>
          {examConfig.officialSubjects.map((s) => {
            const count = examVideos.filter((v) => v.subject === s.name).length;
            const active = selectedSubject === s.name;
            return (
              <button
                key={s.id}
                type="button"
                onClick={() => setSelectedSubject(s.name)}
                className={`min-h-[38px] px-3.5 py-1.5 rounded-xl text-xs font-semibold whitespace-nowrap shrink-0 transition-colors ${
                  active
                    ? 'bg-slate-900 text-white'
                    : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                }`}
              >
                {s.name} ({count})
              </button>
            );
          })}
        </div>
      </section>

      <div className="grid grid-cols-1 gap-4">
        {pagedVideos.map((vid) => {
          const isEmbedOpen = expandedEmbedId === vid.id && Boolean(vid.youtubeId);
          const ytSearchUrl = `https://www.youtube.com/results?search_query=${encodeURIComponent(
            `${examConfig.label} ${vid.subject} ${vid.topicTag} lecture`
          )}`;

          return (
            <article
              key={vid.id}
              className="bg-white border border-slate-200 hover:border-indigo-300 rounded-2xl p-4 sm:p-5 flex flex-col justify-between gap-4 transition-colors"
            >
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2 text-xs text-slate-500 tabular-nums">
                  <span className="font-semibold text-indigo-700 truncate">
                    {vid.channelName}
                  </span>
                  <span className="shrink-0 font-mono">
                    {vid.durationLabel} · {vid.languageTag}
                  </span>
                </div>
                <h3 className="text-base font-bold text-slate-900 leading-snug">
                  {vid.title}
                </h3>
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
                  <span className="truncate">{vid.subject}</span>
                  <span
                    className={`shrink-0 font-semibold ${
                      vid.youtubeId ? 'text-emerald-700' : 'text-slate-500'
                    }`}
                  >
                    {vid.youtubeId ? 'Verified Video' : 'YouTube Search'}
                  </span>
                </div>
              </div>

              {/* Lazy-Loaded Video Embed on Tap (zero iframes mounted until user taps) */}
              {vid.youtubeId &&
                (isEmbedOpen ? (
                  <div className="aspect-video w-full rounded-xl overflow-hidden bg-slate-950 border border-slate-200">
                    <iframe
                      title={vid.title}
                      src={`https://www.youtube-nocookie.com/embed/${vid.youtubeId}?autoplay=1&rel=0`}
                      loading="lazy"
                      className="w-full h-full"
                      allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                      allowFullScreen
                    />
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => setExpandedEmbedId(vid.id)}
                    aria-label={`Play ${vid.title}`}
                    className="group relative aspect-video w-full rounded-xl overflow-hidden bg-slate-900 border border-slate-200 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600"
                  >
                    <img
                      src={`https://i.ytimg.com/vi/${vid.youtubeId}/hqdefault.jpg`}
                      alt={vid.title}
                      loading="lazy"
                      className="w-full h-full object-cover opacity-85 group-hover:opacity-95 transition-opacity"
                    />
                    <div className="absolute inset-0 bg-slate-950/30 group-hover:bg-slate-950/20 flex flex-col items-center justify-center gap-2 transition-colors">
                      <span className="w-12 h-12 rounded-full bg-white/95 text-slate-900 shadow-md flex items-center justify-center group-hover:scale-105 transition-transform">
                        <Play className="w-5 h-5 fill-current ml-0.5" aria-hidden="true" />
                      </span>
                      <span className="px-3 py-1 rounded-lg bg-slate-950/80 text-white text-xs font-semibold">
                        Tap to Play Video
                      </span>
                    </div>
                  </button>
                ))}

              {/* Well-Spaced 2-Column Action Buttons */}
              <div className="grid grid-cols-2 gap-2.5 pt-2 border-t border-slate-100">
                {vid.youtubeId ? (
                  <button
                    type="button"
                    onClick={() =>
                      setExpandedEmbedId((curr) => (curr === vid.id ? null : vid.id))
                    }
                    className={`min-h-[44px] px-3 py-2 rounded-xl text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-1.5 transition-colors ${
                      isEmbedOpen
                        ? 'bg-slate-200 hover:bg-slate-300 text-slate-900'
                        : 'bg-slate-900 hover:bg-indigo-700 text-white'
                    }`}
                  >
                    {isEmbedOpen ? (
                      <>
                        <Square className="w-3.5 h-3.5 fill-current shrink-0" aria-hidden="true" />
                        <span>Hide Player</span>
                      </>
                    ) : (
                      <>
                        <Play className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                        <span>Play Video</span>
                      </>
                    )}
                  </button>
                ) : (
                  <a
                    href={ytSearchUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="min-h-[44px] px-3 py-2 rounded-xl bg-slate-900 hover:bg-indigo-700 text-white text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-1.5 transition-colors"
                  >
                    <ExternalLink className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                    <span>Watch on YouTube</span>
                  </a>
                )}

                <button
                  type="button"
                  onClick={() => {
                    setActiveVideo(vid);
                    void handleGenerateVideoNotes(vid, false);
                  }}
                  className="min-h-[44px] px-3 py-2 rounded-xl bg-indigo-50 hover:bg-indigo-100 border border-indigo-200 text-indigo-800 text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-1.5 transition-colors"
                >
                  <Sparkles className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  <span>AI Lecture Notes</span>
                </button>
              </div>
            </article>
          );
        })}
      </div>

      {totalPages > 1 && (
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-white border border-slate-200 rounded-2xl p-4 text-xs">
          <span className="text-slate-600 tabular-nums">
            Showing {(page - 1) * PAGE_SIZE + 1}–
            {Math.min(page * PAGE_SIZE, filteredVideos.length)} of{' '}
            {filteredVideos.length} lectures
          </span>
          <div className="flex items-center justify-between sm:justify-end gap-2">
            <button
              type="button"
              disabled={page <= 1}
              onClick={() => {
                setPage((p) => Math.max(1, p - 1));
                window.scrollTo({ top: 0, behavior: 'smooth' });
              }}
              className="min-h-[40px] px-3.5 py-1.5 rounded-xl border border-slate-200 bg-slate-50 disabled:opacity-40 font-semibold text-slate-700 inline-flex items-center gap-1"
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
              onClick={() => {
                setPage((p) => Math.min(totalPages, p + 1));
                window.scrollTo({ top: 0, behavior: 'smooth' });
              }}
              className="min-h-[40px] px-3.5 py-1.5 rounded-xl border border-slate-200 bg-slate-50 disabled:opacity-40 font-semibold text-slate-700 inline-flex items-center gap-1"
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
