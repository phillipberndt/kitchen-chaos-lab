// Seesaw: a wooden plank on a wedge, a real lever. Drop something heavy (a sandbag, a book) on the
// raised end and what sits on the lowered end flies; the harder the hit, the higher. A weight left
// on one end holds it down, so a lighter thing on the other end waits until the weight goes (a
// leaking sandbag gets lighter and lighter, then the seesaw tips). Wood: it burns.
// Hidden guides: things carried past it pass through it; the launch is a bit stronger than the bare lever would give (cartoon catapult),
// and something let go above the plank drops straight down onto it, a bit beside it onto the end
// (a teddy bear carried by its head: all of it, where the finger let go).
import RAPIER from '@dimforge/rapier2d-deterministic-compat';
import { clearBelow } from '../assists';
import { rigidGroup } from '../build';
import { AMBIENT, Entity, Game, OBJ_GROUPS, Part, register, rot, mass, wrap } from '../game';
import { heatAt, towards } from '../systems';
import { sfx } from '../sound';
import { partView } from '../view';

/** Plank half length and half thickness; the wedge's size; the plank's tilt resting on one end. */
const HALF = 0.9, THICK = 0.07, WEDGE_W = 0.6, WEDGE_H = 0.4;
const PIVOT = { x: 0, y: -WEDGE_H / 2 };
const TILT = Math.asin(WEDGE_H / HALF) - 0.01;
/** Hidden launch boost: at most this much faster than the plank's end things leave, and a cap (units/s). */
const BOOST = 1.7, MAX_LAUNCH = 12, MIN_FLIP = 3;
/** Where the guide puts what is let go over an end (or a bit beside it). */
const END = HALF - 0.35;

