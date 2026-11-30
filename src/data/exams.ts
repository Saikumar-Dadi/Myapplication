import {
  ExamConfig,
  ExamId,
  OfficialSubjectSpec,
  StudyDay,
  StudyTask,
} from '../types';

export const EXAM_CONFIGS: Record<ExamId, ExamConfig> = {
  UPSC: {
    id: 'UPSC',
    label: 'UPSC CSE',
    fullName: 'UPSC Civil Services (Prelims & Mains GS)',
    cycleNote: 'GS Paper I + CSAT · 1/3rd Negative Marking',
    strictSyllabusNote:
      'Strictly UPSC CSE official notification GS Paper I–IV & Prelims syllabus (excludes SSC/Banking Arithmetic & State-only Acts).',
    positiveMarks: 2,
    negativeMarks: 0.66,
    negativeRatioLabel: '+2.0 / -0.66',
    coreSubjects: [
      'Indian Polity & Constitution',
      'Indian Economy',
      'Environment, Ecology & Geography',
      'History, Art & Culture',
      'Current Affairs & International Relations',
      'Science & Technology',
    ],
    officialSubjects: [
      {
        id: 'upsc-polity',
        name: 'Indian Polity & Constitution',
        weightagePercent: 22,
        priorityTier: 'high',
        priorityBadge: 'High Weightage 🔥',
        marksNote: '~18–22 Prelims Qs + GS Paper II',
        books: 'M. Laxmikanth · NCERT Indian Constitution at Work',
        description:
          'Constitutional Framework, Fundamental Rights, Parliament, Judiciary, Federalism & Governance',
      },
      {
        id: 'upsc-economy',
        name: 'Indian Economy',
        weightagePercent: 20,
        priorityTier: 'high',
        priorityBadge: 'High Weightage 🔥',
        marksNote: '~16–20 Prelims Qs + GS Paper III',
        books: 'Ramesh Singh · Economic Survey, Budget & NCERT Macro',
        description:
          'RBI Monetary Policy, Fiscal Consolidation, 16th Finance Commission, BoP & Inclusive Growth',
      },
      {
        id: 'upsc-env-geo',
        name: 'Environment, Ecology & Geography',
        weightagePercent: 20,
        priorityTier: 'high',
        priorityBadge: 'High Weightage 🔥',
        marksNote: '~18–22 Prelims Qs + GS Paper I & III',
        books: 'Shankar IAS · G.C. Leong · NCERT Class XI–XII',
        description:
          'Biodiversity Acts, Ramsar Wetlands, Climate Treaties, Indian Drainage, Monsoon & Mapping',
      },
      {
        id: 'upsc-history',
        name: 'History, Art & Culture',
        weightagePercent: 16,
        priorityTier: 'medium',
        priorityBadge: 'Medium Weightage',
        marksNote: '~14–16 Prelims Qs + GS Paper I',
        books: 'Spectrum Modern India · R.S. Sharma · Nitin Singhania',
        description:
          'IVC, Buddhism/Jainism, Ashokan Edicts, 1857 Revolt, Reforms & Gandhian Mass Movement',
      },
      {
        id: 'upsc-ir-ca',
        name: 'Current Affairs & International Relations',
        weightagePercent: 12,
        priorityTier: 'medium',
        priorityBadge: 'Medium Weightage',
        marksNote: '~12 Prelims Qs + GS Paper II',
        books: 'PIB, MEA Briefings & International Groupings',
        description:
          'India’s Foreign Policy, Quad, BRICS, G20, UN Reforms & Bilateral Summits',
      },
      {
        id: 'upsc-sci',
        name: 'Science & Technology',
        weightagePercent: 10,
        priorityTier: 'low',
        priorityBadge: 'Low Weightage',
        marksNote: '~10–12 Prelims Qs + GS Paper III',
        books: 'NCERT Biology Ch. 11–12 · ISRO & PIB S&T',
        description:
          'CRISPR, CAR-T, IndiaAI, National Quantum Mission, ISRO Space & Defence Tech',
      },
    ],
  },

  APPSC_G1: {
    id: 'APPSC_G1',
    label: 'APPSC Group 1',
    fullName: 'APPSC Group I (Prelims Paper I-II & Mains GS)',
    cycleNote: 'AP State & National GS · 1/3rd Negative Marking',
    strictSyllabusNote:
      'Strictly APPSC Group I notification syllabus (includes AP History, AP Economy, AP Geography & AP Bifurcation Act; excludes Banking/SSC English).',
    positiveMarks: 1,
    negativeMarks: 0.33,
    negativeRatioLabel: '+1.0 / -0.33',
    coreSubjects: [
      'Indian & AP Polity, Governance & Bifurcation',
      'Indian & Andhra Pradesh History & Culture',
      'Indian & Andhra Pradesh Economy',
      'Geography (India & Andhra Pradesh)',
      'Science, Tech & Environment',
      'General Mental Ability & Current Affairs',
    ],
    officialSubjects: [
      {
        id: 'appsc1-polity',
        name: 'Indian & AP Polity, Governance & Bifurcation',
        weightagePercent: 22,
        priorityTier: 'high',
        priorityBadge: 'High Weightage 🔥',
        marksNote: 'Prelims Paper-I + Mains Paper-III',
        books: 'M. Laxmikanth · AP Reorganization Act 2014 Official Text',
        description:
          'Constitution, Governance, Public Policy & AP Bifurcation Act Sections 8, 46, 90 & Schedules',
      },
      {
        id: 'appsc1-history',
        name: 'Indian & Andhra Pradesh History & Culture',
        weightagePercent: 20,
        priorityTier: 'high',
        priorityBadge: 'High Weightage 🔥',
        marksNote: 'Prelims Paper-I + Mains Paper-II',
        books: 'Telugu Akademi AP History · B.S.L. Hanumantha Rao · Spectrum',
        description:
          'Satavahanas, Ikshvakus, Kakatiyas, Vijayanagara, Rampa Rebellion & Indian Freedom Struggle',
      },
      {
        id: 'appsc1-economy',
        name: 'Indian & Andhra Pradesh Economy',
        weightagePercent: 20,
        priorityTier: 'high',
        priorityBadge: 'High Weightage 🔥',
        marksNote: 'Prelims Paper-II + Mains Paper-IV',
        books: 'AP Socio-Economic Survey · Ramesh Singh · 16th Finance Commission',
        description:
          'AP GSDP, Polavaram & Irrigation, Welfare Schemes, RBI Monetary Policy & Union Budget',
      },
      {
        id: 'appsc1-geo',
        name: 'Geography (India & Andhra Pradesh)',
        weightagePercent: 14,
        priorityTier: 'medium',
        priorityBadge: 'Medium Weightage',
        marksNote: 'Prelims Paper-I + Mains Paper-II',
        books: 'Telugu Akademi AP Geography · NCERT Class XI Physical Env',
        description:
          'AP Districts & Physiography, Godavari-Krishna Deltas, Ports, Minerals & Indian Monsoon',
      },
      {
        id: 'appsc1-sci-env',
        name: 'Science, Tech & Environment',
        weightagePercent: 14,
        priorityTier: 'medium',
        priorityBadge: 'Medium Weightage',
        marksNote: 'Prelims Paper-II + Mains Paper-V',
        books: 'NCERT S&T · Shankar IAS · ISRO Sriharikota Updates',
        description:
          'Biotech, Space Missions (SHAR), Digital Governance, Biodiversity & Kolleru/Eastern Ghats Ecology',
      },
      {
        id: 'appsc1-aptitude',
        name: 'General Mental Ability & Current Affairs',
        weightagePercent: 10,
        priorityTier: 'low',
        priorityBadge: 'Low Weightage',
        marksNote: 'Prelims Paper-II (Part A) & Paper-I',
        books: 'APPSC Mental Ability PYQs · PIB & AP State CA',
        description:
          'Data Interpretation, Analytical Reasoning, Number Series & AP-National Current Events',
      },
    ],
  },

  APPSC_G2: {
    id: 'APPSC_G2',
    label: 'APPSC Group 2',
    fullName: 'APPSC Group II (Screening & Mains Paper I-II)',
    cycleNote: 'Mains 300M (Paper I & II) · 1/3rd Negative Marking',
    strictSyllabusNote:
      'Strictly APPSC Group II official notification (AP Social History, Constitution/Bifurcation, Indian & AP Economy, Science & Tech, Screening Society/Geo).',
    positiveMarks: 1,
    negativeMarks: 0.33,
    negativeRatioLabel: '+1.0 / -0.33',
    coreSubjects: [
      'AP History & Social-Cultural Heritage',
      'Indian Constitution & AP Bifurcation Act',
      'Indian & Andhra Pradesh Economy',
      'Science & Technology',
      'Geography & Indian Society',
    ],
    officialSubjects: [
      {
        id: 'appsc2-history',
        name: 'AP History & Social-Cultural Heritage',
        weightagePercent: 25,
        priorityTier: 'high',
        priorityBadge: 'High Weightage 🔥',
        marksNote: '75/300 Mains Paper-I + Screening 30M',
        books: 'Telugu Akademi AP History · P. Raghunadha Rao · Spectrum',
        description:
          'Satavahanas, Eastern Chalukyas, Kakatiyas, Vijayanagara, Veeresalingam Reforms & Andhra Movement',
      },
      {
        id: 'appsc2-polity',
        name: 'Indian Constitution & AP Bifurcation Act',
        weightagePercent: 25,
        priorityTier: 'high',
        priorityBadge: 'High Weightage 🔥',
        marksNote: '75/300 Mains Paper-I',
        books: 'M. Laxmikanth · AP Reorganization Act, 2014',
        description:
          'Fundamental Rights, Amendments, Parliament, Centre-State Relations & AP Bifurcation Sections',
      },
      {
        id: 'appsc2-economy',
        name: 'Indian & Andhra Pradesh Economy',
        weightagePercent: 25,
        priorityTier: 'high',
        priorityBadge: 'High Weightage 🔥',
        marksNote: '75/300 Mains Paper-II',
        books: 'AP Socio-Economic Survey · Chiranjeevi Economy · Budget',
        description:
          'AP Industrial Policy, Agriculture, Welfare Schemes, RBI Policy, Fiscal Deficit & Finance Commission',
      },
      {
        id: 'appsc2-sci',
        name: 'Science & Technology',
        weightagePercent: 15,
        priorityTier: 'medium',
        priorityBadge: 'Medium Weightage',
        marksNote: '75/300 Mains Paper-II',
        books: 'NCERT S&T · ISRO, DRDO & Environment Conservation',
        description:
          'Biotechnology, CRISPR, ICT/AI Governance, ISRO Launches & Wildlife/Environment Acts',
      },
      {
        id: 'appsc2-geo-soc',
        name: 'Geography & Indian Society',
        weightagePercent: 10,
        priorityTier: 'low',
        priorityBadge: 'Low Weightage',
        marksNote: 'Screening Paper 60M (Geo + Society)',
        books: 'Telugu Akademi Geography · NCERT Indian Society',
        description:
          'AP Rivers/Ports/Minerals, Structure of Indian Society, Family, Caste, Tribe & Social Welfare',
      },
    ],
  },

  TGPSC: {
    id: 'TGPSC',
    label: 'TGPSC Group 1 & 2',
    fullName: 'TGPSC Group I & II (Telangana State Public Service Commission)',
    cycleNote: 'Telangana Movement, History, Economy & GS · 1/3rd Negative Marking',
    strictSyllabusNote:
      'Strictly TGPSC Group 1 & 2 syllabus (Telangana History & Statehood Movement 1948–2014, Telangana Economy & Schemes, Geography, Indian Polity & Society).',
    positiveMarks: 1,
    negativeMarks: 0.33,
    negativeRatioLabel: '+1.0 / -0.33',
    coreSubjects: [
      'Telangana History & Statehood Movement',
      'Telangana Economy, Budget & Schemes',
      'Telangana Geography, Culture & Literature',
      'Indian Polity, Governance & Society',
      'Science, Technology & Environment',
    ],
    officialSubjects: [
      {
        id: 'tgpsc-movement',
        name: 'Telangana History & Statehood Movement',
        weightagePercent: 28,
        priorityTier: 'high',
        priorityBadge: 'High Weightage 🔥',
        marksNote: 'Paper-IV (150M) in Group-II & Mains Paper-I/II',
        books: 'Telugu Akademi Telangana Movement · Prof. Jayashankar · V. Prakash',
        description:
          'Satavahanas, Kakatiyas, Qutb Shahis, Asaf Jahis, Armed Struggle (1946–51), 1969 Jai Telangana & 2001–2014 State Formation',
      },
      {
        id: 'tgpsc-economy',
        name: 'Telangana Economy, Budget & Schemes',
        weightagePercent: 24,
        priorityTier: 'high',
        priorityBadge: 'High Weightage 🔥',
        marksNote: 'Paper-III (150M) Economy & Development',
        books: 'Telangana Socio-Economic Outlook · State Budget · Ramesh Singh',
        description:
          'Telangana GSDP, Agriculture, Kaleshwaram/Irrigation, IT/TS-iPASS, Welfare Schemes, Union Budget & 16th Finance Commission',
      },
      {
        id: 'tgpsc-polity',
        name: 'Indian Polity, Governance & Society',
        weightagePercent: 20,
        priorityTier: 'high',
        priorityBadge: 'High Weightage 🔥',
        marksNote: 'Paper-II (150M) History, Polity & Society',
        books: 'M. Laxmikanth · AP Reorganization Act 2014 · NCERT Society',
        description:
          'Fundamental Rights, Federalism, Panchayati Raj, AP Reorganization Act Provisions, Social Structure & Telangana Movements',
      },
      {
        id: 'tgpsc-geo-culture',
        name: 'Telangana Geography, Culture & Literature',
        weightagePercent: 16,
        priorityTier: 'medium',
        priorityBadge: 'Medium Weightage',
        marksNote: 'Paper-I GS & Paper-II Culture',
        books: 'Telugu Akademi Telangana Geography & Culture · B.N. Sastry',
        description:
          '33 Districts, Godavari-Krishna Basins, Singareni Coal/Minerals, Kakatiya/Qutb Shahi Architecture, Bathukamma/Bonalu & Poets',
      },
      {
        id: 'tgpsc-sci-env',
        name: 'Science, Technology & Environment',
        weightagePercent: 12,
        priorityTier: 'medium',
        priorityBadge: 'Medium Weightage',
        marksNote: 'Paper-I GS & Mains Paper-V',
        books: 'NCERT Science & Tech · Shankar IAS · ISRO/DRDO',
        description:
          'Biotechnology, CRISPR, AI/ICT Governance, Space & Defence Tech, Wildlife Acts & Climate Treaties',
      },
    ],
  },

  SSC_CGL: {
    id: 'SSC_CGL',
    label: 'SSC CGL / CHSL',
    fullName: 'SSC Combined Graduate & Higher Secondary Level (Tier I & Tier II)',
    cycleNote: 'Tier I (200M) & Tier II · 0.50 / 1.0 Negative Marking',
    strictSyllabusNote:
      'Strictly SSC CGL official notification (English, Quant, Reasoning & Objective Static/Current GA; excludes UPSC Mains Ethics, World History & State Bifurcation).',
    positiveMarks: 2,
    negativeMarks: 0.5,
    negativeRatioLabel: '+2.0 / -0.50',
    coreSubjects: [
      'English Comprehension',
      'Quantitative Aptitude',
      'General Intelligence & Reasoning',
      'General Awareness (Static GK & Current)',
    ],
    officialSubjects: [
      {
        id: 'ssc-english',
        name: 'English Comprehension',
        weightagePercent: 30,
        priorityTier: 'high',
        priorityBadge: 'High Weightage 🔥',
        marksNote: '135/390 Marks in Tier-II + 50M Tier-I',
        books: 'Neetu Singh Vol 1 · BlackBook Vocab · SSC Tier-II PYQs',
        description:
          'Grammar Error Spotting, Active/Passive & Narration, Idioms, One-Word Substitutions, Cloze & RC',
      },
      {
        id: 'ssc-quant',
        name: 'Quantitative Aptitude',
        weightagePercent: 25,
        priorityTier: 'high',
        priorityBadge: 'High Weightage 🔥',
        marksNote: '90/390 Marks in Tier-II + 50M Tier-I',
        books: 'Kiran SSC Mathematics PYQs · Rakesh Yadav Class Notes',
        description:
          'Arithmetic (%, Ratio, SI/CI, Time & Work) + Advanced Math (Trigonometry, Algebra, Geometry, Mensuration)',
      },
      {
        id: 'ssc-reasoning',
        name: 'General Intelligence & Reasoning',
        weightagePercent: 25,
        priorityTier: 'high',
        priorityBadge: 'High Weightage 🔥',
        marksNote: '90/390 Marks in Tier-II + 50M Tier-I',
        books: 'Kiran SSC Reasoning Chapterwise PYQs',
        description:
          'Syllogism, Coding-Decoding, Number Series, Analogy, Sitting Arrangement, Dice & Mirror Figures',
      },
      {
        id: 'ssc-ga',
        name: 'General Awareness (Static GK & Current)',
        weightagePercent: 20,
        priorityTier: 'medium',
        priorityBadge: 'Medium Weightage',
        marksNote: '75/390 Marks in Tier-II + 50M Tier-I',
        books: 'Lucent GK · NCERT VI–X Science · SSC Static GK PYQs',
        description:
          'Constitutional Articles/Schedules, Vitamins & Diseases, Indian Rivers/Dams, Freedom Milestones & 2026 CA',
      },
    ],
  },

  RRB_NTPC: {
    id: 'RRB_NTPC',
    label: 'Railways RRB',
    fullName: 'Railway RRB NTPC & Group-D (CBT-1 100M & CBT-2 120M)',
    cycleNote: 'CBT-1 & CBT-2 · 1/3rd Negative Marking',
    strictSyllabusNote:
      'Strictly RRB NTPC/Railways CEN official syllabus (General Awareness, Mathematics & General Intelligence/Reasoning; excludes English Comprehension & Banking Norms).',
    positiveMarks: 1,
    negativeMarks: 0.33,
    negativeRatioLabel: '+1.0 / -0.33',
    coreSubjects: [
      'General Awareness & Current Affairs',
      'Mathematics',
      'General Intelligence & Reasoning',
    ],
    officialSubjects: [
      {
        id: 'rrb-ga',
        name: 'General Awareness & Current Affairs',
        weightagePercent: 40,
        priorityTier: 'high',
        priorityBadge: 'High Weightage 🔥',
        marksNote: '40/100 in CBT-1 · 50/120 in CBT-2',
        books: 'NCERT Class VI–X Science · Lucent GK · RRB PYQs',
        description:
          'General Science (Physics/Chem/Bio), Indian Railways Static GK, Polity Articles, Rivers, History & 2026 CA',
      },
      {
        id: 'rrb-math',
        name: 'Mathematics',
        weightagePercent: 30,
        priorityTier: 'high',
        priorityBadge: 'High Weightage 🔥',
        marksNote: '30/100 in CBT-1 · 35/120 in CBT-2',
        books: 'R.S. Aggarwal Quantitative Aptitude · RRB NTPC PYQs',
        description:
          'Number System, Simplification, Ratio, Percentage, SI/CI, Time-Work, Trains & Basic Mensuration',
      },
      {
        id: 'rrb-reasoning',
        name: 'General Intelligence & Reasoning',
        weightagePercent: 30,
        priorityTier: 'high',
        priorityBadge: 'High Weightage 🔥',
        marksNote: '30/100 in CBT-1 · 35/120 in CBT-2',
        books: 'RRB NTPC Reasoning PYQ Compendium',
        description:
          'Analogies, Number/Alphabet Series, Coding-Decoding, Venn Diagrams, Blood Relations & Data Sufficiency',
      },
    ],
  },

  IBPS_PO: {
    id: 'IBPS_PO',
    label: 'IBPS / SBI Banking',
    fullName: 'IBPS & SBI Probationary Officer / Clerk (Prelims & Mains)',
    cycleNote: 'Sectional Timing + 0.25 Negative Marking',
    strictSyllabusNote:
      'Strictly IBPS PO CRP official syllabus (Quantitative Aptitude, Reasoning, Banking & Financial Awareness, English Language; excludes History, Geography & Environment).',
    positiveMarks: 1,
    negativeMarks: 0.25,
    negativeRatioLabel: '+1.0 / -0.25',
    coreSubjects: [
      'Quantitative Aptitude',
      'Reasoning Ability',
      'Banking & Financial Awareness',
      'English Language',
    ],
    officialSubjects: [
      {
        id: 'ibps-quant',
        name: 'Quantitative Aptitude',
        weightagePercent: 30,
        priorityTier: 'high',
        priorityBadge: 'High Weightage 🔥',
        marksNote: '35M Prelims + 60M Mains Data Analysis',
        books: 'Arun Sharma DI · Oliveboard / IBPS PO Mains DI PYQs',
        description:
          'Data Interpretation (Bar/Pie/Missing/Caselets), Quadratic Equations, Approximation & Arithmetic Word Problems',
      },
      {
        id: 'ibps-reasoning',
        name: 'Reasoning Ability',
        weightagePercent: 30,
        priorityTier: 'high',
        priorityBadge: 'High Weightage 🔥',
        marksNote: '35M Prelims + 60M Mains Reasoning',
        books: 'IBPS PO Puzzles & Critical Reasoning Compendium',
        description:
          'Floor/Box/Scheduling & Seating Puzzles, Coded Inequalities, Syllogisms, Input-Output & Critical Reasoning',
      },
      {
        id: 'ibps-banking',
        name: 'Banking & Financial Awareness',
        weightagePercent: 22,
        priorityTier: 'high',
        priorityBadge: 'High Weightage 🔥',
        marksNote: '40M Mains Economy & Banking + Interview',
        books: 'RBI Circulars · Arihant Banking Awareness · Union Budget',
        description:
          'RBI MPC Rates, Basel-III, NPA/SARFAESI, NPCI/UPI, Money & Capital Markets, SEBI & Govt Schemes',
      },
      {
        id: 'ibps-english',
        name: 'English Language',
        weightagePercent: 18,
        priorityTier: 'medium',
        priorityBadge: 'Medium Weightage',
        marksNote: '30M Prelims + 40M Mains + Descriptive Essay',
        books: 'The Hindu Economy Editorials · Banking RC & Grammar Rules',
        description:
          'Financial/Editorial Reading Comprehension, Cloze Tests, Para Jumbles, Error Spotting & Connectors',
      },
    ],
  },
};

