import type { Lang } from '@medichain/shared';

export const digits = (s: string) =>
  s.replace(/[०-९௦-௯൦-൯]/g, (d) => String((d.charCodeAt(0) % 16) - 6));
const units = {
  en: 'zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen',
  ta: 'பூஜ்ஜியம் ஒன்று இரண்டு மூன்று நான்கு ஐந்து ஆறு ஏழு எட்டு ஒன்பது பத்து பதினொன்று பன்னிரண்டு பதின்மூன்று பதினான்கு பதினைந்து பதினாறு பதினேழு பதினெட்டு பத்தொன்பது',
  ml: 'പൂജ്യം ഒന്ന് രണ്ട് മൂന്ന് നാല് അഞ്ച് ആറ് ഏഴ് എട്ട് ഒമ്പത് പത്ത് പതിനൊന്ന് പന്ത്രണ്ട് പതിമൂന്ന് പതിനാല് പതിനഞ്ച് പതിനാറ് പതിനേഴ് പതിനെട്ട് പത്തൊമ്പത്',
  hi: 'शून्य एक दो तीन चार पाँच छह सात आठ नौ दस ग्यारह बारह तेरह चौदह पंद्रह सोलह सत्रह अठारह उन्नीस बीस इक्कीस बाईस तेईस चौबीस पच्चीस छब्बीस सत्ताईस अट्ठाईस उनतीस तीस इकतीस बत्तीस तैंतीस चौंतीस पैंतीस छत्तीस सैंतीस अड़तीस उनतालीस चालीस इकतालीस बयालीस तैंतालीस चवालीस पैंतालीस छियालीस सैंतालीस अड़तालीस उनचास पचास इक्यावन बावन तिरपन चौवन पचपन छप्पन सत्तावन अट्ठावन उनसठ साठ इकसठ बासठ तिरसठ चौंसठ पैंसठ छियासठ सड़सठ अड़सठ उनहत्तर सत्तर इकहत्तर बहत्तर तिहत्तर चौहत्तर पचहत्तर छिहत्तर सतहत्तर अठहत्तर उन्यासी अस्सी इक्यासी बयासी तिरासी चौरासी पचासी छियासी सत्तासी अट्ठासी नवासी नब्बे इक्यानवे बानवे तिरानवे चौरानवे पचानवे छियानवे सत्तानवे अट्ठानवे निन्यानवे',
};
const tens = {
  en: 'twenty thirty forty fifty sixty seventy eighty ninety',
  ta: 'இருபது முப்பது நாற்பது ஐம்பது அறுபது எழுபது எண்பது தொண்ணூறு',
  ml: 'ഇരുപത് മുപ്പത് നാൽപത് അമ്പത് അറുപത് എഴുപത് എൺപത് തൊണ്ണൂറ്',
  hi: '',
};
const extra: Record<Lang, Record<string, number>> = {
  en: { oh: 0, hundred: 100, thousand: 1000 },
  ta: {
    பூஜ்யம்: 0,
    சுழியம்: 0,
    ஒன்று: 1,
    ஒரு: 1,
    ரெண்டு: 2,
    நூறு: 100,
    நூற்று: 100,
    ஆயிரம்: 1000,
    ஆயிரத்து: 1000,
    ஆயிரத்துத்: 1000,
    தொள்ளாயிரம்: 900,
    தொள்ளாயிரத்து: 900,
    தொள்ளாயிரத்துத்: 900,
    இரண்டாயிரம்: 2000,
    இரண்டாயிரத்து: 2000,
    இரண்டாயிரத்தி: 2000,
  },
  ml: {
    ഒന്നു: 1,
    ഒരു: 1,
    രണ്ടു: 2,
    മൂന്നു: 3,
    അഞ്ചു: 5,
    ഒൻപത്: 9,
    നൂറ്: 100,
    നൂറ്റി: 100,
    ആയിരം: 1000,
    ആയിരത്തി: 1000,
    തൊള്ളായിരം: 900,
    തൊള്ളായിരത്തി: 900,
    രണ്ടായിരം: 2000,
    രണ്ടായിരത്തി: 2000,
    നാല്പത്: 40,
    തൊണ്ണൂറ്: 90,
    പത്തൊൻപത്: 19,
  },
  hi: {
    जीरो: 0,
    ज़ीरो: 0,
    पांच: 5,
    छः: 6,
    छ: 6,
    पन्द्रह: 15,
    सौ: 100,
    हजार: 1000,
    हज़ार: 1000,
  },
};
function table(lang: Lang) {
  const map = new Map<string, number>();
  const add = (key: string, n: number) => map.set(key.normalize(), n);
  units[lang].split(' ').forEach(add);
  Object.entries(extra[lang]).forEach(([k, n]) => add(k, n));
  if (lang !== 'hi')
    tens[lang].split(' ').forEach((s, i) => add(s, 20 + i * 10));
  const stems =
    lang === 'ta'
      ? 'இருபத்து முப்பத்து நாற்பத்து ஐம்பத்து அறுபத்து எழுபத்து எண்பத்து தொண்ணூற்று'
      : lang === 'ml'
        ? 'ഇരുപത്തി മുപ്പത്തി നാൽപത്തി അമ്പത്തി അറുപത്തി എഴുപത്തി എൺപത്തി തൊണ്ണൂറ്റി'
        : '';
  if (stems)
    stems.split(' ').forEach((s, i) => {
      const n = 20 + i * 10;
      add(s, n);
      units[lang]
        .split(' ')
        .slice(1, 10)
        .forEach((u, j) => {
          const joined =
            lang === 'ta'
              ? s.slice(0, -1) +
                (j === 0
                  ? 'ொ'
                  : j === 1
                    ? 'ி'
                    : j === 4
                      ? 'ை'
                      : j === 5
                        ? 'ா'
                        : j === 6
                          ? 'ே'
                          : j === 7
                            ? 'ெ'
                            : j === 8
                              ? 'ொ'
                              : '') +
                ([2, 3].includes(j) ? u : u.slice(1))
              : s +
                (['ഒ', 'അ', 'ആ', 'ഏ', 'എ'].includes(u[0]!)
                  ? 'യ' +
                    (
                      { ഒ: 'ൊ', അ: '', ആ: 'ാ', ഏ: 'േ', എ: 'െ' } as Record<
                        string,
                        string
                      >
                    )[u[0]!] +
                    u.slice(1)
                  : u);
          add(joined, n + j + 1);
        });
    });
  return map;
}
// Parse complete utterances only: never discard unknown words or infer missing digits.
export function spokenDigits(raw: string, lang: Lang) {
  const text = digits(raw.trim().normalize().toLowerCase()).replace(
    /[?!।.]$/,
    '',
  );
  if (/^\d+(\.\d+)?$/.test(text)) return text;
  const dict = table(lang);
  const parts = text
    .replace(/(\d),(\d)/g, '$1$2')
    .replace(/(\S) and /g, '$1 ')
    .split(/[\s-]+/);
  const values = parts.map((p) => (/^\d+$/.test(p) ? Number(p) : dict.get(p)));
  if (values.some((v) => v === undefined)) return raw;
  const ns = values as number[];
  if (ns.every((v) => v < 10) || parts.every((p) => /^\d+$/.test(p)))
    return parts.map((p, i) => (/^\d+$/.test(p) ? p : ns[i])).join('');
  let total = 0;
  if (ns[0] === 2000) {
    total = 2000;
    ns.shift();
  } else if (ns[0] === 1000) {
    total = 1000;
    ns.shift();
  } else if (ns[1] === 1000 && ns[0]! <= 2) {
    total = ns.shift()! * 1000;
    ns.shift();
  }
  if (ns[0] === 900) {
    total += 900;
    ns.shift();
  } else if (ns[1] === 100 && ns[0]! < 100) {
    total += ns.shift()! * 100;
    ns.shift();
  } else if (!total && ns.length > 1 && [19, 20].includes(ns[0]!))
    total = ns.shift()! * 100;
  if (ns.length === 2 && ns[0] === 0) ns.shift();
  if (
    ns.length === 2 &&
    ns[0]! >= 20 &&
    ns[0]! < 100 &&
    ns[0]! % 10 === 0 &&
    ns[1]! < 10
  )
    return String(total + ns[0]! + ns[1]!);
  if (ns.length > 1 || ns[0]! >= 100) return raw;
  return String(total + (ns[0] ?? 0));
}
