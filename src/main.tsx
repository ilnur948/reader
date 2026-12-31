import { render } from 'preact';
import './app.css';
import { App } from './app/App';
import { registerSW } from './sw/registerSW';
import { readTheme, applyTheme } from './app/theme';

applyTheme(readTheme());
render(<App />, document.getElementById('app')!);
registerSW();
