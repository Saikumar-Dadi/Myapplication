import {
  DeepStudyNote,
  DeepStudyNoteSections,
  ExamId,
  StudyNoteTopic,
} from '../types';

export const STUDY_NOTE_TOPICS: StudyNoteTopic[] = [
  // ===========================================================================
  // POLITY & GOVERNANCE
  // ===========================================================================
  {
    id: 'polity-schedules',
    subject: 'Indian Polity & Constitution',
    chapterCode: 'Polity Ch. 01',
    referenceBook: 'M. Laxmikanth Ch. 3 & 7 · NCERT Indian Constitution',
    title: '12 Schedules, Preamble & Fundamental Rights',
    subtitle: 'Articles 12–35, Writs under Art. 32 & 12 Constitutional Schedules',
    exams: ['UPSC', 'APPSC_G1', 'APPSC_G2', 'TGPSC', 'SSC_CGL', 'RRB_NTPC'],
    examMappings: {
      UPSC: 'Indian Polity & Constitution',
      APPSC_G1: 'Indian & AP Polity, Governance & Bifurcation',
      APPSC_G2: 'Indian Constitution & AP Bifurcation Act',
      TGPSC: 'Indian Polity, Governance & Society',
      SSC_CGL: 'General Awareness (Static GK & Current)',
      RRB_NTPC: 'General Awareness & Current Affairs',
    },
    readMinutes: 6,
    highYieldTag: 'High Yield',
    en: {
      summary:
        'Schedules categorize administrative and legislative details of the Indian Constitution, while Part III (Articles 12–35) guarantees six enforceable Fundamental Rights.',
      bulletPoints: [
        'Originally 8 Schedules existed in 1950; 4 were added via Amendments (1st, 52nd, 73rd, and 74th) to reach 12 Schedules.',
        'Article 32 (Right to Constitutional Remedies) was called the "Heart and Soul of the Constitution" by Dr. B.R. Ambedkar.',
        'Five Writs: Habeas Corpus (produce body), Mandamus (we command), Prohibition (forbid lower court), Certiorari (quash order), Quo Warranto (by what authority).',
        '7th Schedule divides legislative powers into three lists: Union List (100 items), State List (61 items), and Concurrent List (52 items).',
        'Right to Property was removed from Fundamental Rights by the 44th Amendment (1978) and placed under Article 300A as a legal right.',
      ],
      memoryTricks: [
        {
          title: '12 Schedules in Exact Order',
          trick: 'TEARS OF OLD PM',
          breakdown:
            'T (Territories) · E (Emoluments) · A (Affirmations) · R (Rajya Sabha seats) · S (Scheduled Areas) · O (Other Tribal Areas: AMTM) · F (Federal Lists) · O (Official Languages) · L (Land Reforms) · D (Defection) · P (Panchayats) · M (Municipalities).',
        },
        {
          title: '4 States in 6th Schedule',
          trick: 'AMTM (ATM with Money)',
          breakdown:
            'Assam, Meghalaya, Tripura, and Mizoram — Manipur is NOT included in the 6th Schedule.',
        },
      ],
    },
    te_en: {
      summary:
        'Constitution లోని administrative details ని Schedules రూపంలో, మరియు Citizens హక్కులను Part III (Articles 12–35) Fundamental Rights గా ఇచ్చారు.',
      bulletPoints: [
        '1950 లో కేవలం 8 Schedules మాత్రమే ఉండేవి; 1st, 52nd, 73rd, 74th Amendments ద్వారా మరో 4 add అయి మొత్తం 12 Schedules అయ్యాయి.',
        'Article 32 (Right to Constitutional Remedies) ని Dr. B.R. Ambedkar గారు "Heart and Soul of the Constitution" అని చెప్పారు.',
        '5 Writs: Habeas Corpus, Mandamus, Prohibition, Certiorari, Quo Warranto.',
        '7th Schedule లో 3 Lists ఉంటాయి: Union List (100), State List (61), Concurrent List (52).',
        'Right to Property ని 44th Amendment (1978) ద్వారా Article 300A లో Legal Right గా పెట్టారు.',
      ],
      memoryTricks: [
        {
          title: '12 Schedules సులభంగా గుర్తుంచుకునే కోడ్',
          trick: 'TEARS OF OLD PM',
          breakdown:
            'T-Territories, E-Emoluments, A-Affirmations, R-Rajya Sabha, S-Scheduled Areas, O-Other Tribal (AMTM), F-Federal Lists, O-Official Languages, L-Land Reforms, D-Defection, P-Panchayats, M-Municipalities.',
        },
      ],
    },
  },
  {
    id: 'polity-emergency',
    subject: 'Indian Polity & Constitution',
    chapterCode: 'Polity Ch. 02',
    referenceBook: 'M. Laxmikanth Ch. 10 & 16 · NCERT Polity',
    title: 'Emergency Provisions & Constitutional Amendments',
    subtitle: 'Articles 352, 356, 360 and landmark Constitutional Amendments',
    exams: ['UPSC', 'APPSC_G2', 'TGPSC'],
    examMappings: {
      UPSC: 'Indian Polity & Constitution',
      APPSC_G2: 'Indian Constitution & AP Bifurcation Act',
      TGPSC: 'Indian Polity, Governance & Society',
    },
    readMinutes: 5,
    highYieldTag: 'Frequently Asked',
    en: {
      summary:
        'Part XVIII (Articles 352–360) empowers the Union Executive to safeguard sovereignty, unity, and financial stability during extraordinary situations.',
      bulletPoints: [
        'Article 352 (National Emergency): Proclaimed on grounds of War, External Aggression, or Armed Rebellion (word replaced "Internal Disturbance" via 44th Amendment).',
        'Parliament must approve National Emergency within 1 month by Special Majority; President’s Rule (Art. 356) requires Simple Majority within 2 months.',
        'Article 360 (Financial Emergency): Never proclaimed in India so far; requires Simple Majority approval within 2 months.',
        '42nd Amendment (1976) is called the "Mini-Constitution" — added Socialist, Secular, Integrity to Preamble and Part IVA (Fundamental Duties).',
        '101st Amendment introduced GST; 106th Amendment (Nari Shakti Vandan Adhiniyam) reserved 33% seats for women in Lok Sabha and State Assemblies.',
      ],
      memoryTricks: [
        {
          title: 'Three Emergency Articles (+4 Rule)',
          trick: '352 (+4) = 356 (+4) = 360',
          breakdown:
            '352 National Emergency -> add 4 -> 356 State Emergency (President’s Rule) -> add 4 -> 360 Financial Emergency.',
        },
      ],
    },
    te_en: {
      summary:
        'Part XVIII (Articles 352–360) దేశ భద్రత, రాజ్యాంగ పరిపాలన మరియు ఆర్థిక స్థిరత్వం కోసం Emergency powers ఇస్తుంది.',
      bulletPoints: [
        'Article 352 (National Emergency): War, External Aggression లేదా Armed Rebellion కారణాలతో విధిస్తారు.',
        'National Emergency ని Parliament 1 month లోపు Special Majority తో ఆమోదించాలి; President’s Rule (Art. 356) కి 2 months లోపు Simple Majority సరిపోతుంది.',
        'Article 360 (Financial Emergency): ఇప్పటివరకు మన దేశంలో ఒక్కసారి కూడా విధించలేదు.',
        '42nd Amendment (1976) ని "Mini-Constitution" అంటారు; 106th Amendment = మహిళలకు 33% reservation.',
      ],
      memoryTricks: [
        {
          title: 'Emergency Articles గుర్తుంచుకునే +4 ట్రిక్',
          trick: '352 (+4) = 356 (+4) = 360',
          breakdown:
            '352 (జాతీయ) + 4 = 356 (రాష్ట్రపతి పాలన) + 4 = 360 (ఆర్థిక అత్యవసర పరిస్థితి).',
        },
      ],
    },
  },
  {
    id: 'polity-parliament',
    subject: 'Indian Polity & Constitution',
    chapterCode: 'Polity Ch. 03',
    referenceBook: 'M. Laxmikanth Ch. 22 · NCERT Legislature',
    title: 'Parliament, Money Bills & Committees',
    subtitle: 'Articles 79–122, Speaker powers, Joint Sitting & Financial Bills',
    exams: ['UPSC', 'APPSC_G1', 'APPSC_G2', 'TGPSC'],
    examMappings: {
      UPSC: 'Indian Polity & Constitution',
      APPSC_G1: 'Indian & AP Polity, Governance & Bifurcation',
      APPSC_G2: 'Indian Constitution & AP Bifurcation Act',
      TGPSC: 'Indian Polity, Governance & Society',
    },
    readMinutes: 6,
    highYieldTag: 'Core Prelims',
    en: {
      summary:
        'Part V (Articles 79–122) defines India’s bicameral Parliament comprising the President, Rajya Sabha, and Lok Sabha along with legislative procedures.',
      bulletPoints: [
        'Article 110 defines a Money Bill; the Speaker of Lok Sabha holds final authority to certify a bill as a Money Bill.',
        'Rajya Sabha cannot amend or reject a Money Bill and must return it within 14 days; Joint Sitting (Art. 108) does NOT apply to Money Bills or Constitutional Amendment Bills.',
        'Public Accounts Committee (PAC) has 22 members (15 Lok Sabha + 7 Rajya Sabha) and audits CAG reports; chaired by an Opposition member by convention.',
        'Estimates Committee (30 members, all from Lok Sabha) is the largest Parliamentary Committee.',
      ],
      memoryTricks: [
        {
          title: 'Joint Sitting (Art. 108) Exceptions',
          trick: 'No Joint Sitting for M & C (Money & Constitutional Amendment)',
          breakdown:
            'Article 108 Joint Sitting applies ONLY to Ordinary Bills and Financial Bills (I & II) — never Money Bills (Art. 110) or Amendment Bills (Art. 368).',
        },
      ],
    },
    te_en: {
      summary:
        'Part V (Articles 79–122) ప్రకారం Parliament లో President, Rajya Sabha మరియు Lok Sabha ఉంటాయి.',
      bulletPoints: [
        'Article 110 ప్రకారం ఒక బిల్లు Money Bill అవునా కాదా అని నిర్ణయించే తుది అధికారం Lok Sabha Speaker కే ఉంటుంది.',
        'Money Bill పై Rajya Sabha కి కేవలం 14 రోజుల గడువు మాత్రమే ఉంటుంది; Money Bill & Constitutional Amendment Bill లకు Joint Sitting (Art. 108) ఉండదు.',
        'PAC లో 22 మంది సభ్యులు (15 LS + 7 RS) ఉంటారు; Estimates Committee (30 మంది, అందరూ LS) అతిపెద్ద కమిటీ.',
      ],
      memoryTricks: [
        {
          title: 'Joint Sitting వర్తించని బిల్లులు',
          trick: 'No M & C in 108 (Money & Constitutional)',
          breakdown:
            'Art. 108 Joint Sitting కేవలం Ordinary Bills కు మాత్రమే వర్తిస్తుంది.',
        },
      ],
    },
  },
  {
    id: 'upsc-ethics-integrity',
    subject: 'Ethics, Integrity & Aptitude',
    chapterCode: 'GS IV Ch. 01',
    referenceBook: 'Lexicon for Ethics · 2nd ARC 4th Report (Ethics in Governance)',
    title: 'Ethics, Integrity, Emotional Intelligence & Case Studies',
    subtitle: 'Moral Thinkers, Foundational Civil Service Values, Probity & Ethical Dilemmas',
    exams: ['UPSC', 'APPSC_G1'],
    examMappings: {
      UPSC: 'Indian Polity & Constitution',
      APPSC_G1: 'Indian & AP Polity, Governance & Bifurcation',
    },
    readMinutes: 8,
    highYieldTag: 'GS IV Mains Core',
    en: {
      summary:
        'Covers ethical frameworks, Indian and Western moral thinkers, foundational civil service values (integrity, impartiality, empathy), emotional intelligence, probity in governance, and 2nd ARC case-study methodology.',
      bulletPoints: [
        'Aristotle’s Virtue Ethics, Kant’s Categorical Imperative (Duty/Deontology), and Mill/Bentham’s Utilitarianism.',
        'Indian moral tradition: Kautilya’s Arthashastra (Rajadharma), Nishkama Karma (Bhagavad Gita), Gandhi’s Seven Social Sins & Trusteeship.',
        'Nolan Committee’s 7 Principles of Public Life: Selflessness, Integrity, Objectivity, Accountability, Openness, Honesty, Leadership.',
      ],
      memoryTricks: [
        {
          title: 'Nolan Committee 7 Principles',
          trick: 'S-I-O-A-O-H-L',
          breakdown:
            'Selflessness, Integrity, Objectivity, Accountability, Openness, Honesty, Leadership.',
        },
      ],
    },
    te_en: {
      summary:
        'సివిల్ సర్వీసెస్ విలువలు, భారతీయ & పాశ్చాత్య తత్వవేత్తలు, Emotional Intelligence, పాలనలో నిజాయితీ (Probity) మరియు 2nd ARC కేస్ స్టడీ విధానం.',
      bulletPoints: [
        'Aristotle Virtue Ethics, Kant Deontology (Duty), మరియు Utilitarianism సిద్ధాంతాలు.',
        'భారతీయ నైతిక సంప్రదాయం: కౌటిల్యుని అర్థశాస్త్రం, నిష్కామ కర్మ, గాంధీజీ సప్త మహా పాపాలు.',
        'Nolan Committee 7 Public Life సూత్రాలు.',
      ],
      memoryTricks: [
        {
          title: 'Nolan Committee 7 సూత్రాలు',
          trick: 'S-I-O-A-O-H-L',
          breakdown:
            'Selflessness, Integrity, Objectivity, Accountability, Openness, Honesty, Leadership.',
        },
      ],
    },
  },

  // ===========================================================================
  // APPSC STATE-SPECIFIC MODULES (ONLY FOR APPSC GROUP 1 & GROUP 2)
  // ===========================================================================
  {
    id: 'appsc-bifurcation',
    subject: 'AP Reorganization Act',
    chapterCode: 'AP Act Ch. 01',
    referenceBook: 'AP Reorganization Act, 2014 Official Gazette',
    title: 'AP Reorganization Act, 2014 Key Sections',
    subtitle: 'Sections 8, 46, 90 (Polavaram) & Schedules 9–13 Asset Division',
    exams: ['APPSC_G1', 'APPSC_G2'],
    examMappings: {
      APPSC_G1: 'Indian & AP Polity, Governance & Bifurcation',
      APPSC_G2: 'Indian Constitution & AP Bifurcation Act',
    },
    readMinutes: 6,
    highYieldTag: 'APPSC Must-Read',
    en: {
      summary:
        'The Andhra Pradesh Reorganization Act, 2014 contains 12 Parts, 108 Sections, and 13 Schedules governing the bifurcation of unified AP on 2 June 2014.',
      bulletPoints: [
        'Appointed Day: 2 June 2014; Bill passed in Lok Sabha (18 Feb 2014), Rajya Sabha (20 Feb 2014), President Assent (1 March 2014).',
        'Section 8: Special responsibility of Governor for law and order in the common capital area (Hyderabad for 10 years).',
        'Section 46: Central Government support for backward areas (Rayalaseema and North Coastal Andhra) and resource gap funding.',
        'Section 90: Polavaram Irrigation Project declared a National Project, executed via Polavaram Project Authority.',
        'Schedule 9 (Public Enterprises) and Schedule 10 (Training & Research Institutions) govern asset division between AP and Telangana.',
      ],
      memoryTricks: [
        {
          title: 'Most Tested Sections',
          trick: '8 (Law & Order) · 46 (Backward Funds) · 90 (Polavaram)',
          breakdown:
            '12 Parts · 108 Sections · 13 Schedules — Section 90 Polavaram is the most repeated APPSC question.',
        },
      ],
    },
    te_en: {
      summary:
        'Andhra Pradesh Reorganization Act, 2014 లో మొత్తం 12 Parts, 108 Sections, 13 Schedules ఉన్నాయి. June 2, 2014 నుండి అమల్లోకి వచ్చింది.',
      bulletPoints: [
        'Section 8: ఉమ్మడి రాజధానిలో Law & Order పై గవర్నర్ కు ప్రత్యేక బాధ్యత.',
        'Section 46: రాయలసీమ, ఉత్తరాంధ్ర జిల్లాలకు ప్రత్యేక అభివృద్ధి నిధులు & Resource gap funding.',
        'Section 90: పోలవరం ప్రాజెక్టును National Project గా ప్రకటించారు.',
        'Schedule 9 (ప్రభుత్వ రంగ సంస్థలు) మరియు Schedule 10 (శిక్షణ సంస్థలు) ఆస్తుల పంపిణీ గురించి చెబుతాయి.',
      ],
      memoryTricks: [
        {
          title: 'ముఖ్యమైన 3 Sections',
          trick: '8 (శాంతిభద్రతలు) · 46 (వెనుకబడిన ప్రాంతాలు) · 90 (పోలవరం)',
          breakdown:
            '12 Parts, 108 Sections, 13 Schedules structure ను తప్పకుండా గుర్తుపెట్టుకోండి.',
        },
      ],
    },
  },
  {
    id: 'appsc-ap-history',
    subject: 'AP History & Culture',
    chapterCode: 'AP Hist Ch. 01',
    referenceBook: 'Telugu Akademi AP History · B.S.L. Hanumantha Rao',
    title: 'Satavahanas, Ikshvakus, Kakatiyas & Vijayanagara',
    subtitle: 'Amaravati Stupa, Eastern Chalukyas, Nayankara System & Astadiggajas',
    exams: ['APPSC_G1', 'APPSC_G2'],
    examMappings: {
      APPSC_G1: 'Indian & Andhra Pradesh History & Culture',
      APPSC_G2: 'AP History & Social-Cultural Heritage',
    },
    readMinutes: 7,
    highYieldTag: 'APPSC Core',
    en: {
      summary:
        'Traces ancient and medieval Andhra history from Satavahana polity and Ikshvaku Buddhist patronage to Kakatiya irrigation tanks and Vijayanagara’s golden age.',
      bulletPoints: [
        'Satavahanas (Capital: Dhanyakataka/Amaravati & Pratishthana): Gautamiputra Satakarni described in Nasik Prashasti; Gatha Saptashati compiled by Hala in Prakrit.',
        'Ikshvakus of Vijayapuri (Nagarjunakonda) patronized Buddhist Mahachaityas alongside Vedic Ashvamedha sacrifices.',
        'Kakatiyas of Warangal (Rudrama Devi, Prataparudra II) pioneered tank irrigation (Ramappa, Pakhal) and the Nayankara military tenure system.',
        'Sri Krishnadevaraya (Tuluva dynasty, Vijayanagara) authored Amuktamalyada in Telugu and patronized the Astadiggajas led by Allasani Peddana.',
      ],
      memoryTricks: [
        {
          title: 'Andhra Dynasty Chronology',
          trick: 'S I V E K V (Satavahana -> Ikshvaku -> Vishnukundin -> Eastern Chalukya -> Kakatiya -> Vijayanagara)',
          breakdown:
            'Remember Amaravati (Satavahana) -> Nagarjunakonda (Ikshvaku) -> Vengi (Eastern Chalukya) -> Orugallu (Kakatiya) -> Hampi (Vijayanagara).',
        },
      ],
    },
    te_en: {
      summary:
        'శాతవాహనుల ధాన్యకటకం నుండి ఇక్ష్వాకుల నాగార్జునకొండ, కాకతీయుల చెరువులు మరియు విజయనగర శ్రీకృష్ణదేవరాయల స్వర్ణయుగం వరకు ఆంధ్ర చరిత్ర.',
      bulletPoints: [
        'శాతవాహనులు: గౌతమీపుత్ర శాతకర్ణి విజయాలు నాసిక్ శాసనంలో ఉన్నాయి; హాలుడు ప్రాకృతంలో గాథాసప్తశతి రచించాడు.',
        'ఇక్ష్వాకులు (విజయపురి/నాగార్జునకొండ): బౌద్ధ మహాచైత్యాలను, అశ్వమేధ యాగాలను పోషించారు.',
        'కాకతీయులు (రుద్రమదేవి, ప్రతాపరుద్రుడు): గొలుసుకట్టు చెరువులు & నాయంకర విధానాన్ని అమలు చేశారు.',
        'శ్రీకృష్ణదేవరాయలు "ఆముక్తమాల్యద" రాశారు; అష్టదిగ్గజ కవులను (అల్లసాని పెద్దన మొదలైనవారు) పోషించారు.',
      ],
      memoryTricks: [
        {
          title: 'ఆంధ్ర రాజవంశాల క్రమం',
          trick: 'శాతవాహన -> ఇక్ష్వాకు -> తూర్పు చాళుక్య -> కాకతీయ -> విజయనగర',
          breakdown:
            'ప్రతి వంశం యొక్క రాజధాని మరియు ప్రముఖ కవి/శాసనాన్ని కలిపి చదవండి.',
        },
      ],
    },
  },
  {
    id: 'appsc-modern-ap-freedom',
    subject: 'AP History & Culture',
    chapterCode: 'AP Hist Ch. 02',
    referenceBook: 'P. Raghunadha Rao · Telugu Akademi Modern AP',
    title: 'Social Reformers, Rampa Rebellion & AP Formation',
    subtitle: 'Veeresalingam, Gurazada, Alluri Sitarama Raju, Sri Bagh Pact & 1953/1956',
    exams: ['APPSC_G1', 'APPSC_G2'],
    examMappings: {
      APPSC_G1: 'Indian & Andhra Pradesh History & Culture',
      APPSC_G2: 'AP History & Social-Cultural Heritage',
    },
    readMinutes: 6,
    highYieldTag: 'High Weightage',
    en: {
      summary:
        'Modern Andhra renaissance led by Kandukuri Veeresalingam and Gurazada Apparao, anti-British struggles in Coastal & Agency areas, and linguistic state formation.',
      bulletPoints: [
        'Kandukuri Veeresalingam founded Vivekavardhini journal, performed the first widow remarriage in Andhra (1881, Rajahmundry), and authored Rajasekhara Charitramu.',
        'Gurazada Apparao authored Kanyasulkam (1892) challenging social evils; Komarraju Lakshmana Rao launched Vignana Chandrika Grantha Mandali.',
        'Alluri Sitarama Raju led the Rampa/Manyam Rebellion (1922–1924) against the Madras Forest Act and forced vetti labour.',
        'Sri Bagh Pact (1937) bridged Coastal Andhra and Rayalaseema; Potti Sriramulu’s fast led to Andhra State formation on 1 October 1953 (Kurnool capital), followed by AP on 1 Nov 1956.',
      ],
      memoryTricks: [
        {
          title: 'AP Formation Dates Ladder',
          trick: '1937 (Sri Bagh) -> Oct 1, 1953 (Andhra State) -> Nov 1, 1956 (United AP) -> June 2, 2014 (Bifurcation)',
          breakdown:
            'Kurnool was the capital of Andhra State (1953) with Tanguturi Prakasam Pantulu as first CM.',
        },
      ],
    },
    te_en: {
      summary:
        'కందుకూరి వీరేశలింగం, గురజాడ అప్పారావుల సామాజిక సంస్కరణలు, అల్లూరి మన్యం తిరుగుబాటు మరియు ఆంధ్ర రాష్ట్ర అవతరణ.',
      bulletPoints: [
        'కందుకూరి వీరేశలింగం: 1881 లో రాజమండ్రిలో తొలి వితంతు పునర్వివాహం చేశారు, వివేకవర్ధిని పత్రిక నడిపారు.',
        'గురజాడ అప్పారావు "కన్యాశుల్కం" నాటకం రాశారు.',
        'అల్లూరి సీతారామరాజు (1922–24): మన్యం తిరుగుబాటు ద్వారా బ్రిటిష్ అటవీ చట్టాలకు వ్యతిరేకంగా పోరాడారు.',
        'పొట్టి శ్రీరాములు త్యాగంతో Oct 1, 1953 న ఆంధ్ర రాష్ట్రం (కర్నూలు రాజధాని, టంగుటూరి ప్రకాశం CM) ఏర్పడింది.',
      ],
      memoryTricks: [
        {
          title: 'ముఖ్యమైన తేదీలు',
          trick: '1937 (శ్రీబాగ్ ఒడంబడిక) -> 1953 (ఆంధ్ర రాష్ట్రం) -> 1956 (ఆంధ్రప్రదేశ్)',
          breakdown:
            '1956 పెద్దమనుషుల ఒప్పందం తర్వాత హైదరాబాద్ రాజధానిగా ఆంధ్రప్రదేశ్ ఏర్పడింది.',
        },
      ],
    },
  },
  {
    id: 'appsc-ap-economy',
    subject: 'AP Economy',
    chapterCode: 'AP Econ Ch. 01',
    referenceBook: 'AP Socio-Economic Survey · AP Budget & Industrial Policy',
    title: 'AP Socio-Economic Survey, GSDP & Welfare Schemes',
    subtitle: 'Sectoral GSDP, Horticulture/Aquaculture, Ports & Polavaram Financing',
    exams: ['APPSC_G1', 'APPSC_G2'],
    examMappings: {
      APPSC_G1: 'Indian & Andhra Pradesh Economy',
      APPSC_G2: 'Indian & Andhra Pradesh Economy',
    },
    readMinutes: 6,
    highYieldTag: 'APPSC Paper II',
    en: {
      summary:
        'Examines Andhra Pradesh’s economic structure: high primary-sector share (aquaculture, horticulture), industrial corridors (VCIC, CBIC), and fiscal/welfare trends.',
      bulletPoints: [
        'AP leads India in brackishwater aquaculture/shrimp exports and ranks among top states in horticulture (mango, banana, chilli, palm oil).',
        'Three industrial corridors traverse AP: Visakhapatnam–Chennai Industrial Corridor (VCIC), Chennai–Bengaluru (CBIC), and Hyderabad–Bengaluru (HBIC).',
        'AP FRBM benchmarks track Revenue Deficit, Fiscal Deficit (<3.5% of GSDP norms), and own-tax revenue buoyancy.',
        'Key ports driving AP’s Blue Economy: Visakhapatnam (Major Port), Krishnapatnam, Gangavaram, Kakinada, and Machilipatnam.',
      ],
      memoryTricks: [
        {
          title: '3 Industrial Corridors in AP',
          trick: 'VCIC · CBIC · HBIC',
          breakdown:
            'Visakhapatnam-Chennai (Coastal), Chennai-Bengaluru (Chittoor/Nellore), Hyderabad-Bengaluru (Anantapur/Kurnool).',
        },
      ],
    },
    te_en: {
      summary:
        'ఆంధ్రప్రదేశ్ GSDP రంగాల వాటా, ఆక్వాకల్చర్-ఉద్యానవన రంగాలు, పారిశ్రామిక కారిడార్లు మరియు రాష్ట్ర ఆర్థిక సూచికలు.',
      bulletPoints: [
        'ఆక్వాకల్చర్ (రొయ్యల ఎగుమతులు) మరియు ఉద్యానవన పంటల్లో (మామిడి, మిరప, పామాయిల్) AP దేశంలో అగ్రస్థానంలో ఉంది.',
        'AP గుండా 3 పారిశ్రామిక కారిడార్లు వెళ్తాయి: VCIC, CBIC, HBIC.',
        'ప్రధాన ఓడరేవులు: విశాఖపట్నం, కృష్ణపట్నం, గంగవరం, కాకినాడ, మచిలీపట్నం.',
      ],
      memoryTricks: [
        {
          title: 'AP లోని 3 కారిడార్లు',
          trick: 'VCIC (తీరాంధ్ర) · CBIC (నెల్లూరు/చిత్తూరు) · HBIC (రాయలసీమ)',
          breakdown:
            'ఈ కారిడార్లలో ఉన్న స్మార్ట్ సిటీలు & నోడ్స్ (కృష్ణపట్నం, ఓర్వకల్లు) పరీక్షల్లో ముఖ్యం.',
        },
      ],
    },
  },
  {
    id: 'appsc-ap-geography',
    subject: 'AP Geography',
    chapterCode: 'AP Geo Ch. 01',
    referenceBook: 'Telugu Akademi AP Geography · Census & Mineral Data',
    title: 'AP Physiography, Rivers, Ports & Mineral Belts',
    subtitle: '26 Districts, Godavari-Krishna-Penna Basins, Eastern Ghats & Barytes',
    exams: ['APPSC_G1', 'APPSC_G2'],
    examMappings: {
      APPSC_G1: 'Geography (India & Andhra Pradesh)',
      APPSC_G2: 'Geography & Indian Society',
    },
    readMinutes: 5,
    highYieldTag: 'State Geography',
    en: {
      summary:
        'Physical geography of the 26 restructured districts of Andhra Pradesh, its 974 km coastline, major river basins, and monopoly minerals like Mangampeta Barytes.',
      bulletPoints: [
        'AP has India’s second-longest mainland coastline (~974 km) stretching from Srikakulam (Ichchapuram) to Tirupati district.',
        'Godavari enters AP at Kunavaram/Polavaram and splits into Gautami and Vasishta branches at Dowleswaram.',
        'Penna River originates in Nandi Hills (Karnataka) and flows through Anantapur, YSR Kadapa, and Nellore into the Bay of Bengal.',
        'Mangampeta (YSR Kadapa) holds the world’s largest single deposit of Barytes; Tummalapalle (Kadapa) has major Uranium reserves.',
      ],
      memoryTricks: [
        {
          title: 'AP Mineral Monopoly Pairings',
          trick: 'Barytes = Mangampeta · Uranium = Tummalapalle · Bauxite = Araku/Chintapalli',
          breakdown:
            'Kadapa basin hosts Limestone, Barytes, and Uranium; Alluri Sitarama Raju / Anakapalli hills host Bauxite.',
        },
      ],
    },
    te_en: {
      summary:
        'ఆంధ్రప్రదేశ్ లోని 26 జిల్లాల భౌగోళిక స్వరూపం, 974 km తీరరేఖ, గోదావరి-కృష్ణా-పెన్నా నదులు మరియు ఖనిజ నిక్షేపాలు.',
      bulletPoints: [
        'AP 974 km తీరరేఖతో దేశంలో రెండవ పొడవైన తీరప్రాంతాన్ని కలిగి ఉంది.',
        'గోదావరి ధవళేశ్వరం వద్ద గౌతమి, వశిష్ఠ శాఖలుగా చీలిపోతుంది.',
        'పెన్నా నది నంది కొండల్లో పుట్టి అనంతపురం, కడప, నెల్లూరు జిల్లాల గుండా ప్రవహిస్తుంది.',
        'మంగంపేట (కడప) లో ప్రపంచంలోనే అతిపెద్ద Barytes నిక్షేపాలు, తుమ్మలపల్లె లో యురేనియం ఉన్నాయి.',
      ],
      memoryTricks: [
        {
          title: 'AP ముఖ్య ఖనిజాలు',
          trick: 'మంగంపేట (బెరైటీస్) · తుమ్మలపల్లె (యురేనియం)',
          breakdown:
            'కడప జిల్లాలో బెరైటీస్ & యురేనియం నిక్షేపాలు అధికంగా ఉన్నాయి.',
        },
      ],
    },
  },
  {
    id: 'appsc-indian-society',
    subject: 'Indian Society',
    chapterCode: 'Society Ch. 01',
    referenceBook: 'NCERT Class XII Indian Society · APPSC Screening Syllabus',
    title: 'Structure of Indian Society, Caste, Tribe & Welfare',
    subtitle: 'Family, Marriage, Kinship, Women Empowerment & Constitutional Safeguards',
    exams: ['APPSC_G2', 'TGPSC'],
    examMappings: {
      APPSC_G2: 'Geography & Indian Society',
      TGPSC: 'Indian Polity, Governance & Society',
    },
    readMinutes: 5,
    highYieldTag: 'Group 2 Screening',
    en: {
      summary:
        'Covers sociological foundations prescribed in APPSC Group 2 Screening: Family, Marriage, Caste/Class dynamics, Tribal welfare (PVTGs), and Social Legislation.',
      bulletPoints: [
        'Constitutional safeguards for SCs/STs: Art. 17 (Untouchability), Art. 46 (Educational/economic promotion), Art. 338/338A (National Commissions), 5th Schedule (PESA 1996).',
        'AP hosts Particularly Vulnerable Tribal Groups (PVTGs) such as Chenchus, Kondareddis, Savaras, Gadabas, and Yanadis.',
        'Key Women Legislation: Dowry Prohibition Act (1961), Protection of Women from Domestic Violence Act (2005), POSH Act (2013).',
        'Sanskritization (M.N. Srinivas) and Westernization explain social mobility and structural change in modern India.',
      ],
      memoryTricks: [
        {
          title: 'Social Welfare Articles Ladder',
          trick: '17 (No Untouchability) · 46 (DPSP Safeguard) · 338 (SC) · 338A (ST) · 338B (NCBC)',
          breakdown:
            '102nd Amendment (2018) gave constitutional status to NCBC under Article 338B.',
        },
      ],
    },
    te_en: {
      summary:
        'APPSC Group 2 స్క్రీనింగ్ లోని Indian Society సిలబస్: కుటుంబం, కులం, గిరిజన సంక్షేమం మరియు రాజ్యాంగ రక్షణలు.',
      bulletPoints: [
        'SC/ST రక్షణలు: Art. 17 (అస్పృశ్యత నిషేధం), Art. 46, Art. 338/338A, మరియు PESA చట్టం (1996).',
        'AP లోని PVTGs: చెంచులు, కొండరెడ్లు, సవరలు, గదబలు.',
        'M.N. Srinivas "Sanskritization" భావనను ప్రతిపాదించారు.',
      ],
      memoryTricks: [
        {
          title: 'రాజ్యాంగ కమిషన్ల ఆర్టికల్స్',
          trick: '338 (SC) · 338A (ST) · 338B (BC)',
          breakdown:
            '102వ రాజ్యాంగ సవరణ ద్వారా 338B (NCBC) ని చేర్చారు.',
        },
      ],
    },
  },

  // ===========================================================================
  // ECONOMY & BANKING
  // ===========================================================================
  {
    id: 'economy-rbi',
    subject: 'Indian Economy',
    chapterCode: 'Econ Ch. 01',
    referenceBook: 'Ramesh Singh · RBI Circulars · NCERT Macroeconomics',
    title: 'RBI Monetary Policy, MPC & Banking Ratios',
    subtitle: 'Repo, Reverse Repo, SDF, CRR, SLR & Inflation Targeting Framework',
    exams: ['UPSC', 'APPSC_G1', 'APPSC_G2', 'TGPSC', 'IBPS_PO'],
    examMappings: {
      UPSC: 'Indian Economy',
      APPSC_G1: 'Indian & Andhra Pradesh Economy',
      APPSC_G2: 'Indian & Andhra Pradesh Economy',
      TGPSC: 'Telangana Economy, Budget & Schemes',
      IBPS_PO: 'Banking & Financial Awareness',
    },
    readMinutes: 5,
    highYieldTag: 'Exam Favorite',
    en: {
      summary:
        'The Monetary Policy Committee (MPC) uses policy rates and reserve ratios to control inflation (target: 4% ± 2%) and manage banking liquidity.',
      bulletPoints: [
        'MPC has 6 members (3 from RBI including Governor as ex-officio Chairperson + 3 appointed by Central Government); Governor has a casting vote.',
        'Repo Rate: Rate at which RBI lends short-term funds to commercial banks against government securities.',
        'Standing Deposit Facility (SDF): Collateral-free floor of the LAF corridor introduced in 2022.',
        'CRR (Cash Reserve Ratio): Percentage of NDTL kept as cash with RBI (earns zero interest); SLR is kept by the bank with itself.',
      ],
      memoryTricks: [
        {
          title: 'CRR vs SLR Location',
          trick: 'C = Central Bank (RBI), S = Self (Bank Vault)',
          breakdown:
            'CRR is parked with RBI strictly in Cash; SLR is maintained by the bank itself in Cash/Gold/G-Secs.',
        },
      ],
    },
    te_en: {
      summary:
        'ద్రవ్యోల్బణాన్ని (4% ± 2%) నియంత్రించడానికి RBI యొక్క Monetary Policy Committee (MPC) policy rates ఉపయోగిస్తుంది.',
      bulletPoints: [
        'MPC లో 6 సభ్యులు ఉంటారు (3 RBI + 3 Central Govt); RBI Governor కి casting vote ఉంటుంది.',
        'Repo Rate: బ్యాంకులు RBI నుండి short-term loan తీసుకునే వడ్డీ రేటు.',
        'CRR ని బ్యాంకులు RBI వద్ద నగదుగా ఉంచుతాయి; SLR ని తమ వద్దే Cash/Gold/G-Secs గా ఉంచుతాయి.',
      ],
      memoryTricks: [
        {
          title: 'CRR vs SLR తేడా',
          trick: 'C = Central Bank (RBI వద్ద), S = Self (బ్యాంకు తన వద్దే)',
          breakdown:
            'CRR కు వడ్డీ రాదు; SLR ఆస్తులపై బ్యాంకుకు రాబడి ఉంటుంది.',
        },
      ],
    },
  },
  {
    id: 'current-affairs-2026',
    subject: 'Indian Economy',
    chapterCode: 'Econ Ch. 02',
    referenceBook: 'Union Budget 2026-27 · 16th Finance Commission',
    title: 'Union Budget, Fiscal Policy & 16th Finance Commission',
    subtitle: 'Fiscal deficit glide path, FRBM Act, GST & 2026–31 Tax Devolution',
    exams: ['UPSC', 'APPSC_G1', 'APPSC_G2', 'TGPSC', 'IBPS_PO'],
    examMappings: {
      UPSC: 'Indian Economy',
      APPSC_G1: 'Indian & Andhra Pradesh Economy',
      APPSC_G2: 'Indian & Andhra Pradesh Economy',
      TGPSC: 'Telangana Economy, Budget & Schemes',
      IBPS_PO: 'Banking & Financial Awareness',
    },
    readMinutes: 5,
    highYieldTag: 'Latest 2026',
    en: {
      summary:
        'Consolidated briefing on macro-fiscal indicators, flagship welfare schemes, and key national & banking policy milestones for 2026 exams.',
      bulletPoints: [
        'Fiscal Consolidation Glide Path: Central Government targets keeping Fiscal Deficit below 4.5% of GDP with steady debt-to-GDP reduction.',
        'Primary Deficit = Fiscal Deficit minus Interest Payments; Revenue Deficit = Revenue Expenditure minus Revenue Receipts.',
        '16th Finance Commission chaired by Dr. Arvind Panagariya covers recommendations for the 2026–31 award period under Article 280.',
        'UPI & Digital Public Infrastructure expanded cross-border settlement linkages with multiple partner central banks.',
      ],
      memoryTricks: [
        {
          title: '15th vs 16th Finance Commission',
          trick: '15th = N.K. Singh · 16th = Arvind Panagariya (2026–31)',
          breakdown:
            'Article 280 establishes the Finance Commission every 5 years.',
        },
      ],
    },
    te_en: {
      summary:
        '2026 పోటీ పరీక్షల కోసం బడ్జెట్ లోటు సూచికలు, కేంద్ర పథకాలు, మరియు 16వ ఆర్థిక సంఘం సారాంశం.',
      bulletPoints: [
        'Fiscal Deficit లక్ష్యం: GDP లో 4.5% లోపు ఉంచడం.',
        'Primary Deficit = Fiscal Deficit − Interest Payments.',
        '16th Finance Commission చైర్మన్ Dr. Arvind Panagariya (2026–31 కాలానికి).',
      ],
      memoryTricks: [
        {
          title: '15వ vs 16వ ఆర్థిక సంఘం',
          trick: '15th = N.K. Singh · 16th = Arvind Panagariya',
          breakdown:
            'Article 280 ప్రకారం ప్రతి 5 ఏళ్లకు Finance Commission వేస్తారు.',
        },
      ],
    },
  },
  {
    id: 'economy-bop-external',
    subject: 'Indian Economy',
    chapterCode: 'Econ Ch. 03',
    referenceBook: 'Ramesh Singh Ch. 16 · NCERT Macroeconomics Ch. 6',
    title: 'Balance of Payments, Forex Reserves & WTO',
    subtitle: 'Current vs Capital Account, NEER/REER, IMF SDR & FDI vs FPI',
    exams: ['UPSC'],
    examMappings: {
      UPSC: 'Indian Economy',
    },
    readMinutes: 5,
    highYieldTag: 'UPSC Core',
    en: {
      summary:
        'India’s Balance of Payments tracks Current Account (goods, services, remittances) and Capital Account (FDI, FPI, ECBs) alongside exchange rate indicators.',
      bulletPoints: [
        'Current Account includes Visible Trade (goods), Invisible Services (IT/tourism), Income, and Transfers (remittances).',
        'FDI involves >=10% equity and durable management control; FPI is short-term financial market investment ("hot money").',
        'REER > 100 indicates real appreciation of Rupee (exports slightly less competitive, imports cheaper).',
        'India’s Forex Reserves comprise Foreign Currency Assets (largest share), Gold, SDRs, and Reserve Tranche Position with IMF.',
      ],
      memoryTricks: [
        {
          title: '4 Components of India’s Forex Reserves',
          trick: 'F G S R (Foreign Currency Assets, Gold, SDR, Reserve Tranche)',
          breakdown:
            'Foreign Currency Assets form the largest share; Reserve Tranche Position sits with the IMF.',
        },
      ],
    },
    te_en: {
      summary:
        'Balance of Payments (Current vs Capital Account), FDI vs FPI మరియు Forex Reserves లోని భాగాలు.',
      bulletPoints: [
        'Current Account లో Goods, Services మరియు Remittances ఉంటాయి.',
        'FDI దీర్ఘకాలిక పెట్టుబడి; FPI స్వల్పకాలిక షేర్ మార్కెట్ పెట్టుబడి.',
        'Forex Reserves లో 4 భాగాలు: Foreign Currency Assets, Gold, SDR, IMF Reserve Tranche.',
      ],
      memoryTricks: [
        {
          title: 'Forex Reserves 4 భాగాలు',
          trick: 'F G S R కోడ్',
          breakdown:
            'Foreign Currency Assets వాటా అత్యధికం.',
        },
      ],
    },
  },
  {
    id: 'ibps-banking-markets',
    subject: 'Banking & Financial Awareness',
    chapterCode: 'Bank Ch. 02',
    referenceBook: 'RBI Master Directions · SEBI & NPCI Guidelines',
    title: 'Basel-III Norms, NPA/SARFAESI, NPCI & Capital Markets',
    subtitle: 'CAR/Tier-1, Prompt Corrective Action, T-Bills, G-Secs, SEBI & DICGC',
    exams: ['IBPS_PO'],
    examMappings: {
      IBPS_PO: 'Banking & Financial Awareness',
    },
    readMinutes: 6,
    highYieldTag: 'IBPS PO Core',
    en: {
      summary:
        'High-yield banking regulation & financial market concepts tested directly in IBPS PO Mains and Interviews: Basel-III capital adequacy, NPA resolution, and money-market instruments.',
      bulletPoints: [
        'Standard Asset vs NPA: A loan becomes Non-Performing Asset (NPA) when principal or interest remains overdue for >90 days (Sub-standard <=12m, Doubtful >12m, Loss).',
        'Basel-III in India: RBI mandates minimum Capital Adequacy Ratio (CRAR) of 9% plus 2.5% Capital Conservation Buffer (11.5% total).',
        'SARFAESI Act (2002) lets secured creditors enforce security interest without court intervention; IBC (2016) provides time-bound CIRP under NCLT.',
        'Money Market (<1 year, regulated by RBI): T-Bills (91, 182, 364 days), Commercial Paper (CP), Certificate of Deposit (CD), Call Money.',
        'DICGC insures bank deposits up to Rs. 5 lakh per depositor per bank (principal + interest).',
      ],
      memoryTricks: [
        {
          title: 'T-Bill Tenors & Money Market Regulators',
          trick: '91 · 182 · 364 Days = RBI (<1 yr) · Shares/Debentures = SEBI (>=1 yr)',
          breakdown:
            'Notice Cash Management Bills (CMBs) are <91 days; T-Bills have ZERO coupon (issued at discount, redeemed at par).',
        },
      ],
    },
    te_en: {
      summary:
        'IBPS PO Mains & Interview లకు అత్యంత ముఖ్యమైన Basel-III, NPA/SARFAESI, NPCI మరియు Money/Capital Markets.',
      bulletPoints: [
        '90 రోజులకు మించి వడ్డీ లేదా అసలు చెల్లించకపోతే ఆ లోన్ NPA అవుతుంది.',
        'Basel-III ప్రకారం భారత్ లో కనీస CRAR 9% + 2.5% CCB (మొత్తం 11.5%).',
        'SARFAESI Act (2002) బ్యాంకులకు కోర్టు అనుమతి లేకుండా తనఖా ఆస్తులను స్వాధీనం చేసుకునే అధికారం ఇస్తుంది.',
        'DICGC ప్రతి డిపాజిటర్ కు బ్యాంకుకు గరిష్టంగా రూ. 5 లక్షల వరకు బీమా కల్పిస్తుంది.',
      ],
      memoryTricks: [
        {
          title: 'T-Bills కాలపరిమితి',
          trick: '91 · 182 · 364 రోజులు',
          breakdown:
            'Money Market (<1 year) ను RBI, Capital Market (>1 year) ను SEBI నియంత్రిస్తాయి.',
        },
      ],
    },
  },

  // ===========================================================================
  // HISTORY & INTERNATIONAL RELATIONS
  // ===========================================================================
  {
    id: 'history-gandhi',
    subject: 'History',
    chapterCode: 'Hist Ch. 01',
    referenceBook: 'Spectrum Modern India Ch. 15–23 · NCERT Themes III',
    title: 'Gandhian Era & Indian National Movement',
    subtitle: '1915–1947: Satyagrahas, Non-Cooperation, Dandi March & Quit India',
    exams: ['UPSC', 'APPSC_G1', 'TGPSC', 'SSC_CGL', 'RRB_NTPC'],
    examMappings: {
      UPSC: 'History, Art & Culture',
      APPSC_G1: 'Indian & Andhra Pradesh History & Culture',
      TGPSC: 'Telangana History & Statehood Movement',
      SSC_CGL: 'General Awareness (Static GK & Current)',
      RRB_NTPC: 'General Awareness & Current Affairs',
    },
    readMinutes: 7,
    highYieldTag: 'Core Syllabus',
    en: {
      summary:
        'The mass mobilization phase of India’s independence struggle led by Mahatma Gandhi from his return in 1915 until Independence in 1947.',
      bulletPoints: [
        'Champaran (1917): First Civil Disobedience against Tinkathia indigo system; Ahmedabad Mill Strike (1918): First Hunger Strike; Kheda (1918): First Non-Cooperation.',
        'Non-Cooperation Movement (1920) was withdrawn after the Chauri Chaura incident (Feb 1922, Gorakhpur).',
        'Dandi March (12 March – 6 April 1930): 24 days, 78 followers from Sabarmati Ashram to Dandi to break the Salt Law.',
        'Poona Pact (1932) between Gandhi and Dr. B.R. Ambedkar replaced separate electorates with increased reserved seats.',
        'Quit India Movement (8 August 1942, Bombay): Gandhi gave the call "Do or Die".',
      ],
      memoryTricks: [
        {
          title: 'Gandhi’s First Three Satyagrahas',
          trick: 'CAK (Cake) = 1917, 1918, 1918',
          breakdown:
            'C = Champaran (1917) · A = Ahmedabad Mill (1918) · K = Kheda (1918).',
        },
      ],
    },
    te_en: {
      summary:
        '1915 నుండి 1947 స్వాతంత్ర్యం వరకు గాంధీజీ నాయకత్వంలో జరిగిన జాతీయోద్యమ దశ.',
      bulletPoints: [
        'Champaran (1917), Ahmedabad Mill Strike (1918), Kheda (1918).',
        'Chauri Chaura ఘటన (Feb 1922) తర్వాత సహాయ నిరాకరణ ఉద్యమాన్ని ఆపేశారు.',
        'Dandi March (1930): 24 రోజులు, 78 మంది అనుచరులతో ఉప్పు సత్యాగ్రహం.',
        'Quit India Movement (8 Aug 1942): "Do or Die" నినాదం.',
      ],
      memoryTricks: [
        {
          title: 'గాంధీజీ మొదటి 3 సత్యాగ్రహాలు',
          trick: 'CAK (1917, 1918, 1918)',
          breakdown:
            'Champaran -> Ahmedabad -> Kheda.',
        },
      ],
    },
  },
  {
    id: 'history-1857-reforms',
    subject: 'History',
    chapterCode: 'Hist Ch. 02',
    referenceBook: 'Spectrum Ch. 7 & 9 · NCERT Class VIII',
    title: '1857 Revolt & Socio-Religious Reform Movements',
    subtitle: 'Centres & Leaders of 1857, Brahmo Samaj, Arya Samaj & Satyashodhak Samaj',
    exams: ['UPSC', 'APPSC_G2', 'TGPSC'],
    examMappings: {
      UPSC: 'History, Art & Culture',
      APPSC_G2: 'AP History & Social-Cultural Heritage',
      TGPSC: 'Telangana History & Statehood Movement',
    },
    readMinutes: 6,
    highYieldTag: 'High Yield',
    en: {
      summary:
        'The 1857 uprising ended East India Company rule via the Government of India Act 1858, while 19th-century reform movements modernized Indian society.',
      bulletPoints: [
        '1857 Centres: Delhi (Bahadur Shah Zafar / Bakht Khan), Kanpur (Nana Saheb), Lucknow (Begum Hazrat Mahal), Jhansi (Rani Lakshmibai), Bihar (Kunwar Singh).',
        'Raja Ram Mohan Roy founded Atmiya Sabha (1815) and Brahmo Samaj (1828); abolished Sati in 1829.',
        'Swami Dayanand Saraswati founded Arya Samaj (1875, Bombay), slogan "Go back to the Vedas".',
        'Jyotiba Phule founded Satyashodhak Samaj (1873, Pune) and authored Gulamgiri.',
      ],
      memoryTricks: [
        {
          title: 'Reform Chronology',
          trick: 'Brahmo (1828) -> Prarthana (1867) -> Satyashodhak (1873) -> Arya (1875)',
          breakdown:
            'Frequently tested as a chronological ordering MCQ in Prelims.',
        },
      ],
    },
    te_en: {
      summary:
        '1857 తిరుగుబాటు మరియు 19వ శతాబ్దపు సామాజిక-మత సంస్కరణోద్యమాలు.',
      bulletPoints: [
        '1857 నాయకులు: Delhi (భక్త్ ఖాన్), Kanpur (నానా సాహెబ్), Lucknow (బేగం హజ్రత్ మహల్), Jhansi (రాణి లక్ష్మీబాయి).',
        'రాజా రామ్మోహన్ రాయ్ (1828 Brahmo Samaj), దయానంద సరస్వతి (1875 Arya Samaj), జ్యోతిబా ఫూలే (1873 Satyashodhak Samaj).',
      ],
      memoryTricks: [
        {
          title: 'సంస్కరణ సంస్థల కాలక్రమం',
          trick: '1828 -> 1867 -> 1873 -> 1875',
          breakdown: 'Brahmo -> Prarthana -> Satyashodhak -> Arya Samaj.',
        },
      ],
    },
  },
  {
    id: 'history-ancient-heritage',
    subject: 'History & Art Culture',
    chapterCode: 'Hist Ch. 03',
    referenceBook: 'R.S. Sharma Old NCERT · Nitin Singhania Art & Culture',
    title: 'Indus Valley, Buddhism & Ashokan Edicts',
    subtitle: 'Harappan sites, Buddhist Councils, Ashoka’s Dhamma & Temple Styles',
    exams: ['UPSC'],
    examMappings: {
      UPSC: 'History, Art & Culture',
    },
    readMinutes: 6,
    highYieldTag: 'Art & Culture',
    en: {
      summary:
        'Core ancient Indian history spanning Harappan urban planning, heterodox traditions (Buddhism & Jainism), and Mauryan rock/pillar inscriptions.',
      bulletPoints: [
        'Harappan Sites: Lothal (dockyard), Kalibangan (ploughed field), Dholavira (3-tier town & water reservoirs, UNESCO), Rakhigarhi (largest Indian IVC site).',
        'Four Buddhist Councils: 1st Rajagriha (Ajatashatru), 2nd Vaishali (Kalasoka), 3rd Pataliputra (Ashoka), 4th Kashmir (Kanishka).',
        'James Prinsep deciphered Brahmi and Kharosthi scripts of Ashoka’s edicts in 1837.',
        'Major Rock Edict XIII describes the Kalinga War (261 BCE) and Ashoka’s policy of Dhamma.',
      ],
      memoryTricks: [
        {
          title: '4 Buddhist Councils Venues & Kings',
          trick: 'R V P K · A K A K',
          breakdown:
            'Venues: Rajagriha, Vaishali, Pataliputra, Kashmir · Kings: Ajatashatru, Kalasoka, Ashoka, Kanishka.',
        },
      ],
    },
    te_en: {
      summary:
        'సింధూ నాగరికత నగరాలు, బౌద్ధ మత సభలు మరియు అశోకుడి శిలాశాసనాలు UPSC ప్రిలిమ్స్ లో చాలా ముఖ్యం.',
      bulletPoints: [
        'Lothal (రేవు పట్టణం), Kalibangan (దున్నిన పొలం), Dholavira (UNESCO site), Rakhigarhi (భారత్ లో అతిపెద్ద IVC).',
        '4 బౌద్ధ సంగీతులు: రాజగృహ, వైశాలి, పాటలీపుత్ర, కాశ్మీర్.',
        '13వ శిలాశాసనం కళింగ యుద్ధం గురించి వివరిస్తుంది.',
      ],
      memoryTricks: [
        {
          title: '4 బౌద్ధ సమావేశాల రాజులు',
          trick: 'A K A K కోడ్',
          breakdown: 'Ajatashatru -> Kalasoka -> Ashoka -> Kanishka.',
        },
      ],
    },
  },
  {
    id: 'upsc-ir-groupings',
    subject: 'International Relations',
    chapterCode: 'IR Ch. 01',
    referenceBook: 'MEA Annual Report · PIB Summits & GS Paper II',
    title: 'India’s Foreign Policy: Quad, BRICS, G20 & UN Reforms',
    subtitle: 'Multilateral Groupings, Indo-Pacific Maritime Security & Global South',
    exams: ['UPSC'],
    examMappings: {
      UPSC: 'Current Affairs & International Relations',
    },
    readMinutes: 5,
    highYieldTag: 'Prelims & GS-II',
    en: {
      summary:
        'Examines India’s multi-aligned foreign policy across strategic groupings (Quad, BRICS+, SCO, I2U2, BIMSTEC) and Global South leadership.',
      bulletPoints: [
        'Quad (India, US, Japan, Australia) advances maritime domain awareness (IPMDA), resilient supply chains, and critical/emerging technologies.',
        'BRICS expanded beyond Brazil, Russia, India, China, South Africa to include Egypt, Ethiopia, Iran, UAE, and Indonesia.',
        'BIMSTEC links South and Southeast Asia around the Bay of Bengal (Bangladesh, Bhutan, India, Myanmar, Nepal, Sri Lanka, Thailand).',
        'India advocates UNSC reform through the G4 (India, Brazil, Germany, Japan) seeking permanent seats.',
      ],
      memoryTricks: [
        {
          title: '7 BIMSTEC Members',
          trick: 'MBBS NIT (Myanmar, Bangladesh, Bhutan, Sri Lanka, Nepal, India, Thailand)',
          breakdown:
            'Notice Pakistan and Maldives are NOT in BIMSTEC (unlike SAARC).',
        },
      ],
    },
    te_en: {
      summary:
        'భారత విదేశాంగ విధానం: Quad, BRICS+, BIMSTEC, G4 మరియు గ్లోబల్ సౌత్ నాయకత్వం.',
      bulletPoints: [
        'Quad (భారత్, అమెరికా, జపాన్, ఆస్ట్రేలియా): ఇండో-పసిఫిక్ భద్రత & క్లిష్టమైన టెక్నాలజీ సహకారం.',
        'BIMSTEC లో 7 దేశాలు ఉన్నాయి (పాకిస్తాన్ లేదు).',
        'UNSC శాశ్వత సభ్యత్వ సంస్కరణల కోసం G4 (భారత్, బ్రెజిల్, జర్మనీ, జపాన్) కృషి చేస్తున్నాయి.',
      ],
      memoryTricks: [
        {
          title: 'BIMSTEC 7 దేశాలు',
          trick: 'MBBS NIT కోడ్',
          breakdown: 'Myanmar, Bangladesh, Bhutan, Sri Lanka, Nepal, India, Thailand.',
        },
      ],
    },
  },

  // ===========================================================================
  // GEOGRAPHY & ENVIRONMENT
  // ===========================================================================
  {
    id: 'geography-rivers',
    subject: 'Geography',
    chapterCode: 'Geo Ch. 01',
    referenceBook: 'NCERT Class XI India Physical Env Ch. 3 · G.C. Leong',
    title: 'Indian River Systems, Tributaries & Major Dams',
    subtitle: 'Himalayan vs Peninsular Rivers, Panch Prayag & West-Flowing Estuaries',
    exams: ['UPSC', 'APPSC_G1', 'TGPSC', 'SSC_CGL', 'RRB_NTPC'],
    examMappings: {
      UPSC: 'Environment, Ecology & Geography',
      APPSC_G1: 'Geography (India & Andhra Pradesh)',
      TGPSC: 'Telangana Geography, Culture & Literature',
      SSC_CGL: 'General Awareness (Static GK & Current)',
      RRB_NTPC: 'General Awareness & Current Affairs',
    },
    readMinutes: 6,
    highYieldTag: 'Map Based',
    en: {
      summary:
        'Indian drainage is divided into perennial Himalayan rivers (Indus, Ganga, Brahmaputra) and rain-fed Peninsular rivers (east-flowing deltas and west-flowing estuaries).',
      bulletPoints: [
        'Indus Waters Treaty (1960): India gets Eastern Rivers (Ravi, Beas, Sutlej); Pakistan gets Western Rivers (Indus, Jhelum, Chenab).',
        'Ganga originates as Bhagirathi from Gangotri Glacier and meets Alaknanda at Devprayag.',
        'Godavari ("Dakshin Ganga"): Longest Peninsular river (1,465 km), originates at Trimbakeshwar (Nashik).',
        'Narmada and Tapi flow through rift valleys into the Arabian Sea and form estuaries instead of deltas.',
      ],
      memoryTricks: [
        {
          title: 'West-Flowing Rivers into Arabian Sea',
          trick: 'SAMAANTA (Sabarmati, Mahi, Narmada, Tapi)',
          breakdown:
            'Mahi is the only Indian river that crosses the Tropic of Cancer twice!',
        },
      ],
    },
    te_en: {
      summary:
        'భారత నదీ వ్యవస్థ: హిమాలయ నదులు మరియు ద్వీపకల్ప నదులు.',
      bulletPoints: [
        'Indus Waters Treaty (1960): తూర్పు నదులు (Ravi, Beas, Sutlej) భారత్ కు.',
        'గోదావరి ("దక్షిణ గంగ"): 1,465 km పొడవుతో ద్వీపకల్ప భారత్ లో అతిపెద్ద నది.',
        'నర్మద, తపతి నదులు Rift Valley గుండా పడమరగా ప్రవహించి Estuaries ఏర్పరుస్తాయి.',
      ],
      memoryTricks: [
        {
          title: 'పడమరగా ప్రవహించే నదులు',
          trick: 'SAMAANTA కోడ్',
          breakdown: 'Sabarmati, Mahi, Narmada, Tapi.',
        },
      ],
    },
  },
  {
    id: 'geography-monsoon-soils',
    subject: 'Geography',
    chapterCode: 'Geo Ch. 02',
    referenceBook: 'G.C. Leong Ch. 13–24 · NCERT Climate & Soils',
    title: 'Indian Monsoon, El Niño, IOD & Soil Types',
    subtitle: 'ITCZ Shift, Retreating Monsoon, Black Regur & Alluvial Soils',
    exams: ['UPSC', 'APPSC_G1'],
    examMappings: {
      UPSC: 'Environment, Ecology & Geography',
      APPSC_G1: 'Geography (India & Andhra Pradesh)',
    },
    readMinutes: 6,
    highYieldTag: 'Conceptual',
    en: {
      summary:
        'Indian climate is governed by differential heating, ITCZ migration, Tropical Easterly Jet, El Niño-Southern Oscillation (ENSO), and Indian Ocean Dipole (IOD).',
      bulletPoints: [
        'South-West Monsoon hits Kerala around June 1 and splits into Arabian Sea Branch and Bay of Bengal Branch.',
        'Tamil Nadu receives maximum rainfall from North-East (retreating) Monsoon in Oct–Dec.',
        'Alluvial Soil covers ~40% of India (Khadar = new fertile alluvium; Bhangar = old alluvium with kankar nodules).',
        'Black Soil (Regur) formed from Deccan Trap basalt shows "self-ploughing" cracks when dry and is ideal for cotton.',
      ],
      memoryTricks: [
        {
          title: 'ENSO & IOD Impact on Monsoon',
          trick: 'El Niño = Weak Monsoon · La Niña / +IOD = Strong Monsoon',
          breakdown:
            'Positive Indian Ocean Dipole can offset El Niño’s drought effect on India.',
        },
      ],
    },
    te_en: {
      summary:
        'భారత రుతుపవనాలను ITCZ కదలికలు, El Niño, La Niña మరియు IOD ప్రభావితం చేస్తాయి.',
      bulletPoints: [
        'SW Monsoon జూన్ 1 న కేరళను తాకుతుంది; తమిళనాడుకు NE Monsoon వల్ల వర్షాలు పడతాయి.',
        'Alluvial Soil (40%): Khadar = కొత్త ఒండ్రు మట్టి; Bhangar = పాత ఒండ్రు మట్టి.',
        'Black Soil (నల్లరేగడి) పత్తి పంటకు అత్యంత అనుకూలం.',
      ],
      memoryTricks: [
        {
          title: 'El Niño vs La Niña',
          trick: 'El Niño = తక్కువ వర్షం · La Niña = మంచి వర్షం',
          breakdown: 'Positive IOD ఉంటే వర్షాలు బాగా పడతాయి.',
        },
      ],
    },
  },
  {
    id: 'geography-landforms-passes',
    subject: 'Geography',
    chapterCode: 'Geo Ch. 03',
    referenceBook: 'G.C. Leong Part I · NCERT Class XI Fundamentals',
    title: 'Himalayan Passes, Plateaus & Plate Tectonics',
    subtitle: 'Mountain Passes, Western vs Eastern Ghats, Volcanoes & Channels',
    exams: ['UPSC'],
    examMappings: {
      UPSC: 'Environment, Ecology & Geography',
    },
    readMinutes: 5,
    highYieldTag: 'Mapping Core',
    en: {
      summary:
        'Structural divisions of India (Himalayas, Peninsular Plateau, Coastal Plains, Islands) alongside global geomorphology from G.C. Leong.',
      bulletPoints: [
        'Key Passes: Banihal & Zoji La (J&K/Ladakh), Rohtang & Shipki La (Himachal), Lipulekh (Uttarakhand), Nathu La & Jelep La (Sikkim), Bomdila (Arunachal).',
        'Western Ghats are continuous and higher (Anamudi 2,695m); Eastern Ghats are discontinuous.',
        'Ten Degree Channel separates Andaman and Nicobar; Eight Degree Channel separates Minicoy and Maldives.',
        'Barren Island (Andaman Sea) is India’s only active volcano.',
      ],
      memoryTricks: [
        {
          title: 'Island Channels 8-9-10 Rule',
          trick: '8° = Maldives-Minicoy · 9° = Minicoy-Lakshadweep · 10° = Andaman-Nicobar',
          breakdown: 'Memorize sequentially from South to North.',
        },
      ],
    },
    te_en: {
      summary:
        'భారతదేశ పర్వత కనుమలు, పశ్చిమ-తూర్పు కనుమలు మరియు దీవుల మధ్య ఉన్న Channels.',
      bulletPoints: [
        'Zoji La (లడఖ్), Shipki La (హిమాచల్), Lipulekh (ఉత్తరాఖండ్), Nathu La (సిక్కిం).',
        '10 Degree Channel అండమాన్ మరియు నికోబార్ దీవులను వేరు చేస్తుంది.',
        'Barren Island భారత్ లోని ఏకైక క్రియాశీల అగ్నిపర్వతం.',
      ],
      memoryTricks: [
        {
          title: '8°, 9°, 10° Channels',
          trick: '8° (M-M) · 9° (M-L) · 10° (A-N)',
          breakdown: 'దక్షిణం నుండి ఉత్తరానికి క్రమంలో గుర్తుపెట్టుకోండి.',
        },
      ],
    },
  },
  {
    id: 'env-biodiversity-acts',
    subject: 'Environment',
    chapterCode: 'Env Ch. 01',
    referenceBook: 'Shankar IAS Ch. 9–12 · NCERT Biology Ch. 15',
    title: 'Protected Areas, Wildlife Act 1972 & Ramsar Wetlands',
    subtitle: 'National Parks vs Sanctuaries, WPA 2022 Schedules & Biosphere Reserves',
    exams: ['UPSC', 'APPSC_G1', 'APPSC_G2', 'TGPSC'],
    examMappings: {
      UPSC: 'Environment, Ecology & Geography',
      APPSC_G1: 'Science, Tech & Environment',
      APPSC_G2: 'Science & Technology',
      TGPSC: 'Science, Technology & Environment',
    },
    readMinutes: 6,
    highYieldTag: 'Prelims Hotspot',
    en: {
      summary:
        'India’s conservation architecture integrates the Wildlife Protection Act 1972 (amended 2022), Ramsar wetlands, Biosphere Reserves (MAB), and Project Tiger (1973).',
      bulletPoints: [
        'WPA Amendment 2022 rationalized 6 Schedules down to 4 Schedules (I & II highest protection, III plants, IV CITES specimens).',
        'National Parks afford stricter protection than Sanctuaries (no grazing or private rights permitted).',
        'Biosphere Reserves follow 3 zones: Core (no human activity), Buffer (research), Transition (sustainable settlements).',
        'India leads Asia in Ramsar Wetlands (including Kolleru Lake in AP and Chilika in Odisha).',
      ],
      memoryTricks: [
        {
          title: 'Environmental Acts Timeline',
          trick: '72 (Wildlife) -> 80 (Forest) -> 86 (Environment Umbrella) -> 2002 (Biodiversity)',
          breakdown: '1986 Environment Protection Act was enacted post-Bhopal Gas Tragedy.',
        },
      ],
    },
    te_en: {
      summary:
        'Wildlife Protection Act 1972 (2022 సవరణ), National Parks, Biosphere Reserves మరియు Ramsar చిత్తడి నేలలు.',
      bulletPoints: [
        'WPA Amendment 2022 ద్వారా 6 Schedules ను 4 Schedules కు తగ్గించారు.',
        'Biosphere Reserve లో 3 జోన్లు ఉంటాయి: Core, Buffer, Transition.',
        'ఆంధ్రప్రదేశ్ లోని కొల్లేరు సరస్సు ఒక Ramsar Site.',
      ],
      memoryTricks: [
        {
          title: 'పర్యావరణ చట్టాల కాలక్రమం',
          trick: '72 (వన్యప్రాణి) -> 80 (అటవీ) -> 86 (పర్యావరణ) -> 2002 (జీవవైవిధ్య)',
          breakdown: '1986 EPA చట్టాన్ని భోపాల్ ఘటన తర్వాత తెచ్చారు.',
        },
      ],
    },
  },
  {
    id: 'env-climate-treaties',
    subject: 'Environment',
    chapterCode: 'Env Ch. 02',
    referenceBook: 'Shankar IAS Ch. 17–22 · UNFCCC COP Updates',
    title: 'Climate Conventions, COP Summits & Carbon Markets',
    subtitle: 'Rio Earth Summit 1992, Kyoto, Paris Agreement, Panchamrit & Kigali',
    exams: ['UPSC'],
    examMappings: {
      UPSC: 'Environment, Ecology & Geography',
    },
    readMinutes: 6,
    highYieldTag: 'High Yield',
    en: {
      summary:
        'Global environmental governance from the 1992 Rio Earth Summit to Paris (2015), India’s Net-Zero 2070 Panchamrit targets, and UNFCCC climate finance.',
      bulletPoints: [
        '1992 Rio Earth Summit birthed 3 Rio Conventions: UNFCCC (Climate), CBD (Biodiversity), and UNCCD (Desertification).',
        'Montreal Protocol (1987) phases out CFCs; Kigali Amendment (2016) phases down HFCs.',
        'India’s Panchamrit: 500 GW non-fossil capacity by 2030, 50% renewable energy share by 2030, 45% emission intensity cut, Net-Zero by 2070.',
        'EU Carbon Border Adjustment Mechanism (CBAM) imposes carbon tariffs on steel and cement imports.',
      ],
      memoryTricks: [
        {
          title: 'Protocols Comparison',
          trick: 'Montreal (Ozone) · Kyoto (GHG) · Cartagena (GMO) · Nagoya (Genetic Benefits)',
          breakdown: 'Cartagena and Nagoya both belong under CBD.',
        },
      ],
    },
    te_en: {
      summary:
        '1992 రియో సమ్మిట్, పారిస్ ఒప్పందం, భారత పంచామృత్ (Net-Zero 2070) మరియు అంతర్జాతీయ ప్రోటోకాల్స్.',
      bulletPoints: [
        'Rio 1992 ఒప్పందాలు: UNFCCC, CBD, UNCCD.',
        'Montreal Protocol (ఓజోన్ రక్షణ), Kigali Amendment (HFCs తగ్గింపు).',
        'భారత్ 2070 నాటికి Net-Zero లక్ష్యాన్ని ప్రకటించింది.',
      ],
      memoryTricks: [
        {
          title: 'ప్రోటోకాల్స్ కోడ్',
          trick: 'Montreal (Ozone) · Kyoto (GHG) · Cartagena (GMO) · Nagoya (Bio)',
          breakdown: 'Cartagena, Nagoya రెండూ CBD కిందకు వస్తాయి.',
        },
      ],
    },
  },

  // ===========================================================================
  // SCIENCE & TECH
  // ===========================================================================
  {
    id: 'science-biotech-ai',
    subject: 'Science & Tech',
    chapterCode: 'S&T Ch. 01',
    referenceBook: 'NCERT Class XII Biology Ch. 11–12 · PIB S&T',
    title: 'CRISPR Gene Editing, CAR-T, IndiaAI & Quantum Mission',
    subtitle: 'DNA vs RNA, Cas9, NexCAR19, Semiconductor & Deep-Tech Missions',
    exams: ['UPSC', 'APPSC_G1', 'APPSC_G2', 'TGPSC'],
    examMappings: {
      UPSC: 'Science & Technology',
      APPSC_G1: 'Science, Tech & Environment',
      APPSC_G2: 'Science & Technology',
      TGPSC: 'Science, Technology & Environment',
    },
    readMinutes: 6,
    highYieldTag: 'Tech Core',
    en: {
      summary:
        'Frontier technologies tested in UPSC & APPSC: CRISPR-Cas9 gene scissors, indigenous CAR-T therapy (NexCAR19), IndiaAI, and National Quantum Mission.',
      bulletPoints: [
        'CRISPR-Cas9 uses guide RNA (gRNA) to locate target DNA and Cas9 enzyme ("molecular scissors") to make a precise double-strand cut.',
        'India approved indigenous CAR-T Cell Therapy (NexCAR19, developed by IIT Bombay & Tata Memorial) for blood cancers.',
        'National Quantum Mission (2023–31) targets 50–1,000 physical qubits across 4 thematic hubs.',
        'IndiaAI Mission (10,000+ GPU compute infrastructure) and India Semiconductor Mission drive deep-tech sovereignty.',
      ],
      memoryTricks: [
        {
          title: 'DNA vs RNA Bases',
          trick: 'A-T / G-C in DNA · A-U / G-C in RNA (Uracil replaces Thymine)',
          breakdown: 'mRNA acts as a temporary blueprint without altering host DNA.',
        },
      ],
    },
    te_en: {
      summary:
        'UPSC & APPSC లలో అడిగే ఆధునిక టెక్నాలజీ: CRISPR-Cas9, NexCAR19, Quantum & IndiaAI Missions.',
      bulletPoints: [
        'CRISPR-Cas9: Guide RNA సహాయంతో Cas9 ఎంజైమ్ ద్వారా DNA లో మార్పులు చేస్తారు.',
        'NexCAR19: IIT Bombay & Tata Memorial అభివృద్ధి చేసిన తొలి స్వదేశీ CAR-T చికిత్స.',
        'National Quantum Mission (2023–31): 50–1,000 qubits కంప్యూటర్ల అభివృద్ధి లక్ష్యం.',
      ],
      memoryTricks: [
        {
          title: 'DNA vs RNA తేడా',
          trick: 'DNA లో Thymine (T) · RNA లో Uracil (U)',
          breakdown: 'మిగిలిన A, G, C బేస్ లు రెండింటిలోనూ ఉంటాయి.',
        },
      ],
    },
  },
  {
    id: 'science-space-defence',
    subject: 'Science & Tech',
    chapterCode: 'S&T Ch. 02',
    referenceBook: 'ISRO Annual Report · DRDO PIB Releases',
    title: 'ISRO Space Missions, Launchers & Defence Tech',
    subtitle: 'PSLV, GSLV, LVM3, Chandrayaan-3, Aditya-L1, Gaganyaan & Missiles',
    exams: ['UPSC', 'APPSC_G2', 'TGPSC'],
    examMappings: {
      UPSC: 'Science & Technology',
      APPSC_G2: 'Science & Technology',
      TGPSC: 'Science, Technology & Environment',
    },
    readMinutes: 5,
    highYieldTag: 'Space & Defence',
    en: {
      summary:
        'Evolution of ISRO launch vehicles (SLV -> PSLV -> GSLV -> LVM3 -> SSLV), deep-space observatories, Gaganyaan human spaceflight, and DRDO ballistic/cruise systems.',
      bulletPoints: [
        'Chandrayaan-3 soft-landed near the lunar south pole ("Shiv Shakti Point") on 23 August 2023 (National Space Day).',
        'Aditya-L1 orbits Lagrange Point L1 (1.5 million km from Earth) studying solar corona via VELC and SUIT.',
        'XPoSat made India the 2nd country after USA to deploy a dedicated X-ray polarimetry space observatory.',
        'DRDO Agni series (ballistic, surface-to-surface) vs BrahMos (supersonic cruise missile, Mach 2.8–3, joint India-Russia venture).',
      ],
      memoryTricks: [
        {
          title: 'ISRO Vehicle Fuel Stages',
          trick: 'PSLV = 4 Stages (S-L-S-L) · GSLV/LVM3 = 3 Stages (Solid, Liquid, Cryogenic)',
          breakdown: 'Cryogenic upper stage uses Liquid Oxygen (LOX) and Liquid Hydrogen (LH2).',
        },
      ],
    },
    te_en: {
      summary:
        'ISRO రాకెట్లు (PSLV, GSLV, LVM3), చంద్రయాన్-3, ఆదిత్య-L1 మరియు DRDO క్షిపణి వ్యవస్థలు.',
      bulletPoints: [
        'August 23 (చంద్రయాన్-3 దిగిన రోజు) ను National Space Day గా జరుపుకుంటారు.',
        'Aditya-L1: భూమి నుండి 1.5 million km దూరంలోని L1 పాయింట్ వద్ద సూర్యుడిని అధ్యయనం చేస్తోంది.',
        'XPoSat ద్వారా X-ray polarimetry ప్రయోగం చేసిన 2వ దేశంగా భారత్ నిలిచింది.',
      ],
      memoryTricks: [
        {
          title: 'PSLV vs LVM3 దశలు',
          trick: 'PSLV = 4 Stages · LVM3 = 3 Stages (3వ దశ Cryogenic)',
          breakdown: 'Cryogenic లో Liquid Oxygen + Liquid Hydrogen వాడతారు.',
        },
      ],
    },
  },
  {
    id: 'science-vitamins',
    subject: 'General Science',
    chapterCode: 'Sci Ch. 01',
    referenceBook: 'NCERT Class VI–X Science · Lucent General Science',
    title: 'Vitamins, Human Diseases, SI Units & Alloys',
    subtitle: 'Chemical Names, Deficiency Disorders, Alloys & High-Yield RRB/SSC GK',
    exams: ['SSC_CGL', 'RRB_NTPC'],
    examMappings: {
      SSC_CGL: 'General Awareness (Static GK & Current)',
      RRB_NTPC: 'General Awareness & Current Affairs',
    },
    readMinutes: 5,
    highYieldTag: 'SSC / RRB Core',
    en: {
      summary:
        'Guaranteed objective General Science marks in RRB NTPC and SSC CGL covering vitamins, human physiology, SI units, and common alloys.',
      bulletPoints: [
        'Fat-soluble vitamins: A (Retinol), D (Calciferol), E (Tocopherol), K (Phylloquinone). Water-soluble: B-complex and C (Ascorbic Acid).',
        'Vitamin B12 (Cyanocobalamin) contains Cobalt metal; deficiency causes Pernicious Anaemia.',
        'Key Alloys: Brass (Copper + Zinc), Bronze (Copper + Tin), Solder (Lead + Tin), Stainless Steel (Iron + Chromium + Nickel + Carbon).',
        'SI Units: Force (Newton), Pressure (Pascal), Frequency (Hertz), Electric Charge (Coulomb), Resistance (Ohm).',
      ],
      memoryTricks: [
        {
          title: 'Brass vs Bronze Confusion Buster',
          trick: 'BraSS has Z (Copper + Zinc) · BronZe has NO Z (Copper + Tin)',
          breakdown: 'Notice the letter Z switches sides — Brass = Cu + Zn, Bronze = Cu + Sn!',
        },
      ],
    },
    te_en: {
      summary:
        'RRB NTPC & SSC CGL పరీక్షల్లో ఖచ్చితంగా అడిగే విటమిన్లు, వ్యాధులు, SI యూనిట్లు & మిశ్రమ లోహాలు.',
      bulletPoints: [
        'కొవ్వులో కరిగేవి: A, D, E, K. నీటిలో కరిగేవి: B & C.',
        'Vitamin B12 లో Cobalt ఉంటుంది (లోపం వల్ల Pernicious Anaemia).',
        'Brass = రాగి + జింక్; Bronze = రాగి + తగరం (Tin).',
      ],
      memoryTricks: [
        {
          title: 'కొవ్వులో కరిగే విటమిన్లు',
          trick: 'KEDA (కీడా)',
          breakdown: 'K, E, D, A కొవ్వులో కరుగుతాయి.',
        },
      ],
    },
  },

  // ===========================================================================
  // RRB STATIC GK & APPSC MENTAL ABILITY
  // ===========================================================================
  {
    id: 'rrb-railways-static-gk',
    subject: 'Railways & Static GK',
    chapterCode: 'RRB GK Ch. 01',
    referenceBook: 'RRB NTPC Official GA Syllabus · Indian Railways Compendium',
    title: 'Indian Railways Zones, UNESCO Sites & Static GK',
    subtitle: '18 Railway Zones & HQs, First Trains, Folk Dances, Awards & Books',
    exams: ['RRB_NTPC'],
    examMappings: {
      RRB_NTPC: 'General Awareness & Current Affairs',
    },
    readMinutes: 6,
    highYieldTag: 'RRB NTPC Exclusive',
    en: {
      summary:
        'High-frequency RRB NTPC CBT-1 & CBT-2 static General Awareness covering Indian Railways zones, headquarters, production units, UNESCO heritage sites, and national awards.',
      bulletPoints: [
        'First passenger train in India ran on 16 April 1853 between Bombay (Bori Bunder) and Thane (34 km) during Lord Dalhousie’s tenure.',
        '18 Railway Zones including South Coast Railway (Visakhapatnam HQ), South Central (Secunderabad), Northern (New Delhi), Western (Mumbai Churchgate).',
        'Production Units: Chittaranjan Locomotive Works (WB), Integral Coach Factory (Chennai - Vande Bharat), Rail Coach Factory (Kapurthala).',
        'UNESCO World Heritage Sites in India (43 total) include Dholavira, Ramappa Temple (Telangana), Santiniketan, Hoysala Temples, and Moidams (Assam).',
      ],
      memoryTricks: [
        {
          title: '3 Railway Gauge Widths',
          trick: 'Broad = 1.676 m · Metre = 1.000 m · Narrow = 0.762 m / 0.610 m',
          breakdown: 'Project Unigauge aims to convert India’s rail network to uniform Broad Gauge.',
        },
      ],
    },
    te_en: {
      summary:
        'RRB NTPC CBT-1 & CBT-2 లలో ఎక్కువగా అడిగే రైల్వే జోన్లు, హెడ్ క్వార్టర్స్ మరియు UNESCO వారసత్వ కట్టడాలు.',
      bulletPoints: [
        'భారత్ లో మొదటి రైలు April 16, 1853 న బొంబాయి నుండి థానే వరకు (34 km) నడిచింది.',
        'దక్షిణ మధ్య రైల్వే HQ = సికింద్రాబాద్; దక్షిణ కోస్తా రైల్వే HQ = విశాఖపట్నం.',
        'ICF చెన్నైలో వందే భారత్ కోచ్ లు తయారవుతాయి.',
      ],
      memoryTricks: [
        {
          title: 'రైల్వే గేజ్ వెడల్పులు',
          trick: 'Broad (1.676m) · Metre (1.0m) · Narrow (0.762m)',
          breakdown: 'దేశంలో అత్యధిక భాగం Broad Gauge ఉంది.',
        },
      ],
    },
  },
  {
    id: 'mental-ability-data',
    subject: 'General Mental Ability',
    chapterCode: 'APPSC MA Ch. 01',
    referenceBook: 'APPSC Group 1 Paper-II Mental Ability PYQs',
    title: 'Analytical Reasoning, Number Series & Data Interpretation',
    subtitle: 'APPSC Group 1 Prelims Paper-II Logical & Quantitative Problem Solving',
    exams: ['APPSC_G1'],
    examMappings: {
      APPSC_G1: 'General Mental Ability & Current Affairs',
    },
    readMinutes: 5,
    highYieldTag: 'APPSC Paper II',
    en: {
      summary:
        'Covers Section A of APPSC Group 1 Prelims Paper-II: number/letter series, coding, clocks/calendars, statements-assumptions, and tabular Data Interpretation.',
      bulletPoints: [
        'Number Series Ladder: Always check prime gaps, n² ± n, n³ ± n, and alternating dual-series before assuming complex ratios.',
        'Calendar Odd Days: 100 years = 5 odd days, 200 years = 3, 300 years = 1, 400 years = 0 odd days.',
        'Clock Angle Formula: |30H − 5.5M| degrees between hour and minute hands at H:M.',
        'Tabular DI Speed Tip: Express growth ratios via benchmark % (10%, 5%, 1%) instead of long division.',
      ],
      memoryTricks: [
        {
          title: 'Century Odd Days Code',
          trick: '5 - 3 - 1 - 0 (for 100, 200, 300, 400 years)',
          breakdown: 'A century year is a leap year ONLY if divisible by 400 (e.g., 2000 yes, 1900 no).',
        },
      ],
    },
    te_en: {
      summary:
        'APPSC Group 1 Prelims Paper-II లోని Mental Ability: నంబర్ సిరీస్, క్లాక్స్, క్యాలెండర్స్ మరియు Data Interpretation.',
      bulletPoints: [
        '100 ఏళ్లకు 5 odd days, 400 ఏళ్లకు 0 odd days ఉంటాయి.',
        'గడియారం ముల్లుల మధ్య కోణం: |30H − 5.5M|.',
        'DI లెక్కల్లో సులభమైన 10%, 5%, 1% అంచనా పద్ధతి వాడాలి.',
      ],
      memoryTricks: [
        {
          title: 'శతాబ్దపు Odd Days కోడ్',
          trick: '5 - 3 - 1 - 0',
          breakdown: '100(5), 200(3), 300(1), 400(0) odd days.',
        },
      ],
    },
  },

  // ===========================================================================
  // QUANTITATIVE APTITUDE, MATHEMATICS & REASONING (SSC CGL, RRB NTPC, IBPS PO)
  // ===========================================================================
  {
    id: 'quant-arithmetic-ratios',
    subject: 'Quantitative Aptitude',
    chapterCode: 'Quant Ch. 01',
    referenceBook: 'Kiran SSC / RRB PYQs · R.S. Aggarwal Arithmetic',
    title: 'Percentage-Fraction, Profit-Loss & SI/CI Shortcuts',
    subtitle: 'Reciprocal Tables, Successive Change, Dishonest Dealer & CI Trees',
    exams: ['SSC_CGL', 'RRB_NTPC'],
    examMappings: {
      SSC_CGL: 'Quantitative Aptitude',
      RRB_NTPC: 'Mathematics',
    },
    readMinutes: 6,
    highYieldTag: 'High Scoring',
    en: {
      summary:
        'High-speed arithmetic techniques for SSC CGL & RRB NTPC combining percentage-fraction conversions, markup/discount ratios, and 2/3-year compound interest formulas.',
      bulletPoints: [
        'Key Fractions: 1/6 = 16.66%, 1/7 = 14.28%, 1/8 = 12.5%, 1/9 = 11.11%, 1/11 = 9.09%, 1/12 = 8.33%, 3/8 = 37.5%.',
        'Successive % Change: Net % = a + b + (ab / 100). If price rises by x%, consumption drops by x/(100+x) × 100%.',
        'CP to MP Direct Ratio: CP / MP = (100 − Discount%) / (100 + Profit%).',
        '2-Year CI − SI Difference = P × (R / 100)²; 3-Year Difference = P × (R / 100)² × (300 + R) / 100.',
      ],
      memoryTricks: [
        {
          title: '1/9 vs 1/11 Confusion Buster',
          trick: '9 carries 11s (1/9 = 11.11%); 11 carries 9s (1/11 = 09.09%)',
          breakdown: 'Mirror digits make instant percentage-to-fraction conversion effortless.',
        },
      ],
    },
    te_en: {
      summary:
        'SSC CGL & RRB NTPC పరీక్షల్లో వేగంగా లెక్కలు చేయడానికి Percentage-Fraction, Profit-Loss & SI/CI షార్ట్‌కట్స్.',
      bulletPoints: [
        'Fractions: 1/6 = 16.66%, 1/7 = 14.28%, 1/8 = 12.5%, 1/9 = 11.11%, 1/11 = 9.09%.',
        'CP / MP = (100 − Discount%) / (100 + Profit%).',
        '2 ఏళ్ల CI − SI తేడా = P × (R / 100)².',
      ],
      memoryTricks: [
        {
          title: '1/9 vs 1/11 ట్రిక్',
          trick: '9 వస్తే 11 (11.11%) · 11 వస్తే 9 (9.09%)',
          breakdown: 'ఈ టేబుల్ తో డిస్కౌంట్ & ప్రాఫిట్ లెక్కలు సెకన్లలో అవుతాయి.',
        },
      ],
    },
  },
  {
    id: 'quant-time-speed',
    subject: 'Quantitative Aptitude',
    chapterCode: 'Quant Ch. 02',
    referenceBook: 'SSC & RRB Arithmetic PYQ Compendium',
    title: 'Time & Work, Pipes-Cisterns & Relative Speed',
    subtitle: 'LCM Efficiency Method, MDH Formula, Trains & Boat-Stream',
    exams: ['SSC_CGL', 'RRB_NTPC'],
    examMappings: {
      SSC_CGL: 'Quantitative Aptitude',
      RRB_NTPC: 'Mathematics',
    },
    readMinutes: 5,
    highYieldTag: 'SSC / RRB Core',
    en: {
      summary:
        'Master the LCM Total-Work framework, Man-Days-Hours proportionality, km/h to m/s conversions, and train/boat-stream problems.',
      bulletPoints: [
        'MDH Formula: (M₁ × D₁ × H₁) / W₁ = (M₂ × D₂ × H₂) / W₂.',
        'Speed Conversion: Multiply km/h by 5/18 to get m/s; multiply m/s by 18/5 to get km/h.',
        'Equal-Distance Average Speed = (2 × S₁ × S₂) / (S₁ + S₂) (Harmonic Mean).',
        'Boats & Streams: Speed in still water = (Downstream + Upstream) / 2; Stream speed = (Downstream − Upstream) / 2.',
      ],
      memoryTricks: [
        {
          title: '5/18 vs 18/5 Direction',
          trick: 'Going to SMALL unit (m/s) -> SMALL numerator (5/18)',
          breakdown: 'Going to BIG unit (km/h) -> BIG numerator (18/5).',
        },
      ],
    },
    te_en: {
      summary:
        'Time & Work (LCM method), Trains, Speed-Distance మరియు Boat-Stream సూత్రాలు.',
      bulletPoints: [
        'MDH సూత్రం: (M₁ × D₁ × H₁) / W₁ = (M₂ × D₂ × H₂) / W₂.',
        'km/h నుండి m/s కి మార్చడానికి 5/18 తో గుణించాలి.',
        'సమాన దూరాలకు సగటు వేగం = 2xy / (x + y).',
      ],
      memoryTricks: [
        {
          title: '5/18 ఎప్పుడు గుణించాలి?',
          trick: 'చిన్న యూనిట్ (m/s) కావాలంటే పైన చిన్న సంఖ్య (5/18)',
          breakdown: 'పెద్ద యూనిట్ (km/h) కావాలంటే పైన పెద్ద సంఖ్య (18/5).',
        },
      ],
    },
  },
  {
    id: 'quant-adv-geometry',
    subject: 'Quantitative Aptitude',
    chapterCode: 'Quant Ch. 03',
    referenceBook: 'SSC CGL Tier I & II Advanced Math PYQs',
    title: 'Trigonometry, Algebra, Geometry & 3D Mensuration',
    subtitle: 'Identities, Symmetric Algebra, Circle Chords & Frustum/Prism Volumes',
    exams: ['SSC_CGL'],
    examMappings: {
      SSC_CGL: 'Quantitative Aptitude',
    },
    readMinutes: 7,
    highYieldTag: 'SSC CGL Tier II',
    en: {
      summary:
        'Exclusive Advanced Mathematics section for SSC CGL Tier I & Tier II: trigonometric identities, algebraic reciprocals, triangle centres, circle tangents, and 3D solids.',
      bulletPoints: [
        'Algebra: If x + 1/x = k, then x² + 1/x² = k² − 2 and x³ + 1/x³ = k³ − 3k; a³ + b³ + c³ − 3abc = ½(a+b+c)[(a−b)²+(b−c)²+(c−a)²].',
        'Trigonometry: sec²θ − tan²θ = 1 ⇒ (secθ + tanθ)(secθ − tanθ) = 1 (reciprocals); max/min of a·sinθ + b·cosθ = ±√(a² + b²).',
        'Geometry: Alternate Segment Theorem (angle between tangent and chord = angle in alternate segment); PT² = PA × PB (secant-tangent).',
        'Mensuration 3D: Cone Volume = ⅓πr²h; Sphere = 4/3πr³; Frustum Volume = ⅓πh(R² + r² + Rr).',
      ],
      memoryTricks: [
        {
          title: 'Triangle Centres Angle Rule',
          trick: 'Incentre ∠BIC = 90° + A/2 · Circumcentre ∠BOC = 2A · Orthocentre = 180° − A',
          breakdown: 'Exterior angle bisectors meet at Excentre: ∠BEC = 90° − A/2.',
        },
      ],
    },
    te_en: {
      summary:
        'SSC CGL Tier-I & Tier-II లో అడిగే Advanced Math: Algebra, Trigonometry, Geometry & Mensuration.',
      bulletPoints: [
        'Algebra: x + 1/x = k అయితే x² + 1/x² = k² − 2, x³ + 1/x³ = k³ − 3k.',
        'Trigonometry: secθ + tanθ = p అయితే secθ − tanθ = 1/p.',
        'Geometry: PT² = PA × PB; Incentre కోణం = 90° + A/2.',
      ],
      memoryTricks: [
        {
          title: 'Triangle Centres కోణాలు',
          trick: 'I = 90 + A/2 · O (Circum) = 2A · H (Ortho) = 180 − A',
          breakdown: 'SSC CGL లో ఈ 3 కోణాల సూత్రాలపై ప్రతి షిఫ్ట్ లో ప్రశ్నలు వస్తాయి.',
        },
      ],
    },
  },
  {
    id: 'reasoning-verbal-nonverbal',
    subject: 'General Intelligence & Reasoning',
    chapterCode: 'Reas Ch. 01',
    referenceBook: 'SSC CGL & RRB NTPC Reasoning PYQs',
    title: 'Syllogism, Coding-Decoding & Number Series',
    subtitle: 'Alphabet Opposite Pairs, EJOTY, Difference Trees & Either-Or Rules',
    exams: ['SSC_CGL', 'RRB_NTPC'],
    examMappings: {
      SSC_CGL: 'General Intelligence & Reasoning',
      RRB_NTPC: 'General Intelligence & Reasoning',
    },
    readMinutes: 5,
    highYieldTag: 'Full-Marks Zone',
    en: {
      summary:
        'High-accuracy reasoning frameworks for SSC CGL & RRB NTPC: positional letter arithmetic, syllogism complementary pairs, and multi-tier number series.',
      bulletPoints: [
        'Opposite Letter Pairs sum to 27: A-Z (Azad), B-Y (Boy), C-X (Crux), D-W (Dew), E-V (Even), F-U (Fu), G-T (GT Road), H-S, I-R, J-Q, K-P, L-O, M-N.',
        'Syllogism "Either-Or" Conditions: Both conclusions individually false + same subject-predicate elements + complementary pair (Some + No OR All + Some Not).',
        'Number Series Order: First check squares/cubes (n² ± n), then step-difference (1st & 2nd layer), then prime/alternating patterns.',
      ],
      memoryTricks: [
        {
          title: 'Alphabet Positions in Seconds',
          trick: 'EJOTY = 5 · 10 · 15 · 20 · 25 (Opposite Sum = 27)',
          breakdown: 'Quickly jump from E(5), J(10), O(15), T(20), Y(25) to any alphabet position.',
        },
      ],
    },
    te_en: {
      summary:
        'SSC & RRB రీజనింగ్ లో 100% స్కోర్ చేయడానికి Coding-Decoding, EJOTY & Syllogism ట్రిక్స్.',
      bulletPoints: [
        'వ్యతిరేక అక్షరాల మొత్తం ఎప్పుడూ 27 ఉంటుంది (A=1, Z=26 -> 1+26=27).',
        'Syllogism Either-Or నియమం: రెండూ తప్పు అయి, ఒకటి Positive + ఒకటి Negative ఉండాలి.',
      ],
      memoryTricks: [
        {
          title: 'అక్షరాల స్థానాలు',
          trick: 'EJOTY = 5 · 10 · 15 · 20 · 25',
          breakdown: 'దీని ద్వారా ఏ అక్షరం సంఖ్యనైనా సెకనులో చెప్పవచ్చు.',
        },
      ],
    },
  },
  {
    id: 'reasoning-seating-dice',
    subject: 'General Intelligence & Reasoning',
    chapterCode: 'Reas Ch. 02',
    referenceBook: 'SSC & RRB Non-Verbal & Analytical Reasoning',
    title: 'Sitting Arrangement, Dice, Cubes & Venn Diagrams',
    subtitle: 'Opposite-Face Dice Rules, Blood Relations & Mirror/Paper Folding',
    exams: ['SSC_CGL', 'RRB_NTPC'],
    examMappings: {
      SSC_CGL: 'General Intelligence & Reasoning',
      RRB_NTPC: 'General Intelligence & Reasoning',
    },
    readMinutes: 5,
    highYieldTag: 'Quick Solve',
    en: {
      summary:
        'Visual & logical reasoning shortcuts for standard vs open dice, counting triangles/squares, blood-relation trees, and linear/circular seating.',
      bulletPoints: [
        'One-Common-Face Dice Rule: Start from the common number and list faces clockwise in both dice — aligned numbers are opposite.',
        'Two-Common-Faces Rule: The remaining two uncommon faces are opposite to each other.',
        'Cube Painted All Sides (n × n × n): 3-face painted = always 8 (corners); 2-face = 12(n−2); 1-face = 6(n−2)²; 0-face = (n−2)³.',
      ],
      memoryTricks: [
        {
          title: 'Mirror vs Water Image Rule',
          trick: 'Mirror flips Left <-> Right · Water flips Top <-> Bottom',
          breakdown: 'For clock mirror time: subtract from 11:60 (or 23:60); for water time: subtract from 18:30.',
        },
      ],
    },
    te_en: {
      summary:
        'పాచికలు (Dice), క్యూబ్స్, రక్త సంబంధాలు & సిట్టింగ్ అరేంజ్‌మెంట్ సులభ సూత్రాలు.',
      bulletPoints: [
        'ఒకే సంఖ్య కామన్ గా ఉంటే Clockwise లో రాసి ఎదురెదురు ముఖాలు కనుక్కోవచ్చు.',
        'Clock Mirror Time = 11:60 నుండి తీసివేయండి; Water Time = 18:30 నుండి తీసివేయండి.',
      ],
      memoryTricks: [
        {
          title: 'Painted Cube Formula',
          trick: '3-face = 8 · 2-face = 12(n−2) · 1-face = 6(n−2)²',
          breakdown: '0-face (లోపలి భాగం) = (n−2)³.',
        },
      ],
    },
  },

  // ===========================================================================
  // IBPS PO QUANTITATIVE APTITUDE & REASONING ABILITY
  // ===========================================================================
  {
    id: 'ibps-di-caselets',
    subject: 'Quantitative Aptitude',
    chapterCode: 'IBPS Quant Ch. 01',
    referenceBook: 'IBPS PO Prelims & Mains Data Analysis PYQs',
    title: 'Data Interpretation: Bar, Pie, Missing & Caselets',
    subtitle: 'Percentage Growth, Ratio-Weighted Averages & Mains Caselet Tables',
    exams: ['IBPS_PO'],
    examMappings: {
      IBPS_PO: 'Quantitative Aptitude',
    },
    readMinutes: 6,
    highYieldTag: 'IBPS PO Mains Core',
    en: {
      summary:
        'Data Interpretation dominates IBPS PO Prelims and accounts for ~75% of Mains Data Analysis & Interpretation using multi-variable caselets and missing tables.',
      bulletPoints: [
        'Pie Chart Degree-to-Percent: 360° = 100%, so 18° = 5% and 3.6° = 1% (convert degrees before multiplying totals).',
        'Missing DI Table Strategy: Fill totals column-wise first using given percentage/ratio clues before attempting Q1.',
        'Income-Expenditure DI: Profit% = [(Income − Expenditure) / Expenditure] × 100 — watch whether base is Expenditure or Income!',
        'Venn-Diagram Caselets: Break 3-circle surveys into Only-A, Only-AB, and All-Three cells cleanly.',
      ],
      memoryTricks: [
        {
          title: 'Pie Chart Degree Conversion',
          trick: '3.6° = 1% · 18° = 5% · 36° = 10% · 72° = 20%',
          breakdown: 'Divide any pie-chart degree by 3.6 to get its exact percentage immediately.',
        },
      ],
    },
    te_en: {
      summary:
        'IBPS PO Prelims & Mains లలో అత్యధిక మార్కులు తెచ్చే Data Interpretation & Caselets.',
      bulletPoints: [
        'Pie Chart: 3.6° = 1%, 18° = 5%, 36° = 10%.',
        'Profit% = [(Income − Expenditure) / Expenditure] × 100.',
        'Caselets ను ముందు Table లేదా Venn Diagram లోకి మార్చుకుంటే తప్పులు రావు.',
      ],
      memoryTricks: [
        {
          title: 'Pie Chart కోణం నుండి %',
          trick: 'Degrees ÷ 3.6 = Percentage',
          breakdown: '72° ÷ 3.6 = 20%.',
        },
      ],
    },
  },
  {
    id: 'ibps-speed-math',
    subject: 'Quantitative Aptitude',
    chapterCode: 'IBPS Quant Ch. 02',
    referenceBook: 'IBPS PO Prelims Speed Math & Arithmetic PYQs',
    title: 'Quadratic Equations, Number Series & Word Problems',
    subtitle: 'Sign-Rule Root Comparison, Wrong-Number Series & Mixtures/Partnerships',
    exams: ['IBPS_PO'],
    examMappings: {
      IBPS_PO: 'Quantitative Aptitude',
    },
    readMinutes: 5,
    highYieldTag: 'Prelims Speed Booster',
    en: {
      summary:
        'Score 15+ marks in under 7 minutes in IBPS PO Prelims using quadratic sign tables, wrong-number series checks, and alligation arithmetic.',
      bulletPoints: [
        'Quadratic Sign Rule (ax² + bx + c = 0): If signs of (b, c) are (+, +) -> roots (−, −); (−, +) -> roots (+, +); (+, −) -> bigger root −; (−, −) -> bigger root +.',
        'CND Instant Trap: Whenever constant term c is negative in BOTH equations, relationship is immediately "Cannot be Determined" (each has one + and one − root)!',
        'Alligation Cross: Cheaper vs Dearer ratio = (Dearer − Mean) : (Mean − Cheaper).',
      ],
      memoryTricks: [
        {
          title: 'Instant Quadratic CND Shortcut',
          trick: 'Both Constant Terms Negative (-c₁ and -c₂) => Instant CND!',
          breakdown: 'Zero calculation needed — each equation produces one positive and one negative root, so cross-comparison always yields both > and <.',
        },
      ],
    },
    te_en: {
      summary:
        'IBPS PO Prelims లో వేగంగా మార్కులు సాధించే Quadratic Equations, Wrong-Number Series & Alligation ట్రిక్స్.',
      bulletPoints: [
        'రెండు సమీకరణాల్లో constant c రుణాత్మకంగా (Negative) ఉంటే సమాధానం వెంటనే CND అవుతుంది.',
        'Alligation సూత్రం: నిష్పత్తి = (Dearer − Mean) : (Mean − Cheaper).',
      ],
      memoryTricks: [
        {
          title: 'Quadratic CND షార్ట్‌కట్',
          trick: 'Both c < 0 => Zero calculation CND',
          breakdown: 'దీనివల్ల పరీక్షలో 30 సెకన్లు ఆదా అవుతాయి.',
        },
      ],
    },
  },
  {
    id: 'ibps-puzzles-seating',
    subject: 'Reasoning Ability',
    chapterCode: 'IBPS Reas Ch. 01',
    referenceBook: 'IBPS PO Prelims & Mains Puzzle Compendium',
    title: 'Floor, Box & Circular Seating Puzzles',
    subtitle: '2-Variable Mains Puzzles, Vacant-Floor Traps & Uncertain Linear Rows',
    exams: ['IBPS_PO'],
    examMappings: {
      IBPS_PO: 'Reasoning Ability',
    },
    readMinutes: 6,
    highYieldTag: '65% of IBPS Reasoning',
    en: {
      summary:
        'Puzzles and Seating Arrangements constitute 60–70% of IBPS PO Reasoning in both Prelims and Mains, testing structured parallel-case elimination.',
      bulletPoints: [
        'Always anchor the most connected entity first (e.g., someone with fixed floor number or exact left/right neighbor count).',
        'Draw maximum 2 parallel possibilities immediately rather than re-reading clues repeatedly; strike off contradictions early.',
        'Vacant-Floor Trap: Notice whether "3 floors between A and B" vs "3 persons live between A and B" is stated when a floor is vacant!',
        'Uncertain Linear Rows: Count ends using "Sits 3rd from extreme left" clues before locking middle gaps.',
      ],
      memoryTricks: [
        {
          title: 'Circular Facing Direction Rule',
          trick: 'Facing Centre: Right = Anti-clockwise · Facing Outside: Right = Clockwise',
          breakdown: 'Inside/Outside mixed seating takes half the time if you mark arrow directions before placing clues.',
        },
      ],
    },
    te_en: {
      summary:
        'IBPS PO రీజనింగ్ లో 65% మార్కులు వచ్చే Floor, Box & Circular Seating Puzzles సాధన విధానం.',
      bulletPoints: [
        'ముందుగా ఎక్కువ clues ఉన్న వ్యక్తితో ప్రారంభించి గరిష్టంగా 2 possibilities వేసుకోవాలి.',
        'Vacant Floor ఉన్నప్పుడు "3 floors between" vs "3 persons between" తేడా జాగ్రత్తగా చూడాలి.',
      ],
      memoryTricks: [
        {
          title: 'Circular Seating Right/Left',
          trick: 'Centre వైపు = Anti-clockwise కుడి · బయటికి = Clockwise కుడి',
          breakdown: 'బాణపు గుర్తులు వేసుకుని చేస్తే గందరగోళం ఉండదు.',
        },
      ],
    },
  },
  {
    id: 'ibps-syllogism-inequality',
    subject: 'Reasoning Ability',
    chapterCode: 'IBPS Reas Ch. 02',
    referenceBook: 'IBPS PO Mains Reasoning · Logical & Input-Output',
    title: 'Coded Inequalities, "Only a Few" Syllogisms & Input-Output',
    subtitle: 'Magic Box Inequality, Possibility Diagrams & Step-by-Step Shifting',
    exams: ['IBPS_PO'],
    examMappings: {
      IBPS_PO: 'Reasoning Ability',
    },
    readMinutes: 5,
    highYieldTag: 'IBPS Mains Core',
    en: {
      summary:
        'Essential non-puzzle scoring topics in IBPS PO: coded inequality gates, "Only a few" syllogisms, machine input-output, and critical reasoning (assumptions/inference).',
      bulletPoints: [
        '"Only a few A are B" implies BOTH "Some A are B" AND "Some A are NOT B" — therefore "All A can be B" is strictly FALSE, though "All B can be A" is TRUE.',
        '"Only A is B" translates strictly to "All B are A" where B cannot have any positive relation with anything outside A.',
        'Inequality Priority: Strict (>, <) overrides Inclusive (>=, <=) overrides (=). Opposing signs (> and <) break the chain.',
      ],
      memoryTricks: [
        {
          title: '"Only a Few" Double Arrow Rule',
          trick: 'Only a few A are B = Some A are B (+) AND Some A are NOT B (−)',
          breakdown: 'All A -> B is impossible, but All B -> A is always possible!',
        },
      ],
    },
    te_en: {
      summary:
        'IBPS PO లో ఖచ్చితంగా అడిగే "Only a Few" Syllogisms, Coded Inequalities & Input-Output.',
      bulletPoints: [
        '"Only a few A are B" అంటే కొన్ని A లు B అవుతాయి మరియు కొన్ని A లు B కావు.',
        'Inequality లో > మరియు < ఎదురెదురుగా వస్తే ఆ relation తప్పు అవుతుంది.',
      ],
      memoryTricks: [
        {
          title: '"Only a Few" ట్రిక్',
          trick: 'All A can be B = False · All B can be A = True',
          breakdown: 'IBPS PO Prelims లో దీనిపై కనీసం 3 ప్రశ్నలు వస్తాయి.',
        },
      ],
    },
  },

  // ===========================================================================
  // ENGLISH LANGUAGE & COMPREHENSION (ONLY SSC CGL & IBPS PO)
  // ===========================================================================
  {
    id: 'eng-grammar-error',
    subject: 'English Comprehension',
    chapterCode: 'Eng Ch. 01',
    referenceBook: 'Neetu Singh Vol 1 · Banking & SSC Grammar Rules',
    title: 'Grammar Rules: Subject-Verb Agreement, Tenses & Voice',
    subtitle: 'Error Spotting, Modifiers, Conditionals & Active/Passive Narration',
    exams: ['SSC_CGL', 'IBPS_PO'],
    examMappings: {
      SSC_CGL: 'English Comprehension',
      IBPS_PO: 'English Language',
    },
    readMinutes: 6,
    highYieldTag: 'High Yield',
    en: {
      summary:
        'Core English grammar rules tested across SSC CGL (Error Spotting, Voice, Narration) and IBPS PO (Phrase Replacement & Sentence Connectors).',
      bulletPoints: [
        'Neither/Nor & Either/Or take the verb agreeing with the NEARER subject; "As well as / Along with / Together with" agree with the FIRST subject.',
        'Uncountable nouns (Scenery, Furniture, Luggage, Advice, Information) never take plural "-s" or "a/an".',
        '3rd Conditional: If + Subject + had + V₃ -> Subject + would have + V₃ (never "would have" in the If-clause).',
        'Hardly / Scarcely / No sooner at sentence start trigger Inversion (Auxiliary before Subject): "No sooner did he arrive than..."',
      ],
      memoryTricks: [
        {
          title: 'Conjunction Pairings',
          trick: 'Hardly / Scarcely -> WHEN · No Sooner -> THAN · Lest -> SHOULD',
          breakdown: 'Never pair "No sooner" with "when" or "Hardly" with "than" in error spotting!',
        },
      ],
    },
    te_en: {
      summary:
        'SSC CGL & IBPS PO ఇంగ్లీష్ విభాగంలో ముఖ్యమైన Grammar & Error Spotting నియమాలు.',
      bulletPoints: [
        'As well as / Along with ఉన్నప్పుడు మొదటి Subject ప్రకారం verb వస్తుంది; Neither-Nor లో దగ్గరగా ఉన్న Subject ప్రకారం వస్తుంది.',
        'Furniture, Luggage, Advice వంటి పదాలకు plural "-s" రాదు.',
        'No sooner తో "than", Hardly/Scarcely తో "when", Lest తో "should" మాత్రమే వాడాలి.',
      ],
      memoryTricks: [
        {
          title: 'ముఖ్య జతలు (Conjunctions)',
          trick: 'Hardly -> When · No Sooner -> Than · Lest -> Should',
          breakdown: 'ఈ జతలపై ప్రతి పరీక్షలో కనీసం 1–2 Error spotting ప్రశ్నలు ఉంటాయి.',
        },
      ],
    },
  },
  {
    id: 'eng-vocab-idioms',
    subject: 'English Comprehension',
    chapterCode: 'Eng Ch. 02',
    referenceBook: 'BlackBook of English Vocabulary · SSC Tier-II PYQs',
    title: 'One-Word Substitutions, Idioms & Phrasal Verbs',
    subtitle: 'High-Frequency SSC Root Words (-phobia, -cracy, -cide) & Idiom Banks',
    exams: ['SSC_CGL'],
    examMappings: {
      SSC_CGL: 'English Comprehension',
    },
    readMinutes: 5,
    highYieldTag: 'SSC CGL Core',
    en: {
      summary:
        'Rapid vocabulary building for SSC CGL Tier I & II covering Greek/Latin roots, one-word substitutions, fixed prepositions, and recurring idioms.',
      bulletPoints: [
        'Key Roots: -cide (killing: regicide, fratricide, uxoricide), -cracy (rule: plutocracy = wealthy, theocracy = priests), -log (speech/study).',
        'High-Frequency Phrasal Verbs: Call off (cancel), Call on (visit), Put off (postpone), Put up with (tolerate), Look down upon (despise).',
        'Fixed Prepositions: Cope WITH (never "cope up with"), Comprise (active voice takes NO "of"), Prefer A TO B (never "than").',
      ],
      memoryTricks: [
        {
          title: 'SSC Fixed Preposition Traps',
          trick: 'Cope WITH · Comprise (no OF) · Discuss (no ABOUT) · Enter (no INTO for room)',
          breakdown: 'Active voice "consists of" = "comprises" (without "of").',
        },
      ],
    },
    te_en: {
      summary:
        'SSC CGL లో ఎక్కువగా అడిగే One-Word Substitutions, Idioms & Fixed Prepositions.',
      bulletPoints: [
        'Call off (రద్దు), Put off (వాయిదా), Put up with (సహించడం).',
        'Cope with మాత్రమే సరైనది ("Cope up with" తప్పు).',
        'Prefer తర్వాత "to" మాత్రమే వాడాలి ("than" కాదు).',
      ],
      memoryTricks: [
        {
          title: 'Preposition Traps',
          trick: 'Comprise = Consist of · Prefer TO · Cope WITH',
          breakdown: 'ఈ 3 నియమాలను ఎల్లప్పుడూ గుర్తుపెట్టుకోండి.',
        },
      ],
    },
  },
  {
    id: 'eng-cloze-rc',
    subject: 'English Comprehension',
    chapterCode: 'Eng Ch. 03',
    referenceBook: 'SSC Tier-II & IBPS PO Mains RC / Para Jumble PYQs',
    title: 'Reading Comprehension, Cloze Test & Para Jumbles',
    subtitle: 'Tone-Matching Elimination, Pronoun Chains & Mandatory Pairs',
    exams: ['SSC_CGL', 'IBPS_PO'],
    examMappings: {
      SSC_CGL: 'English Comprehension',
      IBPS_PO: 'English Language',
    },
    readMinutes: 5,
    highYieldTag: 'Comprehension Mastery',
    en: {
      summary:
        'Structured elimination techniques for long economy/editorial Reading Comprehensions, Cloze blanks, and 5/6-sentence Para Jumbles in SSC Tier-II & IBPS PO.',
      bulletPoints: [
        'Para-Jumble Mandatory Pairs: Link Full Noun -> Pronoun (e.g., "RBI" -> "The central bank" -> "It"), Cause -> Effect, and Chronological dates.',
        'Cloze Elimination Order: Match (1) Positive/Negative Polarity -> (2) Grammar Part-of-Speech -> (3) Fixed Collocation with adjacent word.',
        'RC Author Tone Trap: Avoid extreme answers ("always", "completely useless") unless explicitly stated in the passage.',
      ],
      memoryTricks: [
        {
          title: 'Cloze Test 3-Step Filter',
          trick: 'Polarity (+/-) -> Grammar (POS) -> Collocation',
          breakdown: 'Eliminating wrong tone and wrong part-of-speech narrows 4 options down to 1 in seconds.',
        },
      ],
    },
    te_en: {
      summary:
        'Reading Comprehension, Cloze Test మరియు Para Jumbles ను వేగంగా సాల్వ్ చేసే టెక్నిక్స్.',
      bulletPoints: [
        'Para Jumble లో ముందుగా Noun (పేరు), ఆ తర్వాత Pronoun (It/They) వచ్చే వాక్యాలను జత చేయాలి.',
        'Cloze Test లో వాక్యం Positive ఆ లేక Negative ఆ అని చూసి ఆప్షన్లు తొలగించాలి.',
      ],
      memoryTricks: [
        {
          title: 'Cloze Test 3-Step Rule',
          trick: 'Tone (+/-) -> Grammar -> Collocation',
          breakdown: 'అన్ని పదాలు చదివిన తర్వాత మాత్రమే బ్లాంక్స్ నింపండి.',
        },
      ],
    },
  },

  // ===========================================================================
  // TGPSC STATE-SPECIFIC MODULES (GROUP 1 & GROUP 2)
  // ===========================================================================
  {
    id: 'tgpsc-history-movement',
    subject: 'Telangana History & Movement',
    chapterCode: 'TG Ch. 01',
    referenceBook: 'Telugu Akademi Telangana Movement · Prof. Jayashankar · V. Prakash',
    title: 'Telangana History & Statehood Movement (Satavahanas to 2014)',
    subtitle: 'Kakatiyas, Qutb Shahis, Asaf Jahis, Armed Struggle, 1969 Agitation & 2014 Formation',
    exams: ['TGPSC'],
    examMappings: {
      TGPSC: 'Telangana History & Statehood Movement',
    },
    readMinutes: 8,
    highYieldTag: 'TGPSC Paper-IV Core',
    en: {
      summary:
        'Comprehensive coverage of Telangana dynastic heritage (Satavahanas at Kotilingala, Kakatiyas, Qutb Shahis, Asaf Jahis) and the three-phase Telangana Statehood Movement (1948–2014).',
      bulletPoints: [
        'Early & Medieval Telangana: Satavahanas (Kotilingala coinage, Gaha Sattasai), Kakatiyas (Rudrama Devi, Prataparudra, Motupalli Abhaya Shasana, Ramappa & Thousand Pillar Temples), Qutb Shahis (Golconda, Charminar 1591), and Asaf Jahis (Salar Jung I reforms, Mulki Farman 1919).',
        'Telangana Armed Struggle (1946–51) & Andhra Mahasabha: Led against Nizam feudalism (Vetti, Jagirdari); Operation Polo (13–17 Sept 1948) integrated Hyderabad State.',
        'Gentlemen’s Agreement (20 Feb 1956), 1969 Jai Telangana Agitation (Osmania University, 6-Point Formula 1973, Presidential Order 32nd Amendment Art. 371D), and G.O. 610 (1985).',
        'Final Phase (2001–2014): TRS formation (2001), Prof. Jayashankar ideological leadership, Sakala Janula Samme (42-day strike 2011), Srikrishna Committee (2010), AP Reorganization Act 2014 & Appointed Day (2 June 2014).',
      ],
      memoryTricks: [
        {
          title: 'Key Telangana Committees & Milestones',
          trick: '1955 SRC -> 1956 Gentlemen -> 1969 Eight-Point -> 1973 Six-Point (371D) -> 2010 Srikrishna',
          breakdown:
            '32nd Amendment inserted Art. 371D & 371E following the 1973 Six-Point Formula.',
        },
      ],
    },
    te_en: {
      summary:
        'శాతవాహనులు (కోటిలింగాల), కాకతీయులు, కుతుబ్ షాహీలు, అసఫ్ జాహీల చరిత్ర మరియు 1948–2014 తెలంగాణ రాష్ట్ర సాధన ఉద్యమ మూడు దశల సమగ్ర వివరణ.',
      bulletPoints: [
        'ప్రాచీన & మధ్యయుగ తెలంగాణ: కోటిలింగాల శాతవాహనులు, కాకతీయ రుద్రమదేవి, రామప్ప దేవాలయం (UNESCO), కుతుబ్ షాహీల గోల్కొండ-చార్మినార్, సాలార్ జంగ్ సంస్కరణలు మరియు 1919 ముల్కీ ఫర్మానా.',
        'తెలంగాణ సాయుధ పోరాటం (1946–51) & ఆంధ్ర మహాసభ: వెట్టిచాకిరీకి వ్యతిరేకంగా పోరాటం; ఆపరేషన్ పోలో (సెప్టెంబర్ 1948).',
        'పెద్దమనుషుల ఒప్పందం (1956), 1969 జై తెలంగాణ ఉద్యమం, 1973 ఆరు సూత్రాల పథకం (Art. 371D), మరియు G.O. 610 (1985).',
        'మలిదశ ఉద్యమం (2001–2014): ప్రొ. జయశంకర్ సిద్ధాంతం, సకల జనుల సమ్మె (2011), శ్రీకృష్ణ కమిటీ, మరియు జూన్ 2, 2014 తెలంగాణ ఆవిర్భావం.',
      ],
      memoryTricks: [
        {
          title: 'తెలంగాణ ఉద్యమ కమిటీలు & సూత్రాలు',
          trick: '1956 పెద్దమనుషుల ఒప్పందం -> 1973 ఆరు సూత్రాలు (Art. 371D) -> 2010 శ్రీకృష్ణ కమిటీ',
          breakdown: '32వ రాజ్యాంగ సవరణ ద్వారా ఆర్టికల్ 371D చేర్చబడింది.',
        },
      ],
    },
  },
  {
    id: 'tgpsc-economy-schemes',
    subject: 'Telangana Economy & Schemes',
    chapterCode: 'TG Ch. 02',
    referenceBook: 'Telangana Socio-Economic Outlook · Telangana Budget',
    title: 'Telangana Economy, State Budget, Irrigation & Welfare Schemes',
    subtitle: 'GSDP Sector Shares, TS-iPASS, IT Exports, Irrigation Projects & Flagship Guarantees',
    exams: ['TGPSC'],
    examMappings: {
      TGPSC: 'Telangana Economy, Budget & Schemes',
    },
    readMinutes: 7,
    highYieldTag: 'TGPSC Paper-III Core',
    en: {
      summary:
        'Exam-oriented analysis of Telangana’s macroeconomic structure, service-led GSDP, IT & Pharma (Genome Valley), multi-stage irrigation projects, and state welfare guarantees.',
      bulletPoints: [
        'GSDP Structure: Services sector contributes ~63–65% of Telangana GSVA driven by IT/ITeS exports from Hyderabad, followed by Industries (~19%) and Agriculture (~16–18%).',
        'Industrial & Innovation Policy: TS-iPASS single-window clearance (deemed approval within 15–30 days), Genome Valley, Pharma City, T-Hub & T-Works.',
        'Irrigation & Power: Kaleshwaram Lift Irrigation Scheme (Medigadda, Annaram, Sundilla barrages on Godavari), Mission Kakatiya (tank restoration), Mission Bhagiratha (piped drinking water), and Palamuru-Rangareddy Lift Irrigation.',
        'Welfare Guarantees & Budget: Mahalakshmi (free RTC bus travel for women & ₹500 LPG), Gruha Jyothi (200 units free electricity), Rythu Bharosa, Indiramma Indlu, and Rajiv Arogyasri (₹10 lakh cover).',
      ],
      memoryTricks: [
        {
          title: 'Godavari Barrages Sequence',
          trick: 'Medigadda -> Annaram -> Sundilla (M-A-S)',
          breakdown:
            'Kaleshwaram lifts Godavari water near Pranahita confluence across Medigadda, Annaram, and Sundilla.',
        },
      ],
    },
    te_en: {
      summary:
        'తెలంగాణ ఆర్థిక వ్యవస్థ (GSDP), IT & Pharma ఎగుమతులు, TS-iPASS పారిశ్రామిక విధానం, నీటిపారుదల ప్రాజెక్టులు మరియు రాష్ట్ర సంక్షేమ పథకాల పూర్తి విశ్లేషణ.',
      bulletPoints: [
        'GSDP నిర్మాణం: తెలంగాణ GSVA లో సేవా రంగం (~63–65%) అగ్రస్థానంలో ఉండగా, పరిశ్రమలు (~19%) మరియు వ్యవసాయం (~16–18%) తర్వాతి స్థానాల్లో ఉన్నాయి.',
        'పారిశ్రామిక విధానం: TS-iPASS సింగిల్-విండో అనుమతులు, జీనోమ్ వ్యాలీ (Genome Valley), T-Hub మరియు హైదరాబాద్ IT ఎగుమతులు.',
        'నీటిపారుదల: కాళేశ్వరం ప్రాజెక్ట్ (మేడిగడ్డ, అన్నారం, సుందిళ్ల), పాలమూరు-రంగారెడ్డి, మిషన్ కాకతీయ మరియు మిషన్ భగీరథ.',
        'సంక్షేమ గ్యారంటీలు: మహాలక్ష్మి (మహిళలకు ఉచిత బస్సు & ₹500 గ్యాస్), గృహజ్యోతి (200 యూనిట్ల ఉచిత విద్యుత్), రైతు భరోసా, ఇందిరమ్మ ఇండ్లు మరియు రాజీవ్ ఆరోగ్యశ్రీ (₹10 లక్షలు).',
      ],
      memoryTricks: [
        {
          title: 'కాళేశ్వరం బ్యారేజీల వరుస',
          trick: 'మేడిగడ్డ -> అన్నారం -> సుందిళ్ల (M-A-S)',
          breakdown: 'గోదావరి-ప్రాణహిత సంగమం వద్ద నిర్మించిన ప్రధాన బ్యారేజీలు.',
        },
      ],
    },
  },
  {
    id: 'tgpsc-geo-culture',
    subject: 'Telangana Geography & Culture',
    chapterCode: 'TG Ch. 03',
    referenceBook: 'Telugu Akademi Telangana Geography & Culture',
    title: 'Telangana Geography (33 Districts), Rivers, Coal & Cultural Heritage',
    subtitle: 'Godavari-Krishna Basins, Singareni Coalfields, Festivals, Handicrafts & Literature',
    exams: ['TGPSC'],
    examMappings: {
      TGPSC: 'Telangana Geography, Culture & Literature',
    },
    readMinutes: 6,
    highYieldTag: 'Districts & GI Tags',
    en: {
      summary:
        'Covers Telangana’s 33 districts reorganization, Deccan plateau physiography, Godavari & Krishna drainage basins, Singareni coal/mineral belts, Tiger Reserves, and distinct Telangana festivals/art.',
      bulletPoints: [
        'Physiography & Borders: Landlocked Deccan plateau state (1,12,077 sq km, 33 districts) bordered by Maharashtra, Chhattisgarh, Andhra Pradesh, and Karnataka.',
        'River Basins: Godavari enters at Kandakurti (Nizamabad) with tributaries Manjira, Pranahita, Indravati, Sabari; Krishna enters at Makthal (Narayanpet) with Tungabhadra, Musi, Dindi.',
        'Minerals & Biodiversity: Singareni Collieries (Godavari Valley coal: Kothagudem, Ramagundam, Manuguru), Tandur limestone, Kawal (Mancherial) and Amrabad (Nagarkurnool) Tiger Reserves.',
        'Culture, Festivals & GI Tags: Bathukamma (floral festival), Bonalu, Sammakka-Saralamma Jatara (Medaram), Pochampally Ikat, Nirmal paintings, Pembarthi brassware, and Cheriyal scroll paintings.',
      ],
      memoryTricks: [
        {
          title: 'Telangana Tiger Reserves',
          trick: 'Kawal (North - Godavari) & Amrabad (South - Nallamala/Krishna)',
          breakdown:
            'Kawal lies in Mancherial/Adilabad belt; Amrabad is one of India’s largest Tiger Reserves in Nagarkurnool.',
        },
      ],
    },
    te_en: {
      summary:
        'తెలంగాణ 33 జిల్లాల భౌగోళిక స్వరూపం, గోదావరి-కృష్ణా నదీ పరీవాహక ప్రాంతాలు, సింగరేణి బొగ్గు నిక్షేపాలు, టైగర్ రిజర్వ్‌లు మరియు తెలంగాణ కళలు-పండుగలు.',
      bulletPoints: [
        'భౌగోళికం: 33 జిల్లాలు, 1,12,077 చ.కి.మీ విస్తీర్ణం; మహారాష్ట్ర, ఛత్తీస్‌గఢ్, ఆంధ్రప్రదేశ్, కర్ణాటక సరిహద్దు రాష్ట్రాలు.',
        'నదులు: గోదావరి (కందకుర్తి వద్ద ప్రవేశం — మంజీర, ప్రాణహిత, ఇంద్రావతి ఉపనదులు); కృష్ణా (మక్తల్ వద్ద ప్రవేశం — తుంగభద్ర, మూసీ, డిండి).',
        'ఖనిజాలు & అడవులు: సింగరేణి బొగ్గు గనులు (కొత్తగూడెం, రామగుండం), తాండూరు నాపరాయి, కవ్వాల్ & అమ్రాబాద్ టైగర్ రిజర్వ్‌లు.',
        'సంస్కృతి & GI ట్యాగ్స్: బతుకమ్మ, బోనాలు, సమ్మక్క-సారలమ్మ జాతర (మేడారం), పోచంపల్లి ఇక్కత్, నిర్మల్ బొమ్మలు, చేర్యాల నకాశీ చిత్రాలు.',
      ],
      memoryTricks: [
        {
          title: 'తెలంగాణ టైగర్ రిజర్వ్‌లు',
          trick: 'ఉత్తరాన కవ్వాల్ (గోదావరి) · దక్షిణాన అమ్రాబాద్ (కృష్ణా/నల్లమల)',
          breakdown: 'ఈ రెండు పులుల సంరక్షణ కేంద్రాలు ప్రిలిమ్స్‌లో తరచుగా అడుగుతారు.',
        },
      ],
    },
  },
];

