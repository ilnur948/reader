export interface TocItem {
  id: string;
  title: string;
  level: number;
  loc: string;        // для EPUB — href/CFI; для FB2 — id секции; для TXT — смещение
}

export interface Section {
  id: string;
  title?: string;
  loc: string;        // якорь/смещение, по которому можно прокрутить
}

export interface WordRef {
  text: string;
  section: number;    // индекс в sections
  nodePath: number[]; // путь к текстовому узлу внутри section DOM
  offset: number;     // смещение в текстовом узле
}

export interface BookMeta {
  title: string;
  author: string;
  cover?: Blob;
}

export interface BookDoc {
  meta: BookMeta;
  toc: TocItem[];
  sections: Section[];
  textIndex: WordRef[];
  /** HTML-контент секций (для FB2/TXT). Для EPUB — рендер через foliate-js. */
  html?: string;
  /** Оригинальный blob (нужен для EPUB и повторного открытия) */
  source: Blob;
  format: 'txt' | 'fb2' | 'epub';
}