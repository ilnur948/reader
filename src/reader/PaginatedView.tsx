import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';

interface PageSlice { html: string; startWord: number; }

/**
 * Режем HTML на страницы по фактической высоте.
 * Страница = один <div class="page">, внутри — блоки (p/h2/blockquote/...).
 * Если абзац не влезает целиком — режем по словам, чтобы не было переноса
 * половины абзаца на следующую страницу в виде «двух листов».
 */
export function PaginatedView(props: {
  html: string;
  initialLeft?: number;
  onProgress: (percent: number, scrollLeft: number) => void;
  onReady?: () => void;
}) {
  const hostRef = useRef<HTMLDivElement>(null);
  const [page, setPage] = useState(0);
  const [pages, setPages] = useState<string[]>([]);
  const [width, setWidth] = useState(0);
  const [height, setHeight] = useState(0);
  const measureRef = useRef<HTMLDivElement>(null);

  // размеры области
  useLayoutEffect(() => {
    const host = hostRef.current;
    if (!host) return;
    const measure = () => {
      setWidth(host.clientWidth);
      setHeight(host.clientHeight);
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(host);
    return () => ro.disconnect();
  }, []);

  // разбиение на страницы
  useEffect(() => {
    if (!width || !height) return;
    const measure = measureRef.current;
    if (!measure) return;

    // создаём скрытый измеритель той же ширины/шрифта
    measure.style.width = `${width}px`;
    measure.innerHTML = props.html;
    const blocks = Array.from(measure.children) as HTMLElement[];

    const pageHeight = height - 48; // верх/низ паддинг
    const result: string[] = [];
    let current = document.createElement('div');
    let currentHeight = 0;

    const pushPage = () => {
      result.push(current.innerHTML);
      current = document.createElement('div');
      currentHeight = 0;
    };

    const cloneBlock = (el: HTMLElement) => el.cloneNode(true) as HTMLElement;
    const measureBlock = (el: HTMLElement) => {
      const tmp = document.createElement('div');
      tmp.style.width = `${width}px`;
      tmp.appendChild(el);
      measure.appendChild(tmp);
      const h = el.getBoundingClientRect().height;
      measure.removeChild(tmp);
      return h;
    };

    for (const block of blocks) {
      const cloned = cloneBlock(block);
      const h = measureBlock(cloned);
      if (currentHeight + h <= pageHeight) {
        current.appendChild(cloned);
        currentHeight += h;
        continue;
      }
      // не влезает целиком
      if (current.children.length > 0) pushPage();
      if (h <= pageHeight) {
        current.appendChild(cloned);
        currentHeight = h;
        continue;
      }
      // даже одна страница не влезает — режем по словам
      const text = cloned.textContent || '';
      const words = text.split(/\s+/).filter(Boolean);
      const tag = cloned.tagName.toLowerCase();
      let chunk = '';
      const flushChunk = () => {
        if (!chunk) return;
        const p = document.createElement(tag);
        p.textContent = chunk.trim();
        const tmp = document.createElement('div');
        tmp.style.width = `${width}px`;
        tmp.appendChild(p);
        measure.appendChild(tmp);
        const ph = p.getBoundingClientRect().height;
        measure.removeChild(tmp);
        if (ph > pageHeight) {
          // если даже чанк не влезает — уменьшаем
          const half = Math.ceil(words.length / 2);
          const leftWords = words.slice(0, half);
          const rightWords = words.slice(half);
          const p1 = document.createElement(tag);
          p1.textContent = leftWords.join(' ');
          current.appendChild(p1);
          pushPage();
          const p2 = document.createElement(tag);
          p2.textContent = rightWords.join(' ');
          current.appendChild(p2);
          currentHeight = pageHeight;
        } else {
          current.appendChild(p);
          currentHeight += ph;
        }
      };
      for (const w of words) {
        const test = chunk ? chunk + ' ' + w : w;
        const p = document.createElement(tag);
        p.textContent = test;
        const tmp = document.createElement('div');
        tmp.style.width = `${width}px`;
        tmp.appendChild(p);
        measure.appendChild(tmp);
        const ph = p.getBoundingClientRect().height;
        measure.removeChild(tmp);
        if (ph > pageHeight) {
          flushChunk();
          chunk = w;
          currentHeight = 0;
          if (current.children.length) pushPage();
        } else {
          chunk = test;
        }
      }
      flushChunk();
      pushPage();
    }
    if (current.children.length) pushPage();

    setPages(result.length ? result : ['<p></p>']);
    setPage((p) => Math.min(p, Math.max(0, result.length - 1)));
    props.onReady?.();
  }, [props.html, width, height]);

  // восстановление страницы по scrollLeft
  useEffect(() => {
    if (!width || props.initialLeft == null) return;
    const p = Math.round((props.initialLeft || 0) / width);
    setPage(Math.max(0, Math.min(pages.length - 1, p)));
  }, [width, pages.length]);

  useEffect(() => {
    const pct = pages.length > 1 ? page / (pages.length - 1) : 0;
    props.onProgress(pct, page * width);
  }, [page, pages.length, width]);

  function turn(dir: 1 | -1) {
    setPage((p) => Math.max(0, Math.min(pages.length - 1, p + dir)));
  }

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
  }, [pages.length]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'ArrowRight' || e.key === ' ') turn(1);
      if (e.key === 'ArrowLeft') turn(-1);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [pages.length]);

  return (
    <div class="reader__body">
      <div class="tapzone left" onClick={() => turn(-1)} />
      <div class="tapzone center" />
      <div class="tapzone right" onClick={() => turn(1)} />

      <div ref={hostRef} class="reader__content paginated" style={{ overflow: 'hidden', padding: 0 }}>
        <div
          class="pages-track"
          style={{
            display: 'flex',
            width: '100%',
            height: '100%',
            transform: `translateX(-${page * 100}%)`,
            transition: 'transform .25s ease',
            willChange: 'transform'
          }}
        >
          {pages.map((pg, i) => (
            <div
              key={i}
              class="page"
              style={{
                flex: '0 0 100%',
                width: '100%',
                height: '100%',
                overflow: 'hidden',
                padding: '20px 22px 48px',
                boxSizing: 'border-box'
              }}
              dangerouslySetInnerHTML={{ __html: pg }}
            />
          ))}
        </div>
      </div>

      <div class="reader__progress" style={{ width: `${Math.round((pages.length > 1 ? page / (pages.length - 1) : 0) * 100)}%` }} />

      {/* скрытый измеритель */}
      <div
        ref={measureRef}
        aria-hidden="true"
        style={{
          position: 'absolute',
          left: -99999,
          top: 0,
          visibility: 'hidden',
          pointerEvents: 'none',
          fontFamily: 'Georgia, "Times New Roman", serif',
          fontSize: 18,
          lineHeight: 1.5
        }}
      />
    </div>
  );
}
