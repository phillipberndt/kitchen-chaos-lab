// Drill: a cordless power drill standing on its battery, bit pointing left. Comes switched on, a
// tap (or a click) toggles it. Its bit spins whatever touches it, with a loud whine: a tacked gear
// turns (and drives the gears it meshes with), a spinning top is spun up, a hanging yo-yo climbs
// its string, a ball or a wheel spins and rolls off away from the drill, a balloon pops on it, a
// whoopee cushion lets its air out and an egg cracks. Aim it by turning it or
// propping it up; let go a little short of something it points at, it moves up to it, and let go on
// its side or upside down it stands back up. Let go with its bit in a drawing, it is drilled in there and holds still on the
// wall, and the drawing (a board turns loose cardboard) turns on the bit: a motor axle, a crank
// arm that bats over dominoes. Grabbing it pulls the bit out. Steel: the magnet pulls it.
import RAPIER from '@dimforge/rapier2d-deterministic-compat';
import { Sprite } from 'pixi.js';
import { Entity, Game, OBJ_GROUPS, Part, Vec, motorVelocity, register, rot } from '../game';
import { turnEntity } from '../assists';
import { isLoose, releaseStroke, setLoose } from '../strokes';
import { hum, sfx } from '../sound';
import { partView, sprite } from '../view';

const W = 1.2, H = 0.9;
/** The bit's tip and middle (part frame); it points along -x. */
const TIP: Vec = { x: -0.78, y: -0.28 }, BIT: Vec = { x: -0.6, y: -0.28 };
/** A drawing this close to the tip when it is let go: drilled into. Something else up to REACH ahead of it: it moves up to it. */
const DRILL_R = 0.12, REACH = 0.9;
/** Let go tilted further than this from upright (cosine: 45°), nose down, on its side or upside down, it stands back up. */
const STAND = 0.7;
/** Rim speed (units/s) it spins what touches its bit up to, and how fast it gets there (per second, for a light thing). */
const RIM = 4, GRIP = 8;
/** A drawing on its bit turns at ARM_W rad/s, with a motor this strong (force-based: torque per rad/s short), and a little friction when off. */
const ARM_W = 5, DRIVE = 4, IDLE = 0.05;
/** A top is spun up by this many seconds of spin per second; a yo-yo is tugged up at most every TUG s. */
const TOP_SPIN = 6, TUG = 1.5;

/** The drawing drilled into: entity id, the joint's anchor on the drill (a) and on the drawing (b); board: it was a board. */
interface Arm { s: number; a: Vec; b: Vec; board?: boolean }

