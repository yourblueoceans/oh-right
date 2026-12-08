import { Icon } from '../components/Icon';
import { useState } from 'react';
import type { AppCtx } from '../App';
import { Header, OfflineBanner } from '../components/Common';
import { useDialog, useExit, useSheetDismiss } from '../hooks';
import { readiness } from '../../domain/ready';
import { formatClock, isSameLocalDay } from '../../domain/time';
import { clock } from '../../data/clock';
import {
  carryOver,
  cleanLabel,
  schoolYear,
  schoolYearLabel,
  schoolYearStartMs,
  suggestions,
  summary,
  yearList,
  dayClock,
  HANDOFF_TO_MAX,
  type Handoff,
  type Suggestion,
} from '../../domain/handoff';
import { addHandoffs, isPermissionDenied, markHandedOver, setHandoffRemoved, undoHandover } from '../../data/repo';
import { haptic } from '../haptics';

/**
 * School handoff: what the school has from you this school year, who at school took each
 * thing, and when. The answer to "We never got an EpiPen for him."
 */
export function School({ ctx, search }: { ctx: AppCtx; search: string }) {
  const { snap } = ctx;
  const gid = snap.group!.id;
  const wanted = new URLSearchParams(search).get('p');
  const patient = snap.patients.find((p) => p.id === wanted) ?? snap.patients[0];
  const pid = patient?.id ?? '';
  const now = clock.now();
  const year = schoolYear(now);
  const list = yearList(snap.handoffs, pid, year);
  const emergency = snap.medications.filter((m) => !m.archived && m.patient_id === pid && m.emergency);
  const pool = suggestions(emergency, list);
  const left = pool.reduce((n, g) => n + g.items.length, 0);
  const lastYear = list.length === 0 ? carryOver(snap.handoffs, pid, year) : [];
  const count = summary(list).text;
  const [handing, setHanding] = useState<Handoff | null>(null);
  const [editing, setEditing] = useState(false);
  const [other, setOther] = useState('');

  const fail = (e: unknown) => {
    console.error(e);
    ctx.showToast({
      key: Date.now(),
      text: isPermissionDenied(e) ? "That change wasn't accepted. You may no longer be on this care team." : "That change couldn't be saved.",
    });
  };
  const add = (items: Suggestion[]) => {
    if (!items.length) return;
    haptic(6);
    addHandoffs(gid, pid, year, items, fail);
  };
  const remove = (h: Handoff) => {
    setHandoffRemoved(gid, h.id, true, fail);
    ctx.showToast({ key: Date.now(), text: `Took ${h.label} off the list`, onUndo: () => setHandoffRemoved(gid, h.id, false, fail) });
  };
  const undo = (h: Handoff) => undoHandover(gid, h.id, ctx.me.display_name, fail);
  const pastNames = [...new Set(snap.handoffs.flatMap((h) => (h.handed ? [h.handed.to] : [])))];

  return (
    <main className="page">
      <Header title="School handoff" back="/medicines" conn={ctx.conn} />
      <OfflineBanner conn={ctx.conn} />
      <p className="handoff-for" data-testid="handoff-year">
        {patient?.display_name ?? ''} · {schoolYearLabel(year)} school year
      </p>
      <p className="handoff-intro">What the school has from you, who took it, and when.</p>

      {list.length > 0 && (
        <section data-testid="handoff-list" aria-labelledby="handoff-h">
          <div className="tl-head">
            <h2 className="group-h flush" id="handoff-h">
              To hand over
            </h2>
            {ctx.isManager && (
              <button className="link-btn" onClick={() => setEditing(!editing)} aria-pressed={editing} data-testid="edit-handoffs">
                {editing ? 'Done' : 'Edit'}
              </button>
            )}
          </div>
          <p className="handoff-count" data-testid="handoff-count">
            {count}
          </p>
          <ul className="handoff-list">
            {list.map((h) => (
              <HandoffRow
                key={h.id}
                ctx={ctx}
                item={h}
                now={now}
                editing={editing}
                onHand={() => setHanding(h)}
                onRemove={() => remove(h)}
                onUndo={() => undo(h)}
              />
            ))}
          </ul>
        </section>
      )}

      {ctx.isManager ? (
        <section className="handoff-pool" data-testid="handoff-pool" aria-labelledby="pool-h">
          {lastYear.length > 0 && (
            <div className="handoff-carry">
              <p className="handoff-hint">
                Last school year’s list had {lastYear.length} {lastYear.length === 1 ? 'thing' : 'things'}. Schools usually
                ask for them again.
              </p>
              <button className="btn btn-tonal handoff-carry-btn" onClick={() => add(lastYear)} data-testid="carry-over">
                <Icon name="add" />
                Add last year’s list
              </button>
            </div>
          )}
          <div className="tl-head">
            <h2 className="group-h flush" id="pool-h">
              {list.length ? 'Add more' : 'Usual things'}
            </h2>
            {left > 1 && (
              <button className="link-btn" onClick={() => add(pool.flatMap((g) => g.items))} data-testid="add-all">
                Add all {left}
              </button>
            )}
          </div>
          {list.length === 0 && <p className="handoff-hint">Tap to add. Most schools ask for these each year.</p>}
          {pool.map((g) => (
            <div key={g.title} className="pool-group">
              <h3 className="pool-h">{g.title}</h3>
              <div className="chips">
                {g.items.map((s) => (
                  <button key={s.label} className="chip-btn add-chip" onClick={() => add([s])} data-testid={`add-${s.label}`}>
                    <span aria-hidden className="add-plus">
                      +
                    </span>
                    <span className="vh">Add </span>
                    {s.label}
                  </button>
                ))}
              </div>
            </div>
          ))}
          <form
            className="pool-other"
            onSubmit={(e) => {
              e.preventDefault();
              const label = cleanLabel(other, list);
              if (!label) return;
              add([{ label, kind: 'other', medication_id: null }]);
              setOther('');
            }}
          >
            <input
              value={other}
              maxLength={60}
              onChange={(e) => setOther(e.target.value)}
              placeholder="Something else"
              aria-label="Something else to hand over"
              data-testid="add-other"
            />
            <button className="btn btn-secondary" type="submit" disabled={!cleanLabel(other, list)} data-testid="add-other-save">
              <Icon name="add" />
              Add
            </button>
          </form>
        </section>
      ) : (
        list.length === 0 && <p className="muted">Nothing on the list yet. A manager in the care team adds what the school needs.</p>
      )}

      <p className="handoff-foot">A new list starts each Aug 1 for the new school year. Past years stay in History &amp; report.</p>

      {handing && (
        <HandOver
          item={handing}
          childName={patient?.display_name ?? ''}
          year={year}
          names={pastNames}
          onSave={(to, atMs) => {
            haptic(12);
            markHandedOver(gid, handing.id, { to, atMs, myName: ctx.me.display_name }, fail);
            ctx.showToast({
              key: Date.now(),
              text: `${handing.label}: ${to.trim()} took it`,
              onUndo: ctx.isManager ? () => undo(handing) : undefined,
            });
          }}
          onDone={() => setHanding(null)}
        />
      )}
    </main>
  );
}

