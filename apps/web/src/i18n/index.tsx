import ta from './ta.json';
import hi from './hi.json';
import visit from './visit.json';
import regional from './regional.json';
const saved = localStorage.getItem('language');
const lang =
  saved && ['en', 'ta', 'hi', 'ml', 'te'].includes(saved) ? saved : 'en';
const dictionary: Record<string, string> =
  lang === 'ta' ? ta : lang === 'hi' ? hi : {};
document.documentElement.lang = lang;
const extras: Record<string, string[]> = visit;
const southern: Record<string, string[]> = regional;
export const tr = (key: string) =>
  dictionary[key] ??
  southern[key]?.[lang === 'ml' ? 0 : lang === 'te' ? 1 : -1] ??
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
      <option value="ml">മലയാളം</option>
      <option value="te">తెలుగు</option>
    </select>
  );
}
