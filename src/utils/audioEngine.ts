import { useCallback, useEffect, useRef, useState } from 'react';
import { NoteLanguage } from '../types';

export interface NarrationSegment {
  label: string;
  text: string;
}

export type AudioStatus = 'idle' | 'loading' | 'playing' | 'paused';

// ============================================================================
// 1. PURE TELUGU PHONETIC CONVERTER (FOR te-IN BROWSER VOICE — ZERO LATIN)
// ============================================================================

const TELUGU_NUMBER_WORDS: Record<number, string> = {
  1: 'ఒకటి',
  2: 'రెండు',
  3: 'మూడు',
  4: 'నాలుగు',
  5: 'ఐదు',
  6: 'ఆరు',
  7: 'ఏడు',
  8: 'ఎనిమిది',
  9: 'తొమ్మిది',
  10: 'పది',
  11: 'పదకొండు',
  12: 'పన్నెండు',
  13: 'పదమూడు',
  14: 'పద్నాలుగు',
  15: 'పదిహేను',
  16: 'పదహారు',
  17: 'పదిహేడు',
  18: 'పద్దెనిమిది',
  19: 'పందొమ్మిది',
  20: 'ఇరవై',
  21: 'ఇరవై ఒకటి',
  22: 'ఇరవై రెండు',
  23: 'ఇరవై మూడు',
  24: 'ఇరవై నాలుగు',
  25: 'ఇరవై ఐదు',
};

const TELUGU_ACRONYMS: Record<string, string> = {
  UPSC: 'యూపీఎస్సీ',
  CSE: 'సీఎస్ఈ',
  APPSC: 'ఏపీపీఎస్సీ',
  SSC: 'ఎస్ఎస్సీ',
  CGL: 'సీజీఎల్',
  RRB: 'ఆర్ఆర్బీ',
  NTPC: 'ఎన్టీపీసీ',
  IBPS: 'ఐబీపీఎస్',
  PO: 'పీఓ',
  RBI: 'ఆర్బీఐ',
  SEBI: 'సెబీ',
  NABARD: 'నాబార్డ్',
  SIDBI: 'సిడ్బీ',
  NITI: 'నీతి',
  PIB: 'పీఐబీ',
  GDP: 'జీడీపీ',
  GNP: 'జీఎన్పీ',
  CPI: 'సీపీఐ',
  WPI: 'డబ్ల్యూపీఐ',
  MPC: 'ఎంపీసీ',
  CRR: 'సీఆర్ఆర్',
  SLR: 'ఎస్ఎల్ఆర్',
  SDF: 'ఎస్డీఎఫ్',
  MSF: 'ఎంఎస్ఎఫ్',
  FRBM: 'ఎఫ్ఆర్బీఎం',
  GST: 'జీఎస్టీ',
  NPA: 'ఎన్పీఏ',
  NPAs: 'ఎన్పీఏలు',
  SARFAESI: 'సర్ఫేసీ',
  IBC: 'ఐబీసీ',
  ISRO: 'ఇస్రో',
  DRDO: 'డీఆర్డీఓ',
  PSLV: 'పీఎస్ఎల్వీ',
  GSLV: 'జీఎస్ఎల్వీ',
  AI: 'ఏఐ',
  CRISPR: 'క్రిస్పర్',
  DNA: 'డీఎన్ఏ',
  RNA: 'ఆర్ఎన్ఏ',
  COP: 'కాప్',
  UNFCCC: 'యూఎన్ఎఫ్సీసీసీ',
  IUCN: 'ఐయూసీఎన్',
  WPA: 'డబ్ల్యూపీఏ',
  EPA: 'ఈపీఏ',
  FCA: 'ఎఫ్సీఏ',
  UNESCO: 'యునెస్కో',
  WHO: 'డబ్ల్యూహెచ్ఓ',
  WTO: 'డబ్ల్యూటీఓ',
  IMF: 'ఐఎంఎఫ్',
  BRICS: 'బ్రిక్స్',
  QUAD: 'క్వాడ్',
  BIMSTEC: 'బిమ్స్‌టెక్',
  G20: 'జీ ఇరవై',
  CAG: 'కాగ్',
  CEC: 'సీఈసీ',
  EC: 'ఈసీ',
  SC: 'ఎస్సీ',
  HC: 'హెచ్సీ',
  PIL: 'పిల్',
  DPSP: 'డీపీఎస్పీ',
  DPSPs: 'డీపీఎస్పీలు',
  FR: 'ఎఫ్ఆర్',
  FD: 'ఎఫ్డీ',
  MP: 'ఎంపీ',
  MLA: 'ఎమ్మెల్యే',
  MLC: 'ఎమ్మెల్సీ',
  CM: 'సీఎం',
  PM: 'పీఎం',
  RTI: 'ఆర్టీఐ',
  BNS: 'బీఎన్ఎస్',
  BNSS: 'బీఎన్ఎస్ఎస్',
  BSA: 'బీఎస్ఏ',
  IPC: 'ఐపీసీ',
  CrPC: 'సీఆర్పీసీ',
  CPC: 'సీపీసీ',
  PYQ: 'పీవైక్యూ',
  PYQs: 'పీవైక్యూలు',
  GS: 'జీఎస్',
  NGO: 'ఎన్జీఓ',
  SHG: 'ఎస్హెచ్జీ',
  FDI: 'ఎఫ్డీఐ',
  FPI: 'ఎఫ్పీఐ',
  FII: 'ఎఫ్ఐఐ',
  REER: 'రీర్',
  NEER: 'నీర్',
  BoP: 'బీఓపీ',
  CAD: 'సీఏడీ',
  MSP: 'ఎంఎస్పీ',
  APMC: 'ఏపీఎంసీ',
  NPCI: 'ఎన్పీసీఐ',
  UPI: 'యూపీఐ',
  IMPS: 'ఐఎంపీఎస్',
  NEFT: 'ఎన్ఈఎఫ్టీ',
  RTGS: 'ఆర్టీజీఎస్',
  CBDC: 'సీబీడీసీ',
  KYC: 'కేవైసీ',
  AML: 'ఏఎంఎల్',
  FATF: 'ఎఫ్ఏటీఎఫ్',
  SDG: 'ఎస్డీజీ',
  HDI: 'హెచ్డీఐ',
  NFHS: 'ఎన్ఎఫ్హెచ్ఎస్',
  ARC: 'ఏఆర్సీ',
  GSDP: 'జీఎస్డీపీ',
  AP: 'ఏపీ',
  GOI: 'జీఓఐ',
  UT: 'యూటీ',
  UTs: 'యూటీలు',
  FC: 'ఎఫ్సీ',
  ITCZ: 'ఐటీసీజెడ్',
  ENSO: 'ఎన్సో',
  IOD: 'ఐఓడీ',
};

