/**
 * Data access layer. Screens only call these functions, so the backend could be swapped
 * (spec: recordDose / undoDose / subscribeGroup behind a repository).
 */
import {
  EmailAuthProvider,
  GoogleAuthProvider,
  linkWithCredential,
  linkWithPopup,
  onAuthStateChanged,
  sendPasswordResetEmail,
  signInAnonymously,
  signInWithEmailAndPassword,
  signInWithPopup,
  reauthenticateWithCredential,
  reauthenticateWithPopup,
  type User,
} from 'firebase/auth';
import {
  Timestamp,
  collection,
  doc,
  getDoc,
  getDocs,
  increment,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  addDoc,
  updateDoc,
  deleteDoc,
  where,
  writeBatch,
  terminate,
  clearIndexedDbPersistence,
  limit,
  startAfter,
  type DocumentData,
  type Query,
  type QuerySnapshot,
  type DocumentSnapshot,
  type QueryDocumentSnapshot,
} from 'firebase/firestore';
import { auth, db } from './firebase';
import { DISCLAIMER_VERSION } from '../config';
import { newDoseId, newInviteCode, newStickerId, newTransferCode } from '../domain/ids';
import { clock } from './clock';
import { outboxDrop, outboxEntries, outboxPut, type OutboxEntry } from './outbox';
import { planDiffs } from '../domain/plan';
import { parseDailyTime } from '../domain/time';
import type {
  CareGroup,
  Caregiver,
  DoseEvent,
  DoseSource,
  DoseUnit,
  MedForm,
  Medication,
  Member,
  NoticeKind,
  Patient,
  PlanChange,
  ScheduleKind,
  Role,
  Sticker,
  Ingredient,
} from '../domain/types';
import { MED_FORM_KEYS } from '../domain/types';
import { HANDOFF_KINDS, HANDOFF_TO_MAX, type Handoff, type Suggestion } from '../domain/handoff';

// ---------------------------------------------------------------- auth

export function ensureSignedIn(): Promise<User> {
  return new Promise((resolve, reject) => {
    const off = onAuthStateChanged(auth, (user) => {
      off();
      if (user) resolve(user);
      else signInAnonymously(auth).then((c) => resolve(c.user), reject);
    });
  });
}

export function myUid(): string {
  const u = auth.currentUser;
  if (!u) throw new Error('Not signed in');
  return u.uid;
}

// ---------------------------------------------------------------- helpers

function tsMs(v: unknown): number | null {
  return v instanceof Timestamp ? v.toMillis() : null;
}

function errCode(e: unknown): string {
  return (e as { code?: string })?.code ?? 'unknown';
}

export function isPermissionDenied(e: unknown): boolean {
  return errCode(e) === 'permission-denied';
}

const caregiverRef = (uid: string) => doc(db, 'caregivers', uid);
const groupRef = (gid: string) => doc(db, 'groups', gid);
const memberRef = (gid: string, uid: string) => doc(db, 'groups', gid, 'members', uid);
const inviteRef = (code: string) => doc(db, 'invites', code);

// ---------------------------------------------------------------- caregiver

export function subscribeCaregiver(uid: string, cb: (c: Caregiver | null) => void, onError: (e: unknown) => void) {
  return onSnapshot(
    caregiverRef(uid),
    { includeMetadataChanges: true },
    (s) => {
      if (!s.exists()) return cb(null);
      const d = s.data();
      cb({
        id: s.id,
        display_name: d.display_name,
        disclaimer_version: d.disclaimer_version,
        group_id: d.group_id ?? null,
        confirmed: !s.metadata.hasPendingWrites,
      });
    },
    onError,
  );
}

function caregiverWrite(displayName: string, isNew: boolean, groupId: string | null) {
  return {
    display_name: displayName,
    disclaimer_version: DISCLAIMER_VERSION,
    disclaimer_accepted_at: serverTimestamp(),
    group_id: groupId,
    ...(isNew ? { created_at: serverTimestamp() } : {}),
  };
}

export async function acceptDisclaimerAgain(): Promise<void> {
  await updateDoc(caregiverRef(myUid()), {
    disclaimer_version: DISCLAIMER_VERSION,
    disclaimer_accepted_at: serverTimestamp(),
  });
}

/** Measure server-vs-device clock difference by round-tripping a server timestamp (S9). */
export async function measureClockOffset(): Promise<void> {
  const uid = myUid();
  const t0 = Date.now();
  await updateDoc(caregiverRef(uid), { clock_ping: serverTimestamp() });
  const t1 = Date.now();
  const s = await getDoc(caregiverRef(uid));
  const server = tsMs(s.get('clock_ping'));
  if (server != null) clock.setMeasuredOffset(server - (t0 + t1) / 2);
}

// ---------------------------------------------------------------- group create / join / leave

const invitesRef = (gid: string) => doc(db, 'groups', gid, 'private', 'invites');
const joinRef = (gid: string, uid: string) => doc(db, 'groups', gid, 'joins', uid);

/** Current invite codes. Managers only: helpers must never be able to read these. */
export interface GroupInvites {
  manager: string | null;
  helper: string | null;
}

export function subscribeInvites(gid: string, cb: (i: GroupInvites) => void): () => void {
  return onSnapshot(
    invitesRef(gid),
    (s) => cb({ manager: s.get('manager_invite_code') ?? null, helper: s.get('helper_invite_code') ?? null }),
    (e) => console.error(e),
  );
}

async function readInvites(gid: string): Promise<GroupInvites> {
  const s = await getDoc(invitesRef(gid));
  return { manager: s.get('manager_invite_code') ?? null, helper: s.get('helper_invite_code') ?? null };
}

