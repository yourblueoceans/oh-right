import type React from 'react';
import { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import {
  addPatient,
  createTransfer,
  TRANSFER_MINUTES,
  createSticker,
  deleteSticker,
  leaveGroup,
  regenerateManagerInvite,
  removeHelper,
  saveMedication,
  setMedicationHidden,
  setHelperInvites,
  subscribeInvites,
  updateMyName,
  type GroupInvites,
  sendFeedback,
} from '../../data/repo';
import { clock } from '../../data/clock';
import { MAX_MANAGERS } from '../../config';
import { p95 } from '../../domain/notices';
import { formatExpiry, readiness } from '../../domain/ready';
import type { Medication, Sticker } from '../../domain/types';
import type { AppCtx } from '../App';
import { ChildHead, ConnPill, DisclaimerText, Field, childIndex, useFolded } from '../components/Common';
import { MedicationForm } from '../components/MedicationForm';
import { navigate } from '../router';
import { useDialog, useSheetDismiss } from '../hooks';

export function stickerUrl(id: string, via: 'nfc' | 'qr'): string {
  return `${location.origin}/t/${id}?via=${via}`;
}

function inviteUrl(code: string): string {
  return `${location.origin}/join/${code}`;
}

async function copy(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    return false;
  }
}

function CopyRow({ value, testId }: { value: string; testId?: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <div className="copy-row">
      <input readOnly value={value} onFocus={(e) => e.target.select()} data-testid={testId} aria-label="Link" />
      <button
        className="btn btn-secondary btn-sm"
        onClick={async () => {
          setCopied(await copy(value));
          setTimeout(() => setCopied(false), 1500);
        }}
      >
        {copied ? 'Copied' : 'Copy'}
      </button>
      {'share' in navigator && (
        <button className="btn btn-secondary btn-sm" onClick={() => navigator.share({ url: value }).catch(() => {})}>
          Share
        </button>
      )}
    </div>
  );
}

export function Settings({ ctx }: { ctx: AppCtx }) {
  const { snap, isManager } = ctx;
  const group = snap.group!;
  const [error, setError] = useState<string | null>(null);
  const [invites, setInvites] = useState<GroupInvites>({ manager: null, helper: null });
  useEffect(() => {
    if (!isManager) return;
    return subscribeInvites(group.id, setInvites);
  }, [isManager, group.id]);
  const run = (f: () => Promise<unknown>) => () => {
    setError(null);
    f().catch((e) => {
      console.error(e);
      setError("That didn't work. Check your connection and try again.");
    });
  };

  return (
    <main className="page">
      <div className="home-top">
        <h1 data-testid="team-title">Care team</h1>
        <div className="home-actions">
          <ConnPill conn={ctx.conn} />
        </div>
      </div>
      {error && <p className="error">{error}</p>}

      <section className="section">
        <h2>Members</h2>
        <ul className="list" data-testid="members">
          {snap.members.map((m) => (
            <li key={m.caregiver_id} className="list-row">
              <span>
                {m.display_name}
                {m.caregiver_id === ctx.user.uid && ' (you)'}
              </span>
              <span className="role">{m.role === 'manager' ? 'Manager' : 'Helper'}</span>
              {isManager && m.role === 'helper' && m.caregiver_id !== ctx.user.uid && (
                <button className="btn btn-ghost btn-sm" onClick={run(() => removeHelper(group.id, m.caregiver_id))}>
                  Remove
                </button>
              )}
            </li>
          ))}
        </ul>
      </section>

      {isManager && (
        <section className="section">
          <h2>Invite a manager</h2>
          {group.manager_count < MAX_MANAGERS && invites.manager ? (
            <>
              <p className="muted small">
                Send this link to the other person who manages care. Up to {MAX_MANAGERS} managers per group.
              </p>
              <CopyRow value={inviteUrl(invites.manager)} testId="manager-invite" />
              <button className="btn btn-ghost btn-sm" onClick={run(() => regenerateManagerInvite(group, invites))}>
                Make a new link (old one stops working)
              </button>
            </>
          ) : (
            <p className="muted" data-testid="managers-full">
              This group has {MAX_MANAGERS} managers, the maximum.
            </p>
          )}
        </section>
      )}

      {isManager && (
        <section className="section">
          <h2>
            Invite helpers <span className="premium">Premium</span>
          </h2>
          <p className="muted small">Helpers (like a grandparent or sitter) can log doses but can't undo or edit.</p>
          <label className="switch">
            <input
              type="checkbox"
              checked={group.helper_invites_enabled}
              onChange={(e) => run(() => setHelperInvites(group, invites, e.target.checked))()}
              data-testid="helper-switch"
            />
            <span>Helper invites (free while testing)</span>
          </label>
          {group.helper_invites_enabled && invites.helper && (
            <CopyRow value={inviteUrl(invites.helper)} testId="helper-invite" />
          )}
        </section>
      )}

      <MyName ctx={ctx} />
      <MoveDevice ctx={ctx} />
      <Feedback ctx={ctx} />

      <section className="section">
        <h2>About Oh Right!</h2>
        <DisclaimerText />
      </section>

      <section className="section">
        <button
          className="btn btn-ghost"
          data-testid="leave"
          onClick={run(async () => {
            if (!confirmLeave()) return;
            await leaveGroup(group.id, ctx.me.role);
            navigate('/', { replace: true });
          })}
        >
          Leave this care team
        </button>
        <p className="muted small">Your past records stay in the log with your name.</p>
      </section>

      <DebugPanel ctx={ctx} />
    </main>
  );
}

