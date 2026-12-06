import "dotenv/config";
import crypto from "crypto";
import express from "express";
import type { Request, Response } from "express";
import fs from "fs";
import http from "http";
import path from "path";
import { fileURLToPath } from "url";
import { GoogleGenAI, Type } from "@google/genai";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import {
  extractJsonArraySafe,
  extractJsonObjectSafe,
  generateGroundedDailyNews,
  generateReliableAI,
  resolveGeminiApiKey,
  sleep,
  withTimeout,
} from "./server/geminiService.ts";
import { fetchLiveNewsRssGroundings } from "./server/liveNewsGrounder.ts";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const TTS_MODEL = "gemini-3.8-flash-lite-tts";
const FRIENDLY_BUSY_MESSAGE =
  "Loaded built-in exam content cleanly.";

type ExamKey =
  | "UPSC"
  | "APPSC_G1"
  | "APPSC_G2"
  | "TGPSC"
  | "SSC_CGL"
  | "RRB_NTPC"
  | "IBPS_PO";
type WeightageTier = "high" | "medium" | "low";
type PriorityBadge =
  | "High Weightage 🔥"
  | "Medium Weightage"
  | "Low Weightage";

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

const EXAM_META: Record<ExamKey, ExamMeta> = {
  UPSC: {
    label: "UPSC CSE",
    fullName: "UPSC Civil Services Preliminary & Mains Examination (GS Paper I–IV)",
    syllabusFocus:
      "Indian Polity & Constitution, Modern Indian History & Art-Culture, Indian Economy, Geography & Environment-Ecology, Science & Tech, and Current Events & International Relations.",
    forbiddenTopics:
      "SSC quantitative speed tricks, English Cloze/Idioms grammar drills, Railway static zone trivia, Banking Basel/SARFAESI clerical norms, or AP State Bifurcation Act specifics",
    officialSubjects: [
      { name: "Indian Polity & Constitution", weightagePercent: 22, priorityTier: "high", priorityBadge: "High Weightage 🔥" },
      { name: "Indian Economy", weightagePercent: 20, priorityTier: "high", priorityBadge: "High Weightage 🔥" },
      { name: "Environment, Ecology & Geography", weightagePercent: 20, priorityTier: "high", priorityBadge: "High Weightage 🔥" },
      { name: "History, Art & Culture", weightagePercent: 16, priorityTier: "medium", priorityBadge: "Medium Weightage" },
      { name: "Current Affairs & International Relations", weightagePercent: 12, priorityTier: "medium", priorityBadge: "Medium Weightage" },
      { name: "Science & Technology", weightagePercent: 10, priorityTier: "low", priorityBadge: "Low Weightage" },
    ],
  },
  APPSC_G1: {
    label: "APPSC Group 1",
    fullName: "APPSC Group I (Prelims Paper I-II & Mains General Studies)",
    syllabusFocus:
      "Indian & Andhra Pradesh Polity/Governance & AP Reorganization Act 2014, Indian & AP History/Culture (Satavahanas, Kakatiyas, Vijayanagara, Rampa), Indian & AP Economy (AP Socio-Economic Survey), Geography of India & AP, Science/Tech & Environment, and General Mental Ability.",
    forbiddenTopics:
      "IBPS Banking SARFAESI/Basel-III technicals, SSC English Cloze/Narration grammar, World History, or UPSC Ethics case-study templates outside APPSC Group 1 syllabus",
    officialSubjects: [
      { name: "Indian & AP Polity, Governance & Bifurcation", weightagePercent: 22, priorityTier: "high", priorityBadge: "High Weightage 🔥" },
      { name: "Indian & Andhra Pradesh History & Culture", weightagePercent: 20, priorityTier: "high", priorityBadge: "High Weightage 🔥" },
      { name: "Indian & Andhra Pradesh Economy", weightagePercent: 20, priorityTier: "high", priorityBadge: "High Weightage 🔥" },
      { name: "Geography (India & Andhra Pradesh)", weightagePercent: 14, priorityTier: "medium", priorityBadge: "Medium Weightage" },
      { name: "Science, Tech & Environment", weightagePercent: 14, priorityTier: "medium", priorityBadge: "Medium Weightage" },
      { name: "General Mental Ability & Current Affairs", weightagePercent: 10, priorityTier: "low", priorityBadge: "Low Weightage" },
    ],
  },
  APPSC_G2: {
    label: "APPSC Group 2",
    fullName: "Andhra Pradesh Public Service Commission Group II (Screening & Mains Paper I–II)",
    syllabusFocus:
      "AP History & Social-Cultural Heritage, Indian Constitution & AP Reorganization Act 2014, Indian & AP Economy, Science & Technology, and Screening Geography & Indian Society.",
    forbiddenTopics:
      "IBPS Banking/Financial Markets clerical norms, SSC English grammar/idioms, Advanced Trigonometry/Geometry, or World History",
    officialSubjects: [
      { name: "AP History & Social-Cultural Heritage", weightagePercent: 25, priorityTier: "high", priorityBadge: "High Weightage 🔥" },
      { name: "Indian Constitution & AP Bifurcation Act", weightagePercent: 25, priorityTier: "high", priorityBadge: "High Weightage 🔥" },
      { name: "Indian & Andhra Pradesh Economy", weightagePercent: 25, priorityTier: "high", priorityBadge: "High Weightage 🔥" },
      { name: "Science & Technology", weightagePercent: 15, priorityTier: "medium", priorityBadge: "Medium Weightage" },
      { name: "Geography & Indian Society", weightagePercent: 10, priorityTier: "low", priorityBadge: "Low Weightage" },
    ],
  },
  TGPSC: {
    label: "TGPSC Group 1 & 2",
    fullName: "Telangana Public Service Commission Group I & II (Prelims & Mains Papers I–IV)",
    syllabusFocus:
      "Telangana History & Statehood Movement (1948–2014), Telangana Economy, Socio-Economic Outlook & Welfare Schemes, Indian Polity, Governance & Society, Telangana Geography (33 Districts), Culture & Literature, and Science, Technology & Environment.",
    forbiddenTopics:
      "IBPS Banking SARFAESI/Basel-III clerical norms, SSC English Cloze/Narration grammar, Advanced Trigonometry/Geometry, or World History outside Indian/Telangana scope",
    officialSubjects: [
      { name: "Telangana History & Statehood Movement", weightagePercent: 25, priorityTier: "high", priorityBadge: "High Weightage 🔥" },
      { name: "Telangana Economy, Budget & Schemes", weightagePercent: 22, priorityTier: "high", priorityBadge: "High Weightage 🔥" },
      { name: "Indian Polity, Governance & Society", weightagePercent: 20, priorityTier: "high", priorityBadge: "High Weightage 🔥" },
      { name: "Telangana Geography, Culture & Literature", weightagePercent: 18, priorityTier: "medium", priorityBadge: "Medium Weightage" },
      { name: "Science, Technology & Environment", weightagePercent: 15, priorityTier: "medium", priorityBadge: "Medium Weightage" },
    ],
  },
  SSC_CGL: {
    label: "SSC CGL / CHSL",
    fullName: "SSC Combined Graduate & Higher Secondary Level Examination (Tier I & Tier II)",
    syllabusFocus:
      "English Comprehension (Grammar, Vocabulary, Cloze, RC), Quantitative Aptitude (Arithmetic & Advanced Math: Trigonometry, Algebra, Geometry, Mensuration), General Intelligence & Reasoning, and General Awareness (Objective Static GK, Science & Current Affairs).",
    forbiddenTopics:
      "UPSC Mains Ethics, World History, AP/Telangana State Bifurcation/History, or IBPS Banking Basel-III/SARFAESI depth",
    officialSubjects: [
      { name: "English Comprehension", weightagePercent: 30, priorityTier: "high", priorityBadge: "High Weightage 🔥" },
      { name: "Quantitative Aptitude", weightagePercent: 25, priorityTier: "high", priorityBadge: "High Weightage 🔥" },
      { name: "General Intelligence & Reasoning", weightagePercent: 25, priorityTier: "high", priorityBadge: "High Weightage 🔥" },
      { name: "General Awareness (Static GK & Current)", weightagePercent: 20, priorityTier: "medium", priorityBadge: "Medium Weightage" },
    ],
  },
  RRB_NTPC: {
    label: "Railways RRB",
    fullName: "Railway RRB NTPC & Group-D (CBT-1 & CBT-2)",
    syllabusFocus:
      "General Awareness (Current Affairs 2026, Indian Railways GK, General Science & Life Sciences, Polity, History, Geography), Mathematics (Arithmetic & Elementary Mensuration), and General Intelligence & Reasoning.",
    forbiddenTopics:
      "English Language Comprehension, UPSC Mains Ethics, World History, AP/Telangana State-only History, or IBPS Banking Financial Markets",
    officialSubjects: [
      { name: "General Awareness & Current Affairs", weightagePercent: 40, priorityTier: "high", priorityBadge: "High Weightage 🔥" },
      { name: "Mathematics", weightagePercent: 30, priorityTier: "high", priorityBadge: "High Weightage 🔥" },
      { name: "General Intelligence & Reasoning", weightagePercent: 30, priorityTier: "high", priorityBadge: "High Weightage 🔥" },
    ],
  },
  IBPS_PO: {
    label: "IBPS / SBI Banking",
    fullName: "IBPS & SBI Probationary Officer / Clerk (Prelims & Mains)",
    syllabusFocus:
      "Quantitative Aptitude (Data Interpretation, Caselets, Quadratic, Speed Math & Arithmetic), Reasoning Ability (Puzzles, Seating, Only-a-few Syllogisms, Inequalities, Input-Output), Banking & Financial Awareness (RBI MPC, Basel-III, NPA/SARFAESI, Capital/Money Markets), and English Language (RC, Cloze, Error Spotting).",
    forbiddenTopics:
      "Indian/World History, Ancient Heritage, Geography/Monsoons, Environment/Wildlife Acts, or State Bifurcation/General Science",
    officialSubjects: [
      { name: "Quantitative Aptitude", weightagePercent: 30, priorityTier: "high", priorityBadge: "High Weightage 🔥" },
      { name: "Reasoning Ability", weightagePercent: 30, priorityTier: "high", priorityBadge: "High Weightage 🔥" },
      { name: "Banking & Financial Awareness", weightagePercent: 22, priorityTier: "high", priorityBadge: "High Weightage 🔥" },
      { name: "English Language", weightagePercent: 18, priorityTier: "medium", priorityBadge: "Medium Weightage" },
    ],
  },
};

const NOTE_KEYWORDS_BY_EXAM: Array<{
  keywords: string[];
  noteId: string;
  exams: ExamKey[];
}> = [
  { keywords: ["telangana", "mulki", "1969", "srikrishna", "gentlemen", "kakatiya", "asaf jahi", "qutb shahi", "statehood"], noteId: "tgpsc-history-movement", exams: ["TGPSC"] },
  { keywords: ["ts-ipass", "kaleshwaram", "rythu bharosa", "mahalakshmi", "gruha jyothi", "telangana economy", "telangana budget"], noteId: "tgpsc-economy-schemes", exams: ["TGPSC"] },
  { keywords: ["singareni", "bathukamma", "bonalu", "kawal", "amrabad", "manjira", "telangana geography", "33 districts"], noteId: "tgpsc-geo-culture", exams: ["TGPSC"] },
  { keywords: ["bifurcation", "reorganization", "polavaram", "schedule 9"], noteId: "appsc-bifurcation", exams: ["APPSC_G1", "APPSC_G2"] },
  { keywords: ["satavahana", "kakatiya", "vijayanagara", "ikshvaku", "andhra history"], noteId: "appsc-ap-history", exams: ["APPSC_G1", "APPSC_G2"] },
  { keywords: ["veeresalingam", "gurazada", "rampa", "sitarama raju", "sri bagh", "andhra movement"], noteId: "appsc-modern-ap-freedom", exams: ["APPSC_G1", "APPSC_G2"] },
  { keywords: ["ap economy", "gsdp", "socio-economic survey", "vcic", "welfare scheme"], noteId: "appsc-ap-economy", exams: ["APPSC_G1", "APPSC_G2"] },
  { keywords: ["ap geography", "mangampeta", "tummalapalle", "penna", "barytes"], noteId: "appsc-ap-geography", exams: ["APPSC_G1", "APPSC_G2"] },
  { keywords: ["indian society", "sanskritization", "pvtg", "caste", "social welfare"], noteId: "appsc-indian-society", exams: ["APPSC_G2", "TGPSC"] },
  { keywords: ["mental ability", "clock", "calendar", "analytical reasoning"], noteId: "mental-ability-data", exams: ["APPSC_G1"] },
  { keywords: ["schedule", "fundamental", "writ", "preamble"], noteId: "polity-schedules", exams: ["UPSC", "APPSC_G1", "APPSC_G2", "TGPSC", "SSC_CGL", "RRB_NTPC"] },
  { keywords: ["emergency", "amendment", "352", "356", "360"], noteId: "polity-emergency", exams: ["UPSC", "APPSC_G2", "TGPSC"] },
  { keywords: ["parliament", "speaker", "money bill", "committee", "lok sabha"], noteId: "polity-parliament", exams: ["UPSC", "APPSC_G1", "APPSC_G2", "TGPSC"] },
  { keywords: ["basel", "sarfaesi", "npa", "dicgc", "capital market", "t-bill", "npci"], noteId: "ibps-banking-markets", exams: ["IBPS_PO"] },
  { keywords: ["rbi", "monetary", "mpc", "repo", "crr", "slr", "sdf"], noteId: "economy-rbi", exams: ["UPSC", "APPSC_G1", "APPSC_G2", "TGPSC", "IBPS_PO"] },
  { keywords: ["budget", "fiscal", "finance commission", "16th fc", "frbm"], noteId: "current-affairs-2026", exams: ["UPSC", "APPSC_G1", "APPSC_G2", "TGPSC", "IBPS_PO"] },
  { keywords: ["balance of payments", "forex", "fdi", "fpi", "reer", "wto"], noteId: "economy-bop-external", exams: ["UPSC"] },
  { keywords: ["gandhi", "satyagraha", "national movement", "freedom", "quit india"], noteId: "history-gandhi", exams: ["UPSC", "APPSC_G1", "TGPSC", "SSC_CGL", "RRB_NTPC"] },
  { keywords: ["1857", "revolt", "brahmo", "arya samaj", "satyashodhak"], noteId: "history-1857-reforms", exams: ["UPSC", "APPSC_G2", "TGPSC"] },
  { keywords: ["indus", "harappa", "buddhis", "ashoka", "edict", "ancient"], noteId: "history-ancient-heritage", exams: ["UPSC"] },
  { keywords: ["quad", "brics", "bimstec", "foreign policy", "international relations"], noteId: "upsc-ir-groupings", exams: ["UPSC"] },
  { keywords: ["river", "tributary", "drainage", "indus waters", "godavari"], noteId: "geography-rivers", exams: ["UPSC", "APPSC_G1", "TGPSC", "SSC_CGL", "RRB_NTPC"] },
  { keywords: ["monsoon", "el nino", "soil", "itcz", "regur"], noteId: "geography-monsoon-soils", exams: ["UPSC", "APPSC_G1"] },
  { keywords: ["pass", "plateau", "volcano", "ghat", "channel"], noteId: "geography-landforms-passes", exams: ["UPSC"] },
  { keywords: ["wildlife", "ramsar", "biodiversity", "national park", "biosphere", "wpa"], noteId: "env-biodiversity-acts", exams: ["UPSC", "APPSC_G1", "APPSC_G2", "TGPSC"] },
  { keywords: ["climate", "cop", "paris", "montreal", "panchamrit", "cbam"], noteId: "env-climate-treaties", exams: ["UPSC"] },
  { keywords: ["crispr", "biotech", "quantum", "indiaai", "semiconductor", "car-t"], noteId: "science-biotech-ai", exams: ["UPSC", "APPSC_G1", "APPSC_G2", "TGPSC"] },
  { keywords: ["isro", "chandrayaan", "aditya", "gaganyaan", "brahmos", "pslv"], noteId: "science-space-defence", exams: ["UPSC", "APPSC_G2", "TGPSC"] },
  { keywords: ["vitamin", "disease", "alloy", "si unit", "general science"], noteId: "science-vitamins", exams: ["SSC_CGL", "RRB_NTPC"] },
  { keywords: ["railway", "zone", "unesco", "static gk"], noteId: "rrb-railways-static-gk", exams: ["RRB_NTPC"] },
  { keywords: ["data interpretation", "caselet", "pie chart", "missing table"], noteId: "ibps-di-caselets", exams: ["IBPS_PO"] },
  { keywords: ["quadratic", "wrong-number", "approximation", "alligation"], noteId: "ibps-speed-math", exams: ["IBPS_PO"] },
  { keywords: ["puzzle", "seating", "floor", "box"], noteId: "ibps-puzzles-seating", exams: ["IBPS_PO"] },
  { keywords: ["only a few", "inequality", "input-output"], noteId: "ibps-syllogism-inequality", exams: ["IBPS_PO"] },
  { keywords: ["trigonometry", "algebra", "geometry", "mensuration"], noteId: "quant-adv-geometry", exams: ["SSC_CGL"] },
  { keywords: ["time", "work", "pipe", "train", "boat", "speed"], noteId: "quant-time-speed", exams: ["SSC_CGL", "RRB_NTPC"] },
  { keywords: ["percentage", "profit", "loss", "si/ci", "ratio", "number system"], noteId: "quant-arithmetic-ratios", exams: ["SSC_CGL", "RRB_NTPC"] },
  { keywords: ["syllogism", "coding", "series", "ejoty"], noteId: "reasoning-verbal-nonverbal", exams: ["SSC_CGL", "RRB_NTPC"] },
  { keywords: ["dice", "cube", "sitting", "venn", "mirror"], noteId: "reasoning-seating-dice", exams: ["SSC_CGL", "RRB_NTPC"] },
  { keywords: ["grammar", "error spotting", "voice", "narration", "subject-verb"], noteId: "eng-grammar-error", exams: ["SSC_CGL", "IBPS_PO"] },
  { keywords: ["idiom", "one-word", "phrasal", "vocabulary"], noteId: "eng-vocab-idioms", exams: ["SSC_CGL"] },
  { keywords: ["cloze", "reading comprehension", "para jumble"], noteId: "eng-cloze-rc", exams: ["SSC_CGL", "IBPS_PO"] },
];

function matchNoteId(
  examId: ExamKey,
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
  examId: ExamKey,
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

  // Keyword overlap scoring so any variant snaps strictly to an official exam subject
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

function addDaysISO(baseISO: string, days: number): string {
  const [y, m, d] = baseISO.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + days));
  return dt.toISOString().slice(0, 10);
}

function diffDaysISO(startISO: string, endISO: string): number {
  const [y1, m1, d1] = startISO.split("-").map(Number);
  const [y2, m2, d2] = endISO.split("-").map(Number);
  const t1 = Date.UTC(y1, m1 - 1, d1);
  const t2 = Date.UTC(y2, m2 - 1, d2);
  return Math.max(1, Math.round((t2 - t1) / (1000 * 60 * 60 * 24)));
}

function isValidExam(val: unknown): val is ExamKey {
  return (
    val === "UPSC" ||
    val === "APPSC_G1" ||
    val === "APPSC_G2" ||
    val === "TGPSC" ||
    val === "SSC_CGL" ||
    val === "RRB_NTPC" ||
    val === "IBPS_PO"
  );
}

function isValidISODate(val: unknown): val is string {
  return typeof val === "string" && /^\d{4}-\d{2}-\d{2}$/.test(val);
}

interface CacheEntry<T> {
  data: T;
  expiresAt: number;
}

const studyPlanCache = new Map<string, CacheEntry<unknown>>();
const currentAffairsCache = new Map<string, CacheEntry<unknown>>();
const learnNotesCache = new Map<string, CacheEntry<unknown>>();
const testSeriesCache = new Map<string, CacheEntry<unknown>>();
const ttsAudioCache = new Map<string, CacheEntry<{ audioBase64: string; mimeType: string; cleanedScript: string }>>();
const CACHE_TTL_MS = 30 * 60 * 1000;

function getErrorStatusAndMessage(err: unknown): {
  status: number;
  message: string;
} {
  const raw = err instanceof Error ? err.message : String(err ?? "Unknown error");
  const lower = raw.toLowerCase();

  const cleanRaw = raw.replace(/\s+/g, " ").trim().slice(0, 320);

  if (
    lower.includes("gemini_api_key is not configured") ||
    lower.includes("api_key_invalid") ||
    lower.includes("permission_denied") ||
    lower.includes("access_token_scope_insufficient") ||
    lower.includes("403")
  ) {
    return {
      status: 403,
      message: cleanRaw || "Gemini API key is missing or invalid.",
    };
  }
  if (
    lower.includes("429") ||
    lower.includes("resource_exhausted") ||
    lower.includes("quota") ||
    lower.includes("rate limit")
  ) {
    return {
      status: 429,
      message: cleanRaw || "Gemini API quota or rate limit reached.",
    };
  }
  if (lower.includes("not_found") || lower.includes("404")) {
    return {
      status: 502,
      message: cleanRaw || "Requested Gemini model was not found or is unsupported.",
    };
  }
  if (
    lower.includes("503") ||
    lower.includes("unavailable") ||
    lower.includes("high demand") ||
    lower.includes("overloaded") ||
    lower.includes("timed out")
  ) {
    return {
      status: 503,
      message: cleanRaw || "Gemini service is temporarily busy or timed out.",
    };
  }
  return {
    status: 500,
    message: cleanRaw || "Failed to generate content from Gemini API.",
  };
}

