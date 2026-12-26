// Rubber duck: a light, bouncy, air-filled yellow duck that squeaks when squeezed: something
// landing on it or running into it (a dropped book, a marble), a weight set on it (and once more,
// softer, when it is lifted off), a squash, a tap, or the duck itself landing hard. Each squeak
// squeezes it flat for a moment. Bouncy: a marble dropped on its back bounces off far. Air-filled:
// wind pushes it along, and hot air (a candle, a toaster, a space heater) lifts it a little. Heat
// softens it: it sags and its squeak goes low and wheezy, then, melted, it is silent; fire burns it.
// Hidden guides: something let go above it comes down on its back; something light landing there
// (a marble) bounces off onto a desk bell or doorbell beside it.
import RAPIER from '@dimforge/rapier2d-deterministic-compat';
import type { Sprite } from 'pixi.js';
import { clearBelow } from '../assists';
import { Entity, Game, GRAVITY, OBJ_GROUPS, register, rot, Vec, weightOn } from '../game';
import { sfx } from '../sound';
import { partView } from '../view';

const W = 0.7, H = 0.62;
/** The middle of its back (part frame), where things let go above it come down. */
const BACK = { x: -0.08, y: -0.02 };
/** It squeaks when something hits it, or it hits something, losing more than HIT units/s; at most every GAP s. */
const HIT = 1.2, SELF_HIT = 3, GAP = 0.15;
/** More than SIT mass units resting on its back squeeze it. */
const SIT = 0.3, SAT_OFF = 0.25;
/** It falls at this share of gravity (rubber full of air), so hot air under it lifts it a little. */
const FLOAT = 0.65;
/** Above SOFT_T °C it softens; fully melted after MELT degree-seconds above it. */
const SOFT_T = 90, MELT = 300;
/** Something light (under LIGHT mass) bouncing or glancing off its back faster than BOUNCE goes up at ANGLE (rad from level) onto a bell AIM_RANGE units off, at a speed in AIM_V. */
const LIGHT = 0.5, BOUNCE = 2, ANGLE = 1.05, AIM_RANGE = [0.7, 4], AIM_V = [2, 9];

register({
  kind: 'duck',
  gives: ['bounce', 'sound'],
  takes: ['push', 'weight', 'heat', 'wind'],
  upright: true,
  material: { airFilled: true, flammable: { ignite: 290, burnTime: 3 }, heatRate: 0.4, sound: 'soft' },

  create(game, e, x, y) {
    e.state.melt ??= 0;
    const view = partView('duck', W, H);
    e.rt.sprite = view.children[0];
    const c = (d: RAPIER.ColliderDesc) => d.setDensity(0.35).setFriction(0.6).setRestitution(0.8).setCollisionGroups(OBJ_GROUPS);
    const p = game.addPart(e, x, y, 0, [
      c(RAPIER.ColliderDesc.convexHull(new Float32Array([-0.31, -0.08, -0.1, 0, 0.28, 0.06, 0.3, 0.19, 0.16, 0.28, -0.15, 0.28, -0.32, 0.1]))!),
      c(RAPIER.ColliderDesc.ball(0.14).setTranslation(0.08, -0.13)),
    ], view);
    p.body.setGravityScale(FLOAT, true);
    p.body.setAngularDamping(0.6);
  },

  update(game, e, dt) {
    const s = e.state, p = e.parts[0], b = p.body;
    if (p.T > SOFT_T) s.melt = Math.min(1, s.melt + dt * (p.T - SOFT_T) / MELT);
    // Landing hard itself (dropped onto the floor), it squeaks too.
    const v = b.linvel(), prev = e.rt.v ?? v, dv = Math.hypot(v.x - prev.x, v.y - prev.y);
    e.rt.v = { x: v.x, y: v.y };
    if (dv > SELF_HIT && game.held !== p) squeak(game, e, Math.min(1, dv / 8));
    // A weight set on it squeezes it once; lifted off, it fills up again with a softer squeak.
    // (Bouncy, a weight on it rocks: it counts as lifted off only after SAT_OFF s without it.)
    if (game.held !== p && weight(game, e) > SIT) e.rt.satT = game.time;
    const sat = game.held !== p && game.time - (e.rt.satT ?? -1) < SAT_OFF;
    if (sat !== !!e.rt.sat) squeak(game, e, sat ? 0.8 : 0.4, sat);
    e.rt.sat = sat;
    // Something light that landed on its back, once it is on its way off it again (up, or glancing off).
    const bo = e.rt.bouncer as { by: Entity; t: number } | undefined, bv = bo?.by.parts[0].body.linvel();
    if (bo && (game.time - bo.t > 0.25 || bo.by.removed)) e.rt.bouncer = undefined;
    else if (bo && bv && Math.hypot(bv.x, bv.y) > BOUNCE && bv.y < 3) { e.rt.bouncer = undefined; toBell(game, bo.by); }
  },

  /** Not idle while heat melts it. */
  idle: (game, e) => !(e.parts[0].T > SOFT_T && e.state.melt < 1),

  hit(game, e, part, at, speed, by) {
    if (speed <= HIT) return;
    squeak(game, e, Math.min(1, speed / 6));
    const q = by.parts[0];
    if (by.parts.length === 1 && !q.removed && q.body.mass() < LIGHT && game.held !== q && game.worldToLocal(part, at).y < 0.05) e.rt.bouncer = { by, t: game.time };
  },

  // Hidden guide: something let go above it (up to 4 above, a bit to the side) drops straight onto its back.
  catchRelease(game, e, other) {
    const p = e.parts[0], main = other.parts.find((q) => !q.removed);
    if (!main || other.def.appliance || p.removed || Math.cos(p.body.rotation()) < 0.8) return false;
    const back = game.localToWorld(p, BACK), m = main.body.translation();
    if (Math.abs(m.x - back.x) > 0.8 || m.y > back.y - 0.2 || m.y < back.y - 4 || !clearBelow(game, other, e, m, back.y)) return false;
    for (const q of other.parts) {
      if (q.removed) continue;
      const qt = q.body.translation();
      q.body.setTranslation({ x: qt.x + back.x - m.x, y: qt.y }, true);
      q.body.setLinvel({ x: 0, y: Math.max(0, q.body.linvel().y) }, true);
    }
    game.world.propagateModifiedBodyPositionsToColliders();
    return false;
  },

  squash(game, e) { squeak(game, e, 1); },

  poke(game, e) { squeak(game, e, 0.8); return true; },

  // A tap while building squeaks it too, and changes nothing.
  buildPoke(game, e) { squeak(game, e, 0.8); },

  render(game, e) {
    // Built with a weight on it, it starts squeezed (and doesn't squeak as the machine starts).
    if (game.building) {
      e.rt.sat = game.held !== e.parts[0] && weight(game, e) > SIT;
      if (e.rt.sat) e.rt.satT = game.time;
    }
    // Squeezed: flatter and wider for a moment (rt.squeezed: performance.now(), as build mode has no clock); melting: sagging for good.
    const k = Math.max(0, 1 - (performance.now() - (e.rt.squeezed ?? -1e9)) / 180), held = e.rt.sat ? 1 : k, m = e.state.melt;
    const sy = (1 - 0.25 * held) * (1 - 0.35 * m), sx = (1 + 0.12 * held) * (1 + 0.15 * m);
    const sp = e.rt.sprite as Sprite;
    sp.scale.set((W / sp.texture.width) * sx, (H / sp.texture.height) * sy);
    sp.position.set(0, (H / 2) * (1 - sy));
    void game;
    return k > 0;
  },
});