const TELUGU_PHRASE_DICT: Array<[RegExp, string]> = [
  [/\bEmergency Provisions\b/gi, 'ఎమర్జెన్సీ ప్రొవిజన్స్'],
  [/\bFundamental Rights\b/gi, 'ఫండమెంటల్ రైట్స్'],
  [/\bFundamental Duties\b/gi, 'ఫండమెంటల్ డ్యూటీస్'],
  [/\bDirective Principles\b/gi, 'డైరెక్టివ్ ప్రిన్సిపుల్స్'],
  [/\bBasic Structure\b/gi, 'బేసిక్ స్ట్రక్చర్'],
  [/\bJudicial Review\b/gi, 'జ్యుడీషియల్ రివ్యూ'],
  [/\bSupreme Court\b/gi, 'సుప్రీంకోర్టు'],
  [/\bHigh Court\b/gi, 'హైకోర్టు'],
  [/\bConstitutional Amendment\b/gi, 'రాజ్యాంగ సవరణ'],
  [/\bConstitutional\b/gi, 'కాన్‌స్టిట్యూషనల్'],
  [/\bConstitution\b/gi, 'రాజ్యాంగం'],
  [/\bAmendment\b/gi, 'అమెండ్‌మెంట్'],
  [/\bParliament\b/gi, 'పార్లమెంట్'],
  [/\bLok Sabha\b/gi, 'లోక్‌సభ'],
  [/\bRajya Sabha\b/gi, 'రాజ్యసభ'],
  [/\bPrime Minister\b/gi, 'ప్రైమ్ మినిస్టర్'],
  [/\bPresident\b/gi, 'ప్రెసిడెంట్'],
  [/\bGovernor\b/gi, 'గవర్నర్'],
  [/\bUnion Budget\b/gi, 'యూనియన్ బడ్జెట్'],
  [/\bEconomic Survey\b/gi, 'ఎకనామిక్ సర్వే'],
  [/\bMonetary Policy\b/gi, 'మానిటరీ పాలసీ'],
  [/\bFiscal Policy\b/gi, 'ఫిస్కల్ పాలసీ'],
  [/\bFiscal Deficit\b/gi, 'ఫిస్కల్ డెఫిసిట్'],
  [/\bBifurcation Act\b/gi, 'బైఫర్కేషన్ యాక్ట్'],
  [/\bReorganization Act\b/gi, 'రీఆర్గనైజేషన్ యాక్ట్'],
  [/\bStatic Foundation\b/gi, 'స్టాటిక్ ఫౌండేషన్'],
  [/\bCurrent Linkage\b/gi, 'కరెంట్ లింకేజ్'],
  [/\bCurrent Affairs\b/gi, 'కరెంట్ అఫైర్స్'],
  [/\bPrelims Edge\b/gi, 'ప్రిలిమ్స్ ఎడ్జ్'],
  [/\bExaminer Traps\b/gi, 'ఎగ్జామినర్ ట్రాప్స్'],
  [/\bCommon Prelims Traps\b/gi, 'కామన్ ప్రిలిమ్స్ ట్రాప్స్'],
  [/\bMains Blueprint\b/gi, 'మెయిన్స్ బ్లూప్రింట్'],
  [/\bQuick Revision\b/gi, 'క్విక్ రివిజన్'],
  [/\bWay Forward\b/gi, 'వే ఫార్వర్డ్'],
  [/\bSignificance\b/gi, 'సిగ్నిఫికెన్స్'],
  [/\bChallenges\b/gi, 'ఛాలెంజెస్'],
  [/\bProvisions\b/gi, 'ప్రొవిజన్స్'],
  [/\bProvision\b/gi, 'ప్రొవిజన్'],
  [/\bEmergency\b/gi, 'ఎమర్జెన్సీ'],
  [/\bSchedules\b/gi, 'షెడ్యూల్స్'],
  [/\bSchedule\b/gi, 'షెడ్యూల్'],
  [/\bPreamble\b/gi, 'ప్రియాంబుల్'],
  [/\bArticles\b/gi, 'ఆర్టికల్స్'],
  [/\bArticle\b/gi, 'ఆర్టికల్'],
  [/\bSection\b/gi, 'సెక్షన్'],
  [/\bChapter\b/gi, 'చాప్టర్'],
  [/\bPrelims\b/gi, 'ప్రిలిమ్స్'],
  [/\bMains\b/gi, 'మెయిన్స్'],
  [/\bInterview\b/gi, 'ఇంటర్వ్యూ'],
  [/\bGovernance\b/gi, 'గవర్నెన్స్'],
  [/\bEconomy\b/gi, 'ఎకానమీ'],
  [/\bPolity\b/gi, 'పాలిటీ'],
  [/\bHistory\b/gi, 'హిస్టరీ'],
  [/\bGeography\b/gi, 'జియోగ్రఫీ'],
  [/\bEnvironment\b/gi, 'ఎన్విరాన్మెంట్'],
  [/\bEcology\b/gi, 'ఎకాలజీ'],
  [/\bScience\b/gi, 'సైన్స్'],
  [/\bTechnology\b/gi, 'టెక్నాలజీ'],
  [/\bInternational Relations\b/gi, 'ఇంటర్నేషనల్ రిలేషన్స్'],
  [/\bIndia\b/gi, 'ఇండియా'],
  [/\bIndian\b/gi, 'ఇండియన్'],
  [/\bAndhra Pradesh\b/gi, 'ఆంధ్రప్రదేశ్'],
  [/\bBudget\b/gi, 'బడ్జెట్'],
  [/\bInflation\b/gi, 'ఇన్ఫ్లేషన్'],
  [/\bBanking\b/gi, 'బ్యాంకింగ్'],
  [/\bScheme\b/gi, 'స్కీమ్'],
  [/\bSchemes\b/gi, 'స్కీమ్స్'],
  [/\bPart\b/gi, 'పార్ట్'],
  [/\bAct\b/gi, 'యాక్ట్'],
  [/\bBill\b/gi, 'బిల్లు'],
  [/\bLaw\b/gi, 'లా'],
  [/\bCourt\b/gi, 'కోర్టు'],
  [/\bState\b/gi, 'స్టేట్'],
  [/\bUnion\b/gi, 'యూనియన్'],
  [/\bCentral\b/gi, 'సెంట్రల్'],
  [/\bCommittee\b/gi, 'కమిటీ'],
  [/\bCommission\b/gi, 'కమిషన్'],
  [/\bReport\b/gi, 'రిపోర్ట్'],
  [/\bIndex\b/gi, 'ఇండెక్స్'],
  [/\bRights\b/gi, 'రైట్స్'],
  [/\bRight\b/gi, 'రైట్'],
  [/\bPower\b/gi, 'పవర్'],
  [/\bPowers\b/gi, 'పవర్స్'],
  [/\bSystem\b/gi, 'సిస్టమ్'],
  [/\bPolicy\b/gi, 'పాలసీ'],
  [/\bReform\b/gi, 'రిఫార్మ్'],
  [/\bReforms\b/gi, 'రిఫార్మ్స్'],
  [/\bOverview\b/gi, 'ఓవర్‌వ్యూ'],
  [/\bSummary\b/gi, 'సమ్మరీ'],
  [/\bTrap\b/gi, 'ట్రాప్'],
];

