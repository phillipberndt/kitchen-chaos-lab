// Hidden guide for objects of several jointed parts that can rock or buzz in place where they lie
// (a lamp on its back, a mousetrap upside down): see restWhenStill.
import { Entity, Game } from './game';

/** Lying within REST_D (units) and REST_A (rad) of where it was for REST_S seconds, it is at rest. */
const REST_D = 0.03, REST_A = 0.06, REST_S = 1;

/**
 * Call from update(): when e's first part has stayed put for REST_S seconds (rocking or buzzing on
 * the spot, never asleep) and nothing awake touches it, all its parts are put to sleep. Anything touching it, or a tap, wakes it.
 * Not while a finger holds it.
 */
export function restWhenStill(game: Game, e: Entity) {
  const p = e.parts[0];
  if (p.removed || p.body.isSleeping() || e.parts.some((q) => q === game.held)) { e.rt.rest = undefined; return; }
  const t = p.body.translation(), a = p.body.rotation(), r = e.rt.rest;
  if (!r || Math.hypot(t.x - r.x, t.y - r.y) > REST_D || Math.abs(a - r.a) > REST_A) { e.rt.rest = { x: t.x, y: t.y, a, since: game.time }; return; }
  if (game.time - r.since < REST_S) return;
  // Not while something awake touches it (a running vacuum): Rapier then keeps it moving under
  // gravity, asleep, without its contacts, and it sinks through the floor.
  let awake = false;
  for (const q of e.parts) if (!q.removed) game.touching(q, (o) => { if (o.entity !== e && o.part.body.isDynamic() && !o.part.body.isSleeping()) awake = true; });
  if (awake) return;
  for (const q of e.parts) if (!q.removed) q.body.sleep();
  e.rt.rest = undefined;
}
