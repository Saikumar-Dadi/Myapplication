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
  is_pro: boolean;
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

const GUEST_TRIAL_STORAGE_KEY = 'sankalp_guest_trial_v1';
const GUEST_TRIAL_DURATION_MS = 3 * 24 * 60 * 60 * 1000;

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

let cachedClient: SupabaseClient | null = null;
let clientPromise: Promise<SupabaseClient | null> | null = null;

export async function getSupabaseClient(): Promise<SupabaseClient | null> {
  if (cachedClient) return cachedClient;
  if (clientPromise) return clientPromise;

  clientPromise = (async () => {
    let url = normalizeSupabaseUrl(import.meta.env.VITE_SUPABASE_URL || '');
    let anonKey = normalizeAnonKey(import.meta.env.VITE_SUPABASE_ANON_KEY || '');

    if (!url || !anonKey) {
      try {
        const res = await fetch('/api/public-config');
        if (res.ok) {
          const cfg = (await res.json()) as {
            supabaseUrl?: string;
            supabaseAnonKey?: string;
          };
          url = normalizeSupabaseUrl(cfg.supabaseUrl || '');
          anonKey = normalizeAnonKey(cfg.supabaseAnonKey || '');
        }
      } catch {
        // Ignore network error during bootstrap
      }
    }

    if (!url || !anonKey) {
      return null;
    }

    try {
      cachedClient = createClient(url, anonKey, {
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
      return { startedAt: null, active: false, expired: false, daysRemaining: 3 };
    }
    const parsed = JSON.parse(raw) as { startedAt?: unknown };
    const startedAt = Number(parsed?.startedAt);
    if (!Number.isFinite(startedAt) || startedAt <= 0) {
      return { startedAt: null, active: false, expired: false, daysRemaining: 3 };
    }
    const elapsed = Date.now() - startedAt;
    const remainingMs = GUEST_TRIAL_DURATION_MS - elapsed;
    if (remainingMs <= 0) {
      return { startedAt, active: false, expired: true, daysRemaining: 0 };
    }
    const daysRemaining = Math.max(1, Math.ceil(remainingMs / (24 * 60 * 60 * 1000)));
    return { startedAt, active: true, expired: false, daysRemaining };
  } catch {
    return { startedAt: null, active: false, expired: false, daysRemaining: 3 };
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
      };
    }

    // Create profile row if missing
    const newProfile: Record<string, unknown> = {
      id: userId,
      email: email ?? null,
      selected_exam: defaults.selectedExam,
      target_date: defaults.targetDate,
      daily_hours: defaults.dailyHours,
      is_pro: ownerBypass || hasActiveSub,
      updated_at: new Date().toISOString(),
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

    return {
      id: userId,
      email,
      username: fallbackUsername,
      selected_exam: defaults.selectedExam,
      target_date: defaults.targetDate,
      daily_hours: defaults.dailyHours,
      preferred_language: fallbackLanguage,
      is_pro: ownerBypass || hasActiveSub,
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

export async function readSharedCacheFromSupabase<T>(
  client: SupabaseClient,
  cacheKey: string
): Promise<T | null> {
  try {
    const { data, error } = await client
      .from('cached_content')
      .select('*')
      .eq('cache_key', cacheKey)
      .maybeSingle();
    if (error || !data) return null;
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
      const retry = await client.from('cached_content').upsert(
        {
          cache_key: cacheKey,
          content: payload,
        },
        { onConflict: 'cache_key' }
      );
      if (retry.error) {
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
  activeDates: string[];
  bestStreak: number;
  completedNoteIds: string[];
  testResults: TestAttemptResult[];
  updatedAt: string;
}

export const EMPTY_USER_PROGRESS: UserProgressRecord = {
  activeDates: [],
  bestStreak: 0,
  completedNoteIds: [],
  testResults: [],
  updatedAt: '',
};

export function getTodayISTISO(): string {
  return new Date(Date.now() + 5.5 * 60 * 60 * 1000).toISOString().slice(0, 10);
}

export function shiftDateISO(baseISO: string, deltaDays: number): string {
  const [y, m, d] = baseISO.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d + deltaDays)).toISOString().slice(0, 10);
}

export function sanitizeProgressRecord(raw: unknown): UserProgressRecord {
  if (!raw || typeof raw !== 'object') {
    return { ...EMPTY_USER_PROGRESS };
  }
  const obj = raw as Record<string, unknown>;
  const rawDates = Array.isArray(obj.activeDates ?? obj.active_dates)
    ? ((obj.activeDates ?? obj.active_dates) as unknown[])
    : [];
  const cleanDates = Array.from(
    new Set(
      rawDates
        .filter((d): d is string => typeof d === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(d))
    )
  ).sort();

  const rawNotes = Array.isArray(obj.completedNoteIds ?? obj.completed_note_ids)
    ? ((obj.completedNoteIds ?? obj.completed_note_ids) as unknown[])
    : [];
  const cleanNotes = Array.from(
    new Set(rawNotes.filter((id): id is string => typeof id === 'string' && id.trim().length > 0))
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

  const bestNum = Number(obj.bestStreak ?? obj.best_streak);
  return {
    activeDates: cleanDates,
    bestStreak: Number.isFinite(bestNum) && bestNum > 0 ? Math.floor(bestNum) : 0,
    completedNoteIds: cleanNotes,
    testResults: cleanTests,
    updatedAt: typeof obj.updatedAt === 'string'
      ? obj.updatedAt
      : typeof obj.updated_at === 'string'
      ? obj.updated_at
      : '',
  };
}

/**
 * Computes current streak, personal best, today check-in state, and last 7 days strip
 * strictly from real logged calendar dates (`YYYY-MM-DD`).
 * Automatically resets `streakDays` to `0` if yesterday (or earlier) was missed.
 */
export function computeStreakMetrics(
  activeDates: string[],
  storedBestStreak: number,
  todayISO: string = getTodayISTISO()
): {
  streakDays: number;
  bestStreak: number;
  checkedInToday: boolean;
  weeklyActivity: DailyActivity[];
  cleanDates: string[];
} {
  const cleanDates = Array.from(
    new Set(
      activeDates.filter(
        (d) => typeof d === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(d) && d <= todayISO
      )
    )
  ).sort();

  const dateSet = new Set(cleanDates);
  const yesterdayISO = shiftDateISO(todayISO, -1);
  const checkedInToday = dateSet.has(todayISO);

  // Streak stays alive only if user checked in today OR yesterday; otherwise missed day resets to 0
  let streakDays = 0;
  if (checkedInToday || dateSet.has(yesterdayISO)) {
    let cursor = checkedInToday ? todayISO : yesterdayISO;
    while (dateSet.has(cursor)) {
      streakDays += 1;
      cursor = shiftDateISO(cursor, -1);
    }
  }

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
  const weeklyActivity: DailyActivity[] = [-6, -5, -4, -3, -2, -1, 0].map((offset) => {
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
  });

  return {
    streakDays,
    bestStreak,
    checkedInToday,
    weeklyActivity,
    cleanDates,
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

  return {
    activeDates,
    bestStreak: Math.max(localRec.bestStreak, cloudRec.bestStreak),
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
    const { data, error } = await client
      .from('user_progress')
      .select('*')
      .eq('user_id', userId)
      .maybeSingle();

    if (!error && data) {
      return sanitizeProgressRecord(data);
    }

    const cached = await readSharedCacheFromSupabase<unknown>(
      client,
      `user_progress_v2_${userId}`
    );
    if (cached) {
      return sanitizeProgressRecord(cached);
    }
    return null;
  } catch {
    return null;
  }
}

export async function saveUserProgressToCloud(
  client: SupabaseClient,
  userId: string,
  record: UserProgressRecord
): Promise<void> {
  try {
    await writeSharedCacheToSupabase(
      client,
      `user_progress_v2_${userId}`,
      record,
      'user_progress'
    );

    void client.from('user_progress').upsert(
      {
        user_id: userId,
        active_dates: record.activeDates,
        best_streak: record.bestStreak,
        completed_note_ids: record.completedNoteIds,
        test_results: record.testResults.slice(0, 50),
        updated_at: record.updatedAt || new Date().toISOString(),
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




