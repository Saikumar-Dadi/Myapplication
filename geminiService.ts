import { GoogleGenAI } from "@google/genai";

export const ACTIVE_FLASH_MODEL = "gemini-2.5-flash";
export const ACTIVE_LITE_MODEL = "gemini-2.5-flash";
export const DEFAULT_MAX_OUTPUT_TOKENS = 8192;
export const TRANSIENT_RETRY_DELAY_MS = 1500;

const MAX_CONCURRENT_REQUESTS = 6;
const MIN_REQUEST_SPACING_MS = 80;

let activeCount = 0;
let lastLaunchAt = 0;
const waitQueue: Array<() => void> = [];
const inFlightRequests = new Map<string, Promise<unknown>>();

export function resolveGeminiApiKey(): string {
  const metaEnv =
    typeof import.meta !== "undefined" &&
    (import.meta as unknown as { env?: Record<string, string | undefined> }).env
      ? (import.meta as unknown as { env: Record<string, string | undefined> }).env
      : undefined;
  const nodeEnv =
    typeof process !== "undefined" && process.env ? process.env : undefined;

  const raw =
    metaEnv?.VITE_GEMINI_API_KEY ||
    metaEnv?.GEMINI_API_KEY ||
    nodeEnv?.GEMINI_API_KEY ||
    nodeEnv?.VITE_GEMINI_API_KEY ||
    "";
  return typeof raw === "string" ? raw.trim() : "";
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function isTransientError(err: unknown): boolean {
  const status = (err as { status?: number })?.status;
  const msg = (err instanceof Error ? err.message : String(err ?? "")).toLowerCase();
  return (
    status === 429 ||
    status === 502 ||
    status === 503 ||
    status === 504 ||
    msg.includes("429") ||
    msg.includes("resource_exhausted") ||
    msg.includes("rate limit") ||
    msg.includes("quota") ||
    msg.includes("timed out") ||
    msg.includes("network") ||
    msg.includes("fetch failed")
  );
}

async function acquireConcurrencySlot(): Promise<void> {
  if (activeCount >= MAX_CONCURRENT_REQUESTS) {
    await new Promise<void>((resolve) => {
      waitQueue.push(resolve);
    });
  }
  activeCount += 1;

  const now = Date.now();
  const elapsed = now - lastLaunchAt;
  if (elapsed < MIN_REQUEST_SPACING_MS) {
    await sleep(MIN_REQUEST_SPACING_MS - elapsed);
  }
  lastLaunchAt = Date.now();
}

function releaseConcurrencySlot(): void {
  activeCount = Math.max(0, activeCount - 1);
  const next = waitQueue.shift();
  if (next) {
    next();
  }
}

export function getGeminiClient(): GoogleGenAI {
  const apiKey = resolveGeminiApiKey();
  if (!apiKey) {
    throw new Error(
      "GEMINI_API_KEY is not configured. Please add GEMINI_API_KEY or VITE_GEMINI_API_KEY."
    );
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        "User-Agent": "aistudio-build",
      },
    },
  });
}

export async function withTimeout<T>(
  promise: Promise<T>,
  ms: number,
  label: string
): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      promise,
      new Promise<never>((_, reject) => {
        timer = setTimeout(
          () => reject(new Error(`${label} timed out after ${ms}ms`)),
          ms
        );
      }),
    ]);
  } finally {
    if (timer) clearTimeout(timer);
  }
}

export function extractJsonArray(rawText: string): unknown[] {
  const trimmed = rawText.trim();
  const fencedMatch = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const candidate = fencedMatch ? fencedMatch[1].trim() : trimmed;

  try {
    const parsed = JSON.parse(candidate);
    if (Array.isArray(parsed)) return parsed;
    if (
      parsed &&
      typeof parsed === "object" &&
      Array.isArray((parsed as { questions?: unknown[] }).questions)
    ) {
      return (parsed as { questions: unknown[] }).questions;
    }
    if (
      parsed &&
      typeof parsed === "object" &&
      Array.isArray((parsed as { items?: unknown[] }).items)
    ) {
      return (parsed as { items: unknown[] }).items;
    }
  } catch {
    const firstBracket = candidate.indexOf("[");
    const lastBracket = candidate.lastIndexOf("]");
    if (firstBracket !== -1 && lastBracket > firstBracket) {
      const sliced = candidate.slice(firstBracket, lastBracket + 1);
      const parsed = JSON.parse(sliced);
      if (Array.isArray(parsed)) return parsed;
    }
  }
  throw new Error("Could not parse structured JSON array from model response.");
}

export function extractJsonObject(rawText: string): Record<string, unknown> {
  const trimmed = rawText.trim();
  const fencedMatch = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const candidate = fencedMatch ? fencedMatch[1].trim() : trimmed;

  try {
    const parsed = JSON.parse(candidate);
    if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
      return parsed as Record<string, unknown>;
    }
  } catch {
    const firstBrace = candidate.indexOf("{");
    const lastBrace = candidate.lastIndexOf("}");
    if (firstBrace !== -1 && lastBrace > firstBrace) {
      const sliced = candidate.slice(firstBrace, lastBrace + 1);
      const parsed = JSON.parse(sliced);
      if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
        return parsed as Record<string, unknown>;
      }
    }
  }
  throw new Error("Could not parse structured JSON object from model response.");
}

