import {
  getSupabaseClient,
  readSharedCacheFromSupabase,
  writeSharedCacheToSupabase,
} from '../lib/supabase';
import { getCached, setCached } from './cache';

function getErrorMessage(err: unknown): string {
  if (err instanceof Error) return err.message || err.name;
  if (typeof err === 'string') return err;
  if (err && typeof err === 'object') {
    const rec = err as Record<string, unknown>;
    if (typeof rec.error === 'string') return rec.error;
    if (typeof rec.message === 'string') return rec.message;
    try {
      return JSON.stringify(err);
    } catch {
      return String(err);
    }
  }
  return String(err ?? 'Unknown error');
}

function isTransientRateOrNetworkError(err: unknown): boolean {
  const status = (err as { status?: number })?.status;
  const msg = getErrorMessage(err).toLowerCase();
  return (
    status === 429 ||
    status === 502 ||
    status === 503 ||
    status === 504 ||
    msg.includes('429') ||
    msg.includes('resource_exhausted') ||
    msg.includes('rate limit') ||
    msg.includes('quota') ||
    msg.includes('network') ||
    msg.includes('failed to fetch') ||
    msg.includes('fetch failed') ||
    msg.includes('load failed') ||
    msg.includes('timed out') ||
    msg.includes('502') ||
    msg.includes('503') ||
    msg.includes('504') ||
    msg.includes('unavailable') ||
    msg.includes('overloaded')
  );
}

export const PROD_CACHE_VERSION = 'v16_prod_trilingual';
export const LEARN_CACHE_VERSION = 'v25_full_textbook_mastery';
export const DAILY_CA_CACHE_VERSION = 'v23_real_events_trilingual';
export const TELUGU_CACHE_VERSION = 'v17_pure_telugu';
export const TRILINGUAL_CACHE_VERSION = 'v16_prod_trilingual';

const RETRY_DELAY_MS = 1500;
const inFlightClientRequests = new Map<string, Promise<unknown>>();
const MAX_CONCURRENT_REQUESTS = 2;
let activeCount = 0;
const waitQueue: Array<() => void> = [];

async function acquireSlot(): Promise<void> {
  if (activeCount < MAX_CONCURRENT_REQUESTS) {
    activeCount += 1;
    return;
  }
  await new Promise<void>((resolve) => {
    waitQueue.push(() => {
      activeCount += 1;
      resolve();
    });
  });
}

function releaseSlot(): void {
  activeCount = Math.max(0, activeCount - 1);
  const next = waitQueue.shift();
  if (next) next();
}

function sleepAbortable(ms: number, signal?: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) {
      reject(new DOMException('Aborted', 'AbortError'));
      return;
    }
    const timer = window.setTimeout(() => {
      signal?.removeEventListener('abort', onAbort);
      resolve();
    }, ms);
    const onAbort = () => {
      window.clearTimeout(timer);
      reject(new DOMException('Aborted', 'AbortError'));
    };
    signal?.addEventListener('abort', onAbort, { once: true });
  });
}

export interface ReliableClientAIOptions<T> {
  cacheKey: string;
  cloudCacheKey?: string;
  contentType?:
    | 'learn_note'
    | 'current_affairs'
    | 'study_plan'
    | 'test_series'
    | 'translation';
  endpoint: string;
  body: Record<string, unknown>;
  forceRefresh?: boolean;
  accessToken?: string | null;
  signal?: AbortSignal;
  validatePayload: (raw: unknown) => T | null;
  fallbackValue: () => T;
}

/**
 * Centralized client-side AI request orchestrator:
 *  1. Checks localStorage & Supabase `cached_content` FIRST.
 *  2. Deduplicates rapid simultaneous clicks on identical cache keys.
 *  3. Queues concurrent AI calls (max 2 active) to minimize rate-limit collisions.
 *  4. Calls backend `/api/*` endpoint (with automatic 1.5s retry once on transient errors).
 *  5. Logs `error.message` and propagates `errorMessage` cleanly so callers can display the underlying reason.
 */