export function getOfficialSubjectSpec(
  examId: ExamId,
  subjectName: string
): OfficialSubjectSpec | undefined {
  const subjects = EXAM_CONFIGS[examId].officialSubjects;
  const exact = subjects.find((s) => s.name === subjectName);
  if (exact) return exact;
  const lower = subjectName.toLowerCase();
  return subjects.find(
    (s) =>
      s.name.toLowerCase().includes(lower) ||
      lower.includes(s.name.toLowerCase())
  );
}

// Strict topic bank keyed by exact official subject name so offline schedules never cross-contaminate
const OFFICIAL_TOPIC_BANK: Record<
  string,
  { title: string; focusDetail: string; noteId?: string }[]
> = {
  // UPSC
  'Indian Polity & Constitution': [
    {
      title: '12 Schedules, Preamble & Fundamental Rights',
      focusDetail: 'Revise Articles 12–35, Writ jurisdictions & 12 Schedules from Laxmikanth.',
      noteId: 'polity-schedules',
    },
    {
      title: 'Emergency Provisions & Constitutional Amendments',
      focusDetail: 'Compare Art. 352, 356, 360 approval majorities & 42nd/44th/106th Amendments.',
      noteId: 'polity-emergency',
    },
    {
      title: 'Parliament, Money Bills & Committees',
      focusDetail: 'Practice Art. 110 Speaker certification, Joint Sitting exceptions & PAC/Estimates.',
      noteId: 'polity-parliament',
    },
  ],
  'Indian Economy': [
    {
      title: 'RBI Monetary Policy, SDF & Banking Ratios',
      focusDetail: 'Master MPC voting rules, Repo/SDF corridor, CRR vs SLR & inflation targeting.',
      noteId: 'economy-rbi',
    },
    {
      title: 'Union Budget, Fiscal Glide Path & 16th FC',
      focusDetail: 'Analyze Fiscal/Primary Deficit trends, FRBM targets & Article 280 devolution.',
      noteId: 'current-affairs-2026',
    },
    {
      title: 'Balance of Payments, Forex & WTO Trade',
      focusDetail: 'Contrast Current vs Capital Account, FDI vs FPI & NEER/REER appreciation.',
      noteId: 'economy-bop-external',
    },
  ],
  'Environment, Ecology & Geography': [
    {
      title: 'Protected Areas, WPA 1972 & Ramsar Sites',
      focusDetail: 'Compare WPA 2022 4 Schedules, Biosphere Reserve zones & newly added Ramsar wetlands.',
      noteId: 'env-biodiversity-acts',
    },
    {
      title: 'Climate Conventions, COP Summits & Carbon Markets',
      focusDetail: 'Revise Rio Trio, Montreal vs Kigali, Panchamrit 2070 & EU CBAM rules.',
      noteId: 'env-climate-treaties',
    },
    {
      title: 'Indian River Systems & Tributaries Mapping',
      focusDetail: 'Trace Panch Prayag, Indus Waters Treaty rivers & Peninsular east/west deltas.',
      noteId: 'geography-rivers',
    },
    {
      title: 'Indian Monsoon, El Niño, IOD & Soils',
      focusDetail: 'Study ITCZ migration, Tropical Easterly Jet, Positive IOD & Regur vs Alluvial soils.',
      noteId: 'geography-monsoon-soils',
    },
  ],
  'History, Art & Culture': [
    {
      title: 'Indus Valley, Buddhism & Ashokan Edicts',
      focusDetail: 'Revise Dholavira/Lothal, 4 Buddhist Councils & Rock Edict XIII inscriptions.',
      noteId: 'history-ancient-heritage',
    },
    {
      title: 'Gandhian Era & Indian National Movement',
      focusDetail: 'Map 1915–1947 timeline: Champaran-Ahmedabad-Kheda, Dandi March & Quit India.',
      noteId: 'history-gandhi',
    },
    {
      title: '1857 Revolt & Socio-Religious Reforms',
      focusDetail: 'Link Brahmo Samaj, Arya Samaj, Satyashodhak Samaj & 1857 regional leaders.',
      noteId: 'history-1857-reforms',
    },
  ],
  'Current Affairs & International Relations': [
    {
      title: 'India’s Foreign Policy: Quad, BRICS & G20',
      focusDetail: 'Review India’s 2026 diplomatic summits, Global South initiatives & UNSC reforms.',
      noteId: 'upsc-ir-groupings',
    },
  ],
  'Science & Technology': [
    {
      title: 'CRISPR Gene Editing, CAR-T & IndiaAI Mission',
      focusDetail: 'Understand Cas9 molecular scissors, NexCAR19 & National Quantum Mission qubits.',
      noteId: 'science-biotech-ai',
    },
    {
      title: 'ISRO Missions & Indigenous Defence Tech',
      focusDetail: 'Cover Aditya-L1, Gaganyaan prep, XPoSat, PSLV/LVM3 & DRDO missile systems.',
      noteId: 'science-space-defence',
    },
  ],

  // APPSC Group 1 & 2
  'Indian & AP Polity, Governance & Bifurcation': [
    {
      title: 'AP Reorganization Act, 2014 Key Sections',
      focusDetail: 'Memorize Sections 8, 46, 90 (Polavaram) & Schedules 9, 10 asset division rules.',
      noteId: 'appsc-bifurcation',
    },
    {
      title: '12 Schedules & Fundamental Rights',
      focusDetail: 'Revise Part III Writs, DPSP conflicts & Constitutional Schedules.',
      noteId: 'polity-schedules',
    },
    {
      title: 'Parliament, State Legislature & Committees',
      focusDetail: 'Compare Lok Sabha/Rajya Sabha & State Legislative Council powers.',
      noteId: 'polity-parliament',
    },
  ],
  'Indian Constitution & AP Bifurcation Act': [
    {
      title: 'AP Reorganization Act, 2014 Sections & Schedules',
      focusDetail: 'Focus strictly on Sections 8, 46, 90 & Schedules 9–13 for APPSC Group 2 Mains.',
      noteId: 'appsc-bifurcation',
    },
    {
      title: 'Fundamental Rights, Writs & 12 Schedules',
      focusDetail: 'Drill Articles 12–35, Writ jurisdictions & 7th Schedule lists.',
      noteId: 'polity-schedules',
    },
    {
      title: 'Emergency Provisions & Constitutional Amendments',
      focusDetail: 'Review Art. 352/356/360 and 42nd, 44th, 73rd, 74th, 101st Amendments.',
      noteId: 'polity-emergency',
    },
  ],
  'Indian & Andhra Pradesh History & Culture': [
    {
      title: 'Satavahanas, Kakatiyas & Vijayanagara in Andhra',
      focusDetail: 'Study Amaravati art, Ikshvaku inscriptions, Nayankara & Astadiggajas.',
      noteId: 'appsc-ap-history',
    },
    {
      title: 'Rampa Rebellion, Andhra Movement & Formation',
      focusDetail: 'Cover Alluri Sitarama Raju, Kandukuri Veeresalingam, Sri Bagh Pact & 1953/1956.',
      noteId: 'appsc-modern-ap-freedom',
    },
    {
      title: 'Gandhian Era & AP National Participation',
      focusDetail: 'Link Chirala-Perala & Palnadu Satyagrahas with National Civil Disobedience.',
      noteId: 'history-gandhi',
    },
  ],
  'AP History & Social-Cultural Heritage': [
    {
      title: 'Ancient & Medieval Andhra Dynasties & Culture',
      focusDetail: 'Master Satavahana, Eastern Chalukya, Kakatiya & Vijayanagara architecture/literature.',
      noteId: 'appsc-ap-history',
    },
    {
      title: 'Social Reformers & Andhra Mahasabha Movement',
      focusDetail: 'Study Veeresalingam, Gurazada Apparao, Raghupathi Venkataratnam & State formation.',
      noteId: 'appsc-modern-ap-freedom',
    },
    {
      title: '1857 & 19th-Century Reform Movements',
      focusDetail: 'Compare national reform societies alongside Andhra renaissance milestones.',
      noteId: 'history-1857-reforms',
    },
  ],
  'Indian & Andhra Pradesh Economy': [
    {
      title: 'AP Socio-Economic Survey, GSDP & Welfare Schemes',
      focusDetail: 'Analyze AP sector-wise GSDP shares, horticulture, ports & flagship welfare metrics.',
      noteId: 'appsc-ap-economy',
    },
    {
      title: 'RBI Monetary Policy, Repo, SDF & Banking',
      focusDetail: 'Master MPC tools, CRR/SLR & priority sector lending benchmarks.',
      noteId: 'economy-rbi',
    },
    {
      title: 'Union Budget, Fiscal Policy & 16th Finance Commission',
      focusDetail: 'Check Article 280 tax devolution criteria impacting Andhra Pradesh revenues.',
      noteId: 'current-affairs-2026',
    },
  ],
  'Geography (India & Andhra Pradesh)': [
    {
      title: 'AP Physiography, Rivers, Ports & Minerals',
      focusDetail: 'Map AP 26 districts, Godavari-Krishna-Penna basins, Visakhapatnam/Krishnapatnam & Barytes.',
      noteId: 'appsc-ap-geography',
    },
    {
      title: 'Indian River Systems & Monsoon Mechanism',
      focusDetail: 'Study Krishna/Godavari tributaries, Polavaram & SW/NE Monsoon patterns.',
      noteId: 'geography-rivers',
    },
  ],
  'Science, Tech & Environment': [
    {
      title: 'Biotech, CRISPR, IndiaAI & SHAR Launches',
      focusDetail: 'Cover Sriharikota PSLV/LVM3 missions, biotech applications & ICT e-governance.',
      noteId: 'science-biotech-ai',
    },
    {
      title: 'Protected Areas, WPA 1972 & AP Wetlands',
      focusDetail: 'Revise Kolleru, Pulicat, Coringa Mangroves, Papikonda NP & WPA Schedules.',
      noteId: 'env-biodiversity-acts',
    },
  ],
  'General Mental Ability & Current Affairs': [
    {
      title: 'Mental Ability, Data Interpretation & Ratios',
      focusDetail: 'Practice syllogisms, number series & AP Socio-Economic Survey table DI.',
      noteId: 'mental-ability-data',
    },
  ],
  'Geography & Indian Society': [
    {
      title: 'Structure of Indian Society & Social Welfare',
      focusDetail: 'Study Caste, Tribe, Kinship, Women Empowerment & Constitutional safeguards.',
      noteId: 'appsc-indian-society',
    },
    {
      title: 'AP Geography, Rivers, Coastal Corridors & Ports',
      focusDetail: 'Revise Godavari-Krishna deltas, Eastern Ghats & Visakhapatnam-Chennai corridor.',
      noteId: 'appsc-ap-geography',
    },
  ],

  // TGPSC Group 1 & 2
  'Telangana History & Statehood Movement': [
    {
      title: 'Telangana Armed Struggle, 1969 & Statehood Movement (1948–2014)',
      focusDetail: 'Master Mulki Rules, Gentlemen’s Agreement 1956, 6-Point Formula, Srikrishna Committee & 2014 Act.',
      noteId: 'tgpsc-history-movement',
    },
    {
      title: 'Satavahanas, Kakatiyas, Qutb Shahis & Asaf Jahis in Telangana',
      focusDetail: 'Study Kotilingala, Thousand Pillar Temple, Golconda Qutb Shahis & Salar Jung reforms.',
      noteId: 'tgpsc-history-movement',
    },
  ],
  'Telangana Economy, Budget & Schemes': [
    {
      title: 'Telangana Socio-Economic Outlook, Budget & Welfare Schemes',
      focusDetail: 'Revise Telangana GSDP growth, Rythu Bharosa, Mahalakshmi, Gruha Jyothi, TS-iPASS & IT exports.',
      noteId: 'tgpsc-economy-schemes',
    },
    {
      title: 'RBI Monetary Policy, Fiscal Policy & 16th Finance Commission',
      focusDetail: 'Connect Article 280 tax devolution criteria and RBI MPC rates with Telangana finances.',
      noteId: 'economy-rbi',
    },
  ],
  'Telangana Geography, Culture & Literature': [
    {
      title: 'Telangana 33 Districts, Rivers, Irrigation, Coal & Cultural Heritage',
      focusDetail: 'Map Godavari-Krishna-Manjira-Pranahita basins, Singareni coalfields, Bathukamma, Bonalu & Kakatiya art.',
      noteId: 'tgpsc-geo-culture',
    },
  ],
  'Indian Polity, Governance & Society': [
    {
      title: '12 Schedules, Preamble & Fundamental Rights',
      focusDetail: 'Revise Articles 12–35, Writ jurisdictions & 7th Schedule legislative lists.',
      noteId: 'polity-schedules',
    },
    {
      title: 'Parliament, Emergency Provisions & AP Reorganization Act',
      focusDetail: 'Compare Money Bills, Art. 352/356/360 and key Telangana-AP bifurcation sections.',
      noteId: 'polity-parliament',
    },
    {
      title: 'Structure of Indian Society & Social Justice',
      focusDetail: 'Study Caste, Tribe, Women Empowerment & Telangana social movements.',
      noteId: 'appsc-indian-society',
    },
  ],
  'Science, Technology & Environment': [
    {
      title: 'CRISPR Gene Editing, CAR-T & IndiaAI Mission',
      focusDetail: 'Master biotechnology, Genome Valley Hyderabad pharma/biotech hub & AI governance.',
      noteId: 'science-biotech-ai',
    },
    {
      title: 'Protected Areas, WPA 1972 & Telangana Tiger Reserves',
      focusDetail: 'Revise Kawal & Amrabad Tiger Reserves, Ramsar sites & Climate Treaties.',
      noteId: 'env-biodiversity-acts',
    },
  ],

  // SSC CGL / CHSL
  'English Comprehension': [
    {
      title: 'Grammar Rules: SVA, Tenses, Voice & Narration',
      focusDetail: 'Drill Tier-II active/passive, direct-indirect speech & conditional error rules.',
      noteId: 'eng-grammar-error',
    },
    {
      title: 'One-Word Substitutions, Idioms & Phrasal Verbs',
      focusDetail: 'Memorize top 150 SSC PYQ idioms, phrasal verbs & high-yield roots.',
      noteId: 'eng-vocab-idioms',
    },
    {
      title: 'Cloze Test Elimination & Reading Comprehension',
      focusDetail: 'Practice tone-based cloze blanks & PQRS para-jumble connector elimination.',
      noteId: 'eng-cloze-rc',
    },
  ],
  'Quantitative Aptitude': [
    {
      title: 'Percentage-Fraction, Profit-Loss & SI/CI Shortcuts',
      focusDetail: 'Master reciprocal fraction tables (1/6 to 1/20), successive discount & CI tree.',
      noteId: 'quant-arithmetic-ratios',
    },
    {
      title: 'Time & Work, Pipes & Relative Speed Formulas',
      focusDetail: 'Solve LCM efficiency, alternate-day work, trains & boat-stream problems.',
      noteId: 'quant-time-speed',
    },
    {
      title: 'Trigonometry, Algebra, Geometry & Mensuration',
      focusDetail: 'Revise sec²−tan² identities, chord/tangent theorems & frustum/cone volume.',
      noteId: 'quant-adv-geometry',
    },
  ],
  'General Intelligence & Reasoning': [
    {
      title: 'Syllogism, Coding-Decoding & Number Series',
      focusDetail: 'Practice difference-of-difference series, letter shift codes & either-or syllogisms.',
      noteId: 'reasoning-verbal-nonverbal',
    },
    {
      title: 'Sitting Arrangement, Dice & Venn Diagrams',
      focusDetail: 'Solve circular/row seating, opposite-face dice rules & mirror/paper-folding.',
      noteId: 'reasoning-seating-dice',
    },
  ],
  'General Awareness (Static GK & Current)': [
    {
      title: 'Vitamins, Diseases, SI Units & Space GK',
      focusDetail: 'Memorize Vitamin chemical names, deficiency diseases & ISRO static facts.',
      noteId: 'science-vitamins',
    },
    {
      title: 'Constitutional Articles, Schedules & Writs',
      focusDetail: 'Quick-revise objective Polity questions from SSC Tier-I/II PYQs.',
      noteId: 'polity-schedules',
    },
    {
      title: 'Rivers, Dams, Passes & National Parks',
      focusDetail: 'Memorize river-city pairings, highest peaks & state folk dances/festivals.',
      noteId: 'geography-rivers',
    },
  ],

  // RRB NTPC
  'General Awareness & Current Affairs': [
    {
      title: 'Vitamins, Human Diseases & General Science',
      focusDetail: 'High-yield RRB CBT Science: periodic trends, alloys, SI units & human systems.',
      noteId: 'science-vitamins',
    },
    {
      title: 'Indian Railways Static GK, Awards & UNESCO',
      focusDetail: 'Revise 18 Railway Zones/HQs, Vande Bharat routes, Nobel/Padma & UNESCO sites.',
      noteId: 'rrb-railways-static-gk',
    },
    {
      title: 'Indian Polity Key Articles & Amendments',
      focusDetail: 'Focus on Fundamental Rights, President/PM Articles & 42nd/44th/86th Amendments.',
      noteId: 'polity-schedules',
    },
    {
      title: 'Freedom Struggle & National Movement Milestones',
      focusDetail: 'Timeline of INC sessions, Gandhian movements & revolutionary organizations.',
      noteId: 'history-gandhi',
    },
  ],
  Mathematics: [
    {
      title: 'Number System, Percentage, Profit-Loss & SI/CI',
      focusDetail: 'Drill BODMAS, HCF/LCM, ratio-proportion & rapid interest calculations.',
      noteId: 'quant-arithmetic-ratios',
    },
    {
      title: 'Time & Work, Trains, Speed & Mensuration',
      focusDetail: 'Practice train-crossing platform/pole sums & basic 2D/3D mensuration.',
      noteId: 'quant-time-speed',
    },
  ],

  // IBPS PO (strictly Quant, Reasoning, Banking/Financial Awareness, English)
  'Reasoning Ability': [
    {
      title: 'Floor, Box & Circular Seating Puzzles',
      focusDetail: 'Solve 2-variable PO Mains puzzles with blood relations & vacant-floor traps.',
      noteId: 'ibps-puzzles-seating',
    },
    {
      title: 'Coded Inequalities, Syllogisms & Input-Output',
      focusDetail: 'Practice "Only a few" syllogisms, coded inequalities & machine input steps.',
      noteId: 'ibps-syllogism-inequality',
    },
  ],
  'Banking & Financial Awareness': [
    {
      title: 'RBI MPC Rates, SDF, CRR, SLR & Inflation',
      focusDetail: 'Master RBI Act 1934 Sec 45ZA, LAF corridor & banking reserve ratios.',
      noteId: 'economy-rbi',
    },
    {
      title: 'Basel-III, NPA/SARFAESI, NPCI & Capital Markets',
      focusDetail: 'Study CAR/Tier-1 capital, Prompt Corrective Action, T-Bills, Repo & SEBI rules.',
      noteId: 'ibps-banking-markets',
    },
    {
      title: 'Union Budget, Banking Circulars & Financial Schemes',
      focusDetail: 'Revise 2026 RBI digital lending norms, PMJDY/Mudra & fiscal targets.',
      noteId: 'current-affairs-2026',
    },
  ],
  'English Language': [
    {
      title: 'Economy RC, Cloze Test & Para Jumbles',
      focusDetail: 'Practice banking editorial inference questions & 5-sentence para rearrangement.',
      noteId: 'eng-cloze-rc',
    },
    {
      title: 'Error Spotting, Connectors & Phrase Replacement',
      focusDetail: 'Drill subject-verb agreement, modifiers & contrast/cause connectors.',
      noteId: 'eng-grammar-error',
    },
  ],
};

