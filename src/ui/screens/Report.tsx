import { useEffect, useMemo, useState } from 'react';
import type { DoseEvent } from '../../domain/types';
import { dedupeEvents } from '../../domain/notices';
import { buildReport, type MedReport } from '../../domain/report';
import { planDiffs } from '../../domain/plan';
import { formatClock, startOfLocalDay } from '../../domain/time';
import { MAX_REPORT_RECORDS, fetchDoses } from '../../data/repo';
import { clock } from '../../data/clock';
import type { AppCtx } from '../App';
import { Header, PersonChip, personIndex } from '../components/Common';

const RANGES = [
  { key: '7', label: '7 days', days: 7 },
  { key: '14', label: '14 days', days: 14 },
  { key: '30', label: '30 days', days: 30 },
  { key: 'all', label: 'All', days: null },
] as const;
type RangeKey = (typeof RANGES)[number]['key'];

const sourceLabel = { button: 'App', nfc: 'Sticker', qr: 'QR code' } as const;
const dayFmt = (ms: number) => new Date(ms).toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' });
const shortDay = (ms: number) => new Date(ms).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
const hours = (h: number) => `${Math.round(h * 10) / 10} h`;

function planLine(r: MedReport): string {
  const m = r.med;
  const parts = [`${m.dose_amount} ${m.dose_unit}`];
  if (m.interval_hours != null) parts.push(`every ${m.interval_hours} h`);
  if (m.max_doses_per_day != null) parts.push(`up to ${m.max_doses_per_day} a day`);
  if (m.schedule === 'scheduled') parts.push('at set times');
  if (m.schedule === 'as_needed') parts.push('only when needed');
  return parts.join(' · ');
}

/**
 * History and a report to show a pharmacist or doctor: a medication administration record
 * (what, how much, when, by whom) plus a short summary per medicine. Facts only.
 */
