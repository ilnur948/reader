import { h } from 'preact';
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
import { findWordRefAt } from '../book/textIndex';
import { getPosition, savePosition } from '../storage/library';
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
  const contentRef = useRef<HTMLDivElement>(null);

  const isEpub = props.doc.format === 'epub';

  // позиция из БД
  useEffect(() => {
    let cancelled = false;
    (async () => {
      const pos = await getPosition(props.bookId);
      if (pos && !cancelled) setPercent(pos.percent || 0);
      setReady(true);
    })();
    return () => { cancelled = true; };
  }, [props.bookId]);

  // сохранение позиции
  useEffect(() => {
    if (!ready) return;
    const t = setTimeout(() => {
      savePosition({ bookId: props.bookId, sectionIndex: 0, percent, updatedAt: Date.now() });
    }, 400);
    return () => clearTimeout(t);
  }, [percent, ready, props.bookId]);

  // --- автопрокрутка (только scrolled) ---
  const autoscrollSpeed = Number(localStorage.getItem('autoscrollSpeed') || '60');
  const autoscroll = useAutoscroll(
    () => (contentRef.current?.querySelector('.reader__content') as HTMLElement | null) || null,
    autoscrollSpeed
  );

  // --- TTS ---
  const tts = useTts(props.doc, () => contentRef.current);

  // --- RSVP ---
  const rsvp = useRsvp(props.doc, () => props.doc.textIndex);

  // текущий WordRef — по позиции скролла (упрощённо: первое слово в видимой области)
  function currentWordRef(): WordRef | null {
    const root = contentRef.current;
    if (!root) return null;
    const idx = props.doc.textIndex;
    if (!idx.length) return null;
    // берём слово примерно в середине видимой области (по секции, в которой находимся)
    const els = root.querySelectorAll('section');
    let visibleSection = 0;
    const rootRect = root.getBoundingClientRect();
    els.forEach((el, i) => {
      const r = el.getBoundingClientRect();
      if (r.top <= rootRect.top + rootRect.height / 2) visibleSection = i;
    });
    const inSection = idx.filter((w) => w.section === visibleSection);
    return inSection[0] || idx[0] || null;
  }

  function onTtsToggle() {
    if (!tts.running) {
      tts.startFrom(currentWordRef());
    } else {
      tts.toggle();
    }
  }

  function onRsvpStart() {
    rsvp.startAt(currentWordRef());
  }

  function onRsvpStop() {
    const ref = rsvp.stopAndReturn();
    if (ref) {
      // скроллим к месту остановки
      const root = contentRef.current;
      const el = root?.querySelectorAll('section')[ref.section] as HTMLElement | undefined;
      if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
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
        <button class="iconbtn" onClick={props.onExit} aria-label="Назад">←</button>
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
            <ScrolledView html={html} onProgress={setPercent} />
          )}
          {props.mode === 'paginated' && (
            <PaginatedView html={html} onLocate={() => {}} onProgress={setPercent} />
          )}
        </div>
      )}

      {ready && (
        <FloatingControls actions={actions} />
      )}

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
        <TocSheet items={props.doc.toc} onPick={(it: TocItem) => {
          const root = contentRef.current;
          const el = root?.querySelector(`#${CSS.escape(it.loc)}`) || root?.querySelector(`[id="${it.loc}"]`);
          if (el) (el as Element).scrollIntoView({ behavior: 'smooth', block: 'start' });
        }} onClose={() => setTocOpen(false)} />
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

void findWordRefAt;