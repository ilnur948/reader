import type { BookDoc, Section } from './model';
import { buildTextIndex } from './textIndex';

function decodeXml(buf: ArrayBuffer): string {
  const bytes = new Uint8Array(buf);
  const enc = (bytes[0] === 0xEF && bytes[1] === 0xBB && bytes[2] === 0xBF) ? 'utf-8' : undefined;
  if (enc) return new TextDecoder('utf-8').decode(buf);
  // ищем в первых байтах encoding="..."
  const head = new TextDecoder('latin1').decode(buf.slice(0, 200));
  const m = head.match(/encoding=["']([^"']+)["']/i);
  const declared = m?.[1]?.toLowerCase();
  if (declared && /^(windows-1251|cp1251|koi8-r|utf-8)$/.test(declared)) {
    return new TextDecoder(declared === 'cp1251' ? 'windows-1251' : declared).decode(buf);
  }
  const utf8 = new TextDecoder('utf-8', { fatal: false }).decode(buf);
  if ((utf8.match(/\uFFFD/g) || []).length > 0) {
    try { return new TextDecoder('windows-1251').decode(buf); } catch { /* ignore */ }
  }
  return utf8;
}

function esc(s: string): string {
  return s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c] as string));
}

function renderInline(node: Element): string {
  let out = '';
  node.childNodes.forEach((ch) => {
    if (ch.nodeType === Node.TEXT_NODE) out += esc((ch as Text).data);
    else if (ch.nodeType === Node.ELEMENT_NODE) {
      const el = ch as Element;
      const tag = el.tagName.toLowerCase();
      if (tag === 'emphasis') out += `<em>${renderInline(el)}</em>`;
      else if (tag === 'strong') out += `<strong>${renderInline(el)}</strong>`;
      else if (tag === 'strikethrough') out += `<s>${renderInline(el)}</s>`;
      else if (tag === 'sub') out += `<sub>${renderInline(el)}</sub>`;
      else if (tag === 'sup') out += `<sup>${renderInline(el)}</sup>`;
      else if (tag === 'code') out += `<code>${renderInline(el)}</code>`;
      else if (tag === 'a') out += `<span class="fb2-link">${renderInline(el)}</span>`;
      else if (tag === 'image') out += renderBinary(el, node.ownerDocument!);
      else out += renderInline(el);
    }
  });
  return out;
}

// картинки <binary id="..."> — отдельный проход
let binaries: Map<string, string> = new Map();
function renderBinary(imageEl: Element, doc: Document): string {
  const href = imageEl.getAttribute('href') || imageEl.getAttribute('l:href') || '';
  const id = href.replace(/^#/, '');
  const bin = doc.querySelector(`binary[id="${id}"]`);
  if (!bin) return '';
  const ct = bin.getAttribute('content-type') || 'image/jpeg';
  const data = (bin.textContent || '').replace(/\s+/g, '');
  return `<img src="data:${ct};base64,${data}" alt="" />`;
}

export async function parseFb2(file: File): Promise<BookDoc> {
  const text = decodeXml(await file.arrayBuffer());
  const doc = new DOMParser().parseFromString(text, 'application/xml');
  const parseError = doc.querySelector('parsererror');
  if (parseError) throw new Error('FB2: ошибка разбора XML');

  const titleInfo = doc.querySelector('description title-info');
  const title = titleInfo?.querySelector('book-title')?.textContent?.trim() || file.name;
  const authorParts = Array.from(titleInfo?.querySelectorAll('author') || []).map((a) => {
    const f = a.querySelector('first-name')?.textContent?.trim() || '';
    const m = a.querySelector('middle-name')?.textContent?.trim() || '';
    const l = a.querySelector('last-name')?.textContent?.trim() || '';
    return [f, m, l].filter(Boolean).join(' ');
  }).filter(Boolean);
  const author = authorParts.join(', ');

  const bodies = Array.from(doc.querySelectorAll('body'));
  const sections: Section[] = [];
  const htmlParts: string[] = [];
  const toc: { id: string; title: string; level: number; loc: string }[] = [];

  let counter = 0;
  function renderSection(sec: Element, level: number, parentId?: string) {
    const id = sec.getAttribute('id') || `s${counter++}`;
    const titleEl = sec.querySelector(':scope > title');
    const titleText = titleEl?.textContent?.trim() || '';
    const paragraphs: string[] = [];
    sec.childNodes.forEach((ch) => {
      if (ch.nodeType === Node.ELEMENT_NODE) {
        const el = ch as Element;
        const tag = el.tagName.toLowerCase();
        if (tag === 'title') return;
        if (tag === 'p') paragraphs.push(`<p>${renderInline(el)}</p>`);
        else if (tag === 'subtitle') paragraphs.push(`<h3>${renderInline(el)}</h3>`);
        else if (tag === 'empty-line') paragraphs.push('<p>&nbsp;</p>');
        else if (tag === 'epigraph') paragraphs.push(`<blockquote>${renderInline(el)}</blockquote>`);
        else if (tag === 'cite') paragraphs.push(`<blockquote>${renderInline(el)}</blockquote>`);
        else if (tag === 'poem') paragraphs.push(`<div class="fb2-poem">${renderInline(el)}</div>`);
        else if (tag === 'section') return; // обработаем рекурсивно ниже
      }
    });
    const heading = titleText ? `<h2>${esc(titleText)}</h2>` : '';
    htmlParts.push(`<section id="${id}" data-title="${esc(titleText)}">${heading}${paragraphs.join('')}</section>`);
    sections.push({ id, title: titleText, loc: id });
    if (titleText) toc.push({ id, title: titleText, level, loc: id });

    // вложенные секции
    Array.from(sec.children).forEach((child) => {
      if (child.tagName.toLowerCase() === 'section') renderSection(child, level + 1, id);
    });
    void parentId;
  }

  bodies.forEach((body) => {
    const bodyName = body.getAttribute('name');
    if (bodyName === 'notes' || bodyName === 'comments') return; // сноски пропускаем в основном потоке (MVP)
    Array.from(body.children).forEach((child) => {
      if (child.tagName.toLowerCase() === 'section') renderSection(child, 0);
    });
  });

  const html = htmlParts.join('\n');
  const parsed = new DOMParser().parseFromString(`<div>${html}</div>`, 'text/html');
  const textIndex = Array.from(parsed.body.firstElementChild!.children).flatMap((el, idx) =>
    buildTextIndex(el, idx)
  );

  return {
    meta: { title, author },
    toc: toc.length ? toc : sections.map((s) => ({ id: s.id, title: s.title ?? '', level: 0, loc: s.loc })),
    sections,
    textIndex,
    html,
    source: file,
    format: 'fb2'
  };
}

void binaries;
