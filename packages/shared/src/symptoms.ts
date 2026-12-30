import rules from './symptomRules.json';
import type { Lang } from './clinic';

const normalize = (s: string) =>
  s
    .normalize()
    .toLowerCase()
    .replace(/[०-९௦-௯൦-൯]/g, (d) => String((d.charCodeAt(0) % 16) - 6))
    .replace(/[,.;:!?।]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

const escapeRegex = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

function matchPhrase(text: string, phrase: string, lang: Lang): number {
  const p = normalize(phrase);
  if (!p) return -1;
  if (lang === 'en') {
    const re = new RegExp(`(?:^|\\s)${escapeRegex(p)}(?=\\s|$)`, 'i');
    const m = re.exec(text);
    return m ? m.index + (m[0].startsWith(' ') ? 1 : 0) : -1;
  }
  return text.indexOf(p);
}

function isNegated(text: string, index: number, length: number, lang: Lang) {
  const negs = rules.negations[lang].map(normalize);
  const before = text.slice(Math.max(0, index - 28), index).trim();
  const after = text.slice(index + length, index + length + 28).trim();
  if (lang === 'en') {
    return negs.some(
      (n) =>
        new RegExp(`(?:^|\\s)${escapeRegex(n)}$`, 'i').test(before) ||
        new RegExp(`^(?:is |was )?${escapeRegex(n)}(?=\\s|$)`, 'i').test(after),
    );
  }
  return negs.some(
    (n) => before.endsWith(n) || after.startsWith(n) || after.includes(n),
  );
}

function isUncertain(text: string, index: number, length: number, lang: Lang) {
  const words = rules.uncertain[lang].map(normalize);
  const window = text
    .slice(Math.max(0, index - 24), index + length + 24)
    .trim();
  return words.some((w) => window.includes(w));
}

function extractDuration(text: string, lang: Lang): { days?: string; duration?: string } {
  if (/yesterday|நேற்று|ഇന്നലെ|कल/.test(text)) {
    return { days: '1', duration: '1 day' };
  }
  if (/today|இன்று|இன்னைக்கு|ഇന്ന്|आज/.test(text)) {
    return { days: '0', duration: 'today' };
  }
  const match = text.match(
    /(\d{1,3})\s*(day|days|week|weeks|month|months|hour|hours|நாள்|நாட்கள்|வாரம்|மாதம்|ദിവസം|ദിവസമായി|ആഴ്ച|മാസം|दिन|दिनों|हफ्ते|हफ्ता|महीने|महीना)/i,
  );
  if (match) {
    const n = Number(match[1]);
    const unit = match[2]!.toLowerCase();
    if (/week|வாரம்|ആഴ്ച|हफ/.test(unit))
      return { days: String(n * 7), duration: `${n} week(s)` };
    if (/month|மாதம்|മാസം|महीन/.test(unit))
      return { days: String(n * 30), duration: `${n} month(s)` };
    if (/hour/.test(unit)) return { days: '0', duration: `${n} hour(s)` };
    return { days: String(n), duration: `${n} day(s)` };
  }
  const wordNum: Record<Lang, Record<string, number>> = {
    en: { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7 },
    ta: { ஒரு: 1, ஒன்று: 1, இரண்டு: 2, மூன்று: 3, நான்கு: 4, ஐந்து: 5 },
    ml: { ഒരു: 1, ഒന്ന്: 1, രണ്ട്: 2, മൂന്ന്: 3, നാല്: 4, അഞ്ച്: 5 },
    hi: { एक: 1, दो: 2, तीन: 3, चार: 4, पाँच: 5, पांच: 5 },
  };
  for (const [w, n] of Object.entries(wordNum[lang])) {
    const re = new RegExp(
      `${escapeRegex(w)}\\s*(day|days|week|weeks|month|months|நாள்|நாட்கள்|வாரம்|ദിവസം|ദിവസമായി|ആഴ്ച|दिन|दिनों|हफ्ते)`,
      'i',
    );
    const m = re.exec(text);
    if (m) {
      const unit = m[1]!.toLowerCase();
      if (/week|வாரம்|ആഴ്ച|हफ/.test(unit))
        return { days: String(n * 7), duration: `${n} week(s)` };
      return { days: String(n), duration: `${n} day(s)` };
    }
  }
  return {};
}

function extractClause(text: string, lang: Lang, kind: 'medicines' | 'allergies') {
  const patterns: Record<'medicines' | 'allergies', Record<Lang, RegExp>> = {
    medicines: {
      en: /\b(?:taking|take|on|medicines?|tablets?|pills?)\s+([a-z0-9 ,\-]+?)(?=\b(?:and|for|no|allergy|allergies|since|from)\b|$)/i,
      ta: /(?:மருந்து|மாத்திரை)\s+(.{2,40}?)(?:\s+(?:மற்றும்|ஒவ்வாமை|இல்லை)|$)/,
      ml: /(?:മരുന്ന്|ഗുളിക)\s+(.{2,40}?)(?:\s+(?:അലർജി|ഇല്ല)|$)/,
      hi: /(?:दवा|दवाई|गोली)\s+(.{2,40}?)(?:\s+(?:और|एलर्जी|नहीं)|$)/,
    },
    allergies: {
      en: /\b(?:allergic to|allergy to|allergies?)\s+([a-z0-9 ,\-]+?)(?=\b(?:and|taking|medicine|since)\b|$)/i,
      ta: /ஒவ்வாமை\s+(.{2,40}?)(?:\s+(?:மற்றும்|மருந்து)|$)/,
      ml: /അലർജി\s+(.{2,40}?)(?:\s+(?:മരുന്ന്)|$)/,
      hi: /एलर्जी\s+(.{2,40}?)(?:\s+(?:और|दवा)|$)/,
    },
  };
  const m = patterns[kind][lang].exec(text);
  const val = m?.[1]?.trim();
  if (!val) return undefined;
  const negs = rules.negations[lang].map(normalize);
  if (negs.some((n) => val === n || val.startsWith(n + ' '))) return 'none';
  if (/^(none|no|nil|nothing)$/i.test(val)) return 'none';
  return val;
}

export type EmergencyCheck = {
  status: 'none' | 'alert' | 'unclear';
  matches: { category: string; phrase: string }[];
  triggerWords: string;
};

export function detectEmergency(raw: string, lang: Lang): EmergencyCheck {
  const text = normalize(raw);
  if (!text) return { status: 'none', matches: [], triggerWords: '' };
  const matches: { category: string; phrase: string }[] = [];
  const uncertainMatches: { category: string; phrase: string }[] = [];
  for (const rule of rules.emergencies) {
    for (const phrase of rule.phrases[lang]) {
      const idx = matchPhrase(text, phrase, lang);
      if (idx < 0) continue;
      if (isNegated(text, idx, phrase.length, lang)) continue;
      if (isUncertain(text, idx, phrase.length, lang)) {
        if (!uncertainMatches.some((m) => m.category === rule.category))
          uncertainMatches.push({ category: rule.category, phrase });
      } else if (!matches.some((m) => m.category === rule.category)) {
        matches.push({ category: rule.category, phrase });
      }
    }
  }
  if (matches.length) {
    return {
      status: 'alert',
      matches,
      triggerWords: matches.map((m) => m.phrase).join(', '),
    };
  }
  if (uncertainMatches.length) {
    return {
      status: 'unclear',
      matches: uncertainMatches,
      triggerWords: uncertainMatches.map((m) => m.phrase).join(', '),
    };
  }
  return { status: 'none', matches: [], triggerWords: '' };
}

export type MissingSlot =
  | 'problem'
  | 'days'
  | 'medicines'
  | 'allergies'
  | 'illnesses';

export type SpeechAnalysis = {
  extracted: {
    problem?: string[];
    bodyPart?: string;
    duration?: string;
    days?: string;
    severity?: string;
    otherSymptoms?: string[];
    medicines?: string;
    allergies?: string;
    illnesses?: string;
  };
  missing: MissingSlot[];
  emergency: EmergencyCheck;
  unclear: boolean;
};

export function analyzeSpeech(
  raw: string,
  lang: Lang,
  returning = false,
): SpeechAnalysis {
  const text = normalize(raw);
  const emergency = detectEmergency(raw, lang);
  const problem: string[] = [];
  for (const [id, map] of Object.entries(rules.problems)) {
    for (const phrase of map[lang]) {
      const idx = matchPhrase(text, phrase, lang);
      if (idx >= 0 && !isNegated(text, idx, phrase.length, lang)) {
        if (!problem.includes(id)) problem.push(id);
        break;
      }
    }
  }
  let bodyPart: string | undefined;
  for (const [id, map] of Object.entries(rules.bodyParts)) {
    if (map[lang].some((p) => matchPhrase(text, p, lang) >= 0)) {
      bodyPart = id;
      break;
    }
  }
  let severity: string | undefined;
  for (const [id, map] of Object.entries(rules.severities)) {
    if (map[lang].some((p) => matchPhrase(text, p, lang) >= 0)) {
      severity = id;
      break;
    }
  }
  const otherSymptoms: string[] = [];
  for (const [id, map] of Object.entries(rules.otherSymptoms)) {
    for (const phrase of map[lang]) {
      const idx = matchPhrase(text, phrase, lang);
      if (idx >= 0 && !isNegated(text, idx, phrase.length, lang)) {
        if (!otherSymptoms.includes(id)) otherSymptoms.push(id);
        break;
      }
    }
  }
  const illnessesFound: string[] = [];
  for (const [id, map] of Object.entries(rules.illnessWords)) {
    for (const phrase of map[lang]) {
      const idx = matchPhrase(text, phrase, lang);
      if (idx >= 0 && !isNegated(text, idx, phrase.length, lang)) {
        if (!illnessesFound.includes(id)) illnessesFound.push(id);
        break;
      }
    }
  }
  const { days, duration } = extractDuration(text, lang);
  const medicines = extractClause(text, lang, 'medicines');
  const allergies = extractClause(text, lang, 'allergies');
  const illnesses = illnessesFound.length ? illnessesFound.join(', ') : undefined;

  const missing: MissingSlot[] = [];
  if (!problem.length) missing.push('problem');
  if (
    problem.some((p) => ['fever', 'cough', 'stomach', 'head'].includes(p)) &&
    !days
  )
    missing.push('days');
  if (!returning) {
    if (!illnesses) missing.push('illnesses');
    if (!medicines) missing.push('medicines');
    if (!allergies) missing.push('allergies');
  }

  const unclear =
    !text || (problem.length === 0 && emergency.status === 'none' && !days);

  return {
    extracted: {
      ...(problem.length ? { problem } : {}),
      ...(bodyPart ? { bodyPart } : {}),
      ...(duration ? { duration } : {}),
      ...(days ? { days } : {}),
      ...(severity ? { severity } : {}),
      ...(otherSymptoms.length ? { otherSymptoms } : {}),
      ...(medicines ? { medicines } : {}),
      ...(allergies ? { allergies } : {}),
      ...(illnesses ? { illnesses } : {}),
    },
    missing,
    emergency,
    unclear,
  };
}
