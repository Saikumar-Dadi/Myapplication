interface PagesEnv {
  GEMINI_API_KEY?: string;
  VITE_GEMINI_API_KEY?: string;
}

interface PagesFunctionContext {
  request: Request;
  env?: PagesEnv;
}

interface RssHeadline {
  title: string;
  link: string;
  description: string;
  sourceName: string;
}

const MODEL_CANDIDATES = [
  'gemini-3.5-flash-lite',
  'gemini-3.6-flash',
  'gemini-3.5-flash',
  'gemini-3.1-flash-lite',
];

const RSS_FEEDS = [
  {
    sourceName: 'The Hindu',
    rssUrl: 'https://www.thehindu.com/news/national/feeder/default.rss',
  },
  {
    sourceName: 'The Indian Express',
    rssUrl: 'https://indianexpress.com/section/india/feed/',
  },
];

const JSON_HEADERS = {
  'Content-Type': 'application/json',
  'Access-Control-Allow-Origin': '*',
  'Cache-Control': 'no-store',
};

function stripHtml(input: string): string {
  return input
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/\s+/g, ' ')
    .trim();
}

async function fetchRssHeadlines(): Promise<RssHeadline[]> {
  const results: RssHeadline[] = [];
  await Promise.allSettled(
    RSS_FEEDS.map(async (feed) => {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 7000);
      try {
        const apiUrl = `https://api.rss2json.com/v1/api.json?rss_url=${encodeURIComponent(feed.rssUrl)}`;
        const res = await fetch(apiUrl, { signal: controller.signal });
        if (!res.ok) return;
        const data = (await res.json()) as {
          items?: Array<{ title?: string; link?: string; description?: string }>;
        };
        if (Array.isArray(data.items)) {
          for (const it of data.items.slice(0, 6)) {
            const title = stripHtml(String(it.title || ''));
            if (title.length < 12) continue;
            results.push({
              title,
              link: String(it.link || feed.rssUrl).trim(),
              description: stripHtml(String(it.description || '')).slice(0, 260),
              sourceName: feed.sourceName,
            });
          }
        }
      } catch {
        // Ignore single feed failure
      } finally {
        clearTimeout(timer);
      }
    })
  );
  return results.slice(0, 10);
}

