import { QuizPack, QuizPackId } from '../types';

export interface QuizPackTemplate {
  id: QuizPackId;
  title: string;
  subtitle: string;
  durationMinutes: number;
  badgeText: string;
}

export const QUIZ_PACK_TEMPLATES: QuizPackTemplate[] = [
  {
    id: 'current_affairs',
    title: 'Latest Current Affairs Test (2026)',
    subtitle:
      'Live Google Search grounded MCQs covering 2026 Union Budget, RBI policy, ISRO missions, national appointments, indices & summits.',
    durationMinutes: 10,
    badgeText: 'Google Search Grounded · 2026 Current Affairs',
  },
  {
    id: 'full_mock',
    title: 'Full Exam-Level Mock Test',
    subtitle:
      'Full-syllabus mock tailored to your selected exam pattern combining Polity, History, Economy, Geography, Science & 2026 Current Affairs.',
    durationMinutes: 12,
    badgeText: 'Exam Pattern Mock · High-Yield Syllabus',
  },
];

export const FALLBACK_TEST_PACKS: Record<QuizPackId, QuizPack> = {
  current_affairs: {
    id: 'current_affairs',
    title: 'Latest Current Affairs Test (2026)',
    subtitle: 'High-yield questions covering 2026 Budget, RBI, ISRO & National Schemes',
    durationSeconds: 10 * 60,
    questions: [
      {
        id: 'fb-ca-1',
        category: 'Economy & RBI',
        question:
          'Under the RBI Monetary Policy Framework, what is the mandated Consumer Price Index (CPI) inflation target band?',
        options: [
          '4% with a tolerance band of ± 2%',
          '5% with a tolerance band of ± 1.5%',
          '3% with a tolerance band of ± 2%',
          '6% fixed upper ceiling with no lower limit',
        ],
        correctIndex: 0,
        explanation:
          'Under Section 45ZA of the RBI Act, CPI inflation is targeted at 4% with a +/- 2% tolerance band.',
      },
      {
        id: 'fb-ca-2',
        category: 'National Schemes',
        question:
          'Under the PM Surya Ghar: Muft Bijli Yojana, up to how many units of free electricity per month are targeted for 1 crore households?',
        options: ['150 units', '200 units', '300 units', '500 units'],
        correctIndex: 2,
        explanation:
          'PM Surya Ghar provides rooftop solar subsidies for up to 300 units of free monthly electricity.',
      },
      {
        id: 'fb-ca-3',
        category: 'Polity & Governance',
        question:
          'Who serves as the Chairperson of the 16th Finance Commission constituted for the 2026–2031 award period?',
        options: ['N.K. Singh', 'Dr. Arvind Panagariya', 'Urjit Patel', 'Bibek Debroy'],
        correctIndex: 1,
        explanation:
          'Dr. Arvind Panagariya chairs the 16th Finance Commission under Article 280.',
      },
      {
        id: 'fb-ca-4',
        category: 'Science & Space',
        question:
          'Which day is observed in India as National Space Day to commemorate the Chandrayaan-3 soft landing?',
        options: ['15 August', '23 August', '14 July', '2 September'],
        correctIndex: 1,
        explanation:
          'August 23 commemorates the Chandrayaan-3 landing near the lunar south pole.',
      },
      {
        id: 'fb-ca-5',
        category: 'Environment & Climate',
        question:
          'India’s National Green Hydrogen Mission aims to establish an annual green hydrogen production capacity of at least how much by 2030?',
        options: ['1 MMT', '5 MMT', '10 MMT', '25 MMT'],
        correctIndex: 1,
        explanation:
          'The mission targets at least 5 Million Metric Tonnes (MMT) per annum by 2030.',
      },
    ],
  },
  full_mock: {
    id: 'full_mock',
    title: 'Full Exam-Level Mock Test',
    subtitle: 'Comprehensive practice across Polity, History, Geography, Science & Economy',
    durationSeconds: 120 * 60,
    questions: [
      {
        id: 'fb-fm-1',
        category: 'Indian Polity & Constitution',
        question:
          'Consider the following statements regarding the Tenth Schedule (Anti-Defection Law) of the Constitution of India:\n1. The Constitution specifies a mandatory 90-day time limit within which the Presiding Officer must decide a disqualification petition.\n2. An independent member elected to a House becomes disqualified if they join any political party after election.\n3. A nominated member is disqualified if they join any political party within six months from the date on which they take their seat.\n\nHow many of the above statements are correct?',
        options: ['Only one', 'Only two', 'All three', 'None'],
        correctIndex: 0,
        explanation:
          'Only statement 2 is correct. Trap analysis: (1) The Tenth Schedule prescribes NO fixed time limit for the Speaker/Chairman (Kihoto Hollohan & Keisham Meghachandra Singh judgments). (3) A nominated member is disqualified ONLY if they join a political party AFTER the expiry of six months, not within six months.',
      },
      {
        id: 'fb-fm-2',
        category: 'History, Art & Culture',
        question:
          'Consider the following pairs of Social Reform Movements and their associated Founders/Organizations:\n1. Satyashodhak Samaj — Jyotirao Phule\n2. Self-Respect Movement — E.V. Ramasamy Naicker\n3. Tattvabodhini Sabha — Keshub Chandra Sen\n\nHow many of the above pairs are correctly matched?',
        options: [
          'Only one pair',
          'Only two pairs',
          'All three pairs',
          'None of the pairs',
        ],
        correctIndex: 1,
        explanation:
          'Pairs 1 and 2 are correctly matched. Trap analysis: Pair 3 is incorrect because Tattvabodhini Sabha (1839) was founded by Debendranath Tagore, whereas Keshub Chandra Sen later founded the Brahmo Samaj of India (1866).',
      },
      {
        id: 'fb-fm-3',
        category: 'Environment, Ecology & Geography',
        question:
          'Assertion (A): The eastern coast of India receives more cyclones than the western coast.\nReason (R): The Bay of Bengal has higher average sea-surface temperatures and receives constant freshwater inflow from major peninsular and Himalayan rivers.\n\nSelect the correct answer:',
        options: [
          'Both A and R are true, and R is the correct explanation of A',
          'Both A and R are true, but R is NOT the correct explanation of A',
          'A is true, but R is false',
          'A is false, but R is true',
        ],
        correctIndex: 0,
        explanation:
          'Both Assertion and Reason are true and R explains A. Higher SST (>27°C), weaker vertical wind shear, and sluggish water mixing due to freshwater discharge make the Bay of Bengal far more conducive to cyclogenesis than the Arabian Sea.',
      },
      {
        id: 'fb-fm-4',
        category: 'Indian Economy',
        question:
          'Consider the following instruments in the Indian Financial System:\n1. Standing Deposit Facility (SDF) requires the Reserve Bank of India to provide government securities as collateral to banks.\n2. Marginal Standing Facility (MSF) allows scheduled commercial banks to borrow overnight against their SLR quota in emergency situations.\n\nWhich of the statements given above is/are correct?',
        options: ['1 only', '2 only', 'Both 1 and 2', 'Neither 1 nor 2'],
        correctIndex: 1,
        explanation:
          'Only statement 2 is correct. Trap analysis: SDF (introduced in 2022) is specifically a COLLATERAL-FREE liquidity absorption tool where RBI does NOT provide G-Secs as collateral (unlike reverse repo).',
      },
      {
        id: 'fb-fm-5',
        category: 'Polity & State Bifurcation',
        question:
          'With reference to the Andhra Pradesh Reorganisation Act, 2014, consider the following statements:\n1. Section 90 declared the Polavaram Irrigation Project to be a National Project.\n2. Under Section 8, the Governor of the common High Court was entrusted with law and order of Hyderabad.\n\nWhich of the statements given above is/are correct?',
        options: ['1 only', '2 only', 'Both 1 and 2', 'Neither 1 nor 2'],
        correctIndex: 0,
        explanation:
          'Only statement 1 is correct. Trap analysis: Under Section 8 of the AP Reorganisation Act, 2014, special responsibility for law and order in the common capital area (Hyderabad) was vested in the common Governor of the two States (not the High Court).',
      },
    ],
  },
  upsc_csat: {
    id: 'upsc_csat',
    title: 'UPSC CSE Prelims — CSAT Paper II',
    subtitle: '80 Questions · 200 Marks (+2.5 / -0.83) · 120 Mins',
    durationSeconds: 120 * 60,
    positiveMarks: 2.5,
    negativeMarks: 0.83,
    maxMarks: 200,
    blueprintId: 'upsc_csat',
    questions: [
      {
        id: 'fb-csat-1',
        category: 'Reading Comprehension (Inference & Assumption)',
        question:
          'Passage: "Agricultural subsidies designed solely around input price suppression—such as free power and under-priced urea—accelerate groundwater depletion and soil nutrient imbalance while disproportionately benefiting large landholders. Direct income support decoupled from crop choice, paired with targeted soil-health monitoring, realigns farmer incentives toward sustainable cropping."\n\nWhich one of the following statements best reflects the crux of the passage?',
        options: [
          'Input subsidies should be replaced entirely with higher minimum support prices for water-intensive crops.',
          'Reorienting farm support from distorted input subsidies to decoupled transfers promotes ecological and equity outcomes.',
          'Small landholders are unable to adopt soil-health monitoring without free electricity.',
          'Urea pricing has no impact on crop diversification or groundwater tables.',
        ],
        correctIndex: 1,
        explanation:
          'Option B captures the core logical link: distorted input subsidies harm groundwater/soil and favour large farmers, whereas decoupled direct support aligns incentives sustainably. Trap analysis: (A) contradicts sustainability by favouring water-intensive crops; (C) and (D) introduce unsupported claims.',
      },
      {
        id: 'fb-csat-2',
        category: 'Logical Reasoning & Data Sufficiency',
        question:
          'Question: Is the positive integer N divisible by 12?\nStatement-I: N is divisible by 6.\nStatement-II: N is divisible by 4.\n\nWhich one of the following is correct in respect of the Question and the Statements?',
        options: [
          'The Question can be answered by using one of the Statements alone, but cannot be answered using the other Statement alone.',
          'The Question can be answered by using either Statement alone.',
          'The Question can be answered by using both the Statements together, but cannot be answered using either Statement alone.',
          'The Question cannot be answered even by using both the Statements together.',
        ],
        correctIndex: 2,
        explanation:
          'LCM(6, 4) = 12. Neither 6 alone (e.g., N=18) nor 4 alone (e.g., N=8) guarantees divisibility by 12, but together N must be a multiple of LCM(6,4) = 12. Trap analysis: Many candidates assume 6×4=24 is needed or pick D forgetting LCM logic.',
      },
      {
        id: 'fb-csat-3',
        category: 'Basic Numeracy & Data Interpretation',
        question:
          'How many distinct 4-digit even numbers can be formed using the digits {1, 2, 3, 4, 5, 6} if repetition of digits is NOT allowed?',
        options: ['120', '180', '240', '360'],
        correctIndex: 1,
        explanation:
          'For an even 4-digit number, the units digit must be one of {2, 4, 6} -> 3 choices. The remaining 3 positions are filled from the remaining 5 digits in 5 × 4 × 3 = 60 ways. Total = 60 × 3 = 180. Trap analysis: 360 forgets the even restriction; 120 uses only 2 even digits.',
      },
    ],
  },
  sectional_mini: {
    id: 'sectional_mini',
    title: 'Subject / Sectional Mini-Test (25 Qs)',
    subtitle: '25 Questions · 30 Mins · Exam-level subject drill',
    durationSeconds: 30 * 60,
    questions: [
      {
        id: 'fb-sec-1',
        category: 'Indian Polity & Constitution',
        question:
          'Consider the following statements regarding Money Bills under Article 110 of the Constitution of India:\n1. A Money Bill can be introduced in either House of Parliament with the prior recommendation of the President.\n2. The Rajya Sabha cannot amend or reject a Money Bill and must return it within 14 days.\n\nWhich of the statements given above is/are correct?',
        options: ['1 only', '2 only', 'Both 1 and 2', 'Neither 1 nor 2'],
        correctIndex: 1,
        explanation:
          'Only statement 2 is correct. Trap analysis: Statement 1 is wrong because a Money Bill can ONLY be introduced in the Lok Sabha (never in Rajya Sabha), though prior Presidential recommendation is required.',
      },
    ],
  },
};
