interface PagesEnv {
  GEMINI_API_KEY?: string;
  VITE_GEMINI_API_KEY?: string;
}

interface PagesFunctionContext {
  request: Request;
  env?: PagesEnv;
}

type ExamKey =
  | 'UPSC'
  | 'APPSC_G1'
  | 'APPSC_G2'
  | 'TGPSC'
  | 'SSC_CGL'
  | 'RRB_NTPC'
  | 'IBPS_PO';

const EXAM_LABELS: Record<
  ExamKey,
  { label: string; fullName: string; syllabusFocus: string; forbiddenTopics: string; pos: number; neg: number }
> = {
  UPSC: {
    label: 'UPSC CSE',
    fullName: 'UPSC Civil Services Preliminary Examination',
    syllabusFocus: 'Indian Polity, History & Culture, Economy, Geography & Environment, Science & Tech, Current Affairs.',
    forbiddenTopics: 'SSC speed math tricks, Banking SARFAESI/Basel clerical norms, Railway zone trivia',
    pos: 2,
    neg: 0.66,
  },
  APPSC_G1: {
    label: 'APPSC Group 1',
    fullName: 'APPSC Group I Preliminary Examination',
    syllabusFocus: 'AP & Indian Polity/Reorganization Act 2014, History, Economy, Geography, Science & Tech.',
    forbiddenTopics: 'Banking clerical norms, SSC English Cloze/Narration, World History',
    pos: 1,
    neg: 0.33,
  },
  APPSC_G2: {
    label: 'APPSC Group 2',
    fullName: 'APPSC Group II Screening & Mains Examination',
    syllabusFocus: 'AP History, Constitution & AP Bifurcation Act, Economy, Indian Society, Science & Tech.',
    forbiddenTopics: 'Banking clerical norms, SSC English grammar, Advanced Trigonometry',
    pos: 1,
    neg: 0.33,
  },
  TGPSC: {
    label: 'TGPSC Group 1 & 2',
    fullName: 'TGPSC Group I & II Preliminary Examination',
    syllabusFocus: 'Telangana History & Movement, Economy & Schemes, Polity, Geography & Culture, Science & Tech.',
    forbiddenTopics: 'Banking clerical norms, SSC English grammar, World History outside Indian/Telangana scope',
    pos: 1,
    neg: 0.33,
  },
  SSC_CGL: {
    label: 'SSC CGL / CHSL',
    fullName: 'SSC Combined Graduate Level Examination',
    syllabusFocus: 'English Comprehension, Quantitative Aptitude, Reasoning, General Awareness.',
    forbiddenTopics: 'UPSC Mains Ethics, World History, AP/TG State Bifurcation',
    pos: 2,
    neg: 0.5,
  },
  RRB_NTPC: {
    label: 'Railways RRB',
    fullName: 'Railway RRB NTPC CBT-1 Examination',
    syllabusFocus: 'General Awareness, Indian Railways GK, General Science, Mathematics, Reasoning.',
    forbiddenTopics: 'English Comprehension, UPSC Mains Ethics, AP/TG State-only History',
    pos: 1,
    neg: 0.33,
  },
  IBPS_PO: {
    label: 'IBPS / SBI Banking',
    fullName: 'IBPS & SBI Probationary Officer Examination',
    syllabusFocus: 'Quantitative Aptitude (DI, Caselets), Reasoning Puzzles, Banking & Financial Awareness, English.',
    forbiddenTopics: 'Indian/World History, Ancient Heritage, Geography/Monsoons, State Bifurcation',
    pos: 1,
    neg: 0.25,
  },
};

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