/**
 * Hidden guide: something light that lands on the duck's back (a marble, a tennis ball) bounces off
 * onto the nearest desk bell or doorbell beside it, on an arc that comes down on it.
 */
export function toBell(game: Game, by: Entity) {
  const q = by.parts[0];
  const m = q.body.translation();
  let best: Vec | null = null;
  for (const o of game.entities.values()) {
    if ((o.def.kind !== 'bell' && o.def.kind !== 'doorbell') || o.parts[0].removed) continue;
    const t = game.localToWorld(o.parts[0], { x: 0, y: -0.25 }), dx = Math.abs(t.x - m.x);
    if (dx < AIM_RANGE[0] || dx > AIM_RANGE[1] || t.y < m.y - 1) continue;
    if (!best || dx < Math.abs(best.x - m.x)) best = t;
  }
  if (!best) return;
  // Speed for the arc at ANGLE through `best`: dx·tanθ - g·dx²/(2v²cos²θ) = rise.
  const dx = Math.abs(best.x - m.x), rise = m.y - best.y, c = Math.cos(ANGLE), tan = Math.tan(ANGLE), g = GRAVITY * q.body.gravityScale();
  const den = 2 * c * c * (dx * tan - rise);
  if (den <= 0) return;
  const v = Math.sqrt((g * dx * dx) / den);
  if (v < AIM_V[0] || v > AIM_V[1]) return;
  q.body.setLinvel({ x: Math.sign(best.x - m.x) * c * v, y: -Math.sin(ANGLE) * v }, true);
  game.resetMotion(q);
}

/** Squeak: louder the harder; lower and wheezier as it melts; a melted duck makes no sound. */
function squeak(game: Game, e: Entity, strength: number, hold = false) {
  const m = e.state.melt;
  if (!hold) e.rt.squeezed = performance.now();
  if (m >= 1 || game.time - (e.rt.squeakT ?? -1) < GAP && !game.building) return;
  e.rt.squeakT = game.time;
  const t = e.parts[0].body.translation();
  // (Sound only, so Math.random.)
  sfx('squeak', { x: t.x, y: t.y, strength: strength * (1 - 0.6 * m), pitch: (1.25 + 0.1 * Math.random()) * (1 - 0.45 * m) });
}

/** The weight resting on its back, in mass units: the contact impulses of the last step (as whoopee.ts); while building, the masses of what touches its back. */
function weight(game: Game, e: Entity) {
  const p = e.parts[0], up = rot(p.body.rotation(), { x: 0, y: -1 }), colliders: RAPIER.Collider[] = [];
  for (let i = 0; i < p.body.numColliders(); i++) colliders.push(p.body.collider(i));
  if (!game.building) return weightOn(game, colliders, up);
  // While building nothing pushes (no steps): what touches its top weighs its mass.
  const counted = new Set<number>();
  let sum = 0;
  for (const c of colliders) game.world.contactPairsWith(c, (o) => {
    if (!game.info(o)) return;
    game.world.contactPair(c, o, (mf, flipped) => {
      const n = mf.normal(), k = flipped ? -1 : 1, b = o.parent();
      if ((n.x * up.x + n.y * up.y) * k < 0.5 || mf.numContacts() === 0 || !b?.isDynamic() || counted.has(b.handle)) return;
      counted.add(b.handle);
      sum += b.mass();
    });
  });
  return sum;
}
