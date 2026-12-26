// Vacuum cleaner: a canister on wheels with its hose and floor nozzle on the left. Switched on
// (tap it), the nozzle sucks: light loose things in front of it (up to about 3 units
// away) are pulled towards its mouth, small light ones (popcorn, sand, shards, matches, a crumpled
// paper ball, mentos) go in with a slurp. A balloon, a flat sheet of paper or a paper plane sticks
// to the mouth and blocks it: while something covers it, nothing else is sucked. Anything else too
// big to swallow (a domino, a bowling pin) is coughed back out after a moment, and left alone until
// it is picked up or leaves. Drawings, string, rubber bands, tacked things and the bits of heavy
// things (a lamp's arm) are never sucked. Swallow something burning (a lit match) and the bag
// smoulders: smoke puffs out of the canister for a few seconds.
import RAPIER from '@dimforge/rapier2d-deterministic-compat';
import { Entity, Game, OBJ_GROUPS, Part, Vec, Wind, register, rot } from '../game';
import { SAND } from '../fluid/pool';
import { hum, sfx } from '../sound';
import { inCone } from '../systems';
import { partView } from '../view';

const W = 1.7, H = 0.85;
/** Mouth of the floor nozzle (local), facing left. */
const MOUTH = { x: -0.86, y: 0.32 };
/** Suction cone, and the pull: acceleration SUCK at the mouth (30% of it at the cone's end), on parts lighter than LIGHT. */
const CONE = { len: 3, width: 0.7 };
const SUCK = 40, HOLD = 60, LIGHT = 0.3;
/** Swallowed: lighter than SWALLOW_M, smaller than SWALLOW_R (or thin, like a match), within MOUTH_R of the mouth. */
const SWALLOW_M = 0.15, SWALLOW_R = 0.3, THIN = new Set(['match']), MOUTH_R = 0.14;
/** Things this close to the mouth are pulled in even outside the cone. */
const CLOSE = 0.35;
/** Sand in this box at the mouth (local) goes in. */
const SAND_IN = { x: MOUTH.x - 0.1, y: MOUTH.y - 0.05, hx: 0.25, hy: 0.2 };
/** Something lying on the mouth closer than this blocks it. */
const BLOCK_R = 0.12;
const SMOULDER = 3;
/** These stick to the mouth until they are gone; anything else stuck there is coughed out after STUCK_T seconds at SPIT_V. */
const STICK = new Set(['balloon', 'paper', 'paperplane']), STUCK_T = 1.5, SPIT_V = 4;
/** Never sucked. */
const NEVER = new Set(['stroke', 'rubberband']);
/** Taps this close to the mouth go to what is stuck on it. */
const POKE_R = 0.45;

