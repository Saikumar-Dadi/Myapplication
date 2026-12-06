import { GoogleGenAI, ThinkingLevel } from '@google/genai';
import { EXAM_CONFIGS } from '../data/exams';
import {
  CurrentAffairsItem,
  ExamId,
  GroundingSource,
  NoteLanguage,
  QuizQuestion,
  StudyDay,
} from '../types';

export const CLIENT_GEMINI_MODEL = 'gemini-2.5-flash';
const CLIENT_GEMINI_FALLBACK_MODELS = [
  CLIENT_GEMINI_MODEL,
  'gemini-3.5-flash-lite',
  'gemini-3.1-flash-lite',
  'gemini-4-hydrogen',
] as const;
const unavailableClientModels = new Set<string>();
export const CLIENT_RETRY_DELAY_MS = 1500;

/**
 * Resolves the Gemini API key safely across Vite/Cloudflare Pages (`import.meta.env`)
 * and Node/AI Studio (`process.env`) without throwing `ReferenceError: process is not defined`.
 */
export function resolveGeminiApiKey(): string {
  const metaEnv =
    typeof import.meta !== 'undefined' &&
    (import.meta as unknown as { env?: Record<string, string | undefined> }).env
      ? (import.meta as unknown as { env: Record<string, string | undefined> }).env
      : undefined;
  const nodeEnv =
    typeof process !== 'undefined' && process.env ? process.env : undefined;

  const raw =
    metaEnv?.VITE_GEMINI_API_KEY ||
    metaEnv?.GEMINI_API_KEY ||
    nodeEnv?.GEMINI_API_KEY ||
    nodeEnv?.VITE_GEMINI_API_KEY ||
    '';
  return typeof raw === 'string' ? raw.trim() : '';
}

export function getErrorMessage(err: unknown): string {
  if (err instanceof Error) return err.message || err.name;
  if (typeof err === 'string') return err;
  if (err && typeof err === 'object') {
    const rec = err as Record<string, unknown>;
    if (typeof rec.error === 'string') return rec.error;
    if (typeof rec.message === 'string') return rec.message;
    try {
      return JSON.stringify(err);
    } catch {
      return String(err);
    }
  }
  return String(err ?? 'Unknown error');
}

export function isTransientRateOrNetworkError(err: unknown): boolean {
  const status = (err as { status?: number })?.status;
  const msg = getErrorMessage(err).toLowerCase();
  return (
    status === 429 ||
    status === 502 ||
    status === 503 ||
    status === 504 ||
    msg.includes('429') ||
    msg.includes('resource_exhausted') ||
    msg.includes('rate limit') ||
    msg.includes('quota') ||
    msg.includes('network') ||
    msg.includes('failed to fetch') ||
    msg.includes('fetch failed') ||
    msg.includes('timed out') ||
    msg.includes('502') ||
    msg.includes('503') ||
    msg.includes('504') ||
    msg.includes('unavailable') ||
    msg.includes('overloaded')
  );
}

function sleepAbortable(ms: number, signal?: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) {
      reject(new DOMException('Aborted', 'AbortError'));
      return;
    }
    const timer = window.setTimeout(() => {
      signal?.removeEventListener('abort', onAbort);
      resolve();
    }, ms);
    const onAbort = () => {
      window.clearTimeout(timer);
      reject(new DOMException('Aborted', 'AbortError'));
    };
    signal?.addEventListener('abort', onAbort, { once: true });
  });
}

function extractJsonObject(rawText: string): Record<string, unknown> | null {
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
    const first = candidate.indexOf('{');
    const last = candidate.lastIndexOf('}');
    if (first !== -1 && last > first) {
      try {
        const parsed = JSON.parse(candidate.slice(first, last + 1));
        if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
          return parsed as Record<string, unknown>;
        }
      } catch {
        // Ignore parse failure
      }
    }
  }
  return null;
}

