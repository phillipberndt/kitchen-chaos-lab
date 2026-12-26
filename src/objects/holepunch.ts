// Hole punch: a heavy steel desk punch, its blue arm hinged at the back and sprung open at the
// front, over the die. Pressed (something landing on its arm such as a marble or a dropped book, a
// weight put on it, a squash, a tap) it snaps shut with a loud clack and a jump, and punches a hole
// in a sheet of paper under its die: the sheet gets the hole and the paper dots fly out of the front.
// Then it springs open again; a weight left on it keeps it shut. Hidden guide: something let go above
// its arm comes down on it. A tap while building turns it round. Steel: the magnet pulls it.
import RAPIER from '@dimforge/rapier2d-deterministic-compat';
import { Container } from 'pixi.js';
import { clearBelow } from '../assists';
import { Entity, Game, OBJ_GROUPS, Part, Vec, register, rot, mass, weightOn } from '../game';
import { sfx } from '../sound';
import { decal, sprite } from '../view';

/** Base half size; the arm's hinge (part-local, die to the left), the arm's middle from the hinge and half size; how far it opens (rad). */
const BASE = { hx: 0.42, hy: 0.06 }, HINGE = { x: 0.33, y: -0.25 }, ARM = { x: -0.36, hx: 0.41, hy: 0.05 }, OPEN = 0.3;
/** Under the die (part-local): paper within REACH of it gets the hole. Where things let go above the arm come down. */
const DIE = { x: -0.29, y: 0.08 }, REACH = 0.12, GRIP = { x: -0.25, y: -0.36 };
/** Pressed by something landing on the arm faster than LAND units/s, at least LIGHT heavy, or more than SIT mass units resting on it. */
const LAND = 1.2, LIGHT = 0.1, SIT = 0.3, OFF = 0.25;
/** Shut for SHUT s at least, then it springs open in REOPEN s; it jumps up at JUMP units/s. */
const SHUT = 0.4, REOPEN = 0.3, JUMP = 2;

register({
  kind: 'holepunch',
  gives: ['push', 'sound'],
  takes: ['push', 'weight', 'squash', 'metal'],
  material: { metal: true, heatRate: 0.4, sound: 'metal' },

  create(game, e, x, y) {
    const s = e.state;
    s.dir ??= 1;
    s.open ??= 1;
    s.shutT ??= 0;
    const view = new Container(), arm = new Container();
    arm.addChild(sprite('holepunch_arm', 0.86, 0.16, ARM.x, -0.01));
    arm.position.set(HINGE.x, HINGE.y);
    view.addChild(sprite('holepunch_base', 0.88, 0.41, 0, -0.125), arm);
    e.rt.arm = arm;
    const col = (c: RAPIER.ColliderDesc) => c.setDensity(4).setFriction(0.7).setRestitution(0.05).setCollisionGroups(OBJ_GROUPS);
    game.addPart(e, x, y, 0, [
      col(RAPIER.ColliderDesc.roundCuboid(BASE.hx - 0.02, BASE.hy - 0.02, 0.02)),
      col(RAPIER.ColliderDesc.cuboid(ARM.hx, ARM.hy)),
      col(RAPIER.ColliderDesc.cuboid(0.12, 0.07).setTranslation(DIE.x, -0.13)),
      col(RAPIER.ColliderDesc.cuboid(0.06, 0.12).setTranslation(HINGE.x, -0.18)),
    ], view);
    shape(e);
  },

  update(game, e, dt) {
    const p = e.parts[0], s = e.state;
    s.shutT = Math.max(0, s.shutT - dt);
    // (A weight on it rocks: it counts as lifted off only after OFF s without it.)
    if (game.held !== p && weight(game, p) > SIT) e.rt.satT = game.time;
    const heavy = game.time - (e.rt.satT ?? -1) < OFF;
    if (s.open >= 0.8 && (e.rt.press || heavy)) snap(game, e);
    else if (s.shutT <= 0 && !heavy && s.open < 1) {
      s.open = Math.min(1, s.open + dt / REOPEN);
      if (s.open === 1) sfx('click', { ...p.body.translation(), pitch: 1.1 });
    }
    e.rt.press = false;
    shape(e);
  },

  /** Not idle while it waits to spring open, or opens (a weight on it keeps it shut: idle). */
  idle: (game, e) => e.state.open >= 1 || game.time - (e.rt.satT ?? -1) < OFF,

  hit(game, e, part, at, speed, by) {
    if (speed < LAND || mass(by) < LIGHT) return;
    // On the arm, from above.
    if (game.worldToLocal(part, at).y < HINGE.y + 0.02) e.rt.press = true;
  },

  squash(_game, e) { e.rt.press = true; },

  poke(_game, e) {
    if (e.state.open < 0.8) return false;
    e.rt.press = true;
    return true;
  },

  buildPoke(game, e) {
    e.state.dir = -e.state.dir;
    shape(e);
    sfx('click', e.parts[0].body.translation());
  },

  // Hidden guide: something let go above its arm (up to 4 above, a bit to the side) comes down on it.
  catchRelease(game, e, other) {
    const p = e.parts[0], main = other.parts.find((q) => !q.removed);
    if (!main || other.def.appliance || p.removed || Math.cos(p.body.rotation()) < 0.8) return false;
    const top = game.localToWorld(p, local(e, GRIP)), m = main.body.translation();
    if (Math.abs(m.x - top.x) > 0.5 || m.y > top.y - 0.2 || m.y < top.y - 4 || !clearBelow(game, other, e, m, top.y)) return false;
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
    const p = e.parts[0];
    p.view.scale.x = Math.abs(p.view.scale.x) * e.state.dir;
    (e.rt.arm as Container).rotation = OPEN * e.state.open;
    void game;
  },
});

