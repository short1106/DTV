import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App';
import '@fontsource-variable/bricolage-grotesque/opsz.css';
import '@fontsource-variable/figtree/index.css';
import '@fontsource/montserrat/latin-600.css';
import '@fontsource/montserrat/latin-800.css';
import './index.css';
import { starteKonto } from './konto/konto';
import { starteUpdateSuche } from './lib/update';
import { starte } from './store';

const wurzel = document.getElementById('root');
if (!wurzel) throw new Error('#root fehlt');

createRoot(wurzel).render(
  <StrictMode>
    <App />
  </StrictMode>,
);

void starte().then(starteKonto);

starteUpdateSuche();
