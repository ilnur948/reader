import type { WordRef } from './model';

export function buildTextIndex(root: Element, sectionIndex: number): WordRef[] {
  const out: WordRef[] = [];
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  const path: number[] = [];

  function nodePath(node: Node, rootEl: Element): number[] {
    const p: number[] = [];
    let cur: Node | null = node;
    while (cur && cur !== rootEl) {
      const parent = cur.parentNode;
      if (!parent) break;
      p.unshift(Array.prototype.indexOf.call(parent.childNodes, cur));
      cur = parent;
    }
    return p;
  }

  let n: Node | null;
  while ((n = walker.nextNode())) {
    const text = (n as Text).data;
    if (!text || !/\S/.test(text)) continue;
    const p = nodePath(n, root);
    const re = /\S+/g;
    let m: RegExpExecArray | null;
    while ((m = re.exec(text))) {
      out.push({
        text: m[0],
        section: sectionIndex,
        nodePath: p,
        offset: m.index
      });
    }
  }
  void path;
  return out;
}

/** Найти WordRef по позиции курсора/якоря (упрощённо: ближайший текстовый узел + смещение) */
export function findWordRefAt(root: Element, sectionIndex: number, targetNode: Node, targetOffset: number): WordRef | null {
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  let n: Node | null;
  let last: WordRef | null = null;
  const idx = buildTextIndex(root, sectionIndex); // для простоты; позже кэшируем
  while ((n = walker.nextNode())) {
    if (n === targetNode) {
      for (const w of idx) {
        if (w.offset <= targetOffset && w.offset + w.text.length >= targetOffset) return w;
        if (w.offset <= targetOffset) last = w;
      }
      return last;
    }
  }
  return null;
}

/** Вернуть DOM-узел по nodePath внутри root */
export function resolveNode(root: Element, path: number[]): Node | null {
  let cur: Node = root;
  for (const i of path) {
    const child = cur.childNodes[i];
    if (!child) return null;
    cur = child;
  }
  return cur;
}