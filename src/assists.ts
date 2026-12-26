// Hidden guides: when the player lets go of something almost where it obviously belongs, put it
// there. Nothing announces them; things just work a bit better than the physics alone would.
//   - an object an object def wants to catch (bread over a toaster slot) drops in straight
//   - an object released within SNAP_ANGLE of upright (or lying on a side) is straightened
import { Emitter, Entity, Game, Part, Vec, rot } from './game';

const SNAP_ANGLE = 0.2, FLOOR_Y = 0;

/** Runs the let-go guides on `e` (held by `part`); true when an object caught it (catchRelease). */
export function assistRelease(game: Game, e: Entity, part: Part): boolean {
  if (e.removed || part.removed) return false;
  // The guides below, and the ones objects run on their first step after a release (wasHeld), move
  // it or change its velocity: no impact sound for that, and nothing an object tells from its
  // velocity the step before (rt.v): an egg let go over a trampoline that drops it straight cracked
  // in mid-air, from its swing.
  for (const q of e.parts) game.resetMotion(q);
  e.rt.v = undefined;
  if (part.tag === 'rope' || e.def.kind === 'stroke') return false;
  for (const o of game.entities.values()) if (o !== e && o.def.catchRelease?.(game, o, e)) return true;
  const a = part.body.rotation(), q = Math.round(a / (Math.PI / 2)) * (Math.PI / 2);
  if (Math.abs(a - q) < SNAP_ANGLE) turnEntity(game, e, part, q - a);
  return false;
}

/** Rotates every part of `e` rigidly by `da` around `pivot`'s center, so joints between them stay intact. */
export function turnEntity(game: Game, e: Entity, pivot: Part, da: number) {
  const c = pivot.body.translation();
  for (const q of e.parts) {
    if (q.removed) continue;
    const t = q.body.translation();
    const r = rot(da, { x: t.x - c.x, y: t.y - c.y });
    q.body.setTranslation({ x: c.x + r.x, y: c.y + r.y }, true);
    q.body.setRotation(q.body.rotation() + da, true);
    q.body.setAngvel(0, true);
    game.resetMotion(q);
  }
  game.world.propagateModifiedBodyPositionsToColliders();
}

/**
 * Whether straight down from `from` (where `other` was let go) to height `toY` nothing but `target`
 * (an entity, or the one with that part) is in the way: a guide that brings things let go above an
 * object down onto it leaves one let go on a shelf above it on the shelf. Strings and ropes don't count (the
 * one a bucket hangs from). E.g. clearBelow(game, marble, duck, { x: 0.6, y: -2.3 }, -0.3) is
 * false with a shelf at y -2 under the marble.
 */
export function clearBelow(game: Game, other: Entity, target: Entity | Part, from: Vec, toY: number) {
  if (toY <= from.y) return true;
  const h = game.rayHit(from, { x: 0, y: 1 }, toY - from.y, (o) => o === other || o.def.kind === 'string' || o.def.kind === 'rope');
  return !h || h.entity === target || h.entity.parts.includes(target as Part);
}

/**
 * Hidden guide: let go roughly above heat, `e` lines up with it. The nearest heat source of at
 * least `minT` °C within `dx` of its main part sideways, between `below[0]` and `below[1]` lower
 * than it, with nothing in between (clearBelow): the main part moves over it and keeps only its
 * downward speed. Returns that source, or undefined. E.g. alignOverHeat(game, egg, 80, 0.9, [0.4, 4])
 * lands an egg let go above a toaster on the toaster.
 */
export function alignOverHeat(game: Game, e: Entity, minT: number, dx: number, below: [number, number]): Emitter | undefined {
  const p = e.parts[0], t = p.body.translation();
  const hot = game.emitters.filter((em) => em.T >= minT && em.part !== p && Math.abs(em.x - t.x) < dx && em.y > t.y + below[0] && em.y < t.y + below[1] && clearBelow(game, e, em.part ?? e, t, em.y))
    .sort((a, b) => Math.abs(a.x - t.x) - Math.abs(b.x - t.x))[0];
  if (!hot) return undefined;
  p.body.setTranslation({ x: hot.x, y: t.y }, true);
  p.body.setLinvel({ x: 0, y: Math.max(0, p.body.linvel().y) }, true);
  return hot;
}

