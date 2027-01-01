export const FRIENDLY_AI_BUSY_MESSAGE = 'Unknown error (empty response).';

export const FRIENDLY_QUOTA_WAIT_MESSAGE = '429 Rate Limit: Quota exceeded.';

function redactSecrets(text: string): string {
  return text
    .replace(/AIza[0-9A-Za-z_-]{20,}/g, '[REDACTED_KEY]')
    .replace(/Bearer\s+[A-Za-z0-9._~+/=-]{16,}/gi, 'Bearer [REDACTED]')
    .replace(/([?&](?:key|api_key|token)=)[^&\s"']+/gi, '$1[REDACTED]');
}

function tryFormatJsonError(trimmed: string): string | null {
  if (!trimmed.startsWith('{') && !trimmed.startsWith('[')) return null;
  try {
    const parsed = JSON.parse(trimmed) as {
      error?: string | { code?: number; status?: string; message?: string };
      message?: string;
      status?: number | string;
    };
    if (parsed && typeof parsed === 'object') {
      if (typeof parsed.error === 'string' && parsed.error.trim()) {
        return parsed.error.trim();
      }
      if (parsed.error && typeof parsed.error === 'object') {
        const code = parsed.error.code;
        const status = parsed.error.status;
        const msg = parsed.error.message || parsed.message || '';
        const prefix = code ? `HTTP ${code}${status ? ` (${status})` : ''}` : status || 'API Error';
        return msg ? `${prefix}: ${msg}` : prefix;
      }
      if (typeof parsed.message === 'string' && parsed.message.trim()) {
        return parsed.status ? `HTTP ${parsed.status}: ${parsed.message.trim()}` : parsed.message.trim();
      }
    }
  } catch {
    // Not valid JSON; fall through to raw string formatting
  }
  return null;
}

/**
 * Formats error strings cleanly for on-screen diagnostics (preserving HTTP status codes,
 * 429 Rate Limit, Timeout, and JSON Parse Error details) while redacting any API keys/tokens.
 */
export function sanitizeUserErrorMessage(rawError: unknown): string {
  const raw =
    rawError instanceof Error
      ? rawError.message
      : typeof rawError === 'string'
      ? rawError
      : '';
  const cleaned = redactSecrets(raw.replace(/\s+/g, ' ').trim());
  if (!cleaned) return FRIENDLY_AI_BUSY_MESSAGE;

  const formattedJson = tryFormatJsonError(cleaned);
  const candidate = redactSecrets((formattedJson || cleaned).trim());
  const lower = candidate.toLowerCase();

  if (
    (lower.includes('429') || lower.includes('resource_exhausted') || lower.includes('quota')) &&
    !lower.includes('rate limit')
  ) {
    return `429 Rate Limit: ${candidate}`.slice(0, 260);
  }
  if (
    (lower.includes('timed out') || lower.includes('timeout') || lower.includes('504')) &&
    !lower.startsWith('timeout')
  ) {
    return `Timeout: ${candidate}`.slice(0, 260);
  }
  if (
    (lower.includes('unexpected token') ||
      lower.includes('not valid json') ||
      lower.includes('invalid json') ||
      lower.includes('could not parse') ||
      lower.includes('could not extract') ||
      lower.includes('syntaxerror')) &&
    !lower.includes('json parse error')
  ) {
    return `JSON Parse Error: ${candidate}`.slice(0, 260);
  }

  return candidate.slice(0, 260);
}

