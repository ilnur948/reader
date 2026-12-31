import { useEffect, useRef, useState } from 'preact/hooks';

export interface AutoscrollState {
  running: boolean;
  start: () => void;
  stop: () => void;
  toggle: () => void;
}

/**
 * Плавная автопрокрутка контейнера.
 * Работает только для scrolled-режима (вызывающий гарантирует).
 * speed — px/sec.
 */
export function useAutoscroll(getEl: () => HTMLElement | null, speed: number): AutoscrollState {
  const [running, setRunning] = useState(false);
  const raf = useRef<number | null>(null);
  const last = useRef<number>(0);
  const acc = useRef<number>(0);
  const speedRef = useRef(speed);
  speedRef.current = speed;

  useEffect(() => {
    if (!running) return;
    const el = getEl();
    if (!el) { setRunning(false); return; }

    last.current = performance.now();
    acc.current = 0;

    const tick = (now: number) => {
      const dt = (now - last.current) / 1000;
      last.current = now;
      acc.current += speedRef.current * dt;
      const px = Math.floor(acc.current);
      if (px >= 1) {
        acc.current -= px;
        el.scrollTop += px;
        const max = el.scrollHeight - el.clientHeight;
        if (el.scrollTop >= max - 1) { setRunning(false); return; }
      }
      raf.current = requestAnimationFrame(tick);
    };
    raf.current = requestAnimationFrame(tick);

    return () => {
      if (raf.current != null) cancelAnimationFrame(raf.current);
      raf.current = null;
    };
  }, [running, getEl]);

  return {
    running,
    start: () => setRunning(true),
    stop: () => setRunning(false),
    toggle: () => setRunning((r) => !r)
  };
}