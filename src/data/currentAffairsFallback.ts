import {
  CurrentAffairsItem,
  CurrentAffairsSubject,
  GroundingSource,
} from '../types';

export const FALLBACK_CA_BY_SUBJECT: Partial<
  Record<
    CurrentAffairsSubject,
    { items: CurrentAffairsItem[]; sources: GroundingSource[] }
  >
> = {
  'Polity & Governance': {
    items: [
      {
        id: 'fb-pol-1',
        headline: '16th Finance Commission Finalizes 2026–31 Fiscal Devolution Criteria',
        date: 'Nov 2026',
        sourceName: 'Source: PIB',
        staticSyllabusLink: 'Indian Polity -> Article 280 & Finance Commission',
        coreEventEn: [
          'The 16th Finance Commission reviewed vertical tax devolution between the Union and States for the 2026–31 award cycle.',
          'Assessed horizontal sharing weights across demographic performance, forest ecology, and per-capita income distance.',
        ],
        coreEventTeEn: [
          '16th Finance Commission 2026–31 కాలానికి కేంద్రం మరియు రాష్ట్రాల మధ్య పన్నుల పంపిణీ (Vertical Devolution) పై సమీక్షించింది.',
          'జనాభా పనితీరు, అటవీ విస్తీర్ణం మరియు తలసరి ఆదాయ వ్యత్యాసం ఆధారంగా Horizontal criteria పరిశీలించింది.',
        ],
        prelimsFactSheetEn: [
          'Constitutional Provision: Article 280 (Quasi-judicial body constituted every 5 years)',
          'Chairperson: Dr. Arvind Panagariya · Award Period: 1 April 2026 – 31 March 2031',
          'Disaster Grants: Recommended under Article 275 & NDRF/SDRF norms',
        ],
        prelimsFactSheetTeEn: [
          'రాజ్యాంగ నిబంధన: Article 280 (ప్రతి 5 ఏళ్లకు ఏర్పాటు)',
          'చైర్మన్: Dr. Arvind Panagariya · కాలపరిమితి: 2026–31',
          'విపత్తు గ్రాంట్లు: Article 275 ప్రకారం రాష్ట్రాలకు నిధులు',
        ],
        examTakeawayEn:
          'Balanced fiscal federalism empowers states to fund social sector capital expenditure without widening revenue deficits.',
        examTakeawayTeEn:
          'సమతుల్య ఆర్థిక సమాఖ్య విధానం రాష్ట్రాలకు సంక్షేమ, మౌలిక సదుపాయాల వ్యయానికి నిధులు సమకూరుస్తుంది.',
      },
      {
        id: 'fb-pol-2',
        headline: 'Nari Shakti Vandan Adhiniyam Implementation Roadmap Reviewed',
        date: 'Nov 2026',
        sourceName: 'Source: The Hindu',
        staticSyllabusLink: 'Indian Polity -> 106th Amendment & Women Reservation',
        coreEventEn: [
          'Parliamentary panels reviewed readiness milestones tied to the 106th Constitutional Amendment Act.',
          'Mandates 33% reservation of seats for women in Lok Sabha, State Assemblies, and the Delhi Assembly.',
        ],
        coreEventTeEn: [
          '106th Constitutional Amendment అమలుకు సంబంధించిన ముందస్తు ప్రక్రియను పార్లమెంటరీ కమిటీ సమీక్షించింది.',
          'Lok Sabha, రాష్ట్ర అసెంబ్లీలు మరియు ఢిల్లీ అసెంబ్లీలో మహిళలకు 33% సీట్లు రిజర్వ్ చేస్తుంది.',
        ],
        prelimsFactSheetEn: [
          'Amendment: 106th Constitutional Amendment Act (Articles 330A & 332A)',
          'Trigger: First Census and Delimitation exercise conducted after commencement',
          'Sunset Clause: 15-year reservation duration with rotation after each delimitation',
        ],
        prelimsFactSheetTeEn: [
          'సవరణ: 106వ రాజ్యాంగ సవరణ (Articles 330A & 332A)',
          'అమలు: చట్టం తర్వాత జరిగే మొదటి Census & Delimitation అనంతరం',
          'కాలపరిమితి: 15 ఏళ్లు (SC/ST కోటాలో ఉప-రిజర్వేషన్ వర్తిస్తుంది)',
        ],
        examTakeawayEn:
          'Enhances gender representation in legislative policymaking and strengthens inclusive democratic governance.',
        examTakeawayTeEn:
          'చట్టసభల్లో మహిళల ప్రాతినిధ్యం పెరగడం ద్వారా సమ్మిళిత ప్రజాస్వామ్య పాలన బలోపేతమవుతుంది.',
      },
      {
        id: 'fb-pol-3',
        headline: 'Digital Personal Data Protection (DPDP) Adjudication Framework Activated',
        date: 'Nov 2026',
        sourceName: 'Source: PIB / The Indian Express',
        staticSyllabusLink: 'Indian Polity -> Article 21 (Right to Privacy)',
        coreEventEn: [
          'Ministry of Electronics & IT operationalized rules for the Data Protection Board of India.',
          'Significant Data Fiduciaries face mandatory annual data audits and Data Protection Impact Assessments.',
        ],
        coreEventTeEn: [
          'Data Protection Board of India కార్యకలాపాలకు సంబంధించిన నిబంధనలను MeitY అమల్లోకి తెచ్చింది.',
          'Significant Data Fiduciaries ప్రతి ఏటా డేటా ఆడిట్ మరియు Impact Assessment నిర్వహించాలి.',
        ],
        prelimsFactSheetEn: [
          'Supreme Court Precedent: K.S. Puttaswamy v. Union of India (2017, 9-Judge Bench)',
          'Consent Languages: English plus all 22 Eighth Schedule languages',
          'Maximum Penalty: Up to ₹250 crore for security safeguard failures',
        ],
        prelimsFactSheetTeEn: [
          'సుప్రీంకోర్టు తీర్పు: K.S. Puttaswamy కేసు (2017) - Right to Privacy',
          'భాషలు: English + 8వ షెడ్యూల్ లోని 22 భాషల్లో Consent notice',
          'గరిష్ట జరిమానా: డేటా భద్రతా లోపాలకు ₹250 కోట్ల వరకు జరిమానా',
        ],
        examTakeawayEn:
          'Establishes digital trust for India’s DPI ecosystem while balancing citizen privacy with lawful state exceptions.',
        examTakeawayTeEn:
          'పౌరుల గోప్యతను కాపాడుతూనే డిజిటల్ ఇండియా పర్యావరణ వ్యవస్థలో విశ్వాసాన్ని పెంచుతుంది.',
      },
      {
        id: 'fb-pol-4',
        headline: 'Supreme Court Clarifies Digital Evidence Standards Under BSA 2023',
        date: 'Nov 2026',
        sourceName: 'Source: The Hindu',
        staticSyllabusLink: 'Indian Polity -> Criminal Law Reforms & Judiciary',
        coreEventEn: [
          'Supreme Court benches examined uniform forensic certification norms for electronic records under Bharatiya Sakshya Adhiniyam.',
          'Emphasized mandatory audio-video recording of search and seizure operations under BNSS.',
        ],
        coreEventTeEn: [
          'Bharatiya Sakshya Adhiniyam (BSA) కింద ఎలక్ట్రానిక్ సాక్ష్యాల ధృవీకరణ ప్రమాణాలను సుప్రీంకోర్టు పరిశీలించింది.',
          'BNSS ప్రకారం సోదాలు, జప్తు ప్రక్రియల్లో ఆడియో-వీడియో రికార్డింగ్ తప్పనిసరని స్పష్టం చేసింది.',
        ],
        prelimsFactSheetEn: [
          'Replaced Statutes: IPC -> BNS, CrPC -> BNSS, Indian Evidence Act -> BSA',
          'Electronic Evidence Section: Section 63 of BSA (replaces Sec 65B Evidence Act)',
          'Constitutional List: Criminal Law & Procedure sit in Concurrent List (Entries 1 & 2)',
        ],
        prelimsFactSheetTeEn: [
          'కొత్త చట్టాలు: IPC -> BNS, CrPC -> BNSS, Evidence Act -> BSA',
          'డిజిటల్ సాక్ష్యం: BSA Section 63 (పాత Sec 65B స్థానంలో)',
          'జాబితా: క్రిమినల్ చట్టాలు Concurrent List (Entries 1 & 2) లో ఉంటాయి',
        ],
        examTakeawayEn:
          'Modernizes evidence admissibility to curb trial delays and improve conviction integrity in cyber-era policing.',
        examTakeawayTeEn:
          'నేర విచారణలో ఆలస్యాన్ని తగ్గించి సాంకేతిక ఆధారిత న్యాయ వ్యవస్థను పటిష్టం చేస్తుంది.',
      },
      {
        id: 'fb-pol-5',
        headline: 'Parliamentary Standing Committees Tabling Accountability Reports',
        date: 'Nov 2026',
        sourceName: 'Source: The Indian Express',
        staticSyllabusLink: 'Indian Polity -> Parliamentary Committees & Art. 105',
        coreEventEn: [
          'Departmentally Related Standing Committees (24 DRSCs) scrutinized ministry Demands for Grants and audit paras.',
          'Public Accounts Committee reviewed CAG compliance audits across flagship infrastructure ministries.',
        ],
        coreEventTeEn: [
          '24 Departmentally Related Standing Committees (DRSCs) వివిధ శాఖల బడ్జెట్ కేటాయింపులను సమీక్షించాయి.',
          'Public Accounts Committee (PAC) మౌలిక సదుపాయాల శాఖల CAG నివేదికలను పరిశీలించింది.',
        ],
        prelimsFactSheetEn: [
          'PAC Composition: 22 Members (15 Lok Sabha + 7 Rajya Sabha); 1-year term',
          'Estimates Committee: 30 Members exclusively from Lok Sabha (Largest Committee)',
          'Rule: No Minister can be a member of any Financial Committee',
        ],
        prelimsFactSheetTeEn: [
          'PAC సభ్యులు: 22 మంది (15 Lok Sabha + 7 Rajya Sabha)',
          'Estimates Committee: 30 మంది (అందరూ Lok Sabha నుండే)',
          'నియమం: మంత్రులు ఏ ఆర్థిక కమిటీలోనూ సభ్యులుగా ఉండకూడదు',
        ],
        examTakeawayEn:
          'Strengthens executive accountability through detailed bipartisan legislative scrutiny outside floor debates.',
        examTakeawayTeEn:
          'పార్లమెంటరీ కమిటీల ద్వారా ప్రభుత్వ వ్యయంపై నిరంతర జవాబుదారీతనం నిర్ధారించబడుతుంది.',
      },
    ],
    sources: [],
  },
  'Economy & Banking': {
    items: [
      {
        id: 'fb-eco-1',
        headline: 'RBI Liquidity Corridor & CPI Inflation Targeting Assessment',
        date: 'Nov 2026',
        sourceName: 'Source: RBI / The Indian Express',
        staticSyllabusLink: 'Indian Economy -> Monetary Policy & RBI Act',
        coreEventEn: [
          'RBI’s Monetary Policy Committee reaffirmed commitment to aligning CPI inflation durably with the 4% target.',
          'Highlighted strong domestic services exports and resilient bank capital adequacy ratios.',
        ],
        coreEventTeEn: [
          'CPI ద్రవ్యోల్బణాన్ని 4% లక్ష్యానికి అనుగుణంగా ఉంచడంపై RBI Monetary Policy Committee దృష్టి సారించింది.',
          'దేశీయ సేవల ఎగుమతులు మరియు బ్యాంకుల బలమైన మూలధన నిష్పత్తిని ప్రస్తావించింది.',
        ],
        prelimsFactSheetEn: [
          'MPC Statutory Basis: Section 45ZB of RBI Act 1934 (6 Members: 3 RBI + 3 Govt)',
          'Inflation Band: 4% ± 2% (2% to 6% tolerance band)',
          'LAF Corridor: SDF (Floor, collateral-free) · Repo (Policy Rate) · MSF (Ceiling)',
        ],
        prelimsFactSheetTeEn: [
          'చట్టబద్ధత: RBI Act 1934 Section 45ZB (6 సభ్యుల MPC)',
          'లక్ష్యం: CPI ద్రవ్యోల్బణం 4% (±2%) పరిధిలో ఉంచడం',
          'LAF కారిడార్: SDF (Floor) · Repo Rate · MSF (Ceiling)',
        ],
        examTakeawayEn:
          'Price stability combined with flexible liquidity management sustains long-term private capex confidence.',
        examTakeawayTeEn:
          'ధరల స్థిరత్వం మరియు ద్రవ్య నియంత్రణ దీర్ఘకాలిక ప్రైవేట్ పెట్టుబడులకు భరోసా ఇస్తాయి.',
      },
      {
        id: 'fb-eco-2',
        headline: 'Central Fiscal Consolidation & Capital Expenditure Multiplier Push',
        date: 'Nov 2026',
        sourceName: 'Source: PIB',
        staticSyllabusLink: 'Indian Economy -> Fiscal Policy & FRBM Act 2003',
        coreEventEn: [
          'Finance Ministry reiterated the fiscal glide path targeting Fiscal Deficit below 4.5% of GDP.',
          'Prioritized capital expenditure over revenue subsidies across logistics, rail corridors, and renewable grids.',
        ],
        coreEventTeEn: [
          'Fiscal Deficit ను GDP లో 4.5% దిగువకు తెచ్చే లక్ష్యాన్ని ఆర్థిక శాఖ పునరుద్ఘాటించింది.',
          'రైల్వేలు, లాజిస్టిక్స్ మరియు పునరుత్పాదక గ్రిడ్లలో మూలధన వ్యయానికి (Capex) ప్రాధాన్యత ఇచ్చింది.',
        ],
        prelimsFactSheetEn: [
          'Fiscal Deficit = Total Expenditure − (Revenue Receipts + Non-Debt Capital Receipts)',
          'Primary Deficit = Fiscal Deficit − Interest Payments',
          'Capex Multiplier: Typically ~2.45x GDP impact vs <1x for revenue expenditure',
        ],
        prelimsFactSheetTeEn: [
          'Fiscal Deficit: మొత్తం వ్యయం − అప్పులేని ఆదాయం',
          'Primary Deficit = Fiscal Deficit − వడ్డీ చెల్లింపులు',
          'Capex గుణకం: దీర్ఘకాలిక ఉపాధి, GDP వృద్ధికి అత్యధిక తోడ్పాటు',
        ],
        examTakeawayEn:
          'Shifting spending quality toward public capex crowds in private investment while preserving sovereign credit stability.',
        examTakeawayTeEn:
          'మౌలిక సదుపాయాలపై ప్రభుత్వ వ్యయం పెరగడం ప్రైవేట్ పెట్టుబడులను ఆకర్షించి ఆర్థిక స్థిరత్వాన్ని ఇస్తుంది.',
      },
      {
        id: 'fb-eco-3',
        headline: 'NPCI Expands UPI Cross-Border Corridors & UPI Lite Limits',
        date: 'Nov 2026',
        sourceName: 'Source: RBI / The Hindu',
        staticSyllabusLink: 'Indian Economy -> Digital Public Infrastructure & NPCI',
        coreEventEn: [
          'NPCI International expanded QR merchant linkage across Asia, Europe, and West Asia.',
          'UPI Lite and UPI Circle widened adoption for small-value PIN-less and delegated family payments.',
        ],
        coreEventTeEn: [
          'NPCI International ఆసియా, యూరప్ మరియు పశ్చిమాసియా దేశాల్లో UPI QR చెల్లింపులను విస్తరించింది.',
          'చిన్న మొత్తాల చెల్లింపులకు UPI Lite మరియు కుటుంబ అనుమతి చెల్లింపులకు UPI Circle వినియోగం పెరిగింది.',
        ],
        prelimsFactSheetEn: [
          'Regulator & Statute: RBI under Payment and Settlement Systems Act, 2007',
          'NPCI Incorporated: 2008 as a not-for-profit Section 8 company',
          'Active Corridors: Singapore, UAE, France, Sri Lanka, Mauritius, Nepal, Bhutan',
        ],
        prelimsFactSheetTeEn: [
          'చట్టం: Payment and Settlement Systems Act, 2007',
          'NPCI స్థాపన: 2008 (లాభాపేక్ష లేని Section 8 సంస్థ)',
          'దేశాలు: సింగపూర్, UAE, ఫ్రాన్స్, శ్రీలంక, మారిషస్, నేపాల్, భూటాన్',
        ],
        examTakeawayEn:
          'Lowers cross-border remittance costs and positions India’s DPI stack as a global financial inclusion standard.',
        examTakeawayTeEn:
          'విదేశీ చెల్లింపుల ఖర్చును తగ్గించి భారత డిజిటల్ పబ్లిక్ ఇన్‌ఫ్రాస్ట్రక్చర్‌కు అంతర్జాతీయ గుర్తింపు తెస్తుంది.',
      },
      {
        id: 'fb-eco-4',
        headline: 'PM Surya Ghar Muft Bijli Yojana Crosses Rooftop Adoption Milestone',
        date: 'Nov 2026',
        sourceName: 'Source: PIB',
        staticSyllabusLink: 'Indian Economy -> Energy Security & DBT Schemes',
        coreEventEn: [
          'Ministry of New & Renewable Energy reported rapid household installations under PM Surya Ghar.',
          'Provides subsidized rooftop solar panels via Direct Benefit Transfer to generate up to 300 free units monthly.',
        ],
        coreEventTeEn: [
          'PM Surya Ghar పథకం కింద ఇళ్లపై సోలార్ రూఫ్‌టాప్ ఇన్‌స్టాలేషన్లు వేగంగా పెరిగినట్లు MNRE తెలిపింది.',
          'DBT సబ్సిడీతో నెలకు 300 యూనిట్ల వరకు ఉచిత విద్యుత్ అందిస్తుంది.',
        ],
        prelimsFactSheetEn: [
          'Target Coverage: 1 Crore households · Free Electricity: Up to 300 units/month',
          'Subsidy Structure: ₹30,000 (1 kW), ₹60,000 (2 kW), capped at ₹78,000 (3+ kW)',
          'Nodal Ministry: Ministry of New and Renewable Energy (MNRE)',
        ],
        prelimsFactSheetTeEn: [
          'లక్ష్యం: 1 కోటి ఇళ్లు · ఉచిత విద్యుత్: నెలకు 300 యూనిట్ల వరకు',
          'సబ్సిడీ: 1 kW కు ₹30,000 · 2 kW కు ₹60,000 · 3+ kW కు గరిష్టంగా ₹78,000',
          'మంత్రిత్వ శాఖ: MNRE',
        ],
        examTakeawayEn:
          'Decentralizes solar generation, lowers DISCOM subsidy burdens, and supports India’s 500 GW non-fossil target.',
        examTakeawayTeEn:
          'గృహ విద్యుత్ బిల్లులను తగ్గించడంతో పాటు డిస్కమ్‌ల నష్టాలను తగ్గించి గ్రీన్ ఎనర్జీ లక్ష్యాలకు తోడ్పడుతుంది.',
      },
      {
        id: 'fb-eco-5',
        headline: 'Anusandhan National Research Foundation (ANRF) Calls for Industry R&D',
        date: 'Nov 2026',
        sourceName: 'Source: PIB / The Hindu',
        staticSyllabusLink: 'Indian Economy -> Innovation & R&D Financing',
        coreEventEn: [
          'ANRF launched co-funded translational research grants linking state universities with private industry.',
          'Focus areas include battery storage, green hydrogen catalysts, and domestic med-tech.',
        ],
        coreEventTeEn: [
          'ANRF రాష్ట్ర విశ్వవిద్యాలయాలు మరియు ప్రైవేట్ పరిశ్రమలను కలుపుతూ కొత్త R&D గ్రాంట్లను ప్రకటించింది.',
          'బ్యాటరీ స్టోరేజ్, గ్రీన్ హైడ్రోజన్ మరియు మెడికల్ టెక్నాలజీ రంగాలకు ప్రాధాన్యత ఇచ్చింది.',
        ],
        prelimsFactSheetEn: [
          'Act: ANRF Act 2023 (Subsumed Science and Engineering Research Board - SERB)',
          'Ex-officio President: Prime Minister of India',
          'India R&D Spend: ~0.64% of GDP (aiming to crowd in private capital)',
        ],
        prelimsFactSheetTeEn: [
          'చట్టం: ANRF Act 2023 (పాత SERB స్థానంలో ఏర్పాటు)',
          'ఎక్స్-అఫీషియో అధ్యక్షుడు: భారత ప్రధానమంత్రి',
          'లక్ష్యం: పరిశ్రమల సహకారంతో R&D పెట్టుబడులను పెంచడం',
        ],
        examTakeawayEn:
          'Addresses the "middle-income technology trap" by democratizing research funding beyond elite central institutes.',
        examTakeawayTeEn:
          'కేవలం ప్రధాన సంస్థలకే కాకుండా రాష్ట్ర విశ్వవిద్యాలయాల్లోనూ పరిశోధనలను ప్రోత్సహిస్తుంది.',
      },
    ],
    sources: [],
  },
  'Science & Tech': {
    items: [
      {
        id: 'fb-sci-1',
        headline: 'ISRO Human-Rated LVM3 & Gaganyaan ECLSS Validation Tests',
        date: 'Nov 2026',
        sourceName: 'Source: PIB',
        staticSyllabusLink: 'Science & Tech -> Space Missions & Launch Vehicles',
        coreEventEn: [
          'ISRO completed integrated avionics and Crew Escape System validation for uncrewed Gaganyaan orbital tests.',
          'Vyommitra half-humanoid will simulate cabin life-support and microgravity telemetry ahead of crewed flight.',
        ],
        coreEventTeEn: [
          'గగన్‌యాన్ మానవ రహిత పరీక్షల కోసం Human-rated LVM3 మరియు Crew Escape System పరీక్షలను ISRO పూర్తి చేసింది.',
          'మానవ సహిత యాత్రకు ముందు వ్యోమమిత్ర (Vyommitra) రోబోట్ ద్వారా క్యాబిన్ వ్యవస్థలను పరీక్షిస్తారు.',
        ],
        prelimsFactSheetEn: [
          'Launch Vehicle: HLVM3 (3-stage: S200 solid, L110 liquid, C25 cryogenic)',
          'Orbit Altitude: ~400 km Low Earth Orbit (LEO) for 3-day mission',
          'Future Roadmap: Bharatiya Antariksh Station (BAS) first module by 2028',
        ],
        prelimsFactSheetTeEn: [
          'రాకెట్: HLVM3 (S200 సాలిడ్, L110 లిక్విడ్, C25 క్రయోజెనిక్ దశలు)',
          'కక్ష్య: భూమికి ~400 km ఎత్తులోని Low Earth Orbit (LEO)',
          'భవిష్యత్ లక్ష్యం: 2028 నాటికి Bharatiya Antariksh Station (BAS)',
        ],
        examTakeawayEn:
          'Positions India as the fourth nation with independent human spaceflight capability, catalyzing deep-tech spin-offs.',
        examTakeawayTeEn:
          'స్వదేశీ మానవ సహిత అంతరిక్ష సాంకేతికత సాధించిన నాలుగో దేశంగా భారత్ నిలవనుంది.',
      },
      {
        id: 'fb-sci-2',
        headline: 'Aditya-L1 Coronagraph Observations & XPoSat Pulsar Studies',
        date: 'Nov 2026',
        sourceName: 'Source: The Hindu',
        staticSyllabusLink: 'Science & Tech -> Astronomy & Lagrange Points',
        coreEventEn: [
          'Aditya-L1 continues continuous solar corona and Coronal Mass Ejection (CME) tracking from Halo Orbit around L1.',
          'XPoSat payloads POLIX and XSPECT delivered X-ray polarization measurements from compact astrophysical sources.',
        ],
        coreEventTeEn: [
          'Aditya-L1 సూర్య-భూమి L1 పాయింట్ చుట్టూ ఉండి సౌర తుఫానులు (CMEs) మరియు కరోనాను నిరంతరం గమనిస్తోంది.',
          'XPoSat లోని POLIX మరియు XSPECT పేలోడ్లు బ్లాక్ హోల్స్, పల్సర్ల నుండి X-ray డేటాను సేకరించాయి.',
        ],
        prelimsFactSheetEn: [
          'L1 Distance: ~1.5 million km from Earth (1% of Sun-Earth distance)',
          'Key Payloads: VELC (Coronagraph) and SUIT (UV Imaging Telescope)',
          'XPoSat Distinction: World’s 2nd X-ray polarimetry mission after NASA’s IXPE',
        ],
        prelimsFactSheetTeEn: [
          'L1 దూరం: భూమి నుండి ~1.5 మిలియన్ కి.మీ.',
          'పేలోడ్లు: VELC మరియు SUIT (Aditya-L1)',
          'XPoSat ప్రత్యేకత: NASA IXPE తర్వాత ప్రపంచంలో రెండో X-ray పోలారిమెట్రీ మిషన్',
        ],
        examTakeawayEn:
          'Provides early space-weather warnings essential to safeguard India’s navigation, banking, and telecom satellites.',
        examTakeawayTeEn:
          'సౌర తుఫానులను ముందే గుర్తించి మన కమ్యూనికేషన్ మరియు నావిగేషన్ ఉపగ్రహాలను రక్షించగలదు.',
      },
      {
        id: 'fb-sci-3',
        headline: 'India Semiconductor Mission Fab & ATMP Milestones',
        date: 'Nov 2026',
        sourceName: 'Source: PIB / The Indian Express',
        staticSyllabusLink: 'Science & Tech -> Semiconductors & Electronics',
        coreEventEn: [
          'Commercial wafer fabrication (Dholera) and ATMP assembly units (Sanand, Morigaon) accelerated equipment installation.',
          'Chips to Startup (C2S) program expanded VLSI design training across 100+ Indian universities.',
        ],
        coreEventTeEn: [
          'ధోలేరా (గుజరాత్) లో వాఫర్ ఫ్యాబ్ మరియు సానంద్, మోరిగావ్ (అస్సాం) లో ATMP యూనిట్ల నిర్మాణం వేగవంతమైంది.',
          'Chips to Startup (C2S) కింద 100+ విశ్వవిద్యాలయాల్లో VLSI డిజైన్ శిక్షణ విస్తరించారు.',
        ],
        prelimsFactSheetEn: [
          'Outlay: ₹76,000 crore Semicon India Programme (50% fiscal support)',
          'Approved Hubs: Dholera & Sanand (Gujarat), Morigaon (Assam)',
          'Key Node: 28 nm / legacy nodes vital for EVs, telecom, and defence',
        ],
        prelimsFactSheetTeEn: [
          'బడ్జెట్: ₹76,000 కోట్ల Semicon India Programme',
          'కేంద్రాలు: ధోలేరా, సానంద్ (గుజరాత్) మరియు మోరిగావ్ (అస్సాం)',
          'వినియోగం: ఎలక్ట్రిక్ వాహనాలు, 5G టెలికాం మరియు రక్షణ చిప్స్',
        ],
        examTakeawayEn:
          'Reduces strategic supply-chain vulnerability and builds indigenous semiconductor talent for Industry 4.0.',
        examTakeawayTeEn:
          'దిగుమతులపై ఆధారపడటాన్ని తగ్గించి వ్యూహాత్మక ఎలక్ట్రానిక్స్ సరఫరా భద్రతను కల్పిస్తుంది.',
      },
      {
        id: 'fb-sci-4',
        headline: 'National Quantum Mission Establishes Four Thematic Hubs',
        date: 'Nov 2026',
        sourceName: 'Source: PIB',
        staticSyllabusLink: 'Science & Tech -> Quantum Computing & QKD',
        coreEventEn: [
          'DST’s National Quantum Mission operationalized four Thematic Hubs (T-Hubs) across IISc and IITs.',
          'Focuses on intermediate-scale quantum processors and Quantum Key Distribution (QKD) for secure networks.',
        ],
        coreEventTeEn: [
          'National Quantum Mission కింద IISc మరియు IITలలో 4 Thematic Hubs ప్రారంభమయ్యాయి.',
          'సురక్షిత కమ్యూనికేషన్ కోసం QKD మరియు క్వాంటమ్ ప్రాసెసర్ల అభివృద్ధిపై దృష్టి పెట్టారు.',
        ],
        prelimsFactSheetEn: [
          'Tenure & Budget: 2023–31 · ₹6,003.65 crore under DST',
          'Computing Target: 50–1,000 physical qubits in 8 years',
          '4 Domains: Quantum Computing, Communication, Sensing, Materials',
        ],
        prelimsFactSheetTeEn: [
          'కాలపరిమితి & బడ్జెట్: 2023–31 · ₹6,003.65 కోట్లు (DST)',
          'లక్ష్యం: 8 ఏళ్లలో 50–1,000 physical qubits',
          '4 విభాగాలు: Computing, Communication, Sensing, Materials',
        ],
        examTakeawayEn:
          'Prepares India for post-quantum cryptography and sovereign defence/financial network security.',
        examTakeawayTeEn:
          'భవిష్యత్ సైబర్ భద్రత మరియు క్వాంటమ్ ఆధారిత రక్షణ కమ్యూనికేషన్లలో భారత్‌ను ముందంజలో ఉంచుతుంది.',
      },
      {
        id: 'fb-sci-5',
        headline: 'BioE3 Policy Accelerates Biomanufacturing & NexCAR19 Access',
        date: 'Nov 2026',
        sourceName: 'Source: The Hindu',
        staticSyllabusLink: 'Science & Tech -> Biotechnology & CAR-T Therapy',
        coreEventEn: [
          'Department of Biotechnology rolled out BioE3 bio-foundry clusters for bio-based chemicals and precision medicine.',
          'Indigenous CAR-T cell therapy (NexCAR19) expanded across tertiary cancer centres at a fraction of global cost.',
        ],
        coreEventTeEn: [
          'Department of Biotechnology బయో-ఆధారిత రసాయనాలు, ఔషధాల కోసం BioE3 బయో-ఫౌండ్రీలను విస్తరించింది.',
          'స్వదేశీ CAR-T క్యాన్సర్ చికిత్స (NexCAR19) తక్కువ ఖర్చుతో ప్రధాన ఆసుపత్రుల్లో అందుబాటులోకి వచ్చింది.',
        ],
        prelimsFactSheetEn: [
          'BioE3: Biotechnology for Economy, Environment and Employment',
          'NexCAR19 Developers: IIT Bombay & Tata Memorial Centre (CDSCO approved)',
          'Bio-Economy Goal: $300 billion by 2030',
        ],
        prelimsFactSheetTeEn: [
          'BioE3: Biotechnology for Economy, Environment and Employment',
          'NexCAR19: IIT Bombay & Tata Memorial Centre అభివృద్ధి చేశాయి',
          'బయో-ఎకానమీ లక్ష్యం: 2030 నాటికి $300 బిలియన్లు',
        ],
        examTakeawayEn:
          'Demonstrates how public-funded biotech R&D translates into affordable life-saving healthcare and green industry.',
        examTakeawayTeEn:
          'ప్రభుత్వ పరిశోధనల ద్వారా ఖరీదైన క్యాన్సర్ చికిత్సలను సామాన్యులకు అందుబాటులోకి తీసుకురావచ్చు.',
      },
    ],
    sources: [],
  },
  'Environment & Geography': {
    items: [
      {
        id: 'fb-env-1',
        headline: 'India Ramsar Wetlands Network & MISHTI Mangrove Restoration',
        date: 'Nov 2026',
        sourceName: 'Source: PIB',
        staticSyllabusLink: 'Environment -> Ramsar Convention & Wetlands',
        coreEventEn: [
          'MoEFCC expanded community-led conservation across India’s 85+ Ramsar wetlands of international importance.',
          'MISHTI mangrove plantation drive scaled along eastern coastal deltas including Godavari-Krishna estuaries.',
        ],
        coreEventTeEn: [
          'భారత్‌లోని 85+ Ramsar చిత్తడి నేలల సంరక్షణను పర్యావరణ శాఖ విస్తరించింది.',
          'గోదావరి-కృష్ణా తీర ప్రాంతాల్లో MISHTI పథకం కింద మడ అడవుల (Mangroves) పెంపకం చేపట్టారు.',
        ],
        prelimsFactSheetEn: [
          'Ramsar Convention: Signed 2 Feb 1971 in Iran (World Wetlands Day: Feb 2)',
          'Top States: Tamil Nadu (highest sites) followed by Uttar Pradesh',
          'First Indian Sites (1981): Chilika Lake (Odisha) & Keoladeo NP (Rajasthan)',
        ],
        prelimsFactSheetTeEn: [
          'రామ్‌సర్ ఒప్పందం: 1971 Feb 2 (ప్రపంచ చిత్తడి నేలల దినోత్సవం: Feb 2)',
          'అత్యధిక సైట్లు: తమిళనాడు (మొదటి స్థానం), ఉత్తరప్రదేశ్ (రెండవ)',
          'తొలి సైట్లు (1981): చిల్కా సరస్సు & కియోలాడియో నేషనల్ పార్క్',
        ],
        examTakeawayEn:
          'Healthy wetlands and mangroves act as natural coastal storm shields and high-density carbon sinks.',
        examTakeawayTeEn:
          'చిత్తడి నేలలు, మడ అడవులు తుఫానుల నుండి తీరాన్ని రక్షిస్తూ కార్బన్‌ను శోషిస్తాయి.',
      },
      {
        id: 'fb-env-2',
        headline: 'National Green Hydrogen Mission & SIGHT Electrolyzer Tenders',
        date: 'Nov 2026',
        sourceName: 'Source: PIB / The Indian Express',
        staticSyllabusLink: 'Environment -> Panchamrit & Net Zero 2070',
        coreEventEn: [
          'MNRE advanced SIGHT incentives for domestic electrolyzer manufacturing and green ammonia hubs.',
          'Supports India’s target of producing 5 MMT of green hydrogen annually by 2030.',
        ],
        coreEventTeEn: [
          'దేశీయ ఎలక్ట్రోలైజర్ల తయారీ కోసం MNRE SIGHT ప్రోత్సాహకాలను ముందుకు తీసుకెళ్లింది.',
          '2030 నాటికి ఏటా 5 MMT గ్రీన్ హైడ్రోజన్ ఉత్పత్తి లక్ష్యానికి మద్దతు ఇస్తుంది.',
        ],
        prelimsFactSheetEn: [
          'Outlay: ₹19,744 crore · Production Target: 5 MMT/year by 2030',
          'Renewable Requirement: ~125 GW additional RE capacity',
          'SIGHT: Strategic Interventions for Green Hydrogen Transition',
        ],
        prelimsFactSheetTeEn: [
          'బడ్జెట్: ₹19,744 కోట్లు · లక్ష్యం: 2030 నాటికి ఏటా 5 MMT',
          'అవసరమైన విద్యుత్: ~125 GW అదనపు పునరుత్పాదక శక్తి',
          'SIGHT: Strategic Interventions for Green Hydrogen Transition',
        ],
        examTakeawayEn:
          'Decarbonizes hard-to-abate steel and fertilizer sectors while positioning India as a clean fuel exporter.',
        examTakeawayTeEn:
          'ఉక్కు, ఎరువుల రంగాల్లో కర్బన ఉద్గారాలను తగ్గించి భారత్‌ను గ్రీన్ ఎనర్జీ ఎగుమతిదారుగా మారుస్తుంది.',
      },
      {
        id: 'fb-env-3',
        headline: 'Godavari-Krishna Basin Interlinking & Polavaram National Project',
        date: 'Nov 2026',
        sourceName: 'Source: The Hindu',
        staticSyllabusLink: 'Geography -> Peninsular Rivers & AP Act Sec 90',
        coreEventEn: [
          'Water Resources authorities reviewed Godavari-Krishna basin storage and Polavaram headworks progress.',
          'Focuses on stabilizing irrigation for coastal districts and drought-prone uplands.',
        ],
        coreEventTeEn: [
          'గోదావరి-కృష్ణా బేసిన్ నీటి నిల్వ మరియు పోలవరం ప్రధాన పనుల పురోగతిని జలవనరుల శాఖ సమీక్షించింది.',
          'తీర ప్రాంత జిల్లాలతో పాటు మెట్ట ప్రాంతాలకు సాగునీరు స్థిరపరచడంపై దృష్టి పెట్టింది.',
        ],
        prelimsFactSheetEn: [
          'Godavari Length: 1,465 km (Origin: Trimbakeshwar, Maharashtra)',
          'Statutory Link: Section 90 of AP Reorganization Act 2014 (National Project)',
          'Major Tributaries: Pranhita, Indravati, Sabari (Left); Manjira (Right)',
        ],
        prelimsFactSheetTeEn: [
          'గోదావరి పొడవు: 1,465 km (జన్మస్థలం: త్రయంబకేశ్వర్, మహారాష్ట్ర)',
          'చట్టం: AP విభజన చట్టం Section 90 ప్రకారం జాతీయ ప్రాజెక్ట్',
          'ఉపనదులు: ప్రాణహిత, ఇంద్రావతి, శబరి (ఎడమ); మంజీర (కుడి)',
        ],
        examTakeawayEn:
          'Inter-basin river management reduces regional drought vulnerability and boosts agricultural resilience.',
        examTakeawayTeEn:
          'నదుల అనుసంధానం ద్వారా కరువు నివారణ మరియు వ్యవసాయ ఉత్పాదకత పెరుగుతాయి.',
      },
      {
        id: 'fb-env-4',
        headline: 'Wildlife Protection Act Schedules & Tiger Corridor Monitoring',
        date: 'Nov 2026',
        sourceName: 'Source: PIB',
        staticSyllabusLink: 'Environment -> WPA 1972 (2022 Amendment) & NTCA',
        coreEventEn: [
          'NTCA reviewed M-STrIPES digital patrolling across tiger corridors including Nagarjunasagar-Srisailam.',
          'Highlighted rationalized 4-Schedule protection framework under the 2022 WPA Amendment.',
        ],
        coreEventTeEn: [
          'నాగార్జునసాగర్-శ్రీశైలం సహా ప్రధాన టైగర్ కారిడార్లలో M-STrIPES గస్తీని NTCA సమీక్షించింది.',
          '2022 WPA సవరణ ప్రకారం 4 షెడ్యూళ్ల వన్యప్రాణి రక్షణ చట్టాన్ని అమలు చేస్తోంది.',
        ],
        prelimsFactSheetEn: [
          'WPA Amendment 2022: Reduced 6 Schedules to 4 Schedules (Sched IV = CITES)',
          'Largest Tiger Reserve: Nagarjunasagar-Srisailam (AP & Telangana)',
          'Global Share: India hosts >75% of wild tigers (Project Tiger launched 1973)',
        ],
        prelimsFactSheetTeEn: [
          'WPA సవరణ 2022: 6 షెడ్యూళ్లను 4 కు తగ్గించారు (Sched IV = CITES)',
          'అతిపెద్ద టైగర్ రిజర్వ్: నాగార్జునసాగర్-శ్రీశైలం',
          'భారత్ వాటా: ప్రపంచ పులులలో 75%+ (Project Tiger: 1973)',
        ],
        examTakeawayEn:
          'Corridor connectivity prevents genetic isolation of apex predators and mitigates human-wildlife conflict.',
        examTakeawayTeEn:
          'టైగర్ కారిడార్ల రక్షణ వల్ల వన్యప్రాణి సంరక్షణతో పాటు మానవ-జంతు ఘర్షణ తగ్గుతుంది.',
      },
      {
        id: 'fb-env-5',
        headline: 'Mission Mausam & Northeast Monsoon Rainfall Patterns Over Southern Coast',
        date: 'Nov 2026',
        sourceName: 'Source: The Indian Express',
        staticSyllabusLink: 'Geography -> Indian Monsoon & ENSO / IOD',
        coreEventEn: [
          'IMD tracked active Northeast Monsoon troughs bringing seasonal rains to Tamil Nadu and Coastal Andhra Pradesh.',
          'Mission Mausam deployed upgraded Doppler weather radars for hyper-local cyclone and flood forecasting.',
        ],
        coreEventTeEn: [
          'ఈశాన్య రుతుపవనాల (NE Monsoon) వల్ల తమిళనాడు, కోస్తా ఆంధ్రాలో వర్షపాత పరిస్థితులను IMD అంచనా వేసింది.',
          'Mission Mausam కింద తుఫాను, వరద హెచ్చరికల కోసం ఆధునిక డాప్లర్ రాడార్లను ఏర్పాటు చేస్తున్నారు.',
        ],
        prelimsFactSheetEn: [
          'NE Monsoon Season: October–December (Main rain season for Coromandel Coast)',
          'Mission Mausam Outlay: ₹2,000 crore over 2 years under MoES',
          'Key Drivers: La Niña & Positive IOD generally favour strong Indian rainfall',
        ],
        prelimsFactSheetTeEn: [
          'NE Monsoon కాలం: అక్టోబర్–డిసెంబర్ (కోరమాండల్ తీరానికి ప్రధానం)',
          'Mission Mausam: ₹2,000 కోట్లతో MoES కార్యక్రమం',
          'ప్రభావిత అంశాలు: La Niña మరియు Positive IOD భారత్ వర్షాలకు అనుకూలం',
        ],
        examTakeawayEn:
          'Accurate hyper-local weather prediction minimizes agricultural losses and coastal disaster fatalities.',
        examTakeawayTeEn:
          'ఖచ్చితమైన వాతావరణ ముందస్తు అంచనాలు రైతుల నష్టాలను మరియు తుఫాను ప్రాణనష్టాన్ని తగ్గిస్తాయి.',
      },
    ],
    sources: [],
  },
  'International Relations': {
    items: [
      {
        id: 'fb-ir-1',
        headline: 'BRICS+ Local Currency Trade & Global South Cooperation Agenda',
        date: 'Nov 2026',
        sourceName: 'Source: The Hindu',
        staticSyllabusLink: 'International Relations -> BRICS+ & New Development Bank',
        coreEventEn: [
          'Expanded BRICS+ grouping advanced discussions on local-currency settlement and resilient supply chains.',
          'India underscored UN Security Council reform and Voice of Global South financing priorities.',
        ],
        coreEventTeEn: [
          'విస్తరించిన BRICS+ కూటమి స్థానిక కరెన్సీల్లో వాణిజ్యం మరియు సరఫరా గొలుసుల బలోపేతంపై చర్చించింది.',
          'UNSC సంస్కరణలు మరియు గ్లోబల్ సౌత్ దేశాల అభివృద్ధి అవసరాలను భారత్ ప్రస్తావించింది.',
        ],
        prelimsFactSheetEn: [
          'Original 5 + New Members: Egypt, Ethiopia, Iran, UAE, Indonesia',
          'NDB HQ: Shanghai, China (Established 2014 Fortaleza Declaration)',
          'India’s Stance: Multi-alignment & strategic autonomy (not anti-West)',
        ],
        prelimsFactSheetTeEn: [
          'కొత్త సభ్యదేశాలు: ఈజిప్ట్, ఇథియోపియా, ఇరాన్, UAE, ఇండోనేషియా',
          'NDB ప్రధాన కార్యాలయం: షాంఘై (2014 Fortaleza ప్రకటన)',
          'భారత విధానం: బహుళ-అనుసంధానం (Strategic Autonomy)',
        ],
        examTakeawayEn:
          'Reflects India’s diplomatic balancing act between Western partnerships and Global South multilateral platforms.',
        examTakeawayTeEn:
          'పాశ్చాత్య దేశాలు మరియు గ్లోబల్ సౌత్ కూటముల మధ్య భారత్ సమతుల్య దౌత్యాన్ని ప్రతిబింబిస్తుంది.',
      },
      {
        id: 'fb-ir-2',
        headline: 'QUAD Indo-Pacific Maritime Awareness (IPMDA) & Critical Tech',
        date: 'Nov 2026',
        sourceName: 'Source: The Indian Express',
        staticSyllabusLink: 'International Relations -> QUAD & Indo-Pacific Strategy',
        coreEventEn: [
          'QUAD partners (India, USA, Japan, Australia) reviewed satellite maritime domain awareness across the Indian Ocean.',
          'Expanded Open-RAN telecom resilience, undersea cable security, and HADR readiness.',
        ],
        coreEventTeEn: [
          'QUAD దేశాలు (భారత్, USA, జపాన్, ఆస్ట్రేలియా) హిందూ మహాసముద్రంలో సముద్ర భద్రత (IPMDA) పై సమీక్షించాయి.',
          'Open-RAN 5G టెలికాం, సముద్రగర్భ కేబుళ్ల భద్రత మరియు విపత్తు సహాయక చర్యలను విస్తరించాయి.',
        ],
        prelimsFactSheetEn: [
          'QUAD Members: India, USA, Japan, Australia (Revived 2017)',
          'Key Initiative: IPMDA (Indo-Pacific Partnership for Maritime Domain Awareness)',
          'Malabar Exercise: Annual naval exercise involving all 4 QUAD navies',
        ],
        prelimsFactSheetTeEn: [
          'సభ్యదేశాలు: భారత్, USA, జపాన్, ఆస్ట్రేలియా',
          'కార్యక్రమం: IPMDA (సముద్ర పర్యవేక్షణ సహకారం)',
          'యుద్ధ విన్యాసం: మలబార్ (Malabar) నౌకాదళ విన్యాసాలు',
        ],
        examTakeawayEn:
          'Reinforces a free, open, rules-based Indo-Pacific aligned with India’s SAGAR maritime doctrine.',
        examTakeawayTeEn:
          'స్వేచ్ఛాయుత, నియమబద్ధమైన ఇండో-పసిఫిక్ ప్రాంతం కోసం భారత్ SAGAR దృష్టికోణానికి బలం చేకూరుస్తుంది.',
      },
      {
        id: 'fb-ir-3',
        headline: 'IMEC (India-Middle East-Europe Economic Corridor) Port & Rail Planning',
        date: 'Nov 2026',
        sourceName: 'Source: Daily UPSC Editorial',
        staticSyllabusLink: 'International Relations -> Geoeconomics & Connectivity',
        coreEventEn: [
          'Working groups progressed multimodal port-rail customs harmonization along the IMEC East and Northern corridors.',
          'Integrates clean hydrogen pipelines and high-capacity optical fibre cables alongside container freight.',
        ],
        coreEventTeEn: [
          'IMEC కారిడార్‌లో పోర్ట్-రైలు కస్టమ్స్ సమన్వయంపై వర్కింగ్ గ్రూపులు ముందుకు సాగాయి.',
          'సరుకు రవాణాతో పాటు గ్రీన్ హైడ్రోజన్ పైపులైన్లు మరియు ఆప్టికల్ ఫైబర్ కేబుళ్లను అనుసంధానిస్తుంది.',
        ],
        prelimsFactSheetEn: [
          'Announced: 2023 G20 New Delhi Summit (MoU)',
          'Signatories: India, USA, Saudi Arabia, UAE, EU, France, Germany, Italy',
          'Two Legs: Eastern Corridor (India to Gulf) & Northern Corridor (Gulf to Europe)',
        ],
        prelimsFactSheetTeEn: [
          'ప్రకటన: 2023 G20 న్యూఢిల్లీ సదస్సు',
          'దేశాలు: భారత్, USA, సౌదీ, UAE, EU, ఫ్రాన్స్, జర్మనీ, ఇటలీ',
          'భాగాలు: తూర్పు కారిడార్ (భారత్-గల్ఫ్) & ఉత్తర కారిడార్ (గల్ఫ్-యూరప్)',
        ],
        examTakeawayEn:
          'Offers India a strategic connectivity alternative reducing transit times to Europe by up to 40%.',
        examTakeawayTeEn:
          'యూరప్‌కు రవాణా సమయాన్ని 40% వరకు తగ్గించే వ్యూహాత్మక వాణిజ్య మార్గంగా నిలుస్తుంది.',
      },
      {
        id: 'fb-ir-4',
        headline: 'India-EFTA TEPA Investment Facilitation Desk & Pharma Access',
        date: 'Nov 2026',
        sourceName: 'Source: PIB',
        staticSyllabusLink: 'International Relations -> Bilateral & Plurilateral FTAs',
        coreEventEn: [
          'Dedicated EFTA investment desk coordinated European precision engineering and green-tech capital inflows.',
          'TEPA marks India’s first FTA linking tariff concessions to binding FDI and job targets.',
        ],
        coreEventTeEn: [
          'యూరోపియన్ ఇంజనీరింగ్ మరియు గ్రీన్-టెక్ పెట్టుబడుల కోసం ప్రత్యేక EFTA డెస్క్ సమన్వయం చేస్తోంది.',
          'టారిఫ్ రాయితీలను నిర్దిష్ట FDI మరియు ఉద్యోగ లక్ష్యాలతో అనుసంధానించిన తొలి భారత FTA ఇది.',
        ],
        prelimsFactSheetEn: [
          'EFTA 4 Nations: Switzerland, Norway, Iceland, Liechtenstein (Non-EU)',
          'Commitment: $100 billion FDI over 15 years & 1 million direct jobs in India',
          'Agreement Name: Trade and Economic Partnership Agreement (TEPA)',
        ],
        prelimsFactSheetTeEn: [
          'EFTA 4 దేశాలు: స్విట్జర్లాండ్, నార్వే, ఐస్‌లాండ్, లీచ్‌టెన్‌స్టెయిన్',
          'ఒప్పంద హామీ: 15 ఏళ్లలో $100 బిలియన్ల FDI & 10 లక్షల ఉద్యోగాలు',
          'పేరు: Trade and Economic Partnership Agreement (TEPA)',
        ],
        examTakeawayEn:
          'Creates a modern FTA template prioritizing technology transfer, skilled employment, and high-value manufacturing.',
        examTakeawayTeEn:
          'సాంకేతిక బదిలీ మరియు నైపుణ్య ఉద్యోగాల కల్పనకు కొత్త FTA నమూనాను అందిస్తుంది.',
      },
      {
        id: 'fb-ir-5',
        headline: 'ISA & CDRI Climate Diplomacy Across Global South Island Nations',
        date: 'Nov 2026',
        sourceName: 'Source: PIB / The Hindu',
        staticSyllabusLink: 'International Relations -> India-Led Global Institutions',
        coreEventEn: [
          'International Solar Alliance (ISA) and CDRI scaled resilient solar microgrids in Small Island Developing States.',
          'Global Biofuels Alliance harmonized ethanol blending standards with partner nations.',
        ],
        coreEventTeEn: [
          'ISA మరియు CDRI చిన్న ద్వీప దేశాల్లో (SIDS) విపత్తు తట్టుకునే సోలార్ మైక్రోగ్రిడ్లను విస్తరించాయి.',
          'Global Biofuels Alliance భాగస్వామ్య దేశాలతో ఇథనాల్ బ్లెండింగ్ ప్రమాణాలను సమన్వయం చేసింది.',
        ],
        prelimsFactSheetEn: [
          'ISA HQ: Gurugram, India (Co-founded by India & France at COP21, 2015)',
          'CDRI HQ: New Delhi (Launched 2019 UN Climate Action Summit; IRIS for SIDS)',
          'GBA: Global Biofuels Alliance launched during 2023 G20 New Delhi Summit',
        ],
        prelimsFactSheetTeEn: [
          'ISA ప్రధాన కార్యాలయం: గురుగ్రామ్ (2015 COP21 లో భారత్-ఫ్రాన్స్ స్థాపన)',
          'CDRI ప్రధాన కార్యాలయం: న్యూఢిల్లీ (ద్వీప దేశాల కోసం IRIS పథకం)',
          'GBA: 2023 G20 న్యూఢిల్లీ సదస్సులో ప్రారంభమైంది',
        ],
        examTakeawayEn:
          'Establishes India as a normative leader in climate-resilient infrastructure and clean energy diplomacy.',
        examTakeawayTeEn:
          'ప్రపంచ వాతావరణ దౌత్యంలో భారత్‌ను బాధ్యతాయుతమైన నాయకత్వ స్థానంలో నిలబెడుతుంది.',
      },
    ],
    sources: [],
  },
};
