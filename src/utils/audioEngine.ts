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
// 3. MULTI-ENDPOINT FETCH -> BLOB URL TTS & DEVICE VOICE HELPERS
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
  const gtxUrl = `https://translate.googleapis.com/translate_tts?ie=UTF-8&client=gtx&tl=${tl}&q=${q}`;
  const twObUrl = `https://translate.googleapis.com/translate_tts?ie=UTF-8&client=tw-ob&tl=${tl}&q=${q}`;
  const urls = [
    `/api/audio/tts?tl=${tl}&q=${q}`,
    gtxUrl,
    `https://corsproxy.io/?${encodeURIComponent(gtxUrl)}`,
    `https://corsproxy.io/?${encodeURIComponent(twObUrl)}`,
  ];
  if (tl === 'en') {
    urls.push(
      `https://api.streamelements.com/kappa/v2/speech?voice=Raveena&text=${q}`
    );
  }
  return urls;
}

export function getTeluguMp3Urls(chunkText: string): string[] {
  return getTtsStreamUrls(chunkText, 'te_en');
}

// Skip repeated 404/405 hits on static hosting if same-origin `/api/audio/tts` is absent
let sameOriginProxyAvailable = true;

async function fetchTtsAudioBlobUrl(
  chunkText: string,
  lang: NoteLanguage,
  signal?: AbortSignal
): Promise<string | null> {
  const tl = getLangCode(lang);
  const trimmed = chunkText.slice(0, MAX_STREAM_CHUNK_CHARS).trim();
  if (!trimmed) return null;

  const q = encodeURIComponent(trimmed);
  const gtxUrl = `https://translate.googleapis.com/translate_tts?ie=UTF-8&client=gtx&tl=${tl}&q=${q}`;
  const twObUrl = `https://translate.googleapis.com/translate_tts?ie=UTF-8&client=tw-ob&tl=${tl}&q=${q}`;

  const candidates: Array<{ url: string; isLocalProxy?: boolean }> = [];
  if (sameOriginProxyAvailable) {
    candidates.push({ url: `/api/audio/tts?tl=${tl}&q=${q}`, isLocalProxy: true });
  }
  candidates.push(
    { url: gtxUrl },
    { url: `https://corsproxy.io/?${encodeURIComponent(gtxUrl)}` },
    { url: `https://corsproxy.io/?${encodeURIComponent(twObUrl)}` }
  );
  if (tl === 'en') {
    candidates.push({
      url: `https://api.streamelements.com/kappa/v2/speech?voice=Raveena&text=${q}`,
    });
  }

  for (const candidate of candidates) {
    if (signal?.aborted) return null;
    try {
      const reqCtrl = new AbortController();
      const timeoutId = window.setTimeout(() => reqCtrl.abort(), 8000);
      const onParentAbort = () => reqCtrl.abort();
      signal?.addEventListener('abort', onParentAbort, { once: true });

      let res: Response;
      try {
        res = await fetch(candidate.url, {
          method: 'GET',
          signal: reqCtrl.signal,
          referrerPolicy: 'no-referrer',
        });
      } finally {
        window.clearTimeout(timeoutId);
        signal?.removeEventListener('abort', onParentAbort);
      }

      if (!res.ok) {
        if (
          candidate.isLocalProxy &&
          (res.status === 404 || res.status === 405 || res.status === 501)
        ) {
          sameOriginProxyAvailable = false;
        }
        continue;
      }

      const contentType = (res.headers.get('content-type') || '').toLowerCase();
      if (
        contentType.includes('text/html') ||
        contentType.includes('application/json') ||
        contentType.includes('text/plain')
      ) {
        if (candidate.isLocalProxy && contentType.includes('text/html')) {
          sameOriginProxyAvailable = false;
        }
        continue;
      }

      const buf = await res.arrayBuffer();
      if (buf.byteLength < 128) continue;

      const firstByte = new Uint8Array(buf)[0];
      if (firstByte === 0x3c || firstByte === 0x7b) {
        // Guard against '<' (HTML/XML) or '{' (JSON) payloads returned with permissive headers
        continue;
      }

      const mime = contentType.startsWith('audio/') ? contentType : 'audio/mpeg';
      const audioBlob = new Blob([buf], { type: mime });
      return URL.createObjectURL(audioBlob);
    } catch {
      if (signal?.aborted) return null;
      // Try next endpoint in fallback chain
    }
  }

  return null;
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
 * with a silent WAV data URI so iOS Safari allows all subsequent async Blob plays.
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
// 5. HOOK: BLOB-FETCH MULTI-ENDPOINT TTS + DEVICE NATIVE VOICE FALLBACK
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
  const fetchAbortRef = useRef<AbortController | null>(null);
  const chunkBlobPromisesRef = useRef<Map<number, Promise<string | null>>>(new Map());
  const chunkBlobUrlsRef = useRef<Map<number, string>>(new Map());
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

  const revokeChunkBlobUrl = useCallback((cIdx: number) => {
    chunkBlobPromisesRef.current.delete(cIdx);
    const url = chunkBlobUrlsRef.current.get(cIdx);
    if (!url) return;
    chunkBlobUrlsRef.current.delete(cIdx);
    if (audioElRef.current && audioElRef.current.src === url) {
      audioElRef.current.pause();
      audioElRef.current.src = SILENT_WAV_DATA_URI;
    }
    try {
      URL.revokeObjectURL(url);
    } catch {
      // Ignore revoke error
    }
  }, []);

  const revokeAllBlobUrls = useCallback(() => {
    if (fetchAbortRef.current) {
      fetchAbortRef.current.abort();
      fetchAbortRef.current = null;
    }
    chunkBlobPromisesRef.current.clear();
    const urls = Array.from(chunkBlobUrlsRef.current.values());
    chunkBlobUrlsRef.current.clear();

    if (audioElRef.current && audioElRef.current.src.startsWith('blob:')) {
      audioElRef.current.pause();
      audioElRef.current.src = SILENT_WAV_DATA_URI;
    }

    for (const url of urls) {
      try {
        URL.revokeObjectURL(url);
      } catch {
        // Ignore revoke error
      }
    }
  }, []);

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
    revokeAllBlobUrls();
  }, [clearSpeechSafetyTimer, revokeAllBlobUrls]);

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

  const getOrFetchChunkBlobUrl = useCallback(
    (
      cIdx: number,
      chunks: Array<{ parentSegmentIdx: number; text: string }>,
      session: number
    ): Promise<string | null> => {
      if (sessionRef.current !== session || cIdx < 0 || cIdx >= chunks.length) {
        return Promise.resolve(null);
      }
      const cachedUrl = chunkBlobUrlsRef.current.get(cIdx);
      if (cachedUrl) {
        return Promise.resolve(cachedUrl);
      }
      const inFlight = chunkBlobPromisesRef.current.get(cIdx);
      if (inFlight) {
        return inFlight;
      }

      if (!fetchAbortRef.current) {
        fetchAbortRef.current = new AbortController();
      }
      const signal = fetchAbortRef.current.signal;

      const promise = fetchTtsAudioBlobUrl(chunks[cIdx].text, language, signal).then(
        (blobUrl) => {
          if (!blobUrl) {
            chunkBlobPromisesRef.current.delete(cIdx);
            return null;
          }
          if (sessionRef.current !== session || signal.aborted) {
            try {
              URL.revokeObjectURL(blobUrl);
            } catch {
              // Ignore revoke error
            }
            chunkBlobPromisesRef.current.delete(cIdx);
            return null;
          }
          chunkBlobUrlsRef.current.set(cIdx, blobUrl);
          return blobUrl;
        }
      );

      chunkBlobPromisesRef.current.set(cIdx, promise);
      return promise;
    },
    [language]
  );

  // Fallback: Device Native Voice Playback via speechSynthesis when network fetch fails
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

      const failPaused = () => {
        if (finished || sessionRef.current !== session) return;
        finished = true;
        clearSpeechSafetyTimer();
        activeUtteranceRef.current = null;
        setAudioNotice(
          'Network connection interrupted during audio playback. Tap Retry Audio.'
        );
        setAudioStatus('paused');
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
        if (elapsedMs < 350 && chunkText.trim().length > 6) {
          failPaused();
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
          failPaused();
          return;
        }
        advanceNext();
      };

      window.speechSynthesis.speak(utterance);
    },
    [clearSpeechSafetyTimer, language]
  );

  // Primary: Fetch MP3 -> Blob -> URL.createObjectURL & play via unlocked HTML5 <audio>
  const playBlobChunk = useCallback(
    async (
      cIdx: number,
      chunks: Array<{ parentSegmentIdx: number; text: string }>,
      session: number
    ) => {
      if (sessionRef.current !== session) return;
      if (cIdx >= chunks.length) {
        playbackModeRef.current = null;
        revokeAllBlobUrls();
        chunkIndexRef.current = 0;
        setCurrentSegmentIndex(0);
        setAudioStatus('idle');
        return;
      }

      playbackModeRef.current = 'stream';
      chunkIndexRef.current = cIdx;
      setCurrentSegmentIndex(chunks[cIdx].parentSegmentIdx);

      // Show loading state only if this chunk's Blob URL isn't already preloaded
      if (!chunkBlobUrlsRef.current.has(cIdx)) {
        setAudioStatus('loading');
      }

      const blobUrl = await getOrFetchChunkBlobUrl(cIdx, chunks, session);
      if (sessionRef.current !== session) return;

      const tryNativeDeviceFallback = async (): Promise<boolean> => {
        if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
          return false;
        }
        let voices = getSpeechVoicesSync();
        if (voices.length === 0) {
          voices = await loadSpeechVoicesFast();
        }
        if (sessionRef.current !== session) return true;
        const genuineVoice = findGenuineVoice(voices, language);
        if (genuineVoice) {
          setAudioNotice(null);
          playNativeSpeechChunk(cIdx, chunks, genuineVoice, session);
          return true;
        }
        return false;
      };

      if (!blobUrl) {
        const usedNative = await tryNativeDeviceFallback();
        if (!usedNative && sessionRef.current === session) {
          setAudioNotice(
            'Network connection interrupted during audio playback. Tap Retry Audio.'
          );
          setAudioStatus('paused');
        }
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

      audio.src = blobUrl;
      audio.playbackRate = playbackRateRef.current;
      audioElRef.current = audio;

      // Revoke the previous chunk's Blob URL once the audio element has switched away from it
      if (cIdx > 0) {
        revokeChunkBlobUrl(cIdx - 1);
      }

      // Preload next chunk's Blob URL in parallel while current chunk plays
      if (cIdx + 1 < chunks.length) {
        void getOrFetchChunkBlobUrl(cIdx + 1, chunks, session);
      }

      let settled = false;

      audio.onloadedmetadata = () => {
        audio.playbackRate = playbackRateRef.current;
      };

      audio.onended = () => {
        if (settled || sessionRef.current !== session) return;
        settled = true;
        audio.onloadedmetadata = null;
        void playBlobChunk(cIdx + 1, chunks, session);
      };

      audio.onerror = () => {
        if (settled || sessionRef.current !== session) return;
        settled = true;
        audio.onloadedmetadata = null;
        revokeChunkBlobUrl(cIdx);
        void tryNativeDeviceFallback().then((usedNative) => {
          if (!usedNative && sessionRef.current === session) {
            setAudioNotice(
              'Network connection interrupted during audio playback. Tap Retry Audio.'
            );
            setAudioStatus('paused');
          }
        });
      };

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
          revokeChunkBlobUrl(cIdx);
          void tryNativeDeviceFallback().then((usedNative) => {
            if (!usedNative && sessionRef.current === session) {
              setAudioNotice(
                'Network connection interrupted during audio playback. Tap Retry Audio.'
              );
              setAudioStatus('paused');
            }
          });
        });
    },
    [
      getOrFetchChunkBlobUrl,
      language,
      playNativeSpeechChunk,
      revokeAllBlobUrls,
      revokeChunkBlobUrl,
    ]
  );

  const playFromChunk = useCallback(
    (startChunkIndex: number, segments: NarrationSegment[]) => {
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

      fetchAbortRef.current = new AbortController();
      segmentsRef.current = segments;
      chunksRef.current = chunks;

      void playBlobChunk(safeStart, chunks, session);
    },
    [cleanupActiveAudioNodes, language, playBlobChunk]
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

      const isResumingPausedBlob =
        audioStatus === 'paused' &&
        playbackModeRef.current === 'stream' &&
        Boolean(
          audioElRef.current &&
            audioElRef.current.src &&
            audioElRef.current.src.startsWith('blob:')
        );

      unlockAudioSynchronously(!isResumingPausedBlob && audioStatus !== 'playing');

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
          audioElRef.current.src.startsWith('blob:')
        ) {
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
        playFromChunk(chunkIndexRef.current, segments);
        return;
      }

      if (audioStatus === 'loading') {
        stop();
        return;
      }

      playFromChunk(0, segments);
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
          playFromChunk(chunkIndexRef.current, activeSegments);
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