export async function createGroup(args: { displayName: string; groupName: string; caregiverExists: boolean }) {
  const uid = myUid();
  const gid = doc(collection(db, 'groups')).id;
  const code = newInviteCode();
  const b = writeBatch(db);
  b.set(caregiverRef(uid), caregiverWrite(args.displayName, !args.caregiverExists, gid), { merge: true });
  b.set(groupRef(gid), {
    name: args.groupName,
    helper_invites_enabled: false,
    manager_count: 1,
    created_by: uid,
    created_at: serverTimestamp(),
  });
  b.set(memberRef(gid, uid), {
    caregiver_id: uid,
    display_name: args.displayName,
    role: 'manager',
    joined_at: serverTimestamp(),
  });
  b.set(invitesRef(gid), { manager_invite_code: code, helper_invite_code: null });
  b.set(inviteRef(code), {
    group_id: gid,
    group_name: args.groupName,
    role: 'manager',
    created_by: uid,
    created_at: serverTimestamp(),
  });
  await b.commit();
  return gid;
}

export interface InviteInfo {
  code: string;
  group_id: string;
  group_name: string;
  role: Role;
}

export async function lookupInvite(code: string): Promise<InviteInfo | null> {
  try {
    const s = await getDoc(inviteRef(code));
    if (!s.exists()) return null;
    const d = s.data();
    return { code, group_id: d.group_id, group_name: d.group_name, role: d.role };
  } catch (e) {
    if (isPermissionDenied(e)) return null;
    throw e;
  }
}

export type JoinResult = 'ok' | 'full' | 'invalid';

/** Remove my membership (and free my manager slot) inside a batch. */
function addLeave(b: ReturnType<typeof writeBatch>, gid: string, uid: string, role: Role) {
  b.delete(memberRef(gid, uid));
  b.delete(joinRef(gid, uid));
  if (role === 'manager') b.update(groupRef(gid), { manager_count: increment(-1) });
}

export async function joinGroup(args: {
  invite: InviteInfo;
  displayName: string;
  caregiverExists: boolean;
  /** The group I'm in now, if any: joining another one leaves it in the same batch. */
  previous?: { gid: string; role: Role } | null;
}): Promise<JoinResult> {
  const uid = myUid();
  const { invite, previous } = args;
  const b = writeBatch(db);
  if (previous && previous.gid !== invite.group_id) addLeave(b, previous.gid, uid, previous.role);
  b.set(caregiverRef(uid), caregiverWrite(args.displayName, !args.caregiverExists, invite.group_id), { merge: true });
  b.set(joinRef(invite.group_id, uid), { invite_code: invite.code });
  b.set(memberRef(invite.group_id, uid), {
    caregiver_id: uid,
    display_name: args.displayName,
    role: invite.role,
    joined_at: serverTimestamp(),
  });
  if (invite.role === 'manager') b.update(groupRef(invite.group_id), { manager_count: increment(1) });
  try {
    await b.commit();
    return 'ok';
  } catch (e) {
    if (!isPermissionDenied(e)) throw e;
    // An earlier try may already have gone through (e.g. the reply was lost in a chat app's
    // browser). Then I'm a member and the rules refuse re-adding me: that's success, not "full".
    if (await isMemberOf(invite.group_id, uid)) {
      await setDoc(caregiverRef(uid), caregiverWrite(args.displayName, !args.caregiverExists, invite.group_id), { merge: true });
      return 'ok';
    }
    // Rules refuse a manager join once 2 managers exist, or when the invite was replaced.
    const still = await lookupInvite(invite.code);
    return still && invite.role === 'manager' ? 'full' : 'invalid';
  }
}

// ---------- moving to another browser or phone ----------

export const TRANSFER_MINUTES = 15;
const transferRef = (code: string) => doc(db, 'transfers', code);

export interface TransferInfo {
  code: string;
  group_id: string;
  group_name: string;
  from_uid: string;
  role: Role;
  display_name: string;
  expiresAtMs: number;
}

/** Make a one-time link that moves my place in the group to another browser. */
export async function createTransfer(group: CareGroup, me: Member): Promise<string> {
  const code = newTransferCode();
  await setDoc(transferRef(code), {
    group_id: group.id,
    group_name: group.name,
    from_uid: myUid(),
    role: me.role,
    display_name: me.display_name,
    created_at: serverTimestamp(),
  });
  return code;
}

export async function lookupTransfer(code: string): Promise<TransferInfo | null> {
  try {
    const s = await getDoc(transferRef(code));
    if (!s.exists()) return null;
    const d = s.data();
    const created = tsMs(d.created_at) ?? clock.now();
    return {
      code,
      group_id: d.group_id,
      group_name: d.group_name,
      from_uid: d.from_uid,
      role: d.role,
      display_name: d.display_name,
      expiresAtMs: created + TRANSFER_MINUTES * 60_000,
    };
  } catch (e) {
    if (isPermissionDenied(e)) return null;
    throw e;
  }
}

/**
 * Take over the place in the link: in one batch my new membership is created with the same
 * name and role, the old one is removed and the link is used up. The manager count is unchanged.
 */
export async function redeemTransfer(args: {
  transfer: TransferInfo;
  caregiverExists: boolean;
  previous?: { gid: string; role: Role } | null;
}): Promise<'ok' | 'invalid'> {
  const uid = myUid();
  const { transfer: t, previous } = args;
  const b = writeBatch(db);
  if (previous && previous.gid !== t.group_id) addLeave(b, previous.gid, uid, previous.role);
  b.set(caregiverRef(uid), caregiverWrite(t.display_name, !args.caregiverExists, t.group_id), { merge: true });
  b.set(joinRef(t.group_id, uid), { transfer_code: t.code });
  b.set(memberRef(t.group_id, uid), {
    caregiver_id: uid,
    display_name: t.display_name,
    role: t.role,
    joined_at: serverTimestamp(),
  });
  b.delete(memberRef(t.group_id, t.from_uid));
  b.delete(transferRef(t.code));
  try {
    await b.commit();
    return 'ok';
  } catch (e) {
    if (!isPermissionDenied(e)) throw e;
    if (await isMemberOf(t.group_id, uid)) {
      // An earlier try went through but its reply was lost.
      await setDoc(caregiverRef(uid), caregiverWrite(t.display_name, !args.caregiverExists, t.group_id), { merge: true });
      return 'ok';
    }
    return 'invalid';
  }
}

async function isMemberOf(gid: string, uid: string): Promise<boolean> {
  try {
    return (await getDoc(memberRef(gid, uid))).exists();
  } catch {
    return false; // not a member: the rules don't let me read it
  }
}

