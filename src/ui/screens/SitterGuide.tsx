import { isDaily } from '../../domain/notices';
import { formatDailyTime } from '../../domain/time';
import QRCode from 'qrcode';
import { useEffect, useState } from 'react';
import type { AppCtx } from '../App';
import { ChildBadge, Header, childIndex } from '../components/Common';
import { Icon, kindIcon } from '../components/Icon';
import { subscribeInvites, type GroupInvites } from '../../data/repo';
import { readiness } from '../../domain/ready';
import { purposeText } from '../../domain/use';
import { clock } from '../../data/clock';
import type { Medication } from '../../domain/types';

/**
 * One page for the fridge: how to log a dose, each child's medicines as their printed strips,
 * where the emergency ones are kept, who to call. Pictures and short lines, because a sitter may
 * read English as a second language. It shows only what the family set up; it never says how
 * much to give beyond the amount they entered.
 */
export function SitterGuide({ ctx }: { ctx: AppCtx }) {
  const { snap, isManager } = ctx;
  const group = snap.group!;
  const [invites, setInvites] = useState<GroupInvites>({ manager: null, helper: null });
  const [qr, setQr] = useState<string | null>(null);
  useEffect(() => {
    if (!isManager) return;
    return subscribeInvites(group.id, setInvites);
  }, [isManager, group.id]);
  const joinUrl = group.helper_invites_enabled && invites.helper ? `${location.origin}/join/${invites.helper}` : null;
  useEffect(() => {
    if (!joinUrl) return setQr(null);
    QRCode.toDataURL(joinUrl, { margin: 1, width: 360, errorCorrectionLevel: 'M' }).then(setQr, console.error);
  }, [joinUrl]);

  const kids = snap.patients;
  const names = kids.map((k) => k.display_name);
  const who = names.length <= 1 ? names[0] ?? 'your child' : `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`;
  const meds = snap.medications.filter((m) => !m.archived);

  return (
    <main className="page guide-page">
      <Header title="Sitter guide" back="/team" conn={ctx.conn} />
      <div className="guide-actions no-print">
        <p className="muted">One page to print and keep by the medicines.</p>
        <button className="btn btn-primary" onClick={() => window.print()} data-testid="guide-print">
          <Icon name="print" />
          Print
        </button>
      </div>

      <article className="guide-sheet" data-testid="sitter-guide">
        <header className="guide-head">
          <p className="guide-brand">
            <span className="wordmark">Oh Right!</span> <span className="muted">{group.name}</span>
          </p>
          <h1>For the sitter</h1>
          <p className="guide-lead">How we keep track of {who}’s medicines.</p>
        </header>

        <section className="guide-sec">
          <h2>Log every dose</h2>
          <ol className="guide-steps">
            <li>
              <span className="guide-pic"><Icon name="phone" /><span className="help-n">1</span></span>
              <span>Open Oh Right! or tap the sticker on the bottle.</span>
            </li>
            <li>
              <span className="guide-pic"><Icon name="log" /><span className="help-n">2</span></span>
              <span>Press <b>Log dose</b> on the medicine.</span>
            </li>
            <li>
              <span className="guide-pic"><Icon name="given" /><span className="help-n">3</span></span>
              <span>Check the amount. Press <b>Mark as given</b>.</span>
            </li>
          </ol>
          <p className="guide-tip">
            <Icon name="today" />
            Before you give anything, look at Today: it shows who gave what, and when.
          </p>
        </section>

        {kids.map((k) => {
          const mine = meds.filter((m) => m.patient_id === k.id);
          if (mine.length === 0) return null;
          const idx = childIndex(kids, k.id);
          const everyday = mine.filter((m) => !m.emergency);
          const emergency = mine.filter((m) => m.emergency);
          return (
            <section key={k.id} className="guide-sec">
              <h2 className="guide-kid">
                <ChildBadge name={k.display_name} index={idx} />
                {k.display_name}
              </h2>
              <div className="guide-meds">
                {everyday.map((m) => <GuideMed key={m.id} m={m} kid={idx} />)}
              </div>
              {emergency.length > 0 && (
                <>
                  <h3 className="guide-h3"><Icon name="notice" />For emergencies</h3>
                  <div className="guide-meds">
                    {emergency.map((m) => <GuideMed key={m.id} m={m} kid={idx} />)}
                  </div>
                </>
              )}
            </section>
          );
        })}

        <div className="guide-bottom">
        <section className="guide-sec guide-calls">
          <h2>Who to call</h2>
          <ul className="guide-call-list">
            <li><Icon name="call" /><b>Emergency</b><span className="guide-num">911</span></li>
            <li><Icon name="call" /><b>Poison Control</b><span className="guide-num">1-800-222-1222</span></li>
            <li className="guide-write"><Icon name="call" /><span className="guide-line" aria-label="Name" /><span className="guide-line" aria-label="Phone" /></li>
            <li className="guide-write"><Icon name="call" /><span className="guide-line" aria-label="Name" /><span className="guide-line" aria-label="Phone" /></li>
          </ul>
        </section>

        {qr && (
          <section className="guide-sec guide-join">
            <img src={qr} alt="QR code to join the care team" />
            <div>
              <h2>Join the care team</h2>
              <p>Scan with your phone camera. No account needed.</p>
            </div>
          </section>
        )}
        </div>

        <p className="guide-foot">Oh Right! is a log, not medical advice. Follow the medicine label and the parents’ instructions.</p>
      </article>
    </main>
  );
}

function GuideMed({ m, kid }: { m: Medication; kid: number }) {
  const r = m.emergency || m.expires ? readiness(m.expires, clock.now()) : null;
  return (
    <div className="label guide-med" data-kid={kid} style={{ ['--kid' as string]: `var(--p${kid})` }}>
      <div className="label-head">
        <span className="label-name">{m.name}</span>
        <span className="label-dose">
          <span className="nw">
            <Icon name={kindIcon(m)} className="kind-ic" />
            {m.dose_amount}{' '}{m.dose_unit}
          </span>
          {m.purpose && <span> · {purposeText(m.purpose)}</span>}
        </span>
      </div>
      <div className="facts-row guide-facts">
        {isDaily(m) && (
          <span className="fact"><Icon name="interval" />Once a day, <span className="nw">{formatDailyTime(m.daily_at!)}</span></span>
        )}
        {m.interval_hours != null && !m.emergency && (
          <span className="fact"><Icon name="interval" />Every {m.interval_hours}{' '}h</span>
        )}
        {m.max_doses_per_day != null && (
          <span className="fact"><Icon name="countLimit" />Up to {m.max_doses_per_day} in 24 h</span>
        )}
        {m.place && <span className="fact"><Icon name="place" />{m.place}</span>}
        {r && r.state !== 'ok' && <span className="fact guide-warn"><Icon name="notice" />{r.text}</span>}
        {r && r.state === 'ok' && m.emergency && <span className="fact"><Icon name="expiry" />{r.text}</span>}
      </div>
    </div>
  );
}
