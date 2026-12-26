// Horseshoe magnet: its two poles pull every metal thing nearby, hard up close and
// fading out by REACH. Strong enough to drag scissors across a table or yank keys up through the
// air; the pull goes both ways, so a magnet left near a toaster slides over to it. Metal that
// touches the magnet sticks (a joint, so the pair rests calmly) and comes along when you carry the
// magnet; pull a stuck thing off by dragging it, or carry the magnet away from something heavier.
// Things that move by themselves (a ringing alarm clock, a driving toy car: entity.rt.selfMoving
// set to game.time) tear loose and aren't pulled or stuck while they keep at it. Two magnets
// stick to each other once (by the one that touched first).
// Heat makes it lose its pull (a cartoon Curie point): a candle under a magnet holding keys drops
// them after a moment (longer the further away the flame is), and the pull comes back once it cools.
// Hidden guides: carried near metal, it turns its poles towards the nearest piece (as a real one
// twists in the hand), and let go, it drops instead of being flung on by the moving finger.
import RAPIER from '@dimforge/rapier2d-deterministic-compat';
import { AMBIENT, Entity, Game, OBJ_GROUPS, Part, Vec, register, mass, wrap } from '../game';
import { heatAt } from '../systems';
import { partView } from '../view';
import { sfx } from '../sound';

const W = 0.8, H = 0.85;
/** Pole tips, local; the poles point along local -y. */
const POLES: Vec[] = [{ x: -0.27, y: -0.4 }, { x: 0.27, y: -0.4 }];
/**
 * Pull per unit of metal mass, per pole: STRENGTH / (d + SOFT)², d = distance from the pole to the
 * metal's surface (big things like a toaster are pulled by their near side, not their middle).
 */
const STRENGTH = 18, SOFT = 0.35, REACH = 2.2, FADE = 0.5;
/** Metal heavier than this pulls no harder (a toaster isn't 10 times as magnetic as scissors). */
const MASS_CAP = 0.6;
/** Most pull per unit of mass, both poles together (about twice gravity). */
const MAX_ACCEL = 45;
/** Pull fades out between these temperatures (°C); stuck things let go below half strength. */
const CURIE_LO = 90, CURIE_HI = 140;
/** Seconds a part pulled off the magnet stays unstuck after it is let go. */
const UNSTICK_TIME = 0.6;
/** Fastest a let-go magnet keeps moving. */
const RELEASE_SPEED = 1.5;
/** Carrying the magnet tears it off metal objects heavier than this many magnets. */
const TEAR_MASS = 1.5;

interface Stuck { e: number; part: number }

