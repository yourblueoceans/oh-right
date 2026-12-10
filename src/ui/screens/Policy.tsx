import { useEffect, type MouseEvent } from 'react';
import { EFFECTIVE, HEALTH_DATA, PRIVACY, type Policy } from '../../legal/policies';
import { Icon } from '../components/Icon';
import { navigate } from '../router';

/**
 * The privacy pages. Public: they open before sign-in, so anyone can read them from a link,
 * and they work even if the database can't be reached.
 */
export function PolicyPage({ which }: { which: 'privacy' | 'health-data' }) {
  const policy: Policy = which === 'privacy' ? PRIVACY : HEALTH_DATA;
  useEffect(() => {
    const before = document.title;
    document.title = `${policy.title} · Oh Right!`;
    window.scrollTo(0, 0);
    return () => {
      document.title = before;
    };
  }, [policy.title]);

  return (
    <main className="page policy-page" data-testid={`policy-${which}`}>
      <header className="header">
        <button
          className="icon-btn"
          aria-label="Back"
          onClick={() => {
            if (history.length > 1) history.back();
            else navigate('/', { replace: true });
          }}
        >
          <Icon name="back" />
        </button>
        <span className="header-title">Oh Right!</span>
      </header>
      <h1>{policy.title}</h1>
      <p className="muted policy-date">Effective {EFFECTIVE}</p>
      <div className="panel policy-intro">
        {policy.intro.map((t, i) => (
          <p key={i}>{t}</p>
        ))}
        <p className="muted small">Draft for testing. A lawyer hasn’t reviewed it yet.</p>
      </div>
      {policy.blocks.map((b) => (
        <section className="section" key={b.h}>
          <h2>{b.h}</h2>
          <div className="panel policy-body">
            {b.p?.map((t, i) => <p key={i}>{t}</p>)}
            {b.list && (
              <ul>
                {b.list.map((t, i) => (
                  <li key={i}>{t}</li>
                ))}
              </ul>
            )}
            {b.after?.map((t, i) => <p key={i}>{t}</p>)}
          </div>
        </section>
      ))}
      <p className="policy-other">
        {which === 'privacy' ? (
          <a href="/health-data" onClick={go('/health-data')}>
            Consumer health data policy
          </a>
        ) : (
          <a href="/privacy" onClick={go('/privacy')}>
            Privacy policy
          </a>
        )}
      </p>
    </main>
  );
}

function go(path: string) {
  return (e: MouseEvent) => {
    e.preventDefault();
    navigate(path);
  };
}

/** The two links, kept apart as Washington's health data law asks. */
export function PolicyLinks({ className = '' }: { className?: string }) {
  return (
    <p className={`policy-links ${className}`} data-testid="policy-links">
      <a href="/privacy" onClick={go('/privacy')}>
        Privacy policy
      </a>
      <a href="/health-data" onClick={go('/health-data')}>
        Consumer health data policy
      </a>
    </p>
  );
}
