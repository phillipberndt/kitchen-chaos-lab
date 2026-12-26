// The game's water and sand: position-based fluids (Macklin & Müller 2013) in 2D on a spatial hash
// grid, in typed arrays, stepped once per game step after Rapier (Game.step). Water keeps its density
// (pressure only pushes apart: no surface tension, so no clumping); sand is the same particles
// without pressure, with contact and friction between grains instead, so it heaps. Particles collide
// with the Rapier colliders through their own signed distance functions (colliders.ts), and push the
// dynamic bodies they touch back with the opposite impulse: floating, weighing down a bucket,
// tipping a seesaw all come from that. Runtime only: game.clear() (so every Play and Stop) empties it.
//
// What objects use (game.fluid): emit() lets a particle out, count() and remove() look into a box on
// a part, follow() makes what is in a box on a part go along with it, carry() moves what a container holds
// with it while the world stands still, near() looks around a point,
// touched() says what ran over a part in the last step.
//
// Water and sand at rest sleep (Pool.asleep), all of them at once: once every particle has moved
// slower than SLEEP_V for SLEEP_STEPS steps with no awake body near any of them, step() does
// nothing (touched() keeps saying what they touched) until a body near them moves, or something
// adds, takes or pushes a particle. A body resting in water may fall asleep too: water pushing it
// as it did the step before leaves it asleep, any other push wakes it.
import type RAPIER from '@dimforge/rapier2d-deterministic-compat';
import { Entity, GRAVITY, Part } from '../game';
import { BodyState, Proxy, readProxies, sdf, hit } from './colliders';
import { Pool, SAND, WATER } from './pool';

/** Water particle spacing at rest (world units); sand grains' radius. */
export const SPACING = 0.1, SAND_R = 0.025;
/** Iterations per step. */
const ITERS = 3;
/** Neighbours kept per particle: deep water compresses, and a truncated list makes it burst. */
const MAXN = 40;
/** XSPH viscosity for water; grain friction (static, kinetic); water's friction on walls. */
const VISC = 0.08, MU_S = 1.2, MU_K = 0.9, WATER_MU = 0.02;
const VMAX = 18;
/** Sand against bodies: a grain slower than STILL (units/s) stands on the heap and counts up to SUPPORT times its mass more. */
const SUPPORT = 40, STILL = 1.5, LIFT = 0.3, SLOP = 0.5, CREEP = 0.3;
/** Particles all slower than SLEEP_V (units/s; water, sand: a heap's grains never quite rest, see CREEP) for SLEEP_STEPS steps fall asleep. */
const SLEEP_V = [0.05, CREEP], SLEEP_STEPS = 30;
/** A body water pushes within this much (units/s, rad/s) of the step before is pushed as before (it may sleep). */
const SAME_V = 0.003, SAME_W = 0.01;

/** A box on a part, part-local: centre (x, y), half extents (hx, hy). */
export interface Box { x: number; y: number; hx: number; hy: number }

export class PBF {
  pool = new Pool();
  private cap = this.pool.cap;
  private px = new Float64Array(this.cap); private py = new Float64Array(this.cap);
  private ox = new Float64Array(this.cap); private oy = new Float64Array(this.cap);
  private dx = new Float64Array(this.cap); private dy = new Float64Array(this.cap);
  private lam = new Float64Array(this.cap);
  private nvx = new Float64Array(this.cap); private nvy = new Float64Array(this.cap);
  private nbr = new Int32Array(this.cap * MAXN);
  /** Per neighbour slot: the kernel gradient's scale for that pair, from the λ pass (positions don't move before the Δp pass uses it). */
  private grad = new Float64Array(this.cap * MAXN); private nn = new Uint8Array(this.cap);
  private cell = new Int32Array(this.cap); private sorted = new Int32Array(this.cap);
  private start = new Int32Array(1024); private counts = new Int32Array(1024);
  private gx0 = 0; private gy0 = 0; private cols = 0; private rows = 0;
  private proxies: Proxy[] = [];
  /** Per kind: particles that ran into each body in the last step, by body handle (touched()). */
  private touches = [new Map<number, number>(), new Map<number, number>()];
  /** Steps every particle has been slower than SLEEP_V. */
  private quiet = 0;
  /** What the fluid did to each body it pushed in the last step, by handle (see push()). */
  private pushed = new Map<number, { jx: number; jy: number; t: number; pvx: number; pvy: number; pw: number; seen: boolean }>();