register({
  kind: 'drill',
  gives: ['spin', 'drive'],
  takes: ['switch', 'metal'],
  appliance: true,
  material: { metal: true, heatRate: 0.3, sound: 'metal' },

  create(game, e, x, y) {
    const box = (hx: number, hy: number, cx: number, cy: number, d: number) =>
      RAPIER.ColliderDesc.roundCuboid(hx - 0.03, hy - 0.03, 0.03).setTranslation(cx, cy).setDensity(d).setFriction(0.8).setCollisionGroups(OBJ_GROUPS);
    const view = partView('drill', W, H);
    const bit = sprite('drill_bit', 0.38, 0.08, BIT.x - 0.01, BIT.y);
    view.addChildAt(bit, 0);
    e.rt.bit = bit;
    const p = game.addPart(e, x, y, 0, [
      box(0.41, 0.16, 0.15, -0.27, 1), box(0.08, 0.08, -0.33, -0.28, 2), box(0.11, 0.2, 0.3, 0.07, 1), box(0.27, 0.09, 0.33, 0.35, 4),
    ], view);
    // The bit only senses: what it touches spins instead of jamming against it.
    e.rt.sensor = game.world.createCollider(RAPIER.ColliderDesc.cuboid(0.2, 0.07).setTranslation(BIT.x, BIT.y).setSensor(true), p.body);
    e.state.on ??= true;
    e.state.arm ??= null;
  },

  restoreLinks(game, e) { if (e.state.arm) mount(game, e, e.state.arm); },

  // The drawing it is in is sawn apart: it stays in the piece there.
  strokeCut(game, e, old, pieceOf) {
    const arm = e.state.arm as Arm | null;
    if (!arm || arm.s !== old.id) return;
    const q = pieceOf(arm.b);
    if (!q) { pullOut(game, e); return; }
    const j = e.rt.joint as RAPIER.ImpulseJoint | undefined;
    if (j && game.world.getImpulseJoint(j.handle)) game.world.removeImpulseJoint(j, true);
    mount(game, e, { ...arm, s: q.id });
  },

  buildPoke(game, e, part, p) {
    this.poke!(game, e, part, p);
    // (A tap grabbed it, which pulled the bit out: back in.)
    drillIn(game, e);
  },

  poke(_game, e) {
    e.state.on = !e.state.on;
    sfx('click', e.parts[0].body.translation());
    return true;
  },

  grabbed(game, e) { pullOut(game, e); },

  released(game, e) {
    if (drillIn(game, e)) return true;
    standUp(game, e);
    reach(game, e);
    return false;
  },

  update(game, e, dt) {
    const p = e.parts[0], held = game.held === p;
    if (p.removed) return;
    if (e.rt.wasHeld && !held && !drillIn(game, e)) { standUp(game, e); e.rt.reachBy = game.time + 1.5; }
    e.rt.wasHeld = held;
    // Let go in the air, it moves up to what it points at once it has come down.
    const v = p.body.linvel();
    if (game.time < (e.rt.reachBy ?? -1) && !held && Math.hypot(v.x, v.y) < 0.2) { e.rt.reachBy = undefined; standUp(game, e); reach(game, e); }
    const arm = e.state.arm as Arm | null, s = arm && game.entities.get(arm.s);
    if (arm && (!s || s.parts[0].removed)) pullOut(game, e);
    const on = e.state.on, dir = spinDir(p);
    if (e.state.arm) {
      motorVelocity(e.rt.joint as RAPIER.RevoluteImpulseJoint, on ? dir * ARM_W : 0, on ? DRIVE : IDLE);
      if (on) s!.parts[0].body.wakeUp();
    }
    if (!on) return;
    let load = false;
    for (const o of game.inSensor(e.rt.sensor)) {
      if (o.entity === e || o.entity.def.kind === 'stroke' || o.part.tag === 'rope' || !o.part.body.isDynamic() || o.part === game.held) continue;
      load = true;
      spin(game, e, o.entity, o.part, dir, dt);
    }
    hum(`drill:${e.id}`, 'dryer', { ...p.body.translation(), strength: load || e.state.arm ? 1 : 0.8, pitch: 1.6 });
  },

  /** Not idle while on (it whines and shakes). */
  idle: (game, e) => !e.state.on,

  render(game, e) {
    const v = e.parts[0].view.children[1], bit = e.rt.bit as Sprite;
    // The housing shakes and the bit's flutes run while it is on.
    v.position.y = e.state.on ? 0.008 * Math.sin(game.time * 130) : 0;
    if (e.state.on) bit.scale.y = Math.abs(bit.scale.y) * (Math.floor(performance.now() / 30) % 2 ? 1 : -1);
    return e.state.on;
  },
});

/** It spins things the way that rolls them off away from it (bit pointing left: anticlockwise). */
function spinDir(p: Part) {
  const ax = rot(p.body.rotation(), { x: -1, y: 0 });
  return ax.x < -0.2 ? -1 : 1;
}

