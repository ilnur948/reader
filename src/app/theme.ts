export type Theme = 'auto' | 'light' | 'dark' | 'sepia';

export function readTheme(): Theme {
  const v = localStorage.getItem('theme');
  return v === 'light' || v === 'dark' || v === 'sepia' || v === 'auto' ? v : 'auto';
}

export function applyTheme(t: Theme): void {
  const root = document.documentElement;
  if (t === 'auto') {
    root.dataset.theme = matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
  } else {
    root.dataset.theme = t;
  }
}
