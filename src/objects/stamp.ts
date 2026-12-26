// Rubber stamp: a wooden handle with a knob on a block, a red inked rubber foot under it. Pressed
// down (something landing on its knob such as a dropped book, a squash, a tap, or the stamp itself
// landing on its foot) it stamps with a thunk: a red ink mark goes onto what is under its foot
// (paper, a board, a book, an egg, the floor) and stays on it, and it hops up a little off its
// rubber. Something heavy put on its knob while building stamps it as the machine starts.
// Hidden guide: something let go above it comes down on its knob. Wood: it burns.
import RAPIER from '@dimforge/rapier2d-deterministic-compat';
import type { Container, Sprite } from 'pixi.js';
import { clearBelow } from '../assists';
import { Entity, Game, OBJ_GROUPS, Part, register, rot, mass } from '../game';
import { sfx } from '../sound';
import { decal, partView } from '../view';

const W = 0.44, H = 0.8;
/** Part-local: the knob's middle and radius, the bottom of the foot, its half width. */
const KNOB = { x: 0, y: -0.27 }, KNOB_R = 0.12, FOOT_Y = 0.38, FOOT_HX = 0.19;
/** Pressed by something landing on its handle faster than LAND units/s and at least LIGHT heavy, or landing itself faster than SELF. */
const LAND = 1.2, LIGHT = 0.05, SELF = 2.5;
/** Something over SIT mass units put on its knob while building stamps it as the machine starts. */
const SIT = 0.3;
/** At most one stamp every GAP s; what is under the foot gets the mark up to REACH below it; it hops off at HOP units/s. */
const GAP = 0.25, REACH = 0.12, HOP = 1.6;
/** Marks one stamp keeps (the oldest go). */
const MARKS = 24;

register({
  kind: 'stamp',
  gives: ['push'],
  takes: ['push', 'weight', 'squash'],
  upright: true,
  material: { flammable: { ignite: 260, burnTime: 5 }, heatRate: 0.4, sound: 'wood' },

  create(game, e, x, y) {
    const view = partView('stamp', W, H);
    e.rt.sprite = view.children[0];
    e.rt.marks = [];
    const c = (d: RAPIER.ColliderDesc) => d.setDensity(1.2).setFriction(0.8).setRestitution(0.5).setCollisionGroups(OBJ_GROUPS);
    const p = game.addPart(e, x, y, 0, [
      c(RAPIER.ColliderDesc.roundCuboid(FOOT_HX - 0.03, 0.14, 0.03).setTranslation(0, 0.21)),
      c(RAPIER.ColliderDesc.cuboid(0.05, 0.15).setTranslation(0, -0.08)),
      c(RAPIER.ColliderDesc.ball(KNOB_R).setTranslation(KNOB.x, KNOB.y)),
    ], view);
    p.body.setAngularDamping(0.5);
  },

  update(game, e) {
    if (!e.rt.started) {
      e.rt.started = true;
      let on = false;
      game.touching(e.parts[0], ({ part }) => { on ||= part.body.isDynamic() && part.body.mass() > SIT && game.worldToLocal(e.parts[0], part.body.translation()).y < KNOB.y; });
      if (on) press(game, e);
    }
    // Landing on its foot itself (dropped onto paper) it stamps too.
    const p = e.parts[0], b = p.body, v = b.linvel(), prev = e.rt.v ?? v;
    e.rt.v = { x: v.x, y: v.y };
    if (game.held !== p && prev.y > SELF && prev.y - v.y > SELF && Math.cos(b.rotation()) > 0.7) press(game, e);
  },

  hit(game, e, part, at, speed, by) {
    if (speed < LAND || mass(by) < LIGHT) return;
    // On the handle or the knob, from above.
    if (game.worldToLocal(part, at).y < 0) press(game, e);
  },

  squash(game, e) { press(game, e); },

  poke(game, e) { press(game, e); return true; },

  // A tap while building only thunks it, and changes nothing.
  buildPoke(game, e) {
    e.rt.pressedAt = performance.now();
    sfx('thud', { ...e.parts[0].body.translation(), strength: 0.4, pitch: 1.2 });
  },

  // Hidden guide: something let go above it (up to 4 above, a bit to the side) comes down on its knob.
  catchRelease(game, e, other) {
    const p = e.parts[0], main = other.parts.find((q) => !q.removed);
    if (!main || other.def.appliance || p.removed || Math.cos(p.body.rotation()) < 0.8) return false;
    const top = game.localToWorld(p, KNOB), m = main.body.translation();
    if (Math.abs(m.x - top.x) > 0.6 || m.y > top.y - 0.2 || m.y < top.y - 4 || !clearBelow(game, other, e, m, top.y)) return false;
    for (const q of other.parts) {
      if (q.removed) continue;
      const qt = q.body.translation();
      q.body.setTranslation({ x: qt.x + top.x - m.x, y: qt.y }, true);
      q.body.setLinvel({ x: 0, y: Math.max(0, q.body.linvel().y) }, true);
    }
    game.world.propagateModifiedBodyPositionsToColliders();
    return false;
  },

  render(game, e) {
    // Pressed: squashed down onto its foot for a moment (performance.now(), as build mode has no clock).
    const k = Math.max(0, 1 - (performance.now() - (e.rt.pressedAt ?? -1e9)) / 160), sp = e.rt.sprite as Sprite;
    const sy = 1 - 0.12 * k;
    sp.scale.set((W / sp.texture.width) * (1 + 0.06 * k), (H / sp.texture.height) * sy);
    sp.position.set(0, (H / 2) * (1 - sy));
    void game;
    return k > 0;
  },
});

