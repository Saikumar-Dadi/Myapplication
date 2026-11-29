import { ExamId, VideoLectureItem } from '../types';
import { EXAM_CONFIGS } from './exams';

const LECTURE_FORMATS = [
  'Complete Conceptual Class',
  'Standard Book Line-by-Line Revision',
  'Previous Year Questions (PYQ) Breakdown',
  '2026 Current Linkage & Examiner Traps',
  'Rapid One-Shot Marathon',
];

const SUBJECT_TOPIC_POOLS: Array<{ match: string; topics: string[] }> = [
  {
    match: 'polity',
    topics: [
      'Preamble & Constituent Assembly',
      'Fundamental Rights (Articles 12–35)',
      'Directive Principles & Fundamental Duties',
      'Parliamentary Procedure & Money Bills',
      'President, Governor & Ordinance Powers',
      'Supreme Court Collegium & Judicial Review',
      'Centre-State Relations & GST Council',
      'Emergency Provisions (352, 356, 360)',
      'Panchayati Raj (73rd) & Urban Local Bodies',
      'Election Commission, CAG & Constitutional Bodies',
      'Anti-Defection Law (10th Schedule)',
      'Schedules 1 to 12 Complete Recall',
    ],
  },
  {
    match: 'economy',
    topics: [
      'GDP, GNP, GVA & National Income',
      'RBI Monetary Policy & Liquidity Tools',
      'Inflation Targeting (CPI vs WPI)',
      'Union Budget 2026–27 & Fiscal Consolidation',
      'Basel-III, NPA & IBC 2016 Architecture',
      'Balance of Payments, CAD & Exchange Rates',
      '16th Finance Commission & GST Structure',
      'Agriculture MSP, FCI & Food Security',
      'Infrastructure PPP, InvITs & PM Gati Shakti',
      'WTO Subsidies, IMF SDRs & Global Trade',
    ],
  },
  {
    match: 'history',
    topics: [
      'Indus Valley Civilization & Vedic Polity',
      'Buddhism, Jainism & Ashokan Edicts',
      'Gupta Golden Age & Chola Administration',
      'Delhi Sultanate & Bhakti-Sufi Synthesis',
      'Mughal Mansabdari & Vijayanagara Empire',
      '1857 Revolt & Socio-Religious Reforms',
      'Moderates, Swadeshi & Partition of Bengal',
      'Gandhian Mass Movements (NCM, CDM, Quit India)',
      'Constitutional Acts (1909, 1919, 1935)',
      'Indian Temple Architecture & Classical Art',
    ],
  },
  {
    match: 'geography',
    topics: [
      'Plate Tectonics, Earthquakes & Volcanism',
      'Indian Monsoon (ITCZ, El Nino, IOD)',
      'Himalayan & Peninsular River Systems',
      'Indian Soils, Forests & Cropping Seasons',
      'Mineral Belts & Critical Minerals Atlas',
      'Tropical Cyclones & Oceanography',
    ],
  },
  {
    match: 'environment',
    topics: [
      'Ecosystems, Food Webs & Biogeochemical Cycles',
      'Wildlife Protection Act 1972 & Tiger Reserves',
      '85+ Indian Ramsar Wetlands Mapping',
      'UNFCCC COP Summits & India Panchamrit',
      'EIA, Biodiversity Act & Carbon Markets',
    ],
  },
  {
    match: 'science',
    topics: [
      'ISRO Rockets (PSLV, LVM3) & Space Missions',
      'CRISPR Gene Editing, CAR-T & mRNA Tech',
      'IndiaAI Mission & National Quantum Mission',
      'Defence Missiles (BrahMos, Agni) & Nuclear',
      'NCERT Physics, Chemistry & Human Biology',
    ],
  },
  {
    match: 'andhra',
    topics: [
      'Satavahanas, Ikshvakus & Kakatiya Rule',
      'AP Reorganization Act 2014 (Sections 1–108)',
      'AP Socio-Economic Survey & GSDP Sectors',
      'Alluri Sitarama Raju & Andhra Renaissance',
      'Polavaram, Irrigation & 26 Districts Geography',
    ],
  },
  {
    match: 'telangana',
    topics: [
      'Mulki Rules, 1956 Gentlemen Agreement & 1969',
      'Srikrishna Committee & Formation Act 2014',
      'Telangana Socio-Economic Outlook & TS-iPASS',
      'Kaleshwaram, Singareni & 33 Districts',
      'Telangana Literature, Festivals & Arts',
    ],
  },
  {
    match: 'quant',
    topics: [
      'Number System, HCF-LCM & Remainder Theorem',
      'Percentage, Profit-Loss & Ratio Shortcuts',
      'CI/SI, Time-Work & Speed-Distance-Trains',
      'Algebra, Surds & Quadratic Equations',
      'Geometry Circle Theorems & Trigonometry',
      'Mensuration 2D/3D & Data Interpretation',
    ],
  },
  {
    match: 'math',
    topics: [
      'Number System, Percentage & Ratio Mastery',
      'Time & Work, Trains, Boats & Speed Math',
      'SI/CI, Trigonometry & Elementary Mensuration',
      'Data Interpretation & Simplification Drills',
    ],
  },
  {
    match: 'reasoning',
    topics: [
      'Only-a-Few Syllogisms & Venn Diagrams',
      'Floor, Box & Circular Seating Puzzles',
      'Coding-Decoding, Series & Blood Relations',
      'Machine Input-Output & Coded Inequalities',
      'Dice, Cubes, Clocks & Analytical Data',
    ],
  },
  {
    match: 'english',
    topics: [
      '100 Golden Error-Spotting Grammar Rules',
      'Active-Passive Voice & Direct-Indirect',
      'Reading Comprehension & Cloze Elimination',
      'Para Jumbles, Idioms & One-Word Mastery',
    ],
  },
  {
    match: 'banking',
    topics: [
      'RBI Monetary Policy, CRR, SLR & SDF',
      'Basel-III Norms, NPA & SARFAESI Act',
      'SEBI Capital Markets, T-Bills & Commercial Paper',
      'NPCI, UPI, CBDC & Priority Sector Lending',
    ],
  },
  {
    match: 'current',
    topics: [
      'Daily The Hindu & Indian Express Analysis',
      'PIB Releases & Cabinet Approvals Digest',
      'International Summits (QUAD, BRICS, G20)',
      'Major Supreme Court Rulings & Bills 2026',
    ],
  },
];

