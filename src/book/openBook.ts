import type { BookDoc } from './model';
import { parseTxt } from './txtParser';
import { parseFb2 } from './fb2Parser';
import { parseEpub } from './epubParser';

async function sniff(file: File): Promise<'fb2' | 'epub' | 'txt'> {
  const name = file.name.toLowerCase();
  if (name.endsWith('.epub')) return 'epub';
  if (name.endsWith('.fb2')) return 'fb2';
  if (name.endsWith('.txt')) return 'txt';
  const head = await file.slice(0, 512).text().catch(() => '');
  if (/<FictionBook/i.test(head) || /<\?xml/i.test(head)) return 'fb2';
  if (file.type === 'application/epub+zip') return 'epub';
  return 'txt';
}

export async function openBook(file: File): Promise<BookDoc> {
  const kind = await sniff(file);
  if (kind === 'fb2') return parseFb2(file);
  if (kind === 'epub') return parseEpub(file);
  return parseTxt(file);
}
