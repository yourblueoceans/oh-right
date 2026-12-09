import type { AppCtx } from '../App';
import { HowItWorksButton } from '../components/HowItWorks';
import { OfflineBanner, PageHead } from '../components/Common';
import { Medicines as MedicineList, Stickers } from './Settings';
import { HandoffLink } from './Home';

/**
 * The Medicines tab: every medicine for each child (add, edit, hide), whether the emergency ones
 * are in date and in place, what the school has, and the stickers. Everything a manager sets up
 * once lives here, so Today stays about doses.
 */
export function MedicinesTab({ ctx }: { ctx: AppCtx }) {
  const { snap } = ctx;
  return (
    <main className="page">
      <PageHead
        team={snap.group!.name}
        title="Medicines"
        help={<HowItWorksButton tab="medicines" />}
        conn={ctx.conn}
        titleTestId="medicines-title"
      />
      <OfflineBanner conn={ctx.conn} />
      <MedicineList ctx={ctx} after={(pid) => <HandoffLink ctx={ctx} pid={pid} />} />
      <Stickers ctx={ctx} />
    </main>
  );
}
