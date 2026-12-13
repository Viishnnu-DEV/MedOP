import ta from './ta.json';
import hi from './hi.json';
import visit from './visit.json';
const lang = localStorage.getItem('language') ?? 'en';
const dictionary: Record<string, string> =
  lang === 'ta' ? ta : lang === 'hi' ? hi : {};
document.documentElement.lang = lang;
const extras: Record<string, string[]> = visit;
export const tr = (key: string) =>
  dictionary[key] ??
  extras[key]?.[lang === 'ta' ? 0 : lang === 'hi' ? 1 : -1] ??
  key;
export function Language() {
  return (
    <select
      aria-label="Language"
      className="language"
      value={lang}
      onChange={(e) => {
        localStorage.setItem('language', e.target.value);
        location.reload();
      }}
    >
      <option value="en">English</option>
      <option value="ta">தமிழ்</option>
      <option value="hi">हिन्दी</option>
    </select>
  );
}