export function parseMarkdownSectionsToRecord(
  markdownText: string
): Record<string, string[]> {
  const result: Record<string, string[]> = {};
  const lines = markdownText.split(/\r?\n/);
  let currentKey = "general";

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line) continue;
    const headingMatch = line.match(/^#{1,3}\s+(.+)$/);
    if (headingMatch) {
      currentKey = headingMatch[1]
        .replace(/\*\*([^*]+)\*\*/g, "$1")
        .trim()
        .toLowerCase();
      if (!result[currentKey]) {
        result[currentKey] = [];
      }
      continue;
    }
    const cleaned = line
      .replace(/^[-*•]\s+/, "")
      .replace(/^\d+[.)]\s+/, "")
      .replace(/\*\*([^*]+)\*\*/g, "$1")
      .trim();
    if (cleaned) {
      if (!result[currentKey]) {
        result[currentKey] = [];
      }
      result[currentKey].push(cleaned);
    }
  }

  return result;
}

export interface GenerateReliableAIOptions<T> {
  dedupeKey?: string;
  jsonPrompt: string;
  markdownPrompt?: string;
  systemInstruction?: string;
  responseSchema?: unknown;
  maxOutputTokens?: number;
  stepTimeoutMs?: number;
  totalBudgetMs?: number;
  parseJsonText: (rawText: string) => T;
  parseMarkdownText?: (markdownText: string) => T;
}

export async function generateReliableAI<T>(
  options: GenerateReliableAIOptions<T>
): Promise<T> {
  const { dedupeKey } = options;

  if (dedupeKey && inFlightRequests.has(dedupeKey)) {
    return inFlightRequests.get(dedupeKey) as Promise<T>;
  }

  const runPromise = (async (): Promise<T> => {
    const ai = getGeminiClient();
    const maxOutputTokens = Math.min(
      options.maxOutputTokens ?? DEFAULT_MAX_OUTPUT_TOKENS,
      DEFAULT_MAX_OUTPUT_TOKENS
    );
    const stepTimeoutMs = options.stepTimeoutMs ?? 30000;
    const totalBudgetMs = options.totalBudgetMs ?? 60000;
    const startedAt = Date.now();
    const remainingMs = () =>
      Math.max(8000, totalBudgetMs - (Date.now() - startedAt));

    let lastErr: unknown = null;

    const callWithRetry = async (
      promptText: string,
      config: Record<string, unknown>,
      label: string
    ) => {
      const exec = async () => {
        await acquireConcurrencySlot();
        try {
          return await withTimeout(
            ai.models.generateContent({
              model: ACTIVE_FLASH_MODEL,
              contents: promptText,
              config,
            }),
            Math.min(stepTimeoutMs, remainingMs()),
            label
          );
        } finally {
          releaseConcurrencySlot();
        }
      };

      try {
        return await exec();
      } catch (err) {
        if (isTransientError(err)) {
          await sleep(TRANSIENT_RETRY_DELAY_MS);
          return await exec();
        }
        throw err;
      }
    };

    // Step 1: Primary gemini-2.5-flash JSON
    try {
      const resp = await callWithRetry(
        options.jsonPrompt,
        {
          ...(options.systemInstruction
            ? { systemInstruction: options.systemInstruction }
            : {}),
          maxOutputTokens,
          responseMimeType: "application/json",
          ...(options.responseSchema
            ? { responseSchema: options.responseSchema }
            : {}),
        },
        `AI Step 1 (${ACTIVE_FLASH_MODEL})`
      );
      const rawText = (resp.text ?? "").trim();
      if (!rawText) {
        throw new Error("Step 1 returned empty response.");
      }
      return options.parseJsonText(rawText);
    } catch (err1: unknown) {
      lastErr = err1;
      console.error(`[generateReliableAI Step 1 - ${ACTIVE_FLASH_MODEL}]:`, err1);
    }

    // Step 2: Schema-relaxed JSON / Markdown fallback
    await sleep(250);
    if (Date.now() - startedAt < totalBudgetMs - 3000) {
      try {
        const useMd = Boolean(options.markdownPrompt && options.parseMarkdownText);
        const resp = await callWithRetry(
          useMd ? options.markdownPrompt! : options.jsonPrompt,
          {
            ...(options.systemInstruction
              ? { systemInstruction: options.systemInstruction }
              : {}),
            maxOutputTokens,
            ...(!useMd ? { responseMimeType: "application/json" } : {}),
          },
          `AI Step 2 (${ACTIVE_FLASH_MODEL})`
        );
        const rawText = (resp.text ?? "").trim();
        if (!rawText) {
          throw new Error("Step 2 returned empty response.");
        }
        if (useMd && options.parseMarkdownText) {
          return options.parseMarkdownText(rawText);
        }
        return options.parseJsonText(rawText);
      } catch (err2: unknown) {
        lastErr = err2;
        console.error(`[generateReliableAI Step 2 - ${ACTIVE_FLASH_MODEL}]:`, err2);
      }
    }

    throw lastErr ?? new Error("All reliable AI generation steps exhausted.");
  })();

  if (dedupeKey) {
    inFlightRequests.set(dedupeKey, runPromise);
  }

  try {
    return await runPromise;
  } finally {
    if (dedupeKey) {
      inFlightRequests.delete(dedupeKey);
    }
  }
}
