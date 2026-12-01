import { useCallback, useEffect, useRef, useState } from 'react';
import { clock } from '../data/clock';

/** Re-render periodically so "N min ago" stays fresh. */
export function useNow(intervalMs = 15_000): number {
  const [now, setNow] = useState(() => clock.now());
  useEffect(() => {
    const t = setInterval(() => setNow(clock.now()), intervalMs);
    const vis = () => setNow(clock.now());
    document.addEventListener('visibilitychange', vis);
    return () => {
      clearInterval(t);
      document.removeEventListener('visibilitychange', vis);
    };
  }, [intervalMs]);
  return now;
}

export type ConnState = 'online' | 'offline' | 'reconnecting';

export function useConnection(fromCache: boolean): ConnState {
  const [online, setOnline] = useState(() => navigator.onLine);
  useEffect(() => {
    const on = () => setOnline(true);
    const off = () => setOnline(false);
    window.addEventListener('online', on);
    window.addEventListener('offline', off);
    return () => {
      window.removeEventListener('online', on);
      window.removeEventListener('offline', off);
    };
  }, []);
  if (!online) return 'offline';
  return fromCache ? 'reconnecting' : 'online';
}

/**
 * Let a sheet or toast play its exit before it is removed: `close()` marks it closing, then
 * calls `onDone` after `ms` (at once when the phone asks for reduced motion).
 */
export function useExit(onDone: () => void, ms = 280): [boolean, () => void] {
  const [closing, setClosing] = useState(false);
  const done = useRef(onDone);
  done.current = onDone;
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  // A toast replaced mid-exit unmounts here; its pending onDone must not dismiss the new one.
  useEffect(() => () => clearTimeout(timer.current), []);
  const close = useCallback(() => {
    const reduce = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reduce) return done.current();
    setClosing(true);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => done.current(), ms);
  }, [ms]);
  return [closing, close];
}

/**
 * Bottom-sheet keyboard and focus behaviour: focus moves into the sheet when it opens, Tab stays
 * inside it, Escape closes it, and focus goes back to the button that opened it.
 */
export function useDialog<T extends HTMLElement>(onEscape: () => void) {
  const ref = useRef<T>(null);
  const escape = useRef(onEscape);
  escape.current = onEscape;
  useEffect(() => {
    const opener = document.activeElement as HTMLElement | null;
    const box = ref.current;
    if (box && !box.contains(document.activeElement)) box.focus({ preventScroll: true });
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        escape.current();
        return;
      }
      if (e.key !== 'Tab' || !ref.current) return;
      const items = Array.from(
        ref.current.querySelectorAll<HTMLElement>('button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea, a[href], [tabindex]:not([tabindex="-1"])'),
      );
      if (!items.length) return;
      const first = items[0];
      const last = items[items.length - 1];
      const active = document.activeElement;
      if (e.shiftKey && (active === first || active === ref.current)) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && active === last) {
        e.preventDefault();
        first.focus();
      }
    };
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('keydown', onKey);
      if (opener && opener.isConnected) opener.focus({ preventScroll: true });
    };
  }, []);
  return ref;
}
