import { useEffect, useState } from 'react';
import type { AppCtx } from '../App';
import { Header } from '../components/Common';
import { useDialog, useExit, useSheetDismiss } from '../hooks';
import { formatExpiry } from '../../domain/ready';
import { formatClock } from '../../domain/time';
import { haptic } from '../haptics';

/**
 * MOCKUP: "School handoff", a list of what the school should have from you this school year,
 * with who at school took each thing and when. State lives in this browser only for now.
 */

export type HandoffKind = 'medicine' | 'form' | 'copy' | 'other';
export interface Handoff {
  id: string;
  label: string;
  kind: HandoffKind;
  medication_id: string | null;
  handed: { to: string; atMs: number; by_name: string } | null;
}

const FORMS = ['Allergy action plan', 'Medicine authorization form', 'Self-carry form'];
const COPIES = ['Plan for the teacher', 'Plan for the bus', 'Plan for after-school care'];

/** The school year a date falls in: Aug 1 starts a new one. "2026–27". */
export function schoolYear(ms: number): string {
  const d = new Date(ms);
  const start = d.getMonth() >= 7 ? d.getFullYear() : d.getFullYear() - 1;
  return `${start}–${String((start + 1) % 100).padStart(2, '0')}`;
}

const key = (pid: string) => `ohr.school.mock.${pid}`;

export function loadHandoffs(pid: string): Handoff[] {
  try {
    return JSON.parse(localStorage.getItem(key(pid)) ?? '[]') as Handoff[];
  } catch {
    return [];
  }
}

function useHandoffs(pid: string): [Handoff[], (next: Handoff[]) => void] {
  const [items, setItems] = useState<Handoff[]>(() => loadHandoffs(pid));
  useEffect(() => setItems(loadHandoffs(pid)), [pid]);
  const save = (next: Handoff[]) => {
    localStorage.setItem(key(pid), JSON.stringify(next));
    setItems(next);
  };
  return [items, save];
}

export function School({ ctx }: { ctx: AppCtx }) {
  const { snap } = ctx;
  const patient = snap.patients[0];
  const pid = patient?.id ?? 'none';
  const [items, save] = useHandoffs(pid);
  const [handing, setHanding] = useState<Handoff | null>(null);
  const [other, setOther] = useState('');
  const me = snap.members.find((m) => m.caregiver_id === ctx.user.uid)?.display_name ?? 'You';
  const emergency = snap.medications.filter((m) => !m.archived && m.emergency && m.patient_id === pid);
  const has = (label: string) => items.some((i) => i.label.toLowerCase() === label.toLowerCase());

  const pool: Array<{ group: string; chips: Array<Omit<Handoff, 'id' | 'handed'>> }> = [
    {
      group: 'Medicine',
      chips: [
        ...emergency.map((m) => ({ label: m.name, kind: 'medicine' as const, medication_id: m.id })),
        ...(emergency.length ? [] : [{ label: 'Auto-injector', kind: 'medicine' as const, medication_id: null }]),
        { label: 'Antihistamine', kind: 'medicine' as const, medication_id: null },
      ],
    },
    { group: 'Forms', chips: FORMS.map((label) => ({ label, kind: 'form' as const, medication_id: null })) },
    { group: 'Copies of the plan', chips: COPIES.map((label) => ({ label, kind: 'copy' as const, medication_id: null })) },
  ]
    .map((g) => ({ ...g, chips: g.chips.filter((c) => !has(c.label)) }))
    .filter((g) => g.chips.length > 0);
  const left = pool.reduce((n, g) => n + g.chips.length, 0);

  const add = (c: Omit<Handoff, 'id' | 'handed'>[]) => {
    haptic(6);
    save([...items, ...c.map((x) => ({ ...x, id: Math.random().toString(36).slice(2, 10), handed: null }))]);
  };
  const handedCount = items.filter((i) => i.handed).length;

  return (
    <main className="page">
      <Header title="School handoff" back="/home" conn={ctx.conn} />
      <p className="handoff-for">
        {patient?.display_name ?? ''} · {schoolYear(Date.now())} school year
      </p>
      <p className="handoff-intro">What the school has from you, who took it, and when.</p>

      {items.length > 0 && (
        <section data-testid="handoff-list">
          <div className="tl-head">
            <h2 className="group-h flush">To hand over</h2>
            <span className="handoff-count" data-testid="handoff-count">
              {handedCount} of {items.length} handed over
            </span>
          </div>
          <ul className="handoff-list">
            {items.map((i) => {
              const med = i.medication_id ? snap.medications.find((m) => m.id === i.medication_id) : null;
              const exp = med?.expires ? formatExpiry(med.expires) : '';
              return (
                <li key={i.id} className="handoff-item" data-state={i.handed ? 'handed' : 'waiting'} data-testid={`handoff-${i.label}`}>
                  <div className="handoff-main">
                    <span className="handoff-name">{i.label}</span>
                    {i.handed ? (
                      <>
                        <span className="handoff-took">
                          <CheckIcon />
                          <span>
                            <b>{i.handed.to}</b> took it
                          </span>
                        </span>
                        <span className="handoff-meta">
                          From {i.handed.by_name} · <span className="nw">{dayClock(i.handed.atMs)}</span>
                        </span>
                      </>
                    ) : (
                      <span className="handoff-meta">
                        Not handed over yet
                        {exp && (
                          <>
                            {' · '}
                            <span className="nw">Expires {exp}</span>
                          </>
                        )}
                      </span>
                    )}
                  </div>
                  {!i.handed && (
                    <button className="btn btn-tonal handoff-btn" onClick={() => setHanding(i)} data-testid="hand-over">
                      Handed over
                    </button>
                  )}
                </li>
              );
            })}
          </ul>
        </section>
      )}

      <section className="handoff-pool" data-testid="handoff-pool">
        <div className="tl-head">
          <h2 className="group-h flush">{items.length ? 'Add more' : 'Usual items'}</h2>
          {left > 1 && (
            <button className="link-btn" onClick={() => add(pool.flatMap((g) => g.chips))} data-testid="add-all">
              Add all {left}
            </button>
          )}
        </div>
        {items.length === 0 && <p className="handoff-hint">Tap to add. Most schools ask for these each year.</p>}
        {pool.map((g) => (
          <div key={g.group} className="pool-group">
            <h3 className="pool-h">{g.group}</h3>
            <div className="chips">
              {g.chips.map((c) => (
                <button key={c.label} className="chip-btn add-chip" onClick={() => add([c])} data-testid={`add-${c.label}`}>
                  <span aria-hidden className="add-plus">+</span>
                  <span className="vh">Add </span>
                  {c.label}
                </button>
              ))}
            </div>
          </div>
        ))}
        <form
          className="pool-other"
          onSubmit={(e) => {
            e.preventDefault();
            const label = other.trim();
            if (!label || has(label)) return;
            add([{ label, kind: 'other', medication_id: null }]);
            setOther('');
          }}
        >
          <input value={other} maxLength={40} onChange={(e) => setOther(e.target.value)} placeholder="Something else" aria-label="Something else to hand over" />
          <button className="btn btn-secondary" type="submit" disabled={!other.trim()}>
            Add
          </button>
        </form>
      </section>

      <p className="handoff-foot">The list starts over on Aug 1 for the new school year. This year's record stays in the report.</p>

      {handing && (
        <HandOver
          item={handing}
          childName={patient?.display_name ?? ''}
          names={[...new Set(items.flatMap((i) => (i.handed ? [i.handed.to] : [])))]}
          onDone={(to) => {
            if (to) {
              haptic(12);
              save(items.map((i) => (i.id === handing.id ? { ...i, handed: { to, atMs: Date.now(), by_name: me } } : i)));
            }
            setHanding(null);
          }}
        />
      )}
    </main>
  );
}

