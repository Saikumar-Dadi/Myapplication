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
    durationSeconds: 12 * 60,
    questions: [
      {
        id: 'fb-fm-1',
        category: 'Indian Polity',
        question:
          'Which Schedule of the Indian Constitution deals with Anti-Defection disqualification provisions?',
        options: [
          'Eighth Schedule',
          'Ninth Schedule',
          'Tenth Schedule',
          'Eleventh Schedule',
        ],
        correctIndex: 2,
        explanation:
          'The Tenth Schedule was inserted by the 52nd Constitutional Amendment Act, 1985.',
      },
      {
        id: 'fb-fm-2',
        category: 'Modern History',
        question:
          'After which incident did Mahatma Gandhi withdraw the Non-Cooperation Movement in 1922?',
        options: [
          'Jallianwala Bagh Massacre',
          'Chauri Chaura Incident',
          'Kakori Conspiracy',
          'Simon Commission Protests',
        ],
        correctIndex: 1,
        explanation:
          'Following the Chauri Chaura incident in Gorakhpur in February 1922, Gandhiji halted the movement.',
      },
      {
        id: 'fb-fm-3',
        category: 'Indian Geography',
        question:
          'Which Indian river crosses the Tropic of Cancer twice during its course?',
        options: ['Narmada', 'Mahi', 'Chambal', 'Sabarmati'],
        correctIndex: 1,
        explanation:
          'Mahi originates in Madhya Pradesh, enters Rajasthan, and flows back into Gujarat across the Tropic of Cancer.',
      },
      {
        id: 'fb-fm-4',
        category: 'General Science',
        question:
          'Deficiency of Vitamin B12 (Cyanocobalamin) primarily causes which condition?',
        options: ['Scurvy', 'Rickets', 'Pernicious Anaemia', 'Pellagra'],
        correctIndex: 2,
        explanation:
          'Vitamin B12 contains Cobalt and is essential for RBC formation; deficiency leads to Pernicious Anaemia.',
      },
      {
        id: 'fb-fm-5',
        category: 'AP State & Polity',
        question:
          'Under the AP Reorganization Act, 2014, which section declared Polavaram a National Project?',
        options: ['Section 8', 'Section 46', 'Section 90', 'Section 102'],
        correctIndex: 2,
        explanation:
          'Section 90 of the AP Reorganization Act, 2014 designated Polavaram Irrigation Project as a National Project.',
      },
    ],
  },
};