function spin(game: Game, e: Entity, o: Entity, q: Part, dir: number, dt: number) {
  const b = q.body;
  // The spinning bit is as good as a point: a balloon pops on it, a whoopee cushion lets its air out, an egg cracks.
  if (o.def.squash && o.def.takes.includes('sharp')) { o.def.squash(game, o); return; }
  if (o.def.kind === 'top' && Math.cos(b.rotation()) > 0.8) { o.state.spin = Math.min(12, o.state.spin + TOP_SPIN * dt); return; }
  if (o.def.kind === 'yoyo' && o.rt.hanging && o.state.vs === 0) {
    if (game.time - (o.rt.drilledAt ?? -9) > TUG) { o.rt.drilledAt = game.time; o.def.poke!(game, o, q, b.translation()); }
    return;
  }
  const tip = game.localToWorld(e.parts[0], TIP), c = b.worldCom(), r = Math.min(1, Math.max(0.15, Math.hypot(tip.x - c.x, tip.y - c.y)));
  const w = b.angvel(), want = (dir * RIM) / r;
  b.setAngvel(w + (want - w) * Math.min(1, (GRIP * dt) / Math.max(1, b.mass())), true);
}

/** Let go with the bit's tip in (or at) a drawing: it goes in there. Returns whether it did. */
function drillIn(game: Game, e: Entity): boolean {
  if (e.state.arm) return true;
  const p = e.parts[0], tip = game.localToWorld(p, TIP);
  const n = game.nearest(tip, (o) => o.def.kind === 'stroke');
  if (!n || n.dist > DRILL_R) return false;
  const s = n.entity, at = n.inside ? tip : n.point, board = !isLoose(s);
  if (board) setLoose(game, s, true);
  releaseStroke(s);
  mount(game, e, { s: s.id, a: game.worldToLocal(p, at), b: game.worldToLocal(s.parts[0], at), board });
  sfx('rip', { ...at, strength: 0.5, pitch: 1.6 });
  game.fx('dust', at.x, at.y);
  return true;
}

/** Hidden guide: let go (or come to rest after) tilted over, on its side or upside down (not drilled in), it stands back up on its battery. */
function standUp(game: Game, e: Entity) {
  const p = e.parts[0], a = p.body.rotation();
  if (Math.cos(a) > STAND) return;
  turnEntity(game, e, p, Math.round(a / (2 * Math.PI)) * 2 * Math.PI - a);
}

/**
 * Hidden guide: let go with its bit pointing at something (a gear, a ball) a little short of it,
 * it moves up to it so the bit touches.
 */
function reach(game: Game, e: Entity) {
  const p = e.parts[0], d = rot(p.body.rotation(), { x: -1, y: 0 }), tip = game.localToWorld(p, TIP);
  // (Not through a drawing in the way: the shelf it would go into.)
  const h = game.rayHit(tip, d, REACH, (o) => o === e);
  if (!h || h.toi < 0.02 || h.entity.def.kind === 'stroke') return;
  const t = p.body.translation(), k = h.toi - 0.02;
  p.body.setTranslation({ x: t.x + d.x * k, y: t.y + d.y * k }, true);
  game.resetMotion(p);
  game.world.propagateModifiedBodyPositionsToColliders();
}

function mount(game: Game, e: Entity, arm: Arm) {
  const s = game.entities.get(arm.s), p = e.parts[0];
  if (!s || s.parts[0].removed) { e.state.arm = null; return; }
  e.state.arm = arm;
  p.body.setBodyType(RAPIER.RigidBodyType.Fixed, true);
  const j = game.joint(RAPIER.JointData.revolute(arm.a, arm.b), p.body, s.parts[0].body) as RAPIER.RevoluteImpulseJoint;
  j.configureMotorModel(RAPIER.MotorModel.ForceBased);
  e.rt.joint = j;
}

/** The bit comes out; while building, a board it was in is a board again. */
function pullOut(game: Game, e: Entity) {
  const arm = e.state.arm as Arm | null;
  if (!arm) return;
  const j = e.rt.joint as RAPIER.ImpulseJoint | undefined;
  if (j && game.world.getImpulseJoint(j.handle)) game.world.removeImpulseJoint(j, true);
  e.rt.joint = undefined;
  e.state.arm = null;
  e.parts[0].body.setBodyType(RAPIER.RigidBodyType.Dynamic, true);
  const s = game.entities.get(arm.s);
  if (game.building && arm.board && s) setLoose(game, s, false);
}