// Note: RRB NTPC shares 'General Intelligence & Reasoning' — provide fallback topics for both SSC & RRB
OFFICIAL_TOPIC_BANK['General Intelligence & Reasoning'] = [
  {
    title: 'Syllogism, Coding-Decoding & Number Series',
    focusDetail: 'Practice series logic, odd-one-out, letter-shift coding & syllogism Venn diagrams.',
    noteId: 'reasoning-verbal-nonverbal',
  },
  {
    title: 'Sitting Arrangement, Blood Relations & Data Sufficiency',
    focusDetail: 'Solve statement-conclusion, family tree puzzles & directional reasoning.',
    noteId: 'reasoning-seating-dice',
  },
];

// IBPS PO shares 'Quantitative Aptitude' — override dynamically inside generator when examId === 'IBPS_PO'
const IBPS_QUANT_TOPICS = [
  {
    title: 'Data Interpretation: Bar, Pie, Missing & Caselets',
    focusDetail: 'Practice multi-chart PO Mains DI, ratio-percentage tables & probability caselets.',
    noteId: 'ibps-di-caselets',
  },
  {
    title: 'Quadratic Equations, Number Series & Arithmetic',
    focusDetail: 'Speed-drill wrong-number series, root comparison & mixture/partnership word sums.',
    noteId: 'ibps-speed-math',
  },
];

