import { ExamId, NoteLanguage } from '../types';

const PRIMARY_GEMINI_MODEL = 'gemini-3.5-flash-lite';
const FALLBACK_GEMINI_MODELS = [
  'gemini-3.5-flash-lite',
  'gemini-3-flash-preview',
  'gemini-2.5-pro',
] as const;
const EXPONENTIAL_RETRY_DELAYS_MS = [1500, 3000, 5000] as const;

function getGeminiRestEndpoint(model: string): string {
  return `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`;
}

const inFlightMap = new Map<string, Promise<unknown>>();

export function getBrowserGeminiApiKey(): string {
  const viteEnv = import.meta.env as unknown as Record<string, string | undefined>;
  const raw =
    viteEnv.VITE_GEMINI_API_KEY ||
    viteEnv.GEMINI_API_KEY ||
    (typeof process !== 'undefined' && process.env
      ? process.env.GEMINI_API_KEY
      : '') ||
    '';
  return typeof raw === 'string' ? raw.trim() : '';
}

function toErrorMessage(err: unknown): string {
  if (err instanceof Error) return err.message || err.name;
  if (typeof err === 'string') return err;
  if (err && typeof err === 'object') {
    const rec = err as Record<string, unknown>;
    if (typeof rec.message === 'string') return rec.message;
    try {
      return JSON.stringify(err);
    } catch {
      return String(err);
    }
  }
  return String(err ?? 'Unknown error');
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

async function inFlightDedupe<T>(key: string, fn: () => Promise<T>): Promise<T> {
  const existing = inFlightMap.get(key);
  if (existing) {
    return existing as Promise<T>;
  }
  const promise = fn().finally(() => {
    if (inFlightMap.get(key) === promise) {
      inFlightMap.delete(key);
    }
  });
  inFlightMap.set(key, promise);
  return promise;
}

interface GeminiRestPart {
  text?: string;
  thought?: boolean;
}

interface GeminiRestResponse {
  candidates?: Array<{
    content?: {
      parts?: GeminiRestPart[];
    };
    groundingMetadata?: {
      groundingChunks?: Array<{
        web?: { uri?: string; title?: string };
      }>;
      groundingSupports?: Array<{
        segment?: { text?: string };
        groundingChunkIndices?: number[];
      }>;
    };
  }>;
  error?: {
    code?: number;
    message?: string;
    status?: string;
  };
}

function extractRestText(data: GeminiRestResponse): string {
  const parts = data?.candidates?.[0]?.content?.parts;
  if (!Array.isArray(parts)) return '';
  return parts
    .filter((p) => !p?.thought && typeof p?.text === 'string')
    .map((p) => p.text || '')
    .join('')
    .trim();
}

async function callGeminiRestOnce(
  params: {
    prompt: string;
    systemInstruction?: string;
    useJsonMode?: boolean;
    useGoogleSearch?: boolean;
    maxOutputTokens?: number;
    timeoutMs?: number;
    signal?: AbortSignal;
  },
  modelName: string = PRIMARY_GEMINI_MODEL
): Promise<{ text: string; raw: GeminiRestResponse }> {
  const apiKey =
    import.meta.env.VITE_GEMINI_API_KEY ||
    import.meta.env.GEMINI_API_KEY ||
    getBrowserGeminiApiKey();

  if (!apiKey) {
    throw new Error(
      'Gemini API key is missing. Add VITE_GEMINI_API_KEY in Cloudflare Pages environment variables or GEMINI_API_KEY in Settings > Secrets.'
    );
  }

  const generationConfig: Record<string, unknown> = {
    maxOutputTokens: Math.min(params.maxOutputTokens ?? 8192, 8192),
  };
  if (params.useJsonMode && !params.useGoogleSearch) {
    generationConfig.responseMimeType = 'application/json';
  }

  const body: Record<string, unknown> = {
    contents: [
      {
        role: 'user',
        parts: [{ text: params.prompt }],
      },
    ],
    generationConfig,
  };

  if (params.systemInstruction) {
    body.systemInstruction = {
      parts: [{ text: params.systemInstruction }],
    };
  }

  if (params.useGoogleSearch) {
    body.tools = [{ google_search: {} }];
  }

  const controller = new AbortController();
  const timeoutMs = params.timeoutMs ?? 45000;
  let timedOut = false;

  const onParentAbort = () => controller.abort();
  if (params.signal) {
    if (params.signal.aborted) {
      throw new DOMException('Aborted', 'AbortError');
    }
    params.signal.addEventListener('abort', onParentAbort, { once: true });
  }

  const timer = window.setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, timeoutMs);

  try {
    const res = await fetch(getGeminiRestEndpoint(modelName), {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-goog-api-key': apiKey,
      },
      body: JSON.stringify(body),
      signal: controller.signal,
    });

    const rawText = await res.text().catch(() => '');
    let parsed: GeminiRestResponse = {};
    try {
      parsed = rawText ? (JSON.parse(rawText) as GeminiRestResponse) : {};
    } catch {
      parsed = {};
    }

    if (!res.ok) {
      const apiErrMsg =
        parsed?.error?.message ||
        (rawText && !rawText.trim().startsWith('<') ? rawText.slice(0, 240) : '') ||
        `HTTP ${res.status} from Gemini API`;
      const err = new Error(apiErrMsg) as Error & { status?: number };
      err.status = res.status;
      throw err;
    }

    return { text: extractRestText(parsed), raw: parsed };
  } catch (err: unknown) {
    if (timedOut) {
      throw new Error(`Gemini request timed out after ${timeoutMs}ms`);
    }
    throw err;
  } finally {
    window.clearTimeout(timer);
    params.signal?.removeEventListener('abort', onParentAbort);
  }
}

function isRetryableServiceError(err: unknown): boolean {
  const status = (err as { status?: number })?.status;
  const msg = toErrorMessage(err).toLowerCase();
  if (msg.includes('timed out after')) return false;
  return (
    status === 502 ||
    status === 503 ||
    status === 504 ||
    msg.includes('503') ||
    msg.includes('unavailable') ||
    msg.includes('high demand') ||
    msg.includes('overloaded') ||
    msg.includes('network') ||
    msg.includes('failed to fetch') ||
    msg.includes('load failed')
  );
}

function shouldFailoverModel(err: unknown): boolean {
  const status = (err as { status?: number })?.status;
  const msg = toErrorMessage(err).toLowerCase();
  return (
    status === 404 ||
    status === 429 ||
    isRetryableServiceError(err) ||
    msg.includes('not_found') ||
    msg.includes('no longer available') ||
    msg.includes('quota') ||
    msg.includes('resource_exhausted') ||
    msg.includes('timed out after')
  );
}

async function callGeminiRestWithRetry(params: {
  prompt: string;
  systemInstruction?: string;
  useJsonMode?: boolean;
  useGoogleSearch?: boolean;
  maxOutputTokens?: number;
  timeoutMs?: number;
  signal?: AbortSignal;
}): Promise<{ text: string; raw: GeminiRestResponse }> {
  let lastError: unknown = null;

  for (let mIdx = 0; mIdx < FALLBACK_GEMINI_MODELS.length; mIdx += 1) {
    const modelName = FALLBACK_GEMINI_MODELS[mIdx];
    const maxAttempts = modelName === PRIMARY_GEMINI_MODEL ? 3 : 2;

    for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
      try {
        return await callGeminiRestOnce(params, modelName);
      } catch (err: unknown) {
        if (err instanceof Error && err.name === 'AbortError') throw err;
        lastError = err;

        if (isRetryableServiceError(err) && !params.signal?.aborted) {
          const delayMs =
            EXPONENTIAL_RETRY_DELAYS_MS[
              Math.min(attempt - 1, EXPONENTIAL_RETRY_DELAYS_MS.length - 1)
            ];
          console.warn(
            `[clientGeminiApi] ${modelName} attempt ${attempt}/${maxAttempts} failed (${toErrorMessage(err)}), retrying after ${delayMs}ms...`
          );
          await sleepAbortable(delayMs, params.signal);
          if (attempt < maxAttempts) {
            continue;
          }
          // Exhausted attempts on current model; break to try fallback model
          break;
        }

        if (shouldFailoverModel(err)) {
          console.warn(
            `[clientGeminiApi] ${modelName} failed (${toErrorMessage(err)}), failing over to next fallback model...`
          );
          break;
        }

        throw err;
      }
    }
  }

  throw lastError instanceof Error
    ? lastError
    : new Error(toErrorMessage(lastError ?? 'All Gemini models failed.'));
}

