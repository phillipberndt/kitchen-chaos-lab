// Toy train: a battery tin engine that comes switched on and chuffs along whatever it stands on,
// the floor or a drawn board, up gentle ramps too, pushing what is in front of it. At a wall, or
// anything it can't push, it turns round, and so it does at the end of a board instead of driving
// off: what it pushed falls off the end without it. A tap turns it round, a tap on the little switch
// at its back (or a click: remote, doorbell, clapper) switches it on or off. Small enough to carry
// a marble in the dip between its cab and its chimney, or something flat on top. Tin: the magnet
// pulls it.
import RAPIER from '@dimforge/rapier2d-deterministic-compat';
import { Entity, Game, GRAVITY, OBJ_GROUPS, Part, register, motorVelocity, Vec } from '../game';
import { partView, sprite } from '../view';
import { sfx } from '../sound';

const WHEEL_R = 0.11, WHEEL_XS = [-0.34, 0, 0.34], WHEEL_Y = 0.19;
/** Speed (units/s); how strong its motor is; its gears hold it switched off. */
const SPEED = 1.3, MOTOR = 300, ROLL = 60;
/** Slower than STALL of its speed for STALL_T s, it is blocked (a wall) and turns round. */
const STALL = 0.15, STALL_T = 0.5;
/** Nothing under the point AHEAD beyond its front wheel within DROP: the end of the board. */
const AHEAD = 0.14, DROP = 0.35;
/** A step up in front at most this high, it hops up onto. */
const LIP = 0.22;
/** From a wheel's middle to just past the buffer in front of it. */
const BUFFER = 0.3;
/** A tap this far back (and beyond the back, body-local) is on the switch. */
const SWITCH_X = -0.3, SWITCH = { x: -0.6, y: -0.12 };
const CHIMNEY = { x: 0.39, y: -0.34 };

/**
 * Body colliders, for the train facing dir: chassis, buffers (low, out past the wheels, so a marble
 * it pushes is not climbed onto, and slippery, so it rolls on), boiler, chimney, cab.
 */
const shape = (dir: number) => [
  [0.52, 0.06, 0, 0.08, 3], [0.05, 0.08, 0.56, 0.12, 1, 0], [0.05, 0.08, -0.56, 0.12, 1, 0], [0.28, 0.09, 0.2, -0.07, 0.8], [0.06, 0.08, 0.39, -0.24, 0.5], [0.22, 0.22, -0.3, -0.2, 0.6],
].map(([hx, hy, cx, cy, d, f = 0.6]) => RAPIER.ColliderDesc.roundCuboid(hx - 0.03, hy - 0.03, 0.03).setTranslation(cx * dir, cy).setDensity(d).setFriction(f).setFrictionCombineRule(RAPIER.CoefficientCombineRule.Min).setCollisionGroups(OBJ_GROUPS));

