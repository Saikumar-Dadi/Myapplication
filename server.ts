import "dotenv/config";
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
  withTimeout,
} from "./server/geminiService";
import { fetchLiveNewsRssGroundings } from "./server/liveNewsGrounder";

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
const CACHE_TTL_MS = 30 * 60 * 1000;

function getErrorStatusAndMessage(err: unknown): {
  status: number;
  message: string;
} {
  const raw = err instanceof Error ? err.message : String(err ?? "Unknown error");
  const lower = raw.toLowerCase();

  if (
    lower.includes("429") ||
    lower.includes("resource_exhausted") ||
    lower.includes("quota") ||
    lower.includes("rate limit")
  ) {
    return { status: 429, message: FRIENDLY_BUSY_MESSAGE };
  }
  if (
    lower.includes("503") ||
    lower.includes("unavailable") ||
    lower.includes("high demand") ||
    lower.includes("overloaded")
  ) {
    return { status: 503, message: FRIENDLY_BUSY_MESSAGE };
  }
  if (
    lower.includes("api_key_invalid") ||
    lower.includes("permission_denied") ||
    lower.includes("403")
  ) {
    return { status: 403, message: FRIENDLY_BUSY_MESSAGE };
  }
  if (lower.includes("not_found") || lower.includes("404")) {
    return { status: 503, message: FRIENDLY_BUSY_MESSAGE };
  }
  return { status: 500, message: FRIENDLY_BUSY_MESSAGE };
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
      const cacheKey = `${examId}::${startDateISO}::${examDateISO}::${parsedHours.toFixed(1)}_v8_all_exams_prod`;
      const cloudCacheKey = `plan_v8_${examId}_${startDateISO}_${examDateISO}_${parsedHours.toFixed(1)}_v8_all_exams_prod`;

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
        `- Each day must contain 2 or 3 concrete, exam-specific study tasks (do not repeat identical topics back-to-back).`,
        `- Task hours for each day must sum closely to ${parsedHours.toFixed(1)} hours.`,
        `- Keep topicTitle concise (4–8 words) and focusDetail actionable (1 crisp sentence citing official chapters, articles, acts, or problem types).`,
      ].join("\n");

      const markdownPrompt = [
        prompt,
        ``,
        `Return formatted Markdown using "## Day 1", "## Day 2", ... up to "## Day ${plannedDaysCount}". Under each day, write 2-3 bullets formatted exactly as:`,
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
            const cleaned = line.trim().replace(/^[-*•]\s+/, "");
            if (!cleaned || !cleaned.includes("|")) continue;
            const parts = cleaned.split("|").map((p) => p.trim());
            if (parts.length >= 2) {
              tasks.push({
                subject: parts[0].replace(/^\[|\]$/g, ""),
                topicTitle: parts[1],
                focusDetail: parts[2] || parts[1],
                hours: parseFloat(parts[3] || "") || parsedHours / 2,
              });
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
        timeoutMs: 28000,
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

  // 2. Exam-Level Mock Test & 2026 Current Affairs Test via Centralized generateReliableAI (NO googleSearch Timeout)
  app.post("/api/test-series/generate", async (req: Request, res: Response) => {
    try {
      const { examId, testType, questionCount } = req.body ?? {};

      if (!isValidExam(examId)) {
        res.status(400).json({ error: "Invalid examId specified." });
        return;
      }
      if (testType !== "current_affairs" && testType !== "full_mock") {
        res.status(400).json({
          error: "testType must be 'current_affairs' or 'full_mock'.",
        });
        return;
      }

      const count = Math.min(Math.max(Number(questionCount) || 8, 5), 12);
      const forceRefresh = Boolean(req.body?.forceRefresh);
      const testCacheKey = `${examId}::${testType}::${count}_v8_all_exams_prod`;
      const cloudCacheKey = `test_v8_${examId}_${testType}_${count}_v8_all_exams_prod`;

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

      const prompt =
        testType === "current_affairs"
          ? [
              `Generate ${count} realistic, exam-level 2025–2026 Indian & global current affairs MCQs tailored strictly for ${examInfo.fullName}.`,
              `Cover Union Budget 2026-27, RBI Monetary Policy 2026, ISRO/DRDO 2026 missions, Supreme Court landmark rulings, national appointments, economic indices, international summits, and relevant state schemes for ${examInfo.label}.`,
              `Return ONLY a valid JSON array where every item has this exact shape:`,
              `{"category": "string", "question": "string", "options": ["optA", "optB", "optC", "optD"], "correctIndex": 0, "explanation": "string"}`,
              `Rules: exactly 4 distinct options per question, correctIndex is integer 0..3, and detailed explanation citing the exact 2025–2026 facts.`,
            ].join("\n")
          : [
              `Generate a balanced ${count}-question Full Exam-Level Mock Test for ${examInfo.fullName} covering ${examInfo.syllabusFocus}.`,
              `Official Syllabus Subjects & Weightage: ${examInfo.officialSubjects.map((s) => `${s.name} (${s.weightagePercent}%)`).join(", ")}.`,
              `STRICT SYLLABUS BOUNDARY: Generate questions ONLY from the official ${examInfo.label} syllabus above. NEVER include out-of-syllabus topics: ${examInfo.forbiddenTopics}.`,
              `Include a realistic mix of Static/Aptitude and 2025–2026 policy/economic themes at authentic ${examInfo.label} difficulty.`,
              `Return ONLY a valid JSON array where every item has this exact shape:`,
              `{"category": "string", "question": "string", "options": ["optA", "optB", "optC", "optD"], "correctIndex": 0, "explanation": "string"}`,
              `Rules: exactly 4 distinct options per question, correctIndex is integer 0..3, and explanation clearly justifies the right answer.`,
            ].join("\n");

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
        `Explanation: Concise reasoning`,
      ].join("\n");

      const { data: rawQuestions } = await generateReliableAI<unknown[]>({
        dedupeKey: `test::${cloudCacheKey}`,
        systemInstruction:
          "You are an Indian competitive exams question setter. Create authentic, unambiguous 4-option MCQs strictly within the requested exam syllabus.",
        prompt,
        markdownPrompt,
        timeoutMs: 26000,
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
        parseMarkdown: (rawMd) => parseMcqMarkdownFallback(rawMd, examInfo.label),
      });

      const questions = rawQuestions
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
            category: String(qObj.category || "General Studies").trim(),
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
              : `Full Exam-Level Mock Test (${examInfo.label})`,
          subtitle:
            testType === "current_affairs"
              ? "2026 Current Affairs MCQs · Budget, RBI, ISRO, National & Global Events"
              : `Exam-pattern ${examInfo.label} mock · Mixed Syllabus + 2026 Current Affairs`,
          durationSeconds: testType === "full_mock" ? 12 * 60 : 10 * 60,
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
    "Polity & Governance",
    "Economy & Banking",
    "Science & Tech",
    "Environment & Geography",
    "International Relations",
  ] as const;

  // 3. Date-Wise Subject Live Grounded Current Affairs Fetch (`_v11_auto_daily_sources`)
  app.post("/api/current-affairs/fetch", async (req: Request, res: Response) => {
    try {
      const { examId, subject, dateISO } = req.body ?? {};

      if (!isValidExam(examId)) {
        res.status(400).json({ error: "Invalid examId specified." });
        return;
      }
      if (
        typeof subject !== "string" ||
        !(CA_SUBJECTS as readonly string[]).includes(subject)
      ) {
        res.status(400).json({ error: "Invalid Current Affairs subject." });
        return;
      }

      const targetDateISO = isValidISODate(dateISO)
        ? dateISO
        : new Date().toISOString().slice(0, 10);

      const [yr, mo, dy] = targetDateISO.split("-").map(Number);
      const dtUtc = new Date(Date.UTC(yr, mo - 1, dy));
      const fullReadableDate = dtUtc.toLocaleDateString("en-IN", {
        day: "numeric",
        month: "long",
        year: "numeric",
        timeZone: "UTC",
      });
      const readableDate = dtUtc.toLocaleDateString("en-IN", {
        day: "numeric",
        month: "short",
        year: "numeric",
        timeZone: "UTC",
      });

      const forceRefresh = Boolean(req.body?.forceRefresh);
      const caSlug = subject.toLowerCase().replace(/[^a-z0-9]+/g, "_");
      const caCacheKey = `${targetDateISO}_${examId}_${caSlug}_v12_verified_grounded`;
      const cloudCacheKey = `${targetDateISO}_${examId}_${caSlug}_v12_verified_grounded`;

      if (!forceRefresh) {
        const cached = currentAffairsCache.get(caCacheKey);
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
          currentAffairsCache.set(caCacheKey, {
            data: cloudCached,
            expiresAt: Date.now() + CACHE_TTL_MS,
          });
          res.json({ ...cloudCached, cacheSource: "supabase" });
          return;
        }
      }

      const examInfo = EXAM_META[examId];
      const isStatePsc =
        examId === "APPSC_G1" || examId === "APPSC_G2" || examId === "TGPSC";

      const searchQuery = `site:pib.gov.in OR site:thehindu.com OR site:indianexpress.com OR site:ddnews.gov.in OR site:rbi.org.in India current affairs news ${fullReadableDate}`;

      const prompt = [
        `Run a live Google Search using this query: "${searchQuery}"`,
        `Retrieve authentic, verified news published on or immediately around ${fullReadableDate} under the subject "${subject}" for an aspirant preparing for ${examInfo.fullName}.`,
        `Cover major exam-relevant developments from that exact period (e.g., Union Cabinet decisions, PIB releases, Supreme Court rulings, RBI monetary/inflation updates, international summits/bilateral visits, defence/ISRO milestones${
          isStatePsc
            ? ", and Andhra Pradesh / Telangana government policies, budgets, and infrastructure updates"
            : ""
        }).`,
        `Strictly EXCLUDE entertainment, celebrity news, routine crime, and partisan political gossip.`,
        `STRICT DATE & FACTUAL INTEGRITY: ONLY report news verified in Google Search results for ${fullReadableDate} (or the nearest preceding 24–48 hours if today's bulletin is still publishing). NEVER display 2023/2024 historical verdicts (like the Dec 2023 Article 370 verdict) with a fake ${fullReadableDate} date. Every item must reflect actual searched facts.`,
        `Return ONLY a valid JSON array of 5 objects (no surrounding prose), where every object has this exact structure:`,
        `{`,
        `  "headline": "concise factual headline from the verified search result",`,
        `  "date": "${readableDate}",`,
        `  "sourceName": "Domain or publisher name from search result (e.g. pib.gov.in, thehindu.com, indianexpress.com, ddnews.gov.in, rbi.org.in)",`,
        `  "staticSyllabusLink": "Subject -> Specific Connected Topic / Article / Act (e.g. 'Indian Polity -> Article 280 & Finance Commission')",`,
        `  "coreEventEn": ["2 to 3 crisp factual bullets grounded in the searched article"],`,
        `  "prelimsFactSheetEn": ["2 to 3 punchy Prelims facts: ministries, statutes, articles, dates, indices, or numerical limits"],`,
        `  "prelimsTrapsEn": ["1 to 2 likely UPSC/PSC statement traps examiners use on this topic"],`,
        `  "examTakeawayEn": "Mains Answer-Writing Blueprint: significance, governance linkage, and balanced way forward (2 lines)",`,
        `  "mainsPointsEn": ["GS Paper tag + key significance/challenge bullet", "Way forward / committee recommendation bullet"]`,
        `}`,
      ].join("\n");

      const markdownPrompt = [
        `Run a live Google Search for: "${searchQuery}"`,
        `Synthesize 5 verified ${subject} current affairs items for ${fullReadableDate} tailored to ${examInfo.fullName}.`,
        `STRICT DATE INTEGRITY: Only include developments verified by Google Search for ${fullReadableDate}. NEVER fabricate current dates for old 2023/2024 events.`,
        `Use "## Item 1: Headline", "## Item 2: Headline", ... (5 items) with exact lines under each:`,
        `- Source: domain or publication name from search results`,
        `- Syllabus Link: Subject -> Connected Topic`,
        `- Core Event: factual point 1; factual point 2`,
        `- Prelims Facts: key fact 1; key fact 2`,
        `- Prelims Traps: common examiner trap`,
        `- Exam Takeaway: Mains Answer-Writing Blueprint summary`,
      ].join("\n");

      const parseCaMarkdown = (rawMd: string): unknown[] | null => {
        const cleanedMd = rawMd.replace(/\*\*/g, "");
        const firstHeading = cleanedMd.search(/^#{2,3}\s+/m);
        const bodyMd = firstHeading >= 0 ? cleanedMd.slice(firstHeading) : cleanedMd;
        const blocks = bodyMd
          .split(/^#{2,3}\s+(?:Item\s*\d+[:.]?\s*)?/im)
          .filter((b) => b.trim().length > 15);
        const splitSemicolons = (val: string) =>
          val
            .split(/\s*;\s*/)
            .map((s) => s.trim())
            .filter(Boolean);
        const parsed: Array<Record<string, unknown>> = [];
        for (const blk of blocks.slice(0, 5)) {
          const lines = blk.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
          const headline = (lines[0] || "").replace(/^#+\s*/, "").trim();
          const coreEventEn: string[] = [];
          const prelimsFactSheetEn: string[] = [];
          const prelimsTrapsEn: string[] = [];
          const mainsPointsEn: string[] = [];
          let sourceName = "";
          let staticSyllabusLink = `${subject} -> Core Syllabus`;
          let examTakeawayEn = "";
          for (const line of lines.slice(1)) {
            const clean = line.replace(/^[-*•]\s*/, "");
            if (/^source:/i.test(clean)) {
              sourceName = clean.replace(/^source:/i, "").trim();
            } else if (/^syllabus\s*link/i.test(clean)) {
              staticSyllabusLink = clean
                .replace(/^syllabus\s*link(?:age)?:/i, "")
                .trim();
            } else if (/^prelims\s*trap/i.test(clean)) {
              prelimsTrapsEn.push(
                ...splitSemicolons(clean.replace(/^prelims\s*trap[s]?:/i, ""))
              );
            } else if (/^prelims\s*(?:fact|edge)/i.test(clean)) {
              prelimsFactSheetEn.push(
                ...splitSemicolons(
                  clean.replace(/^prelims\s*(?:fact[s]?|edge):/i, "")
                )
              );
            } else if (/^(?:exam\s*takeaway|mains)/i.test(clean)) {
              const txt = clean
                .replace(/^(?:exam\s*takeaway|mains(?:\s*answer-writing\s*blueprint)?):/i, "")
                .trim();
              if (!examTakeawayEn) examTakeawayEn = txt;
              else mainsPointsEn.push(...splitSemicolons(txt));
            } else if (clean) {
              coreEventEn.push(
                ...splitSemicolons(clean.replace(/^core\s*event:/i, ""))
              );
            }
          }
          if (headline && coreEventEn.length > 0) {
            parsed.push({
              headline,
              date: readableDate,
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

      const {
        data: rawItems,
        sources: groundedSources,
        supports: groundedSupports,
        rssArticles,
        grounded,
      } = await generateGroundedDailyNews<unknown[]>({
        dedupeKey: `ca::${cloudCacheKey}`,
        systemInstruction:
          "You are an expert Indian UPSC/APPSC/TGPSC current affairs editor. ALWAYS use verified live news sources. Never invent dates for old 2023/2024 news.",
        prompt,
        markdownPrompt,
        timeoutMs: 28000,
        parseJson: (rawText) => {
          const arr = extractJsonArraySafe(rawText);
          return arr && arr.length > 0 ? arr : null;
        },
        parseMarkdown: parseCaMarkdown,
        buildRssGroundedPrompt: async () => {
          const articles = await fetchLiveNewsRssGroundings({
            dateISO: targetDateISO,
            subject,
            examId,
          });
          if (!articles || articles.length === 0) return null;

          const feedDump = articles
            .map(
              (a, i) =>
                `[SRC_${i}] Date: ${a.pubDateReadable} | Source: ${a.sourceLabel} | Title: ${a.title}\nSummary: ${a.summary}\nURL: ${a.url}`
            )
            .join("\n\n");

          const rssJsonPrompt = [
            `Select the 5 most exam-relevant ${subject} stories for ${examInfo.fullName} ONLY from the verified live news articles [SRC_0]..[SRC_${articles.length - 1}] below (published around ${fullReadableDate}).`,
            `CRITICAL ANTI-HALLUCINATION RULES:`,
            `1. ONLY summarize events present in [SRC_0]..[SRC_${articles.length - 1}]. NEVER invent news from memory or 2023/2024 verdicts.`,
            `2. Include "sourceIndex": <integer N> on EVERY object matching the exact [SRC_N] article you selected.`,
            `3. Use the exact "pubDateReadable" from [SRC_N] as "date".`,
            `Return ONLY a valid JSON array of 5 objects with this exact structure:`,
            `{`,
            `  "sourceIndex": 0,`,
            `  "headline": "concise exam-oriented headline based strictly on [SRC_N]",`,
            `  "date": "exact Date from [SRC_N]",`,
            `  "sourceName": "exact Source from [SRC_N]",`,
            `  "staticSyllabusLink": "Subject -> Specific Connected Topic / Article / Act",`,
            `  "coreEventEn": ["2 to 3 crisp factual bullets grounded in [SRC_N]"],`,
            `  "prelimsFactSheetEn": ["2 to 3 punchy Prelims facts tied to the institution/scheme/law in [SRC_N]"],`,
            `  "prelimsTrapsEn": ["1 to 2 likely UPSC/PSC statement traps examiners test on this topic"],`,
            `  "examTakeawayEn": "Mains Answer-Writing Blueprint: governance linkage, significance & way forward (2 lines)",`,
            `  "mainsPointsEn": ["GS Paper tag + significance/challenge bullet", "Way forward / policy recommendation bullet"]`,
            `}`,
            ``,
            `VERIFIED LIVE ARTICLES:`,
            feedDump,
          ].join("\n");

          const rssMdPrompt = [
            `Select 5 exam-relevant ${subject} stories for ${examInfo.fullName} ONLY from [SRC_0]..[SRC_${articles.length - 1}] below.`,
            `Use "## Item 1: Headline", ... with "- Source:", "- Syllabus Link:", "- Core Event:", "- Prelims Facts:", "- Prelims Traps:", "- Exam Takeaway:"`,
            ``,
            feedDump,
          ].join("\n");

          return {
            prompt: rssJsonPrompt,
            markdownPrompt: rssMdPrompt,
            articles,
          };
        },
      });

      const cleanBullets = (arr: unknown, max = 4): string[] =>
        Array.isArray(arr)
          ? arr.map((b) => String(b).trim()).filter(Boolean).slice(0, max)
          : [];

      const pickGroundingSourceForItem = (
        headline: string,
        events: string[],
        modelSourceHint: string,
        sourceIndex: number | null,
        idx: number
      ): { uri?: string; title?: string; pubDate?: string } => {
        if (rssArticles && rssArticles.length > 0) {
          if (
            sourceIndex !== null &&
            Number.isInteger(sourceIndex) &&
            rssArticles[sourceIndex]
          ) {
            const art = rssArticles[sourceIndex];
            return {
              uri: art.url,
              title: art.sourceLabel,
              pubDate: art.pubDateReadable,
            };
          }
          const words = Array.from(
            new Set(
              `${headline} ${events.join(" ")}`
                .toLowerCase()
                .replace(/[^a-z0-9\s]/g, " ")
                .split(/\s+/)
                .filter((w) => w.length >= 4)
            )
          );
          let bestIdx = 0;
          let bestScore = -1;
          rssArticles.forEach((art, aIdx) => {
            const hay = `${art.title} ${art.summary}`.toLowerCase();
            let s = 0;
            for (const w of words) {
              if (hay.includes(w)) s += 1;
            }
            if (s > bestScore) {
              bestScore = s;
              bestIdx = aIdx;
            }
          });
          const chosen = rssArticles[bestIdx] || rssArticles[idx % rssArticles.length];
          return {
            uri: chosen.url,
            title: chosen.sourceLabel,
            pubDate: chosen.pubDateReadable,
          };
        }

        if (!groundedSources || groundedSources.length === 0) return {};
        const itemText = `${headline} ${events.join(" ")}`.toLowerCase();
        const words = Array.from(
          new Set(
            itemText
              .replace(/[^a-z0-9\s]/g, " ")
              .split(/\s+/)
              .filter((w) => w.length >= 4)
          )
        );

        let bestIdx = -1;
        let bestScore = -1;

        for (const sup of groundedSupports || []) {
          const supLower = sup.text.toLowerCase();
          let hits = 0;
          for (const w of words) {
            if (supLower.includes(w)) hits += 1;
          }
          if (hits > bestScore && sup.chunkIndices.length > 0) {
            bestScore = hits;
            bestIdx = sup.chunkIndices[0];
          }
        }

        if (bestScore <= 0) {
          const hintLower = modelSourceHint.toLowerCase();
          groundedSources.forEach((src, sIdx) => {
            const hay = `${src.title} ${src.uri}`.toLowerCase();
            let score = 0;
            if (hintLower && hay.includes(hintLower.replace(/^source:\s*/i, ""))) {
              score += 2;
            }
            for (const w of words) {
              if (hay.includes(w)) score += 1;
            }
            if (score > bestScore) {
              bestScore = score;
              bestIdx = sIdx;
            }
          });
        }

        const chosen =
          bestIdx >= 0 && groundedSources[bestIdx]
            ? groundedSources[bestIdx]
            : groundedSources[idx % groundedSources.length];
        return chosen ? { uri: chosen.uri, title: chosen.title } : {};
      };

      const items = rawItems
        .slice(0, 5)
        .map((entry, idx) => {
          if (!entry || typeof entry !== "object") return null;
          const obj = entry as Record<string, unknown>;
          const headline = String(obj.headline || "").trim();
          const modelDate = String(obj.date || readableDate).trim();
          const modelSourceHint = String(obj.sourceName ?? obj.source ?? "").trim();
          const rawSrcIdx =
            typeof obj.sourceIndex === "number"
              ? obj.sourceIndex
              : typeof obj.sourceIndex === "string" && /^\d+$/.test(obj.sourceIndex.trim())
              ? Number(obj.sourceIndex.trim())
              : null;
          const staticSyllabusLink = String(
            obj.staticSyllabusLink || `${subject} -> Core Syllabus`
          ).trim();

          const coreEventEn = cleanBullets(obj.coreEventEn ?? obj.bulletsEn, 4);
          const coreEventTeEn = cleanBullets(obj.coreEventTeEn ?? obj.bulletsTeEn, 4);
          const prelimsFactSheetEn = cleanBullets(obj.prelimsFactSheetEn, 4);
          const prelimsFactSheetTeEn = cleanBullets(obj.prelimsFactSheetTeEn, 4);
          const prelimsTrapsEn = cleanBullets(obj.prelimsTrapsEn, 3);
          const prelimsTrapsTeEn = cleanBullets(obj.prelimsTrapsTeEn, 3);
          const examTakeawayEn = String(obj.examTakeawayEn || "").trim();
          const examTakeawayTeEn = String(obj.examTakeawayTeEn || "").trim();
          const mainsPointsEn = cleanBullets(obj.mainsPointsEn, 3);
          const mainsPointsTeEn = cleanBullets(obj.mainsPointsTeEn, 3);

          if (!headline || coreEventEn.length === 0) return null;

          const matchedSource = pickGroundingSourceForItem(
            headline,
            coreEventEn,
            modelSourceHint,
            rawSrcIdx,
            idx
          );
          const date = matchedSource.pubDate || modelDate;
          const sourceTitle =
            matchedSource.title || modelSourceHint || "Verified Web Source";
          const sourceName = matchedSource.uri
            ? `Verify Source: ${sourceTitle}`
            : modelSourceHint || "Verified Web Source";

          return {
            id: `ca-${examId}-${targetDateISO}-${idx}-${Date.now()}`,
            headline,
            date,
            sourceName,
            ...(matchedSource.uri ? { sourceUrl: matchedSource.uri } : {}),
            ...(sourceTitle ? { sourceTitle } : {}),
            staticSyllabusLink,
            coreEventEn,
            coreEventTeEn: coreEventTeEn.length > 0 ? coreEventTeEn : coreEventEn,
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
            ...(prelimsTrapsEn.length > 0 ? { prelimsTrapsEn } : {}),
            ...(prelimsTrapsTeEn.length > 0
              ? { prelimsTrapsTeEn }
              : prelimsTrapsEn.length > 0
              ? { prelimsTrapsTeEn: prelimsTrapsEn }
              : {}),
            examTakeawayEn:
              examTakeawayEn ||
              `Important for ${examInfo.label} Prelims & Mains governance analysis.`,
            examTakeawayTeEn:
              examTakeawayTeEn ||
              examTakeawayEn ||
              `${examInfo.label} Prelims మరియు Mains విశ్లేషణకు ముఖ్యమైన అంశం.`,
            ...(mainsPointsEn.length > 0 ? { mainsPointsEn } : {}),
            ...(mainsPointsTeEn.length > 0
              ? { mainsPointsTeEn }
              : mainsPointsEn.length > 0
              ? { mainsPointsTeEn: mainsPointsEn }
              : {}),
          };
        })
        .filter((x): x is NonNullable<typeof x> => x !== null);

      if (items.length === 0) {
        res.status(502).json({
          error: "Could not parse valid Current Affairs items from model response.",
        });
        return;
      }

      const payload = {
        items,
        sources: groundedSources,
        grounded,
      };
      currentAffairsCache.set(caCacheKey, {
        data: payload,
        expiresAt: Date.now() + CACHE_TTL_MS,
      });
      await upsertSharedCloudCache(req, cloudCacheKey, payload, "current_affairs");
      res.json({ ...payload, cacheSource: "gemini" });
    } catch (err: unknown) {
      const { status, message } = getErrorStatusAndMessage(err);
      console.error("Error in /api/current-affairs/fetch:", err);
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
      if (
        typeof subject !== "string" ||
        !(CA_SUBJECTS as readonly string[]).includes(subject)
      ) {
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

  // 5. Unabridged 5-Section Textbook Chapter Synthesis via Centralized generateReliableAI + v8 Supabase Cache
  app.post("/api/learn/notes", async (req: Request, res: Response) => {
    try {
      const { examId, subject, topicId, topicTitle, referenceBook } = req.body ?? {};

      if (!isValidExam(examId)) {
        res.status(400).json({ error: "Invalid examId specified." });
        return;
      }

      const examInfo = EXAM_META[examId];
      const matchedSubject = matchOfficialSubject(examId, String(subject || ""));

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
      const forceRefresh = Boolean(req.body?.forceRefresh);

      const subjectSlug = matchedSubject.name.toLowerCase().replace(/[^a-z0-9]+/g, "_");
      const cacheKey = `${examId}::${subjectSlug}::${safeTopicId}_v8_all_exams_prod`;
      const cloudCacheKey = `learn_${examId}_${subjectSlug}_${safeTopicId}_v8_all_exams_prod`;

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
          const normalizedPayload =
            cloudCached.note && typeof cloudCached.note === "object"
              ? { note: cloudCached.note }
              : cloudCached.en
              ? { note: cloudCached }
              : null;
          if (normalizedPayload) {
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
        "You are a senior Indian Civil Services & Competitive Exams textbook author (M. Laxmikanth, Spectrum Modern India, R.S. Sharma, Nitin Singhania, Ramesh Singh, G.C. Leong, Shankar IAS, Lexicon Ethics, Telugu Akademi APPSC/TGPSC texts, R.S. Aggarwal, and Wren & Martin).",
        "Your non-negotiable standard: produce EXHAUSTIVE, FULL-LENGTH, UNABRIDGED textbook chapters. NEVER write short summaries, NEVER cap lists to 2–3 examples, NEVER skip sub-topics, articles, classifications, formulas, mechanisms, or historical phases.",
        "Every entry inside arrays like evolutionAndArticles and mechanismsAndPowers must be a rich, self-contained multi-sentence / multi-paragraph explanation detailing every sub-topic individually, including up-to-date 2025–2026 developments.",
      ].join(" ");

      const baseTextbookRequirements = [
        `Create an EXHAUSTIVE, FULL-LENGTH, UNABRIDGED textbook chapter on "${topicTitle.trim()}" strictly mapped to the official ${examInfo.label} subject "${matchedSubject.name}" (${matchedSubject.weightagePercent}% Weightage · ${matchedSubject.priorityBadge}) for ${examInfo.fullName}.`,
        `STRICT SYLLABUS BOUNDARY: Stay 100% within the official ${examInfo.label} notification (${examInfo.syllabusFocus}). NEVER include out-of-syllabus filler such as: ${examInfo.forbiddenTopics}.`,
        `UNIVERSAL SUBJECT-BY-SUBJECT TEXTBOOK GRANULARITY (MANDATORY FOR ALL SUBJECTS):`,
        `You MUST explain 100% of EVERY sub-topic, classification, article, formula, mechanism, and historical event individually in rich multi-paragraph/multi-sentence detail using structured sub-sections and comprehensive comparison tables:`,
        `- Indian Polity & Governance: Explain EVERY relevant Constitutional Article, Schedule, Amendment, Constitutional/Statutory/Regulatory Body (composition, appointment, tenure, removal, powers, exceptions), Parliamentary Committee, and landmark Supreme Court judgment individually — never settle for 2–3 examples.`,
        `- Economy & Banking (UPSC/APPSC/TGPSC/IBPS/SBI): Explain EVERY economic concept, macro/micro mechanism, mathematical formula, RBI monetary policy tool & transmission channel, banking/fiscal policy (Basel-III, NPA/SARFAESI, FRBM, DICGC, NPCI), Union Budget 2026–27 & Economic Survey data, and institutional framework in complete depth.`,
        `- Geography (India, AP, Telangana & World): Explain EVERY physical, climatic, and geomorphological mechanism, physiography feature, complete river system & tributaries/projects, soil/mineral distribution, monsoon/ENSO/IOD dynamics, and mapping detail step by step.`,
        `- History (Ancient, Medieval, Modern, Art/Culture, AP History & Telangana Statehood Movement): Cover the COMPLETE chronology, causes, key personalities, socio-religious & freedom movements, British Acts, Mulki/Gentlemen's Agreement/1969/2009-2014 phases, architectural/art styles, literary works, and socio-economic impacts without skipping any phase.`,
        `- Environment & Ecology: Cover EVERY ecological principle, food-web/biogeochemical cycle, biodiversity hotspot, protected area classification & IUCN species status, environmental legislation (WPA 1972, EPA 1986, FCA, Biodiversity Act), and national/international climate convention & latest COP updates in full.`,
        `- Science & Technology: Explain core scientific principles, step-by-step working mechanisms, real-world applications, ISRO/DRDO space & defense missions, biotech/CRISPR/CAR-T/AI/quantum developments, and public health initiatives thoroughly.`,
        `- Ethics, State PSC (APPSC/TGPSC) & Quant/Reasoning/English (SSC/RRB/IBPS): Cover all administrative values, bifurcation/welfare schemes, OR complete Quant/Reasoning/Grammar rules, exceptions, derivations, and worked examples in full detail.`,
        `UP-TO-DATE 2025–2026 DEVELOPMENTS: Include relevant, accurate 2025–2026 developments (Supreme Court/High Court rulings, Bills/Acts, Union Budget 2026–27, State Budgets/Schemes, Economic Survey, RBI MPC, indices/reports, COP summits, and ISRO/DRDO milestones) tied directly to "${topicTitle.trim()}".`,
      ].join("\n");

      const buildSingleLangJsonPrompt = (lang: "en" | "te_en"): string => {
        const isTe = lang === "te_en";
        const langRule = isTe
          ? [
              "LANGUAGE (STRICT MANDATORY REQUIREMENT): Write EVERY explanation in clear Telugu Akademi standard Telugu script (తెలుగు లిపి) combined with essential English competitive-exam terminology kept in brackets (e.g., 'భారత రాజ్యాంగంలోని Article 352 (జాతీయ అత్యవసర పరిస్థితి - National Emergency) ప్రకారం...').",
              "DO NOT write pure English paragraphs. Every array item, summary, overview, trap, Mains point, and mnemonic MUST be written in genuine Telugu script + bracketed English exam terms.",
            ].join("\n")
          : "LANGUAGE: Clear, authoritative standard Indian competitive-exam English.";

        return [
          baseTextbookRequirements,
          langRule,
          `OUTPUT RULE: Return ONLY a single valid JSON object matching the exact schema below (no markdown fences or prose outside JSON). Write rich, detailed multi-sentence/multi-paragraph explanations inside every field without artificial item-count caps.`,
          `{`,
          `  "summary": "${isTe ? "తెలుగు లిపి + bracketed English terms లో 3–4 వాక్యాల executive chapter overview" : `Thorough 3–4 sentence executive chapter scope and exam relevance overview for ${examInfo.label}`}",`,
          `  "staticFoundation": {`,
          `    "overview": "${isTe ? `తెలుగు లిపి + English keywords లో ${safeRefBook} ఆధారంగా సమగ్రమైన multi-paragraph conceptual explanation` : `Comprehensive multi-paragraph foundational conceptual explanation covering core definitions, theoretical/constitutional rationale, and architecture from ${safeRefBook}`}",`,
          `    "evolutionAndArticles": ["${isTe ? "తెలుగు లిపి + English exam terms లో ప్రతి ఒక్క Article, Schedule, Amendment, historical phase, మరియు provision గురించి వివరమైన multi-sentence explanation" : "Exhaustive, multi-sentence/multi-paragraph entries explaining EVERY single historical phase, Constitutional Article, Schedule, Amendment, Statutory Act, classification, or foundational principle individually. Include ALL relevant items—never 2–3 summary bullets."}"],`,
          `    "mechanismsAndPowers": ["${isTe ? "తెలుగు లిపి + English exam terms లో ప్రతి ఒక్క institutional structure, powers, exceptions, formulas, లేదా mechanism గురించి వివరమైన explanation" : "Exhaustive, multi-sentence/multi-paragraph entries explaining EVERY institutional structure, composition, appointment/removal rule, powers, exceptions, mathematical formulas, physical/scientific mechanisms, rivers/soils/schemes, or analytical frameworks individually in complete textbook depth."}"],`,
          `    "comparisonTable": { "title": "${isTe ? "తులనాత్మక పట్టిక (Comparison Matrix)" : "Comprehensive comparison matrix covering all key entities/provisions/classifications in this chapter"}", "headers": ${isTe ? `["అంశం (Parameter)", "విభాగం A", "విభాగం B", "విభాగం C"]` : `["Parameter", "Entity/Provision A", "Entity/Provision B", "Entity/Provision C (if applicable)"]`}, "rows": [["Parameter 1", "Detail A", "Detail B", "Detail C"]] }`,
          `  },`,
          `  "dynamicCurrentLinkage": ["${isTe ? "తెలుగు లిపి + English terms లో 2025–2026 current affairs updates, SC/HC rulings, Budget 2026–27, RBI MPC విశ్లేషణ" : "Thorough 2025–2026 current affairs updates: SC/HC judgments, Bills/Acts, Union/State Budget 2026–27 allocations, Economic Survey findings, RBI MPC decisions, COP/international updates, or ISRO/DRDO missions directly linked to this topic"}"],`,
          `  "prelimsEdge": {`,
          `    "highYieldFacts": ["${isTe ? "తెలుగు లిపి + English terms లో High-Yield Prelims Facts, తేదీలు, ఆర్టికల్స్, కమిటీలు" : "Exhaustive high-yield Prelims facts, exact dates, articles, bodies, numeric thresholds, committees, species/sites, and recurring PYQ angles"}"],`,
          `    "examinerTraps": ["${isTe ? "తెలుగు లిపి + English terms లో Common Prelims Traps ('Only', 'All', swapped authorities మొదలైనవి)" : "Detailed 'Common Prelims Traps' showing exact statement-twisting patterns ('Only', 'All', swapped constitutional vs statutory status, majority types, tenure/removal authorities, or reverse cause-effect)"}"]`,
          `  },`,
          `  "mainsBlueprint": {`,
          `    "gsPaper": "Exact Paper/Stage mapping",`,
          `    "significance": ["${isTe ? "తెలుగు లిపి + English terms లో ప్రాముఖ్యత (Significance) పాయింట్లు" : "Detailed analytical points on constitutional, economic, governance, ecological, or societal significance with evidence"}"],`,
          `    "challenges": ["${isTe ? "తెలుగు లిపి + English terms లో ప్రధాన సవాళ్లు (Challenges)" : "Detailed structural challenges, implementation gaps, constitutional/fiscal tensions, or bottlenecks"}"],`,
          `    "wayForward": ["${isTe ? "తెలుగు లిపి + English terms లో కమిటీ సిఫార్సులతో Way Forward సూచనలు" : "Actionable reforms citing official committees"}"],`,
          `    "introAndConclusion": "${isTe ? "తెలుగు లిపి + English terms లో Intro మరియు Conclusion" : "Ready-to-write Data/Article-backed Introduction AND forward-looking Conclusion"}",`,
          `    "practiceQuestion": "${isTe ? "Mains Practice Question (తెలుగు-English Mix)" : "Authentic 150 or 250-word Mains/Descriptive Practice Question"}",`,
          `    "modelAnswerFramework": ["${isTe ? "తెలుగు లిపి + English terms లో Step-by-step Model Answer Structure" : "Detailed step-by-step Answer Structure"}"]`,
          `  },`,
          `  "quickRevisionSummary": ["${isTe ? "తెలుగు లిపి + English terms లో Quick Revision పాయింట్లు" : "Comprehensive rapid-fire revision lines covering all critical facts, articles, formulas, and dates in this chapter"}"],`,
          `  "memoryMnemonics": [{"title": "string", "trick": "short acronym/code", "breakdown": "${isTe ? "తెలుగు లిపి + English terms లో breakdown" : "complete breakdown"}"}]`,
          `}`,
        ].join("\n");
      };

      const buildSingleLangMarkdownPrompt = (lang: "en" | "te_en"): string => {
        const langRule =
          lang === "en"
            ? "LANGUAGE: Clear, authoritative standard Indian competitive-exam English."
            : "LANGUAGE (MANDATORY): Write EVERY section in Telugu Akademi standard Telugu script (తెలుగు లిపి) with key English technical terms in brackets (e.g., 'Article 352 (జాతీయ అత్యవసర పరిస్థితి)'). Do NOT write pure English.";

        return [
          baseTextbookRequirements,
          langRule,
          `OUTPUT RULE: Return plain formatted Markdown ONLY (NOT JSON). Use the EXACT ## headings below:`,
          `## Summary`,
          `## 1. Static Foundation Overview`,
          `## 1A. Evolution, Articles, Schedules & Core Provisions`,
          `## 1B. Institutional Structure, Powers, Exceptions & Formulas`,
          `## 1C. Comparison Table`,
          `## 2. Dynamic Current Linkage (2025-2026)`,
          `## 3A. High-Yield Prelims Facts`,
          `## 3B. Common Prelims Traps`,
          `## 4. Mains Answer-Writing Blueprint`,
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

      const generateLanguageWithFallbacks = async (
        lang: "en" | "te_en"
      ): Promise<ReturnType<typeof sanitizeLearnSection>> => {
        const result = await generateReliableAI<ReturnType<typeof sanitizeLearnSection>>({
          dedupeKey: `learn::${cloudCacheKey}::${lang}`,
          systemInstruction,
          prompt: buildSingleLangJsonPrompt(lang),
          markdownPrompt: buildSingleLangMarkdownPrompt(lang),
          timeoutMs: 28000,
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
            return sanitized;
          },
          parseMarkdown: (rawMd) => {
            const cleaned = rawMd
              .replace(/^#\s*(?:ENGLISH|EN|TELUGU[_\s-]*ENGLISH(?:[_\s-]*MIX)?|TE[_\s-]*EN)\b/im, "")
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
            return sanitized;
          },
        });
        return result.data;
      };

      const [enResult, teResult] = await Promise.allSettled([
        generateLanguageWithFallbacks("en"),
        generateLanguageWithFallbacks("te_en"),
      ]);

      let finalSections: {
        en: ReturnType<typeof sanitizeLearnSection>;
        te_en: ReturnType<typeof sanitizeLearnSection>;
      } | null = null;
      let lastErr: unknown = null;

      if (enResult.status === "fulfilled" && teResult.status === "fulfilled") {
        finalSections = { en: enResult.value, te_en: teResult.value };
      } else if (enResult.status === "fulfilled") {
        finalSections = { en: enResult.value, te_en: enResult.value };
      } else if (teResult.status === "fulfilled") {
        finalSections = { en: teResult.value, te_en: teResult.value };
      } else {
        lastErr = enResult.reason ?? teResult.reason;
      }

      if (!finalSections) {
        const { status, message } = getErrorStatusAndMessage(lastErr);
        res.status(status).json({ error: message });
        return;
      }

      const payload = {
        note: {
          topicId: safeTopicId,
          subject: matchedSubject.name,
          title: topicTitle.trim(),
          referenceBook: safeRefBook,
          en: finalSections.en,
          te_en: finalSections.te_en,
          sources: [],
        },
      };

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

  // 5B. Per-Section Chunked Telugu Translation Endpoint (cached in Supabase `_te_v8`)
  app.post("/api/translate/section", async (req: Request, res: Response) => {
    try {
      const { sectionName, cacheKey, payload } = req.body ?? {};
      if (!payload || typeof payload !== "object") {
        res.status(400).json({ error: "Translation payload object is required." });
        return;
      }

      const safeCacheKey =
        typeof cacheKey === "string" && cacheKey.trim().length > 0
          ? cacheKey.trim().slice(0, 140)
          : `te_chunk_${Date.now()}_te_v8`;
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

      const prompt = [
        `Translate all human-readable English text values inside the following JSON structure (Section: "${String(sectionName || "Study Material")}") into clear, natural Telugu Akademi standard Telugu (తెలుగు లిపి) while keeping key Constitutional Articles, Acts, scientific terms, formulas, and acronyms in English brackets.`,
        `STRICT RULES:`,
        `- Keep the EXACT same JSON keys, array lengths, nesting, numbers, and ids untouched.`,
        `- Translate every descriptive text string into genuine Telugu Unicode script (తెలుగు లిపి) + bracketed English technical terms (e.g., "భారత రాజ్యాంగంలోని Article 352 (జాతీయ అత్యవసర పరిస్థితి - National Emergency) ప్రకారం...").`,
        `- Return ONLY valid JSON matching the exact input shape.`,
        ``,
        JSON.stringify(payload),
      ].join("\n");

      const { data: translated } = await generateReliableAI<Record<string, unknown>>({
        dedupeKey: `te::${safeCacheKey}`,
        systemInstruction:
          "You are an expert Telugu Akademi translator for UPSC, APPSC, TGPSC, SSC, RRB, and IBPS textbooks. Always preserve exact JSON structure and produce natural Telugu script with English technical keywords in brackets.",
        prompt,
        markdownPrompt: prompt,
        timeoutMs: 24000,
        parseJson: (rawText) => {
          const obj = extractJsonObjectSafe(rawText);
          if (!obj) return null;
          const serialized = JSON.stringify(obj);
          if (!/[\u0C00-\u0C7F]/.test(serialized)) return null;
          return obj;
        },
        parseMarkdown: (rawText) => {
          const obj = extractJsonObjectSafe(rawText);
          if (!obj) return null;
          const serialized = JSON.stringify(obj);
          if (!/[\u0C00-\u0C7F]/.test(serialized)) return null;
          return obj;
        },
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
    const dataSize = buf.length;

    const header = Buffer.alloc(44);
    header.write("RIFF", 0);
    header.writeUInt32LE(36 + dataSize, 4);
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
    header.writeUInt32LE(dataSize, 40);

    return {
      audioBase64: Buffer.concat([header, buf]).toString("base64"),
      mimeType: "audio/wav",
    };
  };

  // 6. Natural Human-Like Telugu & English Native Audio Synthesis (Gemini Native Audio + clean fallback)
  app.post("/api/audio/speak", async (req: Request, res: Response) => {
    const rawText = typeof req.body?.text === "string" ? req.body.text : "";
    const language = req.body?.language === "te_en" ? "te_en" : "en";

    const cleanedScript = rawText
      .replace(/\[([^\]]+)\]\((https?:\/\/[^)]+)\)/g, "$1")
      .replace(/https?:\/\/\S+/gi, "")
      .replace(/[*_`~#•▸|]/g, " ")
      .replace(/\s+/g, " ")
      .trim()
      .slice(0, 1800);

    if (!cleanedScript) {
      res.status(400).json({ error: "Text is required for audio narration." });
      return;
    }

    try {
      if (!process.env.GEMINI_API_KEY?.trim()) {
        throw new Error("GEMINI_API_KEY is not configured.");
      }
      const ttsPrompt =
        language === "te_en"
          ? `Read the following bilingual Indian Telugu and English study text aloud naturally, warmly, and clearly as an Indian educator. Pronounce EVERY Telugu word fluently in Telugu and EVERY English term clearly in Indian English without skipping any part. Read only the text itself:\n\n${cleanedScript}`
          : `Read the following Indian competitive exam study text aloud warmly, clearly, and at a steady natural pace as an Indian educator. Read only the text itself:\n\n${cleanedScript}`;

      const aiV1Beta = new GoogleGenAI({
        apiKey: process.env.GEMINI_API_KEY,
        apiVersion: "v1beta",
        httpOptions: { headers: { "User-Agent": "aistudio-build" } },
      });

      const ttsAttempts: Array<{
        client: GoogleGenAI;
        model: string;
        voiceName: string;
        usePromptWrapper: boolean;
        timeoutMs: number;
        label: string;
      }> = [
        {
          client: aiV1Beta,
          model: TTS_MODEL,
          voiceName: language === "te_en" ? "Puck" : "Kore",
          usePromptWrapper: false,
          timeoutMs: 18000,
          label: `${TTS_MODEL}`,
        },
        {
          client: aiV1Beta,
          model: "gemini-3.8-flash-tts",
          voiceName: language === "te_en" ? "Puck" : "Kore",
          usePromptWrapper: false,
          timeoutMs: 18000,
          label: "gemini-3.8-flash-tts",
        },
        {
          client: aiV1Beta,
          model: "gemini-3.8-flash-tts",
          voiceName: "Aoede",
          usePromptWrapper: true,
          timeoutMs: 22000,
          label: "gemini-3.8-flash-tts (Aoede)",
        },
      ];

      for (const attempt of ttsAttempts) {
        try {
          const response = await withTimeout(
            attempt.client.models.generateContent({
              model: attempt.model,
              contents: [
                {
                  role: "user",
                  parts: [
                    {
                      text: attempt.usePromptWrapper ? ttsPrompt : cleanedScript,
                    },
                  ],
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
            `TTS (${attempt.label})`
          );

          const audioPart = response.candidates?.[0]?.content?.parts?.find(
            (p) => p.inlineData?.data
          );
          const rawBase64 = audioPart?.inlineData?.data;
          const rawMime = audioPart?.inlineData?.mimeType;

          if (rawBase64) {
            const wavPayload = wrapPcmAsWavBase64(rawBase64, rawMime);
            res.json({
              audioBase64: wavPayload.audioBase64,
              mimeType: wavPayload.mimeType,
              cleanedScript,
            });
            return;
          }
        } catch (tierErr: unknown) {
          const msg = tierErr instanceof Error ? tierErr.message : String(tierErr);
          console.warn(`[TTS attempt failed - ${attempt.label}]:`, msg);
        }
      }

      res.json({ fallback: true, cleanedScript });
    } catch (err: unknown) {
      console.warn("TTS fallback triggered:", err instanceof Error ? err.message : String(err));
      res.json({ fallback: true, cleanedScript });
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
