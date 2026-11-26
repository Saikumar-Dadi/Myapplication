import { getSupabaseClient } from '../lib/supabase';

const inFlightClientRequests = new Map<string, Promise<unknown>>();

export const PROD_CACHE_VERSION = 'v7_prod_stable';

/**
 * Prevents duplicate concurrent API requests when users switch tabs or tap buttons rapidly.
 */
export function dedupeClientRequest<T>(
  dedupeKey: string,
  fn: () => Promise<T>
): Promise<T> {
  const existing = inFlightClientRequests.get(dedupeKey);
  if (existing) {
    return existing as Promise<T>;
  }

  const promise = fn().finally(() => {
    inFlightClientRequests.delete(dedupeKey);
  });

  inFlightClientRequests.set(dedupeKey, promise);
  return promise;
}

/**
 * Reads shared cached_content directly from Supabase (<100ms) before any Gemini API call.
 */
export async function readCloudCache<T>(cacheKey: string): Promise<T | null> {
  try {
    const client = await getSupabaseClient();
    if (!client) return null;

    const { data, error } = await client
      .from('cached_content')
      .select('*')
      .eq('cache_key', cacheKey)
      .maybeSingle();

    if (error || !data) return null;
    const row = data as Record<string, unknown>;
    const payload = row.content ?? row.data ?? row.payload;
    if (payload && typeof payload === 'object') {
      return payload as T;
    }
    return null;
  } catch {
    return null;
  }
}

/**
 * Persists generated content into Supabase cached_content so future opens load instantly.
 */
export async function writeCloudCache(
  cacheKey: string,
  payload: unknown,
  contentType: 'study_plan' | 'learn_note' | 'current_affairs' | 'test_series'
): Promise<void> {
  try {
    const client = await getSupabaseClient();
    if (!client) return;

    const { error } = await client.from('cached_content').upsert(
      {
        cache_key: cacheKey,
        content: payload,
        content_type: contentType,
        updated_at: new Date().toISOString(),
      },
      { onConflict: 'cache_key' }
    );

    if (error) {
      const retry = await client.from('cached_content').upsert(
        {
          cache_key: cacheKey,
          content: payload,
        },
        { onConflict: 'cache_key' }
      );
      if (retry.error) {
        await client.from('cached_content').upsert(
          {
            cache_key: cacheKey,
            data: payload,
          },
          { onConflict: 'cache_key' }
        );
      }
    }
  } catch {
    // Non-fatal: localStorage cache and UI stay unaffected
  }
}