function extractJsonArray(rawText: string): unknown[] | null {
  const trimmed = rawText.trim();
  if (!trimmed) return null;
  const fenced = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const candidate = fenced ? fenced[1].trim() : trimmed;
  try {
    const parsed = JSON.parse(candidate);
    if (Array.isArray(parsed)) return parsed;
    if (parsed && typeof parsed === 'object') {
      const obj = parsed as Record<string, unknown>;
      for (const k of ['items', 'questions', 'days', 'data']) {
        if (Array.isArray(obj[k])) return obj[k] as unknown[];
      }
    }
  } catch {
    const first = candidate.indexOf('[');
    const last = candidate.lastIndexOf(']');
    if (first !== -1 && last > first) {
      try {
        const parsed = JSON.parse(candidate.slice(first, last + 1));
        if (Array.isArray(parsed)) return parsed;
      } catch {
        // Ignore parse failure
      }
    }
  }
  return null;
}

function sanitizeStrArr(val: unknown): string[] {
  if (!Array.isArray(val)) return [];
  return val.map((x) => String(x || '').trim()).filter(Boolean);
}

function extractGroundingSources(resp: unknown): GroundingSource[] {
  const r = resp as {
    candidates?: Array<{
      groundingMetadata?: {
        groundingChunks?: Array<{
          web?: { uri?: string; title?: string };
        }>;
      };
    }>;
  };
  const chunks = r?.candidates?.[0]?.groundingMetadata?.groundingChunks;
  if (!Array.isArray(chunks)) return [];
  const seen = new Map<string, GroundingSource>();
  for (const ch of chunks) {
    const uri = typeof ch?.web?.uri === 'string' ? ch.web.uri.trim() : '';
    if (!uri || !/^https?:\/\//i.test(uri) || seen.has(uri)) continue;
    const title =
      typeof ch?.web?.title === 'string' && ch.web.title.trim()
        ? ch.web.title.trim()
        : uri.replace(/^https?:\/\/(www\.)?/i, '').split('/')[0];
    seen.set(uri, { title, uri });
  }
  return Array.from(seen.values()).slice(0, 12);
}

function isModelUnavailableError(err: unknown): boolean {
  const status = (err as { status?: number })?.status;
  const msg = getErrorMessage(err).toLowerCase();
  return (
    status === 404 ||
    msg.includes('not_found') ||
    msg.includes('404') ||
    msg.includes('no longer available') ||
    msg.includes('not supported')
  );
}

async function generateContentWithRetry(params: {
  contents: string;
  config?: Record<string, unknown>;
  signal?: AbortSignal;
}) {
  const apiKey = resolveGeminiApiKey();
  if (!apiKey) {
    throw new Error(
      'GEMINI_API_KEY / VITE_GEMINI_API_KEY is not configured for direct browser generation.'
    );
  }
  const ai = new GoogleGenAI({ apiKey });

  const invokeModel = async (modelName: string) => {
    if (params.signal?.aborted) {
      throw new DOMException('Aborted', 'AbortError');
    }
    const requestConfig: Record<string, unknown> = params.config
      ? { ...params.config }
      : {};
    if (modelName.startsWith('gemini-4')) {
      requestConfig.thinkingConfig = { thinkingLevel: ThinkingLevel.LOW };
    }
    const resp = await ai.models.generateContent({
      model: modelName,
      contents: params.contents,
      config: Object.keys(requestConfig).length > 0 ? requestConfig : undefined,
    });
    if (params.signal?.aborted) {
      throw new DOMException('Aborted', 'AbortError');
    }
    return resp;
  };

  const candidates = CLIENT_GEMINI_FALLBACK_MODELS.filter(
    (m) => !unavailableClientModels.has(m)
  );
  const modelsToTry = candidates.length > 0 ? candidates : [CLIENT_GEMINI_MODEL];
  let lastErr: unknown = null;

  for (const modelName of modelsToTry) {
    try {
      return await invokeModel(modelName);
    } catch (err: unknown) {
      if (err instanceof Error && err.name === 'AbortError') throw err;
      if (isModelUnavailableError(err)) {
        unavailableClientModels.add(modelName);
        console.warn(
          `[clientGemini] Model ${modelName} unavailable (404), trying next model:`,
          getErrorMessage(err)
        );
        lastErr = err;
        continue;
      }
      if (isTransientRateOrNetworkError(err)) {
        const msg = getErrorMessage(err);
        console.warn(
          `[clientGemini] Transient error on ${modelName}, auto-retrying after ${CLIENT_RETRY_DELAY_MS}ms:`,
          msg
        );
        await sleepAbortable(CLIENT_RETRY_DELAY_MS, params.signal);
        try {
          return await invokeModel(modelName);
        } catch (retryErr: unknown) {
          if (retryErr instanceof Error && retryErr.name === 'AbortError') throw retryErr;
          if (isModelUnavailableError(retryErr) || isTransientRateOrNetworkError(retryErr)) {
            lastErr = retryErr;
            continue;
          }
          throw retryErr;
        }
      }
      throw err;
    }
  }

  throw lastErr instanceof Error
    ? lastErr
    : new Error(getErrorMessage(lastErr ?? 'Gemini generation failed across available models.'));
}

function getValidExamId(val: unknown): ExamId {
  if (
    val === 'UPSC' ||
    val === 'APPSC_G1' ||
    val === 'APPSC_G2' ||
    val === 'TGPSC' ||
    val === 'SSC_CGL' ||
    val === 'RRB_NTPC' ||
    val === 'IBPS_PO'
  ) {
    return val;
  }
  return 'UPSC';
}

function getLangInstruction(lang: NoteLanguage): string {
  if (lang === 'te_en') {
    return 'Write 100% in fluent, authoritative Telugu Akademi standard Telugu script (తెలుగు లిపి), placing English technical terms in brackets ONLY once on first mention.';
  }
  if (lang === 'hi') {
    return 'Write 100% in authoritative UPSC/NCERT standard Hindi (देवनागरी लिपि), placing essential English technical terms in brackets once on first mention.';
  }
  return 'Write in crystal-clear, authoritative Indian competitive-exam textbook English.';
}

async function generateLearnNoteDirect(
  body: Record<string, unknown>,
  signal?: AbortSignal
): Promise<unknown> {
  const examId = getValidExamId(body.examId);
  const examCfg = EXAM_CONFIGS[examId];
  const subject = String(body.subject || examCfg.officialSubjects[0].name).trim();
  const topicId = String(body.topicId || 'topic').trim();
  const topicTitle = String(body.topicTitle || 'Core Exam Chapter').trim();
  const topicDescription = String(body.topicDescription || '').trim();
  const referenceBook = String(body.referenceBook || 'Standard Reference Textbook').trim();
  const lang: NoteLanguage =
    body.language === 'te_en' ? 'te_en' : body.language === 'hi' ? 'hi' : 'en';

  const systemInstruction =
    'You are India foremost Civil Services & Competitive Exams professor (M. Laxmikanth, Ramesh Singh, Spectrum, NCERT, Telugu Akademi). Produce complete, unabridged textbook notes with zero repetition across sections.';

  const prompt = [
    `Produce a COMPLETE, UNABRIDGED textbook-depth chapter teaching "${topicTitle}" for ${examCfg.fullName} under "${subject}" (Reference: ${referenceBook}).`,
    topicDescription ? `Sub-topics: ${topicDescription}` : '',
    `Strict exam scope: ${examCfg.strictSyllabusNote}`,
    getLangInstruction(lang),
    `Return ONLY a valid JSON object matching this exact schema:`,
    `{`,
    `  "summary": "3-4 sentence executive chapter overview",`,
    `  "staticFoundation": {`,
    `    "overview": "Section 1A: Complete intuitive conceptual foundation with Indian context",`,
    `    "evolutionAndArticles": ["Section 1B: 5-7 detailed concept-by-concept explanations with concrete Indian examples"],`,
    `    "mechanismsAndPowers": ["Section 2: 5-7 technical provisions, Constitutional Articles/Amendments, formulas with worked examples, or institutional mechanisms distinct from Section 1"],`,
    `    "comparisonTable": { "title": "Key Comparison Matrix", "headers": ["Parameter", "Aspect A", "Aspect B"], "rows": [["Row 1", "Detail A", "Detail B"]] }`,
    `  },`,
    `  "dynamicCurrentLinkage": ["Section 3B: 3-4 verified 2025-2026 policy, SC/HC, Budget, RBI, or institutional updates"],`,
    `  "prelimsEdge": {`,
    `    "highYieldFacts": ["Section 3A: 4-5 key exceptions, comparisons & high-yield exam facts"],`,
    `    "examinerTraps": ["Section 3C: 3-4 exact Prelims statement-twisting traps"]`,
    `  },`,
    `  "mainsBlueprint": {`,
    `    "gsPaper": "Relevant paper/stage mapping",`,
    `    "significance": ["3 analytical significance points"],`,
    `    "challenges": ["3 structural challenges"],`,
    `    "wayForward": ["3 committee-backed reforms"],`,
    `    "introAndConclusion": "Ready analytical intro and conclusion hook",`,
    `    "practiceQuestion": "Representative PYQ / Mains descriptive question",`,
    `    "modelAnswerFramework": ["4 structured model answer points"]`,
    `  },`,
    `  "quickRevisionSummary": ["4-5 rapid-fire revision takeaways"],`,
    `  "memoryMnemonics": [{"title": "Concept hook", "trick": "Short acronym/code", "breakdown": "Clear breakdown"}]`,
    `}`,
  ]
    .filter(Boolean)
    .join('\n');

  const resp = await generateContentWithRetry({
    contents: prompt,
    config: {
      systemInstruction,
      maxOutputTokens: 8192,
      responseMimeType: 'application/json',
    },
    signal,
  });

  const rawText = (resp.text ?? '').trim();
  const parsed = extractJsonObject(rawText);
  if (!parsed) {
    throw new Error('Model returned invalid JSON for textbook chapter notes.');
  }

  const sf = (parsed.staticFoundation && typeof parsed.staticFoundation === 'object'
    ? parsed.staticFoundation
    : {}) as Record<string, unknown>;
  const pe = (parsed.prelimsEdge && typeof parsed.prelimsEdge === 'object'
    ? parsed.prelimsEdge
    : {}) as Record<string, unknown>;
  const mb = (parsed.mainsBlueprint && typeof parsed.mainsBlueprint === 'object'
    ? parsed.mainsBlueprint
    : {}) as Record<string, unknown>;

  const evolutionAndArticles = sanitizeStrArr(sf.evolutionAndArticles);
  const mechanismsAndPowers = sanitizeStrArr(sf.mechanismsAndPowers);
  const overview = String(sf.overview || parsed.summary || '').trim();
  if (!overview && evolutionAndArticles.length === 0 && mechanismsAndPowers.length === 0) {
    throw new Error('Generated chapter notes were empty.');
  }

  const compRaw = sf.comparisonTable as Record<string, unknown> | undefined;
  const compHeaders = compRaw ? sanitizeStrArr(compRaw.headers) : [];
  const compRows =
    compRaw && Array.isArray(compRaw.rows)
      ? compRaw.rows
          .filter((r) => Array.isArray(r))
          .map((r) => (r as unknown[]).map((c) => String(c ?? '').trim()))
          .filter((r) => r.length > 0)
      : [];

  const section = {
    summary: String(parsed.summary || overview).trim(),
    staticFoundation: {
      overview: overview || String(parsed.summary || '').trim(),
      evolutionAndArticles,
      mechanismsAndPowers,
      ...(compHeaders.length >= 2 && compRows.length > 0
        ? {
            comparisonTable: {
              title: String(compRaw?.title || 'Key Comparison Matrix').trim(),
              headers: compHeaders,
              rows: compRows,
            },
          }
        : {}),
    },
    dynamicCurrentLinkage: sanitizeStrArr(parsed.dynamicCurrentLinkage),
    prelimsEdge: {
      highYieldFacts: sanitizeStrArr(pe.highYieldFacts),
      examinerTraps: sanitizeStrArr(pe.examinerTraps),
    },
    mainsBlueprint: {
      gsPaper: String(mb.gsPaper || `${examCfg.label} Mains`).trim(),
      significance: sanitizeStrArr(mb.significance),
      challenges: sanitizeStrArr(mb.challenges),
      wayForward: sanitizeStrArr(mb.wayForward),
      introAndConclusion: String(mb.introAndConclusion || '').trim(),
      practiceQuestion: String(mb.practiceQuestion || '').trim(),
      modelAnswerFramework: sanitizeStrArr(mb.modelAnswerFramework),
    },
    quickRevisionSummary: sanitizeStrArr(parsed.quickRevisionSummary),
    memoryMnemonics: Array.isArray(parsed.memoryMnemonics)
      ? parsed.memoryMnemonics
          .filter((m) => m && typeof m === 'object')
          .map((m) => {
            const rec = m as Record<string, unknown>;
            return {
              title: String(rec.title || 'Memory Hook').trim(),
              trick: String(rec.trick || '').trim(),
              breakdown: String(rec.breakdown || rec.trick || '').trim(),
            };
          })
          .filter((m) => m.trick.length > 0)
      : [],
  };

  return {
    note: {
      topicId,
      subject,
      title: topicTitle,
      referenceBook,
      [lang]: section,
      sources: [],
    },
  };
}

function normalizeClientCaItems(
  rawArr: unknown[],
  defaultDate: string,
  defaultSubject: string,
  sources: GroundingSource[]
): CurrentAffairsItem[] {
  return rawArr
    .slice(0, 8)
    .map((entry, idx): CurrentAffairsItem | null => {
      if (!entry || typeof entry !== 'object') return null;
      const obj = entry as Record<string, unknown>;
      const headline = String(obj.headline || '').trim();
      if (!headline) return null;
      const coreEventEn = sanitizeStrArr(obj.coreEventEn ?? obj.coreEvent);
      const prelimsFactSheetEn = sanitizeStrArr(
        obj.prelimsFactSheetEn ?? obj.prelimsFactSheet
      );
      const prelimsTrapsEn = sanitizeStrArr(obj.prelimsTrapsEn ?? obj.prelimsTraps);
      const mainsPointsEn = sanitizeStrArr(obj.mainsPointsEn ?? obj.mainsPoints);
      const fallbackSrc = sources[idx % Math.max(1, sources.length)];
      return {
        id: `ca-${Date.now()}-${idx}`,
        headline,
        date: String(obj.date || defaultDate).trim(),
        subject: String(obj.subject || defaultSubject).trim(),
        sourceName: String(obj.sourceName || 'Source: PIB / The Hindu').trim(),
        sourceUrl:
          typeof obj.sourceUrl === 'string' && obj.sourceUrl.startsWith('http')
            ? obj.sourceUrl
            : fallbackSrc?.uri,
        sourceTitle:
          typeof obj.sourceTitle === 'string' && obj.sourceTitle.trim()
            ? obj.sourceTitle.trim()
            : fallbackSrc?.title,
        staticSyllabusLink: String(
          obj.staticSyllabusLink || `${defaultSubject} -> Current Governance`
        ).trim(),
        coreEventEn:
          coreEventEn.length > 0 ? coreEventEn : [headline],
        coreEventTeEn: coreEventEn.length > 0 ? coreEventEn : [headline],
        prelimsFactSheetEn:
          prelimsFactSheetEn.length > 0
            ? prelimsFactSheetEn
            : [`Relevant to ${defaultSubject}`],
        prelimsFactSheetTeEn:
          prelimsFactSheetEn.length > 0
            ? prelimsFactSheetEn
            : [`Relevant to ${defaultSubject}`],
        prelimsTrapsEn,
        examTakeawayEn: String(
          obj.examTakeawayEn ||
            obj.examTakeaway ||
            'Connect this development to institutional governance and constitutional provisions.'
        ).trim(),
        examTakeawayTeEn: String(
          obj.examTakeawayEn ||
            obj.examTakeaway ||
            'Connect this development to institutional governance and constitutional provisions.'
        ).trim(),
        mainsPointsEn,
      };
    })
    .filter((x): x is CurrentAffairsItem => x !== null);
}

async function generateCurrentAffairsDirect(
  endpoint: string,
  body: Record<string, unknown>,
  signal?: AbortSignal
): Promise<unknown> {
  const examId = getValidExamId(body.examId);
  const examCfg = EXAM_CONFIGS[examId];
  const isMonthly = endpoint.includes('monthly');
  const subject = String(body.subject || 'All Subjects').trim();
  const periodLabel = isMonthly
    ? String(body.monthISO || new Date().toISOString().slice(0, 7))
    : String(body.dateISO || new Date().toISOString().slice(0, 10));

  const prompt = [
    isMonthly
      ? `Execute a live Google Search for Indian current affairs in ${periodLabel} specifically under "${subject}" for ${examCfg.fullName}.`
      : `Execute a live Google Search for India current affairs (PIB, The Hindu, Indian Express, RBI) published around ${periodLabel} for ${examCfg.fullName}.`,
    `Compile 6 to 8 specific real-world government policies, SC rulings, RBI decisions, summits, or science/environment developments. Output ONLY a JSON array inside \`\`\`json ... \`\`\` fences where each item has: headline, date, subject, sourceName, staticSyllabusLink, coreEventEn (string[]), prelimsFactSheetEn (string[]), prelimsTrapsEn (string[]), examTakeawayEn (string), mainsPointsEn (string[]).`,
  ].join('\n');

  const resp = await generateContentWithRetry({
    contents: prompt,
    config: {
      systemInstruction:
        'You are an expert Indian competitive-exam current affairs editor. Output ONLY a valid JSON array inside ```json ... ``` fences.',
      tools: [{ googleSearch: {} }],
      maxOutputTokens: 6144,
    },
    signal,
  });

  const rawText = (resp.text ?? '').trim();
  const rawArr = extractJsonArray(rawText);
  if (!rawArr || rawArr.length === 0) {
    throw new Error('Could not extract grounded Current Affairs items from Gemini.');
  }
  const sources = extractGroundingSources(resp);
  const items = normalizeClientCaItems(
    rawArr,
    periodLabel,
    subject === 'All Subjects' ? 'Polity & Governance' : subject,
    sources
  );
  if (items.length === 0) {
    throw new Error('No valid Current Affairs items returned.');
  }
  return { items, sources, grounded: true, exactDate: periodLabel };
}

async function generateQuestionsDirect(
  endpoint: string,
  body: Record<string, unknown>,
  signal?: AbortSignal
): Promise<unknown> {
  const examId = getValidExamId(body.examId);
  const examCfg = EXAM_CONFIGS[examId];
  const lang: NoteLanguage =
    body.language === 'te_en' ? 'te_en' : body.language === 'hi' ? 'hi' : 'en';
  const subject = String(body.subject || examCfg.officialSubjects[0].name).trim();
  const count = Math.min(25, Math.max(5, Number(body.questionCount) || 15));
  const isPyq = endpoint.includes('pyq');
  const title = String(
    body.paperTitle || body.topicTitle || `${examCfg.label} Practice Set`
  ).trim();
  const yearRange = String(body.yearRange || '2024').trim();

  const prompt = [
    isPyq
      ? `Recall and reconstruct ${count} authentic Previous Year Questions from ${examCfg.fullName} (${yearRange}) [${title}] under "${subject}".`
      : `Generate ${count} high-yield exam-standard MCQs for ${examCfg.fullName} on "${title}" (${subject}).`,
    getLangInstruction(lang),
    `Return ONLY valid JSON: {"questions": [{"category": "...", "question": "...", "options": ["A", "B", "C", "D"], "correctIndex": 0, "explanation": "..."}]}.`,
  ].join('\n');

  const resp = await generateContentWithRetry({
    contents: prompt,
    config: {
      systemInstruction:
        'You are a senior UPSC/APPSC/TGPSC/SSC/IBPS/RRB exam paper setter. Return strict JSON matching the requested schema.',
      maxOutputTokens: 8192,
      responseMimeType: 'application/json',
    },
    signal,
  });

  const rawText = (resp.text ?? '').trim();
  const obj = extractJsonObject(rawText);
  const arr =
    obj && Array.isArray(obj.questions)
      ? obj.questions
      : extractJsonArray(rawText);
  if (!arr || arr.length === 0) {
    throw new Error('Failed to parse generated MCQ questions.');
  }

  const questions: QuizQuestion[] = arr
    .slice(0, count)
    .map((item, idx): QuizQuestion | null => {
      if (!item || typeof item !== 'object') return null;
      const q = item as Record<string, unknown>;
      const opts = Array.isArray(q.options)
        ? q.options.slice(0, 4).map((o) => String(o).replace(/^[A-D][.)]\s+/i, '').trim())
        : [];
      if (opts.length !== 4 || opts.some((o) => !o)) return null;
      const cIdx = Number(q.correctIndex);
      const safeIdx = Number.isInteger(cIdx) && cIdx >= 0 && cIdx <= 3 ? cIdx : 0;
      return {
        id: `q-${Date.now()}-${idx}`,
        category: String(q.category || subject).trim(),
        question: String(q.question || '').trim(),
        options: opts as [string, string, string, string],
        correctIndex: safeIdx,
        explanation: String(
          q.explanation || `Correct Answer: Option ${String.fromCharCode(65 + safeIdx)}.`
        ).trim(),
      };
    })
    .filter((q): q is QuizQuestion => q !== null && q.question.length > 0);

  if (questions.length === 0) {
    throw new Error('No valid MCQs parsed from Gemini response.');
  }

  if (endpoint.includes('generate-batch')) {
    return {
      batchIndex: Number(body.batchIndex) || 0,
      questions,
    };
  }

  return {
    pack: {
      id: isPyq ? 'full_mock' : 'sectional_mini',
      title,
      subtitle: `${examCfg.label} · ${subject}`,
      durationSeconds: Math.max(5 * 60, questions.length * 72),
      positiveMarks: examCfg.positiveMarks,
      negativeMarks: examCfg.negativeMarks,
      questions,
      sources: [],
    },
  };
}

