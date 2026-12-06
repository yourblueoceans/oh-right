import type { AppCtx } from '../App';
import { ConnPill, OfflineBanner } from '../components/Common';
import { Medicines as MedicineList, Stickers } from './Settings';
import { HandoffLink } from './Home';

/**
 * The Medicines tab: every medicine for each child (add, edit, hide), whether the emergency ones
 * are in date and in place, what the school has, and the stickers. Everything a manager sets up
 * once lives here, so Today stays about doses.
 */
export function MedicinesTab({ ctx }: { ctx: AppCtx }) {
  const { snap } = ctx;
  const single = snap.patients.length === 1 ? snap.patients[0] : null;
  return (
    <main className="page">
      <div className="home-top">
        <div>
          <h1 data-testid="medicines-title">Medicines</h1>
          {single && <p className="home-sub">For {single.display_name}</p>}
        </div>
        <div className="home-actions">
          <ConnPill conn={ctx.conn} />
        </div>
      </div>
      <OfflineBanner conn={ctx.conn} />
      <MedicineList ctx={ctx} after={(pid) => <HandoffLink ctx={ctx} pid={pid} />} />
      <Stickers ctx={ctx} />
    </main>
  );
}
