// Broom: a long wooden handle with a straw head, a lever. Let go standing (either end down) it
// leans against the wall behind it at the angle it was let go; a nudge (something running into it,
// such as a toppling domino or a marble, a tap, a gust) knocks it over away from the nudge, and as
// it falls it sweeps along what it comes down on: a marble on the floor rolls off ahead of it, a
// domino or a bowling pin topples over ahead of it (into the rest of the row). Lying
// on the floor it rests on the bulge of its head and the knob of its handle, so it is a lever:
// something landing hard on the straw end (a dropped book, a marble from high up) flicks the handle
// up and throws what lies on it against the knob. The straw is soft: it pushes small things along
// without a bounce. Wood and straw: it burns.
// Hidden guides: the lean holds (a real one would slide); the fall and the flick are a bit
// stronger than a light stick would give; something let go above its lying head or above its
// handle end comes down on it there.
import RAPIER from '@dimforge/rapier2d-deterministic-compat';
import { clearBelow, pushOver } from '../assists';
import { AMBIENT, Entity, Game, OBJ_GROUPS, Part, Vec, mass, register } from '../game';
import { heatAt, inCone, towards } from '../systems';
import { sfx } from '../sound';
import { partView } from '../view';
import { noContacts } from './gear';

/** Part-local (axis along y, straw end at +y): knob, straw tip, the head's bulge, where the head starts. */
const KNOB = -0.92, TIP = 0.98, BULGE = { x: 0.235, y: 0.84 }, HEAD = 0.4;
/** Standing within this of upright (radians, either end down), it leans. */
const LEAN = 0.6;
/** A hit losing over NUDGE units/s, or wind over GUST at its top, knocks it over at FALL rad/s. */
const NUDGE = 0.8, GUST = 4, FALL = 2.5;
/** While falling, what it comes down on goes on ahead at SWEEP times its speed there, at most SWEEP_MAX units/s, if lighter than SWEEP_MASS. */
const SWEEP = 1.3, SWEEP_MAX = 6, SWEEP_MASS = 1.5;
/** Lying, a landing on the head with more momentum than FLICK_P flicks it, at most FLICK_W rad/s; what lies on the handle goes up at RIDE times its speed there, at most RIDE_MAX. */
const FLICK_P = 1, FLICK_W = 9, RIDE = 1.3, RIDE_MAX = 11;