const LETTER_TO_TELUGU_NAME: Record<string, string> = {
  A: 'ఏ',
  B: 'బీ',
  C: 'సీ',
  D: 'డీ',
  E: 'ఈ',
  F: 'ఎఫ్',
  G: 'జీ',
  H: 'హెచ్',
  I: 'ఐ',
  J: 'జే',
  K: 'కే',
  L: 'ఎల్',
  M: 'ఎమ్',
  N: 'ఎన్',
  O: 'ఓ',
  P: 'పీ',
  Q: 'క్యూ',
  R: 'ఆర్',
  S: 'ఎస్',
  T: 'టీ',
  U: 'యూ',
  V: 'వీ',
  W: 'డబ్ల్యూ',
  X: 'ఎక్స్',
  Y: 'వై',
  Z: 'జెడ్',
};

function parseRomanNumeral(roman: string): number | null {
  const upper = roman.toUpperCase();
  if (!/^[IVXLCDM]+$/.test(upper)) return null;
  const map: Record<string, number> = {
    I: 1,
    V: 5,
    X: 10,
    L: 50,
    C: 100,
    D: 500,
    M: 1000,
  };
  let total = 0;
  for (let i = 0; i < upper.length; i++) {
    const cur = map[upper[i]];
    const next = map[upper[i + 1]] ?? 0;
    total += cur < next ? -cur : cur;
  }
  return total > 0 && total <= 100 ? total : null;
}

function numberToTeluguWord(n: number): string {
  return TELUGU_NUMBER_WORDS[n] ?? String(n);
}

const CONSONANT_BASE: Array<[string, string]> = [
  ['sh', 'ష'],
  ['ch', 'చ'],
  ['th', 'థ'],
  ['ph', 'ఫ'],
  ['gh', 'ఘ'],
  ['bh', 'భ'],
  ['dh', 'ధ'],
  ['kh', 'ఖ'],
  ['zh', 'జ'],
  ['qu', 'క్వ'],
  ['ck', 'క్'],
  ['ng', 'ంగ్'],
  ['b', 'బ'],
  ['c', 'క'],
  ['d', 'డ'],
  ['f', 'ఫ'],
  ['g', 'గ'],
  ['h', 'హ'],
  ['j', 'జ'],
  ['k', 'క'],
  ['l', 'ల'],
  ['m', 'మ'],
  ['n', 'న'],
  ['p', 'ప'],
  ['q', 'క'],
  ['r', 'ర'],
  ['s', 'స'],
  ['t', 'ట'],
  ['v', 'వ'],
  ['w', 'వ'],
  ['x', 'క్స'],
  ['y', 'య'],
  ['z', 'జ'],
];

const VOWEL_INDEPENDENT: Array<[string, string]> = [
  ['tion', 'షన్'],
  ['sion', 'షన్'],
  ['ee', 'ఈ'],
  ['ea', 'ఈ'],
  ['oo', 'ఊ'],
  ['ai', 'ఐ'],
  ['ay', 'ఏ'],
  ['ei', 'ఏ'],
  ['ey', 'ఏ'],
  ['oa', 'ఓ'],
  ['ou', 'ఔ'],
  ['ow', 'ఔ'],
  ['au', 'ఔ'],
  ['aa', 'ఆ'],
  ['a', 'అ'],
  ['e', 'ఎ'],
  ['i', 'ఇ'],
  ['o', 'ఒ'],
  ['u', 'అ'],
];

const VOWEL_MATRA: Array<[string, string]> = [
  ['ee', 'ీ'],
  ['ea', 'ీ'],
  ['oo', 'ూ'],
  ['ai', 'ై'],
  ['ay', 'ే'],
  ['ei', 'ే'],
  ['ey', 'ీ'],
  ['oa', 'ో'],
  ['ou', 'ౌ'],
  ['ow', 'ౌ'],
  ['au', 'ౌ'],
  ['aa', 'ా'],
  ['a', 'ా'],
  ['e', 'ె'],
  ['i', 'ి'],
  ['o', 'ొ'],
  ['u', 'ు'],
];

/**
 * Phonetic fallback transliterator ensuring ANY arbitrary English word
 * becomes readable Telugu Unicode script with zero Latin characters left behind.
 */