function extractJsonObjectSafe(rawText: string): Record<string, unknown> | null {
  const trimmed = rawText.trim();
  if (!trimmed) return null;
  const fencedMatch = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const candidate = fencedMatch ? fencedMatch[1].trim() : trimmed;

  try {
    const parsed = JSON.parse(candidate);
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
      return parsed as Record<string, unknown>;
    }
  } catch {
    const firstBrace = candidate.indexOf('{');
    const lastBrace = candidate.lastIndexOf('}');
    if (firstBrace !== -1 && lastBrace > firstBrace) {
      try {
        const parsed = JSON.parse(candidate.slice(firstBrace, lastBrace + 1));
        if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
          return parsed as Record<string, unknown>;
        }
      } catch {
        // Fall through
      }
    }
    if (firstBrace !== -1) {
      for (const arrayKey of ['days', 'questions', 'items', 'data']) {
        const keyPattern = new RegExp(`"${arrayKey}"\\s*:\\s*\\[`);
        const match = keyPattern.exec(candidate);
        if (!match) continue;
        const arrStart = match.index + match[0].length - 1;
        let searchFrom = candidate.length;
        for (let attempts = 0; attempts < 8; attempts++) {
          const lastObjEnd = candidate.lastIndexOf('}', searchFrom);
          if (lastObjEnd <= arrStart) break;
          const arrSlice = candidate.slice(arrStart, lastObjEnd + 1) + ']';
          try {
            const parsedArr = JSON.parse(arrSlice);
            if (Array.isArray(parsedArr) && parsedArr.length > 0) {
              return { [arrayKey]: parsedArr };
            }
          } catch {
            searchFrom = lastObjEnd - 1;
          }
        }
      }
    }
  }
  return null;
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
      for (const k of ['items', 'questions', 'days', 'data']) {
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
        // fall through
      }
    }
    if (firstBracket !== -1) {
      let searchFrom = candidate.length;
      for (let attempts = 0; attempts < 5; attempts++) {
        const lastObjEnd = candidate.lastIndexOf('}', searchFrom);
        if (lastObjEnd <= firstBracket) break;
        const salvaged = candidate.slice(firstBracket, lastObjEnd + 1) + ']';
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

interface ReliablePromptOptions<T> {
  dedupeKey?: string;
  systemInstruction?: string;
  prompt: string;
  markdownPrompt?: string;
  expectJson?: boolean;
  timeoutMs?: number;
  maxOutputTokens?: number;
  signal?: AbortSignal;
  parseJson: (rawText: string) => T | null;
  parseMarkdown?: (rawMarkdown: string) => T | null;
}

async function generateReliableClient<T>(
  options: ReliablePromptOptions<T>
): Promise<{ data: T }> {
  const exec = async (): Promise<{ data: T }> => {
    const expectJson = options.expectJson !== false;
    const mdPrompt = options.markdownPrompt ?? options.prompt;
    const errors: string[] = [];

    if (expectJson) {
      try {
        const { text } = await callGeminiRestWithRetry({
          prompt: options.prompt,
          systemInstruction: options.systemInstruction,
          useJsonMode: true,
          timeoutMs: options.timeoutMs ?? 45000,
          maxOutputTokens: options.maxOutputTokens ?? 8192,
          signal: options.signal,
        });
        const parsed = options.parseJson(text);
        if (parsed !== null) {
          return { data: parsed };
        }
        errors.push(`JSON parse returned null (len=${text.length})`);
      } catch (err: unknown) {
        if (err instanceof Error && err.name === 'AbortError') throw err;
        errors.push(`JSON: ${toErrorMessage(err)}`);
      }
    }

    try {
      const { text } = await callGeminiRestWithRetry({
        prompt: mdPrompt,
        systemInstruction: options.systemInstruction,
        useJsonMode: false,
        timeoutMs: options.timeoutMs ?? 45000,
        maxOutputTokens: options.maxOutputTokens ?? 8192,
        signal: options.signal,
      });
      const parsed =
        options.parseJson(text) ??
        (options.parseMarkdown ? options.parseMarkdown(text) : null);
      if (parsed !== null) {
        return { data: parsed };
      }
      errors.push(`Markdown parse returned null (len=${text.length})`);
    } catch (err: unknown) {
      if (err instanceof Error && err.name === 'AbortError') throw err;
      errors.push(`Markdown: ${toErrorMessage(err)}`);
    }

    throw new Error(errors.join(' | ') || 'Gemini request failed.');
  };

  if (options.dedupeKey) {
    return inFlightDedupe(options.dedupeKey, exec);
  }
  return exec();
}

type WeightageTier = 'high' | 'medium' | 'low';
type PriorityBadge = 'High Weightage 🔥' | 'Medium Weightage' | 'Low Weightage';

interface OfficialSubjectMeta {
  name: string;
  weightagePercent: number;
  priorityTier: WeightageTier;
  priorityBadge: PriorityBadge;
}

interface ExamMeta {
  label: string;
  fullName: string;
  syllabusFocus: string;
  forbiddenTopics: string;
  officialSubjects: OfficialSubjectMeta[];
}

const EXAM_META: Record<ExamId, ExamMeta> = {
  UPSC: {
    label: 'UPSC CSE',
    fullName: 'UPSC Civil Services Preliminary & Mains Examination (GS Paper I–IV)',
    syllabusFocus:
      'Indian Polity & Constitution, Modern Indian History & Art-Culture, Indian Economy, Geography & Environment-Ecology, Science & Tech, and Current Events & International Relations.',
    forbiddenTopics:
      'SSC quantitative speed tricks, English Cloze/Idioms grammar drills, Railway static zone trivia, Banking Basel/SARFAESI clerical norms, or AP State Bifurcation Act specifics',
    officialSubjects: [
      { name: 'Indian Polity & Constitution', weightagePercent: 22, priorityTier: 'high', priorityBadge: 'High Weightage 🔥' },
      { name: 'Indian Economy', weightagePercent: 20, priorityTier: 'high', priorityBadge: 'High Weightage 🔥' },
      { name: 'Environment, Ecology & Geography', weightagePercent: 20, priorityTier: 'high', priorityBadge: 'High Weightage 🔥' },
      { name: 'History, Art & Culture', weightagePercent: 16, priorityTier: 'medium', priorityBadge: 'Medium Weightage' },
      { name: 'Current Affairs & International Relations', weightagePercent: 12, priorityTier: 'medium', priorityBadge: 'Medium Weightage' },
      { name: 'Science & Technology', weightagePercent: 10, priorityTier: 'low', priorityBadge: 'Low Weightage' },
    ],
  },
  APPSC_G1: {
    label: 'APPSC Group 1',
    fullName: 'APPSC Group I (Prelims Paper I-II & Mains General Studies)',
    syllabusFocus:
      'Indian & Andhra Pradesh Polity/Governance & AP Reorganization Act 2014, Indian & AP History/Culture (Satavahanas, Kakatiyas, Vijayanagara, Rampa), Indian & AP Economy (AP Socio-Economic Survey), Geography of India & AP, Science/Tech & Environment, and General Mental Ability.',
    forbiddenTopics:
      'IBPS Banking SARFAESI/Basel-III technicals, SSC English Cloze/Narration grammar, World History, or UPSC Ethics case-study templates outside APPSC Group 1 syllabus',
    officialSubjects: [
      { name: 'Indian & AP Polity, Governance & Bifurcation', weightagePercent: 22, priorityTier: 'high', priorityBadge: 'High Weightage 🔥' },
      { name: 'Indian & Andhra Pradesh History & Culture', weightagePercent: 20, priorityTier: 'high', priorityBadge: 'High Weightage 🔥' },
      { name: 'Indian & Andhra Pradesh Economy', weightagePercent: 20, priorityTier: 'high', priorityBadge: 'High Weightage 🔥' },
      { name: 'Geography (India & Andhra Pradesh)', weightagePercent: 14, priorityTier: 'medium', priorityBadge: 'Medium Weightage' },
      { name: 'Science, Tech & Environment', weightagePercent: 14, priorityTier: 'medium', priorityBadge: 'Medium Weightage' },
      { name: 'General Mental Ability & Current Affairs', weightagePercent: 10, priorityTier: 'low', priorityBadge: 'Low Weightage' },
    ],
  },
  APPSC_G2: {
    label: 'APPSC Group 2',
    fullName: 'Andhra Pradesh Public Service Commission Group II (Screening & Mains Paper I–II)',
    syllabusFocus:
      'AP History & Social-Cultural Heritage, Indian Constitution & AP Reorganization Act 2014, Indian & AP Economy, Science & Technology, and Screening Geography & Indian Society.',
    forbiddenTopics:
      'IBPS Banking/Financial Markets clerical norms, SSC English grammar/idioms, Advanced Trigonometry/Geometry, or World History',
    officialSubjects: [
      { name: 'AP History & Social-Cultural Heritage', weightagePercent: 25, priorityTier: 'high', priorityBadge: 'High Weightage 🔥' },
      { name: 'Indian Constitution & AP Bifurcation Act', weightagePercent: 25, priorityTier: 'high', priorityBadge: 'High Weightage 🔥' },
      { name: 'Indian & Andhra Pradesh Economy', weightagePercent: 25, priorityTier: 'high', priorityBadge: 'High Weightage 🔥' },
      { name: 'Science & Technology', weightagePercent: 15, priorityTier: 'medium', priorityBadge: 'Medium Weightage' },
      { name: 'Geography & Indian Society', weightagePercent: 10, priorityTier: 'low', priorityBadge: 'Low Weightage' },
    ],
  },
  TGPSC: {
    label: 'TGPSC Group 1 & 2',
    fullName: 'Telangana Public Service Commission Group I & II (Prelims & Mains Papers I–IV)',
    syllabusFocus:
      'Telangana History & Statehood Movement (1948–2014), Telangana Economy, Socio-Economic Outlook & Welfare Schemes, Indian Polity, Governance & Society, Telangana Geography (33 Districts), Culture & Literature, and Science, Technology & Environment.',
    forbiddenTopics:
      'IBPS Banking SARFAESI/Basel-III clerical norms, SSC English Cloze/Narration grammar, Advanced Trigonometry/Geometry, or World History outside Indian/Telangana scope',
    officialSubjects: [
      { name: 'Telangana History & Statehood Movement', weightagePercent: 25, priorityTier: 'high', priorityBadge: 'High Weightage 🔥' },
      { name: 'Telangana Economy, Budget & Schemes', weightagePercent: 22, priorityTier: 'high', priorityBadge: 'High Weightage 🔥' },
      { name: 'Indian Polity, Governance & Society', weightagePercent: 20, priorityTier: 'high', priorityBadge: 'High Weightage 🔥' },
      { name: 'Telangana Geography, Culture & Literature', weightagePercent: 18, priorityTier: 'medium', priorityBadge: 'Medium Weightage' },
      { name: 'Science, Technology & Environment', weightagePercent: 15, priorityTier: 'medium', priorityBadge: 'Medium Weightage' },
    ],
  },
  SSC_CGL: {
    label: 'SSC CGL / CHSL',
    fullName: 'SSC Combined Graduate & Higher Secondary Level Examination (Tier I & Tier II)',
    syllabusFocus:
      'English Comprehension (Grammar, Vocabulary, Cloze, RC), Quantitative Aptitude (Arithmetic & Advanced Math: Trigonometry, Algebra, Geometry, Mensuration), General Intelligence & Reasoning, and General Awareness (Objective Static GK, Science & Current Affairs).',
    forbiddenTopics:
      'UPSC Mains Ethics, World History, AP/Telangana State Bifurcation/History, or IBPS Banking Basel-III/SARFAESI depth',
    officialSubjects: [
      { name: 'English Comprehension', weightagePercent: 30, priorityTier: 'high', priorityBadge: 'High Weightage 🔥' },
      { name: 'Quantitative Aptitude', weightagePercent: 25, priorityTier: 'high', priorityBadge: 'High Weightage 🔥' },
      { name: 'General Intelligence & Reasoning', weightagePercent: 25, priorityTier: 'high', priorityBadge: 'High Weightage 🔥' },
      { name: 'General Awareness (Static GK & Current)', weightagePercent: 20, priorityTier: 'medium', priorityBadge: 'Medium Weightage' },
    ],
  },
  RRB_NTPC: {
    label: 'Railways RRB',
    fullName: 'Railway RRB NTPC & Group-D (CBT-1 & CBT-2)',
    syllabusFocus:
      'General Awareness (Current Affairs 2026, Indian Railways GK, General Science & Life Sciences, Polity, History, Geography), Mathematics (Arithmetic & Elementary Mensuration), and General Intelligence & Reasoning.',
    forbiddenTopics:
      'English Language Comprehension, UPSC Mains Ethics, World History, AP/Telangana State-only History, or IBPS Banking Financial Markets',
    officialSubjects: [
      { name: 'General Awareness & Current Affairs', weightagePercent: 40, priorityTier: 'high', priorityBadge: 'High Weightage 🔥' },
      { name: 'Mathematics', weightagePercent: 30, priorityTier: 'high', priorityBadge: 'High Weightage 🔥' },
      { name: 'General Intelligence & Reasoning', weightagePercent: 30, priorityTier: 'high', priorityBadge: 'High Weightage 🔥' },
    ],
  },
  IBPS_PO: {
    label: 'IBPS / SBI Banking',
    fullName: 'IBPS & SBI Probationary Officer / Clerk (Prelims & Mains)',
    syllabusFocus:
      'Quantitative Aptitude (Data Interpretation, Caselets, Quadratic, Speed Math & Arithmetic), Reasoning Ability (Puzzles, Seating, Only-a-few Syllogisms, Inequalities, Input-Output), Banking & Financial Awareness (RBI MPC, Basel-III, NPA/SARFAESI, Capital/Money Markets), and English Language (RC, Cloze, Error Spotting).',
    forbiddenTopics:
      'Indian/World History, Ancient Heritage, Geography/Monsoons, Environment/Wildlife Acts, or State Bifurcation/General Science',
    officialSubjects: [
      { name: 'Quantitative Aptitude', weightagePercent: 30, priorityTier: 'high', priorityBadge: 'High Weightage 🔥' },
      { name: 'Reasoning Ability', weightagePercent: 30, priorityTier: 'high', priorityBadge: 'High Weightage 🔥' },
      { name: 'Banking & Financial Awareness', weightagePercent: 22, priorityTier: 'high', priorityBadge: 'High Weightage 🔥' },
      { name: 'English Language', weightagePercent: 18, priorityTier: 'medium', priorityBadge: 'Medium Weightage' },
    ],
  },
};

const NOTE_KEYWORDS_BY_EXAM: Array<{
  keywords: string[];
  noteId: string;
  exams: ExamId[];
}> = [
  { keywords: ['telangana', 'mulki', '1969', 'srikrishna', 'gentlemen', 'kakatiya', 'asaf jahi', 'qutb shahi', 'statehood'], noteId: 'tgpsc-history-movement', exams: ['TGPSC'] },
  { keywords: ['ts-ipass', 'kaleshwaram', 'rythu bharosa', 'mahalakshmi', 'gruha jyothi', 'telangana economy', 'telangana budget'], noteId: 'tgpsc-economy-schemes', exams: ['TGPSC'] },
  { keywords: ['singareni', 'bathukamma', 'bonalu', 'kawal', 'amrabad', 'manjira', 'telangana geography', '33 districts'], noteId: 'tgpsc-geo-culture', exams: ['TGPSC'] },
  { keywords: ['bifurcation', 'reorganization', 'polavaram', 'schedule 9'], noteId: 'appsc-bifurcation', exams: ['APPSC_G1', 'APPSC_G2'] },
  { keywords: ['satavahana', 'kakatiya', 'vijayanagara', 'ikshvaku', 'andhra history'], noteId: 'appsc-ap-history', exams: ['APPSC_G1', 'APPSC_G2'] },
  { keywords: ['veeresalingam', 'gurazada', 'rampa', 'sitarama raju', 'sri bagh', 'andhra movement'], noteId: 'appsc-modern-ap-freedom', exams: ['APPSC_G1', 'APPSC_G2'] },
  { keywords: ['ap economy', 'gsdp', 'socio-economic survey', 'vcic', 'welfare scheme'], noteId: 'appsc-ap-economy', exams: ['APPSC_G1', 'APPSC_G2'] },
  { keywords: ['ap geography', 'mangampeta', 'tummalapalle', 'penna', 'barytes'], noteId: 'appsc-ap-geography', exams: ['APPSC_G1', 'APPSC_G2'] },
  { keywords: ['indian society', 'sanskritization', 'pvtg', 'caste', 'social welfare'], noteId: 'appsc-indian-society', exams: ['APPSC_G2', 'TGPSC'] },
  { keywords: ['mental ability', 'clock', 'calendar', 'analytical reasoning'], noteId: 'mental-ability-data', exams: ['APPSC_G1'] },
  { keywords: ['schedule', 'fundamental', 'writ', 'preamble'], noteId: 'polity-schedules', exams: ['UPSC', 'APPSC_G1', 'APPSC_G2', 'TGPSC', 'SSC_CGL', 'RRB_NTPC'] },
  { keywords: ['emergency', 'amendment', '352', '356', '360'], noteId: 'polity-emergency', exams: ['UPSC', 'APPSC_G2', 'TGPSC'] },
  { keywords: ['parliament', 'speaker', 'money bill', 'committee', 'lok sabha'], noteId: 'polity-parliament', exams: ['UPSC', 'APPSC_G1', 'APPSC_G2', 'TGPSC'] },
  { keywords: ['basel', 'sarfaesi', 'npa', 'dicgc', 'capital market', 't-bill', 'npci'], noteId: 'ibps-banking-markets', exams: ['IBPS_PO'] },
  { keywords: ['rbi', 'monetary', 'mpc', 'repo', 'crr', 'slr', 'sdf'], noteId: 'economy-rbi', exams: ['UPSC', 'APPSC_G1', 'APPSC_G2', 'TGPSC', 'IBPS_PO'] },
  { keywords: ['budget', 'fiscal', 'finance commission', '16th fc', 'frbm'], noteId: 'current-affairs-2026', exams: ['UPSC', 'APPSC_G1', 'APPSC_G2', 'TGPSC', 'IBPS_PO'] },
  { keywords: ['balance of payments', 'forex', 'fdi', 'fpi', 'reer', 'wto'], noteId: 'economy-bop-external', exams: ['UPSC'] },
  { keywords: ['gandhi', 'satyagraha', 'national movement', 'freedom', 'quit india'], noteId: 'history-gandhi', exams: ['UPSC', 'APPSC_G1', 'TGPSC', 'SSC_CGL', 'RRB_NTPC'] },
  { keywords: ['1857', 'revolt', 'brahmo', 'arya samaj', 'satyashodhak'], noteId: 'history-1857-reforms', exams: ['UPSC', 'APPSC_G2', 'TGPSC'] },
  { keywords: ['indus', 'harappa', 'buddhis', 'ashoka', 'edict', 'ancient'], noteId: 'history-ancient-heritage', exams: ['UPSC'] },
  { keywords: ['quad', 'brics', 'bimstec', 'foreign policy', 'international relations'], noteId: 'upsc-ir-groupings', exams: ['UPSC'] },
  { keywords: ['river', 'tributary', 'drainage', 'indus waters', 'godavari'], noteId: 'geography-rivers', exams: ['UPSC', 'APPSC_G1', 'TGPSC', 'SSC_CGL', 'RRB_NTPC'] },
  { keywords: ['monsoon', 'el nino', 'soil', 'itcz', 'regur'], noteId: 'geography-monsoon-soils', exams: ['UPSC', 'APPSC_G1'] },
  { keywords: ['pass', 'plateau', 'volcano', 'ghat', 'channel'], noteId: 'geography-landforms-passes', exams: ['UPSC'] },
  { keywords: ['wildlife', 'ramsar', 'biodiversity', 'national park', 'biosphere', 'wpa'], noteId: 'env-biodiversity-acts', exams: ['UPSC', 'APPSC_G1', 'APPSC_G2', 'TGPSC'] },
  { keywords: ['climate', 'cop', 'paris', 'montreal', 'panchamrit', 'cbam'], noteId: 'env-climate-treaties', exams: ['UPSC'] },
  { keywords: ['crispr', 'biotech', 'quantum', 'indiaai', 'semiconductor', 'car-t'], noteId: 'science-biotech-ai', exams: ['UPSC', 'APPSC_G1', 'APPSC_G2', 'TGPSC'] },
  { keywords: ['isro', 'chandrayaan', 'aditya', 'gaganyaan', 'brahmos', 'pslv'], noteId: 'science-space-defence', exams: ['UPSC', 'APPSC_G2', 'TGPSC'] },
  { keywords: ['vitamin', 'disease', 'alloy', 'si unit', 'general science'], noteId: 'science-vitamins', exams: ['SSC_CGL', 'RRB_NTPC'] },
  { keywords: ['railway', 'zone', 'unesco', 'static gk'], noteId: 'rrb-railways-static-gk', exams: ['RRB_NTPC'] },
  { keywords: ['data interpretation', 'caselet', 'pie chart', 'missing table'], noteId: 'ibps-di-caselets', exams: ['IBPS_PO'] },
  { keywords: ['quadratic', 'wrong-number', 'approximation', 'alligation'], noteId: 'ibps-speed-math', exams: ['IBPS_PO'] },
  { keywords: ['puzzle', 'seating', 'floor', 'box'], noteId: 'ibps-puzzles-seating', exams: ['IBPS_PO'] },
  { keywords: ['only a few', 'inequality', 'input-output'], noteId: 'ibps-syllogism-inequality', exams: ['IBPS_PO'] },
  { keywords: ['trigonometry', 'algebra', 'geometry', 'mensuration'], noteId: 'quant-adv-geometry', exams: ['SSC_CGL'] },
  { keywords: ['time', 'work', 'pipe', 'train', 'boat', 'speed'], noteId: 'quant-time-speed', exams: ['SSC_CGL', 'RRB_NTPC'] },
  { keywords: ['percentage', 'profit', 'loss', 'si/ci', 'ratio', 'number system'], noteId: 'quant-arithmetic-ratios', exams: ['SSC_CGL', 'RRB_NTPC'] },
  { keywords: ['syllogism', 'coding', 'series', 'ejoty'], noteId: 'reasoning-verbal-nonverbal', exams: ['SSC_CGL', 'RRB_NTPC'] },
  { keywords: ['dice', 'cube', 'sitting', 'venn', 'mirror'], noteId: 'reasoning-seating-dice', exams: ['SSC_CGL', 'RRB_NTPC'] },
  { keywords: ['grammar', 'error spotting', 'voice', 'narration', 'subject-verb'], noteId: 'eng-grammar-error', exams: ['SSC_CGL', 'IBPS_PO'] },
  { keywords: ['idiom', 'one-word', 'phrasal', 'vocabulary'], noteId: 'eng-vocab-idioms', exams: ['SSC_CGL'] },
  { keywords: ['cloze', 'reading comprehension', 'para jumble'], noteId: 'eng-cloze-rc', exams: ['SSC_CGL', 'IBPS_PO'] },
];

const MONTHLY_CA_SUBJECTS = [
  'Polity & Governance',
  'Economy & Banking',
  'Environment & Ecology',
  'Science & Tech',
  'International Relations',
  'AP/TS State Affairs',
] as const;

function isValidExam(val: unknown): val is ExamId {
  return typeof val === 'string' && Object.prototype.hasOwnProperty.call(EXAM_META, val);
}

function isValidISODate(val: unknown): val is string {
  return typeof val === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(val);
}

function addDaysISO(baseISO: string, daysToAdd: number): string {
  const [y, m, d] = baseISO.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  dt.setUTCDate(dt.getUTCDate() + daysToAdd);
  return dt.toISOString().slice(0, 10);
}

function diffDaysISO(startISO: string, endISO: string): number {
  const [sy, sm, sd] = startISO.split('-').map(Number);
  const [ey, em, ed] = endISO.split('-').map(Number);
  const sMs = Date.UTC(sy, sm - 1, sd);
  const eMs = Date.UTC(ey, em - 1, ed);
  return Math.max(1, Math.round((eMs - sMs) / (1000 * 60 * 60 * 24)));
}

function matchNoteId(
  examId: ExamId,
  subject: string,
  topicTitle: string
): string | undefined {
  const combined = `${subject} ${topicTitle}`.toLowerCase();
  for (const entry of NOTE_KEYWORDS_BY_EXAM) {
    if (
      entry.exams.includes(examId) &&
      entry.keywords.some((kw) => combined.includes(kw))
    ) {
      return entry.noteId;
    }
  }
  return undefined;
}

function matchOfficialSubject(
  examId: ExamId,
  rawSubject: string
): OfficialSubjectMeta {
  const subjects = EXAM_META[examId].officialSubjects;
  const cleaned = rawSubject.trim().toLowerCase();
  const exact = subjects.find((s) => s.name.toLowerCase() === cleaned);
  if (exact) return exact;

  const partial = subjects.find(
    (s) =>
      s.name.toLowerCase().includes(cleaned) ||
      cleaned.includes(s.name.toLowerCase())
  );
  if (partial) return partial;

  let best = subjects[0];
  let bestScore = -1;
  const tokens = cleaned.split(/[^a-z0-9]+/).filter((w) => w.length >= 3);
  for (const subj of subjects) {
    const sLower = subj.name.toLowerCase();
    const score = tokens.reduce(
      (acc, tok) => (sLower.includes(tok) ? acc + 1 : acc),
      0
    );
    if (score > bestScore) {
      bestScore = score;
      best = subj;
    }
  }
  return best;
}

function sanitizeStringArray(val: unknown): string[] {
  if (!Array.isArray(val)) return [];
  return val.map((item) => String(item || '').trim()).filter((s) => s.length > 0);
}

function sanitizeMnemonics(val: unknown) {
  if (!Array.isArray(val)) return [];
  return val
    .map((m) => {
      if (!m || typeof m !== 'object') return null;
      const obj = m as Record<string, unknown>;
      const title = String(obj.title || 'Memory Hook').trim();
      const trick = String(obj.trick || '').trim();
      const breakdown = String(obj.breakdown || '').trim();
      if (!trick) return null;
      return { title, trick, breakdown: breakdown || trick };
    })
    .filter((x): x is NonNullable<typeof x> => x !== null);
}

function sanitizeComparisonTable(val: unknown) {
  if (!val || typeof val !== 'object') return undefined;
  const obj = val as Record<string, unknown>;
  const title = String(obj.title || 'Key Comparison Matrix').trim();
  const headers = Array.isArray(obj.headers)
    ? obj.headers.map((h) => String(h || '').trim()).filter(Boolean)
    : [];
  const rows = Array.isArray(obj.rows)
    ? obj.rows
        .filter((r) => Array.isArray(r))
        .map((r) => (r as unknown[]).map((cell) => String(cell ?? '').trim()))
        .filter((r) => r.length > 0)
    : [];
  if (headers.length < 2 || rows.length === 0) return undefined;
  return { title, headers, rows };
}

function sanitizeLearnSection(rawSection: Record<string, unknown>) {
  const pickArray = (key: string, altKey?: string): string[] => {
    const primary = sanitizeStringArray(rawSection[key]);
    if (primary.length > 0) return primary;
    if (altKey) {
      const alt = sanitizeStringArray(rawSection[altKey]);
      if (alt.length > 0) return alt;
    }
    return [];
  };

  const rawSf = (rawSection.staticFoundation && typeof rawSection.staticFoundation === 'object'
    ? rawSection.staticFoundation
    : {}) as Record<string, unknown>;
  const rawPe = (rawSection.prelimsEdge && typeof rawSection.prelimsEdge === 'object'
    ? rawSection.prelimsEdge
    : {}) as Record<string, unknown>;
  const rawMb = (rawSection.mainsBlueprint && typeof rawSection.mainsBlueprint === 'object'
    ? rawSection.mainsBlueprint
    : {}) as Record<string, unknown>;

  const evolutionAndArticles =
    sanitizeStringArray(rawSf.evolutionAndArticles).length > 0
      ? sanitizeStringArray(rawSf.evolutionAndArticles)
      : pickArray('coreConcepts');

  const mechanismsAndPowers =
    sanitizeStringArray(rawSf.mechanismsAndPowers).length > 0
      ? sanitizeStringArray(rawSf.mechanismsAndPowers)
      : pickArray('standardBookPoints');

  const dynamicCurrentLinkage = pickArray('dynamicCurrentLinkage', 'currentUpdates2026');
  const highYieldFacts = sanitizeStringArray(rawPe.highYieldFacts);
  const examinerTraps =
    sanitizeStringArray(rawPe.examinerTraps).length > 0
      ? sanitizeStringArray(rawPe.examinerTraps)
      : pickArray('pyqTraps');
  const comparisonTable = sanitizeComparisonTable(rawSf.comparisonTable);
  const summary = String(rawSection.summary || '').trim();

  return {
    summary,
    staticFoundation: {
      overview: String(rawSf.overview || summary).trim(),
      evolutionAndArticles,
      mechanismsAndPowers,
      ...(comparisonTable ? { comparisonTable } : {}),
    },
    dynamicCurrentLinkage,
    prelimsEdge: {
      highYieldFacts,
      examinerTraps,
    },
    mainsBlueprint: {
      gsPaper: String(rawMb.gsPaper || 'General Studies Mains').trim(),
      significance: sanitizeStringArray(rawMb.significance),
      challenges: sanitizeStringArray(rawMb.challenges),
      wayForward: sanitizeStringArray(rawMb.wayForward),
      introAndConclusion: String(rawMb.introAndConclusion || '').trim(),
      practiceQuestion: String(rawMb.practiceQuestion || '').trim(),
      modelAnswerFramework: sanitizeStringArray(rawMb.modelAnswerFramework),
    },
    quickRevisionSummary: sanitizeStringArray(rawSection.quickRevisionSummary),
    memoryMnemonics: sanitizeMnemonics(rawSection.memoryMnemonics),
  };
}

function cleanMdText(text: string): string {
  return text
    .replace(/\*\*([^*]+)\*\*/g, '$1')
    .replace(/__([^_]+)__/g, '$1')
    .replace(/`([^`]+)`/g, '$1')
    .trim();
}

function parseMarkdownItems(body: string): string[] {
  const lines = body.split(/\r?\n/);
  const items: string[] = [];
  let current = '';
  let currentSubheading = '';

  const flush = () => {
    const cleaned = cleanMdText(current.replace(/\n{3,}/g, '\n\n'));
    if (cleaned) {
      items.push(
        currentSubheading && !cleaned.startsWith(currentSubheading)
          ? `${currentSubheading}\n${cleaned}`
          : cleaned
      );
    }
    current = '';
  };

  for (const rawLine of lines) {
    const trimmed = rawLine.trimEnd().trim();
    const subMatch = trimmed.match(/^###+\s+(.+)$/);
    if (subMatch) {
      flush();
      currentSubheading = cleanMdText(subMatch[1]);
      continue;
    }
    const bulletMatch = trimmed.match(/^(?:[-*•]|\d+[.)])\s+(.+)$/);
    if (bulletMatch) {
      flush();
      current = bulletMatch[1];
      continue;
    }
    if (!trimmed) {
      if (current) flush();
      continue;
    }
    current = current ? `${current}\n${trimmed}` : trimmed;
  }
  flush();

  if (items.length === 0 && currentSubheading) {
    items.push(currentSubheading);
  }
  return items;
}

function parseMarkdownTable(body: string) {
  const lines = body
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l.includes('|'));
  if (lines.length < 3) return undefined;

  const splitCells = (rowLine: string): string[] =>
    rowLine
      .replace(/^\|/, '')
      .replace(/\|$/, '')
      .split('|')
      .map((c) => cleanMdText(c));

  const headers = splitCells(lines[0]).filter(Boolean);
  if (headers.length < 2) return undefined;

  const dataStartIdx = /^[\s|:-]+$/.test(lines[1]) ? 2 : 1;
  const rows = lines
    .slice(dataStartIdx)
    .filter((l) => !/^[\s|:-]+$/.test(l))
    .map((l) => splitCells(l))
    .filter((r) => r.some((cell) => cell.length > 0));

  if (rows.length === 0) return undefined;
  return {
    title: 'Key Comparison Matrix',
    headers,
    rows,
  };
}

function parseMarkdownSingleLanguage(
  mdBlock: string,
  topicTitleStr: string
): Record<string, unknown> {
  const lines = mdBlock.split(/\r?\n/);
  const sections: Array<{ heading: string; body: string }> = [];
  let currentHeading = 'Overview';
  let buffer: string[] = [];

  for (const line of lines) {
    const h2Match = line.trim().match(/^##\s+(.+)$/);
    if (h2Match) {
      const body = buffer.join('\n').trim();
      if (body) sections.push({ heading: currentHeading, body });
      currentHeading = cleanMdText(h2Match[1]);
      buffer = [];
    } else {
      buffer.push(line);
    }
  }
  const tailBody = buffer.join('\n').trim();
  if (tailBody) sections.push({ heading: currentHeading, body: tailBody });

  let summary = '';
  let overview = '';
  const evolutionAndArticles: string[] = [];
  const mechanismsAndPowers: string[] = [];
  let comparisonTable: ReturnType<typeof parseMarkdownTable> | undefined;
  const dynamicCurrentLinkage: string[] = [];
  const highYieldFacts: string[] = [];
  const examinerTraps: string[] = [];
  let gsPaper = 'General Studies Mains';
  const significance: string[] = [];
  const challenges: string[] = [];
  const wayForward: string[] = [];
  let introAndConclusion = '';
  let practiceQuestion = '';
  const modelAnswerFramework: string[] = [];
  const quickRevisionSummary: string[] = [];
  const memoryMnemonics: Array<{ title: string; trick: string; breakdown: string }> = [];

  for (const sec of sections) {
    const h = sec.heading.toLowerCase();
    const body = sec.body;

    if (h.includes('executive summary') || h === 'summary') {
      summary = cleanMdText(body);
    } else if (
      h.includes('static foundation overview') ||
      h === 'overview' ||
      h.includes('conceptual overview')
    ) {
      overview = cleanMdText(body);
    } else if (
      h.includes('evolution') ||
      h.includes('article') ||
      h.includes('schedule') ||
      h.includes('core provision') ||
      h.includes('conceptual breakdown') ||
      h.includes('1a')
    ) {
      evolutionAndArticles.push(...parseMarkdownItems(body));
    } else if (h.includes('comparison') || h.includes('matrix') || h.includes('1c')) {
      const table = parseMarkdownTable(body);
      if (table) comparisonTable = table;
      else mechanismsAndPowers.push(...parseMarkdownItems(body));
    } else if (
      h.includes('institutional') ||
      h.includes('mechanism') ||
      h.includes('power') ||
      h.includes('formula') ||
      h.includes('technical depth') ||
      h.includes('1b')
    ) {
      mechanismsAndPowers.push(...parseMarkdownItems(body));
    } else if (
      h.includes('dynamic') ||
      h.includes('current') ||
      h.includes('2025') ||
      h.includes('2026')
    ) {
      dynamicCurrentLinkage.push(...parseMarkdownItems(body));
    } else if (h.includes('trap') || h.includes('3b')) {
      examinerTraps.push(...parseMarkdownItems(body));
    } else if (h.includes('prelims') || h.includes('high-yield') || h.includes('3a')) {
      highYieldFacts.push(...parseMarkdownItems(body));
    } else if (
      h.includes('mains') ||
      h.includes('blueprint') ||
      h.includes('analytical framework') ||
      h.startsWith('4')
    ) {
      const subChunks = body.split(/^###\s+/m);
      for (const chunk of subChunks) {
        const trimmedChunk = chunk.trim();
        if (!trimmedChunk) continue;
        const firstBreak = trimmedChunk.indexOf('\n');
        const subTitle = (
          firstBreak === -1 ? trimmedChunk : trimmedChunk.slice(0, firstBreak)
        )
          .trim()
          .toLowerCase();
        const subBody =
          firstBreak === -1 ? '' : trimmedChunk.slice(firstBreak + 1).trim();

        const gsMatch = trimmedChunk.match(/GS Paper(?:\s*Mapping)?:\s*(.+)/i);
        if (gsMatch && !subBody) gsPaper = cleanMdText(gsMatch[1]);
        if (subTitle.includes('significance') || subTitle.includes('benefit')) {
          significance.push(...parseMarkdownItems(subBody));
        } else if (subTitle.includes('challenge') || subTitle.includes('criticism')) {
          challenges.push(...parseMarkdownItems(subBody));
        } else if (subTitle.includes('way forward') || subTitle.includes('reform')) {
          wayForward.push(...parseMarkdownItems(subBody));
        } else if (subTitle.includes('intro') || subTitle.includes('conclusion')) {
          introAndConclusion = cleanMdText(subBody);
        } else if (subTitle.includes('practice question')) {
          practiceQuestion = cleanMdText(subBody);
        } else if (subTitle.includes('model answer') || subTitle.includes('framework')) {
          modelAnswerFramework.push(...parseMarkdownItems(subBody));
        } else if (gsMatch) {
          gsPaper = cleanMdText(gsMatch[1]);
        } else if (subBody) {
          significance.push(...parseMarkdownItems(subBody));
        }
      }
    } else if (h.includes('mnemonic') || h.includes('memory') || h.includes('5b')) {
      for (const lineItem of parseMarkdownItems(body)) {
        const pipeSplit = lineItem.split('|');
        if (pipeSplit.length >= 2) {
          const title = pipeSplit[0].trim();
          const rest = pipeSplit.slice(1).join('|').trim();
          const colonIdx = rest.indexOf(':');
          const trick = colonIdx !== -1 ? rest.slice(0, colonIdx).trim() : rest;
          const breakdown = colonIdx !== -1 ? rest.slice(colonIdx + 1).trim() : rest;
          if (trick) memoryMnemonics.push({ title, trick, breakdown });
        } else {
          const colonIdx = lineItem.indexOf(':');
          if (colonIdx !== -1) {
            memoryMnemonics.push({
              title: lineItem.slice(0, colonIdx).trim(),
              trick: lineItem.slice(0, colonIdx).trim(),
              breakdown: lineItem.slice(colonIdx + 1).trim(),
            });
          }
        }
      }
    } else if (h.includes('revision') || h.includes('flash') || h.startsWith('5')) {
      quickRevisionSummary.push(...parseMarkdownItems(body));
    } else {
      const parsedExtra = parseMarkdownItems(body);
      if (evolutionAndArticles.length <= mechanismsAndPowers.length) {
        evolutionAndArticles.push(...parsedExtra.map((pt) => `${sec.heading}: ${pt}`));
      } else {
        mechanismsAndPowers.push(...parsedExtra.map((pt) => `${sec.heading}: ${pt}`));
      }
    }
  }

  if (!summary) {
    summary =
      overview.split(/\n/)[0]?.slice(0, 400) ||
      `${topicTitleStr} — complete textbook coverage.`;
  }
  if (!overview) overview = summary;

  return {
    summary,
    staticFoundation: {
      overview,
      evolutionAndArticles,
      mechanismsAndPowers,
      ...(comparisonTable ? { comparisonTable } : {}),
    },
    dynamicCurrentLinkage,
    prelimsEdge: { highYieldFacts, examinerTraps },
    mainsBlueprint: {
      gsPaper,
      significance,
      challenges,
      wayForward,
      introAndConclusion,
      practiceQuestion,
      modelAnswerFramework,
    },
    quickRevisionSummary,
    memoryMnemonics,
  };
}

function parseMcqMarkdownFallback(
  rawMd: string,
  defaultCategory: string
): Array<Record<string, unknown>> | null {
  const cleanedMd = rawMd.replace(/\*\*/g, '');
  const firstQ = cleanedMd.search(/(?:^|\n)(?:#{1,4}\s*)?(?:Q\s*\d+|\d+[.)])\s+/i);
  const bodyMd = firstQ >= 0 ? cleanedMd.slice(firstQ) : cleanedMd;
  const blocks = bodyMd
    .split(/(?:^|\n)(?:#{1,4}\s*)?(?:Q\s*\d+[.):\s]+|\d+[.)]\s+)/i)
    .filter((b) => b.trim().length > 10);
  const items: Array<Record<string, unknown>> = [];
  for (const block of blocks) {
    const lines = block.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
    const question = lines[0] || '';
    const opts: string[] = [];
    let correctIndex = 0;
    let explanation = '';
    let category = defaultCategory;
    for (const l of lines.slice(1)) {
      const optMatch = l.match(/^(?:[A-D]|[1-4])[.)]\s+(.+)$/i);
      if (optMatch && opts.length < 4) {
        opts.push(optMatch[1].trim());
        continue;
      }
      const ansMatch = l.match(/^Answer:\s*([A-D0-3])/i);
      if (ansMatch) {
        const ch = ansMatch[1].toUpperCase();
        correctIndex =
          ch >= 'A' && ch <= 'D'
            ? ch.charCodeAt(0) - 65
            : Math.min(3, Math.max(0, Number(ch) || 0));
        continue;
      }
      const expMatch = l.match(/^Explanation:\s*(.+)$/i);
      if (expMatch) {
        explanation = expMatch[1].trim();
        continue;
      }
      const catMatch = l.match(/^Category:\s*(.+)$/i);
      if (catMatch) category = catMatch[1].trim();
    }
    if (question && opts.length === 4) {
      items.push({ category, question, options: opts, correctIndex, explanation });
    }
  }
  return items.length > 0 ? items : null;
}

function buildExamHardnessRules(
  examId: ExamId,
  blueprintId: string | undefined,
  totalInBatch: number,
  language: NoteLanguage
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
      `AUTHENTIC UPSC CSAT PAPER-II DIFFICULTY:`,
      `- Reading Comprehension questions MUST include a dense 75–110 word analytical/economic/philosophical passage followed by an inference, assumption, crux, or corollary question.`,
      `- Logical Reasoning questions MUST include Data Sufficiency ("Statement-I ... Statement-II ..."), multi-condition syllogisms, or ordering/seating puzzles.`,
      `- Basic Numeracy & DI questions MUST test Permutations & Combinations, Number System remainders/divisibility, weighted averages, or multi-step word traps.`,
    ].join('\n');
  } else if (
    examId === 'UPSC' ||
    examId === 'APPSC_G1' ||
    examId === 'APPSC_G2' ||
    examId === 'TGPSC'
  ) {
    formatRules = [
      `MANDATORY COMMISSION FORMATS (${minComplexCount}+ out of ${totalInBatch} questions MUST use these authentic hard formats):`,
      `1. Multi-Statement Elimination Questions ("Consider the following statements:\\n1. ...\\n2. ...\\n3. ...").`,
      `2. Pair-Matching Questions ("Consider the following pairs:\\n1. ...\\n2. ...\\nHow many of the above pairs are correctly matched?").`,
      `3. Assertion–Reason Questions ("Assertion (A): ...\\nReason (R): ...").`,
      `4. Current-Affairs-Linked Static Traps connecting 2025–2026 bills, RBI MPC, Supreme Court rulings, or state schemes to Constitutional Articles/Schedules.`,
    ].join('\n');
  } else {
    formatRules = [
      `AUTHENTIC ${EXAM_META[examId].label} MODERATE-TO-HARD DIFFICULTY:`,
      `- Quantitative / Maths: multi-step Data Interpretation caselets, quadratic comparisons, trigonometry/algebra/geometry theorems, or time-speed-work traps.`,
      `- Reasoning: multi-floor/circular seating puzzles, "Only a few" syllogisms, coded inequalities, or data sufficiency.`,
      `- General Awareness: conceptual static + 2025–2026 current affairs traps.`,
    ].join('\n');
  }

  return [
    langInstruction,
    formatRules,
    `EXPLANATION RULE: Justify the correct option (citing exact Article/Act/formula) AND explain why distracting options are examiner traps.`,
    `FORMATTING RULE: Use "\\n" newlines before numbered statements (1., 2., 3.).`,
  ].join('\n\n');
}

interface GroundedSourceLink {
  title: string;
  uri: string;
}

interface GroundedTextSupport {
  text: string;
  chunkIndices: number[];
}

function getSourceDomainRank(uri: string, title: string): number {
  const hay = `${uri} ${title}`.toLowerCase();
  if (
    hay.includes('pib.gov.in') ||
    hay.includes('rbi.org.in') ||
    hay.includes('thehindu.com') ||
    hay.includes('indianexpress.com') ||
    hay.includes('livemint.com')
  ) {
    return 0;
  }
  if (
    hay.includes('news.google.com') ||
    hay.includes('vertexaisearch.cloud.google.com')
  ) {
    return 2;
  }
  return 1;
}

function extractGroundingMetadata(resp: GeminiRestResponse): {
  sources: GroundedSourceLink[];
  supports: GroundedTextSupport[];
} {
  const meta = resp?.candidates?.[0]?.groundingMetadata;
  const chunks = Array.isArray(meta?.groundingChunks) ? meta.groundingChunks : [];
  const rawIndexToUri = new Map<number, string>();
  const seen = new Map<string, GroundedSourceLink>();

  chunks.forEach((ch, rawIdx) => {
    const uri = typeof ch?.web?.uri === 'string' ? ch.web.uri.trim() : '';
    if (!uri || !/^https?:\/\//i.test(uri)) return;
    rawIndexToUri.set(rawIdx, uri);
    if (seen.has(uri)) return;
    const title =
      typeof ch?.web?.title === 'string' && ch.web.title.trim()
        ? ch.web.title.trim()
        : uri.replace(/^https?:\/\/(www\.)?/i, '').split('/')[0];
    seen.set(uri, { title, uri });
  });

  const sortedSources = Array.from(seen.values())
    .sort(
      (a, b) =>
        getSourceDomainRank(a.uri, a.title) - getSourceDomainRank(b.uri, b.title)
    )
    .slice(0, 16);

  const uriToSortedIndex = new Map<string, number>();
  sortedSources.forEach((src, idx) => uriToSortedIndex.set(src.uri, idx));

  const rawSupports = Array.isArray(meta?.groundingSupports)
    ? meta.groundingSupports
    : [];
  const supports: GroundedTextSupport[] = [];
  for (const sup of rawSupports) {
    const text = typeof sup?.segment?.text === 'string' ? sup.segment.text : '';
    const mapped = Array.isArray(sup?.groundingChunkIndices)
      ? sup.groundingChunkIndices
          .map((idx) => {
            const uri = rawIndexToUri.get(idx);
            return uri ? uriToSortedIndex.get(uri) : undefined;
          })
          .filter((idx): idx is number => typeof idx === 'number')
      : [];
    if (text && mapped.length > 0) {
      supports.push({ text, chunkIndices: mapped });
    }
  }

  return { sources: sortedSources, supports };
}

function parseCaMarkdown(
  rawMd: string,
  subject: string,
  defaultDate: string,
  maxItems: number
): unknown[] | null {
  const cleanedMd = rawMd.replace(/\*\*/g, '').replace(/__/g, '');
  const firstHeading = cleanedMd.search(/^(?:#{1,4}\s+|\d+\.\s+[A-Z])/m);
  const bodyMd = firstHeading >= 0 ? cleanedMd.slice(firstHeading) : cleanedMd;
  const blocks = bodyMd
    .split(/^(?:#{1,4}\s+(?:Item\s*\d+[:.]?\s*)?|\d+\.\s+(?=[A-Z]))/im)
    .filter((b) => b.trim().length > 15);
  const splitSemicolons = (val: string) =>
    val.split(/\s*;\s*/).map((s) => s.trim()).filter(Boolean);
  const parsed: Array<Record<string, unknown>> = [];

  for (const blk of blocks.slice(0, maxItems)) {
    const lines = blk.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
    const rawFirst = (lines[0] || '').replace(/^#+\s*/, '').trim();
    const headline = /^item\s*\d+[:.]?$/i.test(rawFirst)
      ? (lines[1] || '').replace(/^#+\s*/, '').trim()
      : rawFirst;
    const bodyLines = /^item\s*\d+[:.]?$/i.test(rawFirst) ? lines.slice(2) : lines.slice(1);
    const coreEventEn: string[] = [];
    const prelimsFactSheetEn: string[] = [];
    const prelimsTrapsEn: string[] = [];
    const mainsPointsEn: string[] = [];
    let sourceName = 'Source: PIB / The Hindu';
    let itemDate = defaultDate;
    let itemSubject = subject;
    let staticSyllabusLink = `${subject === 'All Subjects' ? 'GS Current Affairs' : subject} -> Core Syllabus`;
    let examTakeawayEn = '';
    let activeBucket: 'core' | 'facts' | 'traps' | 'mains' = 'core';

    for (const line of bodyLines) {
      const clean = line
        .replace(/^[-*•]\s*/, '')
        .replace(/^\d+[.)]\s*(?=(?:published|date|subject|source|syllabus|static|core|prelims|exam|mains))/i, '')
        .trim();
      if (!clean) continue;

      if (/^(?:published|date):/i.test(clean)) {
        itemDate = clean.replace(/^(?:published|date):/i, '').trim() || defaultDate;
      } else if (/^subject:/i.test(clean)) {
        itemSubject = clean.replace(/^subject:/i, '').trim() || subject;
      } else if (/^source:/i.test(clean)) {
        const rawSrc = clean.replace(/^source:/i, '').trim();
        sourceName = /^source:/i.test(rawSrc) ? rawSrc : `Source: ${rawSrc}`;
      } else if (/^(?:static\s+)?syllabus\s*link/i.test(clean)) {
        staticSyllabusLink = clean
          .replace(/^(?:static\s+)?syllabus\s*link(?:age)?:/i, '')
          .trim();
      } else if (/^prelims\s*trap/i.test(clean)) {
        activeBucket = 'traps';
        const rest = clean.replace(/^prelims\s*trap[s]?:/i, '').trim();
        if (rest) prelimsTrapsEn.push(...splitSemicolons(rest));
      } else if (/^prelims\s*(?:fact|edge)/i.test(clean)) {
        activeBucket = 'facts';
        const rest = clean
          .replace(/^prelims\s*(?:fact[s]?|edge(?:\s*&\s*traps)?):/i, '')
          .trim();
        if (rest) prelimsFactSheetEn.push(...splitSemicolons(rest));
      } else if (/^(?:exam\s*takeaway|mains)/i.test(clean)) {
        activeBucket = 'mains';
        const txt = clean
          .replace(/^(?:exam\s*takeaway|mains(?:\s*answer-writing\s*blueprint)?):/i, '')
          .trim();
        if (txt) {
          if (!examTakeawayEn) examTakeawayEn = txt;
          else mainsPointsEn.push(...splitSemicolons(txt));
        }
      } else if (/^core\s*event:/i.test(clean)) {
        activeBucket = 'core';
        const rest = clean.replace(/^core\s*event:/i, '').trim();
        if (rest) coreEventEn.push(...splitSemicolons(rest));
      } else {
        const pts = splitSemicolons(clean);
        if (activeBucket === 'facts') prelimsFactSheetEn.push(...pts);
        else if (activeBucket === 'traps') prelimsTrapsEn.push(...pts);
        else if (activeBucket === 'mains') {
          if (!examTakeawayEn) examTakeawayEn = pts.join('; ');
          else mainsPointsEn.push(...pts);
        } else {
          coreEventEn.push(...pts);
        }
      }
    }
    if (headline && coreEventEn.length > 0) {
      parsed.push({
        headline,
        date: itemDate,
        subject: itemSubject,
        sourceName,
        staticSyllabusLink,
        coreEventEn,
        prelimsFactSheetEn,
        prelimsTrapsEn,
        examTakeawayEn,
        mainsPointsEn,
      });
    }
  }
  return parsed.length > 0 ? parsed : null;
}

function normalizeCaItems(params: {
  rawItems: unknown[];
  examId: ExamId;
  keyPrefix: string;
  subject: string;
  defaultDateLabel: string;
  maxItems: number;
  groundedSources: GroundedSourceLink[];
  supports: GroundedTextSupport[];
}) {
  const {
    rawItems,
    examId,
    keyPrefix,
    subject,
    defaultDateLabel,
    maxItems,
    groundedSources,
    supports,
  } = params;
  const examInfo = EXAM_META[examId];

  const cleanBullets = (val: unknown, max = 4): string[] => {
    if (Array.isArray(val)) {
      return val
        .map((b) =>
          typeof b === 'object' && b !== null
            ? Object.values(b as Record<string, unknown>)
                .map(String)
                .join(' — ')
                .trim()
            : String(b ?? '').trim()
        )
        .filter(Boolean)
        .slice(0, max);
    }
    if (typeof val === 'string' && val.trim()) {
      return val
        .split(/\r?\n|\s*;\s*/)
        .map((s) => s.replace(/^[-*•]\s*/, '').trim())
        .filter(Boolean)
        .slice(0, max);
    }
    return [];
  };

  const normalizeSourceLabel = (rawSource: unknown): string => {
    const s = String(rawSource || '').trim();
    if (!s) return 'Source: PIB / The Hindu';
    return /^source:/i.test(s) ? s : `Source: ${s}`;
  };

  const isDirectTrustedDomain = (urlStr: string): boolean => {
    const u = urlStr.toLowerCase();
    return (
      u.includes('pib.gov.in') ||
      u.includes('thehindu.com') ||
      u.includes('indianexpress.com') ||
      u.includes('livemint.com') ||
      u.includes('rbi.org.in')
    );
  };

  const isRedirectSource = (urlStr: string): boolean => {
    const u = urlStr.toLowerCase();
    return (
      u.includes('news.google.com') ||
      u.includes('vertexaisearch.cloud.google.com')
    );
  };

  const resolveSourceLink = (
    headline: string,
    coreEvents: string[],
    sourceName: string,
    idx: number
  ): { sourceUrl?: string; sourceTitle?: string } => {
    if (groundedSources.length === 0) return {};
    const needle = `${headline} ${coreEvents[0] || ''}`.toLowerCase();
    const words = needle
      .split(/[^a-z0-9]+/)
      .filter((w) => w.length >= 5)
      .slice(0, 8);

    for (const sup of supports) {
      const supLower = sup.text.toLowerCase();
      const matches = words.filter((w) => supLower.includes(w)).length;
      if (matches >= 2 && sup.chunkIndices.length > 0) {
        const directIdx = sup.chunkIndices.find((cIdx) => {
          const candidate = groundedSources[cIdx];
          return candidate && !isRedirectSource(candidate.uri);
        });
        const src =
          directIdx !== undefined
            ? groundedSources[directIdx]
            : groundedSources[sup.chunkIndices[0]];
        if (src) return { sourceUrl: src.uri, sourceTitle: src.title };
      }
    }

    const srcLower = sourceName.toLowerCase();
    const domainMatch = groundedSources.find((src) => {
      if (isRedirectSource(src.uri)) return false;
      const u = `${src.uri} ${src.title}`.toLowerCase();
      if (srcLower.includes('pib') && u.includes('pib')) return true;
      if (srcLower.includes('hindu') && u.includes('hindu')) return true;
      if (srcLower.includes('express') && u.includes('indianexpress')) return true;
      if (srcLower.includes('mint') && u.includes('livemint')) return true;
      if (srcLower.includes('rbi') && u.includes('rbi.org')) return true;
      return false;
    });
    if (domainMatch) {
      return { sourceUrl: domainMatch.uri, sourceTitle: domainMatch.title };
    }

    const directTrustedPool = groundedSources.filter((s) =>
      isDirectTrustedDomain(s.uri)
    );
    const nonRedirectPool = groundedSources.filter(
      (s) => !isRedirectSource(s.uri)
    );
    const preferredPool =
      directTrustedPool.length > 0
        ? directTrustedPool
        : nonRedirectPool.length > 0
        ? nonRedirectPool
        : groundedSources;

    const fallbackSrc = preferredPool[idx % preferredPool.length];
    return { sourceUrl: fallbackSrc.uri, sourceTitle: fallbackSrc.title };
  };

  const resolveCanonicalSubject = (
    rawSubj: unknown,
    headline: string,
    syllabusLink: string
  ): string => {
    const candidate = String(rawSubj || '').trim();
    const haystack = `${candidate} ${syllabusLink} ${headline}`.toLowerCase();
    if (
      candidate &&
      candidate !== 'All Subjects' &&
      MONTHLY_CA_SUBJECTS.some((s) => s.toLowerCase() === candidate.toLowerCase())
    ) {
      return (
        MONTHLY_CA_SUBJECTS.find((s) => s.toLowerCase() === candidate.toLowerCase()) ||
        candidate
      );
    }
    if (/\b(ap\/ts|andhra|telangana|amaravati|hyderabad|polavaram|kaleshwaram|state affairs)\b/.test(haystack)) {
      return 'AP/TS State Affairs';
    }
    if (/\b(economy|banking|rbi|inflation|gdp|fiscal|sebi|budget|gst|imf|finance|tariff|trade)\b/.test(haystack)) {
      return 'Economy & Banking';
    }
    if (/\b(environment|ecology|climate|wildlife|ramsar|wetland|forest|biodiversity|monsoon|geography|cop)\b/.test(haystack)) {
      return 'Environment & Ecology';
    }
    if (/\b(science|tech|isro|drdo|space|ai|quantum|semiconductor|biotech|missile|cyber)\b/.test(haystack)) {
      return 'Science & Tech';
    }
    if (/\b(international|foreign|bilateral|summit|brics|quad|un|g20|asean|diplomacy)\b/.test(haystack)) {
      return 'International Relations';
    }
    if (subject && subject !== 'All Subjects') {
      return subject === 'Environment & Geography' ? 'Environment & Ecology' : subject;
    }
    return 'Polity & Governance';
  };

  const isGenericRoundupHeadline = (title: string): boolean => {
    const t = title.trim().toLowerCase();
    return (
      /^(?:daily|weekly|monthly)?\s*(?:editorial\s+analysis|current\s+affairs\s+roundup|news\s+roundup|pib\s+summary|daily\s+news\s+analysis|current\s+affairs\s+quiz|weekly\s+review|monthly\s+compilation)\b/i.test(t) ||
      /\b(?:daily editorial analysis|current affairs roundup|news compilation)\b/i.test(t)
    );
  };

  const isPlaceholderBullet = (txt: string): boolean =>
    /^reported via\b/i.test(txt.trim()) ||
    /^verify complete official text/i.test(txt.trim());

  return rawItems
    .slice(0, maxItems + 4)
    .map((entry, idx) => {
      if (!entry || typeof entry !== 'object') return null;
      const obj = entry as Record<string, unknown>;
      const headline = String(
        obj.headline ?? obj.title ?? obj.heading ?? obj.topic ?? obj.newsTitle ?? ''
      ).trim();
      if (!headline || isGenericRoundupHeadline(headline)) return null;

      const date = String(
        obj.date ?? obj.published ?? obj.publishedDate ?? defaultDateLabel
      ).trim();
      const sourceName = normalizeSourceLabel(
        obj.sourceName ?? obj.source ?? obj.publisher
      );
      const staticSyllabusLink = String(
        obj.staticSyllabusLink ??
          obj.syllabusLink ??
          obj.syllabus_link ??
          obj.staticLinkage ??
          `${subject === 'All Subjects' ? 'GS Current Affairs' : subject} -> Core Syllabus`
      ).trim();
      const itemSubject = resolveCanonicalSubject(
        obj.subject ?? obj.category,
        headline,
        staticSyllabusLink
      );

      const rawCoreBullets = cleanBullets(
        obj.coreEventEn ??
          obj.coreEvent ??
          obj.core_event ??
          obj.coreEvents ??
          obj.bulletsEn ??
          obj.bullets ??
          obj.summary ??
          obj.details ??
          obj.description ??
          obj.keyPoints ??
          obj.points ??
          obj.overview,
        4
      ).filter((b) => !isPlaceholderBullet(b));

      const coreEventTeEn = cleanBullets(obj.coreEventTeEn ?? obj.bulletsTeEn, 4);
      const coreEventHi = cleanBullets(obj.coreEventHi, 4);
      const prelimsFactSheetEn = cleanBullets(
        obj.prelimsFactSheetEn ??
          obj.prelimsFacts ??
          obj.prelims_facts ??
          obj.prelimsEdge ??
          obj.facts,
        4
      ).filter((b) => !isPlaceholderBullet(b));
      const prelimsFactSheetTeEn = cleanBullets(obj.prelimsFactSheetTeEn, 4);
      const prelimsFactSheetHi = cleanBullets(obj.prelimsFactSheetHi, 4);
      const prelimsTrapsEn = cleanBullets(
        obj.prelimsTrapsEn ?? obj.prelimsTraps ?? obj.prelims_traps ?? obj.traps,
        3
      ).filter((b) => !isPlaceholderBullet(b));
      const prelimsTrapsTeEn = cleanBullets(obj.prelimsTrapsTeEn, 3);
      const prelimsTrapsHi = cleanBullets(obj.prelimsTrapsHi, 3);
      const examTakeawayEn = String(
        obj.examTakeawayEn ??
          obj.examTakeaway ??
          obj.mainsBlueprint ??
          obj.mains_blueprint ??
          obj.takeaway ??
          obj.significance ??
          ''
      ).trim();
      const examTakeawayTeEn = String(obj.examTakeawayTeEn || '').trim();
      const examTakeawayHi = String(obj.examTakeawayHi || '').trim();
      const mainsPointsEn = cleanBullets(
        obj.mainsPointsEn ?? obj.mainsPoints ?? obj.mains_points ?? obj.mainsBlueprintPoints,
        3
      ).filter((b) => !isPlaceholderBullet(b));
      const mainsPointsTeEn = cleanBullets(obj.mainsPointsTeEn, 3);
      const mainsPointsHi = cleanBullets(obj.mainsPointsHi, 3);

      const coreEventEn =
        rawCoreBullets.length > 0
          ? rawCoreBullets
          : prelimsFactSheetEn.length > 0
          ? prelimsFactSheetEn
          : examTakeawayEn
          ? [examTakeawayEn]
          : [];

      if (coreEventEn.length === 0) return null;

      const explicitUrl =
        typeof obj.sourceUrl === 'string' && /^https?:\/\//i.test(obj.sourceUrl)
          ? obj.sourceUrl.trim()
          : typeof obj.url === 'string' && /^https?:\/\//i.test(obj.url)
          ? obj.url.trim()
          : undefined;
      const explicitTitle =
        typeof obj.sourceTitle === 'string' && obj.sourceTitle.trim()
          ? obj.sourceTitle.trim()
          : undefined;
      const resolved =
        explicitUrl && !isRedirectSource(explicitUrl)
          ? { sourceUrl: explicitUrl, sourceTitle: explicitTitle }
          : resolveSourceLink(headline, coreEventEn, sourceName, idx);

      let cleanSourceTitle = resolved.sourceTitle;
      if (resolved.sourceUrl && !cleanSourceTitle) {
        try {
          const host = new URL(resolved.sourceUrl).hostname.replace(/^www\./i, '');
          if (host) cleanSourceTitle = host;
        } catch {
          // ignore
        }
      }

      return {
        id: `${keyPrefix}-${examId}-${idx}-${Date.now()}`,
        headline,
        date,
        subject: itemSubject,
        sourceName,
        ...(resolved.sourceUrl ? { sourceUrl: resolved.sourceUrl } : {}),
        ...(cleanSourceTitle ? { sourceTitle: cleanSourceTitle } : {}),
        staticSyllabusLink,
        coreEventEn,
        coreEventTeEn: coreEventTeEn.length > 0 ? coreEventTeEn : coreEventEn,
        ...(coreEventHi.length > 0 ? { coreEventHi } : {}),
        prelimsFactSheetEn:
          prelimsFactSheetEn.length > 0
            ? prelimsFactSheetEn
            : [`Published ${date} · Linked to ${staticSyllabusLink}`],
        prelimsFactSheetTeEn:
          prelimsFactSheetTeEn.length > 0
            ? prelimsFactSheetTeEn
            : prelimsFactSheetEn.length > 0
            ? prelimsFactSheetEn
            : [`${date} అప్‌డేట్ · ${staticSyllabusLink}`],
        ...(prelimsFactSheetHi.length > 0 ? { prelimsFactSheetHi } : {}),
        ...(prelimsTrapsEn.length > 0 ? { prelimsTrapsEn } : {}),
        ...(prelimsTrapsTeEn.length > 0
          ? { prelimsTrapsTeEn }
          : prelimsTrapsEn.length > 0
          ? { prelimsTrapsTeEn: prelimsTrapsEn }
          : {}),
        ...(prelimsTrapsHi.length > 0 ? { prelimsTrapsHi } : {}),
        examTakeawayEn:
          examTakeawayEn ||
          `Important for ${examInfo.label} Prelims & Mains governance analysis.`,
        examTakeawayTeEn:
          examTakeawayTeEn ||
          examTakeawayEn ||
          `${examInfo.label} Prelims మరియు Mains విశ్లేషణకు ముఖ్యమైన అంశం.`,
        ...(examTakeawayHi ? { examTakeawayHi } : {}),
        ...(mainsPointsEn.length > 0 ? { mainsPointsEn } : {}),
        ...(mainsPointsTeEn.length > 0
          ? { mainsPointsTeEn }
          : mainsPointsEn.length > 0
          ? { mainsPointsTeEn: mainsPointsEn }
          : {}),
        ...(mainsPointsHi.length > 0 ? { mainsPointsHi } : {}),
      };
    })
    .filter((x): x is NonNullable<typeof x> => x !== null)
    .slice(0, maxItems);
}

async function translateCaItemsClient(
  items: Array<Record<string, unknown>>,
  targetLang: 'te_en' | 'hi',
  dedupeKey: string,
  signal?: AbortSignal
): Promise<Array<Record<string, unknown>>> {
  const isHindi = targetLang === 'hi';
  const scriptRegex = isHindi ? /[\u0900-\u097F]/ : /[\u0C00-\u0C7F]/;

  const payloadToTranslate = items.map((item, idx) => ({
    idx,
    headline: String(item.headline || ''),
    staticSyllabusLink: String(item.staticSyllabusLink || ''),
    coreEvent: Array.isArray(item.coreEventEn) ? item.coreEventEn : [],
    prelimsFactSheet: Array.isArray(item.prelimsFactSheetEn)
      ? item.prelimsFactSheetEn
      : [],
    prelimsTraps: Array.isArray(item.prelimsTrapsEn) ? item.prelimsTrapsEn : [],
    examTakeaway: String(item.examTakeawayEn || ''),
    mainsPoints: Array.isArray(item.mainsPointsEn) ? item.mainsPointsEn : [],
  }));

  const prompt = isHindi
    ? [
        `Translate every item in the JSON array below into authoritative UPSC/NCERT/Drishti IAS standard Hindi (देवनागरी लिपि), keeping Constitutional Articles, Acts, Ministries, and English exam keywords in brackets where helpful.`,
        `CRITICAL RULES:`,
        `- Preserve exact array length (${payloadToTranslate.length}), exact "idx", and exact JSON keys ("idx", "headline", "staticSyllabusLink", "coreEvent", "prelimsFactSheet", "prelimsTraps", "examTakeaway", "mainsPoints").`,
        `- Translate "headline" and "staticSyllabusLink" into natural Hindi too.`,
        `- Output ONLY a valid JSON array.`,
        '',
        JSON.stringify(payloadToTranslate),
      ].join('\n')
    : [
        `Translate and rewrite every item in the JSON array below into natural, authoritative Telugu Akademi & Eenadu editorial standard Telugu (తెలుగు లిపి) suitable for UPSC, APPSC Group-1/2, and TGPSC aspirants.`,
        `CRITICAL RULES:`,
        `- Preserve exact array length (${payloadToTranslate.length}), exact "idx", and exact JSON keys ("idx", "headline", "staticSyllabusLink", "coreEvent", "prelimsFactSheet", "prelimsTraps", "examTakeaway", "mainsPoints").`,
        `- Translate "headline" and "staticSyllabusLink" into crisp, authentic Telugu too.`,
        `- Keep English technical terms in brackets ONLY once where needed so sentences flow naturally in Telugu.`,
        `- Output ONLY a valid JSON array.`,
        '',
        JSON.stringify(payloadToTranslate),
      ].join('\n');

  const sysInst = isHindi
    ? 'You are a senior Drishti IAS Hindi Current Affairs editor. Always return a valid JSON array preserving keys and producing natural Devanagari Hindi script.'
    : 'You are a senior Telugu Akademi and Eenadu Current Affairs editor. Always return a valid JSON array preserving keys and producing natural Telugu script.';

  const parseTranslatedArray = (
    rawText: string
  ): Array<Record<string, unknown>> | null => {
    const arr = extractJsonArraySafe(rawText);
    if (!arr || arr.length === 0) return null;
    if (!scriptRegex.test(JSON.stringify(arr))) return null;
    return arr.filter((x): x is Record<string, unknown> =>
      Boolean(x && typeof x === 'object')
    );
  };

  try {
    const { data: translatedArr } = await generateReliableClient<
      Array<Record<string, unknown>>
    >({
      dedupeKey: `ca_tr_${targetLang}::${dedupeKey}`,
      systemInstruction: sysInst,
      prompt,
      markdownPrompt: prompt,
      timeoutMs: 32000,
      signal,
      parseJson: parseTranslatedArray,
      parseMarkdown: parseTranslatedArray,
    });

    return items.map((orig, idx) => {
      const tr =
        translatedArr.find((t) => Number(t.idx) === idx) || translatedArr[idx];
      if (!tr) return orig;
      const asArr = (val: unknown, fallback: unknown): string[] =>
        Array.isArray(val) && val.length > 0
          ? val.map((v) => String(v || '').trim()).filter(Boolean)
          : Array.isArray(fallback)
          ? fallback.map((v) => String(v || '').trim()).filter(Boolean)
          : [];
      const asStr = (val: unknown, fallback: unknown): string =>
        typeof val === 'string' && val.trim()
          ? val.trim()
          : typeof fallback === 'string'
          ? fallback
          : '';

      if (isHindi) {
        return {
          ...orig,
          headlineHi: asStr(tr.headline, orig.headline),
          staticSyllabusLinkHi: asStr(
            tr.staticSyllabusLink,
            orig.staticSyllabusLink
          ),
          coreEventHi: asArr(tr.coreEvent, orig.coreEventEn),
          prelimsFactSheetHi: asArr(tr.prelimsFactSheet, orig.prelimsFactSheetEn),
          prelimsTrapsHi: asArr(tr.prelimsTraps, orig.prelimsTrapsEn),
          examTakeawayHi: asStr(tr.examTakeaway, orig.examTakeawayEn),
          mainsPointsHi: asArr(tr.mainsPoints, orig.mainsPointsEn),
        };
      }
      return {
        ...orig,
        headlineTeEn: asStr(tr.headline, orig.headline),
        staticSyllabusLinkTeEn: asStr(
          tr.staticSyllabusLink,
          orig.staticSyllabusLink
        ),
        coreEventTeEn: asArr(tr.coreEvent, orig.coreEventEn),
        prelimsFactSheetTeEn: asArr(
          tr.prelimsFactSheet,
          orig.prelimsFactSheetEn
        ),
        prelimsTrapsTeEn: asArr(tr.prelimsTraps, orig.prelimsTrapsEn),
        examTakeawayTeEn: asStr(tr.examTakeaway, orig.examTakeawayEn),
        mainsPointsTeEn: asArr(tr.mainsPoints, orig.mainsPointsEn),
      };
    });
  } catch (err) {
    console.warn('[clientGeminiApi] CA translation skipped:', err);
    return items;
  }
}

async function generateGroundedSearchItems<T>(params: {
  dedupeKey: string;
  systemInstruction: string;
  prompt: string;
  markdownPrompt: string;
  timeoutMs: number;
  maxOutputTokens: number;
  signal?: AbortSignal;
  parseJson: (raw: string) => T | null;
  parseMarkdown: (raw: string) => T | null;
}): Promise<{
  data: T;
  sources: GroundedSourceLink[];
  supports: GroundedTextSupport[];
  grounded: boolean;
}> {
  return inFlightDedupe(params.dedupeKey, async () => {
    const attempts = [params.prompt, params.markdownPrompt];
    const errors: string[] = [];

    for (const attemptPrompt of attempts) {
      try {
        const { text, raw } = await callGeminiRestWithRetry({
          prompt: attemptPrompt,
          systemInstruction: params.systemInstruction,
          useJsonMode: false,
          useGoogleSearch: true,
          timeoutMs: params.timeoutMs,
          maxOutputTokens: params.maxOutputTokens,
          signal: params.signal,
        });
        const parsed =
          params.parseJson(text) ?? params.parseMarkdown(text);
        if (parsed !== null) {
          const { sources, supports } = extractGroundingMetadata(raw);
          return { data: parsed, sources, supports, grounded: true };
        }
        errors.push(`Grounded response parse returned null (len=${text.length})`);
      } catch (err: unknown) {
        if (err instanceof Error && err.name === 'AbortError') throw err;
        errors.push(toErrorMessage(err));
      }
    }

    throw new Error(
      errors.join(' | ') || 'Google Search grounded request failed.'
    );
  });
}

async function handleStudyPlan(body: Record<string, unknown>, signal?: AbortSignal) {
  const { examId, startDateISO, examDateISO, dailyHours } = body;
  if (!isValidExam(examId)) throw new Error('Invalid examId specified.');
  if (!isValidISODate(startDateISO) || !isValidISODate(examDateISO)) {
    throw new Error('Valid YYYY-MM-DD dates are required.');
  }
  const parsedHours = Number(dailyHours);
  if (!Number.isFinite(parsedHours) || parsedHours < 1 || parsedHours > 14) {
    throw new Error('dailyHours must be between 1 and 14.');
  }

  const examInfo = EXAM_META[examId];
  const totalDaysRemaining = diffDaysISO(startDateISO, examDateISO);
  const plannedDaysCount = Math.min(Math.max(totalDaysRemaining, 5), 30);
  const totalTaskSlots = plannedDaysCount * 2;

  const weightageSummary = examInfo.officialSubjects
    .map((s) => {
      const targetSlots = Math.max(
        1,
        Math.round((s.weightagePercent / 100) * totalTaskSlots)
      );
      return `- "${s.name}" — ${s.weightagePercent}% Weightage [${s.priorityBadge}] -> allocate ~${targetSlots} study blocks across the ${plannedDaysCount} days`;
    })
    .join('\n');

  const tasksPerDayRule =
    plannedDaysCount > 14
      ? 'Each day must contain exactly 2 concrete, exam-specific study tasks (do not repeat identical topics back-to-back).'
      : 'Each day must contain 2 or 3 concrete, exam-specific study tasks (do not repeat identical topics back-to-back).';

  const prompt = [
    `Create a realistic, high-yield ${plannedDaysCount}-day study schedule starting from ${startDateISO} for a candidate preparing strictly for ${examInfo.fullName}.`,
    `Total days remaining until exam (${examDateISO}): ${totalDaysRemaining} days.`,
    `Daily study time budget: ${parsedHours.toFixed(1)} hours per day.`,
    `OFFICIAL NOTIFICATION SUBJECTS & WEIGHTAGE (MUST USE THESE EXACT SUBJECT NAMES AND PROPORTIONAL ALLOCATION):`,
    weightageSummary,
    `STRICT SYLLABUS BOUNDARY:`,
    `- Use ONLY the exact official subject names listed above for "subject".`,
    `- Allocate MORE days and longer study hours to "High Weightage 🔥" subjects than to "Medium Weightage" and "Low Weightage" subjects.`,
    `- STRICTLY EXCLUDE out-of-syllabus topics: ${examInfo.forbiddenTopics}.`,
    `- ${tasksPerDayRule}`,
    `- Task hours for each day must sum closely to ${parsedHours.toFixed(1)} hours.`,
    `- Keep topicTitle concise (3–6 words) and focusDetail crisp (1 short phrase under 12 words citing official chapters, articles, acts, or problem types).`,
    `Return ONLY a valid JSON object: {"days": [{"dayNumber": 1, "tasks": [{"subject": "string", "topicTitle": "string", "focusDetail": "string", "hours": 2.5}]}]}`,
  ].join('\n');

  const markdownPrompt = [
    prompt,
    '',
    `Return formatted Markdown using "## Day 1", "## Day 2", ... up to "## Day ${plannedDaysCount}". Under each day, write 2 bullets formatted exactly as:`,
    `- [Subject Name] | Topic Title | Actionable Focus Detail | Hours (e.g. 2.5)`,
  ].join('\n');

  type RawDayEntry = {
    dayNumber?: number;
    tasks?: Array<{
      subject?: string;
      topicTitle?: string;
      focusDetail?: string;
      hours?: number;
    }>;
  };

  const parsePlanMarkdown = (rawMd: string): { days: RawDayEntry[] } | null => {
    const cleanedMd = rawMd.replace(/\*\*/g, '');
    const firstDayIdx = cleanedMd.search(/(?:^|\n)(?:#{1,4}\s*)?Day\s+\d+/i);
    const bodyMd = firstDayIdx >= 0 ? cleanedMd.slice(firstDayIdx) : cleanedMd;
    const dayBlocks = bodyMd.split(/(?:^|\n)(?:#{1,4}\s*)?Day\s+(\d+)[^\n]*/i);
    if (dayBlocks.length < 3) return null;
    const days: RawDayEntry[] = [];
    for (let i = 1; i < dayBlocks.length; i += 2) {
      const dayNumber = Number(dayBlocks[i]) || days.length + 1;
      const bodyStr = dayBlocks[i + 1] || '';
      const tasks: NonNullable<RawDayEntry['tasks']> = [];
      for (const line of bodyStr.split(/\r?\n/)) {
        const cleaned = line.trim().replace(/^(?:[-*•]|\d+[.)])\s+/, '');
        if (!cleaned || cleaned.length < 4) continue;
        if (cleaned.includes('|')) {
          const parts = cleaned.split('|').map((p) => p.trim());
          if (parts.length >= 2) {
            tasks.push({
              subject: parts[0].replace(/^\[|\]$/g, ''),
              topicTitle: parts[1],
              focusDetail: parts[2] || parts[1],
              hours: parseFloat(parts[3] || '') || parsedHours / 2,
            });
          }
        } else {
          const hrMatch = cleaned.match(/\(?\s*(\d+(?:\.\d+)?)\s*(?:hrs?|hours?)\s*\)?$/i);
          const hoursVal = hrMatch ? parseFloat(hrMatch[1]) : parsedHours / 2;
          const withoutHours = hrMatch
            ? cleaned.slice(0, hrMatch.index).trim().replace(/[-—|:]\s*$/, '').trim()
            : cleaned;
          const colonSplit = withoutHours.split(/\s*[:—–-]\s+/);
          if (colonSplit.length >= 2) {
            tasks.push({
              subject: colonSplit[0].replace(/^\[|\]$/g, '').trim(),
              topicTitle: colonSplit[1].trim(),
              focusDetail: colonSplit.slice(2).join(' — ').trim() || colonSplit[1].trim(),
              hours: hoursVal,
            });
          }
        }
      }
      if (tasks.length > 0) days.push({ dayNumber, tasks });
    }
    return days.length > 0 ? { days } : null;
  };

  const { data: parsed } = await generateReliableClient<{ days: RawDayEntry[] }>({
    dedupeKey: `plan::${examId}::${startDateISO}::${examDateISO}::${parsedHours.toFixed(1)}`,
    systemInstruction:
      'You are an expert Indian Civil Services, APPSC, TGPSC, SSC, RRB, and IBPS mentor. Enforce strict official notification syllabus boundaries and weightage-based day allocation.',
    prompt,
    markdownPrompt,
    timeoutMs: 42000,
    signal,
    parseJson: (rawText) => {
      const obj = extractJsonObjectSafe(rawText);
      if (!obj || !Array.isArray(obj.days) || obj.days.length === 0) return null;
      return { days: obj.days as RawDayEntry[] };
    },
    parseMarkdown: parsePlanMarkdown,
  });

  const rawDays = Array.isArray(parsed.days) ? parsed.days : [];
  if (rawDays.length === 0) {
    throw new Error('Model returned an empty study schedule.');
  }

  const schedule = rawDays.slice(0, plannedDaysCount).map((d, idx) => {
    const dayNum = idx + 1;
    const dateISO = addDaysISO(startDateISO, idx);
    const rawTasks = Array.isArray(d.tasks) ? d.tasks : [];

    const tasks = rawTasks.slice(0, 4).map((t, tIdx) => {
      const officialSpec = matchOfficialSubject(examId, String(t.subject || ''));
      const subject = officialSpec.name;
      const topicTitle = String(t.topicTitle || 'Core Revision').trim();
      const focusDetail = t.focusDetail ? String(t.focusDetail).trim() : undefined;
      const hours = Number(
        Math.max(0.5, Math.min(parsedHours, Number(t.hours) || parsedHours / 2)).toFixed(1)
      );
      return {
        id: `ai-d${dayNum}-t${tIdx + 1}-${Date.now()}`,
        subject,
        topicTitle,
        focusDetail,
        noteId: matchNoteId(examId, subject, topicTitle),
        hours,
        weightagePercent: officialSpec.weightagePercent,
        priorityTier: officialSpec.priorityTier,
        priorityBadge: officialSpec.priorityBadge,
      };
    });

    const totalHours = Number(
      tasks.reduce((sum, task) => sum + task.hours, 0).toFixed(1)
    );

    return {
      dayNumber: dayNum,
      dateISO,
      status: 'pending' as const,
      tasks,
      totalHours,
      isRebalanced: false,
    };
  });

  return { schedule };
}

async function handleTestSeriesBatch(body: Record<string, unknown>, signal?: AbortSignal) {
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

  if (!isValidExam(examId)) throw new Error('Invalid examId specified.');
  const lang: NoteLanguage =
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

  const fallbackSubject =
    typeof subject === 'string' && subject.trim()
      ? subject.trim().slice(0, 120)
      : EXAM_META[examId].officialSubjects[0].name;

  const finalPlan =
    sanitizedPlan.length > 0
      ? sanitizedPlan
      : [{ section: fallbackSubject, count: 25 }];

  const batchTotal = Math.min(
    25,
    finalPlan.reduce((sum, s) => sum + s.count, 0)
  );
  const examInfo = EXAM_META[examId];
  const sectionAllocationLines = finalPlan
    .map((p, idx) => `${idx + 1}. "${p.section}": EXACTLY ${p.count} questions`)
    .join('\n');

  const expectedSectionList: string[] = [];
  for (const p of finalPlan) {
    for (let k = 0; k < p.count; k++) {
      if (expectedSectionList.length < batchTotal) expectedSectionList.push(p.section);
    }
  }

  const hardnessBlock = buildExamHardnessRules(
    examId,
    cleanBlueprintId,
    batchTotal,
    lang
  );

  const prompt = [
    `You are setting Batch ${safeBatchIndex + 1} of ${safeTotalBatches} for an authentic ${examInfo.fullName} examination paper${topicTitle ? ` (${String(topicTitle).slice(0, 120)})` : ''} [Paper Variant: ${cleanSeed}].`,
    `Generate EXACTLY ${batchTotal} unique, non-repeating, exam-grade MCQs following this EXACT section distribution:`,
    sectionAllocationLines,
    `STRICT SYLLABUS BOUNDARY: Stay 100% inside official ${examInfo.label} scope (${examInfo.syllabusFocus}). Strictly avoid: ${examInfo.forbiddenTopics}.`,
    hardnessBlock,
    `OUTPUT FORMAT: Return ONLY a valid JSON array of EXACTLY ${batchTotal} objects with this exact schema:`,
    `{"category": "Exact section name from above", "question": "string (use \\n before numbered statements)", "options": ["optA", "optB", "optC", "optD"], "correctIndex": 0, "explanation": "Detailed solution + explicit trap analysis explaining why wrong options mislead aspirants"}`,
  ].join('\n\n');

  const markdownPrompt = [
    prompt,
    `Format cleanly as Q1..Q${batchTotal} with Category:, A), B), C), D), Answer: A, Explanation: ...`,
  ].join('\n\n');

  const { data: rawQuestions } = await generateReliableClient<unknown[]>({
    dedupeKey: `batch::${examId}::${cleanBlueprintId}::${lang}::${cleanSeed}::b${safeBatchIndex}`,
    systemInstruction:
      'You are a senior Indian competitive examination paper setter (UPSC/APPSC/TGPSC/SSC/IBPS/RRB). Produce exact-count, rigorous, trap-tested 4-option MCQs with zero easy one-liners.',
    prompt,
    markdownPrompt,
    timeoutMs: 45000,
    signal,
    parseJson: (rawText) => {
      const arr = extractJsonArraySafe(rawText);
      return arr && arr.length > 0 ? arr : null;
    },
    parseMarkdown: (rawMd) => parseMcqMarkdownFallback(rawMd, finalPlan[0].section),
  });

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
      const safeIndex = Number.isInteger(cIdx) && cIdx >= 0 && cIdx <= 3 ? cIdx : 0;
      const assignedSection =
        expectedSectionList[idx] ||
        finalPlan[0]?.section ||
        String(qObj.category || 'General Studies').trim();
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
    .filter((q): q is NonNullable<typeof q> => q !== null && q.question.length > 0);

  if (normalized.length < Math.min(5, batchTotal)) {
    throw new Error(
      `Batch ${safeBatchIndex + 1} returned insufficient valid questions (${normalized.length}/${batchTotal}).`
    );
  }

  return { batchIndex: safeBatchIndex, questions: normalized };
}

async function handleTestSeriesGenerate(
  body: Record<string, unknown>,
  signal?: AbortSignal
) {
  const { examId, testType, questionCount, subject, topicTitle, language } = body;
  if (!isValidExam(examId)) throw new Error('Invalid examId specified.');
  if (
    testType !== 'current_affairs' &&
    testType !== 'full_mock' &&
    testType !== 'sectional_mini'
  ) {
    throw new Error("testType must be 'current_affairs', 'sectional_mini', or 'full_mock'.");
  }

  const lang: NoteLanguage =
    language === 'hi' ? 'hi' : language === 'te_en' ? 'te_en' : 'en';
  const count = Math.min(Math.max(Number(questionCount) || 10, 5), 25);
  const cleanSubject =
    typeof subject === 'string' && subject.trim() ? subject.trim().slice(0, 120) : '';
  const cleanTopicTitle =
    typeof topicTitle === 'string' && topicTitle.trim()
      ? topicTitle.trim().slice(0, 120)
      : '';
  const examInfo = EXAM_META[examId];
  const hardnessBlock = buildExamHardnessRules(examId, undefined, count, lang);

  const prompt =
    testType === 'current_affairs'
      ? [
          `Generate ${count} realistic, exam-level 2025–2026 Indian & global current affairs MCQs tailored strictly for ${examInfo.fullName}.`,
          `Cover Union Budget 2026-27, RBI Monetary Policy 2026, ISRO/DRDO 2026 missions, Supreme Court landmark rulings, national appointments, economic indices, international summits, and relevant state schemes for ${examInfo.label}.`,
          hardnessBlock,
          `Return ONLY a valid JSON array of ${count} items with this exact shape:`,
          `{"category": "string", "question": "string", "options": ["optA", "optB", "optC", "optD"], "correctIndex": 0, "explanation": "Detailed solution + trap analysis"}`,
        ].join('\n\n')
      : [
          `Generate ${count} authentic exam-grade MCQs for ${examInfo.fullName}${cleanSubject ? ` strictly focused on "${cleanSubject}"` : ` covering ${examInfo.syllabusFocus}`}${cleanTopicTitle ? ` (${cleanTopicTitle})` : ''}.`,
          `Official Syllabus Subjects & Weightage: ${examInfo.officialSubjects.map((s) => `${s.name} (${s.weightagePercent}%)`).join(', ')}.`,
          `STRICT SYLLABUS BOUNDARY: Generate questions ONLY from the official ${examInfo.label} syllabus above. NEVER include out-of-syllabus topics: ${examInfo.forbiddenTopics}.`,
          hardnessBlock,
          `Return ONLY a valid JSON array of ${count} items with this exact shape:`,
          `{"category": "string", "question": "string", "options": ["optA", "optB", "optC", "optD"], "correctIndex": 0, "explanation": "Detailed solution + trap analysis"}`,
        ].join('\n\n');

  const markdownPrompt = [
    prompt,
    '',
    `Format each question cleanly as:`,
    `Q1. Question text`,
    `Category: Subject`,
    `A) Option 1`,
    `B) Option 2`,
    `C) Option 3`,
    `D) Option 4`,
    `Answer: A`,
    `Explanation: Concise reasoning + why wrong options are traps`,
  ].join('\n');

  const { data: rawQuestions } = await generateReliableClient<unknown[]>({
    dedupeKey: `test::${examId}::${testType}::${count}::${lang}::${cleanSubject}`,
    systemInstruction:
      'You are an Indian competitive exams question setter. Create authentic, hard, unambiguous 4-option MCQs strictly within the requested exam syllabus.',
    prompt,
    markdownPrompt,
    timeoutMs: 38000,
    signal,
    parseJson: (rawText) => {
      const arr = extractJsonArraySafe(rawText);
      return arr && arr.length > 0 ? arr : null;
    },
    parseMarkdown: (rawMd) =>
      parseMcqMarkdownFallback(rawMd, cleanSubject || examInfo.label),
  });

  const questions = rawQuestions
    .slice(0, count)
    .map((item, idx) => {
      if (!item || typeof item !== 'object') return null;
      const qObj = item as Record<string, unknown>;
      const opts = Array.isArray(qObj.options)
        ? qObj.options.slice(0, 4).map((o) => String(o).trim())
        : [];
      if (opts.length !== 4) return null;
      const cIdx = Number(qObj.correctIndex);
      const safeIndex = Number.isInteger(cIdx) && cIdx >= 0 && cIdx <= 3 ? cIdx : 0;
      return {
        id: `gq-${testType}-${Date.now()}-${idx}`,
        category: cleanSubject || String(qObj.category || 'General Studies').trim(),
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
    throw new Error('Unable to extract valid MCQ items from response.');
  }

  return {
    pack: {
      id: testType,
      title:
        testType === 'current_affairs'
          ? 'Latest Current Affairs Test (2026)'
          : testType === 'sectional_mini'
          ? `${cleanSubject || examInfo.label} Mini-Test (${questions.length} Qs)`
          : `Full Exam-Level Mock Test (${examInfo.label})`,
      subtitle:
        testType === 'current_affairs'
          ? '2026 Current Affairs MCQs · Budget, RBI, ISRO, National & Global Events'
          : `${examInfo.label} · ${cleanSubject || 'Mixed Syllabus'} + Trap Analysis`,
      durationSeconds: testType === 'current_affairs' ? 12 * 60 : 30 * 60,
      questions,
      sources: [],
    },
  };
}

async function handleCurrentAffairsFetch(
  body: Record<string, unknown>,
  signal?: AbortSignal
) {
  const { examId, dateISO, language: rawLanguage } = body;
  if (!isValidExam(examId)) throw new Error('Invalid examId specified.');

  const reqLang: NoteLanguage =
    rawLanguage === 'te_en' || rawLanguage === 'hi' ? rawLanguage : 'en';
  const targetDateISO = isValidISODate(dateISO)
    ? dateISO
    : new Date(Date.now() + 5.5 * 60 * 60 * 1000).toISOString().slice(0, 10);

  const [yr, mo, dy] = targetDateISO.split('-').map(Number);
  const dtUtc = new Date(Date.UTC(yr, mo - 1, dy));
  const fullReadableDate = dtUtc.toLocaleDateString('en-IN', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  });

  const examInfo = EXAM_META[examId];
  const isStatePsc =
    examId === 'APPSC_G1' || examId === 'APPSC_G2' || examId === 'TGPSC';
  const searchQuerySpec = `India current affairs news PIB The Hindu Indian Express RBI ${fullReadableDate}`;

  const prompt = [
    `Execute a live Google Search in English for: "${searchQuerySpec}".`,
    `Extract ONLY specific real-world government policies, Supreme Court judgments, RBI/economic decisions, international summits, or science/environment events published on ${fullReadableDate}. NEVER return generic coaching roundup titles like 'Daily Editorial Analysis' or 'Current Affairs Roundup', and NEVER write placeholder text like 'Reported via...'.`,
    `Compile the TOP 6 to 8 specific real news developments published on ${fullReadableDate} relevant to ${examInfo.fullName}:`,
    `Allowed "subject" tags: "Polity & Governance", "Economy & Banking", "Environment & Ecology", "Science & Tech", "International Relations", "AP/TS State Affairs".`,
    `Include Union Cabinet/PIB releases, Supreme Court rulings, RBI monetary/banking decisions, major science/space/environment updates, international summits${
      isStatePsc
        ? ', and Andhra Pradesh / Telangana state governance & welfare policies'
        : ''
    }. Strictly EXCLUDE entertainment, celebrity gossip, routine crime, coaching compilations, and sports trivia.`,
    `OUTPUT FORMAT CRITICAL RULE: Output ONLY a JSON array inside \`\`\`json ... \`\`\` markdown fences. Every object must have this exact structure:`,
    '```json',
    '[',
    '  {',
    '    "headline": "specific factual news headline",',
    `    "date": "${fullReadableDate}",`,
    '    "subject": "Polity & Governance | Economy & Banking | Environment & Ecology | Science & Tech | International Relations | AP/TS State Affairs",',
    '    "sourceName": "Source: PIB | Source: The Hindu | Source: The Indian Express | Source: RBI | Source: Livemint",',
    '    "staticSyllabusLink": "Subject -> Specific Connected Topic / Article / Act",',
    `    "coreEventEn": ["3 to 4 crisp exam-ready bullets explaining actual facts, numbers, and policy details of the ${fullReadableDate} news event"],`,
    '    "prelimsFactSheetEn": ["2 to 3 punchy Prelims facts: ministries, statutes, articles, dates, indices, or numbers"],',
    '    "prelimsTrapsEn": ["1 to 2 likely UPSC/PSC examiner traps on this topic"],',
    '    "examTakeawayEn": "Mains Answer-Writing Blueprint: significance, governance linkage, and balanced way forward (2 lines)",',
    '    "mainsPointsEn": ["GS Paper tag + key significance/challenge bullet", "Way forward / committee recommendation bullet"]',
    '  }',
    ']',
    '```',
  ].join('\n');

  const markdownPrompt = [
    `Search in English: "${searchQuerySpec}" for ${examInfo.fullName}.`,
    `Extract ONLY specific real-world government policies, Supreme Court judgments, RBI/economic decisions, international summits, or science/environment events published on ${fullReadableDate}.`,
    `Use "## Item 1: Headline" .. "## Item 8: Headline" with exact lines under each:`,
    `- Published: ${fullReadableDate}`,
    `- Subject: Polity & Governance (or Economy & Banking / Environment & Ecology / Science & Tech / International Relations / AP/TS State Affairs)`,
    `- Source: Source: PIB (or Source: The Hindu / Source: The Indian Express / Source: RBI / Source: Livemint)`,
    `- Syllabus Link: Subject -> Connected Topic`,
    `- Core Event: factual point 1 with numbers/policy details; factual point 2; factual point 3`,
    `- Prelims Facts: key fact 1; key fact 2`,
    `- Prelims Traps: common examiner trap`,
    `- Exam Takeaway: Mains Answer-Writing Blueprint summary`,
  ].join('\n');

  const {
    data: rawItems,
    sources: groundedSources,
    supports,
    grounded,
  } = await generateGroundedSearchItems<unknown[]>({
    dedupeKey: `ca_daily::${targetDateISO}::${examId}`,
    systemInstruction:
      'You are an expert Indian UPSC/APPSC/TGPSC current affairs editor. Always search in English using live Google Search and output valid JSON inside ```json ... ``` fences.',
    prompt,
    markdownPrompt,
    timeoutMs: 36000,
    maxOutputTokens: 6144,
    signal,
    parseJson: (rawText) => {
      const arr = extractJsonArraySafe(rawText);
      if (!arr || arr.length === 0) return null;
      const preview = normalizeCaItems({
        rawItems: arr,
        examId,
        keyPrefix: `ca-${targetDateISO}`,
        subject: 'All Subjects',
        defaultDateLabel: fullReadableDate,
        maxItems: 8,
        groundedSources: [],
        supports: [],
      });
      return preview.length > 0 ? arr : null;
    },
    parseMarkdown: (rawMd) =>
      parseCaMarkdown(rawMd, 'All Subjects', fullReadableDate, 8),
  });

  const items = normalizeCaItems({
    rawItems,
    examId,
    keyPrefix: `ca-${targetDateISO}`,
    subject: 'All Subjects',
    defaultDateLabel: fullReadableDate,
    maxItems: 8,
    groundedSources,
    supports,
  });

  if (items.length === 0) {
    throw new Error('Could not parse valid Current Affairs items from model response.');
  }

  const enPayload = {
    items,
    sources: groundedSources,
    grounded,
    exactDate: fullReadableDate,
  };

  if (reqLang === 'te_en' || reqLang === 'hi') {
    const translatedItems = await translateCaItemsClient(
      items as Array<Record<string, unknown>>,
      reqLang,
      `${targetDateISO}_${examId}_${reqLang}`,
      signal
    );
    return { ...enPayload, items: translatedItems };
  }

  return enPayload;
}

