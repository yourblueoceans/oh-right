import { useCallback, useEffect, useRef, useState, type RefObject } from 'react';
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

/**
 * Close a bottom sheet the way phones do: tap the dimmed page behind it, or pull the sheet down.
 * The pull starts anywhere on the sheet while it is scrolled to the top (not from a text field),
 * follows the finger, and closes past a third of the sheet or on a quick flick; otherwise it
 * settles back. It moves the sheet with `translate`, so the open/close animations on `transform`
 * keep working, and the close animation carries on from wherever the finger let go.
 */
export function useSheetDismiss(ref: RefObject<HTMLElement | null>, onDismiss: () => void) {
  const dismiss = useRef(onDismiss);
  dismiss.current = onDismiss;
  useEffect(() => {
    const sheet = ref.current;
    const backdrop = sheet?.parentElement;
    if (!sheet || !backdrop) return;

    const onBackdrop = (e: MouseEvent) => {
      if (e.target === backdrop) dismiss.current();
    };

    let tracking = false;
    let dragging = false;
    let startX = 0;
    let startY = 0;
    let lastY = 0;
    let lastT = 0;
    let speed = 0; // px per ms, downward positive
    const reduce = () => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;

    const onStart = (e: TouchEvent) => {
      tracking = false;
      if (e.touches.length !== 1 || sheet.scrollTop > 0) return;
      if ((e.target as Element).closest('input, textarea, select')) return;
      tracking = true;
      dragging = false;
      startX = e.touches[0].clientX;
      startY = lastY = e.touches[0].clientY;
      lastT = e.timeStamp;
      speed = 0;
    };
    const onMove = (e: TouchEvent) => {
      if (!tracking) return;
      const t = e.touches[0];
      const dy = t.clientY - startY;
      if (!dragging) {
        if (Math.abs(dy) < 8 && Math.abs(t.clientX - startX) < 8) return;
        // Upward or sideways: that's a scroll, not a pull.
        if (dy <= 0 || Math.abs(t.clientX - startX) > dy || sheet.scrollTop > 0) {
          tracking = false;
          return;
        }
        dragging = true;
        sheet.style.transition = 'none';
      }
      e.preventDefault();
      const dt = e.timeStamp - lastT;
      if (dt > 0) speed = (t.clientY - lastY) / dt;
      lastY = t.clientY;
      lastT = e.timeStamp;
      sheet.style.translate = `0 ${Math.max(0, dy)}px`;
    };
    const onEnd = (e: TouchEvent) => {
      const was = dragging;
      tracking = dragging = false;
      if (!was) return;
      const dy = lastY - startY;
      // A finger that stopped before letting go isn't a flick, however fast it moved before.
      const flick = speed > 0.5 && dy > 24 && e.timeStamp - lastT < 100;
      if (dy > Math.min(200, sheet.offsetHeight / 3) || flick) {
        dismiss.current();
        return;
      }
      sheet.style.transition = reduce() ? 'none' : 'translate 220ms cubic-bezier(0.05, 0.7, 0.1, 1)';
      sheet.style.translate = '';
    };

    backdrop.addEventListener('click', onBackdrop);
    sheet.addEventListener('touchstart', onStart, { passive: true });
    sheet.addEventListener('touchmove', onMove, { passive: false });
    sheet.addEventListener('touchend', onEnd);
    sheet.addEventListener('touchcancel', onEnd);
    return () => {
      backdrop.removeEventListener('click', onBackdrop);
      sheet.removeEventListener('touchstart', onStart);
      sheet.removeEventListener('touchmove', onMove);
      sheet.removeEventListener('touchend', onEnd);
      sheet.removeEventListener('touchcancel', onEnd);
    };
  }, [ref]);
}
