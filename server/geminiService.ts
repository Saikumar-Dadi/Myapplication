import { GoogleGenAI, ThinkingLevel } from "@google/genai";

export const PRIMARY_MODEL = "gemini-3.5-flash-lite";
export const FALLBACK_LITE_MODEL = "gemini-3.6-flash";
export const MODEL_CANDIDATES = [
  "gemini-3.5-flash-lite",
  "gemini-3.6-flash",
  "gemini-3.5-flash",
  "gemini-4-hydrogen",
  "gemini-3.1-flash-lite",
] as const;
export const MAX_OUTPUT_TOKENS = 8192;
export const TRANSIENT_RETRY_DELAY_MS = 1500;

const inFlightMap = new Map<string, Promise<unknown>>();
const modelCooldownMap = new Map<string, { until: number; reason: string }>();

const MAX_SERVER_CONCURRENT = 3;
let serverActiveCount = 0;
const serverWaitQueue: Array<() => void> = [];

export function resolveGeminiApiKey(): string {
  const raw =
    typeof process !== "undefined" && process.env
      ? process.env.GEMINI_API_KEY || ""
      : "";
  return typeof raw === "string" ? raw.trim() : "";
}

async function acquireServerSlot(): Promise<void> {
  if (serverActiveCount < MAX_SERVER_CONCURRENT) {
    serverActiveCount += 1;
    return;
  }
  await new Promise<void>((resolve) => {
    serverWaitQueue.push(() => {
      serverActiveCount += 1;
      resolve();
    });
  });
}

function releaseServerSlot(): void {
  serverActiveCount = Math.max(0, serverActiveCount - 1);
  const next = serverWaitQueue.shift();
  if (next) next();
}

function toErrorMessage(err: unknown): string {
  if (err instanceof Error) return err.message || err.name;
  if (typeof err === "string") return err;
  if (err && typeof err === "object") {
    const rec = err as Record<string, unknown>;
    if (typeof rec.message === "string") return rec.message;
    try {
      return JSON.stringify(err);
    } catch {
      return String(err);
    }
  }
  return String(err ?? "Unknown error");
}

let googleSearchCooldownUntil = 0;

function detectQuota429(err: unknown): {
  isQuota: boolean;
  isDaily: boolean;
  retryMs: number;
} {
  const status = (err as { status?: number })?.status;
  const msg = toErrorMessage(err);
  const lower = msg.toLowerCase();
  const isQuota =
    status === 429 ||
    msg.includes("429") ||
    lower.includes("resource_exhausted") ||
    lower.includes("exceeded your current quota");
  const isDaily =
    lower.includes("perday") ||
    lower.includes("generaterequestsperday") ||
    lower.includes("per day limit") ||
    lower.includes("freetier");
  let retryMs = isDaily ? 15 * 60 * 1000 : 60 * 1000;
  const secMatch = msg.match(/"retryDelay"\s*:\s*"(\d+)s"/i);
  if (secMatch) {
    const parsedMs = Number(secMatch[1]) * 1000;
    if (parsedMs > 0) {
      retryMs = Math.min(30 * 60 * 1000, Math.max(60 * 1000, parsedMs));
    }
  }
  return { isQuota, isDaily, retryMs };
}

function isTransientRateOrNetworkError(err: unknown): boolean {
  const status = (err as { status?: number })?.status;
  const msg = toErrorMessage(err).toLowerCase();
  if (msg.includes("timed out after") || detectQuota429(err).isQuota) {
    return false;
  }
  return (
    status === 502 ||
    status === 503 ||
    status === 504 ||
    msg.includes("network") ||
    msg.includes("fetch failed") ||
    msg.includes("econnreset") ||
    msg.includes("etimedout") ||
    msg.includes("eai_again") ||
    msg.includes("unavailable") ||
    msg.includes("overloaded")
  );
}

