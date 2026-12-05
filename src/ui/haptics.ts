/**
 * A short tap of the phone's motor, so a dose recorded in the dark is felt, not only seen.
 * Android browsers have `navigator.vibrate`. iPhone Safari (18 and later) has no vibrate API,
 * but it plays the system haptic when a switch-style checkbox is toggled through its label,
 * so we toggle a hidden one. It only works inside a tap, which is the only place we call it.
 */
export function haptic(ms = 10): void {
  if (typeof navigator === 'undefined') return;
  if (typeof navigator.vibrate === 'function') {
    navigator.vibrate(ms);
    return;
  }
  const ios = /iP(hone|ad|od)/.test(navigator.userAgent) || (navigator.maxTouchPoints > 1 && /Mac/.test(navigator.userAgent));
  if (!ios) return;
  try {
    const label = document.createElement('label');
    label.ariaHidden = 'true';
    label.style.display = 'none';
    const input = document.createElement('input');
    input.type = 'checkbox';
    input.setAttribute('switch', '');
    input.tabIndex = -1;
    label.appendChild(input);
    document.body.appendChild(label);
    label.click();
    label.remove();
  } catch {
    /* no haptic, nothing else changes */
  }
}
