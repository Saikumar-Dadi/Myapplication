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
const MAX_STREAM_CHUNK_CHARS = 160;
const AUDIO_NETWORK_TIMEOUT_MS = 15000;
const MAX_TRANSIENT_RETRIES = 2;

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
// 2. SHARED BROADCAST SCRIPT CLEANER & <=160 CHAR SENTENCE CHUNKING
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
// 3. SAME-ORIGIN EDGE PROXY TTS URL HELPERS (/api/tts)
// ============================================================================

function getLangCode(lang: NoteLanguage): 'te' | 'hi' | 'en' {
  if (lang === 'te_en') return 'te';
  if (lang === 'hi') return 'hi';
  return 'en';
}

export function getTtsProxyUrl(chunkText: string, lang: NoteLanguage): string {
  const tl = getLangCode(lang);
  const trimmed = chunkText.slice(0, MAX_STREAM_CHUNK_CHARS).trim();
  return `/api/tts?lang=${tl}&text=${encodeURIComponent(trimmed)}`;
}

export function getTtsStreamUrls(
  chunkText: string,
  lang: NoteLanguage
): string[] {
  return [getTtsProxyUrl(chunkText, lang)];
}

export function getTeluguMp3Urls(chunkText: string): string[] {
  return [getTtsProxyUrl(chunkText, 'te_en')];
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
 * with a silent WAV data URI so iOS Safari allows all subsequent same-origin MP3 plays.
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
// 5. HOOK: SAME-ORIGIN /api/tts AUDIO STREAMING WITH 2-RETRY & 15s TIMEOUT
// ============================================================================

export function useAudioNarrator(language: NoteLanguage) {
  const [audioStatus, setAudioStatus] = useState<AudioStatus>('idle');
  const [playbackRate, setPlaybackRate] = useState<number>(1);
  const [currentSegmentIndex, setCurrentSegmentIndex] = useState<number>(0);
  const [audioNotice, setAudioNotice] = useState<string | null>(null);

  const sessionRef = useRef<number>(0);
  const chunkIndexRef = useRef<number>(0);
  const playbackRateRef = useRef<number>(1);
  const segmentsRef = useRef<NarrationSegment[]>([]);
  const chunksRef = useRef<Array<{ parentSegmentIdx: number; text: string }>>([]);

  const audioElRef = useRef<HTMLAudioElement | null>(null);
  const loadTimeoutRef = useRef<number | null>(null);
  const retryTimerRef = useRef<number | null>(null);
  const prefetchAbortRef = useRef<AbortController | null>(null);
  const prefetchedChunksRef = useRef<Set<number>>(new Set());

  playbackRateRef.current = playbackRate;

  const speechSupported =
    typeof window !== 'undefined' && 'Audio' in window;

  const clearTimers = useCallback(() => {
    if (loadTimeoutRef.current !== null) {
      window.clearTimeout(loadTimeoutRef.current);
      loadTimeoutRef.current = null;
    }
    if (retryTimerRef.current !== null) {
      window.clearTimeout(retryTimerRef.current);
      retryTimerRef.current = null;
    }
  }, []);

  const cancelPrefetch = useCallback(() => {
    if (prefetchAbortRef.current) {
      prefetchAbortRef.current.abort();
      prefetchAbortRef.current = null;
    }
    prefetchedChunksRef.current.clear();
  }, []);

  const cleanupActiveAudioNodes = useCallback(() => {
    clearTimers();
    cancelPrefetch();
    if (audioElRef.current) {
      audioElRef.current.onended = null;
      audioElRef.current.onerror = null;
      audioElRef.current.onloadedmetadata = null;
      audioElRef.current.onplaying = null;
      audioElRef.current.onwaiting = null;
      audioElRef.current.pause();
      if (audioElRef.current === globalUnlockedAudioEl) {
        audioElRef.current.src = SILENT_WAV_DATA_URI;
      } else {
        audioElRef.current.src = '';
      }
      audioElRef.current = null;
    }
  }, [cancelPrefetch, clearTimers]);

  const clearAudioNotice = useCallback(() => {
    setAudioNotice(null);
  }, []);

  const stop = useCallback(() => {
    sessionRef.current += 1;
    cleanupActiveAudioNodes();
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

  const warmNextChunkCache = useCallback(
    (
      nextIdx: number,
      chunks: Array<{ parentSegmentIdx: number; text: string }>,
      session: number
    ) => {
      if (
        sessionRef.current !== session ||
        nextIdx < 0 ||
        nextIdx >= chunks.length ||
        prefetchedChunksRef.current.has(nextIdx)
      ) {
        return;
      }
      prefetchedChunksRef.current.add(nextIdx);
      if (!prefetchAbortRef.current) {
        prefetchAbortRef.current = new AbortController();
      }
      const parentSignal = prefetchAbortRef.current.signal;
      const reqCtrl = new AbortController();
      const timeoutId = window.setTimeout(
        () => reqCtrl.abort(),
        AUDIO_NETWORK_TIMEOUT_MS
      );
      const onParentAbort = () => reqCtrl.abort();
      parentSignal.addEventListener('abort', onParentAbort, { once: true });

      const nextUrl = getTtsProxyUrl(chunks[nextIdx].text, language);
      void fetch(nextUrl, { method: 'GET', signal: reqCtrl.signal })
        .catch(() => {
          prefetchedChunksRef.current.delete(nextIdx);
        })
        .finally(() => {
          window.clearTimeout(timeoutId);
          parentSignal.removeEventListener('abort', onParentAbort);
        });
    },
    [language]
  );

  // Primary & Only Playback Path: Unlocked HTML5 <audio> directly -> /api/tts (zero silent fallback)
  const playProxyChunk = useCallback(
    (
      cIdx: number,
      chunks: Array<{ parentSegmentIdx: number; text: string }>,
      session: number,
      retryAttempt = 0
    ) => {
      clearTimers();
      if (sessionRef.current !== session) return;

      if (cIdx >= chunks.length) {
        cleanupActiveAudioNodes();
        chunkIndexRef.current = 0;
        setCurrentSegmentIndex(0);
        setAudioStatus('idle');
        return;
      }

      chunkIndexRef.current = cIdx;
      setCurrentSegmentIndex(chunks[cIdx].parentSegmentIdx);
      setAudioStatus('loading');

      const ttsUrl = getTtsProxyUrl(chunks[cIdx].text, language);
      const audio = globalUnlockedAudioEl ?? new Audio();
      globalUnlockedAudioEl = audio;
      audio.setAttribute('playsinline', 'true');
      audio.preload = 'auto';
      audio.volume = 1;
      audio.muted = false;
      audio.onended = null;
      audio.onerror = null;
      audio.onloadedmetadata = null;
      audio.onplaying = null;
      audio.onwaiting = null;

      let settled = false;

      const handleTransientFailure = () => {
        if (settled || sessionRef.current !== session) return;
        settled = true;
        clearTimers();
        audio.onended = null;
        audio.onerror = null;
        audio.onloadedmetadata = null;
        audio.onplaying = null;
        audio.onwaiting = null;
        audio.pause();

        if (retryAttempt < MAX_TRANSIENT_RETRIES) {
          const delayMs = 450 * (retryAttempt + 1);
          retryTimerRef.current = window.setTimeout(() => {
            if (sessionRef.current !== session) return;
            playProxyChunk(cIdx, chunks, session, retryAttempt + 1);
          }, delayMs);
          return;
        }

        setAudioNotice(
          'Network connection interrupted during audio playback. Tap Retry Audio.'
        );
        setAudioStatus('paused');
      };

      const armLoadTimeout = () => {
        if (loadTimeoutRef.current !== null) {
          window.clearTimeout(loadTimeoutRef.current);
        }
        loadTimeoutRef.current = window.setTimeout(() => {
          handleTransientFailure();
        }, AUDIO_NETWORK_TIMEOUT_MS);
      };

      armLoadTimeout();

      audio.src = ttsUrl;
      audio.playbackRate = playbackRateRef.current;
      audioElRef.current = audio;

      audio.onloadedmetadata = () => {
        audio.playbackRate = playbackRateRef.current;
      };

      audio.onplaying = () => {
        if (loadTimeoutRef.current !== null) {
          window.clearTimeout(loadTimeoutRef.current);
          loadTimeoutRef.current = null;
        }
        if (settled || sessionRef.current !== session) return;
        audio.playbackRate = playbackRateRef.current;
        setAudioNotice(null);
        setAudioStatus('playing');
        if (cIdx + 1 < chunks.length) {
          warmNextChunkCache(cIdx + 1, chunks, session);
        }
      };

      audio.onwaiting = () => {
        if (!settled && sessionRef.current === session) {
          armLoadTimeout();
        }
      };

      audio.onended = () => {
        if (settled || sessionRef.current !== session) return;
        settled = true;
        clearTimers();
        playProxyChunk(cIdx + 1, chunks, session, 0);
      };

      audio.onerror = () => {
        handleTransientFailure();
      };

      void audio
        .play()
        .then(() => {
          if (settled || sessionRef.current !== session) return;
          if (!audio.paused && audio.readyState >= 3) {
            if (loadTimeoutRef.current !== null) {
              window.clearTimeout(loadTimeoutRef.current);
              loadTimeoutRef.current = null;
            }
            audio.playbackRate = playbackRateRef.current;
            setAudioNotice(null);
            setAudioStatus('playing');
            if (cIdx + 1 < chunks.length) {
              warmNextChunkCache(cIdx + 1, chunks, session);
            }
          }
        })
        .catch(() => {
          handleTransientFailure();
        });
    },
    [
      cleanupActiveAudioNodes,
      clearTimers,
      language,
      warmNextChunkCache,
    ]
  );

  const playFromChunk = useCallback(
    (startChunkIndex: number, segments: NarrationSegment[]) => {
      const chunks = splitForSpeechChunks(
        segments,
        language,
        MAX_STREAM_CHUNK_CHARS
      );
      if (chunks.length === 0) return;

      const safeStart = Math.max(0, Math.min(startChunkIndex, chunks.length - 1));
      const session = ++sessionRef.current;
      cleanupActiveAudioNodes();
      setAudioNotice(null);

      prefetchAbortRef.current = new AbortController();
      segmentsRef.current = segments;
      chunksRef.current = chunks;

      playProxyChunk(safeStart, chunks, session, 0);
    },
    [cleanupActiveAudioNodes, language, playProxyChunk]
  );

  const regenerateAudio = useCallback(
    (segments: NarrationSegment[]) => {
      if (segments.length === 0) return;
      unlockAudioSynchronously(true);
      setAudioNotice(null);
      playFromChunk(chunkIndexRef.current, segments);
    },
    [playFromChunk]
  );

  const togglePlayPause = useCallback(
    (segments: NarrationSegment[]) => {
      if (segments.length === 0) return;

      const canResumeExistingAudio = Boolean(
        audioStatus === 'paused' &&
          audioElRef.current &&
          audioElRef.current.src &&
          audioElRef.current.src.includes('/api/tts') &&
          !audioElRef.current.error &&
          audioElRef.current.readyState >= 2
      );

      unlockAudioSynchronously(!canResumeExistingAudio && audioStatus !== 'playing');

      if (audioStatus === 'playing') {
        clearTimers();
        if (audioElRef.current) {
          audioElRef.current.pause();
        }
        setAudioStatus('paused');
        return;
      }

      if (audioStatus === 'paused') {
        if (canResumeExistingAudio && audioElRef.current) {
          audioElRef.current.playbackRate = playbackRateRef.current;
          void audioElRef.current
            .play()
            .then(() => {
              setAudioNotice(null);
              setAudioStatus('playing');
            })
            .catch(() => {
              playFromChunk(chunkIndexRef.current, segments);
            });
          return;
        }
        playFromChunk(chunkIndexRef.current, segments);
        return;
      }

      if (audioStatus === 'loading') {
        stop();
        return;
      }

      playFromChunk(0, segments);
    },
    [audioStatus, clearTimers, playFromChunk, stop]
  );

  const changeSpeed = useCallback(
    (nextSpeed: number, _segments?: NarrationSegment[]) => {
      unlockAudioSynchronously(false);
      setPlaybackRate(nextSpeed);
      playbackRateRef.current = nextSpeed;
      if (audioElRef.current) {
        audioElRef.current.playbackRate = nextSpeed;
      }
    },
    []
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
