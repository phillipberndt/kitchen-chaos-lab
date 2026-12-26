// Particle store of the fluid (pbf.ts): structure-of-arrays with a budget of BUDGET water particles
// (the solver reorders it, so `born` says which is older). With the budget full, each new water
// particle makes an old one fade out (FADE s) and go: the oldest lying on the room floor first
// (puddles dry up, what sits in a bucket stays), else the oldest. Only water counts and goes: sand
// comes from sandbags, so there is only ever so much.

export const WATER = 0, SAND = 1;

/** Water particles at most, the same on every device (a machine plays the same way everywhere). */
export const BUDGET = 5000;
/** Seconds a particle takes to fade out once the budget picks it. */
const FADE = 0.6;
/** A particle this close above the floor (y = 0) lies on it. */
const ON_FLOOR = -0.12;

export class Pool {
  n = 0;
  /** The most particles at once, fading ones and sand included: the water budget and a few sandbags' sand. */
  readonly cap = BUDGET + 5000;
  x: Float32Array; y: Float32Array; vx: Float32Array; vy: Float32Array;
  kind: Uint8Array;
  /** 1 = alive, falling to 0 while it fades out; removed at 0. */
  life: Float32Array;
  fading: Uint8Array;
  /** Spawn number: lower is older. */
  born: Float64Array;
  private births = 0;
  /** Water particles alive and not fading. */
  live = 0;
  /**
   * Everything lies still and PBF.step skips it (see there). Whatever changes a particle wakes it:
   * a new one, one taken away, a push from outside (wind, follow, carry).
   */
  asleep = false;

  constructor() {
    const cap = this.cap;
    this.x = new Float32Array(cap); this.y = new Float32Array(cap);
    this.vx = new Float32Array(cap); this.vy = new Float32Array(cap);
    this.kind = new Uint8Array(cap); this.life = new Float32Array(cap); this.fading = new Uint8Array(cap); this.born = new Float64Array(cap);
  }

  /** Index of the new particle, or -1 when the store is full (sand only: water makes room). */
  add(kind: number, x: number, y: number, vx: number, vy: number): number {
    if (kind === WATER && this.live >= BUDGET) this.fadeOne();
    if (this.n >= this.cap) return -1;
    this.asleep = false;
    const i = this.n++;
    this.x[i] = x; this.y[i] = y; this.vx[i] = vx; this.vy[i] = vy;
    this.kind[i] = kind; this.life[i] = 1; this.fading[i] = 0; this.born[i] = this.births++;
    if (kind === WATER) this.live++;
    return i;
  }

  private fadeOne() {
    let pick = this.oldest(true);
    if (pick < 0) pick = this.oldest(false);
    if (pick < 0) return;
    this.fading[pick] = 1;
    this.live--;
  }

  /** The oldest water particle not fading yet (lying on the floor, with `onFloor`), or -1. */
  private oldest(onFloor: boolean) {
    let pick = -1, b = Infinity;
    for (let i = 0; i < this.n; i++) {
      if (this.fading[i] || this.kind[i] !== WATER || this.born[i] >= b || (onFloor && this.y[i] <= ON_FLOOR)) continue;
      pick = i; b = this.born[i];
    }
    return pick;
  }

  /** Puts the particles in the order `perm` lists them (perm[k]: the index now of what goes to k). */
  permute(perm: Int32Array, tmp: Float64Array) {
    const n = this.n;
    for (const a of [this.x, this.y, this.vx, this.vy, this.kind, this.life, this.fading, this.born]) {
      for (let k = 0; k < n; k++) tmp[k] = a[perm[k]];
      for (let k = 0; k < n; k++) a[k] = tmp[k];
    }
  }

  /** Takes particle i out at once (soaked up, swallowed): compact() drops it. */
  kill(i: number) {
    if (this.kind[i] === WATER && !this.fading[i] && this.life[i] > 0) this.live--;
    this.life[i] = 0;
    this.fading[i] = 1;
    this.asleep = false;
  }

  /** Advances fades and drops dead or escaped particles, keeping spawn order. */
  compact(dt: number) {
    let j = 0;
    for (let i = 0; i < this.n; i++) {
      if (this.fading[i]) this.life[i] -= dt / FADE;
      const out = this.y[i] > 3 || this.y[i] < -40 || Math.abs(this.x[i]) > 40 || !Number.isFinite(this.x[i] + this.y[i]);
      if (this.life[i] <= 0 || out) {
        if (out && !this.fading[i] && this.kind[i] === WATER) this.live--;
        this.asleep = false;
        continue;
      }
      if (j !== i) {
        this.x[j] = this.x[i]; this.y[j] = this.y[i]; this.vx[j] = this.vx[i]; this.vy[j] = this.vy[i];
        this.kind[j] = this.kind[i]; this.life[j] = this.life[i]; this.fading[j] = this.fading[i]; this.born[j] = this.born[i];
      }
      j++;
    }
    this.n = j;
  }

  clear() { this.n = 0; this.live = 0; this.births = 0; this.asleep = false; }
}
