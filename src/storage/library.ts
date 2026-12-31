import { dbBooks, dbPos, StoredBook, ReadingPos } from './db';
import { openBook } from '../book/openBook';

export function bookId(file: File): string {
  return `${file.name}::${file.size}::${file.lastModified}`;
}

export async function importFile(file: File): Promise<StoredBook> {
  const id = bookId(file);
  const existing = await dbBooks.get(id);
  if (existing) return existing;
  const doc = await openBook(file);
  const rec: StoredBook = {
    id,
    name: file.name,
    title: doc.meta.title,
    author: doc.meta.author,
    format: doc.format,
    blob: file,
    addedAt: Date.now(),
    cover: doc.meta.cover
  };
  await dbBooks.put(rec);
  return rec;
}

export async function listBooks(): Promise<StoredBook[]> {
  const all = await dbBooks.all();
  return all.sort((a, b) => b.addedAt - a.addedAt);
}

export async function removeBook(id: string): Promise<void> {
  await dbBooks.delete(id);
}

export async function getPosition(bookId: string): Promise<ReadingPos | undefined> {
  return dbPos.get(bookId);
}

export async function savePosition(p: ReadingPos): Promise<void> {
  await dbPos.put(p);
}