async function translateSectionDirect(
  body: Record<string, unknown>,
  signal?: AbortSignal
): Promise<unknown> {
  const payload = body.payload;
  const targetLang: 'te_en' | 'hi' = body.targetLanguage === 'hi' ? 'hi' : 'te_en';
  const sectionName = String(body.sectionName || 'Study Material');

  const prompt = [
    targetLang === 'hi'
      ? `Translate all human-readable English text values in this JSON (${sectionName}) into authoritative UPSC/NCERT Hindi (देवनागरी लिपि), preserving JSON structure and array lengths verbatim.`
      : `Translate and rewrite all human-readable English text values in this JSON (${sectionName}) into natural, fluent Telugu Akademi standard Telugu (తెలుగు లిపి), preserving JSON structure and array lengths verbatim.`,
    JSON.stringify(payload),
  ].join('\n\n');

  const resp = await generateContentWithRetry({
    contents: prompt,
    config: {
      systemInstruction:
        'Preserve exact JSON keys, array lengths, and structure. Return ONLY valid JSON.',
      maxOutputTokens: 8192,
      responseMimeType: 'application/json',
    },
    signal,
  });

  const rawText = (resp.text ?? '').trim();
  const translated = Array.isArray(payload)
    ? extractJsonArray(rawText)
    : extractJsonObject(rawText);
  if (!translated) {
    throw new Error('Translation JSON could not be parsed.');
  }
  return { translated };
}