function addDaysISO(baseISO: string, days: number): string {
  const [y, m, d] = baseISO.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + days));
  return dt.toISOString().slice(0, 10);
}

export function diffDaysISO(startISO: string, endISO: string): number {
  const [y1, m1, d1] = startISO.split('-').map(Number);
  const [y2, m2, d2] = endISO.split('-').map(Number);
  const t1 = Date.UTC(y1, m1 - 1, d1);
  const t2 = Date.UTC(y2, m2 - 1, d2);
  return Math.max(1, Math.round((t2 - t1) / (1000 * 60 * 60 * 24)));
}

/**
 * Computes how many primary/secondary study slots each subject should receive
 * strictly proportional to its official exam weightage percentage.
 */
export function buildWeightedSubjectSequence(
  subjects: OfficialSubjectSpec[],
  totalSlots: number
): OfficialSubjectSpec[] {
  const sorted = [...subjects].sort(
    (a, b) => b.weightagePercent - a.weightagePercent
  );
  const rawCounts = sorted.map((s) => (s.weightagePercent / 100) * totalSlots);
  const counts = rawCounts.map((c) => Math.max(1, Math.floor(c)));

  let assigned = counts.reduce((sum, c) => sum + c, 0);
  // Adjust down if sum exceeds totalSlots (trim from lowest weightage above 1)
  while (assigned > totalSlots) {
    let trimmed = false;
    for (let i = counts.length - 1; i >= 0 && assigned > totalSlots; i--) {
      if (counts[i] > 1) {
        counts[i] -= 1;
        assigned -= 1;
        trimmed = true;
      }
    }
    if (!trimmed) break;
  }

  // Distribute remaining slots to highest fractional remainder / weightage
  const remainders = sorted
    .map((s, idx) => ({
      idx,
      rem: rawCounts[idx] - counts[idx],
      weight: s.weightagePercent,
    }))
    .sort((a, b) => b.rem - a.rem || b.weight - a.weight);

  let rCursor = 0;
  while (assigned < totalSlots && remainders.length > 0) {
    counts[remainders[rCursor % remainders.length].idx] += 1;
    assigned += 1;
    rCursor += 1;
  }

  // Interleave smoothly so high-weightage subjects recur most frequently without back-to-back repeats
  const remaining = [...counts];
  const sequence: OfficialSubjectSpec[] = [];
  while (sequence.length < totalSlots) {
    let picked = false;
    for (let i = 0; i < sorted.length; i++) {
      if (remaining[i] > 0) {
        sequence.push(sorted[i]);
        remaining[i] -= 1;
        picked = true;
        if (sequence.length >= totalSlots) break;
      }
    }
    if (!picked) break;
  }
  return sequence;
}

