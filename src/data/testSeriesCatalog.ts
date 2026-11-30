import { ExpandedQuizCatalogItem, ExamId, QuizCategoryType } from '../types';
import { EXAM_CONFIGS } from './exams';
import { getDefaultBlueprintForExam } from './mockBlueprints';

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
 *  - Subject-Wise Sectional Tests (25 Questions · 30 Mins)
 *  - Topic Micro-Quizzes
 *  - PYQ Practice (1996-2026)
 *  - Full-Length Prelims Mock Tests (Exact Official Blueprint 80/100/120/150 Qs)
 */
export function getExpandedTestSeriesCatalog(): ExpandedQuizCatalogItem[] {
  if (cachedQuizCatalog) return cachedQuizCatalog;

  const catalog: ExpandedQuizCatalogItem[] = [];
  const exams = Object.values(EXAM_CONFIGS);

  for (const examCfg of exams) {
    const bp = getDefaultBlueprintForExam(examCfg.id);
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
        durationMinutes: 12,
        difficulty: i % 2 === 0 ? 'Exam-Level' : 'Foundation',
      });
    }

    // 2. 45 Subject-Wise Sectional Tests per exam (25 Questions · 30 Mins)
    for (const subj of examCfg.officialSubjects) {
      for (let setNo = 1; setNo <= 9; setNo++) {
        if (seq > 45) break;
        catalog.push({
          id: `qcat-${examCfg.id.toLowerCase()}-sec-${subj.id}-${setNo}`,
          title: `${subj.name} Sectional Mini-Test #${setNo}`,
          category: 'Subject-Wise Sectional Tests',
          examId: examCfg.id,
          subject: subj.name,
          questionCount: 25,
          durationMinutes: 30,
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
        questionCount: 10,
        durationMinutes: 12,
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
        durationMinutes: 15,
        difficulty: 'Hardcore PYQ',
      });
    }

    // 5. 12 Full-Length Prelims Mock Tests per exam matching Official Commission Blueprint
    for (let f = 1; f <= 12; f++) {
      catalog.push({
        id: `qcat-${examCfg.id.toLowerCase()}-full-${f}`,
        title: `${bp.title} #${String(f).padStart(2, '0')}`,
        category: 'Full-Length Prelims Mock Tests',
        examId: examCfg.id,
        subject: 'Full Official Syllabus',
        questionCount: bp.totalQuestions,
        durationMinutes: bp.durationMinutes,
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
