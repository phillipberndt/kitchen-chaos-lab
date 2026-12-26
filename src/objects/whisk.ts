// Whisk: a steel balloon whisk. Tacked by its handle it is a little windmill: wind on it (a fan, a
// leaf blower, a bellows puff) spins it round the tack, the downwind way like a pinwheel, its
// balloon sweeping a circle that knocks what it passes; the sweep drives a tacked gear or pulley
// wheel whose rim is at the balloon's reach (a pulley's rope winds up and lifts its basket). Stood
// on its handle it stays up and twirls in wind; lying it rocks and rolls a little on its balloon.
// Metal: the magnet pulls it. A tap on a tacked whisk flicks it round.
// Hidden guides: let go in mid-air it hangs still a moment for its tack (as a gear); a tack on the
// handle goes to its end; tacked near a tacked gear or pulley it slides over to mesh with it; let
// go lying, it settles tilted as it rests (balloon and handle end both down).
//
// The body's origin is the handle's end (the axle when tacked), so the drivetrain (gear.ts) takes
// it as a wheel of radius REACH.
import RAPIER from '@dimforge/rapier2d-deterministic-compat';
import { Container, Sprite } from 'pixi.js';
import { turnEntity } from '../assists';
import { Entity, Game, OBJ_GROUPS, Part, register, rot, wrap } from '../game';
import { hum } from '../sound';
import { inCone } from '../systems';
import { sprite } from '../view';
import { dropHeight } from '../build';
import { axle, drivetrain, holdInAir, pullIntoMesh, Wheel } from './gear';

/** Balloon centre and radius; the whisk's middle (local, origin at the handle's end, balloon up). */
const BALL = { x: 0, y: -1.0 }, BALL_R = 0.24, MID = -0.62;
/** Where meshed wheels meet its sweep: the balloon's middle. */
const REACH = 1.0;
/** Its moment of inertia about the tack, per mass and REACH squared. */
const INERTIA = 0.6;
/**
 * Spin (rad/s) per unit of wind and the most; torque per rad/s short of it, and the most: enough to
 * turn a meshed pulley that lifts a marble or keys, not a book.
 */
const PER_WIND = 0.5, MAX_SPIN = 7, DRIVE = 3, MAX_TORQUE = 12;
/** Axle friction when not driven (rad/s per s); a tap's flick (rad/s). */
const FRICTION = 0.8, FLICK = 6;
/** Tilt (rad) up to which, stood on its handle, it rights itself. */
const STURDY = 0.5;
/** Lying on the flat, the tilt at which balloon and handle end both rest on it. */
const LIE_TILT = Math.asin((BALL_R - 0.06) / -BALL.y);

