import { useEffect, useState } from 'react';
import { flushSync } from 'react-dom';

export type Route =
  | { name: 'root' }
  | { name: 'join'; code: string }
  | { name: 'move'; code: string }
  | { name: 'setup' }
  | { name: 'home' }
  | { name: 'sticker'; id: string }
  | { name: 'settings' }
  | { name: 'report' }
  | { name: 'school' }
  | { name: 'medicines' }
  | { name: 'team' }
  | { name: 'sitter' }
  | { name: 'privacy' }
  | { name: 'health-data' };

export function parseRoute(pathname: string): Route {
  const parts = pathname.split('/').filter(Boolean);
  if (parts[0] === 'join' && parts[1]) return { name: 'join', code: decodeURIComponent(parts[1]) };
  if (parts[0] === 'move' && parts[1]) return { name: 'move', code: decodeURIComponent(parts[1]) };
  if (parts[0] === 't' && parts[1]) return { name: 'sticker', id: decodeURIComponent(parts[1]) };
  if (parts[0] === 'privacy') return { name: 'privacy' };
  if (parts[0] === 'health-data') return { name: 'health-data' };
  if (parts[0] === 'setup') return { name: 'setup' };
  if (parts[0] === 'home') return { name: 'home' };
  if (parts[0] === 'team' && parts[1] === 'sitter') return { name: 'sitter' };
  // Old /settings links land on the Team tab.
  if (parts[0] === 'settings' || parts[0] === 'team') return { name: 'team' };
  if (parts[0] === 'report') return { name: 'report' };
  if (parts[0] === 'school') return { name: 'school' };
  if (parts[0] === 'medicines') return { name: 'medicines' };
  return { name: 'root' };
}

export function navigate(path: string, opts: { replace?: boolean; direction?: 'forward' | 'back' } = {}) {
  const go = () => {
    if (opts.replace) history.replaceState(null, '', path);
    else history.pushState(null, '', path);
    window.dispatchEvent(new PopStateEvent('popstate'));
  };
  // Slide between screens (forward = deeper, back = out), where the browser supports it.
  const doc = document as Document & { startViewTransition?: (cb: () => void) => unknown };
  if (opts.direction && doc.startViewTransition && !prefersReducedMotion()) {
    document.documentElement.dataset.nav = opts.direction;
    doc.startViewTransition(() => flushSync(go));
  } else go();
}

export function prefersReducedMotion(): boolean {
  return typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
}

export function useRoute(): { route: Route; search: string } {
  const [loc, setLoc] = useState(() => ({ path: location.pathname, search: location.search }));
  useEffect(() => {
    const on = () => setLoc({ path: location.pathname, search: location.search });
    window.addEventListener('popstate', on);
    return () => window.removeEventListener('popstate', on);
  }, []);
  return { route: parseRoute(loc.path), search: loc.search };
}
