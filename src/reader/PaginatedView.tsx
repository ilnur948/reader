import { useEffect, useRef, useState } from 'preact/hooks';

export function PaginatedView(props: {
  html: string;
  initialLeft?: number;
  onProgress: (percent: number, scrollLeft: number) => void;
  onReady?: () => void;
}) {
  const hostRef = useRef<HTMLDivElement>(null);
  const pagerRef = useRef<HTMLDivElement>(null);
  const [page, setPage] = useState(0);
  const [pages, setPages] = useState(1);
  const [width, setWidth] = useState(0);

  // замер ширины контейнера
  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;
    const measure = () => setWidth(host.clientWidth);
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(host);
    return () => ro.disconnect();
  }, []);

  // пересчёт страниц после html/ширины
  useEffect(() => {
    const pager = pagerRef.current;
    if (!pager || !width) return;
    const total = Math.max(1, Math.ceil(pager.scrollWidth / width));
    setPages(total);
    setPage((p) => Math.min(p, total - 1));
  }, [props.html, width]);

  // восстановление позиции
  useEffect(() => {
    if (!width || props.initialLeft == null) return;
    const p = Math.round((props.initialLeft || 0) / width);
    setPage(Math.max(0, Math.min(pages - 1, p)));
  }, [width, pages]);

  // репорт прогресса
  useEffect(() => {
    const pct = pages > 1 ? page / (pages - 1) : 0;
    props.onProgress(pct, page * width);
  }, [page, pages, width]);

  useEffect(() => { props.onReady?.(); }, [width, pages]);

  function turn(dir: 1 | -1) {
    setPage((p) => Math.max(0, Math.min(pages - 1, p + dir)));
  }

  // свайпы
  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;
    let x0 = 0, y0 = 0, active = false;
    const down = (e: TouchEvent) => { const t = e.touches[0]; x0 = t.clientX; y0 = t.clientY; active = true; };
    const up = (e: TouchEvent) => {
      if (!active) return; active = false;
      const t = e.changedTouches[0];
      const dx = t.clientX - x0, dy = t.clientY - y0;
      if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy)) turn(dx < 0 ? 1 : -1);
    };
    host.addEventListener('touchstart', down, { passive: true });
    host.addEventListener('touchend', up, { passive: true });
    return () => { host.removeEventListener('touchstart', down); host.removeEventListener('touchend', up); };
  }, [pages]);

  // клавиатура
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'ArrowRight' || e.key === ' ') turn(1);
      if (e.key === 'ArrowLeft') turn(-1);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [pages]);

  return (
    <div class="reader__body">
      <div class="tapzone left" onClick={() => turn(-1)} />
      <div class="tapzone center" />
      <div class="tapzone right" onClick={() => turn(1)} />
      <div ref={hostRef} class="reader__content paginated" style={{ overflow: 'hidden' }}>
        <div
          ref={pagerRef}
          class="pager"
          style={{
            transform: `translateX(-${page * width}px)`,
            transition: 'transform .25s ease',
            width: width ? `${width}px` : undefined
          }}
          dangerouslySetInnerHTML={{ __html: props.html }}
        />
      </div>
      <div class="reader__progress" style={{ width: `${Math.round((pages > 1 ? page / (pages - 1) : 0) * 100)}%` }} />
    </div>
  );
}
