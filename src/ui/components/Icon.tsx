/**
 * One icon set for the whole app: Lucide (ISC license), drawn on a 24px grid with a 2px round
 * stroke, plus the one shape it lacks (an inhaler) drawn the same way. Icons sit on what you press
 * and on facts read at a glance (where a medicine is kept, its date, a note, the kind of medicine,
 * each notice), so a grandparent or a sitter new to English reads the picture first. Never one
 * beside a heading or as decoration (CLAUDE.md).
 *
 * Sized by CSS (`.ic`, 1.15em by default) so an icon grows with the text at 200% text size.
 */
import type { SVGProps } from 'react';
import {
  FlaskConical,
  X,
  Repeat,
  ArrowRight,
  Hourglass,
  ListOrdered,
  Pipette,
  Thermometer,
  Siren,
  PhoneCall,
  CircleHelp,
  AlarmClock,
  Check,
  CircleAlert,
  CirclePlus,
  Eye,
  EyeOff,
  Link,
  Nfc,
  Plus,
  QrCode,
  Send,
  Trash2,
  UserPlus,
  CircleCheck,
  NotebookPen,
  History as HistoryIcon,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ClipboardList,
  Clock3,
  Copy,
  Droplet,
  Ellipsis,
  CalendarClock,
  CalendarPlus,
  LogOut,
  MapPin,
  MessageSquareText,
  Pencil,
  Pill,
  PillBottle,
  Printer,
  RefreshCw,
  RotateCcw,
  School,
  Share,
  Smartphone,
  Syringe,
  Tablets,
  Users,
  WifiOff,
  type LucideIcon,
  ShieldCheck,
  HandHelping,
  CircleDashed,
  Stethoscope,
  Package,
} from 'lucide-react';

/** A metered-dose inhaler in Lucide's style: the canister in an L-shaped boot. */
function Inhaler(props: SVGProps<SVGSVGElement> & { size?: number; strokeWidth?: number }) {
  const { size, strokeWidth = 2, className, ...rest } = props;
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      width={size ?? 24}
      height={size ?? 24}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={strokeWidth}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden="true"
      {...rest}
    >
      <rect x="11" y="2" width="6" height="7" rx="1.5" />
      <path d="M9 9h10v10a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2v-2a2 2 0 0 1 2-2h3Z" />
    </svg>
  );
}

const ICONS = {
  back: ChevronLeft,
  more: ChevronRight,
  fold: ChevronDown,
  today: Clock3,
  medicines: Pill,
  history: ClipboardList,
  team: Users,
  place: MapPin,
  ingredient: FlaskConical,
  expiry: CalendarClock,
  note: MessageSquareText,
  edit: Pencil,
  copy: Copy,
  check: Check,
  share: Share,
  offline: WifiOff,
  reconnecting: RefreshCw,
  undo: RotateCcw,
  print: Printer,
  calendar: CalendarPlus,
  phone: Smartphone,
  leave: LogOut,
  school: School,
  log: CirclePlus,
  given: CircleCheck,
  add: Plus,
  remind: AlarmClock,
  qr: QrCode,
  nfc: Nfc,
  hide: EyeOff,
  show: Eye,
  remove: Trash2,
  invite: UserPlus,
  link: Link,
  send: Send,
  notice: CircleAlert,
  addNote: NotebookPen,
  earlier: HistoryIcon,
  manager: ShieldCheck,
  helper: HandHelping,
  pending: CircleDashed,
  help: CircleHelp,
  call: PhoneCall,
  close: X,
  interval: Repeat,
  next: ArrowRight,
  // Notices on the Confirm sheet: each says what it compares, in a picture.
  tooSoon: Hourglass,
  countLimit: ListOrdered,
  amount: Pipette,
  // What it is for ("For fever or pain").
  purpose: Stethoscope,
  // How many emergency pens or inhalers are left where they're kept.
  onHand: Package,
  // How a medicine is given.
  scheduled: AlarmClock,
  asNeeded: Thermometer,
  emergency: Siren,
  // Kinds of medicine, in the order of MED_FORMS.
  liquid: PillBottle,
  tablet: Pill,
  chewable: Tablets,
  drops: Droplet,
  inhaler: Inhaler as unknown as LucideIcon,
  injector: Syringe,
  other: Ellipsis,
} satisfies Record<string, LucideIcon>;

export type IconName = keyof typeof ICONS;

/**
 * `draw`: the icon draws itself on once, stroke by stroke, as SF Symbols 7's Draw On does, when the
 * state it stands for has just appeared (a notice in the confirm sheet, the tab you just picked,
 * the steps of How it works). Each stroke is given a length of 1 so one CSS animation fits any
 * shape; with reduced motion the icon is simply there.
 */
function setPathLength(svg: SVGSVGElement | null) {
  svg?.querySelectorAll('path, circle, rect, line, polyline, polygon, ellipse').forEach((el) => el.setAttribute('pathLength', '1'));
}

export function Icon({ name, className, strokeWidth, draw }: { name: IconName; className?: string; strokeWidth?: number; draw?: boolean }) {
  const C = ICONS[name] as LucideIcon;
  return (
    <C
      ref={draw ? setPathLength : undefined}
      className={`ic ic-${name}${draw ? ' ic-draw' : ''}${className ? ` ${className}` : ''}`}
      strokeWidth={strokeWidth ?? 2}
      aria-hidden="true"
      focusable="false"
    />
  );
}

/**
 * The picture for a medicine's kind. A medicine saved as "something else", or before kinds
 * existed, still gets one from its unit (2 drop → a drop, 2 tablet → a tablet), so every card
 * in a list carries a picture, not only some.
 */
export function kindIcon(m: { form: string | null; dose_unit: string }): IconName {
  if (m.form && m.form !== 'other' && m.form in ICONS) return m.form as IconName;
  const byUnit: Record<string, IconName> = { mL: 'liquid', tablet: 'tablet', drop: 'drops', puff: 'inhaler', pen: 'injector', mg: 'tablet' };
  return byUnit[m.dose_unit] ?? 'medicines';
}

/**
 * A medicine's mark: what kind it is (bottle, tablet, pen), white on the child's color, as Apple
 * Health and Medisafe give each medicine a colored shape. The color comes from the card's --kid,
 * so whose medicine it is reads before the name; the shape is never the only cue (the unit says it too).
 */
export function MedIcon({ med, size }: { med: { form: string | null; dose_unit: string }; size?: 'lg' }) {
  return (
    <span className={`med-ic${size ? ` med-ic-${size}` : ''}`} aria-hidden>
      <Icon name={kindIcon(med)} />
    </span>
  );
}
