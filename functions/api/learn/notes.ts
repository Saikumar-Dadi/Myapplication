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

function normalizeSections(
  raw: Record<string, unknown>,
  topicTitle: string
): Record<string, unknown> {
  const sf =
    raw.staticFoundation && typeof raw.staticFoundation === 'object'
      ? (raw.staticFoundation as Record<string, unknown>)
      : {};
  const pe =
    raw.prelimsEdge && typeof raw.prelimsEdge === 'object'
      ? (raw.prelimsEdge as Record<string, unknown>)
      : {};
  const mb =
    raw.mainsBlueprint && typeof raw.mainsBlueprint === 'object'
      ? (raw.mainsBlueprint as Record<string, unknown>)
      : {};
  const overview = String(sf.overview || raw.summary || topicTitle).trim();
  const evolution = asStrArray(sf.evolutionAndArticles);

  return {
    summary: String(raw.summary || overview).trim(),
    staticFoundation: {
      overview,
      evolutionAndArticles: evolution.length > 0 ? evolution : [overview],
      mechanismsAndPowers: asStrArray(sf.mechanismsAndPowers),
      ...(sf.comparisonTable && typeof sf.comparisonTable === 'object'
        ? { comparisonTable: sf.comparisonTable }
        : {}),
    },
    dynamicCurrentLinkage: asStrArray(raw.dynamicCurrentLinkage),
    prelimsEdge: {
      highYieldFacts: asStrArray(pe.highYieldFacts),
      examinerTraps: asStrArray(pe.examinerTraps),
    },
    mainsBlueprint: {
      gsPaper: String(mb.gsPaper || 'GS Paper II / III').trim(),
      significance: asStrArray(mb.significance),
      challenges: asStrArray(mb.challenges),
      wayForward: asStrArray(mb.wayForward),
      introAndConclusion: String(mb.introAndConclusion || '').trim(),
      practiceQuestion: String(mb.practiceQuestion || '').trim(),
      modelAnswerFramework: asStrArray(mb.modelAnswerFramework),
    },
    quickRevisionSummary: asStrArray(raw.quickRevisionSummary),
    memoryMnemonics: Array.isArray(raw.memoryMnemonics)
      ? raw.memoryMnemonics
          .map((m) => {
            if (!m || typeof m !== 'object') return null;
            const mo = m as Record<string, unknown>;
            return {
              title: String(mo.title || '').trim(),
              trick: String(mo.trick || '').trim(),
              breakdown: String(mo.breakdown || '').trim(),
            };
          })
          .filter((x): x is { title: string; trick: string; breakdown: string } =>
            Boolean(x && x.trick)
          )
      : [],
  };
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
  const subject = String(body.subject || 'General Studies').trim();
  const topicId = String(body.topicId || 'topic').trim();
  const topicTitle = String(body.topicTitle || 'Study Topic').trim();
  const topicDescription = String(body.topicDescription || '').trim();
  const referenceBook = String(body.referenceBook || 'Standard NCERT & Reference Book').trim();
  const lang: 'en' | 'te_en' | 'hi' =
    body.language === 'te_en' || body.language === 'hi' ? body.language : 'en';

  const langRule =
    lang === 'te_en'
      ? 'Write EVERY text value in authoritative Telugu Akademi Telugu script (తెలుగు లిపి), keeping essential Constitutional Articles/Acts in English brackets once.'
      : lang === 'hi'
      ? 'Write EVERY text value in authoritative UPSC/Drishti IAS Hindi (देवनागरी लिपि), keeping essential Articles/Acts in English brackets once.'
      : 'Write in crisp, authoritative textbook-quality Indian competitive exam English.';

  const prompt = [
    `Write comprehensive, exam-ready chapter study notes for ${examId} — Subject: "${subject}", Chapter: "${topicTitle}"${
      topicDescription ? ` (${topicDescription})` : ''
    }. Reference book: ${referenceBook}.`,
    langRule,
    'Return ONLY a valid JSON object matching this exact structure:',
    '{"summary":"string","staticFoundation":{"overview":"string","evolutionAndArticles":["string"],"mechanismsAndPowers":["string"],"comparisonTable":{"title":"string","headers":["Col1","Col2"],"rows":[["a","b"]]}},"dynamicCurrentLinkage":["string"],"prelimsEdge":{"highYieldFacts":["string"],"examinerTraps":["string"]},"mainsBlueprint":{"gsPaper":"string","significance":["string"],"challenges":["string"],"wayForward":["string"],"introAndConclusion":"string","practiceQuestion":"string","modelAnswerFramework":["string"]},"quickRevisionSummary":["string"],"memoryMnemonics":[{"title":"string","trick":"string","breakdown":"string"}]}',
  ].join('\n\n');

  let lastError = 'Chapter notes generation failed.';
  for (const model of MODEL_CANDIDATES) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 38000);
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
                  text: 'You are a senior Indian civil services textbook author. Output ONLY valid JSON.',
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

      const parsed = extractJsonObjectSafe(rawText);
      if (!parsed) {
        lastError = `Invalid JSON object from ${model}`;
        continue;
      }

      const sections = normalizeSections(parsed, topicTitle);
      const note = {
        topicId,
        subject,
        title: topicTitle,
        referenceBook,
        en: sections,
        te_en: lang === 'te_en' ? sections : sections,
        ...(lang === 'hi' ? { hi: sections } : {}),
        sources: [],
      };

      return new Response(JSON.stringify({ note }), {
        status: 200,
        headers: JSON_HEADERS,
      });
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