function confirmLeave(): boolean {
  // eslint-disable-next-line no-alert
  return window.confirm('Leave this care team? You will need a new invite to come back.');
}

/** Each browser is its own sign-in. This carries my place to another browser or phone. */
function MoveDevice({ ctx }: { ctx: AppCtx }) {
  const [link, setLink] = useState<string | null>(null);
  const [qr, setQr] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (!link) return;
    QRCode.toDataURL(link, { margin: 1, width: 360, errorCorrectionLevel: 'M' }).then(setQr, console.error);
  }, [link]);
  return (
    <section className="section">
      <h2>Use Oh Right! on another phone or browser</h2>
      <p className="muted small">
        Each browser keeps its own sign-in. Safari and the home-screen app count as different browsers. To keep your place
        as {ctx.me.display_name}, open a move link there instead of a new invite.
      </p>
      {!link ? (
        <button
          className="btn btn-secondary"
          disabled={busy}
          data-testid="make-move-link"
          onClick={async () => {
            setBusy(true);
            setError(null);
            try {
              const code = await createTransfer(ctx.snap.group!, ctx.me);
              setLink(`${location.origin}/move/${code}`);
            } catch (e) {
              console.error(e);
              setError("Couldn't make the link. Check your connection and try again.");
            } finally {
              setBusy(false);
            }
          }}
        >
          Make a move link
        </button>
      ) : (
        <>
          <p className="small">
            Open this on the new phone or browser within {TRANSFER_MINUTES} minutes. It works once. After that, this browser
            is signed out of the group. Don't send it to anyone else.
          </p>
          {qr && <img className="qr" src={qr} alt="QR code for the move link" />}
          <CopyRow value={link} testId="move-link" />
        </>
      )}
      {error && <p className="error">{error}</p>}
    </section>
  );
}