function isModelNotFoundError(err: unknown): boolean {
  const status = (err as { status?: number })?.status;
  const msg = toErrorMessage(err).toLowerCase();
  return (
    status === 404 ||
    msg.includes("not_found") ||
    msg.includes("404") ||
    msg.includes("no longer available") ||
    msg.includes("not supported for generatecontent")
  );
}

function isModelOverloadedOrTimedOut(err: unknown): boolean {
  const status = (err as { status?: number })?.status;
  const msg = toErrorMessage(err).toLowerCase();
  return (
    status === 503 ||
    msg.includes("503") ||
    msg.includes("unavailable") ||
    msg.includes("high demand") ||
    msg.includes("overloaded") ||
    msg.includes("timed out after")
  );
}

function markModelCooldown(model: string, err: unknown): boolean {
  if (isModelNotFoundError(err)) {
    modelCooldownMap.set(model, {
      until: Date.now() + 10 * 60 * 1000,
      reason: toErrorMessage(err),
    });
    return true;
  }
  const quota = detectQuota429(err);
  if (quota.isQuota) {
    modelCooldownMap.set(model, {
      until: Date.now() + quota.retryMs,
      reason: toErrorMessage(err),
    });
    return true;
  }
  if (isModelOverloadedOrTimedOut(err)) {
    modelCooldownMap.set(model, {
      until: Date.now() + 25 * 1000,
      reason: toErrorMessage(err),
    });
    return true;
  }
  return false;
}

function getModelCooldownReason(model: string): string | null {
  const entry = modelCooldownMap.get(model);
  if (!entry) return null;
  if (entry.until <= Date.now()) {
    modelCooldownMap.delete(model);
    return null;
  }
  return entry.reason;
}

function getCandidateModels(): string[] {
  const available: string[] = [];
  const cooledShort: Array<{ model: string; until: number }> = [];
  for (const m of MODEL_CANDIDATES) {
    const entry = modelCooldownMap.get(m);
    if (!entry || entry.until <= Date.now()) {
      if (entry) modelCooldownMap.delete(m);
      available.push(m);
    } else if (
      !isModelNotFoundError(entry.reason) &&
      !detectQuota429(entry.reason).isDaily
    ) {
      cooledShort.push({ model: m, until: entry.until });
    }
  }
  cooledShort.sort((a, b) => a.until - b.until);
  const result = [...available, ...cooledShort.map((c) => c.model)];
  if (result.length > 0) return result;
  return MODEL_CANDIDATES.filter((m) => {
    const reason = getModelCooldownReason(m);
    return !reason || !isModelNotFoundError(reason);
  });
}

