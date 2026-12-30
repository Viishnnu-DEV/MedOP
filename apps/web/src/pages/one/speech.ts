import { useEffect, useRef, useState } from 'react';
import { languages, type Lang } from '@medichain/shared';
import { api } from '../../api/client';
import { browserVoice } from '../patient/voice';
import words from './words.json';
async function service(
  task: string,
  lang: Lang,
  value: string,
  signal: AbortSignal,
) {
  const response = await fetch('/api/one/speech/' + task, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'X-MediChain-Request': '1' },
    signal: AbortSignal.any([signal, AbortSignal.timeout(5500)]),
    body: JSON.stringify({ lang, value }),
  });
  if (!response.ok) throw Error();
  return (await response.json()).value as string;
}
// Produce a short mono 16 kHz WAV in memory. Close tracks even on navigation.
async function listen(signal: AbortSignal) {
  const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
  const stop = () => stream.getTracks().forEach((t) => t.stop());
  try {
    signal.throwIfAborted();
    const recorder = new MediaRecorder(stream);
    const chunks: Blob[] = [];
    await new Promise<void>((resolve, reject) => {
      recorder.ondataavailable = (e) => chunks.push(e.data);
      recorder.onstop = () => resolve();
      recorder.onerror = reject;
      recorder.start();
      const finish = () => {
        if (recorder.state === 'recording') recorder.stop();
      };
      signal.addEventListener('abort', finish, { once: true });
      setTimeout(finish, 5000);
    });
    stop();
    signal.throwIfAborted();
    const decoder = new OfflineAudioContext(1, 1, 16000);
    const audio = await decoder.decodeAudioData(
      await new Blob(chunks).arrayBuffer(),
    );
    const samples = audio.getChannelData(0);
    const buffer = new ArrayBuffer(44 + 2 * samples.length),
      view = new DataView(buffer);
    const str = (offset: number, s: string) =>
      [...s].forEach((c, i) => view.setUint8(offset + i, c.charCodeAt(0)));
    str(0, 'RIFF');
    view.setUint32(4, buffer.byteLength - 8, true);
    str(8, 'WAVEfmt ');
    view.setUint32(16, 16, true);
    view.setUint16(20, 1, true);
    view.setUint16(22, 1, true);
    view.setUint32(24, 16000, true);
    view.setUint32(28, 32000, true);
    view.setUint16(32, 2, true);
    view.setUint16(34, 16, true);
    str(36, 'data');
    view.setUint32(40, buffer.byteLength - 44, true);
    samples.forEach((v, i) =>
      view.setInt16(44 + i * 2, Math.max(-1, Math.min(1, v)) * 32767, true),
    );
    let raw = '';
    for (const byte of new Uint8Array(buffer)) raw += String.fromCharCode(byte);
    return btoa(raw);
  } finally {
    stop();
  }
}
export function useSpeech(
  lang: Lang,
  prompt: string,
  allow: boolean,
  choose: boolean,
  slow = false,
) {
  const [mode, setMode] = useState('touch'),
    [unavailable, setUnavailable] = useState(false),
    [active, setActive] = useState(true),
    [heard, setHeard] = useState(''),
    [listening, setListening] = useState(false),
    [turn, repeat] = useState(0);
  const failures = useRef(0),
    controller = useRef<AbortController>();
  const stop = () => {
    controller.current?.abort();
    setListening(false);
  };
  const retry = () => {
    setHeard('');
    if (++failures.current >= 2) {
      setUnavailable(true);
      setMode('touch');
      setActive(false);
    } else repeat((i) => i + 1);
  };
  useEffect(() => {
    setUnavailable(false);
    failures.current = 0;
    setHeard('');
    document.documentElement.lang = lang;
  }, [lang, prompt]);
  useEffect(() => {
    if (!prompt || !active) return;
    const c = new AbortController(),
      signal = c.signal;
    controller.current = c;
    async function run() {
      const remote = await api<{ configured: boolean }>('/one/speech').then(
        (r) => r.configured,
        () => false,
      );
      for (const l of choose ? languages : [lang]) {
        signal.throwIfAborted();
        const text = choose ? words.language[languages.indexOf(l)]! : prompt;
        if (remote)
          try {
            setMode('Bhashini');
            const content = await service('say', l, text, signal);
            signal.throwIfAborted();
            const audio = new Audio('data:audio/wav;base64,' + content);
            audio.playbackRate = slow ? 0.78 : 1;
            await new Promise<void>((resolve, reject) => {
              signal.addEventListener('abort', () => audio.pause(), {
                once: true,
              });
              audio.onended = () => resolve();
              audio.onerror = reject;
              void audio.play().catch(reject);
            });
            continue;
          } catch {
            signal.throwIfAborted();
          }
        const voice = window.speechSynthesis
          ?.getVoices()
          .find((v) => v.lang.replace('_', '-').toLowerCase() === l + '-in');
        if (voice) {
          setMode('browser');
          const played = await new Promise<boolean>((resolve) => {
            const u = new SpeechSynthesisUtterance(text);
            u.lang = l + '-IN';
            u.voice = voice;
            u.rate = slow ? 0.78 : 1;
            u.onend = () => resolve(true);
            u.onerror = () => resolve(false);
            signal.addEventListener('abort', () => speechSynthesis.cancel(), {
              once: true,
            });
            speechSynthesis.speak(u);
          });
          if (played || choose) continue;
        }
        if (!choose && !signal.aborted) {
          setUnavailable(true);
          setMode('touch');
          return;
        }
      }
      if (!allow || signal.aborted) return;
      setListening(true);
      if (remote)
        try {
          setMode('Bhashini');
          const value = await listen(signal);
          signal.throwIfAborted();
          const spoken = await service('hear', lang, value, signal);
          if (!signal.aborted) setHeard(spoken);
          return;
        } catch {
          signal.throwIfAborted();
        }
      if (!browserVoice) {
        setUnavailable(true);
        setMode('touch');
        return;
      }
      setMode('browser');
      await new Promise<void>((resolve, reject) => {
        let ok = false;
        const cancel = browserVoice!(
          (text) => {
            if (!signal.aborted && text) {
              ok = true;
              setHeard(text);
            }
          },
          () => (ok ? resolve() : reject()),
          reject,
          lang + '-IN',
        );
        signal.addEventListener('abort', cancel, { once: true });
      });
    }
    void run()
      .catch(() => {
        if (!signal.aborted) retry();
      })
      .finally(() => {
        if (!signal.aborted) setListening(false);
      });
    return () => {
      c.abort();
      setListening(false);
    };
  }, [lang, prompt, turn, active, allow, choose, slow]);
  return {
    unavailable,
    heard,
    mode,
    listening,
    stop,
    retry,
    accept: () => setHeard(''),
    repeat: () => {
      setUnavailable(false);
      failures.current = 0;
      setActive(true);
      setHeard('');
      repeat((i) => i + 1);
    },
    touch: () => {
      setUnavailable(false);
      stop();
      setActive(false);
      setMode('touch');
      setHeard('');
    },
  };
}
