import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { registerSW } from 'virtual:pwa-register';
import { App } from './ui/App';
import { ErrorBoundary } from './ui/components/ErrorBoundary';
import { detectInAppBrowser, externalOpenUrl } from './domain/inapp';
import '@fontsource-variable/atkinson-hyperlegible-next/wght.css';
import './styles.css';

// A new version reaches a phone that keeps the app open for days: look for one whenever the app
// comes back to the front (and hourly while open). it then reloads into it on its own,
// so nobody has to close the app to see a fix. It waits while a sheet is open, so a dose
// being logged is never cut off by the reload.
const updateSW = registerSW({
  immediate: true,
  onNeedRefresh() {
    const go = () => {
      if (document.querySelector('[role="dialog"]')) return void setTimeout(go, 2000);
      void updateSW(true);
    };
    go();
  },
  onRegisteredSW(_url, reg) {
    if (!reg) return;
    const check = () => {
      if (navigator.onLine) reg.update().catch(() => {});
    };
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible') check();
    });
    setInterval(check, 60 * 60_000);
  },
});

// Opened from a chat app's built-in browser? Ask it once to reopen the page in the real browser.
const inApp = detectInAppBrowser(navigator.userAgent);
const target = inApp && externalOpenUrl(inApp, location.href);
try {
  if (target && !sessionStorage.getItem('ohright-external-tried')) {
    sessionStorage.setItem('ohright-external-tried', '1');
    location.href = target;
  }
} catch {
  /* storage blocked: just show the banner */
}

// Press glow: remember where the finger landed on a button, for the light in styles.css.
document.addEventListener(
  'pointerdown',
  (e) => {
    const btn = (e.target as Element | null)?.closest?.('.btn') as HTMLElement | null;
    if (!btn) return;
    const r = btn.getBoundingClientRect();
    btn.style.setProperty('--px', `${e.clientX - r.left}px`);
    btn.style.setProperty('--py', `${e.clientY - r.top}px`);
  },
  { passive: true },
);

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ErrorBoundary>
      <App />
    </ErrorBoundary>
  </StrictMode>,
);
