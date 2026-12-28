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

interface ExamMeta {
  label: string;
  fullName: string;
  syllabusFocus: string;
  forbiddenTopics: string;
  defaultSubject: string;
}

const EXAM_META: Record<ExamKey, ExamMeta> = {
  UPSC: {
    label: 'UPSC CSE',
    fullName: 'UPSC Civil Services Preliminary & Mains Examination (GS Paper I–IV)',
    syllabusFocus:
      'Indian Polity & Constitution, Modern Indian History & Art-Culture, Indian Economy, Geography & Environment-Ecology, Science & Tech, and Current Events & International Relations.',
    forbiddenTopics:
      'SSC quantitative speed tricks, English Cloze/Idioms grammar drills, Railway static zone trivia, Banking Basel/SARFAESI clerical norms, or AP State Bifurcation Act specifics',
    defaultSubject: 'Indian Polity & Constitution',
  },
  APPSC_G1: {
    label: 'APPSC Group 1',
    fullName: 'APPSC Group I (Prelims Paper I-II & Mains General Studies)',
    syllabusFocus:
      'Indian & Andhra Pradesh Polity/Governance & AP Reorganization Act 2014, Indian & AP History/Culture, Indian & AP Economy (AP Socio-Economic Survey), Geography of India & AP, Science/Tech & Environment, and General Mental Ability.',
    forbiddenTopics:
      'IBPS Banking SARFAESI/Basel-III technicals, SSC English Cloze/Narration grammar, World History, or UPSC Ethics case-study templates outside APPSC Group 1 syllabus',
    defaultSubject: 'Indian & AP Polity, Governance & Bifurcation',
  },
  APPSC_G2: {
    label: 'APPSC Group 2',
    fullName: 'Andhra Pradesh Public Service Commission Group II (Screening & Mains)',
    syllabusFocus:
      'AP History & Social-Cultural Heritage, Indian Constitution & AP Reorganization Act 2014, Indian & AP Economy, Science & Technology, and Screening Geography & Indian Society.',
    forbiddenTopics:
      'IBPS Banking/Financial Markets clerical norms, SSC English grammar/idioms, Advanced Trigonometry/Geometry, or World History',
    defaultSubject: 'AP History & Social-Cultural Heritage',
  },
  TGPSC: {
    label: 'TGPSC Group 1 & 2',
    fullName: 'Telangana Public Service Commission Group I & II (Prelims & Mains)',
    syllabusFocus:
      'Telangana History & Statehood Movement (1948–2014), Telangana Economy, Socio-Economic Outlook & Welfare Schemes, Indian Polity, Governance & Society, Telangana Geography (33 Districts), Culture & Literature, and Science, Technology & Environment.',
    forbiddenTopics:
      'IBPS Banking SARFAESI/Basel-III clerical norms, SSC English Cloze/Narration grammar, Advanced Trigonometry/Geometry, or World History outside Indian/Telangana scope',
    defaultSubject: 'Telangana History & Statehood Movement',
  },
  SSC_CGL: {
    label: 'SSC CGL / CHSL',
    fullName: 'SSC Combined Graduate & Higher Secondary Level Examination (Tier I & II)',
    syllabusFocus:
      'English Comprehension, Quantitative Aptitude (Arithmetic & Advanced Math), General Intelligence & Reasoning, and General Awareness.',
    forbiddenTopics:
      'UPSC Mains Ethics, World History, AP/Telangana State Bifurcation/History, or IBPS Banking Basel-III/SARFAESI depth',
    defaultSubject: 'Quantitative Aptitude',
  },
  RRB_NTPC: {
    label: 'Railways RRB',
    fullName: 'Railway RRB NTPC & Group-D (CBT-1 & CBT-2)',
    syllabusFocus:
      'General Awareness (Current Affairs 2026, Indian Railways GK, General Science & Life Sciences, Polity, History, Geography), Mathematics, and General Intelligence & Reasoning.',
    forbiddenTopics:
      'English Language Comprehension, UPSC Mains Ethics, World History, AP/Telangana State-only History, or IBPS Banking Financial Markets',
    defaultSubject: 'General Awareness & Current Affairs',
  },
  IBPS_PO: {
    label: 'IBPS / SBI Banking',
    fullName: 'IBPS & SBI Probationary Officer / Clerk (Prelims & Mains)',
    syllabusFocus:
      'Quantitative Aptitude (DI, Caselets, Quadratic, Arithmetic), Reasoning Ability (Puzzles, Seating, Syllogisms, Inequalities), Banking & Financial Awareness (RBI MPC, Basel-III, NPA/SARFAESI), and English Language.',
    forbiddenTopics:
      'Indian/World History, Ancient Heritage, Geography/Monsoons, Environment/Wildlife Acts, or State Bifurcation/General Science',
    defaultSubject: 'Quantitative Aptitude',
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
  return typeof value === 'string' && value in EXAM_META;
}

function buildExamHardnessRules(
  examId: ExamKey,
  blueprintId: string,
  totalInBatch: number,
  language: 'en' | 'te_en' | 'hi'
): string {
  const langInstruction =
    language === 'hi'
      ? 'LANGUAGE: Write EVERY question stem, numbered statement, option, and explanation in authoritative UPSC/Drishti IAS standard Hindi (देवनागरी लिपि), keeping essential Constitutional Articles, Acts, or technical terms in English brackets on first mention.'
      : language === 'te_en'
      ? 'LANGUAGE: Write EVERY question stem, numbered statement, option, and explanation in natural, authoritative Telugu Akademi & Eenadu editorial Telugu script (తెలుగు లిపి), keeping essential Constitutional Articles, Acts, or technical terms in English brackets only once on first mention.'
      : 'LANGUAGE: Write in crisp, formal official competitive examination English.';

  const minComplexCount = Math.max(1, Math.ceil(totalInBatch * 0.6));

  let formatRules = '';
  if (blueprintId === 'upsc_csat') {
    formatRules = [
      'AUTHENTIC UPSC CSAT PAPER-II DIFFICULTY:',
      '- Reading Comprehension questions MUST include a dense 75–110 word analytical passage followed by an inference, assumption, or crux question.',
      '- Logical Reasoning questions MUST include Data Sufficiency, multi-condition syllogisms, or ordering/seating puzzles.',
      '- Basic Numeracy & DI questions MUST test P&C, Number System remainders/divisibility, weighted averages, or multi-step word traps.',
    ].join('\n');
  } else if (
    examId === 'UPSC' ||
    examId === 'APPSC_G1' ||
    examId === 'APPSC_G2' ||
    examId === 'TGPSC'
  ) {
    formatRules = [
      `MANDATORY COMMISSION FORMATS (${minComplexCount}+ out of ${totalInBatch} questions MUST use these authentic hard formats):`,
      '1. Multi-Statement Elimination Questions ("Consider the following statements...\\n1. ...\\n2. ...\\n3. ...\\nHow many of the above statements are correct?" or "Which of the statements given above is/are correct?").',
      '2. Pair-Matching Questions ("Consider the following pairs:\\n1. [Term] — [Feature]\\n2. ...\\n3. ...\\nHow many of the above pairs are correctly matched?").',
      '3. Assertion–Reason Questions ("Assertion (A): ...\\nReason (R): ...").',
      `4. Current-Affairs-Linked Static Traps tied to ${
        examId === 'APPSC_G1' || examId === 'APPSC_G2'
          ? 'AP Reorganization Act 2014, AP History, AP Socio-Economic Survey'
          : examId === 'TGPSC'
          ? 'Telangana Statehood Movement, Telangana Socio-Economic Outlook, 33 Districts'
          : 'UPSC GS Prelims depth'
      }.`,
      'STRICT PROHIBITION: ZERO easy one-liners.',
    ].join('\n');
  } else {
    formatRules = [
      `AUTHENTIC ${EXAM_META[examId].label} MODERATE-TO-HARD DIFFICULTY:`,
      '- Quantitative / Maths: Multi-step DI, quadratic, trigonometry/algebra/geometry theorems, or multi-variable word traps.',
      '- Reasoning: Seating puzzles, "Only a few" syllogisms, coded inequalities, dual-layer series, or data sufficiency.',
      '- English (if in syllabus): Editorial RC inference, subtle grammar error traps, tricky cloze/para-jumble.',
      '- General Awareness: Conceptual static + 2025–2026 current affairs traps—ZERO trivial one-liners.',
    ].join('\n');
  }

  return [
    langInstruction,
    formatRules,
    'EXPLANATION & TRAP ANALYSIS RULE: Keep every question\'s "explanation" concise (2–3 crisp lines max): cite the key fact/Article/Act/formula and briefly note why the main distractor is a trap.',
    'FORMATTING RULE: Use "\\n" newlines inside "question" before numbered statements (1., 2., 3.) or Assertion/Reason lines.',
  ].join('\n\n');
}

function extractJsonArraySafe(rawText: string): unknown[] | null {
  const trimmed = rawText.trim();
  if (!trimmed) return null;
  const fencedMatch = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const candidate = fencedMatch ? fencedMatch[1].trim() : trimmed;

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
    const firstBracket = candidate.indexOf('[');
    const lastBracket = candidate.lastIndexOf(']');
    if (firstBracket !== -1 && lastBracket > firstBracket) {
      try {
        const parsed = JSON.parse(candidate.slice(firstBracket, lastBracket + 1));
        if (Array.isArray(parsed)) return parsed;
      } catch {
        // Fall through to truncated array salvage
      }
    }
    if (firstBracket !== -1) {
      let searchFrom = candidate.length;
      for (let attempts = 0; attempts < 5; attempts++) {
        const lastObjEnd = candidate.lastIndexOf('}', searchFrom);
        if (lastObjEnd <= firstBracket) break;
        const salvaged = `${candidate.slice(firstBracket, lastObjEnd + 1)}]`;
        try {
          const parsed = JSON.parse(salvaged);
          if (Array.isArray(parsed) && parsed.length > 0) return parsed;
        } catch {
          searchFrom = lastObjEnd - 1;
        }
      }
    }
  }
  return null;
}

