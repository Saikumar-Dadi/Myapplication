import { useCallback, useEffect, useRef, useState } from 'react';
import { NoteLanguage } from '../types';

export interface NarrationSegment {
  label: string;
  text: string;
}

export type AudioStatus = 'idle' | 'loading' | 'playing' | 'paused';

// ============================================================================
// 1. PURE TELUGU SCRIPT CLEANER & PHRASE SPLITTER
// ============================================================================

const TELUGU_PERCENT_READABLE = 'శాతం';
const MAX_STREAM_CHUNK_CHARS = 170;

/**
 * Strips URLs, parenthetical English translations `( ... )` (even nested),
 * bracketed glosses `[ ... ]`, markdown symbols (`#`, `*`, `•`, etc.),
 * and stray English letters `[a-zA-Z]` so `te` reads 100% pure Telugu script.
 */
export function cleanTeluguSpeechText(rawText: string): string {
  let out = rawText
    .replace(/\[([^\]]+)\]\((https?:\/\/[^)]+)\)/g, '$1')
    .replace(/https?:\/\/\S+/gi, '')
    .replace(/^[#>*\-•▸]+\s*/gm, '')
    .replace(/[•*▸]+/g, ', ')
    .replace(/[_`~#|]/g, ' ')
    .replace(/\s*->\s*/g, ', ')
    .replace(/\s*=>\s*/g, ', ');

  while (/\s*\([^()]*[A-Za-z][^()]*\)/.test(out)) {
    out = out.replace(/\s*\([^()]*[A-Za-z][^()]*\)/g, '');
  }
  out = out
    .replace(/\s*\[[^\]]*[A-Za-z][^\]]*\]/g, '')
    .replace(/\s*[-–/]\s*[A-Za-z][A-Za-z0-9\s.,&':;+]+(?=\))/g, '')
    .replace(/[()[\]]/g, ' ')
    .replace(/(\d+(?:\.\d+)?)\s*%/g, `$1 ${TELUGU_PERCENT_READABLE}`)
    .replace(/%/g, ` ${TELUGU_PERCENT_READABLE} `)
    .replace(/[A-Za-z]+/g, '');

  return out
    .replace(/\s*([,;:.!?।])\s*/g, '$1 ')
    .replace(/(?:,\s*){2,}/g, ', ')
    .replace(/[,:]\s*([.!?।])/g, '$1')
    .replace(/\s+([,.;:!?।])/g, '$1')
    .replace(/^[,.\s:;-]+/, '')
    .replace(/\s+/g, ' ')
    .trim();
}

export function sanitizeTeluguForSpeech(rawText: string): string {
  return cleanTeluguSpeechText(rawText);
}

export function normalizeTeluguForNarration(rawText: string): string {
  return cleanTeluguSpeechText(rawText);
}

export function splitTeluguPhrases(
  rawText: string,
  maxChunkChars = MAX_STREAM_CHUNK_CHARS
): string[] {
  const lines = rawText
    .replace(/\[([^\]]+)\]\((https?:\/\/[^)]+)\)/g, '$1')
    .replace(/https?:\/\/\S+/gi, '')
    .split(/\r?\n/)
    .map((line) => cleanTeluguSpeechText(line))
    .filter(Boolean);

  if (lines.length === 0) return [];

  const atomicUnits: string[] = [];
  for (const line of lines) {
    const clauses = line.split(/(?<=[।.?!,;:])\s+/);
    for (const clause of clauses) {
      const trimmed = clause.trim();
      if (!trimmed) continue;
      if (trimmed.length <= maxChunkChars) {
        atomicUnits.push(trimmed);
      } else {
        const words = trimmed.split(/\s+/);
        let wordBuf = '';
        for (const w of words) {
          if (!w) continue;
          if (!wordBuf) {
            if (w.length <= maxChunkChars) {
              wordBuf = w;
            } else {
              for (let i = 0; i < w.length; i += maxChunkChars) {
                atomicUnits.push(w.slice(i, i + maxChunkChars));
              }
            }
          } else if (wordBuf.length + 1 + w.length <= maxChunkChars) {
            wordBuf = `${wordBuf} ${w}`;
          } else {
            atomicUnits.push(wordBuf);
            if (w.length <= maxChunkChars) {
              wordBuf = w;
            } else {
              for (let i = 0; i < w.length; i += maxChunkChars) {
                atomicUnits.push(w.slice(i, i + maxChunkChars));
              }
              wordBuf = '';
            }
          }
        }
        if (wordBuf) atomicUnits.push(wordBuf);
      }
    }
  }

  const phrases: string[] = [];
  let buffer = '';
  for (const unit of atomicUnits) {
    if (!buffer) {
      buffer = unit;
    } else if (buffer.length + 1 + unit.length <= maxChunkChars) {
      buffer = `${buffer} ${unit}`;
    } else {
      phrases.push(buffer);
      buffer = unit;
    }
  }
  if (buffer) phrases.push(buffer);
  return phrases;
}

// ============================================================================
// 2. SHARED BROADCAST SCRIPT CLEANER & <=170 CHAR SENTENCE CHUNKING
// ============================================================================

export function prepareBroadcastScript(
  rawText: string,
  language: NoteLanguage
): string {
  if (language === 'te_en') {
    return cleanTeluguSpeechText(rawText);
  }

  const baseCleaned = rawText
    .replace(/\[([^\]]+)\]\((https?:\/\/[^)]+)\)/g, '$1')
    .replace(/https?:\/\/\S+/gi, '')
    .replace(/^[#>*\-•▸]+\s*/gm, '')
    .replace(/[*_`~#•▸|]/g, ' ')
    .replace(/\s*->\s*/g, ', ')
    .replace(/\s*=>\s*/g, ', ')
    .replace(/\s*&\s*/g, ' and ')
    .replace(/\s+/g, ' ')
    .trim();

  return baseCleaned
    .replace(/(\d+)%/g, '$1 percent')
    .replace(/\s+/g, ' ')
    .trim();
}

export function splitIntoNaturalSentences(
  text: string,
  maxLen = MAX_STREAM_CHUNK_CHARS
): string[] {
  const normalized = text.replace(/\s+/g, ' ').trim();
  if (!normalized) return [];

  const pushWordSplit = (chunk: string, target: string[]) => {
    const words = chunk.trim().split(/\s+/);
    let line = '';
    for (const w of words) {
      if (!w) continue;
      if (!line) {
        if (w.length <= maxLen) {
          line = w;
        } else {
          for (let i = 0; i < w.length; i += maxLen) {
            target.push(w.slice(i, i + maxLen));
          }
        }
      } else if (line.length + 1 + w.length <= maxLen) {
        line = `${line} ${w}`;
      } else {
        target.push(line);
        if (w.length <= maxLen) {
          line = w;
        } else {
          for (let i = 0; i < w.length; i += maxLen) {
            target.push(w.slice(i, i + maxLen));
          }
          line = '';
        }
      }
    }
    if (line) target.push(line);
  };

  const rawSentences = normalized.split(/(?<=[।.?!])\s+/);
  const chunks: string[] = [];

  for (const sentence of rawSentences) {
    const s = sentence.trim();
    if (!s) continue;
    if (s.length <= maxLen) {
      chunks.push(s);
    } else {
      const subParts = s.split(/(?<=[,;:])\s+/);
      let buffer = '';
      for (const part of subParts) {
        const cleanPart = part.trim();
        if (!cleanPart) continue;
        if (!buffer) {
          if (cleanPart.length <= maxLen) {
            buffer = cleanPart;
          } else {
            pushWordSplit(cleanPart, chunks);
          }
        } else if (buffer.length + cleanPart.length + 1 <= maxLen) {
          buffer = `${buffer} ${cleanPart}`;
        } else {
          chunks.push(buffer);
          if (cleanPart.length <= maxLen) {
            buffer = cleanPart;
          } else {
            pushWordSplit(cleanPart, chunks);
            buffer = '';
          }
        }
      }
      if (buffer) chunks.push(buffer);
    }
  }

  return chunks;
}

function splitForSpeechChunks(
  segments: NarrationSegment[],
  language: NoteLanguage,
  maxChunkChars = MAX_STREAM_CHUNK_CHARS
): Array<{ parentSegmentIdx: number; text: string }> {
  const result: Array<{ parentSegmentIdx: number; text: string }> = [];

  if (language === 'te_en') {
    segments.forEach((seg, segIdx) => {
      const tePhrases = splitTeluguPhrases(seg.text, maxChunkChars);
      for (const phrase of tePhrases) {
        if (phrase) {
          result.push({ parentSegmentIdx: segIdx, text: phrase });
        }
      }
    });
    return result;
  }

  segments.forEach((seg, segIdx) => {
    const cleaned = prepareBroadcastScript(seg.text, language);
    if (!cleaned) return;
    if (cleaned.length <= maxChunkChars) {
      result.push({ parentSegmentIdx: segIdx, text: cleaned });
      return;
    }

    const sentences = splitIntoNaturalSentences(cleaned, maxChunkChars);
    for (const sentence of sentences) {
      if (sentence) {
        result.push({ parentSegmentIdx: segIdx, text: sentence });
      }
    }
  });

  return result;
}

// ============================================================================
// 3. NATIVE DEVICE VOICE DETECTION & UNLIMITED MP3 STREAM URLS
// ============================================================================

function getLangCode(lang: NoteLanguage): 'te' | 'hi' | 'en' {
  if (lang === 'te_en') return 'te';
  if (lang === 'hi') return 'hi';
  return 'en';
}

export function getTtsStreamUrls(
  chunkText: string,
  lang: NoteLanguage
): string[] {
  const tl = getLangCode(lang);
  const q = encodeURIComponent(chunkText.slice(0, MAX_STREAM_CHUNK_CHARS));
  return [
    `https://translate.googleapis.com/translate_tts?ie=UTF-8&client=tw-ob&tl=${tl}&q=${q}`,
    `https://translate.googleapis.com/translate_tts?ie=UTF-8&client=gtx&tl=${tl}&q=${q}`,
    `/api/audio/tts?tl=${tl}&q=${q}`,
  ];
}

export function getTeluguMp3Urls(chunkText: string): string[] {
  return getTtsStreamUrls(chunkText, 'te_en');
}

function getSpeechVoicesSync(): SpeechSynthesisVoice[] {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
    return [];
  }
  return window.speechSynthesis.getVoices();
}

function loadSpeechVoicesFast(): Promise<SpeechSynthesisVoice[]> {
  const existing = getSpeechVoicesSync();
  if (existing.length > 0) {
    return Promise.resolve(existing);
  }
  return new Promise((resolve) => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
      resolve([]);
      return;
    }
    let settled = false;
    const finish = () => {
      if (settled) return;
      settled = true;
      window.speechSynthesis.removeEventListener('voiceschanged', finish);
      resolve(window.speechSynthesis.getVoices());
    };
    window.speechSynthesis.addEventListener('voiceschanged', finish);
    window.setTimeout(finish, 250);
  });
}