  /** Collision radius per kind, mass per kind, kernel radius (= grid cell), and what follows from them. */
  private rad = new Float64Array([SPACING / 2, SAND_R]);
  // Water at density 1, sand at 1.6 (Rapier density units, as the objects use).
  readonly mass = new Float64Array([SPACING * SPACING, 1.6 * (2 * SAND_R) ** 2]);
  private KR = 2 * SPACING; private KR2 = this.KR * this.KR;
  private C6 = 4 / (Math.PI * this.KR ** 8); private CS = -30 / (Math.PI * this.KR ** 5);
  private EPS = 20; private RHO0: number;

  constructor(private world: () => RAPIER.World) {
    const sp = SPACING;
    // Rest density: a square lattice at the spacing.
    let r0 = 0;
    for (let i = -3; i <= 3; i++) for (let j = -3; j <= 3; j++) r0 += this.poly6((i * sp) ** 2 + (j * sp) ** 2);
    this.RHO0 = r0;
  }

  private poly6(r2: number) { const d = this.KR2 - r2; return d > 0 ? this.C6 * d * d * d : 0; }

  /** Lets one particle of `kind` (WATER or SAND) out at (x, y), moving at (vx, vy). False when the store is full (sand only: water makes room). */
  emit(kind: number, x: number, y: number, vx: number, vy: number) { return this.pool.add(kind, x, y, vx, vy) >= 0; }

  /** How many particles of `kind` are inside `box` on `part` (sponge, bucket fill). */
  count(kind: number, part: Part, box: Box) { return this.inBox(kind, part, box, 0); }

  /** Takes up to `max` particles of `kind` inside `box` on `part` out of the world; how many it took. */
  remove(kind: number, part: Part, box: Box, max = Infinity) { return this.inBox(kind, part, box, max); }

  /** Water and sand inside `box` on `part` take on its velocity there, as if stuck to it (what a bucket tipped over holds goes along). */
  follow(part: Part, b: Box) {
    if (part.removed) return;
    const pool = this.pool, t = part.body.translation(), a = part.body.rotation(), c = Math.cos(a), s = Math.sin(a);
    const v = part.body.linvel(), w = part.body.angvel();
    for (let i = 0; i < pool.n; i++) {
      const dx = pool.x[i] - t.x, dy = pool.y[i] - t.y, lx = dx * c + dy * s - b.x, ly = -dx * s + dy * c - b.y;
      if (Math.abs(lx) > b.hx || Math.abs(ly) > b.hy) continue;
      pool.vx[i] = v.x - w * dy; pool.vy[i] = v.y + w * dx;
      if (pool.vx[i] || pool.vy[i]) pool.asleep = false;
    }
  }

