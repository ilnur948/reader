import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import type { BookDoc, TocItem, WordRef } from '../book/model';
import { ScrolledView } from './ScrolledView';
import { PaginatedView } from './PaginatedView';
import { EpubView } from './EpubView';
import { TocSheet } from '../ui/TocSheet';
import { FloatingControls, type FloatAction } from '../ui/FloatingControls';
import { useAutoscroll } from '../features/autoscroll/useAutoscroll';
import { useTts } from '../features/tts/useTts';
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
  }, [props.bookId]);

  // сохранение (debounce)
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
    }, 400);
    return () => clearTimeout(t);
  }, [percent, ready, props.bookId]);

  // сохранить сразу при выходе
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

  // автопрокрутка
  const autoscrollSpeed = Number(localStorage.getItem('autoscrollSpeed') || '60');
  const autoscroll = useAutoscroll(
    () => (contentRef.current?.querySelector('.reader__content') as HTMLElement | null) || null,
    autoscrollSpeed
  );

  // TTS и RSVP
  const tts = useTts(props.doc, () => contentRef.current);
  const rsvp = useRsvp(props.doc, () => props.doc.textIndex);

  // слово в центре видимой области
  function detectCurrentWord(): WordRef | null {
    const root = contentRef.current;
    if (!root) return null;
    const rect = root.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;

    // пробуем elementFromPoint
    let node: Node | null = null;
    let offset = 0;

const el = document.elementFromPoint(cx, cy) as HTMLElement | null;
if (el && root.contains(el)) {
  const docAny = document as any;
  const range: Range | null =
    docAny.caretRangeFromPoint?.(cx, cy) ?? null;
  if (range) {
    node = range.startContainer;
    offset = range.startOffset;
  }
}

    const idx = props.doc.textIndex;
    if (!idx.length) return null;

    if (node && node.nodeType === Node.TEXT_NODE) {
      // определяем секцию
      let sectionEl: Element | null = (node.parentElement?.closest('section')) || null;
      let sectionIndex = 0;
      if (sectionEl) {
        const all = root.querySelectorAll('section');
        sectionIndex = Math.max(0, Array.from(all).indexOf(sectionEl));
      }
      const candidates = idx.filter((w) => w.section === sectionIndex);
      let last: WordRef | null = null;
      for (const w of candidates) {
        if (w.offset <= offset && w.offset + w.text.length >= offset) return w;
        if (w.offset <= offset) last = w;
      }
      if (last) return last;
      if (candidates[0]) return candidates[0];
    }

    // fallback — первое слово текущей видимой секции
    const all = root.querySelectorAll('section');
    let visible = 0;
    const rootRect = root.getBoundingClientRect();
    all.forEach((el, i) => {
      const r = el.getBoundingClientRect();
      if (r.top <= rootRect.top + rootRect.height / 2) visible = i;
    });
    const inSection = idx.filter((w) => w.section === visible);
    return inSection[0] || idx[0] || null;
  }

  function onTtsToggle() {
    if (!tts.running) {
      tts.startFrom(detectCurrentWord());
    } else {
      tts.toggle();
    }
  }

  function onRsvpStart() {
    const w = detectCurrentWord();
    currentWordRef.current = w;
    rsvp.startAt(w);
  }

  function onRsvpStop() {
    const ref = rsvp.stopAndReturn();
    if (!ref) return;
    currentWordRef.current = ref;
    // скроллим к слову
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
          const delta = rect.top - scRect.top - scRect.height / 2 + rect.height / 2;
          scroller.scrollTo({ top: scroller.scrollTop + delta, behavior: 'smooth' });
        }
      } catch { /* ignore */ }
    }
    saveNow();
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
  if (tts.available) {
    actions.push({
      id: 'tts',
      label: tts.running && !tts.paused ? 'Пауза озвучки' : 'Озвучить',
      icon: tts.running && !tts.paused ? '⏸' : '🔊',
      active: tts.running && !tts.paused,
      onClick: onTtsToggle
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
              onProgress={(p, top) => { setPercent(p); scrollTopRef.current = top; }}
            />
          )}
          {props.mode === 'paginated' && (
            <PaginatedView
              html={html}
              initialLeft={initialPos?.scrollLeft}
              onProgress={(p, left) => { setPercent(p); scrollLeftRef.current = left; }}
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
        {tts.running && tts.currentSentence && (
          <span style={{ marginLeft: 10, opacity: .7 }}>
            🔊 {tts.currentSentence.slice(0, 40)}…
          </span>
        )}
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