function redactError(raw: string): string {
  return raw
    .replace(/AIza[0-9A-Za-z_-]{20,}/g, '[REDACTED_KEY]')
    .replace(/([?&](?:key|api_key|token)=)[^&\s"']+/gi, '$1[REDACTED]')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 260);
}

function hasTargetScript(text: string, lang: 'en' | 'te_en' | 'hi'): boolean {
  if (lang === 'en') return text.trim().length > 0;
  const regex = lang === 'hi' ? /[\u0900-\u097F]/g : /[\u0C00-\u0C7F]/g;
  const matches = text.match(regex);
  return Boolean(matches && matches.length >= 12);
}

function extractJsonArraySafe(rawText: string): unknown[] | null {
  const trimmed = rawText.trim();
  if (!trimmed) return null;
  const fenced = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const candidate = fenced ? fenced[1].trim() : trimmed;
  try {
    const parsed = JSON.parse(candidate);
    if (Array.isArray(parsed)) return parsed;
    if (parsed && typeof parsed === 'object') {
      const obj = parsed as Record<string, unknown>;
      for (const k of ['items', 'news', 'data']) {
        if (Array.isArray(obj[k])) return obj[k] as unknown[];
      }
    }
  } catch {
    const start = candidate.indexOf('[');
    if (start !== -1) {
      const end = candidate.lastIndexOf(']');
      if (end > start) {
        try {
          const parsed = JSON.parse(candidate.slice(start, end + 1));
          if (Array.isArray(parsed)) return parsed;
        } catch {
          // Fall through to truncated-array salvage
        }
      }
      // Salvage complete objects from a truncated JSON array
      let lastObjEnd = candidate.lastIndexOf('}');
      for (let attempts = 0; attempts < 8 && lastObjEnd > start; attempts++) {
        const repaired = `${candidate.slice(start, lastObjEnd + 1)}]`;
        try {
          const parsed = JSON.parse(repaired);
          if (Array.isArray(parsed) && parsed.length > 0) return parsed;
        } catch {
          lastObjEnd = candidate.lastIndexOf('}', lastObjEnd - 1);
        }
      }
    }
  }
  return null;
}

function ensureStringArray(val: unknown, fallback: string[]): string[] {
  if (Array.isArray(val)) {
    const cleaned = val.map((x) => String(x || '').trim()).filter(Boolean);
    if (cleaned.length > 0) return cleaned;
  }
  return fallback;
}

function normalizeItems(
  rawItems: unknown[],
  dateLabel: string,
  headlines: RssHeadline[]
): Array<Record<string, unknown>> {
  const mapped: Array<Record<string, unknown> | null> = rawItems
    .slice(0, 8)
    .map((entry, idx) => {
      if (!entry || typeof entry !== 'object') return null;
      const o = entry as Record<string, unknown>;
      const headline = String(o.headline || o.title || '').trim();
      if (!headline) return null;
      const fallbackSrc = headlines[idx];
      const coreEn = ensureStringArray(o.coreEventEn, [headline]);
      const factsEn = ensureStringArray(o.prelimsFactSheetEn, [
        `Syllabus Link: ${String(o.staticSyllabusLink || 'Current Affairs & GS')}`,
      ]);
      const trapsEn = ensureStringArray(o.prelimsTrapsEn, [
        'Watch for absolute wording (only/never/all) in Prelims statements.',
      ]);
      const mainsEn = ensureStringArray(o.mainsPointsEn, [
        `Connect ${headline} to institutional reforms and constitutional mandate.`,
      ]);
      const coreTe = ensureStringArray(o.coreEventTeEn, coreEn);
      const coreHi = ensureStringArray(o.coreEventHi, coreEn);
      const factsTe = ensureStringArray(o.prelimsFactSheetTeEn, factsEn);
      const factsHi = ensureStringArray(o.prelimsFactSheetHi, factsEn);
      const trapsTe = ensureStringArray(o.prelimsTrapsTeEn, trapsEn);
      const trapsHi = ensureStringArray(o.prelimsTrapsHi, trapsEn);
      const mainsTe = ensureStringArray(o.mainsPointsTeEn, mainsEn);
      const mainsHi = ensureStringArray(o.mainsPointsHi, mainsEn);
      const takeawayEn = String(
        o.examTakeawayEn || `Key takeaway for Prelims & Mains from: ${headline}.`
      ).trim();

      return {
        id: `ca-${dateLabel.replace(/[^a-z0-9]+/gi, '-')}-${idx}`,
        headline,
        headlineTeEn: String(o.headlineTeEn || headline).trim(),
        headlineHi: String(o.headlineHi || headline).trim(),
        date: String(o.date || dateLabel).trim(),
        subject: String(o.subject || 'Polity & Governance').trim(),
        sourceName: String(
          o.sourceName || fallbackSrc?.sourceName || 'The Hindu'
        ).trim(),
        sourceUrl: String(o.sourceUrl || fallbackSrc?.link || '').trim(),
        sourceTitle: String(o.sourceTitle || fallbackSrc?.title || headline).trim(),
        staticSyllabusLink: String(
          o.staticSyllabusLink || 'GS Paper II / III — Current Affairs'
        ).trim(),
        staticSyllabusLinkTeEn: String(
          o.staticSyllabusLinkTeEn || o.staticSyllabusLink || 'GS Paper II / III'
        ).trim(),
        staticSyllabusLinkHi: String(
          o.staticSyllabusLinkHi || o.staticSyllabusLink || 'GS Paper II / III'
        ).trim(),
        coreEventEn: coreEn,
        coreEventTeEn: coreTe,
        coreEventHi: coreHi,
        prelimsFactSheetEn: factsEn,
        prelimsFactSheetTeEn: factsTe,
        prelimsFactSheetHi: factsHi,
        prelimsTrapsEn: trapsEn,
        prelimsTrapsTeEn: trapsTe,
        prelimsTrapsHi: trapsHi,
        examTakeawayEn: takeawayEn,
        examTakeawayTeEn: String(o.examTakeawayTeEn || takeawayEn).trim(),
        examTakeawayHi: String(o.examTakeawayHi || takeawayEn).trim(),
        mainsPointsEn: mainsEn,
        mainsPointsTeEn: mainsTe,
        mainsPointsHi: mainsHi,
      };
    });
  return mapped.filter((x): x is Record<string, unknown> => x !== null);
}

async function callGeminiOnce(
  apiKey: string,
  model: string,
  prompt: string,
  timeoutMs: number,
  maxOutputTokens: number
): Promise<{ text: string; status?: number }> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-goog-api-key': apiKey,
        },
        signal: controller.signal,
        body: JSON.stringify({
          systemInstruction: {
            parts: [
              {
                text: 'You are an expert Indian UPSC/APPSC/TGPSC current affairs editor. Output ONLY a valid JSON array with concise 2-3 sentence summaries.',
              },
            ],
          },
          contents: [{ role: 'user', parts: [{ text: prompt }] }],
          generationConfig: {
            maxOutputTokens,
            responseMimeType: 'application/json',
          },
        }),
      }
    );
    const bodyText = await res.text();
    if (!res.ok) {
      const errLabel =
        res.status === 429
          ? `HTTP 429 Rate Limit (${model}): ${redactError(bodyText)}`
          : `HTTP ${res.status} (${model}): ${redactError(bodyText)}`;
      const err = new Error(errLabel) as Error & { status?: number };
      err.status = res.status;
      throw err;
    }
    let data: {
      candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
    };
    try {
      data = JSON.parse(bodyText) as typeof data;
    } catch {
      const err = new Error(
        `JSON Parse Error from ${model}: invalid envelope response`
      ) as Error & { status?: number };
      err.status = 502;
      throw err;
    }
    const text =
      data.candidates?.[0]?.content?.parts
        ?.map((p) => p.text || '')
        .join('')
        .trim() || '';
    if (!text) {
      const err = new Error(`Empty response from ${model}`) as Error & {
        status?: number;
      };
      err.status = 502;
      throw err;
    }
    return { text };
  } catch (err: unknown) {
    if (err instanceof Error && err.name === 'AbortError') {
      const timeoutErr = new Error(
        `Timeout: Gemini (${model}) timed out after ${timeoutMs}ms`
      ) as Error & { status?: number };
      timeoutErr.status = 504;
      throw timeoutErr;
    }
    throw err;
  } finally {
    clearTimeout(timer);
  }
}