export async function generateReliableAI<T>(
  opts: ReliableClientAIOptions<T>
): Promise<{
  data: T;
  timestamp: number;
  source: 'local' | 'supabase' | 'live' | 'builtin';
  errorMessage?: string;
}> {
  const {
    cacheKey,
    cloudCacheKey,
    contentType = 'learn_note',
    endpoint,
    body,
    forceRefresh = false,
    accessToken,
    signal,
    validatePayload,
    fallbackValue,
  } = opts;

  if (!forceRefresh) {
    const localHit = getCached<T>(cacheKey);
    if (localHit?.data !== undefined) {
      const valid = validatePayload(localHit.data);
      if (valid !== null) {
        return { data: valid, timestamp: localHit.timestamp, source: 'local' };
      }
    }

    if (cloudCacheKey) {
      try {
        const client = await getSupabaseClient();
        if (client) {
          const cloudData = await readSharedCacheFromSupabase<unknown>(
            client,
            cloudCacheKey
          );
          const validCloud = cloudData ? validatePayload(cloudData) : null;
          if (validCloud !== null) {
            const ts = setCached(cacheKey, validCloud);
            return { data: validCloud, timestamp: ts, source: 'supabase' };
          }
        }
      } catch {
        // Continue to live Gemini execution seamlessly
      }
    }
  }

  const dedupeKey = `${endpoint}::${cacheKey}::${forceRefresh ? 'refresh' : 'std'}`;
  const existing = inFlightClientRequests.get(dedupeKey);
  if (existing) {
    return existing as Promise<{
      data: T;
      timestamp: number;
      source: 'local' | 'supabase' | 'live' | 'builtin';
      errorMessage?: string;
    }>;
  }

  const persistValidResult = (valid: T): number => {
    const ts = setCached(cacheKey, valid);
    if (cloudCacheKey) {
      void getSupabaseClient().then((client) => {
        if (client) {
          void writeSharedCacheToSupabase(
            client,
            cloudCacheKey,
            valid,
            contentType
          );
        }
      });
    }
    return ts;
  };

  const task = (async (): Promise<{
    data: T;
    timestamp: number;
    source: 'local' | 'supabase' | 'live' | 'builtin';
    errorMessage?: string;
  }> => {
    await acquireSlot();
    let capturedErrorMessage = '';

    try {
      const cleanToken = accessToken ? accessToken.replace(/[\r\n]+/g, '').trim() : '';
      const headers: Record<string, string> = {
        'Content-Type': 'application/json',
        ...(cleanToken ? { Authorization: `Bearer ${cleanToken}` } : {}),
      };

      const runFetch = () =>
        fetch(endpoint, {
          method: 'POST',
          headers,
          body: JSON.stringify({ ...body, forceRefresh }),
          signal,
        });

      let response: Response | null = null;
      let fetchError: unknown = null;

      try {
        response = await runFetch();
        if (
          !response.ok &&
          (response.status === 429 ||
            response.status === 502 ||
            response.status === 503 ||
            response.status === 504) &&
          !signal?.aborted
        ) {
          console.warn(
            `[geminiService] HTTP ${response.status} on ${endpoint}, retrying after ${RETRY_DELAY_MS}ms...`
          );
          await sleepAbortable(RETRY_DELAY_MS, signal);
          response = await runFetch();
        }
      } catch (err: unknown) {
        if (err instanceof Error && err.name === 'AbortError') {
          throw err;
        }
        if (isTransientRateOrNetworkError(err) && !signal?.aborted) {
          console.warn(
            `[geminiService] Transient network error for ${endpoint}, retrying after ${RETRY_DELAY_MS}ms:`,
            getErrorMessage(err)
          );
          await sleepAbortable(RETRY_DELAY_MS, signal);
          try {
            response = await runFetch();
          } catch (retryErr: unknown) {
            if (retryErr instanceof Error && retryErr.name === 'AbortError') {
              throw retryErr;
            }
            fetchError = retryErr;
          }
        } else {
          fetchError = err;
        }
      }

      if (response && !fetchError) {
        const rawText = await response.text().catch(() => '');
        let outcome: unknown = null;
        try {
          outcome = rawText ? JSON.parse(rawText) : null;
        } catch {
          outcome = null;
        }

        if (response.ok && outcome && typeof outcome === 'object') {
          const parsedErr =
            typeof (outcome as { error?: unknown }).error === 'string'
              ? String((outcome as { error: string }).error)
              : '';
          if (parsedErr) {
            capturedErrorMessage = parsedErr;
          } else {
            const valid = validatePayload(outcome);
            if (valid !== null) {
              const ts = persistValidResult(valid);
              return { data: valid, timestamp: ts, source: 'live' };
            }
            capturedErrorMessage = `Response from ${endpoint} failed payload validation.`;
          }
        } else {
          const parsedErr =
            outcome &&
            typeof outcome === 'object' &&
            typeof (outcome as { error?: unknown }).error === 'string'
              ? String((outcome as { error: string }).error)
              : '';
          capturedErrorMessage =
            parsedErr ||
            (rawText && !rawText.trim().startsWith('<') ? rawText.slice(0, 240) : '') ||
            `HTTP ${response.status} from ${endpoint}`;
        }
      } else if (fetchError) {
        capturedErrorMessage = getErrorMessage(fetchError);
      }
    } catch (err: unknown) {
      if (err instanceof Error && err.name === 'AbortError') {
        throw err;
      }
      capturedErrorMessage = getErrorMessage(err);
    } finally {
      releaseSlot();
    }

    if (capturedErrorMessage) {
      console.error(`[geminiService] ${endpoint} failed:`, capturedErrorMessage);
    }

    return {
      data: fallbackValue(),
      timestamp: Date.now(),
      source: 'builtin',
      ...(capturedErrorMessage ? { errorMessage: capturedErrorMessage } : {}),
    };
  })().finally(() => {
    if (inFlightClientRequests.get(dedupeKey) === task) {
      inFlightClientRequests.delete(dedupeKey);
    }
  });

  inFlightClientRequests.set(dedupeKey, task);
  return task;
}

