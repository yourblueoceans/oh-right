import { purposeText } from '../../domain/use';
import { HowItWorksButton } from '../components/HowItWorks';
import { Fragment, useEffect, useRef, useState } from 'react';
import type { DoseEvent, Medication } from '../../domain/types';
import { ingredientLabel } from '../../domain/types';
import { concurrentNotice, dedupeEvents, dosesIn24h, dosesToday, isDaily, lastDose, nextPerPlan, upNext } from '../../domain/notices';
import { elapsedParts, formatAgo, formatClock, formatDailyTime, isSameLocalDay, startOfLocalDay } from '../../domain/time';
import { TIME_CHANGE_WINDOW_MS, medInput, restoreDose, saveMedication, undoDose } from '../../data/repo';
import { ChangeDoseTime } from '../components/ChangeDoseTime';
import type { AppCtx } from '../App';
import { ConfirmDose } from '../components/ConfirmDose';
import { EditMedicine } from '../components/EditMedicine';
import { PLAN_CHANGE_SHOWN_MS, planDiffs } from '../../domain/plan';
import { buildIcs } from '../../domain/ics';
import { SaveNotice } from '../components/Account';
import { ChildBadge, ChildHead, Fold, useArrived, PageHead, OfflineBanner, PersonChip, Roll, childIndex, personIndex, useFolded } from '../components/Common';
import { Icon, MedIcon } from '../components/Icon';
import { useDialog, useExit, useNow, useSheetDismiss } from '../hooks';
import { navigate } from '../router';
import { onHandLeft, readiness } from '../../domain/ready';
import { haptic } from '../haptics';
import { schoolYear, summary, yearList } from '../../domain/handoff';
import { clock } from '../../data/clock';

/** The way into "School handoff", under the emergency medicines it is mostly about. */
export function HandoffLink({ ctx, pid }: { ctx: AppCtx; pid: string }) {
  const text = summary(yearList(ctx.snap.handoffs, pid, schoolYear(clock.now()))).text;
  return (
    <button
      className="handoff-link"
      // Always name the child: the list belongs to this card's child, whichever one it is.
      onClick={() => navigate(`/school?p=${encodeURIComponent(pid)}`, { direction: 'forward' })}
      data-testid="open-school"
    >
      <span className="handoff-ic" aria-hidden>
        <Icon name="school" />
      </span>
      <span className="handoff-link-text">
        <span className="handoff-link-name">School handoff</span>
        <span className="handoff-link-sub" data-testid="school-summary">
          {text ?? 'What the school has from you this year'}
        </span>
      </span>
      <span className="label-more" aria-hidden>
        <Icon name="more" />
      </span>
    </button>
  );
}

const sourceLabel = { button: 'App', nfc: 'Sticker', qr: 'QR code' } as const;

export function Home({ ctx }: { ctx: AppCtx }) {
  const now = useNow();
  const [confirming, setConfirming] = useState<Medication | null>(null);
  const [editing, setEditing] = useState<Medication | null>(null);
  const [details, setDetails] = useState<Medication | null>(null);
  const { snap } = ctx;
  const look = useLook(snap.group!.id);
  const [sweep] = useState(() => {
    const ok = Date.now() - lastSweepAt > AWAY_MS;
    if (ok) lastSweepAt = Date.now();
    return ok;
  });
  const [sweepKey, setSweepKey] = useState(look.key);
  if (sweepKey !== look.key) {
    // A new look (back after a while): always sweep.
    lastSweepAt = Date.now();
    setSweepKey(look.key);
  }
  const playSweep = sweep || sweepKey !== 1;
  const doses = dedupeEvents(snap.doses);
  const meds = snap.medications.filter((m) => !m.archived);
  const withMeds = snap.patients.filter((p) => meds.some((m) => m.patient_id === p.id));
  // One child (the usual case): the child's name is the page title.
  const single = withMeds.length === 1 ? withMeds[0] : null;
  const [folded, toggleFold] = useFolded(`today.${snap.group!.id}`);

  return (
    <main className="page">
      <PageHead
        team={snap.group!.name}
        title="Today"
        help={<HowItWorksButton tab="today" />}
        lead={single ? `Who gave ${single.display_name} what, and when.` : undefined}
        conn={ctx.conn}
        titleTestId="home-title"
        leadTestId="home-sub"
      />
      <OfflineBanner conn={ctx.conn} />
      {ctx.isManager && <SaveNotice />}
      <NowPanel
        key={playSweep ? look.key : 0}
        ctx={ctx}
        meds={meds}
        doses={doses}
        now={now}
        arrive={playSweep}
        onJump={(m) => {
          // A folded child opens first, so the card is there to scroll to and focus.
          const wasFolded = !single && folded.has(m.patient_id);
          if (wasFolded) toggleFold(m.patient_id);
          window.setTimeout(() => jumpToCard(m.id), wasFolded ? 380 : 0);
        }}
      />

      {meds.length === 0 && (
        <section className="empty">
          <p>No medicines yet.</p>
          {ctx.isManager ? (
            <button className="btn btn-primary" onClick={() => navigate(snap.patients.length ? '/medicines' : '/setup')}>
              <Icon name="add" />
              Add a medicine
            </button>
          ) : (
            <p className="muted">A manager can add medicines in Medicines.</p>
          )}
        </section>
      )}

      {withMeds.map((p) => (
        <section
          key={p.id}
          className={`patient ${single ? '' : 'kid-group'}`}
          data-folded={(!single && folded.has(p.id)) || undefined}
          style={single ? undefined : { ['--kid' as string]: `var(--p${childIndex(snap.patients, p.id)})` }}
          data-testid={single ? undefined : 'kid-group'}
        >
          {!single && (
            <ChildHead
              name={p.display_name}
              index={childIndex(snap.patients, p.id)}
              open={!folded.has(p.id)}
              onToggle={() => toggleFold(p.id)}
              summary={childSummary(meds.filter((m) => m.patient_id === p.id), doses, now)}
              controls={`child-${p.id}`}
            />
          )}
          <Fold open={!!single || !folded.has(p.id)} id={`child-${p.id}`}>{(() => {
            const card = (m: Medication) => (
              <MedCard
                // A new look re-mounts the cards so their entrance plays once more.
                key={`${m.id}:${playSweep ? look.key : 0}`}
                ctx={ctx}
                med={m}
                doses={doses}
                now={now}
                look={look}
                sweep={playSweep}
                // One medicine: no "now" panel, so its card's time settles in on opening instead.
                arrive={playSweep && meds.length === 1}
                index={meds.indexOf(m)}
                onLog={() => {
                  haptic(8);
                  setConfirming(m);
                }}
                onDetails={() => setDetails(m)}
              />
            );
            const mine = meds.filter((m) => m.patient_id === p.id);
            const everyday = mine.filter((m) => !m.emergency);
            const emergency = mine.filter((m) => m.emergency);
            return (
              <>
                {everyday.map(card)}
                {emergency.length > 0 && (
                  // Emergency medicines answer a different question: is it in date, and where is it?
                  <div className="emergency-group" data-testid="emergency-group">
                    <h2 className="group-h">For emergencies</h2>
                    {emergency.map(card)}
                  </div>
                )}
              </>
            );
          })()}</Fold>
        </section>
      ))}

      <Timeline ctx={ctx} doses={doses} now={now} />

      {details && (
        <MedDetails
          ctx={ctx}
          med={snap.medications.find((m) => m.id === details.id) ?? details}
          doses={doses}
          onEdit={() => {
            setDetails(null);
            setEditing(details);
          }}
          onDone={() => setDetails(null)}
        />
      )}

      {editing && <EditMedicine ctx={ctx} med={editing} onDone={() => setEditing(null)} />}

      {confirming && (
        <ConfirmDose ctx={ctx} medication={confirming} source="button" stickerId={null} onDone={() => setConfirming(null)} />
      )}
    </main>
  );
}

