import { render } from 'preact';
import './app.css';
import { App } from './app/App';
import { registerSW } from './sw/registerSW';
import { readTheme, applyTheme } from './app/theme';

applyTheme(readTheme());

// применяем настройки чтения при старте
{
  const fs = localStorage.getItem('readFontSize') || '18';
  const lh = localStorage.getItem('readLineHeight') || '1.5';
  const px = localStorage.getItem('readPadX') || '22';
  const pt = localStorage.getItem('readPadTop') || '20';
  const ind = localStorage.getItem('readIndent') || '1.2';
  const r = document.documentElement.style;
  r.setProperty('--read-font-size', `${fs}px`);
  r.setProperty('--read-line-height', lh);
  r.setProperty('--read-pad-x', `${px}px`);
  r.setProperty('--read-pad-top', `${pt}px`);
  r.setProperty('--read-indent', `${ind}em`);
}

render(<App />, document.getElementById('app')!);
registerSW();