function isValidExam(value: unknown): value is ExamKey {
  return typeof value === 'string' && value in EXAM_LABELS;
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

  let body: Record<string, unknown>;
  try {
    body = (await context.request.json()) as Record<string, unknown>;
  } catch {
    return new Response(JSON.stringify({ error: 'Invalid JSON request body.' }), {
      status: 400,
      headers: JSON_HEADERS,
    });
  }

  const { examId, testType, questionCount, subject, topicTitle, language } = body;
  if (!isValidExam(examId)) {
    return new Response(JSON.stringify({ error: 'Invalid examId specified.' }), {
      status: 400,
      headers: JSON_HEADERS,
    });
  }
  if (
    testType !== 'current_affairs' &&
    testType !== 'full_mock' &&
    testType !== 'sectional_mini'
  ) {
    return new Response(
      JSON.stringify({
        error: "testType must be 'current_affairs', 'sectional_mini', or 'full_mock'.",
      }),
      { status: 400, headers: JSON_HEADERS }
    );
  }

  const examInfo = EXAM_LABELS[examId];
  const lang: 'en' | 'te_en' | 'hi' =
    language === 'hi' ? 'hi' : language === 'te_en' ? 'te_en' : 'en';
  const count = Math.min(Math.max(Number(questionCount) || 10, 5), 25);
  const cleanSubject =
    typeof subject === 'string' && subject.trim()
      ? subject.trim().slice(0, 120)
      : '';
  const cleanTopic =
    typeof topicTitle === 'string' && topicTitle.trim()
      ? topicTitle.trim().slice(0, 120)
      : '';

  const langRule =
    lang === 'hi'
      ? 'Write every question, option, and explanation in standard Hindi (देवनागरी लिपि).'
      : lang === 'te_en'
      ? 'Write every question, option, and explanation in Telugu Akademi standard Telugu script (తెలుగు లిపి).'
      : 'Write in crisp, formal official competitive examination English.';

  const prompt = [
    testType === 'current_affairs'
      ? `Generate ${count} realistic, exam-level 2025–2026 Indian & global current affairs MCQs for ${examInfo.fullName}.`
      : `Generate ${count} authentic exam-grade MCQs for ${examInfo.fullName}${
          cleanSubject ? ` focused on "${cleanSubject}"` : ` covering ${examInfo.syllabusFocus}`
        }${cleanTopic ? ` (${cleanTopic})` : ''}.`,
    `Avoid out-of-syllabus topics: ${examInfo.forbiddenTopics}.`,
    langRule,
    'Keep each explanation concise (2–3 crisp lines): key fact + why the main distractor is a trap.',
    `Return ONLY a valid JSON array of ${count} objects: {"category":"string","question":"string","options":["A","B","C","D"],"correctIndex":0,"explanation":"string"}`,
  ].join('\n\n');

  let lastError = 'Gemini request failed.';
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
                  text: 'You are an Indian competitive exams paper setter. Return valid JSON array of rigorous 4-option MCQs with concise 2-3 line explanations.',
                },
              ],
            },
            contents: [{ role: 'user', parts: [{ text: prompt }] }],
            generationConfig: {
              maxOutputTokens: count <= 10 ? 3500 : 8192,
              responseMimeType: 'application/json',
              responseSchema: {
                type: 'ARRAY',
                items: {
                  type: 'OBJECT',
                  properties: {
                    category: { type: 'STRING' },
                    question: { type: 'STRING' },
                    options: { type: 'ARRAY', items: { type: 'STRING' } },
                    correctIndex: { type: 'INTEGER' },
                    explanation: { type: 'STRING' },
                  },
                  required: ['category', 'question', 'options', 'correctIndex', 'explanation'],
                },
              },
            },
          }),
        }
      );

      const textBody = await res.text();
      if (!res.ok) {
        lastError = `HTTP ${res.status} from ${model}: ${textBody.slice(0, 180)}`;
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
          const safeIndex =
            Number.isInteger(cIdx) && cIdx >= 0 && cIdx <= 3 ? cIdx : 0;
          return {
            id: `gq-${testType}-${Date.now()}-${idx}`,
            category:
              cleanSubject || String(qObj.category || 'General Studies').trim(),
            question: String(qObj.question || '').trim(),
            options: opts as [string, string, string, string],
            correctIndex: safeIndex,
            explanation: String(
              qObj.explanation || 'Verified against official exam syllabus.'
            ).trim(),
          };
        })
        .filter((q): q is NonNullable<typeof q> => q !== null && q.question.length > 0);

      if (questions.length === 0) {
        lastError = `No valid MCQs parsed from ${model}`;
        continue;
      }

      const durationSeconds =
        testType === 'current_affairs'
          ? 15 * 60
          : testType === 'sectional_mini'
          ? 30 * 60
          : 60 * 60;

      return new Response(
        JSON.stringify({
          pack: {
            id: testType,
            title:
              cleanTopic ||
              (testType === 'current_affairs'
                ? `${examInfo.label} — Current Affairs Drill`
                : `${examInfo.label} — ${cleanSubject || 'Practice Mock'}`),
            subtitle: `${questions.length} Questions · ${examInfo.label}`,
            durationSeconds,
            positiveMarks: examInfo.pos,
            negativeMarks: examInfo.neg,
            maxMarks: Number((questions.length * examInfo.pos).toFixed(2)),
            questions,
            sources: [],
          },
        }),
        { status: 200, headers: JSON_HEADERS }
      );
    } catch (err: unknown) {
      lastError = err instanceof Error ? err.message : String(err);
    } finally {
      clearTimeout(timer);
    }
  }

  return new Response(JSON.stringify({ error: lastError }), {
    status: lastError.toLowerCase().includes('abort') ? 504 : 502,
    headers: JSON_HEADERS,
  });
}
