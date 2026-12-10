import { useEffect, useRef, useState, type ReactNode } from 'react';
import { DISCLAIMER_CHECKBOX, DISCLAIMER_TEXT } from '../../config';
import { PolicyLinks } from '../screens/Policy';
import type { ConnState } from '../hooks';
import type { Member, Patient } from '../../domain/types';
import { navigate } from '../router';
import { inAppBrowser } from '../../data/firebase';
import { externalOpenUrl, isIOS } from '../../domain/inapp';
import { Icon } from './Icon';

/** Shown when the page was opened inside a chat app's browser (e.g. KakaoTalk). */
export function InAppBanner() {
  if (!inAppBrowser) return null;
  const target = externalOpenUrl(inAppBrowser, location.href);
  const browser = isIOS(navigator.userAgent) ? 'Safari' : 'Chrome';
  return (
    <div className="banner banner-warn inapp" data-testid="inapp-banner">
      <p>
        <strong>Please open this page in {browser}.</strong> Oh Right! may not work inside a chat app's browser.
        Use the menu (⋯) and choose "Open in {browser}", or copy the link and paste it into {browser}.
      </p>
      {target && (
        <a className="btn btn-secondary btn-sm" href={target}>
          Open in {browser}
        </a>
      )}
    </div>
  );
}

/** Short error code to show with a failure message, so a screenshot tells us what went wrong. */
export function errorCode(e: unknown): string {
  const c = (e as { code?: string })?.code;
  const name = (e as { name?: string })?.name;
  return c ?? name ?? 'unknown';
}

export function DisclaimerText() {
  return (
    <div className="disclaimer" data-testid="disclaimer">
      {DISCLAIMER_TEXT.map((p, i) => (
        <p key={i}>{p}</p>
      ))}
      <PolicyLinks />
    </div>
  );
}

export function DisclaimerCheck({ checked, onChange }: { checked: boolean; onChange: (v: boolean) => void }) {
  return (
    <label className="check">
      <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} />
      <span>{DISCLAIMER_CHECKBOX}</span>
    </label>
  );
}

const connLabel: Record<ConnState, string> = {
  online: 'Online',
  offline: 'Offline',
  reconnecting: 'Reconnecting',
};

/** Only shown when something is wrong: "Online" all the time is noise. */
export function ConnPill({ conn }: { conn: ConnState }) {
  if (conn === 'online') return null;
  return (
    <span className={`conn conn-${conn}`} data-testid="conn" role="status">
      <Icon name={conn === 'offline' ? 'offline' : 'reconnecting'} />
      {connLabel[conn]}
    </span>
  );
}

/** Each caregiver gets a steady color, in the order they joined, so "who" reads at a glance. */
export function personIndex(members: Member[], caregiverId: string): number {
  const order = [...members].sort((a, b) => (a.joinedAtMs ?? 0) - (b.joinedAtMs ?? 0));
  const i = order.findIndex((m) => m.caregiver_id === caregiverId);
  if (i >= 0) return i % 6;
  let h = 0;
  for (const c of caregiverId) h = (h * 31 + c.charCodeAt(0)) | 0;
  return Math.abs(h) % 6;
}

export function PersonChip({ name, index }: { name: string; index: number }) {
  return (
    <span className={`chip chip-${index}`} aria-hidden>
      {(name.trim()[0] ?? '?').toUpperCase()}
    </span>
  );
}

/**
 * A child's mark: a rounded square with the first letter, in the child's own color. Caregivers
 * are circles, so the two never read as the same thing, and the letter keeps it readable without
 * color (color-blind parents, a dim screen at night).
 */
const KID_ORDER = [5, 2, 3, 0, 1, 4];

export function childIndex(patients: Patient[], patientId: string): number {
  const i = patients.findIndex((p) => p.id === patientId);
  const picked = patients[i]?.color;
  if (picked != null) return picked;
  // Starts at the other end of the palette from caregivers, so the first child and the first
  // caregiver differ; the ochre comes last because it sits too close to the amber of a notice.
  return KID_ORDER[(i < 0 ? 0 : i) % KID_ORDER.length];
}

export function ChildBadge({ name, index, size }: { name: string; index: number; size?: 'lg' }) {
  return (
    <span className={`kid kid-${index} ${size === 'lg' ? 'kid-lg' : ''}`} aria-hidden>
      {(name.trim()[0] ?? '?').toUpperCase()}
    </span>
  );
}