function findTeluguVoice(
  voices: SpeechSynthesisVoice[]
): SpeechSynthesisVoice | null {
  const googleTe = voices.find(
    (v) =>
      (v.lang.toLowerCase().startsWith('te') ||
        v.name.toLowerCase().includes('telugu')) &&
      v.name.toLowerCase().includes('google')
  );
  if (googleTe) return googleTe;

  return (
    voices.find(
      (v) =>
        v.lang.toLowerCase() === 'te-in' ||
        v.lang.toLowerCase().startsWith('te') ||
        v.name.toLowerCase().includes('telugu')
    ) || null
  );
}

function findHindiVoice(
  voices: SpeechSynthesisVoice[]
): SpeechSynthesisVoice | null {
  const googleHi = voices.find(
    (v) =>
      (v.lang.toLowerCase().startsWith('hi') ||
        v.name.toLowerCase().includes('hindi')) &&
      v.name.toLowerCase().includes('google')
  );
  if (googleHi) return googleHi;

  return (
    voices.find(
      (v) =>
        v.lang.toLowerCase() === 'hi-in' ||
        v.lang.toLowerCase().startsWith('hi') ||
        v.name.toLowerCase().includes('hindi')
    ) || null
  );
}

function findEnglishVoice(
  voices: SpeechSynthesisVoice[]
): SpeechSynthesisVoice | null {
  const googleIn = voices.find(
    (v) =>
      v.lang.toLowerCase().startsWith('en-in') &&
      v.name.toLowerCase().includes('google')
  );
  if (googleIn) return googleIn;

  const anyIn = voices.find((v) => v.lang.toLowerCase().startsWith('en-in'));
  if (anyIn) return anyIn;

  const usOrGb = voices.find((v) => {
    const l = v.lang.toLowerCase();
    return l === 'en-us' || l === 'en-gb';
  });
  if (usOrGb) return usOrGb;

  return voices.find((v) => v.lang.toLowerCase().startsWith('en')) || null;
}

