// Stapler: a red desk stapler lying on its base, its arm sprung open at the front (the jaw). Pressed
// (something landing on its arm, a weight put on it, a squash, a tap) it snaps shut with a loud
// clack and jumps, and staples what lies in or under its jaw like a tack: a string onto the board it
// lies on (a weight then hangs from there), paper or loose cardboard onto the wall. A balloon, an egg
// or a whoopee cushion in the jaw gets the staple too (pop, crack). Then it springs open again; a
// weight left on it keeps it shut. A tap while building turns it round. Steel: the magnet pulls it.
import RAPIER from '@dimforge/rapier2d-deterministic-compat';
import { Container } from 'pixi.js';
import { Entity, Game, OBJ_GROUPS, Part, Vec, register, rot, mass, weightOn } from '../game';
import { sfx } from '../sound';
import { isLoose } from '../strokes';
import { sprite, tex } from '../view';

/** Base half size; the arm's hinge (part-local, jaw to the left), half length and half thickness; how far it opens (rad). */
const BASE = { hx: 0.5, hy: 0.08 }, HINGE = { x: 0.4, y: -0.16 }, ARM = { hx: 0.45, hy: 0.075 }, OPEN = 0.26;
/** The jaw (part-local, jaw to the left): what lies within REACH of it, or of the spot under the base's front, gets stapled. */
const JAW = { x: -0.38, y: -0.06 }, UNDER = { x: -0.38, y: 0.12 }, REACH = 0.2;
/** Pressed by something landing on the arm faster than LAND units/s, at least LIGHT heavy, or more than SIT mass units resting on it. */
const LAND = 1.2, LIGHT = 0.1, SIT = 0.25;
/** Shut for SHUT s at least, then it springs open in REOPEN s; it jumps up at JUMP units/s. */
const SHUT = 0.4, REOPEN = 0.25, JUMP = 3.5;

register({
  kind: 'stapler',
  gives: ['pin', 'sharp', 'push', 'metal'],
  takes: ['push', 'weight', 'squash', 'string', 'metal'],
  material: { metal: true, heatRate: 0.4, sound: 'metal' },

  create(game, e, x, y) {
    const s = e.state;
    s.dir ??= 1;
    s.open ??= 1;
    s.shutT ??= 0;
    const view = new Container(), arm = new Container();
    arm.addChild(sprite('stapler_arm', 0.98, 0.22, -0.4, 0));
    arm.position.set(HINGE.x, HINGE.y);
    view.addChild(sprite('stapler_base', 1.02, 0.3, 0, -0.05), arm);
    e.rt.arm = arm;
    const col = (c: RAPIER.ColliderDesc) => c.setDensity(2.5).setFriction(0.7).setRestitution(0.1).setCollisionGroups(OBJ_GROUPS);
    game.addPart(e, x, y, 0, [
      col(RAPIER.ColliderDesc.roundCuboid(BASE.hx - 0.02, BASE.hy - 0.02, 0.02)),
      col(RAPIER.ColliderDesc.roundCuboid(ARM.hx - 0.02, ARM.hy - 0.02, 0.02)),
    ], view);
    shape(e);
  },

  update(game, e, dt) {
    const p = e.parts[0], s = e.state;
    s.shutT = Math.max(0, s.shutT - dt);
    const held = game.held === p, heavy = !held && weight(game, p) > SIT;
    if (s.open >= 0.8 && (e.rt.press || heavy)) snap(game, e);
    else if (s.shutT <= 0 && !heavy && s.open < 1) {
      s.open = Math.min(1, s.open + dt / REOPEN);
      if (s.open === 1) sfx('click', { ...p.body.translation(), pitch: 1.3 });
    }
    e.rt.press = false;
    shape(e);
  },

  hit(game, e, part, at, speed, by) {
    if (speed < LAND || mass(by) < LIGHT) return;
    const l = game.worldToLocal(part, at);
    // On the arm, from above.
    if (l.y < -BASE.hy - 0.03) e.rt.press = true;
  },

  squash(game, e) { e.rt.press = true; void game; },

  poke(game, e) {
    if (e.state.open < 0.8) return false;
    e.rt.press = true;
    return true;
  },

  buildPoke(game, e) {
    e.state.dir = -e.state.dir;
    shape(e);
    sfx('click', e.parts[0].body.translation());
  },

  render(game, e) {
    const p = e.parts[0];
    p.view.scale.x = Math.abs(p.view.scale.x) * e.state.dir;
    (e.rt.arm as Container).rotation = OPEN * e.state.open;
    void game;
  },
});

