import {
  buildBlueprintBatches,
  getSectionalMiniConfig,
} from '../data/mockBlueprints';
import {
  getSupabaseClient,
  readSharedCacheFromSupabase,
  writeSharedCacheToSupabase,
} from '../lib/supabase';
import {
  ExamId,
  ExamMockBlueprint,
  MockSectionAllocation,
  NoteLanguage,
  QuizPack,
  QuizQuestion,
} from '../types';
import { getCached, setCached } from './cache';
import {
  hasTargetLanguageScript,
  postServerApi,
  PROD_CACHE_VERSION,
  translateSectionToLanguage,
} from './geminiService';

const MOCK_BATCH_SIZE = 10;
const BATCH_TIMEOUT_MS = 30_000;
const MAX_BATCH_RETRIES = 2;
const BATCH_RETRY_DELAY_MS = 2_000;

export interface MockGenerationProgress {
  completedBatches: number;
  totalBatches: number;
  questionsReady: number;
  totalTarget: number;
  label: string;
}

interface BatchResponse {
  batchIndex: number;
  questions: QuizQuestion[];
  error?: string;
}

function abortableSleep(ms: number, signal?: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) {
      reject(new DOMException('Aborted', 'AbortError'));
      return;
    }
    const timer = setTimeout(() => {
      signal?.removeEventListener('abort', onAbort);
      resolve();
    }, ms);
    const onAbort = () => {
      clearTimeout(timer);
      reject(new DOMException('Aborted', 'AbortError'));
    };
    signal?.addEventListener('abort', onAbort, { once: true });
  });
}

async function fetchMockBatch(params: {
  examId: ExamId;
  blueprintId: string;
  mode: 'full_mock' | 'sectional_mini' | 'current_affairs';
  batchIndex: number;
  totalBatches: number;
  sectionPlan: MockSectionAllocation[];
  language: NoteLanguage;
  setSeed: string;
  subject?: string;
  topicTitle?: string;
  forceRefresh?: boolean;
  accessToken?: string | null;
  signal?: AbortSignal;
}): Promise<QuizQuestion[]> {
  const payloadBody: Record<string, unknown> = {
    examId: params.examId,
    blueprintId: params.blueprintId,
    mode: params.mode,
    batchIndex: params.batchIndex,
    totalBatches: params.totalBatches,
    sectionPlan: params.sectionPlan,
    language: params.language,
    setSeed: params.setSeed,
    subject: params.subject,
    topicTitle: params.topicTitle,
    forceRefresh: Boolean(params.forceRefresh),
  };

  let lastError: unknown = null;

  for (let attempt = 0; attempt <= MAX_BATCH_RETRIES; attempt++) {
    if (params.signal?.aborted) {
      throw new DOMException('Aborted', 'AbortError');
    }

    try {
      const parsed = await postServerApi<BatchResponse | null>(
        'test-series/generate-batch',
        payloadBody,
        {
          accessToken: params.accessToken,
          signal: params.signal,
          timeoutMs: BATCH_TIMEOUT_MS,
        }
      );

      if (!parsed || !Array.isArray(parsed.questions) || parsed.questions.length === 0) {
        throw new Error(
          parsed?.error || `Batch ${params.batchIndex + 1} returned empty questions`
        );
      }
      return parsed.questions;
    } catch (err: unknown) {
      if (params.signal?.aborted || (err instanceof Error && err.name === 'AbortError')) {
        throw new DOMException('Aborted', 'AbortError');
      }
      lastError = err;
      if (attempt < MAX_BATCH_RETRIES) {
        await abortableSleep(BATCH_RETRY_DELAY_MS, params.signal);
      }
    }
  }

  throw lastError instanceof Error
    ? lastError
    : new Error(`Batch ${params.batchIndex + 1} failed after retries. Please resume.`);
}

export function getFullMockStorageKey(
  blueprintId: string,
  language: NoteLanguage,
  setSeed: string
): string {
  return `sankalp_fullmock_v27_b10_${blueprintId}_${language}_${setSeed}`;
}

function getLegacyFullMockStorageKey(
  blueprintId: string,
  language: NoteLanguage,
  setSeed: string
): string {
  return `sankalp_fullmock_v26_${blueprintId}_${language}_${setSeed}`;
}