register({
  kind: 'seesaw',
  gives: ['launch', 'lever'],
  takes: ['weight', 'push', 'roll', 'fire'],
  upright: true,
  material: { flammable: { ignite: 320, burnTime: 10 }, heatRate: 0, sound: 'wood' },

  create(game, e, x, y) {
    e.state.side ??= -1;
    const wedge = new Float32Array([-WEDGE_W / 2, WEDGE_H / 2, WEDGE_W / 2, WEDGE_H / 2, 0.06, -WEDGE_H / 2 + 0.02, -0.06, -WEDGE_H / 2 + 0.02]);
    const fulcrum = game.addPart(e, x, y, 0,
      [RAPIER.ColliderDesc.convexHull(wedge)!.setDensity(6).setFriction(1).setCollisionGroups(OBJ_GROUPS)],
      partView('seesaw_fulcrum', WEDGE_W, WEDGE_H));
    const half = (s: number) => RAPIER.ColliderDesc.cuboid(HALF / 2, THICK).setTranslation(s * HALF / 2, 0).setDensity(1.5).setFriction(1.2)
      .setRestitution(0).setRestitutionCombineRule(RAPIER.CoefficientCombineRule.Min).setCollisionGroups(OBJ_GROUPS);
    // Little stops on both ends, so a marble on the lowered end doesn't roll off.
    const stop = (s: number) => RAPIER.ColliderDesc.roundCuboid(0.02, 0.085, 0.02).setTranslation(s * (HALF - 0.05), -THICK - 0.105).setDensity(1.5).setFriction(1).setCollisionGroups(OBJ_GROUPS);
    const a = e.state.side * TILT;
    const pv = game.localToWorld(fulcrum, PIVOT), off = rot(a, { x: 0, y: THICK });
    const plank = game.addPart(e, pv.x - off.x, pv.y - off.y, a, [half(-1), half(1), stop(-1), stop(1)], partView('seesaw_plank', HALF * 2, 0.35, 0, -0.105), 'plank');
    e.rt.hinge = game.joint(RAPIER.JointData.revolute(PIVOT, { x: 0, y: THICK }), fulcrum.body, plank.body);
    (e.rt.hinge as RAPIER.RevoluteImpulseJoint).setLimits(-TILT - 0.06, TILT + 0.06);
    e.view.zIndex = 2;
  },

  update(game, e, dt) {
    const [fulcrum, plank] = e.parts;
    if (fulcrum.removed || plank.removed) return;
    // The plank's temperature is the hottest of its middle and ends (systems.ts measures only a
    // part's center, which the wedge covers), so a flame under an end chars it. Hence heatRate 0.
    const h = Math.max(...[-1, 0, 1].map((s) => { const p = game.localToWorld(plank, { x: s * (HALF - 0.3), y: 0 }); return heatAt(game, p.x, p.y, plank); }));
    plank.T = towards(plank.T, AMBIENT + Math.min(h, 900), Math.min(1, 0.4 * dt));
    // Hidden guide: something carried into it (from the side, from below, or swept up past an
    // end) doesn't knock it over or tip it early; it passes through (as a stuck carry does, see
    // Game.ghost) while it stays close, and once let go it is lifted out on top (catchRelease).
    // Something light set down on it from above (a marble on an end) stays solid.
    const held = game.held && (game.held.body.userData as { entity: Entity }).entity;
    e.rt.heldPart = game.held;
    if (held && held !== e) {
      const l = game.worldToLocal(plank, game.held!.body.translation());
      const near = Math.abs(l.x) < HALF + 0.6 && Math.abs(l.y) < 0.8;
      let hit = near && !!held.rt.ghostGroups && held.rt.ghostBy === e.id;
      if (!hit) {
        const v = game.held!.body.linvel(), n = rot(plank.body.rotation(), { x: 0, y: -1 });
        const light = mass(held) < 1;
        const settingDown = light && l.y < -THICK && Math.abs(l.x) < HALF && v.x * n.x + v.y * n.y < 0.5;
        if (!settingDown) for (const q of e.parts) game.touching(q, ({ entity }) => { if (entity === held) hit = true; });
      }
      if (hit) { game.ghost(held); held.rt.ghostBy = e.id; }
    }
    const w = plank.body.angvel() - fulcrum.body.angvel(), before = e.rt.w ?? 0;
    e.rt.w = w;
    // A hit: the plank's end suddenly swings fast. Things on the rising end get thrown.
    const kick = Math.abs(w) * HALF;
    if (kick > MIN_FLIP && Math.abs(w) > Math.abs(before) + 1.5 && !e.rt.launched) launch(game, e, Math.sign(w), kick);
    if (Math.abs(w) < 0.5) e.rt.launched = false;
    const a = angleOf(plank, fulcrum);
    if (Math.abs(a) > TILT * 0.6) e.state.side = Math.sign(a);
  },


  catchRelease(game, e, other) {
    const [fulcrum, plank] = e.parts;
    if (fulcrum.removed || plank.removed || other.def.appliance) return false;
    if (Math.abs(wrap(fulcrum.body.rotation())) > 0.5) return false;
    if (other.rt.ghostGroups) liftOut(game, plank, other);
    // Carried by another part than its main one (a teddy bear by its head, its body swinging behind),
    // where the finger let go says where it was meant to go, and its weight is what goes there.
    const main = other.parts[0], byLimb = !game.building && e.rt.heldPart !== main && other.parts.includes(e.rt.heldPart);
    const at = byLimb ? game.cursor.translation() : main.body.translation(), p = game.worldToLocal(fulcrum, at);
    if (Math.abs(p.x) > HALF + 0.5 || p.y > PIVOT.y - 0.1 || p.y < PIVOT.y - 4) return false;
    if (!clearBelow(game, other, e, at, game.localToWorld(fulcrum, { x: p.x, y: PIVOT.y }).y)) return false;
    // Let go above it, it drops straight: the finger's swing would throw it off the plank. With what
    // is joined to it (the clips on a magnet).
    const v = fulcrum.body.linvel(), parts = rigidGroup(game, other).filter((o) => o !== e).flatMap((o) => o.parts);
    for (const q of parts) if (!q.removed) q.body.setLinvel({ x: v.x, y: Math.max(0, q.body.linvel().y) }, true);
    if (Math.abs(p.x) < END && !byLimb) return false;
    // Over or a bit beside the end: inside the end stop, so it lands on the plank, not on the stop.
    const t = byLimb ? weightAt(other) : main.body.translation(), to = game.localToWorld(fulcrum, { x: Math.max(-END, Math.min(END, p.x)), y: game.worldToLocal(fulcrum, t).y });
    for (const q of parts) {
      if (q.removed) continue;
      const qt = q.body.translation();
      q.body.setTranslation({ x: qt.x + to.x - t.x, y: qt.y + to.y - t.y }, true);
    }
    game.world.propagateModifiedBodyPositionsToColliders();
    return false; // the usual straightening still runs
  },

  burnOut(game, e, part) {
    // The plank burns away; the wedge is solid enough to stay (charred).
    if (part === e.parts[1]) { game.removePart(e, part); return; }
    game.remove(e);
  },
});

