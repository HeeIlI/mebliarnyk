import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from '@/app';
import { recognizePlan } from '@/recognition';

if (import.meta.env.VITE_E2E === '1') Object.assign(window, { recognizeForTest: recognizePlan });

const root = document.getElementById('root');
if (!root) throw new Error('Root element #root not found');

createRoot(root).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
