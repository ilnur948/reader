import { h } from 'preact';
import type { TocItem } from '../book/model';

export function TocSheet(props: {
  items: TocItem[];
  onPick: (item: TocItem) => void;
  onClose: () => void;
}) {
  return (
    <div class="toc-sheet" onClick={(e) => { if (e.target === e.currentTarget) props.onClose(); }}>
      <div class="toc-sheet__panel">
        <div class="sheet__title" style={{ padding: '4px 16px 8px' }}>Оглавление</div>
        {props.items.length === 0 && <div class="toc-item" style={{ color: 'var(--muted)' }}>Оглавление не найдено</div>}
        {props.items.map((it) => (
          <div
            key={it.id}
            class={`toc-item toc-item__level${Math.min(it.level, 2)}`}
            onClick={() => { props.onPick(it); props.onClose(); }}
          >
            {it.title}
          </div>
        ))}
      </div>
    </div>
  );
}