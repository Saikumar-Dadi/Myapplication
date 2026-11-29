import { ExamId, StudyNoteTopic } from '../types';
import { EXAM_CONFIGS } from './exams';
import { STUDY_NOTE_TOPICS } from './notes';

const SUBJECT_CHAPTER_SEEDS: Record<string, string[]> = {
  Polity: [
    'Historical Underpinnings & Regulating Acts (1773–1947)',
    'Making of the Constitution & Constituent Assembly Committees',
    'Salient Features & Borrowed Provisions of Constitution',
    'Preamble: Sovereignty, Socialism, Secularism & Amendability',
    'Union & its Territory (Articles 1–4) & State Reorganization',
    'Citizenship (Articles 5–11), CAA & Overseas Citizens (OCI)',
    'Fundamental Rights: Right to Equality (Articles 14–18)',
    'Fundamental Rights: Right to Freedom (Articles 19–22)',
    'Fundamental Rights: Exploitation, Religion & Cultural Rights (Articles 23–30)',
    'Constitutional Remedies & Five Writs (Article 32 & 226)',
    'Directive Principles of State Policy (Articles 36–51)',
    'Fundamental Duties (Article 51A) & Verma Committee',
    'Constitutional Amendment Procedure (Article 368) & Basic Structure',
    'Parliamentary vs Presidential System & Federal Features',
    'Centre-State Legislative & Administrative Relations (Sarkaria & Punchhi)',
    'Centre-State Financial Relations, GST Council & 16th Finance Commission',
    'Inter-State Water Disputes, Zonal Councils & Cooperative Federalism',
    'President of India: Election, Impeachment, Veto & Ordinance Powers',
    'Vice-President, Prime Minister & Union Council of Ministers',
    'Cabinet Committees, Prime Minister Office (PMO) & Governance',
    'Parliament: Composition, Presiding Officers & Disqualification (Anti-Defection)',
    'Legislative Procedure: Ordinary, Money & Financial Bills, Joint Sitting',
    'Budget Enactment, Consolidated/Contingency Funds & Parliamentary Committees',
    'Governor: Dual Role, Discretionary Powers & Recent SC Rulings',
    'Chief Minister, State Council of Ministers & State Legislature',
    'Supreme Court: Collegium, Jurisdiction, Judicial Review & PIL',
    'High Courts, Tribunals (Art 323A/323B), Lok Adalats & NALSA',
    'Panchayati Raj (73rd Amendment) & PESA Act 1996',
    'Municipalities (74th Amendment) & Urban Local Governance',
    'Scheduled & Tribal Areas (5th & 6th Schedules)',
    'Election Commission, Electoral Reforms & Model Code of Conduct',
    'CAG, UPSC, SPSC, Finance Commission & NCSC/NCST/NCBC',
    'NITI Aayog, NHRC, Lokpal, CVC & CBI Statutory Architecture',
    'Official Languages (Part XVII) & Classical Languages Framework',
    'Special Provisions for States (Article 371A–371J)',
  ],
  History: [
    'Indus Valley Civilization: Town Planning, Trade & Seals',
    'Vedic Age: Rigvedic vs Later Vedic Polity & Society',
    'Jainism & Buddhism: Councils, Doctrines & Architectural Patronage',
    'Mahajanapadas, Magadha Empire & Mauryan Administration (Ashoka Edicts)',
    'Post-Mauryan Period: Sungas, Kushanas & Sangam Literature',
    'Gupta Golden Age: Science, Temple Architecture & Literature',
    'Post-Gupta Kingdoms: Harshavardhana, Chalukyas & Pallavas',
    'Chola Administration, Local Self-Government & Maritime Expansion',
    'Delhi Sultanate: Administrative & Iqta Reforms (1206–1526)',
    'Bhakti & Sufi Movements: Nirguna, Saguna & Cultural Synthesis',
    'Vijayanagara Empire: Krishnadevaraya, Nayankara & Architecture',
    'Mughal Empire: Akbar Mansabdari, Land Revenue & Aurangzeb Policies',
    'Maratha Confederacy: Shivaji Ashtapradhan & Peshwa Expansion',
    'Advent of Europeans & Anglo-French Carnatic Wars',
    'British Expansion: Plassey, Buxar, Subsidiary Alliance & Doctrine of Lapse',
    'Economic Impact of British Rule & Drain of Wealth Theory',
    'Land Revenue Systems: Permanent, Ryotwari & Mahalwari',
    'Tribal, Peasant & Civil Uprisings Before 1857',
    'Socio-Religious Reform Movements: Brahmo Samaj to Aligarh',
    'Indian National Congress Foundation & Moderate Phase (1885–1905)',
    'Swadeshi Movement, Surat Split & Revolutionary Extremism',
    'Home Rule League, Lucknow Pact & Montagu-Chelmsford Reforms',
    'Non-Cooperation & Khilafat Movement (1919–1922)',
    'Civil Disobedience Movement, Dandi March & Gandhi-Irwin Pact',
    'Government of India Act 1935 & Provincial Ministries',
    'Quit India Movement, INA (Subhas Chandra Bose) & Cabinet Mission',
    'Indian Temple Architecture: Nagara, Dravida & Vesara Styles',
    'Indian Classical Dances, Music (Hindustani/Carnatic) & UNESCO Heritage',
    'Indian Paintings (Ajanta, Mughal, Pahari) & Literary Heritage',
  ],
  Economy: [
    'National Income Accounting: GDP, GNP, GVA & Base Year Methodology',
    'Inclusive Growth, Gini Coefficient & Multidimensional Poverty Index',
    'Money Supply Aggregates (M0–M4) & Money Multiplier Mechanics',
    'RBI Monetary Policy Committee (MPC), Repo, SDF, MSF & Liquidity Tools',
    'Inflation Dynamics: CPI, WPI, Core Inflation & Phillips Curve',
    'Banking Reforms: Basel-III Norms, PCA, NPA Resolution & IBC 2016',
    'NBFCs, Payment Banks, Small Finance Banks & NPCI / UPI Digital Infrastructure',
    'Financial Markets: Money Market (T-Bills, CPs) & Capital Markets (SEBI)',
    'Union Budget Architecture: Revenue vs Capital Account & Deficits',
    'FRBM Act, Debt-to-GDP Glide Path & Off-Budget Borrowings',
    'Direct & Indirect Taxation: Income Tax, GST Council & Compensation Cess',
    '16th Finance Commission Terms of Reference & Vertical Devolution',
    'Agriculture: MSP, e-NAM, FCI Procurement, Food Processing & Buffer Stocks',
    'Land Reforms, Irrigation Schemes, Micro-Irrigation & PM-KISAN',
    'Industrial Policy, PLI Schemes, MSME Classification & Make in India',
    'Infrastructure Models: PPP, HAM, BOT, InvITs & PM Gati Shakti',
    'Balance of Payments (Current & Capital Account), CAD & Forex Reserves',
    'Exchange Rate Regimes: NEER, REER & Currency Depreciation Dynamics',
    'WTO Agreements: Amber/Blue/Green Box Subsidies & TRIPS',
    'International Financial Institutions: IMF SDRs, World Bank, ADB & NDB',
    'Labour Codes (4 Codes), Gig Economy & Demographic Dividend',
    'Energy Transition Economics, Carbon Markets & Sovereign Green Bonds',
  ],
  Geography: [
    'Origin of Earth, Interior Structure & Plate Tectonics Theory',
    'Earthquakes, Volcanism & Tsunami Mechanics',
    'Geomorphic Processes: Weathering, Mass Wasting & Karst/Fluvial Landforms',
    'Atmospheric Composition, Insolation, Heat Budget & Temperature Inversion',
    'Pressure Belts, Planetary Winds, Jet Streams & Geostrophic Winds',
    'Indian Monsoon Mechanism: ITCZ, Tibetan Plateau, El Nino, La Nina & IOD',
    'Tropical Cyclones vs Temperate Cyclones & Cloudbursts',
    'Oceanography: Bottom Relief, Salinity, Ocean Currents & Coral Bleaching',
    'Physiographic Divisions of India: Himalayas & Northern Plains',
    'Peninsular Plateau, Western/Eastern Ghats & Coastal Plains',
    'Himalayan River Systems: Indus, Ganga & Brahmaputra Tributaries',
    'Peninsular River Systems: Godavari, Krishna, Kaveri, Mahanadi & Narmada',
    'Indian Soils: Alluvial, Black Regur, Red, Laterite & Soil Conservation',
    'Natural Vegetation Types & Mangrove Ecosystems of India',
    'Mineral & Energy Resources: Coal, Iron Ore, Critical Minerals & Rare Earths',
    'Cropping Seasons (Kharif, Rabi, Zaid) & Agro-Climatic Zones of India',
    'Transport Geography: Bharatmala, Sagarmala, Dedicated Freight Corridors',
    'Human Geography: Census Population Trends, Migration & Urbanization',
  ],
  Environment: [
    'Ecosystem Structure, Food Webs, Trophic Levels & Ecological Pyramids',
    'Biogeochemical Cycles: Carbon, Nitrogen, Phosphorus & Sulphur',
    'Terrestrial & Aquatic Biomes: Estuaries, Wetlands & Mangroves',
    'Biodiversity Measurement, Endemism & Global Biodiversity Hotspots in India',
    'IUCN Red List Categories & Critically Endangered Indian Fauna',
    'Protected Area Network: National Parks, Wildlife Sanctuaries & Biosphere Reserves',
    'Project Tiger, Project Elephant, Project Lion & Cheetah Reintroduction',
    'Wildlife Protection Act 1972 (2022 Amendment) & Schedules',
    'Environment Protection Act 1986, EIA Notification & Coastal Regulation Zone',
    'Forest Conservation Amendment Act 2023 & Compensatory Afforestation (CAMPA)',
    'Biological Diversity Act 2002 & Access and Benefit Sharing (ABS)',
    'Air, Water, Soil, E-Waste, Plastic Waste & Noise Pollution Regulations',
    'Climate Change Science: GHGs, Global Warming Potential & Radiative Forcing',
    'UNFCCC COP Summits (Paris, Glasgow, Baku, Belem) & India Panchamrit',
    'Carbon Border Adjustment Mechanism (CBAM), Loss & Damage Fund & NDCs',
    'Ramsar Convention on Wetlands & 85+ Indian Ramsar Sites',
    'International Treaties: CBD Kunming-Montreal, CITES, CMS, Stockholm & Basel',
    'India Green Hydrogen Mission, Solar Alliance (ISA) & CDRI',
  ],
  ScienceTech: [
    'ISRO Launch Vehicles: PSLV, GSLV Mk-III (LVM3), SSLV & NGLV',
    'Space Missions: Chandrayaan-3/4, Aditya-L1, Gaganyaan & Bharatiya Antariksh Station',
    'Satellite Navigation (NavIC), Earth Observation & Private Space (IN-SPACe)',
    'Defence Tech: Integrated Guided Missiles, BrahMos, S-400 & Indigenous Submarines',
    'Biotechnology: DNA/RNA, CRISPR-Cas9 Gene Editing & Genome India Project',
    'CAR-T Cell Therapy, Stem Cells, mRNA Vaccines & Antimicrobial Resistance',
    'Nuclear Technology: Three-Stage Nuclear Programme, Small Modular Reactors & ITER',
    'Artificial Intelligence, IndiaAI Mission, Deepfakes & AI Governance',
    'National Quantum Mission: Qubits, Quantum Key Distribution & Computing',
    'Semiconductor Mission, 5G/6G Telecom & Web3 / Blockchain Architecture',
    'Nanotechnology Applications in Medicine, Agriculture & Energy',
    'Human Physiology, Vitamins, Deficiency Disorders & Communicable Diseases',
    'Basics of Physics: Optics, Electromagnetism, Sound, Heat & SI Units',
    'Basics of Chemistry: Periodic Table, Acids-Bases, Alloys, Polymers & Metallurgy',
    'Intellectual Property Rights: Patents Act, Compulsory Licensing & GI Tags',
  ],
  StateSpecial: [
    'Satavahana Dynasty: Polity, Prakrit Literature & Amaravati Stupa Art',
    'Ikshvakus, Vishnukundinas & Eastern Chalukyas of Vengi',
    'Kakatiya Empire: Ganapati Deva, Rudrama Devi & Irrigation Tanks',
    'Vijayanagara & Qutb Shahi Cultural Heritage in Andhra & Telangana',
    'Asaf Jahi Dynasty, Salar Jung Reforms & Mulki Rules (1919–1952)',
    '1948 Operation Polo, Hyderabad State Merger & Visalandhra Movement',
    'Gentlemen Agreement 1956, Six-Point Formula & Presidential Order',
    '1969 Jai Telangana Agitation & 1972 Jai Andhra Movement',
    'AP Reorganization Act 2014: Schedules 9 & 10, River Boards & Special Status',
    'Sri Bagh Pact, Rampa Rebellion (Alluri Sitarama Raju) & Coastal Renaissance',
    'Andhra & Telangana Socio-Economic Survey, GSDP Growth & Sectoral Shares',
    'Polavaram, Kaleshwaram, Mission Bhagiratha & State Irrigation Projects',
    'State Welfare Architecture: Navaratnalu, Rythu Bharosa & Mahalakshmi Schemes',
    'Industrial Corridors: VCIC, CBIC, TS-iPASS & Pharma/IT Clusters',
    'State Geography: 26 AP Districts & 33 Telangana Districts, Minerals & Sanctuaries',
  ],
  QuantReasoningEnglish: [
    'Number System, Divisibility Rules, Remainder Theorem & Unit Digit',
    'Percentage, Profit, Loss, Discount & Dishonest Dealer Shortcuts',
    'Ratio, Proportion, Partnership, Mixtures & Alligation Rules',
    'Simple Interest, Compound Interest & Installment Formulas',
    'Time & Work, Pipes & Cisterns, Efficiency & Chain Rule',
    'Time, Speed, Distance, Trains, Boats & Streams',
    'Algebraic Identities, Surds, Indices & Quadratic Equations',
    'Geometry: Triangles, Congruence, Similarity, Circles & Tangents',
    'Trigonometry: Ratios, Heights & Distances & Maxima-Minima',
    'Mensuration 2D & 3D: Prisms, Pyramids, Frustum, Spheres & Cylinders',
    'Data Interpretation: Bar Graphs, Pie Charts, Missing Tables & Caselets',
    'Syllogism ("Only a few"), Venn Diagrams & Statement-Conclusions',
    'Linear, Circular, Floor, Box & Parallel Row Seating Puzzles',
    'Coding-Decoding, Number Series, Analogy & Machine Input-Output',
    'Blood Relations, Direction Sense, Clocks, Calendars & Coded Inequalities',
    'English Grammar: Subject-Verb Agreement, Tenses & Conditional Clauses',
    'Prepositions, Conjunctions, Active-Passive Voice & Direct-Indirect Narration',
    'Reading Comprehension, Cloze Test, Para Jumbles & Error Spotting Mastery',
    'High-Frequency Idioms, Phrases, One-Word Substitutions & Phrasal Verbs',
  ],
  BankingAwareness: [
    'RBI Origin, Structure, Monetary Policy & Inflation Targeting Framework',
    'Basel-III Capital Adequacy (CAR), Tier-1/Tier-2 Capital & Leverage Ratio',
    'NPA Classification, SARFAESI Act 2002, DRT, Lok Adalat & IBC 2016',
    'Negotiable Instruments Act 1881: Cheques, Bills of Exchange & Crossing',
    'Priority Sector Lending (PSL) Targets, Financial Inclusion & Jan Dhan',
    'Digital Banking: UPI, AePS, CBDC (e-Rupee), BBPS & Payment Aggregators',
    'Money Market Instruments: Call Money, T-Bills, Certificate of Deposit & CP',
    'Capital Markets: SEBI Functions, IPO/ASBA, Mutual Funds, ETFs & Derivatives',
    'Insurance & Pension Regulators: IRDAI, PFRDA, NPS & Atal Pension Yojana',
    'DICGC Deposit Insurance, Banking Ombudsman Scheme & KYC/AML/FATF Norms',
  ],
};

