import { useEffect, useRef, useState } from 'preact/hooks';
import { resolveNode } from '../../book/textIndex';
import type { BookDoc, WordRef } from '../../book/model';

export interface TtsState {
  available: boolean;
  voices: SpeechSynthesisVoice[];
  running: boolean;
  paused: boolean;
  startFrom: (ref: WordRef | null) => void;
  toggle: () => void;
  stop: () => void;
  currentSentence: string;
}

function splitSentences(text: string): string[] {
  const re = /[^.!?…]+[.!?…]+["»)\]]*\s*|[^.!?…]+$/g;
  const out: string[] = [];
  let m: RegExpExecArray | null;
  while ((m = re.exec(text))) {
    const s = m[0].trim();
    if (s) out.push(s);
  }
  return out.length ? out : [text.trim()].filter(Boolean);
}

export function useTts(_doc: BookDoc, contentRoot: () => HTMLElement | null): TtsState {
  const [available, setAvailable] = useState(false);
  const [voices, setVoices] = useState<SpeechSynthesisVoice[]>([]);
  const [running, setRunning] = useState(false);
  const [paused, setPaused] = useState(false);
  const [currentSentence, setCurrentSentence] = useState('');
  const queue = useRef<string[]>([]);
  const idx = useRef(0);
  const synth = typeof window !== 'undefined' ? window.speechSynthesis : null;
  const voiceRef = useRef<SpeechSynthesisVoice | null>(null);

  useEffect(() => {
    if (!synth) return;
    const load = () => {
      const v = synth.getVoices();
      setVoices(v);
      setAvailable(v.length > 0);
      if (!voiceRef.current && v.length) {
        const pref =
          v.find((x) => x.lang.startsWith('ru')) ||
          v.find((x) => x.lang.startsWith('en')) ||
          v[0];
        voiceRef.current = pref || null;
      }
    };
    load();
    synth.addEventListener?.('voiceschanged', load);
    return () => { synth.removeEventListener?.('voiceschanged', load); synth.cancel(); };
  }, [synth]);

  // выбор голоса из настроек (localStorage)
  useEffect(() => {
    const name = localStorage.getItem('ttsVoice');
    if (!name || !voices.length) return;
    const v = voices.find((x) => x.name === name);
    if (v) voiceRef.current = v;
  }, [voices]);

  function buildQueueFrom(ref: WordRef | null) {
    const root = contentRoot();
    if (!root) return [];
    // собираем весь текст от ref до конца секции (упрощённо: вся секция)
    let sectionEl: Element | null = null;
    if (ref) {
      const node = resolveNode(root, ref.nodePath);
      sectionEl = node ? (node.parentElement?.closest('section') || root) : root;
    } else {
      sectionEl = root;
    }
    const text = (sectionEl as HTMLElement).innerText || '';
    return splitSentences(text);
  }

  function speakNext() {
    if (!synth) return;
    if (idx.current >= queue.current.length) { setRunning(false); setPaused(false); return; }
    const sentence = queue.current[idx.current++];
    setCurrentSentence(sentence);
    const u = new SpeechSynthesisUtterance(sentence);
    const rate = Number(localStorage.getItem('ttsRate') || '1');
    u.rate = isFinite(rate) ? Math.min(2, Math.max(0.5, rate)) : 1;
    if (voiceRef.current) { u.voice = voiceRef.current; u.lang = voiceRef.current.lang; }
    u.onend = () => { if (!paused) speakNext(); };
    u.onerror = () => { if (!paused) speakNext(); };
    synth.speak(u);
  }

  function startFrom(ref: WordRef | null) {
    if (!synth || !available) return;
    synth.cancel();
    queue.current = buildQueueFrom(ref);
    idx.current = 0;
    setPaused(false);
    setRunning(true);
    speakNext();
  }

  function toggle() {
    if (!synth) return;
    if (!running) { startFrom(null); return; }
    if (paused) {
      setPaused(false);
      speakNext();
    } else {
      setPaused(true);
      synth.cancel(); // надёжнее, чем pause() — не глючит на части движков
    }
  }

  function stop() {
    if (!synth) return;
    synth.cancel();
    setRunning(false);
    setPaused(false);
    setCurrentSentence('');
    queue.current = [];
    idx.current = 0;
  }

  useEffect(() => () => { synth?.cancel(); }, [synth]);

  return { available, voices, running, paused, startFrom, toggle, stop, currentSentence };
}
