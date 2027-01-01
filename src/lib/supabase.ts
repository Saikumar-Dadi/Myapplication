import { createClient, SupabaseClient } from '@supabase/supabase-js';
import {
  DailyActivity,
  ExamId,
  NoteLanguage,
  StudyDay,
  TestAttemptResult,
} from '../types';

export const OWNER_EMAIL = 'saikumardadi082@gmail.com';

export function isOwnerEmail(email?: string | null): boolean {
  return (
    typeof email === 'string' &&
    email.trim().toLowerCase() === OWNER_EMAIL
  );
}

export interface UserProfile {
  id: string;
  email?: string;
  username?: string;
  selected_exam: ExamId;
  target_date: string;
  daily_hours: number;
  preferred_language?: NoteLanguage;
  current_streak?: number;
  best_streak?: number;
  last_checkin_date?: string | null;
  weekly_checkins?: string[];
  is_pro: boolean;
  created_at?: string;
}

export interface UserSubscription {
  user_id: string;
  plan_id: 'monthly' | 'annual' | string;
  plan_name?: string;
  amount_paise: number;
  status: string;
  razorpay_order_id?: string;
  razorpay_payment_id?: string;
  current_period_end?: string;
}

export interface GuestTrialStatus {
  startedAt: number | null;
  active: boolean;
  expired: boolean;
  daysRemaining: number;
}

export const FREE_TRIAL_DAYS = 7;
export const DAY_DURATION_MS = 24 * 60 * 60 * 1000;
const GUEST_TRIAL_STORAGE_KEY = 'sankalp_guest_trial_v1';
const GUEST_TRIAL_DURATION_MS = FREE_TRIAL_DAYS * DAY_DURATION_MS;
const FIRST_SEEN_PREFIX = 'sankalp_user_first_seen_v1_';

export interface TrialEntitlement {
  isPro: boolean;
  isTrialActive: boolean;
  isTrialExpired: boolean;
  isHardLocked: boolean;
  hasFullAccess: boolean;
  daysSinceSignup: number;
  daysRemaining: number;
  trialEndDateISO: string | null;
  pillLabel: string;
}

function resolveFirstSeenTimestamp(userId?: string | null): string {
  const key = `${FIRST_SEEN_PREFIX}${userId || 'guest'}`;
  try {
    const existing = window.localStorage.getItem(key);
    if (existing && Number.isFinite(Date.parse(existing))) {
      return existing;
    }
    const nowISO = new Date().toISOString();
    window.localStorage.setItem(key, nowISO);
    return nowISO;
  } catch {
    return new Date().toISOString();
  }
}

export function computeTrialEntitlement(params: {
  isSignedIn: boolean;
  userId?: string | null;
  userCreatedAt?: string | null;
  profileCreatedAt?: string | null;
  isPro: boolean;
  guestTrial: GuestTrialStatus;
  forceExpiredPreview?: boolean;
}): TrialEntitlement {
  const {
    isSignedIn,
    userId,
    userCreatedAt,
    profileCreatedAt,
    isPro,
    guestTrial,
    forceExpiredPreview = false,
  } = params;

  if (forceExpiredPreview) {
    return {
      isPro: false,
      isTrialActive: false,
      isTrialExpired: true,
      isHardLocked: true,
      hasFullAccess: false,
      daysSinceSignup: FREE_TRIAL_DAYS,
      daysRemaining: 0,
      trialEndDateISO: null,
      pillLabel: 'Trial Ended · NCERT Free',
    };
  }

  if (isPro) {
    return {
      isPro: true,
      isTrialActive: false,
      isTrialExpired: false,
      isHardLocked: false,
      hasFullAccess: true,
      daysSinceSignup: 0,
      daysRemaining: 0,
      trialEndDateISO: null,
      pillLabel: 'Pro Active',
    };
  }

  if (!isSignedIn) {
    const daysRemaining = guestTrial.expired
      ? 0
      : Math.max(1, Math.min(FREE_TRIAL_DAYS, guestTrial.daysRemaining));
    const daysSinceSignup = guestTrial.expired
      ? FREE_TRIAL_DAYS
      : Math.max(0, FREE_TRIAL_DAYS - daysRemaining);
    const trialEndDateISO = guestTrial.startedAt
      ? new Date(guestTrial.startedAt + GUEST_TRIAL_DURATION_MS).toISOString()
      : null;

    if (guestTrial.expired) {
      return {
        isPro: false,
        isTrialActive: false,
        isTrialExpired: true,
        isHardLocked: true,
        hasFullAccess: false,
        daysSinceSignup,
        daysRemaining: 0,
        trialEndDateISO,
        pillLabel: 'Trial Ended · NCERT Free',
      };
    }

    return {
      isPro: false,
      isTrialActive: true,
      isTrialExpired: false,
      isHardLocked: false,
      hasFullAccess: true,
      daysSinceSignup,
      daysRemaining,
      trialEndDateISO,
      pillLabel: `Free Trial · ${daysRemaining} ${
        daysRemaining === 1 ? 'Day' : 'Days'
      } Left`,
    };
  }

  const candidateDates = [userCreatedAt, profileCreatedAt];
  let signupMs = NaN;
  for (const iso of candidateDates) {
    if (typeof iso === 'string' && iso.trim()) {
      const parsed = Date.parse(iso);
      if (Number.isFinite(parsed) && parsed > 0) {
        signupMs = parsed;
        break;
      }
    }
  }
  if (!Number.isFinite(signupMs)) {
    signupMs = Date.parse(resolveFirstSeenTimestamp(userId));
  }

  const elapsedMs = Math.max(0, Date.now() - signupMs);
  const daysSinceSignup = Math.floor(elapsedMs / DAY_DURATION_MS);
  const daysRemaining = Math.max(0, FREE_TRIAL_DAYS - daysSinceSignup);
  const isTrialActive = daysSinceSignup < FREE_TRIAL_DAYS;
  const isTrialExpired = !isTrialActive;
  const trialEndDateISO = new Date(
    signupMs + GUEST_TRIAL_DURATION_MS
  ).toISOString();

  return {
    isPro: false,
    isTrialActive,
    isTrialExpired,
    isHardLocked: isTrialExpired,
    hasFullAccess: isTrialActive,
    daysSinceSignup,
    daysRemaining,
    trialEndDateISO,
    pillLabel: isTrialActive
      ? `Free Trial · ${daysRemaining} ${
          daysRemaining === 1 ? 'Day' : 'Days'
        } Left`
      : 'Trial Ended · NCERT Free',
  };
}

const VALID_EXAMS: ExamId[] = [
  'UPSC',
  'APPSC_G1',
  'APPSC_G2',
  'TGPSC',
  'SSC_CGL',
  'RRB_NTPC',
  'IBPS_PO',
];

function isValidExamId(val: unknown): val is ExamId {
  return typeof val === 'string' && VALID_EXAMS.includes(val as ExamId);
}

function isValidNoteLanguage(val: unknown): val is NoteLanguage {
  return val === 'en' || val === 'te_en' || val === 'hi';
}

export interface LocalAccountMeta {
  username?: string;
  preferred_language?: NoteLanguage;
}

function getAccountMetaStorageKey(userId?: string | null): string {
  return userId
    ? `sankalp_account_meta_v1_${userId}`
    : 'sankalp_account_meta_v1_guest';
}

export function loadLocalAccountMeta(userId?: string | null): LocalAccountMeta {
  try {
    const raw = window.localStorage.getItem(getAccountMetaStorageKey(userId));
    if (!raw) return {};
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    const username =
      typeof parsed.username === 'string' && parsed.username.trim()
        ? parsed.username.trim()
        : undefined;
    const preferred_language = isValidNoteLanguage(parsed.preferred_language)
      ? parsed.preferred_language
      : undefined;
    return { username, preferred_language };
  } catch {
    return {};
  }
}

export function saveLocalAccountMeta(
  userId: string | null | undefined,
  meta: LocalAccountMeta
): void {
  try {
    const existing = loadLocalAccountMeta(userId);
    const merged: LocalAccountMeta = {
      username:
        meta.username !== undefined
          ? meta.username.trim() || undefined
          : existing.username,
      preferred_language:
        meta.preferred_language !== undefined
          ? meta.preferred_language
          : existing.preferred_language,
    };
    window.localStorage.setItem(
      getAccountMetaStorageKey(userId),
      JSON.stringify(merged)
    );
  } catch {
    // Ignore storage quota errors
  }
}

