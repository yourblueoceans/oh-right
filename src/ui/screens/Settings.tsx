import { formatDailyTime } from '../../domain/time';
import type React from 'react';
import { HowItWorksButton } from '../components/HowItWorks';
import { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import {
  addPatient,
  setPatientColor,
  createTransfer,
  TRANSFER_MINUTES,
  createSticker,
  deleteSticker,
  leaveGroup,
  regenerateManagerInvite,
  removeHelper,
  renameGroup,
  renamePatient,
  saveMedication,
  setMedicationHidden,
  setHelperInvites,
  subscribeInvites,
  updateMyName,
  type GroupInvites,
  sendFeedback,
  deleteCareTeam,
  deleteMyData,
  accountInfo,
  confirmIdentity,
  accountError,
} from '../../data/repo';
import { clock } from '../../data/clock';
import { MAX_MANAGERS } from '../../config';
import { isDaily, p95 } from '../../domain/notices';
import { onHandLeft, readiness } from '../../domain/ready';
import { purposeText } from '../../domain/use';
import type { Medication, Sticker } from '../../domain/types';
import { ingredientLabel } from '../../domain/types';
import type { AppCtx } from '../App';
import { ChildBadge, ChildHead, DisclaimerText, errorCode, KidColorPicker, PageHead, nextKidColor, Field, Fold, PersonChip, SavedLabel, childIndex, personIndex, useArrived, useFolded } from '../components/Common';
import { SaveAccount } from '../components/Account';
import { Icon, MedIcon } from '../components/Icon';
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
        <Icon name={copied ? 'check' : 'copy'} className={copied ? 'saved-check' : undefined} />
        {copied ? 'Copied' : 'Copy'}
      </button>
      {'share' in navigator && (
        <button className="btn btn-secondary btn-sm" onClick={() => navigator.share({ url: value }).catch(() => {})}>
          <Icon name="share" />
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
  const [removing, setRemoving] = useState<string | null>(null);
  const [saved, setSaved] = useState(() => accountInfo().saved);
  const arrived = useArrived(snap.members.map((m) => m.caregiver_id));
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
      <PageHead
        team={snap.group!.name}
        title="Care team"
        help={<HowItWorksButton tab="team" />}
        conn={ctx.conn}
        titleTestId="team-title"
      />
      {error && <p className="error">{error}</p>}

      <section className="section">
        <h2>Members</h2>
        <ul className="list" data-testid="members">
          {snap.members.map((m) => (
            <li key={m.caregiver_id} className={`list-row member-row ${arrived(m.caregiver_id) ? 'arrive-in' : ''}`}>
              <PersonChip name={m.display_name} index={personIndex(snap.members, m.caregiver_id)} />
              <span className="member-text">
                <span className="member-name">
                  {m.display_name}
                  {m.caregiver_id === ctx.user.uid && ' (you)'}
                </span>
                <span className="role">
                  <Icon name={m.role === 'manager' ? 'manager' : 'helper'} />
                  {m.role === 'manager' ? 'Manager' : 'Helper'}
                </span>
              </span>
              {isManager && m.role === 'helper' && m.caregiver_id !== ctx.user.uid && (
                <button className="btn btn-ghost btn-sm" onClick={() => setRemoving(removing === m.caregiver_id ? null : m.caregiver_id)} aria-expanded={removing === m.caregiver_id} data-testid="remove-helper">
                  <Icon name="remove" />
                  Remove
                </button>
              )}
              {isManager && m.role === 'helper' && (
                <Fold open={removing === m.caregiver_id} className="member-confirm">
                  {/* Asked once: removing someone can't be taken back without a new invite. */}
                  <p className="small">
                    Remove {m.display_name} from the care team? Their past records stay in the log with their name. To come back,
                    they'll need a new invite.
                  </p>
                  <div className="sheet-row">
                    <button
                      className="btn btn-danger-soft btn-sm"
                      onClick={run(async () => {
                        await removeHelper(group.id, m.caregiver_id);
                        setRemoving(null);
                      })}
                      data-testid="remove-helper-confirm"
                    >
                      <Icon name="remove" />
                      Remove {m.display_name}
                    </button>
                    <button className="btn btn-ghost btn-sm" onClick={() => setRemoving(null)}>
                      <Icon name="close" />
                      Cancel
                    </button>
                  </div>
                </Fold>
              )}
            </li>
          ))}
        </ul>
      </section>

      <Names ctx={ctx} />

      {isManager && (
        <section className="section">
          <h2>Invite a manager</h2>
          {group.manager_count < MAX_MANAGERS && invites.manager ? (
            <>
              <p className="muted small">
                Send this link to the other person who manages care. Up to {MAX_MANAGERS} managers per care team.
              </p>
              <CopyRow value={inviteUrl(invites.manager)} testId="manager-invite" />
              <button className="btn btn-ghost btn-sm" onClick={run(() => regenerateManagerInvite(group, invites))}>
                <Icon name="link" />
                Make a new link (old one stops working)
              </button>
            </>
          ) : (
            <p className="muted" data-testid="managers-full">
              This care team has {MAX_MANAGERS} managers, the maximum.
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

      <section className="section">
        <h2>For a sitter</h2>
        <button
          className="handoff-link"
          onClick={() => navigate('/team/sitter', { direction: 'forward' })}
          data-testid="open-sitter-guide"
        >
          <span className="handoff-ic" aria-hidden>
            <Icon name="print" />
          </span>
          <span className="handoff-link-text">
            <span className="handoff-link-name">Sitter guide</span>
            <span className="handoff-link-sub">One page to print: how to log, each medicine, who to call</span>
          </span>
          <span className="label-more" aria-hidden>
            <Icon name="more" />
          </span>
        </button>
      </section>

      <MyName ctx={ctx} />
      <SaveAccount onSaved={() => setSaved(true)} />

      {/* A saved account opens on another phone by signing in; a move link would give it a new sign-in. */}
      {!saved && <MoveDevice ctx={ctx} />}
      <Feedback ctx={ctx} />

      <section className="section">
        <h2>Need help now</h2>
        {/* Tap to call: a sitter or grandparent shouldn't have to find the number. */}
        <ul className="list call-list">
          <li>
            <a className="call-row" href="tel:911" data-testid="call-911">
              <span className="call-ic"><Icon name="call" /></span>
              <span className="call-text"><b>Emergency</b><span>911</span></span>
            </a>
          </li>
          <li>
            <a className="call-row" href="tel:18002221222" data-testid="call-poison">
              <span className="call-ic"><Icon name="call" /></span>
              <span className="call-text"><b>Poison Control</b><span>1-800-222-1222</span></span>
            </a>
          </li>
        </ul>
      </section>

      <section className="section">
        <h2>About Oh Right!</h2>
        <DisclaimerText />
      </section>

      <section className="section">
        <button
          className="btn btn-ghost flush"
          data-testid="leave"
          onClick={run(async () => {
            if (!confirmLeave()) return;
            await leaveGroup(group.id, ctx.me.role);
            navigate('/', { replace: true });
          })}
        >
          <Icon name="leave" />
          Leave this care team
        </button>
        <p className="muted small">Your past records stay in the log with your name.</p>
      </section>

      <DeleteData ctx={ctx} onError={setError} />

      <DebugPanel ctx={ctx} />
    </main>
  );
}

/** Delete my data, and for a manager, the whole care team. Privacy policy, "Your choices". */
function DeleteData({ ctx, onError }: { ctx: AppCtx; onError: (m: string | null) => void }) {
  const { snap, isManager, me } = ctx;
  const group = snap.group!;
  const [busy, setBusy] = useState(false);
  const managers = snap.members.filter((m) => m.role === 'manager').length;
  const onlyManager = isManager && managers <= 1;
  const account = accountInfo();
  const [password, setPassword] = useState('');

  async function go(kind: 'me' | 'team') {
    const team = kind === 'team' || onlyManager;
    const msg = team
      ? `Delete this care team for everyone? Every child, medicine and dose record is deleted from every phone. This can’t be undone.`
      : 'Delete your data? Your name and this phone’s copy are deleted and you leave the care team. Doses you logged stay in the team’s log. This can’t be undone.';
    // eslint-disable-next-line no-alert
    if (!window.confirm(msg)) return;
    onError(null);
    setBusy(true);
    try {
      // A saved account is deleted too, and Firebase asks for a fresh sign-in first. Do it before
      // anything is deleted, so a failure here leaves everything as it was.
      if (kind === 'me' && account.saved) await confirmIdentity(password);
      if (kind === 'team') {
        await deleteCareTeam(group.id);
        navigate('/', { replace: true });
      } else {
        await deleteMyData({ gid: group.id, role: me.role, onlyManager });
        location.replace('/');
      }
    } catch (e) {
      console.error(e);
      const why = accountError(e);
      onError(errorCode(e).startsWith('auth/') ? why || null : `Couldn’t delete everything. Check your connection and try again. (${errorCode(e)})`);
      setBusy(false);
    }
  }

  return (
    <section className="section" data-testid="delete-data">
      <h2>Delete data</h2>
      <div className="panel delete-panel">
        {account.provider === 'password' && (
          <Field label="Your password" hint="Needed to delete your saved account.">
            <input
              type="password"
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              data-testid="delete-password"
            />
          </Field>
        )}
        <button
          className="btn btn-danger-soft"
          disabled={busy || (account.provider === 'password' && !password)}
          onClick={() => go('me')}
          data-testid="delete-me"
        >
          <Icon name="remove" />
          Delete my data
        </button>
        <p className="muted small">
          {onlyManager
            ? 'You’re the only manager, so this deletes the whole care team too.'
            : 'Deletes your name and this phone’s copy. Doses you logged stay in the team’s log.'}
        </p>
        {isManager && !onlyManager && (
          <>
            <button className="btn btn-danger-soft" disabled={busy} onClick={() => go('team')} data-testid="delete-team">
              <Icon name="remove" />
              Delete this care team
            </button>
            <p className="muted small">Deletes every child, medicine and record, for everyone.</p>
          </>
        )}
        <p className="small">
          <a href="/privacy" onClick={(e) => { e.preventDefault(); navigate('/privacy'); }}>
            How deleting works
          </a>
        </p>
      </div>
    </section>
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
      <h2>Use Oh Right! on another phone</h2>
      <div className="panel">
      <ul className="tips">
        <li><Icon name="check" />Keeps your name, {ctx.me.display_name}, and your place on the team.</li>
        <li><Icon name="notice" />Safari and the home-screen app count as two browsers. Use a move link, not a new invite.</li>
      </ul>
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
          <Icon name="phone" />
          Make a move link
        </button>
      ) : (
        <>
          <p className="small">
            Open this on the new phone or browser within {TRANSFER_MINUTES} minutes. It works once. After that, this browser
            is signed out of the care team. Don't send it to anyone else.
          </p>
          {qr && <img className="qr" src={qr} alt="QR code for the move link" />}
          <CopyRow value={link} testId="move-link" />
        </>
      )}
      {error && <p className="error">{error}</p>}
      </div>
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
      <div className="copy-row panel">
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
          {!saved && <Icon name="check" />}
          <SavedLabel saved={saved} />
        </button>
      </div>
    </section>
  );
}

/**
 * One name that a manager can change in place: the care team's, or a child's. Everyone else
 * sees the name alone. Records keep pointing at the child, so a new name shows everywhere at once.
 */
function RenameRow({
  value,
  label,
  max,
  canEdit,
  lead,
  testId,
  onSave,
  extra,
  editLabel = 'Rename',
}: {
  value: string;
  label: string;
  max: number;
  canEdit: boolean;
  lead?: React.ReactNode;
  testId: string;
  onSave: (name: string) => Promise<void>;
  /** More to change beside the name (a child's color), saved on its own. */
  extra?: React.ReactNode;
  editLabel?: string;
}) {
  const [editing, setEditing] = useState(false);
  const [name, setName] = useState(value);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const t = name.trim();
  return (
    <li className="list-row rename-row" data-testid={testId}>
      {lead}
      <span className="rename-name">{value}</span>
      {canEdit && !editing && (
        <button
          className="btn btn-ghost btn-sm"
          aria-label={`${editLabel} ${value}`}
          onClick={() => {
            setName(value);
            setError(null);
            setEditing(true);
          }}
          data-testid={`${testId}-rename`}
        >
          {saved ? (
            <SavedLabel saved />
          ) : (
            <>
              <Icon name="edit" />
              {editLabel}
            </>
          )}
        </button>
      )}
      {canEdit && (
        <Fold open={editing} className="rename-fold">
          <form
            className="copy-row"
            onSubmit={async (e) => {
              e.preventDefault();
              if (!t || t === value) return setEditing(false);
              try {
                await onSave(t);
                setEditing(false);
                setSaved(true);
                setTimeout(() => setSaved(false), 1800);
              } catch (err) {
                console.error(err);
                setError("Couldn't save the name. Check your connection and try again.");
              }
            }}
          >
            <input value={name} maxLength={max} onChange={(e) => setName(e.target.value)} aria-label={label} data-testid={`${testId}-input`} />
            <button className="btn btn-secondary btn-sm" disabled={!t} data-testid={`${testId}-save`}>
              <Icon name="check" />
              Save
            </button>
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => setEditing(false)}>
              <Icon name="close" />
              Cancel
            </button>
          </form>
          {extra}
          {error && <p className="error">{error}</p>}
        </Fold>
      )}
    </li>
  );
}

/** The care team's name and the children's names, in one place on the Team tab. */
function Names({ ctx }: { ctx: AppCtx }) {
  const { snap, isManager } = ctx;
  const group = snap.group!;
  return (
    <section className="section">
      <h2>Names</h2>
      <ul className="list">
        <RenameRow
          value={group.name}
          label="Care team name"
          max={60}
          canEdit={isManager}
          testId="team-name"
          onSave={(n) => renameGroup(group, n)}
        />
        {snap.patients.map((p) => (
          <RenameRow
            key={p.id}
            value={p.display_name}
            label={`New name for ${p.display_name}`}
            max={30}
            canEdit={isManager}
            lead={<ChildBadge name={p.display_name} index={childIndex(snap.patients, p.id)} />}
            testId="child-name"
            editLabel="Edit"
            onSave={(n) => renamePatient(group.id, p.id, n)}
            extra={
              <KidColorPicker
                name={p.display_name}
                value={childIndex(snap.patients, p.id)}
                onChange={(c) => void setPatientColor(group.id, p.id, c).catch(console.error)}
              />
            }
          />
        ))}
      </ul>
      {isManager && <p className="muted small">Add a child from Medicines.</p>}
    </section>
  );
}

/**
 * The top of the Medicines tab: a picture and a value for whether everything with a date on it is in date.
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
        <Icon name="given" />
        <span className="es-main">All in date</span>
        <span className="es-count">
          {dated} {dated === 1 ? 'medicine' : 'medicines'}
        </span>
      </p>
    );
  }
  return (
    <p className="notice expiry-summary" data-testid="expiry-summary" data-state={expired ? 'expired' : 'soon'}>
      <Icon name="expiry" />
      {expired > 0 && <span className="es-main">{expired} expired</span>}
      {soon > 0 && (
        <span className="es-main">
          {soon} {soon === 1 ? 'expires' : 'expire'} soon
        </span>
      )}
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
  const [stamped, setStamped] = useState<string | null>(null);
  const [childName, setChildName] = useState('');
  const [childColor, setChildColor] = useState<number | null>(null);
  const [addingChild, setAddingChild] = useState(false);
  const [folded, toggleFold] = useFolded(`meds.${gid}`);
  const arrivedMed = useArrived(snap.medications.map((m) => m.id));

  return (
    <section className={after ? 'med-tab' : 'section'}>
      {!after && <h2>Children & medicines</h2>}
      {after && <ExpirySummary meds={snap.medications.filter((m) => !m.archived)} />}
      {snap.patients.map((p) => {
        const many = !!after && snap.patients.length > 1;
        const isFolded = many && folded.has(p.id);
        const mineAll = snap.medications.filter((m) => m.patient_id === p.id);
        return (
        <div
          key={p.id}
          className={`subsection ${many ? 'kid-group' : ''}`}
          data-folded={isFolded || undefined}
          style={many ? { ['--kid' as string]: `var(--p${childIndex(snap.patients, p.id)})` } : undefined}
        >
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
          <Fold open={!isFolded} id={`meds-${p.id}`}>{(() => {
            const kid = childIndex(snap.patients, p.id);
            const row = (m: (typeof snap.medications)[number]) => (
                <li
                  key={m.id}
                  className={`label med-tile ${m.archived ? 'archived' : ''} ${arrivedMed(m.id) ? 'arrive-in' : ''}`}
                  data-kid={kid}
                  style={{ ['--kid' as string]: `var(--p${kid})` }}
                  data-testid={`med-tile-${m.name}`}
                >
                  {/* The same printed strip as the Today card: the name is the first thing you read. */}
                  <div className={`label-head med-tile-head ${stamped === m.id ? 'stamped' : ''}`}>
                    <MedIcon med={m} />
                    <span className="label-name"><span className="hl">{m.name}</span></span>
                    <span className="label-dose">
                      <span className="nw">
                        {m.dose_amount}{'\u00a0'}{m.dose_unit}
                      </span>
                      {m.purpose && <span> · {purposeText(m.purpose)}</span>}
                    </span>
                  </div>
                  <div className={`label-body ${editing === m.id ? '' : 'med-row'}`}>
                  {editing === m.id ? (
                    <MedicationForm
                      initial={{ ...m, on_hand: onHandLeft(m, snap.countedUses) }}
                      fixedPatientId={p.id}
                      submitLabel="Save"
                      onSubmit={async (input) => {
                        await saveMedication(gid, input, m.id, { previous: m, byName: ctx.me.display_name });
                        setEditing(null);
                        // The saved label presses on once, so you see which one changed.
                        setStamped(m.id);
                        setTimeout(() => setStamped((now) => (now === m.id ? null : now)), 700);
                      }}
                      onCancel={() => setEditing(null)}
                    />
                  ) : (
                    <>
                      <span className="med-row-text">
                        {/* Facts as picture plus value, so a sitter reading English as a second language doesn't parse a sentence. */}
                        <span className="facts-row med-facts">
                          {isDaily(m) && (
                            <span className="fact"><Icon name="interval" />Once a day, <span className="nw">{formatDailyTime(m.daily_at!)}</span></span>
                          )}
                          {m.interval_hours != null && !m.emergency && (
                            <span className="fact"><Icon name="interval" />Every {m.interval_hours}{'\u00a0'}h</span>
                          )}
                          {m.max_doses_per_day != null && (
                            <span className="fact"><Icon name="countLimit" />Up to {m.max_doses_per_day} in 24 h</span>
                          )}
                          {m.ingredient && (
                            <span className="fact" data-testid="med-ingredient"><Icon name="ingredient" />{ingredientLabel(m.ingredient)}</span>
                          )}
                          {m.place && (
                            <span className="fact"><Icon name="place" />{m.place}</span>
                          )}
                          {m.emergency && onHandLeft(m, snap.countedUses) != null && (
                            <span className={`fact${onHandLeft(m, snap.countedUses)! <= 1 ? ' left-low' : ''}`} data-testid="medicines-left">
                              <Icon name="onHand" />{onHandLeft(m, snap.countedUses)} left
                            </span>
                          )}
                          {m.archived && (
                            <span className="fact"><Icon name="hide" />Hidden</span>
                          )}
                        </span>
                        {(m.emergency || m.expires) && (() => {
                          // In date, in place: the expiry reads first, amber from 60 days before.
                          const r = readiness(m.expires, clock.now());
                          return (
                            <span className={`med-row-ready ready-${r.state}`} data-testid="medicines-ready">
                              <Icon name={r.state === 'ok' ? 'expiry' : 'notice'} />
                              {r.text}
                            </span>
                          );
                        })()}
                      </span>
                      {isManager && (
                        <span className="row-actions">
                          <button className="btn btn-ghost btn-sm" onClick={() => setEditing(m.id)}>
                            <Icon name="edit" />
                            Edit
                          </button>
                          <button
                            className="btn btn-ghost btn-sm"
                            onClick={() => setMedicationHidden(gid, m.id, !m.archived)}
                          >
                            <Icon name={m.archived ? 'show' : 'hide'} />
                            {m.archived ? 'Show' : 'Hide'}
                          </button>
                        </span>
                      )}
                    </>
                  )}
                  </div>
                </li>
            );
            const mine = snap.medications.filter((m) => m.patient_id === p.id);
            // On the Medicines tab, emergency medicines sit in their own group, as on Today.
            if (!after) return <ul className="tiles">{mine.map(row)}</ul>;
            const everyday = mine.filter((m) => !m.emergency);
            const emergency = mine.filter((m) => m.emergency);
            return (
              <>
                {everyday.length > 0 && <ul className="tiles">{everyday.map(row)}</ul>}
                {emergency.length > 0 && (
                  <>
                    <h3 className="group-h">For emergencies</h3>
                    <ul className="tiles">{emergency.map(row)}</ul>
                  </>
                )}
              </>
            );
          })()}
          {after?.(p.id)}</Fold>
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
          <Icon name="add" />
          Add a medicine
        </button>
      )}
      {isManager &&
        (addingChild ? (
          <div className="add-child">
          <div className="copy-row">
            <input value={childName} maxLength={30} placeholder="Child's name" onChange={(e) => setChildName(e.target.value)} />
            <button
              className="btn btn-secondary btn-sm"
              disabled={!childName.trim()}
              onClick={async () => {
                await addPatient(gid, childName.trim(), childColor ?? nextKidColor(snap.patients));
                setChildName('');
                setChildColor(null);
                setAddingChild(false);
              }}
            >
              <Icon name="add" />
              Add
            </button>
          </div>
          <KidColorPicker name={childName} value={childColor ?? nextKidColor(snap.patients)} onChange={setChildColor} />
          </div>
        ) : (
          <button className="btn btn-ghost" onClick={() => setAddingChild(true)}>
            <Icon name="add" />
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
  // With two or more children a sticker says whose medicine it is, on screen and on the printed label.
  const many = snap.patients.length > 1;
  const childOf = (m: { patient_id: string }) => snap.patients.find((p) => p.id === m.patient_id)?.display_name ?? '';
  const medName = (id: string) => {
    const m = snap.medications.find((x) => x.id === id);
    if (!m) return 'Removed medicine';
    return many && childOf(m) ? `${m.name} · ${childOf(m)}` : m.name;
  };

  return (
    <section className="section">
      <h2>Stickers</h2>
      <p className="facts-row sticker-how">
        <span className="fact"><Icon name="nfc" />Tap the tag to log</span>
        <span className="fact"><Icon name="qr" />Or scan its QR</span>
      </p>
      <ul className="list" data-testid="stickers" hidden={snap.stickers.length === 0}>
        {snap.stickers.map((s) => (
          <li key={s.id} className="list-row">
            <span className="sticker-row-text">
              <span className="sticker-med">{medName(s.medication_id)}</span>
              {s.label && (
                <span className="facts-row">
                  <span className="fact"><Icon name="place" />{s.label}</span>
                </span>
              )}
            </span>
            <span className="row-actions">
              <button className="btn btn-secondary btn-sm" onClick={() => setShowing(s)} data-testid="show-sticker">
                <Icon name="qr" />
                QR & link
              </button>
              {isManager && (
                <button className="btn btn-ghost btn-sm" onClick={() => deleteSticker(s.id)}>
                  <Icon name="remove" />
                  Delete
                </button>
              )}
            </span>
          </li>
        ))}
      </ul>
      {isManager && meds.length > 0 && (
        <div className="form panel">
          <div className="row">
            <Field label="Medicine">
              <select value={medId} onChange={(e) => setMedId(e.target.value)} data-testid="sticker-med">
                <option value="">Choose…</option>
                {meds.map((m) => (
                  <option key={m.id} value={m.id}>
                    {medName(m.id)}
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
            <Icon name="nfc" />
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
            <Icon name="print" />
            Print
          </button>
          <button className="btn btn-ghost" onClick={onClose}>
            <Icon name="close" />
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
const FEEDBACK_DRAFT = 'ohright.feedbackDraft';

function Feedback({ ctx }: { ctx: AppCtx }) {
  // The draft stays on this phone while you go try something in another tab (tester 12-08:
  // "I can't use the app while I'm writing"). Cleared once it's sent.
  const [text, setTextState] = useState(() => {
    try {
      return localStorage.getItem(FEEDBACK_DRAFT) ?? '';
    } catch {
      return '';
    }
  });
  const setText = (v: string | ((now: string) => string)) =>
    setTextState((now) => {
      const next = typeof v === 'function' ? v(now) : v;
      try {
        if (next) localStorage.setItem(FEEDBACK_DRAFT, next);
        else localStorage.removeItem(FEEDBACK_DRAFT);
      } catch {
        /* private mode: the draft just isn't kept */
      }
      return next;
    });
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
      <div className="panel">
      <p className="feedback-ask">What was confusing, slow or missing?</p>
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
          <Icon name="send" />
          Send
        </button>
        <span className="small muted" role="status" data-testid="feedback-status">
          {state === 'sent' ? 'Sent. Thank you.' : state === 'error' ? "Couldn't send. Try again." : ''}
        </span>
      </div>
      <p className="muted small feedback-note">Your draft stays here while you try things in other tabs. Your name and phone model are sent with it.</p>
      </div>
    </section>
  );
}
