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
    const end = candidate.lastIndexOf(']');
    if (start !== -1 && end > start) {
      try {
        const parsed = JSON.parse(candidate.slice(start, end + 1));
        if (Array.isArray(parsed)) return parsed;
      } catch {
        return null;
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

async function callGemini(apiKey: string, prompt: string): Promise<string> {
  let lastError = 'Gemini request failed.';
  for (const model of MODEL_CANDIDATES) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 28000);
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
                  text: 'You are an expert Indian UPSC/APPSC/TGPSC current affairs editor. Output ONLY a valid JSON array.',
                },
              ],
            },
            contents: [{ role: 'user', parts: [{ text: prompt }] }],
            generationConfig: {
              maxOutputTokens: 6144,
              responseMimeType: 'application/json',
            },
          }),
        }
      );
      const bodyText = await res.text();
      if (!res.ok) {
        lastError = `HTTP ${res.status} from ${model}: ${bodyText.slice(0, 160)}`;
        if ([404, 429, 502, 503, 504].includes(res.status)) continue;
        break;
      }
      const data = JSON.parse(bodyText) as {
        candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
      };
      const text =
        data.candidates?.[0]?.content?.parts
          ?.map((p) => p.text || '')
          .join('')
          .trim() || '';
      if (text) return text;
      lastError = `Empty response from ${model}`;
    } catch (err: unknown) {
      lastError = err instanceof Error ? err.message : String(err);
    } finally {
      clearTimeout(timer);
    }
  }
  throw new Error(lastError);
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

  const langExtra =
    language === 'te_en'
      ? 'Populate headlineTeEn, staticSyllabusLinkTeEn, coreEventTeEn, prelimsFactSheetTeEn, prelimsTrapsTeEn, examTakeawayTeEn, and mainsPointsTeEn in crisp authoritative Telugu script (తెలుగు లిపి).'
      : language === 'hi'
      ? 'Populate headlineHi, staticSyllabusLinkHi, coreEventHi, prelimsFactSheetHi, prelimsTrapsHi, examTakeawayHi, and mainsPointsHi in crisp authoritative Hindi (देवनागरी लिपि).'
      : 'Keep all English fields crisp, factual, and exam-focused.';

  const prompt = [
    `Prepare 6 to 8 exam-grade Daily Current Affairs briefs for ${examId} aspirants for ${readableDate}.`,
    `Real RSS Headlines from The Hindu & The Indian Express:\n${headlineBlock}`,
    langExtra,
    'Use ONLY these subjects: "Polity & Governance", "Economy & Banking", "Environment & Ecology", "Science & Tech", "International Relations", "AP/TS State Affairs".',
    'Return ONLY a valid JSON array where each object has: {"headline","headlineTeEn","headlineHi","date","subject","sourceName","sourceUrl","staticSyllabusLink","coreEventEn":[],"prelimsFactSheetEn":[],"prelimsTrapsEn":[],"examTakeawayEn":"","mainsPointsEn":[],"coreEventTeEn":[],"prelimsFactSheetTeEn":[],"prelimsTrapsTeEn":[],"examTakeawayTeEn":"","mainsPointsTeEn":[],"coreEventHi":[],"prelimsFactSheetHi":[],"prelimsTrapsHi":[],"examTakeawayHi":"","mainsPointsHi":[]}.',
  ].join('\n\n');

  try {
    const rawText = await callGemini(apiKey, prompt);
    const parsed = extractJsonArraySafe(rawText);
    const items = parsed ? normalizeItems(parsed, readableDate, headlines) : [];

    if (items.length === 0) {
      throw new Error('Could not extract valid Current Affairs briefs.');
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
    if (headlines.length > 0) {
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

    const message = err instanceof Error ? err.message : 'Daily News fetch failed.';
    return new Response(JSON.stringify({ error: message }), {
      status: 502,
      headers: JSON_HEADERS,
    });
  }
}
