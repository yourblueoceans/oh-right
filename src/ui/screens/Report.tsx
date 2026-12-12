import { purposeText } from '../../domain/use';
import { HowItWorksButton } from '../components/HowItWorks';
import React, { useEffect, useMemo, useState } from 'react';
import type { DoseEvent } from '../../domain/types';
import { dedupeEvents, isDaily } from '../../domain/notices';
import { buildReport, type MedReport } from '../../domain/report';
import { planDiffs } from '../../domain/plan';
import { formatClock, formatDailyTime, startOfLocalDay } from '../../domain/time';
import { MAX_REPORT_RECORDS, TIME_CHANGE_WINDOW_MS, fetchDoses, restoreDose, undoDose } from '../../data/repo';
import { clock } from '../../data/clock';
import type { AppCtx } from '../App';
import { dayClock, schoolYearLabel, yearList, yearsWithItems, type Handoff } from '../../domain/handoff';
import { Fold, PageHead, FoldChev, PersonChip, childIndex, personIndex } from '../components/Common';
import { Icon, MedIcon } from '../components/Icon';
import { formatExpiry } from '../../domain/ready';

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
  if (isDaily(m)) parts.push(`once a day at ${formatDailyTime(m.daily_at!)}`);
  if (m.interval_hours != null) parts.push(`every ${m.interval_hours} h`);
  if (m.max_doses_per_day != null) parts.push(`up to ${m.max_doses_per_day} in 24 h`);
  if (m.schedule === 'scheduled' && !isDaily(m)) parts.push('at set times');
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
      if (rep.med.purpose) lines.push(`  ${purposeText(rep.med.purpose)}`);
      lines.push(`  ${rep.given.length} doses on ${rep.daysWithDose} of ${rep.days.length} days`);
      if (rep.longGaps?.length) lines.push(`  Gaps longer than plan: ${rep.longGaps.length}`);
      if (rep.daysOverLimit?.length) lines.push(`  Days over daily limit: ${rep.daysOverLimit.length}`);
      const c = rep.med.last_change;
      if (c) for (const d of planDiffs(c.from, rep.med)) lines.push(`  Changed ${dayFmt(c.atMs)} by ${c.by_name}: ${d.what.toLowerCase()} was ${d.from}`);
    }
    for (const year of yearsWithItems(snap.handoffs, patientId)) {
      lines.push('', `School handoff, ${schoolYearLabel(year)} school year`);
      for (const h of yearList(snap.handoffs, patientId, year))
        lines.push(h.handed ? `  ${h.label}: ${h.handed.to} took it, ${dayClock(h.handed.atMs)}, from ${h.handed.by_name}` : `  ${h.label}: not handed over`);
    }
    lines.push('');
    for (const [day, list] of byDay) {
      lines.push(dayFmt(day));
      for (const e of [...list].reverse())
        lines.push(
          `  ${formatClock(e.givenAtMs)}  ${e.medication_name} ${e.dose_amount} ${e.dose_unit}  ${e.caregiver_name}${e.status === 'undone' ? ' (undone)' : ''}${timeNote(e) ? ` (${timeNote(e)})` : ''}${e.note ? `\n    Note: ${e.note}` : ''}`,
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
      <PageHead
        className="no-print"
        team={snap.group!.name}
        title="History"
        help={<HowItWorksButton tab="history" />}
        conn={ctx.conn}
      />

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
          <h2 className="report-title">{patient?.display_name ?? ''}: medicine record</h2>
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

        <SchoolHandoff handoffs={snap.handoffs} patientId={patientId} />

        <h2 className="report-h2">All records</h2>
        {byDay.length === 0 && <p className="muted">No records in this time.</p>}
        {byDay.map(([day, list], i) => (
          <ReportDay key={day} day={day} count={list.length} firstOpen={i === 0}>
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
                      {e.status === 'given' && e.restoredAtMs != null && (
                        <span className="mar-undone">
                          {' '}
                          Undone by {e.undone_by_name ?? 'someone'}, put back by {e.restored_by_name ?? 'someone'}
                        </span>
                      )}
                      {timeNote(e) && <span className="mar-undone"> {timeNote(e)}</span>}
                      {e.note && <span className="mar-note">“{e.note}”</span>}
                      {/* Missed the Undo on the toast? Managers can still undo, or put back, a record from the last day. */}
                      {ctx.isManager && !e.pending && clock.now() - e.givenAtMs < TIME_CHANGE_WINDOW_MS && (
                        <button
                          className="link-btn mar-act no-print"
                          onClick={() =>
                            e.status === 'given'
                              ? undoDose(snap.group!.id, e.id, ctx.me.display_name, console.error)
                              : restoreDose(snap.group!.id, e.id, ctx.me.display_name, console.error)
                          }
                          data-testid={e.status === 'given' ? 'report-undo' : 'report-restore'}
                        >
                          <Icon name="undo" />
                          {e.status === 'given' ? 'Undo' : 'Put back'}
                        </button>
                      )}
                    </td>
                    <td className="mar-dose">
                      {e.dose_amount} {e.dose_unit}
                    </td>
                    <td>
                      <span className="fact fact-who">
                        <PersonChip name={e.caregiver_name} index={personIndex(snap.members, e.caregiver_id)} />
                        {e.caregiver_name}
                      </span>
                    </td>
                    <td className="mar-src">
                      <span className="fact">
                        <Icon name={e.source === 'nfc' ? 'nfc' : e.source === 'qr' ? 'qr' : 'phone'} />
                        {sourceLabel[e.source] ?? e.source}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </ReportDay>
        ))}
      </section>

      <div className="report-actions no-print">
        <button className="btn btn-primary btn-lg" onClick={() => window.print()} data-testid="print-report">
          <Icon name="print" />
          Print or save as PDF
        </button>
        <button className="btn btn-outline" onClick={share} data-testid="share-report">
          <Icon name="share" />
          Share as text
        </button>
      </div>
    </main>
  );
}