async function generateStudyPlanDirect(
  body: Record<string, unknown>,
  signal?: AbortSignal
): Promise<unknown> {
  const examId = getValidExamId(body.examId);
  const examCfg = EXAM_CONFIGS[examId];
  const startDateISO = String(body.startDateISO || new Date().toISOString().slice(0, 10));
  const dailyHours = Math.min(14, Math.max(1, Number(body.dailyHours) || 6));

  const prompt = [
    `Create a realistic 14-day study plan starting ${startDateISO} for ${examCfg.fullName} with ${dailyHours} hours/day.`,
    `Use ONLY these subjects: ${examCfg.officialSubjects.map((s) => s.name).join(', ')}.`,
    `Return ONLY valid JSON: {"days": [{"dayNumber": 1, "tasks": [{"subject": "...", "topicTitle": "...", "focusDetail": "...", "hours": ${dailyHours / 2}}]}]}.`,
  ].join('\n');

  const resp = await generateContentWithRetry({
    contents: prompt,
    config: {
      systemInstruction: 'Return strictly valid JSON matching the study schedule schema.',
      maxOutputTokens: 8192,
      responseMimeType: 'application/json',
    },
    signal,
  });

  const obj = extractJsonObject((resp.text ?? '').trim());
  const days = obj && Array.isArray(obj.days) ? obj.days : null;
  if (!days || days.length === 0) {
    throw new Error('Could not parse study plan schedule from Gemini.');
  }

  const [y, m, d] = startDateISO.split('-').map(Number);
  const schedule: StudyDay[] = days.slice(0, 30).map((entry, idx) => {
    const rec = (entry || {}) as Record<string, unknown>;
    const dt = new Date(Date.UTC(y, m - 1, d + idx));
    const dateISO = dt.toISOString().slice(0, 10);
    const rawTasks = Array.isArray(rec.tasks) ? rec.tasks : [];
    const tasks = rawTasks.slice(0, 4).map((t, tIdx) => {
      const tr = (t || {}) as Record<string, unknown>;
      return {
        id: `ai-d${idx + 1}-t${tIdx + 1}-${Date.now()}`,
        subject: String(tr.subject || examCfg.officialSubjects[0].name).trim(),
        topicTitle: String(tr.topicTitle || 'Core Revision').trim(),
        focusDetail: String(tr.focusDetail || '').trim() || undefined,
        hours: Number(tr.hours) || Number((dailyHours / 2).toFixed(1)),
      };
    });
    return {
      dayNumber: idx + 1,
      dateISO,
      status: 'pending',
      tasks,
      totalHours: Number(
        tasks.reduce((sum, t) => sum + t.hours, 0).toFixed(1)
      ),
    };
  });

  return { schedule };
}

