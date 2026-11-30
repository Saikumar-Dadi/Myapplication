export type TabId = 'home' | 'plan' | 'learn' | 'ca' | 'tests' | 'progress' | 'account';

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
  | 'All Subjects'
  | 'Polity & Governance'
  | 'Economy & Banking'
  | 'Environment & Ecology'
  | 'Science & Tech'
  | 'International Relations'
  | 'AP/TS State Affairs'
  | 'Environment & Geography';

export type MonthlyCompilationSubject =
  | 'Polity & Governance'
  | 'Economy & Banking'
  | 'Environment & Ecology'
  | 'Science & Tech'
  | 'International Relations'
  | 'AP/TS State Affairs';

export type AnyCurrentAffairsSubject =
  | CurrentAffairsSubject
  | MonthlyCompilationSubject;

export interface CurrentAffairsItem {
  id: string;
  headline: string;
  headlineTeEn?: string;
  headlineHi?: string;
  date: string;
  subject?: string;
  sourceName?: string;
  sourceUrl?: string;
  sourceTitle?: string;
  staticSyllabusLink: string;
  staticSyllabusLinkTeEn?: string;
  staticSyllabusLinkHi?: string;
  coreEventEn: string[];
  coreEventTeEn: string[];
  coreEventHi?: string[];
  prelimsFactSheetEn: string[];
  prelimsFactSheetTeEn: string[];
  prelimsFactSheetHi?: string[];
  prelimsTrapsEn?: string[];
  prelimsTrapsTeEn?: string[];
  prelimsTrapsHi?: string[];
  examTakeawayEn: string;
  examTakeawayTeEn: string;
  examTakeawayHi?: string;
  mainsPointsEn?: string[];
  mainsPointsTeEn?: string[];
  mainsPointsHi?: string[];
}

export type NoteLanguage = 'en' | 'te_en' | 'hi';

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

export interface PlanTopicNoteRequest {
  requestId: number;
  examId: ExamId;
  subject: string;
  title: string;
  description?: string;
  noteId?: string;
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
  hi?: DeepStudyNoteSections;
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
  hi?: ExamNoteContent;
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

export type QuizPackId =
  | 'current_affairs'
  | 'full_mock'
  | 'upsc_csat'
  | 'sectional_mini';

export type MockBlueprintId =
  | 'upsc_gs1'
  | 'upsc_csat'
  | 'appsc_g1'
  | 'appsc_g2'
  | 'tgpsc_g12'
  | 'ssc_cgl_t1'
  | 'ibps_po_pre'
  | 'rrb_ntpc_cbt1';

export interface MockSectionAllocation {
  section: string;
  count: number;
  focusNote?: string;
}

export interface ExamMockBlueprint {
  id: MockBlueprintId;
  examId: ExamId;
  packId: QuizPackId;
  title: string;
  shortLabel: string;
  subtitle: string;
  totalQuestions: number;
  maxMarks: number;
  positiveMarks: number;
  negativeMarks: number;
  markingLabel: string;
  durationMinutes: number;
  isCivilServicesFormat: boolean;
  sections: MockSectionAllocation[];
}

export interface QuizPack {
  id: QuizPackId;
  title: string;
  subtitle: string;
  durationSeconds: number;
  positiveMarks?: number;
  negativeMarks?: number;
  maxMarks?: number;
  blueprintId?: MockBlueprintId | string;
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

export type EbookCategory =
  | 'NCERT Compilation'
  | 'Standard Reference'
  | 'Monthly Magazine'
  | 'State Special'
  | 'Quant & Practice';

export interface NcertChapterEntry {
  number: string;
  title: string;
  pdfUrl: string;
  pdfUrlHi?: string;
}

export interface EbookItem {
  id: string;
  title: string;
  authorOrSource: string;
  category: EbookCategory;
  subject: string;
  classLevel?: string;
  bookCode?: string;
  zipUrl?: string;
  zipUrlHi?: string;
  chapters?: NcertChapterEntry[];
  exams: ExamId[];
  pages: number;
  editionYear: string;
  pdfUrl: string;
  pdfUrlHi?: string;
  summary: string;
  highlights: string[];
  uploadedByOwner?: boolean;
}

export interface VideoLectureItem {
  id: string;
  title: string;
  channelName: string;
  examId: ExamId;
  subject: string;
  topicTag: string;
  durationLabel: string;
  youtubeUrl: string;
  youtubeId?: string;
  playlistQuery?: string;
  languageTag: 'EN' | 'Bilingual' | 'HI' | 'TE';
  uploadedByOwner?: boolean;
}

export interface PyqPaperItem {
  id: string;
  title: string;
  examId: ExamId;
  year: number;
  stage: 'Prelims' | 'Mains' | 'Tier I' | 'Tier II' | 'CBT-1' | 'CBT-2';
  subject: string;
  totalQuestions: number;
  officialPdfUrl?: string;
  uploadedByOwner?: boolean;
}

export type QuizCategoryType =
  | 'Daily CA Quizzes'
  | 'Subject-Wise Sectional Tests'
  | 'Topic Micro-Quizzes'
  | 'PYQ Practice (1996-2026)'
  | 'Full-Length Prelims Mock Tests';

export interface ExpandedQuizCatalogItem {
  id: string;
  title: string;
  category: QuizCategoryType;
  examId: ExamId;
  subject: string;
  questionCount: number;
  durationMinutes: number;
  difficulty: 'Foundation' | 'Exam-Level' | 'Hardcore PYQ';
}

