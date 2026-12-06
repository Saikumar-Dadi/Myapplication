import { useCallback, useEffect, useRef, useState } from 'react';
import { NoteLanguage } from '../types';

export interface NarrationSegment {
  label: string;
  text: string;
}

export type AudioStatus = 'idle' | 'loading' | 'playing' | 'paused';

// ============================================================================
// 1. PURE TELUGU SCRIPT CLEANER & PHRASE SPLITTER (speakTeluguFresh)
// ============================================================================

const TELUGU_PERCENT_READABLE = 'శాతం';

/**
 * Strips URLs, parenthetical English translations `( ... )` (even nested),
 * bracketed glosses `[ ... ]`, markdown symbols (`#`, `*`, `•`, etc.),
 * and all stray English letters `[a-zA-Z]` so `te-IN` reads 100% pure Telugu script.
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

  // Remove parenthetical English / Latin translations (including nested parens)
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

export function splitTeluguPhrases(rawText: string, maxChunkChars = 180): string[] {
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
// 2. SHARED BROADCAST SCRIPT CLEANER & CHUNKING (ENGLISH / HINDI)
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

  return baseCleaned.replace(/(\d+)%/g, '$1 percent').replace(/\s+/g, ' ').trim();
}

export function splitIntoNaturalSentences(text: string, maxLen = 150): string[] {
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

function splitForNativeAudioChunks(
  segments: NarrationSegment[],
  language: NoteLanguage,
  maxChunkChars = 420
): Array<{ parentSegmentIdx: number; text: string }> {
  const result: Array<{ parentSegmentIdx: number; text: string }> = [];

  if (language === 'te_en') {
    segments.forEach((seg, segIdx) => {
      const tePhrases = splitTeluguPhrases(seg.text, 180);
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

    const sentences = splitIntoNaturalSentences(cleaned, 150);
    let buffer = '';
    for (const sentence of sentences) {
      if (!buffer) {
        buffer = sentence;
      } else if (buffer.length + sentence.length + 1 <= maxChunkChars) {
        buffer = `${buffer} ${sentence}`;
      } else {
        result.push({ parentSegmentIdx: segIdx, text: buffer });
        buffer = sentence;
      }
    }
    if (buffer) {
      result.push({ parentSegmentIdx: segIdx, text: buffer });
    }
  });

  return result;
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
    window.setTimeout(finish, 80);
  });
}

function findHindiVoice(voices: SpeechSynthesisVoice[]): SpeechSynthesisVoice | null {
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
        v.lang.toLowerCase().startsWith('hi') ||
        v.name.toLowerCase().includes('hindi')
    ) || null
  );
}

function findIndianEnglishVoice(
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

  const naturalEn = voices.find(
    (v) =>
      v.lang.toLowerCase().startsWith('en') &&
      (v.name.toLowerCase().includes('google') ||
        v.name.toLowerCase().includes('natural'))
  );
  if (naturalEn) return naturalEn;

  return voices.find((v) => v.lang.toLowerCase().startsWith('en')) || null;
}

// ============================================================================
// 3. DIRECT TELUGU MP3 TTS STREAM URLS (ZERO speechSynthesis)
// ============================================================================

export function getTeluguMp3Urls(chunkText: string): string[] {
  const q = encodeURIComponent(chunkText.slice(0, 180));
  return [
    `https://translate.googleapis.com/translate_tts?ie=UTF-8&client=gtx&tl=te&q=${q}`,
    `https://translate.google.com/translate_tts?ie=UTF-8&client=tw-ob&tl=te&q=${q}`,
    `/api/audio/te-mp3?q=${q}`,
  ];
}

// ============================================================================
// 4. GLOBAL AUDIO UNLOCK & WAV/PCM DECODERS (ENGLISH & HINDI SERVER TTS)
// ============================================================================

const GEMINI_AUDIO_TIMEOUT_MS = 3000;
let globalAudioCtx: AudioContext | null = null;
let globalSpeechPrimed = false;
let globalSilentAudioPrimed = false;
let globalUnlockedAudioEl: HTMLAudioElement | null = null;
let serverTtsCooldownUntil = 0;
const resolvedWavAudioCache = new Map<
  string,
  { audioBase64: string; mimeType: string }
>();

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
 * Must be called SYNCHRONOUSLY inside user tap/click BEFORE any await!
 * Unlocks Web AudioContext, primes speechSynthesis, and unlocks a persistent HTMLAudioElement.
 */
