import { GoogleGenAI, ThinkingLevel } from "@google/genai";

export const PRIMARY_MODEL = "gemini-4-hydrogen";
export const FALLBACK_LITE_MODEL = "gemini-3.1-flash-lite";
export const MAX_OUTPUT_TOKENS = 8192;

const inFlightMap = new Map<string, Promise<unknown>>();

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
        return null;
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
  parseJson: (rawText: string) => T | null;
  parseMarkdown?: (rawMarkdown: string) => T | null;
}

/**
 * 4-Step Silent Fallback Chain (NO blocking googleSearch tool, maxOutputTokens: 8192):
 *  1. Primary Flash model (`gemini-4-hydrogen`, JSON mode when schema/expectJson)
 *  2. Immediate 0.3s fallback -> Lite model (`gemini-3.1-flash-lite`, JSON mode)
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
    const totalTimeout = options.timeoutMs ?? 28000;
    const expectJson = options.expectJson !== false;
    const mdPrompt = options.markdownPrompt ?? options.prompt;

    const callModel = async (
      model: string,
      promptText: string,
      useJsonMode: boolean,
      stepTimeoutMs: number
    ): Promise<string> => {
      const config: Record<string, unknown> = {
        maxOutputTokens: MAX_OUTPUT_TOKENS,
      };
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
    };

    const errors: unknown[] = [];

    // Step 1: Primary Flash JSON
    if (expectJson) {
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
        errors.push(new Error("Step 1 JSON parse returned null"));
      } catch (err) {
        errors.push(err);
        console.warn("[geminiService Step 1 failed]:", err);
      }

      // Step 2: Immediate 0.3s fallback -> Lite JSON
      await sleep(300);
      try {
        const text = await callModel(
          FALLBACK_LITE_MODEL,
          options.prompt,
          true,
          Math.min(15000, totalTimeout)
        );
        const parsed = options.parseJson(text);
        if (parsed !== null) {
          return {
            data: parsed,
            modelUsed: FALLBACK_LITE_MODEL,
            mode: "json",
          };
        }
        errors.push(new Error("Step 2 JSON parse returned null"));
      } catch (err) {
        errors.push(err);
        console.warn("[geminiService Step 2 failed]:", err);
      }
    }

    // Step 3: Primary Flash Lenient (accepts either valid JSON or formatted Markdown)
    await sleep(250);
    try {
      const text = await callModel(
        PRIMARY_MODEL,
        mdPrompt,
        false,
        Math.min(24000, totalTimeout)
      );
      const parsed =
        options.parseJson(text) ??
        (options.parseMarkdown ? options.parseMarkdown(text) : null);
      if (parsed !== null) {
        return { data: parsed, modelUsed: PRIMARY_MODEL, mode: "markdown" };
      }
      errors.push(new Error("Step 3 parse returned null"));
    } catch (err) {
      errors.push(err);
      console.warn("[geminiService Step 3 failed]:", err);
    }

    // Step 4: Lite Lenient (accepts either valid JSON or formatted Markdown)
    await sleep(200);
    try {
      const text = await callModel(
        FALLBACK_LITE_MODEL,
        mdPrompt,
        false,
        Math.min(15000, totalTimeout)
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
      errors.push(new Error("Step 4 parse returned null"));
    } catch (err) {
      errors.push(err);
      console.warn("[geminiService Step 4 failed]:", err);
    }

    const lastErr = errors[errors.length - 1];
    throw lastErr instanceof Error
      ? lastErr
      : new Error("All 4 Gemini fallback tiers exhausted.");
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
}

export interface GroundedDailyNewsOptions<T> {
  dedupeKey?: string;
  systemInstruction: string;
  prompt: string;
  markdownPrompt: string;
  timeoutMs?: number;
  parseJson: (rawText: string) => T | null;
  parseMarkdown?: (rawMarkdown: string) => T | null;
  buildRssGroundedPrompt?: () => Promise<{
    prompt: string;
    markdownPrompt: string;
    articles: GroundedRssSource[];
  } | null>;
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
  const rawIndexToSourceIndex = new Map<number, number>();
  const seen = new Map<string, number>();
  const sources: GroundedSourceLink[] = [];

  chunks.forEach((ch, rawIdx) => {
    const uri = typeof ch?.web?.uri === "string" ? ch.web.uri.trim() : "";
    if (!uri || !/^https?:\/\//i.test(uri)) return;
    if (seen.has(uri)) {
      rawIndexToSourceIndex.set(rawIdx, seen.get(uri)!);
      return;
    }
    const title =
      typeof ch?.web?.title === "string" && ch.web.title.trim()
        ? ch.web.title.trim()
        : uri.replace(/^https?:\/\/(www\.)?/i, "").split("/")[0];
    const outIdx = sources.length;
    sources.push({ title, uri });
    seen.set(uri, outIdx);
    rawIndexToSourceIndex.set(rawIdx, outIdx);
  });

  const rawSupports = Array.isArray(meta?.groundingSupports)
    ? meta.groundingSupports
    : [];
  const supports: GroundedTextSupport[] = [];
  for (const sup of rawSupports) {
    const text = typeof sup?.segment?.text === "string" ? sup.segment.text : "";
    const mapped = Array.isArray(sup?.groundingChunkIndices)
      ? sup.groundingChunkIndices
          .map((idx) => rawIndexToSourceIndex.get(idx))
          .filter((idx): idx is number => typeof idx === "number")
      : [];
    if (text && mapped.length > 0) {
      supports.push({ text, chunkIndices: mapped });
    }
  }

  return { sources: sources.slice(0, 12), supports };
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

    const attemptSearch = async (model: string, promptBody: string) => {
      const fullPrompt = `${options.systemInstruction}\n\n${promptBody}`;
      const resp = await withTimeout(
        ai.models.generateContent({
          model,
          contents: fullPrompt,
          config: {
            tools: [{ googleSearch: {} }],
            maxOutputTokens: 4096,
          },
        }),
        stepTimeout,
        `${model} (googleSearch)`
      );
      const text = (resp.text ?? "").trim();
      const parsed =
        options.parseJson(text) ??
        (options.parseMarkdown ? options.parseMarkdown(text) : null);
      if (parsed === null) {
        throw new Error(`${model} grounded response could not be parsed`);
      }
      const { sources, supports } = extractGroundingMetadata(resp);
      return {
        data: parsed,
        sources,
        supports,
        rssArticles: [] as GroundedRssSource[],
        modelUsed: model,
        grounded: true as const,
      };
    };

    // Retry Gemini Flash WITH mandatory googleSearch (wait 2s on rate-limit before retry)
    const searchAttempts: Array<{ model: string; prompt: string; delayBeforeMs: number }> = [
      { model: PRIMARY_MODEL, prompt: options.prompt, delayBeforeMs: 0 },
      { model: PRIMARY_MODEL, prompt: options.markdownPrompt, delayBeforeMs: 2000 },
    ];

    for (const step of searchAttempts) {
      if (step.delayBeforeMs > 0) {
        await sleep(step.delayBeforeMs);
      }
      try {
        return await attemptSearch(step.model, step.prompt);
      } catch (err) {
        errors.push(err);
        console.warn(`[generateGroundedDailyNews ${step.model} googleSearch]:`, err);
      }
    }

    // Verified Live RSS Web Grounding Backstop (only when built-in googleSearch quota hits 429/unavailable)
    if (options.buildRssGroundedPrompt) {
      try {
        const rssContext = await options.buildRssGroundedPrompt();
        if (rssContext && rssContext.articles.length > 0) {
          const synth = await generateReliableAI<T>({
            systemInstruction: `${options.systemInstruction} Strictly synthesize ONLY the verified live RSS articles provided below. NEVER invent events or dates outside those articles.`,
            prompt: rssContext.prompt,
            markdownPrompt: rssContext.markdownPrompt,
            timeoutMs: 26000,
            parseJson: options.parseJson,
            parseMarkdown: options.parseMarkdown,
          });
          const rssSources: GroundedSourceLink[] = rssContext.articles
            .slice(0, 10)
            .map((a) => ({ title: `${a.sourceLabel} — ${a.title}`, uri: a.url }));
          return {
            data: synth.data,
            sources: rssSources,
            supports: [],
            rssArticles: rssContext.articles,
            modelUsed: `${synth.modelUsed} (live-rss-grounded)`,
            grounded: true as const,
          };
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
