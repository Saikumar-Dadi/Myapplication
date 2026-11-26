export const FRIENDLY_AI_BUSY_MESSAGE =
  'Please try again in a moment.';

export const FRIENDLY_QUOTA_WAIT_MESSAGE =
  'Please try again in a moment.';

/**
 * Ensures raw JSON strings (e.g. `{"error":{"code":503...}}`) or internal stack messages
 * are never displayed directly to learners in alert banners.
 */
export function sanitizeUserErrorMessage(rawError: unknown): string {
  const raw =
    rawError instanceof Error
      ? rawError.message
      : typeof rawError === 'string'
      ? rawError
      : '';
  const trimmed = raw.trim();
  if (!trimmed) return FRIENDLY_AI_BUSY_MESSAGE;

  const lower = trimmed.toLowerCase();

  // Catch raw JSON payloads, status codes, network/model/parse errors
  const looksTechnical =
    trimmed.startsWith('{') ||
    trimmed.startsWith('[') ||
    lower.includes('{"error"') ||
    lower.includes('"status"') ||
    lower.includes('"code":') ||
    lower.includes('503') ||
    lower.includes('429') ||
    lower.includes('502') ||
    lower.includes('500') ||
    lower.includes('unavailable') ||
    lower.includes('high demand') ||
    lower.includes('resource_exhausted') ||
    lower.includes('quota') ||
    lower.includes('rate limit') ||
    lower.includes('server busy') ||
    lower.includes('failed to fetch') ||
    lower.includes('load failed') ||
    lower.includes('networkerror') ||
    lower.includes('expected pattern') ||
    lower.includes('unexpected token') ||
    lower.includes('not valid json') ||
    lower.includes('syntaxerror') ||
    lower.includes('timed out') ||
    lower.includes('timeout') ||
    lower.includes('504') ||
    lower.includes('gateway') ||
    lower.includes('could not parse') ||
    lower.includes('gemini') ||
    lower.includes('model returned');

  if (looksTechnical) {
    return FRIENDLY_AI_BUSY_MESSAGE;
  }

  return trimmed;
}