function stitchContiguousBatches(
  resultsByBatch: QuizQuestion[][],
  blueprintId: string,
  setSeed: string
): { questions: QuizQuestion[]; contiguousBatches: number } {
  const stitched: QuizQuestion[] = [];
  let contiguousBatches = 0;

  for (let bIdx = 0; bIdx < resultsByBatch.length; bIdx++) {
    const batchQs = resultsByBatch[bIdx];
    if (!batchQs || batchQs.length === 0) break;
    contiguousBatches += 1;
    for (let qIdx = 0; qIdx < batchQs.length; qIdx++) {
      const q = batchQs[qIdx];
      stitched.push({
        ...q,
        id: `${blueprintId}-${setSeed}-b${bIdx}-q${qIdx}`,
      });
    }
  }

  return { questions: stitched, contiguousBatches };
}

function buildMockPack(
  blueprint: ExamMockBlueprint,
  setSeed: string,
  questions: QuizQuestion[],
  overrideTitle?: string
): QuizPack {
  return {
    id: blueprint.packId,
    title:
      overrideTitle ||
      (setSeed === 'set1'
        ? blueprint.title
        : `${blueprint.title} (${setSeed.toUpperCase()})`),
    subtitle: `${questions.length} / ${blueprint.totalQuestions} Questions · ${blueprint.maxMarks} Marks (${blueprint.markingLabel}) · ${blueprint.durationMinutes} Mins`,
    durationSeconds: blueprint.durationMinutes * 60,
    positiveMarks: blueprint.positiveMarks,
    negativeMarks: blueprint.negativeMarks,
    maxMarks: blueprint.maxMarks,
    blueprintId: blueprint.id,
    questions,
    sources: [],
  };
}

