/**
 * Security rules tests (run against the Firestore emulator: `npm run test:rules`).
 * Each test maps to a permission in docs/spec.md "권한 규칙" / acceptance criteria.
 */
import { readFileSync } from 'node:fs';
import { afterAll, beforeAll, beforeEach, describe, it } from 'vitest';
import {
  assertFails,
  assertSucceeds,
  initializeTestEnvironment,
  type RulesTestEnvironment,
} from '@firebase/rules-unit-testing';
import {
  Timestamp,
  doc,
  getDoc,
  getDocs,
  collection,
  increment,
  serverTimestamp,
  setDoc,
  updateDoc,
  deleteDoc,
  writeBatch,
  query,
  where,
  type Firestore,
} from 'firebase/firestore';

let env: RulesTestEnvironment;
const GID = 'g1';
const MCODE = 'mgrcode12345';
const HCODE = 'hlpcode12345';

beforeAll(async () => {
  env = await initializeTestEnvironment({
    projectId: 'demo-ohright-rules',
    firestore: { rules: readFileSync('firestore.rules', 'utf8') },
  });
});
afterAll(async () => env?.cleanup());
beforeEach(async () => env.clearFirestore());

const db = (uid: string) => env.authenticatedContext(uid).firestore() as unknown as Firestore;
const anon = () => env.unauthenticatedContext().firestore() as unknown as Firestore;

function caregiver(name: string, groupId: string) {
  return { display_name: name, disclaimer_version: '2026-11-26', disclaimer_accepted_at: serverTimestamp(), group_id: groupId };
}

async function createGroup(uid = 'mom') {
  const d = db(uid);
  const b = writeBatch(d);
  b.set(doc(d, 'caregivers', uid), caregiver('Mom', GID));
  b.set(doc(d, 'groups', GID), {
    name: "Mia's care team",
    helper_invites_enabled: false,
    manager_count: 1,
    created_by: uid,
    created_at: serverTimestamp(),
  });
  b.set(doc(d, 'groups', GID, 'members', uid), { caregiver_id: uid, display_name: 'Mom', role: 'manager', joined_at: serverTimestamp() });
  b.set(doc(d, 'groups', GID, 'private', 'invites'), { manager_invite_code: MCODE, helper_invite_code: null });
  b.set(doc(d, 'invites', MCODE), { group_id: GID, group_name: "Mia's care team", role: 'manager', created_by: uid, created_at: serverTimestamp() });
  await b.commit();
}

function joinBatch(uid: string, name: string, code: string, role: 'manager' | 'helper', bumpCount = role === 'manager', gid = GID) {
  const d = db(uid);
  const b = writeBatch(d);
  b.set(doc(d, 'caregivers', uid), caregiver(name, gid));
  b.set(doc(d, 'groups', gid, 'joins', uid), { invite_code: code });
  b.set(doc(d, 'groups', gid, 'members', uid), { caregiver_id: uid, display_name: name, role, joined_at: serverTimestamp() });
  if (bumpCount) b.update(doc(d, 'groups', gid), { manager_count: increment(1) });
  return b;
}

async function enableHelpers() {
  const d = db('mom');
  const b = writeBatch(d);
  b.update(doc(d, 'groups', GID), { helper_invites_enabled: true });
  b.set(doc(d, 'groups', GID, 'private', 'invites'), { helper_invite_code: HCODE }, { merge: true });
  b.set(doc(d, 'invites', HCODE), { group_id: GID, group_name: 'x', role: 'helper', created_by: 'mom', created_at: serverTimestamp() });
  await b.commit();
}

async function seedPatientMed() {
  const d = db('mom');
  await setDoc(doc(d, 'groups', GID, 'patients', 'mia'), { group_id: GID, display_name: 'Mia', created_at: serverTimestamp() });
  await setDoc(doc(d, 'groups', GID, 'medications', 'amox'), {
    group_id: GID,
    patient_id: 'mia',
    name: 'Amoxicillin',
    dose_amount: 250,
    dose_unit: 'mg',
    interval_hours: 8,
    max_doses_per_day: 3,
    plan_note: '',
    archived: false,
  });
}

function dose(uid: string, id: string, extra: Record<string, unknown> = {}) {
  return {
    id,
    group_id: GID,
    patient_id: 'mia',
    medication_id: 'amox',
    medication_name: 'Amoxicillin',
    caregiver_id: uid,
    caregiver_name: uid,
    dose_amount: 250,
    dose_unit: 'mg',
    given_at: Timestamp.now(),
    received_at: serverTimestamp(),
    source: 'button',
    sticker_id: null,
    status: 'given',
    undone_at: null,
    undone_by: null,
    undone_by_name: null,
    notices_shown: [],
    ...extra,
  };
}

const undo = (name: string, uid: string) => ({ status: 'undone', undone_at: serverTimestamp(), undone_by: uid, undone_by_name: name });

async function fullFamily() {
  await createGroup();
  await joinBatch('dad', 'Dad', MCODE, 'manager').commit();
  await enableHelpers();
  await joinBatch('grandma', 'Grandma', HCODE, 'helper').commit();
  await seedPatientMed();
}

