import { useEffect, useState } from 'react';
import { acceptDisclaimerAgain, clearMyGroup } from '../../data/repo';
import { DisclaimerCheck, DisclaimerText } from '../components/Common';
import { navigate } from '../router';
import { Icon } from '../components/Icon';

export function Loading({ text = 'Loading…', stage }: { text?: string; stage?: string }) {
  // If loading hangs (seen in chat apps' built-in browsers), don't leave a blank-looking page.
  const [slow, setSlow] = useState(false);
  useEffect(() => {
    const t = setTimeout(() => setSlow(true), 12000);
    return () => clearTimeout(t);
  }, []);
  return (
    <main className="page center">
      {/* A short load shows a plain page in the app's own color, like the first frame of the app.
          The words only appear if it takes longer than a moment. */}
      <p className={text === 'Loading…' ? 'muted loading-text' : 'muted'} role="status">
        {text}
      </p>
      {slow && (
        <div data-testid="loading-slow">
          <p>This is taking longer than usual. Check your connection, then reload.</p>
          <p className="muted small">If you opened this from a chat app, open the link in Safari or Chrome instead.</p>
          <button className="btn btn-secondary" onClick={() => location.reload()}>
            <Icon name="reconnecting" />
            Reload
          </button>
          {stage && <p className="mono small muted">step: {stage}</p>}
        </div>
      )}
    </main>
  );
}

/** Spec: a sticker opened on a device that isn't in the care team shows nothing about the medicine. */
export function MembersOnly() {
  return (
    <main className="page center" data-testid="members-only">
      <h1>Oh Right!</h1>
      <p className="lead">This sticker only works for members of its care team.</p>
      <p className="muted">
        If you are a member, open your invite link in this browser first, then tap the sticker again.
      </p>
      <button className="btn btn-secondary" onClick={() => navigate('/')}>
        <Icon name="next" />
        Go to start
      </button>
    </main>
  );
}

export function ReAccept() {
  const [ok, setOk] = useState(false);
  const [busy, setBusy] = useState(false);
  return (
    <main className="page">
      <h1>Please review</h1>
      <p className="lead">Our notice has changed. Please read it and agree to keep using Oh Right!</p>
      <DisclaimerText />
      <DisclaimerCheck checked={ok} onChange={setOk} />
      <button
        className="btn btn-primary"
        disabled={!ok || busy}
        onClick={async () => {
          setBusy(true);
          try {
            await acceptDisclaimerAgain();
          } finally {
            setBusy(false);
          }
        }}
      >
        <Icon name="next" />
        Continue
      </button>
    </main>
  );
}

export function Removed() {
  return (
    <main className="page center" data-testid="removed">
      <h1>You're no longer in this care team</h1>
      <p className="muted">If you moved to another phone or browser, use Oh Right! there. Otherwise a manager may have removed you or deleted the care team.</p>
      <button
        className="btn btn-primary"
        onClick={async () => {
          await clearMyGroup();
          navigate('/', { replace: true });
        }}
      >
        <Icon name="undo" />
        Start over
      </button>
    </main>
  );
}