register({
  kind: 'broom',
  gives: ['lever', 'push', 'sweep'],
  takes: ['push', 'weight', 'wind', 'fire'],
  material: { floats: true, flammable: { ignite: 280, burnTime: 8 }, heatRate: 0, sound: 'wood' },

  create(game, e, x, y) {
    e.state.lean ??= null;
    const c = (d: RAPIER.ColliderDesc, density: number) => d.setDensity(density).setFriction(0.7).setCollisionGroups(OBJ_GROUPS);
    const head = new Float32Array([-0.13, HEAD, 0.13, HEAD, BULGE.x, BULGE.y, 0.2, TIP, -0.2, TIP, -BULGE.x, BULGE.y]);
    game.addPart(e, x, y, 0, [
      c(RAPIER.ColliderDesc.cuboid(0.04, 0.67).setTranslation(0, -0.25), 0.8),
      c(RAPIER.ColliderDesc.ball(0.09).setTranslation(0, KNOB), 0.8),
      // Soft straw: no bounce.
      c(RAPIER.ColliderDesc.convexHull(head)!, 2.5).setRestitution(0).setRestitutionCombineRule(RAPIER.CoefficientCombineRule.Min),
    ], partView('broom', 0.5, 2));
  },

  update(game, e, dt) {
    const p = e.parts[0], b = p.body, held = game.held === p;
    // Its temperature is the hottest along its length (systems.ts measures only a part's center),
    // so a flame under the straw lights it. Hence heatRate 0.
    const h = Math.max(...[-0.6, 0, 0.7].map((y) => { const q = game.localToWorld(p, { x: 0, y }); return heatAt(game, q.x, q.y, p); }));
    p.T = towards(p.T, AMBIENT + Math.min(h, 900), Math.min(1, 0.5 * dt));
    const wasHeld = e.rt.wasHeld;
    e.rt.wasHeld = held;
    if (held) { e.state.lean = null; e.rt.fall = 0; e.rt.touch = undefined; return; }
    // (Not when it was a tap, which knocked it over as the finger let go.)
    if (wasHeld && !e.rt.fall) e.state.lean = standing(p) ? b.rotation() : null;
    if (e.state.lean !== null) {
      // Leaning against the wall: it keeps its angle; pushed far off it, it is no longer leaning.
      const d = b.rotation() - e.state.lean;
      if (Math.abs(d) > 0.25) e.state.lean = null;
      else if ((Math.abs(d) > 0.002 || Math.abs(b.angvel()) > 0.01) && !b.isSleeping()) b.setAngvel(b.angvel() + (-d * 30 - b.angvel()) * 0.5, false);
      // Something coming to lean on it, however gently (a domino toppling slowly against it), nudges it
      // too; what touched it already when the machine started or it was let go doesn't.
      const now = new Map<Part, Vec>();
      game.touching(p, ({ entity, part }) => { if (entity.def.kind !== 'stroke' && part !== game.held && part.body.isDynamic() && meets(p, part, 0.05)) now.set(part, part.body.translation()); });
      const was = e.rt.touch as Map<Part, Vec> | undefined;
      e.rt.touch = now;
      for (const [q, t] of now) if (was && !was.has(q)) { knock(game, e, Math.sign(b.translation().x - t.x) || 1); break; }
      const at = [ends(game, p).top, b.translation()];
      for (const w of game.winds) if (w.from !== e && at.some((q) => w.strength * inCone(w, q) > GUST)) { knock(game, e, Math.sign(w.dx) || 1); break; }
    }
    if (e.rt.fall) sweep(game, e);
    letOut(game, e);
  },


  released(game, e) { e.state.lean = standing(e.parts[0]) ? e.parts[0].body.rotation() : null; },

  poke(game, e, part, at) {
    if (e.state.lean !== null || standing(part)) knock(game, e, Math.sign(part.body.translation().x - at.x) || 1);
    else flick(game, e, 6);
    return true;
  },

  hit(game, e, part, at, speed, by) {
    if (by.parts.includes(game.held!) || by.def.kind === 'stroke') return;
    const c = by.parts.find((q) => !q.removed)?.body.translation() ?? at;
    if (e.state.lean !== null || standing(part)) {
      if (speed > NUDGE) knock(game, e, Math.sign(part.body.translation().x - c.x) || 1);
      return;
    }
    // Lying: landing on the straw end, from above.
    const l = game.worldToLocal(part, at), p = speed * mass(by);
    if (l.y > HEAD && c.y < at.y && p > FLICK_P) flick(game, e, Math.min(FLICK_W, 2 + p * 1.5));
  },

  catchRelease(game, e, other) {
    const p = e.parts[0];
    if (standing(p) || Math.abs(Math.cos(p.body.rotation())) > 0.5 || other.def.appliance) return false;
    const main = other.parts.find((q) => !q.removed);
    if (!main) return false;
    const m = main.body.translation();
    // Over the head: onto its middle; over the handle end: against the knob.
    for (const ly of [(HEAD + TIP) / 2, KNOB + 0.3]) {
      const at = game.localToWorld(p, { x: 0, y: ly });
      if (Math.abs(m.x - at.x) > 0.45 || m.y > at.y - 0.1 || m.y < at.y - 4 || !clearBelow(game, other, e, m, at.y)) continue;
      for (const q of other.parts) {
        if (q.removed) continue;
        const t = q.body.translation();
        q.body.setTranslation({ x: t.x + at.x - m.x, y: t.y }, true);
        q.body.setLinvel({ x: 0, y: Math.max(0, q.body.linvel().y) }, true);
      }
      game.world.propagateModifiedBodyPositionsToColliders();
      return false;
    }
    return false;
  },
});

/** Within LEAN of upright, either end down. */
function standing(p: Part) { return Math.abs(Math.sin(p.body.rotation())) < Math.sin(LEAN); }

/** Its upper and lower ends (world). */
function ends(game: Game, p: Part): { top: Vec; foot: Vec } {
  const a = game.localToWorld(p, { x: 0, y: KNOB }), b = game.localToWorld(p, { x: 0, y: TIP });
  return a.y < b.y ? { top: a, foot: b } : { top: b, foot: a };
}

/** Turns it about `pivot` (world) at `w` rad/s. */
function spin(p: Part, pivot: Vec, w: number) {
  const c = p.body.translation();
  p.body.setAngvel(w, true);
  p.body.setLinvel({ x: -w * (c.y - pivot.y), y: w * (c.x - pivot.x) }, true);
}

/** Knocked over: it stops leaning and falls about its foot, its top going `dir` (±1 in x). */
function knock(game: Game, e: Entity, dir: number) {
  const p = e.parts[0];
  if (game.time - (e.rt.knockedAt ?? -1) < 0.5) return;
  e.rt.knockedAt = game.time;
  e.state.lean = null;
  e.rt.fall = dir;
  e.rt.w = 0;
  // The top moves along (-w r.y, w r.x) with r from the foot up: dir in x for w = dir (r.y < 0).
  spin(p, ends(game, p).foot, dir * FALL);
  sfx('whoosh', { ...p.body.translation(), strength: 0.4, pitch: 0.8 });
}

/**
 * Falling: what it comes down on (light, loose, in front of it: not what knocked it and lies on it)
 * goes on ahead, the way it falls; it ends lying still.
 */
