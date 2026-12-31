import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import type { BookDoc, TocItem, WordRef } from '../book/model';
import { ScrolledView } from './ScrolledView';
import { PaginatedView } from './PaginatedView';
import { EpubView } from './EpubView';
import { TocSheet } from '../ui/TocSheet';
import { FloatingControls, type FloatAction } from '../ui/FloatingControls';
import { useAutoscroll } from '../features/autoscroll/useAutoscroll';
import { useRsvp } from '../features/rsvp/useRsvp';
import { RsvpOverlay } from '../features/rsvp/RsvpOverlay';
import { resolveNode } from '../book/textIndex';
import { getPosition, savePosition } from '../storage/library';
import type { ReadingPos } from '../storage/db';
import './reader.css';

export function Reader(props: {
  bookId: string;
  doc: BookDoc;
  mode: 'paginated' | 'scrolled';
  onExit: () => void;
}) {
  const [tocOpen, setTocOpen] = useState(false);
  const [percent, setPercent] = useState(0);
  const [ready, setReady] = useState(false);
  const [initialPos, setInitialPos] = useState<ReadingPos | null>(null);
  const contentRef = useRef<HTMLDivElement>(null);

  const scrollTopRef = useRef(0);
  const scrollLeftRef = useRef(0);
  const currentWordRef = useRef<WordRef | null>(null);

  const isEpub = props.doc.format === 'epub';

  // загрузка позиции
  useEffect(() => {
    let cancelled = false;
    (async () => {
      const pos = await getPosition(props.bookId);
      if (cancelled) return;
      setInitialPos(pos || null);
      if (pos) {
        setPercent(pos.percent || 0);
        scrollTopRef.current = pos.scrollTop || 0;
        scrollLeftRef.current = pos.scrollLeft || 0;
        if (pos.word) currentWordRef.current = pos.word;
      }
      setReady(true);
    })();
    return () => { cancelled = true; };
  }, [props.bookId, props.mode]);

  // автосохранение
  useEffect(() => {
    if (!ready) return;
    const t = setTimeout(() => {
      savePosition({
        bookId: props.bookId,
        sectionIndex: 0,
        percent,
        scrollTop: scrollTopRef.current,
        scrollLeft: scrollLeftRef.current,
        word: currentWordRef.current || undefined,
        updatedAt: Date.now()
      });
    }, 500);
    return () => clearTimeout(t);
  }, [percent, ready, props.bookId]);

  function saveNow() {
    savePosition({
      bookId: props.bookId,
      sectionIndex: 0,
      percent,
      scrollTop: scrollTopRef.current,
      scrollLeft: scrollLeftRef.current,
      word: currentWordRef.current || undefined,
      updatedAt: Date.now()
    });
  }

  function onExit() {
    saveNow();
    props.onExit();
  }

  const autoscrollSpeed = Number(localStorage.getItem('autoscrollSpeed') || '60');
  const autoscroll = useAutoscroll(
    () => (contentRef.current?.querySelector('.reader__content') as HTMLElement | null) || null,
    autoscrollSpeed
  );

  const rsvp = useRsvp(props.doc, () => props.doc.textIndex);

  /**
   * Первое слово в начале видимой области (верх экрана/страницы).
   * Для scrolled: верх скролл-контейнера + небольшой отступ.
   * Для paginated: первое слово текущей страницы.
   */
  function detectStartWord(): WordRef | null {
    const root = contentRef.current;
    if (!root) return null;
    const idx = props.doc.textIndex;
    if (!idx.length) return null;

    const sections = root.querySelectorAll('section');
    if (!sections.length) return idx[0] || null;

    const scroller = root.querySelector('.reader__content') as HTMLElement | null;
    const rootRect = (scroller || root).getBoundingClientRect();
    const topY = rootRect.top + 8; // чуть ниже верхней кромки

    // в paginated: текущая страница = page * width; начало = page * width
    // но проще: ищем секцию, которая пересекает topY
    let visibleSection = 0;
    sections.forEach((el, i) => {
      const r = el.getBoundingClientRect();
      if (r.top <= topY) visibleSection = i;
    });

    const inSection = idx.filter((w) => w.section === visibleSection);
    if (!inSection.length) return idx[0] || null;

    const secEl = sections[visibleSection] as HTMLElement;
    const secRect = secEl.getBoundingClientRect();
    const frac = secRect.height > 0
      ? Math.min(1, Math.max(0, (topY - secRect.top) / secRect.height))
      : 0;
    const guess = Math.floor(frac * inSection.length);
    return inSection[Math.min(inSection.length - 1, Math.max(0, guess))] || inSection[0];
  }

  function onRsvpStart() {
    const w = detectStartWord();
    currentWordRef.current = w;
    rsvp.startAt(w);
  }

  function onRsvpStop() {
    const ref = rsvp.stopAndReturn();
    if (!ref) return;
    currentWordRef.current = ref;
    const root = contentRef.current;
    if (!root) return;
    const node = resolveNode(root, ref.nodePath);
    if (node && node.nodeType === Node.TEXT_NODE) {
      const textNode = node as Text;
      const range = document.createRange();
      const start = Math.min(ref.offset, textNode.data.length);
      const end = Math.min(ref.offset + ref.text.length, textNode.data.length);
      try {
        range.setStart(textNode, start);
        range.setEnd(textNode, end);
        const rect = range.getBoundingClientRect();
        const scroller = root.querySelector('.reader__content') as HTMLElement | null;
        if (scroller && rect) {
          const scRect = scroller.getBoundingClientRect();
          const delta = rect.top - scRect.top - 16;
          scroller.scrollTo({ top: scroller.scrollTop + delta, behavior: 'smooth' });
        }
      } catch { /* ignore */ }
    }
    saveNow();
  }

  /**
   * Найти DOM-координаты слова (для синхронного перехода из другого режима).
   * Возвращает { top, pageIndex, width }.
   */
  function locateWord(ref: WordRef): { top: number; pageIndex: number; width: number } | null {
    const root = contentRef.current;
    if (!root) return null;
    const node = resolveNode(root, ref.nodePath);
    if (!node || node.nodeType !== Node.TEXT_NODE) return null;
    const textNode = node as Text;
    const start = Math.min(ref.offset, textNode.data.length);
    const end = Math.min(ref.offset + ref.text.length, textNode.data.length);
    const range = document.createRange();
    try {
      range.setStart(textNode, start);
      range.setEnd(textNode, end);
    } catch { return null; }
    const rect = range.getBoundingClientRect();
    const scroller = root.querySelector('.reader__content') as HTMLElement | null;
    const scRect = (scroller || root).getBoundingClientRect();
    const width = scRect.width;
    // для paginated: сколько страниц до этого слова
    const pageIndex = width > 0 ? Math.floor((rect.left - scRect.left + (scroller?.scrollLeft || 0)) / width) : 0;
    const top = rect.top - scRect.top + (scroller?.scrollTop || 0);
    return { top, pageIndex, width };
  }

  const html = useMemo(() => props.doc.html || '', [props.doc]);

  const actions: FloatAction[] = [];
  if (props.mode === 'scrolled' && !isEpub) {
    actions.push({
      id: 'autoscroll',
      label: autoscroll.running ? 'Пауза автопрокрутки' : 'Автопрокрутка',
      icon: autoscroll.running ? '⏸' : '⏵',
      active: autoscroll.running,
      onClick: autoscroll.toggle
    });
  }
  if (!isEpub) {
    actions.push({
      id: 'rsvp',
      label: 'Быстрое чтение',
      icon: '⚡',
      onClick: onRsvpStart
    });
  }

  return (
    <div class="reader">
      <div class="reader__top">
        <button class="iconbtn" onClick={onExit} aria-label="Назад">←</button>
        <div class="reader__title">{props.doc.meta.title}</div>
        <button class="iconbtn" onClick={() => setTocOpen(true)} aria-label="Оглавление">☰</button>
      </div>

      {!ready && (
        <div class="reader__body">
          <p style={{ padding: 24, color: 'var(--muted)' }}>Загрузка…</p>
        </div>
      )}

      {ready && isEpub && (
        <EpubView blob={props.doc.source} onProgress={setPercent} />
      )}

      {ready && !isEpub && (
        <div ref={contentRef} style={{ display: 'contents' }}>
          {props.mode === 'scrolled' && (
            <ScrolledView
              html={html}
              initialTop={initialPos?.scrollTop}
              initialWord={initialPos?.word || null}
              onProgress={(p, top) => { setPercent(p); scrollTopRef.current = top; }}
              onLocateWord={(ref) => locateWord(ref)}
              onUserScroll={() => {
                const w = detectStartWord();
                if (w) currentWordRef.current = w;
              }}
            />
          )}
          {props.mode === 'paginated' && (
            <PaginatedView
              html={html}
              initialLeft={initialPos?.scrollLeft}
              initialWord={initialPos?.word || null}
              onProgress={(p, left) => { setPercent(p); scrollLeftRef.current = left; }}
              onLocateWord={(ref) => locateWord(ref)}
              onUserTurn={() => {
                const w = detectStartWord();
                if (w) currentWordRef.current = w;
              }}
            />
          )}
        </div>
      )}

      {ready && <FloatingControls actions={actions} />}

      <div style={{
        position: 'absolute', bottom: 'calc(8px + var(--safe-bottom))', left: 12,
        fontSize: 12, color: 'var(--muted)'
      }}>
        {Math.round(percent * 100)}%
      </div>

      {tocOpen && (
        <TocSheet
          items={props.doc.toc}
          onPick={(it: TocItem) => {
            const root = contentRef.current;
            const el = root?.querySelector(`#${CSS.escape(it.loc)}`) || root?.querySelector(`[id="${it.loc}"]`);
            if (el) (el as Element).scrollIntoView({ behavior: 'smooth', block: 'start' });
          }}
          onClose={() => setTocOpen(false)}
        />
      )}

      {rsvp.active && (
        <RsvpOverlay
          current={rsvp.current}
          running={rsvp.running}
          paused={rsvp.paused}
          index={rsvp.index}
          total={rsvp.total}
          onToggle={rsvp.toggle}
          onStop={onRsvpStop}
        />
      )}
    </div>
  );
}
