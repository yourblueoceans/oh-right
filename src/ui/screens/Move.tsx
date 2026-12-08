import { useEffect, useState } from 'react';
import { lookupTransfer, redeemTransfer, type TransferInfo } from '../../data/repo';
import { clock } from '../../data/clock';
import type { Caregiver, Role } from '../../domain/types';
import { BrandMark, DisclaimerCheck, DisclaimerText, errorCode } from '../components/Common';
import { Loading } from './Misc';
import { navigate } from '../router';
import { Icon } from '../components/Icon';

/** Opened from a move link: carry the same person's place to this browser. */
export function Move({
  code,
  caregiver,
  myUid,
  currentRole,
}: {
  code: string;
  caregiver: Caregiver | null;
  myUid: string;
  currentRole: Role | null;
}) {
  const [t, setT] = useState<TransferInfo | null | undefined>(undefined);
  const [ok, setOk] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    lookupTransfer(code).then(setT, () => setT(null));
  }, [code]);

  if (t === undefined) return <Loading />;

  if (t && t.from_uid === myUid) {
    return (
      <main className="page center" data-testid="move-same">
        <h1>Open this link on the other phone or browser</h1>
        <p className="muted">This is the browser you're moving from. Copy the link and open it where you want to use Oh Right! next.</p>
        <button className="btn btn-secondary" onClick={() => navigate('/home', { replace: true })}>
          <Icon name="back" />
          Back to Oh Right!
        </button>
      </main>
    );
  }

  if (!t || t.expiresAtMs < clock.now()) {
    return (
      <main className="page center" data-testid="move-invalid">
        <h1>This move link doesn't work</h1>
        <p className="muted">It may have been used already or be more than 15 minutes old. Make a new one in Settings on your other browser.</p>
      </main>
    );
  }

  const transfer = t;
  async function move() {
    setBusy(true);
    setError(null);
    try {
      const previous = caregiver?.group_id && currentRole ? { gid: caregiver.group_id, role: currentRole } : null;
      const r = await redeemTransfer({ transfer, caregiverExists: !!caregiver, previous });
      if (r === 'ok') navigate('/home', { replace: true });
      else setError("This move link doesn't work anymore. Make a new one in Settings on your other browser.");
    } catch (e) {
      console.error(e);
      setError(`Couldn't move. Check your connection and try again. (${errorCode(e)})`);
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="page" style={{ paddingTop: 'calc(24px + env(safe-area-inset-top))' }}>
      <BrandMark />
      <h1>Continue as {transfer.display_name}</h1>
      <p className="lead">
        in {transfer.group_name}, as a {transfer.role}. Your other browser will be signed out of the group.
      </p>
      {caregiver?.group_id && caregiver.group_id !== transfer.group_id && (
        <p className="banner banner-warn">This browser is in another care team. Moving will take it out of that team.</p>
      )}
      <DisclaimerText />
      <DisclaimerCheck checked={ok} onChange={setOk} />
      {error && (
        <p className="error" data-testid="move-error">
          {error}
        </p>
      )}
      <div style={{ marginTop: 16 }}>
        <button className="btn btn-primary btn-lg" disabled={!ok || busy} onClick={move} data-testid="move">
          <Icon name="next" />
          Continue here
        </button>
      </div>
    </main>
  );
}