register({
  kind: 'vacuum',
  gives: ['suck'],
  takes: ['switch', 'popcorn', 'sand', 'shatter', 'fly', 'lift'],
  appliance: true,
  upright: true,
  material: { heatRate: 0.3 },

  create(game, e, x, y) {
    const box = (hx: number, hy: number, cx: number, cy: number, d: number, a = 0) =>
      RAPIER.ColliderDesc.roundCuboid(hx - 0.03, hy - 0.03, 0.03).setTranslation(cx, cy).setRotation(a).setDensity(d).setFriction(0.8).setCollisionGroups(OBJ_GROUPS);
    game.addPart(e, x, y, 0, [
      box(0.42, 0.3, 0.4, -0.06, 1.2), // canister
      box(0.36, 0.07, 0.4, 0.355, 6), // wheels and base, heavy so it stands
      box(0.18, 0.1, -0.67, 0.325, 1), // floor nozzle
      box(0.36, 0.045, -0.33, -0.01, 0.3, -0.72), // rigid hose
    ], partView('vacuum', W, H));
    e.state.on ??= true;
    e.state.swallowed ??= 0;
    e.state.smoulder ??= 0;
  },

  buildPoke(game, e) { e.state.on = !e.state.on; sfx('click', e.parts[0].body.translation()); void game; },

  poke(game, e, part, at) {
    // A tap by the mouth while something is stuck on it is meant for that thing (a thin sheet of
    // paper is hard to hit): crumple the paper, pop the balloon.
    const m = game.localToWorld(part, MOUTH);
    for (const o of (e.rt.blockers ?? []) as Entity[]) {
      if (!o.removed && Math.hypot(at.x - m.x, at.y - m.y) < POKE_R && o.def.poke?.(game, o, o.parts[0], at)) return true;
    }
    e.state.on = !e.state.on;
    sfx('click', e.parts[0].body.translation());
    return true;
  },

  update(game, e, dt) {
    const s = e.state, body = e.parts[0];
    if (s.smoulder > 0) {
      s.smoulder -= dt;
      e.rt.puff = (e.rt.puff ?? 0) - dt;
      if (e.rt.puff <= 0) {
        e.rt.puff = 0.3;
        const t = game.localToWorld(body, { x: 0.5, y: -0.4 });
        game.fx('smoke', t.x, t.y);
      }
    }
    e.rt.blocked = false;
    e.rt.blockers = [];
    if (!running(e)) return;
    const c = cone(game, e);
    const mouth = { x: c.x, y: c.y };
    hum(`vacuum:${e.id}`, 'dryer', { ...body.body.translation(), strength: 0.55, pitch: 0.55 });

    // What is in front of the mouth (in the cone, or within CLOSE of the mouth), how close, and how light.
    const near: { o: Entity; p: Part; f: number; d: number }[] = [];
    const close = new Set(game.inBox(mouth, { x: CLOSE, y: CLOSE }).map((n) => n.part));
    const around = game.inBox(...coneBox(c));
    // Coughed out: left alone until picked up or gone from in front of it.
    const spat: Set<Entity> = (e.rt.spat ??= new Set());
    for (const o of spat) if (o.removed || o.parts.includes(game.held!) || !around.some((n) => n.entity === o)) spat.delete(o);
    for (const { entity: o, part: p } of around) {
      if (o === e || o.removed || p.removed || p.tag === 'rope' || game.held === p || p.body.mass() >= LIGHT) continue;
      if (NEVER.has(o.def.kind) || spat.has(o) || !suckable(game, o)) continue;
      const fc = inCone(c, p.body.translation());
      if (fc === 0 && !close.has(p)) continue;
      const d = distTo(p, mouth), f = Math.max(fc, d < CLOSE ? 1 : 0);
      if (f > 0) near.push({ o, p, f, d });
    }
    // Swallow the small ones right at the mouth.
    for (const n of near) {
      if (n.o.removed || n.d > MOUTH_R || !swallowable(game, n.o, n.p)) continue;
      if (n.p.burn > 0 || n.o.state.lit === true) s.smoulder = SMOULDER;
      game.remove(n.o);
      s.swallowed++;
      sfx('whoosh', { ...mouth, strength: 0.5, pitch: 1.9 });
      sfx('pop', { ...mouth, strength: 0.6, pitch: 1.5 });
    }
    let left = near.filter((n) => !n.o.removed);
    // Stuck on the mouth too long and not meant to stay there: coughed out, up and away.
    const since: Map<Entity, number> = e.rt.stuck ?? new Map(), stuck = new Map<Entity, number>();
    for (const n of left) if (n.d < BLOCK_R && !STICK.has(n.o.def.kind)) stuck.set(n.o, since.get(n.o) ?? game.time);
    e.rt.stuck = stuck;
    for (const [o, t0] of stuck) {
      if (game.time - t0 < STUCK_T) continue;
      const d = { x: c.dx * 0.7, y: c.dy * 0.7 - 0.7 };
      for (const q of o.parts) if (!q.removed) q.body.applyImpulse({ x: d.x * SPIT_V * q.body.mass(), y: d.y * SPIT_V * q.body.mass() }, true);
      spat.add(o);
      stuck.delete(o);
      sfx('pop', { ...mouth, strength: 0.5, pitch: 0.8 });
    }
    left = left.filter((n) => !spat.has(n.o));
    const blockers = left.filter((n) => n.d < BLOCK_R);
    e.rt.blocked = blockers.length > 0;
    e.rt.blockers = [...new Set(blockers.map((n) => n.o))];
    if (!blockers.length) game.fluid.remove(SAND, body, SAND_IN);
    for (const n of blockers.length ? blockers : left) {
      const t = n.p.body.translation(), dx = mouth.x - t.x, dy = mouth.y - t.y, l = Math.hypot(dx, dy) || 1;
      const k = n.p.body.mass() * (blockers.length ? HOLD : SUCK * (0.3 + 0.7 * n.f)) * dt;
      n.p.body.applyImpulse({ x: (dx / l) * k, y: (dy / l) * k }, true);
    }
  },

  /** Not idle while it runs (hums, rattles) or its bag smoulders. */
  idle: (game, e) => !running(e) && e.state.smoulder <= 0,

  render(game, e) {
    // Rattle while running, harder while something blocks the mouth.
    const v = e.parts[0].view.children[0];
    v.position.y = running(e) ? (e.rt.blocked ? 0.018 : 0.008) * Math.sin(game.time * 70) : 0;
  },
});