describe('group creation and consent', () => {
  it('creator can create a group with themselves as the first manager', async () => {
    await assertSucceeds(createGroup());
  });

  it('cannot create a group claiming 2 managers or someone else as creator', async () => {
    const d = db('mom');
    const b = writeBatch(d);
    b.set(doc(d, 'groups', GID), { name: 'x', helper_invites_enabled: false, manager_count: 1, created_by: 'dad', created_at: serverTimestamp() });
    b.set(doc(d, 'groups', GID, 'members', 'mom'), { caregiver_id: 'mom', display_name: 'Mom', role: 'manager', joined_at: serverTimestamp() });
    await assertFails(b.commit());
  });

  it('caregiver consent must record the server time (AC8c)', async () => {
    const d = db('mom');
    await assertFails(setDoc(doc(d, 'caregivers', 'mom'), { display_name: 'Mom', disclaimer_version: 'v', disclaimer_accepted_at: Timestamp.fromMillis(0) }));
    await assertFails(setDoc(doc(d, 'caregivers', 'mom'), { display_name: 'Mom', disclaimer_accepted_at: serverTimestamp() }));
    await assertSucceeds(setDoc(doc(d, 'caregivers', 'mom'), caregiver('Mom', GID)));
    await assertFails(getDoc(doc(db('dad'), 'caregivers', 'mom')));
  });
});

describe('manager invites (max 2)', () => {
  it('second manager can join with the invite', async () => {
    await createGroup();
    await assertSucceeds(joinBatch('dad', 'Dad', MCODE, 'manager').commit());
  });

  it('joining as manager without bumping the counter is refused', async () => {
    await createGroup();
    await assertFails(joinBatch('dad', 'Dad', MCODE, 'manager', false).commit());
  });

  it('a third manager cannot join once 2 managers exist (AC8d)', async () => {
    await createGroup();
    await joinBatch('dad', 'Dad', MCODE, 'manager').commit();
    await assertFails(joinBatch('aunt', 'Aunt', MCODE, 'manager').commit());
  });

  it('a wrong invite code is refused, and invites cannot be listed', async () => {
    await createGroup();
    await assertFails(joinBatch('dad', 'Dad', 'wrongcode1234', 'manager').commit());
    await assertFails(getDocs(collection(db('dad'), 'invites')));
    await assertSucceeds(getDoc(doc(db('dad'), 'invites', MCODE)));
  });

  it('cannot join as manager using a helper invite', async () => {
    await createGroup();
    await enableHelpers();
    await assertFails(joinBatch('sitter', 'Sitter', HCODE, 'manager').commit());
  });
});

describe('helper invites (premium switch)', () => {
  it('helper invite cannot be created while the switch is off (AC8g)', async () => {
    await createGroup();
    const d = db('mom');
    await assertFails(setDoc(doc(d, 'invites', HCODE), { group_id: GID, group_name: 'x', role: 'helper', created_by: 'mom', created_at: serverTimestamp() }));
  });

  it('helper can join only while the switch is on', async () => {
    await createGroup();
    await enableHelpers();
    const d = db('mom');
    await updateDoc(doc(d, 'groups', GID), { helper_invites_enabled: false });
    await assertFails(joinBatch('grandma', 'Grandma', HCODE, 'helper').commit());
    await updateDoc(doc(d, 'groups', GID), { helper_invites_enabled: true });
    await assertSucceeds(joinBatch('grandma', 'Grandma', HCODE, 'helper').commit());
  });

  it('a helper cannot create invites or flip the switch', async () => {
    await fullFamily();
    const g = db('grandma');
    await assertFails(updateDoc(doc(g, 'groups', GID), { helper_invites_enabled: false }));
    await assertFails(setDoc(doc(g, 'invites', 'helpercode999'), { group_id: GID, group_name: 'x', role: 'helper' }));
  });
});

describe('reading data', () => {
  it('members (managers and helpers) can read; outsiders cannot (AC12)', async () => {
    await fullFamily();
    await assertSucceeds(getDoc(doc(db('grandma'), 'groups', GID, 'medications', 'amox')));
    await assertSucceeds(getDocs(collection(db('dad'), 'groups', GID, 'doses')));
    await assertFails(getDoc(doc(db('stranger'), 'groups', GID)));
    await assertFails(getDocs(collection(db('stranger'), 'groups', GID, 'doses')));
    await assertFails(getDoc(doc(anon(), 'groups', GID, 'patients', 'mia')));
  });

  it('stickers resolve for members only (AC12)', async () => {
    await fullFamily();
    await assertSucceeds(setDoc(doc(db('mom'), 'stickers', 'k3f9x2m8qa'), { group_id: GID, medication_id: 'amox', patient_id: 'mia', label: 'Fridge', created_at: serverTimestamp() }));
    await assertSucceeds(getDoc(doc(db('grandma'), 'stickers', 'k3f9x2m8qa')));
    await assertSucceeds(getDocs(query(collection(db('dad'), 'stickers'), where('group_id', '==', GID))));
    await assertFails(getDoc(doc(db('stranger'), 'stickers', 'k3f9x2m8qa')));
    await assertFails(getDoc(doc(db('stranger'), 'stickers', 'doesnotexist')));
    await assertFails(getDocs(collection(db('stranger'), 'stickers')));
  });
});