register({
  kind: 'whisk',
  gives: ['spin', 'push', 'metal'],
  takes: ['wind', 'pin', 'metal', 'push'],
  material: { metal: true, heatRate: 0.6, sound: 'metal' },

  create(game, e, x, y) {
    const handle = RAPIER.ColliderDesc.cuboid(0.06, 0.33).setTranslation(0, -0.29).setDensity(DENSITY[0]).setFriction(0.6).setCollisionGroups(OBJ_GROUPS);
    const neck = RAPIER.ColliderDesc.convexHull(new Float32Array([-0.04, -0.6, 0.04, -0.6, 0.2, -0.88, -0.2, -0.88]))!
      .setDensity(DENSITY[1]).setFriction(0.5).setCollisionGroups(OBJ_GROUPS);
    const ball = RAPIER.ColliderDesc.ball(BALL_R).setTranslation(BALL.x, BALL.y).setDensity(DENSITY[2]).setFriction(0.5).setRestitution(0.2).setCollisionGroups(OBJ_GROUPS);
    const view = new Container();
    view.addChild(sprite('whisk', 0.56, 1.38, 0, MID));
    // The inner wires, squeezed in render() so it looks twirled about its handle.
    e.rt.wires = view.addChild(sprite('whisk_wires', 0.56, 0.75, 0, -0.935));
    // Lying, balloon to the left, centred on (x, y).
    const a = -Math.PI / 2, o = rot(a, { x: 0, y: MID });
    const p = game.addPart(e, x - o.x, y - o.y, a, [handle, neck, ball], view);
    p.body.setAngularDamping(0.4);
    e.rt.wheel = { part: p, r: REACH } as Wheel;
    e.rt.mass = p.body.mass();
    e.rt.twirl = 0;
    e.rt.wiresScale = (e.rt.wires as Sprite).scale.x;
  },

  released(game, e) {
    const p = e.parts[0];
    // Well above anything (higher than a gear has to be: one let go just above the floor is put down) it waits for its tack.
    if (game.pins.some((q) => q.part === p)) return;
    if (dropHeight(game, [e]) > 0.8) return true;
    // Lying (straightened by the usual guide): tip the balloon up round the handle's end, so that
    // settling puts both down and it doesn't rock over as the machine starts.
    const a = p.body.rotation();
    if (Math.abs(Math.sin(a)) > 0.98) turnEntity(game, e, p, -Math.sign(Math.sin(a)) * LIE_TILT);
  },

  update(game, e, dt) {
    const p = e.parts[0], b = p.body;
    if (p.removed) return;
    holdInAir(game, e, p);
    handleTack(game, e, p);
    // Just tacked near a tacked wheel: it slides over to mesh.
    const pin = axle(game, p);
    if (pin && pin !== e.rt.axlePin) pullIntoMesh(game, e, p);
    e.rt.axlePin = axle(game, p);
    drivetrain(game);
    const hub = b.translation(), ball = game.localToWorld(p, BALL);
    // Wind on it, from either end, the downwind way round (as a pinwheel).
    let wind = 0;
    for (const w of game.winds) if (w.from !== e) wind += w.strength * Math.max(inCone(w, hub), inCone(w, ball)) * Math.sign(w.dx || w.dy);
    const tacked = !!axle(game, p);
    balance(e, p, tacked);
    if (tacked) {
      const target = Math.max(-MAX_SPIN, Math.min(MAX_SPIN, wind * PER_WIND)), w = b.angvel();
      if (Math.abs(target) > 0.5) {
        const drive = Math.max(-MAX_TORQUE, Math.min(MAX_TORQUE, DRIVE * (target - w)));
        b.setAngvel(w + (drive * dt) / (e.rt.mass * REACH * REACH * INERTIA), true);
      } else if (w !== 0) b.setAngvel(w - Math.sign(w) * Math.min(Math.abs(w), FRICTION * dt), false);
      const spin = Math.abs(b.angvel());
      if (spin > 2.5) hum(`whisk:${e.id}`, 'whirr', { ...ball, strength: Math.min(0.4, spin / 25), pitch: 1.3 });
      return;
    }
    // Stood on its handle: wind or a nudge doesn't blow it over, something leaning on it does.
    const a = wrap(b.rotation());
    if (game.held !== p && Math.abs(a) < STURDY && !game.pins.some((q) => q.part === p) && standsOnHandle(game, e, p)) {
      b.applyTorqueImpulse((-a * 20 - b.angvel() * 3) * dt, Math.abs(a) > 0.02);
    }
    // In wind it twirls about its handle (drawn).
    e.rt.twirl += wind * 0.6 * dt;
    if (Math.abs(wind) > 2) hum(`whisk:${e.id}`, 'whirr', { ...ball, strength: Math.min(0.25, Math.abs(wind) / 60), pitch: 1.5 });
  },

  /** Not idle while it hangs in mid-air waiting for its tack (holdInAir). */
  idle: (game, e) => e.rt.holdUntil === undefined,

  // Tacked, a tap flicks it round, the balloon away from the finger.
  poke(game, e, part, at) {
    if (!axle(game, part)) return false;
    const hub = part.body.translation(), ball = game.localToWorld(part, BALL);
    const push = Math.sign(ball.x - at.x) || 1, r = { x: ball.x - hub.x, y: ball.y - hub.y };
    // Torque of a sideways push at the balloon, or of a push along it where the balloon is level with the hub.
    const s = Math.sign(-r.y * push) || Math.sign(r.x) || 1;
    part.body.setAngvel(s * FLICK, true);
    void e;
    return true;
  },

  render(game, e) {
    (e.rt.wires as Sprite).scale.x = e.rt.wiresScale * Math.cos(e.rt.twirl);
    void game;
  },
});

/** Collider densities: handle, neck, balloon. */
const DENSITY = [2, 0.8, 0.8];

/**
 * Tacked by its handle it turns about the tack as if balanced there (its mass moved to the tack):
 * driven wheels (gear.ts) are coupled by their spin alone, which a lopsided rotor's tack takes back.
 */
function balance(e: Entity, p: Part, on: boolean) {
  if (!!e.rt.balanced === on) return;
  const b = p.body, m = e.rt.mass as number;
  e.rt.balanced = on;
  for (let i = 0; i < b.numColliders(); i++) b.collider(i).setDensity(on ? 0 : DENSITY[i]);
  b.setAdditionalMassProperties(on ? m : 0, { x: 0, y: 0 }, on ? m * REACH * REACH * INERTIA : 0, true);
}

/** Its handle's end rests on the floor or on something just under it, and nothing else touches it. */
function standsOnHandle(game: Game, e: Entity, p: Part) {
  const end = p.body.translation(), under = game.rayHit(end, { x: 0, y: 1 }, 0.15, (o) => o === e)?.entity;
  if (!under && end.y < -0.12) return false;
  let pushed = false;
  game.touching(p, ({ entity }) => { if (entity !== under) pushed = true; });
  return !pushed;
}

/** Hidden guide: the lone tack anywhere on the handle goes to its end, the axle. */
function handleTack(game: Game, e: Entity, p: Part) {
  const mine = game.pins.filter((q) => q.part === p);
  if (mine.length !== 1) return;
  const l = mine[0].local;
  if (Math.hypot(l.x, l.y) < 0.02 || Math.abs(l.x) > 0.15 || l.y < -0.7 || l.y > 0.15) return;
  game.removePin(mine[0]);
  game.pinAt(e, p, { x: 0, y: 0 }, { ...p.body.translation() });
}