  /**
   * Takes hold of what the containers among `parts` hold (ObjectDef.holds): the function returned
   * moves it along with them, rigidly, to where they are by then. For moving things while the world
   * stands still (a paused drag, put back), where no step carries it. Each particle goes with one
   * container (a bucket in a wheelbarrow).
   */
  carry(parts: Part[]): () => void {
    const pool = this.pool, taken = new Uint8Array(pool.n), held: { part: Part; ids: number[]; lx: number[]; ly: number[] }[] = [];
    for (const part of parts) {
      const e = (part.body.userData as { entity: Entity }).entity, b = e.def.holds;
      if (!b || part !== e.parts[0] || part.removed || !pool.n) continue;
      const t = part.body.translation(), a = part.body.rotation(), c = Math.cos(a), s = Math.sin(a), h = { part, ids: [] as number[], lx: [] as number[], ly: [] as number[] };
      for (let i = 0; i < pool.n; i++) {
        const dx = pool.x[i] - t.x, dy = pool.y[i] - t.y, lx = dx * c + dy * s, ly = -dx * s + dy * c;
        if (taken[i] || Math.abs(lx - b.x) > b.hx || Math.abs(ly - b.y) > b.hy) continue;
        taken[i] = 1; h.ids.push(i); h.lx.push(lx); h.ly.push(ly);
      }
      held.push(h);
    }
    return () => {
      pool.asleep = false;
      for (const { part, ids, lx, ly } of held) {
        if (part.removed) continue;
        const t = part.body.translation(), a = part.body.rotation(), c = Math.cos(a), s = Math.sin(a);
        ids.forEach((i, k) => { pool.x[i] = t.x + lx[k] * c - ly[k] * s; pool.y[i] = t.y + lx[k] * s + ly[k] * c; });
      }
    };
  }

  /** How many particles of `kind` are within `r` of (x, y) (water at a flame). */
  near(kind: number, x: number, y: number, r: number) {
    const { x: px, y: py, kind: k, life, n } = this.pool, r2 = r * r;
    let c = 0;
    for (let i = 0; i < n; i++) if (k[i] === kind && life[i] > 0 && (px[i] - x) ** 2 + (py[i] - y) ** 2 < r2) c++;
    return c;
  }

  /** How many particles of `kind` ran into `part` in the last step (were pushed out of its colliders). */
  touched(kind: number, part: Part) { return part.removed ? 0 : this.touches[kind].get(part.body.handle) ?? 0; }

  /** Counts (max 0) or removes (up to max) the particles of `kind` in `box` on `part`. */
  private inBox(kind: number, part: Part, b: Box, max: number) {
    if (part.removed) return 0;
    const pool = this.pool, t = part.body.translation(), a = part.body.rotation(), c = Math.cos(a), s = Math.sin(a);
    let m = 0;
    for (let i = 0; i < pool.n && (max === 0 || m < max); i++) {
      if (pool.kind[i] !== kind || pool.life[i] <= 0) continue;
      const dx = pool.x[i] - t.x, dy = pool.y[i] - t.y, lx = dx * c + dy * s - b.x, ly = -dx * s + dy * c - b.y;
      if (Math.abs(lx) > b.hx || Math.abs(ly) > b.hy) continue;
      m++;
      if (max > 0) pool.kill(i);
    }
    return m;
  }

  clear() { this.pool.clear(); for (const t of this.touches) t.clear(); this.quiet = 0; this.pushed.clear(); }

  /** One game step (dt s), after the Rapier world stepped. */
  step(dt: number) {
    const pool = this.pool;
    if (pool.asleep && !this.nearMoving(true)) return;
    // Woken (here or by whatever woke it): slow for SLEEP_STEPS again before it sleeps again.
    if (this.quiet >= SLEEP_STEPS) this.quiet = 0;
    pool.asleep = false;
    for (const t of this.touches) t.clear();
    for (const q of this.pushed.values()) q.seen = false;
    if (pool.n) {
      // Particles near each other near each other in memory too: sorted by grid cell.
      const { px, py, sorted } = this;
      px.set(pool.x.subarray(0, pool.n)); py.set(pool.y.subarray(0, pool.n));
      this.grid(pool.n);
      pool.permute(sorted, this.lam);
      readProxies(this.world(), this.proxies);
      this.substep(dt);
      const done = new Set<BodyState>();
      for (const p of this.proxies) {
        const b = p.bs;
        if (!b || done.has(b) || (b.jx === 0 && b.jy === 0 && b.t === 0 && b.pvx === 0 && b.pvy === 0 && b.pw === 0)) continue;
        done.add(b);
        this.push(b, dt);
      }
    }
    // A body asleep in water that stopped pushing it (it ran off) falls again.
    for (const [h, q] of this.pushed) {
      if (q.seen) continue;
      this.pushed.delete(h);
      const b = this.world().getRigidBody(h);
      if (b?.isSleeping()) b.wakeUp();
    }
    pool.compact(dt);
    this.rest();
  }