function HandoffRow({
  ctx,
  item,
  now,
  editing,
  onHand,
  onRemove,
  onUndo,
}: {
  ctx: AppCtx;
  item: Handoff;
  now: number;
  editing: boolean;
  onHand: () => void;
  onRemove: () => void;
  onUndo: () => void;
}) {
  const med = item.medication_id ? ctx.snap.medications.find((m) => m.id === item.medication_id) : null;
  const ready = med?.emergency && med.expires ? readiness(med.expires, now) : null;
  const tookBack = !item.handed && item.undone && now - item.undone.atMs < 7 * DAY_MS ? item.undone : null;
  return (
    <li className="handoff-item" data-state={item.handed ? 'handed' : 'waiting'} data-testid={`handoff-${item.label}`}>
      <div className="handoff-main">
        <span className="handoff-name">{item.label}</span>
        {item.handed ? (
          <>
            <span className="handoff-took" data-testid="handoff-took">
              <CheckIcon />
              <span>
                <b>{item.handed.to}</b> <span className="nw">took it</span>
              </span>
            </span>
            <span className="handoff-meta">
              From {item.handed.by_name} · <span className="nw">{dayClock(item.handed.atMs)}</span>
            </span>
          </>
        ) : (
          <span className="handoff-meta">
            {tookBack ? `Taken back by ${tookBack.by_name}` : 'Not handed over yet'}
            {ready && (
              <>
                {' · '}
                <span className={`nw ${ready.state === 'soon' || ready.state === 'expired' ? 'handoff-due' : ''}`}>{ready.text}</span>
              </>
            )}
          </span>
        )}
      </div>
      {editing ? (
        item.handed ? (
          <button className="btn btn-ghost handoff-btn" onClick={onUndo} data-testid="undo-handoff">
            <Icon name="undo" />
            Take back
          </button>
        ) : (
          <button className="btn btn-ghost handoff-btn handoff-remove" onClick={onRemove} data-testid="remove-handoff">
            <Icon name="remove" />
            Remove
          </button>
        )
      ) : (
        !item.handed && (
          <button className="btn btn-tonal handoff-btn" onClick={onHand} data-testid="hand-over">
            <Icon name="check" />
            Handed over
          </button>
        )
      )}
    </li>
  );
}