function findGenuineVoice(
  voices: SpeechSynthesisVoice[],
  lang: NoteLanguage
): SpeechSynthesisVoice | null {
  if (voices.length === 0) return null;
  if (lang === 'te_en') return findTeluguVoice(voices);
  if (lang === 'hi') return findHindiVoice(voices);
  return findEnglishVoice(voices);
}

// ============================================================================
// 4. SYNCHRONOUS iOS SAFARI AUDIO UNLOCK
// ============================================================================

const SILENT_WAV_DATA_URI =
  'data:audio/wav;base64,UklGRigAAABXQVZFZm10IBIAAAABAAEARKwAAIhYAQACABAAAABkYXRhAgAAAAEA';
let globalAudioCtx: AudioContext | null = null;
let globalUnlockedAudioEl: HTMLAudioElement | null = null;

function getGlobalAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const Ctx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext })
      .webkitAudioContext;
  if (!Ctx) return null;
  if (!globalAudioCtx || globalAudioCtx.state === 'closed') {
    globalAudioCtx = new Ctx();
  }
  return globalAudioCtx;
}

/**
 * Must run SYNCHRONOUSLY inside the Play/Resume click handler BEFORE any await!
 * Resumes shared AudioContext and unlocks the persistent HTML5 <audio> element
 * with a silent buffer/WAV so iOS Safari allows all subsequent async chunk plays.
 */