export async function leaveGroup(gid: string, role: Role): Promise<void> {
  const uid = myUid();
  const b = writeBatch(db);
  addLeave(b, gid, uid, role);
  b.update(caregiverRef(uid), { group_id: null });
  await b.commit();
}

/** After being removed from a group, forget it locally so the person can start over. */
export async function clearMyGroup(): Promise<void> {
  await updateDoc(caregiverRef(myUid()), { group_id: null });
}

export async function removeHelper(gid: string, uid: string): Promise<void> {
  const b = writeBatch(db);
  b.delete(memberRef(gid, uid));
  b.delete(joinRef(gid, uid));
  await b.commit();
}

export async function updateMyName(gid: string, name: string): Promise<void> {
  const uid = myUid();
  const b = writeBatch(db);
  b.update(memberRef(gid, uid), { display_name: name });
  b.update(caregiverRef(uid), { display_name: name });
  await b.commit();
}

export async function renameGroup(group: CareGroup, name: string): Promise<void> {
  const inv = await readInvites(group.id);
  const b = writeBatch(db);
  b.update(groupRef(group.id), { name });
  // Keep the name shown on the Join screen in sync.
  if (inv.manager) b.update(inviteRef(inv.manager), { group_name: name });
  if (inv.helper) b.update(inviteRef(inv.helper), { group_name: name });
  await b.commit();
}

export async function regenerateManagerInvite(group: CareGroup, current: GroupInvites): Promise<void> {
  const code = newInviteCode();
  const b = writeBatch(db);
  if (current.manager) b.delete(inviteRef(current.manager));
  b.set(inviteRef(code), {
    group_id: group.id,
    group_name: group.name,
    role: 'manager',
    created_by: myUid(),
    created_at: serverTimestamp(),
  });
  b.set(invitesRef(group.id), { manager_invite_code: code }, { merge: true });
  await b.commit();
}

/** Premium switch. In the prototype it just turns helper invites on/off without payment. */
export async function setHelperInvites(group: CareGroup, current: GroupInvites, enabled: boolean): Promise<void> {
  const b = writeBatch(db);
  if (current.helper) b.delete(inviteRef(current.helper));
  if (enabled) {
    const code = newInviteCode();
    b.update(groupRef(group.id), { helper_invites_enabled: true });
    b.set(invitesRef(group.id), { helper_invite_code: code }, { merge: true });
    b.set(inviteRef(code), {
      group_id: group.id,
      group_name: group.name,
      role: 'helper',
      created_by: myUid(),
      created_at: serverTimestamp(),
    });
  } else {
    b.update(groupRef(group.id), { helper_invites_enabled: false });
    b.set(invitesRef(group.id), { helper_invite_code: null }, { merge: true });
  }
  await b.commit();
}

// ---------------------------------------------------------------- patients / medications / stickers

export async function addPatient(gid: string, name: string, color: number | null = null): Promise<string> {
  const ref = doc(collection(db, 'groups', gid, 'patients'));
  await setDoc(ref, { group_id: gid, display_name: name, color, created_at: serverTimestamp() });
  return ref.id;
}

/** A manager picks the child's color: the badge and the strip on that child's medicine cards. */
export async function setPatientColor(gid: string, pid: string, color: number): Promise<void> {
  await updateDoc(doc(db, 'groups', gid, 'patients', pid), { group_id: gid, color });
}

/** A manager renames a child (a nickname, a spelling fix). Records keep their medicine, not the name. */
export async function renamePatient(gid: string, pid: string, name: string): Promise<void> {
  await updateDoc(doc(db, 'groups', gid, 'patients', pid), { group_id: gid, display_name: name });
}

export interface MedicationInput {
  patient_id: string;
  name: string;
  dose_amount: number;
  dose_unit: DoseUnit;
  interval_hours: number | null;
  max_doses_per_day: number | null;
  plan_note: string;
  archived: boolean;
  schedule: ScheduleKind | null;
  form: MedForm | null;
  strength: string;
  emergency: boolean;
  expires: string;
  place: string;
  purpose: string;
  ingredient: Ingredient | null;
  /** Emergency medicines: how many are there now (null: not counted). */
  on_hand: number | null;
  /**
   * Only when putting a saved medicine back exactly as it was (Undo, Change back): the time its
   * count was taken. Left out by the form, whose count is "what's there now", so it starts fresh.
   */
  on_hand_at_ms?: number | null;
  /** Once-a-day medicines: the usual clock time, "08:00". Null for everything else. */
  daily_at: string | null;
}

/** A medicine as the form would send it, so a change can be put back exactly as it was. */
export function medInput(m: Medication): MedicationInput {
  return {
    patient_id: m.patient_id,
    name: m.name,
    dose_amount: m.dose_amount,
    dose_unit: m.dose_unit,
    interval_hours: m.interval_hours,
    max_doses_per_day: m.max_doses_per_day,
    plan_note: m.plan_note,
    archived: m.archived,
    schedule: m.schedule,
    form: m.form,
    strength: m.strength,
    emergency: m.emergency,
    expires: m.expires,
    place: m.place,
    purpose: m.purpose,
    ingredient: m.ingredient,
    on_hand: m.on_hand,
    on_hand_at_ms: m.on_hand_at_ms,
    daily_at: m.daily_at,
  };
}

/**
 * When the count was taken. The form shows what is left now and every save from it is a fresh
 * count (so refilling back to the first number also starts over); a put-back keeps its old time.
 */
function onHandAt(input: MedicationInput) {
  if (input.on_hand == null) return null;
  if (input.on_hand_at_ms !== undefined) return input.on_hand_at_ms == null ? null : Timestamp.fromMillis(input.on_hand_at_ms);
  return serverTimestamp();
}

/**
 * Create a medicine, or update one. When an update changes the plan (name, dose, schedule),
 * it records who changed it and what it was, so the other phone can show "Changed by ...".
 */