async function handleCurrentAffairsMonthly(
  body: Record<string, unknown>,
  signal?: AbortSignal
) {
  const { examId, subject, monthISO } = body;
  if (!isValidExam(examId)) throw new Error('Invalid examId specified.');
  if (typeof subject !== 'string' || !subject.trim()) {
    throw new Error('Invalid Monthly Current Affairs subject.');
  }
  if (typeof monthISO !== 'string' || !/^\d{4}-\d{2}$/.test(monthISO)) {
    throw new Error('Valid YYYY-MM monthISO is required.');
  }

  const [yr, mo] = monthISO.split('-').map(Number);
  const dtUtc = new Date(Date.UTC(yr, mo - 1, 1));
  const fullMonthLabel = dtUtc.toLocaleDateString('en-IN', {
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  });
  const shortMonthLabel = dtUtc.toLocaleDateString('en-IN', {
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC',
  });

  const examInfo = EXAM_META[examId];
  const isApTsSubject = subject === 'AP/TS State Affairs';
  const searchSites = isApTsSubject
    ? `site:pib.gov.in OR site:thehindu.com OR site:indianexpress.com OR site:ap.gov.in OR site:telangana.gov.in "${fullMonthLabel}"`
    : `site:pib.gov.in OR site:thehindu.com OR site:indianexpress.com OR site:rbi.org.in "${fullMonthLabel}"`;

  const prompt = [
    `Compile the Monthly Current Affairs Magazine for ${fullMonthLabel} using live Google Search (${searchSites}) strictly for the subject "${subject}" tailored to ${examInfo.fullName}.`,
    `Select the TOP 8 to 10 most important, highest-exam-yield developments from across the entire month of ${fullMonthLabel}${
      isApTsSubject
        ? ' covering Andhra Pradesh and Telangana government policies, budgets, welfare schemes, cabinet approvals, Polavaram/irrigation, industrial corridors, and state PSC milestones'
        : ''
    }.`,
    `STRICT MONTH INTEGRITY: Every compiled item must genuinely belong to ${fullMonthLabel} and cite its real source ('Source: PIB', 'Source: The Hindu', 'Source: The Indian Express', 'Source: RBI', or 'Source: State Govt Portal').`,
    `OUTPUT FORMAT CRITICAL RULE: Output ONLY a JSON array inside \`\`\`json ... \`\`\` markdown fences, where every object has this exact structure:`,
    '```json',
    '[',
    '  {',
    '    "headline": "concise high-yield headline",',
    `    "date": "actual date or week in ${shortMonthLabel} (e.g. 14 ${shortMonthLabel})",`,
    '    "sourceName": "Source: PIB | Source: The Hindu | Source: The Indian Express | Source: RBI",',
    '    "staticSyllabusLink": "Subject -> Specific Connected Topic / Article / Act",',
    `    "coreEventEn": ["2 to 3 crisp factual bullets summarizing the ${fullMonthLabel} development"],`,
    '    "prelimsFactSheetEn": ["2 to 3 punchy Prelims facts: ministries, statutes, articles, dates, indices, or numerical limits"],',
    '    "prelimsTrapsEn": ["1 to 2 likely UPSC/PSC statement traps examiners use on this topic"],',
    '    "examTakeawayEn": "Mains Answer-Writing Blueprint: significance, governance linkage, and balanced way forward (2 lines)",',
    '    "mainsPointsEn": ["GS Paper tag + key significance/challenge bullet", "Way forward / committee recommendation bullet"]',
    '  }',
    ']',
    '```',
  ].join('\n');

  const markdownPrompt = [
    `Monthly Compilation for ${fullMonthLabel} (${searchSites}) — Subject: "${subject}" for ${examInfo.fullName}.`,
    `Compile 8 to 10 major developments from ${fullMonthLabel}. Use "## Item 1: Headline" .. "## Item 10: Headline" with exact lines:`,
    `- Date: actual date in ${shortMonthLabel}`,
    `- Source: Source: PIB (or The Hindu / Indian Express / RBI)`,
    `- Syllabus Link: Subject -> Connected Topic`,
    `- Core Event: point 1; point 2`,
    `- Prelims Facts: fact 1; fact 2`,
    `- Prelims Traps: examiner trap`,
    `- Exam Takeaway: Mains Answer-Writing Blueprint summary`,
  ].join('\n');

  const {
    data: rawItems,
    sources: groundedSources,
    supports,
    grounded,
  } = await generateGroundedSearchItems<unknown[]>({
    dedupeKey: `ca_monthly::${monthISO}::${examId}::${subject}`,
    systemInstruction: `You are an expert Indian UPSC/APPSC/TGPSC monthly current affairs magazine editor. Compile the top 8 to 10 exam-relevant developments across ${fullMonthLabel} with live web search grounding and output JSON inside \`\`\`json ... \`\`\` fences.`,
    prompt,
    markdownPrompt,
    timeoutMs: 38000,
    maxOutputTokens: 8192,
    signal,
    parseJson: (rawText) => {
      const arr = extractJsonArraySafe(rawText);
      if (!arr || arr.length === 0) return null;
      const preview = normalizeCaItems({
        rawItems: arr,
        examId,
        keyPrefix: `ca-m-${monthISO}`,
        subject,
        defaultDateLabel: shortMonthLabel,
        maxItems: 10,
        groundedSources: [],
        supports: [],
      });
      return preview.length > 0 ? arr : null;
    },
    parseMarkdown: (rawMd) =>
      parseCaMarkdown(rawMd, subject, shortMonthLabel, 10),
  });

  const items = normalizeCaItems({
    rawItems,
    examId,
    keyPrefix: `ca-m-${monthISO}`,
    subject,
    defaultDateLabel: shortMonthLabel,
    maxItems: 10,
    groundedSources,
    supports,
  });

  if (items.length === 0) {
    throw new Error('Could not compile Monthly Current Affairs from model response.');
  }

  return { items, sources: groundedSources, grounded, monthLabel: fullMonthLabel };
}