const CHANNELS_BY_EXAM: Record<ExamId, string[]> = {
  UPSC: ['Sansad TV', 'Drishti IAS', 'StudyIQ IAS', 'Mrunal Economy', 'Amit Sengupta'],
  APPSC_G1: ['Sankalp APPSC', 'Telugu Akademi Live', 'PIB India', 'Sakshi Bhavita Lectures'],
  APPSC_G2: ['Sankalp APPSC', 'APPSC Academy', 'Telugu Akademi Live', 'Current Affairs Telugu'],
  TGPSC: ['Sankalp TGPSC', 'Telangana Study Circle', 'T-SAT Nipuna', 'Eenadu Pratibha'],
  SSC_CGL: ['RBE Revolution', 'Gagan Pratap Maths', 'Neetu Mam English', 'Piyush Reasoning'],
  RRB_NTPC: ['WifiStudy Railway', 'Khan GS Research', 'Sahil Khandelwal Maths', 'SSC Adda'],
  IBPS_PO: ['Bankers Way', 'Nimisha Bansal English', 'Ankush Lamba Puzzles', 'Kapil Kathpal CA'],
};

interface VerifiedVideoSeed {
  youtubeUrl: string;
  title: string;
  channelName: string;
  topicTag: string;
  durationLabel: string;
  languageTag: VideoLectureItem['languageTag'];
  examSubjects: Array<{ examId: ExamId; subject: string }>;
}