function transliterateEnglishWordToTelugu(word: string): string {
  if (!word) return '';
  if (TELUGU_ACRONYMS[word]) return TELUGU_ACRONYMS[word];
  const upperExact = TELUGU_ACRONYMS[word.toUpperCase()];
  if (upperExact) return upperExact;

  // Short uppercase acronym (e.g., RBI, IAS, CAG, SEBI) -> pronounce letter-by-letter
  if (/^[A-Z]{2,5}$/.test(word)) {
    return word
      .split('')
      .map((ch) => LETTER_TO_TELUGU_NAME[ch] ?? ch)
      .join('');
  }
  if (/^[A-Za-z]$/.test(word)) {
    return LETTER_TO_TELUGU_NAME[word.toUpperCase()] ?? word;
  }

  let s = word
    .toLowerCase()
    .replace(/tion\b/g, 'షన్')
    .replace(/sion\b/g, 'షన్')
    .replace(/ment\b/g, 'మెంట్')
    .replace(/ments\b/g, 'మెంట్స్')
    .replace(/ness\b/g, 'నెస్')
    .replace(/able\b/g, 'అబుల్')
    .replace(/ible\b/g, 'ఇబుల్')
    .replace(/ence\b/g, 'ఎన్స్')
    .replace(/ance\b/g, 'అన్స్')
    .replace(/ology\b/g, 'అలజీ')
    .replace(/ism\b/g, 'ఇజం')
    .replace(/ist\b/g, 'ఇస్ట్')
    .replace(/ity\b/g, 'ఇటీ')
    .replace(/ous\b/g, 'అస్')
    .replace(/ce\b/g, 'స్')
    .replace(/ge\b/g, 'జ్')
    .replace(/ci/g, 'సి')
    .replace(/ce/g, 'సె')
    .replace(/cy/g, 'సై');

  let out = '';
  let i = 0;

  while (i < s.length) {
    const ch = s[i];
    // Preserve already-converted Telugu suffix chars
    if (/[\u0C00-\u0C7F]/.test(ch)) {
      out += ch;
      i += 1;
      continue;
    }

    // Check consonant match
    const consMatch = CONSONANT_BASE.find(([pat]) => s.startsWith(pat, i));
    if (consMatch) {
      const [cPat, cTe] = consMatch;
      i += cPat.length;
      if (i < s.length && /[aeiou]/.test(s[i])) {
        const matraMatch = VOWEL_MATRA.find(([pat]) => s.startsWith(pat, i));
        if (matraMatch) {
          // Silent trailing 'e'
          if (matraMatch[0] === 'e' && i === s.length - 1 && out.length > 0) {
            out += `${cTe}్`;
          } else {
            out += `${cTe}${matraMatch[1]}`;
          }
          i += matraMatch[0].length;
        } else {
          out += cTe;
        }
      } else {
        // Consonant cluster or word-final consonant -> virama unless standalone syllable
        out += i >= s.length ? `${cTe}్` : `${cTe}్`;
      }
      continue;
    }

    // Check independent vowel match
    const vowMatch = VOWEL_INDEPENDENT.find(([pat]) => s.startsWith(pat, i));
    if (vowMatch) {
      out += vowMatch[1];
      i += vowMatch[0].length;
      continue;
    }

    i += 1;
  }

  return out || word
    .split('')
    .map((ch) => LETTER_TO_TELUGU_NAME[ch.toUpperCase()] ?? '')
    .join('');
}

export function convertTextToPureTeluguScript(text: string): string {
  let out = text;

  // Convert "Part XVIII", "Paper II", "Schedule VII", "Tier I" etc. before general replacement
  out = out.replace(
    /\b(Part|Schedule|Paper|Tier|Phase|Chapter|Article|Section|Group)\s+([IVXLCDM]+)\b/gi,
    (_m, prefix: string, roman: string) => {
      const num = parseRomanNumeral(roman);
      if (num === null) return `${prefix} ${roman}`;
      return `${prefix} ${numberToTeluguWord(num)}`;
    }
  );

  for (const [pattern, replacement] of TELUGU_PHRASE_DICT) {
    out = out.replace(pattern, replacement);
  }

  out = out
    .replace(/\band\b/gi, 'మరియు')
    .replace(/\bof\b/gi, 'యొక్క')
    .replace(/\bin\b/gi, 'లో')
    .replace(/\bfor\b/gi, 'కోసం')
    .replace(/\bwith\b/gi, 'తో')
    .replace(/\bto\b/gi, 'కు');

  // Convert any remaining English / Latin words into pure Telugu phonetic script
  out = out.replace(/[A-Za-z]+/g, (word) => transliterateEnglishWordToTelugu(word));

  // Final guarantee: zero Latin characters remain
  out = out.replace(/[A-Za-z]/g, (ch) => LETTER_TO_TELUGU_NAME[ch.toUpperCase()] ?? '');

  return out.replace(/\s+/g, ' ').trim();
}

// ============================================================================
// 2. TELUGU UNICODE TO PHONETIC ROMANIZED TELUGU (FOR en-IN FALLBACK VOICE)
// ============================================================================

const TE_WORD_POLISH: Array<[RegExp, string]> = [
  [/భారత/g, 'Bharatha'],
  [/రాజ్యాంగంలోని/g, 'Rajyangam loni'],
  [/రాజ్యాంగం/g, 'Rajyangam'],
  [/రాజ్యాంగ/g, 'Rajyanga'],
  [/మరియు/g, 'mariyu'],
  [/గురించి/g, 'gurinchi'],
  [/ద్వారా/g, 'dwara'],
  [/కోసం/g, 'kosam'],
  [/యొక్క/g, 'yokka'],
  [/ఉంటుంది/g, 'untundi'],
  [/అవుతుంది/g, 'avuthundi'],
  [/తెలుసుకుందాం/g, 'telusukundam'],
  [/ప్రకారం/g, 'prakaram'],
  [/ముఖ్యమైన/g, 'mukhyamaina'],
  [/అంశాలు/g, 'amshalu'],
  [/అంశం/g, 'amsham'],
  [/విభాగం/g, 'vibhagam'],
  [/నిబంధనలు/g, 'nibandhanalu'],
  [/అధికారాలు/g, 'adhikaralu'],
  [/బాధ్యతలు/g, 'badhyathalu'],
];