describe('editing the plan', () => {
  it('managers can add/edit children and medicines; helpers cannot', async () => {
    await fullFamily();
    const med = { group_id: GID, patient_id: 'mia', name: 'Tylenol', dose_amount: 5, dose_unit: 'mL', interval_hours: null, max_doses_per_day: null, plan_note: '', archived: false };
    await assertSucceeds(setDoc(doc(db('dad'), 'groups', GID, 'medications', 'tyl'), med));
    await assertFails(setDoc(doc(db('grandma'), 'groups', GID, 'medications', 'tyl2'), med));
    await assertFails(updateDoc(doc(db('grandma'), 'groups', GID, 'medications', 'amox'), { dose_amount: 500 }));
    await assertFails(setDoc(doc(db('grandma'), 'groups', GID, 'patients', 'leo'), { group_id: GID, display_name: 'Leo' }));
    await assertFails(setDoc(doc(db('grandma'), 'stickers', 'abcdefghjk'), { group_id: GID, medication_id: 'amox', label: '' }));
  });

  it('medicine fields are validated (no hidden defaults needed, bad units refused)', async () => {
    await fullFamily();
    const base = { group_id: GID, patient_id: 'mia', name: 'X', dose_amount: 5, dose_unit: 'mL', interval_hours: null, max_doses_per_day: null, plan_note: '', archived: false };
    await assertFails(setDoc(doc(db('mom'), 'groups', GID, 'medications', 'a'), { ...base, dose_unit: 'spoon' }));
    await assertFails(setDoc(doc(db('mom'), 'groups', GID, 'medications', 'b'), { ...base, dose_amount: 0 }));
    await assertFails(setDoc(doc(db('mom'), 'groups', GID, 'medications', 'c'), { ...base, max_doses_per_day: 2.5 }));
    await assertFails(setDoc(doc(db('mom'), 'groups', GID, 'medications', 'd'), { ...base, patient_id: 'ghost' }));
  });

  it('schedule kind is checked; "changed by" must name the person changing it, at that time', async () => {
    await fullFamily();
    const base = { group_id: GID, patient_id: 'mia', name: 'X', dose_amount: 5, dose_unit: 'mL', interval_hours: 8, max_doses_per_day: null, plan_note: '', archived: false };
    await assertSucceeds(setDoc(doc(db('mom'), 'groups', GID, 'medications', 's1'), { ...base, schedule: 'scheduled', last_change: null }));
    await assertFails(setDoc(doc(db('mom'), 'groups', GID, 'medications', 's2'), { ...base, schedule: 'sometimes' }));
    // Kind of medicine and the strength on the label (both optional; older medicines have neither).
    await assertSucceeds(setDoc(doc(db('mom'), 'groups', GID, 'medications', 'k1'), { ...base, form: 'liquid', strength: '160 mg per 5 mL' }));
    await assertSucceeds(setDoc(doc(db('mom'), 'groups', GID, 'medications', 'k2'), { ...base, dose_unit: 'puff', form: 'inhaler', strength: '' }));
    await assertSucceeds(setDoc(doc(db('mom'), 'groups', GID, 'medications', 'k3'), { ...base, dose_unit: 'pen', form: null }));
    await assertFails(setDoc(doc(db('mom'), 'groups', GID, 'medications', 'k4'), { ...base, form: 'gummy' }));
    await assertFails(setDoc(doc(db('mom'), 'groups', GID, 'medications', 'k5'), { ...base, strength: 'x'.repeat(41) }));
    // Emergency medicines: month on the box and where it's kept (optional; older medicines have neither).
    await assertSucceeds(setDoc(doc(db('mom'), 'groups', GID, 'medications', 'e1'), { ...base, dose_unit: 'pen', emergency: true, expires: '2027-03', place: 'School' }));
    await assertSucceeds(setDoc(doc(db('mom'), 'groups', GID, 'medications', 'e2'), { ...base, emergency: false, expires: '', place: '' }));
    await assertFails(setDoc(doc(db('mom'), 'groups', GID, 'medications', 'e3'), { ...base, expires: '03/2027' }));
    await assertFails(setDoc(doc(db('mom'), 'groups', GID, 'medications', 'e4'), { ...base, expires: '2027-13' }));
    await assertFails(setDoc(doc(db('mom'), 'groups', GID, 'medications', 'e5'), { ...base, place: 'x'.repeat(31) }));
    await assertFails(setDoc(doc(db('mom'), 'groups', GID, 'medications', 'e6'), { ...base, emergency: 'yes' }));
    // What it's for: short text, optional (older medicines have none).
    await assertSucceeds(setDoc(doc(db('mom'), 'groups', GID, 'medications', 'p1'), { ...base, purpose: 'Infection' }));
    await assertSucceeds(setDoc(doc(db('mom'), 'groups', GID, 'medications', 'p2'), { ...base, purpose: '' }));
    await assertFails(setDoc(doc(db('mom'), 'groups', GID, 'medications', 'p3'), { ...base, purpose: 'x'.repeat(31) }));
    await assertFails(setDoc(doc(db('mom'), 'groups', GID, 'medications', 'p4'), { ...base, purpose: 3 }));
    // Acetaminophen or ibuprofen (optional; older medicines have none).
    await assertSucceeds(setDoc(doc(db('mom'), 'groups', GID, 'medications', 'i1'), { ...base, ingredient: 'acetaminophen' }));
    await assertSucceeds(setDoc(doc(db('mom'), 'groups', GID, 'medications', 'i2'), { ...base, ingredient: null }));
    await assertFails(setDoc(doc(db('mom'), 'groups', GID, 'medications', 'i3'), { ...base, ingredient: 'aspirin' }));
    const from = { name: 'X', dose_amount: 5, dose_unit: 'mL', interval_hours: 8, max_doses_per_day: null };
    // A new medicine can't arrive with a fake history.
    await assertFails(setDoc(doc(db('mom'), 'groups', GID, 'medications', 's3'), { ...base, last_change: { by_id: 'mom', by_name: 'Mom', at: serverTimestamp(), from } }));
    const ref = (u: string) => doc(db(u), 'groups', GID, 'medications', 's1');
    await assertSucceeds(updateDoc(ref('dad'), { dose_amount: 7.5, last_change: { by_id: 'dad', by_name: 'Dad', at: serverTimestamp(), from } }));
    await assertFails(updateDoc(ref('dad'), { dose_amount: 8, last_change: { by_id: 'mom', by_name: 'Mom', at: serverTimestamp(), from } }));
    await assertFails(updateDoc(ref('dad'), { dose_amount: 8, last_change: { by_id: 'dad', by_name: 'Dad', at: new Date(0), from } }));
    // Hiding or a note edit leaves the last change as it was.
    await assertSucceeds(updateDoc(ref('mom'), { archived: true }));
  });
});

