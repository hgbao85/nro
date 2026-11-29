import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './app/app';
import './app/app.css';
import './ui/ui.css';
import './features/auth/auth.css';
import './features/character/character.css';

const rootElement = document.getElementById('root');
if (!rootElement) throw new Error('Thiếu phần tử #root trong index.html');

createRoot(rootElement).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
