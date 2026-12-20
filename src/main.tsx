import { Capacitor } from '@capacitor/core';
import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App';
import { applyTheme, readTheme } from './ui/theme';
import { installClickSounds } from './ui/sound';
import './index.css';

// Apply the saved theme before the first paint.
applyTheme(readTheme());
installClickSounds();

// The service worker is built by vite-plugin-pwa only for production builds.
// The Android/iOS app (Capacitor) already ships its files in the APK, so it skips the worker.
if (import.meta.env.PROD && 'serviceWorker' in navigator && !Capacitor.isNativePlatform()) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js').catch(() => undefined);
  });
}

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
);
