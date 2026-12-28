interface PagesEnv {
  GEMINI_API_KEY?: string;
  VITE_GEMINI_API_KEY?: string;
}

interface PagesFunctionContext {
  request: Request;
  env?: PagesEnv;
}

const MODEL_CANDIDATES = [
  'gemini-3.5-flash-lite',
  'gemini-3.6-flash',
  'gemini-3.5-flash',
  'gemini-3.1-flash-lite',
];

const JSON_HEADERS = {
  'Content-Type': 'application/json',
  'Access-Control-Allow-Origin': '*',
  'Cache-Control': 'no-store',
};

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

function arr(val: unknown, fallback: string[]): string[] {
  if (Array.isArray(val)) {
    const out = val.map((x) => String(x || '').trim()).filter(Boolean);
    if (out.length > 0) return out;
  }
  return fallback;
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
  const subject = String(body.subject || 'Polity & Governance').trim();
  const monthISO = String(body.monthISO || new Date().toISOString().slice(0, 7)).trim();

  const prompt = [
    `Create a high-yield Monthly Current Affairs Compilation for ${examId} on "${subject}" for ${monthISO}.`,
    'Generate 6 distinct exam-grade news briefs covering major policies, Supreme Court rulings, Acts, reports, indices, missions, or state developments.',
    'Return ONLY a valid JSON array of objects with: {"headline","date","subject","sourceName","staticSyllabusLink","coreEventEn":[],"prelimsFactSheetEn":[],"prelimsTrapsEn":[],"examTakeawayEn":"","mainsPointsEn":[]}.',
  ].join('\n\n');

  let lastError = 'Monthly compilation failed.';
  for (const model of MODEL_CANDIDATES) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 30000);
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
                  text: 'You are an expert Indian competitive exam monthly magazine editor. Output ONLY a valid JSON array.',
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

      const textBody = await res.text();
      if (!res.ok) {
        lastError = `HTTP ${res.status} from ${model}: ${textBody.slice(0, 160)}`;
        if ([404, 429, 502, 503, 504].includes(res.status)) continue;
        break;
      }

      const data = JSON.parse(textBody) as {
        candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
      };
      const rawText =
        data.candidates?.[0]?.content?.parts
          ?.map((p) => p.text || '')
          .join('')
          .trim() || '';

      const parsed = extractJsonArraySafe(rawText);
      if (!parsed || parsed.length === 0) {
        lastError = `Invalid JSON array from ${model}`;
        continue;
      }

      const items = parsed
        .slice(0, 8)
        .map((entry, idx) => {
          if (!entry || typeof entry !== 'object') return null;
          const o = entry as Record<string, unknown>;
          const headline = String(o.headline || o.title || '').trim();
          if (!headline) return null;
          const core = arr(o.coreEventEn, [headline]);
          const facts = arr(o.prelimsFactSheetEn, [headline]);
          const traps = arr(o.prelimsTrapsEn, ['Verify statutory exceptions and dates.']);
          const mains = arr(o.mainsPointsEn, [`Connect ${headline} to governance reforms.`]);
          const takeaway = String(o.examTakeawayEn || headline).trim();
          return {
            id: `ca-mo-${monthISO}-${idx}`,
            headline,
            date: String(o.date || monthISO).trim(),
            subject: String(o.subject || subject).trim(),
            sourceName: String(o.sourceName || 'PIB / The Hindu').trim(),
            staticSyllabusLink: String(o.staticSyllabusLink || subject).trim(),
            coreEventEn: core,
            coreEventTeEn: core,
            prelimsFactSheetEn: facts,
            prelimsFactSheetTeEn: facts,
            prelimsTrapsEn: traps,
            prelimsTrapsTeEn: traps,
            examTakeawayEn: takeaway,
            examTakeawayTeEn: takeaway,
            mainsPointsEn: mains,
            mainsPointsTeEn: mains,
          };
        })
        .filter((x): x is NonNullable<typeof x> => x !== null);

      if (items.length > 0) {
        return new Response(JSON.stringify({ items, sources: [] }), {
          status: 200,
          headers: JSON_HEADERS,
        });
      }
      lastError = 'No valid monthly compilation items parsed.';
    } catch (err: unknown) {
      lastError = err instanceof Error ? err.message : String(err);
    } finally {
      clearTimeout(timer);
    }
  }

  return new Response(JSON.stringify({ error: lastError }), {
    status: 502,
    headers: JSON_HEADERS,
  });
}
