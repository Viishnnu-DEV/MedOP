type Recognition = {
  lang: string;
  onresult: (event: {
    results: ArrayLike<ArrayLike<{ transcript: string }>>;
  }) => void;
  onerror: () => void;
  onend: () => void;
  start: () => void;
  abort: () => void;
};
const browser = window as Window & {
  SpeechRecognition?: new () => Recognition;
  webkitSpeechRecognition?: new () => Recognition;
};
const Recognition =
  browser.SpeechRecognition ?? browser.webkitSpeechRecognition;
export const locale = `${document.documentElement.lang}-IN`;
type Dictation = (
  text: (result: string) => void,
  done: () => void,
  failed: () => void,
  language?: string,
) => () => void;
export const mockVoice: Dictation = (text, done) => {
  text('Demo · 123');
  done();
  return () => {};
};
export const browserVoice: Dictation | undefined = Recognition
  ? (text, done, failed, language) => {
      const input = new Recognition();
      input.lang = language ?? `${document.documentElement.lang}-IN`;
      input.onresult = (e) =>
        text(e.results[0]?.[0]?.transcript.slice(0, 400) ?? '');
      input.onerror = failed;
      input.onend = done;
      input.start();
      return () => {
        input.onresult = () => {};
        input.abort();
      };
    }
  : undefined;