export function generateStudySchedule(
  examId: ExamId,
  startDateISO: string,
  examDateISO: string,
  dailyHours: number,
  seedDefaultStatuses = false
): StudyDay[] {
  const config = EXAM_CONFIGS[examId];
  const rawDays = diffDaysISO(startDateISO, examDateISO);
  const totalDays = Math.min(Math.max(rawDays, 7), 30);
  const subjects = config.officialSubjects;

  const hasSecondary = dailyHours >= 2.5;
  const slotsPerDay = hasSecondary ? 2 : 1;
  const weightedQueue = buildWeightedSubjectSequence(
    subjects,
    totalDays * slotsPerDay
  );

  // Track topic index per subject so chapters progress cleanly without repeating
  const topicCursor: Record<string, number> = {};
  const schedule: StudyDay[] = [];

  for (let i = 0; i < totalDays; i++) {
    const dayNum = i + 1;
    const dateISO = addDaysISO(startDateISO, i);

    const primarySpec = weightedQueue[i * slotsPerDay] || subjects[0];
    let secondarySpec = hasSecondary
      ? weightedQueue[i * slotsPerDay + 1] || subjects[1] || subjects[0]
      : undefined;

    if (secondarySpec && secondarySpec.id === primarySpec.id && subjects.length > 1) {
      secondarySpec =
        subjects.find((s) => s.id !== primarySpec.id) || secondarySpec;
    }

    const getTopicsForSpec = (spec: OfficialSubjectSpec) => {
      if (examId === 'IBPS_PO' && spec.name === 'Quantitative Aptitude') {
        return IBPS_QUANT_TOPICS;
      }
      return (
        OFFICIAL_TOPIC_BANK[spec.name] || [
          {
            title: `${spec.name} Official Module`,
            focusDetail: `Study high-yield ${config.label} concepts from ${spec.books}.`,
          },
        ]
      );
    };

    const pList = getTopicsForSpec(primarySpec);
    const pIdx = topicCursor[primarySpec.name] ?? 0;
    const pTopic = pList[pIdx % pList.length];
    topicCursor[primarySpec.name] = pIdx + 1;

    const primaryHours = hasSecondary
      ? Number((dailyHours * 0.6).toFixed(1))
      : Number(dailyHours.toFixed(1));
    const secondaryHours = Number((dailyHours - primaryHours).toFixed(1));

    const tasks: StudyTask[] = [
      {
        id: `d${dayNum}-t1`,
        subject: primarySpec.name,
        topicTitle: pTopic.title,
        focusDetail: pTopic.focusDetail,
        noteId: pTopic.noteId,
        hours: primaryHours,
        weightagePercent: primarySpec.weightagePercent,
        priorityTier: primarySpec.priorityTier,
        priorityBadge: primarySpec.priorityBadge,
      },
    ];

    if (secondarySpec && secondaryHours >= 0.8) {
      const sList = getTopicsForSpec(secondarySpec);
      const sIdx = topicCursor[secondarySpec.name] ?? 0;
      const sTopic = sList[sIdx % sList.length];
      topicCursor[secondarySpec.name] = sIdx + 1;

      tasks.push({
        id: `d${dayNum}-t2`,
        subject: secondarySpec.name,
        topicTitle: sTopic.title,
        focusDetail: sTopic.focusDetail,
        noteId: sTopic.noteId,
        hours: secondaryHours,
        weightagePercent: secondarySpec.weightagePercent,
        priorityTier: secondarySpec.priorityTier,
        priorityBadge: secondarySpec.priorityBadge,
      });
    }

    let status: StudyDay['status'] = 'pending';
    if (seedDefaultStatuses) {
      if (dayNum === 1) status = 'completed';
      else if (dayNum === 2) status = 'missed';
    }

    schedule.push({
      dayNumber: dayNum,
      dateISO,
      status,
      tasks,
      totalHours: Number(tasks.reduce((sum, t) => sum + t.hours, 0).toFixed(1)),
      isRebalanced: false,
    });
  }

  return schedule;
}