export function hasGenuineTeluguScript(text: string): boolean {
  if (!text) return false;
  const teluguMatches = text.match(/[\u0C00-\u0C7F]/g);
  return Boolean(teluguMatches && teluguMatches.length >= 6);
}

export function hasGenuineHindiScript(text: string): boolean {
  if (!text) return false;
  const hindiMatches = text.match(/[\u0900-\u097F]/g);
  return Boolean(hindiMatches && hindiMatches.length >= 6);
}

export function hasTargetLanguageScript(
  text: string,
  lang: 'en' | 'te_en' | 'hi'
): boolean {
  if (lang === 'te_en') return hasGenuineTeluguScript(text);
  if (lang === 'hi') return hasGenuineHindiScript(text);
  return Boolean(text && text.trim().length > 0);
}

/**
 * Translates any structured section/chunk (accordion block, news array, test questions,
 * study plan tasks, or video notes) into Telugu Akademi Telugu ('te_en') or
 * UPSC Drishti/Laxmikanth standard Hindi ('hi') cached under `_v16_prod_trilingual`.
 */
export async function translateSectionToLanguage<T>(params: {
  cacheKey: string;
  sectionName: string;
  payload: T;
  targetLanguage: 'te_en' | 'hi';
  accessToken?: string | null;
}): Promise<T> {
  const { cacheKey, sectionName, payload, targetLanguage, accessToken } = params;
  const langTag = targetLanguage === 'hi' ? 'hi' : 'te';
  const langVersion =
    targetLanguage === 'te_en' ? TELUGU_CACHE_VERSION : TRILINGUAL_CACHE_VERSION;
  const fullLocalKey = `sankalp_${langTag}_chunk_${cacheKey}_${langVersion}`;
  const fullCloudKey = `${langTag}_chunk_${cacheKey}_${langVersion}`;

  const result = await generateReliableAI<{ translated: T }>({
    cacheKey: fullLocalKey,
    cloudCacheKey: fullCloudKey,
    contentType: 'translation',
    endpoint: '/api/translate/section',
    body: {
      sectionName,
      cacheKey: fullCloudKey,
      targetLanguage,
      payload,
    },
    accessToken,
    validatePayload: (raw) => {
      if (!raw || typeof raw !== 'object') return null;
      const obj = raw as Record<string, unknown>;
      const candidate = obj.translated ?? obj;
      if (candidate && typeof candidate === 'object') {
        const serialized = JSON.stringify(candidate);
        if (hasTargetLanguageScript(serialized, targetLanguage)) {
          return { translated: candidate as T };
        }
      }
      return null;
    },
    fallbackValue: () => ({ translated: payload }),
  });

  return result.data.translated;
}

export async function translateSectionToTelugu<T>(params: {
  cacheKey: string;
  sectionName: string;
  payload: T;
  accessToken?: string | null;
}): Promise<T> {
  return translateSectionToLanguage<T>({
    ...params,
    targetLanguage: 'te_en',
  });
}