function getSeedPoolForSubject(subjectName: string, examId: ExamId): string[] {
  const s = subjectName.toLowerCase();
  if (s.includes('banking') || s.includes('financial awareness')) {
    return [
      ...SUBJECT_CHAPTER_SEEDS.BankingAwareness,
      ...SUBJECT_CHAPTER_SEEDS.Economy,
    ];
  }
  if (
    s.includes('quantitative') ||
    s.includes('mathematics') ||
    s.includes('reasoning') ||
    s.includes('mental ability') ||
    s.includes('english')
  ) {
    return SUBJECT_CHAPTER_SEEDS.QuantReasoningEnglish;
  }
  if (
    s.includes('andhra') ||
    s.includes('telangana') ||
    s.includes('bifurcation')
  ) {
    return [
      ...SUBJECT_CHAPTER_SEEDS.StateSpecial,
      ...SUBJECT_CHAPTER_SEEDS.History.slice(0, 12),
      ...SUBJECT_CHAPTER_SEEDS.Polity.slice(0, 12),
    ];
  }
  if (s.includes('polity') || s.includes('constitution') || s.includes('governance')) {
    return SUBJECT_CHAPTER_SEEDS.Polity;
  }
  if (s.includes('history') || s.includes('culture') || s.includes('heritage')) {
    return SUBJECT_CHAPTER_SEEDS.History;
  }
  if (s.includes('economy') || s.includes('budget')) {
    return SUBJECT_CHAPTER_SEEDS.Economy;
  }
  if (s.includes('environment') && s.includes('geography')) {
    return [
      ...SUBJECT_CHAPTER_SEEDS.Environment,
      ...SUBJECT_CHAPTER_SEEDS.Geography,
    ];
  }
  if (s.includes('geography') || s.includes('society')) {
    return SUBJECT_CHAPTER_SEEDS.Geography;
  }
  if (s.includes('environment') || s.includes('ecology')) {
    return SUBJECT_CHAPTER_SEEDS.Environment;
  }
  if (s.includes('science') || s.includes('tech')) {
    return SUBJECT_CHAPTER_SEEDS.ScienceTech;
  }
  if (s.includes('current') || s.includes('general awareness')) {
    return [
      ...SUBJECT_CHAPTER_SEEDS.Polity.slice(0, 10),
      ...SUBJECT_CHAPTER_SEEDS.Economy.slice(0, 10),
      ...SUBJECT_CHAPTER_SEEDS.ScienceTech.slice(0, 10),
      ...SUBJECT_CHAPTER_SEEDS.Environment.slice(0, 8),
    ];
  }
  return examId === 'UPSC'
    ? SUBJECT_CHAPTER_SEEDS.Polity
    : SUBJECT_CHAPTER_SEEDS.QuantReasoningEnglish;
}

