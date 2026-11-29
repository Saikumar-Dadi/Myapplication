import { createClient, SupabaseClient } from '@supabase/supabase-js';
import { ExamId, StudyDay } from '../types';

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
  selected_exam: ExamId;
  target_date: string;
  daily_hours: number;
  is_pro: boolean;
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

export async function fetchOrCreateUserProfile(
  client: SupabaseClient,
  userId: string,
  email: string | undefined,
  defaults: {
    selectedExam: ExamId;
    targetDate: string;
    dailyHours: number;
  }
): Promise<UserProfile | null> {
  try {
    const { data, error } = await client
      .from('profiles')
      .select('*')
      .eq('id', userId)
      .maybeSingle();

    const ownerBypass = isOwnerEmail(email);

    if (!error && data) {
      const row = data as Record<string, unknown>;
      const rawExam = row.selected_exam ?? row.exam_id;
      const rawDate = row.target_date ?? row.exam_date;
      const rawHours = Number(row.daily_hours);
      const effectivePro = ownerBypass || Boolean(row.is_pro);

      if (ownerBypass && !row.is_pro) {
        void client
          .from('profiles')
          .update({ is_pro: true, updated_at: new Date().toISOString() })
          .eq('id', userId);
      }

      return {
        id: userId,
        email: typeof row.email === 'string' ? row.email : email,
        selected_exam: isValidExamId(rawExam) ? rawExam : defaults.selectedExam,
        target_date:
          typeof rawDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(rawDate)
            ? rawDate
            : defaults.targetDate,
        daily_hours:
          Number.isFinite(rawHours) && rawHours >= 1 && rawHours <= 14
            ? rawHours
            : defaults.dailyHours,
        is_pro: effectivePro,
      };
    }

    // Create profile row if missing
    const newProfile = {
      id: userId,
      email: email ?? null,
      selected_exam: defaults.selectedExam,
      target_date: defaults.targetDate,
      daily_hours: defaults.dailyHours,
      is_pro: ownerBypass,
      updated_at: new Date().toISOString(),
    };

    const upsertRes = await client
      .from('profiles')
      .upsert(newProfile, { onConflict: 'id' })
      .select('*')
      .maybeSingle();

    if (upsertRes.error) {
      // Retry without optional columns (email / updated_at) in case schema is minimal
      const minimalProfile = {
        id: userId,
        selected_exam: defaults.selectedExam,
        target_date: defaults.targetDate,
        daily_hours: defaults.dailyHours,
        is_pro: ownerBypass,
      };
      await client.from('profiles').upsert(minimalProfile, { onConflict: 'id' });
    }

    return {
      id: userId,
      email,
      selected_exam: defaults.selectedExam,
      target_date: defaults.targetDate,
      daily_hours: defaults.dailyHours,
      is_pro: ownerBypass,
    };
  } catch {
    return null;
  }
}

export async function updateUserProfileSettings(
  client: SupabaseClient,
  userId: string,
  settings: Partial<{
    selected_exam: ExamId;
    target_date: string;
    daily_hours: number;
    is_pro: boolean;
  }>
): Promise<boolean> {
  try {
    const payload: Record<string, unknown> = {
      id: userId,
      ...settings,
      updated_at: new Date().toISOString(),
    };
    const { error } = await client
      .from('profiles')
      .upsert(payload, { onConflict: 'id' });

    if (error) {
      const minimalPayload: Record<string, unknown> = {
        id: userId,
        ...settings,
      };
      const retry = await client
        .from('profiles')
        .upsert(minimalPayload, { onConflict: 'id' });
      return !retry.error;
    }
    return true;
  } catch {
    return false;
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