function MyName({ ctx }: { ctx: AppCtx }) {
  const [name, setName] = useState(ctx.me.display_name);
  const [saved, setSaved] = useState(false);
  const t = name.trim();
  return (
    <section className="section">
      <h2>Your name</h2>
      <div className="copy-row">
        <input value={name} maxLength={20} onChange={(e) => setName(e.target.value)} aria-label="Your name" />
        <button
          className="btn btn-secondary btn-sm"
          disabled={!t || t === ctx.me.display_name}
          onClick={async () => {
            await updateMyName(ctx.snap.group!.id, t);
            setSaved(true);
            setTimeout(() => setSaved(false), 1500);
          }}
        >
          {saved ? 'Saved' : 'Save'}
        </button>
      </div>
    </section>
  );
}

/**
 * The top of the Medicines tab: one sentence on whether everything with a date on it is in date.
 * Amber only when something needs doing; nothing at all when no dates are set.
 */
function ExpirySummary({ meds }: { meds: Medication[] }) {
  const now = clock.now();
  const states = meds.map((m) => readiness(m.expires, now).state);
  const expired = states.filter((x) => x === 'expired').length;
  const soon = states.filter((x) => x === 'soon').length;
  const dated = states.filter((x) => x !== 'unset').length;
  if (dated === 0) return null;
  if (expired === 0 && soon === 0) {
    return (
      <p className="expiry-summary" data-testid="expiry-summary">
        {dated === 1 ? 'The one medicine with a date is in date.' : `All ${dated} medicines with a date are in date.`}
      </p>
    );
  }
  const parts = [
    expired ? `${expired} past ${expired === 1 ? 'its' : 'their'} date` : null,
    soon ? `${soon} ${soon === 1 ? 'expires' : 'expire'} within 60 days` : null,
  ].filter(Boolean);
  return (
    <p className="notice expiry-summary" data-testid="expiry-summary" data-state={expired ? 'expired' : 'soon'}>
      {parts.join(', ').replace(/^./, (ch) => ch.toUpperCase())}.
    </p>
  );
}

/** "3 medicines · 1 expires soon", for a folded child. */
function foldedSummary(meds: Medication[], now: number): string {
  const count = `${meds.length} ${meds.length === 1 ? 'medicine' : 'medicines'}`;
  const states = meds.map((m) => readiness(m.expires, now).state);
  const expired = states.filter((x) => x === 'expired').length;
  const soon = states.filter((x) => x === 'soon').length;
  return [count, expired ? `${expired} past date` : null, soon ? `${soon} expiring soon` : null].filter(Boolean).join(' · ');
}

