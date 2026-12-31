import { h } from 'preact';

export interface FloatAction {
  id: string;
  label: string;
  icon: string;
  active?: boolean;
  onClick: () => void;
}

export function FloatingControls(props: { actions: FloatAction[] }) {
  if (!props.actions.length) return null;
  return (
    <div class="floating">
      {props.actions.map((a) => (
        <button
          key={a.id}
          class={`floating__btn ${a.active ? 'is-active' : ''}`}
          onClick={a.onClick}
          aria-pressed={a.active}
          title={a.label}
        >
          <span aria-hidden="true">{a.icon}</span>
        </button>
      ))}
    </div>
  );
}