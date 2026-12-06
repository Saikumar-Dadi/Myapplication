import { GoogleGenAI, ThinkingLevel } from "@google/genai";

export const PRIMARY_MODEL = "gemini-4-hydrogen";
export const FALLBACK_LITE_MODEL = "gemini-3.1-flash-lite";
export const MAX_OUTPUT_TOKENS = 8192;

const inFlightMap = new Map<string, Promise<unknown>>();
const modelCooldownMap = new Map<string, { until: number; reason: string }>();

const MAX_SERVER_CONCURRENT = 3;
let serverActiveCount = 0;
const serverWaitQueue: Array<() => void> = [];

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

function detectQuota429(err: unknown): { isQuota: boolean; isDaily: boolean } {
  const status = (err as { status?: number })?.status;
  const msg = toErrorMessage(err);
  const isQuota =
    status === 429 ||
    msg.includes("429") ||
    msg.includes("RESOURCE_EXHAUSTED");
  const isDaily =
    msg.includes("PerDay") ||
    msg.includes("GenerateRequestsPerDay") ||
    msg.includes("per day limit");
  return { isQuota, isDaily };
}

function markModelCooldown(model: string, err: unknown): boolean {
  const { isQuota, isDaily } = detectQuota429(err);
  if (!isQuota) return false;
  const durationMs = isDaily ? 3 * 60 * 1000 : 15 * 1000;
  modelCooldownMap.set(model, {
    until: Date.now() + durationMs,
    reason: toErrorMessage(err),
  });
  return true;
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

function isModelInCooldown(model: string): boolean {
  return getModelCooldownReason(model) !== null;
}

export function getServerAiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || !apiKey.trim()) {
    throw new Error("GEMINI_API_KEY is not configured.");
  }
  return new GoogleGenAI({
    apiKey: apiKey.trim(),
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
 * 4-Step Reliable Fallback Chain:
 *  1. Primary Flash model (`gemini-4-hydrogen`, JSON mode when schema/expectJson)
 *  2. Lite model (`gemini-3.1-flash-lite`, JSON mode)
 *  3. Primary Flash model -> Lenient Markdown/Text fallback
 *  4. Lite model -> Lenient Markdown/Text fallback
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
    const totalTimeout = options.timeoutMs ?? 32000;
    const expectJson = options.expectJson !== false;
    const mdPrompt = options.markdownPrompt ?? options.prompt;

    const callModel = async (
      model: string,
      promptText: string,
      useJsonMode: boolean,
      stepTimeoutMs: number
    ): Promise<string> => {
      const config: Record<string, unknown> = {};
      if (typeof options.maxOutputTokens === "number") {
        config.maxOutputTokens =
          model === FALLBACK_LITE_MODEL
            ? Math.min(options.maxOutputTokens, MAX_OUTPUT_TOKENS)
            : options.maxOutputTokens;
      }
      if (options.systemInstruction) {
        config.systemInstruction = options.systemInstruction;
      }
      if (model === PRIMARY_MODEL) {
        config.thinkingConfig = { thinkingLevel: ThinkingLevel.LOW };
      }
      if (useJsonMode) {
        config.responseMimeType = "application/json";
        if (options.responseSchema) {
          config.responseSchema = options.responseSchema;
        }
      }

      await acquireServerSlot();
      try {
        const resp = await withTimeout(
          ai.models.generateContent({
            model,
            contents: promptText,
            config,
          }),
          stepTimeoutMs,
          `${model} (${useJsonMode ? "JSON" : "Markdown"})`
        );
        return (resp.text ?? "").trim();
      } finally {
        releaseServerSlot();
      }
    };

    const errors: string[] = [];
    const liteTimeoutMs = Math.max(42000, totalTimeout);
    const primaryCooldownReason = getModelCooldownReason(PRIMARY_MODEL);
    const liteCooldownReason = getModelCooldownReason(FALLBACK_LITE_MODEL);

    // Step 1: Primary Flash JSON
    if (expectJson && !primaryCooldownReason) {
      try {
        const text = await callModel(
          PRIMARY_MODEL,
          options.prompt,
          true,
          totalTimeout
        );
        const parsed = options.parseJson(text);
        if (parsed !== null) {
          return { data: parsed, modelUsed: PRIMARY_MODEL, mode: "json" };
        }
        errors.push(`${PRIMARY_MODEL} JSON parse returned null (len=${text.length})`);
      } catch (err) {
        errors.push(`[${PRIMARY_MODEL} JSON] ${toErrorMessage(err)}`);
        markModelCooldown(PRIMARY_MODEL, err);
      }
    }

    // Step 2: Lite JSON
    if (expectJson && !isModelInCooldown(FALLBACK_LITE_MODEL)) {
      if (errors.length > 0) await sleep(350);
      try {
        const text = await callModel(
          FALLBACK_LITE_MODEL,
          options.prompt,
          true,
          liteTimeoutMs
        );
        const parsed = options.parseJson(text);
        if (parsed !== null) {
          return {
            data: parsed,
            modelUsed: FALLBACK_LITE_MODEL,
            mode: "json",
          };
        }
        errors.push(`${FALLBACK_LITE_MODEL} JSON parse returned null (len=${text.length})`);
      } catch (err) {
        errors.push(`[${FALLBACK_LITE_MODEL} JSON] ${toErrorMessage(err)}`);
        markModelCooldown(FALLBACK_LITE_MODEL, err);
      }
    }

    // Step 3: Primary Flash Lenient (JSON or Markdown)
    if (!isModelInCooldown(PRIMARY_MODEL)) {
      await sleep(350);
      try {
        const text = await callModel(
          PRIMARY_MODEL,
          mdPrompt,
          false,
          Math.max(36000, totalTimeout)
        );
        const parsed =
          options.parseJson(text) ??
          (options.parseMarkdown ? options.parseMarkdown(text) : null);
        if (parsed !== null) {
          return { data: parsed, modelUsed: PRIMARY_MODEL, mode: "markdown" };
        }
        errors.push(`${PRIMARY_MODEL} Markdown parse returned null (len=${text.length})`);
      } catch (err) {
        errors.push(`[${PRIMARY_MODEL} Markdown] ${toErrorMessage(err)}`);
        markModelCooldown(PRIMARY_MODEL, err);
      }
    }

    // Step 4: Lite Lenient (JSON or Markdown)
    if (!isModelInCooldown(FALLBACK_LITE_MODEL)) {
      await sleep(350);
      try {
        const text = await callModel(
          FALLBACK_LITE_MODEL,
          mdPrompt,
          false,
          liteTimeoutMs
        );
        const parsed =
          options.parseJson(text) ??
          (options.parseMarkdown ? options.parseMarkdown(text) : null);
        if (parsed !== null) {
          return {
            data: parsed,
            modelUsed: FALLBACK_LITE_MODEL,
            mode: "markdown",
          };
        }
        errors.push(`${FALLBACK_LITE_MODEL} Markdown parse returned null (len=${text.length})`);
      } catch (err) {
        errors.push(`[${FALLBACK_LITE_MODEL} Markdown] ${toErrorMessage(err)}`);
        markModelCooldown(FALLBACK_LITE_MODEL, err);
      }
    }

    if (errors.length === 0) {
      const cooldownMsg =
        primaryCooldownReason ||
        liteCooldownReason ||
        "429 RESOURCE_EXHAUSTED: Gemini models are in temporary quota cooldown.";
      throw new Error(cooldownMsg);
    }

    throw new Error(errors.join(" | "));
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

function extractGroundingMetadata(resp: unknown): {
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
 * Mandatory Web-Grounded Daily News generator:
 *  - NEVER falls back to an ungrounded LLM prompt without live web search data.
 *  - Primary: Calls Gemini Flash (`gemini-4-hydrogen`) with `tools: [{ googleSearch: {} }]`
 *    and `maxOutputTokens: 4096`; if rate-limited, waits 2 seconds and retries WITH `tools: [{ googleSearch: {} }]`.
 *  - Grounded RSS Backstop (only if Gemini's built-in `googleSearch` quota hits 429 RESOURCE_EXHAUSTED):
 *    Fetches real, timestamped live RSS articles directly from PIB, The Hindu, Indian Express,
 *    DD News, and RBI, synthesizes strictly those verified articles, and preserves real clickable URLs.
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
    const stepTimeout = options.timeoutMs ?? 28000;
    const errors: unknown[] = [];

    const outputBudget = options.maxOutputTokens ?? 4096;

    // Retry Gemini Flash & Lite WITH mandatory googleSearch (respecting 429 cooldowns)
    const searchAttempts: Array<{ model: string; prompt: string; delayBeforeMs: number; timeoutMs: number }> = [
      { model: PRIMARY_MODEL, prompt: options.prompt, delayBeforeMs: 0, timeoutMs: Math.max(24000, stepTimeout) },
      { model: FALLBACK_LITE_MODEL, prompt: options.markdownPrompt, delayBeforeMs: 250, timeoutMs: Math.max(25000, stepTimeout) },
    ];

    for (const step of searchAttempts) {
      if (isModelInCooldown(step.model)) continue;
      if (step.delayBeforeMs > 0 && errors.length > 0) {
        await sleep(step.delayBeforeMs);
      }
      try {
        const fullPrompt = `${options.systemInstruction}\n\n${step.prompt}`;
        const cfg: Record<string, unknown> = {
          tools: [{ googleSearch: {} }],
          maxOutputTokens: outputBudget,
        };
        // CRITICAL: Never combine responseMimeType or responseSchema with googleSearch tool
        delete cfg.responseMimeType;
        delete cfg.responseSchema;
        await acquireServerSlot();
        const resp = await (async () => {
          try {
            return await withTimeout(
              ai.models.generateContent({
                model: step.model,
                contents: fullPrompt,
                config: cfg,
              }),
              step.timeoutMs,
              `${step.model} (googleSearch)`
            );
          } finally {
            releaseServerSlot();
          }
        })();
        const text = (resp.text ?? "").trim();
        const parsed =
          options.parseJson(text) ??
          (options.parseMarkdown ? options.parseMarkdown(text) : null);
        if (parsed === null) {
          console.warn(
            `[generateGroundedDailyNews ${step.model} unparsed snippet]:`,
            text.slice(0, 300)
          );
          throw new Error(`${step.model} grounded response could not be parsed`);
        }
        const { sources, supports } = extractGroundingMetadata(resp);
        return {
          data: parsed,
          sources,
          supports,
          rssArticles: [] as GroundedRssSource[],
          modelUsed: step.model,
          grounded: true as const,
        };
      } catch (err) {
        errors.push(err);
        markModelCooldown(step.model, err);
        console.warn(
          `[generateGroundedDailyNews ${step.model} googleSearch]:`,
          err instanceof Error ? err.message.slice(0, 180) : String(err).slice(0, 180)
        );
      }
    }

    // Verified Live RSS Web Grounding Backstop (only when built-in googleSearch quota hits 429/unavailable)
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
      .map((e, i) => `step${i + 1}: ${e instanceof Error ? e.message : String(e)}`)
      .join(" | ");
    throw new Error(summary || "Google Search grounded Daily News failed after retries.");
  };

  if (options.dedupeKey) {
    return inFlightDedupe(options.dedupeKey, exec);
  }
  return exec();
}
