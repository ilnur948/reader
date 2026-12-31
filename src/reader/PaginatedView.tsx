import { h } from 'preact';
import { useEffect, useRef, useState } from 'preact/hooks';

export function PaginatedView(props: {
  html: string;
  onLocate: (sectionIndex: number) => void;
  onProgress: (percent: number) => void;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const [page, setPage] = useState(0);

  useEffect(() => {
    const el = ref.current!;
    // сбрасываем трансформ при смене html
    el.scrollLeft = 0;
    setPage(0);
  }, [props.html]);

  function turn(dir: 1 | -1) {
    const el = ref.current!;
    const w = el.clientWidth;
    const max = el.scrollWidth - w;
    const next = Math.max(0, Math.min(max, el.scrollLeft + dir * w));
    el.scrollTo({ left: next, behavior: 'smooth' });
  }

  useEffect(() => {
    const el = ref.current!;
    const onScroll = () => {
      const p = el.clientWidth ? el.scrollLeft / (el.scrollWidth - el.clientWidth || 1) : 0;
      props.onProgress(Math.min(1, Math.max(0, p)));
    };
    el.addEventListener('scroll', onScroll, { passive: true });
    return () => el.removeEventListener('scroll', onScroll);
  }, [props]);

  // свайпы
  useEffect(() => {
    const el = ref.current!;
    let x0 = 0, y0 = 0, active = false;
    const down = (e: TouchEvent) => { const t = e.touches[0]; x0 = t.clientX; y0 = t.clientY; active = true; };
    const up = (e: TouchEvent) => {
      if (!active) return; active = false;
      const t = e.changedTouches[0];
      const dx = t.clientX - x0, dy = t.clientY - y0;
      if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy)) turn(dx < 0 ? 1 : -1);
    };
    el.addEventListener('touchstart', down, { passive: true });
    el.addEventListener('touchend', up, { passive: true });
    return () => { el.removeEventListener('touchstart', down); el.removeEventListener('touchend', up); };
  }, []);

  // клавиатура
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'ArrowRight' || e.key === ' ') turn(1);
      if (e.key === 'ArrowLeft') turn(-1);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  return (
    <div class="reader__body">
      <div class="tapzone left" onClick={() => turn(-1)} />
      <div class="tapzone center" />
      <div class="tapzone right" onClick={() => turn(1)} />
      <div ref={ref} class="reader__content paginated" style={{ overflowX: 'auto', overflowY: 'hidden' }}>
        <div class="pager" dangerouslySetInnerHTML={{ __html: props.html }} />
      </div>
      <div class="reader__progress" style={{ width: `${Math.round(page * 100)}%` }} />
    </div>
  );
}