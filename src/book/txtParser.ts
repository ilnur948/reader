import type { BookDoc, Section } from './model';
import { buildTextIndex } from './textIndex';

function decode(buf: ArrayBuffer): string {
  const bytes = new Uint8Array(buf);
  // BOM
  if (bytes[0] === 0xEF && bytes[1] === 0xBB && bytes[2] === 0xBF) return new TextDecoder('utf-8').decode(buf);
  // эвристика: пробуем utf-8, если есть replacement-символы — win-1251
  const utf8 = new TextDecoder('utf-8', { fatal: false }).decode(buf);
  const bad = (utf8.match(/\uFFFD/g) || []).length;
  if (bad > 0) {
    try { return new TextDecoder('windows-1251').decode(buf); } catch { /* ignore */ }
  }
  return utf8;
}

function escapeHtml(s: string): string {
  return s.replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c] as string));
}

export async function parseTxt(file: File): Promise<BookDoc> {
  const buf = await file.arrayBuffer();
  const text = decode(buf).replace(/\r\n?/g, '\n');
  const lines = text.split('\n');

  // эвристика оглавления: строки вида "Глава N", "Часть N", "Пролог", "Эпилог"
  const chapterRe = /^\s*(глава|часть|пролог|эпилог|chapter|part)\b.*$/i;
  const sections: Section[] = [];
  let htmlParts: string[] = [];
  let curLines: string[] = [];
  let curTitle = 'Начало';
  let curId = 's0';
  let sectionIndex = 0;

  const flush = () => {
    const inner = curLines.map((l) => l.trim() === '' ? '<p>&nbsp;</p>' : `<p>${escapeHtml(l)}</p>`).join('');
    htmlParts.push(`<section id="${curId}" data-title="${escapeHtml(curTitle)}">${inner}</section>`);
    sections.push({ id: curId, title: curTitle, loc: curId });
  };

  const firstChapter = lines.findIndex((l) => chapterRe.test(l));
  // до первой главы — как «Начало»
  let i = 0;
  if (firstChapter > 0) {
    curLines = lines.slice(0, firstChapter);
    flush();
    curLines = [];
    sectionIndex = 1;
    i = firstChapter;
  }

  for (; i < lines.length; i++) {
    const line = lines[i];
    if (chapterRe.test(line)) {
      if (curLines.length) { flush(); sectionIndex++; }
      curTitle = line.trim();
      curId = `s${sectionIndex}`;
      curLines = [];
    } else {
      curLines.push(line);
    }
  }
  if (curLines.length || sections.length === 0) flush();

  const html = htmlParts.join('\n');
  const doc = new DOMParser().parseFromString(`<div>${html}</div>`, 'text/html');
  const textIndex = Array.from(doc.body.firstElementChild!.children).flatMap((el, idx) =>
    buildTextIndex(el, idx)
  );

  return {
    meta: { title: file.name.replace(/\.[^.]+$/, ''), author: '' },
    toc: sections.map((s) => ({ id: s.id, title: s.title ?? '', level: 0, loc: s.loc })),
    sections,
    textIndex,
    html,
    source: file,
    format: 'txt'
  };
}
