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
      for (const k of ['schedule', 'days', 'items', 'data']) {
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

function addDaysISO(startISO: string, offsetDays: number): string {
  const [y, m, d] = startISO.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + offsetDays));
  return dt.toISOString().slice(0, 10);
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
  const startDateISO =
    typeof body.startDateISO === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(body.startDateISO)
      ? body.startDateISO
      : new Date().toISOString().slice(0, 10);
  const dailyHours = Math.min(Math.max(Number(body.dailyHours) || 6, 2), 14);
  const numDays = 14;

  const prompt = [
    `Create a balanced ${numDays}-day adaptive study plan for ${examId} starting ${startDateISO} with ${dailyHours} hours/day.`,
    'Each day should have 2 to 3 focused study tasks strictly matching the official exam syllabus with realistic hours summing to dailyHours.',
    `Return ONLY a valid JSON array of ${numDays} objects: [{"dayNumber":1,"tasks":[{"subject":"string","topicTitle":"string","focusDetail":"string","hours":2}]}]`,
  ].join('\n\n');

  let lastError = 'Study plan generation failed.';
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
                  text: 'You are an expert Indian competitive exam study strategist. Output ONLY valid JSON array.',
                },
              ],
            },
            contents: [{ role: 'user', parts: [{ text: prompt }] }],
            generationConfig: {
              maxOutputTokens: 5000,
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

      const rawDays = extractJsonArraySafe(rawText);
      if (!rawDays || rawDays.length === 0) {
        lastError = `Invalid JSON array from ${model}`;
        continue;
      }

      const schedule = rawDays
        .slice(0, 30)
        .map((dayObj, idx) => {
          if (!dayObj || typeof dayObj !== 'object') return null;
          const d = dayObj as Record<string, unknown>;
          const rawTasks = Array.isArray(d.tasks) ? d.tasks : [];
          const tasks = rawTasks
            .map((t, tIdx) => {
              if (!t || typeof t !== 'object') return null;
              const to = t as Record<string, unknown>;
              const topicTitle = String(to.topicTitle || '').trim();
              if (!topicTitle) return null;
              return {
                id: `plan-${idx + 1}-${tIdx + 1}`,
                subject: String(to.subject || 'General Studies').trim(),
                topicTitle,
                focusDetail: String(to.focusDetail || '').trim(),
                hours: Math.max(0.5, Number(to.hours) || 1.5),
              };
            })
            .filter((x): x is NonNullable<typeof x> => x !== null);
          if (tasks.length === 0) return null;
          return {
            dayNumber: idx + 1,
            dateISO: addDaysISO(startDateISO, idx),
            status: 'pending',
            tasks,
            totalHours: Number(
              tasks.reduce((sum, task) => sum + task.hours, 0).toFixed(1)
            ),
          };
        })
        .filter((x): x is NonNullable<typeof x> => x !== null);

      if (schedule.length > 0) {
        return new Response(JSON.stringify({ schedule }), {
          status: 200,
          headers: JSON_HEADERS,
        });
      }
      lastError = 'No valid study days parsed.';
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
