import { h } from 'preact';
import type { RsvpWord } from './words';
import './rsvp.css';

export function RsvpOverlay(props: {
  current: RsvpWord | null;
  running: boolean;
  paused: boolean;
  index: number;
  total: number;
  onToggle: () => void;
  onStop: () => void;
}) {
  const w = props.current;
  if (!w) return null;
  const before = w.text.slice(0, w.orp);
  const orpChar = w.text.charAt(w.orp);
  const after = w.text.slice(w.orp + 1);

  return (
    <div class="rsvp" role="dialog" aria-label="Быстрое чтение">
      <div class="rsvp__context rsvp__context--prev">{w.prev || ''}</div>
      <div class="rsvp__stage">
        <span class="rsvp__before">{before}</span>
        <span class="rsvp__orp">{orpChar}</span>
        <span class="rsvp__after">{after}</span>
      </div>
      <div class="rsvp__context rsvp__context--next">{w.next || ''}</div>
      <div class="rsvp__progress">
        {props.index + 1} / {props.total}
      </div>
      <div class="rsvp__controls">
        <button class="btn" onClick={props.onToggle}>
          {props.running && !props.paused ? 'Пауза' : 'Продолжить'}
        </button>
        <button class="btn btn--ghost" onClick={props.onStop}>Выйти к чтению</button>
      </div>
    </div>
  );
}