export function isTopicAllowedForExam(
  topic: StudyNoteTopic,
  examId: ExamId
): boolean {
  return Boolean(topic.examMappings[examId]);
}

export function getOfficialSubjectForTopic(
  topic: StudyNoteTopic,
  examId: ExamId
): string | undefined {
  return topic.examMappings[examId];
}

export function normalizeDeepStudySections(
  raw: Partial<DeepStudyNoteSections> | undefined,
  fallbackTitle: string,
  fallbackRefBook: string,
  lang: 'en' | 'te_en' = 'en'
): DeepStudyNoteSections {
  const summary = String(raw?.summary || '').trim();
  const legacyCore = Array.isArray(raw?.coreConcepts) ? raw!.coreConcepts : [];
  const legacyBooks = Array.isArray(raw?.standardBookPoints)
    ? raw!.standardBookPoints
    : [];
  const legacyCurrent = Array.isArray(raw?.currentUpdates2026)
    ? raw!.currentUpdates2026
    : [];
  const legacyTraps = Array.isArray(raw?.pyqTraps) ? raw!.pyqTraps : [];

  const sf = raw?.staticFoundation;
  const staticFoundation = {
    overview:
      sf?.overview?.trim() ||
      summary ||
      (lang === 'te_en'
        ? `${fallbackTitle} — ${fallbackRefBook} ఆధారంగా సమగ్ర వివరణ.`
        : `${fallbackTitle} — full conceptual foundation based on ${fallbackRefBook}.`),
    evolutionAndArticles:
      Array.isArray(sf?.evolutionAndArticles) &&
      sf!.evolutionAndArticles.length > 0
        ? sf!.evolutionAndArticles
        : legacyCore,
    mechanismsAndPowers:
      Array.isArray(sf?.mechanismsAndPowers) && sf!.mechanismsAndPowers.length > 0
        ? sf!.mechanismsAndPowers
        : legacyBooks,
    comparisonTable:
      sf?.comparisonTable &&
      Array.isArray(sf.comparisonTable.headers) &&
      Array.isArray(sf.comparisonTable.rows) &&
      sf.comparisonTable.rows.length > 0
        ? sf.comparisonTable
        : undefined,
  };

  const dynamicCurrentLinkage =
    Array.isArray(raw?.dynamicCurrentLinkage) &&
    raw!.dynamicCurrentLinkage.length > 0
      ? raw!.dynamicCurrentLinkage
      : legacyCurrent;

  const pe = raw?.prelimsEdge;
  const prelimsEdge = {
    highYieldFacts:
      Array.isArray(pe?.highYieldFacts) && pe!.highYieldFacts.length > 0
        ? pe!.highYieldFacts
        : [...legacyCore, ...legacyBooks],
    examinerTraps:
      Array.isArray(pe?.examinerTraps) && pe!.examinerTraps.length > 0
        ? pe!.examinerTraps
        : legacyTraps,
  };

  const mb = raw?.mainsBlueprint;
  const mainsBlueprint = {
    gsPaper: String(mb?.gsPaper || '').trim(),
    significance: Array.isArray(mb?.significance) ? mb!.significance : [],
    challenges: Array.isArray(mb?.challenges) ? mb!.challenges : [],
    wayForward: Array.isArray(mb?.wayForward) ? mb!.wayForward : [],
    introAndConclusion: String(mb?.introAndConclusion || '').trim(),
    practiceQuestion: String(mb?.practiceQuestion || '').trim(),
    modelAnswerFramework: Array.isArray(mb?.modelAnswerFramework)
      ? mb!.modelAnswerFramework
      : [],
  };

  const quickRevisionSummary =
    Array.isArray(raw?.quickRevisionSummary) &&
    raw!.quickRevisionSummary.length > 0
      ? raw!.quickRevisionSummary
      : [...legacyCore, ...legacyTraps];

  const memoryMnemonics = Array.isArray(raw?.memoryMnemonics)
    ? raw!.memoryMnemonics
    : [];

  return {
    summary,
    staticFoundation,
    dynamicCurrentLinkage,
    prelimsEdge,
    mainsBlueprint,
    quickRevisionSummary,
    memoryMnemonics,
    coreConcepts: legacyCore,
    standardBookPoints: legacyBooks,
    currentUpdates2026: legacyCurrent,
    pyqTraps: legacyTraps,
  };
}