/** Moves `e` up if any of its solid parts (ropes aside) reaches below the floor. */
export function liftAboveFloor(game: Game, e: Entity) {
  let low = -Infinity;
  for (const p of e.parts) for (let i = 0; !p.removed && p.tag !== 'rope' && i < p.body.numColliders(); i++) {
    const c = p.body.collider(i), t = c.translation(), a = c.rotation(), s = c.shape as any;
    const ext = s.halfExtents ? Math.abs(s.halfExtents.x * Math.sin(a)) + Math.abs(s.halfExtents.y * Math.cos(a)) + (s.borderRadius ?? 0)
      : (s.radius ?? 0) + (s.halfHeight ? Math.abs(s.halfHeight * Math.cos(a)) : 0);
    low = Math.max(low, t.y + ext);
  }
  const dy = low - FLOOR_Y;
  if (dy <= 0) return;
  for (const p of e.parts) if (!p.removed) { const t = p.body.translation(); p.body.setTranslation({ x: t.x, y: t.y - dy - 0.02 }, true); game.resetMotion(p); }
  game.world.propagateModifiedBodyPositionsToColliders();
}

/**
 * Places `e` upright (relative to `host`, then turned by `turn`) with its main part's center at
 * `at` (world), at rest.
 * For catchRelease() implementations.
 */
export function placeUpright(game: Game, e: Entity, host: Part, at: Vec, turn = 0) {
  const main = e.parts[0];
  turnEntity(game, e, main, host.body.rotation() + turn - main.body.rotation());
  const t = main.body.translation(), dx = at.x - t.x, dy = at.y - t.y;
  for (const q of e.parts) {
    if (q.removed) continue;
    const p = q.body.translation();
    q.body.setTranslation({ x: p.x + dx, y: p.y + dy }, true);
    q.body.setLinvel(host.body.linvel(), true);
    game.resetMotion(q);
  }
  game.world.propagateModifiedBodyPositionsToColliders();
}

/** Tall light things that a low hit would trip backwards; they topple away when run into faster than TOPPLE_V. */
const TOPPLES = new Set(['domino', 'bowlingpin']), TOPPLE_V = 0.8, TOPPLE_AGAIN = 0.5;

/**
 * Something low and heavy (a rolling pin, a cradle's ball) runs into `part` of `o` going `vx`
 * (units/s, its speed just before): a domino or a bowling pin is toppled away from it, as it would
 * be hit at its middle; hit below it, it would slide or trip backwards. At most every
 * TOPPLE_AGAIN s per thing. Returns whether it toppled: the caller then gives up most of its push,
 * e.g. topple(game, domino, domino.parts[0], 2.4) spins the domino at 4.4 rad/s, true.
 */
export function topple(game: Game, o: Entity, part: Part, vx: number) {
  if (!TOPPLES.has(o.def.kind) || Math.abs(vx) <= TOPPLE_V || game.time - (o.rt.toppleT ?? -Infinity) < TOPPLE_AGAIN) return false;
  o.rt.toppleT = game.time;
  part.body.setAngvel(Math.sign(vx) * Math.min(5, 2 + Math.abs(vx)), true);
  return true;
}

/** How fast (units/s) pushOver pushes a thing over at its top. */
const PUSH_OVER = 1.5;

/**
 * Like topple, but pushed over at its top (a broom coming down on it, a toy car driving into it),
 * so it tips about its foot where it stands instead of being shoved along by it.
 */
export function pushOver(game: Game, o: Entity, part: Part, vx: number) {
  if (!topple(game, o, part, vx)) return false;
  part.body.setAngvel(0, true);
  part.body.applyImpulseAtPoint({ x: Math.sign(vx) * part.body.mass() * PUSH_OVER, y: 0 }, game.localToWorld(part, { x: 0, y: -0.35 }), true);
  return true;
}