/** Which children's lists are folded on this phone (per care team, per screen). */
export function useFolded(key: string): [Set<string>, (id: string) => void] {
  const storeKey = `ohr.folded.${key}`;
  const [folded, setFolded] = useState<Set<string>>(() => {
    try {
      return new Set(JSON.parse(localStorage.getItem(storeKey) ?? '[]') as string[]);
    } catch {
      return new Set();
    }
  });
  const toggle = (id: string) =>
    setFolded((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      try {
        localStorage.setItem(storeKey, JSON.stringify([...next]));
      } catch {
        /* private mode: folding still works until the page is closed */
      }
      return next;
    });
  return [folded, toggle];
}

/**
 * A child's heading when there is more than one child: tap to fold that child's cards away.
 * Folded, it still says how many medicines and when the last dose was, so nothing is hidden blind.
 */
export function ChildHead({
  name,
  index,
  open,
  onToggle,
  summary,
  controls,
}: {
  name: string;
  index: number;
  open: boolean;
  onToggle: () => void;
  summary: string;
  controls: string;
}) {
  return (
    <h2 className="child-h">
      <button className="child-head" aria-expanded={open} aria-controls={controls} onClick={onToggle} data-testid="child-head">
        <ChildBadge name={name} index={index} size="lg" />
        <span className="child-head-text">
          <span className="child-head-name">{name}</span>
          {!open && (
            <span className="child-head-sub" data-testid="child-summary">
              {summary}
            </span>
          )}
        </span>
        <FoldChev open={open} />
      </button>
    </h2>
  );
}

export function GearIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <circle cx="12" cy="12" r="3" />
      <path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z" />
    </svg>
  );
}

export function BrandMark() {
  return (
    <span className="brandmark">
      <svg viewBox="0 0 26 26" aria-hidden>
        <rect x="1" y="1" width="24" height="24" rx="7" fill="currentColor" />
        <path d="M7.5 13.5l3.5 3.5 7.5-8" stroke="var(--bg)" strokeWidth="2.6" fill="none" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
      Oh Right!
    </span>
  );
}

export function Header({ title, conn, back, right }: { title: string; conn?: ConnState; back?: string; right?: ReactNode }) {
  return (
    <header className="header">
      {back ? (
        <button className="icon-btn" aria-label="Back" onClick={() => navigate(back, { direction: 'back' })}>
          <Icon name="back" />
        </button>
      ) : (
        <span className="brand">Oh Right!</span>
      )}
      <span className="header-title">{title}</span>
      <span className="header-right">
        {conn && <ConnPill conn={conn} />}
        {right}
      </span>
    </header>
  );
}

export function OfflineBanner({ conn }: { conn: ConnState }) {
  if (conn !== 'offline') return null;
  return (
    <div className="banner banner-offline" data-testid="offline-banner">
      <Icon name="offline" />
      You're offline. Records from others may not show yet. Yours will send automatically when you're back online.
    </div>
  );
}

