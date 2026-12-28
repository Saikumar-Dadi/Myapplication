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

function extractJsonObjectSafe(rawText: string): Record<string, unknown> | null {
  const trimmed = rawText.trim();
  if (!trimmed) return null;
  const fenced = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const candidate = fenced ? fenced[1].trim() : trimmed;
  try {
    const parsed = JSON.parse(candidate);
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
      return parsed as Record<string, unknown>;
    }
  } catch {
    const start = candidate.indexOf('{');
    const end = candidate.lastIndexOf('}');
    if (start !== -1 && end > start) {
      try {
        const parsed = JSON.parse(candidate.slice(start, end + 1));
        if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
          return parsed as Record<string, unknown>;
        }
      } catch {
        return null;
      }
    }
  }
  return null;
}

function asStrArray(val: unknown): string[] {
  if (!Array.isArray(val)) return [];
  return val.map((x) => String(x || '').trim()).filter(Boolean);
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
  const title = String(body.title || 'Standard Reference Book').trim();
  const authorOrSource = String(body.authorOrSource || '').trim();
  const subject = String(body.subject || 'General Studies').trim();
  const summary = String(body.summary || '').trim();
  const highlights = Array.isArray(body.highlights)
    ? body.highlights.slice(0, 8).map(String).join('; ')
    : '';
  const lang: 'en' | 'te_en' | 'hi' =
    body.language === 'te_en' || body.language === 'hi' ? body.language : 'en';

  const langRule =
    lang === 'te_en'
      ? 'Write all text values in clear Telugu Akademi Telugu script (తెలుగు లిపి).'
      : lang === 'hi'
      ? 'Write all text values in standard Hindi (देवनागरी लिपि).'
      : 'Write in crisp, exam-focused English.';

  const prompt = [
    `Generate exam-oriented revision notes for ${examId} (${subject}) from "${title}"${
      authorOrSource ? ` by ${authorOrSource}` : ''
    }.`,
    summary ? `Book summary: ${summary}` : '',
    highlights ? `Key highlights: ${highlights}` : '',
    langRule,
    'Return ONLY a valid JSON object: {"overview":"string","chapterSummaries":["string"],"prelimsTraps":["string"],"mainsLinkage":"string","revisionFormula":"string"}',
  ]
    .filter(Boolean)
    .join('\n\n');

  let lastError = 'eBook notes generation failed.';
  for (const model of MODEL_CANDIDATES) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 26000);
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
                  text: 'You are an expert Indian competitive exam textbook summarizer. Output ONLY valid JSON.',
                },
              ],
            },
            contents: [{ role: 'user', parts: [{ text: prompt }] }],
            generationConfig: {
              maxOutputTokens: 3200,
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

      const parsed = extractJsonObjectSafe(rawText);
      if (parsed && parsed.overview) {
        return new Response(
          JSON.stringify({
            overview: String(parsed.overview).trim(),
            chapterSummaries: asStrArray(parsed.chapterSummaries),
            prelimsTraps: asStrArray(parsed.prelimsTraps),
            mainsLinkage: String(parsed.mainsLinkage || '').trim(),
            revisionFormula: String(parsed.revisionFormula || '').trim(),
          }),
          { status: 200, headers: JSON_HEADERS }
        );
      }
      lastError = `Invalid JSON object from ${model}`;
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