describe('dose events', () => {
  it('managers and helpers can record as themselves (AC8e)', async () => {
    await fullFamily();
    await assertSucceeds(setDoc(doc(db('dad'), 'groups', GID, 'doses', 'd1'), dose('dad', 'd1')));
    await assertSucceeds(setDoc(doc(db('grandma'), 'groups', GID, 'doses', 'd2'), dose('grandma', 'd2', { source: 'nfc', sticker_id: 'k3f9x2m8qa' })));
  });

  it('nobody can record in someone else’s name, outsiders cannot record at all', async () => {
    await fullFamily();
    await assertFails(setDoc(doc(db('dad'), 'groups', GID, 'doses', 'd1'), dose('mom', 'd1')));
    await assertFails(setDoc(doc(db('stranger'), 'groups', GID, 'doses', 'd2'), dose('stranger', 'd2')));
  });

  it('record must be well-formed: id = doc id, server receive time, status given', async () => {
    await fullFamily();
    const d = db('dad');
    await assertFails(setDoc(doc(d, 'groups', GID, 'doses', 'd1'), dose('dad', 'other')));
    await assertFails(setDoc(doc(d, 'groups', GID, 'doses', 'd2'), dose('dad', 'd2', { received_at: Timestamp.now() })));
    await assertFails(setDoc(doc(d, 'groups', GID, 'doses', 'd3'), dose('dad', 'd3', { status: 'undone' })));
    await assertFails(setDoc(doc(d, 'groups', GID, 'doses', 'd4'), dose('dad', 'd4', { source: 'magic' })));
    await assertFails(setDoc(doc(d, 'groups', GID, 'doses', 'd5'), dose('dad', 'd5', { medication_id: 'ghost' })));
  });

  it('a record can carry a short note, set once and never edited', async () => {
    await fullFamily();
    const g = db('grandma');
    await assertSucceeds(setDoc(doc(g, 'groups', GID, 'doses', 'n1'), dose('grandma', 'n1', { note: 'Spat out half' })));
    await assertFails(setDoc(doc(g, 'groups', GID, 'doses', 'n2'), dose('grandma', 'n2', { note: '' })));
    await assertFails(setDoc(doc(g, 'groups', GID, 'doses', 'n3'), dose('grandma', 'n3', { note: 'x'.repeat(201) })));
    await assertFails(setDoc(doc(g, 'groups', GID, 'doses', 'n4'), dose('grandma', 'n4', { note: 42 })));
    // Not even the manager can rewrite it later.
    await assertFails(updateDoc(doc(db('mom'), 'groups', GID, 'doses', 'n1'), { note: 'Took it all' }));
  });

  it('re-sending the same record id keeps one record (S4 / AC8b)', async () => {
    await fullFamily();
    const d = db('dad');
    const payload = dose('dad', 'd1');
    await assertSucceeds(setDoc(doc(d, 'groups', GID, 'doses', 'd1'), payload));
    await assertSucceeds(setDoc(doc(d, 'groups', GID, 'doses', 'd1'), payload));
    let size = -1;
    await env.withSecurityRulesDisabled(async (c) => {
      size = (await getDocs(collection(c.firestore() as unknown as Firestore, 'groups', GID, 'doses'))).size;
    });
    if (size !== 1) throw new Error(`expected 1 dose, got ${size}`);
  });

  it('a manager can undo anyone’s record, leaving a trace (AC8f)', async () => {
    await fullFamily();
    await setDoc(doc(db('grandma'), 'groups', GID, 'doses', 'd1'), dose('grandma', 'd1'));
    await assertSucceeds(updateDoc(doc(db('mom'), 'groups', GID, 'doses', 'd1'), undo('Mom', 'mom')));
    // Cannot be "re-given" without a trace, or undone twice.
    await assertFails(updateDoc(doc(db('dad'), 'groups', GID, 'doses', 'd1'), { status: 'given' }));
    await assertFails(updateDoc(doc(db('dad'), 'groups', GID, 'doses', 'd1'), undo('Dad', 'dad')));
  });

  it('a manager can put back an undone record from the last day, naming themselves; the undo stays', async () => {
    await fullFamily();
    await setDoc(doc(db('grandma'), 'groups', GID, 'doses', 'd1'), dose('grandma', 'd1'));
    await updateDoc(doc(db('mom'), 'groups', GID, 'doses', 'd1'), undo('Mom', 'mom'));
    const back = (name: string, uid: string) => ({ status: 'given', restored_at: serverTimestamp(), restored_by: uid, restored_by_name: name });
    // Not a helper, not in someone else's name, and the undo trace can't be wiped.
    await assertFails(updateDoc(doc(db('grandma'), 'groups', GID, 'doses', 'd1'), back('Grandma', 'grandma')));
    await assertFails(updateDoc(doc(db('dad'), 'groups', GID, 'doses', 'd1'), back('Mom', 'mom')));
    await assertFails(updateDoc(doc(db('dad'), 'groups', GID, 'doses', 'd1'), { ...back('Dad', 'dad'), undone_by_name: null }));
    await assertSucceeds(updateDoc(doc(db('dad'), 'groups', GID, 'doses', 'd1'), back('Dad', 'dad')));
    // And it can be undone again.
    await assertSucceeds(updateDoc(doc(db('mom'), 'groups', GID, 'doses', 'd1'), undo('Mom', 'mom')));
  });

  it('a record older than a day stays undone', async () => {
    await fullFamily();
    const old = Timestamp.fromMillis(Date.now() - 25 * 3_600_000);
    await setDoc(doc(db('dad'), 'groups', GID, 'doses', 'o1'), dose('dad', 'o1', { given_at: old }));
    await updateDoc(doc(db('mom'), 'groups', GID, 'doses', 'o1'), undo('Mom', 'mom'));
    await assertFails(
      updateDoc(doc(db('dad'), 'groups', GID, 'doses', 'o1'), { status: 'given', restored_at: serverTimestamp(), restored_by: 'dad', restored_by_name: 'Dad' }),
    );
  });

  it('undo must name the person undoing and cannot change the record itself', async () => {
    await fullFamily();
    await setDoc(doc(db('dad'), 'groups', GID, 'doses', 'd1'), dose('dad', 'd1'));
    await assertFails(updateDoc(doc(db('mom'), 'groups', GID, 'doses', 'd1'), undo('Dad', 'dad')));
    await assertFails(updateDoc(doc(db('mom'), 'groups', GID, 'doses', 'd1'), { ...undo('Mom', 'mom'), dose_amount: 1 }));
  });

  it('a helper cannot undo or edit, even their own record (AC8e)', async () => {
    await fullFamily();
    await setDoc(doc(db('grandma'), 'groups', GID, 'doses', 'd1'), dose('grandma', 'd1'));
    await assertFails(updateDoc(doc(db('grandma'), 'groups', GID, 'doses', 'd1'), undo('Grandma', 'grandma')));
    await assertFails(updateDoc(doc(db('grandma'), 'groups', GID, 'doses', 'd1'), { dose_amount: 125 }));
  });

  it('a manager can move a recent record to an earlier time, leaving a trace', async () => {
    await fullFamily();
    const was = Timestamp.fromMillis(Date.now() - 60_000);
    await setDoc(doc(db('dad'), 'groups', GID, 'doses', 'd1'), dose('dad', 'd1', { given_at: was }));
    const to = Timestamp.fromMillis(Date.now() - 2 * 3_600_000);
    const change = (uid: string, name: string, extra: Record<string, unknown> = {}) => ({
      given_at: to, given_at_before: was, time_changed_at: serverTimestamp(), time_changed_by: uid, time_changed_by_name: name, ...extra,
    });
    // Must name the person changing it, keep the time before, and stay in the last 24 hours.
    await assertFails(updateDoc(doc(db('mom'), 'groups', GID, 'doses', 'd1'), change('dad', 'Dad')));
    await assertFails(updateDoc(doc(db('mom'), 'groups', GID, 'doses', 'd1'), change('mom', 'Mom', { given_at_before: to })));
    await assertFails(updateDoc(doc(db('mom'), 'groups', GID, 'doses', 'd1'), change('mom', 'Mom', { given_at: Timestamp.fromMillis(Date.now() - 25 * 3_600_000) })));
    await assertFails(updateDoc(doc(db('mom'), 'groups', GID, 'doses', 'd1'), change('mom', 'Mom', { given_at: Timestamp.fromMillis(Date.now() + 3_600_000) })));
    await assertFails(updateDoc(doc(db('mom'), 'groups', GID, 'doses', 'd1'), change('mom', 'Mom', { dose_amount: 1 })));
    await assertSucceeds(updateDoc(doc(db('mom'), 'groups', GID, 'doses', 'd1'), change('mom', 'Mom')));
  });

  it('a helper cannot change a time, and nobody can write a fake "time changed" at create', async () => {
    await fullFamily();
    const was = Timestamp.now();
    await setDoc(doc(db('grandma'), 'groups', GID, 'doses', 'd1'), dose('grandma', 'd1', { given_at: was }));
    await assertFails(
      updateDoc(doc(db('grandma'), 'groups', GID, 'doses', 'd1'), {
        given_at: Timestamp.fromMillis(Date.now() - 3_600_000), given_at_before: was,
        time_changed_at: serverTimestamp(), time_changed_by: 'grandma', time_changed_by_name: 'Grandma',
      }),
    );
    await assertFails(setDoc(doc(db('dad'), 'groups', GID, 'doses', 'd2'), dose('dad', 'd2', { time_changed_by: 'dad' })));
  });

  it('records older than 24 hours keep their time', async () => {
    await fullFamily();
    const was = Timestamp.fromMillis(Date.now() - 30 * 3_600_000);
    await setDoc(doc(db('dad'), 'groups', GID, 'doses', 'd1'), dose('dad', 'd1', { given_at: was }));
    await assertFails(
      updateDoc(doc(db('mom'), 'groups', GID, 'doses', 'd1'), {
        given_at: Timestamp.fromMillis(Date.now() - 3_600_000), given_at_before: was,
        time_changed_at: serverTimestamp(), time_changed_by: 'mom', time_changed_by_name: 'Mom',
      }),
    );
  });

  it('nobody can delete a record', async () => {
    await fullFamily();
    await setDoc(doc(db('dad'), 'groups', GID, 'doses', 'd1'), dose('dad', 'd1'));
    await assertFails(deleteDoc(doc(db('dad'), 'groups', GID, 'doses', 'd1')));
    await assertFails(deleteDoc(doc(db('mom'), 'groups', GID, 'doses', 'd1')));
  });
});