export function Medicines({ ctx, after }: { ctx: AppCtx; after?: (patientId: string) => React.ReactNode }) {
  const { snap, isManager } = ctx;
  const gid = snap.group!.id;
  const [editing, setEditing] = useState<string | 'new' | null>(null);
  const [childName, setChildName] = useState('');
  const [addingChild, setAddingChild] = useState(false);
  const [folded, toggleFold] = useFolded(`meds.${gid}`);

  return (
    <section className={after ? 'med-tab' : 'section'}>
      {!after && <h2>Children & medicines</h2>}
      {after && <ExpirySummary meds={snap.medications.filter((m) => !m.archived)} />}
      {snap.patients.map((p) => {
        const many = !!after && snap.patients.length > 1;
        const isFolded = many && folded.has(p.id);
        const mineAll = snap.medications.filter((m) => m.patient_id === p.id);
        return (
        <div key={p.id} className="subsection" data-folded={isFolded || undefined}>
          {!after && <h3>{p.display_name}</h3>}
          {many && (
            <ChildHead
              name={p.display_name}
              index={childIndex(snap.patients, p.id)}
              open={!isFolded}
              onToggle={() => toggleFold(p.id)}
              summary={foldedSummary(mineAll.filter((m) => !m.archived), clock.now())}
              controls={`meds-${p.id}`}
            />
          )}
          {/* Hidden, not removed: a medicine being edited keeps its unsaved changes while folded. */}
          <div id={`meds-${p.id}`} hidden={isFolded}>{(() => {
            const row = (m: (typeof snap.medications)[number]) => (
                <li key={m.id} className={`list-row ${editing === m.id ? '' : 'med-row'} ${m.archived ? 'archived' : ''}`}>
                  {editing === m.id ? (
                    <MedicationForm
                      initial={m}
                      fixedPatientId={p.id}
                      submitLabel="Save"
                      onSubmit={async (input) => {
                        await saveMedication(gid, input, m.id, { previous: m, byName: ctx.me.display_name });
                        setEditing(null);
                      }}
                      onCancel={() => setEditing(null)}
                    />
                  ) : (
                    <>
                      <span className="med-row-text">
                        {/* Name alone on the first line: a long name never leaves a dot at the start of a line. */}
                        {m.name}
                        <span className="med-row-sub">
                          {[
                            `${m.dose_amount}\u00a0${m.dose_unit}`,
                            m.emergency && !after ? 'emergency' : null,
                            m.interval_hours != null && !m.emergency ? `every ${m.interval_hours} h` : null,
                            m.max_doses_per_day != null ? `up to ${m.max_doses_per_day} a day` : null,
                            m.expires && !after ? `expires ${formatExpiry(m.expires)}` : null,
                            m.place && (m.emergency || after) ? `kept at ${m.place}` : null,
                            m.archived ? 'hidden' : null,
                          ]
                            .filter(Boolean)
                            .join(' · ')
                            .replace(/^./, (c) => c.toUpperCase())}
                        </span>
                        {after && (m.emergency || m.expires) && (() => {
                          // In date, in place: the expiry reads first, amber from 60 days before.
                          const r = readiness(m.expires, clock.now());
                          return (
                            <span className={`med-row-ready ready-${r.state}`} data-testid="medicines-ready">
                              {r.text}
                            </span>
                          );
                        })()}
                      </span>
                      {isManager && (
                        <span className="row-actions">
                          <button className="btn btn-ghost btn-sm" onClick={() => setEditing(m.id)}>
                            Edit
                          </button>
                          <button
                            className="btn btn-ghost btn-sm"
                            onClick={() => setMedicationHidden(gid, m.id, !m.archived)}
                          >
                            {m.archived ? 'Show' : 'Hide'}
                          </button>
                        </span>
                      )}
                    </>
                  )}
                </li>
            );
            const mine = snap.medications.filter((m) => m.patient_id === p.id);
            // On the Medicines tab, emergency medicines sit in their own group, as on Today.
            if (!after) return <ul className="list">{mine.map(row)}</ul>;
            const everyday = mine.filter((m) => !m.emergency);
            const emergency = mine.filter((m) => m.emergency);
            return (
              <>
                {everyday.length > 0 && <ul className="list">{everyday.map(row)}</ul>}
                {emergency.length > 0 && (
                  <>
                    <h3 className="group-h">For emergencies</h3>
                    <ul className="list">{emergency.map(row)}</ul>
                  </>
                )}
              </>
            );
          })()}
          {after?.(p.id)}</div>
        </div>
        );
      })}
      {isManager && editing === 'new' && (
        <MedicationForm
          patients={snap.patients}
          fixedPatientId={snap.patients.length === 1 ? snap.patients[0].id : undefined}
          submitLabel="Add medicine"
          onSubmit={async (input) => {
            await saveMedication(gid, input);
            setEditing(null);
          }}
          onCancel={() => setEditing(null)}
        />
      )}
      {/* Both adds sit in one row on the same left edge: the main one tonal, the other plain. */}
      <div className="add-row">
      {isManager && editing !== 'new' && snap.patients.length > 0 && (
        <button className="btn btn-secondary" onClick={() => setEditing('new')} data-testid="add-med">
          Add a medicine
        </button>
      )}
      {isManager &&
        (addingChild ? (
          <div className="copy-row">
            <input value={childName} maxLength={30} placeholder="Child's name" onChange={(e) => setChildName(e.target.value)} />
            <button
              className="btn btn-secondary btn-sm"
              disabled={!childName.trim()}
              onClick={async () => {
                await addPatient(gid, childName.trim());
                setChildName('');
                setAddingChild(false);
              }}
            >
              Add
            </button>
          </div>
        ) : (
          <button className="btn btn-ghost" onClick={() => setAddingChild(true)}>
            Add a child
          </button>
        ))}
      </div>
    </section>
  );
}