export async function saveMedication(
  gid: string,
  input: MedicationInput,
  id?: string,
  edit?: { previous: Medication; byName: string },
): Promise<string> {
  if (!id) {
    const ref = doc(collection(db, 'groups', gid, 'medications'));
    const { on_hand_at_ms: _ms, ...fields } = input;
    await setDoc(ref, { ...fields, group_id: gid, last_change: null, on_hand_at: onHandAt(input) });
    return ref.id;
  }
  const ref = doc(db, 'groups', gid, 'medications', id);
  const prev = edit?.previous;
  const changedPlan = prev ? planDiffs(prev, input).length > 0 : false;
  const { on_hand_at_ms: _ms, ...fields } = input;
  await updateDoc(ref, {
    ...fields,
    group_id: gid,
    on_hand_at: onHandAt(input),
    ...(changedPlan && prev
      ? {
          last_change: {
            by_id: myUid(),
            by_name: edit!.byName,
            at: serverTimestamp(),
            from: {
              name: prev.name,
              dose_amount: prev.dose_amount,
              dose_unit: prev.dose_unit,
              interval_hours: prev.interval_hours,
              max_doses_per_day: prev.max_doses_per_day,
              schedule: prev.schedule,
              emergency: prev.emergency,
              daily_at: prev.daily_at,
            },
          },
        }
      : {}),
  });
  return id;
}

export async function setMedicationHidden(gid: string, id: string, archived: boolean): Promise<void> {
  await updateDoc(doc(db, 'groups', gid, 'medications', id), { archived });
}

export async function createSticker(gid: string, med: Medication, label: string): Promise<string> {
  const id = newStickerId();
  await setDoc(doc(db, 'stickers', id), {
    group_id: gid,
    medication_id: med.id,
    patient_id: med.patient_id,
    label,
    created_at: serverTimestamp(),
  });
  return id;
}

export async function deleteSticker(id: string): Promise<void> {
  await deleteDoc(doc(db, 'stickers', id));
}

/** Resolve /t/<sticker_id>. Returns null for unknown stickers AND for non-members (same answer). */
export async function getSticker(id: string): Promise<Sticker | null> {
  try {
    const s = await getDoc(doc(db, 'stickers', id));
    if (!s.exists()) return null;
    const d = s.data();
    return { id: s.id, group_id: d.group_id, medication_id: d.medication_id, label: d.label ?? '' };
  } catch (e) {
    if (isPermissionDenied(e)) return null;
    throw e;
  }
}

// ---------------------------------------------------------------- dose events

export interface RecordDoseInput {
  gid: string;
  medication: Medication;
  caregiverName: string;
  doseAmount: number;
  source: DoseSource;
  stickerId: string | null;
  notices: NoticeKind[];
  /** Optional note for the care team, trimmed; at most DOSE_NOTE_MAX characters. */
  note?: string;
  /** When it was given, if earlier than now. Defaults to the moment of the tap. */
  givenAtMs?: number;
}

/**
 * Optimistic: returns immediately with the event id. The SDK shows it locally at once (S2),
 * keeps it if offline and re-sends on reconnect (S3). The id is the idempotency key (S4).
 */
export const DOSE_NOTE_MAX = 200;

export function recordDose(input: RecordDoseInput, onError: (e: unknown) => void): string {
  const id = newDoseId();
  const uid = myUid();
  const data = {
    id,
    group_id: input.gid,
    patient_id: input.medication.patient_id,
    medication_id: input.medication.id,
    medication_name: input.medication.name,
    caregiver_id: uid,
    caregiver_name: input.caregiverName,
    dose_amount: input.doseAmount,
    dose_unit: input.medication.dose_unit,
    given_at_ms: input.givenAtMs ?? clock.now(),
    source: input.source,
    sticker_id: input.stickerId,
    status: 'given',
    undone_at: null,
    undone_by: null,
    undone_by_name: null,
    notices_shown: input.notices,
    // Only written when there is one, so older records and the rules stay as they were.
    ...(input.note?.trim() ? { note: input.note.trim().slice(0, DOSE_NOTE_MAX) } : {}),
  };
  // Kept on the phone first, so closing the app right after the tap can't lose it.
  outboxPut(id, { gid: input.gid, uid, data });
  sendDose(input.gid, id, data).catch(onError);
  return id;
}

function sendDose(gid: string, id: string, data: OutboxEntry['data']): Promise<void> {
  const { given_at_ms, ...rest } = data;
  return setDoc(doc(db, 'groups', gid, 'doses', id), {
    ...rest,
    given_at: Timestamp.fromMillis(given_at_ms),
    received_at: serverTimestamp(),
  }).then(
    () => outboxDrop(id),
    (e) => {
      // Refused for good (e.g. no longer in the group): nothing more to retry.
      if (isPermissionDenied(e)) outboxDrop(id);
      throw e;
    },
  );
}

/**
 * Send again any record the server never confirmed (the app was closed or reloaded too soon).
 * Only if it isn't there already (server, or this phone's cache when offline), so a record
 * that did arrive, and maybe was undone since, is never written over.
 */
export function replayOutbox(gid: string, uid: string) {
  for (const [id, entry] of outboxEntries()) {
    if (entry.gid !== gid || entry.uid !== uid) continue;
    getDoc(doc(db, 'groups', gid, 'doses', id))
      .then(
        (snap) => (snap.exists() ? outboxDrop(id) : sendDose(gid, id, entry.data)),
        // Offline and not in this phone's cache: queue it now, it goes out when back online.
        (e) => (errCode(e) === 'unavailable' ? sendDose(gid, id, entry.data) : Promise.reject(e)),
      )
      .catch((e) => {
        if (!isPermissionDenied(e)) console.error(e);
      });
  }
}

export function undoDose(gid: string, doseId: string, myName: string, onError: (e: unknown) => void): void {
  updateDoc(doc(db, 'groups', gid, 'doses', doseId), {
    status: 'undone',
    undone_at: serverTimestamp(),
    undone_by: myUid(),
    undone_by_name: myName,
  }).catch(onError);
}

/** Put back a record that was undone by mistake (managers, last 24 hours). The undo stays as a trace. */
export function restoreDose(gid: string, doseId: string, myName: string, onError: (e: unknown) => void): void {
  updateDoc(doc(db, 'groups', gid, 'doses', doseId), {
    status: 'given',
    restored_at: serverTimestamp(),
    restored_by: myUid(),
    restored_by_name: myName,
  }).catch(onError);
}