/**
 * Generates a full, multi-section built-in textbook note from a topic's curated material
 * so offline/fallback rendering is always rich, structured, and free of placeholder banners.
 */
export function buildBuiltinDeepStudyNote(
  topic: StudyNoteTopic,
  examLabel: string
): DeepStudyNote {
  const buildLang = (lang: 'en' | 'te_en'): DeepStudyNoteSections => {
    const base = topic[lang];
    const isTe = lang === 'te_en';
    return {
      summary: base.summary,
      staticFoundation: {
        overview: isTe
          ? `${topic.title} (${topic.referenceBook}) — ${examLabel} పరీక్షకు అత్యంత కీలకమైన పూర్తి అధ్యాయం.\n\n${base.summary}`
          : `${topic.title} (${topic.referenceBook}) — Complete foundational module tailored for ${examLabel}.\n\n${base.summary}`,
        evolutionAndArticles: base.bulletPoints,
        mechanismsAndPowers: base.bulletPoints.map((pt, idx) =>
          isTe
            ? `విశ్లేషణ ${idx + 1}: ${pt}`
            : `Core Mechanism & Exam Application ${idx + 1}: ${pt}`
        ),
      },
      dynamicCurrentLinkage: [
        isTe
          ? `${topic.title} అంశానికి సంబంధించిన 2025–2026 విధానపరమైన మార్పులు, తాజా బడ్జెట్ కేటాయింపులు మరియు ${examLabel} దృక్కోణం.`
          : `2025–2026 Policy & Current Affairs Linkage for ${topic.title}: Connect core principles with recent legislative updates, budget priorities, and institutional reforms relevant to ${examLabel}.`,
      ],
      prelimsEdge: {
        highYieldFacts: base.bulletPoints,
        examinerTraps: [
          isTe
            ? `ప్రిలిమ్స్ ట్రాప్: "${topic.title}" లోని రాజ్యాంగ vs చట్టబద్ధ (Constitutional vs Statutory) సంస్థలు, ఆర్టికల్ సంఖ్యలు మరియు "Only / All" వంటి పదాలను జాగ్రత్తగా పరిశీలించండి.`
            : `Statement Trap: Watch carefully for absolute qualifiers ("Only", "All"), swapped Constitutional vs Statutory authorities, and numerical thresholds in ${topic.title}.`,
        ],
      },
      mainsBlueprint: {
        gsPaper: `${examLabel} · ${topic.subject}`,
        significance: base.bulletPoints.slice(0, 3),
        challenges: [
          isTe
            ? `అమలు లోపాలు, సంస్థాగత సమన్వయం మరియు వనరుల వినియోగ సవాళ్లు.`
            : `Implementation bottlenecks, institutional coordination gaps, and fiscal/administrative capacity constraints.`,
        ],
        wayForward: [
          isTe
            ? `పారదర్శక డిజిటల్ పాలన, కమిటీ సిఫార్సుల అమలు మరియు సామర్థ్య పెంపుదల.`
            : `Committee-backed structural reforms, transparent digital governance, and outcome-oriented monitoring.`,
        ],
        introAndConclusion: base.summary,
        practiceQuestion: isTe
          ? `"${topic.title}" యొక్క ప్రధాన అంశాలు, ప్రస్తుత సవాళ్లు మరియు సంస్కరణలను ${examLabel} దృక్కోణంలో విశ్లేషించండి.`
          : `Examine the core provisions, institutional mechanisms, and reform priorities of "${topic.title}" in the context of ${examLabel}.`,
        modelAnswerFramework: [
          isTe
            ? `పరిచయం (Intro): ${topic.referenceBook} ఆధారంగా నిర్వచనం మరియు ప్రాముఖ్యత`
            : `Introduction: Concise definition and constitutional/institutional context from ${topic.referenceBook}`,
          isTe
            ? `ప్రధాన భాగం (Body): ముఖ్య నిబంధనలు, ప్రస్తుత 2025–26 లింకేజీ మరియు సవాళ్లు`
            : `Main Body: Key provisions, 2025–26 policy developments, and structural challenges`,
          isTe
            ? `ముగింపు (Conclusion): సమతుల్యమైన, భవిష్యత్తుకు దారితీసే సంస్కరణల సూచన`
            : `Conclusion: Balanced, reform-oriented forward outlook`,
        ],
      },
      quickRevisionSummary: base.bulletPoints,
      memoryMnemonics: base.memoryTricks,
    };
  };

  return {
    topicId: topic.id,
    subject: topic.subject,
    title: topic.title,
    referenceBook: topic.referenceBook,
    en: buildLang('en'),
    te_en: buildLang('te_en'),
    sources: [],
  };
}