export async function generateFullOfficialMock(params: {
  blueprint: ExamMockBlueprint;
  language: NoteLanguage;
  setSeed?: string;
  overrideTitle?: string;
  forceRefresh?: boolean;
  accessToken?: string | null;
  signal?: AbortSignal;
  onProgress?: (progress: MockGenerationProgress) => void;
  onFirstBatchReady?: (partialPack: QuizPack, progress: MockGenerationProgress) => void;
  onBatchUpdate?: (updatedPack: QuizPack, progress: MockGenerationProgress) => void;
  onBackgroundError?: (message: string, progress: MockGenerationProgress) => void;
}): Promise<QuizPack> {
  const {
    blueprint,
    language,
    setSeed = 'set1',
    overrideTitle,
    forceRefresh = false,
    accessToken,
    signal,
    onProgress,
    onFirstBatchReady,
    onBatchUpdate,
    onBackgroundError,
  } = params;

  const localKey = getFullMockStorageKey(blueprint.id, language, setSeed);
  const legacyLocalKey = getLegacyFullMockStorageKey(blueprint.id, language, setSeed);
  const cloudKey = `fullmock_v27_b10_${blueprint.id}_${language}_${setSeed}`;
  const legacyCloudKey = `fullmock_v26_${blueprint.id}_${language}_${setSeed}`;
  const minAcceptedCount = Math.max(25, Math.floor(blueprint.totalQuestions * 0.85));

  // 1. Check completed full mock cache first (localStorage -> Supabase, including legacy v26)
  if (!forceRefresh) {
    for (const key of [localKey, legacyLocalKey]) {
      const localHit = getCached<{ pack: QuizPack }>(key);
      if (
        localHit?.data?.pack &&
        Array.isArray(localHit.data.pack.questions) &&
        localHit.data.pack.questions.length >= minAcceptedCount
      ) {
        const finalPack = overrideTitle
          ? { ...localHit.data.pack, title: overrideTitle }
          : localHit.data.pack;
        const doneProg: MockGenerationProgress = {
          completedBatches: Math.ceil(blueprint.totalQuestions / MOCK_BATCH_SIZE),
          totalBatches: Math.ceil(blueprint.totalQuestions / MOCK_BATCH_SIZE),
          questionsReady: finalPack.questions.length,
          totalTarget: finalPack.questions.length,
          label: `Loaded ${finalPack.questions.length}/${finalPack.questions.length} Qs`,
        };
        onFirstBatchReady?.(finalPack, doneProg);
        return finalPack;
      }
    }

    try {
      const client = await getSupabaseClient();
      if (client) {
        for (const cKey of [cloudKey, legacyCloudKey]) {
          const cloudHit = await readSharedCacheFromSupabase<{ pack?: QuizPack }>(
            client,
            cKey
          );
          if (
            cloudHit?.pack &&
            Array.isArray(cloudHit.pack.questions) &&
            cloudHit.pack.questions.length >= minAcceptedCount
          ) {
            setCached(localKey, { pack: cloudHit.pack });
            const finalPack = overrideTitle
              ? { ...cloudHit.pack, title: overrideTitle }
              : cloudHit.pack;
            const doneProg: MockGenerationProgress = {
              completedBatches: Math.ceil(blueprint.totalQuestions / MOCK_BATCH_SIZE),
              totalBatches: Math.ceil(blueprint.totalQuestions / MOCK_BATCH_SIZE),
              questionsReady: finalPack.questions.length,
              totalTarget: finalPack.questions.length,
              label: `Loaded ${finalPack.questions.length}/${finalPack.questions.length} Qs`,
            };
            onFirstBatchReady?.(finalPack, doneProg);
            return finalPack;
          }
        }
      }
    } catch {
      // Continue to batched lookup & generation
    }
  }

  const batchPlans = buildBlueprintBatches(blueprint, MOCK_BATCH_SIZE);
  const totalBatches = batchPlans.length;
  const resultsByBatch: QuizQuestion[][] = Array.from({ length: totalBatches }, () => []);

  const getBatchStorageKey = (bIdx: number) => `${localKey}_b${bIdx}`;
  const getBatchCloudKey = (bIdx: number) => `${cloudKey}_b${bIdx}`;

  // 2. Check localStorage & Supabase cache FIRST for ALL 10-question batches before calling Gemini
  if (!forceRefresh) {
    const missingFromLocal: number[] = [];
    for (let bIdx = 0; bIdx < totalBatches; bIdx++) {
      const cachedBatch = getCached<{ questions?: QuizQuestion[] }>(
        getBatchStorageKey(bIdx)
      );
      if (
        cachedBatch?.data?.questions &&
        Array.isArray(cachedBatch.data.questions) &&
        cachedBatch.data.questions.length > 0
      ) {
        resultsByBatch[bIdx] = cachedBatch.data.questions;
      } else {
        missingFromLocal.push(bIdx);
      }
    }

    if (missingFromLocal.length > 0) {
      try {
        const client = await getSupabaseClient();
        if (client) {
          const settled = await Promise.allSettled(
            missingFromLocal.map(async (bIdx) => {
              const cloudBatch = await readSharedCacheFromSupabase<{
                questions?: QuizQuestion[];
              }>(client, getBatchCloudKey(bIdx));
              if (
                cloudBatch?.questions &&
                Array.isArray(cloudBatch.questions) &&
                cloudBatch.questions.length > 0
              ) {
                return { bIdx, questions: cloudBatch.questions };
              }
              return null;
            })
          );
          for (const res of settled) {
            if (res.status === 'fulfilled' && res.value) {
              resultsByBatch[res.value.bIdx] = res.value.questions;
              setCached(getBatchStorageKey(res.value.bIdx), {
                questions: res.value.questions,
              });
            }
          }
        }
      } catch {
        // Proceed seamlessly to Gemini generation for uncached batches
      }
    }
  }

  let firstBatchEmitted = false;
  let lastEmittedCount = 0;

  const makeProgress = (overrideLabel?: string): MockGenerationProgress => {
    const { questions, contiguousBatches } = stitchContiguousBatches(
      resultsByBatch,
      blueprint.id,
      setSeed
    );
    return {
      completedBatches: contiguousBatches,
      totalBatches,
      questionsReady: questions.length,
      totalTarget: blueprint.totalQuestions,
      label:
        overrideLabel ||
        `Loaded ${questions.length}/${blueprint.totalQuestions} Qs`,
    };
  };

  const emitReadyState = () => {
    const { questions, contiguousBatches } = stitchContiguousBatches(
      resultsByBatch,
      blueprint.id,
      setSeed
    );
    if (questions.length === 0) return;

    const pack = buildMockPack(blueprint, setSeed, questions, overrideTitle);
    const prog: MockGenerationProgress = {
      completedBatches: contiguousBatches,
      totalBatches,
      questionsReady: questions.length,
      totalTarget: blueprint.totalQuestions,
      label: `Loaded ${questions.length}/${blueprint.totalQuestions} Qs`,
    };

    if (!firstBatchEmitted) {
      firstBatchEmitted = true;
      lastEmittedCount = questions.length;
      onFirstBatchReady?.(pack, prog);
    } else if (questions.length > lastEmittedCount) {
      lastEmittedCount = questions.length;
      onBatchUpdate?.(pack, prog);
    }
    onProgress?.(prog);
  };

  // If Batch 0 (and possibly more contiguous batches) was already cached, open the test screen immediately!
  if (resultsByBatch[0].length > 0) {
    emitReadyState();
  } else {
    onProgress?.(
      makeProgress(
        `Loading first ${batchPlans[0].reduce((s, p) => s + p.count, 0)} questions to start immediately...`
      )
    );
  }

  // 3. Sequentially fetch any remaining uncached 10-question batches & save each to Supabase immediately
  for (let bIdx = 0; bIdx < totalBatches; bIdx++) {
    if (signal?.aborted) {
      throw new DOMException('Aborted', 'AbortError');
    }
    if (resultsByBatch[bIdx].length > 0) {
      continue;
    }

    const progNow = makeProgress();
    if (!firstBatchEmitted) {
      const target = batchPlans[bIdx].reduce((s, p) => s + p.count, 0);
      onProgress?.({
        ...progNow,
        label: `Preparing Questions 1–${target} (instant start)...`,
      });
    } else {
      onProgress?.(progNow);
    }

    let batchQuestions: QuizQuestion[];
    try {
      batchQuestions = await fetchMockBatch({
        examId: blueprint.examId,
        blueprintId: blueprint.id,
        mode: 'full_mock',
        batchIndex: bIdx,
        totalBatches,
        sectionPlan: batchPlans[bIdx],
        language,
        setSeed,
        topicTitle: blueprint.title,
        forceRefresh,
        accessToken,
        signal,
      });
    } catch (err: unknown) {
      if (signal?.aborted || (err instanceof Error && err.name === 'AbortError')) {
        throw new DOMException('Aborted', 'AbortError');
      }
      const msg =
        err instanceof Error
          ? err.message
          : 'Load failed. Tap Resume Generation to continue.';
      if (firstBatchEmitted) {
        const { questions } = stitchContiguousBatches(
          resultsByBatch,
          blueprint.id,
          setSeed
        );
        onBackgroundError?.(msg, makeProgress());
        return buildMockPack(blueprint, setSeed, questions, overrideTitle);
      }
      throw err;
    }

    resultsByBatch[bIdx] = batchQuestions;

    // Immediately save completed 10-question batch to localStorage & Supabase
    setCached(getBatchStorageKey(bIdx), { questions: batchQuestions });
    try {
      const client = await getSupabaseClient();
      if (client) {
        await writeSharedCacheToSupabase(
          client,
          getBatchCloudKey(bIdx),
          { questions: batchQuestions },
          'test_series'
        );
      }
    } catch {
      // Non-fatal: localStorage holds the batch and next attempt resumes cleanly
    }

    emitReadyState();
  }

  const { questions: stitchedQuestions } = stitchContiguousBatches(
    resultsByBatch,
    blueprint.id,
    setSeed
  );

  if (stitchedQuestions.length === 0) {
    throw new Error('Could not generate mock questions. Please retry.');
  }

  const fullPack: QuizPack = {
    ...buildMockPack(blueprint, setSeed, stitchedQuestions, overrideTitle),
    subtitle: `${stitchedQuestions.length} Questions · ${blueprint.maxMarks} Marks (${blueprint.markingLabel}) · ${blueprint.durationMinutes} Mins`,
  };

  setCached(localKey, { pack: fullPack });
  try {
    const client = await getSupabaseClient();
    if (client) {
      await writeSharedCacheToSupabase(client, cloudKey, { pack: fullPack }, 'test_series');
    }
  } catch {
    // Non-fatal: every batch and full paper are already stored locally
  }

  return fullPack;
}