describe('leaving and removing (Q14)', () => {
  it('a manager cannot remove the other manager', async () => {
    await fullFamily();
    await assertFails(deleteDoc(doc(db('mom'), 'groups', GID, 'members', 'dad')));
    const d = db('mom');
    const b = writeBatch(d);
    b.delete(doc(d, 'groups', GID, 'members', 'dad'));
    b.update(doc(d, 'groups', GID), { manager_count: increment(-1) });
    await assertFails(b.commit());
  });

  it('a manager can remove a helper; a helper cannot remove anyone', async () => {
    await fullFamily();
    await assertFails(deleteDoc(doc(db('grandma'), 'groups', GID, 'members', 'dad')));
    await assertSucceeds(deleteDoc(doc(db('mom'), 'groups', GID, 'members', 'grandma')));
    await assertFails(getDoc(doc(db('grandma'), 'groups', GID)));
  });

  it('anyone can leave; a leaving manager frees a slot, and their records stay (AC8h)', async () => {
    await fullFamily();
    await setDoc(doc(db('dad'), 'groups', GID, 'doses', 'd1'), dose('dad', 'd1'));
    await assertSucceeds(deleteDoc(doc(db('grandma'), 'groups', GID, 'members', 'grandma')));
    // Manager leaving without decrementing the counter is refused.
    await assertFails(deleteDoc(doc(db('dad'), 'groups', GID, 'members', 'dad')));
    const d = db('dad');
    const b = writeBatch(d);
    b.delete(doc(d, 'groups', GID, 'members', 'dad'));
    b.update(doc(d, 'groups', GID), { manager_count: increment(-1) });
    await assertSucceeds(b.commit());
    await assertSucceeds(getDoc(doc(db('mom'), 'groups', GID, 'doses', 'd1')));
    // The freed slot can be used by a new manager.
    await assertSucceeds(joinBatch('aunt', 'Aunt', MCODE, 'manager').commit());
  });

  it('nobody can fake the manager counter', async () => {
    await createGroup();
    await assertFails(updateDoc(doc(db('mom'), 'groups', GID), { manager_count: 0 }));
    await assertFails(updateDoc(doc(db('stranger'), 'groups', GID), { manager_count: increment(1) }));
  });
});