const VERIFIED_YOUTUBE_SEEDS: VerifiedVideoSeed[] = [
  {
    youtubeUrl: 'https://www.youtube.com/watch?v=UL8IlJ6vCtE',
    title: 'Indian Polity Current Affairs Series | Lecture 01 | Tathastu ICS',
    channelName: 'Tathastu ICS',
    topicTag: 'Indian Polity Current Affairs',
    durationLabel: '52m',
    languageTag: 'EN',
    examSubjects: [
      { examId: 'UPSC', subject: 'Indian Polity & Constitution' },
      { examId: 'APPSC_G1', subject: 'Indian & AP Polity, Governance & Bifurcation' },
      { examId: 'APPSC_G2', subject: 'Indian Constitution & AP Bifurcation Act' },
      { examId: 'TGPSC', subject: 'Indian Polity, Governance & Society' },
    ],
  },
  {
    youtubeUrl: 'https://www.youtube.com/watch?v=KqXWrUp4Avg',
    title: 'Magna Carta | Polity Crash Course | Atish Mathur',
    channelName: 'Atish Mathur',
    topicTag: 'Magna Carta & Constitutional Polity',
    durationLabel: '48m',
    languageTag: 'EN',
    examSubjects: [
      { examId: 'UPSC', subject: 'Indian Polity & Constitution' },
      { examId: 'APPSC_G1', subject: 'Indian & AP Polity, Governance & Bifurcation' },
      { examId: 'APPSC_G2', subject: 'Indian Constitution & AP Bifurcation Act' },
      { examId: 'TGPSC', subject: 'Indian Polity, Governance & Society' },
    ],
  },
  {
    youtubeUrl: 'https://www.youtube.com/watch?v=0pQBaOOUcyQ',
    title: 'UPSC Economy Marathon Part-1 - RBI, Sharemarket, Taxation, BoP | Dr. Mrunal Patel',
    channelName: 'Dr. Mrunal Patel',
    topicTag: 'RBI, Sharemarket, Taxation & BoP',
    durationLabel: '1h 45m',
    languageTag: 'Bilingual',
    examSubjects: [
      { examId: 'UPSC', subject: 'Indian Economy' },
      { examId: 'APPSC_G1', subject: 'Indian & Andhra Pradesh Economy' },
      { examId: 'APPSC_G2', subject: 'Indian & Andhra Pradesh Economy' },
      { examId: 'IBPS_PO', subject: 'Banking & Financial Awareness' },
    ],
  },
  {
    youtubeUrl: 'https://www.youtube.com/watch?v=43KRUT5TG3o',
    title: 'Economy Basics for UPSC Ep.01: Money, UPI & CBDC | Dr. Mrunal Patel',
    channelName: 'Dr. Mrunal Patel',
    topicTag: 'Money, UPI & CBDC',
    durationLabel: '42m',
    languageTag: 'Bilingual',
    examSubjects: [
      { examId: 'UPSC', subject: 'Indian Economy' },
      { examId: 'APPSC_G1', subject: 'Indian & Andhra Pradesh Economy' },
      { examId: 'APPSC_G2', subject: 'Indian & Andhra Pradesh Economy' },
      { examId: 'IBPS_PO', subject: 'Banking & Financial Awareness' },
    ],
  },
  {
    youtubeUrl: 'https://www.youtube.com/watch?v=6iOiZR7znaw',
    title: 'Complete Indian Geography: Climate & Indian Monsoon | PW OnlyIAS',
    channelName: 'PW OnlyIAS',
    topicTag: 'Indian Climate & Monsoon',
    durationLabel: '1h 18m',
    languageTag: 'Bilingual',
    examSubjects: [
      { examId: 'UPSC', subject: 'Environment, Ecology & Geography' },
      { examId: 'APPSC_G1', subject: 'Geography (India & Andhra Pradesh)' },
      { examId: 'APPSC_G2', subject: 'Geography & Indian Society' },
    ],
  },
  {
    youtubeUrl: 'https://www.youtube.com/watch?v=ONZ8KCECZmY',
    title: 'Indian Ocean Dipole (IOD) & Indian Monsoon | Amit Sengupta',
    channelName: 'Amit Sengupta',
    topicTag: 'Indian Ocean Dipole (IOD) & Monsoon',
    durationLabel: '16m',
    languageTag: 'EN',
    examSubjects: [
      { examId: 'UPSC', subject: 'Environment, Ecology & Geography' },
      { examId: 'APPSC_G1', subject: 'Geography (India & Andhra Pradesh)' },
      { examId: 'APPSC_G2', subject: 'Geography & Indian Society' },
    ],
  },
];

