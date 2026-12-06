import {
  getSupabaseClient,
  readSharedCacheFromSupabase,
  writeSharedCacheToSupabase,
} from '../lib/supabase';
import { getCached, setCached } from './cache';
import {
  getErrorMessage,
  isTransientRateOrNetworkError,
  resolveGeminiApiKey,
  runClientGeminiFallback,
} from './clientGeminiFallback';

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
 *  3. Queues concurrent AI calls (max 2 active) to eliminate 429 rate-limit collisions.
 *  4. Calls backend `/api/*` (with automatic 1.5s retry once on transient rate-limit/network/gateway errors).
 *  5. If backend `/api/*` is absent (static Cloudflare Pages deploy) or missing server key while a client key is configured,
 *     automatically executes `@google/genai` (`gemini-2.5-flash`) directly with 1.5s retry.
 *  6. Logs `error.message` and propagates `errorMessage` cleanly so callers can display the underlying reason.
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
        return { res, parsed, rawText: text };
      };

      let fetchOutcome: {
        res: Response;
        parsed: unknown;
        rawText: string;
      } | null = null;
      let fetchNetworkError: unknown = null;

      try {
        fetchOutcome = await runFetch();
        const shouldRetryFetch =
          !signal?.aborted &&
          (fetchOutcome.res.status === 429 ||
            fetchOutcome.res.status === 502 ||
            fetchOutcome.res.status === 503 ||
            fetchOutcome.res.status === 504);
        if (shouldRetryFetch) {
          console.warn(
            `[geminiService] Transient HTTP ${fetchOutcome.res.status} from ${endpoint}, retrying after ${RETRY_DELAY_MS}ms`
          );
          await sleepAbortable(RETRY_DELAY_MS, signal);
          fetchOutcome = await runFetch();
        }
      } catch (netErr: unknown) {
        if (netErr instanceof Error && netErr.name === 'AbortError') {
          throw netErr;
        }
        if (isTransientRateOrNetworkError(netErr) && !signal?.aborted) {
          console.warn(
            `[geminiService] Transient network error for ${endpoint}, retrying after ${RETRY_DELAY_MS}ms:`,
            getErrorMessage(netErr)
          );
          await sleepAbortable(RETRY_DELAY_MS, signal);
          try {
            fetchOutcome = await runFetch();
          } catch (retryErr: unknown) {
            if (retryErr instanceof Error && retryErr.name === 'AbortError') {
              throw retryErr;
            }
            fetchNetworkError = retryErr;
          }
        } else {
          fetchNetworkError = netErr;
        }
      }

      if (fetchOutcome && fetchOutcome.res.ok && fetchOutcome.parsed) {
        const valid = validatePayload(fetchOutcome.parsed);
        if (valid !== null) {
          const ts = persistValidResult(valid);
          return { data: valid, timestamp: ts, source: 'live' };
        }
        capturedErrorMessage = `Response from ${endpoint} failed payload validation.`;
      } else if (fetchOutcome) {
        const parsedErr =
          fetchOutcome.parsed &&
          typeof fetchOutcome.parsed === 'object' &&
          typeof (fetchOutcome.parsed as { error?: unknown }).error === 'string'
            ? String((fetchOutcome.parsed as { error: string }).error)
            : '';
        capturedErrorMessage =
          parsedErr ||
          `HTTP ${fetchOutcome.res.status} (${fetchOutcome.res.statusText || 'Backend unavailable'})`;
      } else if (fetchNetworkError) {
        capturedErrorMessage = getErrorMessage(fetchNetworkError);
      }

      // If no backend server handled `/api/*` (e.g. Cloudflare Pages static hosting returning 404/405/HTML)
      // OR backend lacks a server key while client key is configured, execute direct `@google/genai` (`gemini-2.5-flash`).
      const clientApiKey = resolveGeminiApiKey();
      const isStaticHostOrNoBackend =
        !fetchOutcome ||
        fetchOutcome.parsed === null ||
        fetchOutcome.res.status === 404 ||
        fetchOutcome.res.status === 405 ||
        capturedErrorMessage.toLowerCase().includes('gemini_api_key is missing') ||
        capturedErrorMessage.toLowerCase().includes('gemini_api_key is not configured');

      if (isStaticHostOrNoBackend && clientApiKey && !signal?.aborted) {
        try {
          const directRaw = await runClientGeminiFallback(endpoint, body, signal);
          const validDirect = validatePayload(directRaw);
          if (validDirect !== null) {
            const ts = persistValidResult(validDirect);
            return { data: validDirect, timestamp: ts, source: 'live' };
          }
          capturedErrorMessage = `Direct Gemini response for ${endpoint} did not match expected schema.`;
        } catch (directErr: unknown) {
          if (directErr instanceof Error && directErr.name === 'AbortError') {
            throw directErr;
          }
          capturedErrorMessage = getErrorMessage(directErr);
          console.error(
            `[geminiService] Direct Gemini fallback failed for ${endpoint}:`,
            capturedErrorMessage
          );
        }
      } else if (isStaticHostOrNoBackend && !clientApiKey) {
        capturedErrorMessage = `API endpoint ${endpoint} is unavailable on this host (${capturedErrorMessage || 'no backend'}) and VITE_GEMINI_API_KEY / GEMINI_API_KEY is not configured.`;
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