  /**
   * Hands body `b` what the fluid did to it this step. Awake, that doesn't keep it awake, so a
   * body floating still falls asleep; asleep, it stays asleep while it is pushed as the step before.
   */
  private push(b: BodyState, dt: number) {
    const h = b.body.handle, last = this.pushed.get(h), asleep = b.body.isSleeping();
    if (asleep && last && Math.hypot(b.jx - last.jx, b.jy - last.jy) * b.im < SAME_V && Math.abs(b.t - last.t) * b.ii < SAME_W
      && Math.hypot(b.pvx - last.pvx, b.pvy - last.pvy) < SAME_V && Math.abs(b.pw - last.pw) < SAME_W) { last.seen = true; return; }
    this.pushed.set(h, { jx: b.jx, jy: b.jy, t: b.t, pvx: b.pvx, pvy: b.pvy, pw: b.pw, seen: true });
    b.body.applyImpulse({ x: b.jx, y: b.jy }, asleep);
    b.body.applyTorqueImpulse(b.t, asleep);
    if (b.pvx || b.pvy || b.pw) {
      // The lift, about the centre of mass.
      const t = b.body.translation(), a = b.pw * dt, c = Math.cos(a), sn = Math.sin(a), ox = t.x - b.comx, oy = t.y - b.comy;
      b.body.setTranslation({ x: b.comx + ox * c - oy * sn + b.pvx * dt, y: b.comy + ox * sn + oy * c + b.pvy * dt }, asleep);
      b.body.setRotation(b.body.rotation() + a, asleep);
    }
  }

  /** After a step: asleep once every particle has been slow for SLEEP_STEPS steps, with no awake body near. */
  private rest() {
    const pool = this.pool, { vx, vy, kind, n } = pool;
    let slow = n > 0;
    for (let i = 0; i < n && slow; i++) slow = !pool.fading[i] && vx[i] * vx[i] + vy[i] * vy[i] < SLEEP_V[kind[i]] ** 2;
    this.quiet = slow && !this.nearMoving(false) ? this.quiet + 1 : 0;
    if (this.quiet < SLEEP_STEPS) return;
    pool.asleep = true;
    vx.fill(0, 0, n); vy.fill(0, 0, n);
  }

  /**
   * Whether a body that is awake (or a kinematic one moving) has a collider within reach of a particle.
   * `read`: read the colliders first (else this step's proxies are used).
   */
  private nearMoving(read: boolean) {
    const world = this.world(), moving = new Set<number>();
    world.bodies.forEach((b) => {
      if (b.isDynamic() ? !b.isSleeping() : b.isKinematic() && (b.linvel().x || b.linvel().y || b.angvel())) moving.add(b.handle);
    });
    if (!moving.size) return false;
    if (read) readProxies(world, this.proxies);
    const { x, y, n } = this.pool, m = 2 * this.KR;
    for (const p of this.proxies) {
      if (!moving.has(p.handle)) continue;
      const x0 = p.cx - p.ex - m, x1 = p.cx + p.ex + m, y0 = p.cy - p.ey - m, y1 = p.cy + p.ey + m;
      for (let i = 0; i < n; i++) if (x[i] > x0 && x[i] < x1 && y[i] > y0 && y[i] < y1) return true;
    }
    return false;
  }