describe('invite codes stay away from helpers (review fix)', () => {
  it('helpers cannot read current invite codes or join receipts; managers can', async () => {
    await fullFamily();
    await assertFails(getDoc(doc(db('grandma'), 'groups', GID, 'private', 'invites')));
    await assertFails(getDoc(doc(db('grandma'), 'groups', GID, 'joins', 'dad')));
    await assertFails(getDocs(collection(db('grandma'), 'groups', GID, 'joins')));
    await assertSucceeds(getDoc(doc(db('dad'), 'groups', GID, 'private', 'invites')));
    const g = await getDoc(doc(db('grandma'), 'groups', GID));
    if (JSON.stringify(g.data()).includes(MCODE)) throw new Error('group doc leaks the manager code');
    const members = await getDocs(collection(db('grandma'), 'groups', GID, 'members'));
    if (JSON.stringify(members.docs.map((m) => m.data())).includes(MCODE)) throw new Error('members leak the manager code');
  });

  it('codes cannot be put back on readable documents', async () => {
    await fullFamily();
    await assertFails(updateDoc(doc(db('mom'), 'groups', GID), { manager_invite_code: MCODE }));
    const d = db('aunt');
    const b = writeBatch(d);
    b.set(doc(d, 'groups', 'g2'), { name: 'x', helper_invites_enabled: false, manager_count: 1, created_by: 'aunt', created_at: serverTimestamp(), manager_invite_code: 'abc' });
    b.set(doc(d, 'groups', 'g2', 'members', 'aunt'), { caregiver_id: 'aunt', display_name: 'Aunt', role: 'manager', joined_at: serverTimestamp() });
    await assertFails(b.commit());
  });

  it('helpers cannot write invite codes', async () => {
    await fullFamily();
    await assertFails(setDoc(doc(db('grandma'), 'groups', GID, 'private', 'invites'), { manager_invite_code: 'newcode12345' }));
  });

  it('joining without a matching join receipt is refused', async () => {
    await createGroup();
    const d = db('dad');
    const b = writeBatch(d);
    b.set(doc(d, 'groups', GID, 'members', 'dad'), { caregiver_id: 'dad', display_name: 'Dad', role: 'manager', joined_at: serverTimestamp() });
    b.update(doc(d, 'groups', GID), { manager_count: increment(1) });
    await assertFails(b.commit());
  });
});

describe('switching groups (review fix)', () => {
  it('joining another group can release the old membership and manager slot in one batch', async () => {
    await createGroup('mom');
    await joinBatch('dad', 'Dad', MCODE, 'manager').commit();
    // A second group made by someone else, with its own invite.
    const z = db('zoe');
    const zb = writeBatch(z);
    zb.set(doc(z, 'groups', 'g2'), { name: 'Leo', helper_invites_enabled: false, manager_count: 1, created_by: 'zoe', created_at: serverTimestamp() });
    zb.set(doc(z, 'groups', 'g2', 'members', 'zoe'), { caregiver_id: 'zoe', display_name: 'Zoe', role: 'manager', joined_at: serverTimestamp() });
    zb.set(doc(z, 'invites', 'zoecode12345'), { group_id: 'g2', group_name: 'Leo', role: 'manager', created_by: 'zoe', created_at: serverTimestamp() });
    await zb.commit();

    const d = db('dad');
    const b = writeBatch(d);
    b.set(doc(d, 'caregivers', 'dad'), caregiver('Dad', 'g2'));
    b.set(doc(d, 'groups', 'g2', 'joins', 'dad'), { invite_code: 'zoecode12345' });
    b.set(doc(d, 'groups', 'g2', 'members', 'dad'), { caregiver_id: 'dad', display_name: 'Dad', role: 'manager', joined_at: serverTimestamp() });
    b.update(doc(d, 'groups', 'g2'), { manager_count: increment(1) });
    b.delete(doc(d, 'groups', GID, 'members', 'dad'));
    b.delete(doc(d, 'groups', GID, 'joins', 'dad'));
    b.update(doc(d, 'groups', GID), { manager_count: increment(-1) });
    await assertSucceeds(b.commit());
    // Dad's old slot in Mia's group is free again.
    await assertSucceeds(joinBatch('aunt', 'Aunt', MCODE, 'manager').commit());
  });
});