/** One day of records. The newest day starts open; older days fold to their date and count. */
function ReportDay({ day, count, firstOpen, children }: { day: number; count: number; firstOpen: boolean; children: React.ReactNode }) {
  const [open, setOpen] = useState(firstOpen);
  return (
    <div className="report-day">
      <h3 className="day-h">
        <button className="day-head" aria-expanded={open} aria-controls={`day-${day}`} onClick={() => setOpen(!open)} data-testid="report-day-toggle">
          <span>{dayFmt(day)}</span>
          <span className="day-count">
            {count} {count === 1 ? 'record' : 'records'}
          </span>
          <FoldChev open={open} />
        </button>
      </h3>
      <Fold open={open} id={`day-${day}`} className="fold-body">
        {children}
      </Fold>
    </div>
  );
}

/** The live copy of a record (e.g. one undone since the report loaded) wins over the fetched one. */
/** School handoff, every school year with items, newest first: the record to show the school. */
function SchoolHandoff({ handoffs, patientId }: { handoffs: Handoff[]; patientId: string }) {
  const years = yearsWithItems(handoffs, patientId);
  if (years.length === 0) return null;
  return (
    <>
      {years.map((year) => (
        <div key={year} className="report-day" data-testid="report-handoff">
          <h2 className="report-h2">School handoff, {schoolYearLabel(year)}</h2>
          <ul className="report-handoff">
            {yearList(handoffs, patientId, year).map((h) => (
              <li key={h.id} data-testid="report-handoff-row">
                <span className="report-handoff-what">{h.label}</span>
                {h.handed ? (
                  <span className="facts-row">
                    <span className="fact fact-ok">
                      <Icon name="given" />
                      <span>
                        <b>{h.handed.to}</b> took it
                      </span>
                    </span>
                    <span className="fact">
                      <Icon name="today" />
                      {dayClock(h.handed.atMs)}
                    </span>
                    <span className="fact">
                      <Icon name="send" />
                      From {h.handed.by_name}
                    </span>
                  </span>
                ) : (
                  <span className="facts-row">
                    <span className="fact">
                      <Icon name="pending" />
                      Not handed over
                    </span>
                  </span>
                )}
              </li>
            ))}
          </ul>
        </div>
      ))}
    </>
  );
}