const DAY_MS = 86_400_000;
const isoDay = (ms: number) => {
  const d = new Date(ms);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

function HandOver({
  item,
  childName,
  year,
  names,
  onSave,
  onDone,
}: {
  item: Handoff;
  childName: string;
  year: string;
  names: string[];
  onSave: (to: string, atMs: number) => void;
  onDone: () => void;
}) {
  const [to, setTo] = useState('');
  const [day, setDay] = useState<string | null>(null);
  const [closing, close] = useExit(onDone);
  const sheetRef = useDialog<HTMLDivElement>(close);
  useSheetDismiss(sheetRef, close);
  const now = clock.now();
  const quick = [...new Set([...names, 'School nurse', 'Front office'])].slice(0, 3);
  // Another day: midday that day, so it stays that date in any US time zone.
  const picked = day ? new Date(`${day}T12:00:00`).getTime() : now;
  const dayOk = day == null || (!Number.isNaN(picked) && picked >= schoolYearStartMs(year) && picked < now + DAY_MS);
  const ok = to.trim().length > 0 && dayOk;
  return (
    <div className="sheet-backdrop" data-state={closing ? 'closing' : 'open'} role="dialog" aria-modal="true" aria-label={`Hand over ${item.label}`}>
      <div className="sheet" ref={sheetRef} tabIndex={-1} data-testid="handover-sheet">
        <p className="sheet-kicker">{childName} · School</p>
        <h2 className="sheet-title">
          <span className="sheet-name">{item.label}</span>
        </h2>
        <label className="field">
          <span className="field-label">Who took it?</span>
          <input
            value={to}
            maxLength={HANDOFF_TO_MAX}
            onChange={(e) => setTo(e.target.value)}
            placeholder="Their name, like Nurse Kim"
            autoComplete="off"
            data-testid="handover-to"
          />
        </label>
        <div className="chips handover-names">
          {quick.map((n) => (
            <button key={n} type="button" className={`chip-btn ${to === n ? 'on' : ''}`} aria-pressed={to === n} onClick={() => setTo(n)}>
              {n}
            </button>
          ))}
        </div>
        {day == null ? (
          <div className="sheet-when">
            <span>
              <span className="muted">When </span>
              <b className="nw">Today, {formatClock(now)}</b>
            </span>
            <button className="link-btn" type="button" onClick={() => setDay(isoDay(now - DAY_MS))} data-testid="handover-earlier">
              Earlier day
            </button>
          </div>
        ) : (
          <label className="field handover-day">
            <span className="field-label">Which day?</span>
            <input
              type="date"
              value={day}
              min={isoDay(schoolYearStartMs(year))}
              max={isoDay(now)}
              onChange={(e) => setDay(e.target.value || null)}
              data-testid="handover-day"
            />
            {!dayOk && <span className="field-hint">Pick a day in this school year, up to today.</span>}
          </label>
        )}
        <p className="handover-tip">Ask for a name. If the school can’t find it later, this is your record.</p>
        <div className="sheet-actions">
          <button
            className="btn btn-primary btn-lg"
            disabled={!ok}
            onClick={() => {
              onSave(to, day && !isSameLocalDay(picked, now) ? picked : now);
              close();
            }}
            data-testid="mark-handed"
          >
            <Icon name="given" />
            Mark as handed over
          </button>
          <button className="btn btn-ghost" onClick={close}>
            <Icon name="close" />
            Not now
          </button>
        </div>
      </div>
    </div>
  );
}

function CheckIcon() {
  return (
    <svg className="handoff-check" viewBox="0 0 20 20" aria-hidden>
      <circle cx="10" cy="10" r="10" fill="currentColor" />
      <path d="M5.8 10.4l2.8 2.8 5.6-6" stroke="var(--surface)" strokeWidth="2.2" fill="none" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}
