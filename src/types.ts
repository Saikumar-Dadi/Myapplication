export type TabId = 'home' | 'plan' | 'learn' | 'ca' | 'tests' | 'progress';

export type ExamId =
  | 'UPSC'
  | 'APPSC_G1'
  | 'APPSC_G2'
  | 'TGPSC'
  | 'SSC_CGL'
  | 'RRB_NTPC'
  | 'IBPS_PO';

export type WeightageTier = 'high' | 'medium' | 'low';

export type PriorityBadge =
  | 'High Weightage 🔥'
  | 'Medium Weightage'
  | 'Low Weightage';

export interface OfficialSubjectSpec {
  id: string;
  name: string;
  weightagePercent: number;
  priorityTier: WeightageTier;
  priorityBadge: PriorityBadge;
  marksNote: string;
  books: string;
  description: string;
}

export type CurrentAffairsSubject =
  | 'Polity & Governance'
  | 'Economy & Banking'
  | 'Science & Tech'
  | 'Environment & Geography'
  | 'International Relations';

export interface CurrentAffairsItem {
  id: string;
  headline: string;
  date: string;
  sourceName?: string;
  sourceUrl?: string;
  sourceTitle?: string;
  staticSyllabusLink: string;
  coreEventEn: string[];
  coreEventTeEn: string[];
  prelimsFactSheetEn: string[];
  prelimsFactSheetTeEn: string[];
  prelimsTrapsEn?: string[];
  prelimsTrapsTeEn?: string[];
  examTakeawayEn: string;
  examTakeawayTeEn: string;
  mainsPointsEn?: string[];
  mainsPointsTeEn?: string[];
}

export type NoteLanguage = 'en' | 'te_en';

export type DayStatus = 'completed' | 'missed' | 'pending';

export interface ExamConfig {
  id: ExamId;
  label: string;
  fullName: string;
  cycleNote: string;
  strictSyllabusNote: string;
  positiveMarks: number;
  negativeMarks: number;
  negativeRatioLabel: string;
  coreSubjects: string[];
  officialSubjects: OfficialSubjectSpec[];
}

export interface StudyTask {
  id: string;
  subject: string;
  topicTitle: string;
  focusDetail?: string;
  noteId?: string;
  hours: number;
  weightagePercent?: number;
  priorityTier?: WeightageTier;
  priorityBadge?: PriorityBadge;
}

export interface StudyDay {
  dayNumber: number;
  dateISO: string;
  status: DayStatus;
  tasks: StudyTask[];
  totalHours: number;
  isRebalanced?: boolean;
}

export interface MemoryMnemonic {
  title: string;
  trick: string;
  breakdown: string;
}

export interface ExamNoteContent {
  summary: string;
  bulletPoints: string[];
  memoryTricks: MemoryMnemonic[];
}

export interface ComparisonTable {
  title: string;
  headers: string[];
  rows: string[][];
}

export interface StaticFoundationSection {
  overview: string;
  evolutionAndArticles: string[];
  mechanismsAndPowers: string[];
  comparisonTable?: ComparisonTable;
}

export interface PrelimsEdgeSection {
  highYieldFacts: string[];
  examinerTraps: string[];
}

export interface MainsBlueprintSection {
  gsPaper: string;
  significance: string[];
  challenges: string[];
  wayForward: string[];
  introAndConclusion: string;
  practiceQuestion: string;
  modelAnswerFramework: string[];
}

export interface DeepStudyNoteSections {
  summary: string;
  staticFoundation: StaticFoundationSection;
  dynamicCurrentLinkage: string[];
  prelimsEdge: PrelimsEdgeSection;
  mainsBlueprint: MainsBlueprintSection;
  quickRevisionSummary: string[];
  memoryMnemonics: MemoryMnemonic[];
  // Legacy optional fields for backward compatibility with older cached payloads
  coreConcepts?: string[];
  standardBookPoints?: string[];
  currentUpdates2026?: string[];
  pyqTraps?: string[];
}

export interface DeepStudyNote {
  topicId: string;
  subject: string;
  title: string;
  referenceBook: string;
  en: DeepStudyNoteSections;
  te_en: DeepStudyNoteSections;
  sources?: GroundingSource[];
}

export interface StudyNoteTopic {
  id: string;
  subject: string;
  chapterCode: string;
  referenceBook: string;
  title: string;
  subtitle: string;
  exams: ExamId[];
  examMappings: Partial<Record<ExamId, string>>;
  readMinutes: number;
  highYieldTag: string;
  en: ExamNoteContent;
  te_en: ExamNoteContent;
}

export interface GroundingSource {
  title: string;
  uri: string;
}

export interface QuizQuestion {
  id: string;
  category: string;
  question: string;
  options: [string, string, string, string];
  correctIndex: number;
  explanation: string;
}

export type QuizPackId = 'current_affairs' | 'full_mock';

export interface QuizPack {
  id: QuizPackId;
  title: string;
  subtitle: string;
  durationSeconds: number;
  questions: QuizQuestion[];
  sources?: GroundingSource[];
}

export interface TestAttemptResult {
  id: string;
  packId: QuizPackId;
  packTitle: string;
  examId: ExamId;
  completedAtISO: string;
  totalQuestions: number;
  correctCount: number;
  wrongCount: number;
  unattemptedCount: number;
  positiveMarksEach: number;
  negativeMarksEach: number;
  netScore: number;
  maxScore: number;
  accuracyPercent: number;
  timeTakenSeconds: number;
  answers: (number | null)[];
  questionsSnapshot?: QuizQuestion[];
  sources?: GroundingSource[];
}

export interface DailyActivity {
  dateISO: string;
  label: string;
  active: boolean;
  minutesStudied: number;
}