function unlockAudioSynchronously(primeSpeech: boolean): AudioContext | null {
  const ctx = getGlobalAudioContext();
  if (ctx) {
    try {
      if (ctx.state === 'suspended') {
        void ctx.resume().catch(() => {});
      }
      const silentBuffer = ctx.createBuffer(1, 1, 22050);
      const silentSrc = ctx.createBufferSource();
      silentSrc.buffer = silentBuffer;
      silentSrc.connect(ctx.destination);
      silentSrc.start(0);
    } catch {
      // Ignore Web Audio unlock error
    }
  }

  if (typeof window !== 'undefined' && (!globalUnlockedAudioEl || !globalSilentAudioPrimed)) {
    try {
      globalSilentAudioPrimed = true;
      const silentWavUrl =
        'data:audio/wav;base64,UklGRigAAABXQVZFZm10IBIAAAABAAEARKwAAIhYAQACABAAAABkYXRhAgAAAAEA';
      const el = globalUnlockedAudioEl ?? new Audio();
      el.setAttribute('playsinline', 'true');
      el.volume = 0.001;
      el.src = silentWavUrl;
      globalUnlockedAudioEl = el;
      void el.play().catch(() => {});
    } catch {
      // Ignore
    }
  }

  if (
    primeSpeech &&
    typeof window !== 'undefined' &&
    'speechSynthesis' in window
  ) {
    try {
      window.speechSynthesis.getVoices();
      if (!globalSpeechPrimed && !window.speechSynthesis.speaking) {
        const primer = new SpeechSynthesisUtterance(' ');
        primer.volume = 0;
        primer.rate = 10;
        window.speechSynthesis.speak(primer);
        globalSpeechPrimed = true;
      }
    } catch {
      // Ignore speech primer error
    }
  }

  return ctx;
}