async function callGeminiWithFallback(params: {
  apiKey: string;
  systemInstruction: string;
  prompt: string;
  maxOutputTokens: number;
  timeoutMs: number;
}): Promise<string> {
  let lastError = 'Gemini request failed.';

  for (const model of MODEL_CANDIDATES) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), params.timeoutMs);

    try {
      const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`;
      const response = await fetch(endpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-goog-api-key': params.apiKey,
        },
        signal: controller.signal,
        body: JSON.stringify({
          systemInstruction: {
            parts: [{ text: params.systemInstruction }],
          },
          contents: [
            {
              role: 'user',
              parts: [{ text: params.prompt }],
            },
          ],
          generationConfig: {
            maxOutputTokens: params.maxOutputTokens,
            responseMimeType: 'application/json',
            responseSchema: {
              type: 'ARRAY',
              items: {
                type: 'OBJECT',
                properties: {
                  category: { type: 'STRING' },
                  question: { type: 'STRING' },
                  options: {
                    type: 'ARRAY',
                    items: { type: 'STRING' },
                  },
                  correctIndex: { type: 'INTEGER' },
                  explanation: { type: 'STRING' },
                },
                required: [
                  'category',
                  'question',
                  'options',
                  'correctIndex',
                  'explanation',
                ],
              },
            },
          },
        }),
      });

      const bodyText = await response.text();
      if (!response.ok) {
        lastError = `HTTP ${response.status} from ${model}: ${bodyText.slice(0, 180)}`;
        if (
          response.status === 404 ||
          response.status === 429 ||
          response.status === 502 ||
          response.status === 503 ||
          response.status === 504
        ) {
          continue;
        }
        throw new Error(lastError);
      }

      const data = JSON.parse(bodyText) as {
        candidates?: Array<{
          content?: { parts?: Array<{ text?: string }> };
        }>;
      };
      const text =
        data.candidates?.[0]?.content?.parts
          ?.map((p) => p.text || '')
          .join('')
          .trim() || '';

      if (text) return text;
      lastError = `Empty response from ${model}`;
    } catch (err: unknown) {
      if (err instanceof Error && err.name === 'AbortError') {
        lastError = `Model ${model} timed out after ${params.timeoutMs}ms`;
        continue;
      }
      lastError = err instanceof Error ? err.message : String(err);
      if (lastError.includes('HTTP 400') || lastError.includes('HTTP 401') || lastError.includes('HTTP 403')) {
        throw new Error(lastError);
      }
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

  let body: Record<string, unknown>;
  try {
    body = (await context.request.json()) as Record<string, unknown>;
  } catch {
    return new Response(JSON.stringify({ error: 'Invalid JSON request body.' }), {
      status: 400,
      headers: JSON_HEADERS,
    });
  }

  const {
    examId,
    blueprintId,
    batchIndex,
    totalBatches,
    sectionPlan,
    language,
    setSeed,
    subject,
    topicTitle,
  } = body;

  if (!isValidExam(examId)) {
    return new Response(JSON.stringify({ error: 'Invalid examId specified.' }), {
      status: 400,
      headers: JSON_HEADERS,
    });
  }

  const lang: 'en' | 'te_en' | 'hi' =
    language === 'hi' ? 'hi' : language === 'te_en' ? 'te_en' : 'en';
  const safeBatchIndex = Math.max(0, Number(batchIndex) || 0);
  const safeTotalBatches = Math.max(1, Number(totalBatches) || 1);
  const cleanBlueprintId =
    typeof blueprintId === 'string' && blueprintId.trim()
      ? blueprintId.trim().slice(0, 40)
      : examId.toLowerCase();
  const cleanSeed =
    typeof setSeed === 'string' && setSeed.trim()
      ? setSeed.trim().replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 40)
      : 'set1';

  const rawPlan = Array.isArray(sectionPlan) ? sectionPlan : [];
  const sanitizedPlan = rawPlan
    .map((entry: unknown) => {
      if (!entry || typeof entry !== 'object') return null;
      const e = entry as Record<string, unknown>;
      const sec = String(e.section || '').trim().slice(0, 120);
      const cnt = Math.min(Math.max(Number(e.count) || 0, 1), 25);
      return sec ? { section: sec, count: cnt } : null;
    })
    .filter((x): x is { section: string; count: number } => x !== null);

  const examInfo = EXAM_META[examId];
  const fallbackSubject =
    typeof subject === 'string' && subject.trim()
      ? subject.trim().slice(0, 120)
      : examInfo.defaultSubject;

  const finalPlan =
    sanitizedPlan.length > 0
      ? sanitizedPlan
      : [{ section: fallbackSubject, count: 10 }];

  let batchTotal = finalPlan.reduce((sum, s) => sum + s.count, 0);
  if (batchTotal > 25) batchTotal = 25;

  const sectionAllocationLines = finalPlan
    .map((p, idx) => `${idx + 1}. "${p.section}": EXACTLY ${p.count} questions`)
    .join('\n');

  const expectedSectionList: string[] = [];
  for (const p of finalPlan) {
    for (let k = 0; k < p.count; k++) {
      if (expectedSectionList.length < batchTotal) {
        expectedSectionList.push(p.section);
      }
    }
  }

  const hardnessBlock = buildExamHardnessRules(
    examId,
    cleanBlueprintId,
    batchTotal,
    lang
  );

  const prompt = [
    `You are setting Batch ${safeBatchIndex + 1} of ${safeTotalBatches} for an authentic ${examInfo.fullName} examination paper${
      topicTitle ? ` (${String(topicTitle).slice(0, 120)})` : ''
    } [Paper Variant: ${cleanSeed}].`,
    `Generate EXACTLY ${batchTotal} unique, non-repeating, exam-grade MCQs following this EXACT section distribution:`,
    sectionAllocationLines,
    `STRICT SYLLABUS BOUNDARY: Stay 100% inside official ${examInfo.label} scope (${examInfo.syllabusFocus}). Strictly avoid: ${examInfo.forbiddenTopics}.`,
    hardnessBlock,
    `OUTPUT FORMAT: Return ONLY a valid JSON array of EXACTLY ${batchTotal} objects with this exact schema:`,
    `{"category": "Exact section name from above", "question": "string (use \\n before numbered statements)", "options": ["optA", "optB", "optC", "optD"], "correctIndex": 0, "explanation": "Concise 2-3 crisp lines: key fact + why the main distractor is a trap"}`,
  ].join('\n\n');

  try {
    const rawText = await callGeminiWithFallback({
      apiKey,
      systemInstruction:
        'You are a senior Indian competitive examination paper setter (UPSC/APPSC/TGPSC/SSC/IBPS/RRB). Produce exact-count, rigorous, trap-tested 4-option MCQs with concise 2-3 line explanations and zero easy one-liners.',
      prompt,
      maxOutputTokens: batchTotal <= 10 ? 3500 : 8192,
      timeoutMs: batchTotal <= 10 ? 26000 : 44000,
    });

    const rawQuestions = extractJsonArraySafe(rawText);
    if (!rawQuestions || rawQuestions.length === 0) {
      return new Response(
        JSON.stringify({
          error: 'Could not parse structured MCQ JSON from model response.',
        }),
        { status: 502, headers: JSON_HEADERS }
      );
    }

    const normalized = rawQuestions
      .slice(0, batchTotal)
      .map((item, idx) => {
        if (!item || typeof item !== 'object') return null;
        const qObj = item as Record<string, unknown>;
        const opts = Array.isArray(qObj.options)
          ? qObj.options.slice(0, 4).map((o) => String(o).trim())
          : [];
        if (opts.length !== 4 || opts.some((o) => o.length === 0)) return null;
        const cIdx = Number(qObj.correctIndex);
        const safeIndex =
          Number.isInteger(cIdx) && cIdx >= 0 && cIdx <= 3 ? cIdx : 0;
        const rawCat = String(qObj.category || '').trim();
        const assignedSection =
          expectedSectionList[idx] ||
          finalPlan[0]?.section ||
          rawCat ||
          'General Studies';

        return {
          id: `gq-${cleanBlueprintId}-b${safeBatchIndex}-${idx}-${Date.now()}`,
          category: assignedSection,
          question: String(qObj.question || '').trim(),
          options: opts as [string, string, string, string],
          correctIndex: safeIndex,
          explanation: String(
            qObj.explanation || 'Verified against official commission syllabus.'
          ).trim(),
        };
      })
      .filter(
        (q): q is NonNullable<typeof q> => q !== null && q.question.length > 0
      );

    if (normalized.length < Math.min(5, batchTotal)) {
      return new Response(
        JSON.stringify({
          error: `Batch ${safeBatchIndex + 1} returned insufficient valid questions (${normalized.length}/${batchTotal}).`,
        }),
        { status: 502, headers: JSON_HEADERS }
      );
    }

    return new Response(
      JSON.stringify({
        batchIndex: safeBatchIndex,
        questions: normalized,
      }),
      { status: 200, headers: JSON_HEADERS }
    );
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Mock batch generation failed.';
    const isTimeout = message.toLowerCase().includes('timed out');
    return new Response(JSON.stringify({ error: message }), {
      status: isTimeout ? 504 : 502,
      headers: JSON_HEADERS,
    });
  }
}
