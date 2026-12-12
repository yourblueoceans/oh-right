export type Role = 'manager' | 'helper';
export type DoseUnit = 'mg' | 'mL' | 'tablet' | 'drop' | 'puff' | 'pen';
export const DOSE_UNITS: DoseUnit[] = ['mg', 'mL', 'tablet', 'drop', 'puff', 'pen'];

/** What kind of medicine it is. Picking one sets the unit, so a liquid is always logged in mL. */
export type MedForm = 'liquid' | 'tablet' | 'chewable' | 'drops' | 'inhaler' | 'injector' | 'other';
export const MED_FORMS: Array<{ form: Exclude<MedForm, 'other'>; label: string; unit: DoseUnit; strengthEg: string }> = [
  { form: 'liquid', label: 'Liquid', unit: 'mL', strengthEg: '160 mg per 5 mL' },
  { form: 'tablet', label: 'Tablet or capsule', unit: 'tablet', strengthEg: '250 mg' },
  { form: 'chewable', label: 'Chewable', unit: 'tablet', strengthEg: '80 mg' },
  { form: 'drops', label: 'Eye or ear drops', unit: 'drop', strengthEg: '0.3%' },
  { form: 'inhaler', label: 'Inhaler', unit: 'puff', strengthEg: '90 mcg per puff' },
  { form: 'injector', label: 'Auto-injector', unit: 'pen', strengthEg: '0.15 mg' },
];
export const MED_FORM_KEYS: MedForm[] = [...MED_FORMS.map((f) => f.form), 'other'];
export type DoseSource = 'button' | 'nfc' | 'qr';
export type NoticeKind = 'too_soon' | 'over_daily' | 'dose_differs' | 'also_logged' | 'same_ingredient';

/**
 * The two fever and pain ingredients found in many children's products at once (FDA: "Do not use
 * more than one acetaminophen-containing product at a time"). Marking one lets the app say so when
 * two of a child's medicines share it. It never adds the amounts up or judges them.
 */
export type Ingredient = 'acetaminophen' | 'ibuprofen';
export const INGREDIENTS: Array<{ key: Ingredient; label: string; eg: string }> = [
  { key: 'acetaminophen', label: 'Acetaminophen', eg: 'Tylenol, APAP' },
  { key: 'ibuprofen', label: 'Ibuprofen', eg: 'Motrin, Advil' },
];
export const ingredientLabel = (k: Ingredient): string => INGREDIENTS.find((i) => i.key === k)?.label ?? k;

export interface Caregiver {
  id: string;
  display_name: string;
  disclaimer_version: string;
  group_id: string | null;
  /** False while a local change (e.g. joining) hasn't reached the server yet. */
  confirmed: boolean;
}

export interface CareGroup {
  id: string;
  name: string;
  helper_invites_enabled: boolean;
  manager_count: number;
  created_by: string;
}

export interface Member {
  caregiver_id: string;
  display_name: string;
  role: Role;
  joinedAtMs: number | null;
}

export interface Patient {
  id: string;
  display_name: string;
  /** The color a manager picked (0–5, the --p palette). Missing: the next one in the default order. */
  color?: number | null;
}

/** How the label says to give it. Only "scheduled" medicines get reminders and gap counts. */
export type ScheduleKind = 'scheduled' | 'as_needed';

/** The last change to a medicine's plan, so the other caregiver sees what changed. */
export interface PlanChange {
  by_id: string;
  by_name: string;
  atMs: number;
  from: {
    name: string;
    dose_amount: number;
    dose_unit: DoseUnit;
    interval_hours: number | null;
    max_doses_per_day: number | null;
    schedule?: ScheduleKind | null;
    emergency?: boolean;
    daily_at?: string | null;
  };
}

export interface Medication {
  id: string;
  patient_id: string;
  name: string;
  dose_amount: number;
  dose_unit: DoseUnit;
  interval_hours: number | null;
  max_doses_per_day: number | null;
  plan_note: string;
  archived: boolean;
  schedule: ScheduleKind | null;
  last_change: PlanChange | null;
  /** Null for medicines added before kinds existed. */
  form: MedForm | null;
  /** As printed on the label ("160 mg per 5 mL"). Empty when not given. */
  strength: string;
  /** An emergency medicine (EpiPen, rescue inhaler): home shows its date and place, not a schedule. */
  emergency: boolean;
  /** Month printed on the box, "2027-03". Empty when not given. */
  expires: string;
  /** Where it is kept ("School", "Backpack"). Empty when not given. */
  place: string;
  /** What it's for, as a parent would say it ("Infection", "Fever or pain"). Empty when not given. */
  purpose: string;
  /** Acetaminophen or ibuprofen, when the parent marked it. Null when not marked. */
  ingredient: Ingredient | null;
  /** Emergency medicines: how many pens or inhalers were there when a parent last counted. Null when not counted. */
  on_hand: number | null;
  /** When that count was saved (server time, ms). Uses logged after it are taken off the count. */
  on_hand_at_ms: number | null;
  /**
   * Once-a-day medicines (vitamins, a daily allergy or asthma medicine): the clock time the parent
   * gives it, "08:00". Null for everything else. The card then answers "given today?", not "how
   * many hours since?", so a dose a little early or late never reads as "too soon".
   */
  daily_at: string | null;
}

export interface Sticker {
  id: string;
  group_id: string;
  medication_id: string;
  label: string;
}

/** A dose event as the UI sees it. Times are epoch ms in the server-aligned clock. */
export interface DoseEvent {
  id: string;
  patient_id: string;
  medication_id: string;
  medication_name: string;
  caregiver_id: string;
  caregiver_name: string;
  dose_amount: number;
  dose_unit: DoseUnit;
  givenAtMs: number;
  receivedAtMs: number | null;
  source: DoseSource;
  sticker_id: string | null;
  status: 'given' | 'undone';
  undoneAtMs: number | null;
  undone_by: string | null;
  undone_by_name: string | null;
  /** Set when a manager put an undone record back: who and when. The undo above stays as a trace. */
  restoredAtMs: number | null;
  restored_by_name: string | null;
  notices_shown: NoticeKind[];
  /** A short note for the rest of the care team ("Spat out half"). Empty when none. */
  note: string;
  /** Set when someone moved the time afterwards ("forgot to log it"): who, when, and the time before. */
  timeChangedAtMs: number | null;
  time_changed_by_name: string | null;
  givenAtBeforeMs: number | null;
  /** Local-only: write not yet confirmed by the server. */
  pending: boolean;
}