async function generateBookOrVideoNotesDirect(
  endpoint: string,
  body: Record<string, unknown>,
  signal?: AbortSignal
): Promise<unknown> {
  const examId = getValidExamId(body.examId);
  const examCfg = EXAM_CONFIGS[examId];
  const lang: NoteLanguage =
    body.language === 'te_en' ? 'te_en' : body.language === 'hi' ? 'hi' : 'en';
  const title = String(body.title || body.videoTitle || 'Reference Material').trim();
  const subject = String(body.subject || examCfg.officialSubjects[0].name).trim();
  const isEbook = endpoint.includes('ebooks');

  const prompt = isEbook
    ? [
        `Generate chapter-wise revision notes for the book "${title}" under "${subject}" for ${examCfg.fullName}.`,
        getLangInstruction(lang),
        `Return ONLY valid JSON: {"overview": "...", "chapterSummaries": ["..."], "prelimsTraps": ["..."], "mainsLinkage": "..."}.`,
      ].join('\n')
    : [
        `Generate exam-ready lecture notes for "${title}" under "${subject}" for ${examCfg.fullName}.`,
        getLangInstruction(lang),
        `Return ONLY valid JSON: {"overview": "...", "keyTakeaways": ["..."], "prelimsTraps": ["..."], "mainsLinkage": "..."}.`,
      ].join('\n');

  const resp = await generateContentWithRetry({
    contents: prompt,
    config: {
      systemInstruction: 'Return strictly valid JSON.',
      maxOutputTokens: 4096,
      responseMimeType: 'application/json',
    },
    signal,
  });

  const obj = extractJsonObject((resp.text ?? '').trim());
  if (!obj) {
    throw new Error('Could not parse notes JSON from Gemini.');
  }
  return obj;
}