/** Moves `other` (a carry that passed into the plank) out along the plank's up, so it rests on top. */
function liftOut(game: Game, plank: Part, other: Entity) {
  let depth = 0;
  const up = rot(plank.body.rotation(), { x: 0, y: -1 });
  for (let i = 0; i < 2; i++) {
    const pc = plank.body.collider(i);
    for (const q of other.parts) for (let j = 0; !q.removed && j < q.body.numColliders(); j++) {
      const c = q.body.collider(j);
      if (c.isSensor()) continue;
      const hit = pc.contactCollider(c, 0);
      if (hit && hit.distance < 0) depth = Math.max(depth, -hit.distance);
    }
  }
  // Only from the top side: something under the plank stays there.
  const l = game.worldToLocal(plank, other.parts[0].body.translation());
  if (depth <= 0 || l.y > 0) return;
  for (const q of other.parts) {
    if (q.removed) continue;
    const t = q.body.translation();
    q.body.setTranslation({ x: t.x + up.x * (depth + 0.02), y: t.y + up.y * (depth + 0.02) }, true);
  }
  game.world.propagateModifiedBodyPositionsToColliders();
}

function angleOf(plank: Part, fulcrum: Part) {
  const d = plank.body.rotation() - fulcrum.body.rotation();
  return wrap(d);
}

/**
 * The plank turns with angular velocity sign `dir` (positive: clockwise, so its left end rises).
 * Everything lying on the rising half gets thrown along the plank's normal.
 */
function launch(game: Game, e: Entity, dir: number, endSpeed: number) {
  const plank = e.parts[1];
  e.rt.launched = true;
  sfx('thwack', { ...plank.body.translation(), strength: Math.min(1, endSpeed / 8) });
  const n = rot(plank.body.rotation(), { x: 0, y: -1 });
  const on = new Map<Entity, Part>();
  game.touching(plank, ({ entity, part }) => { if (entity !== e && !on.has(entity)) on.set(entity, part); });
  // Rising end: the left end (x < 0) rises when the plank turns clockwise.
  const rising = (q: Part) => -Math.sign(game.worldToLocal(plank, q.body.translation()).x) === dir;
  let heavy = 0;
  for (const [o, q] of on) if (!rising(q)) heavy += mass(o);
  for (const [o, q] of on) {
    if (!rising(q) || o.parts.some((r) => r === game.held)) continue;
    const l = game.worldToLocal(plank, q.body.translation());
    // Something heavier than what hit the other end isn't thrown: that is the plank bouncing back
    // under a sandbag that just slammed it down, which should stay where it landed.
    if (Math.abs(l.x) < 0.25 || mass(o) > heavy) continue;
    // The heavier the hitter is than the load, the faster the load goes: a marble dropped on a
    // marble barely tosses it, a book throws it, a sandbag sends it flying.
    const boost = Math.min(BOOST, 0.3 + 0.6 * heavy / Math.max(mass(o), 0.01));
    const k = Math.min(MAX_LAUNCH, endSpeed * boost) * Math.min(1, Math.abs(l.x) / HALF + 0.2);
    for (const r of o.parts) {
      if (r.removed) continue;
      const v = r.body.linvel(), along = v.x * n.x + v.y * n.y;
      r.body.setLinvel({ x: v.x + n.x * (k - along), y: v.y + n.y * (k - along) }, true);
    }
  }
}

/** The middle of all of e's weight. */
function weightAt(e: Entity) {
  let m = 0, x = 0, y = 0;
  for (const q of e.parts) {
    if (q.removed) continue;
    const t = q.body.translation(), k = q.body.mass();
    m += k; x += t.x * k; y += t.y * k;
  }
  return { x: x / m, y: y / m };
}
