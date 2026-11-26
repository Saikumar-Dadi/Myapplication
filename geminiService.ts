import { GoogleGenAI, ThinkingLevel } from "@google/genai";

export const ACTIVE_FLASH_MODEL = "gemini-4-hydrogen";
export const ACTIVE_LITE_MODEL = "gemini-3.1-flash-lite";
export const DEFAULT_MAX_OUTPUT_TOKENS = 8192;

const MAX_CONCURRENT_REQUESTS = 6;
const MIN_REQUEST_SPACING_MS = 80;

let activeCount = 0;
let lastLaunchAt = 0;
const waitQueue: Array<() => void> = [];
const inFlightRequests = new Map<string, Promise<unknown>>();

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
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
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || !apiKey.trim()) {
    throw new Error(
      "GEMINI_API_KEY is not configured. Please add it in Settings > Secrets."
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

/**
 * Lenient Markdown-to-Object parser for fallback scenarios where long outputs
 * have unescaped quotes or formatting outside strict JSON.
 */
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

/**
 * Centralized 4-step silent fallback Gemini orchestrator:
 * 1. Primary Flash (`gemini-4-hydrogen`, ThinkingLevel.LOW, maxOutputTokens: 8192, NO googleSearch)
 * 2. Fast Lite (`gemini-3.1-flash-lite`, immediate 300ms fallback on 429/503/timeout/parse error)
 * 3. Flash Schema-Relaxed JSON / Markdown fallback (`gemini-4-hydrogen`)
 * 4. Lite Lenient Markdown-to-Object parser (`gemini-3.1-flash-lite`)
 * Includes in-flight request deduplication and concurrency pacing to avoid 429 collisions.
 */
export async function generateReliableAI<T>(
  options: GenerateReliableAIOptions<T>
): Promise<T> {
  const { dedupeKey } = options;

  if (dedupeKey && inFlightRequests.has(dedupeKey)) {
    return inFlightRequests.get(dedupeKey) as Promise<T>;
  }

  const runPromise = (async (): Promise<T> => {
    const ai = getGeminiClient();
    const maxOutputTokens = options.maxOutputTokens ?? DEFAULT_MAX_OUTPUT_TOKENS;
    const stepTimeoutMs = options.stepTimeoutMs ?? 28000;
    const totalBudgetMs = options.totalBudgetMs ?? 56000;
    const startedAt = Date.now();
    const remainingMs = () =>
      Math.max(8000, totalBudgetMs - (Date.now() - startedAt));

    let lastErr: unknown = null;

    // Step 1: Primary Flash JSON (no googleSearch tool)
    await acquireConcurrencySlot();
    try {
      const resp = await withTimeout(
        ai.models.generateContent({
          model: ACTIVE_FLASH_MODEL,
          contents: options.jsonPrompt,
          config: {
            ...(options.systemInstruction
              ? { systemInstruction: options.systemInstruction }
              : {}),
            maxOutputTokens,
            responseMimeType: "application/json",
            ...(options.responseSchema
              ? { responseSchema: options.responseSchema }
              : {}),
            thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          },
        }),
        Math.min(stepTimeoutMs, remainingMs()),
        `AI Step 1 (${ACTIVE_FLASH_MODEL})`
      );
      const rawText = (resp.text ?? "").trim();
      if (!rawText) {
        throw new Error("Step 1 returned empty response.");
      }
      return options.parseJsonText(rawText);
    } catch (err1: unknown) {
      lastErr = err1;
      console.warn(`[generateReliableAI Step 1 fallback - ${ACTIVE_FLASH_MODEL}]:`, err1);
    } finally {
      releaseConcurrencySlot();
    }

    // Step 2: Immediate 300ms fallback to Lite JSON
    await sleep(300);
    if (Date.now() - startedAt < totalBudgetMs - 3000) {
      await acquireConcurrencySlot();
      try {
        const resp = await withTimeout(
          ai.models.generateContent({
            model: ACTIVE_LITE_MODEL,
            contents: options.jsonPrompt,
            config: {
              ...(options.systemInstruction
                ? { systemInstruction: options.systemInstruction }
                : {}),
              maxOutputTokens,
              responseMimeType: "application/json",
              ...(options.responseSchema
                ? { responseSchema: options.responseSchema }
                : {}),
            },
          }),
          Math.min(24000, remainingMs()),
          `AI Step 2 (${ACTIVE_LITE_MODEL})`
        );
        const rawText = (resp.text ?? "").trim();
        if (!rawText) {
          throw new Error("Step 2 returned empty response.");
        }
        return options.parseJsonText(rawText);
      } catch (err2: unknown) {
        lastErr = err2;
        console.warn(`[generateReliableAI Step 2 fallback - ${ACTIVE_LITE_MODEL}]:`, err2);
      } finally {
        releaseConcurrencySlot();
      }
    }

    // Step 3: Relaxed JSON (without strict responseSchema) or Flash Markdown fallback
    await sleep(200);
    if (Date.now() - startedAt < totalBudgetMs - 3000) {
      await acquireConcurrencySlot();
      try {
        const useMd = Boolean(options.markdownPrompt && options.parseMarkdownText);
        const resp = await withTimeout(
          ai.models.generateContent({
            model: ACTIVE_FLASH_MODEL,
            contents: useMd ? options.markdownPrompt! : options.jsonPrompt,
            config: {
              ...(options.systemInstruction
                ? { systemInstruction: options.systemInstruction }
                : {}),
              maxOutputTokens,
              ...(!useMd ? { responseMimeType: "application/json" } : {}),
              thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
            },
          }),
          Math.min(20000, remainingMs()),
          `AI Step 3 (${ACTIVE_FLASH_MODEL})`
        );
        const rawText = (resp.text ?? "").trim();
        if (!rawText) {
          throw new Error("Step 3 returned empty response.");
        }
        if (useMd && options.parseMarkdownText) {
          return options.parseMarkdownText(rawText);
        }
        return options.parseJsonText(rawText);
      } catch (err3: unknown) {
        lastErr = err3;
        console.warn(`[generateReliableAI Step 3 fallback - ${ACTIVE_FLASH_MODEL}]:`, err3);
      } finally {
        releaseConcurrencySlot();
      }
    }

    // Step 4: Lenient Lite Markdown-to-Object / unstructured parser
    await sleep(200);
    if (Date.now() - startedAt < totalBudgetMs - 2000) {
      await acquireConcurrencySlot();
      try {
        const useMd = Boolean(options.markdownPrompt && options.parseMarkdownText);
        const resp = await withTimeout(
          ai.models.generateContent({
            model: ACTIVE_LITE_MODEL,
            contents: useMd ? options.markdownPrompt! : options.jsonPrompt,
            config: {
              ...(options.systemInstruction
                ? { systemInstruction: options.systemInstruction }
                : {}),
              maxOutputTokens,
            },
          }),
          Math.min(18000, remainingMs()),
          `AI Step 4 (${ACTIVE_LITE_MODEL})`
        );
        const rawText = (resp.text ?? "").trim();
        if (!rawText) {
          throw new Error("Step 4 returned empty response.");
        }
        if (useMd && options.parseMarkdownText) {
          return options.parseMarkdownText(rawText);
        }
        return options.parseJsonText(rawText);
      } catch (err4: unknown) {
        lastErr = err4;
        console.warn(`[generateReliableAI Step 4 fallback - ${ACTIVE_LITE_MODEL}]:`, err4);
      } finally {
        releaseConcurrencySlot();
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
