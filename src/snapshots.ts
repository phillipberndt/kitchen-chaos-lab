// Snapshots (Polaroid strip), the rewind slot, autosave, and share links.
import { Snapshot } from './game';

export interface Photo { id: number; thumb: string; data: Snapshot }

const KEY = 'kcl-photos', AUTO = 'kcl-rewind', CURRENT = 'kcl-current';

export function loadPhotos(): Photo[] {
  try { return JSON.parse(localStorage.getItem(KEY) ?? '[]'); } catch { return []; }
}

/** Most photos kept; taking another drops the oldest. */
export const MAX_PHOTOS = 30;

/**
 * Saves `photos` (oldest first), dropping the oldest from the array while there are more than
 * MAX_PHOTOS or they don't fit in storage. Returns the dropped ones.
 */
export function savePhotos(photos: Photo[]): Photo[] {
  const dropped: Photo[] = [];
  while (photos.length > MAX_PHOTOS) dropped.push(photos.shift()!);
  for (;;) {
    try { localStorage.setItem(KEY, JSON.stringify(photos)); return dropped; } catch {
      if (!photos.length) return dropped;
      dropped.push(photos.shift()!);
    }
  }
}

/** Frees storage for the autosave and the rewind slot by dropping the oldest photo; false when there is none. Set by main. */
let evict = () => false;
export function onStorageFull(fn: () => boolean) { evict = fn; }

export function saveRewind(s: Snapshot) { store(AUTO, s); }
export function loadRewind(): Snapshot | null { return read(AUTO); }
export function saveCurrent(s: Snapshot) { store(CURRENT, s); }
export function loadCurrent(): Snapshot | null { return read(CURRENT); }

/** Storage full: photos make room, oldest first (the room itself matters more). */
function store(key: string, s: Snapshot) {
  const json = JSON.stringify(s);
  for (;;) {
    try { localStorage.setItem(key, json); return; } catch (err) {
      if (!evict()) { console.warn(`could not save ${key}`, err); return; }
    }
  }
}
function read(key: string): Snapshot | null {
  try { const v = localStorage.getItem(key); return v ? JSON.parse(v) : null; } catch { return null; }
}

/** Compact share link: deflated JSON in the URL fragment, so nothing goes to a server. */
export async function shareLink(s: Snapshot): Promise<string> {
  const json = JSON.stringify(round(s));
  const stream = new Blob([json]).stream().pipeThrough(new CompressionStream('deflate-raw'));
  const bytes = new Uint8Array(await new Response(stream).arrayBuffer());
  let bin = '';
  for (const b of bytes) bin += String.fromCharCode(b);
  const b64 = btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  return `${location.origin}${location.pathname}#m=${b64}`;
}

export async function readShareLink(): Promise<Snapshot | null> {
  const m = location.hash.match(/^#m=([\w-]+)/);
  if (!m) return null;
  try {
    const bin = atob(m[1].replace(/-/g, '+').replace(/_/g, '/'));
    const bytes = Uint8Array.from(bin, (c) => c.charCodeAt(0));
    const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
    return JSON.parse(await new Response(stream).text());
  } catch {
    return null;
  }
}

/** 3 decimals is plenty and roughly halves the link length. */
function round<T>(v: T): T {
  return JSON.parse(JSON.stringify(v, (_, x) => (typeof x === 'number' ? Math.round(x * 1000) / 1000 : x)));
}