/** Arm collider where the arm is: turned open about the hinge, the die towards `dir`. */
function shape(e: Entity) {
  const s = e.state, a = OPEN * s.open * s.dir, d = s.dir;
  if (e.rt.shaped === a) return;
  e.rt.shaped = a;
  const p = e.parts[0].body, c = rot(a, { x: ARM.x * d, y: 0 });
  p.collider(1).setTranslationWrtParent({ x: HINGE.x * d + c.x, y: HINGE.y + c.y });
  p.collider(1).setRotationWrtParent(a);
  p.collider(2).setTranslationWrtParent({ x: DIE.x * d, y: -0.13 });
  p.collider(3).setTranslationWrtParent({ x: HINGE.x * d, y: -0.18 });
}

const local = (e: Entity, v: Vec) => ({ x: v.x * e.state.dir, y: v.y });

/** Snaps shut: clack, a jump, and a hole through each flat sheet of paper under the die. */
function snap(game: Game, e: Entity) {
  const p = e.parts[0], s = e.state, b = p.body;
  s.open = 0;
  s.shutT = SHUT;
  shape(e);
  const die = game.localToWorld(p, local(e, DIE));
  sfx('snap', { ...die, pitch: 1.2 });
  sfx('metal', { ...die, strength: 0.8, pitch: 1.1 });
  const v = b.linvel(), up = rot(b.rotation(), { x: 0, y: -1 });
  b.setLinvel({ x: v.x + up.x * JUMP, y: v.y + up.y * JUMP }, true);
  b.setAngvel(b.angvel() + (game.random() - 0.5) * 3, true);
  const sheets = new Set<Entity>();
  for (const { entity } of game.inBox(die, { x: REACH, y: REACH })) {
    if (entity.def.kind !== 'paper' || entity.state.crumpled || entity.parts[0] === game.held) continue;
    const n = game.nearest(die, (o) => o === entity);
    if (n && n.dist <= REACH) sheets.add(entity);
  }
  for (const o of sheets) {
    const q = o.parts[0], at = game.worldToLocal(q, die);
    decal('punch_hole', 0.07, 0.07, q.view, { x: Math.max(-0.4, Math.min(0.4, at.x)), y: 0 }, 0);
    sfx('rip', { ...die, strength: 0.3, pitch: 2.4 });
  }
  if (sheets.size) game.fx('dots', die.x - e.state.dir * 0.15, die.y - 0.05, -e.state.dir * 1.6, -1.2);
}

/** The weight resting on its arm and hinge post, in mass units: the contact impulses of the last step. */
function weight(game: Game, p: Part) {
  return weightOn(game, [p.body.collider(1), p.body.collider(3)], rot(p.body.rotation(), { x: 0, y: -1 }));
}