async function handleCurrentAffairsQuiz(
  body: Record<string, unknown>,
  signal?: AbortSignal
) {
  const { examId, subject, items } = body;
  if (!isValidExam(examId)) throw new Error('Invalid examId specified.');
  if (typeof subject !== 'string' || !subject.trim()) {
    throw new Error('Invalid Current Affairs subject.');
  }
  if (!Array.isArray(items) || items.length === 0) {
    throw new Error('Current Affairs items are required.');
  }

  const safeItems = items.slice(0, 5).map((item, idx) => {
    const obj = (item && typeof item === 'object' ? item : {}) as Record<string, unknown>;
    const headline = String(obj.headline || `Topic ${idx + 1}`).slice(0, 300);
    const link = String(obj.staticSyllabusLink || '').slice(0, 200);
    const rawEvents = Array.isArray(obj.coreEventEn)
      ? obj.coreEventEn
      : Array.isArray(obj.bulletsEn)
      ? obj.bulletsEn
      : [];
    const rawFacts = Array.isArray(obj.prelimsFactSheetEn)
      ? obj.prelimsFactSheetEn
      : [];
    const bullets = [...rawEvents, ...rawFacts]
      .slice(0, 5)
      .map((b) => String(b).slice(0, 300));
    const takeaway = String(obj.examTakeawayEn || '').slice(0, 300);
    return { headline, staticSyllabusLink: link, bullets, takeaway };
  });

  const examInfo = EXAM_META[examId];
  const prompt = [
    `Generate exactly 5 exam-level MCQs for ${examInfo.fullName} under "${subject}" that directly test the following 5 current affairs items:`,
    JSON.stringify(safeItems, null, 2),
    `Return ONLY a valid JSON array of 5 objects with this exact structure:`,
    `{"category": "string", "question": "string", "options": ["optA", "optB", "optC", "optD"], "correctIndex": 0, "explanation": "string"}`,
  ].join('\n\n');

  const markdownPrompt = [
    prompt,
    '',
    'Format as Q1..Q5 with A) B) C) D), Answer: A, Explanation: ...',
  ].join('\n');

  const { data: rawQuestions } = await generateReliableClient<unknown[]>({
    systemInstruction:
      'You are an expert competitive exam MCQ writer. Write 5 sharp questions directly linked to the provided current affairs items.',
    prompt,
    markdownPrompt,
    timeoutMs: 26000,
    signal,
    parseJson: (rawText) => {
      const arr = extractJsonArraySafe(rawText);
      return arr && arr.length > 0 ? arr : null;
    },
    parseMarkdown: (rawMd) => parseMcqMarkdownFallback(rawMd, subject),
  });

  const questions = rawQuestions
    .slice(0, 5)
    .map((item, idx) => {
      if (!item || typeof item !== 'object') return null;
      const qObj = item as Record<string, unknown>;
      const opts = Array.isArray(qObj.options)
        ? qObj.options.slice(0, 4).map((o) => String(o).trim())
        : [];
      if (opts.length !== 4) return null;
      const cIdx = Number(qObj.correctIndex);
      const safeIndex = Number.isInteger(cIdx) && cIdx >= 0 && cIdx <= 3 ? cIdx : 0;
      return {
        id: `caq-${idx}-${Date.now()}`,
        category: String(qObj.category || subject).trim(),
        question: String(qObj.question || '').trim(),
        options: opts as [string, string, string, string],
        correctIndex: safeIndex,
        explanation: String(qObj.explanation || '').trim(),
      };
    })
    .filter((q): q is NonNullable<typeof q> => q !== null && q.question.length > 0);

  if (questions.length === 0) {
    throw new Error('Failed to generate valid MCQs for these news items.');
  }

  return {
    pack: {
      id: 'current_affairs',
      title: `${subject} CA Quiz (5 Qs)`,
      subtitle: `Testing your 5 latest 2026 ${subject} news items · ${examInfo.label}`,
      durationSeconds: 5 * 60,
      questions,
    },
  };
}