register({
  kind: 'toytrain',
  gives: ['push', 'drive', 'carry', 'metal'],
  takes: ['click', 'push', 'slope'],
  upright: true,
  appliance: true,
  material: { metal: true, heatRate: 0.5 },

  create(game, e, x, y) {
    e.state.on ??= true;
    e.state.dir ??= 1;
    const view = partView('toytrain', 1.24, 0.66, 0, -0.09);
    const on = sprite('toytrain_switch_on', 0.22, 0.18, SWITCH.x, SWITCH.y), off = sprite('toytrain_switch_off', 0.22, 0.18, SWITCH.x, SWITCH.y);
    on.rotation = off.rotation = -Math.PI / 2;
    view.addChild(on, off);
    e.rt.sw = { on, off };
    const body = game.addPart(e, x, y, 0, [], view);
    body.body.setAngularDamping(0.3);
    e.rt.cols = shape(e.state.dir).map((c) => game.world.createCollider(c, body.body));
    for (const wx of WHEEL_XS) {
      const w = game.addPart(e, x + wx, y + WHEEL_Y, 0,
        [RAPIER.ColliderDesc.ball(WHEEL_R).setDensity(1).setFriction(1.5).setCollisionGroups(OBJ_GROUPS)],
        partView('toytrain_wheel', WHEEL_R * 2, WHEEL_R * 2), 'wheel');
      w.view.zIndex = 1;
      (e.rt.axles ??= []).push(game.joint(RAPIER.JointData.revolute({ x: wx, y: WHEEL_Y }, { x: 0, y: 0 }), body.body, w.body));
    }
    e.view.sortableChildren = true;
    e.rt.stall = 0; e.rt.chuff = 0;
  },

  update(game, e, dt) {
    const [body, ...wheels] = e.parts;
    if (body.removed || wheels.some((w) => w.removed)) return;
    const s = e.state;
    const held = !!game.held && e.parts.includes(game.held);
    const driving = s.on && !held && onTrack(game, e, wheels);
    for (const j of e.rt.axles as RAPIER.RevoluteImpulseJoint[]) motorVelocity(j, driving ? s.dir * SPEED / WHEEL_R : 0, driving ? MOTOR : ROLL);
    if (!driving) { e.rt.stall = 0; return; }
    for (const w of wheels) w.body.wakeUp();
    e.rt.selfMoving = game.time; // a magnet lets go of it
    // How fast it goes the way it faces.
    const a = body.body.rotation(), v = body.body.linvel();
    const fwd = (v.x * Math.cos(a) + v.y * Math.sin(a)) * s.dir;
    e.rt.stall = fwd < SPEED * STALL ? e.rt.stall + dt : 0;
    // Hidden guide: a low lip in front (where a ramp drawn down to the floor ends), it hops up onto
    // from the level.
    if (fwd < SPEED * 0.3 && Math.abs(Math.sin(a)) < 0.15 && game.time - (e.rt.hopAt ?? -1) > 0.2) {
      const front = s.dir > 0 ? wheels[wheels.length - 1] : wheels[0];
      const rise = Math.max(stepAhead(game, e, front, BUFFER), ...wheels.map((w) => stepAhead(game, e, w, WHEEL_R + 0.04)));
      if (rise > 0.06 && rise < LIP) {
        e.rt.hopAt = game.time;
        const up = -Math.sqrt(2 * GRAVITY * (rise + 0.1));
        for (const q of e.parts) q.body.setLinvel({ x: q.body.linvel().x + s.dir * 0.6, y: Math.min(q.body.linvel().y, up) }, true);
      }
    }
    if (e.rt.stall > STALL_T || atEnd(game, e)) { turn(game, e); return; }
    // Chuff, chuff: a puff of steam out of the chimney every bit of the way.
    e.rt.chuff += Math.max(0, fwd) * dt;
    if (e.rt.chuff > 0.3) {
      e.rt.chuff = 0;
      const c = game.localToWorld(body, { x: CHIMNEY.x * s.dir, y: CHIMNEY.y });
      sfx('puff', { ...c, strength: 0.15, pitch: 1.4 });
      game.fx('steam', c.x, c.y, -s.dir * 0.3, -0.8);
    }
  },

  buildPoke(game, e, part, p) { this.poke!(game, e, part, p); },

  poke(game, e, _part, p) {
    const body = e.parts[0];
    // A click (remote, clapper) or a tap on the switch at its back switches it; any other tap turns it round.
    if (e.rt.byClick || onSwitch(game, e, p)) {
      e.state.on = !e.state.on;
      sfx(e.state.on ? 'switch' : 'clickOff', body.body.translation());
    } else turn(game, e);
    body.body.wakeUp();
    return true;
  },

  render(game, e) {
    const body = e.parts[0];
    if (body.removed) return;
    body.view.scale.x = e.state.dir < 0 ? -1 : 1;
    e.rt.sw.on.visible = e.state.on;
    e.rt.sw.off.visible = !e.state.on;
    void game;
  },
});

/** Turns it round: faces the other way, its cab and chimney swapping ends. */
function turn(game: Game, e: Entity) {
  const body = e.parts[0], s = e.state;
  s.dir = -s.dir;
  for (const c of e.rt.cols as RAPIER.Collider[]) game.world.removeCollider(c, true);
  e.rt.cols = shape(s.dir).map((c) => game.world.createCollider(c, body.body));
  e.rt.stall = 0;
  sfx('clack', { ...body.body.translation(), strength: 0.4, pitch: 1.5 });
}

function onSwitch(game: Game, e: Entity, p: Vec | undefined) {
  if (!p) return false;
  const q = game.worldToLocal(e.parts[0], p);
  return q.x * e.state.dir < SWITCH_X && q.x * e.state.dir > -0.95 && q.y > -0.7 && q.y < 0.45;
}

const notSelf = (game: Game, e: Entity) => (c: RAPIER.Collider) => game.info(c)?.entity !== e;

/** Whether a wheel is on something solid (not the train itself). */
function onTrack(game: Game, e: Entity, wheels: Part[]) {
  for (const w of wheels) {
    const t = w.body.translation();
    const ray = new RAPIER.Ray({ x: t.x, y: t.y + WHEEL_R + 0.01 }, { x: 0, y: 1 });
    if (game.world.castRay(ray, 0.06, true, RAPIER.QueryFilterFlags.EXCLUDE_SENSORS, undefined, undefined, undefined, notSelf(game, e))) return true;
  }
  return false;
}

/** Nothing to drive on just ahead of the front wheel: the end of the board (or a shelf). */
function atEnd(game: Game, e: Entity) {
  const front = WHEEL_XS[WHEEL_XS.length - 1] + AHEAD;
  const o = game.localToWorld(e.parts[0], { x: front * e.state.dir, y: WHEEL_Y });
  const ray = new RAPIER.Ray(o, { x: 0, y: 1 });
  return !game.world.castRay(ray, WHEEL_R + DROP, true, RAPIER.QueryFilterFlags.EXCLUDE_SENSORS, undefined, undefined, undefined, notSelf(game, e));
}

/** How far the ground `ahead` in front of wheel w is above its bottom (-Infinity: none). */
function stepAhead(game: Game, e: Entity, w: Part, ahead: number) {
  const t = w.body.translation(), bottom = t.y + WHEEL_R;
  const ray = new RAPIER.Ray({ x: t.x + e.state.dir * ahead, y: bottom - LIP - 0.05 }, { x: 0, y: 1 });
  const hit = game.world.castRay(ray, LIP + 0.1, true, RAPIER.QueryFilterFlags.EXCLUDE_SENSORS, undefined, undefined, undefined, notSelf(game, e));
  return hit ? LIP + 0.05 - hit.timeOfImpact : -Infinity;
}
