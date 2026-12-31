import type { WordRef } from '../../book/model';

export interface RsvpWord extends WordRef {
  /** индекс ORP (0..len-1) — точка оптимального распознавания */
  orp: number;
  /** предыдущая фраза (для серого контекста) */
  prev?: string;
  /** следующая фраза (для серого контекста) */
  next?: string;
}

const STOP = new Set(['и', 'в', 'во', 'не', 'на', 'с', 'со', 'что', 'а', 'как', 'к', 'по', 'из', 'у', 'о', 'об']);

/** ORP: для коротких слов — середина, для длинных — ~1/3 (стандартная эвристика) */
export function computeOrp(word: string): number {
  const len = word.length;
  if (len <= 1) return 0;
  if (len <= 5) return Math.floor(len / 2);
  if (len <= 9) return Math.floor(len / 3);
  if (len <= 13) return Math.floor(len / 3);
  return Math.floor(len / 3);
}

/** Превратить массив WordRef в RSVP-ленту с контекстом и фильтром «лишнего» */
export function toRsvpWords(words: WordRef[], mode: 'word' | 'line'): RsvpWord[] {
  // фильтр «лишнего»: убираем чисто служебные токены (одиночные знаки, ссылки-якоря)
  const filtered = words.filter((w) => /[A-Za-zА-Яа-яЁё0-9]/.test(w.text));

  if (mode === 'word') {
    return filtered.map((w, i, arr) => ({
      ...w,
      orp: computeOrp(w.text),
      prev: arr[i - 1]?.text,
      next: arr[i + 1]?.text
    }));
  }

  // mode === 'line': группируем по 3–4 слова, склеиваем в фразу
  const chunks: RsvpWord[] = [];
  let i = 0;
  let groupSize = 3;
  while (i < filtered.length) {
    // если текущее слово — стоп-слово, уменьшаем группу до 2
    const first = filtered[i].text.toLowerCase();
    const size = STOP.has(first) ? Math.min(2, filtered.length - i) : Math.min(groupSize, filtered.length - i);
    const group = filtered.slice(i, i + size);
    const text = group.map((g) => g.text).join(' ');
    chunks.push({
      ...group[0],
      text,
      orp: computeOrp(text),
      prev: chunks[chunks.length - 1]?.text,
      next: filtered[i + size]?.text
    });
    i += size;
  }
  return chunks;
}