export function getServerAiClient(): GoogleGenAI {
  const apiKey = resolveGeminiApiKey();
  if (!apiKey) {
    throw new Error("GEMINI_API_KEY is not configured on the server.");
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

export function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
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

export async function inFlightDedupe<T>(
  key: string,
  fn: () => Promise<T>
): Promise<T> {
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

export function extractJsonObjectSafe(
  rawText: string
): Record<string, unknown> | null {
  const trimmed = rawText.trim();
  if (!trimmed) return null;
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
      try {
        const parsed = JSON.parse(candidate.slice(firstBrace, lastBrace + 1));
        if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
          return parsed as Record<string, unknown>;
        }
      } catch {
        // Fall through to truncated array-property salvage
      }
    }
    if (firstBrace !== -1) {
      for (const arrayKey of ["days", "questions", "items", "data"]) {
        const keyPattern = new RegExp(`"${arrayKey}"\\s*:\\s*\\[`);
        const match = keyPattern.exec(candidate);
        if (!match) continue;
        const arrStart = match.index + match[0].length - 1;
        let searchFrom = candidate.length;
        for (let attempts = 0; attempts < 8; attempts++) {
          const lastObjEnd = candidate.lastIndexOf("}", searchFrom);
          if (lastObjEnd <= arrStart) break;
          const arrSlice = candidate.slice(arrStart, lastObjEnd + 1) + "]";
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

export function extractJsonArraySafe(rawText: string): unknown[] | null {
  const trimmed = rawText.trim();
  if (!trimmed) return null;
  const fencedMatch = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const candidate = fencedMatch ? fencedMatch[1].trim() : trimmed;

  try {
    const parsed = JSON.parse(candidate);
    if (Array.isArray(parsed)) return parsed;
    if (parsed && typeof parsed === "object") {
      const obj = parsed as Record<string, unknown>;
      for (const k of ["items", "questions", "days", "data"]) {
        if (Array.isArray(obj[k])) return obj[k] as unknown[];
      }
    }
  } catch {
    const firstBracket = candidate.indexOf("[");
    const lastBracket = candidate.lastIndexOf("]");
    if (firstBracket !== -1 && lastBracket > firstBracket) {
      try {
        const parsed = JSON.parse(
          candidate.slice(firstBracket, lastBracket + 1)
        );
        if (Array.isArray(parsed)) return parsed;
      } catch {
        // fall through to partial salvage
      }
    }
    if (firstBracket !== -1) {
      let searchFrom = candidate.length;
      for (let attempts = 0; attempts < 5; attempts++) {
        const lastObjEnd = candidate.lastIndexOf("}", searchFrom);
        if (lastObjEnd <= firstBracket) break;
        const salvaged = candidate.slice(firstBracket, lastObjEnd + 1) + "]";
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

export interface ReliableAIOptions<T> {
  dedupeKey?: string;
  systemInstruction?: string;
  prompt: string;
  markdownPrompt?: string;
  responseSchema?: unknown;
  expectJson?: boolean;
  timeoutMs?: number;
  maxOutputTokens?: number;
  parseJson: (rawText: string) => T | null;
  parseMarkdown?: (rawMarkdown: string) => T | null;
}

/**
 * Reliable `@google/genai` orchestrator:
 *  1. Strict JSON mode, with automatic 1.5s retry on transient 429/network error.
 *  2. Schema-relaxed JSON mode if strict schema validation fails.
 *  3. Lenient Markdown/Text fallback.
 */
export async function generateReliableAI<T>(
  options: ReliableAIOptions<T>
): Promise<{ data: T; modelUsed: string; mode: "json" | "markdown" }> {
  const exec = async (): Promise<{
    data: T;
    modelUsed: string;
    mode: "json" | "markdown";
  }> => {
    const ai = getServerAiClient();
    const totalTimeout = options.timeoutMs ?? 36000;
    const expectJson = options.expectJson !== false;
    const mdPrompt = options.markdownPrompt ?? options.prompt;

    let activeModel = getCandidateModels()[0];

    const callModelOnce = async (
      modelName: string,
      promptText: string,
      useJsonMode: boolean,
      includeSchema: boolean,
      stepTimeoutMs: number
    ): Promise<string> => {
      const config: Record<string, unknown> = {
        maxOutputTokens:
          typeof options.maxOutputTokens === "number"
            ? Math.min(options.maxOutputTokens, MAX_OUTPUT_TOKENS)
            : MAX_OUTPUT_TOKENS,
      };
      if (options.systemInstruction) {
        config.systemInstruction = options.systemInstruction;
      }
      if (useJsonMode) {
        config.responseMimeType = "application/json";
        if (includeSchema && options.responseSchema) {
          config.responseSchema = options.responseSchema;
        }
      }
      if (modelName.startsWith("gemini-4")) {
        config.thinkingConfig = { thinkingLevel: ThinkingLevel.LOW };
      }

      await acquireServerSlot();
      try {
        const resp = await withTimeout(
          ai.models.generateContent({
            model: modelName,
            contents: promptText,
            config,
          }),
          stepTimeoutMs,
          `${modelName} (${useJsonMode ? "JSON" : "Markdown"})`
        );
        return (resp.text ?? "").trim();
      } finally {
        releaseServerSlot();
      }
    };

    const callWithRetryAndModelFallback = async (
      promptText: string,
      useJsonMode: boolean,
      includeSchema: boolean,
      stepTimeoutMs: number
    ): Promise<{ text: string; modelUsed: string }> => {
      const candidates = getCandidateModels();
      let lastErr: unknown = null;

      for (const modelName of candidates) {
        activeModel = modelName;
        const isSlowOrUnstableFallback =
          modelName === "gemini-3.1-flash-lite" || modelName === "gemini-4-hydrogen";
        const perModelTimeout = isSlowOrUnstableFallback
          ? Math.min(stepTimeoutMs, 18000)
          : Math.max(25000, Math.min(stepTimeoutMs, 48000));
        try {
          const text = await callModelOnce(
            modelName,
            promptText,
            useJsonMode,
            includeSchema,
            perModelTimeout
          );
          return { text, modelUsed: modelName };
        } catch (err) {
          if (
            isModelNotFoundError(err) ||
            isModelOverloadedOrTimedOut(err) ||
            detectQuota429(err).isQuota
          ) {
            markModelCooldown(modelName, err);
            console.warn(
              `[generateReliableAI] Failing over from ${modelName} (${detectQuota429(err).isQuota ? "quota 429" : "unavailable/timeout"})`
            );
            lastErr = err;
            continue;
          }
          if (isTransientRateOrNetworkError(err)) {
            console.warn(
              `[generateReliableAI] Transient network error on ${modelName}, retrying after ${TRANSIENT_RETRY_DELAY_MS}ms:`,
              toErrorMessage(err)
            );
            await sleep(TRANSIENT_RETRY_DELAY_MS);
            try {
              const text = await callModelOnce(
                modelName,
                promptText,
                useJsonMode,
                includeSchema,
                perModelTimeout
              );
              return { text, modelUsed: modelName };
            } catch (retryErr) {
              const retryLower = toErrorMessage(retryErr).toLowerCase();
              if (
                isModelNotFoundError(retryErr) ||
                isModelOverloadedOrTimedOut(retryErr) ||
                detectQuota429(retryErr).isQuota ||
                isTransientRateOrNetworkError(retryErr) ||
                retryLower.includes("timed out after")
              ) {
                markModelCooldown(modelName, retryErr);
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
        : new Error(toErrorMessage(lastErr ?? "No Gemini Flash model available."));
    };

    const errors: string[] = [];

    // Step 1: Primary Flash JSON (with automatic 404 fallback & 1.5s transient retry)
    if (expectJson) {
      try {
        const { text, modelUsed } = await callWithRetryAndModelFallback(
          options.prompt,
          true,
          Boolean(options.responseSchema),
          totalTimeout
        );
        const parsed = options.parseJson(text);
        if (parsed !== null) {
          return { data: parsed, modelUsed, mode: "json" };
        }
        errors.push(`${modelUsed} JSON parse returned null (len=${text.length})`);
      } catch (err) {
        const msg = toErrorMessage(err);
        console.error(`[generateReliableAI ${activeModel} JSON]:`, msg);
        errors.push(`[${activeModel} JSON] ${msg}`);
        markModelCooldown(activeModel, err);
      }
    }

    // Step 2: Schema-relaxed JSON retry if responseSchema was strict
    if (expectJson && options.responseSchema) {
      await sleep(300);
      try {
        const { text, modelUsed } = await callWithRetryAndModelFallback(
          options.prompt,
          true,
          false,
          totalTimeout
        );
        const parsed = options.parseJson(text);
        if (parsed !== null) {
          return { data: parsed, modelUsed, mode: "json" };
        }
        errors.push(
          `${modelUsed} relaxed JSON parse returned null (len=${text.length})`
        );
      } catch (err) {
        const msg = toErrorMessage(err);
        console.error(`[generateReliableAI ${activeModel} Relaxed JSON]:`, msg);
        errors.push(`[${activeModel} Relaxed JSON] ${msg}`);
        markModelCooldown(activeModel, err);
      }
    }

    // Step 3: Lenient Markdown/Text fallback
    {
      await sleep(300);
      try {
        const { text, modelUsed } = await callWithRetryAndModelFallback(
          mdPrompt,
          false,
          false,
          Math.max(36000, totalTimeout)
        );
        const parsed =
          options.parseJson(text) ??
          (options.parseMarkdown ? options.parseMarkdown(text) : null);
        if (parsed !== null) {
          return { data: parsed, modelUsed, mode: "markdown" };
        }
        errors.push(
          `${modelUsed} Markdown parse returned null (len=${text.length})`
        );
      } catch (err) {
        const msg = toErrorMessage(err);
        console.error(`[generateReliableAI ${activeModel} Markdown]:`, msg);
        errors.push(`[${activeModel} Markdown] ${msg}`);
        markModelCooldown(activeModel, err);
      }
    }

    throw new Error(
      errors.join(" | ") || "Gemini generation failed across available Flash models."
    );
  };

  if (options.dedupeKey) {
    return inFlightDedupe(options.dedupeKey, exec);
  }
  return exec();
}

export interface GroundedSourceLink {
  title: string;
  uri: string;
}

export interface GroundedTextSupport {
  text: string;
  chunkIndices: number[];
}

export interface GroundedRssSource {
  title: string;
  url: string;
  sourceLabel: string;
  pubDateReadable: string;
  summary?: string;
  subjectHint?: string;
}

export interface GroundedDailyNewsOptions<T> {
  dedupeKey?: string;
  systemInstruction: string;
  prompt: string;
  markdownPrompt: string;
  timeoutMs?: number;
  maxOutputTokens?: number;
  parseJson: (rawText: string) => T | null;
  parseMarkdown?: (rawMarkdown: string) => T | null;
  buildRssGroundedPrompt?: () => Promise<{
    prompt: string;
    markdownPrompt: string;
    articles: GroundedRssSource[];
  } | null>;
  buildDirectRssFallback?: (articles: GroundedRssSource[]) => T | null;
}

function getSourceDomainRank(uri: string, title: string): number {
  const hay = `${uri} ${title}`.toLowerCase();
  if (
    hay.includes("pib.gov.in") ||
    hay.includes("rbi.org.in") ||
    hay.includes("thehindu.com") ||
    hay.includes("indianexpress.com") ||
    hay.includes("livemint.com")
  ) {
    return 0;
  }
  if (
    hay.includes("news.google.com") ||
    hay.includes("vertexaisearch.cloud.google.com")
  ) {
    return 2;
  }
  return 1;
}

export function extractGroundingMetadata(resp: unknown): {
  sources: GroundedSourceLink[];
  supports: GroundedTextSupport[];
} {
  const r = resp as {
    candidates?: Array<{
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
  };
  const meta = r?.candidates?.[0]?.groundingMetadata;
  const chunks = Array.isArray(meta?.groundingChunks) ? meta.groundingChunks : [];
  const rawIndexToUri = new Map<number, string>();
  const seen = new Map<string, GroundedSourceLink>();

  chunks.forEach((ch, rawIdx) => {
    const uri = typeof ch?.web?.uri === "string" ? ch.web.uri.trim() : "";
    if (!uri || !/^https?:\/\//i.test(uri)) return;
    rawIndexToUri.set(rawIdx, uri);
    if (seen.has(uri)) return;
    const title =
      typeof ch?.web?.title === "string" && ch.web.title.trim()
        ? ch.web.title.trim()
        : uri.replace(/^https?:\/\/(www\.)?/i, "").split("/")[0];
    seen.set(uri, { title, uri });
  });

  const sortedSources = Array.from(seen.values())
    .sort(
      (a, b) =>
        getSourceDomainRank(a.uri, a.title) - getSourceDomainRank(b.uri, b.title)
    )
    .slice(0, 16);

  const uriToSortedIndex = new Map<string, number>();
  sortedSources.forEach((src, idx) => {
    uriToSortedIndex.set(src.uri, idx);
  });

  const rawSupports = Array.isArray(meta?.groundingSupports)
    ? meta.groundingSupports
    : [];
  const supports: GroundedTextSupport[] = [];
  for (const sup of rawSupports) {
    const text = typeof sup?.segment?.text === "string" ? sup.segment.text : "";
    const mapped = Array.isArray(sup?.groundingChunkIndices)
      ? sup.groundingChunkIndices
          .map((idx) => {
            const uri = rawIndexToUri.get(idx);
            return uri ? uriToSortedIndex.get(uri) : undefined;
          })
          .filter((idx): idx is number => typeof idx === "number")
      : [];
    if (text && mapped.length > 0) {
      supports.push({ text, chunkIndices: mapped });
    }
  }

  return { sources: sortedSources, supports };
}

/**
 * Mandatory Web-Grounded Daily News generator using `@google/genai`
 * with `tools: [{ googleSearch: {} }]` + 1.5s automatic retry on transient errors,
 * plus verified Live RSS backstop.
 */
export async function generateGroundedDailyNews<T>(
  options: GroundedDailyNewsOptions<T>
): Promise<{
  data: T;
  sources: GroundedSourceLink[];
  supports: GroundedTextSupport[];
  rssArticles: GroundedRssSource[];
  modelUsed: string;
  grounded: boolean;
}> {
  const exec = async () => {
    const ai = getServerAiClient();
    const stepTimeout = options.timeoutMs ?? 30000;
    const errors: unknown[] = [];
    const outputBudget = Math.min(options.maxOutputTokens ?? 6144, MAX_OUTPUT_TOKENS);

    const runGroundedPrompt = async (promptText: string, timeoutMs: number) => {
      const fullPrompt = `${options.systemInstruction}\n\n${promptText}`;
      const callOnce = async (modelName: string) => {
        await acquireServerSlot();
        try {
          const config: Record<string, unknown> = {
            tools: [{ googleSearch: {} }],
            maxOutputTokens: outputBudget,
          };
          if (modelName.startsWith("gemini-4")) {
            config.thinkingConfig = { thinkingLevel: ThinkingLevel.LOW };
          }
          return await withTimeout(
            ai.models.generateContent({
              model: modelName,
              contents: fullPrompt,
              config,
            }),
            timeoutMs,
            `${modelName} (googleSearch)`
          );
        } finally {
          releaseServerSlot();
        }
      };

      const candidates = getCandidateModels();
      let lastErr: unknown = null;
      for (const modelName of candidates) {
        try {
          const resp = await callOnce(modelName);
          return { resp, modelUsed: modelName };
        } catch (err) {
          if (detectQuota429(err).isQuota) {
            // Google Search grounding quota is project-wide; cool down googleSearch so RSS backstop takes over cleanly
            googleSearchCooldownUntil = Date.now() + 10 * 60 * 1000;
            lastErr = err;
            break;
          }
          if (isModelNotFoundError(err) || isModelOverloadedOrTimedOut(err)) {
            markModelCooldown(modelName, err);
            lastErr = err;
            continue;
          }
          if (isTransientRateOrNetworkError(err)) {
            await sleep(TRANSIENT_RETRY_DELAY_MS);
            try {
              const resp = await callOnce(modelName);
              return { resp, modelUsed: modelName };
            } catch (retryErr) {
              if (detectQuota429(retryErr).isQuota) {
                googleSearchCooldownUntil = Date.now() + 10 * 60 * 1000;
                lastErr = retryErr;
                break;
              }
              const retryLower = toErrorMessage(retryErr).toLowerCase();
              if (
                isModelNotFoundError(retryErr) ||
                isModelOverloadedOrTimedOut(retryErr) ||
                isTransientRateOrNetworkError(retryErr) ||
                retryLower.includes("timed out after")
              ) {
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
        : new Error(toErrorMessage(lastErr ?? "No grounded Gemini Flash model available."));
    };

    const searchAttempts: Array<{ prompt: string; timeoutMs: number }> = [
      { prompt: options.prompt, timeoutMs: Math.max(26000, stepTimeout) },
      { prompt: options.markdownPrompt, timeoutMs: Math.max(26000, stepTimeout) },
    ];

    if (Date.now() >= googleSearchCooldownUntil) {
      for (const step of searchAttempts) {
        try {
          const { resp, modelUsed } = await runGroundedPrompt(step.prompt, step.timeoutMs);
          const text = (resp.text ?? "").trim();
          const parsed =
            options.parseJson(text) ??
            (options.parseMarkdown ? options.parseMarkdown(text) : null);
          if (parsed === null) {
            console.warn(
              `[generateGroundedDailyNews ${modelUsed} unparsed snippet]:`,
              text.slice(0, 300)
            );
            throw new Error(`${modelUsed} grounded response could not be parsed`);
          }
          const { sources, supports } = extractGroundingMetadata(resp);
          return {
            data: parsed,
            sources,
            supports,
            rssArticles: [] as GroundedRssSource[],
            modelUsed,
            grounded: true as const,
          };
        } catch (err) {
          errors.push(err);
          if (detectQuota429(err).isQuota) {
            console.info(
              "[generateGroundedDailyNews] Google Search grounding quota reached; switching to Live RSS grounding backstop."
            );
            break;
          }
          console.warn(
            `[generateGroundedDailyNews googleSearch step failed]:`,
            toErrorMessage(err)
          );
        }
      }
    }

    // Verified Live RSS Web Grounding Backstop
    if (options.buildRssGroundedPrompt) {
      let rssArticlesCache: GroundedRssSource[] = [];
      try {
        const rssContext = await options.buildRssGroundedPrompt();
        if (rssContext && rssContext.articles.length > 0) {
          rssArticlesCache = rssContext.articles;
          const rssSources: GroundedSourceLink[] = rssContext.articles
            .slice(0, 12)
            .map((a) => ({ title: `${a.sourceLabel} — ${a.title}`, uri: a.url }));
          try {
            const synth = await generateReliableAI<T>({
              systemInstruction: `${options.systemInstruction} Strictly synthesize ONLY the verified live RSS articles provided below. NEVER invent events or dates outside those articles.`,
              prompt: rssContext.prompt,
              markdownPrompt: rssContext.markdownPrompt,
              timeoutMs: 26000,
              parseJson: options.parseJson,
              parseMarkdown: options.parseMarkdown,
            });
            return {
              data: synth.data,
              sources: rssSources,
              supports: [],
              rssArticles: rssContext.articles,
              modelUsed: `${synth.modelUsed} (live-rss-grounded)`,
              grounded: true as const,
            };
          } catch (synthErr) {
            errors.push(synthErr);
            if (options.buildDirectRssFallback) {
              const directData = options.buildDirectRssFallback(rssArticlesCache);
              if (directData !== null) {
                return {
                  data: directData,
                  sources: rssSources,
                  supports: [],
                  rssArticles: rssArticlesCache,
                  modelUsed: "direct-live-rss-grounded",
                  grounded: true as const,
                };
              }
            }
          }
        }
      } catch (rssErr) {
        errors.push(rssErr);
        console.warn("[generateGroundedDailyNews live-RSS backstop failed]:", rssErr);
      }
    }

    const summary = errors
      .map((e, i) => `step${i + 1}: ${toErrorMessage(e)}`)
      .join(" | ");
    throw new Error(
      summary || "Google Search grounded Daily News failed after retries."
    );
  };

  if (options.dedupeKey) {
    return inFlightDedupe(options.dedupeKey, exec);
  }
  return exec();
}