  private substep(h: number) {
    const { x, y, vx, vy, kind, n } = { x: this.pool.x, y: this.pool.y, vx: this.pool.vx, vy: this.pool.vy, kind: this.pool.kind, n: this.pool.n };
    const { px, py, ox, oy } = this;
    const g = GRAVITY * h;
    for (let i = 0; i < n; i++) {
      let u = vx[i], v = vy[i] + g;
      const s = u * u + v * v;
      if (s > VMAX * VMAX) { const k = VMAX / Math.sqrt(s); u *= k; v *= k; }
      vx[i] = u; vy[i] = v;
      ox[i] = x[i]; oy[i] = y[i];
      px[i] = x[i] + u * h; py[i] = y[i] + v * h;
    }
    this.grid(n);
    this.neighbours(n);
    for (let it = 0; it < ITERS; it++) {
      this.density(n);
      // Twice: small grains stack deep, and one pass leaves a heap squashed flat (it is cheap).
      this.sand(n); this.sand(n);
      this.collide(h, it === 0);
    }
    // Velocities from what the positions did; XSPH smooths water's.
    const { nvx, nvy, nbr, nn } = this;
    for (let i = 0; i < n; i++) { vx[i] = (px[i] - ox[i]) / h; vy[i] = (py[i] - oy[i]) / h; }
    for (let i = 0; i < n; i++) {
      let ax = 0, ay = 0;
      if (kind[i] === WATER) {
        const b = i * MAXN, w0 = this.poly6(0);
        for (let k = 0; k < nn[i]; k++) {
          const j = nbr[b + k];
          if (kind[j] !== WATER) continue;
          const ex = px[i] - px[j], ey = py[i] - py[j], w = this.poly6(ex * ex + ey * ey) / w0;
          ax += (vx[j] - vx[i]) * w; ay += (vy[j] - vy[i]) * w;
        }
      }
      nvx[i] = vx[i] + VISC * ax; nvy[i] = vy[i] + VISC * ay;
    }
    for (let i = 0; i < n; i++) { vx[i] = nvx[i]; vy[i] = nvy[i]; x[i] = px[i]; y[i] = py[i]; }
  }

  /** Counting sort of the particles into KR cells over their bounding box. */
  private grid(n: number) {
    const { px, py } = this;
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (let i = 0; i < n; i++) {
      if (px[i] < x0) x0 = px[i]; if (px[i] > x1) x1 = px[i];
      if (py[i] < y0) y0 = py[i]; if (py[i] > y1) y1 = py[i];
    }
    this.gx0 = x0; this.gy0 = y0;
    const KR = this.KR;
    this.cols = Math.floor((x1 - x0) / KR) + 1; this.rows = Math.floor((y1 - y0) / KR) + 1;
    const cells = this.cols * this.rows;
    if (this.start.length < cells + 1) { this.start = new Int32Array(cells * 2 + 1); this.counts = new Int32Array(cells * 2 + 1); }
    const { start, counts: count, cell, sorted } = this;
    count.fill(0, 0, cells);
    for (let i = 0; i < n; i++) {
      const c = Math.floor((px[i] - x0) / KR) + Math.floor((py[i] - y0) / KR) * this.cols;
      cell[i] = c; count[c]++;
    }
    let s = 0;
    for (let c = 0; c < cells; c++) { start[c] = s; s += count[c]; count[c] = start[c]; }
    start[cells] = s;
    for (let i = 0; i < n; i++) sorted[count[cell[i]]++] = i;
  }

  /** Neighbour lists, each pair found once (a cell against itself and four of its neighbours) and added to both. */
  private neighbours(n: number) {
    const { px, py, nbr, nn, start, sorted, cols, rows, KR2, rad } = this, kind = this.pool.kind;
    nn.fill(0, 0, n);
    for (let cj = 0; cj < rows; cj++) for (let ci = 0; ci < cols; ci++) {
      const c = ci + cj * cols, a0 = start[c], a1 = start[c + 1];
      if (a0 === a1) continue;
      for (let o = 0; o < 5; o++) {
        // This cell, then right, down-left, down, down-right.
        const ri = ci + (o === 0 ? 0 : o === 1 ? 1 : o - 3), rj = cj + (o < 2 ? 0 : 1);
        if (ri < 0 || ri >= cols || rj >= rows) continue;
        const cc = ri + rj * cols, b1 = start[cc + 1];
        for (let ka = a0; ka < a1; ka++) {
          const i = sorted[ka], xi = px[i], yi = py[i];
          for (let kb = o === 0 ? ka + 1 : start[cc]; kb < b1; kb++) {
            const j = sorted[kb], ex = xi - px[j], ey = yi - py[j], r2 = ex * ex + ey * ey;
            if (r2 >= KR2) continue;
            // Sand only needs what touches it (and what may this step): its lists stay short, grains being small.
            if ((kind[i] | kind[j]) !== WATER) { const m = rad[kind[i]] + rad[kind[j]] + SAND_R; if (r2 >= m * m) continue; }
            if (nn[i] < MAXN) nbr[i * MAXN + nn[i]++] = j;
            if (nn[j] < MAXN) nbr[j * MAXN + nn[j]++] = i;
          }
        }
      }
    }
  }

