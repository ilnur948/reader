import { h } from 'preact';
import { useEffect, useState } from 'preact/hooks';
import { BottomBar, Tab } from '../ui/BottomBar';
import { Settings } from './Settings';
import { Reader } from '../reader/Reader';
import { subscribeUpdate, isUpdateReady, applyUpdate } from '../sw/registerSW';
import { importFile, listBooks, removeBook } from '../storage/library';
import { openBook } from '../book/openBook';
import type { StoredBook } from '../storage/db';
import type { BookDoc } from '../book/model';

export function App() {
  const [tab, setTab] = useState<Tab>('library');
  const [banner, setBanner] = useState(isUpdateReady());
  const [books, setBooks] = useState<StoredBook[]>([]);
  const [active, setActive] = useState<{ book: StoredBook; doc: BookDoc } | null>(null);
  const [loading, setLoading] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [mode, setMode] = useState<'paginated' | 'scrolled'>(
    (localStorage.getItem('mode') as any) || 'scrolled'
  );

  useEffect(() => subscribeUpdate(() => setBanner(true)), []);
  useEffect(() => { listBooks().then(setBooks); }, []);

  async function onFiles(files: FileList | null) {
    if (!files) return;
    setLoading(true); setErr(null);
    try {
      for (const f of Array.from(files)) await importFile(f);
      setBooks(await listBooks());
    } catch (e: any) {
      setErr(e?.message || 'Ошибка импорта');
    } finally { setLoading(false); }
  }

  async function open(book: StoredBook) {
    setLoading(true); setErr(null);
    try {
      const file = new File([book.blob], book.name, { lastModified: book.addedAt });
      const doc = await openBook(file);
      setActive({ book, doc });
    } catch (e: any) {
      setErr(e?.message || 'Ошибка открытия');
    } finally { setLoading(false); }
  }

  if (active) {
    return (
      <Reader
        bookId={active.book.id}
        doc={active.doc}
        mode={mode}
        onExit={() => setActive(null)}
      />
    );
  }

  return (
    <div class="app">
      <header class="topbar">
        <h1>Читалка</h1>
        <span style={{ color: 'var(--muted)', fontSize: 12 }}>v{__APP_VERSION__}</span>
      </header>

      {tab === 'library' && (
        <div class="content" style={{ alignItems: 'stretch', justifyContent: 'flex-start', textAlign: 'left' }}>
          <div style={{ width: '100%', maxWidth: 560 }}>
            <label class="btn" style={{ display: 'inline-block', cursor: 'pointer' }}>
              Добавить книги (FB2 / EPUB / TXT)
              <input
                type="file" multiple accept=".fb2,.epub,.txt"
                style={{ display: 'none' }}
                onChange={(e) => onFiles((e.target as HTMLInputElement).files)}
              />
            </label>
            {loading && <p style={{ color: 'var(--muted)' }}>Загрузка…</p>}
            {err && <p style={{ color: '#e66' }}>{err}</p>}
            <div style={{ marginTop: 16 }}>
              {books.length === 0 && <p style={{ color: 'var(--muted)' }}>Библиотека пуста. Добавьте первую книгу.</p>}
              {books.map((b) => (
                <div key={b.id} style={{
                  display: 'flex', alignItems: 'center', gap: 12,
                  padding: '10px 0', borderBottom: '1px solid var(--border)'
                }}>
                  <div style={{ flex: 1, cursor: 'pointer' }} onClick={() => open(b)}>
                    <div style={{ fontWeight: 600 }}>{b.title}</div>
                    <div style={{ color: 'var(--muted)', fontSize: 13 }}>
                      {b.author || '—'} · {b.format.toUpperCase()}
                    </div>
                  </div>
                  <button class="iconbtn" onClick={() => removeBook(b.id).then(() => listBooks().then(setBooks))} aria-label="Удалить">🗑</button>
                </div>
              ))}
            </div>

            <div style={{ marginTop: 24 }}>
              <div class="sheet__title">Режим чтения</div>
              <div class="sheet__row">
                <span>Навигация</span>
                <select
                  value={mode}
                  onChange={(e) => {
                    const v = (e.target as HTMLSelectElement).value as 'paginated' | 'scrolled';
                    setMode(v); localStorage.setItem('mode', v);
                  }}
                  style={{ background: 'var(--panel)', color: 'var(--fg)', border: '1px solid var(--border)', borderRadius: 8, padding: '6px 8px' }}
                >
                  <option value="scrolled">Прокрутка</option>
                  <option value="paginated">Листание</option>
                </select>
              </div>
            </div>
          </div>
        </div>
      )}
      {tab === 'settings' && <Settings />}
      {tab === 'about' && (
        <div class="content">
          <p>Оффлайн-читалка FB2/EPUB/TXT. Этап 2: парсеры TXT/FB2, библиотека, ридер (листание/прокрутка), оглавление, позиция чтения.</p>
        </div>
      )}

      {banner && (
        <div class="banner" role="status">
          <span class="banner__text">Доступно обновление приложения</span>
          <button class="btn" onClick={() => applyUpdate()}>Обновить</button>
        </div>
      )}

      <BottomBar active={tab} onTab={setTab} />
    </div>
  );
}