function HandOver({ item, childName, names, onDone }: { item: Handoff; childName: string; names: string[]; onDone: (to: string | null) => void }) {
  const [to, setTo] = useState('');
  const [result, setResult] = useState<string | null>(null);
  const [closing, close] = useExit(() => onDone(result));
  const sheetRef = useDialog<HTMLDivElement>(close);
  useSheetDismiss(sheetRef, close);
  const suggestions = [...new Set([...names, 'School nurse', 'Front office'])].slice(0, 3);
  const done = () => {
    setResult(to.trim());
    // Close after the result is in state.
    setTimeout(close, 0);
  };
  return (
    <div className="sheet-backdrop" data-state={closing ? 'closing' : 'open'} role="dialog" aria-modal="true" aria-label={`Hand over ${item.label}`}>
      <div className="sheet" ref={sheetRef} tabIndex={-1} data-testid="handover-sheet">
        <p className="sheet-kicker">{childName} · School</p>
        <h2 className="sheet-title">
          <span className="sheet-name">{item.label}</span>
        </h2>
        <label className="field">
          <span className="field-label">Who took it?</span>
          <input value={to} maxLength={40} onChange={(e) => setTo(e.target.value)} placeholder="Their name, like Nurse Kim" data-testid="handover-to" />
        </label>
        <div className="chips handover-names">
          {suggestions.map((n) => (
            <button key={n} type="button" className={`chip-btn ${to === n ? 'on' : ''}`} onClick={() => setTo(n)}>
              {n}
            </button>
          ))}
        </div>
        <div className="sheet-when">
          <span>
            <span className="muted">When </span>
            <b className="nw">Today, {formatClock(Date.now())}</b>
          </span>
          <button className="link-btn" type="button">
            Change
          </button>
        </div>
        <p className="handover-tip">Ask for a name. If the school can't find it later, this is your record.</p>
        <div className="sheet-actions">
          <button className="btn btn-primary btn-lg" disabled={!to.trim()} onClick={done} data-testid="mark-handed">
            Mark as handed over
          </button>
          <button className="btn btn-ghost" onClick={close}>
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

/** "Dec 5, 8:10 AM". */
function dayClock(ms: number): string {
  return `${new Date(ms).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}, ${formatClock(ms)}`;
}
