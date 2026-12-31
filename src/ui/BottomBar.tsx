import { h } from 'preact';

export type Tab = 'library' | 'settings' | 'about';

export function BottomBar(props: {
  active: Tab;
  onTab: (t: Tab) => void;
}) {
  const items: { id: Tab; label: string; icon: string }[] = [
    { id: 'library', label: 'Библиотека', icon: '📚' },
    { id: 'settings', label: 'Настройки', icon: '⚙️' },
    { id: 'about', label: 'О программе', icon: 'ℹ️' }
  ];
  return (
    <nav class="bottombar" aria-label="Основное меню">
      {items.map((it) => (
        <button
          key={it.id}
          aria-pressed={props.active === it.id}
          onClick={() => props.onTab(it.id)}
        >
          <span aria-hidden="true">{it.icon}</span>
          <span>{it.label}</span>
        </button>
      ))}
    </nav>
  );
}