let cachedVideosCatalog: VideoLectureItem[] | null = null;

/**
 * Generates a curated Video Lectures catalog organized strictly by Exam -> Subject -> Topic:
 * - Pinned featured cards use verified real YouTube URLs with extracted `youtubeId`
 * - Syllabus topics without pinned IDs use clean YouTube search links + AI Lecture Notes (zero unverified embeds)
 */
export function getAllVideoLecturesCatalog(): VideoLectureItem[] {
  if (cachedVideosCatalog) return cachedVideosCatalog;

  const list: VideoLectureItem[] = [];

  for (const seed of VERIFIED_YOUTUBE_SEEDS) {
    const ytId = extractYouTubeVideoId(seed.youtubeUrl);
    if (!ytId) continue;
    for (const mapping of seed.examSubjects) {
      list.push({
        id: `vid-verified-${mapping.examId.toLowerCase()}-${ytId}`,
        title: seed.title,
        channelName: seed.channelName,
        examId: mapping.examId,
        subject: mapping.subject,
        topicTag: seed.topicTag,
        durationLabel: seed.durationLabel,
        youtubeUrl: seed.youtubeUrl,
        youtubeId: ytId,
        languageTag: seed.languageTag,
      });
    }
  }

  const exams = Object.values(EXAM_CONFIGS);

  let seq = 1;
  for (const examCfg of exams) {
    const channels = CHANNELS_BY_EXAM[examCfg.id];
    const langTag: VideoLectureItem['languageTag'] =
      examCfg.id === 'APPSC_G1' || examCfg.id === 'APPSC_G2' || examCfg.id === 'TGPSC'
        ? 'TE'
        : examCfg.id === 'SSC_CGL' || examCfg.id === 'RRB_NTPC'
        ? 'HI'
        : 'Bilingual';

    for (const subj of examCfg.officialSubjects) {
      const sLower = subj.name.toLowerCase();
      const matchedPools = SUBJECT_TOPIC_POOLS.filter((p) =>
        sLower.includes(p.match)
      ).flatMap((p) => p.topics);

      const topics =
        matchedPools.length > 0
          ? matchedPools
          : SUBJECT_TOPIC_POOLS[0].topics.slice(0, 8);

      // Ensure rich ~60+ lectures per subject across formats & parts (~295 per exam => 2,065+ total)
      for (let tIdx = 0; tIdx < topics.length; tIdx++) {
        const topic = topics[tIdx];
        for (let fIdx = 0; fIdx < LECTURE_FORMATS.length; fIdx++) {
          const format = LECTURE_FORMATS[fIdx];
          const ch = channels[(seq + tIdx + fIdx) % channels.length];
          const duration = `${28 + ((seq * 7) % 38)}m`;
          const searchQ = encodeURIComponent(
            `${examCfg.label} ${topic} ${ch} lecture`
          );

          list.push({
            id: `vid-${examCfg.id.toLowerCase()}-${seq++}`,
            title: `${topic} — ${format}`,
            channelName: ch,
            examId: examCfg.id,
            subject: subj.name,
            topicTag: topic,
            durationLabel: duration,
            youtubeUrl: `https://www.youtube.com/results?search_query=${searchQ}`,
            playlistQuery: `${examCfg.label} ${topic} ${ch}`,
            languageTag: fIdx % 3 === 0 ? 'EN' : langTag,
          });
        }
      }
    }
  }

  cachedVideosCatalog = list;
  return list;
}

export function extractYouTubeVideoId(url: string): string | undefined {
  const clean = url.trim();
  const shortMatch = clean.match(/youtu\.be\/([a-zA-Z0-9_-]{11})/);
  if (shortMatch) return shortMatch[1];
  const watchMatch = clean.match(/[?&]v=([a-zA-Z0-9_-]{11})/);
  if (watchMatch) return watchMatch[1];
  const embedMatch = clean.match(/youtube\.com\/(?:embed|shorts|live)\/([a-zA-Z0-9_-]{11})/);
  if (embedMatch) return embedMatch[1];
  return undefined;
}