function base64ToUint8Array(base64: string): Uint8Array {
  const binary = window.atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

function parseSampleRateFromMime(mimeType?: string): number {
  const match = mimeType?.match(/rate=(\d+)/i);
  const parsed = match ? Number(match[1]) : 24000;
  return Number.isFinite(parsed) && parsed >= 8000 && parsed <= 96000
    ? parsed
    : 24000;
}

function isWavContainer(bytes: Uint8Array): boolean {
  return (
    bytes.length >= 44 &&
    bytes[0] === 0x52 && // R
    bytes[1] === 0x49 && // I
    bytes[2] === 0x46 && // F
    bytes[3] === 0x46 && // F
    bytes[8] === 0x57 && // W
    bytes[9] === 0x41 && // A
    bytes[10] === 0x56 && // V
    bytes[11] === 0x45 // E
  );
}

function writeAscii(view: DataView, offset: number, str: string): void {
  for (let i = 0; i < str.length; i++) {
    view.setUint8(offset + i, str.charCodeAt(i));
  }
}

function ensureWavBytes(
  rawBytes: Uint8Array,
  mimeType?: string
): { wavBytes: Uint8Array; sampleRate: number } {
  if (isWavContainer(rawBytes)) {
    const view = new DataView(
      rawBytes.buffer,
      rawBytes.byteOffset,
      rawBytes.byteLength
    );
    const wavSampleRate = view.getUint32(24, true) || 24000;
    return { wavBytes: rawBytes, sampleRate: wavSampleRate };
  }

  const sampleRate = parseSampleRateFromMime(mimeType);
  const numChannels = 1;
  const bitsPerSample = 16;
  const byteRate = (sampleRate * numChannels * bitsPerSample) / 8;
  const blockAlign = (numChannels * bitsPerSample) / 8;
  const evenByteLen = rawBytes.byteLength - (rawBytes.byteLength % 2);
  const pcmSlice =
    evenByteLen === rawBytes.byteLength
      ? rawBytes
      : rawBytes.subarray(0, evenByteLen);
  const dataSize = pcmSlice.byteLength;

  const wavBytes = new Uint8Array(44 + dataSize);
  const view = new DataView(wavBytes.buffer);
  writeAscii(view, 0, 'RIFF');
  view.setUint32(4, 36 + dataSize, true);
  writeAscii(view, 8, 'WAVE');
  writeAscii(view, 12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, numChannels, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, byteRate, true);
  view.setUint16(32, blockAlign, true);
  view.setUint16(34, bitsPerSample, true);
  writeAscii(view, 36, 'data');
  view.setUint32(40, dataSize, true);
  wavBytes.set(pcmSlice, 44);

  return { wavBytes, sampleRate };
}

async function decodeAudioWithPcmFallback(
  ctx: AudioContext,
  rawBytes: Uint8Array,
  mimeType?: string
): Promise<{ buffer: AudioBuffer; wavBytes: Uint8Array }> {
  const { wavBytes, sampleRate } = ensureWavBytes(rawBytes, mimeType);

  try {
    const copy = new Uint8Array(wavBytes.byteLength);
    copy.set(wavBytes);
    const decoded = await ctx.decodeAudioData(copy.buffer);
    return { buffer: decoded, wavBytes };
  } catch {
    let pcmOffset = 0;
    let pcmLen = rawBytes.byteLength;
    let pcmSampleRate = sampleRate;

    if (isWavContainer(wavBytes)) {
      const view = new DataView(
        wavBytes.buffer,
        wavBytes.byteOffset,
        wavBytes.byteLength
      );
      pcmSampleRate = view.getUint32(24, true) || sampleRate;
      let pos = 12;
      while (pos + 8 <= wavBytes.byteLength) {
        const id =
          String.fromCharCode(wavBytes[pos]) +
          String.fromCharCode(wavBytes[pos + 1]) +
          String.fromCharCode(wavBytes[pos + 2]) +
          String.fromCharCode(wavBytes[pos + 3]);
        const chunkSize = view.getUint32(pos + 4, true);
        if (id === 'data') {
          pcmOffset = pos + 8;
          pcmLen = Math.min(chunkSize, wavBytes.byteLength - pcmOffset);
          break;
        }
        pos += 8 + chunkSize;
      }
      if (pcmOffset === 0) {
        pcmOffset = 44;
        pcmLen = Math.max(0, wavBytes.byteLength - 44);
      }
    }

    const sourceBytes = isWavContainer(wavBytes) ? wavBytes : rawBytes;
    const sampleCount = Math.floor(pcmLen / 2);
    if (sampleCount <= 0) {
      throw new Error('Empty PCM audio payload');
    }

    const audioBuffer = ctx.createBuffer(1, sampleCount, pcmSampleRate);
    const channelData = audioBuffer.getChannelData(0);
    const dataView = new DataView(
      sourceBytes.buffer,
      sourceBytes.byteOffset + pcmOffset,
      sampleCount * 2
    );
    for (let i = 0; i < sampleCount; i++) {
      channelData[i] = dataView.getInt16(i * 2, true) / 32768;
    }

    return { buffer: audioBuffer, wavBytes };
  }
}

// ============================================================================
// 5. HOOK: TRILINGUAL NARRATOR (EN/HI UNTOUCHED + FRESH PURE-TELUGU ENGINE)
// ============================================================================

export function useAudioNarrator(language: NoteLanguage) {
  const [audioStatus, setAudioStatus] = useState<AudioStatus>('idle');
  const [playbackRate, setPlaybackRate] = useState<number>(1);
  const [currentSegmentIndex, setCurrentSegmentIndex] = useState<number>(0);

  const sessionRef = useRef<number>(0);
  const chunkIndexRef = useRef<number>(0);
  const playbackRateRef = useRef<number>(1);
  const segmentsRef = useRef<NarrationSegment[]>([]);
  const chunksRef = useRef<Array<{ parentSegmentIdx: number; text: string }>>([]);

  const audioElRef = useRef<HTMLAudioElement | null>(null);
  const preloadedTeluguAudioRef = useRef<{
    chunkIndex: number;
    audio: HTMLAudioElement;
    endpointIdx: number;
  } | null>(null);
  const audioObjectUrlRef = useRef<string | null>(null);
  const activeBufferRef = useRef<AudioBuffer | null>(null);
  const bufferSourceRef = useRef<AudioBufferSourceNode | null>(null);
  const bufferOffsetRef = useRef<number>(0);
  const bufferStartedAtRef = useRef<number>(0);
  const bufferRateAtStartRef = useRef<number>(1);
  const bufferOnCompleteRef = useRef<(() => void) | null>(null);

  const abortRef = useRef<AbortController | null>(null);
  const activeUtteranceRef = useRef<SpeechSynthesisUtterance | null>(null);
  const speechSafetyTimerRef = useRef<number | null>(null);
  const prefetchedAudioRef = useRef<
    Map<
      string,
      Promise<{ audioBase64?: string; mimeType?: string; quotaExhausted?: boolean } | null>
    >
  >(new Map());

  playbackRateRef.current = playbackRate;

  const speechSupported =
    typeof window !== 'undefined' &&
    ('Audio' in window ||
      'AudioContext' in window ||
      'webkitAudioContext' in window ||
      'speechSynthesis' in window);

  const clearSpeechSafetyTimer = useCallback(() => {
    if (speechSafetyTimerRef.current !== null) {
      window.clearTimeout(speechSafetyTimerRef.current);
      speechSafetyTimerRef.current = null;
    }
  }, []);

  useEffect(() => {
    if (language === 'te_en') return;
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
    if (bufferSourceRef.current) {
      try {
        bufferSourceRef.current.onended = null;
        bufferSourceRef.current.stop();
        bufferSourceRef.current.disconnect();
      } catch {
        // Ignore already stopped source
      }
      bufferSourceRef.current = null;
    }
    if (audioElRef.current) {
      audioElRef.current.onended = null;
      audioElRef.current.onerror = null;
      audioElRef.current.pause();
      if (audioElRef.current !== globalUnlockedAudioEl) {
        audioElRef.current.src = '';
      }
      audioElRef.current = null;
    }
    if (preloadedTeluguAudioRef.current) {
      const pre = preloadedTeluguAudioRef.current.audio;
      pre.onended = null;
      pre.onerror = null;
      pre.pause();
      pre.src = '';
      preloadedTeluguAudioRef.current = null;
    }
    if (audioObjectUrlRef.current) {
      URL.revokeObjectURL(audioObjectUrlRef.current);
      audioObjectUrlRef.current = null;
    }
  }, [clearSpeechSafetyTimer]);

  const stop = useCallback(() => {
    sessionRef.current += 1;
    abortRef.current?.abort();
    abortRef.current = null;
    cleanupActiveAudioNodes();
    activeBufferRef.current = null;
    bufferOffsetRef.current = 0;
    bufferOnCompleteRef.current = null;

    if (
      language !== 'te_en' &&
      typeof window !== 'undefined' &&
      'speechSynthesis' in window
    ) {
      if (window.speechSynthesis.speaking || window.speechSynthesis.pending) {
        window.speechSynthesis.cancel();
      }
    }

    chunkIndexRef.current = 0;
    setCurrentSegmentIndex(0);
    setAudioStatus('idle');
  }, [cleanupActiveAudioNodes, language]);

  useEffect(() => {
    return () => {
      stop();
    };
  }, [stop]);

  const startBufferPlayback = useCallback(
    (
      ctx: AudioContext,
      buffer: AudioBuffer,
      offsetSec: number,
      speed: number,
      session: number,
      onComplete: () => void
    ) => {
      cleanupActiveAudioNodes();
      activeBufferRef.current = buffer;
      bufferOffsetRef.current = Math.max(0, Math.min(offsetSec, buffer.duration));
      bufferStartedAtRef.current = ctx.currentTime;
      bufferRateAtStartRef.current = speed;
      bufferOnCompleteRef.current = onComplete;

      const source = ctx.createBufferSource();
      source.buffer = buffer;
      source.playbackRate.value = speed;
      source.connect(ctx.destination);

      source.onended = () => {
        if (sessionRef.current !== session) return;
        if (bufferSourceRef.current === source) {
          bufferSourceRef.current = null;
          activeBufferRef.current = null;
          bufferOffsetRef.current = 0;
          onComplete();
        }
      };

      bufferSourceRef.current = source;
      source.start(0, bufferOffsetRef.current);
      setAudioStatus('playing');
    },
    [cleanupActiveAudioNodes]
  );

  // English & Hindi server TTS path (untouched for EN & HI; Telugu never calls this)
  const fetchServerAudio = useCallback(
    async (
      cleanedText: string,
      lang: NoteLanguage,
      externalSignal?: AbortSignal,
      timeoutMs = GEMINI_AUDIO_TIMEOUT_MS
    ): Promise<{ audioBase64?: string; mimeType?: string; quotaExhausted?: boolean } | null> => {
      if (!cleanedText || lang === 'te_en') return null;
      const cacheKey = `${lang}::${cleanedText}`;
      const memWavHit = resolvedWavAudioCache.get(cacheKey);
      if (memWavHit) {
        return memWavHit;
      }
      if (Date.now() < serverTtsCooldownUntil) {
        return null;
      }

      const cachedPromise = prefetchedAudioRef.current.get(cacheKey);
      if (cachedPromise) {
        return cachedPromise;
      }

      const promise = (async () => {
        const timeoutCtrl = new AbortController();
        const timerId = window.setTimeout(() => timeoutCtrl.abort(), timeoutMs);
        const onExternalAbort = () => timeoutCtrl.abort();
        if (externalSignal) {
          if (externalSignal.aborted) {
            timeoutCtrl.abort();
          } else {
            externalSignal.addEventListener('abort', onExternalAbort, { once: true });
          }
        }

        try {
          const res = await fetch('/api/audio/speak', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              text: cleanedText,
              language: lang,
            }),
            signal: timeoutCtrl.signal,
          });
          const contentType = res.headers.get('content-type') || '';
          if (!res.ok || !contentType.includes('application/json')) {
            if (res.status === 429 || res.status === 404 || res.status === 405 || !contentType.includes('application/json')) {
              serverTtsCooldownUntil = Date.now() + 10 * 60 * 1000;
            }
            prefetchedAudioRef.current.delete(cacheKey);
            return null;
          }
          const data = (await res.json()) as {
            audioBase64?: string;
            mimeType?: string;
            fallback?: boolean;
            quotaExhausted?: boolean;
            cooldownMs?: number;
            errorDetails?: string;
          };
          if (data.errorDetails) {
            console.warn('[audioEngine] /api/audio/speak notice:', data.errorDetails);
          }
          if (data.fallback || !data.audioBase64) {
            if (
              data.quotaExhausted ||
              (typeof data.cooldownMs === 'number' && data.cooldownMs > 0)
            ) {
              serverTtsCooldownUntil =
                Date.now() + Math.max(60 * 1000, data.cooldownMs ?? 5 * 60 * 1000);
            }
            prefetchedAudioRef.current.delete(cacheKey);
            return data.quotaExhausted ? { quotaExhausted: true } : null;
          }
          const resolved = {
            audioBase64: data.audioBase64,
            mimeType: data.mimeType || 'audio/wav',
          };
          if (resolvedWavAudioCache.size >= 100) {
            const oldestKey = resolvedWavAudioCache.keys().next().value;
            if (oldestKey) resolvedWavAudioCache.delete(oldestKey);
          }
          resolvedWavAudioCache.set(cacheKey, resolved);
          return resolved;
        } catch (err: unknown) {
          if (err instanceof Error && err.name !== 'AbortError') {
            console.warn('[audioEngine] /api/audio/speak fallback:', err.message);
          }
          prefetchedAudioRef.current.delete(cacheKey);
          return null;
        } finally {
          window.clearTimeout(timerId);
          externalSignal?.removeEventListener('abort', onExternalAbort);
        }
      })();

      prefetchedAudioRef.current.set(cacheKey, promise);
      return promise;
    },
    []
  );

  // English & Hindi browser speech fallback (untouched for EN & HI)
  const speakWithBrowserFallback = useCallback(
    async (
      rawText: string,
      lang: NoteLanguage,
      speedMultiplier: number,
      session: number,
      onComplete: () => void
    ) => {
      if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
        onComplete();
        return;
      }

      let voices = getSpeechVoicesSync();
      if (voices.length === 0) {
        voices = await loadSpeechVoicesFast();
      }
      if (sessionRef.current !== session) return;

      const cleanedBase = prepareBroadcastScript(rawText, lang);
      const chosenVoice =
        lang === 'hi' ? findHindiVoice(voices) : findIndianEnglishVoice(voices);
      const utteranceLang = lang === 'hi' ? 'hi-IN' : 'en-IN';
      const sentences = splitIntoNaturalSentences(cleanedBase, 150);

      if (sentences.length === 0) {
        onComplete();
        return;
      }

      if (window.speechSynthesis.speaking || window.speechSynthesis.pending) {
        window.speechSynthesis.cancel();
      }

      const speakSentence = (sIdx: number) => {
        clearSpeechSafetyTimer();
        if (sessionRef.current !== session) return;
        if (sIdx >= sentences.length) {
          activeUtteranceRef.current = null;
          onComplete();
          return;
        }

        const chunkText = sentences[sIdx];
        const utterance = new SpeechSynthesisUtterance(chunkText);
        if (chosenVoice) utterance.voice = chosenVoice;
        utterance.lang = utteranceLang;
        utterance.pitch = 1.0;
        utterance.volume = 1.0;
        utterance.rate = Number(
          Math.max(0.5, Math.min(2.0, speedMultiplier)).toFixed(2)
        );
        activeUtteranceRef.current = utterance;

        let finished = false;
        const advanceOnce = () => {
          if (finished) return;
          finished = true;
          clearSpeechSafetyTimer();
          if (sessionRef.current === session) {
            speakSentence(sIdx + 1);
          }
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
          advanceOnce();
        }, estimatedMs);

        utterance.onend = () => {
          advanceOnce();
        };
        utterance.onerror = (ev) => {
          if (sessionRef.current !== session) return;
          const errCode = (ev as { error?: string }).error;
          if (errCode === 'canceled' || errCode === 'interrupted') {
            clearSpeechSafetyTimer();
            return;
          }
          advanceOnce();
        };

        window.speechSynthesis.speak(utterance);
      };

      setAudioStatus('playing');
      speakSentence(0);
    },
    [clearSpeechSafetyTimer]
  );

  const playChunkAt = useCallback(
    async (
      startChunkIndex: number,
      segments: NarrationSegment[],
      speed: number
    ) => {
      const chunks = splitForNativeAudioChunks(segments, language);
      if (chunks.length === 0) return;

      const session = ++sessionRef.current;
      abortRef.current?.abort();
      const sessionController = new AbortController();
      abortRef.current = sessionController;
      cleanupActiveAudioNodes();
      activeBufferRef.current = null;
      bufferOffsetRef.current = 0;

      if (
        language !== 'te_en' &&
        typeof window !== 'undefined' &&
        'speechSynthesis' in window
      ) {
        if (window.speechSynthesis.speaking || window.speechSynthesis.pending) {
          window.speechSynthesis.cancel();
        }
      }

      segmentsRef.current = segments;
      chunksRef.current = chunks;
      const ctx = getGlobalAudioContext();
      const ttsTimeoutMs = GEMINI_AUDIO_TIMEOUT_MS;

      const preloadTeluguMp3Chunk = (nextIdx: number) => {
        if (language !== 'te_en' || nextIdx >= chunks.length) return;
        if (preloadedTeluguAudioRef.current?.chunkIndex === nextIdx) return;

        if (preloadedTeluguAudioRef.current) {
          const old = preloadedTeluguAudioRef.current.audio;
          old.onended = null;
          old.onerror = null;
          old.pause();
          old.src = '';
          preloadedTeluguAudioRef.current = null;
        }

        const nextUrls = getTeluguMp3Urls(chunks[nextIdx].text);
        const nextAudio = new Audio(nextUrls[0]);
        nextAudio.preload = 'auto';
        nextAudio.setAttribute('playsinline', 'true');
        nextAudio.playbackRate = playbackRateRef.current;

        const entry = { chunkIndex: nextIdx, audio: nextAudio, endpointIdx: 0 };
        nextAudio.onerror = () => {
          const nextTier = entry.endpointIdx + 1;
          if (nextTier < nextUrls.length) {
            entry.endpointIdx = nextTier;
            nextAudio.src = nextUrls[nextTier];
            nextAudio.load();
          }
        };
        nextAudio.load();
        preloadedTeluguAudioRef.current = entry;
      };

      const playTeluguMp3Chunk = (cIdx: number) => {
        if (sessionRef.current !== session) return;
        if (cIdx >= chunks.length) {
          chunkIndexRef.current = 0;
          setCurrentSegmentIndex(0);
          setAudioStatus('idle');
          return;
        }

        chunkIndexRef.current = cIdx;
        setCurrentSegmentIndex(chunks[cIdx].parentSegmentIdx);

        const urls = getTeluguMp3Urls(chunks[cIdx].text);
        let audio: HTMLAudioElement;
        let endpointIdx = 0;

        if (
          preloadedTeluguAudioRef.current &&
          preloadedTeluguAudioRef.current.chunkIndex === cIdx
        ) {
          audio = preloadedTeluguAudioRef.current.audio;
          endpointIdx = preloadedTeluguAudioRef.current.endpointIdx;
          preloadedTeluguAudioRef.current = null;
        } else {
          audio = new Audio(urls[0]);
          audio.preload = 'auto';
          audio.setAttribute('playsinline', 'true');
        }

        audio.volume = 1;
        audio.playbackRate = playbackRateRef.current;
        audioElRef.current = audio;

        let settled = false;
        const advanceNext = () => {
          if (settled || sessionRef.current !== session) return;
          settled = true;
          if (audioElRef.current) {
            audioElRef.current.onended = null;
            audioElRef.current.onerror = null;
          }
          audio.onended = null;
          audio.onerror = null;
          playTeluguMp3Chunk(cIdx + 1);
        };

        const attachAndPlay = (el: HTMLAudioElement, currentUrl: string, assignSrc: boolean) => {
          el.volume = 1;
          el.playbackRate = playbackRateRef.current;
          el.setAttribute('playsinline', 'true');
          if (assignSrc) {
            el.src = currentUrl;
            el.load();
          }
          el.onended = advanceNext;
          el.onerror = tryFallbackOrSkip;
          audioElRef.current = el;

          void el.play().catch((err) => {
            const errName = (err as { name?: string })?.name;
            if (errName === 'AbortError') return;
            if (
              errName === 'NotAllowedError' &&
              globalUnlockedAudioEl &&
              el !== globalUnlockedAudioEl
            ) {
              el.onended = null;
              el.onerror = null;
              attachAndPlay(globalUnlockedAudioEl, urls[endpointIdx], true);
              return;
            }
            tryFallbackOrSkip();
          });
        };

        const tryFallbackOrSkip = () => {
          if (settled || sessionRef.current !== session) return;
          endpointIdx += 1;
          if (endpointIdx < urls.length) {
            const activeEl = audioElRef.current ?? audio;
            attachAndPlay(activeEl, urls[endpointIdx], true);
          } else {
            advanceNext();
          }
        };

        // Preload chunk[i + 1] while chunk[i] plays for zero-gap transitions
        preloadTeluguMp3Chunk(cIdx + 1);
        setAudioStatus('playing');
        attachAndPlay(audio, urls[endpointIdx], false);
      };

      const prefetchNextChunk = (cIdx: number) => {
        if (
          language !== 'te_en' &&
          cIdx + 1 < chunks.length &&
          !sessionController.signal.aborted
        ) {
          void fetchServerAudio(
            chunks[cIdx + 1].text,
            language,
            sessionController.signal,
            ttsTimeoutMs
          );
        }
      };

      const runChunk = async (cIdx: number) => {
        if (sessionRef.current !== session) return;
        if (cIdx >= chunks.length) {
          chunkIndexRef.current = 0;
          setCurrentSegmentIndex(0);
          setAudioStatus('idle');
          return;
        }

        chunkIndexRef.current = cIdx;
        setCurrentSegmentIndex(chunks[cIdx].parentSegmentIdx);

        // Telugu uses direct HTML5 Audio MP3 TTS stream synchronously (zero speechSynthesis)
        if (language === 'te_en') {
          playTeluguMp3Chunk(cIdx);
          return;
        }

        // English & Hindi path (preserved untouched)
        setAudioStatus('loading');

        const ttsResult = await fetchServerAudio(
          chunks[cIdx].text,
          language,
          sessionController.signal,
          ttsTimeoutMs
        );

        if (sessionRef.current !== session) return;

        if (ttsResult?.audioBase64) {
          const rawBytes = base64ToUint8Array(ttsResult.audioBase64);
          let wavBytesForHtml: Uint8Array | null = null;

          if (ctx) {
            try {
              if (ctx.state === 'suspended') {
                await ctx.resume();
              }
              const { buffer, wavBytes } = await decodeAudioWithPcmFallback(
                ctx,
                rawBytes,
                ttsResult.mimeType
              );
              wavBytesForHtml = wavBytes;
              if (sessionRef.current !== session) return;
              if (ctx.state === 'running') {
                prefetchNextChunk(cIdx);
                startBufferPlayback(ctx, buffer, 0, speed, session, () => {
                  void runChunk(cIdx + 1);
                });
                return;
              }
            } catch {
              // Fall through to HTML5 Audio element
            }
          }

          try {
            const wavBytes =
              wavBytesForHtml ?? ensureWavBytes(rawBytes, ttsResult.mimeType).wavBytes;
            const blobBuffer = new ArrayBuffer(wavBytes.byteLength);
            new Uint8Array(blobBuffer).set(wavBytes);
            const blob = new Blob([blobBuffer], { type: 'audio/wav' });
            const blobUrl = URL.createObjectURL(blob);
            if (audioObjectUrlRef.current) {
              URL.revokeObjectURL(audioObjectUrlRef.current);
            }
            audioObjectUrlRef.current = blobUrl;

            const audio = globalUnlockedAudioEl ?? new Audio();
            globalUnlockedAudioEl = audio;
            audio.setAttribute('playsinline', 'true');
            audio.volume = 1;
            audio.src = blobUrl;
            audio.playbackRate = speed;
            audioElRef.current = audio;

            audio.onended = () => {
              if (sessionRef.current === session) {
                void runChunk(cIdx + 1);
              }
            };
            audio.onerror = () => {
              if (sessionRef.current !== session) return;
              void speakWithBrowserFallback(
                chunks[cIdx].text,
                language,
                speed,
                session,
                () => void runChunk(cIdx + 1)
              );
            };

            prefetchNextChunk(cIdx);
            await audio.play();
            if (sessionRef.current === session) {
              setAudioStatus('playing');
            }
            return;
          } catch {
            // Fall through to chunked browser speechSynthesis for EN/HI
          }
        }

        if (sessionRef.current !== session) return;

        await speakWithBrowserFallback(
          chunks[cIdx].text,
          language,
          speed,
          session,
          () => void runChunk(cIdx + 1)
        );
      };

      if (language === 'te_en') {
        playTeluguMp3Chunk(startChunkIndex);
        return;
      }

      await runChunk(startChunkIndex);
    },
    [
      cleanupActiveAudioNodes,
      fetchServerAudio,
      language,
      speakWithBrowserFallback,
      startBufferPlayback,
    ]
  );

  const togglePlayPause = useCallback(
    (segments: NarrationSegment[]) => {
      if (segments.length === 0) return;

      const isStartingOrResuming =
        audioStatus === 'idle' || audioStatus === 'paused';
      const ctx = unlockAudioSynchronously(
        isStartingOrResuming && language !== 'te_en'
      );

      if (audioStatus === 'playing') {
        if (ctx && bufferSourceRef.current && activeBufferRef.current) {
          const elapsed =
            (ctx.currentTime - bufferStartedAtRef.current) *
            bufferRateAtStartRef.current;
          bufferOffsetRef.current = Math.min(
            activeBufferRef.current.duration,
            bufferOffsetRef.current + Math.max(0, elapsed)
          );
          cleanupActiveAudioNodes();
          setAudioStatus('paused');
          return;
        }
        if (audioElRef.current) {
          audioElRef.current.pause();
        }
        clearSpeechSafetyTimer();
        if (
          language !== 'te_en' &&
          typeof window !== 'undefined' &&
          'speechSynthesis' in window
        ) {
          window.speechSynthesis.pause();
        }
        setAudioStatus('paused');
        return;
      }

      if (audioStatus === 'paused') {
        if (
          ctx &&
          activeBufferRef.current &&
          bufferOnCompleteRef.current
        ) {
          startBufferPlayback(
            ctx,
            activeBufferRef.current,
            bufferOffsetRef.current,
            playbackRateRef.current,
            sessionRef.current,
            bufferOnCompleteRef.current
          );
          return;
        }
        if (audioElRef.current) {
          audioElRef.current.playbackRate = playbackRateRef.current;
          void audioElRef.current
            .play()
            .then(() => {
              setAudioStatus('playing');
            })
            .catch(() => {
              void playChunkAt(
                chunkIndexRef.current,
                segments,
                playbackRateRef.current
              );
            });
          return;
        }
        if (
          language !== 'te_en' &&
          typeof window !== 'undefined' &&
          'speechSynthesis' in window &&
          window.speechSynthesis.paused
        ) {
          window.speechSynthesis.resume();
          setAudioStatus('playing');
          return;
        }
        void playChunkAt(
          chunkIndexRef.current,
          segments,
          playbackRateRef.current
        );
        return;
      }

      if (audioStatus === 'loading') {
        stop();
        return;
      }

      void playChunkAt(0, segments, playbackRateRef.current);
    },
    [
      audioStatus,
      cleanupActiveAudioNodes,
      clearSpeechSafetyTimer,
      language,
      playChunkAt,
      startBufferPlayback,
      stop,
    ]
  );

  const changeSpeed = useCallback(
    (nextSpeed: number, segments?: NarrationSegment[]) => {
      const ctx = unlockAudioSynchronously(language !== 'te_en');
      setPlaybackRate(nextSpeed);
      playbackRateRef.current = nextSpeed;

      if (ctx && bufferSourceRef.current && activeBufferRef.current) {
        const elapsed =
          (ctx.currentTime - bufferStartedAtRef.current) *
          bufferRateAtStartRef.current;
        bufferOffsetRef.current = Math.min(
          activeBufferRef.current.duration,
          bufferOffsetRef.current + Math.max(0, elapsed)
        );
        bufferStartedAtRef.current = ctx.currentTime;
        bufferRateAtStartRef.current = nextSpeed;
        bufferSourceRef.current.playbackRate.value = nextSpeed;
        return;
      }

      if (audioElRef.current) {
        audioElRef.current.playbackRate = nextSpeed;
        if (preloadedTeluguAudioRef.current) {
          preloadedTeluguAudioRef.current.audio.playbackRate = nextSpeed;
        }
        return;
      }

      if (audioStatus === 'playing') {
        const activeSegments = segments ?? segmentsRef.current;
        if (activeSegments.length > 0) {
          void playChunkAt(chunkIndexRef.current, activeSegments, nextSpeed);
        }
      }
    },
    [audioStatus, language, playChunkAt]
  );

  return {
    audioStatus,
    playbackRate,
    currentSegmentIndex,
    speechSupported,
    togglePlayPause,
    stop,
    changeSpeed,
  };
}
