import type { ReactElement } from 'react';
import { navigate } from '../router';

export type Tab = 'today' | 'medicines' | 'history' | 'team';

const TABS: Array<{ tab: Tab; label: string; path: string; icon: ReactElement }> = [
  {
    tab: 'today',
    label: 'Today',
    path: '/home',
    icon: (
      <svg viewBox="0 0 24 24" aria-hidden>
        <circle cx="12" cy="12" r="8.5" />
        <path d="M12 7.5V12l3 2" />
      </svg>
    ),
  },
  {
    tab: 'medicines',
    label: 'Medicines',
    path: '/medicines',
    icon: (
      <svg viewBox="0 0 24 24" aria-hidden>
        <rect x="3.5" y="8.5" width="17" height="7" rx="3.5" transform="rotate(-40 12 12)" />
        <path d="M9.4 9.1l5.2 5.8" />
      </svg>
    ),
  },
  {
    tab: 'history',
    label: 'History',
    path: '/report',
    icon: (
      <svg viewBox="0 0 24 24" aria-hidden>
        <path d="M5 5.5h14M5 10.5h14M5 15.5h9M5 20h6" />
      </svg>
    ),
  },
  {
    tab: 'team',
    label: 'Team',
    path: '/team',
    icon: (
      <svg viewBox="0 0 24 24" aria-hidden>
        <circle cx="9" cy="8.5" r="3.2" />
        <path d="M3.5 19c.6-3.2 2.8-5 5.5-5s4.9 1.8 5.5 5" />
        <circle cx="16.5" cy="9.5" r="2.6" />
        <path d="M15.6 14.2c2.4-.3 4.3 1.2 4.9 4.3" />
      </svg>
    ),
  },
];

/**
 * The four places a caregiver goes: what happened today, what medicines there are (and are they
 * in date, in place), the full record, and who is on the care team. Actions (Log dose, Add a medicine) stay on the screens,
 * never in the bar (Apple HIG: a tab bar navigates, it doesn't act).
 */
export function TabBar({ active }: { active: Tab }) {
  return (
    <nav className="tabbar" aria-label="Main">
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
          {t.icon}
          <span className="tab-label">{t.label}</span>
        </a>
      ))}
    </nav>
  );
}
