import type { BookDoc } from './model';
import { parseTxt } from './txtParser';
import { parseFb2 } from './fb2Parser';
import { parseEpub } from './epubParser';

export async function openBook(file: File): Promise<BookDoc> {
  const name = file.name.toLowerCase();
  if (name.endsWith('.txt')) return parseTxt(file);
  if (name.endsWith('.fb2')) return parseFb2(file);
  if (name.endsWith('.epub')) return parseEpub(file);
  throw new Error('Поддерживаются только FB2, EPUB и TXT');
}