export function Report({ ctx }: { ctx: AppCtx }) {
  const { snap } = ctx;
  const gid = snap.group!.id;
  const withMeds = snap.patients.filter((p) => snap.medications.some((m) => m.patient_id === p.id));
  const [chosenPatient, setPatientId] = useState('');
  // The group's children can arrive after this screen opens (e.g. a refresh on /report).
  const patientId = withMeds.some((p) => p.id === chosenPatient) ? chosenPatient : (withMeds[0]?.id ?? '');
  const [range, setRange] = useState<RangeKey>('7');
  const [fetched, setFetched] = useState<DoseEvent[] | null>(null);
  const [truncated, setTruncated] = useState(false);
  const [failed, setFailed] = useState(false);
  const now = clock.now();
  const r = RANGES.find((x) => x.key === range)!;
  const fromMs = r.days == null ? null : startOfLocalDay(now) - (r.days - 1) * 86_400_000;

  useEffect(() => {
    let live = true;
    setFetched(null);
    setFailed(false);
    setTruncated(false);
    fetchDoses(gid, fromMs)
      .then((d) => {
        if (!live) return;
        setFetched(d.events);
        setTruncated(d.truncated);
      })
      .catch((e) => {
        console.error(e);
        if (live) setFailed(true);
      });
    return () => {
      live = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [gid, range]);

  const patient = snap.patients.find((p) => p.id === patientId);
  const events = useMemo(
    () => mergeLive(fetched ?? [], snap.doses).filter((e) => e.patient_id === patientId && (fromMs == null || e.givenAtMs >= fromMs)),
    [fetched, snap.doses, patientId, fromMs],
  );
  const start = fromMs ?? (events.length ? startOfLocalDay(events[events.length - 1].givenAtMs) : startOfLocalDay(now));
  const meds = snap.medications.filter((m) => m.patient_id === patientId);
  const reports = buildReport(meds, events, start, now);
  const madeAt = `${dayFmt(now)}, ${formatClock(now)}`;
  const rangeText = `${dayFmt(start)} to ${dayFmt(now)}`;
  const byDay = groupByDay(events);

  function shareText(): string {
    const lines = [`${patient?.display_name ?? ''}: medicine record`, rangeText, `Logged by caregivers in Oh Right! Not a medical record.`, ''];
    for (const rep of reports) {
      lines.push(`${rep.med.name} (${planLine(rep)})`);
      lines.push(`  ${rep.given.length} doses on ${rep.daysWithDose} of ${rep.days.length} days`);
      if (rep.longGaps?.length) lines.push(`  Gaps longer than plan: ${rep.longGaps.length}`);
      if (rep.daysOverLimit?.length) lines.push(`  Days over daily limit: ${rep.daysOverLimit.length}`);
      const c = rep.med.last_change;
      if (c) for (const d of planDiffs(c.from, rep.med)) lines.push(`  Changed ${dayFmt(c.atMs)} by ${c.by_name}: ${d.what.toLowerCase()} was ${d.from}`);
    }
    lines.push('');
    for (const [day, list] of byDay) {
      lines.push(dayFmt(day));
      for (const e of [...list].reverse())
        lines.push(
          `  ${formatClock(e.givenAtMs)}  ${e.medication_name} ${e.dose_amount} ${e.dose_unit}  ${e.caregiver_name}${e.status === 'undone' ? ' (undone)' : ''}`,
        );
    }
    return lines.join('\n');
  }

  async function share() {
    const text = shareText();
    const nav = navigator as Navigator & { share?: (d: { title: string; text: string }) => Promise<void> };
    try {
      if (nav.share) await nav.share({ title: 'Medicine record', text });
      else {
        await navigator.clipboard.writeText(text);
        ctx.showToast({ key: Date.now(), text: 'Copied. Paste it into a message or email.' });
      }
    } catch {
      /* the person closed the share sheet */
    }
  }

  return (
    <main className="page report-page">
      <Header title="History & report" back="/home" conn={ctx.conn} />

      <div className="report-controls no-print">
        {withMeds.length > 1 && (
          <div className="chips" role="radiogroup" aria-label="Child">
            {withMeds.map((p) => (
              <button key={p.id} role="radio" aria-checked={p.id === patientId} className={`chip-btn ${p.id === patientId ? 'on' : ''}`} onClick={() => setPatientId(p.id)}>
                {p.display_name}
              </button>
            ))}
          </div>
        )}
        <div className="chips chips-range" role="radiogroup" aria-label="Time range">
          {RANGES.map((x) => (
            <button
              key={x.key}
              role="radio"
              aria-checked={x.key === range}
              className={`chip-btn ${x.key === range ? 'on' : ''}`}
              onClick={() => setRange(x.key)}
              data-testid={`range-${x.key}`}
            >
              {x.label}
            </button>
          ))}
        </div>
      </div>

      <section className="report-print" data-testid="report" aria-busy={fetched == null && !failed}>
        <div className="report-head">
          <h1>{patient?.display_name ?? ''}: medicine record</h1>
          <p className="report-range">{rangeText}</p>
          <p className="muted small">
            Logged by caregivers in Oh Right! on {madeAt}. Not a medical record. Doses and schedules are as the caregivers
            entered them.
          </p>
        </div>
        {failed && <p className="notice">Couldn't load older records. Showing what this phone has.</p>}
        {truncated && (
          <p className="notice" data-testid="report-truncated">
            Too many records to show at once. This shows the newest {MAX_REPORT_RECORDS.toLocaleString('en-US')}. Choose a
            shorter time for a complete report.
          </p>
        )}

        {reports.map((rep) => (
          <MedSummary key={rep.med.id} ctx={ctx} rep={rep} />
        ))}

        <h2 className="report-h2">All records</h2>
        {byDay.length === 0 && <p className="muted">No records in this time.</p>}
        {byDay.map(([day, list]) => (
          <div key={day} className="report-day">
            <h3>{dayFmt(day)}</h3>
            <table className="mar" data-testid="report-day">
              <thead>
                <tr>
                  <th scope="col">Time</th>
                  <th scope="col">Medicine</th>
                  <th scope="col">Dose</th>
                  <th scope="col">By</th>
                  <th scope="col">How</th>
                </tr>
              </thead>
              <tbody>
                {[...list].reverse().map((e) => (
                  <tr key={e.id} className={e.status === 'undone' ? 'undone' : ''} data-testid="report-row" data-status={e.status}>
                    <td className="mar-time">{formatClock(e.givenAtMs)}</td>
                    <td>
                      {e.medication_name}
                      {e.status === 'undone' && <span className="mar-undone"> Undone by {e.undone_by_name ?? 'someone'}</span>}
                    </td>
                    <td className="mar-dose">
                      {e.dose_amount} {e.dose_unit}
                    </td>
                    <td>{e.caregiver_name}</td>
                    <td className="mar-src">{sourceLabel[e.source] ?? e.source}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ))}
      </section>

      <div className="report-actions no-print">
        <button className="btn btn-primary btn-lg" onClick={() => window.print()} data-testid="print-report">
          Print or save as PDF
        </button>
        <button className="btn btn-outline" onClick={share} data-testid="share-report">
          Share as text
        </button>
      </div>
    </main>
  );
}

/** The live copy of a record (e.g. one undone since the report loaded) wins over the fetched one. */
function mergeLive(fetched: DoseEvent[], live: DoseEvent[]): DoseEvent[] {
  const byId = new Map(fetched.map((e) => [e.id, e]));
  for (const e of dedupeEvents(live)) byId.set(e.id, e);
  return [...byId.values()].sort((a, b) => b.givenAtMs - a.givenAtMs);
}

const hourTicks = [
  [0, '12a'],
  [6, '6a'],
  [12, 'Noon'],
  [18, '6p'],
  [24, '12a'],
] as const;

/**
 * When in the day each dose was given, one row per day, coloured by who gave it (the "Given by"
 * chips are the legend). A pharmacist reads spacing and night doses at a glance.
 */
function DoseTimes({ ctx, rep }: { ctx: AppCtx; rep: MedReport }) {
  const rows = [...rep.days].reverse(); // newest first, like the records below
  return (
    <figure className="chart" data-testid="chart-times">
      <figcaption className="chart-title">Dose times</figcaption>
      <div className="times" role="img" aria-label={`Dose times for ${rep.med.name}, by day. Listed in All records below.`}>
        {rows.map((d) => {
          const doses = rep.given.filter((e) => startOfLocalDay(e.givenAtMs) === d.dayMs);
          return (
            <div key={d.dayMs} className="times-row">
              <span className="times-day">{shortDay(d.dayMs)}</span>
              <span className="times-track">
                {[6, 12, 18].map((h) => (
                  <span key={h} className="times-grid" style={{ left: `${(h / 24) * 100}%` }} />
                ))}
                {doses.map((e) => {
                  const h = (e.givenAtMs - d.dayMs) / 3_600_000;
                  return (
                    <span
                      key={e.id}
                      className={`times-dot chip-${personIndex(ctx.snap.members, e.caregiver_id)}`}
                      style={{ left: `${(h / 24) * 100}%` }}
                      title={`${formatClock(e.givenAtMs)} · ${e.dose_amount} ${e.dose_unit} · ${e.caregiver_name}`}
                    />
                  );
                })}
              </span>
            </div>
          );
        })}
        <div className="times-row times-axis" aria-hidden>
          <span className="times-day" />
          <span className="times-track">
            {hourTicks.map(([h, l]) => (
              <span key={h} className="times-tick" style={{ left: `${(h / 24) * 100}%` }}>
                {l}
              </span>
            ))}
          </span>
        </div>
      </div>
    </figure>
  );
}

/** Hours between one dose and the next, against the plan interval (dashed). Last 30 gaps. */
function GapChart({ rep }: { rep: MedReport }) {
  const plan = rep.med.interval_hours!;
  const gaps = rep.given.slice(1).map((e, i) => ({ id: e.id, at: e.givenAtMs, from: rep.given[i].givenAtMs, h: (e.givenAtMs - rep.given[i].givenAtMs) / 3_600_000 }));
  const shown = gaps.slice(-30);
  const top = Math.max(plan * 1.5, ...shown.map((g) => g.h));
  const longest = shown.reduce((a, b) => (b.h > a.h ? b : a));
  return (
    <figure className="chart" data-testid="chart-gaps">
      <figcaption className="chart-title">Hours between doses</figcaption>
      <div className="gaps" role="img" aria-label={`Hours between doses: ${shown.map((g) => hours(g.h)).join(', ')}. Plan: every ${plan} h.`}>
        <div className="gaps-bars" style={{ ['--n' as string]: shown.length }}>
          {shown.map((g) => (
            <div key={g.id} className="gaps-col" title={`${dayFmt(g.from)} ${formatClock(g.from)} to ${formatClock(g.at)}: ${hours(g.h)}`}>
              {g === longest && (
                <span className="gaps-label" style={{ bottom: `calc(${(g.h / top) * 100}% + 2px)` }}>
                  {hours(g.h)}
                </span>
              )}
              <div className={`gaps-bar ${g.h * 3_600_000 > plan * 3_600_000 + 3_600_000 ? 'long' : ''}`} style={{ height: `${(g.h / top) * 100}%` }} />
            </div>
          ))}
          <div className="gaps-plan" style={{ bottom: `${(plan / top) * 100}%` }} />
        </div>
        <div className="daychart-axis" aria-hidden>
          <span>Earlier</span>
          <span>Latest</span>
        </div>
        <p className="chart-legend">
          <span className="lg-dash" aria-hidden /> Your plan, {plan} h <span className="lg-amber" aria-hidden /> More than 1 h past plan
        </p>
      </div>
    </figure>
  );
}

function groupByDay(events: DoseEvent[]): Array<[number, DoseEvent[]]> {
  const m = new Map<number, DoseEvent[]>();
  for (const e of events) {
    const d = startOfLocalDay(e.givenAtMs);
    if (!m.has(d)) m.set(d, []);
    m.get(d)!.push(e);
  }
  return [...m.entries()].sort((a, b) => b[0] - a[0]);
}

function MedSummary({ ctx, rep }: { ctx: AppCtx; rep: MedReport }) {
  const peak = Math.max(1, ...rep.days.map((d) => d.count), rep.med.max_doses_per_day ?? 0);
  const showChart = rep.days.length <= 31;
  const longest = rep.longGaps?.length ? rep.longGaps.reduce((a, b) => (b.hours > a.hours ? b : a)) : null;
  return (
    <article className="label report-med" data-testid={`report-med-${rep.med.name}`}>
      <div className="label-head">
        <h2 className="label-name">{rep.med.name}</h2>
        <span className="label-dose">{rep.med.archived ? 'Hidden' : ''}</span>
      </div>
      <div className="label-body">
        <p className="report-plan">Plan entered: {planLine(rep)}</p>
        {rep.med.plan_note && <p className="muted small">Note: {rep.med.plan_note}</p>}
        {rep.med.last_change && planDiffs(rep.med.last_change.from, rep.med).length > 0 && (
          <p className="muted small" data-testid="report-plan-change">
            Plan changed {dayFmt(rep.med.last_change.atMs)} {formatClock(rep.med.last_change.atMs)} by {rep.med.last_change.by_name}:{' '}
            {planDiffs(rep.med.last_change.from, rep.med)
              .map((d) => `${d.what.toLowerCase()} was ${d.from}`)
              .join(', ')}
            . Each record shows the dose actually logged.
          </p>
        )}
        <div className="stats">
          <div className="stat">
            <span className="stat-n" data-testid="stat-doses">
              {rep.given.length}
            </span>
            <span className="stat-l">doses given</span>
          </div>
          <div className="stat">
            <span className="stat-n">
              {rep.daysWithDose}
              <small>/{rep.days.length}</small>
            </span>
            <span className="stat-l">days with a dose</span>
          </div>
          {rep.longGaps && (
            <div className="stat">
              <span className="stat-n" data-testid="stat-gaps">
                {rep.longGaps.length}
              </span>
              <span className="stat-l">gaps longer than plan</span>
            </div>
          )}
          {rep.daysOverLimit && (
            <div className="stat">
              <span className="stat-n" data-testid="stat-over">
                {rep.daysOverLimit.length}
              </span>
              <span className="stat-l">days over daily limit</span>
            </div>
          )}
        </div>

        {rep.given.length > 0 && rep.days.length <= 14 && <DoseTimes ctx={ctx} rep={rep} />}
        {rep.med.schedule === 'scheduled' && rep.med.interval_hours != null && rep.given.length > 1 && <GapChart rep={rep} />}

        {showChart && rep.med.schedule !== 'scheduled' && (
          <div className="daychart" role="img" aria-label={`Doses per day: ${rep.days.map((d) => `${shortDay(d.dayMs)} ${d.count}`).join(', ')}`}>
            <div className="daychart-bars" style={{ ['--n' as string]: rep.days.length }}>
              {rep.days.map((d) => (
                <div key={d.dayMs} className="daychart-col" title={`${dayFmt(d.dayMs)}: ${d.count} ${d.count === 1 ? 'dose' : 'doses'}`}>
                  <div
                    className={`daychart-bar ${rep.daysOverLimit?.includes(d.dayMs) ? 'over' : ''} ${d.count === 0 ? 'zero' : ''}`}
                    style={{ height: `${(d.count / peak) * 100}%` }}
                  />
                </div>
              ))}
              {rep.med.max_doses_per_day != null && (
                <div className="daychart-limit" style={{ bottom: `${(rep.med.max_doses_per_day / peak) * 100}%` }}>
                  <span>limit {rep.med.max_doses_per_day}</span>
                </div>
              )}
            </div>
            <div className="daychart-axis" aria-hidden>
              <span>{shortDay(rep.days[0].dayMs)}</span>
              <span>Doses per day · most {Math.max(0, ...rep.days.map((d) => d.count))}</span>
              <span>{shortDay(rep.days[rep.days.length - 1].dayMs)}</span>
            </div>
          </div>
        )}

        {rep.byPerson.length > 0 && (
          <p className="report-people">
            Given by{' '}
            {rep.byPerson.map((p) => (
              <span key={p.id} className="report-person">
                <PersonChip name={p.name} index={personIndex(ctx.snap.members, p.id)} />
                {p.name} {p.count}
              </span>
            ))}
          </p>
        )}
        {longest && (
          <p className="report-gap" data-testid="report-gap">
            Longest gap: {hours(longest.hours)}, {dayFmt(longest.afterMs)} {formatClock(longest.afterMs)} to{' '}
            {formatClock(longest.untilMs)}. Plan: every {rep.med.interval_hours} h.
          </p>
        )}
        {rep.undone > 0 && <p className="muted small">{rep.undone} record(s) were undone and are not counted.</p>}
      </div>
    </article>
  );
}