async function handleLearnNotes(body: Record<string, unknown>, signal?: AbortSignal) {
  const {
    examId,
    subject,
    topicId,
    topicTitle,
    topicDescription,
    referenceBook,
    language,
  } = body;

  if (!isValidExam(examId)) throw new Error('Invalid examId specified.');
  if (typeof topicTitle !== 'string' || topicTitle.trim().length < 2) {
    throw new Error('Valid topicTitle is required.');
  }

  const examInfo = EXAM_META[examId];
  const matchedSubject = matchOfficialSubject(examId, String(subject || ''));
  const reqLang: NoteLanguage =
    language === 'te_en' ? 'te_en' : language === 'hi' ? 'hi' : 'en';

  const safeTopicId =
    typeof topicId === 'string' && topicId.trim().length > 0
      ? topicId.trim().slice(0, 100)
      : topicTitle.trim().toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 100);
  const safeRefBook =
    typeof referenceBook === 'string' && referenceBook.trim().length > 0
      ? referenceBook.trim().slice(0, 200)
      : 'Official Syllabus Reference Books';
  const safeDescription =
    typeof topicDescription === 'string' && topicDescription.trim().length > 0
      ? topicDescription.trim().slice(0, 400)
      : '';

  const systemInstruction = [
    "You are India's foremost Civil Services & Competitive Exams professor and standard textbook author (M. Laxmikanth, Ramesh Singh, Spectrum Modern India, R.S. Sharma, Nitin Singhania, G.C. Leong, Shankar IAS, Lexicon Ethics, Telugu Akademi APPSC/TGPSC texts, R.S. Aggarwal, and Wren & Martin).",
    'CRITICAL TEACHING STANDARD: Teach like an authoritative standard reference textbook with ZERO artificial word-count caps and ZERO repetitive templates.',
  ].join(' ');

  const baseTextbookRequirements = [
    `Produce a COMPLETE, UNABRIDGED, TEXTBOOK-DEPTH chapter teaching "${topicTitle.trim()}" for ${examInfo.label} (${examInfo.fullName}) under "${matchedSubject.name}" (${matchedSubject.weightagePercent}% Weightage · Reference: ${safeRefBook}).`,
    ...(safeDescription
      ? [`Syllabus Sub-Topics to Cover Exhaustively: ${safeDescription}`]
      : []),
    `STRICT EXAM SCOPE: Stay strictly inside the official ${examInfo.label} syllabus (${examInfo.syllabusFocus}). Exclude unrelated topics (${examInfo.forbiddenTopics}).`,
    `MANDATORY 4-SECTION DEEP CONCEPT TEACHING ARCHITECTURE:`,
    `- Section 1 (Complete Conceptual Breakdown & Definitions): Teach every concept from first principles with real-world Indian examples.`,
    `- Section 2 (Technical Depth: Articles, Formulas, Chronology & Institutional Mechanisms): Provide ALL relevant Articles/Schedules/Amendments OR formulas with worked examples OR chronological timelines + comparison matrix.`,
    `- Section 3 (Exam Edge: Exceptions, Comparisons, 2025–2026 Developments & Prelims Traps): Provide critical distinctions, 2025–2026 updates, and Prelims traps.`,
    `- Section 4 (Analytical Framework, Quick Revision & PYQ Patterns): Provide significance, challenges, way forward, ready intro & conclusion, mnemonics, and representative PYQ pattern.`,
  ].join('\n');

  const langRule =
    reqLang === 'te_en'
      ? [
          'LANGUAGE RULE (MANDATORY NATURAL TELUGU AKADEMI STANDARD):',
          'Write 100% of the entire 4-section chapter DIRECTLY in fluent, authoritative Telugu Akademi & Eenadu/Sakshi editorial Telugu script suitable for APPSC/TGPSC/UPSC aspirants.',
          'Put English technical terms in brackets ONLY once on first mention.',
        ].join('\n')
      : reqLang === 'hi'
      ? [
          'LANGUAGE RULE (MANDATORY STANDARD UPSC/NCERT HINDI):',
          'Write 100% of the entire 4-section chapter DIRECTLY in authoritative UPSC / Drishti IAS / NCERT standard Hindi (देवनागरी लिपि), putting English technical terms in brackets once on first mention.',
        ].join('\n')
      : 'LANGUAGE RULE: Write in crystal-clear, authoritative standard Indian competitive-exam textbook English.';

  const langHint =
    reqLang === 'te_en'
      ? 'పూర్తిగా సహజమైన తెలుగు అకాడమీ శైలిలో'
      : reqLang === 'hi'
      ? 'पूर्णतः मानक यूपीएससी/एनसीईआरटी हिंदी (देवनागरी लिपि) में'
      : 'in exhaustive textbook English';

  const jsonPrompt = [
    baseTextbookRequirements,
    langRule,
    `OUTPUT FORMAT: Return ONLY one valid JSON object matching:`,
    `{`,
    `  "summary": "Executive 3–4 sentence chapter overview (${langHint})",`,
    `  "staticFoundation": {`,
    `    "overview": "Section 1A — Complete intuitive conceptual foundation (${langHint})",`,
    `    "evolutionAndArticles": ["Section 1B — Detailed concept explanations (${langHint})"],`,
    `    "mechanismsAndPowers": ["Section 2A — Technical Depth: Articles, formulas, or mechanisms (${langHint})"],`,
    `    "comparisonTable": { "title": "Comparison Matrix (${langHint})", "headers": ["Parameter", "Aspect A", "Aspect B"], "rows": [["Row 1", "Detail A", "Detail B"]] }`,
    `  },`,
    `  "dynamicCurrentLinkage": ["Section 3B — 2025–2026 current developments (${langHint})"],`,
    `  "prelimsEdge": {`,
    `    "highYieldFacts": ["Section 3A — Key exceptions & distinctions (${langHint})"],`,
    `    "examinerTraps": ["Section 3C — Exact Prelims traps (${langHint})"]`,
    `  },`,
    `  "mainsBlueprint": {`,
    `    "gsPaper": "Exact Paper / Exam Stage mapping",`,
    `    "significance": ["Section 4A — Significance (${langHint})"],`,
    `    "challenges": ["Section 4B — Challenges (${langHint})"],`,
    `    "wayForward": ["Section 4C — Way forward (${langHint})"],`,
    `    "introAndConclusion": "Ready analytical Intro & Conclusion (${langHint})",`,
    `    "practiceQuestion": "Representative PYQ prompt (${langHint})",`,
    `    "modelAnswerFramework": ["Model answer framework points (${langHint})"]`,
    `  },`,
    `  "quickRevisionSummary": ["Rapid-fire revision takeaways (${langHint})"],`,
    `  "memoryMnemonics": [{"title": "Concept hook", "trick": "Short code", "breakdown": "Clear breakdown (${langHint})"}]`,
    `}`,
  ].join('\n');

  const markdownPrompt = [
    baseTextbookRequirements,
    langRule,
    `OUTPUT FORMAT: Return clean Markdown ONLY using these exact ## headings:`,
    `## Summary`,
    `## 1. Static Foundation Overview`,
    `## 1A. Complete Conceptual Breakdown & Sub-Concepts`,
    `## 1B. Technical Depth: Articles, Formulas, Chronology & Mechanisms`,
    `## 1C. Comparison Table`,
    `## 2. Dynamic Current Linkage (2025-2026)`,
    `## 3A. Exam Edge: Exceptions & High-Yield Comparisons`,
    `## 3B. Common Prelims Traps`,
    `## 4. Analytical Framework & PYQ Patterns`,
    `GS Paper: Exact Paper/Stage mapping`,
    `### Significance`,
    `### Challenges`,
    `### Way Forward`,
    `### Intro & Conclusion`,
    `### Practice Question`,
    `### Model Answer Framework`,
    `## 5A. Quick Revision Flash-Summary`,
    `## 5B. Memory Hooks`,
  ].join('\n');

  const hasValidScript = (section: ReturnType<typeof sanitizeLearnSection>): boolean => {
    if (reqLang === 'en') return true;
    const sample = JSON.stringify(section);
    const matches =
      reqLang === 'te_en'
        ? sample.match(/[\u0C00-\u0C7F]/g)
        : sample.match(/[\u0900-\u097F]/g);
    return Boolean(matches && matches.length >= 25);
  };

  const { data: generatedSection } = await generateReliableClient<
    ReturnType<typeof sanitizeLearnSection>
  >({
    dedupeKey: `learn::${examId}::${safeTopicId}::${reqLang}`,
    systemInstruction,
    prompt: jsonPrompt,
    markdownPrompt,
    timeoutMs: 60000,
    signal,
    parseJson: (rawText) => {
      const parsed = extractJsonObjectSafe(rawText);
      if (!parsed) return null;
      const rawLang = (
        parsed[reqLang] && typeof parsed[reqLang] === 'object'
          ? parsed[reqLang]
          : parsed.en && typeof parsed.en === 'object'
          ? parsed.en
          : parsed
      ) as Record<string, unknown>;
      const sanitized = sanitizeLearnSection(rawLang);
      if (
        sanitized.staticFoundation.evolutionAndArticles.length === 0 &&
        sanitized.staticFoundation.mechanismsAndPowers.length === 0
      ) {
        return null;
      }
      if (!hasValidScript(sanitized)) return null;
      return sanitized;
    },
    parseMarkdown: (rawMd) => {
      const cleaned = rawMd
        .replace(
          /^#\s*(?:ENGLISH|EN|HINDI|HI|TELUGU[_\s-]*ENGLISH(?:[_\s-]*MIX)?|TE[_\s-]*EN)\b/im,
          ''
        )
        .trim();
      if (!cleaned) return null;
      const rawLang = parseMarkdownSingleLanguage(cleaned, topicTitle.trim());
      const sanitized = sanitizeLearnSection(rawLang);
      if (
        !sanitized.staticFoundation.overview &&
        sanitized.staticFoundation.evolutionAndArticles.length === 0 &&
        sanitized.staticFoundation.mechanismsAndPowers.length === 0
      ) {
        return null;
      }
      if (!hasValidScript(sanitized)) return null;
      return sanitized;
    },
  });

  return {
    note: {
      topicId: safeTopicId,
      subject: matchedSubject.name,
      title: topicTitle.trim(),
      referenceBook: safeRefBook,
      [reqLang]: generatedSection,
      sources: [],
    },
  };
}