export function Field({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) {
  return (
    <label className="field">
      <span className="field-label">{label}</span>
      {children}
      {hint && <span className="field-hint">{hint}</span>}
    </label>
  );
}

/** What each rolling number last showed, so a card that re-mounts for a new record still rolls. */
const lastShown = new Map<string, string>();

/**
 * Text whose digits roll into place when they change (the minute ticking over, a count going
 * up when a record arrives), the way a clock face turns. Only the digits that changed move;
 * nothing moves the first time a number is shown, and nothing at all under Reduce Motion (CSS).
 * `id` names the number (for example a medicine's count today) so the change is seen even when
 * the element is new.
 */
export function Roll({ text, id }: { text: string; id?: string }) {
  const shown = useRef(false);
  const [before] = useState(() => (id ? lastShown.get(id) : undefined));
  useEffect(() => {
    shown.current = true;
  }, []);
  useEffect(() => {
    if (id) lastShown.set(id, text);
  }, [id, text]);
  const chars = Array.from(text);
  const prev = before == null ? null : Array.from(before);
  return (
    <span className="roll">
      {chars.map((ch, i) => {
        const fromRight = chars.length - i;
        const changedSinceLast = !!prev && prev[prev.length - fromRight] !== ch;
        // Keyed from the right, so 9 → 10 rolls the new tens digit and the ones digit, and 10 → 11 only the ones.
        return <RollChar key={`${fromRight}:${ch}`} ch={ch} animate={shown.current || changedSinceLast} />;
      })}
    </span>
  );
}

function RollChar({ ch, animate }: { ch: string; animate: boolean }) {
  // Decided once, when this character first appears.
  const [rolls] = useState(animate);
  // Only digits roll; words stay plain text so they wrap and read as before.
  if (!/[0-9]/.test(ch)) return <>{ch}</>;
  return <span className={rolls ? 'roll-ch roll-in' : 'roll-ch'}>{ch}</span>;
}

/** The fold arrow: points down when open, right when folded, and turns between the two. */
export function FoldChev({ open }: { open: boolean }) {
  return (
    <span className={`fold-chev ${open ? 'open' : ''}`} aria-hidden>
      <Icon name="fold" />
    </span>
  );
}

/**
 * Folded content that opens and closes in place: the height eases open so the eye follows what
 * appeared, and folded content leaves the tab order and the accessibility tree (visibility).
 * Stays mounted, so a half-typed form inside keeps its text while folded.
 */
export function Fold({ open, id, className, children }: { open: boolean; id?: string; className?: string; children: ReactNode }) {
  // Moves only after a tap has changed it: a screen that opens with a list already open stays still.
  const initial = useRef(open);
  const toggled = useRef(false);
  if (open !== initial.current) toggled.current = true;
  return (
    <div
      className={`fold${className ? ` ${className}` : ''}`}
      id={id}
      data-open={open ? 'true' : 'false'}
      data-moved={toggled.current || undefined}
      inert={!open}
    >
      <div className="fold-in">{children}</div>
    </div>
  );
}

/**
 * Which items arrived while this screen was open (a medicine just added, someone who just joined),
 * so only those settle into place. Items already there when the screen opened never move.
 */
export function useArrived(ids: string[]): (id: string) => boolean {
  const first = useRef<Set<string> | null>(null);
  const seen = useRef(new Map<string, number>());
  if (first.current === null) first.current = new Set(ids);
  for (const id of ids) if (!first.current.has(id) && !seen.current.has(id)) seen.current.set(id, Date.now());
  return (id) => {
    const at = seen.current.get(id);
    return at != null && Date.now() - at < 1500;
  };
}

/** "Saved" with a check that draws itself once, then goes back to the plain label. */
export function SavedLabel({ saved, label = 'Save', done = 'Saved' }: { saved: boolean; label?: string; done?: string }) {
  if (!saved) return <>{label}</>;
  return (
    <span className="saved" role="status">
      <Icon name="check" className="saved-check" strokeWidth={2.6} />
      {done}
    </span>
  );
}

/**
 * The top of every tab: whose app this is (the wordmark and the care team's name), then a big
 * title that names the screen and one line on what it is for. A parent who opens a tab cold
 * reads what they are looking at before they read anything on it.
 */
export function PageHead({
  team,
  title,
  lead,
  conn,
  titleTestId,
  leadTestId,
  className = '',
  help,
}: {
  help?: ReactNode;
  team: string;
  title: string;
  lead?: ReactNode;
  conn: ConnState;
  titleTestId?: string;
  leadTestId?: string;
  className?: string;
}) {
  return (
    <header className={`page-head ${className}`}>
      <div className="brand-line">
        <p className="brand">
          <span className="wordmark">Oh Right!</span>
          <span className="brand-team">{team}</span>
        </p>
        <ConnPill conn={conn} />
      </div>
      <div className="title-row">
        <h1 data-testid={titleTestId}>{title}</h1>
        {help}
      </div>
      {lead && <p className="page-lead" data-testid={leadTestId}>{lead}</p>}
    </header>
  );
}

/** The six child colors, named so the choice never rests on color alone. */
export const KID_COLORS: { index: number; name: string }[] = [
  { index: 5, name: 'Pink' },
  { index: 2, name: 'Purple' },
  { index: 3, name: 'Green' },
  { index: 0, name: 'Blue' },
  { index: 1, name: 'Orange' },
  { index: 4, name: 'Yellow' },
];

/** The color the next child gets if nobody picks one: the first not already taken. */
export function nextKidColor(patients: Patient[]): number {
  const taken = new Set(patients.map((p) => childIndex(patients, p.id)));
  return KID_COLORS.find((c) => !taken.has(c.index))?.index ?? KID_COLORS[patients.length % 6].index;
}

/** Pick a child's color: six named swatches, 48px each, the chosen one checked. */
export function KidColorPicker({
  value,
  onChange,
  name,
  testId = 'kid-color',
}: {
  value: number;
  onChange: (index: number) => void;
  name: string;
  testId?: string;
}) {
  return (
    <div className="kid-colors" role="radiogroup" aria-label={`Color for ${name || 'this child'}`} data-testid={testId}>
      {KID_COLORS.map((c) => (
        <button
          key={c.index}
          type="button"
          role="radio"
          aria-checked={value === c.index}
          aria-label={c.name}
          title={c.name}
          className={`kid-color kid-${c.index}`}
          onClick={() => onChange(c.index)}
          data-testid={`${testId}-${c.index}`}
        >
          {value === c.index && <Icon name="check" />}
        </button>
      ))}
    </div>
  );
}