register({
  kind: 'magnet',
  gives: ['pull', 'metal'],
  takes: ['metal', 'heat'],
  material: { metal: true, heatRate: 0.6 },

  create(game, e, x, y) {
    const box = (hx: number, hy: number, cx: number, cy: number) =>
      RAPIER.ColliderDesc.cuboid(hx, hy).setTranslation(cx, cy).setDensity(4).setFriction(0.8).setCollisionGroups(OBJ_GROUPS);
    game.addPart(e, x, y, 0, [
      box(0.13, 0.26, -0.27, -0.165),
      box(0.13, 0.26, 0.27, -0.165),
      RAPIER.ColliderDesc.roundCuboid(0.28, 0.06, 0.12).setTranslation(0, 0.245).setDensity(4).setFriction(0.8).setCollisionGroups(OBJ_GROUPS),
    ], partView('magnet', W, H));
    e.state.stuck ??= [];
    e.rt.joints = new Map<Part, RAPIER.ImpulseJoint>();
    e.rt.unstuck = new Map<Part, number>();
  },

  // Parts are back where they were saved, so gluing them again keeps the saved poses.
  restoreLinks(game, e) {
    const list: Stuck[] = e.state.stuck;
    e.state.stuck = [];
    for (const s of list) {
      const o = game.entities.get(s.e), p = o?.parts[s.part];
      if (o && p && !p.removed) stick(game, e, o, p);
    }
  },

  update(game, e, dt) {
    const m = e.parts[0];
    // Let go, a heavy magnet drops where it is instead of being flung on (players let go while still moving).
    if (e.rt.wasHeld && game.held !== m) {
      const v = m.body.linvel(), sp = Math.hypot(v.x, v.y);
      if (sp > RELEASE_SPEED) m.body.setLinvel({ x: v.x * RELEASE_SPEED / sp, y: v.y * RELEASE_SPEED / sp }, true);
      m.body.setAngvel(Math.max(-2, Math.min(2, m.body.angvel())), true);
    }
    e.rt.wasHeld = game.held === m;
    // Metal conducts heat: a flame at either pole warms the whole magnet (the heat system only looks at its middle).
    for (const p of POLES) {
      const w = game.localToWorld(m, p), target = AMBIENT + Math.min(heatAt(game, w.x, w.y, m), 900);
      if (target > m.T) m.T += (target - m.T) * Math.min(1, 0.2 * dt);
    }
    const k = strength(m);
    const joints: Map<Part, RAPIER.ImpulseJoint> = e.rt.joints, unstuck: Map<Part, number> = e.rt.unstuck;
    for (const [p, until] of unstuck) if (until < game.time && game.held !== p) unstuck.delete(p);
    // Moving by itself (ringing, driving): leave it alone, and a moment longer once it stops.
    for (const o of game.entities.values()) {
      if (o !== e && game.time - (o.rt.selfMoving ?? -1) < 0.1) for (const q of o.parts) unstuck.set(q, game.time + UNSTICK_TIME);
    }
    unglue(game, e, k);
    if (k <= 0) return;

    const poles = POLES.map((p) => game.localToWorld(m, p));
    const c = m.body.translation();
    // An object hangs on by one part; its other parts (the second key, a blade) just dangle, as
    // gluing two parts of a jointed thing would over-constrain it.
    const glued = new Set((e.state.stuck as Stuck[]).map((s) => s.e));
    // A magnet already stuck to this one: one joint per pair, or the two fight and creep.
    for (const o of game.entities.values()) if (o.def.kind === 'magnet' && (o.state.stuck as Stuck[]).some((s) => s.e === e.id)) glued.add(o.id);
    let total = { x: 0, y: 0 }, nearest: Vec | null = null, nd = Infinity;
    for (const o of game.entities.values()) {
      if (o === e || !o.def.material.metal || glued.has(o.id)) continue;
      for (const p of o.parts) {
        if (p.removed || !magnetic(p) || joints.has(p) || unstuck.has(p)) continue;
        const t = p.body.translation();
        if (Math.abs(t.x - c.x) > REACH + 2 || Math.abs(t.y - c.y) > REACH + 2) continue;
        const f = pull(p, poles, Math.min(p.body.mass(), MASS_CAP) * k * dt);
        if (!f) continue;
        p.body.applyImpulse(f, true);
        total = { x: total.x + f.x, y: total.y + f.y };
        const d = Math.hypot(t.x - c.x, t.y - c.y);
        if (d < nd) { nd = d; nearest = t; }
      }
    }
    if (total.x || total.y) m.body.applyImpulse({ x: -total.x, y: -total.y }, true);
    if (game.held === m && nearest) aimPoles(m, nearest);

    // Glue what touches it now (strong enough only; deduped: touching reports per collider).
    if (k < 0.5) return;
    const touched = new Map<Part, Entity>();
    game.touching(m, ({ entity, part }) => {
      if (!entity.def.material.metal || !magnetic(part) || glued.has(entity.id) || unstuck.has(part)) return;
      // Carried, it would tear a heavy thing straight off again.
      if (game.held === m && heavy(entity, m)) return;
      touched.set(part, entity);
    });
    for (const [p, o] of touched) if (!glued.has(o.id)) { stick(game, e, o, p); glued.add(o.id); }
  },

  render(game, e) {
    // Glows orange while it's too hot to pull.
    const T = e.parts[0].T, h = Math.min(1, Math.max(0, (T - 70) / (CURIE_HI - 70)));
    const g = Math.round(255 - 90 * h), b = Math.round(255 - 200 * h);
    (e.parts[0].view.children[0] as any).tint = (255 << 16) | (g << 8) | b;
    void game;
  },
});

/** Levers (handles on a joint, like the toaster's) are left alone. */
const magnetic = (p: Part) => p.tag !== 'lever';

