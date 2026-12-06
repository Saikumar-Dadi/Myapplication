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
  getErrorMessage,
  resolveGeminiApiKey,
  runClientGeminiFallback,
} from './clientGeminiFallback';
import {
  hasTargetLanguageScript,
  PROD_CACHE_VERSION,
  translateSectionToLanguage,
} from './geminiService';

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
  const cleanToken = params.accessToken
    ? params.accessToken.replace(/[\r\n]+/g, '').trim()
    : '';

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

  const runOnce = async (): Promise<QuizQuestion[]> => {
    const res = await fetch('/api/test-series/generate-batch', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(cleanToken ? { Authorization: `Bearer ${cleanToken}` } : {}),
      },
      body: JSON.stringify(payloadBody),
      signal: params.signal,
    });

    const text = await res.text();
    let parsed: BatchResponse | null = null;
    try {
      parsed = JSON.parse(text) as BatchResponse;
    } catch {
      parsed = null;
    }

    if (!res.ok || !parsed || !Array.isArray(parsed.questions) || parsed.questions.length === 0) {
      const noBackend =
        !parsed ||
        res.status === 404 ||
        res.status === 405 ||
        String(parsed?.error || '').toLowerCase().includes('gemini_api_key');
      if (noBackend && resolveGeminiApiKey()) {
        const direct = (await runClientGeminiFallback(
          '/api/test-series/generate-batch',
          payloadBody,
          params.signal
        )) as BatchResponse;
        if (Array.isArray(direct?.questions) && direct.questions.length > 0) {
          return direct.questions;
        }
      }
      throw new Error(
        parsed?.error || `Batch ${params.batchIndex + 1} failed (${res.status})`
      );
    }
    return parsed.questions;
  };

  try {
    return await runOnce();
  } catch (err: unknown) {
    if (err instanceof Error && err.name === 'AbortError') throw err;
    console.warn(
      `[mockGenerator] Batch ${params.batchIndex + 1} error, retrying after 1.5s:`,
      getErrorMessage(err)
    );
    await new Promise((r) => window.setTimeout(r, 1500));
    return await runOnce();
  }
}

export function getFullMockStorageKey(
  blueprintId: string,
  language: NoteLanguage,
  setSeed: string
): string {
  return `sankalp_fullmock_v26_${blueprintId}_${language}_${setSeed}`;
}

export async function generateFullOfficialMock(params: {
  blueprint: ExamMockBlueprint;
  language: NoteLanguage;
  setSeed?: string;
  forceRefresh?: boolean;
  accessToken?: string | null;
  signal?: AbortSignal;
  onProgress?: (progress: MockGenerationProgress) => void;
}): Promise<QuizPack> {
  const {
    blueprint,
    language,
    setSeed = 'set1',
    forceRefresh = false,
    accessToken,
    signal,
    onProgress,
  } = params;

  const localKey = getFullMockStorageKey(blueprint.id, language, setSeed);
  const cloudKey = `fullmock_v26_${blueprint.id}_${language}_${setSeed}`;
  const minAcceptedCount = Math.max(25, Math.floor(blueprint.totalQuestions * 0.85));

  if (!forceRefresh) {
    const localHit = getCached<{ pack: QuizPack }>(localKey);
    if (
      localHit?.data?.pack &&
      Array.isArray(localHit.data.pack.questions) &&
      localHit.data.pack.questions.length >= minAcceptedCount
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
          cloudHit.pack.questions.length >= minAcceptedCount
        ) {
          setCached(localKey, { pack: cloudHit.pack });
          return cloudHit.pack;
        }
      }
    } catch {
      // Continue to batched live generation
    }
  }

  const batchPlans = buildBlueprintBatches(blueprint, 25);
  const totalBatches = batchPlans.length;
  const resultsByBatch: QuizQuestion[][] = Array.from({ length: totalBatches }, () => []);
  let completedBatches = 0;
  let questionsReady = 0;

  onProgress?.({
    completedBatches: 0,
    totalBatches,
    questionsReady: 0,
    totalTarget: blueprint.totalQuestions,
    label: `Preparing ${blueprint.title} (${blueprint.totalQuestions} Questions)...`,
  });

  // Process 2 batches concurrently so 100-150Q papers complete fast without hitting 429 limits
  const CONCURRENCY = 2;
  let nextIdx = 0;

  const worker = async () => {
    while (nextIdx < totalBatches) {
      if (signal?.aborted) {
        throw new DOMException('Aborted', 'AbortError');
      }
      const bIdx = nextIdx;
      nextIdx += 1;

      const qs = await fetchMockBatch({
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

      resultsByBatch[bIdx] = qs;
      completedBatches += 1;
      questionsReady += qs.length;

      onProgress?.({
        completedBatches,
        totalBatches,
        questionsReady,
        totalTarget: blueprint.totalQuestions,
        label: `Batch ${completedBatches} of ${totalBatches} complete (${questionsReady}/${blueprint.totalQuestions} questions ready)`,
      });
    }
  };

  await Promise.all(
    Array.from({ length: Math.min(CONCURRENCY, totalBatches) }, () => worker())
  );

  const stitchedQuestions: QuizQuestion[] = [];
  resultsByBatch.forEach((batchQs, bIdx) => {
    batchQs.forEach((q, qIdx) => {
      stitchedQuestions.push({
        ...q,
        id: `${blueprint.id}-${setSeed}-q${bIdx}-${qIdx}-${stitchedQuestions.length + 1}`,
      });
    });
  });

  if (stitchedQuestions.length === 0) {
    throw new Error('Could not generate mock questions. Please retry.');
  }

  const pack: QuizPack = {
    id: blueprint.packId,
    title:
      setSeed === 'set1'
        ? blueprint.title
        : `${blueprint.title} (${setSeed.toUpperCase()})`,
    subtitle: `${stitchedQuestions.length} Questions · ${blueprint.maxMarks} Marks (${blueprint.markingLabel}) · ${blueprint.durationMinutes} Mins`,
    durationSeconds: blueprint.durationMinutes * 60,
    positiveMarks: blueprint.positiveMarks,
    negativeMarks: blueprint.negativeMarks,
    maxMarks: blueprint.maxMarks,
    blueprintId: blueprint.id,
    questions: stitchedQuestions,
    sources: [],
  };

  setCached(localKey, { pack });
  void getSupabaseClient().then((client) => {
    if (client) {
      void writeSharedCacheToSupabase(client, cloudKey, { pack }, 'test_series');
    }
  });

  return pack;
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
  void getSupabaseClient().then((client) => {
    if (client) {
      void writeSharedCacheToSupabase(client, cloudKey, { pack }, 'test_series');
    }
  });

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