/** Managers can move a record from the last 24 hours to another time in the last 24 hours. */
export const TIME_CHANGE_WINDOW_MS = 24 * 3_600_000;

export function changeDoseTime(
  gid: string,
  dose: { id: string; givenAtMs: number },
  toMs: number,
  myName: string,
  onError: (e: unknown) => void,
): void {
  updateDoc(doc(db, 'groups', gid, 'doses', dose.id), {
    given_at: Timestamp.fromMillis(toMs),
    given_at_before: Timestamp.fromMillis(dose.givenAtMs),
    time_changed_at: serverTimestamp(),
    time_changed_by: myUid(),
    time_changed_by_name: myName,
  }).catch(onError);
}

// ---------------------------------------------------------------- school handoff

/**
 * Put things on a child's school list for a school year. Managers only (rules).
 * Optimistic like a dose: shows at once, goes out when online.
 */
export function addHandoffs(
  gid: string,
  patientId: string,
  year: string,
  items: Suggestion[],
  onError: (e: unknown) => void,
): string[] {
  const b = writeBatch(db);
  const ids: string[] = [];
  for (const it of items) {
    const ref = doc(collection(db, 'groups', gid, 'handoffs'));
    ids.push(ref.id);
    b.set(ref, {
      group_id: gid,
      patient_id: patientId,
      school_year: year,
      label: it.label,
      kind: it.kind,
      medication_id: it.medication_id,
      added_by: myUid(),
      added_at: serverTimestamp(),
      removed: false,
      handed_to: null,
      handed_at: null,
      handed_by: null,
      handed_by_name: null,
      handed_recorded_at: null,
      undone_by: null,
      undone_by_name: null,
      undone_at: null,
    });
  }
  b.commit().catch(onError);
  return ids;
}

/** "Nurse Kim took it": anyone in the care team, always as themselves. */
export function markHandedOver(
  gid: string,
  id: string,
  args: { to: string; atMs: number; myName: string },
  onError: (e: unknown) => void,
): void {
  updateDoc(doc(db, 'groups', gid, 'handoffs', id), {
    handed_to: args.to.trim().replace(/\s+/g, ' ').slice(0, HANDOFF_TO_MAX),
    handed_at: Timestamp.fromMillis(args.atMs),
    handed_by: myUid(),
    handed_by_name: args.myName,
    handed_recorded_at: serverTimestamp(),
  }).catch(onError);
}

/** Take a handoff back (logged by mistake). Managers only; leaves who did it and when. */
export function undoHandover(gid: string, id: string, myName: string, onError: (e: unknown) => void): void {
  updateDoc(doc(db, 'groups', gid, 'handoffs', id), {
    handed_to: null,
    handed_at: null,
    handed_by: null,
    handed_by_name: null,
    handed_recorded_at: null,
    undone_by: myUid(),
    undone_by_name: myName,
    undone_at: serverTimestamp(),
  }).catch(onError);
}

/** Take an item off the list, or put it back. Only while it hasn't been handed over. */
export function setHandoffRemoved(gid: string, id: string, removed: boolean, onError: (e: unknown) => void): void {
  updateDoc(doc(db, 'groups', gid, 'handoffs', id), { removed }).catch(onError);
}

function toHandoff(s: QueryDocumentSnapshot<DocumentData>): Handoff {
  const d = s.data({ serverTimestamps: 'estimate' });
  const handedAt = tsMs(d.handed_at);
  return {
    id: s.id,
    patient_id: d.patient_id,
    school_year: d.school_year,
    label: d.label ?? '',
    kind: HANDOFF_KINDS.includes(d.kind) ? d.kind : 'other',
    medication_id: typeof d.medication_id === 'string' ? d.medication_id : null,
    addedAtMs: tsMs(d.added_at) ?? 0,
    removed: d.removed === true,
    handed:
      typeof d.handed_to === 'string' && handedAt != null
        ? { to: d.handed_to, atMs: handedAt, by_id: d.handed_by ?? '', by_name: d.handed_by_name ?? '' }
        : null,
    undone: typeof d.undone_by_name === 'string' ? { by_name: d.undone_by_name, atMs: tsMs(d.undone_at) ?? 0 } : null,
    pending: s.metadata.hasPendingWrites,
  };
}

// ---------------------------------------------------------------- live group subscription

export interface GroupSnapshot {
  group: CareGroup | null;
  members: Member[];
  patients: Patient[];
  medications: Medication[];
  doses: DoseEvent[];
  /** Every use of each counted emergency medicine (all time, not just the newest 300 records), so "2 left" never goes back up. */
  countedUses: DoseEvent[];
  stickers: Sticker[];
  /** School handoff items, every school year (a handful a year). */
  handoffs: Handoff[];
  /** True while any listener is still showing cached (possibly stale) data. */
  fromCache: boolean;
  loaded: boolean;
  /** Every listener has answered at least once (cache or server), so the screen won't jump as lists fill in. */
  complete: boolean;
  removed: boolean;
}

function toDose(s: QueryDocumentSnapshot<DocumentData>): DoseEvent {
  const d = s.data({ serverTimestamps: 'estimate' });
  return {
    id: s.id,
    patient_id: d.patient_id,
    medication_id: d.medication_id,
    medication_name: d.medication_name ?? '',
    caregiver_id: d.caregiver_id,
    caregiver_name: d.caregiver_name ?? '',
    dose_amount: d.dose_amount,
    dose_unit: d.dose_unit,
    givenAtMs: tsMs(d.given_at) ?? 0,
    receivedAtMs: tsMs(d.received_at),
    source: d.source,
    sticker_id: d.sticker_id ?? null,
    status: d.status,
    undoneAtMs: tsMs(d.undone_at),
    undone_by: d.undone_by ?? null,
    undone_by_name: d.undone_by_name ?? null,
    restoredAtMs: tsMs(d.restored_at),
    restored_by_name: d.restored_by_name ?? null,
    notices_shown: d.notices_shown ?? [],
    note: typeof d.note === 'string' ? d.note : '',
    timeChangedAtMs: tsMs(d.time_changed_at),
    time_changed_by_name: d.time_changed_by_name ?? null,
    givenAtBeforeMs: tsMs(d.given_at_before),
    pending: s.metadata.hasPendingWrites,
  };
}

