// Hammer: a heavy steel head on a wooden handle. Falling, it turns head first, and what its head
// comes down on hard gets it: fragile things smash (teacup, light bulb, piggy bank, an egg cracks),
// soft ones are squashed as by a slammed book (a balloon pops, bread goes flat, bellows puff), a desk
// bell rings, and a nail hit on the head is driven in (nail.ts). A tap swings it: standing on its
// handle, it whacks down the way it leans (upright: the way its face points); lying, it lifts its head and slams it down.
// Let go above a nail or something fragile (or an egg), it comes down head first right onto it; while
// building, it waits up there for the machine to run.
// Metal: the magnet pulls it.
import RAPIER from '@dimforge/rapier2d-deterministic-compat';
import { clearBelow } from '../assists';
import { Entity, Game, OBJ_GROUPS, Part, Vec, register, rot, wrap } from '../game';
import { sfx } from '../sound';
import { partView } from '../view';

/** Sprite size (100 × 200 viewBox); head on top (local -y), handle end at the bottom. */
const W = 0.5, H = 1;
const HEAD = { y: -0.405, hx: 0.23, hy: 0.075 };
const END: Vec = { x: 0, y: 0.48 };
/** The head losing more than SMASH_V/2 of a speed over SMASH_V in one step: a blow. */
const SMASH_V = 4;
/** In free fall it turns head first: spring towards that (per second², per radian) and damping. */
const TURN = 12, TURN_DAMP = 3;
/** A tap: standing, a spin of FALL_W (rad/s) about the handle end; lying, LIFT_W up for LIFT_T s, then STRIKE_W down. */
const FALL_W = 3, LIFT_W = 7, LIFT_T = 0.2, STRIKE_W = 14;
/** The let-go guide: targets this far to the side at most, and this far below its head. */
const AIM_X = 0.7, AIM_DROP = [0.3, 4];

register({
  kind: 'hammer',
  gives: ['push', 'weight', 'smash', 'metal'],
  takes: ['push', 'metal'],
  material: { metal: true, heatRate: 0.3, sound: 'metal' },

  create(game, e, x, y) {
    game.addPart(e, x, y, 0, [
      RAPIER.ColliderDesc.cuboid(HEAD.hx, HEAD.hy).setTranslation(0, HEAD.y).setDensity(9).setFriction(0.7).setRestitution(0.1).setCollisionGroups(OBJ_GROUPS),
      RAPIER.ColliderDesc.roundCuboid(0.04, 0.4, 0.015).setTranslation(0, 0.065).setDensity(1.5).setFriction(0.7).setRestitution(0.1).setCollisionGroups(OBJ_GROUPS),
    ], partView('hammer', W, H));
  },

  update(game, e, dt) {
    const p = e.parts[0], held = game.held === p;
    const hv = headVel(game, p), prev: Vec = e.rt.hv ?? hv;
    e.rt.hv = hv;
    if (e.rt.wasHeld && !held) aim(game, e);
    e.rt.wasHeld = held;
    if (held) { e.rt.strikeAt = undefined; return; }
    if (e.rt.strikeAt !== undefined && game.time >= e.rt.strikeAt) { spin(game, p, e.rt.dir * STRIKE_W); e.rt.strikeAt = undefined; }
    const was = Math.hypot(prev.x, prev.y), now = Math.hypot(hv.x, hv.y);
    if (was > SMASH_V && was - now > SMASH_V / 2 && game.time - (e.rt.cushioned ?? -1) >= 0.1) { blow(game, e); e.rt.blowAt = game.time; }
    else if (game.time - Math.max(e.rt.swungAt ?? -1, e.rt.blowAt ?? -1) > 0.6) headFirst(game, p, dt);
  },

  // Let go above a nail or something fragile while building, it waits there head down, to fall onto it when the machine runs.
  released(game, e) { return aim(game, e); },

  poke(game, e, part) {
    const end = game.localToWorld(part, END), head = game.localToWorld(part, { x: 0, y: HEAD.y });
    const dx = head.x - end.x, side = Math.abs(dx) > 0.05 ? Math.sign(dx) : Math.cos(part.body.rotation()) >= 0 ? 1 : -1;
    if (head.y - end.y < -0.3) spin(game, part, side * FALL_W);
    else { spin(game, part, -side * LIFT_W); e.rt.strikeAt = game.time + LIFT_T; e.rt.dir = side; }
    e.rt.swungAt = game.time;
    sfx('whoosh', { ...head, strength: 0.5, pitch: 1.3 });
    return true;
  },
});

