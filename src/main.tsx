import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App';
import { CharacterProvider } from './components/characters/CharacterProvider';
import { installPageGuards } from './lib/pageGuards';
// 書体（DESIGN.md §2.4）：数字・見出しは Dela Gothic One、本文は Zen Kaku Gothic New（ふつうと太字）
import '@fontsource/dela-gothic-one/400.css';
import '@fontsource/zen-kaku-gothic-new/400.css';
import '@fontsource/zen-kaku-gothic-new/700.css';
import './styles/tokens.css';
import './styles/base.css';
import './index.css';

// ピンチでページ全体が拡大されないようにする（DESIGN.md §11.3）
installPageGuards(document);

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <CharacterProvider>
      <App />
    </CharacterProvider>
  </StrictMode>,
);
