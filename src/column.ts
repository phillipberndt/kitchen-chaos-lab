// The object column: slots down the left edge, as many as fit above the toolbar (up to ten), each
// holding an object (or a set of them) to drag into the room. Taking one empties its slot, which
// pops a new random object in REFILL_MS after the finger let go of it; an object dropped on a slot is put away (gone from
// the room). The reroll button under the slots fills every slot anew, favoring objects that react
// to what is already in the room. No kind is in two slots. Kept in localStorage, all ten: slots
// that don't fit keep their contents for a taller screen.
import { Entity, Game, registry } from './game';
import { restart } from './ui';

export interface Slot { kind: string; n: number }

/** Slots kept; how many of them show depends on the screen height (`fit`). */
export const SLOTS = 10;
const KEY = 'kcl-column';
/** An empty slot gets a new object after this long (ms). */
export const REFILL_MS = 3000;
/** Kinds that always come as a set in one slot: how many, and how far apart they stand. */
export const SETS: Record<string, { n: number; gap: number }> = { domino: { n: 5, gap: 0.5 }, marble: { n: 3, gap: 0.45 }, pipe: { n: 2, gap: 1.9 } };

/** `n` objects of `kind` in a row centered on (x, y), as a set comes out of its slot. */
export function placeSet(game: Game, kind: string, n: number, x: number, y: number): Entity[] {
  const gap = SETS[kind]?.gap ?? 0.5;
  return Array.from({ length: n }, (_, i) => game.add(kind, x + (i - (n - 1) / 2) * gap, y));
}

/**
 * `count` different kinds, none of `not`, at random, an object likelier when it reacts to something
 * already in the room (takes ∩ room gives) or produces something an object there reacts to (gives ∩
 * room takes).
 */
export function pickKinds(game: Game, count: number, not: string[] = []): string[] {
  const gives = new Set<string>(), takes = new Set<string>();
  for (const e of game.entities.values()) { e.def.gives.forEach((t) => gives.add(t)); e.def.takes.forEach((t) => takes.add(t)); }
  const defs = [...registry.values()].filter((d) => d.dispensable !== false && !not.includes(d.kind));
  const weights = defs.map((d) => 1 + 0.5 * d.takes.filter((t) => gives.has(t)).length + 0.5 * d.gives.filter((t) => takes.has(t)).length);
  const out: string[] = [];
  while (out.length < count && out.length < defs.length) {
    let r = Math.random() * weights.reduce((a, b) => a + b, 0), i = 0;
    while (i < defs.length - 1 && (r -= weights[i]) > 0) i++;
    if (weights[i] === 0) continue;
    out.push(defs[i].kind);
    weights[i] = 0;
  }
  return out;
}

export interface ColumnHooks {
  /** A finger came down on slot i, which holds `slot`. */
  take(ev: PointerEvent, i: number, slot: Slot): void;
  /** `count` different random kinds, none of `not`. */
  roll(count: number, not: string[]): string[];
  /** Picture of `n` objects of `kind`, as a data URL. */
  thumb(kind: string, n: number): string;
}

export class Column {
  slots: (Slot | null)[];
  readonly el: HTMLElement;
  private cells: HTMLElement[] = [];
  /** Per slot: the timer that refills it while it is empty. */
  private refills: number[] = [];
  /** Slots on screen: the first `shown` of `slots`. */
  shown = SLOTS;
  /** The slot a finger is dragging its object out of (-1: none): it starts waiting to refill once that finger lets go. */
  private dragging = -1;

  constructor(root: HTMLElement, private h: ColumnHooks, reroll: HTMLElement) {
    this.el = document.createElement('div');
    this.el.className = 'column';
    for (let i = 0; i < SLOTS; i++) {
      const c = document.createElement('div');
      c.className = 'slot';
      c.dataset.slot = String(i);
      c.addEventListener('pointerdown', (ev) => {
        ev.preventDefault();
        const s = this.slots[i];
        if (s) h.take(ev, i, s);
      });
      this.cells.push(c);
      this.el.append(c);
    }
    this.el.append(reroll);
    root.append(this.el);
    this.slots = load() ?? this.rolled();
    this.show();
    this.scheduleRefills();
    addEventListener('resize', () => this.fit());
    requestAnimationFrame(() => this.fit());
  }

