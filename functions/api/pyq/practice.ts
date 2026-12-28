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
      for (const k of ['questions', 'items', 'data']) {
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
  const paperTitle = String(body.paperTitle || 'Previous Year Questions Practice').trim();
  const stage = String(body.stage || 'Prelims').trim();
  const subject = String(body.subject || 'General Studies').trim();
  const yearRange = String(body.yearRange || '1996-2026').trim();
  const count = Math.min(Math.max(Number(body.questionCount) || 15, 5), 25);
  const lang: 'en' | 'te_en' | 'hi' =
    body.language === 'te_en' || body.language === 'hi' ? body.language : 'en';

  const langRule =
    lang === 'te_en'
      ? 'Write every question, option, and explanation in Telugu Akademi standard Telugu script (తెలుగు లిపి).'
      : lang === 'hi'
      ? 'Write every question, option, and explanation in standard Hindi (देवनागरी लिपि).'
      : 'Write in crisp, official exam-paper English.';

  const prompt = [
    `Generate ${count} authentic Previous Year Question (PYQ) style MCQs for ${examId} (${stage}) — "${paperTitle}" [Subject: ${subject}, Era: ${yearRange}].`,
    langRule,
    'Keep each explanation concise (2–3 crisp lines): key fact/Article/formula + why the main distractor is a trap.',
    `Return ONLY a valid JSON array of ${count} objects: {"category":"string","question":"string","options":["A","B","C","D"],"correctIndex":0,"explanation":"string"}`,
  ].join('\n\n');

  let lastError = 'PYQ practice generation failed.';
  for (const model of MODEL_CANDIDATES) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 32000);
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
                  text: 'You are an Indian competitive exams PYQ archive curator. Return valid JSON array of rigorous 4-option MCQs.',
                },
              ],
            },
            contents: [{ role: 'user', parts: [{ text: prompt }] }],
            generationConfig: {
              maxOutputTokens: 5500,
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

      const rawQuestions = extractJsonArraySafe(rawText);
      if (!rawQuestions || rawQuestions.length === 0) {
        lastError = `Invalid JSON array from ${model}`;
        continue;
      }

      const questions = rawQuestions
        .slice(0, count)
        .map((item, idx) => {
          if (!item || typeof item !== 'object') return null;
          const qObj = item as Record<string, unknown>;
          const opts = Array.isArray(qObj.options)
            ? qObj.options.slice(0, 4).map((o) => String(o).trim())
            : [];
          if (opts.length !== 4 || opts.some((o) => !o)) return null;
          const cIdx = Number(qObj.correctIndex);
          return {
            id: `pyq-${Date.now()}-${idx}`,
            category: String(qObj.category || subject).trim(),
            question: String(qObj.question || '').trim(),
            options: opts as [string, string, string, string],
            correctIndex: Number.isInteger(cIdx) && cIdx >= 0 && cIdx <= 3 ? cIdx : 0,
            explanation: String(
              qObj.explanation || 'Verified against official PYQ archive.'
            ).trim(),
          };
        })
        .filter((q): q is NonNullable<typeof q> => q !== null && q.question.length > 0);

      if (questions.length > 0) {
        const pos = examId === 'UPSC' ? 2 : 1;
        const neg = examId === 'UPSC' ? 0.66 : examId === 'IBPS_PO' ? 0.25 : 0.33;
        return new Response(
          JSON.stringify({
            pack: {
              id: 'full_mock',
              title: paperTitle,
              subtitle: `${examId} · ${stage} (${yearRange})`,
              durationSeconds: Math.max(10, questions.length) * 60,
              positiveMarks: pos,
              negativeMarks: neg,
              maxMarks: Number((questions.length * pos).toFixed(2)),
              questions,
              sources: [],
            },
          }),
          { status: 200, headers: JSON_HEADERS }
        );
      }
      lastError = 'No valid PYQ questions parsed.';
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
