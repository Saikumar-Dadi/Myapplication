import {
  ExamId,
  ExamMockBlueprint,
  MockBlueprintId,
  MockSectionAllocation,
} from '../types';
import { EXAM_CONFIGS } from './exams';

export const OFFICIAL_MOCK_BLUEPRINTS: Record<MockBlueprintId, ExamMockBlueprint> = {
  upsc_gs1: {
    id: 'upsc_gs1',
    examId: 'UPSC',
    packId: 'full_mock',
    title: 'UPSC CSE Prelims — GS Paper I',
    shortLabel: 'GS Paper I (100 Qs)',
    subtitle:
      '100 Questions · 200 Marks (+2 / -0.66) · 120 Mins · Multi-statement, Pair-matching & CA-linked static traps.',
    totalQuestions: 100,
    maxMarks: 200,
    positiveMarks: 2,
    negativeMarks: 0.66,
    markingLabel: '+2.0 / -0.66',
    durationMinutes: 120,
    isCivilServicesFormat: true,
    sections: [
      { section: 'Indian Polity & Constitution', count: 22 },
      { section: 'Indian Economy', count: 20 },
      { section: 'Environment, Ecology & Geography', count: 20 },
      { section: 'History, Art & Culture', count: 16 },
      { section: 'Current Affairs & International Relations', count: 12 },
      { section: 'Science & Technology', count: 10 },
    ],
  },
  upsc_csat: {
    id: 'upsc_csat',
    examId: 'UPSC',
    packId: 'upsc_csat',
    title: 'UPSC CSE Prelims — CSAT Paper II',
    shortLabel: 'CSAT Paper II (80 Qs)',
    subtitle:
      '80 Questions · 200 Marks (+2.5 / -0.83) · 120 Mins · Analytical RC Passages, Logical Reasoning, Data Sufficiency & Numeracy.',
    totalQuestions: 80,
    maxMarks: 200,
    positiveMarks: 2.5,
    negativeMarks: 0.83,
    markingLabel: '+2.5 / -0.83',
    durationMinutes: 120,
    isCivilServicesFormat: false,
    sections: [
      { section: 'Reading Comprehension (Inference & Assumption)', count: 28 },
      { section: 'Logical Reasoning & Data Sufficiency', count: 26 },
      { section: 'Basic Numeracy & Data Interpretation', count: 26 },
    ],
  },
  appsc_g1: {
    id: 'appsc_g1',
    examId: 'APPSC_G1',
    packId: 'full_mock',
    title: 'APPSC Group 1 Prelims Official Mock',
    shortLabel: 'Group 1 Prelims (120 Qs)',
    subtitle:
      '120 Questions · 120 Marks (+1 / -0.33) · 120 Mins · History/Culture, Constitution/IR, Indian & AP Economy, Geography.',
    totalQuestions: 120,
    maxMarks: 120,
    positiveMarks: 1,
    negativeMarks: 0.33,
    markingLabel: '+1.0 / -0.33',
    durationMinutes: 120,
    isCivilServicesFormat: true,
    sections: [
      { section: 'History & Culture (India & Andhra Pradesh)', count: 30 },
      { section: 'Constitution, Polity, Social Justice & IR', count: 30 },
      { section: 'Indian & Andhra Pradesh Economy & Planning', count: 30 },
      { section: 'Geography (India & Andhra Pradesh)', count: 30 },
    ],
  },
  appsc_g2: {
    id: 'appsc_g2',
    examId: 'APPSC_G2',
    packId: 'full_mock',
    title: 'APPSC Group 2 Prelims Official Mock',
    shortLabel: 'Group 2 Prelims (150 Qs)',
    subtitle:
      '150 Questions · 150 Marks (+1 / -0.33) · 150 Mins · Indian History, Geography, Indian Society, Current Affairs & Mental Ability.',
    totalQuestions: 150,
    maxMarks: 150,
    positiveMarks: 1,
    negativeMarks: 0.33,
    markingLabel: '+1.0 / -0.33',
    durationMinutes: 150,
    isCivilServicesFormat: true,
    sections: [
      { section: 'Indian & Andhra Pradesh History', count: 30 },
      { section: 'Geography (India & Andhra Pradesh)', count: 30 },
      { section: 'Indian Society & Social Welfare', count: 30 },
      { section: 'Current Affairs (2025–2026)', count: 30 },
      { section: 'Mental Ability & Analytical Reasoning', count: 30 },
    ],
  },
  tgpsc_g12: {
    id: 'tgpsc_g12',
    examId: 'TGPSC',
    packId: 'full_mock',
    title: 'TGPSC Group 1 & 2 Prelims Official Mock',
    shortLabel: 'TGPSC Prelims (150 Qs)',
    subtitle:
      '150 Questions · 150 Marks (+1 / -0.33) · 150 Mins · Telangana Movement, Economy, Polity, Geography/Culture & Science-Tech.',
    totalQuestions: 150,
    maxMarks: 150,
    positiveMarks: 1,
    negativeMarks: 0.33,
    markingLabel: '+1.0 / -0.33',
    durationMinutes: 150,
    isCivilServicesFormat: true,
    sections: [
      { section: 'Telangana History & Statehood Movement', count: 35 },
      { section: 'Telangana Economy, Budget & Schemes', count: 30 },
      { section: 'Indian Polity, Governance & Society', count: 30 },
      { section: 'Telangana Geography, Culture & Literature', count: 30 },
      { section: 'Science, Tech, Environment & Current Affairs', count: 25 },
    ],
  },
  ssc_cgl_t1: {
    id: 'ssc_cgl_t1',
    examId: 'SSC_CGL',
    packId: 'full_mock',
    title: 'SSC CGL Tier-1 Official Mock',
    shortLabel: 'Tier-1 Full Mock (100 Qs)',
    subtitle:
      '100 Questions · 200 Marks (+2 / -0.50) · 60 Mins · 25 Quant, 25 Reasoning, 25 English, 25 General Awareness.',
    totalQuestions: 100,
    maxMarks: 200,
    positiveMarks: 2,
    negativeMarks: 0.5,
    markingLabel: '+2.0 / -0.50',
    durationMinutes: 60,
    isCivilServicesFormat: false,
    sections: [
      { section: 'Quantitative Aptitude', count: 25 },
      { section: 'General Intelligence & Reasoning', count: 25 },
      { section: 'English Comprehension', count: 25 },
      { section: 'General Awareness (Static GK & Current)', count: 25 },
    ],
  },
  ibps_po_pre: {
    id: 'ibps_po_pre',
    examId: 'IBPS_PO',
    packId: 'full_mock',
    title: 'IBPS / SBI PO Prelims Official Mock',
    shortLabel: 'PO Prelims Mock (100 Qs)',
    subtitle:
      '100 Questions · 100 Marks (+1 / -0.25) · 60 Mins · 30 English, 35 Quantitative Aptitude, 35 Reasoning Ability.',
    totalQuestions: 100,
    maxMarks: 100,
    positiveMarks: 1,
    negativeMarks: 0.25,
    markingLabel: '+1.0 / -0.25',
    durationMinutes: 60,
    isCivilServicesFormat: false,
    sections: [
      { section: 'English Language', count: 30 },
      { section: 'Quantitative Aptitude', count: 35 },
      { section: 'Reasoning Ability', count: 35 },
    ],
  },
  rrb_ntpc_cbt1: {
    id: 'rrb_ntpc_cbt1',
    examId: 'RRB_NTPC',
    packId: 'full_mock',
    title: 'RRB NTPC CBT-1 Official Mock',
    shortLabel: 'CBT-1 Full Mock (100 Qs)',
    subtitle:
      '100 Questions · 100 Marks (+1 / -0.33) · 90 Mins · 40 General Awareness, 30 Mathematics, 30 Reasoning.',
    totalQuestions: 100,
    maxMarks: 100,
    positiveMarks: 1,
    negativeMarks: 0.33,
    markingLabel: '+1.0 / -0.33',
    durationMinutes: 90,
    isCivilServicesFormat: false,
    sections: [
      { section: 'General Awareness & Current Affairs', count: 40 },
      { section: 'Mathematics', count: 30 },
      { section: 'General Intelligence & Reasoning', count: 30 },
    ],
  },
};