const TE_INDEP_VOWELS: Record<string, string> = {
  'అ': 'a',
  'ఆ': 'aa',
  'ఇ': 'i',
  'ఈ': 'ee',
  'ఉ': 'u',
  'ఊ': 'oo',
  'ఋ': 'ru',
  'ఎ': 'e',
  'ఏ': 'e',
  'ఐ': 'ai',
  'ఒ': 'o',
  'ఓ': 'o',
  'ఔ': 'au',
};

const TE_CONSONANTS: Record<string, string> = {
  'క': 'k',
  'ఖ': 'kh',
  'గ': 'g',
  'ఘ': 'gh',
  'ఙ': 'ng',
  'చ': 'ch',
  'ఛ': 'chh',
  'జ': 'j',
  'ఝ': 'jh',
  'ఞ': 'ny',
  'ట': 't',
  'ఠ': 'th',
  'డ': 'd',
  'ఢ': 'dh',
  'ణ': 'n',
  'త': 'th',
  'థ': 'th',
  'ద': 'd',
  'ధ': 'dh',
  'న': 'n',
  'ప': 'p',
  'ఫ': 'ph',
  'బ': 'b',
  'భ': 'bh',
  'మ': 'm',
  'య': 'y',
  'ర': 'r',
  'ఱ': 'r',
  'ల': 'l',
  'ళ': 'l',
  'వ': 'v',
  'శ': 'sh',
  'ష': 'sh',
  'స': 's',
  'హ': 'h',
};

const TE_MATRAS: Record<string, string> = {
  'ా': 'a',
  'ి': 'i',
  'ీ': 'ee',
  'ు': 'u',
  'ూ': 'oo',
  'ృ': 'ru',
  'ె': 'e',
  'ే': 'e',
  'ై': 'ai',
  'ొ': 'o',
  'ో': 'o',
  'ౌ': 'au',
  '్': '',
};

function teluguRunToRoman(run: string): string {
  let out = '';
  const chars = Array.from(run);
  for (let i = 0; i < chars.length; i++) {
    const ch = chars[i];
    if (TE_INDEP_VOWELS[ch]) {
      out += TE_INDEP_VOWELS[ch];
      continue;
    }
    if (TE_CONSONANTS[ch]) {
      const base = TE_CONSONANTS[ch];
      const next = chars[i + 1];
      if (next && TE_MATRAS[next] !== undefined) {
        out += `${base}${TE_MATRAS[next]}`;
        i += 1;
      } else {
        out += `${base}a`;
      }
      continue;
    }
    if (ch === 'ం') {
      const next = chars[i + 1];
      const useN = next && /[చఛజఝటఠడఢణతథదధన]/.test(next);
      out += useN ? 'n' : 'm';
      continue;
    }
    if (ch === 'ః') {
      out += 'ha';
      continue;
    }
    if (ch === 'ఁ') {
      out += 'n';
      continue;
    }
  }
  return out;
}

export function convertTeluguScriptToRoman(text: string): string {
  let out = text;

  // Turn Roman numerals after Part/Schedule/Paper into clear numbers for en-IN voice
  out = out.replace(
    /\b(Part|Schedule|Paper|Tier|Phase|Chapter)\s+([IVXLCDM]+)\b/gi,
    (_m, prefix: string, roman: string) => {
      const num = parseRomanNumeral(roman);
      return num !== null ? `${prefix} ${num}` : `${prefix} ${roman}`;
    }
  );

  for (const [pattern, replacement] of TE_WORD_POLISH) {
    out = out.replace(pattern, replacement);
  }

  // Transliterate any remaining Telugu Unicode runs into phonetic Romanized Telugu
  out = out.replace(/[\u0C00-\u0C7F]+/g, (run) => teluguRunToRoman(run));

  return out.replace(/\s+/g, ' ').trim();
}

// ============================================================================
// 3. SHARED BROADCAST SCRIPT CLEANER & CHUNKING
// ============================================================================