function toPlanChange(c: DocumentData | null | undefined): PlanChange | null {
  if (!c || typeof c !== 'object' || !c.from) return null;
  return {
    by_id: c.by_id,
    by_name: c.by_name ?? '',
    atMs: tsMs(c.at) ?? 0,
    from: {
      name: c.from.name ?? '',
      dose_amount: c.from.dose_amount,
      dose_unit: c.from.dose_unit,
      interval_hours: c.from.interval_hours ?? null,
      max_doses_per_day: c.from.max_doses_per_day ?? null,
      ...('schedule' in c.from ? { schedule: c.from.schedule ?? null } : {}),
      ...(typeof c.from.emergency === 'boolean' ? { emergency: c.from.emergency } : {}),
      daily_at: parseDailyTime(c.from.daily_at) ? c.from.daily_at : null,
    },
  };
}

function toGroup(s: DocumentSnapshot<DocumentData>): CareGroup | null {
  if (!s.exists()) return null;
  const d = s.data();
  return {
    id: s.id,
    name: d.name,
    helper_invites_enabled: !!d.helper_invites_enabled,
    manager_count: d.manager_count ?? 0,
    created_by: d.created_by,
  };
}

/**
 * Records for the history report, newest first. A one-time read (works from the offline
 * cache too). Single-field range + order on given_at: no composite index needed.
 */
export const MAX_REPORT_RECORDS = 10_000;

export async function fetchDoses(
  gid: string,
  fromMs: number | null,
  max = MAX_REPORT_RECORDS,
  pageSize = 1000,
): Promise<{ events: DoseEvent[]; truncated: boolean }> {
  const col = collection(db, 'groups', gid, 'doses');
  const base = fromMs == null ? [] : [where('given_at', '>=', Timestamp.fromMillis(fromMs))];
  const events: DoseEvent[] = [];
  let after: QueryDocumentSnapshot<DocumentData> | null = null;
  // Page through, newest first, so nothing is silently dropped; stop at `max` and say so.
  while (events.length < max) {
    const n = Math.min(pageSize, max - events.length);
    const q: Query<DocumentData> = after
      ? query(col, ...base, orderBy('given_at', 'desc'), startAfter(after), limit(n))
      : query(col, ...base, orderBy('given_at', 'desc'), limit(n));
    const s: QuerySnapshot<DocumentData> = await getDocs(q);
    events.push(...s.docs.map(toDose));
    if (s.docs.length < n) return { events, truncated: false };
    after = s.docs[s.docs.length - 1];
  }
  // Exactly `max` read: check whether anything older is left.
  const more = await getDocs(query(col, ...base, orderBy('given_at', 'desc'), startAfter(after!), limit(1)));
  return { events, truncated: !more.empty };
}

/** One latency sample: a dose by someone else arrived on this screen (S10). */
export interface LatencySample {
  doseId: string;
  who: string;
  seconds: number;
  atMs: number;
}