describe('moving to another browser (transfer link)', () => {
  const TCODE = 'transfer2345678923456';

  async function makeTransfer(uid = 'mom', name = 'Mom', role = 'manager', created = serverTimestamp() as unknown) {
    const d = db(uid);
    return setDoc(doc(d, 'transfers', TCODE), {
      group_id: GID, group_name: "Mia's care team", from_uid: uid, role, display_name: name, created_at: created,
    });
  }

  function redeem(newUid: string, opts: { fromUid?: string; role?: string; deleteOld?: boolean; useUp?: boolean } = {}) {
    const { fromUid = 'mom', role = 'manager', deleteOld = true, useUp = true } = opts;
    const d = db(newUid);
    const b = writeBatch(d);
    b.set(doc(d, 'caregivers', newUid), caregiver('Mom', GID));
    b.set(doc(d, 'groups', GID, 'joins', newUid), { transfer_code: TCODE });
    b.set(doc(d, 'groups', GID, 'members', newUid), { caregiver_id: newUid, display_name: 'Mom', role, joined_at: serverTimestamp() });
    if (deleteOld) b.delete(doc(d, 'groups', GID, 'members', fromUid));
    if (useUp) b.delete(doc(d, 'transfers', TCODE));
    return b.commit();
  }

  it('a member makes a link for their own place only', async () => {
    await createGroup();
    await assertSucceeds(makeTransfer());
    // Not for someone else, and not with a different role.
    await assertFails(setDoc(doc(db('dad'), 'transfers', 'x'.repeat(20)), {
      group_id: GID, group_name: 'x', from_uid: 'mom', role: 'manager', display_name: 'Mom', created_at: serverTimestamp(),
    }));
    await env.clearFirestore();
    await createGroup();
    await enableHelpers();
    await joinBatch('gma', 'Grandma', HCODE, 'helper').commit();
    await assertFails(makeTransfer('gma', 'Grandma', 'manager'));
    await assertSucceeds(makeTransfer('gma', 'Grandma', 'helper'));
  });

  it('the new browser takes over the same place; counter unchanged; old place gone', async () => {
    await createGroup();
    await makeTransfer();
    await assertSucceeds(redeem('mom2'));
    const g = await getDoc(doc(db('mom2'), 'groups', GID));
    if (g.data()?.manager_count !== 1) throw new Error(`manager_count ${g.data()?.manager_count}`);
    // The new sign-in is a manager now: it can read the invite codes.
    await assertSucceeds(getDoc(doc(db('mom2'), 'groups', GID, 'private', 'invites')));
    // The old browser is out.
    await assertFails(getDoc(doc(db('mom'), 'groups', GID)));
  });

  it('must remove the old place and use up the link in the same batch', async () => {
    await createGroup();
    await makeTransfer();
    await assertFails(redeem('mom2', { deleteOld: false }));
    await assertFails(redeem('mom2', { useUp: false }));
    await assertFails(redeem('mom2', { role: 'helper' }));
  });

  it('works once', async () => {
    await createGroup();
    await makeTransfer();
    await assertSucceeds(redeem('mom2'));
    await assertFails(redeem('mom3', { fromUid: 'mom2' }));
  });

  it('expires after 15 minutes', async () => {
    await createGroup();
    await env.withSecurityRulesDisabled(async (c) => {
      await setDoc(doc(c.firestore() as unknown as Firestore, 'transfers', TCODE), {
        group_id: GID, group_name: 'x', from_uid: 'mom', role: 'manager', display_name: 'Mom',
        created_at: Timestamp.fromMillis(Date.now() - 16 * 60_000),
      });
    });
    await assertFails(redeem('mom2'));
  });

  it('a link cannot be used to remove someone else', async () => {
    await createGroup();
    await joinBatch('dad', 'Dad', MCODE, 'manager').commit();
    await makeTransfer();
    // Using Mom's link but deleting Dad's place instead.
    await assertFails(redeem('mom2', { fromUid: 'dad' }));
  });
});

describe('usability feedback', () => {
  const note = (uid: string, extra: Record<string, unknown> = {}) => ({
    uid, name: 'Mom', role: 'manager', group_id: GID, text: 'Undo was hard to find.',
    ua: 'test', width: 390, created_at: serverTimestamp(), ...extra,
  });

  it('a member can send a note, and nobody can read it back from the app', async () => {
    await createGroup();
    await assertSucceeds(setDoc(doc(db('mom'), 'feedback', 'f1'), note('mom')));
    await assertFails(getDoc(doc(db('mom'), 'feedback', 'f1')));
    await assertFails(getDocs(collection(db('mom'), 'feedback')));
    await assertFails(updateDoc(doc(db('mom'), 'feedback', 'f1'), { text: 'changed' }));
  });

  it('rejects notes from outsiders, under someone else\'s name, empty, or with extra fields', async () => {
    await createGroup();
    await assertFails(setDoc(doc(db('stranger'), 'feedback', 'f2'), note('stranger')));
    await assertFails(setDoc(doc(db('mom'), 'feedback', 'f3'), note('dad')));
    await assertFails(setDoc(doc(db('mom'), 'feedback', 'f4'), note('mom', { text: '' })));
    await assertFails(setDoc(doc(db('mom'), 'feedback', 'f5'), note('mom', { email: 'a@b.c' })));
    await assertFails(setDoc(doc(anon(), 'feedback', 'f6'), note('mom')));
  });
});

