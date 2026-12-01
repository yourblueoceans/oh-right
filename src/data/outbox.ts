/**
 * A dose tapped "given" must not be lost if the phone closes or reloads the app a moment later.
 * Firestore saves its offline queue asynchronously (and not at all in chat apps' in-app
 * browsers, which get a memory-only cache), so each new record is also written here, to
 * localStorage, synchronously, before it is sent. It is removed once the server has it.
 * On the next start, anything still here is sent again with the same id (see replayOutbox).
 */
export interface OutboxEntry {
  gid: string;
  uid: string;
  /** The dose document without its server timestamp; given_at is epoch ms. */
  data: Record<string, unknown> & { given_at_ms: number };
}

const KEY = 'ohr.outbox.v1';

function readAll(): Record<string, OutboxEntry> {
  try {
    return JSON.parse(localStorage.getItem(KEY) ?? '{}') as Record<string, OutboxEntry>;
  } catch {
    return {};
  }
}

function writeAll(all: Record<string, OutboxEntry>) {
  try {
    if (Object.keys(all).length) localStorage.setItem(KEY, JSON.stringify(all));
    else localStorage.removeItem(KEY);
  } catch {
    /* storage blocked (private mode): Firestore's own queue is all we have */
  }
}

export function outboxPut(id: string, entry: OutboxEntry) {
  const all = readAll();
  all[id] = entry;
  writeAll(all);
}

export function outboxDrop(id: string) {
  const all = readAll();
  if (!(id in all)) return;
  delete all[id];
  writeAll(all);
}

export function outboxEntries(): [string, OutboxEntry][] {
  return Object.entries(readAll());
}