const MODULE_TRACKS = [
  'Core Concept & Constitutional/Theoretical Foundation',
  'Exam-Level Application, Comparison & Case Studies',
  '2025–2026 Current Updates, Traps & PYQ Revision',
];

let cachedAllTopics: StudyNoteTopic[] | null = null;

/**
 * Produces 1,200+ exam-scoped learning modules across all 7 exams
 * (`UPSC`, `APPSC_G1`, `APPSC_G2`, `TGPSC`, `SSC_CGL`, `RRB_NTPC`, `IBPS_PO`)
 * while prioritizing the hand-curated deep modules from `STUDY_NOTE_TOPICS`.
 */
export function getAllLearningCatalogTopics(): StudyNoteTopic[] {
  if (cachedAllTopics) return cachedAllTopics;

  const catalog: StudyNoteTopic[] = [...STUDY_NOTE_TOPICS];
  const existingKeys = new Set<string>();
  for (const t of catalog) {
    for (const ex of t.exams) {
      existingKeys.add(`${ex}::${t.title.toLowerCase()}`);
    }
  }

  const examList = Object.values(EXAM_CONFIGS);

  for (const examCfg of examList) {
    let chapterSeq = 1;
    for (const subj of examCfg.officialSubjects) {
      const seeds = getSeedPoolForSubject(subj.name, examCfg.id);
      for (const baseTitle of seeds) {
        for (let mIdx = 0; mIdx < MODULE_TRACKS.length; mIdx++) {
          const track = MODULE_TRACKS[mIdx];
          const fullTitle =
            mIdx === 0
              ? baseTitle
              : `${baseTitle} — ${mIdx === 1 ? 'Deep Application' : '2026 Updates & PYQs'}`;
          const dedupeKey = `${examCfg.id}::${fullTitle.toLowerCase()}`;
          if (existingKeys.has(dedupeKey)) continue;
          existingKeys.add(dedupeKey);

          const chNum = String(chapterSeq++).padStart(3, '0');
          catalog.push({
            id: `cat-${examCfg.id.toLowerCase()}-${subj.id}-${chNum}`,
            subject: subj.name,
            chapterCode: `Mod ${chNum}`,
            referenceBook: subj.books,
            title: fullTitle,
            subtitle: `${examCfg.label} · ${subj.name} · ${track}`,
            exams: [examCfg.id],
            examMappings: {
              [examCfg.id]: subj.name,
            },
            readMinutes: 10 + (mIdx * 2),
            highYieldTag: subj.priorityBadge,
            en: {
              summary: `${fullTitle} — Complete ${examCfg.label} textbook notes mapped strictly to ${subj.name} (${subj.books}).`,
              bulletPoints: [
                `${track}: Detailed conceptual and statutory coverage of ${baseTitle} tailored for ${examCfg.label}.`,
                `Standard textbook synthesis referencing ${subj.books}, Prelims traps, and 2025–2026 current developments.`,
              ],
              memoryTricks: [],
            },
            te_en: {
              summary: `${fullTitle} — ${examCfg.label} పరీక్షకు సంబంధించిన పూర్తి స్థాయి పాఠ్యపుస్తక నోట్స్ (${subj.name}).`,
              bulletPoints: [
                `${baseTitle} ప్రధాన భావనలు, పరీక్షా నిబంధనలు మరియు 2025–2026 అప్‌డేట్లు.`,
              ],
              memoryTricks: [],
            },
            hi: {
              summary: `${fullTitle} — ${examCfg.label} (${subj.name}) के लिए संपूर्ण मानक पाठ्यपुस्तक नोट्स।`,
              bulletPoints: [
                `${baseTitle} की मुख्य अवधारणाएँ, प्रारंभिक परीक्षा तथ्य तथा 2025–2026 समसामयिक अपडेट।`,
              ],
              memoryTricks: [],
            },
          });
        }
      }
    }
  }

  cachedAllTopics = catalog;
  return catalog;
}

export function getCatalogTopicsForExam(
  examId: ExamId,
  customTopics: StudyNoteTopic[] = []
): StudyNoteTopic[] {
  const all = getAllLearningCatalogTopics();
  return [
    ...customTopics.filter((t) => t.exams.includes(examId)),
    ...all.filter((t) => t.exams.includes(examId)),
  ];
}