describe('school handoff', () => {
  const item = (uid: string, extra: Record<string, unknown> = {}) => ({
    group_id: GID,
    patient_id: 'mia',
    school_year: '2026-27',
    label: 'EpiPen Jr',
    kind: 'medicine',
    medication_id: 'amox',
    added_by: uid,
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
    ...extra,
  });
  const hand = (uid: string, name: string, extra: Record<string, unknown> = {}) => ({
    handed_to: 'Nurse Kim',
    handed_at: Timestamp.now(),
    handed_by: uid,
    handed_by_name: name,
    handed_recorded_at: serverTimestamp(),
    ...extra,
  });
  const ref = (uid: string, id = 'h1') => doc(db(uid), 'groups', GID, 'handoffs', id);
  async function seeded() {
    await fullFamily();
    await setDoc(ref('mom'), item('mom'));
  }

  it('managers add items; helpers and outsiders cannot', async () => {
    await fullFamily();
    await assertSucceeds(setDoc(ref('dad', 'a'), item('dad')));
    await assertFails(setDoc(ref('grandma', 'b'), item('grandma')));
    await assertFails(setDoc(ref('stranger', 'c'), item('stranger')));
  });

  it('a new item must start empty, as the person adding it, with no dose fields', async () => {
    await fullFamily();
    await assertFails(setDoc(ref('mom', 'a'), item('dad')));
    await assertFails(setDoc(ref('mom', 'b'), item('mom', hand('mom', 'Mom'))));
    await assertFails(setDoc(ref('mom', 'c'), item('mom', { dose_amount: 1 })));
    await assertFails(setDoc(ref('mom', 'd'), item('mom', { label: '' })));
    await assertFails(setDoc(ref('mom', 'e'), item('mom', { school_year: 'this year' })));
    await assertFails(setDoc(ref('mom', 'f'), item('mom', { medication_id: 'nope' })));
  });

  it('anyone in the care team records a handoff, only as themselves', async () => {
    await seeded();
    await assertFails(updateDoc(ref('grandma'), hand('mom', 'Mom')));
    await assertSucceeds(updateDoc(ref('grandma'), hand('grandma', 'Grandma')));
    await assertFails(updateDoc(ref('stranger'), hand('stranger', 'X')));
  });

  it('a handoff can not be written over, dated in the future, or left without a name', async () => {
    await seeded();
    await assertFails(updateDoc(ref('dad'), hand('dad', 'Dad', { handed_to: '' })));
    await assertFails(updateDoc(ref('dad'), hand('dad', 'Dad', { handed_at: Timestamp.fromMillis(Date.now() + 3_600_000) })));
    await assertSucceeds(updateDoc(ref('dad'), hand('dad', 'Dad', { handed_at: Timestamp.fromMillis(Date.now() - 90 * 86_400_000) })));
    await assertFails(updateDoc(ref('mom'), hand('mom', 'Mom', { handed_to: 'Front office' })));
  });

  it('only managers take a handoff back, and it leaves who did it', async () => {
    await seeded();
    await updateDoc(ref('dad'), hand('dad', 'Dad'));
    const back = (uid: string, name: string) => ({
      handed_to: null, handed_at: null, handed_by: null, handed_by_name: null, handed_recorded_at: null,
      undone_by: uid, undone_by_name: name, undone_at: serverTimestamp(),
    });
    await assertFails(updateDoc(ref('grandma'), back('grandma', 'Grandma')));
    await assertFails(updateDoc(ref('mom'), back('dad', 'Dad')));
    await assertSucceeds(updateDoc(ref('mom'), back('mom', 'Mom')));
  });

  it('an item comes off the list only before it was handed over, and is never deleted', async () => {
    await seeded();
    await assertFails(updateDoc(ref('grandma'), { removed: true }));
    await assertSucceeds(updateDoc(ref('mom'), { removed: true }));
    await assertSucceeds(updateDoc(ref('mom'), { removed: false }));
    await updateDoc(ref('dad'), hand('dad', 'Dad'));
    await assertFails(updateDoc(ref('mom'), { removed: true }));
    await assertFails(deleteDoc(ref('mom')));
  });

  it('only the care team can read it', async () => {
    await seeded();
    await assertSucceeds(getDoc(ref('grandma')));
    await assertFails(getDoc(ref('stranger')));
  });
});

describe('deleting data (privacy policy, "Your choices")', () => {
  const mark = (uid: string) => ({ deleting_at: serverTimestamp(), deleting_by: uid });

  it('only a manager can mark the team for deletion, as themselves, and it cannot be unmarked', async () => {
    await fullFamily();
    const g = (uid: string) => doc(db(uid), 'groups', GID);
    await assertFails(updateDoc(g('grandma'), mark('grandma')));
    await assertFails(updateDoc(g('mom'), mark('dad')));
    await assertSucceeds(updateDoc(g('mom'), mark('mom')));
    await assertFails(updateDoc(g('dad'), { deleting_at: null, deleting_by: null }));
  });

  it('records can be deleted only after the mark, and only by a manager', async () => {
    await fullFamily();
    await setDoc(doc(db('dad'), 'groups', GID, 'doses', 'd1'), dose('dad', 'd1'));
    const d = (uid: string) => doc(db(uid), 'groups', GID, 'doses', 'd1');
    await assertFails(deleteDoc(d('mom')));
    await updateDoc(doc(db('mom'), 'groups', GID), mark('mom'));
    await assertFails(deleteDoc(d('grandma')));
    await assertSucceeds(deleteDoc(d('dad')));
    await assertSucceeds(deleteDoc(doc(db('mom'), 'groups', GID, 'members', 'dad')));
  });

  it('a caregiver can delete their own profile, nobody else’s', async () => {
    await fullFamily();
    await assertFails(deleteDoc(doc(db('mom'), 'caregivers', 'dad')));
    await assertSucceeds(deleteDoc(doc(db('dad'), 'caregivers', 'dad')));
  });
});