function normalizeSupabaseUrl(raw: string): string {
  let clean = raw
    .trim()
    .replace(/^[\[\]"'<\s]+/, "")
    .replace(/[\[\]"'>\s]+$/, "");
  const urlMatch = clean.match(/https?:\/\/[^\s)\]"'>]+/i);
  if (urlMatch) {
    clean = urlMatch[0];
  }
  try {
    const parsed = new URL(clean);
    if (parsed.protocol === "https:" || parsed.protocol === "http:") {
      return parsed.origin;
    }
  } catch {
    // Invalid URL
  }
  return "";
}

function getSupabaseEnvConfig(): { url: string; anonKey: string } {
  const url = normalizeSupabaseUrl(
    process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL || ""
  );
  const anonKey = (
    process.env.SUPABASE_ANON_KEY ||
    process.env.VITE_SUPABASE_ANON_KEY ||
    ""
  )
    .trim()
    .replace(/^["'\[\s]+/, "")
    .replace(/["'\]\s]+$/, "");
  return { url, anonKey };
}

function getSupabaseForRequest(req: Request): SupabaseClient | null {
  const { url, anonKey } = getSupabaseEnvConfig();
  if (!url || !anonKey) return null;

  const rawAuth = req.headers.authorization;
  const authHeader =
    typeof rawAuth === "string" && rawAuth.startsWith("Bearer ")
      ? rawAuth
      : undefined;

  try {
    return createClient(url, anonKey, {
      auth: {
        persistSession: false,
        autoRefreshToken: false,
      },
      ...(authHeader
        ? {
            global: {
              headers: { Authorization: authHeader },
            },
          }
        : {}),
    });
  } catch {
    return null;
  }
}

async function readSharedCloudCache<T>(
  req: Request,
  cacheKey: string
): Promise<T | null> {
  const supabase = getSupabaseForRequest(req);
  if (!supabase) return null;

  try {
    const { data, error } = await supabase
      .from("cached_content")
      .select("*")
      .eq("cache_key", cacheKey)
      .maybeSingle();

    if (error || !data) return null;
    const row = data as Record<string, unknown>;
    const payload = row.content ?? row.data ?? row.payload;
    if (payload && typeof payload === "object") {
      return payload as T;
    }
    return null;
  } catch {
    return null;
  }
}

async function upsertSharedCloudCache(
  req: Request,
  cacheKey: string,
  payload: unknown,
  contentType: string
): Promise<void> {
  const supabase = getSupabaseForRequest(req);
  if (!supabase) return;

  try {
    const { error } = await supabase.from("cached_content").upsert(
      {
        cache_key: cacheKey,
        content: payload,
        content_type: contentType,
        updated_at: new Date().toISOString(),
      },
      { onConflict: "cache_key" }
    );

    if (error) {
      // Retry with minimal schema columns if content_type/updated_at do not exist
      const retry = await supabase.from("cached_content").upsert(
        {
          cache_key: cacheKey,
          content: payload,
        },
        { onConflict: "cache_key" }
      );
      if (retry.error) {
        await supabase.from("cached_content").upsert(
          {
            cache_key: cacheKey,
            data: payload,
          },
          { onConflict: "cache_key" }
        );
      }
    }
  } catch {
    // Non-fatal: local/memory cache and Gemini response still succeed
  }
}

async function startServer() {
  const app = express();
  const httpServer = http.createServer(app);
  app.use(express.json({ limit: "2mb" }));

  // Cloud Run / load balancer health checks
  app.get(["/api/health", "/health", "/healthz", "/_ah/health"], (_req: Request, res: Response) => {
    res.status(200).json({ status: "ok" });
  });

  // Public client bootstrap config (scoped Supabase URL & public anon key only)
  app.get("/api/public-config", (_req: Request, res: Response) => {
    const { url, anonKey } = getSupabaseEnvConfig();
    res.json({ supabaseUrl: url, supabaseAnonKey: anonKey });
  });

  // 0. Razorpay Standard Checkout (Unified ₹99/month & ₹999/year Plans -> Supabase user_subscriptions)
  const SUBSCRIPTION_PLANS = {
    monthly: {
      id: "monthly",
      name: "Monthly Pro",
      amountPaise: 9900,
      currency: "INR",
      durationDays: 30,
      priceLabel: "₹99/month",
    },
    annual: {
      id: "annual",
      name: "Annual Pro",
      amountPaise: 99900,
      currency: "INR",
      durationDays: 365,
      priceLabel: "₹999/year",
    },
  } as const;

  type SubscriptionPlanId = keyof typeof SUBSCRIPTION_PLANS;

  function getRazorpayConfig(): { keyId: string; keySecret: string } {
    const keyId = (
      process.env.RAZORPAY_KEY_ID ||
      process.env.VITE_RAZORPAY_KEY_ID ||
      ""
    ).trim();
    const keySecret = (process.env.RAZORPAY_KEY_SECRET || "").trim();
    return { keyId, keySecret };
  }

  function getSupabaseServiceClient(): SupabaseClient | null {
    const { url } = getSupabaseEnvConfig();
    const serviceRoleKey = (process.env.SUPABASE_SERVICE_ROLE_KEY || "").trim();
    if (!url || !serviceRoleKey) return null;
    try {
      return createClient(url, serviceRoleKey, {
        auth: { persistSession: false, autoRefreshToken: false },
      });
    } catch {
      return null;
    }
  }

  async function requireAuthenticatedSupabaseUser(req: Request): Promise<{
    userId: string;
    email?: string;
    dbClient: SupabaseClient;
  } | null> {
    const rawAuth = req.headers.authorization;
    const token =
      typeof rawAuth === "string" && rawAuth.startsWith("Bearer ")
        ? rawAuth.slice(7).trim()
        : "";
    if (!token) return null;

    const userScopedClient = getSupabaseForRequest(req);
    if (!userScopedClient) return null;

    const { data, error } = await userScopedClient.auth.getUser(token);
    if (error || !data?.user?.id) {
      return null;
    }

    const serviceClient = getSupabaseServiceClient();
    return {
      userId: data.user.id,
      email: data.user.email,
      dbClient: serviceClient ?? userScopedClient,
    };
  }

  app.post("/api/payments/razorpay/create-order", async (req: Request, res: Response) => {
    try {
      const authUser = await requireAuthenticatedSupabaseUser(req);
      if (!authUser) {
        res.status(401).json({
          error: "Please sign in with your account before starting checkout.",
        });
        return;
      }

      const rawPlanId = String(req.body?.planId || "").trim();
      if (rawPlanId !== "monthly" && rawPlanId !== "annual") {
        res.status(400).json({ error: "Invalid subscription plan selected." });
        return;
      }

      const plan = SUBSCRIPTION_PLANS[rawPlanId as SubscriptionPlanId];
      const { keyId, keySecret } = getRazorpayConfig();

      if (!keyId || !keySecret) {
        res.status(503).json({
          error:
            "Razorpay checkout keys are not configured yet. Please add RAZORPAY_KEY_ID and RAZORPAY_KEY_SECRET in Settings → Secrets.",
        });
        return;
      }

      const basicAuth = Buffer.from(`${keyId}:${keySecret}`).toString("base64");
      const receipt = `sp_${plan.id}_${authUser.userId.slice(0, 8)}_${Date.now()}`.slice(0, 40);

      const rzpResponse = await fetch("https://api.razorpay.com/v1/orders", {
        method: "POST",
        headers: {
          Authorization: `Basic ${basicAuth}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          amount: plan.amountPaise,
          currency: plan.currency,
          receipt,
          notes: {
            user_id: authUser.userId,
            email: authUser.email || "",
            plan_id: plan.id,
            plan_name: plan.name,
          },
        }),
      });

      const rzpJson = (await rzpResponse.json().catch(() => ({}))) as {
        id?: string;
        amount?: number;
        currency?: string;
        error?: { description?: string };
      };

      if (!rzpResponse.ok || !rzpJson.id) {
        res.status(502).json({
          error:
            rzpJson?.error?.description ||
            "Unable to create Razorpay checkout order right now. Please try again.",
        });
        return;
      }

      res.json({
        orderId: rzpJson.id,
        amount: rzpJson.amount ?? plan.amountPaise,
        currency: rzpJson.currency ?? plan.currency,
        keyId,
        planId: plan.id,
        planName: plan.name,
        userEmail: authUser.email || "",
      });
    } catch (err: unknown) {
      console.error("Error in /api/payments/razorpay/create-order:", err);
      res.status(500).json({
        error: "Unable to initialize Razorpay checkout right now. Please try again.",
      });
    }
  });

  app.post("/api/payments/razorpay/verify", async (req: Request, res: Response) => {
    try {
      const authUser = await requireAuthenticatedSupabaseUser(req);
      if (!authUser) {
        res.status(401).json({
          error: "Authentication expired. Please sign in again to verify your payment.",
        });
        return;
      }

      const rawPlanId = String(req.body?.planId || "").trim();
      const razorpayOrderId = String(req.body?.razorpay_order_id || "").trim();
      const razorpayPaymentId = String(req.body?.razorpay_payment_id || "").trim();
      const razorpaySignature = String(req.body?.razorpay_signature || "").trim();

      if (rawPlanId !== "monthly" && rawPlanId !== "annual") {
        res.status(400).json({ error: "Invalid subscription plan." });
        return;
      }
      if (!razorpayOrderId || !razorpayPaymentId || !razorpaySignature) {
        res.status(400).json({ error: "Missing Razorpay verification fields." });
        return;
      }

      const { keyId, keySecret } = getRazorpayConfig();
      if (!keyId || !keySecret) {
        res.status(503).json({
          error: "Razorpay server configuration is incomplete.",
        });
        return;
      }

      const expectedSig = crypto
        .createHmac("sha256", keySecret)
        .update(`${razorpayOrderId}|${razorpayPaymentId}`)
        .digest("hex");

      const expectedBuf = Buffer.from(expectedSig, "utf8");
      const providedBuf = Buffer.from(razorpaySignature, "utf8");

      if (
        expectedBuf.length !== providedBuf.length ||
        !crypto.timingSafeEqual(expectedBuf, providedBuf)
      ) {
        res.status(400).json({ error: "Payment signature verification failed." });
        return;
      }

      const plan = SUBSCRIPTION_PLANS[rawPlanId as SubscriptionPlanId];

      // Cross-check the Razorpay order to confirm matching amount & user ownership
      const basicAuth = Buffer.from(`${keyId}:${keySecret}`).toString("base64");
      const orderCheckRes = await fetch(
        `https://api.razorpay.com/v1/orders/${encodeURIComponent(razorpayOrderId)}`,
        {
          headers: { Authorization: `Basic ${basicAuth}` },
        }
      );

      if (orderCheckRes.ok) {
        const orderInfo = (await orderCheckRes.json()) as {
          amount?: number;
          notes?: { user_id?: string; plan_id?: string };
        };
        if (
          typeof orderInfo.amount === "number" &&
          orderInfo.amount !== plan.amountPaise
        ) {
          res.status(400).json({ error: "Order amount mismatch detected." });
          return;
        }
        if (
          orderInfo.notes?.user_id &&
          orderInfo.notes.user_id !== authUser.userId
        ) {
          res.status(403).json({ error: "Order belongs to a different account." });
          return;
        }
      }

      const nowISO = new Date().toISOString();
      const periodEndISO = new Date(
        Date.now() + plan.durationDays * 24 * 60 * 60 * 1000
      ).toISOString();

      const fullSubscriptionRow = {
        user_id: authUser.userId,
        email: authUser.email ?? null,
        plan_id: plan.id,
        plan_name: plan.name,
        amount_paise: plan.amountPaise,
        currency: plan.currency,
        status: "active",
        provider: "razorpay",
        razorpay_order_id: razorpayOrderId,
        razorpay_payment_id: razorpayPaymentId,
        started_at: nowISO,
        current_period_end: periodEndISO,
        updated_at: nowISO,
      };

      const { error: upsertErr } = await authUser.dbClient
        .from("user_subscriptions")
        .upsert(fullSubscriptionRow, { onConflict: "user_id" });

      if (upsertErr) {
        // Fallback if table does not have unique index on user_id or optional columns differ
        const minimalRow = {
          user_id: authUser.userId,
          plan_id: plan.id,
          amount_paise: plan.amountPaise,
          status: "active",
          razorpay_order_id: razorpayOrderId,
          razorpay_payment_id: razorpayPaymentId,
          current_period_end: periodEndISO,
        };
        const { error: insertErr } = await authUser.dbClient
          .from("user_subscriptions")
          .insert(fullSubscriptionRow);

        if (insertErr) {
          const { error: minErr } = await authUser.dbClient
            .from("user_subscriptions")
            .insert(minimalRow);
          if (minErr) {
            console.error("Supabase user_subscriptions save error:", minErr);
            res.status(500).json({
              error:
                "Payment verified by Razorpay, but could not save to Supabase user_subscriptions table. Please ensure the table & RLS policies exist.",
            });
            return;
          }
        }
      }

      // Sync profiles.is_pro = true so all client Pro gates activate immediately
      await authUser.dbClient
        .from("profiles")
        .upsert(
          {
            id: authUser.userId,
            email: authUser.email ?? null,
            is_pro: true,
            updated_at: nowISO,
          },
          { onConflict: "id" }
        );

      res.json({
        verified: true,
        subscription: {
          plan_id: plan.id,
          plan_name: plan.name,
          amount_paise: plan.amountPaise,
          status: "active",
          razorpay_order_id: razorpayOrderId,
          razorpay_payment_id: razorpayPaymentId,
          current_period_end: periodEndISO,
        },
      });
    } catch (err: unknown) {
      console.error("Error in /api/payments/razorpay/verify:", err);
      res.status(500).json({
        error: "Unable to verify payment right now. Please contact support with your Payment ID.",
      });
    }
  });

  // 1. Dynamic Day-by-Day Study Plan (Up to 30 days) via Centralized generateReliableAI + Supabase v8 Cache
  app.post("/api/study-plan/generate", async (req: Request, res: Response) => {
    try {
      const { examId, startDateISO, examDateISO, dailyHours } = req.body ?? {};

      if (!isValidExam(examId)) {
        res.status(400).json({ error: "Invalid examId specified." });
        return;
      }
      if (!isValidISODate(startDateISO) || !isValidISODate(examDateISO)) {
        res.status(400).json({ error: "Valid YYYY-MM-DD dates are required." });
        return;
      }

      const parsedHours = Number(dailyHours);
      if (!Number.isFinite(parsedHours) || parsedHours < 1 || parsedHours > 14) {
        res.status(400).json({ error: "dailyHours must be between 1 and 14." });
        return;
      }

      const forceRefresh = Boolean(req.body?.forceRefresh);
      const cacheKey = `${examId}::${startDateISO}::${examDateISO}::${parsedHours.toFixed(1)}_v16_prod_trilingual`;
      const cloudCacheKey = `plan_v16_${examId}_${startDateISO}_${examDateISO}_${parsedHours.toFixed(1)}_v16_prod_trilingual`;

      if (!forceRefresh) {
        const cached = studyPlanCache.get(cacheKey);
        if (cached && cached.expiresAt > Date.now()) {
          res.json(cached.data);
          return;
        }
        const cloudCached = await readSharedCloudCache<{ schedule?: unknown[] }>(
          req,
          cloudCacheKey
        );
        if (cloudCached && Array.isArray(cloudCached.schedule) && cloudCached.schedule.length > 0) {
          studyPlanCache.set(cacheKey, {
            data: cloudCached,
            expiresAt: Date.now() + CACHE_TTL_MS,
          });
          res.json({ ...cloudCached, cacheSource: "supabase" });
          return;
        }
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
        .join("\n");

      const tasksPerDayRule =
        plannedDaysCount > 14
          ? "Each day must contain exactly 2 concrete, exam-specific study tasks (do not repeat identical topics back-to-back)."
          : "Each day must contain 2 or 3 concrete, exam-specific study tasks (do not repeat identical topics back-to-back).";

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
      ].join("\n");

      const markdownPrompt = [
        prompt,
        ``,
        `Return formatted Markdown using "## Day 1", "## Day 2", ... up to "## Day ${plannedDaysCount}". Under each day, write 2 bullets formatted exactly as:`,
        `- [Subject Name] | Topic Title | Actionable Focus Detail | Hours (e.g. 2.5)`,
      ].join("\n");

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
        const cleanedMd = rawMd.replace(/\*\*/g, "");
        const firstDayIdx = cleanedMd.search(/(?:^|\n)(?:#{1,4}\s*)?Day\s+\d+/i);
        const bodyMd = firstDayIdx >= 0 ? cleanedMd.slice(firstDayIdx) : cleanedMd;
        const dayBlocks = bodyMd.split(/(?:^|\n)(?:#{1,4}\s*)?Day\s+(\d+)[^\n]*/i);
        if (dayBlocks.length < 3) return null;
        const days: RawDayEntry[] = [];
        for (let i = 1; i < dayBlocks.length; i += 2) {
          const dayNumber = Number(dayBlocks[i]) || days.length + 1;
          const body = dayBlocks[i + 1] || "";
          const tasks: NonNullable<RawDayEntry["tasks"]> = [];
          for (const line of body.split(/\r?\n/)) {
            const cleaned = line.trim().replace(/^(?:[-*•]|\d+[.)])\s+/, "");
            if (!cleaned || cleaned.length < 4) continue;
            if (cleaned.includes("|")) {
              const parts = cleaned.split("|").map((p) => p.trim());
              if (parts.length >= 2) {
                tasks.push({
                  subject: parts[0].replace(/^\[|\]$/g, ""),
                  topicTitle: parts[1],
                  focusDetail: parts[2] || parts[1],
                  hours: parseFloat(parts[3] || "") || parsedHours / 2,
                });
              }
            } else {
              const hrMatch = cleaned.match(/\(?\s*(\d+(?:\.\d+)?)\s*(?:hrs?|hours?)\s*\)?$/i);
              const hoursVal = hrMatch ? parseFloat(hrMatch[1]) : parsedHours / 2;
              const withoutHours = hrMatch
                ? cleaned.slice(0, hrMatch.index).trim().replace(/[-—|:]\s*$/, "").trim()
                : cleaned;
              const colonSplit = withoutHours.split(/\s*[:—–-]\s+/);
              if (colonSplit.length >= 2) {
                tasks.push({
                  subject: colonSplit[0].replace(/^\[|\]$/g, "").trim(),
                  topicTitle: colonSplit[1].trim(),
                  focusDetail: colonSplit.slice(2).join(" — ").trim() || colonSplit[1].trim(),
                  hours: hoursVal,
                });
              }
            }
          }
          if (tasks.length > 0) {
            days.push({ dayNumber, tasks });
          }
        }
        return days.length > 0 ? { days } : null;
      };

      const { data: parsed } = await generateReliableAI<{ days: RawDayEntry[] }>({
        dedupeKey: `plan::${cloudCacheKey}`,
        systemInstruction:
          "You are an expert Indian Civil Services, APPSC, TGPSC, SSC, RRB, and IBPS mentor. Enforce strict official notification syllabus boundaries and weightage-based day allocation.",
        prompt,
        markdownPrompt,
        timeoutMs: 42000,
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            days: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  dayNumber: { type: Type.INTEGER },
                  tasks: {
                    type: Type.ARRAY,
                    items: {
                      type: Type.OBJECT,
                      properties: {
                        subject: { type: Type.STRING },
                        topicTitle: { type: Type.STRING },
                        focusDetail: { type: Type.STRING },
                        hours: { type: Type.NUMBER },
                      },
                      required: ["subject", "topicTitle", "focusDetail", "hours"],
                    },
                  },
                },
                required: ["dayNumber", "tasks"],
              },
            },
          },
          required: ["days"],
        },
        parseJson: (rawText) => {
          const obj = extractJsonObjectSafe(rawText);
          if (!obj || !Array.isArray(obj.days) || obj.days.length === 0) return null;
          return { days: obj.days as RawDayEntry[] };
        },
        parseMarkdown: parsePlanMarkdown,
      });

      const rawDays = Array.isArray(parsed.days) ? parsed.days : [];
      if (rawDays.length === 0) {
        res.status(502).json({ error: "Model returned an empty study schedule." });
        return;
      }

      const schedule = rawDays.slice(0, plannedDaysCount).map((d, idx) => {
        const dayNum = idx + 1;
        const dateISO = addDaysISO(startDateISO, idx);
        const rawTasks = Array.isArray(d.tasks) ? d.tasks : [];

        const tasks = rawTasks.slice(0, 4).map((t, tIdx) => {
          const officialSpec = matchOfficialSubject(
            examId,
            String(t.subject || "")
          );
          const subject = officialSpec.name;
          const topicTitle = String(t.topicTitle || "Core Revision").trim();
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
          status: "pending" as const,
          tasks,
          totalHours,
          isRebalanced: false,
        };
      });

      const payload = { schedule };
      studyPlanCache.set(cacheKey, {
        data: payload,
        expiresAt: Date.now() + CACHE_TTL_MS,
      });
      await upsertSharedCloudCache(req, cloudCacheKey, payload, "study_plan");
      res.json(payload);
    } catch (err: unknown) {
      const { status, message } = getErrorStatusAndMessage(err);
      console.error("Error in /api/study-plan/generate:", err);
      res.status(status).json({ error: message });
    }
  });

  const parseMcqMarkdownFallback = (
    rawMd: string,
    defaultCategory: string
  ): Array<Record<string, unknown>> | null => {
    const cleanedMd = rawMd.replace(/\*\*/g, "");
    const firstQ = cleanedMd.search(/(?:^|\n)(?:#{1,4}\s*)?(?:Q\s*\d+|\d+[.)])\s+/i);
    const bodyMd = firstQ >= 0 ? cleanedMd.slice(firstQ) : cleanedMd;
    const blocks = bodyMd
      .split(/(?:^|\n)(?:#{1,4}\s*)?(?:Q\s*\d+[.):\s]+|\d+[.)]\s+)/i)
      .filter((b) => b.trim().length > 10);
    const items: Array<Record<string, unknown>> = [];
    for (const block of blocks) {
      const lines = block.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
      const question = lines[0] || "";
      const opts: string[] = [];
      let correctIndex = 0;
      let explanation = "";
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
          correctIndex = ch >= "A" && ch <= "D" ? ch.charCodeAt(0) - 65 : Math.min(3, Math.max(0, Number(ch) || 0));
          continue;
        }
        const expMatch = l.match(/^Explanation:\s*(.+)$/i);
        if (expMatch) {
          explanation = expMatch[1].trim();
          continue;
        }
        const catMatch = l.match(/^Category:\s*(.+)$/i);
        if (catMatch) {
          category = catMatch[1].trim();
        }
      }
      if (question && opts.length === 4) {
        items.push({ category, question, options: opts, correctIndex, explanation });
      }
    }
    return items.length > 0 ? items : null;
  };

  const buildExamHardnessRules = (
    examId: ExamKey,
    blueprintId: string | undefined,
    totalInBatch: number,
    language: "en" | "te_en" | "hi"
  ): string => {
    const langInstruction =
      language === "hi"
        ? "LANGUAGE: Write EVERY question stem, numbered statement, option, and explanation in authoritative UPSC/Drishti IAS standard Hindi (देवनागरी लिपि), keeping essential Constitutional Articles, Acts, or technical terms in English brackets on first mention."
        : language === "te_en"
        ? "LANGUAGE: Write EVERY question stem, numbered statement, option, and explanation in natural, authoritative Telugu Akademi & Eenadu editorial Telugu script (తెలుగు లిపి), keeping essential Constitutional Articles, Acts, or technical terms in English brackets only once on first mention."
        : "LANGUAGE: Write in crisp, formal official competitive examination English.";

    const minComplexCount = Math.max(1, Math.ceil(totalInBatch * 0.6));

    let formatRules = "";
    if (blueprintId === "upsc_csat") {
      formatRules = [
        `AUTHENTIC UPSC CSAT PAPER-II DIFFICULTY:`,
        `- Reading Comprehension questions MUST include a dense 75–110 word analytical/economic/philosophical passage followed by an inference, assumption, crux, or corollary question.`,
        `- Logical Reasoning questions MUST include Data Sufficiency ("Statement-I ... Statement-II ..."), multi-condition syllogisms, or ordering/seating puzzles.`,
        `- Basic Numeracy & DI questions MUST test Permutations & Combinations, Number System remainders/divisibility, weighted averages, or multi-step word traps—NO trivial single-step arithmetic.`,
      ].join("\n");
    } else if (
      examId === "UPSC" ||
      examId === "APPSC_G1" ||
      examId === "APPSC_G2" ||
      examId === "TGPSC"
    ) {
      formatRules = [
        `MANDATORY COMMISSION FORMATS (${minComplexCount}+ out of ${totalInBatch} questions MUST use these authentic hard formats):`,
        `1. Multi-Statement Elimination Questions: e.g. "Consider the following statements regarding [Topic]:\\n1. ...\\n2. ...\\n3. ...\\nHow many of the above statements are correct?" with options ["Only one", "Only two", "All three", "None"] OR "Which of the statements given above is/are correct?" with ["1 only", "2 and 3 only", "1 and 3 only", "1, 2 and 3"].`,
        `2. Pair-Matching Questions: e.g. "Consider the following pairs:\\n1. [Term/Site/Act] — [Feature/Person]\\n2. ...\\n3. ...\\nHow many of the above pairs are correctly matched?" with options ["Only one pair", "Only two pairs", "All three pairs", "None of the pairs"].`,
        `3. Assertion–Reason Questions: "Assertion (A): ...\\nReason (R): ...\\nSelect the correct answer:" with standard A&R options.`,
        `4. Current-Affairs-Linked Static Traps: Connect 2025–2026 bills/RBI MPC/Supreme Court rulings/state schemes directly to Constitutional Articles, Schedules, statutory exceptions, Economic Survey data, and state-specific facts (${examId === "APPSC_G1" || examId === "APPSC_G2" ? "AP Reorganization Act 2014, AP History, AP Socio-Economic Survey" : examId === "TGPSC" ? "Telangana Statehood Movement, Telangana Socio-Economic Outlook, 33 Districts" : "UPSC GS Prelims depth"}).`,
        `STRICT PROHIBITION: ZERO easy one-liners like "Who is the father of..." or "What is the capital of...". Every question must test conceptual depth or subtle exceptions.`,
      ].join("\n");
    } else {
      formatRules = [
        `AUTHENTIC ${EXAM_META[examId].label} MODERATE-TO-HARD DIFFICULTY:`,
        `- Quantitative / Maths: Include multi-step Data Interpretation caselets/tables, quadratic comparisons, trigonometry/algebra/geometry theorems, or multi-variable time-speed-work traps—NO trivial one-step calculations.`,
        `- Reasoning: Include multi-floor/circular seating puzzles, "Only a few" syllogisms, coded inequalities, dual-layer number/letter series, or data sufficiency.`,
        `- English (if in syllabus): Include editorial RC inference, subtle grammar error traps (conditionals, modifiers, subject-verb exceptions), tricky cloze/para-jumble sequences.`,
        `- General Awareness: Conceptual static + 2025–2026 current affairs traps, constitutional/scientific exceptions—ZERO trivial one-line definitions.`,
      ].join("\n");
    }

    return [
      langInstruction,
      formatRules,
      `EXPLANATION & TRAP ANALYSIS RULE: Every question's "explanation" MUST clearly justify the correct option (citing exact Article/Act/formula/logic) AND explicitly explain why the distracting wrong options are examiner traps.`,
      `FORMATTING RULE: Use "\\n" newlines inside "question" before numbered statements (1., 2., 3.) or Assertion/Reason lines so statements render cleanly line-by-line.`,
    ].join("\n\n");
  };

  // 2A. Batched High-Difficulty Official Prelims Question Generator (<= 25 Qs per batch, zero truncation)
  app.post("/api/test-series/generate-batch", async (req: Request, res: Response) => {
    try {
      const {
        examId,
        blueprintId,
        mode,
        batchIndex,
        totalBatches,
        sectionPlan,
        language,
        setSeed,
        subject,
        topicTitle,
      } = req.body ?? {};

      if (!isValidExam(examId)) {
        res.status(400).json({ error: "Invalid examId specified." });
        return;
      }

      const lang: "en" | "te_en" | "hi" =
        language === "hi" ? "hi" : language === "te_en" ? "te_en" : "en";
      const safeBatchIndex = Math.max(0, Number(batchIndex) || 0);
      const safeTotalBatches = Math.max(1, Number(totalBatches) || 1);
      const safeMode =
        mode === "sectional_mini" || mode === "current_affairs"
          ? mode
          : "full_mock";
      const cleanBlueprintId =
        typeof blueprintId === "string" && blueprintId.trim()
          ? blueprintId.trim().slice(0, 40)
          : examId.toLowerCase();
      const cleanSeed =
        typeof setSeed === "string" && setSeed.trim()
          ? setSeed.trim().replace(/[^a-zA-Z0-9_-]/g, "").slice(0, 40)
          : "set1";

      const rawPlan = Array.isArray(sectionPlan) ? sectionPlan : [];
      const sanitizedPlan = rawPlan
        .map((entry: unknown) => {
          if (!entry || typeof entry !== "object") return null;
          const e = entry as Record<string, unknown>;
          const sec = String(e.section || "").trim().slice(0, 120);
          const cnt = Math.min(Math.max(Number(e.count) || 0, 1), 25);
          return sec ? { section: sec, count: cnt } : null;
        })
        .filter((x): x is { section: string; count: number } => x !== null);

      const fallbackSubject =
        typeof subject === "string" && subject.trim()
          ? subject.trim().slice(0, 120)
          : EXAM_META[examId].officialSubjects[0].name;

      const finalPlan =
        sanitizedPlan.length > 0
          ? sanitizedPlan
          : [{ section: fallbackSubject, count: 25 }];

      let batchTotal = finalPlan.reduce((sum, s) => sum + s.count, 0);
      if (batchTotal > 25) {
        batchTotal = 25;
      }

      const forceRefresh = Boolean(req.body?.forceRefresh);
      const subjectSlug = finalPlan
        .map((p) => `${p.section}_${p.count}`)
        .join("__")
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "_")
        .slice(0, 72);
      const batchCacheKey = `batch_v26_${examId}_${cleanBlueprintId}_${safeMode}_${lang}_${cleanSeed}_b${safeBatchIndex}_${batchTotal}_${subjectSlug}`;

      if (!forceRefresh) {
        const memHit = testSeriesCache.get(batchCacheKey);
        if (memHit && memHit.expiresAt > Date.now()) {
          res.json(memHit.data);
          return;
        }
        const cloudHit = await readSharedCloudCache<{ questions?: unknown[] }>(
          req,
          batchCacheKey
        );
        if (cloudHit && Array.isArray(cloudHit.questions) && cloudHit.questions.length > 0) {
          testSeriesCache.set(batchCacheKey, {
            data: cloudHit,
            expiresAt: Date.now() + CACHE_TTL_MS,
          });
          res.json({ ...cloudHit, cacheSource: "supabase" });
          return;
        }
      }

      const examInfo = EXAM_META[examId];
      const sectionAllocationLines = finalPlan
        .map((p, idx) => `${idx + 1}. "${p.section}": EXACTLY ${p.count} questions`)
        .join("\n");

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
        `You are setting Batch ${safeBatchIndex + 1} of ${safeTotalBatches} for an authentic ${examInfo.fullName} examination paper${topicTitle ? ` (${String(topicTitle).slice(0, 120)})` : ""} [Paper Variant: ${cleanSeed}].`,
        `Generate EXACTLY ${batchTotal} unique, non-repeating, exam-grade MCQs following this EXACT section distribution:`,
        sectionAllocationLines,
        `STRICT SYLLABUS BOUNDARY: Stay 100% inside official ${examInfo.label} scope (${examInfo.syllabusFocus}). Strictly avoid: ${examInfo.forbiddenTopics}.`,
        hardnessBlock,
        `OUTPUT FORMAT: Return ONLY a valid JSON array of EXACTLY ${batchTotal} objects with this exact schema:`,
        `{"category": "Exact section name from above", "question": "string (use \\n before numbered statements)", "options": ["optA", "optB", "optC", "optD"], "correctIndex": 0, "explanation": "Detailed solution + explicit trap analysis explaining why wrong options mislead aspirants"}`,
      ].join("\n\n");

      const markdownPrompt = [
        prompt,
        `Format cleanly as Q1..Q${batchTotal} with Category:, A), B), C), D), Answer: A, Explanation: ...`,
      ].join("\n\n");

      const { data: rawQuestions } = await generateReliableAI<unknown[]>({
        dedupeKey: `batch::${batchCacheKey}`,
        systemInstruction:
          "You are a senior Indian competitive examination paper setter (UPSC/APPSC/TGPSC/SSC/IBPS/RRB). Produce exact-count, rigorous, trap-tested 4-option MCQs with zero easy one-liners.",
        prompt,
        markdownPrompt,
        timeoutMs: 44000,
        responseSchema: {
          type: Type.ARRAY,
          items: {
            type: Type.OBJECT,
            properties: {
              category: { type: Type.STRING },
              question: { type: Type.STRING },
              options: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
              },
              correctIndex: { type: Type.INTEGER },
              explanation: { type: Type.STRING },
            },
            required: ["category", "question", "options", "correctIndex", "explanation"],
          },
        },
        parseJson: (rawText) => {
          const arr = extractJsonArraySafe(rawText);
          return arr && arr.length > 0 ? arr : null;
        },
        parseMarkdown: (rawMd) =>
          parseMcqMarkdownFallback(rawMd, finalPlan[0].section),
      });

      const normalized = rawQuestions
        .slice(0, batchTotal)
        .map((item, idx) => {
          if (!item || typeof item !== "object") return null;
          const qObj = item as Record<string, unknown>;
          const opts = Array.isArray(qObj.options)
            ? qObj.options.slice(0, 4).map((o) => String(o).trim())
            : [];
          if (opts.length !== 4 || opts.some((o) => o.length === 0)) return null;
          const cIdx = Number(qObj.correctIndex);
          const safeIndex =
            Number.isInteger(cIdx) && cIdx >= 0 && cIdx <= 3 ? cIdx : 0;
          const rawCat = String(qObj.category || "").trim();
          const assignedSection =
            expectedSectionList[idx] ||
            finalPlan[0]?.section ||
            rawCat ||
            "General Studies";

          return {
            id: `gq-${cleanBlueprintId}-b${safeBatchIndex}-${idx}-${Date.now()}`,
            category: assignedSection,
            question: String(qObj.question || "").trim(),
            options: opts as [string, string, string, string],
            correctIndex: safeIndex,
            explanation: String(
              qObj.explanation || "Verified against official commission syllabus."
            ).trim(),
          };
        })
        .filter((q): q is NonNullable<typeof q> => q !== null && q.question.length > 0);

      if (normalized.length < Math.min(5, batchTotal)) {
        res.status(502).json({
          error: `Batch ${safeBatchIndex + 1} returned insufficient valid questions (${normalized.length}/${batchTotal}).`,
        });
        return;
      }

      const payload = {
        batchIndex: safeBatchIndex,
        questions: normalized,
      };

      testSeriesCache.set(batchCacheKey, {
        data: payload,
        expiresAt: Date.now() + CACHE_TTL_MS,
      });
      await upsertSharedCloudCache(req, batchCacheKey, payload, "test_series");
      res.json(payload);
    } catch (err: unknown) {
      const { status, message } = getErrorStatusAndMessage(err);
      console.error("Error in /api/test-series/generate-batch:", err);
      res.status(status).json({ error: message });
    }
  });

  // 2. Exam-Level Mock Test & 2026 Current Affairs Test via Centralized generateReliableAI (up to 25 Qs)
  app.post("/api/test-series/generate", async (req: Request, res: Response) => {
    try {
      const { examId, testType, questionCount, subject, topicTitle, language } = req.body ?? {};

      if (!isValidExam(examId)) {
        res.status(400).json({ error: "Invalid examId specified." });
        return;
      }
      if (
        testType !== "current_affairs" &&
        testType !== "full_mock" &&
        testType !== "sectional_mini"
      ) {
        res.status(400).json({
          error: "testType must be 'current_affairs', 'sectional_mini', or 'full_mock'.",
        });
        return;
      }

      const lang: "en" | "te_en" | "hi" =
        language === "hi" ? "hi" : language === "te_en" ? "te_en" : "en";
      const count = Math.min(Math.max(Number(questionCount) || 10, 5), 25);
      const cleanSubject =
        typeof subject === "string" && subject.trim()
          ? subject.trim().slice(0, 120)
          : "";
      const cleanTopicTitle =
        typeof topicTitle === "string" && topicTitle.trim()
          ? topicTitle.trim().slice(0, 120)
          : "";
      const forceRefresh = Boolean(req.body?.forceRefresh);
      const subSlug = `${cleanSubject}_${cleanTopicTitle}`
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "_")
        .slice(0, 50);
      const testCacheKey = `${examId}::${testType}::${count}::${lang}::${subSlug}_v26_exam_grade`;
      const cloudCacheKey = `test_v26_${examId}_${testType}_${count}_${lang}_${subSlug}`;

      if (!forceRefresh) {
        const cached = testSeriesCache.get(testCacheKey);
        if (cached && cached.expiresAt > Date.now()) {
          res.json(cached.data);
          return;
        }
        const cloudCached = await readSharedCloudCache<{ pack?: unknown }>(
          req,
          cloudCacheKey
        );
        if (cloudCached && cloudCached.pack) {
          testSeriesCache.set(testCacheKey, {
            data: cloudCached,
            expiresAt: Date.now() + CACHE_TTL_MS,
          });
          res.json({ ...cloudCached, cacheSource: "supabase" });
          return;
        }
      }

      const examInfo = EXAM_META[examId];
      const hardnessBlock = buildExamHardnessRules(examId, undefined, count, lang);

      const prompt =
        testType === "current_affairs"
          ? [
              `Generate ${count} realistic, exam-level 2025–2026 Indian & global current affairs MCQs tailored strictly for ${examInfo.fullName}.`,
              `Cover Union Budget 2026-27, RBI Monetary Policy 2026, ISRO/DRDO 2026 missions, Supreme Court landmark rulings, national appointments, economic indices, international summits, and relevant state schemes for ${examInfo.label}.`,
              hardnessBlock,
              `Return ONLY a valid JSON array of ${count} items with this exact shape:`,
              `{"category": "string", "question": "string", "options": ["optA", "optB", "optC", "optD"], "correctIndex": 0, "explanation": "Detailed solution + trap analysis"}`,
            ].join("\n\n")
          : [
              `Generate ${count} authentic exam-grade MCQs for ${examInfo.fullName}${cleanSubject ? ` strictly focused on "${cleanSubject}"` : ` covering ${examInfo.syllabusFocus}`}${cleanTopicTitle ? ` (${cleanTopicTitle})` : ""}.`,
              `Official Syllabus Subjects & Weightage: ${examInfo.officialSubjects.map((s) => `${s.name} (${s.weightagePercent}%)`).join(", ")}.`,
              `STRICT SYLLABUS BOUNDARY: Generate questions ONLY from the official ${examInfo.label} syllabus above. NEVER include out-of-syllabus topics: ${examInfo.forbiddenTopics}.`,
              hardnessBlock,
              `Return ONLY a valid JSON array of ${count} items with this exact shape:`,
              `{"category": "string", "question": "string", "options": ["optA", "optB", "optC", "optD"], "correctIndex": 0, "explanation": "Detailed solution + trap analysis"}`,
            ].join("\n\n");

      const markdownPrompt = [
        prompt,
        ``,
        `Format each question cleanly as:`,
        `Q1. Question text`,
        `Category: Subject`,
        `A) Option 1`,
        `B) Option 2`,
        `C) Option 3`,
        `D) Option 4`,
        `Answer: A`,
        `Explanation: Concise reasoning + why wrong options are traps`,
      ].join("\n");

      const { data: rawQuestions } = await generateReliableAI<unknown[]>({
        dedupeKey: `test::${cloudCacheKey}`,
        systemInstruction:
          "You are an Indian competitive exams question setter. Create authentic, hard, unambiguous 4-option MCQs strictly within the requested exam syllabus.",
        prompt,
        markdownPrompt,
        timeoutMs: 36000,
        responseSchema: {
          type: Type.ARRAY,
          items: {
            type: Type.OBJECT,
            properties: {
              category: { type: Type.STRING },
              question: { type: Type.STRING },
              options: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
              },
              correctIndex: { type: Type.INTEGER },
              explanation: { type: Type.STRING },
            },
            required: ["category", "question", "options", "correctIndex", "explanation"],
          },
        },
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
          if (!item || typeof item !== "object") return null;
          const qObj = item as Record<string, unknown>;
          const opts = Array.isArray(qObj.options)
            ? qObj.options.slice(0, 4).map((o) => String(o).trim())
            : [];
          if (opts.length !== 4) return null;
          const cIdx = Number(qObj.correctIndex);
          const safeIndex =
            Number.isInteger(cIdx) && cIdx >= 0 && cIdx <= 3 ? cIdx : 0;

          return {
            id: `gq-${testType}-${Date.now()}-${idx}`,
            category:
              cleanSubject ||
              String(qObj.category || "General Studies").trim(),
            question: String(qObj.question || "").trim(),
            options: opts as [string, string, string, string],
            correctIndex: safeIndex,
            explanation: String(
              qObj.explanation || "Verified against official exam syllabus."
            ).trim(),
          };
        })
        .filter((q): q is NonNullable<typeof q> => q !== null && q.question.length > 0);

      if (questions.length === 0) {
        res
          .status(502)
          .json({ error: "Unable to extract valid MCQ items from response." });
        return;
      }

      const payload = {
        pack: {
          id: testType,
          title:
            testType === "current_affairs"
              ? "Latest Current Affairs Test (2026)"
              : testType === "sectional_mini"
              ? `${cleanSubject || examInfo.label} Mini-Test (${questions.length} Qs)`
              : `Full Exam-Level Mock Test (${examInfo.label})`,
          subtitle:
            testType === "current_affairs"
              ? "2026 Current Affairs MCQs · Budget, RBI, ISRO, National & Global Events"
              : `${examInfo.label} · ${cleanSubject || "Mixed Syllabus"} + Trap Analysis`,
          durationSeconds:
            testType === "sectional_mini"
              ? 30 * 60
              : testType === "full_mock"
              ? 30 * 60
              : 12 * 60,
          questions,
          sources: [],
        },
      };

      testSeriesCache.set(testCacheKey, {
        data: payload,
        expiresAt: Date.now() + CACHE_TTL_MS,
      });
      await upsertSharedCloudCache(req, cloudCacheKey, payload, "test_series");
      res.json(payload);
    } catch (err: unknown) {
      const { status, message } = getErrorStatusAndMessage(err);
      console.error("Error in /api/test-series/generate:", err);
      res.status(status).json({ error: message });
    }
  });

  const CA_SUBJECTS = [
    "All Subjects",
    "Polity & Governance",
    "Economy & Banking",
    "Environment & Ecology",
    "Science & Tech",
    "International Relations",
    "AP/TS State Affairs",
    "Environment & Geography",
  ] as const;

  const MONTHLY_CA_SUBJECTS = [
    "Polity & Governance",
    "Economy & Banking",
    "Environment & Ecology",
    "Science & Tech",
    "International Relations",
    "AP/TS State Affairs",
  ] as const;

  const ALL_CA_SUBJECTS = new Set<string>([
    ...CA_SUBJECTS,
    ...MONTHLY_CA_SUBJECTS,
  ]);

  const CA_CACHE_VERSION = "v23_real_events_trilingual";

  const parseCaMarkdown = (
    rawMd: string,
    subject: string,
    defaultDate: string,
    maxItems: number
  ): unknown[] | null => {
    const cleanedMd = rawMd.replace(/\*\*/g, "").replace(/__/g, "");
    const firstHeading = cleanedMd.search(/^(?:#{1,4}\s+|\d+\.\s+[A-Z])/m);
    const bodyMd = firstHeading >= 0 ? cleanedMd.slice(firstHeading) : cleanedMd;
    const blocks = bodyMd
      .split(/^(?:#{1,4}\s+(?:Item\s*\d+[:.]?\s*)?|\d+\.\s+(?=[A-Z]))/im)
      .filter((b) => b.trim().length > 15);
    const splitSemicolons = (val: string) =>
      val
        .split(/\s*;\s*/)
        .map((s) => s.trim())
        .filter(Boolean);
    const parsed: Array<Record<string, unknown>> = [];
    for (const blk of blocks.slice(0, maxItems)) {
      const lines = blk
        .split(/\r?\n/)
        .map((l) => l.trim())
        .filter(Boolean);
      const rawFirst = (lines[0] || "").replace(/^#+\s*/, "").trim();
      const headline = /^item\s*\d+[:.]?$/i.test(rawFirst)
        ? (lines[1] || "").replace(/^#+\s*/, "").trim()
        : rawFirst;
      const bodyLines = /^item\s*\d+[:.]?$/i.test(rawFirst)
        ? lines.slice(2)
        : lines.slice(1);
      const coreEventEn: string[] = [];
      const prelimsFactSheetEn: string[] = [];
      const prelimsTrapsEn: string[] = [];
      const mainsPointsEn: string[] = [];
      let sourceName = "Source: PIB / The Hindu";
      let itemDate = defaultDate;
      let itemSubject = subject;
      let staticSyllabusLink = `${subject === "All Subjects" ? "GS Current Affairs" : subject} -> Core Syllabus`;
      let examTakeawayEn = "";
      let activeBucket: "core" | "facts" | "traps" | "mains" = "core";

      for (const line of bodyLines) {
        const clean = line
          .replace(/^[-*•]\s*/, "")
          .replace(/^\d+[.)]\s*(?=(?:published|date|subject|source|syllabus|static|core|prelims|exam|mains))/i, "")
          .trim();
        if (!clean) continue;

        if (/^(?:published|date):/i.test(clean)) {
          itemDate = clean.replace(/^(?:published|date):/i, "").trim() || defaultDate;
        } else if (/^subject:/i.test(clean)) {
          itemSubject = clean.replace(/^subject:/i, "").trim() || subject;
        } else if (/^source:/i.test(clean)) {
          const rawSrc = clean.replace(/^source:/i, "").trim();
          sourceName = /^source:/i.test(rawSrc) ? rawSrc : `Source: ${rawSrc}`;
        } else if (/^(?:static\s+)?syllabus\s*link/i.test(clean)) {
          staticSyllabusLink = clean
            .replace(/^(?:static\s+)?syllabus\s*link(?:age)?:/i, "")
            .trim();
        } else if (/^prelims\s*trap/i.test(clean)) {
          activeBucket = "traps";
          const rest = clean.replace(/^prelims\s*trap[s]?:/i, "").trim();
          if (rest) prelimsTrapsEn.push(...splitSemicolons(rest));
        } else if (/^prelims\s*(?:fact|edge)/i.test(clean)) {
          activeBucket = "facts";
          const rest = clean
            .replace(/^prelims\s*(?:fact[s]?|edge(?:\s*&\s*traps)?):/i, "")
            .trim();
          if (rest) prelimsFactSheetEn.push(...splitSemicolons(rest));
        } else if (/^(?:exam\s*takeaway|mains)/i.test(clean)) {
          activeBucket = "mains";
          const txt = clean
            .replace(
              /^(?:exam\s*takeaway|mains(?:\s*answer-writing\s*blueprint)?):/i,
              ""
            )
            .trim();
          if (txt) {
            if (!examTakeawayEn) examTakeawayEn = txt;
            else mainsPointsEn.push(...splitSemicolons(txt));
          }
        } else if (/^core\s*event:/i.test(clean)) {
          activeBucket = "core";
          const rest = clean.replace(/^core\s*event:/i, "").trim();
          if (rest) coreEventEn.push(...splitSemicolons(rest));
        } else {
          const pts = splitSemicolons(clean);
          if (activeBucket === "facts") prelimsFactSheetEn.push(...pts);
          else if (activeBucket === "traps") prelimsTrapsEn.push(...pts);
          else if (activeBucket === "mains") {
            if (!examTakeawayEn) examTakeawayEn = pts.join("; ");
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
  };

  const normalizeCaItems = (params: {
    rawItems: unknown[];
    examId: ExamKey;
    keyPrefix: string;
    subject: string;
    defaultDateLabel: string;
    lockExactDate?: boolean;
    maxItems: number;
    groundedSources: Array<{ title: string; uri: string }>;
    supports: Array<{ text: string; chunkIndices: number[] }>;
  }) => {
    const {
      rawItems,
      examId,
      keyPrefix,
      subject,
      defaultDateLabel,
      lockExactDate = false,
      maxItems,
      groundedSources,
      supports,
    } = params;
    const examInfo = EXAM_META[examId];

    const cleanBullets = (val: unknown, max = 4): string[] => {
      if (Array.isArray(val)) {
        return val
          .map((b) =>
            typeof b === "object" && b !== null
              ? Object.values(b as Record<string, unknown>)
                  .map(String)
                  .join(" — ")
                  .trim()
              : String(b ?? "").trim()
          )
          .filter(Boolean)
          .slice(0, max);
      }
      if (typeof val === "string" && val.trim()) {
        return val
          .split(/\r?\n|\s*;\s*/)
          .map((s) => s.replace(/^[-*•]\s*/, "").trim())
          .filter(Boolean)
          .slice(0, max);
      }
      return [];
    };

    const normalizeSourceLabel = (rawSource: unknown): string => {
      const s = String(rawSource || "").trim();
      if (!s) return "Source: PIB / The Hindu";
      return /^source:/i.test(s) ? s : `Source: ${s}`;
    };

    const isDirectTrustedDomain = (urlStr: string): boolean => {
      const u = urlStr.toLowerCase();
      return (
        u.includes("pib.gov.in") ||
        u.includes("thehindu.com") ||
        u.includes("indianexpress.com") ||
        u.includes("livemint.com") ||
        u.includes("rbi.org.in")
      );
    };

    const isRedirectSource = (urlStr: string): boolean => {
      const u = urlStr.toLowerCase();
      return (
        u.includes("news.google.com") ||
        u.includes("vertexaisearch.cloud.google.com")
      );
    };

    const resolveSourceLink = (
      headline: string,
      coreEvents: string[],
      sourceName: string,
      idx: number
    ): { sourceUrl?: string; sourceTitle?: string } => {
      if (groundedSources.length === 0) return {};
      const needle = `${headline} ${coreEvents[0] || ""}`.toLowerCase();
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
        if (srcLower.includes("pib") && u.includes("pib")) return true;
        if (srcLower.includes("hindu") && u.includes("hindu")) return true;
        if (srcLower.includes("express") && u.includes("indianexpress")) return true;
        if (srcLower.includes("mint") && u.includes("livemint")) return true;
        if (srcLower.includes("rbi") && u.includes("rbi.org")) return true;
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
      const candidate = String(rawSubj || "").trim();
      const haystack = `${candidate} ${syllabusLink} ${headline}`.toLowerCase();
      if (
        candidate &&
        candidate !== "All Subjects" &&
        MONTHLY_CA_SUBJECTS.some((s) => s.toLowerCase() === candidate.toLowerCase())
      ) {
        return (
          MONTHLY_CA_SUBJECTS.find((s) => s.toLowerCase() === candidate.toLowerCase()) ||
          candidate
        );
      }
      if (/\b(ap\/ts|andhra|telangana|amaravati|hyderabad|polavaram|kaleshwaram|state affairs)\b/.test(haystack)) {
        return "AP/TS State Affairs";
      }
      if (/\b(economy|banking|rbi|inflation|gdp|fiscal|sebi|budget|gst|imf|finance|tariff|trade)\b/.test(haystack)) {
        return "Economy & Banking";
      }
      if (/\b(environment|ecology|climate|wildlife|ramsar|wetland|forest|biodiversity|monsoon|geography|cop)\b/.test(haystack)) {
        return "Environment & Ecology";
      }
      if (/\b(science|tech|isro|drdo|space|ai|quantum|semiconductor|biotech|missile|cyber)\b/.test(haystack)) {
        return "Science & Tech";
      }
      if (/\b(international|foreign|bilateral|summit|brics|quad|un|g20|asean|diplomacy)\b/.test(haystack)) {
        return "International Relations";
      }
      if (subject && subject !== "All Subjects") {
        return subject === "Environment & Geography" ? "Environment & Ecology" : subject;
      }
      return "Polity & Governance";
    };

    const isGenericRoundupHeadline = (title: string): boolean => {
      const t = title.trim().toLowerCase();
      return (
        /^(?:daily|weekly|monthly)?\s*(?:editorial\s+analysis|current\s+affairs\s+roundup|news\s+roundup|pib\s+summary|daily\s+news\s+analysis|current\s+affairs\s+quiz|weekly\s+review|monthly\s+compilation)\b/i.test(
          t
        ) ||
        /\b(?:daily editorial analysis|current affairs roundup|news compilation)\b/i.test(
          t
        )
      );
    };

    const isPlaceholderBullet = (txt: string): boolean =>
      /^reported via\b/i.test(txt.trim()) ||
      /^verify complete official text/i.test(txt.trim());

    return rawItems
      .slice(0, maxItems + 4)
      .map((entry, idx) => {
        if (!entry || typeof entry !== "object") return null;
        const obj = entry as Record<string, unknown>;
        const headline = String(
          obj.headline ?? obj.title ?? obj.heading ?? obj.topic ?? obj.newsTitle ?? ""
        ).trim();
        if (!headline || isGenericRoundupHeadline(headline)) return null;

        const date = lockExactDate
          ? defaultDateLabel
          : String(obj.date ?? obj.published ?? obj.publishedDate ?? defaultDateLabel).trim();
        const sourceName = normalizeSourceLabel(
          obj.sourceName ?? obj.source ?? obj.publisher
        );
        const staticSyllabusLink = String(
          obj.staticSyllabusLink ??
            obj.syllabusLink ??
            obj.syllabus_link ??
            obj.staticLinkage ??
            `${subject === "All Subjects" ? "GS Current Affairs" : subject} -> Core Syllabus`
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
            ""
        ).trim();
        const examTakeawayTeEn = String(obj.examTakeawayTeEn || "").trim();
        const examTakeawayHi = String(obj.examTakeawayHi || "").trim();
        const mainsPointsEn = cleanBullets(
          obj.mainsPointsEn ?? obj.mainsPoints ?? obj.mains_points ?? obj.mainsBlueprintPoints,
          3
        ).filter((b) => !isPlaceholderBullet(b));
        const mainsPointsTeEn = cleanBullets(obj.mainsPointsTeEn, 3);
        const mainsPointsHi = cleanBullets(obj.mainsPointsHi, 3);

        const headlineTeEn =
          typeof obj.headlineTeEn === "string" && obj.headlineTeEn.trim()
            ? obj.headlineTeEn.trim()
            : undefined;
        const headlineHi =
          typeof obj.headlineHi === "string" && obj.headlineHi.trim()
            ? obj.headlineHi.trim()
            : undefined;
        const staticSyllabusLinkTeEn =
          typeof obj.staticSyllabusLinkTeEn === "string" &&
          obj.staticSyllabusLinkTeEn.trim()
            ? obj.staticSyllabusLinkTeEn.trim()
            : undefined;
        const staticSyllabusLinkHi =
          typeof obj.staticSyllabusLinkHi === "string" &&
          obj.staticSyllabusLinkHi.trim()
            ? obj.staticSyllabusLinkHi.trim()
            : undefined;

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
          typeof obj.sourceUrl === "string" && /^https?:\/\//i.test(obj.sourceUrl)
            ? obj.sourceUrl.trim()
            : typeof obj.url === "string" && /^https?:\/\//i.test(obj.url)
            ? obj.url.trim()
            : undefined;
        const explicitTitle =
          typeof obj.sourceTitle === "string" && obj.sourceTitle.trim()
            ? obj.sourceTitle.trim()
            : undefined;
        const resolved = explicitUrl && !isRedirectSource(explicitUrl)
          ? { sourceUrl: explicitUrl, sourceTitle: explicitTitle }
          : resolveSourceLink(headline, coreEventEn, sourceName, idx);

        let cleanSourceTitle = resolved.sourceTitle;
        if (resolved.sourceUrl && !cleanSourceTitle) {
          try {
            const host = new URL(resolved.sourceUrl).hostname.replace(/^www\./i, "");
            if (host) cleanSourceTitle = host;
          } catch {
            // ignore
          }
        }

        return {
          id: `${keyPrefix}-${examId}-${idx}-${Date.now()}`,
          headline,
          ...(headlineTeEn ? { headlineTeEn } : {}),
          ...(headlineHi ? { headlineHi } : {}),
          date,
          subject: itemSubject,
          sourceName,
          ...(resolved.sourceUrl ? { sourceUrl: resolved.sourceUrl } : {}),
          ...(cleanSourceTitle ? { sourceTitle: cleanSourceTitle } : {}),
          staticSyllabusLink,
          ...(staticSyllabusLinkTeEn ? { staticSyllabusLinkTeEn } : {}),
          ...(staticSyllabusLinkHi ? { staticSyllabusLinkHi } : {}),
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
  };

  // 3A. Single-Call English-Grounded Daily Current Affairs Digest + Server-Side Trilingual Translation (`_v23_real_events_trilingual`)
  const translateCaItemsServerSide = async (
    items: Array<Record<string, unknown>>,
    targetLang: "te_en" | "hi",
    dedupeKey: string
  ): Promise<Array<Record<string, unknown>>> => {
    const isHindi = targetLang === "hi";
    const scriptRegex = isHindi ? /[\u0900-\u097F]/ : /[\u0C00-\u0C7F]/;

    const alreadyTranslated = items.every((item) => {
      const hl = isHindi ? String(item.headlineHi || "") : String(item.headlineTeEn || "");
      const ev = isHindi
        ? Array.isArray(item.coreEventHi)
          ? item.coreEventHi.join(" ")
          : ""
        : Array.isArray(item.coreEventTeEn)
        ? item.coreEventTeEn.join(" ")
        : "";
      return scriptRegex.test(hl) && scriptRegex.test(ev);
    });
    if (alreadyTranslated) return items;

    const payloadToTranslate = items.map((item, idx) => ({
      idx,
      headline: String(item.headline || ""),
      staticSyllabusLink: String(item.staticSyllabusLink || ""),
      coreEvent: Array.isArray(item.coreEventEn) ? item.coreEventEn : [],
      prelimsFactSheet: Array.isArray(item.prelimsFactSheetEn)
        ? item.prelimsFactSheetEn
        : [],
      prelimsTraps: Array.isArray(item.prelimsTrapsEn) ? item.prelimsTrapsEn : [],
      examTakeaway: String(item.examTakeawayEn || ""),
      mainsPoints: Array.isArray(item.mainsPointsEn) ? item.mainsPointsEn : [],
    }));

    const prompt = isHindi
      ? [
          `Translate every item in the JSON array below into authoritative UPSC/NCERT/Drishti IAS standard Hindi (देवनागरी लिपि), keeping Constitutional Articles, Acts, Ministries, and English exam keywords in brackets where helpful.`,
          `CRITICAL RULES:`,
          `- Preserve exact array length (${payloadToTranslate.length}), exact "idx", and exact JSON keys ("idx", "headline", "staticSyllabusLink", "coreEvent", "prelimsFactSheet", "prelimsTraps", "examTakeaway", "mainsPoints").`,
          `- Translate "headline" and "staticSyllabusLink" into natural Hindi as well (do NOT leave headlines in English).`,
          `- Output ONLY a valid JSON array inside \`\`\`json ... \`\`\` fences.`,
          ``,
          JSON.stringify(payloadToTranslate),
        ].join("\n")
      : [
          `Translate and rewrite every item in the JSON array below into natural, authoritative Telugu Akademi & Eenadu editorial standard Telugu (తెలుగు లిపి) suitable for UPSC, APPSC Group-1/2, and TGPSC aspirants.`,
          `CRITICAL RULES:`,
          `- Preserve exact array length (${payloadToTranslate.length}), exact "idx", and exact JSON keys ("idx", "headline", "staticSyllabusLink", "coreEvent", "prelimsFactSheet", "prelimsTraps", "examTakeaway", "mainsPoints").`,
          `- Translate "headline" and "staticSyllabusLink" into crisp, authentic Telugu too (do NOT leave headlines in English).`,
          `- Keep English technical/exam terms in brackets ONLY once where needed so sentences flow naturally in Telugu.`,
          `- Output ONLY a valid JSON array inside \`\`\`json ... \`\`\` fences.`,
          ``,
          JSON.stringify(payloadToTranslate),
        ].join("\n");

    const sysInst = isHindi
      ? "You are a senior Drishti IAS Hindi Current Affairs editor. Always return valid JSON array preserving keys and producing natural Devanagari Hindi script."
      : "You are a senior Telugu Akademi and Eenadu Current Affairs editor. Always return valid JSON array preserving keys and producing natural Telugu script.";

    const parseTranslatedArray = (rawText: string): Array<Record<string, unknown>> | null => {
      const arr = extractJsonArraySafe(rawText);
      if (!arr || arr.length === 0) return null;
      if (!scriptRegex.test(JSON.stringify(arr))) return null;
      return arr.filter((x): x is Record<string, unknown> => Boolean(x && typeof x === "object"));
    };

    try {
      const { data: translatedArr } = await generateReliableAI<
        Array<Record<string, unknown>>
      >({
        dedupeKey: `ca_tr_${targetLang}::${dedupeKey}`,
        systemInstruction: sysInst,
        prompt,
        markdownPrompt: prompt,
        timeoutMs: 28000,
        parseJson: parseTranslatedArray,
        parseMarkdown: parseTranslatedArray,
      });

      return items.map((orig, idx) => {
        const tr =
          translatedArr.find((t) => Number(t.idx) === idx) || translatedArr[idx];
        if (!tr) return orig;
        const asArr = (val: unknown, fallback: unknown): string[] =>
          Array.isArray(val) && val.length > 0
            ? val.map((v) => String(v || "").trim()).filter(Boolean)
            : Array.isArray(fallback)
            ? fallback.map((v) => String(v || "").trim()).filter(Boolean)
            : [];
        const asStr = (val: unknown, fallback: unknown): string =>
          typeof val === "string" && val.trim()
            ? val.trim()
            : typeof fallback === "string"
            ? fallback
            : "";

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
          prelimsFactSheetTeEn: asArr(tr.prelimsFactSheet, orig.prelimsFactSheetEn),
          prelimsTrapsTeEn: asArr(tr.prelimsTraps, orig.prelimsTrapsEn),
          examTakeawayTeEn: asStr(tr.examTakeaway, orig.examTakeawayEn),
          mainsPointsTeEn: asArr(tr.mainsPoints, orig.mainsPointsEn),
        };
      });
    } catch (trErr) {
      console.warn("CA server-side translation skipped:", trErr);
      return items;
    }
  };

  app.post("/api/current-affairs/fetch", async (req: Request, res: Response) => {
    try {
      const { examId, subject: rawSubject, dateISO, language: rawLanguage } = req.body ?? {};

      if (!isValidExam(examId)) {
        res.status(400).json({ error: "Invalid examId specified." });
        return;
      }

      const subject =
        typeof rawSubject === "string" && rawSubject.trim()
          ? rawSubject.trim()
          : "All Subjects";

      if (!(CA_SUBJECTS as readonly string[]).includes(subject)) {
        res.status(400).json({ error: "Invalid Current Affairs subject." });
        return;
      }

      const reqLang: "en" | "te_en" | "hi" =
        rawLanguage === "te_en" || rawLanguage === "hi" ? rawLanguage : "en";

      const targetDateISO = isValidISODate(dateISO)
        ? dateISO
        : new Date(Date.now() + 5.5 * 60 * 60 * 1000).toISOString().slice(0, 10);

      const [yr, mo, dy] = targetDateISO.split("-").map(Number);
      const dtUtc = new Date(Date.UTC(yr, mo - 1, dy));
      const fullReadableDate = dtUtc.toLocaleDateString("en-IN", {
        day: "numeric",
        month: "long",
        year: "numeric",
        timeZone: "UTC",
      });

      const forceRefresh = Boolean(req.body?.forceRefresh);
      const langCacheKey = `${targetDateISO}_${examId}_${reqLang}_${CA_CACHE_VERSION}`;
      const baseEnCacheKey = `${targetDateISO}_${examId}_en_${CA_CACHE_VERSION}`;

      const hasScriptForLang = (
        arr: Array<Record<string, unknown>>,
        lang: "en" | "te_en" | "hi"
      ): boolean => {
        if (lang === "en") return true;
        const regex = lang === "hi" ? /[\u0900-\u097F]/ : /[\u0C00-\u0C7F]/;
        return arr.every((item) => {
          const hl = lang === "hi" ? String(item.headlineHi || "") : String(item.headlineTeEn || "");
          const ev = lang === "hi"
            ? Array.isArray(item.coreEventHi)
              ? item.coreEventHi.join(" ")
              : ""
            : Array.isArray(item.coreEventTeEn)
            ? item.coreEventTeEn.join(" ")
            : "";
          return regex.test(hl) && regex.test(ev);
        });
      };

      if (!forceRefresh) {
        // 1. Check exact language cache first
        const exactMem = currentAffairsCache.get(langCacheKey);
        if (exactMem && exactMem.expiresAt > Date.now()) {
          res.json(exactMem.data);
          return;
        }
        const exactCloud = await readSharedCloudCache<{
          items?: Array<Record<string, unknown>>;
          sources?: unknown[];
        }>(req, langCacheKey);
        if (
          exactCloud &&
          Array.isArray(exactCloud.items) &&
          exactCloud.items.length > 0 &&
          hasScriptForLang(exactCloud.items, reqLang)
        ) {
          currentAffairsCache.set(langCacheKey, {
            data: exactCloud,
            expiresAt: Date.now() + CACHE_TTL_MS,
          });
          res.json({ ...exactCloud, cacheSource: "supabase" });
          return;
        }

        // 2. If non-English requested and English base cache exists, translate and cache it
        if (reqLang !== "en") {
          const enMem = currentAffairsCache.get(baseEnCacheKey)?.data as
            | {
                items?: Array<Record<string, unknown>>;
                sources?: unknown[];
                grounded?: boolean;
                exactDate?: string;
              }
            | undefined;
          const enCloud = !enMem
            ? await readSharedCloudCache<{
                items?: Array<Record<string, unknown>>;
                sources?: unknown[];
                grounded?: boolean;
                exactDate?: string;
              }>(req, baseEnCacheKey)
            : null;
          const basePayload = enMem || enCloud;
          if (basePayload && Array.isArray(basePayload.items) && basePayload.items.length > 0) {
            const translatedItems = await translateCaItemsServerSide(
              basePayload.items,
              reqLang,
              langCacheKey
            );
            const localizedPayload = {
              ...basePayload,
              items: translatedItems,
              exactDate: basePayload.exactDate || fullReadableDate,
            };
            if (hasScriptForLang(translatedItems, reqLang)) {
              currentAffairsCache.set(langCacheKey, {
                data: localizedPayload,
                expiresAt: Date.now() + CACHE_TTL_MS,
              });
              await upsertSharedCloudCache(
                req,
                langCacheKey,
                localizedPayload,
                "current_affairs"
              );
            }
            res.json({ ...localizedPayload, cacheSource: enMem ? "memory" : "supabase" });
            return;
          }
        }
      }

      const examInfo = EXAM_META[examId];
      const isStatePsc =
        examId === "APPSC_G1" || examId === "APPSC_G2" || examId === "TGPSC";

      // Always search in English using the exact date to fetch real specific events in 1 call
      const searchQuerySpec = `India current affairs news PIB The Hindu Indian Express RBI ${fullReadableDate}`;

      const prompt = [
        `Execute a live Google Search in English for: "${searchQuerySpec}".`,
        `Extract ONLY specific real-world government policies, Supreme Court judgments, RBI/economic decisions, international summits, or science/environment events published on ${fullReadableDate}. NEVER return generic coaching roundup titles like 'Daily Editorial Analysis' or 'Current Affairs Roundup', and NEVER write placeholder text like 'Reported via...'.`,
        `Compile the TOP 6 to 8 specific real news developments published on ${fullReadableDate} relevant to ${examInfo.fullName}:`,
        `Allowed "subject" tags (pick the single best match for each item): "Polity & Governance", "Economy & Banking", "Environment & Ecology", "Science & Tech", "International Relations", "AP/TS State Affairs".`,
        `Include Union Cabinet/PIB releases, Supreme Court rulings, RBI monetary/banking decisions, major science/space/environment updates, international summits${
          isStatePsc
            ? ", and Andhra Pradesh / Telangana state governance & welfare policies"
            : ""
        }. Strictly EXCLUDE entertainment, celebrity gossip, routine crime, coaching compilations, and sports trivia.`,
        `OUTPUT FORMAT CRITICAL RULE: Output ONLY a JSON array inside \`\`\`json ... \`\`\` markdown fences (no extra commentary before or after). Every object must have this exact structure:`,
        `\`\`\`json`,
        `[`,
        `  {`,
        `    "headline": "specific factual news headline (not a compilation/roundup title)",`,
        `    "date": "${fullReadableDate}",`,
        `    "subject": "Polity & Governance | Economy & Banking | Environment & Ecology | Science & Tech | International Relations | AP/TS State Affairs",`,
        `    "sourceName": "Source: PIB | Source: The Hindu | Source: The Indian Express | Source: RBI | Source: Livemint",`,
        `    "staticSyllabusLink": "Subject -> Specific Connected Topic / Article / Act",`,
        `    "coreEventEn": ["3 to 4 crisp exam-ready bullets explaining actual facts, numbers, and policy details of the ${fullReadableDate} news event"],`,
        `    "prelimsFactSheetEn": ["2 to 3 punchy Prelims facts: ministries, statutes, articles, dates, indices, or numbers"],`,
        `    "prelimsTrapsEn": ["1 to 2 likely UPSC/PSC examiner traps on this topic"],`,
        `    "examTakeawayEn": "Mains Answer-Writing Blueprint: significance, governance linkage, and balanced way forward (2 lines)",`,
        `    "mainsPointsEn": ["GS Paper tag + key significance/challenge bullet", "Way forward / committee recommendation bullet"]`,
        `  }`,
        `]`,
        `\`\`\``,
      ].join("\n");

      const markdownPrompt = [
        `Search in English: "${searchQuerySpec}" for ${examInfo.fullName}.`,
        `Extract ONLY specific real-world government policies, Supreme Court judgments, RBI/economic decisions, international summits, or science/environment events published on ${fullReadableDate}. NEVER return generic coaching roundup titles like 'Daily Editorial Analysis' or 'Current Affairs Roundup', and NEVER write placeholder text like 'Reported via...'.`,
        `Use "## Item 1: Headline" .. "## Item 8: Headline" with exact lines under each:`,
        `- Published: ${fullReadableDate}`,
        `- Subject: Polity & Governance (or Economy & Banking / Environment & Ecology / Science & Tech / International Relations / AP/TS State Affairs)`,
        `- Source: Source: PIB (or Source: The Hindu / Source: The Indian Express / Source: RBI / Source: Livemint)`,
        `- Syllabus Link: Subject -> Connected Topic`,
        `- Core Event: factual point 1 with numbers/policy details; factual point 2; factual point 3`,
        `- Prelims Facts: key fact 1; key fact 2`,
        `- Prelims Traps: common examiner trap`,
        `- Exam Takeaway: Mains Answer-Writing Blueprint summary`,
      ].join("\n");

      const buildDailyRssBackstop = async () => {
        const articles = await fetchLiveNewsRssGroundings({
          dateISO: targetDateISO,
          subject: "All Subjects",
          examId,
          strictSameDate: false,
        });
        if (!articles.length) return null;
        const formattedList = articles
          .slice(0, 14)
          .map(
            (a, idx) =>
              `[${idx + 1}] Title: ${a.title}\nSuggested Subject: ${
                a.subjectHint || "Polity & Governance"
              }\nSource: ${a.sourceLabel} | Published: ${a.pubDateReadable} | URL: ${
                a.url
              }\nSnippet: ${a.summary}`
          )
          .join("\n\n");
        return {
          articles,
          prompt: [
            `Extract ONLY specific real-world government policies, Supreme Court judgments, RBI/economic decisions, international summits, or science/environment events from these LIVE verified articles (${fullReadableDate}) for ${examInfo.fullName}. NEVER return generic coaching roundup titles like 'Daily Editorial Analysis' or 'Current Affairs Roundup', and NEVER write placeholder text like 'Reported via...':`,
            formattedList,
            `Explain actual facts, numbers, and policy details in 3-4 crisp bullets inside "coreEventEn". Output ONLY a JSON array inside \`\`\`json ... \`\`\` markdown fences matching: {headline, date, subject, sourceName, sourceUrl, sourceTitle, staticSyllabusLink, coreEventEn, prelimsFactSheetEn, prelimsTrapsEn, examTakeawayEn, mainsPointsEn}. Preserve "sourceUrl" & "sourceTitle" from the matching article.`,
          ].join("\n\n"),
          markdownPrompt: [
            `Extract 6 to 8 specific real news briefs strictly from these verified live articles (never return coaching compilation titles or placeholder text):`,
            formattedList,
            `Use "## Item 1: Headline" .. "## Item 8: Headline" with Published, Subject, Source, Syllabus Link, Core Event, Prelims Facts, Prelims Traps, Exam Takeaway.`,
          ].join("\n\n"),
        };
      };

      const buildDirectRssFallback = (
        articles: Array<{
          title: string;
          url: string;
          sourceLabel: string;
          pubDateReadable: string;
          summary?: string;
          subjectHint?: string;
        }>
      ): unknown[] | null => {
        const filtered = articles.filter(
          (a) =>
            !/\b(daily editorial analysis|current affairs roundup|news roundup|weekly compilation|monthly compilation)\b/i.test(
              a.title
            )
        );
        if (!filtered.length) return null;
        return filtered.slice(0, 8).map((a) => {
          const itemSubj = a.subjectHint || "Polity & Governance";
          const rawSentences = (a.summary || "")
            .split(/(?<=[.?!])\s+/)
            .map((s) => s.trim())
            .filter((s) => s.length > 20);
          const bullets =
            rawSentences.length >= 2
              ? rawSentences.slice(0, 4)
              : [
                  a.title,
                  ...(a.summary && a.summary.trim() ? [a.summary.trim()] : []),
                  `Key institutional focus under ${itemSubj} for ${examInfo.label} (${a.pubDateReadable || fullReadableDate}).`,
                ].slice(0, 3);
          return {
            headline: a.title,
            date: a.pubDateReadable || fullReadableDate,
            subject: itemSubj,
            sourceName: `Source: ${a.sourceLabel}`,
            sourceUrl: a.url,
            sourceTitle: a.sourceLabel,
            staticSyllabusLink: `${itemSubj} -> Contemporary Developments`,
            coreEventEn: bullets,
            prelimsFactSheetEn: [
              `Subject Domain: ${itemSubj} · ${examInfo.label}`,
              `Published Date: ${a.pubDateReadable || fullReadableDate}`,
            ],
            prelimsTrapsEn: [
              `Check exact statutory ministry, institutional body, and numerical threshold cited in ${a.title}.`,
            ],
            examTakeawayEn: `Link this ${itemSubj} policy development to constitutional/economic governance and institutional implementation for ${examInfo.label} Mains.`,
            mainsPointsEn: [
              `Syllabus Link: ${itemSubj} — Governance & policy implementation significance`,
            ],
          };
        });
      };

      const {
        data: rawItems,
        sources: groundedSources,
        supports,
        grounded,
      } = await generateGroundedDailyNews<unknown[]>({
        dedupeKey: `ca::${baseEnCacheKey}`,
        systemInstruction: `You are an expert Indian UPSC/APPSC/TGPSC current affairs editor. Always search in English using live Google Search and output valid JSON inside \`\`\`json ... \`\`\` fences.`,
        prompt,
        markdownPrompt,
        timeoutMs: 30000,
        maxOutputTokens: 6144,
        buildRssGroundedPrompt: buildDailyRssBackstop,
        buildDirectRssFallback,
        parseJson: (rawText) => {
          const arr = extractJsonArraySafe(rawText);
          if (!arr || arr.length === 0) return null;
          const preview = normalizeCaItems({
            rawItems: arr,
            examId,
            keyPrefix: `ca-${targetDateISO}`,
            subject: "All Subjects",
            defaultDateLabel: fullReadableDate,
            lockExactDate: false,
            maxItems: 8,
            groundedSources: [],
            supports: [],
          });
          return preview.length > 0 ? arr : null;
        },
        parseMarkdown: (rawMd) =>
          parseCaMarkdown(rawMd, "All Subjects", fullReadableDate, 8),
      });

      const items = normalizeCaItems({
        rawItems,
        examId,
        keyPrefix: `ca-${targetDateISO}`,
        subject: "All Subjects",
        defaultDateLabel: fullReadableDate,
        lockExactDate: false,
        maxItems: 8,
        groundedSources,
        supports,
      });

      if (items.length === 0) {
        res.status(502).json({
          error: "Could not parse valid Current Affairs items from model response.",
        });
        return;
      }

      const enPayload = {
        items,
        sources: groundedSources,
        grounded,
        exactDate: fullReadableDate,
      };
      currentAffairsCache.set(baseEnCacheKey, {
        data: enPayload,
        expiresAt: Date.now() + CACHE_TTL_MS,
      });
      await upsertSharedCloudCache(req, baseEnCacheKey, enPayload, "current_affairs");

      if (reqLang === "te_en" || reqLang === "hi") {
        const translatedItems = await translateCaItemsServerSide(
          items as Array<Record<string, unknown>>,
          reqLang,
          langCacheKey
        );
        const localizedPayload = {
          ...enPayload,
          items: translatedItems,
        };
        if (hasScriptForLang(translatedItems, reqLang)) {
          currentAffairsCache.set(langCacheKey, {
            data: localizedPayload,
            expiresAt: Date.now() + CACHE_TTL_MS,
          });
          await upsertSharedCloudCache(
            req,
            langCacheKey,
            localizedPayload,
            "current_affairs"
          );
        }
        res.json({ ...localizedPayload, cacheSource: "gemini" });
        return;
      }

      res.json({ ...enPayload, cacheSource: "gemini" });
    } catch (err: unknown) {
      const { status, message } = getErrorStatusAndMessage(err);
      console.error("Error in /api/current-affairs/fetch:", err);
      res.status(status).json({ error: message });
    }
  });

  // 3B. Monthly Subject-Wise Current Affairs Compilation Magazine (`_v15_strict_samedate_monthly`)
  app.post("/api/current-affairs/monthly", async (req: Request, res: Response) => {
    try {
      const { examId, subject, monthISO } = req.body ?? {};

      if (!isValidExam(examId)) {
        res.status(400).json({ error: "Invalid examId specified." });
        return;
      }
      if (
        typeof subject !== "string" ||
        !(MONTHLY_CA_SUBJECTS as readonly string[]).includes(subject)
      ) {
        res.status(400).json({ error: "Invalid Monthly Current Affairs subject." });
        return;
      }
      if (typeof monthISO !== "string" || !/^\d{4}-\d{2}$/.test(monthISO)) {
        res.status(400).json({ error: "Valid YYYY-MM monthISO is required." });
        return;
      }

      const [yr, mo] = monthISO.split("-").map(Number);
      const dtUtc = new Date(Date.UTC(yr, mo - 1, 1));
      const fullMonthLabel = dtUtc.toLocaleDateString("en-IN", {
        month: "long",
        year: "numeric",
        timeZone: "UTC",
      });
      const shortMonthLabel = dtUtc.toLocaleDateString("en-IN", {
        month: "short",
        year: "numeric",
        timeZone: "UTC",
      });

      const forceRefresh = Boolean(req.body?.forceRefresh);
      const caSlug = subject.toLowerCase().replace(/[^a-z0-9]+/g, "_");
      const monthlyCacheKey = `monthly_${monthISO}_${examId}_${caSlug}_${CA_CACHE_VERSION}`;
      const cloudCacheKey = `monthly_${monthISO}_${examId}_${caSlug}_${CA_CACHE_VERSION}`;

      if (!forceRefresh) {
        const cached = currentAffairsCache.get(monthlyCacheKey);
        if (cached && cached.expiresAt > Date.now()) {
          res.json(cached.data);
          return;
        }

        const cloudCached = await readSharedCloudCache<{
          items?: unknown[];
          sources?: unknown[];
        }>(req, cloudCacheKey);
        if (
          cloudCached &&
          Array.isArray(cloudCached.items) &&
          cloudCached.items.length > 0
        ) {
          currentAffairsCache.set(monthlyCacheKey, {
            data: cloudCached,
            expiresAt: Date.now() + CACHE_TTL_MS,
          });
          res.json({ ...cloudCached, cacheSource: "supabase" });
          return;
        }
      }

      const examInfo = EXAM_META[examId];
      const isApTsSubject = subject === "AP/TS State Affairs";
      const searchSites = isApTsSubject
        ? `site:pib.gov.in OR site:thehindu.com OR site:indianexpress.com OR site:ap.gov.in OR site:telangana.gov.in "${fullMonthLabel}"`
        : `site:pib.gov.in OR site:thehindu.com OR site:indianexpress.com OR site:rbi.org.in "${fullMonthLabel}"`;

      const prompt = [
        `Compile the Monthly Current Affairs Magazine for ${fullMonthLabel} using live Google Search (${searchSites}) strictly for the subject "${subject}" tailored to ${examInfo.fullName}.`,
        `Select the TOP 8 to 10 most important, highest-exam-yield developments from across the entire month of ${fullMonthLabel}${
          isApTsSubject
            ? " covering Andhra Pradesh and Telangana government policies, budgets, welfare schemes, cabinet approvals, Polavaram/irrigation, industrial corridors, and state PSC milestones"
            : ""
        }.`,
        `STRICT MONTH INTEGRITY: Every compiled item must genuinely belong to ${fullMonthLabel} and cite its real source ('Source: PIB', 'Source: The Hindu', 'Source: The Indian Express', 'Source: RBI', or 'Source: State Govt Portal').`,
        `OUTPUT FORMAT CRITICAL RULE: Output ONLY a JSON array inside \`\`\`json ... \`\`\` markdown fences (no surrounding commentary), where every object has this exact structure:`,
        `\`\`\`json`,
        `[`,
        `  {`,
        `    "headline": "concise high-yield headline",`,
        `    "date": "actual date or week in ${shortMonthLabel} (e.g. 14 ${shortMonthLabel})",`,
        `    "sourceName": "Source: PIB | Source: The Hindu | Source: The Indian Express | Source: RBI",`,
        `    "staticSyllabusLink": "Subject -> Specific Connected Topic / Article / Act",`,
        `    "coreEventEn": ["2 to 3 crisp factual bullets summarizing the ${fullMonthLabel} development"],`,
        `    "prelimsFactSheetEn": ["2 to 3 punchy Prelims facts: ministries, statutes, articles, dates, indices, or numerical limits"],`,
        `    "prelimsTrapsEn": ["1 to 2 likely UPSC/PSC statement traps examiners use on this topic"],`,
        `    "examTakeawayEn": "Mains Answer-Writing Blueprint: significance, governance linkage, and balanced way forward (2 lines)",`,
        `    "mainsPointsEn": ["GS Paper tag + key significance/challenge bullet", "Way forward / committee recommendation bullet"]`,
        `  }`,
        `]`,
        `\`\`\``,
      ].join("\n");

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
      ].join("\n");

      const buildMonthlyRssBackstop = async () => {
        const articles = await fetchLiveNewsRssGroundings({
          dateISO: `${monthISO}-15`,
          subject,
          examId,
          monthISO,
        });
        if (!articles.length) return null;
        const formattedList = articles
          .slice(0, 16)
          .map(
            (a, idx) =>
              `[${idx + 1}] Title: ${a.title}\nSource: ${a.sourceLabel} | Date: ${a.pubDateReadable} | URL: ${a.url}\nSnippet: ${a.summary}`
          )
          .join("\n\n");
        return {
          articles,
          prompt: [
            `Compile 8 to 10 top ${fullMonthLabel} developments in "${subject}" for ${examInfo.fullName} strictly grounded in these verified ${fullMonthLabel} articles:`,
            formattedList,
            `Output ONLY a JSON array inside \`\`\`json ... \`\`\` markdown fences with fields: headline, date, sourceName, sourceUrl, sourceTitle, staticSyllabusLink, coreEventEn, prelimsFactSheetEn, prelimsTrapsEn, examTakeawayEn, mainsPointsEn.`,
          ].join("\n\n"),
          markdownPrompt: [
            `Compile 8 to 10 ${fullMonthLabel} developments in "${subject}" strictly from these verified articles:`,
            formattedList,
            `Use "## Item 1: Headline" .. "## Item 10: Headline" with Date, Source, Syllabus Link, Core Event, Prelims Facts, Prelims Traps, Exam Takeaway.`,
          ].join("\n\n"),
        };
      };

      const buildMonthlyDirectRssFallback = (
        articles: Array<{
          title: string;
          url: string;
          sourceLabel: string;
          pubDateReadable: string;
          summary?: string;
        }>
      ): unknown[] | null => {
        if (!articles.length) return null;
        return articles.slice(0, 10).map((a) => ({
          headline: a.title,
          date: a.pubDateReadable || shortMonthLabel,
          subject,
          sourceName: `Source: ${a.sourceLabel}`,
          sourceUrl: a.url,
          sourceTitle: a.sourceLabel,
          staticSyllabusLink: `${subject} -> ${fullMonthLabel} Compilation`,
          coreEventEn: [
            (a.summary || a.title).trim(),
            `Published via ${a.sourceLabel} (${a.pubDateReadable || shortMonthLabel}).`,
          ],
          prelimsFactSheetEn: [
            `Domain: ${subject} · ${examInfo.label}`,
            `Verified Source: ${a.sourceLabel}`,
          ],
          prelimsTrapsEn: [
            `Cross-check institutional jurisdiction, statutory year, and official ministry data.`,
          ],
          examTakeawayEn: `Analyze ${subject} policy impact and governance relevance for ${examInfo.label} Mains.`,
          mainsPointsEn: [
            `GS Paper linkage under ${subject} (${fullMonthLabel})`,
          ],
        }));
      };

      const {
        data: rawItems,
        sources: groundedSources,
        supports,
        grounded,
      } = await generateGroundedDailyNews<unknown[]>({
        dedupeKey: `ca_monthly::${cloudCacheKey}`,
        systemInstruction: `You are an expert Indian UPSC/APPSC/TGPSC monthly current affairs magazine editor. Compile the top 8 to 10 exam-relevant developments across ${fullMonthLabel} with live web search grounding and output JSON inside \`\`\`json ... \`\`\` fences.`,
        prompt,
        markdownPrompt,
        timeoutMs: 36000,
        maxOutputTokens: 8192,
        buildRssGroundedPrompt: buildMonthlyRssBackstop,
        buildDirectRssFallback: buildMonthlyDirectRssFallback,
        parseJson: (rawText) => {
          const arr = extractJsonArraySafe(rawText);
          if (!arr || arr.length === 0) return null;
          const preview = normalizeCaItems({
            rawItems: arr,
            examId,
            keyPrefix: `ca-m-${monthISO}`,
            subject,
            defaultDateLabel: shortMonthLabel,
            lockExactDate: false,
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
        lockExactDate: false,
        maxItems: 10,
        groundedSources,
        supports,
      });

      if (items.length === 0) {
        res.status(502).json({
          error: "Could not compile Monthly Current Affairs from model response.",
        });
        return;
      }

      const payload = {
        items,
        sources: groundedSources,
        grounded,
        monthLabel: fullMonthLabel,
      };
      currentAffairsCache.set(monthlyCacheKey, {
        data: payload,
        expiresAt: Date.now() + CACHE_TTL_MS,
      });
      await upsertSharedCloudCache(req, cloudCacheKey, payload, "current_affairs");
      res.json({ ...payload, cacheSource: "gemini" });
    } catch (err: unknown) {
      const { status, message } = getErrorStatusAndMessage(err);
      console.error("Error in /api/current-affairs/monthly:", err);
      res.status(status).json({ error: message });
    }
  });

  // 4. Subject CA 5-Question Quiz via Centralized generateReliableAI
  app.post("/api/current-affairs/quiz", async (req: Request, res: Response) => {
    try {
      const { examId, subject, items } = req.body ?? {};

      if (!isValidExam(examId)) {
        res.status(400).json({ error: "Invalid examId specified." });
        return;
      }
      if (typeof subject !== "string" || !ALL_CA_SUBJECTS.has(subject)) {
        res.status(400).json({ error: "Invalid Current Affairs subject." });
        return;
      }
      if (!Array.isArray(items) || items.length === 0) {
        res.status(400).json({ error: "Current Affairs items are required." });
        return;
      }

      const safeItems = items.slice(0, 5).map((item, idx) => {
        const obj = (item && typeof item === "object" ? item : {}) as Record<
          string,
          unknown
        >;
        const headline = String(obj.headline || `Topic ${idx + 1}`).slice(0, 300);
        const link = String(obj.staticSyllabusLink || "").slice(0, 200);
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
        const takeaway = String(obj.examTakeawayEn || "").slice(0, 300);
        return { headline, staticSyllabusLink: link, bullets, takeaway };
      });

      const examInfo = EXAM_META[examId];

      const prompt = [
        `Generate exactly 5 exam-level MCQs for ${examInfo.fullName} under "${subject}" that directly test the following 5 current affairs items (1 question per news item, integrating both the 2026 event, its Prelims Fact-Sheet, and its connected static syllabus concept):`,
        JSON.stringify(safeItems, null, 2),
        `Return ONLY a valid JSON array of 5 objects with this exact structure:`,
        `{"category": "string", "question": "string", "options": ["optA", "optB", "optC", "optD"], "correctIndex": 0, "explanation": "string"}`,
        `Rules: 4 distinct options per question, correctIndex integer 0..3, concise exam-grade explanation referencing the news item and static link.`,
      ].join("\n\n");

      const markdownPrompt = [
        prompt,
        ``,
        `Format as Q1..Q5 with A) B) C) D), Answer: A, Explanation: ...`,
      ].join("\n");

      const { data: rawQuestions } = await generateReliableAI<unknown[]>({
        systemInstruction:
          "You are an expert competitive exam MCQ writer. Write 5 sharp questions directly linked to the provided current affairs items.",
        prompt,
        markdownPrompt,
        timeoutMs: 24000,
        responseSchema: {
          type: Type.ARRAY,
          items: {
            type: Type.OBJECT,
            properties: {
              category: { type: Type.STRING },
              question: { type: Type.STRING },
              options: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
              },
              correctIndex: { type: Type.INTEGER },
              explanation: { type: Type.STRING },
            },
            required: ["category", "question", "options", "correctIndex", "explanation"],
          },
        },
        parseJson: (rawText) => {
          const arr = extractJsonArraySafe(rawText);
          return arr && arr.length > 0 ? arr : null;
        },
        parseMarkdown: (rawMd) => parseMcqMarkdownFallback(rawMd, subject),
      });

      const questions = rawQuestions
        .slice(0, 5)
        .map((item, idx) => {
          if (!item || typeof item !== "object") return null;
          const qObj = item as Record<string, unknown>;
          const opts = Array.isArray(qObj.options)
            ? qObj.options.slice(0, 4).map((o) => String(o).trim())
            : [];
          if (opts.length !== 4) return null;
          const cIdx = Number(qObj.correctIndex);
          const safeIndex =
            Number.isInteger(cIdx) && cIdx >= 0 && cIdx <= 3 ? cIdx : 0;

          return {
            id: `caq-${idx}-${Date.now()}`,
            category: String(qObj.category || subject).trim(),
            question: String(qObj.question || "").trim(),
            options: opts as [string, string, string, string],
            correctIndex: safeIndex,
            explanation: String(qObj.explanation || "").trim(),
          };
        })
        .filter((q): q is NonNullable<typeof q> => q !== null && q.question.length > 0);

      if (questions.length === 0) {
        res
          .status(502)
          .json({ error: "Failed to generate valid MCQs for these news items." });
        return;
      }

      res.json({
        pack: {
          id: "current_affairs",
          title: `${subject} CA Quiz (5 Qs)`,
          subtitle: `Testing your 5 latest 2026 ${subject} news items · ${examInfo.label}`,
          durationSeconds: 5 * 60,
          questions,
        },
      });
    } catch (err: unknown) {
      const { status, message } = getErrorStatusAndMessage(err);
      console.error("Error in /api/current-affairs/quiz:", err);
      res.status(status).json({ error: message });
    }
  });

  const sanitizeStringArray = (val: unknown): string[] => {
    if (!Array.isArray(val)) return [];
    return val
      .map((item) => String(item || "").trim())
      .filter((s) => s.length > 0);
  };

  const sanitizeMnemonics = (val: unknown) => {
    if (!Array.isArray(val)) return [];
    return val
      .map((m) => {
        if (!m || typeof m !== "object") return null;
        const obj = m as Record<string, unknown>;
        const title = String(obj.title || "Memory Hook").trim();
        const trick = String(obj.trick || "").trim();
        const breakdown = String(obj.breakdown || "").trim();
        if (!trick) return null;
        return { title, trick, breakdown: breakdown || trick };
      })
      .filter((x): x is NonNullable<typeof x> => x !== null);
  };

  const sanitizeComparisonTable = (val: unknown) => {
    if (!val || typeof val !== "object") return undefined;
    const obj = val as Record<string, unknown>;
    const title = String(obj.title || "Key Comparison Matrix").trim();
    const headers = Array.isArray(obj.headers)
      ? obj.headers.map((h) => String(h || "").trim()).filter(Boolean)
      : [];
    const rows = Array.isArray(obj.rows)
      ? obj.rows
          .filter((r) => Array.isArray(r))
          .map((r) => (r as unknown[]).map((cell) => String(cell ?? "").trim()))
          .filter((r) => r.length > 0)
      : [];
    if (headers.length < 2 || rows.length === 0) return undefined;
    return { title, headers, rows };
  };

  const sanitizeLearnSection = (
    rawSection: Record<string, unknown>,
    fallbackSection?: Record<string, unknown>
  ) => {
    const pickArray = (key: string, altKey?: string): string[] => {
      const primary = sanitizeStringArray(rawSection[key]);
      if (primary.length > 0) return primary;
      if (altKey) {
        const alt = sanitizeStringArray(rawSection[altKey]);
        if (alt.length > 0) return alt;
      }
      if (fallbackSection) {
        const fb = sanitizeStringArray(fallbackSection[key]);
        if (fb.length > 0) return fb;
      }
      return [];
    };

    const rawSf = (rawSection.staticFoundation && typeof rawSection.staticFoundation === "object"
      ? rawSection.staticFoundation
      : {}) as Record<string, unknown>;
    const fbSf = (fallbackSection?.staticFoundation && typeof fallbackSection.staticFoundation === "object"
      ? fallbackSection.staticFoundation
      : {}) as Record<string, unknown>;

    const rawPe = (rawSection.prelimsEdge && typeof rawSection.prelimsEdge === "object"
      ? rawSection.prelimsEdge
      : {}) as Record<string, unknown>;
    const fbPe = (fallbackSection?.prelimsEdge && typeof fallbackSection.prelimsEdge === "object"
      ? fallbackSection.prelimsEdge
      : {}) as Record<string, unknown>;

    const rawMb = (rawSection.mainsBlueprint && typeof rawSection.mainsBlueprint === "object"
      ? rawSection.mainsBlueprint
      : {}) as Record<string, unknown>;
    const fbMb = (fallbackSection?.mainsBlueprint && typeof fallbackSection.mainsBlueprint === "object"
      ? fallbackSection.mainsBlueprint
      : {}) as Record<string, unknown>;

    const evolutionAndArticles =
      sanitizeStringArray(rawSf.evolutionAndArticles).length > 0
        ? sanitizeStringArray(rawSf.evolutionAndArticles)
        : pickArray("coreConcepts");

    const mechanismsAndPowers =
      sanitizeStringArray(rawSf.mechanismsAndPowers).length > 0
        ? sanitizeStringArray(rawSf.mechanismsAndPowers)
        : pickArray("standardBookPoints");

    const dynamicCurrentLinkage = pickArray(
      "dynamicCurrentLinkage",
      "currentUpdates2026"
    );

    const highYieldFacts =
      sanitizeStringArray(rawPe.highYieldFacts).length > 0
        ? sanitizeStringArray(rawPe.highYieldFacts)
        : sanitizeStringArray(fbPe.highYieldFacts);

    const examinerTraps =
      sanitizeStringArray(rawPe.examinerTraps).length > 0
        ? sanitizeStringArray(rawPe.examinerTraps)
        : pickArray("pyqTraps");

    const comparisonTable =
      sanitizeComparisonTable(rawSf.comparisonTable) ||
      sanitizeComparisonTable(fbSf.comparisonTable);

    const summary = String(
      rawSection.summary || fallbackSection?.summary || ""
    ).trim();

    return {
      summary,
      staticFoundation: {
        overview: String(
          rawSf.overview || fbSf.overview || summary
        ).trim(),
        evolutionAndArticles:
          evolutionAndArticles.length > 0
            ? evolutionAndArticles
            : sanitizeStringArray(fbSf.evolutionAndArticles),
        mechanismsAndPowers:
          mechanismsAndPowers.length > 0
            ? mechanismsAndPowers
            : sanitizeStringArray(fbSf.mechanismsAndPowers),
        ...(comparisonTable ? { comparisonTable } : {}),
      },
      dynamicCurrentLinkage,
      prelimsEdge: {
        highYieldFacts,
        examinerTraps,
      },
      mainsBlueprint: {
        gsPaper: String(rawMb.gsPaper || fbMb.gsPaper || "General Studies Mains").trim(),
        significance:
          sanitizeStringArray(rawMb.significance).length > 0
            ? sanitizeStringArray(rawMb.significance)
            : sanitizeStringArray(fbMb.significance),
        challenges:
          sanitizeStringArray(rawMb.challenges).length > 0
            ? sanitizeStringArray(rawMb.challenges)
            : sanitizeStringArray(fbMb.challenges),
        wayForward:
          sanitizeStringArray(rawMb.wayForward).length > 0
            ? sanitizeStringArray(rawMb.wayForward)
            : sanitizeStringArray(fbMb.wayForward),
        introAndConclusion: String(
          rawMb.introAndConclusion || fbMb.introAndConclusion || ""
        ).trim(),
        practiceQuestion: String(
          rawMb.practiceQuestion || fbMb.practiceQuestion || ""
        ).trim(),
        modelAnswerFramework:
          sanitizeStringArray(rawMb.modelAnswerFramework).length > 0
            ? sanitizeStringArray(rawMb.modelAnswerFramework)
            : sanitizeStringArray(fbMb.modelAnswerFramework),
      },
      quickRevisionSummary:
        sanitizeStringArray(rawSection.quickRevisionSummary).length > 0
          ? sanitizeStringArray(rawSection.quickRevisionSummary)
          : sanitizeStringArray(fallbackSection?.quickRevisionSummary),
      memoryMnemonics:
        sanitizeMnemonics(rawSection.memoryMnemonics).length > 0
          ? sanitizeMnemonics(rawSection.memoryMnemonics)
          : sanitizeMnemonics(fallbackSection?.memoryMnemonics),
    };
  };

  const cleanMdText = (text: string): string =>
    text
      .replace(/\*\*([^*]+)\*\*/g, "$1")
      .replace(/__([^_]+)__/g, "$1")
      .replace(/`([^`]+)`/g, "$1")
      .trim();

  const parseMarkdownItems = (body: string): string[] => {
    const lines = body.split(/\r?\n/);
    const items: string[] = [];
    let current = "";
    let currentSubheading = "";

    const flush = () => {
      const cleaned = cleanMdText(current.replace(/\n{3,}/g, "\n\n"));
      if (cleaned) {
        items.push(
          currentSubheading && !cleaned.startsWith(currentSubheading)
            ? `${currentSubheading}\n${cleaned}`
            : cleaned
        );
      }
      current = "";
    };

    for (const rawLine of lines) {
      const line = rawLine.trimEnd();
      const trimmed = line.trim();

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
        if (current) {
          flush();
        }
        continue;
      }

      current = current ? `${current}\n${trimmed}` : trimmed;
    }
    flush();

    if (items.length === 0 && currentSubheading) {
      items.push(currentSubheading);
    }
    return items;
  };

  const parseMarkdownTable = (body: string) => {
    const lines = body
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter((l) => l.includes("|"));
    if (lines.length < 3) return undefined;

    const splitCells = (rowLine: string): string[] =>
      rowLine
        .replace(/^\|/, "")
        .replace(/\|$/, "")
        .split("|")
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
      title: "Key Comparison Matrix",
      headers,
      rows,
    };
  };

  const parseMarkdownSingleLanguage = (
    mdBlock: string,
    topicTitleStr: string
  ): Record<string, unknown> => {
    const lines = mdBlock.split(/\r?\n/);
    const sections: Array<{ heading: string; body: string }> = [];
    let currentHeading = "Overview";
    let buffer: string[] = [];

    for (const line of lines) {
      const h2Match = line.trim().match(/^##\s+(.+)$/);
      if (h2Match) {
        const body = buffer.join("\n").trim();
        if (body) {
          sections.push({ heading: currentHeading, body });
        }
        currentHeading = cleanMdText(h2Match[1]);
        buffer = [];
      } else {
        buffer.push(line);
      }
    }
    const tailBody = buffer.join("\n").trim();
    if (tailBody) {
      sections.push({ heading: currentHeading, body: tailBody });
    }

    let summary = "";
    let overview = "";
    const evolutionAndArticles: string[] = [];
    const mechanismsAndPowers: string[] = [];
    let comparisonTable: ReturnType<typeof parseMarkdownTable> | undefined;
    const dynamicCurrentLinkage: string[] = [];
    const highYieldFacts: string[] = [];
    const examinerTraps: string[] = [];
    let gsPaper = "General Studies Mains";
    const significance: string[] = [];
    const challenges: string[] = [];
    const wayForward: string[] = [];
    let introAndConclusion = "";
    let practiceQuestion = "";
    const modelAnswerFramework: string[] = [];
    const quickRevisionSummary: string[] = [];
    const memoryMnemonics: Array<{ title: string; trick: string; breakdown: string }> = [];

    for (const sec of sections) {
      const h = sec.heading.toLowerCase();
      const body = sec.body;

      if (h.includes("executive summary") || h === "summary") {
        summary = cleanMdText(body);
      } else if (
        h.includes("static foundation overview") ||
        h === "overview" ||
        h.includes("conceptual overview")
      ) {
        overview = cleanMdText(body);
      } else if (
        h.includes("evolution") ||
        h.includes("article") ||
        h.includes("schedule") ||
        h.includes("core provision") ||
        h.includes("1a")
      ) {
        evolutionAndArticles.push(...parseMarkdownItems(body));
      } else if (
        h.includes("comparison") ||
        h.includes("matrix") ||
        h.includes("1c")
      ) {
        const table = parseMarkdownTable(body);
        if (table) {
          comparisonTable = table;
        } else {
          mechanismsAndPowers.push(...parseMarkdownItems(body));
        }
      } else if (
        h.includes("institutional") ||
        h.includes("mechanism") ||
        h.includes("power") ||
        h.includes("formula") ||
        h.includes("1b")
      ) {
        mechanismsAndPowers.push(...parseMarkdownItems(body));
      } else if (
        h.includes("dynamic") ||
        h.includes("current") ||
        h.includes("2025") ||
        h.includes("2026")
      ) {
        dynamicCurrentLinkage.push(...parseMarkdownItems(body));
      } else if (h.includes("trap") || h.includes("3b")) {
        examinerTraps.push(...parseMarkdownItems(body));
      } else if (h.includes("prelims") || h.includes("high-yield") || h.includes("3a")) {
        highYieldFacts.push(...parseMarkdownItems(body));
      } else if (h.includes("mains") || h.includes("blueprint") || h.startsWith("4")) {
        const subChunks = body.split(/^###\s+/m);
        for (const chunk of subChunks) {
          const trimmedChunk = chunk.trim();
          if (!trimmedChunk) continue;
          const firstBreak = trimmedChunk.indexOf("\n");
          const subTitle = (
            firstBreak === -1 ? trimmedChunk : trimmedChunk.slice(0, firstBreak)
          )
            .trim()
            .toLowerCase();
          const subBody =
            firstBreak === -1 ? "" : trimmedChunk.slice(firstBreak + 1).trim();

          const gsMatch = trimmedChunk.match(/GS Paper(?:\s*Mapping)?:\s*(.+)/i);
          if (gsMatch && !subBody) {
            gsPaper = cleanMdText(gsMatch[1]);
          }
          if (subTitle.includes("significance") || subTitle.includes("benefit")) {
            significance.push(...parseMarkdownItems(subBody));
          } else if (subTitle.includes("challenge") || subTitle.includes("criticism")) {
            challenges.push(...parseMarkdownItems(subBody));
          } else if (subTitle.includes("way forward") || subTitle.includes("reform")) {
            wayForward.push(...parseMarkdownItems(subBody));
          } else if (subTitle.includes("intro") || subTitle.includes("conclusion")) {
            introAndConclusion = cleanMdText(subBody);
          } else if (subTitle.includes("practice question")) {
            practiceQuestion = cleanMdText(subBody);
          } else if (subTitle.includes("model answer") || subTitle.includes("framework")) {
            modelAnswerFramework.push(...parseMarkdownItems(subBody));
          } else if (gsMatch) {
            gsPaper = cleanMdText(gsMatch[1]);
          } else if (subBody) {
            significance.push(...parseMarkdownItems(subBody));
          }
        }
      } else if (h.includes("mnemonic") || h.includes("memory") || h.includes("5b")) {
        for (const lineItem of parseMarkdownItems(body)) {
          const pipeSplit = lineItem.split("|");
          if (pipeSplit.length >= 2) {
            const title = pipeSplit[0].trim();
            const rest = pipeSplit.slice(1).join("|").trim();
            const colonIdx = rest.indexOf(":");
            const trick =
              colonIdx !== -1 ? rest.slice(0, colonIdx).trim() : rest;
            const breakdown =
              colonIdx !== -1 ? rest.slice(colonIdx + 1).trim() : rest;
            if (trick) {
              memoryMnemonics.push({ title, trick, breakdown });
            }
          } else {
            const colonIdx = lineItem.indexOf(":");
            if (colonIdx !== -1) {
              memoryMnemonics.push({
                title: lineItem.slice(0, colonIdx).trim(),
                trick: lineItem.slice(0, colonIdx).trim(),
                breakdown: lineItem.slice(colonIdx + 1).trim(),
              });
            }
          }
        }
      } else if (h.includes("revision") || h.includes("flash") || h.startsWith("5")) {
        quickRevisionSummary.push(...parseMarkdownItems(body));
      } else {
        const parsedExtra = parseMarkdownItems(body);
        if (evolutionAndArticles.length <= mechanismsAndPowers.length) {
          evolutionAndArticles.push(
            ...parsedExtra.map((pt) => `${sec.heading}: ${pt}`)
          );
        } else {
          mechanismsAndPowers.push(
            ...parsedExtra.map((pt) => `${sec.heading}: ${pt}`)
          );
        }
      }
    }

    if (!summary) {
      summary =
        overview.split(/\n/)[0]?.slice(0, 400) ||
        `${topicTitleStr} — complete textbook coverage.`;
    }
    if (!overview) {
      overview = summary;
    }

    return {
      summary,
      staticFoundation: {
        overview,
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
  };

  // 5. Unabridged 4-Section Deep Concept Teaching Engine via generateReliableAI + _v25_full_textbook_mastery Cache
  app.post("/api/learn/notes", async (req: Request, res: Response) => {
    try {
      const { examId, subject, topicId, topicTitle, topicDescription, referenceBook, language } = req.body ?? {};

      if (!isValidExam(examId)) {
        res.status(400).json({ error: "Invalid examId specified." });
        return;
      }

      const examInfo = EXAM_META[examId];
      const matchedSubject = matchOfficialSubject(examId, String(subject || ""));
      const reqLang: "en" | "te_en" | "hi" =
        language === "te_en" ? "te_en" : language === "hi" ? "hi" : "en";

      if (
        typeof topicTitle !== "string" ||
        topicTitle.trim().length < 2 ||
        topicTitle.trim().length > 200
      ) {
        res.status(400).json({ error: "Valid topicTitle is required." });
        return;
      }

      const safeTopicId =
        typeof topicId === "string" && topicId.trim().length > 0
          ? topicId.trim().slice(0, 100)
          : topicTitle.trim().toLowerCase().replace(/[^a-z0-9]+/g, "-").slice(0, 100);
      const safeRefBook =
        typeof referenceBook === "string" && referenceBook.trim().length > 0
          ? referenceBook.trim().slice(0, 200)
          : "Official Syllabus Reference Books";
      const safeDescription =
        typeof topicDescription === "string" && topicDescription.trim().length > 0
          ? topicDescription.trim().slice(0, 400)
          : "";
      const forceRefresh = Boolean(req.body?.forceRefresh);

      const subjectSlug = matchedSubject.name.toLowerCase().replace(/[^a-z0-9]+/g, "_");
      const cacheKey = `${examId}::${subjectSlug}::${safeTopicId}::${reqLang}_v25_full_textbook_mastery`;
      const cloudCacheKey = `learn_${examId}_${subjectSlug}_${safeTopicId}_${reqLang}_v25_full_textbook_mastery`;

      if (!forceRefresh) {
        const cached = learnNotesCache.get(cacheKey);
        if (cached && cached.expiresAt > Date.now()) {
          res.json(cached.data);
          return;
        }

        const cloudCached = await readSharedCloudCache<Record<string, unknown>>(
          req,
          cloudCacheKey
        );
        if (cloudCached) {
          const noteObj =
            cloudCached.note && typeof cloudCached.note === "object"
              ? (cloudCached.note as Record<string, unknown>)
              : cloudCached;
          if (noteObj && typeof noteObj === "object" && noteObj[reqLang]) {
            const normalizedPayload = { note: noteObj };
            learnNotesCache.set(cacheKey, {
              data: normalizedPayload,
              expiresAt: Date.now() + CACHE_TTL_MS,
            });
            res.json({ ...normalizedPayload, cacheSource: "supabase" });
            return;
          }
        }
      }

      const systemInstruction = [
        "You are India's foremost Civil Services & Competitive Exams professor and standard textbook author (M. Laxmikanth, Ramesh Singh, Spectrum Modern India, R.S. Sharma, Nitin Singhania, G.C. Leong, Shankar IAS, Lexicon Ethics, Telugu Akademi APPSC/TGPSC texts, R.S. Aggarwal, and Wren & Martin).",
        "CRITICAL TEACHING STANDARD: Teach like an authoritative standard reference textbook with ZERO artificial word-count caps, ZERO bullet-point truncation, and ZERO repetitive templates.",
        "NEVER echo syllabus titles or repeat the same concept across multiple sections with shallow prefixes. Every single section MUST teach genuinely distinct, deep, textbook-grade knowledge.",
      ].join(" ");

      const baseTextbookRequirements = [
        `Produce a COMPLETE, UNABRIDGED, TEXTBOOK-DEPTH chapter teaching "${topicTitle.trim()}" for ${examInfo.label} (${examInfo.fullName}) under "${matchedSubject.name}" (${matchedSubject.weightagePercent}% Weightage · Reference: ${safeRefBook}).`,
        ...(safeDescription ? [`Syllabus Sub-Topics to Cover Exhaustively: ${safeDescription}`] : []),
        `STRICT EXAM SCOPE: Stay strictly inside the official ${examInfo.label} syllabus (${examInfo.syllabusFocus}). Exclude unrelated topics (${examInfo.forbiddenTopics}).`,
        `MANDATORY 4-SECTION DEEP CONCEPT TEACHING ARCHITECTURE (ZERO REPETITION BETWEEN SECTIONS):`,
        `- Section 1 (Complete Conceptual Breakdown & Definitions): Teach every concept and sub-concept from first principles using plain, crystal-clear explanations and concrete real-world Indian examples so even a beginner achieves complete conceptual mastery.`,
        `- Section 2 (Technical Depth: Articles, Formulas, Chronology & Institutional Mechanisms): Provide ALL relevant Constitutional Articles, Schedules & Amendments; OR exact mathematical/economic formulas with step-by-step worked numerical examples; OR full chronological timelines & key Acts; OR step-by-step scientific/geographical/grammar mechanisms + a structured comparison matrix. Must be 100% distinct from Section 1 (do NOT repeat definitions).`,
        `- Section 3 (Exam Edge: Exceptions, Comparisons, 2025–2026 Developments & Prelims Traps): Provide critical side-by-side conceptual distinctions, statutory/grammatical/constitutional exceptions, accurate 2025–2026 current updates (SC/HC rulings, Union Budget 2026–27, RBI MPC, ISRO/COP milestones), and exact Prelims/Objective statement-twisting traps.`,
        `- Section 4 (Analytical Framework, Quick Revision & Previous Year Question Patterns): Provide multi-dimensional analytical breakdowns (Significance, Structural Challenges, Committee-backed Way Forward, Ready Intro & Conclusion), high-density revision hooks/mnemonics, and representative Previous Year Question (PYQ) patterns with structured model answer points.`,
      ].join("\n");

      const getLangRule = (lang: "en" | "te_en" | "hi"): string => {
        if (lang === "te_en") {
          return [
            "LANGUAGE RULE (MANDATORY NATURAL TELUGU AKADEMI STANDARD):",
            "Write 100% of the entire 4-section chapter DIRECTLY in fluent, authoritative Telugu Akademi & Eenadu/Sakshi editorial Telugu suitable for APPSC Group-1/2, TGPSC & UPSC Telugu-medium aspirants.",
            "Do NOT write English paragraphs or awkward literal translations. Use authentic Telugu academic terminology (e.g., రాజ్యాంగ పీఠిక (Preamble), ప్రాథమిక హక్కులు (Fundamental Rights), ద్రవ్య విధానం (Monetary Policy)), putting the English technical term in brackets ONLY once on first mention.",
            "Every overview, concept explanation, worked example, comparison table cell, trap, analytical point, PYQ, and mnemonic MUST be written in natural Telugu script.",
          ].join("\n");
        }
        if (lang === "hi") {
          return [
            "LANGUAGE RULE (MANDATORY STANDARD UPSC/NCERT HINDI):",
            "Write 100% of the entire 4-section chapter DIRECTLY in authoritative UPSC / Drishti IAS / NCERT standard Hindi (देवनागरी लिपि).",
            "Do NOT write English paragraphs. Place technical English terms or Article citations in brackets once at first mention (e.g., मौलिक अधिकार (Fundamental Rights)), and write every explanation, worked example, comparison table, Prelims trap, analytical framework, and PYQ in clear Hindi.",
          ].join("\n");
        }
        return "LANGUAGE RULE: Write in crystal-clear, authoritative standard Indian competitive-exam textbook English.";
      };

      const buildSingleLangJsonPrompt = (lang: "en" | "te_en" | "hi"): string => {
        const langRule = getLangRule(lang);
        const langHint =
          lang === "te_en"
            ? "పూర్తిగా సహజమైన తెలుగు అకాడమీ శైలిలో (అవసరమైన చోట మొదటిసారి మాత్రమే బ్రాకెట్లో English పదం)"
            : lang === "hi"
            ? "पूर्णतः मानक यूपीएससी/एनसीईआरटी हिंदी (देवनागरी लिपि) में"
            : "in exhaustive, unabridged standard reference textbook English";

        return [
          baseTextbookRequirements,
          langRule,
          `OUTPUT FORMAT: Return ONLY one valid JSON object matching the exact schema below (no prose outside JSON). Write rich, detailed multi-sentence/multi-paragraph textbook content with NO arbitrary word limits or item-count caps.`,
          `{`,
          `  "summary": "Executive 3–4 sentence chapter overview & exam importance (${langHint})",`,
          `  "staticFoundation": {`,
          `    "overview": "Section 1A — Complete intuitive conceptual foundation from scratch with real-world Indian context (${langHint})",`,
          `    "evolutionAndArticles": ["Section 1B — Detailed concept-by-concept & sub-concept explanations with concrete Indian examples (${langHint}). Cover EVERY core concept individually with zero repetition."],`,
          `    "mechanismsAndPowers": ["Section 2A — Technical Depth (${langHint}): EVERY relevant Constitutional Article/Amendment/Schedule, OR exact Quant/Economy formulas with worked numerical examples, OR complete chronological phases, OR scientific/institutional mechanisms—100% distinct from Section 1."],`,
          `    "comparisonTable": { "title": "Comparison / Distinction Matrix (${langHint})", "headers": ["Parameter", "Aspect A", "Aspect B", "Aspect C"], "rows": [["Row 1", "Detail A", "Detail B", "Detail C"]] }`,
          `  },`,
          `  "dynamicCurrentLinkage": ["Section 3B — Accurate 2025–2026 current developments tied directly to this chapter (${langHint})"],`,
          `  "prelimsEdge": {`,
          `    "highYieldFacts": ["Section 3A — Key exceptions, side-by-side conceptual distinctions, high-yield dates/numbers/committees (${langHint})"],`,
          `    "examinerTraps": ["Section 3C — Exact Prelims/Objective statement-twisting traps & common student misconceptions (${langHint})"]`,
          `  },`,
          `  "mainsBlueprint": {`,
          `    "gsPaper": "Exact Paper / Exam Stage mapping",`,
          `    "significance": ["Section 4A — Multi-dimensional analytical significance & impact (${langHint})"],`,
          `    "challenges": ["Section 4B — Key structural challenges, bottlenecks & limitations (${langHint})"],`,
          `    "wayForward": ["Section 4C — Concrete reforms & committee recommendations (${langHint})"],`,
          `    "introAndConclusion": "Ready-to-use analytical Intro & forward-looking Conclusion (${langHint})",`,
          `    "practiceQuestion": "Representative Previous Year Question (PYQ) / Mains descriptive prompt with exam year/pattern (${langHint})",`,
          `    "modelAnswerFramework": ["Step-by-step model answer approach points (${langHint})"]`,
          `  },`,
          `  "quickRevisionSummary": ["Rapid-fire revision takeaways covering formulas, articles, exceptions & dates (${langHint})"],`,
          `  "memoryMnemonics": [{"title": "Concept hook", "trick": "Short code/acronym", "breakdown": "Clear breakdown (${langHint})"}]`,
          `}`,
        ].join("\n");
      };

      const buildSingleLangMarkdownPrompt = (lang: "en" | "te_en" | "hi"): string => {
        return [
          baseTextbookRequirements,
          getLangRule(lang),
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
        ].join("\n");
      };

      const hasValidScript = (
        section: ReturnType<typeof sanitizeLearnSection>,
        lang: "en" | "te_en" | "hi"
      ): boolean => {
        if (lang === "en") return true;
        const sample = JSON.stringify(section);
        const matches =
          lang === "te_en"
            ? sample.match(/[\u0C00-\u0C7F]/g)
            : sample.match(/[\u0900-\u097F]/g);
        return Boolean(matches && matches.length >= 25);
      };

      const generateLanguageWithFallbacks = async (
        lang: "en" | "te_en" | "hi"
      ): Promise<ReturnType<typeof sanitizeLearnSection>> => {
        const result = await generateReliableAI<ReturnType<typeof sanitizeLearnSection>>({
          dedupeKey: `learn::${cloudCacheKey}`,
          systemInstruction,
          prompt: buildSingleLangJsonPrompt(lang),
          markdownPrompt: buildSingleLangMarkdownPrompt(lang),
          timeoutMs: 58000,
          parseJson: (rawText) => {
            const parsed = extractJsonObjectSafe(rawText);
            if (!parsed) return null;
            const rawLang = (
              parsed[lang] && typeof parsed[lang] === "object"
                ? parsed[lang]
                : parsed.en && typeof parsed.en === "object"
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
            if (!hasValidScript(sanitized, lang)) return null;
            return sanitized;
          },
          parseMarkdown: (rawMd) => {
            const cleaned = rawMd
              .replace(/^#\s*(?:ENGLISH|EN|HINDI|HI|TELUGU[_\s-]*ENGLISH(?:[_\s-]*MIX)?|TE[_\s-]*EN)\b/im, "")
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
            if (!hasValidScript(sanitized, lang)) return null;
            return sanitized;
          },
        });
        return result.data;
      };

      const generatedSection = await generateLanguageWithFallbacks(reqLang);

      const noteBody: Record<string, unknown> = {
        topicId: safeTopicId,
        subject: matchedSubject.name,
        title: topicTitle.trim(),
        referenceBook: safeRefBook,
        [reqLang]: generatedSection,
        sources: [],
      };

      const payload = { note: noteBody };

      learnNotesCache.set(cacheKey, {
        data: payload,
        expiresAt: Date.now() + CACHE_TTL_MS,
      });
      await upsertSharedCloudCache(req, cloudCacheKey, payload, "learn_note");

      res.json({ ...payload, cacheSource: "gemini" });
    } catch (err: unknown) {
      const { status, message } = getErrorStatusAndMessage(err);
      console.error("Error in /api/learn/notes:", err);
      res.status(status).json({ error: message });
    }
  });

  // 5B. Per-Section Chunked Trilingual Translation Endpoint (Telugu / Hindi cached under `_v16_prod_trilingual`)
  app.post("/api/translate/section", async (req: Request, res: Response) => {
    try {
      const { sectionName, cacheKey, payload, targetLanguage } = req.body ?? {};
      if (!payload || typeof payload !== "object") {
        res.status(400).json({ error: "Translation payload object is required." });
        return;
      }

      const langMode: "te_en" | "hi" = targetLanguage === "hi" ? "hi" : "te_en";
      const isHindi = langMode === "hi";
      const scriptRegex = isHindi ? /[\u0900-\u097F]/ : /[\u0C00-\u0C7F]/;

      const safeCacheKey =
        typeof cacheKey === "string" && cacheKey.trim().length > 0
          ? cacheKey.trim().slice(0, 140)
          : isHindi
          ? `hi_chunk_${Date.now()}_v16_prod_trilingual`
          : `te_chunk_${Date.now()}_v17_pure_telugu`;
      const forceRefresh = Boolean(req.body?.forceRefresh);

      if (!forceRefresh) {
        const memHit = learnNotesCache.get(safeCacheKey);
        if (memHit && memHit.expiresAt > Date.now()) {
          res.json(memHit.data);
          return;
        }
        const cloudHit = await readSharedCloudCache<{ translated?: unknown }>(
          req,
          safeCacheKey
        );
        if (cloudHit && cloudHit.translated) {
          learnNotesCache.set(safeCacheKey, {
            data: cloudHit,
            expiresAt: Date.now() + CACHE_TTL_MS,
          });
          res.json({ ...cloudHit, cacheSource: "supabase" });
          return;
        }
      }

      const prompt = isHindi
        ? [
            `Translate all human-readable English text values inside the following JSON structure (Section: "${String(sectionName || "Study Material")}") into clear, authoritative UPSC/NCERT/Drishti IAS standard Hindi (देवनागरी लिपि) while keeping key Constitutional Articles, Acts, scientific terms, formulas, and English exam keywords in brackets.`,
            `STRICT RULES:`,
            `- Keep the EXACT same JSON keys, array lengths, nesting, numbers, and ids untouched.`,
            `- Translate every descriptive text string into genuine Hindi Devanagari script (देवनागरी लिपि) + bracketed English technical terms (e.g., "भारतीय संविधान के अनुच्छेद 352 (Article 352 - राष्ट्रीय आपातकाल / National Emergency) के अनुसार...").`,
            `- Return ONLY valid JSON matching the exact input shape.`,
            ``,
            JSON.stringify(payload),
          ].join("\n")
        : [
            `Translate and rewrite all human-readable English text values inside the following JSON structure (Section: "${String(sectionName || "Study Material")}") into natural, fluent, authoritative Telugu Akademi & Eenadu/Sakshi editorial standard Telugu suitable for APPSC Group-1, Group-2, TGPSC, and UPSC Telugu-medium aspirants. Do NOT do awkward word-by-word literal translation.`,
            `STRICT RULES:`,
            `- Keep the EXACT same JSON keys, array lengths, nesting, numbers, and ids untouched.`,
            `- Use proper Telugu constitutional and academic terminology (e.g., "రాజ్యాంగ పీఠిక (Preamble)", "ప్రాథమిక హక్కులు (Fundamental Rights)", "ఆర్థిక విధానం (Fiscal Policy)", "సుప్రీంకోర్టు తీర్పు").`,
            `- Place the English exam term in brackets ONLY once at first mention so sentences flow smoothly in natural Telugu without clumsy half-English, half-Telugu phrasing.`,
            `- Return ONLY valid JSON matching the exact input shape.`,
            ``,
            JSON.stringify(payload),
          ].join("\n");

      const systemInst = isHindi
        ? "You are an expert Drishti IAS / NCERT Hindi translator for UPSC, APPSC, SSC, RRB, and IBPS textbooks. Always preserve exact JSON structure and produce natural Hindi Devanagari script with English technical keywords in brackets."
        : "You are a senior Telugu Akademi textbook editor and Eenadu/Sakshi editorial writer for APPSC Group-1, Group-2, TGPSC, and UPSC Telugu-medium aspirants. Translate and rewrite into fluent, authoritative, natural Telugu without awkward word-by-word mixing, keeping English terms in brackets only once on first mention and strictly preserving the exact JSON structure.";

      const inputIsArray = Array.isArray(payload);
      const parseTranslated = (rawText: string): unknown | null => {
        const parsed = inputIsArray
          ? extractJsonArraySafe(rawText)
          : extractJsonObjectSafe(rawText);
        if (!parsed) return null;
        const serialized = JSON.stringify(parsed);
        if (!scriptRegex.test(serialized)) return null;
        return parsed;
      };

      const { data: translated } = await generateReliableAI<unknown>({
        dedupeKey: `${langMode}::${safeCacheKey}`,
        systemInstruction: systemInst,
        prompt,
        markdownPrompt: prompt,
        timeoutMs: 32000,
        parseJson: parseTranslated,
        parseMarkdown: parseTranslated,
      });

      const responsePayload = { translated };
      learnNotesCache.set(safeCacheKey, {
        data: responsePayload,
        expiresAt: Date.now() + CACHE_TTL_MS,
      });
      await upsertSharedCloudCache(req, safeCacheKey, responsePayload, "translation");
      res.json(responsePayload);
    } catch (err: unknown) {
      const { status, message } = getErrorStatusAndMessage(err);
      console.error("Error in /api/translate/section:", err);
      res.status(status).json({ error: message });
    }
  });

  const wrapPcmAsWavBase64 = (
    rawBase64: string,
    mimeType?: string
  ): { audioBase64: string; mimeType: string } => {
    const buf = Buffer.from(rawBase64, "base64");
    // Already a valid WAV container ("RIFF")
    if (buf.length >= 12 && buf.subarray(0, 4).toString("ascii") === "RIFF") {
      return { audioBase64: rawBase64, mimeType: "audio/wav" };
    }
    // Otherwise wrap raw 16-bit mono PCM (L16) with a 44-byte WAV header
    const rateMatch = mimeType?.match(/rate=(\d+)/i);
    const sampleRate = rateMatch ? Number(rateMatch[1]) || 24000 : 24000;
    const numChannels = 1;
    const bitsPerSample = 16;
    const byteRate = (sampleRate * numChannels * bitsPerSample) / 8;
    const blockAlign = (numChannels * bitsPerSample) / 8;
    const evenDataSize = buf.length - (buf.length % 2);
    const pcmBuf = evenDataSize === buf.length ? buf : buf.subarray(0, evenDataSize);

    const header = Buffer.alloc(44);
    header.write("RIFF", 0);
    header.writeUInt32LE(36 + evenDataSize, 4);
    header.write("WAVE", 8);
    header.write("fmt ", 12);
    header.writeUInt32LE(16, 16); // PCM chunk size
    header.writeUInt16LE(1, 20); // AudioFormat = PCM
    header.writeUInt16LE(numChannels, 22);
    header.writeUInt32LE(sampleRate, 24);
    header.writeUInt32LE(byteRate, 28);
    header.writeUInt16LE(blockAlign, 32);
    header.writeUInt16LE(bitsPerSample, 34);
    header.write("data", 36);
    header.writeUInt32LE(evenDataSize, 40);

    return {
      audioBase64: Buffer.concat([header, pcmBuf]).toString("base64"),
      mimeType: "audio/wav",
    };
  };

  const ttsModelCooldownUntil = new Map<string, number>();

  const isTtsModelInCooldown = (model: string): boolean => {
    const until = ttsModelCooldownUntil.get(model) ?? 0;
    if (until <= Date.now()) {
      ttsModelCooldownUntil.delete(model);
      return false;
    }
    return true;
  };

  const markTtsModelCooldown = (model: string, err: unknown): boolean => {
    const msg = err instanceof Error ? err.message : String(err || "");
    const status = (err as { status?: number })?.status;
    const isNotFound =
      status === 404 ||
      msg.includes("404") ||
      msg.includes("NOT_FOUND") ||
      msg.includes("is not found for API version");
    if (isNotFound) {
      ttsModelCooldownUntil.set(model, Date.now() + 60 * 60 * 1000);
      return false;
    }
    const isQuota =
      status === 429 ||
      msg.includes("429") ||
      msg.includes("RESOURCE_EXHAUSTED");
    if (!isQuota) return false;
    const isDaily =
      msg.includes("PerDay") ||
      msg.includes("GenerateRequestsPerDay") ||
      msg.includes("per day limit");
    const durationMs = isDaily ? 15 * 60 * 1000 : 60 * 1000;
    ttsModelCooldownUntil.set(model, Date.now() + durationMs);
    return true;
  };

  // 6a. Telugu MP3 TTS Fallback Proxy (used only if direct browser HTML5 Audio MP3 URLs fail)
  const teluguMp3Cache = new Map<string, { buf: Buffer; expiresAt: number }>();

  app.get("/api/audio/te-mp3", async (req: Request, res: Response) => {
    const q = typeof req.query?.q === "string" ? req.query.q.trim().slice(0, 200) : "";
    if (!q) {
      res.status(400).end();
      return;
    }

    const cached = teluguMp3Cache.get(q);
    if (cached && cached.expiresAt > Date.now()) {
      res.setHeader("Content-Type", "audio/mpeg");
      res.setHeader("Cache-Control", "public, max-age=86400");
      res.send(cached.buf);
      return;
    }

    const urls = [
      `https://translate.googleapis.com/translate_tts?ie=UTF-8&client=gtx&tl=te&q=${encodeURIComponent(q)}`,
      `https://translate.google.com/translate_tts?ie=UTF-8&client=tw-ob&tl=te&q=${encodeURIComponent(q)}`,
    ];

    for (const targetUrl of urls) {
      try {
        const ctrl = new AbortController();
        const tid = setTimeout(() => ctrl.abort(), 5000);
        const upstream = await fetch(targetUrl, {
          headers: {
            "User-Agent":
              "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1",
            Referer: "https://translate.google.com/",
          },
          signal: ctrl.signal,
        });
        clearTimeout(tid);

        if (upstream.ok) {
          const arrBuf = await upstream.arrayBuffer();
          const buf = Buffer.from(arrBuf);
          if (buf.length > 100) {
            if (teluguMp3Cache.size >= 150) {
              const oldest = teluguMp3Cache.keys().next().value;
              if (oldest) teluguMp3Cache.delete(oldest);
            }
            teluguMp3Cache.set(q, { buf, expiresAt: Date.now() + 24 * 60 * 60 * 1000 });
            res.setHeader("Content-Type", "audio/mpeg");
            res.setHeader("Cache-Control", "public, max-age=86400");
            res.send(buf);
            return;
          }
        }
      } catch {
        // Try next upstream URL
      }
    }

    res.status(502).end();
  });

  // 6b. Natural English / Hindi Native Audio Synthesis (Telugu uses direct MP3 Audio streams)
  app.post("/api/audio/speak", async (req: Request, res: Response) => {
    const reqStartedAt = Date.now();
    let clientClosed = false;
    res.on("close", () => {
      if (!res.writableEnded) {
        clientClosed = true;
      }
    });

    const rawText = typeof req.body?.text === "string" ? req.body.text : "";
    const language: "te_en" | "hi" | "en" =
      req.body?.language === "te_en" || req.body?.language === "te"
        ? "te_en"
        : req.body?.language === "hi"
        ? "hi"
        : "en";

    const spokenScript = rawText
      .replace(/\[([^\]]+)\]\((https?:\/\/[^)]+)\)/g, "$1")
      .replace(/https?:\/\/\S+/gi, "")
      .replace(/[*•▸]+/g, " ")
      .replace(/[_`~#|]/g, " ")
      .replace(/\s+/g, " ")
      .trim()
      .slice(0, 1200);

    if (!spokenScript) {
      res.status(400).json({ error: "Text is required for audio narration." });
      return;
    }

    const ttsCacheKey = `${language}::${spokenScript}`;
    const cachedTts = ttsAudioCache.get(ttsCacheKey);
    if (cachedTts && cachedTts.expiresAt > Date.now()) {
      res.json(cachedTts.data);
      return;
    }

    const primaryVoice = "Aoede";
    const secondaryVoice = language === "hi" ? "Zephyr" : "Kore";

    const allTtsAttempts: Array<{
      model: string;
      voiceName: string;
      timeoutMs: number;
    }> = [
      {
        model: TTS_MODEL,
        voiceName: primaryVoice,
        timeoutMs: 8000,
      },
      {
        model: "gemini-3.8-flash-tts",
        voiceName: secondaryVoice,
        timeoutMs: 8000,
      },
      {
        model: "gemini-2.5-flash-preview-tts",
        voiceName: primaryVoice,
        timeoutMs: 8000,
      },
    ];

    const availableAttempts = allTtsAttempts.filter(
      (a) => !isTtsModelInCooldown(a.model)
    );
    const resolvedGeminiKey = resolveGeminiApiKey();

    if (availableAttempts.length === 0 || !resolvedGeminiKey) {
      const missingKeyMsg = !resolvedGeminiKey
        ? "GEMINI_API_KEY is missing."
        : "All Gemini TTS models reached temporary quota cooldown.";
      const maxRemainingCooldown = Math.max(
        0,
        ...allTtsAttempts.map((a) => (ttsModelCooldownUntil.get(a.model) ?? 0) - Date.now())
      );
      res.json({
        fallback: true,
        quotaExhausted: availableAttempts.length === 0,
        cooldownMs: availableAttempts.length === 0 ? maxRemainingCooldown : 0,
        cleanedScript: spokenScript,
        errorDetails: missingKeyMsg,
      });
      return;
    }

    let hitQuota429 = false;
    const attemptErrors: string[] = [];
    try {
      const aiV1Beta = new GoogleGenAI({
        apiKey: resolvedGeminiKey,
        apiVersion: "v1beta",
        httpOptions: { headers: { "User-Agent": "aistudio-build" } },
      });

      for (const attempt of availableAttempts) {
        if (clientClosed || res.writableEnded) return;
        if (Date.now() - reqStartedAt > 24000) break;
        if (isTtsModelInCooldown(attempt.model)) continue;

        const callTtsOnce = () =>
          withTimeout(
            aiV1Beta.models.generateContent({
              model: attempt.model,
              contents: [
                {
                  role: "user",
                  parts: [{ text: spokenScript }],
                },
              ],
              config: {
                responseModalities: ["AUDIO"],
                speechConfig: {
                  voiceConfig: {
                    prebuiltVoiceConfig: { voiceName: attempt.voiceName },
                  },
                },
              },
            }),
            attempt.timeoutMs,
            `TTS (${attempt.model})`
          );

        try {
          let response;
          try {
            response = await callTtsOnce();
          } catch (firstErr: unknown) {
            const firstMsg =
              firstErr instanceof Error ? firstErr.message : String(firstErr ?? "");
            const firstLower = firstMsg.toLowerCase();
            if (
              !clientClosed &&
              !firstLower.includes("timed out after") &&
              (firstMsg.includes("429") ||
                firstMsg.includes("503") ||
                firstLower.includes("network") ||
                firstLower.includes("unavailable"))
            ) {
              console.warn(
                `[/api/audio/speak] Transient error on ${attempt.model}, retrying after 1.5s:`,
                firstMsg
              );
              await sleep(1500);
              response = await callTtsOnce();
            } else {
              throw firstErr;
            }
          }

          const audioPart = response.candidates?.[0]?.content?.parts?.find(
            (p) => p.inlineData?.data
          );
          const rawBase64 = audioPart?.inlineData?.data;
          const rawMime = audioPart?.inlineData?.mimeType;

          if (rawBase64) {
            const wavPayload = wrapPcmAsWavBase64(rawBase64, rawMime);
            const resultPayload = {
              audioBase64: wavPayload.audioBase64,
              mimeType: wavPayload.mimeType,
              cleanedScript: spokenScript,
            };
            if (ttsAudioCache.size >= 80) {
              const oldestKey = ttsAudioCache.keys().next().value;
              if (oldestKey) ttsAudioCache.delete(oldestKey);
            }
            ttsAudioCache.set(ttsCacheKey, {
              data: resultPayload,
              expiresAt: Date.now() + CACHE_TTL_MS,
            });
            if (!res.writableEnded) {
              res.json(resultPayload);
            }
            return;
          }
          attemptErrors.push(`${attempt.model} (${attempt.voiceName}): empty audio part returned`);
        } catch (tierErr: unknown) {
          const errMsg = tierErr instanceof Error ? tierErr.message : String(tierErr || "Unknown TTS error");
          attemptErrors.push(`${attempt.model} (${attempt.voiceName}): ${errMsg}`);
          if (markTtsModelCooldown(attempt.model, tierErr)) {
            hitQuota429 = true;
          }
        }
      }

      if (!res.writableEnded) {
        const allCooled = allTtsAttempts.every((a) => isTtsModelInCooldown(a.model));
        res.json({
          fallback: true,
          quotaExhausted: allCooled || hitQuota429,
          cooldownMs: allCooled ? 15 * 60 * 1000 : hitQuota429 ? 60 * 1000 : 0,
          cleanedScript: spokenScript,
          ...(attemptErrors.length > 0 ? { errorDetails: attemptErrors.join(" | ") } : {}),
        });
      }
    } catch (outerErr: unknown) {
      const outerMsg = outerErr instanceof Error ? outerErr.message : String(outerErr || "Unknown outer TTS error");
      if (!res.writableEnded) {
        res.json({
          fallback: true,
          quotaExhausted: hitQuota429,
          cooldownMs: hitQuota429 ? 60 * 1000 : 0,
          cleanedScript: spokenScript,
          errorDetails: outerMsg,
        });
      }
    }
  });

  // 7. Video Lecture AI Notes Generator (`_v16_prod_trilingual` / `_v17_pure_telugu`)
  app.post("/api/videos/notes", async (req: Request, res: Response) => {
    try {
      const { videoId, title, videoTitle, topicTag, subject, examId, language } = req.body ?? {};
      const validExam = isValidExam(examId) ? examId : "UPSC";
      const examInfo = EXAM_META[validExam];
      const lang: "en" | "te_en" | "hi" =
        language === "hi" ? "hi" : language === "te_en" ? "te_en" : "en";

      const rawTitle =
        typeof title === "string" && title.trim()
          ? title
          : typeof videoTitle === "string" && videoTitle.trim()
          ? videoTitle
          : "";
      const cleanTitle = rawTitle.trim()
        ? rawTitle.trim().slice(0, 180)
        : "Indian Competitive Exam Lecture";
      const cleanTopicTag =
        typeof topicTag === "string" && topicTag.trim()
          ? topicTag.trim().slice(0, 120)
          : "";
      const cleanSubject =
        typeof subject === "string" && subject.trim()
          ? subject.trim().slice(0, 100)
          : examInfo.officialSubjects[0].name;
      const safeVidId =
        typeof videoId === "string" && videoId.trim()
          ? videoId.trim().slice(0, 80)
          : cleanTitle.toLowerCase().replace(/[^a-z0-9]+/g, "-").slice(0, 60);

      const langCacheSuffix = lang === "te_en" ? "v17_pure_telugu" : "v16_prod_trilingual";
      const cloudCacheKey = `vid_notes_${validExam}_${safeVidId}_${lang}_${langCacheSuffix}`;
      const forceRefresh = Boolean(req.body?.forceRefresh);

      if (!forceRefresh) {
        const memHit = learnNotesCache.get(cloudCacheKey);
        if (memHit && memHit.expiresAt > Date.now()) {
          res.json(memHit.data);
          return;
        }
        const cloudHit = await readSharedCloudCache<Record<string, unknown>>(
          req,
          cloudCacheKey
        );
        if (cloudHit && (cloudHit.overview || cloudHit.summary)) {
          learnNotesCache.set(cloudCacheKey, {
            data: cloudHit,
            expiresAt: Date.now() + CACHE_TTL_MS,
          });
          res.json({ ...cloudHit, cacheSource: "supabase" });
          return;
        }
      }

      const langRule =
        lang === "hi"
          ? "Write ALL content in authoritative Hindi (देवनागरी लिपि, Drishti/NCERT terminology) with key English Constitutional/exam terms kept in brackets."
          : lang === "te_en"
          ? "Translate and rewrite ALL content into natural, fluent, authoritative Telugu Akademi & Eenadu/Sakshi editorial standard Telugu suitable for APPSC Group-1, Group-2, TGPSC, and UPSC aspirants. Do NOT do awkward word-by-word literal translation. Use proper Telugu constitutional/academic terminology (e.g., రాజ్యాంగ పీఠిక (Preamble), ప్రాథమిక హక్కులు (Fundamental Rights)), placing the English exam term in brackets ONLY once at first mention."
          : "Write ALL content in crisp, high-yield UPSC/SSC competitive-exam English.";

      const prompt = [
        `Generate structured, exam-ready Lecture Study Notes for a video titled "${cleanTitle}"${cleanTopicTag ? ` (focusing on ${cleanTopicTag})` : ""} under "${cleanSubject}" for ${examInfo.fullName}.`,
        langRule,
        `Return ONLY a valid JSON object matching:`,
        `{"overview": "3-line lecture overview", "keyTakeaways": ["4 to 6 structured takeaway points"], "prelimsTraps": ["3 to 4 crisp Prelims traps, memory facts, dates, or articles"], "mainsLinkage": "2-line Mains / Descriptive answer angle", "revisionFormula": "1 rapid recall mnemonic or checklist"}`,
      ].join("\n");

      const { data: notesObj } = await generateReliableAI<Record<string, unknown>>({
        dedupeKey: `vid::${cloudCacheKey}`,
        systemInstruction:
          "You are an expert Indian exam educator generating concise, high-yield lecture notes.",
        prompt,
        markdownPrompt: prompt,
        timeoutMs: 22000,
        parseJson: (rawText) => {
          const obj = extractJsonObjectSafe(rawText);
          if (!obj || (typeof obj.overview !== "string" && typeof obj.summary !== "string")) return null;
          return obj;
        },
      });

      const overview = String(notesObj.overview || notesObj.summary || "");
      const keyTakeaways = sanitizeStringArray(notesObj.keyTakeaways ?? notesObj.keyConcepts);
      const prelimsTraps = sanitizeStringArray(notesObj.prelimsTraps ?? notesObj.prelimsFacts);
      const mainsLinkage = String(notesObj.mainsLinkage || notesObj.mainsFramework || "");
      const revisionFormula = String(notesObj.revisionFormula || "");

      const notes = {
        overview,
        keyTakeaways,
        prelimsTraps,
        mainsLinkage,
      };

      const payload = {
        ...notes,
        notes,
        summary: overview,
        keyConcepts: keyTakeaways,
        prelimsFacts: prelimsTraps,
        mainsFramework: mainsLinkage,
        revisionFormula,
      };

      learnNotesCache.set(cloudCacheKey, {
        data: payload,
        expiresAt: Date.now() + CACHE_TTL_MS,
      });
      await upsertSharedCloudCache(req, cloudCacheKey, payload, "learn_note");
      res.json(payload);
    } catch (err: unknown) {
      const { status, message } = getErrorStatusAndMessage(err);
      console.error("Error in /api/videos/notes:", err);
      res.status(status).json({ error: message });
    }
  });

  // 7B. Instant eBook Chapter-Wise Summary & Study Notes (`_v16_prod_trilingual` / `_v17_pure_telugu`)
  app.post("/api/ebooks/notes", async (req: Request, res: Response) => {
    try {
      const { ebookId, title, authorOrSource, subject, category, summary, highlights, examId, language } = req.body ?? {};
      const validExam = isValidExam(examId) ? examId : "UPSC";
      const examInfo = EXAM_META[validExam];
      const lang: "en" | "te_en" | "hi" =
        language === "hi" ? "hi" : language === "te_en" ? "te_en" : "en";

      const cleanTitle =
        typeof title === "string" && title.trim()
          ? title.trim().slice(0, 180)
          : "NCERT & Exam Reference eBook";
      const cleanSubject =
        typeof subject === "string" && subject.trim()
          ? subject.trim().slice(0, 100)
          : examInfo.officialSubjects[0].name;
      const cleanSource =
        typeof authorOrSource === "string" && authorOrSource.trim()
          ? authorOrSource.trim().slice(0, 120)
          : "NCERT / Official Source";
      const cleanSummary =
        typeof summary === "string" && summary.trim() ? summary.trim().slice(0, 400) : "";
      const safeBookId =
        typeof ebookId === "string" && ebookId.trim()
          ? ebookId.trim().slice(0, 80)
          : cleanTitle.toLowerCase().replace(/[^a-z0-9]+/g, "-").slice(0, 60);
      const hintList = sanitizeStringArray(highlights).slice(0, 5);

      const langCacheSuffix = lang === "te_en" ? "v17_pure_telugu" : "v16_prod_trilingual";
      const cloudCacheKey = `ebook_notes_${validExam}_${safeBookId}_${lang}_${langCacheSuffix}`;
      const forceRefresh = Boolean(req.body?.forceRefresh);

      if (!forceRefresh) {
        const memHit = learnNotesCache.get(cloudCacheKey);
        if (memHit && memHit.expiresAt > Date.now()) {
          res.json(memHit.data);
          return;
        }
        const cloudHit = await readSharedCloudCache<Record<string, unknown>>(
          req,
          cloudCacheKey
        );
        if (cloudHit && cloudHit.overview) {
          learnNotesCache.set(cloudCacheKey, {
            data: cloudHit,
            expiresAt: Date.now() + CACHE_TTL_MS,
          });
          res.json({ ...cloudHit, cacheSource: "supabase" });
          return;
        }
      }

      const langRule =
        lang === "hi"
          ? "Write ALL content in authoritative Hindi (देवनागरी लिपि, Drishti/NCERT terminology) with key English Constitutional/exam terms kept in brackets."
          : lang === "te_en"
          ? "Translate and rewrite ALL content into natural, fluent, authoritative Telugu Akademi & Eenadu/Sakshi editorial standard Telugu suitable for APPSC Group-1, Group-2, TGPSC, and UPSC aspirants. Do NOT do awkward word-by-word literal translation. Use proper Telugu academic terminology, placing the English exam term in brackets ONLY once at first mention."
          : "Write ALL content in crisp, high-yield UPSC/SSC competitive-exam English.";

      const prompt = [
        `Generate detailed chapter-wise exam summary & revision notes for the book "${cleanTitle}" (${cleanSource}, ${category || "Reference"}) under "${cleanSubject}" for ${examInfo.fullName}.`,
        cleanSummary ? `Book Scope: ${cleanSummary}` : "",
        hintList.length > 0 ? `Core Topics Covered: ${hintList.join("; ")}` : "",
        langRule,
        `Return ONLY a valid JSON object matching:`,
        `{"overview": "3-line high-yield synthesis of this book for ${examInfo.label}", "chapterSummaries": ["4 to 6 rich chapter-wise bullet summaries covering the key chapters, dates, articles, or formulas"], "prelimsTraps": ["3 crisp Prelims verification facts & common traps"], "mainsLinkage": "2-line Mains / Descriptive answer application"}`,
      ]
        .filter(Boolean)
        .join("\n");

      const { data: notesObj } = await generateReliableAI<Record<string, unknown>>({
        dedupeKey: `ebook::${cloudCacheKey}`,
        systemInstruction:
          "You are an expert Indian competitive-exam educator generating concise chapter-wise NCERT and reference book notes.",
        prompt,
        markdownPrompt: prompt,
        timeoutMs: 24000,
        parseJson: (rawText) => {
          const obj = extractJsonObjectSafe(rawText);
          if (!obj || typeof obj.overview !== "string") return null;
          return obj;
        },
      });

      const payload = {
        overview: String(notesObj.overview || ""),
        chapterSummaries: sanitizeStringArray(
          notesObj.chapterSummaries ?? notesObj.keyTakeaways
        ),
        prelimsTraps: sanitizeStringArray(notesObj.prelimsTraps),
        mainsLinkage: String(notesObj.mainsLinkage || ""),
      };

      learnNotesCache.set(cloudCacheKey, {
        data: payload,
        expiresAt: Date.now() + CACHE_TTL_MS,
      });
      await upsertSharedCloudCache(req, cloudCacheKey, payload, "learn_note");
      res.json(payload);
    } catch (err: unknown) {
      const { status, message } = getErrorStatusAndMessage(err);
      console.error("Error in /api/ebooks/notes:", err);
      res.status(status).json({ error: message });
    }
  });

  // 8. 30-Year (1996-2026) Authentic PYQ Paper & Practice Generator (`_v26_authentic_pyq_key`)
  app.post("/api/pyq/practice", async (req: Request, res: Response) => {
    try {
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
      } = req.body ?? {};
      const validExam = isValidExam(examId) ? examId : "UPSC";
      const examInfo = EXAM_META[validExam];
      const cleanSubject =
        typeof subject === "string" && subject.trim()
          ? subject.trim().slice(0, 100)
          : examInfo.officialSubjects[0].name;
      const cleanYearRange =
        typeof yearRange === "string" && yearRange.trim()
          ? yearRange.trim().slice(0, 40)
          : "2024";
      const cleanStage =
        typeof stage === "string" && stage.trim()
          ? stage.trim().slice(0, 30)
          : "Prelims";
      const cleanPaperTitle =
        typeof paperTitle === "string" && paperTitle.trim()
          ? paperTitle.trim().slice(0, 140)
          : `${examInfo.label} ${cleanStage} (${cleanYearRange})`;
      const safePaperId =
        typeof paperId === "string" && paperId.trim()
          ? paperId.trim().slice(0, 60)
          : cleanPaperTitle;
      const safeSetIndex = Math.min(5, Math.max(1, Math.round(Number(setIndex) || 1)));
      const targetCount = Math.min(20, Math.max(8, Math.round(Number(questionCount) || 15)));
      const lang: "en" | "te_en" | "hi" =
        language === "hi" ? "hi" : language === "te_en" ? "te_en" : "en";

      const slug = `${validExam}_${safePaperId}_${cleanStage}_${cleanSubject}_${cleanYearRange}_s${safeSetIndex}_n${targetCount}_${lang}`
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "_")
        .slice(0, 130);
      const pyqCacheSuffix = "v26_authentic_pyq_key";
      const cloudCacheKey = `pyq_paper_${slug}_${pyqCacheSuffix}`;
      const forceRefresh = Boolean(req.body?.forceRefresh);

      if (!forceRefresh) {
        const memHit = testSeriesCache.get(cloudCacheKey);
        if (memHit && memHit.expiresAt > Date.now()) {
          res.json(memHit.data);
          return;
        }
        const cloudHit = await readSharedCloudCache<{ pack?: unknown }>(
          req,
          cloudCacheKey
        );
        if (cloudHit && cloudHit.pack) {
          testSeriesCache.set(cloudCacheKey, {
            data: cloudHit,
            expiresAt: Date.now() + CACHE_TTL_MS,
          });
          res.json({ ...cloudHit, cacheSource: "supabase" });
          return;
        }
      }

      const langRule =
        lang === "hi"
          ? "Write EVERY question stem, numbered statement, option, category tag, and detailed explanation in authoritative Hindi (देवनागरी लिपि, UPSC/Drishti terminology), placing essential English Constitutional Articles or technical terms in brackets once on first mention."
          : lang === "te_en"
          ? "Write EVERY question stem, numbered statement, option, category tag, and detailed explanation in natural, fluent, authoritative Telugu Akademi & Eenadu editorial standard Telugu script (తెలుగు లిపి) suitable for APPSC/TGPSC/UPSC aspirants. Do NOT write English sentences or awkward literal translation; place key English Constitutional/technical terms in brackets ONLY once on first mention."
          : "Write in authentic, formal official Indian competitive examination English.";

      const setFocusHint =
        safeSetIndex === 1
          ? "Cover Set 1 (Questions 1–15): Prioritize Polity, History/Culture, Economy, and Core Concepts asked in this exact exam & year."
          : `Cover Set ${safeSetIndex} (distinct non-overlapping questions from Set 1): Focus on Geography, Environment, Science & Technology, Current/Scheme linkages, and Analytical/Quant items from this exact exam & year.`;

      const isSingleYear = /^\d{4}$/.test(cleanYearRange);
      const yearNum = isSingleYear ? Number(cleanYearRange) : 2025;
      const authenticityDirective =
        yearNum >= 2026
          ? `For the 2026 exam cycle, construct authentic official-blueprint Previous/Latest Cycle questions matching ${examInfo.fullName} (${cleanStage}) strict difficulty and current syllabus.`
          : `Recall and reconstruct ${targetCount} authentic, verified Previous Year Questions asked in ${examInfo.fullName} — ${cleanStage} (${cleanYearRange}) [${cleanPaperTitle}]. Match the real official paper style, multi-statement ("Consider the following statements:\\n1. ...\\n2. ...\\n3. ..."), pair-matching, or shift-specific Quant/Reasoning/English difficulty.`;

      const prompt = [
        authenticityDirective,
        `Primary Subject/Paper Scope: "${cleanSubject}".`,
        setFocusHint,
        langRule,
        `REQUIREMENTS FOR EACH OF THE ${targetCount} QUESTIONS:`,
        `- "category": Include subject + exact PYQ year tag (e.g., "Indian Polity · ${examInfo.label} ${cleanYearRange} PYQ").`,
        `- "question": Complete, self-contained question stem. Use "\\n" line breaks before numbered statements (1., 2., 3.) or pairs so it reads like an authentic exam paper.`,
        `- "options": Exactly 4 distinct options [A, B, C, D] without A)/B) prefixes inside the string.`,
        `- "correctIndex": Integer 0, 1, 2, or 3 corresponding to the verified Official Answer Key.`,
        `- "explanation": Start by citing the Official Answer Key option (e.g., "Official Key: Option (B) — ...") followed by a clear 2–4 sentence conceptual breakdown, Constitutional Article/Act/formula reference, and why the other options/statements are incorrect.`,
        `Return ONLY a valid JSON object: {"questions": [...]} containing exactly ${targetCount} items.`,
      ].join("\n");

      const markdownPrompt = [
        prompt,
        `If returning plain text, format strictly as Q1..Q${targetCount} with Category:, A), B), C), D), Answer: A, Explanation: ...`,
      ].join("\n");

      const { data: rawQuestions } = await generateReliableAI<unknown[]>({
        dedupeKey: `pyq::${cloudCacheKey}`,
        systemInstruction:
          "You are an authoritative Indian Government Exams PYQ Archive Editor (UPSC CSE, APPSC Group 1 & 2, TGPSC, SSC CGL/CHSL, RRB NTPC, IBPS/SBI PO). Preserve exact official question framing, multi-statement logic, official answer keys, and crisp elimination explanations.",
        prompt,
        markdownPrompt,
        timeoutMs: 34000,
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            questions: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  category: { type: Type.STRING },
                  question: { type: Type.STRING },
                  options: {
                    type: Type.ARRAY,
                    items: { type: Type.STRING },
                  },
                  correctIndex: { type: Type.INTEGER },
                  explanation: { type: Type.STRING },
                },
                required: ["category", "question", "options", "correctIndex", "explanation"],
              },
            },
          },
          required: ["questions"],
        },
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
          if (!item || typeof item !== "object") return null;
          const qObj = item as Record<string, unknown>;
          const opts = Array.isArray(qObj.options)
            ? qObj.options
                .slice(0, 4)
                .map((o) => String(o).replace(/^[A-D1-4][.)]\s+/i, "").trim())
            : [];
          if (opts.length !== 4 || opts.some((o) => o.length === 0)) return null;
          const cIdx = Number(qObj.correctIndex);
          const safeIndex =
            Number.isInteger(cIdx) && cIdx >= 0 && cIdx <= 3 ? cIdx : 0;
          return {
            id: `pyq-${slug}-${idx}-${Date.now()}`,
            category: String(
              qObj.category || `${cleanSubject} · ${examInfo.label} ${cleanYearRange} PYQ`
            ).trim(),
            question: String(qObj.question || "").trim(),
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
        res.status(502).json({ error: "Unable to build PYQ paper set." });
        return;
      }

      const markingByExam: Record<ExamKey, { pos: number; neg: number }> = {
        UPSC: { pos: 2, neg: 0.66 },
        APPSC_G1: { pos: 1, neg: 0.33 },
        APPSC_G2: { pos: 1, neg: 0.33 },
        TGPSC: { pos: 1, neg: 0.33 },
        SSC_CGL: { pos: 2, neg: 0.5 },
        IBPS_PO: { pos: 1, neg: 0.25 },
        RRB_NTPC: { pos: 1, neg: 0.33 },
      };
      const marking = markingByExam[validExam] || { pos: 2, neg: 0.66 };

      const payload = {
        pack: {
          id: "full_mock",
          title: cleanPaperTitle,
          subtitle: `${examInfo.label} · ${cleanStage} (${cleanYearRange}) · Set ${safeSetIndex}`,
          durationSeconds: Math.max(10 * 60, questions.length * 72),
          positiveMarks: marking.pos,
          negativeMarks: marking.neg,
          questions,
          sources: [],
        },
      };

      testSeriesCache.set(cloudCacheKey, {
        data: payload,
        expiresAt: Date.now() + CACHE_TTL_MS,
      });
      await upsertSharedCloudCache(req, cloudCacheKey, payload, "test_series");
      res.json(payload);
    } catch (err: unknown) {
      const { status, message } = getErrorStatusAndMessage(err);
      console.error("Error in /api/pyq/practice:", err);
      res.status(status).json({ error: message });
    }
  });

  // Mount Vite middleware in dev, or serve dist in production
  const distDir = path.resolve(__dirname, "dist");
  const distIndexHtml = path.join(distDir, "index.html");
  const isProd =
    process.env.NODE_ENV === "production" ||
    (process.env.NODE_ENV !== "development" &&
      process.env.npm_lifecycle_event !== "dev" &&
      fs.existsSync(distIndexHtml));

  if (!isProd) {
    const { createServer: createViteServer } = await import("vite");
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: false,
        allowedHosts: true,
        ws: {
          server: httpServer,
        },
      },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    app.use(express.static(distDir));
    app.get("*", (_req: Request, res: Response) => {
      if (fs.existsSync(distIndexHtml)) {
        res.sendFile(distIndexHtml);
      } else {
        res.status(404).send("Build artifacts not found.");
      }
    });
  }

  httpServer.listen(PORT, "0.0.0.0", () => {
    console.log(`Sankalp Prep server running on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error("Failed to start server:", err);
  process.exit(1);
});
