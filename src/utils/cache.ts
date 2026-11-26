export interface CachedPayload<T> {
  data: T;
  timestamp: number;
}

export function getCached<T>(key: string): CachedPayload<T> | null {
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as CachedPayload<T>;
    if (
      parsed &&
      typeof parsed === 'object' &&
      'data' in parsed &&
      typeof parsed.timestamp === 'number'
    ) {
      return parsed;
    }
    return null;
  } catch {
    return null;
  }
}

export function setCached<T>(key: string, data: T): number {
  const timestamp = Date.now();
  try {
    const payload: CachedPayload<T> = { data, timestamp };
    window.localStorage.setItem(key, JSON.stringify(payload));
  } catch {
    // Ignore storage quota errors gracefully
  }
  return timestamp;
}

export function removeCached(key: string): void {
  try {
    window.localStorage.removeItem(key);
  } catch {
    // Ignore storage errors gracefully
  }
}

export function formatCacheTimestamp(ts: number | null): string {
  if (!ts) return '';
  const diffSec = Math.max(0, Math.floor((Date.now() - ts) / 1000));
  if (diffSec < 60) return 'Saved just now';
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `Saved ${diffMin}m ago`;
  const diffHrs = Math.floor(diffMin / 60);
  if (diffHrs < 24) return `Saved ${diffHrs}h ago`;
  return `Saved ${new Date(ts).toLocaleDateString('en-IN', {
    day: 'numeric',
    month: 'short',
  })}`;
}