export function unlockAudioSynchronously(primeHtmlAudio = true): void {
  const ctx = getGlobalAudioContext();
  if (ctx) {
    try {
      if (ctx.state !== 'running') {
        void ctx.resume().catch(() => {});
      }
      const silentBuffer = ctx.createBuffer(1, 1, 22050);
      const silentSrc = ctx.createBufferSource();
      silentSrc.buffer = silentBuffer;
      silentSrc.connect(ctx.destination);
      silentSrc.start(0);
    } catch {
      // Ignore AudioContext unlock error
    }
  }

  if (typeof window !== 'undefined' && primeHtmlAudio) {
    try {
      const el = globalUnlockedAudioEl ?? new Audio();
      el.setAttribute('playsinline', 'true');
      el.preload = 'auto';
      el.volume = 1;
      el.muted = false;
      el.src = SILENT_WAV_DATA_URI;
      globalUnlockedAudioEl = el;
      void el.play().catch(() => {});
    } catch {
      // Ignore HTMLAudioElement unlock error
    }
  }
}

// ============================================================================
// 5. HOOK: UNLIMITED TRILINGUAL NARRATOR (NATIVE VOICE + MP3 STREAM CHUNKS)
// ============================================================================

export function useAudioNarrator(language: NoteLanguage) {
  const [audioStatus, setAudioStatus] = useState<AudioStatus>('idle');
  const [playbackRate, setPlaybackRate] = useState<number>(1);
  const [currentSegmentIndex, setCurrentSegmentIndex] = useState<number>(0);
  const [audioNotice, setAudioNotice] = useState<string | null>(null);

  const sessionRef = useRef<number>(0);
  const chunkIndexRef = useRef<number>(0);
  const playbackModeRef = useRef<'native' | 'stream' | null>(null);
  const playbackRateRef = useRef<number>(1);
  const segmentsRef = useRef<NarrationSegment[]>([]);
  const chunksRef = useRef<Array<{ parentSegmentIdx: number; text: string }>>([]);

  const audioElRef = useRef<HTMLAudioElement | null>(null);
  const preloaderAudioRef = useRef<{ url: string; audio: HTMLAudioElement } | null>(null);
  const activeUtteranceRef = useRef<SpeechSynthesisUtterance | null>(null);
  const speechSafetyTimerRef = useRef<number | null>(null);

  playbackRateRef.current = playbackRate;

  const speechSupported =
    typeof window !== 'undefined' &&
    ('Audio' in window || 'speechSynthesis' in window);

  const clearSpeechSafetyTimer = useCallback(() => {
    if (speechSafetyTimerRef.current !== null) {
      window.clearTimeout(speechSafetyTimerRef.current);
      speechSafetyTimerRef.current = null;
    }
  }, []);

  useEffect(() => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    window.speechSynthesis.getVoices();
    const onVoicesChanged = () => {
      window.speechSynthesis.getVoices();
    };
    window.speechSynthesis.addEventListener('voiceschanged', onVoicesChanged);
    return () => {
      window.speechSynthesis.removeEventListener('voiceschanged', onVoicesChanged);
    };
  }, [language]);

  const cleanupActiveAudioNodes = useCallback(() => {
    clearSpeechSafetyTimer();
    activeUtteranceRef.current = null;
    if (audioElRef.current) {
      audioElRef.current.onended = null;
      audioElRef.current.onerror = null;
      audioElRef.current.onloadedmetadata = null;
      audioElRef.current.pause();
      if (audioElRef.current !== globalUnlockedAudioEl) {
        audioElRef.current.src = '';
      }
      audioElRef.current = null;
    }
    if (preloaderAudioRef.current) {
      const pre = preloaderAudioRef.current.audio;
      pre.src = '';
      preloaderAudioRef.current = null;
    }
  }, [clearSpeechSafetyTimer]);

  const clearAudioNotice = useCallback(() => {
    setAudioNotice(null);
  }, []);

  const stop = useCallback(() => {
    sessionRef.current += 1;
    playbackModeRef.current = null;
    cleanupActiveAudioNodes();

    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      if (window.speechSynthesis.speaking || window.speechSynthesis.pending) {
        window.speechSynthesis.cancel();
      }
    }

    chunkIndexRef.current = 0;
    setCurrentSegmentIndex(0);
    setAudioNotice(null);
    setAudioStatus('idle');
  }, [cleanupActiveAudioNodes]);

  useEffect(() => {
    return () => {
      stop();
    };
  }, [stop]);

  const preloadNextChunkStream = useCallback(
    (nextChunkText: string | undefined) => {
      if (!nextChunkText || typeof window === 'undefined') return;
      const nextUrl = getTtsStreamUrls(nextChunkText, language)[0];
      if (!nextUrl || preloaderAudioRef.current?.url === nextUrl) return;
      try {
        if (preloaderAudioRef.current) {
          preloaderAudioRef.current.audio.src = '';
        }
        const pre = new Audio();
        pre.preload = 'auto';
        pre.setAttribute('playsinline', 'true');
        pre.src = nextUrl;
        pre.load();
        preloaderAudioRef.current = { url: nextUrl, audio: pre };
      } catch {
        // Ignore preload error
      }
    },
    [language]
  );

  // Step B: Unlimited Sentence-Chunked HTML5 <audio> MP3 Stream (iOS Safari & fallback)
  const playStreamChunk = useCallback(
    (
      cIdx: number,
      chunks: Array<{ parentSegmentIdx: number; text: string }>,
      session: number
    ) => {
      if (sessionRef.current !== session) return;
      if (cIdx >= chunks.length) {
        playbackModeRef.current = null;
        chunkIndexRef.current = 0;
        setCurrentSegmentIndex(0);
        setAudioStatus('idle');
        return;
      }

      playbackModeRef.current = 'stream';
      chunkIndexRef.current = cIdx;
      setCurrentSegmentIndex(chunks[cIdx].parentSegmentIdx);
      setAudioStatus('loading');

      const urls = getTtsStreamUrls(chunks[cIdx].text, language);

      const tryUrl = (urlIdx: number) => {
        if (sessionRef.current !== session) return;
        if (urlIdx >= urls.length) {
          setAudioNotice(
            'Network connection interrupted during audio playback. Tap Retry Audio.'
          );
          setAudioStatus('paused');
          return;
        }

        const audio = globalUnlockedAudioEl ?? new Audio();
        globalUnlockedAudioEl = audio;
        audio.setAttribute('playsinline', 'true');
        audio.preload = 'auto';
        audio.volume = 1;
        audio.muted = false;
        audio.onended = null;
        audio.onerror = null;
        audio.onloadedmetadata = null;

        audio.src = urls[urlIdx];
        audio.playbackRate = playbackRateRef.current;
        audioElRef.current = audio;

        let settled = false;

        audio.onloadedmetadata = () => {
          audio.playbackRate = playbackRateRef.current;
        };

        audio.onended = () => {
          if (settled || sessionRef.current !== session) return;
          settled = true;
          audio.onloadedmetadata = null;
          playStreamChunk(cIdx + 1, chunks, session);
        };

        audio.onerror = () => {
          if (settled || sessionRef.current !== session) return;
          settled = true;
          audio.onloadedmetadata = null;
          tryUrl(urlIdx + 1);
        };

        // Preload next sentence chunk while current chunk plays for gapless playback
        preloadNextChunkStream(chunks[cIdx + 1]?.text);

        void audio
          .play()
          .then(() => {
            if (sessionRef.current !== session || settled) return;
            audio.playbackRate = playbackRateRef.current;
            setAudioNotice(null);
            setAudioStatus('playing');
          })
          .catch(() => {
            if (settled || sessionRef.current !== session) return;
            settled = true;
            tryUrl(urlIdx + 1);
          });
      };

      tryUrl(0);
    },
    [language, preloadNextChunkStream]
  );

  // Step A: Native Device Voice Playback via speechSynthesis (with auto-handoff to Step B)
  const playNativeSpeechChunk = useCallback(
    (
      cIdx: number,
      chunks: Array<{ parentSegmentIdx: number; text: string }>,
      voice: SpeechSynthesisVoice,
      session: number
    ) => {
      clearSpeechSafetyTimer();
      if (sessionRef.current !== session) return;
      if (cIdx >= chunks.length) {
        playbackModeRef.current = null;
        chunkIndexRef.current = 0;
        setCurrentSegmentIndex(0);
        setAudioStatus('idle');
        return;
      }

      playbackModeRef.current = 'native';
      chunkIndexRef.current = cIdx;
      setCurrentSegmentIndex(chunks[cIdx].parentSegmentIdx);
      setAudioStatus('playing');

      const chunkText = chunks[cIdx].text;
      const utterance = new SpeechSynthesisUtterance(chunkText);
      utterance.voice = voice;
      utterance.lang =
        language === 'te_en' ? 'te-IN' : language === 'hi' ? 'hi-IN' : 'en-IN';
      utterance.pitch = 1.0;
      utterance.volume = 1.0;
      utterance.rate = Number(
        Math.max(0.5, Math.min(2.0, playbackRateRef.current)).toFixed(2)
      );
      activeUtteranceRef.current = utterance;

      const utteranceStartedAt = performance.now();
      let finished = false;

      const handoffToStream = () => {
        if (finished || sessionRef.current !== session) return;
        finished = true;
        clearSpeechSafetyTimer();
        activeUtteranceRef.current = null;
        if (window.speechSynthesis.speaking || window.speechSynthesis.pending) {
          window.speechSynthesis.cancel();
        }
        playStreamChunk(cIdx, chunks, session);
      };

      const advanceNext = () => {
        if (finished || sessionRef.current !== session) return;
        finished = true;
        clearSpeechSafetyTimer();
        playNativeSpeechChunk(cIdx + 1, chunks, voice, session);
      };

      const estimatedMs = Math.max(
        5500,
        Math.ceil((chunkText.length / Math.max(0.5, utterance.rate)) * 170) + 2500
      );
      speechSafetyTimerRef.current = window.setTimeout(() => {
        if (finished || sessionRef.current !== session) return;
        if (window.speechSynthesis.paused) return;
        if (window.speechSynthesis.speaking) {
          window.speechSynthesis.cancel();
        }
        advanceNext();
      }, estimatedMs);

      utterance.onend = () => {
        const elapsedMs = performance.now() - utteranceStartedAt;
        // Anti-skip guard: if device claims a voice exists but skips silently in <350ms,
        // seamlessly switch to the unlimited MP3 stream engine.
        if (elapsedMs < 350 && chunkText.trim().length > 6) {
          handoffToStream();
          return;
        }
        advanceNext();
      };

      utterance.onerror = (ev) => {
        if (sessionRef.current !== session) return;
        const errCode = (ev as { error?: string }).error;
        if (errCode === 'canceled' || errCode === 'interrupted') {
          clearSpeechSafetyTimer();
          return;
        }
        const elapsedMs = performance.now() - utteranceStartedAt;
        if (
          elapsedMs < 350 ||
          errCode === 'language-unavailable' ||
          errCode === 'voice-unavailable' ||
          errCode === 'synthesis-unavailable' ||
          errCode === 'synthesis-failed' ||
          errCode === 'not-allowed'
        ) {
          handoffToStream();
          return;
        }
        advanceNext();
      };

      window.speechSynthesis.speak(utterance);
    },
    [clearSpeechSafetyTimer, language, playStreamChunk]
  );

  const playFromChunk = useCallback(
    async (
      startChunkIndex: number,
      segments: NarrationSegment[],
      forceStreamOnly = false
    ) => {
      const chunks = splitForSpeechChunks(segments, language, MAX_STREAM_CHUNK_CHARS);
      if (chunks.length === 0) return;

      const safeStart = Math.max(0, Math.min(startChunkIndex, chunks.length - 1));
      const session = ++sessionRef.current;
      cleanupActiveAudioNodes();
      setAudioNotice(null);

      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        if (window.speechSynthesis.speaking || window.speechSynthesis.pending) {
          window.speechSynthesis.cancel();
        }
      }

      segmentsRef.current = segments;
      chunksRef.current = chunks;

      if (!forceStreamOnly && typeof window !== 'undefined' && 'speechSynthesis' in window) {
        let voices = getSpeechVoicesSync();
        if (voices.length === 0) {
          voices = await loadSpeechVoicesFast();
        }
        if (sessionRef.current !== session) return;

        const genuineVoice = findGenuineVoice(voices, language);
        if (genuineVoice) {
          playNativeSpeechChunk(safeStart, chunks, genuineVoice, session);
          return;
        }
      }

      playStreamChunk(safeStart, chunks, session);
    },
    [cleanupActiveAudioNodes, language, playNativeSpeechChunk, playStreamChunk]
  );

  const regenerateAudio = useCallback(
    (segments: NarrationSegment[]) => {
      if (segments.length === 0) return;
      unlockAudioSynchronously(true);
      setAudioNotice(null);
      void playFromChunk(chunkIndexRef.current, segments, false);
    },
    [playFromChunk]
  );

  const togglePlayPause = useCallback(
    (segments: NarrationSegment[]) => {
      if (segments.length === 0) return;

      const isResumingPausedStream =
        audioStatus === 'paused' &&
        playbackModeRef.current === 'stream' &&
        Boolean(
          audioElRef.current &&
            audioElRef.current.src &&
            !audioElRef.current.src.startsWith('data:')
        );

      unlockAudioSynchronously(!isResumingPausedStream && audioStatus !== 'playing');

      if (audioStatus === 'playing') {
        if (audioElRef.current) {
          audioElRef.current.pause();
        }
        clearSpeechSafetyTimer();
        if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
          if (window.speechSynthesis.speaking) {
            window.speechSynthesis.pause();
          }
        }
        setAudioStatus('paused');
        return;
      }

      if (audioStatus === 'paused') {
        if (
          playbackModeRef.current === 'stream' &&
          audioElRef.current &&
          audioElRef.current.src &&
          !audioElRef.current.src.startsWith('data:')
        ) {
          audioElRef.current.playbackRate = playbackRateRef.current;
          void audioElRef.current
            .play()
            .then(() => {
              setAudioNotice(null);
              setAudioStatus('playing');
            })
            .catch(() => {
              void playFromChunk(chunkIndexRef.current, segments, true);
            });
          return;
        }
        if (
          playbackModeRef.current === 'native' &&
          typeof window !== 'undefined' &&
          'speechSynthesis' in window &&
          window.speechSynthesis.paused
        ) {
          window.speechSynthesis.resume();
          setAudioStatus('playing');
          return;
        }
        void playFromChunk(chunkIndexRef.current, segments, false);
        return;
      }

      if (audioStatus === 'loading') {
        stop();
        return;
      }

      void playFromChunk(0, segments, false);
    },
    [audioStatus, clearSpeechSafetyTimer, playFromChunk, stop]
  );

  const changeSpeed = useCallback(
    (nextSpeed: number, segments?: NarrationSegment[]) => {
      unlockAudioSynchronously(false);
      setPlaybackRate(nextSpeed);
      playbackRateRef.current = nextSpeed;

      if (playbackModeRef.current === 'stream' && audioElRef.current) {
        audioElRef.current.playbackRate = nextSpeed;
        return;
      }

      if (audioStatus === 'playing' || playbackModeRef.current === 'native') {
        const activeSegments = segments ?? segmentsRef.current;
        if (activeSegments.length > 0 && audioStatus === 'playing') {
          void playFromChunk(chunkIndexRef.current, activeSegments, false);
        }
      }
    },
    [audioStatus, playFromChunk]
  );

  return {
    audioStatus,
    playbackRate,
    currentSegmentIndex,
    speechSupported,
    audioNotice,
    clearAudioNotice,
    regenerateAudio,
    togglePlayPause,
    stop,
    changeSpeed,
  };
}
