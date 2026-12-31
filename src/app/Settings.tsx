import { useEffect, useState } from 'preact/hooks';
import { checkForUpdates, applyUpdate, isUpdateReady } from '../sw/registerSW';
import { readTheme, applyTheme, type Theme } from './theme';

function RangeRow(props: {
  label: string; min: number; max: number; step: number;
  storageKey: string; unit?: string; defaultValue: number;
  cssVar?: string;
}) {
  const [val, setVal] = useState<number>(() => Number(localStorage.getItem(props.storageKey) || props.defaultValue));

  useEffect(() => {
    if (props.cssVar) {
      document.documentElement.style.setProperty(props.cssVar, `${val}${props.unit || ''}`);
    }
  }, [val, props.cssVar, props.unit]);

  return (
    <div class="sheet__row">
      <span>{props.label}</span>
      <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
        <input
          type="range" min={props.min} max={props.max} step={props.step} value={val}
          onInput={(e) => {
            const v = Number((e.target as HTMLInputElement).value);
            setVal(v);
            localStorage.setItem(props.storageKey, String(v));
          }}
        />
        <span style={{ minWidth: 64, textAlign: 'right', color: 'var(--muted)', fontSize: 13 }}>
          {val}{props.unit || ''}
        </span>
      </div>
    </div>
  );
}

export function Settings() {
  const [theme, setTheme] = useState<Theme>(readTheme());
  const [upd, setUpd] = useState<'idle' | 'checking' | 'none' | 'ready' | 'error'>('idle');

  useEffect(() => { applyTheme(theme); localStorage.setItem('theme', theme); }, [theme]);

  useEffect(() => {
    const mq = matchMedia('(prefers-color-scheme: dark)');
    const onChange = () => { if (theme === 'auto') applyTheme('auto'); };
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, [theme]);

  // применяем сохранённые настройки чтения при монтировании
  useEffect(() => {
    const fs = localStorage.getItem('readFontSize') || '18';
    const lh = localStorage.getItem('readLineHeight') || '1.5';
    const px = localStorage.getItem('readPadX') || '22';
    const pt = localStorage.getItem('readPadTop') || '20';
    const ind = localStorage.getItem('readIndent') || '1.2';
    document.documentElement.style.setProperty('--read-font-size', `${fs}px`);
    document.documentElement.style.setProperty('--read-line-height', lh);
    document.documentElement.style.setProperty('--read-pad-x', `${px}px`);
    document.documentElement.style.setProperty('--read-pad-top', `${pt}px`);
    document.documentElement.style.setProperty('--read-indent', `${ind}em`);
  }, []);

  async function onCheck() {
    setUpd('checking');
    const res = await checkForUpdates();
    if (res === 'updated') setUpd('ready');
    else if (res === 'none') setUpd('none');
    else setUpd('error');
  }

  return (
    <div class="content" style={{ alignItems: 'stretch', justifyContent: 'flex-start', textAlign: 'left' }}>
      <div style={{ width: '100%', maxWidth: 560 }}>
        <div class="sheet__title">Тема</div>
        <div class="sheet__row">
          <span>Оформление</span>
          <select
            value={theme}
            onChange={(e) => setTheme((e.target as HTMLSelectElement).value as Theme)}
            style={{ background: 'var(--panel)', color: 'var(--fg)', border: '1px solid var(--border)', borderRadius: 8, padding: '6px 8px' }}
          >
            <option value="auto">Авто</option>
            <option value="light">Светлая</option>
            <option value="dark">Тёмная</option>
            <option value="sepia">Сепия</option>
          </select>
        </div>

        <div class="sheet__title" style={{ marginTop: 24 }}>Шрифт и текст</div>
        <RangeRow label="Размер шрифта" min={14} max={30} step={1} storageKey="readFontSize" unit="px" defaultValue={18} cssVar="--read-font-size" />
        <RangeRow label="Межстрочный" min={1.2} max={2.2} step={0.05} storageKey="readLineHeight" unit="" defaultValue={1.5} cssVar="--read-line-height" />
        <RangeRow label="Отступы по бокам" min={8} max={48} step={1} storageKey="readPadX" unit="px" defaultValue={22} cssVar="--read-pad-x" />
        <RangeRow label="Отступ сверху" min={8} max={48} step={1} storageKey="readPadTop" unit="px" defaultValue={20} cssVar="--read-pad-top" />
        <RangeRow label="Абзацный отступ" min={0} max={3} step={0.1} storageKey="readIndent" unit="em" defaultValue={1.2} cssVar="--read-indent" />

        <div class="sheet__title" style={{ marginTop: 24 }}>Автопрокрутка</div>
        <RangeRow label="Скорость" min={10} max={300} step={5} storageKey="autoscrollSpeed" unit=" px/с" defaultValue={60} />

        <div class="sheet__title" style={{ marginTop: 24 }}>Быстрое чтение (RSVP)</div>
        <div class="sheet__row">
          <span>Режим</span>
          <select
            value={localStorage.getItem('rsvpMode') || 'word'}
            onChange={(e) => localStorage.setItem('rsvpMode', (e.target as HTMLSelectElement).value)}
            style={{ background: 'var(--panel)', color: 'var(--fg)', border: '1px solid var(--border)', borderRadius: 8, padding: '6px 8px' }}
          >
            <option value="word">Одно слово</option>
            <option value="line">Фраза (2–4 слова)</option>
          </select>
        </div>
        <RangeRow label="Скорость" min={100} max={1000} step={25} storageKey="rsvpWpm" unit=" сл/мин" defaultValue={300} />

        <div class="sheet__title" style={{ marginTop: 24 }}>Обновления</div>
        <div class="sheet__row">
          <span>Версия приложения</span>
          <span style={{ color: 'var(--muted)' }}>{__APP_VERSION__}</span>
        </div>
        <div class="sheet__row" style={{ gap: 10 }}>
          <button class="btn" onClick={onCheck} disabled={upd === 'checking'}>
            {upd === 'checking' ? 'Проверяем…' : 'Проверить обновления'}
          </button>
          {upd === 'none' && <span style={{ color: 'var(--muted)', fontSize: 13 }}>Обновлений нет</span>}
          {upd === 'error' && <span style={{ color: 'var(--muted)', fontSize: 13 }}>Не удалось проверить</span>}
          {upd === 'ready' && <button class="btn btn--ghost" onClick={() => applyUpdate()}>Применить</button>}
        </div>
        {isUpdateReady() && upd === 'idle' && (
          <p style={{ color: 'var(--muted)', fontSize: 13 }}>
            Доступно обновление. Нажмите «Проверить обновления» и затем «Применить».
          </p>
        )}
      </div>
    </div>
  );
}
