import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import type { BookDoc, TocItem, WordRef } from '../book/model';
import { ScrolledView } from './ScrolledView';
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
  onExit: () => void;
}) {
  const [tocOpen, setTocOpen] = useState(false);
  const [percent, setPercent] = useState(0);
  const [ready, setReady] = useState(false);
  const [initialPos, setInitialPos] = useState<ReadingPos | null>(null);
  const contentRef = useRef<HTMLDivElement>(null);

  const scrollTopRef = useRef(0);
  const currentWordRef = useRef<WordRef | null>(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const pos = await getPosition(props.bookId);
      if (cancelled) return;
      setInitialPos(pos || null);
      if (pos) {
        setPercent(pos.percent || 0);
        scrollTopRef.current = pos.scrollTop || 0;
        if (pos.word) currentWordRef.current = pos.word;
      }
      setReady(true);
    })();
    return () => { cancelled = true; };
  }, [props.bookId]);

  useEffect(() => {
    if (!ready) return;
    const t = setTimeout(() => {
      savePosition({
        bookId: props.bookId,
        sectionIndex: 0,
        percent,
        scrollTop: scrollTopRef.current,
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

  function detectStartWord(): WordRef | null {
    const root = contentRef.current;
    if (!root) return null;
    const idx = props.doc.textIndex;
    if (!idx.length) return null;

    const sections = root.querySelectorAll('section');
    if (!sections.length) return idx[0] || null;

    const scroller = root.querySelector('.reader__content') as HTMLElement | null;
    const rootRect = (scroller || root).getBoundingClientRect();
    const topY = rootRect.top + 8;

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

  const scroller = root.querySelector('.reader__content') as HTMLElement | null;
  if (!scroller) return;

  // находим нужную секцию
  const sections = scroller.querySelectorAll('section');
  const secEl = sections[ref.section] as HTMLElement | undefined;
  if (!secEl) {
    // fallback: скроллим к началу секции
    secEl?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    saveNow();
    return;
  }

  // ищем текстовый узел и смещение, соответствующее ref.offset
  const walker = document.createTreeWalker(secEl, NodeFilter.SHOW_TEXT);
  let consumed = 0;
  let targetNode: Text | null = null;
  let targetOffset = 0;
  let n: Node | null;
  while ((n = walker.nextNode())) {
    const t = n as Text;
    const len = t.data.length;
    if (consumed + len >= ref.offset) {
      targetNode = t;
      targetOffset = Math.max(0, ref.offset - consumed);
      break;
    }
    consumed += len;
  }

  if (targetNode) {
    const range = document.createRange();
    const start = Math.min(targetOffset, targetNode.data.length);
    const end = Math.min(start + ref.text.length, targetNode.data.length);
    try {
      range.setStart(targetNode, start);
      range.setEnd(targetNode, end);
      const rect = range.getBoundingClientRect();
      const scRect = scroller.getBoundingClientRect();
      const delta = rect.top - scRect.top - 16;
      scroller.scrollTo({ top: scroller.scrollTop + delta, behavior: 'smooth' });
    } catch {
      secEl.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  } else {
    secEl.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  saveNow();
}

  const html = useMemo(() => props.doc.html || '', [props.doc]);

  const actions: FloatAction[] = [];
  actions.push({
    id: 'autoscroll',
    label: autoscroll.running ? 'Пауза автопрокрутки' : 'Автопрокрутка',
    icon: autoscroll.running ? '⏸' : '⏵',
    active: autoscroll.running,
    onClick: autoscroll.toggle
  });
  actions.push({
    id: 'rsvp',
    label: 'Быстрое чтение',
    icon: '⚡',
    onClick: onRsvpStart
  });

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

      {ready && (
        <div ref={contentRef} style={{ display: 'contents' }}>
          <ScrolledView
            html={html}
            initialTop={initialPos?.scrollTop}
            initialWord={initialPos?.word || null}
            onProgress={(p, top) => {
              setPercent(p);
              scrollTopRef.current = top;
              const w = detectStartWord();
              if (w) currentWordRef.current = w;
            }}
          />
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