const running = (e: Entity) => e.state.on;

function cone(game: Game, e: Entity): Wind {
  const p = e.parts[0];
  const o = game.localToWorld(p, MOUTH), d = rot(p.body.rotation(), { x: -1, y: 0 });
  return { x: o.x, y: o.y, dx: d.x, dy: d.y, ...CONE, strength: SUCK };
}

/** Center and half size of a box around the suction cone and the mouth (see inCone in systems.ts). */
function coneBox(c: Wind): [Vec, Vec] {
  const ex = c.x + c.dx * c.len, ey = c.y + c.dy * c.len, w0 = c.width / 2, w1 = w0 + c.len * 0.25;
  const xs = [c.x - CLOSE, c.x + CLOSE, ex - w1 * Math.abs(c.dy), ex + w1 * Math.abs(c.dy), c.x - w0 * Math.abs(c.dy), c.x + w0 * Math.abs(c.dy)];
  const ys = [c.y - CLOSE, c.y + CLOSE, ey - w1 * Math.abs(c.dx), ey + w1 * Math.abs(c.dx), c.y - w0 * Math.abs(c.dx), c.y + w0 * Math.abs(c.dx)];
  const x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
  return [{ x: (x0 + x1) / 2, y: (y0 + y1) / 2 }, { x: (x1 - x0) / 2, y: (y1 - y0) / 2 }];
}

/** Distance from point m to the closest solid collider of p. */
function distTo(p: Part, m: Vec) {
  let best = Infinity;
  for (let i = 0; i < p.body.numColliders(); i++) {
    const c = p.body.collider(i);
    if (c.isSensor()) continue;
    const pr = c.projectPoint(m, true);
    if (pr) best = Math.min(best, pr.isInside ? 0 : Math.hypot(pr.point.x - m.x, pr.point.y - m.y));
  }
  return best;
}

/** Loose and light as a whole: not tacked up, not a bit of something heavier. */
function suckable(game: Game, o: Entity) {
  if (game.pins.some((pin) => pin.entity === o)) return false;
  let m = 0;
  for (const q of o.parts) if (!q.removed && q.tag !== 'rope') m += q.body.mass();
  return m < LIGHT;
}

function swallowable(game: Game, o: Entity, p: Part) {
  if (o.parts.filter((q) => !q.removed).length !== 1 || o.def.appliance || o.def.kind === 'stroke') return false; // never a drawing
  if (p.body.mass() >= SWALLOW_M || game.pins.some((pin) => pin.entity === o)) return false;
  return THIN.has(o.def.kind) || radius(p) < SWALLOW_R;
}

/** How far the part's colliders reach from its center. */
function radius(p: Part) {
  let r = 0;
  for (let i = 0; i < p.body.numColliders(); i++) {
    const c = p.body.collider(i), s = c.shape as any, t = c.translation(), b = p.body.translation();
    const off = Math.hypot(t.x - b.x, t.y - b.y);
    let sr = 0;
    if (s.radius !== undefined && s.halfHeight === undefined) sr = s.radius;
    else if (s.halfExtents) sr = Math.hypot(s.halfExtents.x, s.halfExtents.y) + (s.borderRadius ?? 0);
    else if (s.vertices) for (let k = 0; k < s.vertices.length; k += 2) sr = Math.max(sr, Math.hypot(s.vertices[k], s.vertices[k + 1]));
    else if (s.halfHeight !== undefined) sr = s.halfHeight + s.radius;
    r = Math.max(r, off + sr);
  }
  return r;
}