async function callGeminiWithRetry(
  apiKey: string,
  prompt: string,
  language: 'en' | 'te_en' | 'hi'
): Promise<{ text: string; status: number }> {
  const timeoutMs = language === 'en' ? 22000 : 25000;
  const maxOutputTokens = language === 'en' ? 4096 : 5120;
  let lastError = 'Gemini request failed.';
  let lastStatus = 502;

  for (let mIdx = 0; mIdx < MODEL_CANDIDATES.length; mIdx++) {
    const model = MODEL_CANDIDATES[mIdx];
    const maxAttempts = mIdx === 0 ? 2 : 1; // 1 automatic retry on primary model
    for (let attempt = 1; attempt <= maxAttempts; attempt++) {
      try {
        const res = await callGeminiOnce(
          apiKey,
          model,
          prompt,
          timeoutMs,
          maxOutputTokens
        );
        return { text: res.text, status: 200 };
      } catch (err: unknown) {
        const status =
          typeof err === 'object' &&
          err !== null &&
          typeof (err as { status?: unknown }).status === 'number'
            ? (err as { status: number }).status
            : 502;
        lastStatus = status;
        lastError =
          err instanceof Error ? redactError(err.message) : redactError(String(err));
        const isRetryable = [404, 429, 500, 502, 503, 504].includes(status);
        if (attempt < maxAttempts && status !== 404 && isRetryable) {
          await new Promise((resolve) => setTimeout(resolve, 1200));
          continue;
        }
        if (!isRetryable) {
          const finalErr = new Error(lastError) as Error & { status?: number };
          finalErr.status = lastStatus;
          throw finalErr;
        }
        break;
      }
    }
  }
  const finalErr = new Error(lastError) as Error & { status?: number };
  finalErr.status = lastStatus;
  throw finalErr;
}