export async function generateSectionalMiniTest(params: {
  examId: ExamId;
  subject: string;
  title?: string;
  setSeed?: string;
  language: NoteLanguage;
  forceRefresh?: boolean;
  accessToken?: string | null;
  signal?: AbortSignal;
}): Promise<QuizPack> {
  const {
    examId,
    subject,
    title,
    setSeed = 'mini1',
    language,
    forceRefresh = false,
    accessToken,
    signal,
  } = params;

  const cfg = getSectionalMiniConfig(examId, subject);
  const slug = subject.toLowerCase().replace(/[^a-z0-9]+/g, '_').slice(0, 48);
  const localKey = `sankalp_sectional_v26_${examId}_${slug}_${language}_${setSeed}`;
  const cloudKey = `sectional_v26_${examId}_${slug}_${language}_${setSeed}`;

  if (!forceRefresh) {
    const localHit = getCached<{ pack: QuizPack }>(localKey);
    if (
      localHit?.data?.pack &&
      Array.isArray(localHit.data.pack.questions) &&
      localHit.data.pack.questions.length >= 20
    ) {
      return localHit.data.pack;
    }

    try {
      const client = await getSupabaseClient();
      if (client) {
        const cloudHit = await readSharedCacheFromSupabase<{ pack?: QuizPack }>(
          client,
          cloudKey
        );
        if (
          cloudHit?.pack &&
          Array.isArray(cloudHit.pack.questions) &&
          cloudHit.pack.questions.length >= 20
        ) {
          setCached(localKey, { pack: cloudHit.pack });
          return cloudHit.pack;
        }
      }
    } catch {
      // Proceed to live fetch
    }
  }

  const questions = await fetchMockBatch({
    examId,
    blueprintId: examId.toLowerCase(),
    mode: 'sectional_mini',
    batchIndex: 0,
    totalBatches: 1,
    sectionPlan: [{ section: subject, count: 25 }],
    language,
    setSeed,
    subject,
    topicTitle: title || `${subject} Sectional Mini-Test`,
    forceRefresh,
    accessToken,
    signal,
  });

  const pack: QuizPack = {
    id: 'sectional_mini',
    title: title || `${subject} — Sectional Mini-Test`,
    subtitle: `${questions.length} Questions · ${cfg.maxMarks} Marks (${cfg.markingLabel}) · 30 Mins`,
    durationSeconds: 30 * 60,
    positiveMarks: cfg.positiveMarks,
    negativeMarks: cfg.negativeMarks,
    maxMarks: Number((questions.length * cfg.positiveMarks).toFixed(2)),
    questions,
    sources: [],
  };

  setCached(localKey, { pack });
  try {
    const client = await getSupabaseClient();
    if (client) {
      await writeSharedCacheToSupabase(client, cloudKey, { pack }, 'test_series');
    }
  } catch {
    // Non-fatal: localStorage already holds the completed sectional test
  }

  return pack;
}