function normalizeSupabaseUrl(raw: string): string {
  let clean = raw
    .trim()
    .replace(/^[\[\]"'<\s]+/, '')
    .replace(/[\[\]"'>\s]+$/, '');
  const urlMatch = clean.match(/https?:\/\/[^\s)\]"'>]+/i);
  if (urlMatch) {
    clean = urlMatch[0];
  }
  try {
    const parsed = new URL(clean);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.origin;
    }
  } catch {
    // Invalid URL
  }
  return '';
}

function normalizeAnonKey(raw: string): string {
  return raw
    .trim()
    .replace(/^["'\[\s]+/, '')
    .replace(/["'\]\s]+$/, '');
}

const SUPABASE_NETWORK_TIMEOUT_MS = 15000;

async function fetchWithStrictTimeout(
  input: RequestInfo | URL,
  init?: RequestInit
): Promise<Response> {
  const controller = new AbortController();
  const timeoutId = window.setTimeout(
    () => controller.abort(),
    SUPABASE_NETWORK_TIMEOUT_MS
  );
  const parentSignal = init?.signal;
  const onParentAbort = () => controller.abort();
  if (parentSignal) {
    if (parentSignal.aborted) {
      window.clearTimeout(timeoutId);
      throw new DOMException('Aborted', 'AbortError');
    }
    parentSignal.addEventListener('abort', onParentAbort, { once: true });
  }

  try {
    return await fetch(input, {
      ...init,
      signal: controller.signal,
    });
  } finally {
    window.clearTimeout(timeoutId);
    parentSignal?.removeEventListener('abort', onParentAbort);
  }
}

let cachedClient: SupabaseClient | null = null;
let clientPromise: Promise<SupabaseClient | null> | null = null;

export async function getSupabaseClient(): Promise<SupabaseClient | null> {
  if (cachedClient) return cachedClient;
  if (clientPromise) return clientPromise;

  clientPromise = (async () => {
    const viteEnv = import.meta.env as Record<string, string | undefined>;
    const url = normalizeSupabaseUrl(
      viteEnv.VITE_SUPABASE_URL || viteEnv.SUPABASE_URL || ''
    );
    const anonKey = normalizeAnonKey(
      viteEnv.VITE_SUPABASE_ANON_KEY || viteEnv.SUPABASE_ANON_KEY || ''
    );

    if (!url || !anonKey) {
      return null;
    }

    try {
      cachedClient = createClient(url, anonKey, {
        global: {
          fetch: fetchWithStrictTimeout,
        },
        auth: {
          autoRefreshToken: true,
          persistSession: true,
          detectSessionInUrl: true,
        },
      });
      return cachedClient;
    } catch {
      return null;
    }
  })();

  return clientPromise;
}

export function getGuestTrialStatus(): GuestTrialStatus {
  try {
    const raw = window.localStorage.getItem(GUEST_TRIAL_STORAGE_KEY);
    if (!raw) {
      return {
        startedAt: null,
        active: false,
        expired: false,
        daysRemaining: FREE_TRIAL_DAYS,
      };
    }
    const parsed = JSON.parse(raw) as { startedAt?: unknown };
    const startedAt = Number(parsed?.startedAt);
    if (!Number.isFinite(startedAt) || startedAt <= 0) {
      return {
        startedAt: null,
        active: false,
        expired: false,
        daysRemaining: FREE_TRIAL_DAYS,
      };
    }
    const elapsed = Date.now() - startedAt;
    const remainingMs = GUEST_TRIAL_DURATION_MS - elapsed;
    if (remainingMs <= 0) {
      return { startedAt, active: false, expired: true, daysRemaining: 0 };
    }
    const daysRemaining = Math.max(1, Math.ceil(remainingMs / DAY_DURATION_MS));
    return { startedAt, active: true, expired: false, daysRemaining };
  } catch {
    return {
      startedAt: null,
      active: false,
      expired: false,
      daysRemaining: FREE_TRIAL_DAYS,
    };
  }
}

export function activateGuestTrial(): GuestTrialStatus {
  const existing = getGuestTrialStatus();
  if (existing.startedAt && existing.expired) {
    return existing;
  }
  const startedAt = existing.startedAt ?? Date.now();
  try {
    window.localStorage.setItem(
      GUEST_TRIAL_STORAGE_KEY,
      JSON.stringify({ startedAt })
    );
  } catch {
    // Ignore storage quota errors
  }
  return getGuestTrialStatus();
}

export function clearGuestTrial(): void {
  try {
    window.localStorage.removeItem(GUEST_TRIAL_STORAGE_KEY);
  } catch {
    // Ignore storage errors
  }
}

export async function fetchActiveUserSubscription(
  client: SupabaseClient,
  userId: string
): Promise<UserSubscription | null> {
  try {
    const { data, error } = await client
      .from('user_subscriptions')
      .select('*')
      .eq('user_id', userId)
      .eq('status', 'active')
      .order('updated_at', { ascending: false })
      .limit(1)
      .maybeSingle();

    let row = (!error && data ? data : null) as Record<string, unknown> | null;

    if (error) {
      // Fallback if updated_at column does not exist
      const fallback = await client
        .from('user_subscriptions')
        .select('*')
        .eq('user_id', userId)
        .eq('status', 'active')
        .limit(1)
        .maybeSingle();
      row = (!fallback.error && fallback.data ? fallback.data : null) as Record<
        string,
        unknown
      > | null;
    }

    if (!row) return null;

    const endStr =
      typeof row.current_period_end === 'string'
        ? row.current_period_end
        : undefined;
    if (endStr) {
      const endMs = Date.parse(endStr);
      if (Number.isFinite(endMs) && endMs < Date.now()) {
        return null;
      }
    }

    return {
      user_id: userId,
      plan_id: typeof row.plan_id === 'string' ? row.plan_id : 'annual',
      plan_name: typeof row.plan_name === 'string' ? row.plan_name : undefined,
      amount_paise: Number(row.amount_paise) || 0,
      status: typeof row.status === 'string' ? row.status : 'active',
      razorpay_order_id:
        typeof row.razorpay_order_id === 'string'
          ? row.razorpay_order_id
          : undefined,
      razorpay_payment_id:
        typeof row.razorpay_payment_id === 'string'
          ? row.razorpay_payment_id
          : undefined,
      current_period_end: endStr,
    };
  } catch {
    return null;
  }
}

export async function fetchOrCreateUserProfile(
  client: SupabaseClient,
  userId: string,
  email: string | undefined,
  defaults: {
    selectedExam: ExamId;
    targetDate: string;
    dailyHours: number;
    username?: string;
    preferredLanguage?: NoteLanguage;
  }
): Promise<UserProfile | null> {
  try {
    const localMeta = loadLocalAccountMeta(userId);
    const [{ data, error }, activeSub, cloudMeta] = await Promise.all([
      client.from('profiles').select('*').eq('id', userId).maybeSingle(),
      fetchActiveUserSubscription(client, userId),
      readSharedCacheFromSupabase<LocalAccountMeta>(
        client,
        `account_meta_v1_${userId}`
      ),
    ]);

    const ownerBypass = isOwnerEmail(email);
    const hasActiveSub = Boolean(activeSub);
    const fallbackUsername =
      (defaults.username && defaults.username.trim()) ||
      cloudMeta?.username ||
      localMeta.username;
    const fallbackLanguage =
      cloudMeta?.preferred_language ||
      localMeta.preferred_language ||
      defaults.preferredLanguage;

    if (!error && data) {
      const row = data as Record<string, unknown>;
      const rawExam = row.selected_exam ?? row.exam_id;
      const rawDate = row.target_date ?? row.exam_date;
      const rawHours = Number(row.daily_hours);
      const effectivePro = ownerBypass || hasActiveSub || Boolean(row.is_pro);
      const rowUsername =
        typeof row.username === 'string' && row.username.trim()
          ? row.username.trim()
          : undefined;
      const resolvedUsername = rowUsername || fallbackUsername;
      const resolvedLanguage = isValidNoteLanguage(row.preferred_language)
        ? row.preferred_language
        : fallbackLanguage;

      if ((ownerBypass || hasActiveSub) && !row.is_pro) {
        void client
          .from('profiles')
          .update({ is_pro: true, updated_at: new Date().toISOString() })
          .eq('id', userId);
      }

      if (!rowUsername && resolvedUsername) {
        void updateUserProfileSettings(client, userId, {
          username: resolvedUsername,
        });
      }

      saveLocalAccountMeta(userId, {
        username: resolvedUsername,
        preferred_language: resolvedLanguage,
      });

      const rowCreatedAt =
        typeof row.created_at === 'string' && row.created_at.trim()
          ? row.created_at.trim()
          : undefined;

      return {
        id: userId,
        email: typeof row.email === 'string' ? row.email : email,
        username: resolvedUsername,
        selected_exam: isValidExamId(rawExam) ? rawExam : defaults.selectedExam,
        target_date:
          typeof rawDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(rawDate)
            ? rawDate
            : defaults.targetDate,
        daily_hours:
          Number.isFinite(rawHours) && rawHours >= 1 && rawHours <= 14
            ? rawHours
            : defaults.dailyHours,
        preferred_language: resolvedLanguage,
        is_pro: effectivePro,
        created_at: rowCreatedAt,
      };
    }

    // Create profile row if missing
    const nowISO = new Date().toISOString();
    const newProfile: Record<string, unknown> = {
      id: userId,
      email: email ?? null,
      selected_exam: defaults.selectedExam,
      target_date: defaults.targetDate,
      daily_hours: defaults.dailyHours,
      is_pro: ownerBypass || hasActiveSub,
      created_at: nowISO,
      updated_at: nowISO,
    };
    if (fallbackUsername) {
      newProfile.username = fallbackUsername;
    }
    if (fallbackLanguage) {
      newProfile.preferred_language = fallbackLanguage;
    }

    const upsertRes = await client
      .from('profiles')
      .upsert(newProfile, { onConflict: 'id' })
      .select('*')
      .maybeSingle();

    if (upsertRes.error) {
      // Retry without optional columns if schema is minimal
      const minimalProfile = {
        id: userId,
        selected_exam: defaults.selectedExam,
        target_date: defaults.targetDate,
        daily_hours: defaults.dailyHours,
        is_pro: ownerBypass || hasActiveSub,
      };
      await client.from('profiles').upsert(minimalProfile, { onConflict: 'id' });
    }

    saveLocalAccountMeta(userId, {
      username: fallbackUsername,
      preferred_language: fallbackLanguage,
    });
    if (fallbackUsername || fallbackLanguage) {
      void writeSharedCacheToSupabase(
        client,
        `account_meta_v1_${userId}`,
        {
          username: fallbackUsername,
          preferred_language: fallbackLanguage,
        },
        'account_meta'
      );
    }

    const upsertedRow = (upsertRes.data || {}) as Record<string, unknown>;
    const createdAtResolved =
      typeof upsertedRow.created_at === 'string' && upsertedRow.created_at.trim()
        ? upsertedRow.created_at.trim()
        : nowISO;

    return {
      id: userId,
      email,
      username: fallbackUsername,
      selected_exam: defaults.selectedExam,
      target_date: defaults.targetDate,
      daily_hours: defaults.dailyHours,
      preferred_language: fallbackLanguage,
      is_pro: ownerBypass || hasActiveSub,
      created_at: createdAtResolved,
    };
  } catch {
    return null;
  }
}

export async function updateUserProfileSettings(
  client: SupabaseClient,
  userId: string,
  settings: Partial<{
    username: string;
    selected_exam: ExamId;
    target_date: string;
    daily_hours: number;
    preferred_language: NoteLanguage;
    is_pro: boolean;
  }>
): Promise<boolean> {
  try {
    if (settings.username !== undefined || settings.preferred_language !== undefined) {
      const nextMeta: LocalAccountMeta = {
        username: settings.username,
        preferred_language: settings.preferred_language,
      };
      saveLocalAccountMeta(userId, nextMeta);
      const mergedLocal = loadLocalAccountMeta(userId);
      void writeSharedCacheToSupabase(
        client,
        `account_meta_v1_${userId}`,
        mergedLocal,
        'account_meta'
      );
    }

    const payload: Record<string, unknown> = {
      id: userId,
      ...settings,
      updated_at: new Date().toISOString(),
    };
    const { error } = await client
      .from('profiles')
      .upsert(payload, { onConflict: 'id' });

    if (error) {
      const {
        username: _u,
        preferred_language: _pl,
        ...coreSettings
      } = settings;
      const corePayload: Record<string, unknown> = {
        id: userId,
        ...coreSettings,
      };
      if (Object.keys(coreSettings).length > 0) {
        const retry = await client
          .from('profiles')
          .upsert(corePayload, { onConflict: 'id' });
        return !retry.error;
      }
      return true;
    }
    return true;
  } catch {
    return false;
  }
}

export async function updateUserAccountDetails(
  client: SupabaseClient,
  userId: string,
  details: {
    username: string;
    selected_exam: ExamId;
    preferred_language: NoteLanguage;
  }
): Promise<{ success: boolean; error?: string }> {
  const cleanUsername = details.username.trim();
  if (cleanUsername.length < 2) {
    return {
      success: false,
      error: 'Username must be at least 2 characters long.',
    };
  }
  try {
    const { error: authErr } = await client.auth.updateUser({
      data: { username: cleanUsername },
    });
    if (authErr) {
      return {
        success: false,
        error: authErr.message,
      };
    }
    await updateUserProfileSettings(client, userId, {
      username: cleanUsername,
      selected_exam: details.selected_exam,
      preferred_language: details.preferred_language,
    });
    return { success: true };
  } catch {
    return {
      success: false,
      error: 'Unable to update profile right now. Please try again.',
    };
  }
}

export async function loadStudyPlanFromCloud(
  client: SupabaseClient,
  userId: string,
  examId: ExamId
): Promise<{
  schedule: StudyDay[];
  targetDate?: string;
  dailyHours?: number;
  updatedAt?: number;
} | null> {
  try {
    const { data, error } = await client
      .from('study_plans')
      .select('*')
      .eq('user_id', userId)
      .eq('exam_id', examId)
      .order('updated_at', { ascending: false })
      .limit(1)
      .maybeSingle();

    let row = (!error && data ? data : null) as Record<string, unknown> | null;

    if (error) {
      // Fallback if exam_id or updated_at column differs in user's table
      const fallbackRes = await client
        .from('study_plans')
        .select('*')
        .eq('user_id', userId)
        .limit(5);
      if (!fallbackRes.error && Array.isArray(fallbackRes.data)) {
        const rows = fallbackRes.data as Record<string, unknown>[];
        row =
          rows.find(
            (r) => r.exam_id === examId || r.selected_exam === examId
          ) ?? null;
      }
    }

    if (!row) return null;

    const rawSchedule = row.schedule ?? row.plan_data ?? row.days;
    if (!Array.isArray(rawSchedule) || rawSchedule.length === 0) {
      return null;
    }

    const rawDate = row.target_date ?? row.exam_date;
    const rawHours = Number(row.daily_hours);
    const ts =
      typeof row.updated_at === 'string'
        ? Date.parse(row.updated_at)
        : Date.now();

    return {
      schedule: rawSchedule as StudyDay[],
      targetDate: typeof rawDate === 'string' ? rawDate : undefined,
      dailyHours: Number.isFinite(rawHours) ? rawHours : undefined,
      updatedAt: Number.isFinite(ts) ? ts : Date.now(),
    };
  } catch {
    return null;
  }
}

export async function saveStudyPlanToCloud(
  client: SupabaseClient,
  userId: string,
  examId: ExamId,
  targetDate: string,
  dailyHours: number,
  schedule: StudyDay[]
): Promise<boolean> {
  try {
    const { data: existing, error: selectErr } = await client
      .from('study_plans')
      .select('id')
      .eq('user_id', userId)
      .eq('exam_id', examId)
      .limit(1)
      .maybeSingle();

    const nowISO = new Date().toISOString();
    const record = {
      user_id: userId,
      exam_id: examId,
      target_date: targetDate,
      daily_hours: dailyHours,
      schedule,
      updated_at: nowISO,
    };

    if (!selectErr && existing && (existing as { id?: string }).id) {
      const { error: updErr } = await client
        .from('study_plans')
        .update(record)
        .eq('id', (existing as { id: string }).id);
      if (!updErr) return true;
    }

    const { error: insErr } = await client.from('study_plans').insert(record);
    if (!insErr) return true;

    // Fallback with minimal payload if column names differ (e.g. plan_data instead of schedule)
    const altRecord = {
      user_id: userId,
      exam_id: examId,
      plan_data: schedule,
    };
    const altRes = await client.from('study_plans').insert(altRecord);
    return !altRes.error;
  } catch {
    return false;
  }
}

export async function grantProAccessToUserByEmail(
  client: SupabaseClient,
  targetEmail: string
): Promise<{
  success: boolean;
  message: string;
  needsRlsPolicy?: boolean;
}> {
  const cleaned = targetEmail.trim().toLowerCase();
  if (!cleaned || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleaned)) {
    return {
      success: false,
      message: 'Please enter a valid student email address.',
    };
  }

  try {
    const { data: userData, error: userErr } = await client.auth.getUser();
    if (userErr || !isOwnerEmail(userData?.user?.email)) {
      return {
        success: false,
        message: 'Only the logged-in owner can grant Pro access.',
      };
    }

    let { data: updatedRows, error: updateErr } = await client
      .from('profiles')
      .update({ is_pro: true, updated_at: new Date().toISOString() })
      .ilike('email', cleaned)
      .select('id, email, is_pro');

    if (
      updateErr &&
      (updateErr.code === 'PGRST204' || updateErr.code === '42703')
    ) {
      const retryRes = await client
        .from('profiles')
        .update({ is_pro: true })
        .ilike('email', cleaned)
        .select('id, email, is_pro');
      updatedRows = retryRes.data;
      updateErr = retryRes.error;
    }

    if (updateErr) {
      if (updateErr.code === '42501') {
        return {
          success: false,
          message:
            "Supabase Row-Level Security blocked updating another user's profile. Enable the owner RLS policy on public.profiles below.",
          needsRlsPolicy: true,
        };
      }
      return {
        success: false,
        message:
          updateErr.message || 'Could not update student profile in Supabase.',
      };
    }

    if (!Array.isArray(updatedRows) || updatedRows.length === 0) {
      return {
        success: false,
        message: `No profile found for ${cleaned}. Ask the student to sign up / sign in once first (or verify owner SELECT/UPDATE RLS policy on profiles).`,
        needsRlsPolicy: true,
      };
    }

    return {
      success: true,
      message: `Pro access activated immediately for ${cleaned}.`,
    };
  } catch (err: unknown) {
    return {
      success: false,
      message:
        err instanceof Error
          ? err.message
          : 'Failed to update student Pro access.',
    };
  }
}

const unavailableCacheTables = new Set<string>();

function isMissingTableOrSchemaError(error: {
  code?: string;
  message?: string;
  status?: number;
} | null): boolean {
  if (!error) return false;
  const code = String(error.code || '').toUpperCase();
  const msg = String(error.message || '').toLowerCase();
  return (
    code === '42P01' ||
    code === 'PGRST205' ||
    error.status === 404 ||
    msg.includes('does not exist') ||
    msg.includes('could not find the table') ||
    msg.includes('schema cache')
  );
}

function isColumnMismatchError(error: {
  code?: string;
  message?: string;
} | null): boolean {
  if (!error) return false;
  const code = String(error.code || '').toUpperCase();
  const msg = String(error.message || '').toLowerCase();
  return (
    code === '42703' ||
    code === 'PGRST204' ||
    msg.includes('column') ||
    msg.includes('on conflict')
  );
}

function slugCachePart(raw: string): string {
  return raw
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 96);
}

export function buildDailyNewsCacheKey(
  dateISO: string,
  language: NoteLanguage
): string {
  return `${dateISO.trim()}_${language}`;
}

export function buildChapterNotesCacheKey(
  subject: string,
  chapter: string,
  language: NoteLanguage
): string {
  return `${slugCachePart(subject || 'general')}__${slugCachePart(chapter || 'chapter')}__${language}`;
}

export async function readSharedCacheFromSupabase<T>(
  client: SupabaseClient,
  cacheKey: string
): Promise<T | null> {
  if (unavailableCacheTables.has('cached_content')) return null;
  try {
    const { data, error } = await client
      .from('cached_content')
      .select('*')
      .eq('cache_key', cacheKey)
      .maybeSingle();
    if (error) {
      if (isMissingTableOrSchemaError(error)) {
        unavailableCacheTables.add('cached_content');
      }
      return null;
    }
    if (!data) return null;
    const row = data as Record<string, unknown>;
    const payload = row.content ?? row.data ?? row.payload;
    if (payload && typeof payload === 'object') {
      return payload as T;
    }
    return null;
  } catch {
    return null;
  }
}

export async function writeSharedCacheToSupabase(
  client: SupabaseClient,
  cacheKey: string,
  payload: unknown,
  contentType: string
): Promise<void> {
  if (unavailableCacheTables.has('cached_content')) return;
  try {
    const { error } = await client.from('cached_content').upsert(
      {
        cache_key: cacheKey,
        content: payload,
        content_type: contentType,
        updated_at: new Date().toISOString(),
      },
      { onConflict: 'cache_key' }
    );
    if (error) {
      if (isMissingTableOrSchemaError(error)) {
        unavailableCacheTables.add('cached_content');
        return;
      }
      const retry = await client.from('cached_content').upsert(
        {
          cache_key: cacheKey,
          content: payload,
        },
        { onConflict: 'cache_key' }
      );
      if (retry.error) {
        if (isMissingTableOrSchemaError(retry.error)) {
          unavailableCacheTables.add('cached_content');
          return;
        }
        await client.from('cached_content').upsert(
          {
            cache_key: cacheKey,
            data: payload,
          },
          { onConflict: 'cache_key' }
        );
      }
    }
  } catch {
    // Non-fatal: localStorage and response remain intact
  }
}

export function buildDailyNewsId(
  dateISO: string,
  language: NoteLanguage
): string {
  const shortLang = language === 'te_en' ? 'te' : language === 'hi' ? 'hi' : 'en';
  return `${dateISO.trim()}-${shortLang}`;
}

function extractDailyNewsRowPayload<T>(
  row: Record<string, unknown>
): T | null {
  const rawPayload = row.content ?? row.data ?? row.payload;
  if (typeof rawPayload === 'string' && rawPayload.trim()) {
    try {
      const parsed = JSON.parse(rawPayload);
      if (parsed && typeof parsed === 'object') {
        return parsed as T;
      }
    } catch {
      return null;
    }
  }
  if (rawPayload && typeof rawPayload === 'object') {
    return rawPayload as T;
  }
  if (Array.isArray(row.items) && row.items.length > 0) {
    return {
      items: row.items,
      sources: Array.isArray(row.sources) ? row.sources : [],
    } as T;
  }
  return null;
}

export async function readDailyNewsFromCloud<T>(
  client: SupabaseClient,
  dateISO: string,
  language: NoteLanguage
): Promise<T | null> {
  const dailyId = buildDailyNewsId(dateISO, language);
  const shortLang = language === 'te_en' ? 'te' : language === 'hi' ? 'hi' : 'en';
  const key = buildDailyNewsCacheKey(dateISO, language);

  // 1. Primary table: `daily_news` keyed by `${date}-${lang}` (e.g. 2026-12-31-te)
  if (!unavailableCacheTables.has('daily_news')) {
    try {
      const { data, error } = await client
        .from('daily_news')
        .select('*')
        .eq('id', dailyId)
        .maybeSingle();

      if (!error && data) {
        const extracted = extractDailyNewsRowPayload<T>(
          data as Record<string, unknown>
        );
        if (extracted !== null) return extracted;
      } else if (isMissingTableOrSchemaError(error)) {
        unavailableCacheTables.add('daily_news');
      } else if (isColumnMismatchError(error)) {
        const byCols = await client
          .from('daily_news')
          .select('*')
          .eq('date_iso', dateISO)
          .eq('language', shortLang)
          .maybeSingle();
        if (isMissingTableOrSchemaError(byCols.error)) {
          unavailableCacheTables.add('daily_news');
        } else if (!byCols.error && byCols.data) {
          const extracted = extractDailyNewsRowPayload<T>(
            byCols.data as Record<string, unknown>
          );
          if (extracted !== null) return extracted;
        }
      }
    } catch {
      // Fall back gracefully to daily_news_cache / cached_content / localStorage
    }
  }

  // 2. Legacy table: `daily_news_cache`
  if (!unavailableCacheTables.has('daily_news_cache')) {
    try {
      const { data, error } = await client
        .from('daily_news_cache')
        .select('*')
        .eq('cache_key', key)
        .maybeSingle();

      if (!error && data) {
        const extracted = extractDailyNewsRowPayload<T>(
          data as Record<string, unknown>
        );
        if (extracted !== null) return extracted;
      } else if (isMissingTableOrSchemaError(error)) {
        unavailableCacheTables.add('daily_news_cache');
      } else if (isColumnMismatchError(error)) {
        const byCols = await client
          .from('daily_news_cache')
          .select('*')
          .eq('date_iso', dateISO)
          .eq('language', language)
          .maybeSingle();
        if (isMissingTableOrSchemaError(byCols.error)) {
          unavailableCacheTables.add('daily_news_cache');
        } else if (!byCols.error && byCols.data) {
          const extracted = extractDailyNewsRowPayload<T>(
            byCols.data as Record<string, unknown>
          );
          if (extracted !== null) return extracted;
        }
      }
    } catch {
      // Fall back gracefully to cached_content / localStorage
    }
  }

  // 3. Shared cache fallback
  return readSharedCacheFromSupabase<T>(client, `daily_news_${key}`);
}

export async function writeDailyNewsToCloud(
  client: SupabaseClient,
  dateISO: string,
  language: NoteLanguage,
  payload: unknown
): Promise<void> {
  const dailyId = buildDailyNewsId(dateISO, language);
  const shortLang = language === 'te_en' ? 'te' : language === 'hi' ? 'hi' : 'en';
  const key = buildDailyNewsCacheKey(dateISO, language);

  // 1. Primary upsert into `daily_news` keyed by `${date}-${lang}`
  if (!unavailableCacheTables.has('daily_news')) {
    try {
      const { error } = await client.from('daily_news').upsert(
        {
          id: dailyId,
          date_iso: dateISO,
          language: shortLang,
          content: payload,
          updated_at: new Date().toISOString(),
        },
        { onConflict: 'id' }
      );
      if (error) {
        if (isMissingTableOrSchemaError(error)) {
          unavailableCacheTables.add('daily_news');
        } else if (isColumnMismatchError(error)) {
          const retryContent = await client.from('daily_news').upsert(
            { id: dailyId, content: payload },
            { onConflict: 'id' }
          );
          if (isMissingTableOrSchemaError(retryContent.error)) {
            unavailableCacheTables.add('daily_news');
          } else if (retryContent.error) {
            await client.from('daily_news').upsert(
              { id: dailyId, data: payload },
              { onConflict: 'id' }
            );
          }
        }
      }
    } catch {
      // Non-fatal fallback
    }
  }

  // 2. Mirror into `daily_news_cache` for backwards compatibility
  if (!unavailableCacheTables.has('daily_news_cache')) {
    try {
      const { error } = await client.from('daily_news_cache').upsert(
        {
          cache_key: key,
          date_iso: dateISO,
          language,
          content: payload,
          updated_at: new Date().toISOString(),
        },
        { onConflict: 'cache_key' }
      );
      if (error) {
        if (isMissingTableOrSchemaError(error)) {
          unavailableCacheTables.add('daily_news_cache');
        } else if (isColumnMismatchError(error)) {
          const retry = await client.from('daily_news_cache').upsert(
            { cache_key: key, content: payload },
            { onConflict: 'cache_key' }
          );
          if (isMissingTableOrSchemaError(retry.error)) {
            unavailableCacheTables.add('daily_news_cache');
          } else if (retry.error) {
            await client.from('daily_news_cache').upsert(
              { cache_key: key, data: payload },
              { onConflict: 'cache_key' }
            );
          }
        }
      }
    } catch {
      // Non-fatal fallback
    }
  }

  // 3. Mirror into shared `cached_content`
  await writeSharedCacheToSupabase(
    client,
    `daily_news_${key}`,
    payload,
    'current_affairs'
  );
}

export function buildChapterNoteId(
  exam: string,
  topicSlug: string,
  language: NoteLanguage
): string {
  const shortLang = language === 'te_en' ? 'te' : language === 'hi' ? 'hi' : 'en';
  const cleanExam = exam
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '') || 'upsc';
  const cleanTopic = topicSlug
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 96) || 'topic';
  return `${cleanExam}-${cleanTopic}-${shortLang}`;
}

function extractChapterRowPayload<T>(data: unknown): T | null {
  if (!data || typeof data !== 'object') return null;
  const row = data as Record<string, unknown>;
  const nested = row.content ?? row.notes ?? row.data ?? row.payload;
  if (nested && typeof nested === 'object') {
    return nested as T;
  }
  if (
    row.staticFoundation ||
    row.en ||
    row.te_en ||
    row.hi
  ) {
    return row as T;
  }
  return null;
}

export async function readChapterNoteFromCloud<T>(
  client: SupabaseClient,
  subject: string,
  chapter: string,
  language: NoteLanguage,
  exam?: string
): Promise<T | null> {
  const key = buildChapterNotesCacheKey(subject, chapter, language);
  const noteId = exam ? buildChapterNoteId(exam, chapter, language) : null;

  // 1. Primary shared library table: chapter_notes keyed by `${exam}-${topicSlug}-${lang}`
  if (noteId && !unavailableCacheTables.has('chapter_notes')) {
    try {
      const { data, error } = await client
        .from('chapter_notes')
        .select('*')
        .eq('id', noteId)
        .maybeSingle();

      if (!error && data) {
        const payload = extractChapterRowPayload<T>(data);
        if (payload) return payload;
      } else if (isMissingTableOrSchemaError(error)) {
        unavailableCacheTables.add('chapter_notes');
      }
    } catch {
      // Fall back gracefully to chapter_notes_cache / cached_content / localStorage
    }
  }

  // 2. Fallback: legacy chapter_notes_cache table
  if (!unavailableCacheTables.has('chapter_notes_cache')) {
    try {
      const { data, error } = await client
        .from('chapter_notes_cache')
        .select('*')
        .eq('cache_key', key)
        .maybeSingle();

      if (!error && data) {
        const payload = extractChapterRowPayload<T>(data);
        if (payload) return payload;
      } else if (isMissingTableOrSchemaError(error)) {
        unavailableCacheTables.add('chapter_notes_cache');
      } else if (isColumnMismatchError(error)) {
        const byCols = await client
          .from('chapter_notes_cache')
          .select('*')
          .eq('subject', subject)
          .eq('chapter', chapter)
          .eq('language', language)
          .maybeSingle();
        if (isMissingTableOrSchemaError(byCols.error)) {
          unavailableCacheTables.add('chapter_notes_cache');
        } else if (!byCols.error && byCols.data) {
          const payload = extractChapterRowPayload<T>(byCols.data);
          if (payload) return payload;
        }
      }
    } catch {
      // Fall back gracefully to cached_content / localStorage
    }
  }

  return readSharedCacheFromSupabase<T>(client, `chapter_notes_${key}`);
}

export async function writeChapterNoteToCloud(
  client: SupabaseClient,
  subject: string,
  chapter: string,
  language: NoteLanguage,
  payload: unknown,
  exam?: string
): Promise<void> {
  const key = buildChapterNotesCacheKey(subject, chapter, language);
  const shortLang = language === 'te_en' ? 'te' : language === 'hi' ? 'hi' : 'en';
  const noteId = exam ? buildChapterNoteId(exam, chapter, language) : null;

  // 1. Primary shared library table: chapter_notes keyed by `${exam}-${topicSlug}-${lang}`
  if (noteId && !unavailableCacheTables.has('chapter_notes')) {
    try {
      const { error } = await client.from('chapter_notes').upsert(
        {
          id: noteId,
          exam,
          topic_slug: chapter,
          subject,
          chapter,
          language: shortLang,
          content: payload,
          updated_at: new Date().toISOString(),
        },
        { onConflict: 'id' }
      );
      if (error) {
        if (isMissingTableOrSchemaError(error)) {
          unavailableCacheTables.add('chapter_notes');
        } else if (isColumnMismatchError(error)) {
          const retryContent = await client.from('chapter_notes').upsert(
            { id: noteId, content: payload },
            { onConflict: 'id' }
          );
          if (isMissingTableOrSchemaError(retryContent.error)) {
            unavailableCacheTables.add('chapter_notes');
          } else if (retryContent.error) {
            const retryData = await client.from('chapter_notes').upsert(
              { id: noteId, data: payload },
              { onConflict: 'id' }
            );
            if (retryData.error) {
              await client.from('chapter_notes').upsert(
                { id: noteId, notes: payload },
                { onConflict: 'id' }
              );
            }
          }
        }
      }
    } catch {
      // Non-fatal fallback to legacy cache tables
    }
  }

  // 2. Mirror into legacy chapter_notes_cache
  if (!unavailableCacheTables.has('chapter_notes_cache')) {
    try {
      const { error } = await client.from('chapter_notes_cache').upsert(
        {
          cache_key: key,
          subject,
          chapter,
          language,
          content: payload,
          updated_at: new Date().toISOString(),
        },
        { onConflict: 'cache_key' }
      );
      if (error) {
        if (isMissingTableOrSchemaError(error)) {
          unavailableCacheTables.add('chapter_notes_cache');
        } else if (isColumnMismatchError(error)) {
          const retry = await client.from('chapter_notes_cache').upsert(
            { cache_key: key, content: payload },
            { onConflict: 'cache_key' }
          );
          if (isMissingTableOrSchemaError(retry.error)) {
            unavailableCacheTables.add('chapter_notes_cache');
          } else if (retry.error) {
            await client.from('chapter_notes_cache').upsert(
              { cache_key: key, data: payload },
              { onConflict: 'cache_key' }
            );
          }
        }
      }
    } catch {
      // Non-fatal fallback
    }
  }

  await writeSharedCacheToSupabase(
    client,
    `chapter_notes_${key}`,
    payload,
    'learn_note'
  );
}

export async function loadCustomResourceList<T>(
  client: SupabaseClient | null,
  resourceKey: 'ebooks_custom_v16' | 'videos_custom_v16' | 'pyqs_custom_v16'
): Promise<T[]> {
  try {
    const rawLocal = window.localStorage.getItem(`sankalp_${resourceKey}`);
    const localList = rawLocal ? (JSON.parse(rawLocal) as T[]) : [];
    if (!client) return Array.isArray(localList) ? localList : [];

    const cloudList = await readSharedCacheFromSupabase<T[]>(client, resourceKey);
    if (Array.isArray(cloudList) && cloudList.length > 0) {
      window.localStorage.setItem(`sankalp_${resourceKey}`, JSON.stringify(cloudList));
      return cloudList;
    }
    return Array.isArray(localList) ? localList : [];
  } catch {
    return [];
  }
}

export async function saveCustomResourceList<T>(
  client: SupabaseClient | null,
  resourceKey: 'ebooks_custom_v16' | 'videos_custom_v16' | 'pyqs_custom_v16',
  items: T[]
): Promise<void> {
  try {
    window.localStorage.setItem(`sankalp_${resourceKey}`, JSON.stringify(items));
    if (client) {
      await writeSharedCacheToSupabase(client, resourceKey, items, 'custom_resource');
    }
  } catch {
    // Non-fatal localStorage/cloud error
  }
}

export interface UserProgressRecord {
  currentStreak: number;
  bestStreak: number;
  lastCheckinDate: string | null;
  weeklyCheckins: string[];
  activeDates: string[];
  completedNoteIds: string[];
  testResults: TestAttemptResult[];
  updatedAt: string;
}

export const EMPTY_USER_PROGRESS: UserProgressRecord = {
  currentStreak: 0,
  bestStreak: 0,
  lastCheckinDate: null,
  weeklyCheckins: [],
  activeDates: [],
  completedNoteIds: [],
  testResults: [],
  updatedAt: '',
};

export function getTodayISTISO(date: Date = new Date()): string {
  const formatted = date.toLocaleDateString('en-CA', {
    timeZone: 'Asia/Kolkata',
  });
  if (/^\d{4}-\d{2}-\d{2}$/.test(formatted)) {
    return formatted;
  }
  return new Date(date.getTime() + 5.5 * 60 * 60 * 1000)
    .toISOString()
    .slice(0, 10);
}

export function shiftDateISO(baseISO: string, deltaDays: number): string {
  const [y, m, d] = baseISO.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d + deltaDays)).toISOString().slice(0, 10);
}

function isISODateString(val: unknown): val is string {
  return typeof val === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(val);
}

export function sanitizeProgressRecord(raw: unknown): UserProgressRecord {
  if (!raw || typeof raw !== 'object') {
    return { ...EMPTY_USER_PROGRESS };
  }
  const obj = raw as Record<string, unknown>;
  const rawDates = Array.isArray(obj.activeDates ?? obj.active_dates)
    ? ((obj.activeDates ?? obj.active_dates) as unknown[])
    : [];
  const rawWeekly = Array.isArray(obj.weeklyCheckins ?? obj.weekly_checkins)
    ? ((obj.weeklyCheckins ?? obj.weekly_checkins) as unknown[])
    : [];
  const rawLastCheckin = obj.lastCheckinDate ?? obj.last_checkin_date;
  const lastCheckinDate = isISODateString(rawLastCheckin)
    ? rawLastCheckin
    : null;

  const cleanDates = Array.from(
    new Set(
      [...rawDates, ...rawWeekly, ...(lastCheckinDate ? [lastCheckinDate] : [])]
        .filter(isISODateString)
    )
  ).sort();

  const cleanWeekly = Array.from(new Set(rawWeekly.filter(isISODateString))).sort();

  const rawNotes = Array.isArray(obj.completedNoteIds ?? obj.completed_note_ids)
    ? ((obj.completedNoteIds ?? obj.completed_note_ids) as unknown[])
    : [];
  const cleanNotes = Array.from(
    new Set(
      rawNotes.filter(
        (id): id is string => typeof id === 'string' && id.trim().length > 0
      )
    )
  );

  const rawTests = Array.isArray(obj.testResults ?? obj.test_results)
    ? ((obj.testResults ?? obj.test_results) as unknown[])
    : [];
  const cleanTests = rawTests.filter(
    (t): t is TestAttemptResult =>
      Boolean(t) &&
      typeof t === 'object' &&
      typeof (t as TestAttemptResult).id === 'string' &&
      typeof (t as TestAttemptResult).packTitle === 'string'
  );

  const currentNum = Number(obj.currentStreak ?? obj.current_streak);
  const bestNum = Number(obj.bestStreak ?? obj.best_streak);
  const resolvedLastCheckin =
    lastCheckinDate || (cleanDates.length > 0 ? cleanDates[cleanDates.length - 1] : null);

  return {
    currentStreak:
      Number.isFinite(currentNum) && currentNum > 0 ? Math.floor(currentNum) : 0,
    bestStreak: Number.isFinite(bestNum) && bestNum > 0 ? Math.floor(bestNum) : 0,
    lastCheckinDate: resolvedLastCheckin,
    weeklyCheckins: cleanWeekly,
    activeDates: cleanDates,
    completedNoteIds: cleanNotes,
    testResults: cleanTests,
    updatedAt:
      typeof obj.updatedAt === 'string'
        ? obj.updatedAt
        : typeof obj.updated_at === 'string'
        ? obj.updated_at
        : '',
  };
}

/**
 * Computes current streak, personal best, today check-in state, weekly check-ins, and last 7 days strip
 * strictly from IST calendar dates (`YYYY-MM-DD` in Asia/Kolkata).
 * Automatically resets `streakDays` to `0` if yesterday (or earlier) was missed.
 */
export function computeStreakMetrics(
  activeDates: string[],
  storedBestStreak: number,
  todayISO: string = getTodayISTISO(),
  storedCurrentStreak: number = 0,
  storedLastCheckinDate: string | null = null
): {
  streakDays: number;
  bestStreak: number;
  checkedInToday: boolean;
  lastCheckinDate: string | null;
  weeklyCheckins: string[];
  weeklyActivity: DailyActivity[];
  cleanDates: string[];
} {
  const mergedInput = [
    ...activeDates,
    ...(isISODateString(storedLastCheckinDate) ? [storedLastCheckinDate] : []),
  ];
  const cleanDates = Array.from(
    new Set(mergedInput.filter((d) => isISODateString(d) && d <= todayISO))
  ).sort();

  const dateSet = new Set(cleanDates);
  const yesterdayISO = shiftDateISO(todayISO, -1);
  const checkedInToday =
    dateSet.has(todayISO) || storedLastCheckinDate === todayISO;
  const hasYesterday =
    dateSet.has(yesterdayISO) || storedLastCheckinDate === yesterdayISO;

  // Contiguous run from today (if checked in today) or yesterday (if checked in yesterday)
  let contiguousRun = 0;
  if (checkedInToday || hasYesterday) {
    let cursor = checkedInToday ? todayISO : yesterdayISO;
    while (dateSet.has(cursor)) {
      contiguousRun += 1;
      cursor = shiftDateISO(cursor, -1);
    }
    if (contiguousRun === 0) contiguousRun = 1;
  }

  // Respect stored current_streak when last_checkin_date is today or yesterday in IST; reset to 0 if missed
  const validStoredCurrent =
    checkedInToday || hasYesterday
      ? Math.max(0, Math.floor(Number(storedCurrentStreak) || 0))
      : 0;
  const streakDays =
    checkedInToday || hasYesterday
      ? Math.max(contiguousRun, validStoredCurrent)
      : 0;

  let longestHistoricalRun = 0;
  let currentRun = 0;
  let prevDate = '';
  for (const d of cleanDates) {
    if (prevDate && shiftDateISO(prevDate, 1) === d) {
      currentRun += 1;
    } else {
      currentRun = 1;
    }
    if (currentRun > longestHistoricalRun) {
      longestHistoricalRun = currentRun;
    }
    prevDate = d;
  }

  const bestStreak = Math.max(
    0,
    Math.floor(Number(storedBestStreak) || 0),
    longestHistoricalRun,
    streakDays
  );

  const [y, m, d] = todayISO.split('-').map(Number);
  const weeklyActivity: DailyActivity[] = [-6, -5, -4, -3, -2, -1, 0].map(
    (offset) => {
      const dt = new Date(Date.UTC(y, m - 1, d + offset));
      const dateISO = dt.toISOString().slice(0, 10);
      const label = dt.toLocaleDateString('en-US', {
        weekday: 'short',
        timeZone: 'UTC',
      });
      const active = dateSet.has(dateISO);
      return {
        dateISO,
        label,
        active,
        minutesStudied: active ? 60 : 0,
      };
    }
  );

  const weeklyCheckins = weeklyActivity
    .filter((day) => day.active)
    .map((day) => day.dateISO);

  const lastCheckinDate = checkedInToday
    ? todayISO
    : cleanDates.length > 0
    ? cleanDates[cleanDates.length - 1]
    : storedLastCheckinDate;

  return {
    streakDays,
    bestStreak,
    checkedInToday,
    lastCheckinDate,
    weeklyCheckins,
    weeklyActivity,
    cleanDates,
  };
}

export function applyDailyCheckin(
  prev: UserProgressRecord,
  todayISO: string = getTodayISTISO()
): UserProgressRecord {
  const yesterdayISO = shiftDateISO(todayISO, -1);
  const prevMetrics = computeStreakMetrics(
    prev.activeDates,
    prev.bestStreak,
    todayISO,
    prev.currentStreak,
    prev.lastCheckinDate
  );

  if (prevMetrics.checkedInToday) {
    return {
      ...prev,
      currentStreak: prevMetrics.streakDays,
      bestStreak: prevMetrics.bestStreak,
      lastCheckinDate: todayISO,
      weeklyCheckins: prevMetrics.weeklyCheckins,
      activeDates: prevMetrics.cleanDates,
      updatedAt: new Date().toISOString(),
    };
  }

  const wasYesterdayActive =
    prev.lastCheckinDate === yesterdayISO ||
    prevMetrics.cleanDates.includes(yesterdayISO);
  const nextStreak = wasYesterdayActive
    ? Math.max(1, prevMetrics.streakDays + 1)
    : 1;
  const nextBest = Math.max(prevMetrics.bestStreak, nextStreak);
  const nextActiveDates = Array.from(
    new Set([...prevMetrics.cleanDates, todayISO])
  ).sort();
  const nextMetrics = computeStreakMetrics(
    nextActiveDates,
    nextBest,
    todayISO,
    nextStreak,
    todayISO
  );

  return {
    ...prev,
    currentStreak: nextStreak,
    bestStreak: nextMetrics.bestStreak,
    lastCheckinDate: todayISO,
    weeklyCheckins: nextMetrics.weeklyCheckins,
    activeDates: nextMetrics.cleanDates,
    updatedAt: new Date().toISOString(),
  };
}

function getUserProgressStorageKey(userId?: string | null): string {
  return userId
    ? `sankalp_user_progress_v2_${userId}`
    : 'sankalp_user_progress_v2_guest';
}

export function loadLocalUserProgress(userId?: string | null): UserProgressRecord {
  try {
    const raw = window.localStorage.getItem(getUserProgressStorageKey(userId));
    if (!raw) return { ...EMPTY_USER_PROGRESS };
    return sanitizeProgressRecord(JSON.parse(raw));
  } catch {
    return { ...EMPTY_USER_PROGRESS };
  }
}

export function saveLocalUserProgress(
  userId: string | null | undefined,
  record: UserProgressRecord
): void {
  try {
    window.localStorage.setItem(
      getUserProgressStorageKey(userId),
      JSON.stringify(record)
    );
  } catch {
    // Ignore storage quota errors
  }
}

export function mergeUserProgressRecords(
  localRec: UserProgressRecord,
  cloudRec: UserProgressRecord | null
): UserProgressRecord {
  if (!cloudRec) return localRec;

  const todayISO = getTodayISTISO();
  const activeDates = Array.from(
    new Set([...localRec.activeDates, ...cloudRec.activeDates])
  ).sort();
  const completedNoteIds = Array.from(
    new Set([...localRec.completedNoteIds, ...cloudRec.completedNoteIds])
  );

  const testById = new Map<string, TestAttemptResult>();
  for (const t of [...cloudRec.testResults, ...localRec.testResults]) {
    if (t?.id && !testById.has(t.id)) {
      testById.set(t.id, t);
    }
  }
  const testResults = Array.from(testById.values()).sort((a, b) =>
    (b.completedAtISO || '').localeCompare(a.completedAtISO || '')
  );

  const lastCheckinCandidates = [
    localRec.lastCheckinDate,
    cloudRec.lastCheckinDate,
    activeDates.length > 0 ? activeDates[activeDates.length - 1] : null,
  ].filter(isISODateString);
  const latestCheckin =
    lastCheckinCandidates.length > 0
      ? lastCheckinCandidates.sort()[lastCheckinCandidates.length - 1]
      : null;

  const metrics = computeStreakMetrics(
    activeDates,
    Math.max(localRec.bestStreak, cloudRec.bestStreak),
    todayISO,
    Math.max(localRec.currentStreak, cloudRec.currentStreak),
    latestCheckin
  );

  return {
    currentStreak: metrics.streakDays,
    bestStreak: metrics.bestStreak,
    lastCheckinDate: metrics.lastCheckinDate,
    weeklyCheckins: metrics.weeklyCheckins,
    activeDates: metrics.cleanDates,
    completedNoteIds,
    testResults,
    updatedAt: new Date().toISOString(),
  };
}

export async function loadUserProgressFromCloud(
  client: SupabaseClient,
  userId: string
): Promise<UserProgressRecord | null> {
  try {
    const [profileRes, progressRes, cached] = await Promise.all([
      client.from('profiles').select('*').eq('id', userId).maybeSingle(),
      client.from('user_progress').select('*').eq('user_id', userId).maybeSingle(),
      readSharedCacheFromSupabase<unknown>(client, `user_progress_v2_${userId}`),
    ]);

    const parts: UserProgressRecord[] = [];
    if (!profileRes.error && profileRes.data) {
      parts.push(sanitizeProgressRecord(profileRes.data));
    }
    if (!progressRes.error && progressRes.data) {
      parts.push(sanitizeProgressRecord(progressRes.data));
    }
    if (cached) {
      parts.push(sanitizeProgressRecord(cached));
    }

    if (parts.length === 0) return null;
    return parts.reduce((acc, item) => mergeUserProgressRecords(acc, item));
  } catch {
    return null;
  }
}

export async function saveUserProgressToCloud(
  client: SupabaseClient,
  userId: string,
  record: UserProgressRecord
): Promise<void> {
  const todayISO = getTodayISTISO();
  const metrics = computeStreakMetrics(
    record.activeDates,
    record.bestStreak,
    todayISO,
    record.currentStreak,
    record.lastCheckinDate
  );
  const normalized: UserProgressRecord = {
    ...record,
    currentStreak: metrics.streakDays,
    bestStreak: metrics.bestStreak,
    lastCheckinDate: metrics.lastCheckinDate,
    weeklyCheckins: metrics.weeklyCheckins,
    activeDates: metrics.cleanDates,
    updatedAt: record.updatedAt || new Date().toISOString(),
  };

  try {
    // 1. Save directly to Supabase profiles table
    const profilePayload = {
      id: userId,
      current_streak: normalized.currentStreak,
      best_streak: normalized.bestStreak,
      last_checkin_date: normalized.lastCheckinDate,
      weekly_checkins: normalized.weeklyCheckins,
      updated_at: normalized.updatedAt,
    };
    const { error: profErr } = await client
      .from('profiles')
      .upsert(profilePayload, { onConflict: 'id' });

    if (profErr) {
      // Retry without weekly_checkins/updated_at if schema has partial columns
      await client.from('profiles').upsert(
        {
          id: userId,
          current_streak: normalized.currentStreak,
          best_streak: normalized.bestStreak,
          last_checkin_date: normalized.lastCheckinDate,
        },
        { onConflict: 'id' }
      );
    }

    // 2. Mirror full progress payload (including completedNoteIds & testResults) to cached_content & user_progress
    await writeSharedCacheToSupabase(
      client,
      `user_progress_v2_${userId}`,
      normalized,
      'user_progress'
    );

    void client.from('user_progress').upsert(
      {
        user_id: userId,
        active_dates: normalized.activeDates,
        best_streak: normalized.bestStreak,
        completed_note_ids: normalized.completedNoteIds,
        test_results: normalized.testResults.slice(0, 50),
        updated_at: normalized.updatedAt,
      },
      { onConflict: 'user_id' }
    );
  } catch {
    // Non-fatal: localStorage and cached_content handle persistence seamlessly
  }
}

export const SESSION_TOKEN_STORAGE_KEY = 'sankalp_session_token';
export const LAST_ACTIVITY_STORAGE_KEY = 'sankalp_last_activity';
export const IDLE_TIMEOUT_MS = 30 * 60 * 1000;

let pendingFreshSessionToken: string | null = null;

export function generateSessionToken(): string {
  if (
    typeof crypto !== 'undefined' &&
    typeof crypto.randomUUID === 'function'
  ) {
    return crypto.randomUUID();
  }
  if (
    typeof crypto !== 'undefined' &&
    typeof crypto.getRandomValues === 'function'
  ) {
    const bytes = new Uint8Array(16);
    crypto.getRandomValues(bytes);
    bytes[6] = (bytes[6] & 0x0f) | 0x40;
    bytes[8] = (bytes[8] & 0x3f) | 0x80;
    const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
    return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
  }
  return `sess_${Date.now()}_${Math.random().toString(36).slice(2, 12)}`;
}

export function getStoredSessionToken(): string | null {
  try {
    const val = window.localStorage.getItem(SESSION_TOKEN_STORAGE_KEY);
    return val && val.trim() ? val.trim() : null;
  } catch {
    return null;
  }
}

export function setStoredSessionToken(token: string): void {
  try {
    window.localStorage.setItem(SESSION_TOKEN_STORAGE_KEY, token);
  } catch {
    // Ignore storage quota errors
  }
}

export function getLastActivityTimestamp(): number | null {
  try {
    const raw = window.localStorage.getItem(LAST_ACTIVITY_STORAGE_KEY);
    if (!raw) return null;
    const parsed = Number(raw);
    return Number.isFinite(parsed) && parsed > 0 ? parsed : null;
  } catch {
    return null;
  }
}

export function recordLastActivity(ts: number = Date.now()): void {
  try {
    window.localStorage.setItem(LAST_ACTIVITY_STORAGE_KEY, ts.toString());
  } catch {
    // Ignore storage quota errors
  }
}

export function isSessionIdleExpired(now: number = Date.now()): boolean {
  const lastActivity = getLastActivityTimestamp();
  if (!lastActivity) return false;
  return now - lastActivity > IDLE_TIMEOUT_MS;
}

export function clearStoredSessionState(): void {
  pendingFreshSessionToken = null;
  try {
    window.localStorage.removeItem(SESSION_TOKEN_STORAGE_KEY);
    window.localStorage.removeItem(LAST_ACTIVITY_STORAGE_KEY);
  } catch {
    // Ignore storage errors
  }
}

export function prepareFreshSessionToken(): string {
  const token = generateSessionToken();
  pendingFreshSessionToken = token;
  setStoredSessionToken(token);
  recordLastActivity(Date.now());
  return token;
}

export function consumePendingFreshSessionToken(): string | null {
  const token = pendingFreshSessionToken;
  pendingFreshSessionToken = null;
  return token;
}

export function clearPendingFreshSessionToken(): void {
  pendingFreshSessionToken = null;
}

export async function registerActiveSessionInCloud(
  client: SupabaseClient,
  userId: string,
  sessionToken: string
): Promise<boolean> {
  setStoredSessionToken(sessionToken);
  recordLastActivity(Date.now());
  try {
    const { error } = await client
      .from('profiles')
      .upsert(
        {
          id: userId,
          active_session_id: sessionToken,
          updated_at: new Date().toISOString(),
        },
        { onConflict: 'id' }
      );

    if (!error) {
      return true;
    }

    const retry = await client
      .from('profiles')
      .upsert(
        {
          id: userId,
          active_session_id: sessionToken,
        },
        { onConflict: 'id' }
      );

    if (!retry.error) {
      return true;
    }

    // Fallback mirror if active_session_id column has not been added to profiles yet
    await writeSharedCacheToSupabase(
      client,
      `active_session_v1_${userId}`,
      { active_session_id: sessionToken },
      'active_session'
    );
    return false;
  } catch {
    return false;
  }
}

export async function fetchActiveSessionIdFromCloud(
  client: SupabaseClient,
  userId: string
): Promise<{ activeSessionId: string | null; columnSupported: boolean }> {
  try {
    const { data, error } = await client
      .from('profiles')
      .select('active_session_id')
      .eq('id', userId)
      .maybeSingle();

    if (!error) {
      const row = data as Record<string, unknown> | null;
      const val =
        row && typeof row.active_session_id === 'string'
          ? row.active_session_id.trim()
          : '';
      return { activeSessionId: val || null, columnSupported: true };
    }

    if (error.code === '42703' || error.code === 'PGRST204') {
      const cached = await readSharedCacheFromSupabase<{
        active_session_id?: string;
      }>(client, `active_session_v1_${userId}`);
      const val =
        typeof cached?.active_session_id === 'string'
          ? cached.active_session_id.trim()
          : '';
      return { activeSessionId: val || null, columnSupported: false };
    }

    return { activeSessionId: null, columnSupported: true };
  } catch {
    return { activeSessionId: null, columnSupported: true };
  }
}