/** "2 medicines · last given 3 h ago by Dan", for a folded child. An EpiPen use counts too: it must not hide. */
function childSummary(meds: Medication[], doses: DoseEvent[], now: number): string {
  const ids = new Set(meds.map((m) => m.id));
  const last = doses.find((d) => ids.has(d.medication_id) && d.status === 'given');
  const count = `${meds.length} ${meds.length === 1 ? 'medicine' : 'medicines'}`;
  return last ? `${count} · last given ${formatAgo(last.givenAtMs, now)} by ${last.caregiver_name}` : count;
}

/** A check that draws itself once when a dose was just recorded. */
function DoneMark() {
  return (
    <svg className="done-mark" viewBox="0 0 24 24" aria-hidden>
      <circle cx="12" cy="12" r="10" />
      <path d="M7 12.5l3.2 3.2L17 9" />
    </svg>
  );
}

/**
 * The answer before the list: the last thing anyone gave, and the next plan time. One place
 * the eye lands first at 3 AM; the cards below hold the detail for each medicine.
 */
function NowPanel({
  ctx,
  meds,
  doses,
  now,
  arrive,
  onJump,
}: {
  ctx: AppCtx;
  meds: Medication[];
  doses: DoseEvent[];
  now: number;
  arrive: boolean;
  onJump: (m: Medication) => void;
}) {
  const { snap } = ctx;
  const ids = new Set(meds.map((m) => m.id));
  // Soonest first: a plan time that just passed, then what's coming. Recomputed every tick, so it
  // moves on by itself once that medicine is given.
  const queue = upNext(meds, doses, now);
  const nextKey = queue[0] ? `${queue[0].med.id}:${queue[0].at}` : '';
  const arrived = useArrived(nextKey ? [nextKey] : []);
  const last = meds
    .map((m) => lastDose(doses, m.id))
    .filter((d): d is DoseEvent => !!d && ids.has(d.medication_id))
    .sort((a, b) => b.givenAtMs - a.givenAtMs)[0];
  // With one medicine the card already is the answer; the panel would only repeat it.
  if (!last || meds.length < 2) return null;
  const med = meds.find((m) => m.id === last.medication_id)!;
  const kids = snap.patients.length > 1;
  const childName = (pid: string) => snap.patients.find((p) => p.id === pid)?.display_name ?? '';
  const upcoming = queue[0] ? { m: queue[0].med, at: queue[0].at } : null;
  const due = !!queue[0]?.due;
  const then = queue.slice(1, 3);
  // How far along the line of time we are, from the last dose to the next plan time. A fact, not advice.
  const span = upcoming ? upcoming.at - last.givenAtMs : 0;
  const share = !upcoming ? 0 : due || span <= 0 ? 1 : Math.min(1, Math.max(0, (now - last.givenAtMs) / span));
  const kidBadge = (pid: string) =>
    kids ? <ChildBadge name={childName(pid)} index={childIndex(snap.patients, pid)} /> : null;
  // Two steps on one line of time: what was given (done) and what the plan says next (coming).
  return (
    <section
      className="now"
      aria-label="Last dose and next plan time"
      data-testid="now-panel"
      // Opening the app (or coming back after a while): the answer is already there, and the line
      // between the doses fills to where you are now. Once, about a second; tab switches stay still.
      data-arrive={arrive || undefined}
      style={{ ['--share' as string]: share.toFixed(3) }}
    >
      <ol className="now-line">
        <li className="now-step now-done">
          {upcoming && <span className="now-track" aria-hidden />}
          <span className="now-dot" aria-hidden>
            <Icon name="check" />
          </span>
          <div className="now-body">
            <p className="now-k">{med.emergency ? 'Last used' : 'Last given'}</p>
            <div className="now-ago" key={last.id}>
              <BigAgo ms={now - last.givenAtMs} id={`now:${last.id}`} />
            </div>
            <button type="button" className="now-what now-jump" onClick={() => onJump(med)} data-testid="now-jump">
              {kidBadge(med.patient_id)}
              <span className="now-med">
                {med.name}
                {/* Whom it was given to, in words as well as the badge (tester 12-08). */}
                {kids && <span className="now-kid"> · {childName(med.patient_id)}</span>}
              </span>
              <Icon name="more" className="now-jump-ic" />
            </button>
            <p className="who now-who">
              <PersonChip name={last.caregiver_name} index={personIndex(snap.members, last.caregiver_id)} />
              <span>
                <span className="who-name">{last.caregiver_name}</span> · <span className="nw">{formatClock(last.givenAtMs)}</span>
              </span>
            </p>
          </div>
        </li>
        {upcoming && (
          <li className={`now-step now-next ${due ? 'due' : ''} ${arrived(nextKey) ? 'arrive-in' : ''}`} data-testid="now-next">
            <span className="now-dot" aria-hidden>
              <Icon name={due ? 'notice' : 'today'} />
            </span>
            <div className="now-body">
              <p className="now-k">{due ? 'Plan time passed' : 'Next'}</p>
              <p className="now-when">{clockWithDay(upcoming.at, now)}</p>
              <button type="button" className="now-what now-jump" onClick={() => onJump(upcoming.m)}>
                {kidBadge(upcoming.m.patient_id)}
                <span className="now-med">
                  {upcoming.m.name}
                  {kids && <span className="now-kid"> · {childName(upcoming.m.patient_id)}</span>}
                </span>
                <Icon name="more" className="now-jump-ic" />
              </button>
              {then.length > 0 && (
                <ul className="now-then" data-testid="now-then">
                  {then.map((x) => (
                    <li key={x.med.id}>
                      {kidBadge(x.med.patient_id) ?? <Icon name="today" className="now-then-ic" />}
                      <span className="now-then-text">
                        <span className="now-then-med">{x.med.name}</span>{' '}
                        <span className="now-then-time nw">{x.due ? 'Passed' : clockWithDay(x.at, now)}</span>
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </li>
        )}
      </ol>
    </section>
  );
}

/**
 * Tapping a medicine in the "now" panel brings its card into view and outlines it once, so the
 * eye lands on the right card (cause and effect from the tap; nothing moves on its own).
 */
function jumpToCard(medId: string) {
  const card = document.querySelector<HTMLElement>(`[data-med="${medId}"]`);
  if (!card || !card.offsetParent) return;
  const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  card.scrollIntoView({ behavior: still ? 'auto' : 'smooth', block: 'center' });
  card.classList.remove('here');
  void card.offsetWidth;
  card.classList.add('here');
  window.setTimeout(() => card.classList.remove('here'), 1600);
  card.querySelector<HTMLElement>('[data-testid="log-dose"]')?.focus({ preventScroll: true });
}

function BigAgo({ ms, id }: { ms: number; id: string }) {
  const parts = elapsedParts(ms);
  if (!parts) return <span className="ago">Just now</span>;
  return (
    <span className="ago">
      {parts.map(([n, u]) => (
        <Fragment key={u}>
          <span className="ago-part">
            <Roll text={String(n)} id={`${id}:${u}`} />
            <small>{u}</small>
          </span>{' '}
        </Fragment>
      ))}
      <small>ago</small>
    </span>
  );
}

/**
 * "A look": each time the app is opened or brought back after a while. A card whose last dose
 * was given by someone else since your previous look is marked New, and only that card reads
 * itself back once (name, then when, then who). With nothing new, the screen stays still.
 */
interface Look {
  key: number;
  /** When you last had the app open, before this look. 0 = first time on this phone. */
  prevSeenMs: number;
}

const AWAY_MS = 60_000;
/** When the sweep last played: coming back from Settings or the report doesn't replay it. */
let lastSweepAt = 0;

function useLook(gid: string): Look {
  const storeKey = `ohr.seen.${gid}`;
  const read = () => {
    try {
      return Number(localStorage.getItem(storeKey)) || 0;
    } catch {
      return 0;
    }
  };
  const write = () => {
    try {
      localStorage.setItem(storeKey, String(Date.now()));
    } catch {
      /* private mode: no "New" marks, nothing else changes */
    }
  };
  const [look, setLook] = useState<Look>(() => ({ key: 1, prevSeenMs: read() }));
  useEffect(() => {
    write();
    let hiddenAt = 0;
    const onVis = () => {
      if (document.visibilityState === 'hidden') {
        hiddenAt = Date.now();
        write();
      } else if (hiddenAt && Date.now() - hiddenAt > AWAY_MS) {
        setLook((l) => ({ key: l.key + 1, prevSeenMs: hiddenAt }));
      }
    };
    document.addEventListener('visibilitychange', onVis);
    window.addEventListener('pagehide', write);
    return () => {
      document.removeEventListener('visibilitychange', onVis);
      window.removeEventListener('pagehide', write);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [storeKey]);
  return look;
}

function PlanChanged({ ctx, med, now }: { ctx: AppCtx; med: Medication; now: number }) {
  const c = med.last_change;
  if (!c || now - c.atMs > PLAN_CHANGE_SHOWN_MS) return null;
  const diffs = planDiffs(c.from, med);
  if (diffs.length === 0) return null;
  const who = c.by_id === ctx.user.uid ? 'You' : c.by_name;
  const when = isSameLocalDay(c.atMs, now) ? formatClock(c.atMs) : `${formatAgo(c.atMs, now)}`;
  return (
    <p className="plan-changed" data-testid="plan-changed">
      <span className="notice-title">
        <Icon name="notice" />
        Plan changed by {who} · {when}
      </span>
      {diffs.map((d) => (
        <span key={d.what} className="plan-changed-row">
          {d.what}: <s>{d.from}</s> → <strong>{d.to}</strong>
        </span>
      ))}
      {/* No need to catch the toast: a manager can change it back for as long as this shows. */}
      {ctx.isManager && (
        <button
          className="link-btn plan-back"
          onClick={() => {
            const back = { ...medInput(med), ...c.from, schedule: c.from.schedule ?? med.schedule, emergency: c.from.emergency ?? med.emergency };
            saveMedication(ctx.snap.group!.id, back, med.id, { previous: med, byName: ctx.me.display_name }).then(
              () => ctx.showToast({ key: Date.now(), text: `Changed back · ${back.name}` }),
              (e) => {
                console.error(e);
                ctx.showToast({ key: Date.now(), text: "Couldn't change it back. Check your connection and try again." });
              },
            );
          }}
          data-testid="plan-change-back"
        >
          <Icon name="undo" />
          Change back
        </button>
      )}
    </p>
  );
}

function MedCard({
  ctx,
  med,
  doses,
  now,
  look,
  sweep,
  arrive,
  index,
  onLog,
  onDetails,
}: {
  ctx: AppCtx;
  med: Medication;
  doses: DoseEvent[];
  now: number;
  look: Look;
  sweep: boolean;
  arrive?: boolean;
  index: number;
  onLog: () => void;
  onDetails: () => void;
}) {
  const last = lastDose(doses, med.id);
  // The child's color tints the printed strip, so whose medicine it is reads before the name.
  const kidIndex = childIndex(ctx.snap.patients, med.patient_id);
  const isNew = !!last && look.prevSeenMs > 0 && last.caregiver_id !== ctx.user.uid && last.givenAtMs > look.prevSeenMs;
  const next = nextPerPlan(med, doses, now);
  const together = concurrentNotice(doses, med.id, ctx.user.uid, now);
  const daily = isDaily(med);
  const noPlan = med.interval_hours == null && med.max_doses_per_day == null && !daily;
  const asNeeded = med.schedule === 'as_needed';
  // Share of the parent's own interval that has passed. A fact about their plan, not advice.
  const today = dosesToday(doses, med.id, now);
  // Against a limit, count as the label does ("in 24 hours"): at 1 AM last evening's doses still count.
  const in24 = dosesIn24h(doses, med.id, now);
  // Just recorded (by anyone): the check draws and the time settles in with a little emphasis.
  const fresh = !!last && now - last.givenAtMs < 60_000;
  // The parent's own plan time has passed (scheduled medicines only). A fact, not an instruction.
  const due = !asNeeded && !!next && next <= now;
  // The plan time passing while you look is the one moment worth a flash; after that it stays still.
  const dueTurned = turnedDue(med.id, due);
  const shownCount = med.max_doses_per_day != null ? in24 : today;
  const gapShare =
    last && daily && next
      ? Math.min(1, Math.max(0, (now - last.givenAtMs) / Math.max(1, next - last.givenAtMs)))
      : last && med.interval_hours
        ? Math.min(1, Math.max(0, (now - last.givenAtMs) / (med.interval_hours * 3_600_000)))
        : null;
  // Once a day answers "given today?" in words as well as the check: "Not yet today" when it wasn't.
  const planLine = [
    daily
      ? today === 1 ? 'Given today' : today > 1 ? `${today} today` : 'Not yet today'
      : med.max_doses_per_day != null ? `${in24} of ${med.max_doses_per_day} in 24\u00a0h` : today > 0 ? `${today} today` : null,
  ].filter(Boolean);

  return (
    <article
      // The read-back plays only on a card with a dose you haven't seen yet: a calm screen otherwise.
      className={`label label-compact ${isNew ? 'label-new' : ''} ${sweep && isNew ? 'look' : ''}`}
      data-testid={`med-card-${med.name}`}
      data-med={med.id}
      data-new={isNew || undefined}
      data-arrive={arrive || undefined}
      // Every card on opening, one medicine or many: the line to the plan time fills with the now panel's.
      data-open={sweep || undefined}
      data-kid={kidIndex}
      style={{ ['--i' as string]: Math.min(index, 4), ['--kid' as string]: `var(--p${kidIndex})` }}
    >
      {/* The head opens the medicine's details: plan, reminder, Edit. */}
      <h3 className="label-h">
        <button className="label-head" onClick={onDetails} data-testid="med-details">
          {/* What kind it is, on the child's color: a bottle, a tablet, a pen. Never the only cue: the unit says it too. */}
          <MedIcon med={med} />
          <span className="label-name">
            <span className="hl">{med.name}</span>
          </span>
          <span className="label-dose">
            <span className="nw">
              {med.dose_amount}{'\u00a0'}{med.dose_unit}
            </span>
            {med.purpose && <span data-testid="med-purpose"> · {purposeText(med.purpose)}</span>}
            {/* On the strength line, not beside the name: the name keeps the full width and never splits. */}
            {isNew && (
              <span className="new-tag" data-testid="new-tag">
                New
              </span>
            )}
          </span>
          <span className="label-more">
            <Icon name="more" />
            <span className="vh">Details</span>
          </span>
        </button>
      </h3>
      <div className="label-body">
        <PlanChanged ctx={ctx} med={med} now={now} />
        <div className="label-main">
          {med.emergency ? (
            <EmergencyStatus ctx={ctx} med={med} last={last} now={now} fresh={fresh} />
          ) : (
          /* Keyed by the dose: a new record (yours or from another phone) re-mounts and settles in once. */
          <div className={`last-row ${fresh ? 'fresh' : ''}`} data-testid="card-last" key={last?.id ?? 'none'}>
            {last ? (
              <>
                <span className="ago-wrap">
                  <BigAgo ms={now - last.givenAtMs} id={med.id} />
                  {fresh && <DoneMark />}
                </span>
                <span className="who">
                  <PersonChip name={last.caregiver_name} index={personIndex(ctx.snap.members, last.caregiver_id)} />
                  <span>
                    <span className="who-name">{last.caregiver_name}</span> · <span className="nw">{formatClock(last.givenAtMs)}</span>
                  </span>
                </span>
                {/* Given a different amount than the medicine's saved dose: said on every phone, in amber,
                    so a parent sees it without a push message (tester 12-07). A fact, not a judgment. */}
                {(last.dose_amount !== med.dose_amount || last.dose_unit !== med.dose_unit) && (
                  <span className="dose-diff" data-testid="card-dose-diff">
                    <Icon name="amount" />
                    <span>
                      Different dose: <b className="nw">{`${last.dose_amount}\u00a0${last.dose_unit}`}</b>
                    </span>
                  </span>
                )}
                {/* From the last dose to the parent's own plan time, as a line that fills: "is it time yet?"
                    reads without a clock. A picture of their plan, never advice; the words below say the same. */}
                {gapShare != null && (
                  <span className={`gap-track${due ? ' due' : ''}`} aria-hidden data-testid="gap-track">
                    <span className="gap-fill" style={{ ['--gap' as string]: gapShare.toFixed(3) }} />
                  </span>
                )}
              </>
            ) : (
              <span className="ago none">
                <Icon name="pending" className="none-ic" />
                Not yet logged
              </span>
            )}
            <span className="label-plan" data-testid="card-plan">
              {/* Each part keeps its words together; the dot before a part that starts a new line is hidden. */}
              <span className="plan-items">
                {planLine.length > 0 && (
                  <span className={`today-count ${shownCount === 0 ? 'zero' : ''}`} data-testid="today-count">
                    <Icon name={shownCount > 0 ? 'given' : 'pending'} className="count-ic" />
                    <Roll text={planLine[0]!} id={`${med.id}:today`} />
                  </span>
                )}
                {noPlan ? (
                  <span className="plan-fact">
                    <Icon name={asNeeded ? 'asNeeded' : 'pending'} className="next-ic" />
                    {asNeeded ? 'Only when needed' : 'No schedule set'}
                  </span>
                ) : next && (!asNeeded || next > now) ? (
                  <span className="nw">
                    <span className={due ? `due${dueTurned ? ' due-now' : ''}` : undefined} data-due={due || undefined}>
                      <Icon name="today" className="next-ic" />
                      {asNeeded ? 'Not before' : 'Next'} <b className="nw">{clockWithDay(next, now)}</b>
                    </span>
                  </span>
                ) : asNeeded && planLine.length === 0 ? (
                  <span className="plan-fact">
                    <Icon name="asNeeded" className="next-ic" />
                    Only when needed
                  </span>
                ) : null}
              </span>
            </span>
          </div>
          )}
          <button className="btn btn-tonal label-log" onClick={onLog} data-testid="log-dose">
            <Icon name="log" />
            {/* An EpiPen is used, not dosed: the word matches "Last used" on the same card. */}
            {med.emergency ? 'Log use' : 'Log dose'}
          </button>
        </div>
        {together && (
          <p className="notice" data-kind="also_logged" data-testid="card-also-logged">
            {together}
          </p>
        )}
      </div>
    </article>
  );
}

/**
 * An emergency medicine's card body: in date, in place, and when it was last used.
 * A use in the last day is shown as big as a dose, so the other caregiver can't miss it.
 */
function EmergencyStatus({ ctx, med, last, now, fresh }: { ctx: AppCtx; med: Medication; last: DoseEvent | null; now: number; fresh: boolean }) {
  const ready = readiness(med.expires, now);
  const recent = !!last && now - last.givenAtMs < 86_400_000;
  const left = onHandLeft(med, ctx.snap.countedUses);
  return (
    <div className={`last-row ${fresh ? 'fresh' : ''}`} data-testid="card-last" key={last?.id ?? 'none'}>
      {recent && last && (
        <>
          <span className="ago-wrap">
            <BigAgo ms={now - last.givenAtMs} id={med.id} />
            {fresh && <DoneMark />}
          </span>
          <span className="who">
            <PersonChip name={last.caregiver_name} index={personIndex(ctx.snap.members, last.caregiver_id)} />
            <span>
              <span className="who-name">{last.caregiver_name}</span> · <span className="nw">{formatClock(last.givenAtMs)}</span>
            </span>
          </span>
        </>
      )}
      <span className={`ready ready-${ready.state}`} data-testid="card-ready" data-state={ready.state}>
        <Icon name={ready.state === 'ok' ? 'expiry' : 'notice'} />
        {ready.text}
      </span>
      <span className="label-plan" data-testid="card-place">
        <span className="plan-items">
          {ready.daysLeft != null && <span className="nw">{`In ${ready.daysLeft} ${ready.daysLeft === 1 ? 'day' : 'days'}`}</span>}
          <span className="with-ic">
            <Icon name="place" />
            {med.place ? (
              <span>
                Kept at <b>{med.place}</b>
              </span>
            ) : (
              'Place not set'
            )}
          </span>
          {left != null && (
            // How many are left there: amber at one or none, so someone knows to send more (tester 12-08).
            <span className={`with-ic nw${left <= 1 ? ' left-low' : ''}`} data-testid="card-left">
              <Icon name="onHand" />
              <span>
                <b>{left}</b> left
              </span>
            </span>
          )}
          {last && !recent && <span className="nw">Last used {shortDay(last.givenAtMs)}</span>}
        </span>
      </span>
    </div>
  );
}

/** "Dec 1". */
function shortDay(ms: number): string {
  return new Date(ms).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
}

/** Everything about one medicine that isn't needed to log a dose: the plan, a reminder, Edit. */
function MedDetails({
  ctx,
  med,
  doses,
  onEdit,
  onDone,
}: {
  ctx: AppCtx;
  med: Medication;
  doses: DoseEvent[];
  onEdit: () => void;
  onDone: () => void;
}) {
  const now = useNow();
  const [closing, close] = useExit(onDone);
  const sheetRef = useDialog<HTMLDivElement>(close);
  useSheetDismiss(sheetRef, close);
  const patient = ctx.snap.patients.find((p) => p.id === med.patient_id);
  const last = lastDose(doses, med.id);
  const next = nextPerPlan(med, doses, now);
  const daily = isDaily(med);
  const noPlan = med.interval_hours == null && med.max_doses_per_day == null && !daily;
  const asNeeded = med.schedule === 'as_needed';
  const due = !asNeeded && !!next && next <= now;
  const share =
    last && daily && next
      ? Math.min(1, Math.max(0, (now - last.givenAtMs) / Math.max(1, next - last.givenAtMs)))
      : last && med.interval_hours
        ? Math.min(1, (now - last.givenAtMs) / (med.interval_hours * 3_600_000))
        : null;
  const kid = childIndex(ctx.snap.patients, med.patient_id);
  const kidBadge = ctx.snap.patients.length > 1 && patient ? <ChildBadge name={patient.display_name} index={kid} /> : null;
  return (
    <div className="sheet-backdrop" data-state={closing ? 'closing' : 'open'} role="dialog" aria-modal="true" aria-label={`${med.name} details`}>
      <div className="sheet sheet-details" ref={sheetRef} tabIndex={-1} data-testid="med-sheet" style={{ ['--kid' as string]: `var(--p${kid})` }}>
        {/* The same mark and name as the card it came from, so the sheet reads as that medicine opened up. */}
        <div className="sheet-med-head">
          <MedIcon med={med} size="lg" />
          <div className="sheet-med-text">
            <p className="sheet-kicker">
              {kidBadge}
              {patient?.display_name ?? ''}
            </p>
            <h2 className="sheet-title">
              <span className="sheet-name">{med.name}</span>
              <span className="vh"> · </span>
              <span className="sheet-sub">
                {med.dose_amount}{'\u00a0'}{med.dose_unit}
                {med.strength ? ` · ${med.strength}` : ''}
              </span>
            </h2>
          </div>
        </div>
        {/* One fact per row, each led by its picture, on one surface: read down, not across a sentence. */}
        <ul className="info-list" data-testid="details-facts">
          {med.purpose && (
            <li className="info-row"><span className="info-ic"><Icon name="purpose" /></span><span className="info-v">{purposeText(med.purpose)}</span></li>
          )}
          {med.ingredient && (
            <li className="info-row"><span className="info-ic"><Icon name="ingredient" /></span><span className="info-v" data-testid="details-ingredient">{ingredientLabel(med.ingredient)}</span></li>
          )}
          {(med.emergency || med.expires) && (() => {
            const r = readiness(med.expires, now);
            return (
              <li className={`info-row ready-${r.state}`} data-testid="details-ready">
                <span className="info-ic"><Icon name={r.state === 'ok' ? 'expiry' : 'notice'} /></span>
                <span className="info-v">{r.text}</span>
              </li>
            );
          })()}
          {med.place && (
            <li className="info-row"><span className="info-ic"><Icon name="place" /></span><span className="info-v">Kept at {med.place}</span></li>
          )}
          {med.emergency && onHandLeft(med, ctx.snap.countedUses) != null && (() => {
            const left = onHandLeft(med, ctx.snap.countedUses)!;
            return (
              <li className={`info-row${left <= 1 ? ' due' : ''}`} data-testid="details-left">
                <span className="info-ic"><Icon name="onHand" /></span>
                <span className="info-v"><b>{left}</b> left</span>
              </li>
            );
          })()}
          {noPlan && !med.emergency && (
            <li className="info-row" data-testid="details-plan"><span className="info-ic"><Icon name={asNeeded ? 'asNeeded' : 'pending'} /></span><span className="info-v">{asNeeded ? 'Only when needed' : 'No schedule set'}</span></li>
          )}
          {daily && (
            <li className="info-row" data-testid="details-plan">
              <span className="info-ic"><Icon name="interval" /></span>
              <span className="info-v">Once a day, <span className="nw">{formatDailyTime(med.daily_at!)}</span></span>
            </li>
          )}
          {med.interval_hours != null && (
            <li className="info-row" data-testid="details-plan">
              <span className="info-ic"><Icon name={asNeeded ? 'tooSoon' : 'interval'} /></span>
              <span className="info-v">{asNeeded ? `At least ${med.interval_hours}\u00a0h apart` : `Every ${med.interval_hours}\u00a0h`}</span>
            </li>
          )}
          {med.max_doses_per_day != null && (
            <li className="info-row"><span className="info-ic"><Icon name="countLimit" /></span><span className="info-v">Up to {med.max_doses_per_day} in 24{'\u00a0'}h</span></li>
          )}
          {next && (!asNeeded || next > now) && (
            <li className={`info-row${due ? ' due' : ''}`}>
              <span className="info-ic"><Icon name="today" /></span>
              <span className="info-v">
                {asNeeded ? 'Not before' : 'Next'} <b className="nw">{clockWithDay(next, now)}</b>
                {share != null && (
                  <span className="info-track" aria-hidden>
                    <span className="gap-fill" style={{ ['--gap' as string]: share.toFixed(3) }} />
                  </span>
                )}
              </span>
            </li>
          )}
          {med.plan_note && (
            <li className="info-row"><span className="info-ic"><Icon name="note" /></span><span className="info-v">{med.plan_note}</span></li>
          )}
        </ul>
        {med.schedule === 'scheduled' && last && next && next > now && (
          <button className="remind" onClick={() => addReminder(ctx, med, last, next)} data-testid="remind-me">
            <BellIcon />
            {daily ? `Remind me daily at ${formatDailyTime(med.daily_at!)}` : `Remind me at ${clockWithDay(next, now)}`}
          </button>
        )}
        <div className="sheet-actions">
          {ctx.isManager && (
            <button className="btn btn-secondary btn-lg" onClick={onEdit} data-testid="edit-med">
              <Icon name="edit" />
              Edit medicine
            </button>
          )}
          <div className="sheet-row">
            <span />
            <button className="btn btn-ghost" onClick={close} data-testid="details-close">
              <Icon name="close" />
              Close
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

/** "6:18 PM", or "Yesterday 6:18 PM" / "Tue 6:18 PM" when it isn't today. */
function clockWithDay(ms: number, now: number): string {
  if (isSameLocalDay(ms, now)) return formatClock(ms);
  if (isSameLocalDay(ms, now - 86_400_000)) return `Yesterday ${formatClock(ms)}`;
  if (isSameLocalDay(ms, now + 86_400_000)) return `Tomorrow ${formatClock(ms)}`;
  return `${new Date(ms).toLocaleDateString('en-US', { weekday: 'short' })} ${formatClock(ms)}`;
}

function BellIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden className="bell">
      <path d="M6 16V11a6 6 0 1 1 12 0v5l1.5 2h-15z" />
      <path d="M10 20.5a2 2 0 0 0 4 0" />
    </svg>
  );
}

/**
 * Put a one-time reminder in the phone's own calendar for the plan time after the last dose.
 * Tied to the actual last dose (not a fixed clock), so a late dose moves the next reminder.
 */
function addReminder(ctx: AppCtx, med: Medication, last: DoseEvent, at: number) {
  const child = ctx.snap.patients.find((p) => p.id === med.patient_id)?.display_name ?? '';
  // Once a day rings every day at that time (one calendar entry, not one per dose).
  const daily = isDaily(med);
  const ics = buildIcs(
    {
      uid: daily ? `daily-${med.id}-${med.daily_at}` : `${last.id}-${med.id}`,
      startMs: at,
      title: `Plan time: ${med.name}${child ? ` for ${child}` : ''}`,
      description: daily
        ? `Your plan: once a day at ${formatDailyTime(med.daily_at!)}. Before giving, open Oh Right! to check nobody gave it today.`
        : `Your plan: every ${med.interval_hours} h. Last logged at ${formatClock(last.givenAtMs)} by ${last.caregiver_name}. Before giving, open Oh Right! to check nobody gave it since.`,
      url: `${location.origin}/home`,
      ...(daily ? { rrule: 'FREQ=DAILY' } : {}),
    },
    Date.now(),
  );
  const url = URL.createObjectURL(new Blob([ics], { type: 'text/calendar;charset=utf-8' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = 'oh-right-reminder.ics';
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
  ctx.showToast({ key: Date.now(), text: `Open the file to add it to your calendar. It rings ${daily ? 'every day ' : ''}at ${formatClock(at)}.` });
}

/** Whether each card's plan time had passed when last drawn, so only the moment it passes is marked. */
const lastDue = new Map<string, boolean>();
const dueAt = new Map<string, number>();
function turnedDue(id: string, due: boolean): boolean {
  const before = lastDue.get(id);
  lastDue.set(id, due);
  if (before === false && due) dueAt.set(id, Date.now());
  if (!due) dueAt.delete(id);
  const at = dueAt.get(id);
  return at != null && Date.now() - at < 2500;
}

/** What each record's status was when last drawn, so only a change seen live (an undo, a put-back) animates. */
const lastStatus = new Map<string, DoseEvent['status']>();
function statusTurned(d: DoseEvent): boolean {
  const before = lastStatus.get(d.id);
  lastStatus.set(d.id, d.status);
  if (before != null && before !== d.status) turnedAt.set(d.id, Date.now());
  const at = turnedAt.get(d.id);
  return at != null && Date.now() - at < 1500;
}
const turnedAt = new Map<string, number>();

function Timeline({ ctx, doses, now }: { ctx: AppCtx; doses: DoseEvent[]; now: number }) {
  const [open, setOpen] = useState<string | null>(null);
  const [moving, setMoving] = useState<DoseEvent | null>(null);
  const today = doses.filter((d) => d.givenAtMs >= startOfLocalDay(now));
  // A record whose amount isn't the medicine's saved dose: its amount shows in amber.
  const differs = (d: DoseEvent) => {
    const m = ctx.snap.medications.find((x) => x.id === d.medication_id);
    return !!m && (m.dose_amount !== d.dose_amount || m.dose_unit !== d.dose_unit);
  };
  // When each record first appeared here. Records already on screen when it opened count as old,
  // so only ones that arrive later get the short "new" glow (kept while re-renders happen).
  const firstSeen = useRef<Map<string, number> | null>(null);
  if (firstSeen.current === null) firstSeen.current = new Map(doses.map((d) => [d.id, 0]));
  for (const d of doses) if (!firstSeen.current.has(d.id)) firstSeen.current.set(d.id, Date.now());
  const isNew = (id: string) => Date.now() - (firstSeen.current!.get(id) ?? 0) < 2500;
  const offline = ctx.conn === 'offline';

  return (
    <section className="timeline">
      <div className="tl-head">
        <h2>Today</h2>
      </div>
      {today.length === 0 && <p className="muted">Nothing logged today.</p>}
      <ul data-testid="timeline">
        {today.map((d) => {
          const canUndo = ctx.isManager && d.status === 'given';
          // Moving a record's time: managers, records from the last day that have reached the server.
          const canMove = canUndo && !d.pending && now - d.givenAtMs < TIME_CHANGE_WINDOW_MS;
          // An undo by mistake can be put back the same way, within the same day window.
          const canRestore = ctx.isManager && d.status === 'undone' && !d.pending && now - d.givenAtMs < TIME_CHANGE_WINDOW_MS;
          const canAct = canUndo || canRestore;
          const turned = statusTurned(d);
          return (
            <li
              key={d.id}
              className={`tl-item ${d.status === 'undone' ? 'undone' : ''} ${turned ? `turned-${d.status}` : ''} ${
                isNew(d.id) ? (d.caregiver_id === ctx.user.uid ? 'tl-mine-new' : 'tl-remote-new') : ''
              }`}
              data-testid="timeline-item"
              data-dose-id={d.id}
              data-status={d.status}
              data-source={d.source}
              onClick={() => canAct && setOpen(open === d.id ? null : d.id)}
              onContextMenu={(e) => {
                // Long-press on phones opens the context menu: use it to reveal Undo.
                if (canAct) {
                  e.preventDefault();
                  setOpen(d.id);
                }
              }}
            >
              <div className="tl-main">
                <span className="tl-time">{formatClock(d.givenAtMs)}</span>
                <span className="tl-what">
                  {/* Drawn beside the name under the medicine (CSS), but first in reading order: "Amoxicillin 5 mL · Dad". */}
                  <PersonChip name={d.caregiver_name} index={personIndex(ctx.snap.members, d.caregiver_id)} />
                  <span className="tl-text">
                    <span className="tl-med">{d.medication_name}</span>{' '}
                    <span className={`nw tl-dose${differs(d) ? ' tl-dose-diff' : ''}`}>{`${d.dose_amount} ${d.dose_unit}`}</span>
                    <span className="vh"> · </span>
                    <span className="tl-who">
                      {d.caregiver_name}
                      {/* Logged in the app is the usual case: only a sticker or QR code is worth a word. */}
                      {d.source !== 'button' && (
                        <span className="tl-src-inline">
                          {' · '}
                          <Icon name={d.source === 'nfc' ? 'nfc' : 'qr'} />
                          {sourceLabel[d.source] ?? d.source}
                        </span>
                      )}
                    </span>
                  </span>
                </span>
                {/* Visible, so nobody has to know that the row can be tapped (tester: "I missed Undo"). */}
                {canAct && (
                  <button
                    className="icon-btn tl-more"
                    aria-label={`${canUndo ? 'Undo or change' : 'Put back'} ${d.medication_name} at ${formatClock(d.givenAtMs)}`}
                    aria-expanded={open === d.id}
                    onClick={(e) => {
                      e.stopPropagation();
                      setOpen(open === d.id ? null : d.id);
                    }}
                    data-testid="record-more"
                  >
                    <Icon name="more" className={open === d.id ? 'turned' : ''} />
                  </button>
                )}
              </div>
              {d.note && (
                <span className="tl-note" data-testid="dose-note-shown">
                  <Icon name="note" />
                  <span>“{d.note}”</span>
                </span>
              )}
              {d.pending && (
                <span className="tag tag-pending" data-testid="pending-tag">
                  {offline ? 'Waiting to send' : 'Sending'}
                </span>
              )}
              {d.status === 'undone' && (
                <span className="tl-undone" data-testid="undone-by">
                  Undone by {d.undone_by_name ?? 'someone'}
                </span>
              )}
              {d.status === 'given' && d.restoredAtMs != null && (
                <span className="tl-undone" data-testid="restored-by">
                  Undone by {d.undone_by_name ?? 'someone'}, put back by {d.restored_by_name ?? 'someone'}
                </span>
              )}
              {d.status === 'given' && d.timeChangedAtMs != null && d.givenAtBeforeMs != null && (
                <span className="tl-undone" data-testid="time-changed-by">
                  Time changed by {d.time_changed_by_name ?? 'someone'}, was <span className="nw">{formatClock(d.givenAtBeforeMs)}</span>
                </span>
              )}
              <Fold open={open === d.id && canAct} className="tl-fold">
                {canRestore && (
                  <div className="tl-actions">
                    <button
                      className="btn btn-secondary"
                      onClick={(e) => {
                        e.stopPropagation();
                        restoreDose(ctx.snap.group!.id, d.id, ctx.me.display_name, console.error);
                        setOpen(null);
                      }}
                      data-testid="restore-item"
                    >
                      <Icon name="undo" />
                      Put back
                    </button>
                  </div>
                )}
              {canUndo && (
                <div className="tl-actions">
                  {canMove && (
                    <button
                      className="btn btn-secondary"
                      onClick={(e) => {
                        e.stopPropagation();
                        setMoving(d);
                        setOpen(null);
                      }}
                      data-testid="change-time-item"
                    >
                      <Icon name="today" />
                      Change time
                    </button>
                  )}
                  <button
                    className="btn btn-danger-soft"
                    onClick={(e) => {
                      e.stopPropagation();
                      undoDose(ctx.snap.group!.id, d.id, ctx.me.display_name, console.error);
                      setOpen(null);
                    }}
                    data-testid="undo-item"
                  >
                    <Icon name="undo" />
                    Undo this record
                  </button>
                </div>
              )}
              </Fold>
            </li>
          );
        })}
      </ul>
      {moving && <ChangeDoseTime ctx={ctx} dose={moving} onDone={() => setMoving(null)} />}
    </section>
  );
}
