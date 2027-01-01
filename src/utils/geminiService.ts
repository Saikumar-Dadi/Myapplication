import type { SupabaseClient } from '@supabase/supabase-js';
import {
  getSupabaseClient,
  readSharedCacheFromSupabase,
  writeSharedCacheToSupabase,
} from '../lib/supabase';
import { getCached, setCached } from './cache';

const DEFAULT_API_TIMEOUT_MS = 55_000;
const EXTENDED_API_TIMEOUT_MS = 75_000;

function resolveServerTimeoutMs(endpoint: string): number {
  const clean = endpoint.replace(/^\/?(api\/)?/, '');
  if (
    clean.startsWith('test-series/') ||
    clean.startsWith('pyq/') ||
    clean.startsWith('learn/')
  ) {
    return EXTENDED_API_TIMEOUT_MS;
  }
  return DEFAULT_API_TIMEOUT_MS;
}

export async function postServerApi<T = unknown>(
  endpoint: string,
  body: Record<string, unknown>,
  opts?: {
    accessToken?: string | null;
    signal?: AbortSignal;
    timeoutMs?: number;
  }
): Promise<T> {
  const cleanEndpoint = endpoint.replace(/^\/?(api\/)?/, '');
  const timeoutMs = opts?.timeoutMs ?? resolveServerTimeoutMs(cleanEndpoint);
  const controller = new AbortController();
  let timedOut = false;

  const timer = setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, timeoutMs);

  const onExternalAbort = () => {
    controller.abort();
  };

  if (opts?.signal) {
    if (opts.signal.aborted) {
      clearTimeout(timer);
      throw new DOMException('Aborted', 'AbortError');
    }
    opts.signal.addEventListener('abort', onExternalAbort, { once: true });
  }

  try {
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
    };
    if (opts?.accessToken) {
      headers.Authorization = `Bearer ${opts.accessToken}`;
    }

    const res = await fetch(`/api/${cleanEndpoint}`, {
      method: 'POST',
      headers,
      body: JSON.stringify(body),
      signal: controller.signal,
    });

    const rawText = await res.text();
    const trimmed = rawText.trim();
    let parsed: unknown = null;

    if (trimmed) {
      try {
        parsed = JSON.parse(trimmed);
      } catch {
        if (!res.ok) {
          throw new Error(`HTTP ${res.status}: ${trimmed.slice(0, 180)}`);
        }
        throw new Error(
          `JSON Parse Error from /api/${cleanEndpoint} (HTTP ${res.status}): ${trimmed.slice(0, 120)}`
        );
      }
    }

    if (!res.ok) {
      const serverErr =
        parsed &&
        typeof parsed === 'object' &&
        typeof (parsed as { error?: unknown }).error === 'string'
          ? String((parsed as { error: string }).error).trim()
          : res.statusText || 'Request failed';
      const formattedErr = /^HTTP\s+\d{3}\b/i.test(serverErr)
        ? serverErr
        : `HTTP ${res.status}: ${serverErr}`;
      throw new Error(formattedErr);
    }

    return parsed as T;
  } catch (err: unknown) {
    if (timedOut) {
      throw new Error(`Timeout: Request timed out after ${timeoutMs}ms`);
    }
    if (opts?.signal?.aborted) {
      throw new DOMException('Aborted', 'AbortError');
    }
    throw err;
  } finally {
    clearTimeout(timer);
    opts?.signal?.removeEventListener('abort', onExternalAbort);
  }
}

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

export const PROD_CACHE_VERSION = 'v16_prod_trilingual';
export const LEARN_CACHE_VERSION = 'v25_full_textbook_mastery';
export const DAILY_CA_CACHE_VERSION = 'v23_real_events_trilingual';
export const TELUGU_CACHE_VERSION = 'v17_pure_telugu';
export const TRILINGUAL_CACHE_VERSION = 'v16_prod_trilingual';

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

export interface ReliableClientAIOptions<T> {
  cacheKey: string;
  cloudCacheKey?: string;
  readCloudCache?: (client: SupabaseClient) => Promise<unknown | null>;
  writeCloudCache?: (client: SupabaseClient, valid: T) => Promise<void>;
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
  timeoutMs?: number;
  validatePayload: (raw: unknown) => T | null;
  fallbackValue: () => T;
}

/**
 * Centralized client-side AI request orchestrator:
 *  1. Checks localStorage & Supabase cache FIRST (0.1s instant load, zero API quota).
 *  2. Deduplicates rapid simultaneous clicks on identical cache keys.
 *  3. Queues concurrent AI calls (max 2 active) to prevent burst rate-limit collisions.
 *  4. Makes at most 1 single Gemini request per user action (no retry loops).
 *  5. Logs error.message and propagates errorMessage cleanly so callers can display it.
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
    readCloudCache,
    writeCloudCache,
    contentType = 'learn_note',
    endpoint,
    body,
    forceRefresh = false,
    accessToken,
    signal,
    timeoutMs,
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

    if (readCloudCache || cloudCacheKey) {
      try {
        const client = await getSupabaseClient();
        if (client) {
          const cloudData = readCloudCache
            ? await readCloudCache(client)
            : await readSharedCacheFromSupabase<unknown>(client, cloudCacheKey!);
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
    if (writeCloudCache || cloudCacheKey) {
      void getSupabaseClient().then((client) => {
        if (!client) return;
        if (writeCloudCache) {
          void writeCloudCache(client, valid);
        } else if (cloudCacheKey) {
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
      const outcome = await postServerApi<unknown>(
        endpoint,
        { ...body, forceRefresh },
        { accessToken, signal, timeoutMs }
      );

      if (outcome) {
        const parsedErr =
          typeof outcome === 'object' &&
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
    endpoint: 'translate/section',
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
