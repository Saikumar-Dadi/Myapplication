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

function extractJsonValue(rawText: string): unknown | null {
  const trimmed = rawText.trim();
  if (!trimmed) return null;
  const fenced = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const candidate = fenced ? fenced[1].trim() : trimmed;
  try {
    return JSON.parse(candidate);
  } catch {
    const firstObj = candidate.indexOf('{');
    const lastObj = candidate.lastIndexOf('}');
    const firstArr = candidate.indexOf('[');
    const lastArr = candidate.lastIndexOf(']');
    if (firstArr !== -1 && lastArr > firstArr && (firstObj === -1 || firstArr < firstObj)) {
      try {
        return JSON.parse(candidate.slice(firstArr, lastArr + 1));
      } catch {
        return null;
      }
    }
    if (firstObj !== -1 && lastObj > firstObj) {
      try {
        return JSON.parse(candidate.slice(firstObj, lastObj + 1));
      } catch {
        return null;
      }
    }
  }
  return null;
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

  const targetLanguage = body.targetLanguage === 'hi' ? 'hi' : 'te_en';
  const sectionName = String(body.sectionName || 'Section').trim();
  const payload = body.payload;

  if (payload === undefined || payload === null) {
    return new Response(JSON.stringify({ error: 'Missing payload to translate.' }), {
      status: 400,
      headers: JSON_HEADERS,
    });
  }

  const langDesc =
    targetLanguage === 'hi'
      ? 'authoritative UPSC/Drishti IAS standard Hindi (देवनागरी लिपि)'
      : 'natural Telugu Akademi / Eenadu editorial Telugu script (తెలుగు లిపి)';

  const prompt = [
    `Translate the JSON values in "${sectionName}" into ${langDesc}.`,
    'RULES: Preserve exact JSON keys, IDs, numbers, booleans, array lengths, and structure. Translate ONLY human-readable text values. Keep Constitutional Articles/Acts in English brackets if helpful.',
    `INPUT JSON:\n${JSON.stringify(payload)}`,
    'Return ONLY the translated JSON value.',
  ].join('\n\n');

  let lastError = 'Translation failed.';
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
                  text: 'You are an expert Indian competitive-exam translator. Output ONLY valid JSON preserving exact structure.',
                },
              ],
            },
            contents: [{ role: 'user', parts: [{ text: prompt }] }],
            generationConfig: {
              maxOutputTokens: 7000,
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

      const translated = extractJsonValue(rawText);
      if (translated !== null) {
        return new Response(JSON.stringify({ translated }), {
          status: 200,
          headers: JSON_HEADERS,
        });
      }
      lastError = `Invalid JSON translation from ${model}`;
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