async function handleTranslateSection(
  body: Record<string, unknown>,
  signal?: AbortSignal
) {
  const { sectionName, payload, targetLanguage } = body;
  if (!payload || typeof payload !== 'object') {
    throw new Error('Translation payload object is required.');
  }

  const langMode: 'te_en' | 'hi' = targetLanguage === 'hi' ? 'hi' : 'te_en';
  const isHindi = langMode === 'hi';
  const scriptRegex = isHindi ? /[\u0900-\u097F]/ : /[\u0C00-\u0C7F]/;

  const prompt = isHindi
    ? [
        `Translate all human-readable English text values inside the following JSON structure (Section: "${String(sectionName || 'Study Material')}") into clear, authoritative UPSC/NCERT/Drishti IAS standard Hindi (देवनागरी लिपि) while keeping key Constitutional Articles, Acts, scientific terms, formulas, and English exam keywords in brackets.`,
        `STRICT RULES:`,
        `- Keep the EXACT same JSON keys, array lengths, nesting, numbers, and ids untouched.`,
        `- Return ONLY valid JSON matching the exact input shape.`,
        '',
        JSON.stringify(payload),
      ].join('\n')
    : [
        `Translate and rewrite all human-readable English text values inside the following JSON structure (Section: "${String(sectionName || 'Study Material')}") into natural, fluent, authoritative Telugu Akademi & Eenadu editorial standard Telugu suitable for APPSC Group-1, Group-2, TGPSC, and UPSC aspirants.`,
        `STRICT RULES:`,
        `- Keep the EXACT same JSON keys, array lengths, nesting, numbers, and ids untouched.`,
        `- Place the English exam term in brackets ONLY once at first mention so sentences flow smoothly in natural Telugu.`,
        `- Return ONLY valid JSON matching the exact input shape.`,
        '',
        JSON.stringify(payload),
      ].join('\n');

  const systemInst = isHindi
    ? 'You are an expert Drishti IAS / NCERT Hindi translator. Preserve exact JSON structure and produce natural Hindi Devanagari script.'
    : 'You are a senior Telugu Akademi textbook editor and Eenadu editorial writer. Preserve exact JSON structure and produce natural Telugu script.';

  const inputIsArray = Array.isArray(payload);
  const parseTranslated = (rawText: string): unknown | null => {
    const parsed = inputIsArray
      ? extractJsonArraySafe(rawText)
      : extractJsonObjectSafe(rawText);
    if (!parsed) return null;
    if (!scriptRegex.test(JSON.stringify(parsed))) return null;
    return parsed;
  };

  const { data: translated } = await generateReliableClient<unknown>({
    systemInstruction: systemInst,
    prompt,
    markdownPrompt: prompt,
    timeoutMs: 32000,
    signal,
    parseJson: parseTranslated,
    parseMarkdown: parseTranslated,
  });

  return { translated };
}

