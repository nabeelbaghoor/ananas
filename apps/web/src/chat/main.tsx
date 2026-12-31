import '@fontsource-variable/bricolage-grotesque';
import '../styles.css';
import './chat.css';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { ChatApp } from './ChatApp.tsx';

createRoot(document.getElementById('root') as HTMLElement).render(
  <StrictMode>
    <ChatApp />
  </StrictMode>,
);