  /** Water: one Jacobi pass of the density constraint, pushing apart only (C clamped at 0). */
  private density(n: number) {
    const { px, py, lam, dx, dy, nbr, nn, grad, KR, KR2, CS, RHO0, EPS } = this, kind = this.pool.kind;
    const w0 = this.poly6(0);
    for (let i = 0; i < n; i++) {
      if (kind[i] !== WATER) { lam[i] = 0; continue; }
      const b = i * MAXN;
      let rho = w0, gx = 0, gy = 0, g2 = 0;
      for (let k = 0; k < nn[i]; k++) {
        const j = nbr[b + k], ex = px[i] - px[j], ey = py[i] - py[j], r2 = ex * ex + ey * ey;
        grad[b + k] = 0;
        // Sand next to water is kept off by contact (sand()), not by pressure.
        if (r2 >= KR2 || kind[j] !== WATER) continue;
        rho += this.poly6(r2);
        const r = Math.sqrt(r2);
        if (r < 1e-9) continue;
        const q = KR - r, s = (CS * q * q) / (r * RHO0);
        grad[b + k] = s;
        gx += s * ex; gy += s * ey; g2 += s * s * r2;
      }
      const C = rho / RHO0 - 1;
      lam[i] = C > 0 ? -C / (g2 + gx * gx + gy * gy + EPS) : 0;
    }
    for (let i = 0; i < n; i++) {
      if (kind[i] !== WATER) { dx[i] = 0; dy[i] = 0; continue; }
      const b = i * MAXN;
      let ax = 0, ay = 0;
      for (let k = 0; k < nn[i]; k++) {
        const j = nbr[b + k], s = (lam[i] + lam[j]) * grad[b + k];
        ax += s * (px[i] - px[j]); ay += s * (py[i] - py[j]);
      }
      dx[i] = ax; dy[i] = ay;
    }
    for (let i = 0; i < n; i++) { px[i] += dx[i]; py[i] += dy[i]; }
  }

  /** Sand: grains don't overlap each other or water, with friction between grains (Gauss-Seidel). */
  private sand(n: number) {
    const { px, py, ox, oy, nbr, nn, rad, mass } = this, kind = this.pool.kind;
    for (let i = 0; i < n; i++) {
      if (kind[i] !== SAND) continue;
      const b = i * MAXN, wi = 1 / mass[SAND];
      for (let k = 0; k < nn[i]; k++) {
        const j = nbr[b + k];
        if (kind[j] === SAND && j < i) continue; // each grain pair once
        const ex = px[i] - px[j], ey = py[i] - py[j], r2 = ex * ex + ey * ey, D = SAND_R + rad[kind[j]];
        if (r2 >= D * D || r2 < 1e-12) continue;
        const r = Math.sqrt(r2), pen = D - r, nx = ex / r, ny = ey / r;
        const wj = 1 / mass[kind[j]], ki = wi / (wi + wj), kj = wj / (wi + wj);
        let cx = nx * pen, cy = ny * pen;
        if (kind[j] === SAND) {
          // Friction: take out sliding between the two grains this substep.
          const rx = (px[i] - ox[i]) - (px[j] - ox[j]), ry = (py[i] - oy[i]) - (py[j] - oy[j]);
          const rn = rx * nx + ry * ny, tx = rx - rn * nx, ty = ry - rn * ny, tl = Math.sqrt(tx * tx + ty * ty);
          if (tl > 1e-12) {
            const f = tl < MU_S * pen ? 1 : Math.min(1, (MU_K * pen) / tl);
            cx -= tx * f; cy -= ty * f;
          }
        }
        px[i] += cx * ki; py[i] += cy * ki;
        px[j] -= cx * kj; py[j] -= cy * kj;
      }
    }
  }