export function getBlueprintsForExam(examId: ExamId): ExamMockBlueprint[] {
  return Object.values(OFFICIAL_MOCK_BLUEPRINTS).filter(
    (bp) => bp.examId === examId
  );
}

export function getDefaultBlueprintForExam(examId: ExamId): ExamMockBlueprint {
  const list = getBlueprintsForExam(examId);
  return list[0] ?? OFFICIAL_MOCK_BLUEPRINTS.upsc_gs1;
}

/**
 * Splits a full-length blueprint's sections into balanced batches of <= 25 questions
 * so every batch generates cleanly without token truncation and preserves exact section counts.
 */
export function buildBlueprintBatches(
  blueprint: ExamMockBlueprint,
  maxBatchSize = 25
): MockSectionAllocation[][] {
  const total = blueprint.totalQuestions;
  const numBatches = Math.max(1, Math.ceil(total / maxBatchSize));
  const baseBatchSize = Math.floor(total / numBatches);
  const remainder = total % numBatches;
  const batchTargets = Array.from({ length: numBatches }, (_, i) =>
    i < remainder ? baseBatchSize + 1 : baseBatchSize
  );

  const batches: MockSectionAllocation[][] = [];
  let sectionIdx = 0;
  let sectionRemaining = blueprint.sections[0]?.count ?? 0;

  for (let b = 0; b < numBatches; b++) {
    let needed = batchTargets[b];
    const plan: MockSectionAllocation[] = [];

    while (needed > 0 && sectionIdx < blueprint.sections.length) {
      if (sectionRemaining <= 0) {
        sectionIdx += 1;
        sectionRemaining = blueprint.sections[sectionIdx]?.count ?? 0;
        continue;
      }
      const take = Math.min(needed, sectionRemaining);
      plan.push({
        section: blueprint.sections[sectionIdx].section,
        count: take,
      });
      needed -= take;
      sectionRemaining -= take;
    }

    if (plan.length > 0) {
      batches.push(plan);
    }
  }

  return batches;
}

export function getSectionalMiniConfig(examId: ExamId, subject: string) {
  const cfg = EXAM_CONFIGS[examId];
  const primaryBp = getDefaultBlueprintForExam(examId);
  const pos = primaryBp.positiveMarks;
  const neg = primaryBp.negativeMarks;
  return {
    examId,
    subject,
    questionCount: 25,
    durationMinutes: 30,
    positiveMarks: pos,
    negativeMarks: neg,
    maxMarks: Number((25 * pos).toFixed(2)),
    markingLabel: primaryBp.markingLabel || cfg.negativeRatioLabel,
  };
}