export function Stickers({ ctx }: { ctx: AppCtx }) {
  const { snap, isManager } = ctx;
  const gid = snap.group!.id;
  const meds = snap.medications.filter((m) => !m.archived);
  const [medId, setMedId] = useState('');
  const [label, setLabel] = useState('');
  const [showing, setShowing] = useState<Sticker | null>(null);
  const medName = (id: string) => snap.medications.find((m) => m.id === id)?.name ?? 'Removed medicine';

  return (
    <section className="section">
      <h2>Stickers</h2>
      <p className="muted small">Each sticker opens one medicine. Write the NFC link to the tag and print the QR on its front.</p>
      <ul className="list" data-testid="stickers">
        {snap.stickers.map((s) => (
          <li key={s.id} className="list-row">
            <span>
              {medName(s.medication_id)}
              {s.label ? ` · ${s.label}` : ''}
            </span>
            <span className="row-actions">
              <button className="btn btn-secondary btn-sm" onClick={() => setShowing(s)} data-testid="show-sticker">
                QR & link
              </button>
              {isManager && (
                <button className="btn btn-ghost btn-sm" onClick={() => deleteSticker(s.id)}>
                  Delete
                </button>
              )}
            </span>
          </li>
        ))}
      </ul>
      {isManager && meds.length > 0 && (
        <div className="form">
          <div className="row">
            <Field label="Medicine">
              <select value={medId} onChange={(e) => setMedId(e.target.value)} data-testid="sticker-med">
                <option value="">Choose…</option>
                {meds.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.name}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Where it goes" hint="Optional, e.g. Fridge">
              <input value={label} maxLength={30} onChange={(e) => setLabel(e.target.value)} />
            </Field>
          </div>
          <button
            className="btn btn-secondary"
            disabled={!medId}
            data-testid="add-sticker"
            onClick={async () => {
              const med = meds.find((m) => m.id === medId)!;
              const id = await createSticker(gid, med, label.trim());
              setLabel('');
              setShowing({ id, group_id: gid, medication_id: med.id, label: label.trim() });
            }}
          >
            Add sticker
          </button>
        </div>
      )}
      {showing && <StickerSheet sticker={showing} medName={medName(showing.medication_id)} onClose={() => setShowing(null)} />}
    </section>
  );
}

function StickerSheet({ sticker, medName, onClose }: { sticker: Sticker; medName: string; onClose: () => void }) {
  const [qr, setQr] = useState<string | null>(null);
  const qrUrl = stickerUrl(sticker.id, 'qr');
  const sheetRef = useDialog<HTMLDivElement>(onClose);
  useSheetDismiss(sheetRef, onClose);
  useEffect(() => {
    QRCode.toDataURL(qrUrl, { margin: 1, width: 480, errorCorrectionLevel: 'M' }).then(setQr, console.error);
  }, [qrUrl]);
  return (
    <div className="sheet-backdrop" role="dialog" aria-modal="true" aria-label={`Sticker for ${medName}`}>
      <div className="sheet" ref={sheetRef} tabIndex={-1} data-testid="sticker-sheet">
        <p className="sheet-kicker">Sticker{sticker.label ? ` · ${sticker.label}` : ''}</p>
        <h2 className="sheet-title">{medName}</h2>
        {qr && (
          <div className="sticker-preview">
            <StickerLabel qr={qr} medName={medName} />
          </div>
        )}
        <p className="muted small">Prints 12 copies at 30 mm (about 1.2 in). Cut one out and stick it on the bottle.</p>
        <Field label="QR link (printed)">
          <CopyRow value={qrUrl} testId="sticker-qr-url" />
        </Field>
        <Field label="NFC link (write this to the tag)" hint="Use a free app like NFC Tools: Write → Add a record → URL.">
          <CopyRow value={stickerUrl(sticker.id, 'nfc')} testId="sticker-nfc-url" />
        </Field>
        <div className="sheet-row no-print">
          <button className="btn btn-secondary" onClick={() => window.print()}>
            Print
          </button>
          <button className="btn btn-ghost" onClick={onClose}>
            Close
          </button>
        </div>
      </div>
      {qr && (
        <div className="print-area print-only" aria-hidden>
          {Array.from({ length: 12 }, (_, i) => (
            <StickerLabel key={i} qr={qr} medName={medName} />
          ))}
        </div>
      )}
    </div>
  );
}