/**
 * Translates an active test pack in 15-question chunks so even a 150-question paper
 * translates cleanly without token truncation, prioritizing the currently active question.
 */
export async function translateQuestionsChunked(params: {
  cachePrefix: string;
  questions: QuizQuestion[];
  targetLanguage: 'te_en' | 'hi';
  priorityIndex: number;
  accessToken?: string | null;
  isCancelled: () => boolean;
  onProgressUpdate: (updatedQuestions: QuizQuestion[]) => void;
}): Promise<QuizQuestion[]> {
  const {
    cachePrefix,
    questions,
    targetLanguage,
    priorityIndex,
    accessToken,
    isCancelled,
    onProgressUpdate,
  } = params;

  const CHUNK_SIZE = 15;
  const totalChunks = Math.ceil(questions.length / CHUNK_SIZE);
  const working = [...questions];
  const priorityChunk = Math.min(
    totalChunks - 1,
    Math.max(0, Math.floor(priorityIndex / CHUNK_SIZE))
  );

  const chunkOrder = [
    priorityChunk,
    ...Array.from({ length: totalChunks }, (_, i) => i).filter(
      (i) => i !== priorityChunk
    ),
  ];

  for (const chunkIdx of chunkOrder) {
    if (isCancelled()) break;
    const start = chunkIdx * CHUNK_SIZE;
    const slice = working.slice(start, start + CHUNK_SIZE);
    const sliceText = slice
      .slice(0, 2)
      .map((q) => `${q.question} ${q.options.join(' ')}`)
      .join(' ');
    if (hasTargetLanguageScript(sliceText, targetLanguage)) continue;

    try {
      const translatedSlice = await translateSectionToLanguage<QuizQuestion[]>({
        cacheKey: `${cachePrefix}_c${chunkIdx}_${slice.length}_${PROD_CACHE_VERSION}`,
        sectionName: `Mock Test Questions ${start + 1}-${start + slice.length}`,
        payload: slice,
        targetLanguage,
        accessToken,
      });

      if (
        !isCancelled() &&
        Array.isArray(translatedSlice) &&
        translatedSlice.length > 0 &&
        hasTargetLanguageScript(JSON.stringify(translatedSlice), targetLanguage)
      ) {
        translatedSlice.forEach((tq, idx) => {
          if (
            tq &&
            typeof tq === 'object' &&
            Array.isArray(tq.options) &&
            tq.options.length === 4
          ) {
            working[start + idx] = {
              ...working[start + idx],
              question: tq.question || working[start + idx].question,
              options: tq.options as [string, string, string, string],
              explanation: tq.explanation || working[start + idx].explanation,
            };
          }
        });
        onProgressUpdate([...working]);
      }
    } catch {
      // Skip failed chunk silently and keep remaining chunks responsive
    }
  }

  return working;
}