/** Stamps: a thunk, a hop, and an ink mark on what is under the foot (or on the floor). */
function press(game: Game, e: Entity) {
  if (game.time - (e.rt.pressT ?? -1) < GAP) return;
  e.rt.pressT = game.time;
  e.rt.pressedAt = performance.now();
  const p = e.parts[0], b = p.body, a = b.rotation(), down = rot(a, { x: 0, y: 1 });
  const foot = game.localToWorld(p, { x: 0, y: FOOT_Y });
  sfx('thud', { ...foot, strength: 0.7, pitch: 1.15 });
  sfx('wood', { ...foot, strength: 0.4, pitch: 0.8 });
  // What is under the foot: the nearest of three rays down from its sole.
  let best: { part: Part; d: number } | null = null;
  for (const dx of [-0.13, 0, 0.13]) {
    const o = game.localToWorld(p, { x: dx, y: FOOT_Y - 0.04 });
    const h = game.rayHit(o, down, REACH + 0.04, (x) => x === e);
    if (h && (!best || h.toi < best.d)) best = { part: h.part, d: h.toi };
  }
  const at = { x: foot.x + down.x * ((best?.d ?? 0.04) - 0.04), y: foot.y + down.y * ((best?.d ?? 0.04) - 0.04) };
  if (best && best.part !== game.held) mark(e, best.part.view, game.worldToLocal(best.part, at), a - best.part.body.rotation());
  else if (!best && foot.y > -REACH) mark(e, game.decals, { x: foot.x, y: 0 }, 0);
  const up = rot(a, { x: 0, y: -1 }), v = b.linvel();
  b.setLinvel({ x: v.x + up.x * HOP, y: v.y + up.y * HOP }, true);
  game.resetMotion(p);
}

/** An ink mark on `host` (a part's view, or game.decals for the floor) at `local`, turned by `a`. */
function mark(e: Entity, host: Container, local: { x: number; y: number }, a: number) {
  const marks = e.rt.marks as Sprite[];
  marks.push(decal('stamp_ink', 0.36, 0.1, host, local, a));
  const old = marks.length > MARKS ? marks.shift()! : null;
  if (old && !old.destroyed) old.destroy();
}