export async function onRequestOptions(): Promise<Response> {
  return new Response(null, {
    status: 204,
    headers: {
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Methods': 'POST, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type, Authorization',
      'Cache-Control': 'public, max-age=86400',
    },
  });
}

export async function onRequestPost(
  context: PagesFunctionContext
): Promise<Response> {
  const apiKey = (
    context.env?.GEMINI_API_KEY ||
    context.env?.VITE_GEMINI_API_KEY ||
    ''
  ).trim();

  if (!apiKey) {
    return new Response(
      JSON.stringify({
        error:
          'GEMINI_API_KEY is not configured in Cloudflare Pages environment variables.',
      }),
      { status: 500, headers: JSON_HEADERS }
    );
  }

  let body: Record<string, unknown> = {};
  try {
    body = (await context.request.json()) as Record<string, unknown>;
  } catch {
    return new Response(JSON.stringify({ error: 'Invalid JSON request body.' }), {
      status: 400,
      headers: JSON_HEADERS,
    });
  }

  const examId = String(body.examId || 'UPSC').trim();
  const dateISO =
    typeof body.dateISO === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(body.dateISO)
      ? body.dateISO
      : new Date(Date.now() + 5.5 * 60 * 60 * 1000).toISOString().slice(0, 10);
  const language: 'en' | 'te_en' | 'hi' =
    body.language === 'te_en' || body.language === 'hi' ? body.language : 'en';

  const [yr, mo, dy] = dateISO.split('-').map(Number);
  const readableDate = new Date(Date.UTC(yr, mo - 1, dy)).toLocaleDateString('en-IN', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  });

  const headlines = await fetchRssHeadlines();
  const sources = headlines.slice(0, 6).map((h) => ({
    title: `${h.sourceName}: ${h.title}`,
    uri: h.link,
  }));

  const headlineBlock =
    headlines.length > 0
      ? headlines
          .map(
            (h, i) =>
              `${i + 1}. [${h.sourceName}] ${h.title}${h.description ? ` — ${h.description}` : ''} (${h.link})`
          )
          .join('\n')
      : `Synthesize top verified Indian national policy, economy, science, environment, and IR developments for ${readableDate}.`;

  const schemaLine =
    language === 'te_en'
      ? 'Return ONLY a valid JSON array (5-6 items) where each object has ONLY: {"headline","headlineTeEn","date","subject","sourceName","sourceUrl","staticSyllabusLink","staticSyllabusLinkTeEn","coreEventTeEn":[],"prelimsFactSheetTeEn":[],"prelimsTrapsTeEn":[],"examTakeawayTeEn":"","mainsPointsTeEn":[]}. Write all *TeEn fields in crisp natural Telugu script (తెలుగు లిపి) with 2-3 short sentences max per summary.'
      : language === 'hi'
      ? 'Return ONLY a valid JSON array (5-6 items) where each object has ONLY: {"headline","headlineHi","date","subject","sourceName","sourceUrl","staticSyllabusLink","staticSyllabusLinkHi","coreEventHi":[],"prelimsFactSheetHi":[],"prelimsTrapsHi":[],"examTakeawayHi":"","mainsPointsHi":[]}. Write all *Hi fields in crisp natural Hindi (देवनागरी लिपि) with 2-3 short sentences max per summary.'
      : 'Return ONLY a valid JSON array (6 items) where each object has ONLY: {"headline","date","subject","sourceName","sourceUrl","staticSyllabusLink","coreEventEn":[],"prelimsFactSheetEn":[],"prelimsTrapsEn":[],"examTakeawayEn":"","mainsPointsEn":[]}. Keep each summary crisp (2-3 short sentences max).';

  const prompt = [
    `Prepare exam-grade Daily Current Affairs briefs for ${examId} aspirants for ${readableDate}.`,
    `Real RSS Headlines from The Hindu & The Indian Express:\n${headlineBlock}`,
    'Use ONLY these subjects: "Polity & Governance", "Economy & Banking", "Environment & Ecology", "Science & Tech", "International Relations", "AP/TS State Affairs".',
    schemaLine,
  ].join('\n\n');

  try {
    const { text: rawText } = await callGeminiWithRetry(apiKey, prompt, language);
    const parsed = extractJsonArraySafe(rawText);
    if (!parsed || parsed.length === 0) {
      throw new Error(
        `JSON Parse Error: could not parse ${language === 'te_en' ? 'Telugu' : language === 'hi' ? 'Hindi' : 'English'} JSON array from model response.`
      );
    }

    const items = normalizeItems(parsed, readableDate, headlines);
    if (items.length === 0) {
      throw new Error('JSON Parse Error: model returned empty Current Affairs items.');
    }

    if (language !== 'en' && !hasTargetScript(JSON.stringify(items), language)) {
      throw new Error(
        `JSON Parse Error: model output missing ${language === 'te_en' ? 'Telugu' : 'Hindi'} script.`
      );
    }

    return new Response(
      JSON.stringify({
        items,
        sources,
        grounded: headlines.length > 0,
        exactDate: readableDate,
      }),
      { status: 200, headers: JSON_HEADERS }
    );
  } catch (err: unknown) {
    // Only use raw English RSS fallback when English was requested.
    // For Telugu/Hindi, return the exact error status & message so the client
    // falls back to the cached English digest with a "Translate to Telugu/Hindi" button.
    if (language === 'en' && headlines.length > 0) {
      const rssFallbackItems = normalizeItems(
        headlines.slice(0, 6).map((h) => ({
          headline: h.title,
          date: readableDate,
          subject: 'Polity & Governance',
          sourceName: h.sourceName,
          sourceUrl: h.link,
          staticSyllabusLink: 'Current Affairs & GS Linkage',
          coreEventEn: [h.description || h.title],
          prelimsFactSheetEn: [`Reported by ${h.sourceName} on ${readableDate}.`],
          prelimsTrapsEn: ['Verify statutory bodies, Acts, and ministry ownership.'],
          examTakeawayEn: `Review the institutional implications of: ${h.title}.`,
          mainsPointsEn: [`Link this development to constitutional and policy frameworks.`],
        })),
        readableDate,
        headlines
      );
      return new Response(
        JSON.stringify({
          items: rssFallbackItems,
          sources,
          grounded: true,
          exactDate: readableDate,
        }),
        { status: 200, headers: JSON_HEADERS }
      );
    }

    const status =
      typeof err === 'object' &&
      err !== null &&
      typeof (err as { status?: unknown }).status === 'number'
        ? (err as { status: number }).status
        : 502;
    const message = redactError(
      err instanceof Error ? err.message : 'Daily News fetch failed.'
    );
    return new Response(
      JSON.stringify({
        error: message,
        fallbackAvailable: headlines.length > 0,
      }),
      {
        status,
        headers: JSON_HEADERS,
      }
    );
  }
}
