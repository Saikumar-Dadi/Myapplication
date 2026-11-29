import { ExpandedQuizCatalogItem, ExamId, QuizCategoryType } from '../types';
import { EXAM_CONFIGS } from './exams';

export const QUIZ_CATEGORY_TABS: Array<'All' | QuizCategoryType> = [
  'All',
  'Daily CA Quizzes',
  'Subject-Wise Sectional Tests',
  'Topic Micro-Quizzes',
  'PYQ Practice (1996-2026)',
  'Full-Length Prelims Mock Tests',
];

let cachedQuizCatalog: ExpandedQuizCatalogItem[] | null = null;

/**
 * Generates 900+ categorized quizzes across all 7 exams:
 *  - Daily CA Quizzes
 *  - Subject-Wise Sectional Tests
 *  - Topic Micro-Quizzes
 *  - PYQ Practice (1996-2026)
 *  - Full-Length Prelims Mock Tests
 */
export function getExpandedTestSeriesCatalog(): ExpandedQuizCatalogItem[] {
  if (cachedQuizCatalog) return cachedQuizCatalog;

  const catalog: ExpandedQuizCatalogItem[] = [];
  const exams = Object.values(EXAM_CONFIGS);

  for (const examCfg of exams) {
    let seq = 1;

    // 1. 25 Daily CA Quizzes per exam (175 total)
    for (let i = 1; i <= 25; i++) {
      catalog.push({
        id: `qcat-${examCfg.id.toLowerCase()}-ca-${i}`,
        title: `${examCfg.label} Daily CA Drill #${String(i).padStart(2, '0')} — Budget, PIB & RBI`,
        category: 'Daily CA Quizzes',
        examId: examCfg.id,
        subject: 'Current Affairs 2026',
        questionCount: 10,
        durationMinutes: 10,
        difficulty: i % 2 === 0 ? 'Exam-Level' : 'Foundation',
      });
    }

    // 2. 45 Subject-Wise Sectional Tests per exam (315 total)
    for (const subj of examCfg.officialSubjects) {
      for (let setNo = 1; setNo <= 9; setNo++) {
        if (seq > 45) break;
        catalog.push({
          id: `qcat-${examCfg.id.toLowerCase()}-sec-${subj.id}-${setNo}`,
          title: `${subj.name} Sectional Test #${setNo}`,
          category: 'Subject-Wise Sectional Tests',
          examId: examCfg.id,
          subject: subj.name,
          questionCount: 15,
          durationMinutes: 15,
          difficulty: setNo > 6 ? 'Hardcore PYQ' : 'Exam-Level',
        });
        seq++;
      }
    }

    // 3. 35 Topic Micro-Quizzes per exam (245 total)
    const microThemes = [
      'Articles, Schedules & Writs',
      'Parliament & Bills',
      'Monetary Policy & Banking',
      'National Movement Chronology',
      'River Systems & Monsoon',
      'Ramsar, WPA 1972 & COP',
      'ISRO, Biotech & Quantum',
      'State Schemes & Reorganization',
      'Arithmetic & Algebra Speed',
      'Syllogism, Puzzles & Seating',
    ];
    for (let m = 1; m <= 35; m++) {
      const subj = examCfg.officialSubjects[m % examCfg.officialSubjects.length];
      const theme = microThemes[m % microThemes.length];
      catalog.push({
        id: `qcat-${examCfg.id.toLowerCase()}-micro-${m}`,
        title: `${theme} Micro-Quiz #${m} (${examCfg.label})`,
        category: 'Topic Micro-Quizzes',
        examId: examCfg.id,
        subject: subj.name,
        questionCount: 8,
        durationMinutes: 8,
        difficulty: m % 3 === 0 ? 'Hardcore PYQ' : 'Foundation',
      });
    }

    // 4. 15 PYQ Practice (1996-2026) sets per exam (105 total)
    const pyqWindows = ['2022-2026', '2016-2021', '2006-2015', '1996-2005', '1996-2026'];
    for (let p = 1; p <= 15; p++) {
      const subj = examCfg.officialSubjects[p % examCfg.officialSubjects.length];
      const win = pyqWindows[p % pyqWindows.length];
      catalog.push({
        id: `qcat-${examCfg.id.toLowerCase()}-pyq-${p}`,
        title: `${examCfg.label} ${subj.name} PYQ Set (${win}) #${p}`,
        category: 'PYQ Practice (1996-2026)',
        examId: examCfg.id,
        subject: subj.name,
        questionCount: 12,
        durationMinutes: 12,
        difficulty: 'Hardcore PYQ',
      });
    }

    // 5. 12 Full-Length Prelims Mock Tests per exam (84 total) -> Grand total: 924 tests!
    for (let f = 1; f <= 12; f++) {
      catalog.push({
        id: `qcat-${examCfg.id.toLowerCase()}-full-${f}`,
        title: `${examCfg.label} All-India Full Mock #${String(f).padStart(2, '0')}`,
        category: 'Full-Length Prelims Mock Tests',
        examId: examCfg.id,
        subject: 'Full Official Syllabus',
        questionCount: 12,
        durationMinutes: 15,
        difficulty: f > 8 ? 'Hardcore PYQ' : 'Exam-Level',
      });
    }
  }

  cachedQuizCatalog = catalog;
  return catalog;
}

export function getQuizCatalogForExam(examId: ExamId): ExpandedQuizCatalogItem[] {
  return getExpandedTestSeriesCatalog().filter((q) => q.examId === examId);
}
