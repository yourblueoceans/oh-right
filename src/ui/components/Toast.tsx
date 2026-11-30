import { useEffect, useRef } from 'react';

export interface ToastState {
  key: number;
  text: string;
  /** Shown for 10 seconds (spec screen 6). */
  onUndo?: () => void;
}

export function Toast({ toast, onClose }: { toast: ToastState; onClose: () => void }) {
  // One fixed 10-second window per toast: re-renders (e.g. a record arriving from the other
  // phone) must not restart it, or Undo would outlast the countdown line.
  const close = useRef(onClose);
  close.current = onClose;
  useEffect(() => {
    const t = setTimeout(() => close.current(), 10_000);
    return () => clearTimeout(t);
  }, [toast.key]);

  return (
    <div className="toast" role="status" data-testid="toast">
      <span>{toast.text}</span>
      {toast.onUndo && <span className="toast-timer" key={toast.key} aria-hidden />}
      {toast.onUndo && (
        <button
          className="toast-undo"
          onClick={() => {
            toast.onUndo?.();
            onClose();
          }}
        >
          Undo
        </button>
      )}
    </div>
  );
}