function mergeLive(fetched: DoseEvent[], live: DoseEvent[]): DoseEvent[] {
  const byId = new Map(fetched.map((e) => [e.id, e]));
  for (const e of dedupeEvents(live)) byId.set(e.id, e);
  return [...byId.values()].sort((a, b) => b.givenAtMs - a.givenAtMs);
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

/*
 * Charts share one frame: a left gutter for labels and the plot to its right, so the three
 * charts' plot areas line up under each other and with the card's text.
 */
function Chart({
  title,
  keyText,
  label,
  testId,
  y,
  x,
  height,
  children,
}: {
  title: string;
  keyText?: React.ReactNode;
  label: string;
  testId: string;
  y: Array<{ at: number; text: string }>;
  x: Array<{ at: number; text: string }>;
  height: number;
  children: React.ReactNode;
}) {
  return (
    <figure className="chart" data-testid={testId}>
      <div className="chart-head">
        <figcaption className="chart-title">{title}</figcaption>
        {keyText && <span className="chart-key">{keyText}</span>}
      </div>
      <div className="plot" role="img" aria-label={label}>
        <div className="plot-y" aria-hidden style={{ height }}>
          {y.map((t) => (
            <span key={t.text + t.at} style={{ bottom: `${t.at * 100}%` }}>
              {t.text}
            </span>
          ))}
        </div>
        <div className="plot-area" style={{ height }}>
          {children}
        </div>
        <span />
        <div className="plot-x" aria-hidden>
          {x.map((t, i) => (
            <span key={t.text + i} className={i === 0 ? 'first' : i === x.length - 1 ? 'last' : ''} style={{ left: `${t.at * 100}%` }}>
              {t.text}
            </span>
          ))}
        </div>
      </div>
    </figure>
  );
}

const hourTicks = [
  { at: 0, text: '12a' },
  { at: 0.25, text: '6a' },
  { at: 0.5, text: 'Noon' },
  { at: 0.75, text: '6p' },
  { at: 1, text: '12a' },
];

/** When in the day each dose was given, one row per day, coloured by who gave it. */
function DoseTimes({ ctx, rep }: { ctx: AppCtx; rep: MedReport }) {
  const rows = [...rep.days].reverse(); // newest first, like the records below
  const rowH = 24;
  return (
    <Chart
      title="Dose times"
      keyText="Dot color = who gave it"
      label={`Dose times for ${rep.med.name}, one row per day. Every record is listed under All records.`}
      testId="chart-times"
      height={rows.length * rowH}
      y={rows.map((d, i) => ({ at: 1 - (i + 0.5) / rows.length, text: shortDay(d.dayMs) }))}
      x={hourTicks}
    >
      {[0.25, 0.5, 0.75].map((f) => (
        <span key={f} className="grid-v" style={{ left: `${f * 100}%` }} />
      ))}
      {rows.map((d, i) => (
        <span key={d.dayMs} className="grid-h" style={{ top: `${((i + 0.5) / rows.length) * 100}%` }} />
      ))}
      {rows.flatMap((d, i) =>
        rep.given
          .filter((e) => startOfLocalDay(e.givenAtMs) === d.dayMs)
          .map((e) => (
            <span
              key={e.id}
              className={`dot chip-${personIndex(ctx.snap.members, e.caregiver_id)}`}
              style={{
                left: `${((e.givenAtMs - d.dayMs) / 86_400_000) * 100}%`,
                top: `${((i + 0.5) / rows.length) * 100}%`,
                ['--d' as string]: `${i * 40}ms`,
              }}
              title={`${dayFmt(e.givenAtMs)} ${formatClock(e.givenAtMs)} · ${e.dose_amount} ${e.dose_unit} · ${e.caregiver_name}`}
            />
          )),
      )}
    </Chart>
  );
}

/** Hours between one dose and the next, against the plan interval (dashed). Last 30 gaps. */
function GapChart({ rep }: { rep: MedReport }) {
  const plan = rep.med.interval_hours!;
  const gaps = rep.given.slice(1).map((e, i) => ({ id: e.id, at: e.givenAtMs, from: rep.given[i].givenAtMs, h: (e.givenAtMs - rep.given[i].givenAtMs) / 3_600_000 }));
  const shown = gaps.slice(-30);
  const top = Math.ceil(Math.max(plan * 1.5, ...shown.map((g) => g.h)) / 4) * 4;
  const longest = shown.reduce((a, b) => (b.h > a.h ? b : a));
  const late = (h: number) => h > plan + 1;
  const n = shown.length;
  return (
    <Chart
      title="Hours between doses"
      keyText={
        <>
          <i className="key-dash" /> plan {plan} h <i className="key-amber" /> over by 1 h+
        </>
      }
      label={`Hours between doses: ${shown.map((g) => hours(g.h)).join(', ')}. Plan: every ${plan} h.`}
      testId="chart-gaps"
      height={110}
      y={[
        { at: 0, text: '0' },
        { at: plan / top, text: `${plan} h` },
        { at: 1, text: `${top} h` },
      ]}
      x={[
        { at: 0, text: shortDay(shown[0].from) },
        { at: 1, text: shortDay(shown[n - 1].at) },
      ]}
    >
      <span className="grid-y" style={{ bottom: '100%' }} />
      <div className="bars" style={{ ['--n' as string]: n }}>
        {shown.map((g, i) => (
          <div key={g.id} className="bar-col" title={`${dayFmt(g.from)} ${formatClock(g.from)} to ${formatClock(g.at)}: ${hours(g.h)}`}>
            <div className={`bar ${late(g.h) ? 'late' : ''}`} style={{ height: `${(g.h / top) * 100}%`, ['--d' as string]: `${i * 25}ms` }} />
            {g === longest && late(g.h) && (
              <span className="bar-label" style={{ bottom: `calc(${(g.h / top) * 100}% + 3px)` }}>
                {hours(g.h)}
              </span>
            )}
          </div>
        ))}
      </div>
      <span className="ref-line" style={{ bottom: `${(plan / top) * 100}%` }} />
    </Chart>
  );
}

/** Doses per day, with the caregiver's own daily limit (dashed). For "only when needed" medicines. */
function DayChart({ rep }: { rep: MedReport }) {
  const limit = rep.med.max_doses_per_day;
  const top = Math.max(2, limit ?? 0, ...rep.days.map((d) => d.count));
  const n = rep.days.length;
  return (
    <Chart
      title="Doses per day"
      keyText={
        limit != null ? (
          <>
            <i className="key-dash" /> your limit {limit} <i className="key-amber" /> over limit
          </>
        ) : undefined
      }
      label={`Doses per day: ${rep.days.map((d) => `${shortDay(d.dayMs)} ${d.count}`).join(', ')}`}
      testId="chart-days"
      height={90}
      y={[
        { at: 0, text: '0' },
        { at: 1, text: String(top) },
        ...(limit != null && limit !== top ? [{ at: limit / top, text: String(limit) }] : []),
      ]}
      x={[
        { at: 0, text: shortDay(rep.days[0].dayMs) },
        { at: 1, text: shortDay(rep.days[n - 1].dayMs) },
      ]}
    >
      <span className="grid-y" style={{ bottom: '100%' }} />
      <div className="bars" style={{ ['--n' as string]: n }}>
        {rep.days.map((d, i) => (
          <div key={d.dayMs} className="bar-col" title={`${dayFmt(d.dayMs)}: ${d.count} ${d.count === 1 ? 'dose' : 'doses'}`}>
            {d.count > 0 ? (
              <div className={`bar ${limit != null && d.count > limit ? 'late' : ''}`} style={{ height: `${(d.count / top) * 100}%`, ['--d' as string]: `${i * 30}ms` }} />
            ) : (
              <div className="bar-zero" />
            )}
          </div>
        ))}
      </div>
      {limit != null && <span className="ref-line" style={{ bottom: `${(limit / top) * 100}%` }} />}
    </Chart>
  );
}

/**
 * The folded card's facts, each an icon and a value rather than a sentence: how many doses,
 * when the last one was, and who gave it. Read by the picture and the number, not the grammar.
 */
function FoldFacts({ ctx, rep }: { ctx: AppCtx; rep: MedReport }) {
  const n = rep.given.length;
  if (rep.med.emergency) {
    return (
      <span className="facts-row facts-col">
        <span className="fact">
          <Icon name="expiry" />
          {rep.med.expires ? `Expires ${formatExpiry(rep.med.expires)}` : 'Expiry not set'}
        </span>
        <span className="fact">
          <Icon name={n ? 'given' : 'pending'} />
          {n ? `Used ${n} ${n === 1 ? 'time' : 'times'}` : 'Not used'}
        </span>
      </span>
    );
  }
  if (!n) return <span className="facts-row facts-col"><span className="fact"><Icon name="pending" />No doses</span></span>;
  const last = rep.given.reduce((a, b) => (b.givenAtMs > a.givenAtMs ? b : a));
  return (
    <span className="facts-row facts-col">
      <span className="fact">
        <Icon name="given" />
        {n} {n === 1 ? 'dose' : 'doses'}
      </span>
      <span className="fact">
        <Icon name="today" />
        {shortDay(last.givenAtMs)}, {formatClock(last.givenAtMs)}
      </span>
      <span className="fact fact-who">
        <PersonChip name={last.caregiver_name} index={personIndex(ctx.snap.members, last.caregiver_id)} />
        {last.caregiver_name}
      </span>
    </span>
  );
}

function MedSummary({ ctx, rep }: { ctx: AppCtx; rep: MedReport }) {
  const [open, setOpen] = useState(false);
  const longest = rep.longGaps?.length ? rep.longGaps.reduce((a, b) => (b.hours > a.hours ? b : a)) : null;
  const change = rep.med.last_change ? planDiffs(rep.med.last_change.from, rep.med) : [];
  const stats: Array<{ n: React.ReactNode; l: string; id?: string; warn?: boolean }> = [
    { n: rep.given.length, l: rep.given.length === 1 ? 'dose given' : 'doses given', id: 'stat-doses' },
    {
      n: (
        <>
          {rep.daysWithDose}
          <small> / {rep.days.length}</small>
        </>
      ),
      l: 'days with a dose',
    },
  ];
  if (rep.longGaps) stats.push({ n: rep.longGaps.length, l: rep.longGaps.length === 1 ? 'gap over plan' : 'gaps over plan', id: 'stat-gaps', warn: rep.longGaps.length > 0 });
  if (rep.daysOverLimit) stats.push({ n: rep.daysOverLimit.length, l: rep.daysOverLimit.length === 1 ? 'day over limit' : 'days over limit', id: 'stat-over', warn: rep.daysOverLimit.length > 0 });

  return (
    <article
      className="label report-med"
      data-testid={`report-med-${rep.med.name}`}
      data-open={open || undefined}
      style={{ ['--kid' as string]: `var(--p${childIndex(ctx.snap.patients, rep.med.patient_id)})` }}
    >
      {/* Folded by default: the name and one line answer "how did it go"; tap for the facts and charts. */}
      <h2 className="label-h">
        <button className="label-head fold-head" aria-expanded={open} aria-controls={`rep-${rep.med.id}`} onClick={() => setOpen(!open)} data-testid="report-med-toggle">
          <MedIcon med={rep.med} />
          <span className="label-name">{rep.med.name}</span>
          <span className="label-dose" data-testid="report-med-summary">
            {rep.med.archived ? 'Hidden · ' : ''}
            <FoldFacts ctx={ctx} rep={rep} />
          </span>
          <span className="label-more" aria-hidden>
            <FoldChev open={open} />
          </span>
        </button>
      </h2>
      <Fold open={open} id={`rep-${rep.med.id}`} className="fold-body">
      <div className="label-body">
        <dl className="facts">
          {rep.med.purpose && (
            <>
              <dt>For</dt>
              <dd data-testid="report-purpose">{rep.med.purpose}</dd>
            </>
          )}
          {rep.med.emergency ? (
            // An emergency medicine is about being in date and in place, not a count of doses.
            <>
              <dt>Expires</dt>
              <dd data-testid="report-expires">{rep.med.expires ? formatExpiry(rep.med.expires) : 'Not set'}</dd>
              <dt>Kept at</dt>
              <dd data-testid="report-place">{rep.med.place || 'Not set'}</dd>
            </>
          ) : (
            <>
              <dt>Plan</dt>
              <dd>{planLine(rep)}</dd>
            </>
          )}
          {rep.med.plan_note && (
            <>
              <dt>Note</dt>
              <dd>{rep.med.plan_note}</dd>
            </>
          )}
          {change.length > 0 && rep.med.last_change && (
            <>
              <dt>Changed</dt>
              <dd data-testid="report-plan-change">
                {shortDay(rep.med.last_change.atMs)} {formatClock(rep.med.last_change.atMs)} by {rep.med.last_change.by_name} (
                {change.map((d) => `${d.what.toLowerCase()} was ${d.from}`).join(', ')})
              </dd>
            </>
          )}
          {rep.byPerson.length > 0 && (
            <>
              <dt>Given by</dt>
              <dd className="facts-people">
                {rep.byPerson.map((p) => (
                  <span key={p.id} className="report-person">
                    <PersonChip name={p.name} index={personIndex(ctx.snap.members, p.id)} />
                    {p.name} <b>{p.count}</b>
                  </span>
                ))}
              </dd>
            </>
          )}
        </dl>

        {rep.med.emergency && rep.given.length === 0 ? (
          <p className="muted report-unused" data-testid="report-unused">Not used in this time.</p>
        ) : (
        <div className="stats" data-cols={stats.length} style={{ ['--cols' as string]: stats.length }}>
          {stats.map((s) => (
            <div key={s.l} className={`stat ${s.warn ? 'warn' : ''}`}>
              <span className="stat-n" data-testid={s.id}>
                {s.n}
              </span>
              <span className="stat-l">{s.l}</span>
            </div>
          ))}
        </div>
        )}

        {rep.given.length > 0 && rep.days.length <= 14 && <DoseTimes ctx={ctx} rep={rep} />}
        {rep.med.schedule === 'scheduled' && rep.med.interval_hours != null && rep.given.length > 1 && <GapChart rep={rep} />}
        {(rep.med.schedule !== 'scheduled' || isDaily(rep.med)) && rep.days.length <= 31 && rep.given.length > 0 && <DayChart rep={rep} />}

        {longest && (
          <p className="report-gap" data-testid="report-gap">
            Longest gap {hours(longest.hours)}: {dayFmt(longest.afterMs)}, {formatClock(longest.afterMs)} to{' '}
            {formatClock(longest.untilMs)}.
          </p>
        )}
        {rep.undone > 0 && <p className="muted small">{rep.undone} undone record(s) not counted.</p>}
      </div>
      </Fold>
    </article>
  );
}

/** "Time changed by Sam, was 9:10 PM" for a record moved to its real time afterwards. */
function timeNote(e: DoseEvent): string | null {
  if (e.status !== 'given' || e.timeChangedAtMs == null || e.givenAtBeforeMs == null) return null;
  return `Time changed by ${e.time_changed_by_name ?? 'someone'}, was ${formatClock(e.givenAtBeforeMs)}`;
}
