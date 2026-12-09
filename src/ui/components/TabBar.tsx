import { useLayoutEffect, useState } from 'react';
import { Icon, type IconName } from './Icon';
import { navigate } from '../router';

export type Tab = 'today' | 'medicines' | 'history' | 'team';

const TABS: Array<{ tab: Tab; label: string; path: string; icon: IconName }> = [
  { tab: 'today', label: 'Today', path: '/home', icon: 'today' },
  { tab: 'medicines', label: 'Medicines', path: '/medicines', icon: 'medicines' },
  { tab: 'history', label: 'History', path: '/report', icon: 'history' },
  { tab: 'team', label: 'Team', path: '/team', icon: 'team' },
];

/** Where the highlight was on the last screen, so it can glide from there to the new tab. */
let lastIndex: number | null = null;

/**
 * The four places a caregiver goes: what happened today, what medicines there are (and are they
 * in date, in place), the full record, and who is on the care team. Actions (Log dose, Add a medicine) stay on the screens,
 * never in the bar (Apple HIG: a tab bar navigates, it doesn't act).
 */
export function TabBar({ active }: { active: Tab }) {
  const index = TABS.findIndex((t) => t.tab === active);
  // The highlight starts where it was and moves under the finger's choice: cause, then effect.
  const [at, setAt] = useState(lastIndex ?? index);
  // Only a tab change moves anything; opening the app leaves the bar still.
  const [moved, setMoved] = useState(false);
  if (!moved && lastIndex != null && lastIndex !== index) setMoved(true);
  useLayoutEffect(() => {
    lastIndex = index;
    if (at === index) return;
    const f = requestAnimationFrame(() => setAt(index));
    return () => cancelAnimationFrame(f);
  }, [index, at]);
  return (
    <nav className="tabbar" aria-label="Main" data-moved={moved || undefined}>
      <div className="tabbar-in">
      <span className="tab-ind" style={{ ['--at' as string]: at }} aria-hidden />
      {TABS.map((t) => (
        <a
          key={t.tab}
          href={t.path}
          className="tab"
          aria-current={t.tab === active ? 'page' : undefined}
          data-testid={`tab-${t.tab}`}
          onClick={(e) => {
            e.preventDefault();
            if (t.tab === active) window.scrollTo({ top: 0, behavior: 'smooth' });
            else navigate(t.path, { replace: false });
          }}
        >
          <Icon name={t.icon} strokeWidth={t.tab === active ? 2.4 : 1.8} draw={moved && t.tab === active} />
          <span className="tab-label">{t.label}</span>
        </a>
      ))}
      </div>
    </nav>
  );
}
