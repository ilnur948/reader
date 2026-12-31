import { useEffect, useState } from 'preact/hooks';
import { checkForUpdates, applyUpdate, isUpdateReady } from '../sw/registerSW';
import { readTheme, applyTheme, type Theme } from './theme';

function RangeRow(props: {
  label: string; min: number; max: number; step: number;
  storageKey: string; unit?: string; defaultValue: number;
}) {
  const [val, setVal] = useState<number>(() => Number(localStorage.getItem(props.storageKey) || props.defaultValue));
  return (
    <div class="sheet__row">
      <span>{props.label}</span>
      <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
        <input
          type="range" min={props.min} max={props.max} step={props.step} value={val}
          onInput={(e) => {
            const v = Number((e.target as HTMLInputElement).value);
            setVal(v); localStorage.setItem(props.storageKey, String(v));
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
  const [voices, setVoices] = useState<SpeechSynthesisVoice[]>([]);

  useEffect(() => { applyTheme(theme); localStorage.setItem('theme', theme); }, [theme]);

  useEffect(() => {
    const mq = matchMedia('(prefers-color-scheme: dark)');
    const onChange = () => { if (theme === 'auto') applyTheme('auto'); };
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, [theme]);

  useEffect(() => {
    const synth = window.speechSynthesis;
    if (!synth) return;
    const load = () => setVoices(synth.getVoices());
    load();
    synth.addEventListener?.('voiceschanged', load);
    return () => synth.removeEventListener?.('voiceschanged', load);
  }, []);

  async function onCheck() {
    setUpd('checking');
    const res = await checkForUpdates();
    if (res === 'updated') setUpd('ready');
    else if (res === 'none') setUpd('none');
    else setUpd('error');
  }

  async function resetCache() {
    try {
      const regs = await navigator.serviceWorker?.getRegistrations?.();
      regs?.forEach((r) => r.unregister());
      if ('caches' in window) {
        const keys = await caches.keys();
        await Promise.all(keys.map((k) => caches.delete(k)));
      }
    } catch { /* ignore */ }
    location.reload();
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

        <div class="sheet__title" style={{ marginTop: 24 }}>Автопрокрутка (режим прокрутки)</div>
        <RangeRow label="Скорость" min={10} max={300} step={5} storageKey="autoscrollSpeed" unit=" px/с" defaultValue={60} />

        <div class="sheet__title" style={{ marginTop: 24 }}>Озвучивание (TTS)</div>
        <div class="sheet__row">
          <span>Голос</span>
          <select
            value={localStorage.getItem('ttsVoice') || ''}
            onChange={(e) => localStorage.setItem('ttsVoice', (e.target as HTMLSelectElement).value)}
            style={{ background: 'var(--panel)', color: 'var(--fg)', border: '1px solid var(--border)', borderRadius: 8, padding: '6px 8px', maxWidth: 200 }}
          >
            <option value="">По умолчанию</option>
            {voices.map((v) => (
              <option key={v.name} value={v.name}>{v.name} ({v.lang})</option>
            ))}
          </select>
        </div>
        <RangeRow label="Скорость" min={0.5} max={2} step={0.1} storageKey="ttsRate" unit="×" defaultValue={1} />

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

        <div class="sheet__title" style={{ marginTop: 24 }}>Служебное</div>
        <div class="sheet__row">
          <span>Сброс кэша и перезагрузка</span>
          <button class="btn btn--ghost" onClick={resetCache}>Сбросить</button>
        </div>
      </div>
    </div>
  );
}