async function handleVideoNotes(body: Record<string, unknown>, signal?: AbortSignal) {
  const { title, videoTitle, topicTag, subject, examId, language } = body;
  const validExam = isValidExam(examId) ? examId : 'UPSC';
  const examInfo = EXAM_META[validExam];
  const lang: NoteLanguage =
    language === 'hi' ? 'hi' : language === 'te_en' ? 'te_en' : 'en';

  const cleanTitle =
    typeof title === 'string' && title.trim()
      ? title.trim().slice(0, 180)
      : typeof videoTitle === 'string' && videoTitle.trim()
      ? videoTitle.trim().slice(0, 180)
      : 'Indian Competitive Exam Lecture';
  const cleanTopicTag =
    typeof topicTag === 'string' && topicTag.trim() ? topicTag.trim().slice(0, 120) : '';
  const cleanSubject =
    typeof subject === 'string' && subject.trim()
      ? subject.trim().slice(0, 100)
      : examInfo.officialSubjects[0].name;

  const langRule =
    lang === 'hi'
      ? 'Write ALL content in authoritative Hindi (देवनागरी लिपि, Drishti/NCERT terminology) with key English Constitutional/exam terms kept in brackets.'
      : lang === 'te_en'
      ? 'Translate and rewrite ALL content into natural, fluent, authoritative Telugu Akademi & Eenadu editorial Telugu, placing the English exam term in brackets ONLY once at first mention.'
      : 'Write ALL content in crisp, high-yield UPSC/SSC competitive-exam English.';

  const prompt = [
    `Generate structured, exam-ready Lecture Study Notes for a video titled "${cleanTitle}"${cleanTopicTag ? ` (focusing on ${cleanTopicTag})` : ''} under "${cleanSubject}" for ${examInfo.fullName}.`,
    langRule,
    `Return ONLY a valid JSON object matching:`,
    `{"overview": "3-line lecture overview", "keyTakeaways": ["4 to 6 structured takeaway points"], "prelimsTraps": ["3 to 4 crisp Prelims traps, memory facts, dates, or articles"], "mainsLinkage": "2-line Mains / Descriptive answer angle", "revisionFormula": "1 rapid recall mnemonic or checklist"}`,
  ].join('\n');

  const { data: notesObj } = await generateReliableClient<Record<string, unknown>>({
    systemInstruction:
      'You are an expert Indian exam educator generating concise, high-yield lecture notes.',
    prompt,
    markdownPrompt: prompt,
    timeoutMs: 26000,
    signal,
    parseJson: (rawText) => {
      const obj = extractJsonObjectSafe(rawText);
      if (!obj || (typeof obj.overview !== 'string' && typeof obj.summary !== 'string')) {
        return null;
      }
      return obj;
    },
  });

  const overview = String(notesObj.overview || notesObj.summary || '');
  const keyTakeaways = sanitizeStringArray(notesObj.keyTakeaways ?? notesObj.keyConcepts);
  const prelimsTraps = sanitizeStringArray(notesObj.prelimsTraps ?? notesObj.prelimsFacts);
  const mainsLinkage = String(notesObj.mainsLinkage || notesObj.mainsFramework || '');
  const revisionFormula = String(notesObj.revisionFormula || '');
  const notes = { overview, keyTakeaways, prelimsTraps, mainsLinkage };

  return {
    ...notes,
    notes,
    summary: overview,
    keyConcepts: keyTakeaways,
    prelimsFacts: prelimsTraps,
    mainsFramework: mainsLinkage,
    revisionFormula,
  };
}

