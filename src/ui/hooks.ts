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