/** Velocity of the head's middle. */
function headVel(game: Game, p: Part): Vec {
  const v = p.body.linvel(), w = p.body.angvel(), t = p.body.translation(), h = game.localToWorld(p, { x: 0, y: HEAD.y });
  return { x: v.x - w * (h.y - t.y), y: v.y + w * (h.x - t.x) };
}

/** Turns it at `w` rad/s about its handle end, which stays where it is. */
function spin(game: Game, p: Part, w: number) {
  const t = p.body.translation(), end = game.localToWorld(p, END), r = { x: end.x - t.x, y: end.y - t.y };
  p.body.setAngvel(w, true);
  p.body.setLinvel({ x: w * r.y, y: -w * r.x }, true);
  game.resetMotion(p);
}

/** The head came down hard: whatever soft or fragile it is on gets squashed (nails see the hit themselves). */
function blow(game: Game, e: Entity) {
  const p = e.parts[0], head = p.body.collider(0), hit = new Set<Entity>();
  game.world.contactPairsWith(head, (o) => {
    const i = game.info(o);
    if (!i || i.entity === e || !i.entity.def.squash) return;
    game.world.contactPair(head, o, (m) => { if (m.numContacts() > 0) hit.add(i.entity); });
  });
  for (const o of hit) if (!o.removed) o.def.squash!(game, o);
  // The blow takes its swing (it doesn't vault over its head); come down head first, a little twist
  // keeps it from standing on its head on what it hit (a nail's head).
  const a = p.body.rotation(), upsideDown = Math.cos(a) < -0.9;
  p.body.setAngvel(p.body.angvel() * 0.2 + (upsideDown ? (game.random() < 0.5 ? -1 : 1) * (1.5 + game.random() * 1.5) : 0), true);
}

/** Falling free (not bouncing off something it just hit), it turns so its head leads. */
function headFirst(game: Game, p: Part, dt: number) {
  const v = p.body.linvel();
  if (v.y < 3) return;
  let touching = false;
  game.touching(p, () => { touching = true; });
  if (touching) return;
  const want = Math.atan2(v.x, -v.y), a = p.body.rotation(), d = wrap(want - a), w = p.body.angvel();
  p.body.setAngvel(w + (d * TURN - w * TURN_DAMP) * dt, true);
}

/**
 * Hidden guide: let go above a nail's head or something fragile, it turns head down over it, so it
 * falls straight onto it.
 */
function aim(game: Game, e: Entity): boolean {
  const p = e.parts[0], head = game.localToWorld(p, { x: 0, y: HEAD.y });
  let best: Vec | null = null;
  for (const o of game.entities.values()) {
    if (o === e || o.removed || (o.def.kind !== 'nail' && !o.def.gives.some((g) => g === 'shatter' || g === 'splat')) || o.state.driven || o.state.broken) continue;
    const q = o.parts[0];
    if (q.removed) continue;
    const at = o.def.kind === 'nail' ? game.localToWorld(q, { x: 0, y: -0.25 }) : q.body.translation(), dy = at.y - head.y;
    if (Math.abs(at.x - head.x) > AIM_X || dy < AIM_DROP[0] || dy > AIM_DROP[1] || !clearBelow(game, e, o, head, at.y)) continue;
    if (!best || Math.abs(at.x - head.x) < Math.abs(best.x - head.x)) best = at;
  }
  if (!best) return false;
  // Head down (rotation π), the head where it was, over the target.
  const c = rot(Math.PI, { x: 0, y: HEAD.y });
  p.body.setRotation(Math.PI, true);
  p.body.setTranslation({ x: best.x - c.x, y: head.y - c.y }, true);
  p.body.setLinvel({ x: 0, y: Math.max(0, p.body.linvel().y) }, true);
  p.body.setAngvel(0, true);
  game.resetMotion(p);
  game.world.propagateModifiedBodyPositionsToColliders();
  return true;
}