export function subscribeGroup(
  gid: string,
  myId: string,
  cb: (s: GroupSnapshot) => void,
  onRemoteDose: (sample: LatencySample) => void,
): () => void {
  const state: GroupSnapshot = {
    group: null,
    members: [],
    patients: [],
    medications: [],
    doses: [],
    countedUses: [],
    stickers: [],
    handoffs: [],
    fromCache: true,
    loaded: false,
    complete: false,
    removed: false,
  };
  const cacheFlags: Record<string, boolean> = {};
  const seen = new Set<string>();
  const emit = () => {
    state.complete = Object.keys(cacheFlags).length >= 7;
    state.fromCache = Object.values(cacheFlags).some(Boolean) || !state.complete;
    cb({ ...state });
  };
  const onErr = (e: unknown) => {
    if (isPermissionDenied(e)) {
      state.removed = true;
      state.loaded = true;
      emit();
    } else console.error(e);
  };
  const opts = { includeMetadataChanges: true };
  const unsubs: Array<() => void> = [];

  unsubs.push(
    onSnapshot(groupRef(gid), opts, (s) => {
      cacheFlags.group = s.metadata.fromCache;
      state.group = toGroup(s);
      state.loaded = true;
      emit();
    }, onErr),
  );
  unsubs.push(
    onSnapshot(collection(db, 'groups', gid, 'members'), opts, (s) => {
      cacheFlags.members = s.metadata.fromCache;
      state.members = s.docs.map((m) => ({
        caregiver_id: m.id,
        display_name: m.get('display_name'),
        role: m.get('role'),
        joinedAtMs: tsMs(m.get('joined_at')),
      }));
      // If my own membership disappeared while online (a manager removed me), show that.
      if (!s.metadata.fromCache && !s.docs.some((m) => m.id === myId)) state.removed = true;
      emit();
    }, onErr),
  );
  unsubs.push(
    onSnapshot(collection(db, 'groups', gid, 'patients'), opts, (s) => {
      cacheFlags.patients = s.metadata.fromCache;
      state.patients = s.docs
        .map((p) => {
          const c = p.get('color');
          return {
            id: p.id,
            display_name: p.get('display_name') as string,
            color: typeof c === 'number' && c >= 0 && c <= 5 ? c : null,
            created: tsMs(p.get('created_at')) ?? 0,
          };
        })
        .sort((a, b) => a.created - b.created)
        .map(({ id, display_name, color }) => ({ id, display_name, color }));
      emit();
    }, onErr),
  );
  unsubs.push(
    onSnapshot(collection(db, 'groups', gid, 'medications'), opts, (s) => {
      cacheFlags.medications = s.metadata.fromCache;
      state.medications = s.docs.map((m) => {
        const d = m.data();
        return {
          id: m.id,
          patient_id: d.patient_id,
          name: d.name,
          dose_amount: d.dose_amount,
          dose_unit: d.dose_unit,
          interval_hours: d.interval_hours ?? null,
          max_doses_per_day: d.max_doses_per_day ?? null,
          plan_note: d.plan_note ?? '',
          archived: !!d.archived,
          schedule: d.schedule === 'scheduled' || d.schedule === 'as_needed' ? d.schedule : null,
          last_change: toPlanChange(m.data({ serverTimestamps: 'estimate' }).last_change),
          form: MED_FORM_KEYS.includes(d.form) ? d.form : null,
          strength: typeof d.strength === 'string' ? d.strength : '',
          emergency: d.emergency === true,
          expires: typeof d.expires === 'string' ? d.expires : '',
          place: typeof d.place === 'string' ? d.place : '',
          purpose: typeof d.purpose === 'string' ? d.purpose : '',
          ingredient: d.ingredient === 'acetaminophen' || d.ingredient === 'ibuprofen' ? d.ingredient : null,
          on_hand: Number.isInteger(d.on_hand) ? d.on_hand : null,
          on_hand_at_ms: m.data({ serverTimestamps: 'estimate' }).on_hand_at?.toMillis?.() ?? null,
          daily_at: parseDailyTime(d.daily_at) ? d.daily_at : null,
        };
      });
      // A steady order (by name) so cards don't swap places between phones or visits.
      state.medications.sort((a, b) => a.name.localeCompare(b.name));
      syncCounted();
      emit();
    }, onErr),
  );
  unsubs.push(
    onSnapshot(query(collection(db, 'stickers'), where('group_id', '==', gid)), opts, (s) => {
      cacheFlags.stickers = s.metadata.fromCache;
      state.stickers = s.docs.map((t) => ({
        id: t.id,
        group_id: gid,
        medication_id: t.get('medication_id'),
        label: t.get('label') ?? '',
      }));
      emit();
    }, onErr),
  );

  unsubs.push(
    onSnapshot(collection(db, 'groups', gid, 'handoffs'), opts, (s) => {
      cacheFlags.handoffs = s.metadata.fromCache;
      state.handoffs = s.docs.map(toHandoff);
      emit();
    }, onErr),
  );

  // Counted emergency medicines: one small listener each for every use ever logged (equality only,
  // no index). Uses are rare, so this costs a few reads; the 300-record window could drop old uses.
  const counted = new Map<string, { unsub: () => void; docs: DoseEvent[] }>();
  function syncCounted() {
    const want = new Set(state.medications.filter((m) => m.emergency && m.on_hand != null).map((m) => m.id));
    for (const [id, c] of counted) if (!want.has(id)) { c.unsub(); counted.delete(id); }
    for (const id of want) {
      if (counted.has(id)) continue;
      const entry = { unsub: () => {}, docs: [] as DoseEvent[] };
      counted.set(id, entry);
      entry.unsub = onSnapshot(
        query(collection(db, 'groups', gid, 'doses'), where('medication_id', '==', id)),
        (s) => {
          entry.docs = s.docs.map(toDose);
          state.countedUses = [...counted.values()].flatMap((c) => c.docs);
          emit();
        },
        onErr,
      );
    }
    state.countedUses = [...counted.values()].flatMap((c) => c.docs);
  }
  unsubs.push(() => counted.forEach((c) => c.unsub()));

  // The most recent 300 records: today's timeline plus enough history for "last dose" and
  // "every N hours" even when a medicine is given only every few days. (A time window would
  // drop the last dose of a rarely given medicine.) Single-field order: no composite index.
  let liveSince: boolean = false;
  unsubs.push(
    onSnapshot(
      query(collection(db, 'groups', gid, 'doses'), orderBy('given_at', 'desc'), limit(300)),
      opts,
      (s) => {
        cacheFlags.doses = s.metadata.fromCache;
        const arrival = clock.now();
        for (const ch of s.docChanges()) {
          const id = ch.doc.id;
          if (ch.type !== 'added' || seen.has(id)) continue;
          seen.add(id);
          const ev = toDose(ch.doc);
          // Only measure records that arrive live from someone else, after the first server sync.
          if (liveSince && !s.metadata.fromCache && ev.caregiver_id !== myId) {
            onRemoteDose({ doseId: id, who: ev.caregiver_name, seconds: (arrival - ev.givenAtMs) / 1000, atMs: arrival });
          }
        }
        if (!s.metadata.fromCache) liveSince = true;
        state.doses = s.docs.map(toDose);
        emit();
      },
      onErr,
    ),
  );

  return () => unsubs.forEach((u) => u());
}

/**
 * Usability test notes. Write-only from the app: nobody can read them back here; they are read
 * in the Firebase console (Firestore > feedback).
 */
export async function sendFeedback(input: { text: string; name: string; role: Role; gid: string }): Promise<void> {
  await addDoc(collection(db, 'feedback'), {
    uid: myUid(),
    name: input.name,
    role: input.role,
    group_id: input.gid,
    text: input.text,
    // Enough to reproduce a layout problem; nothing else about the phone.
    ua: navigator.userAgent.slice(0, 300),
    width: Math.round(window.innerWidth),
    created_at: serverTimestamp(),
  });
}

// ---------------------------------------------------------------- deleting data
// No Cloud Functions on the free plan, so the app deletes document by document, in batches.
// Security rules allow it only after a manager marks the care team as being deleted.

const BATCH_MAX = 450;

async function deleteRefs(refs: Array<ReturnType<typeof doc>>): Promise<void> {
  for (let i = 0; i < refs.length; i += BATCH_MAX) {
    const b = writeBatch(db);
    for (const r of refs.slice(i, i + BATCH_MAX)) b.delete(r);
    await b.commit();
  }
}

/**
 * Delete a care team and everything in it: children, medicines, every dose record, school lists,
 * stickers, invites and the other members' places. Managers only. Other people's phones see the
 * team disappear and can start over.
 */