/** Arm collider where the arm is: turned open about the hinge, the jaw towards `dir`. */
function shape(e: Entity) {
  const s = e.state, a = OPEN * s.open * s.dir, d = s.dir;
  if (e.rt.shaped === a) return;
  e.rt.shaped = a;
  const c = rot(a, { x: -ARM.hx * d, y: 0 }), col = e.parts[0].body.collider(1);
  col.setTranslationWrtParent({ x: HINGE.x * d + c.x, y: HINGE.y + c.y });
  col.setRotationWrtParent(a);
}

const local = (e: Entity, v: Vec) => ({ x: v.x * e.state.dir, y: v.y });

/** Snaps shut: clack, a jump, and a staple through what is in the jaw. */
function snap(game: Game, e: Entity) {
  const p = e.parts[0], s = e.state, b = p.body;
  s.open = 0;
  s.shutT = SHUT;
  shape(e);
  const jaw = game.localToWorld(p, local(e, JAW));
  sfx('snap', { ...jaw, pitch: 1.6 });
  sfx('metal', { ...jaw, strength: 0.7, pitch: 1.8 });
  game.fx('dust', jaw.x, jaw.y);
  const v = b.linvel(), up = rot(b.rotation(), { x: 0, y: -1 });
  b.setLinvel({ x: v.x + up.x * JUMP, y: v.y + up.y * JUMP }, true);
  b.setAngvel(b.angvel() + (game.random() - 0.5) * 6, true);
  staple(game, e);
}

/**
 * The staple: through each string, sheet of paper and loose cardboard in or under the jaw, pinned
 * to the wall there like a tack; a staple sprite instead of a tack's. What minds sharp things gets
 * it too (a balloon pops, an egg cracks).
 */
function staple(game: Game, e: Entity) {
  const p = e.parts[0], jaw = game.localToWorld(p, local(e, JAW)), under = game.localToWorld(p, local(e, UNDER));
  const best = new Map<Entity, { part: Part; at: Vec; d: number }>(), squashed = new Set<Entity>();
  for (const { entity, part } of game.inBox(jaw, { x: 0.4, y: 0.4 })) {
    if (entity === e || part === game.held) continue;
    const rope = part.tag === 'rope', sheet = entity.def.kind === 'paper' || (entity.def.kind === 'stroke' && isLoose(entity));
    if (!rope && !sheet && !(entity.def.squash && entity.def.takes.includes('sharp'))) continue;
    for (const at of [jaw, under]) {
      const n = rope ? null : game.nearest(at, (_o, q) => q === part);
      if (!rope && !n) continue;
      const pr = n ? { point: n.inside ? at : n.point, d: n.dist } : { point: part.body.translation(), d: Math.hypot(part.body.translation().x - at.x, part.body.translation().y - at.y) };
      const d = pr.d;
      if (d > REACH) continue;
      if (!rope && !sheet) { squashed.add(entity); continue; }
      const o = best.get(entity);
      if (!o || d < o.d) best.set(entity, { part, at: { x: pr.point.x, y: pr.point.y }, d });
    }
  }
  for (const [o, { part, at }] of best) {
    const pin = game.pinAt(o, part, game.worldToLocal(part, at), at);
    pin.view.texture = tex('staple');
    pin.view.anchor.set(0.5);
    pin.view.width = 0.24;
    pin.view.height = 0.11;
    pin.view.rotation = p.body.rotation();
  }
  for (const o of squashed) if (!o.removed) o.def.squash!(game, o);
}

/** The weight resting on its arm, in mass units: the contact impulses of the last step. */
function weight(game: Game, p: Part) {
  return weightOn(game, [p.body.collider(1)], rot(p.body.rotation(), { x: 0, y: -1 }));
}
