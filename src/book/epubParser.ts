import type { BookDoc } from './model';

export async function parseEpub(_file: Blob): Promise<BookDoc> {
  throw new Error('EPUB пока отключён. Импортируйте FB2 или TXT.');
}