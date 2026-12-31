import { useEffect, useRef, useState } from 'preact/hooks';
import type { BookDoc, WordRef } from '../../book/model';
import { toRsvpWords, type RsvpWord } from './words';

export interface RsvpState {
  active: boolean;
  running: boolean;
  paused: boolean;
  index: number;
  total: number;
  current: RsvpWord | null;
  startAt: (ref: WordRef | null) => void;
  toggle: () => void;
  stopAndReturn: () => WordRef | null; // возвращает место, где остановились
}

/**
 * RSVP-режим. Стартует с текущего WordRef, по паузе возвращает WordRef,
 * на котором остановились, чтобы ридер открыл соответствующую страницу.
 */
export function useRsvp(_doc: BookDoc, wordsRef: () => WordRef[] | null): RsvpState {
  const [active, setActive] = useState(false);
  const [running, setRunning] = useState(false);
  const [paused, setPaused] = useState(false);
  const [index, setIndex] = useState(0);
  const [list, setList] = useState<RsvpWord[]>([]);
  const timer = useRef<number | null>(null);
  const idxRef = useRef(0);
  idxRef.current = index;

  function clearTimer() {
    if (timer.current != null) { window.clearTimeout(timer.current); timer.current = null; }
  }

  function scheduleNext() {
    clearTimer();
    const wpm = Number(localStorage.getItem('rsvpWpm') || '300');
    const delay = Math.max(40, Math.round(60000 / (isFinite(wpm) ? wpm : 300)));
    timer.current = window.setTimeout(() => {
      if (idxRef.current + 1 >= list.length) {
        setRunning(false);
        setPaused(true);
        return;
      }
      setIndex((i) => i + 1);
    }, delay);
  }

  useEffect(() => {
    if (!running || paused) return;
    scheduleNext();
    return clearTimer;
  }, [running, paused, index, list.length]);

  function startAt(ref: WordRef | null) {
    const all = wordsRef();
    if (!all || !all.length) return;
    const mode = (localStorage.getItem('rsvpMode') as 'word' | 'line') || 'word';
    const rsvpWords = toRsvpWords(all, mode);
    if (!rsvpWords.length) return;
    let startIdx = 0;
    if (ref) {
      // ищем ближайшее слово по section + nodePath + offset
      const found = rsvpWords.findIndex(
        (w) =>
          w.section === ref.section &&
          w.offset >= ref.offset &&
          w.nodePath.join('.') === ref.nodePath.join('.')
      );
      if (found >= 0) startIdx = found;
      else {
        // fallback: первое слово следующей секции или первое вообще
        const bySection = rsvpWords.findIndex((w) => w.section >= ref.section);
        startIdx = bySection >= 0 ? bySection : 0;
      }
    }
    setList(rsvpWords);
    setIndex(startIdx);
    setActive(true);
    setPaused(false);
    setRunning(true);
  }

  function toggle() {
    if (!active) return;
    if (paused) { setPaused(false); setRunning(true); }
    else { setPaused(true); setRunning(false); clearTimer(); }
  }

  function stopAndReturn(): WordRef | null {
    clearTimer();
    const cur = list[index] || null;
    setActive(false);
    setRunning(false);
    setPaused(false);
    setList([]);
    setIndex(0);
    return cur ? { text: cur.text, section: cur.section, nodePath: cur.nodePath, offset: cur.offset } : null;
  }

  useEffect(() => () => clearTimer(), []);

  return {
    active, running, paused, index,
    total: list.length,
    current: active ? list[index] || null : null,
    startAt, toggle, stopAndReturn
  };
}
