import { useEffect, useRef } from 'react';
import { useExit } from '../hooks';
import { Icon } from './Icon';

export interface ToastState {
  key: number;
  text: string;
  /** Shown for 10 seconds (spec screen 6). */
  onUndo?: () => void;
}

export function Toast({ toast, onClose }: { toast: ToastState; onClose: () => void }) {
  // One fixed 10-second window per toast: re-renders (e.g. a record arriving from the other
  // phone) must not restart it, or Undo would outlast the countdown line.
  const [leaving, leave] = useExit(onClose, 240);
  const leaveRef = useRef(leave);
  leaveRef.current = leave;
  useEffect(() => {
    const t = setTimeout(() => leaveRef.current(), 10_000 - 240);
    return () => clearTimeout(t);
  }, [toast.key]);

  return (
    <div className="toast" data-state={leaving ? 'closing' : 'open'} role="status" data-testid="toast">
      <span>{toast.text}</span>
      {toast.onUndo && <span className="toast-timer" key={toast.key} aria-hidden />}
      {toast.onUndo && (
        <button
          className="toast-undo"
          onClick={() => {
            if (leaving) return;
            toast.onUndo?.();
            leave();
          }}
        >
          <Icon name="undo" />
          Undo
        </button>
      )}
    </div>
  );
}