export function rebalanceMissedDays(schedule: StudyDay[]): {
  updatedSchedule: StudyDay[];
  rebalancedTaskCount: number;
  missedDaysCleared: number;
} {
  const missedDays = schedule.filter((d) => d.status === 'missed');
  const pendingDays = schedule.filter((d) => d.status === 'pending');

  if (missedDays.length === 0 || pendingDays.length === 0) {
    return {
      updatedSchedule: schedule,
      rebalancedTaskCount: 0,
      missedDaysCleared: 0,
    };
  }

  const missedTasks: StudyTask[] = missedDays.flatMap((d) =>
    d.tasks.map((t, idx) => ({
      ...t,
      id: `rebal-d${d.dayNumber}-${idx}-${Date.now()}`,
      hours: Number(Math.max(1, t.hours * 0.8).toFixed(1)),
    }))
  );

  const pendingIndices = schedule
    .map((d, idx) => (d.status === 'pending' ? idx : -1))
    .filter((idx) => idx !== -1);

  const nextSchedule: StudyDay[] = schedule.map((day) => {
    if (day.status === 'missed') {
      return {
        ...day,
        status: 'completed',
        tasks: day.tasks.map((t) => ({
          ...t,
          topicTitle: `${t.topicTitle} (Carried Forward)`,
          hours: 0,
        })),
        totalHours: 0,
        isRebalanced: true,
      };
    }
    return {
      ...day,
      tasks: [...day.tasks],
    };
  });

  missedTasks.forEach((task, idx) => {
    const targetDayIdx = pendingIndices[idx % pendingIndices.length];
    const targetDay = nextSchedule[targetDayIdx];
    targetDay.tasks.push(task);
    targetDay.totalHours = Number(
      targetDay.tasks.reduce((sum, t) => sum + t.hours, 0).toFixed(1)
    );
    targetDay.isRebalanced = true;
  });

  return {
    updatedSchedule: nextSchedule,
    rebalancedTaskCount: missedTasks.length,
    missedDaysCleared: missedDays.length,
  };
}