  /** Shows as many slots as fit between the column's top and the toolbar, at least one. */
  fit() {
    if (this.el.classList.contains('hidden')) return;
    const bar = document.querySelector('.bar')?.getBoundingClientRect().top ?? innerHeight;
    const cell = this.cells[0].offsetHeight || 50, gap = parseFloat(getComputedStyle(this.el).rowGap) || 0;
    const pad = 2 * (parseFloat(getComputedStyle(this.el).paddingTop) || 0);
    const top = this.el.getBoundingClientRect().top;
    // column height for n slots: pad + (n + 1) cells (the reroll button is one) + n gaps
    const n = Math.floor((bar - 4 - top - pad - cell) / (cell + gap));
    this.shown = Math.max(1, Math.min(SLOTS, n));
    this.cells.forEach((c, i) => c.classList.toggle('off', i >= this.shown));
  }

  /** New contents for all slots, shuffled in from the top. */
  reroll() {
    this.slots = this.rolled();
    this.changed(this.slots.map((_, i) => i));
  }

  /**
   * The slot under screen point (x, y), or -1. Anywhere else on the column (its padding, between
   * slots, the reroll button) counts as the nearest slot: what is let go there would otherwise land
   * in the room hidden behind the column. `margin`: so does a point up to that far (px) right of
   * the column, beside a slot.
   */
  slotAt(x: number, y: number, margin = 0): number {
    if (this.el.classList.contains('hidden')) return -1;
    const r = this.el.getBoundingClientRect();
    if (x < r.left || x > r.right + margin || y < r.top || y > r.bottom) return -1;
    // Beside the column, only beside the slots (not the reroll button under them).
    const last = this.cells[this.shown - 1].getBoundingClientRect();
    if (x > r.right && (y < this.cells[0].getBoundingClientRect().top || y > last.bottom)) return -1;
    let best = -1, bd = Infinity;
    this.cells.slice(0, this.shown).forEach((c, i) => {
      const b = c.getBoundingClientRect(), d = Math.abs(y - (b.top + b.bottom) / 2);
      if (d < bd) { bd = d; best = i; }
    });
    return best;
  }

  set(i: number, s: Slot | null) {
    this.slots[i] = s;
    this.changed();
  }

  /** A finger drags slot i's object out: the slot is empty, and refills REFILL_MS after letGo(i). */
  take(i: number) { this.dragging = i; this.set(i, null); }

  letGo(i: number) { if (this.dragging === i) { this.dragging = -1; this.scheduleRefills(); } }

  /** Something was put away into slot i: it gulps. */
  gulp(i: number) { restart(this.cells[i], 'gulp'); }

  setHidden(hidden: boolean) { this.el.classList.toggle('hidden', hidden); this.fit(); }

  /** Width on screen (px), 0 while hidden. */
  width() { return this.el.classList.contains('hidden') ? 0 : this.el.getBoundingClientRect().right; }

  private rolled(): Slot[] {
    return this.h.roll(SLOTS, []).map((kind) => ({ kind, n: SETS[kind]?.n ?? 1 }));
  }

  /** `pop`: slots whose new contents pop in, one after the other. */
  private changed(pop: number[] = []) {
    try { localStorage.setItem(KEY, JSON.stringify(this.slots)); } catch { /* full: the column is not worth a photo */ }
    this.show();
    pop.forEach((i, k) => { const img = this.cells[i]?.firstElementChild as HTMLElement | null; if (img) { img.style.animationDelay = `${k * 40}ms`; restart(img, 'pop'); } });
    this.scheduleRefills();
  }

  /** Each empty slot gets a new kind, one no other slot holds, REFILL_MS after it emptied (or the finger let go); a filled one stops waiting. */
  private scheduleRefills() {
    this.slots.forEach((s, i) => {
      if (s || i === this.dragging) { clearTimeout(this.refills[i]); this.refills[i] = 0; return; }
      if (this.refills[i]) return;
      this.refills[i] = window.setTimeout(() => {
        this.refills[i] = 0;
        const [kind] = this.h.roll(1, this.slots.flatMap((q) => (q ? [q.kind] : [])));
        if (!this.slots[i] && kind) { this.slots[i] = { kind, n: SETS[kind]?.n ?? 1 }; this.changed([i]); }
      }, REFILL_MS);
    });
  }

  private show() {
    this.cells.forEach((c, i) => {
      const s = this.slots[i];
      c.classList.toggle('empty', !s);
      c.innerHTML = s ? `<img src="${this.h.thumb(s.kind, s.n)}" alt="">` : '';
      c.title = s ? s.kind : '';
    });
  }
}

function load(): (Slot | null)[] | null {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? 'null');
    if (!Array.isArray(v) || v.length !== SLOTS) return null;
    return v.map((s) => (s && registry.has(s.kind) ? { kind: s.kind, n: Math.max(1, s.n | 0) } : null));
  } catch { return null; }
}
