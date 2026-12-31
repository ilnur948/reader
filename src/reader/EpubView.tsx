import { h } from 'preact';

export function EpubView(_props: { blob: Blob; onProgress: (p: number) => void }) {
  return (
    <div class="reader__body">
      <p style={{ padding: 24, color: 'var(--muted)' }}>
        EPUB-рендер отключён. Импортируйте FB2 или TXT.
      </p>
    </div>
  );
}