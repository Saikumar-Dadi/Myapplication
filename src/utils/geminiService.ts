import {
  getSupabaseClient,
  readSharedCacheFromSupabase,
  writeSharedCacheToSupabase,
} from '../lib/supabase';
import { getCached, setCached } from './cache';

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
 *  1. Checks localStorage & Supabase `cached_content` (`_v8_all_exams_prod` / `_te_v8`) FIRST.
 *  2. Deduplicates rapid simultaneous clicks on identical cache keys.
 *  3. Queues concurrent AI calls (max 2 active) to eliminate 429 rate-limit collisions.
 *  4. Automatically retries once on transient gateway HTML/502/504 responses.
 *  5. Saves valid responses to both localStorage and Supabase `cached_content`.
 *  6. Smoothly returns comprehensive built-in fallback data with zero error banners if offline.
 */
export async function generateReliableAI<T>(
  opts: ReliableClientAIOptions<T>
): Promise<{ data: T; timestamp: number; source: 'local' | 'supabase' | 'live' | 'builtin' }> {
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
        // Continue to API fetch seamlessly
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
    }>;
  }

  const task = (async (): Promise<{
    data: T;
    timestamp: number;
    source: 'local' | 'supabase' | 'live' | 'builtin';
  }> => {
    await acquireSlot();
    try {
      const cleanToken = accessToken
        ? accessToken.replace(/[\r\n]+/g, '').trim()
        : '';

      const runFetch = async () => {
        const res = await fetch(endpoint, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            ...(cleanToken ? { Authorization: `Bearer ${cleanToken}` } : {}),
          },
          body: JSON.stringify({ ...body, forceRefresh }),
          signal,
        });
        const text = await res.text();
        let parsed: unknown = null;
        try {
          parsed = JSON.parse(text);
        } catch {
          parsed = null;
        }
        return { res, parsed };
      };

      let { res, parsed } = await runFetch();
      if ((!parsed || res.status === 502 || res.status === 504) && !signal?.aborted) {
        await new Promise((r) => window.setTimeout(r, 450));
        ({ res, parsed } = await runFetch());
      }

      if (res.ok && parsed) {
        const valid = validatePayload(parsed);
        if (valid !== null) {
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
          return { data: valid, timestamp: ts, source: 'live' };
        }
      }
    } catch (err: unknown) {
      if (err instanceof Error && err.name === 'AbortError') {
        throw err;
      }
      console.warn(`[geminiService] Silent fallback for ${endpoint}:`, err);
    } finally {
      releaseSlot();
    }

    return {
      data: fallbackValue(),
      timestamp: Date.now(),
      source: 'builtin',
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
