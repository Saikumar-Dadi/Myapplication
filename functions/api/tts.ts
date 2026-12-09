interface PagesFunctionContext {
  request: Request;
}

const ALLOWED_TTS_LANGS = new Set(['te', 'hi', 'en']);
const TTS_FETCH_TIMEOUT_MS = 15000;
const STANDARD_USER_AGENT =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36';

function normalizeTtsLang(rawLang: string | null): string | null {
  const cleaned = (rawLang || 'en').trim().toLowerCase();
  if (cleaned === 'te_en') return 'te';
  return ALLOWED_TTS_LANGS.has(cleaned) ? cleaned : null;
}

export async function onRequestOptions(): Promise<Response> {
  return new Response(null, {
    status: 204,
    headers: {
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Methods': 'GET, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type',
      'Cache-Control': 'public, max-age=86400',
    },
  });
}

export async function onRequestGet(
  context: PagesFunctionContext
): Promise<Response> {
  const url = new URL(context.request.url);
  const lang = normalizeTtsLang(url.searchParams.get('lang'));
  if (!lang) {
    return new Response('Unsupported TTS language. Use te, hi, or en.', {
      status: 400,
      headers: { 'Cache-Control': 'no-store' },
    });
  }

  const text = (url.searchParams.get('text') || '').trim().slice(0, 200);
  if (!text) {
    return new Response('Missing text query parameter.', {
      status: 400,
      headers: { 'Cache-Control': 'no-store' },
    });
  }

  const upstreamUrl = `https://translate.googleapis.com/translate_tts?ie=UTF-8&client=gtx&tl=${lang}&q=${encodeURIComponent(
    text
  )}`;

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), TTS_FETCH_TIMEOUT_MS);

  try {
    const upstreamRes = await fetch(upstreamUrl, {
      method: 'GET',
      signal: controller.signal,
      headers: {
        'User-Agent': STANDARD_USER_AGENT,
        Accept: 'audio/mpeg, audio/*;q=0.9, */*;q=0.8',
        Referer: 'https://translate.google.com/',
      },
    });

    if (!upstreamRes.ok) {
      return new Response('Upstream TTS request failed.', {
        status: 502,
        headers: { 'Cache-Control': 'no-store' },
      });
    }

    const contentType = (
      upstreamRes.headers.get('content-type') || ''
    ).toLowerCase();
    if (
      contentType.includes('text/html') ||
      contentType.includes('application/json')
    ) {
      return new Response('Upstream returned non-audio response.', {
        status: 502,
        headers: { 'Cache-Control': 'no-store' },
      });
    }

    const audioBuffer = await upstreamRes.arrayBuffer();
    if (audioBuffer.byteLength < 128) {
      return new Response('Upstream returned empty audio.', {
        status: 502,
        headers: { 'Cache-Control': 'no-store' },
      });
    }

    const firstByte = new Uint8Array(audioBuffer)[0];
    if (firstByte === 0x3c || firstByte === 0x7b) {
      return new Response('Upstream returned invalid audio payload.', {
        status: 502,
        headers: { 'Cache-Control': 'no-store' },
      });
    }

    return new Response(audioBuffer, {
      status: 200,
      headers: {
        'Content-Type': 'audio/mpeg',
        'Cache-Control': 'public, max-age=86400',
        'Access-Control-Allow-Origin': '*',
      },
    });
  } catch (err: unknown) {
    const isAbort = err instanceof Error && err.name === 'AbortError';
    return new Response(
      isAbort ? 'TTS upstream timed out.' : 'TTS proxy request failed.',
      {
        status: isAbort ? 504 : 502,
        headers: { 'Cache-Control': 'no-store' },
      }
    );
  } finally {
    clearTimeout(timeoutId);
  }
}
