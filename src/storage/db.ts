const DB_NAME = 'reader';
const DB_VERSION = 1;

export interface StoredBook {
  id: string;          // hash имени+размера
  name: string;
  title: string;
  author: string;
  format: 'txt' | 'fb2' | 'epub';
  blob: Blob;
  addedAt: number;
  cover?: Blob;
}

export interface ReadingPos {
  bookId: string;
  sectionIndex: number;
  scrollTop?: number;
  scrollLeft?: number;
  percent: number;
  word?: { section: number; nodePath: number[]; offset: number; text: string };
  updatedAt: number;
}

let dbp: Promise<IDBDatabase> | null = null;
function db(): Promise<IDBDatabase> {
  if (dbp) return dbp;
  dbp = new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const d = req.result;
      if (!d.objectStoreNames.contains('books')) d.createObjectStore('books', { keyPath: 'id' });
      if (!d.objectStoreNames.contains('positions')) d.createObjectStore('positions', { keyPath: 'bookId' });
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
  return dbp;
}

function tx<T>(store: string, mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  return db().then((d) => new Promise((res, rej) => {
    const t = d.transaction(store, mode);
    const req = fn(t.objectStore(store));
    req.onsuccess = () => res(req.result);
    req.onerror = () => rej(req.error);
  }));
}

export const dbBooks = {
  put: (b: StoredBook) => tx('books', 'readwrite', (s) => s.put(b)),
  get: (id: string) => tx<StoredBook | undefined>('books', 'readonly', (s) => s.get(id)),
  all: () => tx<StoredBook[]>('books', 'readonly', (s) => s.getAll()),
  delete: (id: string) => tx('books', 'readwrite', (s) => s.delete(id))
};

export const dbPos = {
  put: (p: ReadingPos) => tx('positions', 'readwrite', (s) => s.put(p)),
  get: (bookId: string) => tx<ReadingPos | undefined>('positions', 'readonly', (s) => s.get(bookId))
};