/** Glues part `p` of entity `o` to the magnet where it is now. */
function stick(game: Game, e: Entity, o: Entity, p: Part) {
  const m = e.parts[0];
  const at = game.worldToLocal(m, p.body.translation());
  const j = game.joint(RAPIER.JointData.fixed(at, p.body.rotation() - m.body.rotation(), { x: 0, y: 0 }, 0), m.body, p.body);
  e.rt.joints.set(p, j);
  e.state.stuck.push({ e: o.id, part: o.parts.indexOf(p) });
  sfx('clack', p.body.translation());
}

/** Lets go of stuck parts that are gone, being pulled off or moving by themselves, or heavy ones while the magnet is carried away, or all when it is too hot. */
function unglue(game: Game, e: Entity, k: number) {
  const m = e.parts[0];
  const joints: Map<Part, RAPIER.ImpulseJoint> = e.rt.joints;
  const keep: Stuck[] = [];
  for (const s of e.state.stuck as Stuck[]) {
    const o = game.entities.get(s.e), p = o?.parts[s.part];
    const j = p && joints.get(p);
    if (!o || !p || !j) continue;
    const gone = p.removed || o.removed;
    const pulledOff = (!!game.held && o.parts.includes(game.held)) || e.rt.unstuck.has(p);
    const torn = game.held === m && heavy(o, m);
    if (gone || pulledOff || torn || k < 0.5) {
      // A removed body took its joints with it.
      if (!gone && j.isValid()) game.world.removeImpulseJoint(j, true);
      joints.delete(p);
      if (!gone && k >= 0.5) for (const q of o.parts) e.rt.unstuck.set(q, game.time + UNSTICK_TIME);
      continue;
    }
    keep.push(s);
  }
  e.state.stuck = keep;
}

/** Whether `o` is too heavy for magnet part `m` to carry along. */
const heavy = (o: Entity, m: Part) => mass(o) > TEAR_MASS * m.body.mass();

/** 1 when cold, fading to 0 between CURIE_LO and CURIE_HI. */
function strength(m: Part) {
  return Math.min(1, Math.max(0, (CURIE_HI - m.T) / (CURIE_HI - CURIE_LO)));
}

/**
 * Impulse on metal part `q` towards both poles, scaled by `k`; null when out of reach. Each pole
 * pulls the nearest point of the part's surface straight at itself (so a toaster wall is pulled
 * sideways, not up towards its middle), applied at the part's center (no twist): that keeps
 * things stuck to the magnet calm.
 */
function pull(q: Part, poles: Vec[], k: number): Vec | null {
  let fx = 0, fy = 0;
  for (const p of poles) {
    let best: { d: number; nx: number; ny: number } | null = null;
    for (let i = 0; i < q.body.numColliders(); i++) {
      const c = q.body.collider(i);
      if (c.isSensor()) continue;
      const pr = c.projectPoint(p, false);
      if (!pr) continue;
      const dx = p.x - pr.point.x, dy = p.y - pr.point.y, d = Math.hypot(dx, dy);
      if (best && (pr.isInside ? 0 : d) >= best.d) continue;
      // Outward from the surface towards the pole (a pole sunk a hair into the part: the other way).
      const s = pr.isInside ? -1 : 1;
      if (d > 1e-4) best = { d: pr.isInside ? 0 : d, nx: s * dx / d, ny: s * dy / d };
      else { const t = q.body.translation(), dc = Math.hypot(p.x - t.x, p.y - t.y) || 1; best = { d: 0, nx: (p.x - t.x) / dc, ny: (p.y - t.y) / dc }; }
    }
    if (!best || best.d > REACH) continue;
    const fade = best.d > REACH - FADE ? (REACH - best.d) / FADE : 1;
    const s = STRENGTH * k * fade / ((best.d + SOFT) * (best.d + SOFT));
    fx += best.nx * s; fy += best.ny * s;
  }
  const f = Math.hypot(fx, fy), max = MAX_ACCEL * k;
  if (f > max) { fx *= max / f; fy *= max / f; }
  return f > 0 ? { x: fx, y: fy } : null;
}

/** Turns a carried magnet so its poles (local -y) face `at`. */
function aimPoles(m: Part, at: Vec) {
  const t = m.body.translation();
  const want = Math.atan2(at.y - t.y, at.x - t.x) + Math.PI / 2;
  let d = want - m.body.rotation();
  d = wrap(d);
  m.body.setAngvel(d * 6, true);
}