export async function deleteCareTeam(gid: string): Promise<void> {
  const uid = myUid();
  await updateDoc(groupRef(gid), { deleting_at: serverTimestamp(), deleting_by: uid });

  const refsOf = async (name: string) => (await getDocs(collection(db, 'groups', gid, name))).docs.map((d) => d.ref);
  const content = [
    ...(await refsOf('doses')),
    ...(await refsOf('handoffs')),
    ...(await getDocs(query(collection(db, 'stickers'), where('group_id', '==', gid)))).docs.map((d) => d.ref),
    ...(await refsOf('medications')),
    ...(await refsOf('patients')),
  ];
  await deleteRefs(content);

  const inv = await readInvites(gid);
  const others = (await getDocs(collection(db, 'groups', gid, 'members'))).docs.filter((d) => d.id !== uid);
  const joins = (await refsOf('joins')).filter((r) => r.id !== uid);
  await deleteRefs([
    ...(inv.manager ? [inviteRef(inv.manager)] : []),
    ...(inv.helper ? [inviteRef(inv.helper)] : []),
    invitesRef(gid),
    ...joins,
    ...others.map((d) => d.ref),
  ]);

  // Last: my own place and the team itself, together, while I'm still a manager.
  const b = writeBatch(db);
  b.delete(joinRef(gid, uid));
  b.delete(memberRef(gid, uid));
  b.delete(groupRef(gid));
  b.update(caregiverRef(uid), { group_id: null });
  await b.commit();
}

/**
 * Delete what this person keeps with us: their place in the care team (or the whole team, if they
 * are its only manager), their profile, this browser's copy and its sign-in. Doses they logged
 * belong to the child's record and stay with the team, under the name they gave.
 */
let wiping = false;
/** True while Delete my data runs: the app shows "Deleting…" instead of a first screen that could be tapped too soon. */
export function isWiping(): boolean {
  return wiping;
}

export async function deleteMyData(args: { gid: string | null; role: Role | null; onlyManager: boolean }): Promise<void> {
  wiping = true;
  try {
    await deleteMyDataNow(args);
  } catch (e) {
    wiping = false;
    throw e;
  }
}

async function deleteMyDataNow(args: { gid: string | null; role: Role | null; onlyManager: boolean }): Promise<void> {
  const uid = myUid();
  const { gid, role, onlyManager } = args;
  if (gid && role) {
    if (role === 'manager' && onlyManager) await deleteCareTeam(gid);
    else {
      const b = writeBatch(db);
      addLeave(b, gid, uid, role);
      await b.commit();
    }
  }
  await deleteDoc(caregiverRef(uid));
  const saved = accountInfo().saved;
  try {
    await auth.currentUser?.delete();
  } catch (e) {
    // A saved account was confirmed just before, so this should not fail. If it does, say so:
    // the account and its email would still be stored.
    if (saved) throw e;
    console.error(e);
    await auth.signOut();
  }
  await terminate(db);
  try {
    await clearIndexedDbPersistence(db);
  } catch (e) {
    console.error(e);
  }
  localStorage.clear();
  sessionStorage.clear();
}

// ---------------------------------------------------------------- saved accounts
// Everyone starts with an anonymous sign-in for this browser. Saving the account links that same
// sign-in (same uid, same records) to Google or to an email and password, so it can be opened
// again on another phone or browser. Email-link sign-in is not used: the free plan sends 5 a day.

export interface AccountInfo {
  saved: boolean;
  email: string | null;
  provider: 'google' | 'password' | null;
}

export function accountInfo(): AccountInfo {
  const u = auth.currentUser;
  const p = u?.providerData.find((d) => d.providerId === 'google.com' || d.providerId === 'password');
  return {
    saved: !!u && !u.isAnonymous && !!p,
    email: p?.email ?? u?.email ?? null,
    provider: p?.providerId === 'google.com' ? 'google' : p ? 'password' : null,
  };
}

function google() {
  const p = new GoogleAuthProvider();
  p.setCustomParameters({ prompt: 'select_account' });
  return p;
}

export async function saveWithGoogle(): Promise<void> {
  await linkWithPopup(auth.currentUser!, google());
}

export async function saveWithEmail(email: string, password: string): Promise<void> {
  await linkWithCredential(auth.currentUser!, EmailAuthProvider.credential(email, password));
}

/** Open a saved account on this browser. The page reloads afterwards to start from that account. */
export async function signInSavedGoogle(): Promise<void> {
  await signInWithPopup(auth, google());
}

export async function signInSavedEmail(email: string, password: string): Promise<void> {
  await signInWithEmailAndPassword(auth, email, password);
}

/** Firebase deletes a saved account only after a recent sign-in: ask again (Google window or password). */
export async function confirmIdentity(password: string): Promise<void> {
  const u = auth.currentUser!;
  const info = accountInfo();
  if (info.provider === 'google') await reauthenticateWithPopup(u, google());
  else if (info.provider === 'password' && info.email)
    await reauthenticateWithCredential(u, EmailAuthProvider.credential(info.email, password));
}

export async function sendPasswordReset(email: string): Promise<void> {
  await sendPasswordResetEmail(auth, email);
}

/** One sentence for each sign-in failure a parent can do something about. */
export function accountError(e: unknown): string {
  const code = (e as { code?: string })?.code ?? '';
  switch (code) {
    case 'auth/popup-closed-by-user':
    case 'auth/cancelled-popup-request':
      return '';
    case 'auth/popup-blocked':
      return 'The sign-in window was blocked. Allow pop-ups for this site, then try again.';
    case 'auth/credential-already-in-use':
    case 'auth/email-already-in-use':
    case 'auth/provider-already-linked':
      return 'That account is already saved with Oh Right!. Use Sign in on the first screen instead.';
    case 'auth/invalid-email':
      return 'That email address doesn’t look right. Check it and try again.';
    case 'auth/weak-password':
      return 'Use a password of at least 8 characters.';
    case 'auth/invalid-credential':
    case 'auth/wrong-password':
    case 'auth/user-not-found':
      return 'The email or password is wrong. Check them, or reset the password.';
    case 'auth/too-many-requests':
      return 'Too many tries. Wait a few minutes, then try again.';
    case 'auth/operation-not-allowed':
      return 'This way of signing in isn’t switched on yet. Try the other one.';
    case 'auth/network-request-failed':
      return 'No connection. Check your internet, then try again.';
    default:
      return `That didn’t work. Try again in a moment. (${code || 'unknown'})`;
  }
}