  /**
   * Pushes particles out of colliders, with friction against the surface, and the dynamic bodies back.
   * `first`: the step's first iteration, where sand hands bodies its impulse and touches are counted
   * (once per particle and step).
   */
  private collide(h: number, first: boolean) {
    const { px, py, ox, oy, start, sorted, cols, rows, gx0, gy0, KR, rad, mass } = this, { kind, vx, vy } = this.pool, gh = GRAVITY * h;
    const R = Math.max(rad[WATER], rad[SAND]);
    for (const p of this.proxies) {
      // Its bounding box, grown by what particles move after the grid was built.
      const mx = p.ex + 2 * R, my = p.ey + 2 * R;
      const i0 = Math.max(0, Math.floor((p.cx - mx - gx0) / KR)), i1 = Math.min(cols - 1, Math.floor((p.cx + mx - gx0) / KR));
      const j0 = Math.max(0, Math.floor((p.cy - my - gy0) / KR)), j1 = Math.min(rows - 1, Math.floor((p.cy + my - gy0) / KR));
      if (i0 > i1 || j0 > j1) continue;
      const bs = p.bs;
      for (let cj = j0; cj <= j1; cj++) for (let ci = i0; ci <= i1; ci++) {
        const cc = ci + cj * cols;
        for (let k = start[cc], e = start[cc + 1]; k < e; k++) {
          const i = sorted[k], ri = rad[kind[i]];
          let d = sdf(p, px[i], py[i]) - ri;
          if (d >= 0) continue;
          if (first) { const m = this.touches[kind[i]]; m.set(p.handle, (m.get(p.handle) ?? 0) + 1); }
          let nx = hit.nx, ny = hit.ny;
          const before = px[i], beforeY = py[i];
          // Went deep this substep from outside (a thin board, a fast drop): back to the side it
          // came from, keeping only the move along the surface.
          if (d < -ri) {
            const d0 = sdf(p, ox[i], oy[i]) - ri;
            if (d0 > -ri * 0.5) {
              nx = hit.nx; ny = hit.ny;
              const mx = px[i] - ox[i], my = py[i] - oy[i], mn = mx * nx + my * ny;
              px[i] = ox[i] + mx - mn * nx; py[i] = oy[i] + my - mn * ny;
              d = Math.min(0, d0);
            }
          }
          // Sand on a body: an inelastic contact, once per grain and substep, solved against the
          // body's velocity as it is now, which each grain changes in turn. It uses the grain's real
          // velocity before this substep's gravity (not what position corrections make of it): a
          // grain resting in a heap stands still, and a body sinking onto it stops. A grain that
          // lies still stands on the heap below it, so it counts as SUPPORT times heavier; a flying
          // one pushes with its own mass. It only ever stops the closing-in, never pushes apart:
          // sand takes a body's momentum and gives none back.
          if (bs && kind[i] === SAND && first && d > -2 * ri) {
            const rx = px[i] - bs.comx, ry = py[i] - bs.comy;
            // A heap's grains never quite rest (they jiggle a few hundredths of a unit a second): one
            // slower than CREEP counts as standing still, so what lies on the heap comes to rest too.
            let gvx = vx[i], gvy = vy[i] - gh;
            if (gvx * gvx + gvy * gvy < CREEP * CREEP) { gvx = 0; gvy = 0; }
            const ux = gvx - (bs.vx - bs.w * ry), uy = gvy - (bs.vy + bs.w * rx), un = ux * nx + uy * ny;
            if (un < 0 || -d > SLOP * ri) {
              const sp = Math.sqrt(gvx * gvx + gvy * gvy), wg = 1 / (mass[SAND] * (1 + SUPPORT * Math.max(0, 1 - sp / STILL)));
              const rn = rx * ny - ry * nx, den = wg + bs.im + rn * rn * bs.ii, j = Math.max(0, -un) / den;
              // Overlap beyond SLOP grain radii: LIFT of it a step, as a move (no speed, so no bounce),
              // less what the move other grains asked for already does here.
              const pun = -((bs.pvx - bs.pw * ry) * nx + (bs.pvy + bs.pw * rx) * ny);
              const jb = Math.max(0, (LIFT * Math.max(0, -d - SLOP * ri)) / h - pun) / den;
              bs.pvx -= jb * nx * bs.im; bs.pvy -= jb * ny * bs.im; bs.pw -= (rx * ny - ry * nx) * jb * bs.ii;
              // Friction, up to mu times the push, against the sliding along the surface.
              let tx = ux - un * nx, ty = uy - un * ny, jt = 0;
              const tl = Math.sqrt(tx * tx + ty * ty);
              if (tl > 1e-9) {
                tx /= tl; ty /= tl;
                const rt = rx * ty - ry * tx;
                jt = Math.min(p.friction * j, tl / (wg + bs.im + rt * rt * bs.ii));
              }
              // The grain gets +j along n and -jt along its sliding; the body the opposite.
              const jx = -j * nx + jt * tx, jy = -j * ny + jt * ty, tq = rx * jy - ry * jx;
              bs.jx += jx; bs.jy += jy; bs.t += tq;
              bs.vx += jx * bs.im; bs.vy += jy * bs.im; bs.w += tq * bs.ii;
            }
          }
          // A grain on a body is pushed out only by its share of the overlap (by inverse mass, the
          // body's as it meets it there): a heavy body pushes still grains less far than a light
          // one, and the heap holds it up, with the rest of the overlap left to LIFT.
          let share = 1;
          if (bs && kind[i] === SAND) {
            const gvx = vx[i], gvy = vy[i] - gh, sp = Math.sqrt(gvx * gvx + gvy * gvy);
            const wg = 1 / (mass[SAND] * (1 + SUPPORT * Math.max(0, 1 - sp / STILL)));
            const rn = (px[i] - bs.comx) * ny - (py[i] - bs.comy) * nx, wb = bs.im + rn * rn * bs.ii;
            share = wg / (wg + wb);
          }
          px[i] -= nx * d * share; py[i] -= ny * d * share;
          // Friction: sliding relative to the surface (which moves with its body) this substep.
          let sx = 0, sy = 0;
          if (bs) { sx = (bs.vx - bs.w * (py[i] - bs.comy)) * h; sy = (bs.vy + bs.w * (px[i] - bs.comx)) * h; }
          const rx = px[i] - ox[i] - sx, ry = py[i] - oy[i] - sy, rn = rx * nx + ry * ny;
          const tx = rx - rn * nx, ty = ry - rn * ny, tl = Math.sqrt(tx * tx + ty * ty);
          const mu = kind[i] === SAND ? p.friction : WATER_MU;
          if (tl > 1e-12) {
            const f = tl < mu * -d ? 1 : Math.min(1, (mu * -d) / tl);
            px[i] -= tx * f; py[i] -= ty * f;
          }
          // Water pushes bodies with what it moved its particles by (buoyancy comes from its pressure), floating materials harder (BodyState.wet).
          if (bs && kind[i] === WATER) {
            const ms = (mass[WATER] / h) * bs.wet, jx = -(px[i] - before) * ms, jy = -(py[i] - beforeY) * ms;
            bs.jx += jx; bs.jy += jy;
            bs.t += (px[i] - bs.comx) * jy - (py[i] - bs.comy) * jx;
          }
        }
      }
    }
  }
}