/**
 * Runs a direct `@google/genai` (`gemini-2.5-flash`) request in the browser when
 * hosted statically (e.g. Cloudflare Pages where Express `/api/*` routes do not exist).
 */
export async function runClientGeminiFallback(
  endpoint: string,
  body: Record<string, unknown>,
  signal?: AbortSignal
): Promise<unknown> {
  if (endpoint === '/api/learn/notes') {
    return generateLearnNoteDirect(body, signal);
  }
  if (
    endpoint === '/api/current-affairs/fetch' ||
    endpoint === '/api/current-affairs/monthly'
  ) {
    return generateCurrentAffairsDirect(endpoint, body, signal);
  }
  if (
    endpoint === '/api/current-affairs/quiz' ||
    endpoint === '/api/pyq/practice' ||
    endpoint === '/api/test-series/generate' ||
    endpoint === '/api/test-series/generate-batch'
  ) {
    return generateQuestionsDirect(endpoint, body, signal);
  }
  if (endpoint === '/api/translate/section') {
    return translateSectionDirect(body, signal);
  }
  if (endpoint === '/api/study-plan/generate') {
    return generateStudyPlanDirect(body, signal);
  }
  if (endpoint === '/api/videos/notes' || endpoint === '/api/ebooks/notes') {
    return generateBookOrVideoNotesDirect(endpoint, body, signal);
  }
  throw new Error(`Unsupported client fallback endpoint: ${endpoint}`);
}