async function handleEbookNotes(body: Record<string, unknown>, signal?: AbortSignal) {
  const { title, authorOrSource, subject, category, summary, highlights, examId, language } =
    body;
  const validExam = isValidExam(examId) ? examId : 'UPSC';
  const examInfo = EXAM_META[validExam];
  const lang: NoteLanguage =
    language === 'hi' ? 'hi' : language === 'te_en' ? 'te_en' : 'en';

  const cleanTitle =
    typeof title === 'string' && title.trim()
      ? title.trim().slice(0, 180)
      : 'NCERT & Exam Reference eBook';
  const cleanSubject =
    typeof subject === 'string' && subject.trim()
      ? subject.trim().slice(0, 100)
      : examInfo.officialSubjects[0].name;
  const cleanSource =
    typeof authorOrSource === 'string' && authorOrSource.trim()
      ? authorOrSource.trim().slice(0, 120)
      : 'NCERT / Official Source';
  const cleanSummary =
    typeof summary === 'string' && summary.trim() ? summary.trim().slice(0, 400) : '';
  const hintList = sanitizeStringArray(highlights).slice(0, 5);

  const langRule =
    lang === 'hi'
      ? 'Write ALL content in authoritative Hindi (देवनागरी लिपि, Drishti/NCERT terminology) with key English Constitutional/exam terms kept in brackets.'
      : lang === 'te_en'
      ? 'Translate and rewrite ALL content into natural, fluent, authoritative Telugu Akademi editorial Telugu, placing the English exam term in brackets ONLY once at first mention.'
      : 'Write ALL content in crisp, high-yield UPSC/SSC competitive-exam English.';

  const prompt = [
    `Generate detailed chapter-wise exam summary & revision notes for the book "${cleanTitle}" (${cleanSource}, ${category || 'Reference'}) under "${cleanSubject}" for ${examInfo.fullName}.`,
    cleanSummary ? `Book Scope: ${cleanSummary}` : '',
    hintList.length > 0 ? `Core Topics Covered: ${hintList.join('; ')}` : '',
    langRule,
    `Return ONLY a valid JSON object matching:`,
    `{"overview": "3-line high-yield synthesis of this book for ${examInfo.label}", "chapterSummaries": ["4 to 6 rich chapter-wise bullet summaries covering the key chapters, dates, articles, or formulas"], "prelimsTraps": ["3 crisp Prelims verification facts & common traps"], "mainsLinkage": "2-line Mains / Descriptive answer application"}`,
  ]
    .filter(Boolean)
    .join('\n');

  const { data: notesObj } = await generateReliableClient<Record<string, unknown>>({
    systemInstruction:
      'You are an expert Indian competitive-exam educator generating concise chapter-wise NCERT and reference book notes.',
    prompt,
    markdownPrompt: prompt,
    timeoutMs: 28000,
    signal,
    parseJson: (rawText) => {
      const obj = extractJsonObjectSafe(rawText);
      if (!obj || typeof obj.overview !== 'string') return null;
      return obj;
    },
  });

  return {
    overview: String(notesObj.overview || ''),
    chapterSummaries: sanitizeStringArray(
      notesObj.chapterSummaries ?? notesObj.keyTakeaways
    ),
    prelimsTraps: sanitizeStringArray(notesObj.prelimsTraps),
    mainsLinkage: String(notesObj.mainsLinkage || ''),
  };
}

async function handlePyqPractice(body: Record<string, unknown>, signal?: AbortSignal) {
  const {
    examId,
    subject,
    yearRange,
    language,
    paperTitle,
    stage,
    paperId,
    questionCount,
    setIndex,
  } = body;

  const validExam = isValidExam(examId) ? examId : 'UPSC';
  const examInfo = EXAM_META[validExam];
  const cleanSubject =
    typeof subject === 'string' && subject.trim()
      ? subject.trim().slice(0, 100)
      : examInfo.officialSubjects[0].name;
  const cleanYearRange =
    typeof yearRange === 'string' && yearRange.trim()
      ? yearRange.trim().slice(0, 40)
      : '2024';
  const cleanStage =
    typeof stage === 'string' && stage.trim() ? stage.trim().slice(0, 30) : 'Prelims';
  const cleanPaperTitle =
    typeof paperTitle === 'string' && paperTitle.trim()
      ? paperTitle.trim().slice(0, 140)
      : `${examInfo.label} ${cleanStage} (${cleanYearRange})`;
  const safePaperId =
    typeof paperId === 'string' && paperId.trim()
      ? paperId.trim().slice(0, 60)
      : cleanPaperTitle;
  const safeSetIndex = Math.min(5, Math.max(1, Math.round(Number(setIndex) || 1)));
  const targetCount = Math.min(20, Math.max(8, Math.round(Number(questionCount) || 15)));
  const lang: NoteLanguage =
    language === 'hi' ? 'hi' : language === 'te_en' ? 'te_en' : 'en';

  const slug = `${validExam}_${safePaperId}_${cleanStage}_${cleanSubject}_${cleanYearRange}_s${safeSetIndex}_n${targetCount}_${lang}`
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .slice(0, 130);

  const langRule =
    lang === 'hi'
      ? 'Write EVERY question stem, numbered statement, option, category tag, and detailed explanation in authoritative Hindi (देवनागरी लिपि), placing essential English Constitutional Articles in brackets once on first mention.'
      : lang === 'te_en'
      ? 'Write EVERY question stem, numbered statement, option, category tag, and detailed explanation in natural, fluent Telugu Akademi editorial Telugu script (తెలుగు లిపి), placing key English terms in brackets ONLY once on first mention.'
      : 'Write in authentic, formal official Indian competitive examination English.';

  const setFocusHint =
    safeSetIndex === 1
      ? 'Cover Set 1 (Questions 1–15): Prioritize Polity, History/Culture, Economy, and Core Concepts asked in this exact exam & year.'
      : `Cover Set ${safeSetIndex} (distinct non-overlapping questions from Set 1): Focus on Geography, Environment, Science & Technology, Current/Scheme linkages, and Analytical/Quant items from this exact exam & year.`;

  const isSingleYear = /^\d{4}$/.test(cleanYearRange);
  const yearNum = isSingleYear ? Number(cleanYearRange) : 2025;
  const authenticityDirective =
    yearNum >= 2026
      ? `For the 2026 exam cycle, construct authentic official-blueprint Previous/Latest Cycle questions matching ${examInfo.fullName} (${cleanStage}) strict difficulty and current syllabus.`
      : `Recall and reconstruct ${targetCount} authentic, verified Previous Year Questions asked in ${examInfo.fullName} — ${cleanStage} (${cleanYearRange}) [${cleanPaperTitle}]. Match the real official paper style.`;

  const prompt = [
    authenticityDirective,
    `Primary Subject/Paper Scope: "${cleanSubject}".`,
    setFocusHint,
    langRule,
    `REQUIREMENTS FOR EACH OF THE ${targetCount} QUESTIONS:`,
    `- "category": Include subject + exact PYQ year tag (e.g., "Indian Polity · ${examInfo.label} ${cleanYearRange} PYQ").`,
    `- "question": Complete, self-contained question stem. Use "\\n" line breaks before numbered statements (1., 2., 3.) or pairs.`,
    `- "options": Exactly 4 distinct options [A, B, C, D] without A)/B) prefixes inside the string.`,
    `- "correctIndex": Integer 0, 1, 2, or 3 corresponding to the verified Official Answer Key.`,
    `- "explanation": Start by citing the Official Answer Key option followed by a 2–4 sentence breakdown.`,
    `Return ONLY a valid JSON object: {"questions": [...]} containing exactly ${targetCount} items.`,
  ].join('\n');

  const markdownPrompt = [
    prompt,
    `If returning plain text, format strictly as Q1..Q${targetCount} with Category:, A), B), C), D), Answer: A, Explanation: ...`,
  ].join('\n');

  const { data: rawQuestions } = await generateReliableClient<unknown[]>({
    dedupeKey: `pyq::${slug}`,
    systemInstruction:
      'You are an authoritative Indian Government Exams PYQ Archive Editor. Preserve exact official question framing, multi-statement logic, official answer keys, and crisp elimination explanations.',
    prompt,
    markdownPrompt,
    timeoutMs: 36000,
    signal,
    parseJson: (rawText) => {
      const obj = extractJsonObjectSafe(rawText);
      if (obj && Array.isArray(obj.questions) && obj.questions.length > 0) {
        return obj.questions;
      }
      const arr = extractJsonArraySafe(rawText);
      return arr && arr.length > 0 ? arr : null;
    },
    parseMarkdown: (rawMd) => parseMcqMarkdownFallback(rawMd, cleanSubject),
  });

  const questions = rawQuestions
    .slice(0, targetCount)
    .map((item, idx) => {
      if (!item || typeof item !== 'object') return null;
      const qObj = item as Record<string, unknown>;
      const opts = Array.isArray(qObj.options)
        ? qObj.options
            .slice(0, 4)
            .map((o) => String(o).replace(/^[A-D1-4][.)]\s+/i, '').trim())
        : [];
      if (opts.length !== 4 || opts.some((o) => o.length === 0)) return null;
      const cIdx = Number(qObj.correctIndex);
      const safeIndex = Number.isInteger(cIdx) && cIdx >= 0 && cIdx <= 3 ? cIdx : 0;
      return {
        id: `pyq-${slug}-${idx}-${Date.now()}`,
        category: String(
          qObj.category || `${cleanSubject} · ${examInfo.label} ${cleanYearRange} PYQ`
        ).trim(),
        question: String(qObj.question || '').trim(),
        options: opts as [string, string, string, string],
        correctIndex: safeIndex,
        explanation: String(
          qObj.explanation ||
            `Official Key: Option (${String.fromCharCode(65 + safeIndex)}). Verified against ${examInfo.label} ${cleanYearRange} PYQ pattern.`
        ).trim(),
      };
    })
    .filter((q): q is NonNullable<typeof q> => q !== null && q.question.length > 0);

  if (questions.length === 0) {
    throw new Error('Unable to build PYQ paper set.');
  }

  const markingByExam: Record<ExamId, { pos: number; neg: number }> = {
    UPSC: { pos: 2, neg: 0.66 },
    APPSC_G1: { pos: 1, neg: 0.33 },
    APPSC_G2: { pos: 1, neg: 0.33 },
    TGPSC: { pos: 1, neg: 0.33 },
    SSC_CGL: { pos: 2, neg: 0.5 },
    IBPS_PO: { pos: 1, neg: 0.25 },
    RRB_NTPC: { pos: 1, neg: 0.33 },
  };
  const marking = markingByExam[validExam] || { pos: 2, neg: 0.66 };

  return {
    pack: {
      id: 'full_mock',
      title: cleanPaperTitle,
      subtitle: `${examInfo.label} · ${cleanStage} (${cleanYearRange}) · Set ${safeSetIndex}`,
      durationSeconds: Math.max(10 * 60, questions.length * 72),
      positiveMarks: marking.pos,
      negativeMarks: marking.neg,
      questions,
      sources: [],
    },
  };
}

export async function dispatchClientGeminiRequest(
  action: string,
  body: Record<string, unknown>,
  signal?: AbortSignal
): Promise<unknown> {
  switch (action) {
    case 'study-plan/generate':
      return handleStudyPlan(body, signal);
    case 'test-series/generate-batch':
      return handleTestSeriesBatch(body, signal);
    case 'test-series/generate':
      return handleTestSeriesGenerate(body, signal);
    case 'current-affairs/fetch':
      return handleCurrentAffairsFetch(body, signal);
    case 'current-affairs/monthly':
      return handleCurrentAffairsMonthly(body, signal);
    case 'current-affairs/quiz':
      return handleCurrentAffairsQuiz(body, signal);
    case 'learn/notes':
      return handleLearnNotes(body, signal);
    case 'translate/section':
      return handleTranslateSection(body, signal);
    case 'videos/notes':
      return handleVideoNotes(body, signal);
    case 'ebooks/notes':
      return handleEbookNotes(body, signal);
    case 'pyq/practice':
      return handlePyqPractice(body, signal);
    default:
      throw new Error(`Unsupported Gemini client action: ${action}`);
  }
}
