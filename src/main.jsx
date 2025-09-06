import './core/mocks/register-mock.js'; 
import React from 'react';
import { createRoot } from 'react-dom/client';
import App from './App.jsx';
import './styles.css';

if ('serviceWorker' in navigator) {
  window.addEventListener('load', async () => {
    try { await navigator.serviceWorker.register('/sw.js'); } catch(e){ console.warn('SW reg failed', e); }
  });
}

createRoot(document.getElementById('root')).render(<App />);