function sweep(game: Game, e: Entity) {
  // How fast it turned lately: hitting something slows it at once, and that is when it sweeps.
  const p = e.parts[0], dir = e.rt.fall as number, w = (e.rt.w = Math.max(Math.abs(p.body.angvel()), (e.rt.w ?? 0) * 0.8));
  if (!standing(p) && w < 0.3) { e.rt.fall = 0; return; }
  const through: Map<Part, RAPIER.ImpulseJoint> = (e.rt.through ??= new Map());
  const c = p.body.translation(), ax = { x: -Math.sin(p.body.rotation()), y: Math.cos(p.body.rotation()) }, seen = new Set<Part>();
  game.touching(p, ({ entity, part }) => {
    if (seen.has(part) || entity.def.kind === 'stroke' || part.tag === 'rope' || !part.body.isDynamic() || part === game.held || mass(entity) > SWEEP_MASS || !meets(p, part, 0.05)) return;
    seen.add(part);
    const t = part.body.translation(), v = part.body.linvel(), along = (t.x - c.x) * ax.x + (t.y - c.y) * ax.y;
    const n = { x: t.x - c.x - ax.x * along, y: t.y - c.y - ax.y * along }, va = p.body.velocityAtPoint(t);
    const s = Math.min(SWEEP_MAX, SWEEP * w * (Math.abs(along) + 0.5));
    // A domino or a bowling pin it comes down on tips over ahead of it about its foot instead (into
    // the rest of its row), however it bounced off it, and the broom comes down through it, not onto
    // the row, holding it up.
    if (!pushOver(game, entity, part, dir * s)) {
      if (va.x * n.x + va.y * n.y <= 0 || game.time - (entity.rt.toppleT ?? -Infinity) < 1 || v.x * dir >= s) return;
      part.body.setLinvel({ x: dir * s, y: Math.min(v.y, 0) }, true);
    }
    // It squirts out from under the handle coming down on it rather than being pinned there: it
    // passes through the broom until it is clear of it.
    if (!through.has(part)) through.set(part, noContacts(game, p.body, part.body));
    sfx('swish', { ...t, strength: 0.4 });
  });
}

/** Solid colliders of p and q are within `gap` of each other (game.touching also reports sensors, such as a bucket's mouth). */
function meets(p: Part, q: Part, gap: number) {
  for (let i = 0; !q.removed && i < q.body.numColliders(); i++) for (let k = 0; k < p.body.numColliders(); k++) {
    const a = p.body.collider(k), b = q.body.collider(i);
    if (a.isSensor() || b.isSensor()) continue;
    const hit = a.contactCollider(b, gap);
    if (hit && hit.distance < gap) return true;
  }
  return false;
}

/** What it swept that is clear of it meets it again. */
function letOut(game: Game, e: Entity) {
  const through = e.rt.through as Map<Part, RAPIER.ImpulseJoint> | undefined, p = e.parts[0];
  if (!through) return;
  for (const [q, j] of through) {
    if (meets(p, q, 0.02)) continue;
    if (game.world.getImpulseJoint(j.handle)) game.world.removeImpulseJoint(j, true);
    through.delete(q);
  }
}

/**
 * Lying, the straw end was pushed down: it turns about the bulge of its head, the handle end going
 * up at `w` rad/s, and throws up what lies on the handle.
 */
function flick(game: Game, e: Entity, w: number) {
  const p = e.parts[0];
  if (game.time - (e.rt.flickAt ?? -1) < 0.5) return;
  e.rt.flickAt = game.time;
  // The bulge on the floor side.
  const lo = [1, -1].map((s) => game.localToWorld(p, { x: s * BULGE.x, y: BULGE.y })).sort((a, b) => b.y - a.y)[0];
  const knob = game.localToWorld(p, { x: 0, y: KNOB }), r = { x: knob.x - lo.x, y: knob.y - lo.y };
  // The knob moves along (-w r.y, w r.x): up for w of the sign of -r.x.
  const sw = -Math.sign(r.x) * w;
  const riders: Entity[] = [];
  game.touching(p, ({ entity, part }) => {
    if (riders.includes(entity) || entity.def.kind === 'stroke' || part.tag === 'rope' || !part.body.isDynamic() || part === game.held || !meets(p, part, 0.05)) return;
    if (game.worldToLocal(p, part.body.translation()).y < HEAD - 0.2 && part.body.translation().y < p.body.translation().y) riders.push(entity);
  });
  spin(p, lo, sw);
  sfx('thwack', { ...knob, strength: Math.min(1, w / 8), pitch: 1.2 });
  for (const o of riders) {
    const t = o.parts.find((q) => !q.removed)!.body.translation();
    const u = Math.min(RIDE_MAX, RIDE * w * Math.hypot(t.x - lo.x, t.y - lo.y));
    for (const q of o.parts) if (!q.removed) { q.body.setLinvel({ x: -Math.sign(r.x) * u * 0.25, y: -u }, true); game.resetMotion(q); }
  }
}
