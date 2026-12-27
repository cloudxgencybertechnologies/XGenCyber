import React from 'react';
import ReactDOM from 'react-dom/client';
import { z } from '@site/shared';
import App from './App.js';
import './index.css';

// Configure Zod for strict CSP: disables JIT compilation to bypass the allowsEval
// capability probe (new Function("")) that triggers browser CSP warnings.
z.config({ jitless: true });

ReactDOM.createRoot(document.getElementById('root') as HTMLElement).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
);