function StickerLabel({ qr, medName }: { qr: string; medName: string }) {
  return (
    <div className="sticker-label">
      <img src={qr} alt={`QR code for ${medName}`} />
      <span className="sticker-name">{medName}</span>
      <span className="sticker-hint">Scan or tap to log</span>
    </div>
  );
}

function DebugPanel({ ctx }: { ctx: AppCtx }) {
  const secs = ctx.latency.map((s) => s.seconds);
  const p = p95(secs);
  return (
    <details className="debug" data-testid="debug">
      <summary>Debug</summary>
      <p className="small">
        Records from others that arrived on this screen (seconds from their tap to here). p95:{' '}
        <strong data-testid="p95">{p == null ? '–' : p.toFixed(2)}</strong>
      </p>
      <ol className="small mono">
        {ctx.latency.map((s) => (
          <li key={s.doseId}>
            {s.who}: {s.seconds.toFixed(2)} s
          </li>
        ))}
      </ol>
      <p className="small mono">
        clock offset: {clock.measuredOffset == null ? 'not measured' : `${Math.round(clock.measuredOffset)} ms`}
        <br />
        user: {ctx.user.uid}
        <br />
        group: {ctx.snap.group!.id}
        <br />
        connection: {ctx.conn}
      </p>
    </details>
  );
}

/** Usability test: one box, sent straight to the team. Kept first so testers find it. */
function Feedback({ ctx }: { ctx: AppCtx }) {
  const [text, setText] = useState('');
  const [state, setState] = useState<'idle' | 'sending' | 'sent' | 'error'>('idle');
  const trimmed = text.trim();
  async function send() {
    const sent = text;
    setState('sending');
    try {
      await sendFeedback({ text: trimmed, name: ctx.me.display_name, role: ctx.me.role, gid: ctx.snap.group!.id });
      // Clear only what was sent: anything typed while it was on its way stays in the box.
      setText((now) => (now === sent ? '' : now));
      setState('sent');
    } catch (e) {
      console.error(e);
      setState('error');
    }
  }
  return (
    <section className="section feedback" data-testid="feedback">
      <h2>Trying out Oh Right?</h2>
      <p className="muted small">Tell us what was confusing, slow or missing. Your name and phone model are sent with it.</p>
      <textarea
        value={text}
        maxLength={2000}
        rows={4}
        onChange={(e) => {
          setText(e.target.value);
          if (state !== 'sending') setState('idle');
        }}
        placeholder="For example: I couldn't find where to undo a dose."
        aria-label="What was confusing, slow or missing"
        data-testid="feedback-text"
      />
      <div className="feedback-row">
        <button className="btn btn-secondary" disabled={!trimmed || state === 'sending'} onClick={send} data-testid="feedback-send">
          Send
        </button>
        <span className="small muted" role="status" data-testid="feedback-status">
          {state === 'sent' ? 'Sent. Thank you!' : state === 'error' ? "Couldn't send. Try again." : ''}
        </span>
      </div>
    </section>
  );
}