export function prepareBroadcastScript(
  rawText: string,
  _language: NoteLanguage
): string {
  return rawText
    .replace(/\[([^\]]+)\]\((https?:\/\/[^)]+)\)/g, '$1')
    .replace(/https?:\/\/\S+/gi, '')
    .replace(/^[#>*\-•▸]+\s*/gm, '')
    .replace(/[*_`~#•▸|]/g, ' ')
    .replace(/\s*->\s*/g, ', ')
    .replace(/\s*=>\s*/g, ', ')
    .replace(/\s*&\s*/g, ' and ')
    .replace(/(\d+)%/g, '$1 percent')
    .replace(/\s+/g, ' ')
    .trim();
}

export function splitIntoNaturalSentences(text: string, maxLen = 190): string[] {
  const normalized = text.replace(/\s+/g, ' ').trim();
  if (!normalized) return [];

  const rawSentences = normalized.split(/(?<=[।.?!])\s+/);
  const chunks: string[] = [];

  for (const sentence of rawSentences) {
    const s = sentence.trim();
    if (!s) continue;
    if (s.length <= maxLen) {
      chunks.push(s);
    } else {
      const subParts = s.split(/(?<=[,;:])\s+/);
      let buffer = '';
      for (const part of subParts) {
        if (!buffer) {
          buffer = part;
        } else if (buffer.length + part.length + 1 <= maxLen) {
          buffer = `${buffer} ${part}`;
        } else {
          chunks.push(buffer);
          buffer = part;
        }
      }
      if (buffer) chunks.push(buffer);
    }
  }

  return chunks;
}

function splitForNativeAudioChunks(
  segments: NarrationSegment[],
  language: NoteLanguage,
  maxChunkChars = 750
): Array<{ parentSegmentIdx: number; text: string }> {
  const result: Array<{ parentSegmentIdx: number; text: string }> = [];

  segments.forEach((seg, segIdx) => {
    const cleaned = prepareBroadcastScript(seg.text, language);
    if (!cleaned) return;
    if (cleaned.length <= maxChunkChars) {
      result.push({ parentSegmentIdx: segIdx, text: cleaned });
      return;
    }

    const sentences = splitIntoNaturalSentences(cleaned, 360);
    let buffer = '';
    for (const sentence of sentences) {
      if (!buffer) {
        buffer = sentence;
      } else if (buffer.length + sentence.length + 1 <= maxChunkChars) {
        buffer = `${buffer} ${sentence}`;
      } else {
        result.push({ parentSegmentIdx: segIdx, text: buffer });
        buffer = sentence;
      }
    }
    if (buffer) {
      result.push({ parentSegmentIdx: segIdx, text: buffer });
    }
  });

  return result;
}

function loadSpeechVoices(): Promise<SpeechSynthesisVoice[]> {
  return new Promise((resolve) => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
      resolve([]);
      return;
    }
    const existing = window.speechSynthesis.getVoices();
    if (existing.length > 0) {
      resolve(existing);
      return;
    }
    let settled = false;
    const finish = () => {
      if (settled) return;
      settled = true;
      window.speechSynthesis.removeEventListener('voiceschanged', finish);
      resolve(window.speechSynthesis.getVoices());
    };
    window.speechSynthesis.addEventListener('voiceschanged', finish);
    window.setTimeout(finish, 300);
  });
}

function findTeluguVoice(voices: SpeechSynthesisVoice[]): SpeechSynthesisVoice | null {
  const googleTe = voices.find(
    (v) =>
      (v.lang.toLowerCase().startsWith('te') ||
        v.name.toLowerCase().includes('telugu')) &&
      v.name.toLowerCase().includes('google')
  );
  if (googleTe) return googleTe;

  return (
    voices.find(
      (v) =>
        v.lang.toLowerCase().startsWith('te') ||
        v.name.toLowerCase().includes('telugu')
    ) || null
  );
}

function findIndianEnglishVoice(
  voices: SpeechSynthesisVoice[]
): SpeechSynthesisVoice | null {
  const googleIn = voices.find(
    (v) =>
      v.lang.toLowerCase().startsWith('en-in') &&
      v.name.toLowerCase().includes('google')
  );
  if (googleIn) return googleIn;

  const anyIn = voices.find((v) => v.lang.toLowerCase().startsWith('en-in'));
  if (anyIn) return anyIn;

  const naturalEn = voices.find(
    (v) =>
      v.lang.toLowerCase().startsWith('en') &&
      (v.name.toLowerCase().includes('google') ||
        v.name.toLowerCase().includes('natural'))
  );
  if (naturalEn) return naturalEn;

  return voices.find((v) => v.lang.toLowerCase().startsWith('en')) || null;
}

function base64ToArrayBuffer(base64: string): ArrayBuffer {
  const binary = window.atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes.buffer;
}

// ============================================================================
// 4. HOOK: GEMINI NATIVE AUDIO PRIMARY + ZERO-SKIPPING SPEECHSYNTHESIS FALLBACK
// ============================================================================

export function useAudioNarrator(language: NoteLanguage) {
  const [audioStatus, setAudioStatus] = useState<AudioStatus>('idle');
  const [playbackRate, setPlaybackRate] = useState<number>(1);
  const [currentSegmentIndex, setCurrentSegmentIndex] = useState<number>(0);

  const sessionRef = useRef<number>(0);
  const chunkIndexRef = useRef<number>(0);
  const playbackRateRef = useRef<number>(1);
  const segmentsRef = useRef<NarrationSegment[]>([]);
  const chunksRef = useRef<Array<{ parentSegmentIdx: number; text: string }>>([]);

  // Primary HTML5 Audio + Web AudioContext refs
  const audioElRef = useRef<HTMLAudioElement | null>(null);
  const audioObjectUrlRef = useRef<string | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const activeBufferRef = useRef<AudioBuffer | null>(null);
  const bufferSourceRef = useRef<AudioBufferSourceNode | null>(null);
  const bufferOffsetRef = useRef<number>(0);
  const bufferStartedAtRef = useRef<number>(0);
  const bufferRateAtStartRef = useRef<number>(1);
  const bufferOnCompleteRef = useRef<(() => void) | null>(null);

  const keepAliveTimerRef = useRef<number | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const prefetchedAudioRef = useRef<
    Map<string, Promise<{ audioBase64?: string; mimeType?: string } | null>>
  >(new Map());

  playbackRateRef.current = playbackRate;

  const speechSupported =
    typeof window !== 'undefined' &&
    ('Audio' in window ||
      'AudioContext' in window ||
      'webkitAudioContext' in window ||
      'speechSynthesis' in window);

  const clearKeepAlive = () => {
    if (keepAliveTimerRef.current !== null) {
      window.clearInterval(keepAliveTimerRef.current);
      keepAliveTimerRef.current = null;
    }
  };

  const cleanupActiveAudioNodes = useCallback(() => {
    if (bufferSourceRef.current) {
      try {
        bufferSourceRef.current.onended = null;
        bufferSourceRef.current.stop();
        bufferSourceRef.current.disconnect();
      } catch {
        // Ignore already stopped source
      }
      bufferSourceRef.current = null;
    }
    if (audioElRef.current) {
      audioElRef.current.onended = null;
      audioElRef.current.onerror = null;
      audioElRef.current.pause();
      audioElRef.current.src = '';
      audioElRef.current = null;
    }
    if (audioObjectUrlRef.current) {
      URL.revokeObjectURL(audioObjectUrlRef.current);
      audioObjectUrlRef.current = null;
    }
  }, []);

  const ensureUnlockedAudioContext = useCallback((): AudioContext | null => {
    if (typeof window === 'undefined') return null;
    const Ctx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext })
        .webkitAudioContext;
    if (!Ctx) return null;
    if (!audioCtxRef.current || audioCtxRef.current.state === 'closed') {
      audioCtxRef.current = new Ctx();
    }
    if (audioCtxRef.current.state === 'suspended') {
      void audioCtxRef.current.resume().catch(() => {});
    }
    return audioCtxRef.current;
  }, []);

  const stop = useCallback(() => {
    sessionRef.current += 1;
    clearKeepAlive();
    abortRef.current?.abort();
    abortRef.current = null;
    cleanupActiveAudioNodes();
    activeBufferRef.current = null;
    bufferOffsetRef.current = 0;
    bufferOnCompleteRef.current = null;

    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }

    chunkIndexRef.current = 0;
    setCurrentSegmentIndex(0);
    setAudioStatus('idle');
  }, [cleanupActiveAudioNodes]);

  useEffect(() => {
    return () => {
      stop();
      if (audioCtxRef.current && audioCtxRef.current.state !== 'closed') {
        void audioCtxRef.current.close().catch(() => {});
      }
    };
  }, [stop]);

  const startBufferPlayback = useCallback(
    (
      ctx: AudioContext,
      buffer: AudioBuffer,
      offsetSec: number,
      speed: number,
      session: number,
      onComplete: () => void
    ) => {
      cleanupActiveAudioNodes();
      activeBufferRef.current = buffer;
      bufferOffsetRef.current = Math.max(0, Math.min(offsetSec, buffer.duration));
      bufferStartedAtRef.current = ctx.currentTime;
      bufferRateAtStartRef.current = speed;
      bufferOnCompleteRef.current = onComplete;

      const source = ctx.createBufferSource();
      source.buffer = buffer;
      source.playbackRate.value = speed;
      source.connect(ctx.destination);

      source.onended = () => {
        if (sessionRef.current !== session) return;
        if (bufferSourceRef.current === source) {
          bufferSourceRef.current = null;
          activeBufferRef.current = null;
          bufferOffsetRef.current = 0;
          onComplete();
        }
      };

      bufferSourceRef.current = source;
      setAudioStatus('playing');
      source.start(0, bufferOffsetRef.current);
    },
    [cleanupActiveAudioNodes]
  );

  const fetchServerAudio = useCallback(
    async (
      cleanedText: string,
      lang: NoteLanguage,
      signal?: AbortSignal
    ): Promise<{ audioBase64?: string; mimeType?: string } | null> => {
      if (!cleanedText) return null;
      const cacheKey = `${lang}::${cleanedText.slice(0, 120)}::${cleanedText.length}`;

      if (prefetchedAudioRef.current.has(cacheKey)) {
        return prefetchedAudioRef.current.get(cacheKey)!;
      }

      const promise = (async () => {
        try {
          const res = await fetch('/api/audio/speak', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              text: cleanedText,
              language: lang,
            }),
            signal,
          });
          if (!res.ok) return null;
          const data = (await res.json()) as {
            audioBase64?: string;
            mimeType?: string;
            fallback?: boolean;
          };
          if (data.fallback || !data.audioBase64) return null;
          return {
            audioBase64: data.audioBase64,
            mimeType: data.mimeType || 'audio/wav',
          };
        } catch {
          return null;
        }
      })();

      prefetchedAudioRef.current.set(cacheKey, promise);
      return promise;
    },
    []
  );

  const speakWithBrowserFallback = useCallback(
    async (
      rawText: string,
      lang: NoteLanguage,
      speedMultiplier: number,
      session: number,
      onComplete: () => void
    ) => {
      if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
        onComplete();
        return;
      }

      const voices = await loadSpeechVoices();
      if (sessionRef.current !== session) return;

      const cleanedBase = prepareBroadcastScript(rawText, lang);
      let spokenText = cleanedBase;
      let chosenVoice: SpeechSynthesisVoice | null = null;
      let utteranceLang = 'en-IN';

      if (lang === 'te_en') {
        const teluguVoice = findTeluguVoice(voices);
        if (teluguVoice) {
          // Device HAS a te-IN voice: convert ALL English words/abbreviations into 100% pure Telugu script
          spokenText = convertTextToPureTeluguScript(cleanedBase);
          chosenVoice = teluguVoice;
          utteranceLang = 'te-IN';
        } else {
          // Device has ZERO te-IN voice installed (e.g. iOS): convert Telugu Unicode to natural Romanized Telugu for en-IN
          spokenText = convertTeluguScriptToRoman(cleanedBase);
          chosenVoice = findIndianEnglishVoice(voices);
          utteranceLang = 'en-IN';
        }
      } else {
        chosenVoice = findIndianEnglishVoice(voices);
        utteranceLang = 'en-IN';
      }

      const sentences = splitIntoNaturalSentences(spokenText);
      if (sentences.length === 0) {
        onComplete();
        return;
      }

      window.speechSynthesis.cancel();
      clearKeepAlive();

      keepAliveTimerRef.current = window.setInterval(() => {
        if (
          window.speechSynthesis.speaking &&
          !window.speechSynthesis.paused
        ) {
          window.speechSynthesis.pause();
          window.speechSynthesis.resume();
        }
      }, 10000);

      const speakSentence = (sIdx: number) => {
        if (sessionRef.current !== session) {
          clearKeepAlive();
          return;
        }
        if (sIdx >= sentences.length) {
          clearKeepAlive();
          onComplete();
          return;
        }

        const utterance = new SpeechSynthesisUtterance(sentences[sIdx]);
        if (chosenVoice) utterance.voice = chosenVoice;
        utterance.lang = utteranceLang;
        utterance.pitch = 1.0;
        utterance.rate = Number((0.95 * speedMultiplier).toFixed(2));

        utterance.onend = () => {
          if (sessionRef.current === session) {
            speakSentence(sIdx + 1);
          }
        };
        utterance.onerror = () => {
          if (sessionRef.current === session) {
            clearKeepAlive();
            setAudioStatus('idle');
          }
        };

        window.speechSynthesis.speak(utterance);
      };

      setAudioStatus('playing');
      speakSentence(0);
    },
    []
  );

  const playChunkAt = useCallback(
    async (
      startChunkIndex: number,
      segments: NarrationSegment[],
      speed: number
    ) => {
      const chunks = splitForNativeAudioChunks(segments, language);
      if (chunks.length === 0) return;

      const session = ++sessionRef.current;
      clearKeepAlive();
      abortRef.current?.abort();
      cleanupActiveAudioNodes();
      activeBufferRef.current = null;
      bufferOffsetRef.current = 0;

      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        window.speechSynthesis.cancel();
      }

      segmentsRef.current = segments;
      chunksRef.current = chunks;
      const ctx = ensureUnlockedAudioContext();

      const runChunk = async (cIdx: number) => {
        if (sessionRef.current !== session) return;
        if (cIdx >= chunks.length) {
          chunkIndexRef.current = 0;
          setCurrentSegmentIndex(0);
          setAudioStatus('idle');
          return;
        }

        chunkIndexRef.current = cIdx;
        setCurrentSegmentIndex(chunks[cIdx].parentSegmentIdx);
        setAudioStatus('loading');

        const controller = new AbortController();
        abortRef.current = controller;

        if (cIdx + 1 < chunks.length) {
          void fetchServerAudio(chunks[cIdx + 1].text, language);
        }

        const ttsResult = await fetchServerAudio(
          chunks[cIdx].text,
          language,
          controller.signal
        );

        if (sessionRef.current !== session) return;

        if (ttsResult?.audioBase64) {
          const arrayBuf = base64ToArrayBuffer(ttsResult.audioBase64);

          // Primary path: AudioContext (keeps user-gesture unlock across async fetch on mobile + exact speed/pause)
          if (ctx) {
            try {
              if (ctx.state === 'suspended') {
                await ctx.resume();
              }
              const decoded = await ctx.decodeAudioData(arrayBuf.slice(0));
              if (sessionRef.current !== session) return;
              startBufferPlayback(ctx, decoded, 0, speed, session, () => {
                void runChunk(cIdx + 1);
              });
              return;
            } catch {
              // Fall through to HTML5 Audio element
            }
          }

          // Secondary path: HTML5 Audio with Blob ObjectURL
          try {
            const blob = new Blob([arrayBuf], {
              type: ttsResult.mimeType || 'audio/wav',
            });
            const blobUrl = URL.createObjectURL(blob);
            audioObjectUrlRef.current = blobUrl;

            const audio = new Audio(blobUrl);
            audio.playbackRate = speed;
            audioElRef.current = audio;

            audio.onended = () => {
              if (sessionRef.current === session) {
                void runChunk(cIdx + 1);
              }
            };
            audio.onerror = () => {
              if (sessionRef.current === session) {
                void speakWithBrowserFallback(
                  chunks[cIdx].text,
                  language,
                  speed,
                  session,
                  () => void runChunk(cIdx + 1)
                );
              }
            };

            setAudioStatus('playing');
            await audio.play();
            return;
          } catch {
            // Fall through to browser speechSynthesis fallback
          }
        }

        if (sessionRef.current !== session) return;

        await speakWithBrowserFallback(
          chunks[cIdx].text,
          language,
          speed,
          session,
          () => void runChunk(cIdx + 1)
        );
      };

      await runChunk(startChunkIndex);
    },
    [
      cleanupActiveAudioNodes,
      ensureUnlockedAudioContext,
      fetchServerAudio,
      language,
      speakWithBrowserFallback,
      startBufferPlayback,
    ]
  );

  const togglePlayPause = useCallback(
    (segments: NarrationSegment[]) => {
      if (segments.length === 0) return;

      // Unlock AudioContext synchronously inside user click/tap
      const ctx = ensureUnlockedAudioContext();

      if (audioStatus === 'playing') {
        if (ctx && bufferSourceRef.current && activeBufferRef.current) {
          const elapsed =
            (ctx.currentTime - bufferStartedAtRef.current) *
            bufferRateAtStartRef.current;
          bufferOffsetRef.current = Math.min(
            activeBufferRef.current.duration,
            bufferOffsetRef.current + Math.max(0, elapsed)
          );
          cleanupActiveAudioNodes();
          setAudioStatus('paused');
          return;
        }
        if (audioElRef.current) {
          audioElRef.current.pause();
        }
        if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
          window.speechSynthesis.pause();
        }
        setAudioStatus('paused');
        return;
      }

      if (audioStatus === 'paused') {
        if (
          ctx &&
          activeBufferRef.current &&
          bufferOnCompleteRef.current
        ) {
          startBufferPlayback(
            ctx,
            activeBufferRef.current,
            bufferOffsetRef.current,
            playbackRateRef.current,
            sessionRef.current,
            bufferOnCompleteRef.current
          );
          return;
        }
        if (audioElRef.current) {
          audioElRef.current.playbackRate = playbackRateRef.current;
          void audioElRef.current.play();
          setAudioStatus('playing');
          return;
        }
        if (
          typeof window !== 'undefined' &&
          'speechSynthesis' in window &&
          window.speechSynthesis.paused
        ) {
          window.speechSynthesis.resume();
          setAudioStatus('playing');
          return;
        }
        void playChunkAt(
          chunkIndexRef.current,
          segments,
          playbackRateRef.current
        );
        return;
      }

      if (audioStatus === 'loading') {
        stop();
        return;
      }

      void playChunkAt(0, segments, playbackRateRef.current);
    },
    [
      audioStatus,
      cleanupActiveAudioNodes,
      ensureUnlockedAudioContext,
      playChunkAt,
      startBufferPlayback,
      stop,
    ]
  );

  const changeSpeed = useCallback(
    (nextSpeed: number, segments?: NarrationSegment[]) => {
      setPlaybackRate(nextSpeed);
      playbackRateRef.current = nextSpeed;

      const ctx = audioCtxRef.current;
      if (ctx && bufferSourceRef.current && activeBufferRef.current) {
        const elapsed =
          (ctx.currentTime - bufferStartedAtRef.current) *
          bufferRateAtStartRef.current;
        bufferOffsetRef.current = Math.min(
          activeBufferRef.current.duration,
          bufferOffsetRef.current + Math.max(0, elapsed)
        );
        bufferStartedAtRef.current = ctx.currentTime;
        bufferRateAtStartRef.current = nextSpeed;
        bufferSourceRef.current.playbackRate.value = nextSpeed;
        return;
      }

      if (audioElRef.current) {
        audioElRef.current.playbackRate = nextSpeed;
        return;
      }

      if (audioStatus === 'playing') {
        const activeSegments = segments ?? segmentsRef.current;
        if (activeSegments.length > 0) {
          void playChunkAt(chunkIndexRef.current, activeSegments, nextSpeed);
        }
      }
    },
    [audioStatus, playChunkAt]
  );

  return {
    audioStatus,
    playbackRate,
    currentSegmentIndex,
    speechSupported,
    togglePlayPause,
    stop,
    changeSpeed,
  };
}
