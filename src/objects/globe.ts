// Desk globe: a tin globe on an axle in a brass half-meridian, on a wooden foot. Flicked (a tap,
// something running into it, wind on one side of it) it spins on its axle, keeps spinning and slowly
// winds down; spinning, it knocks what touches its sphere off along it like a wheel, so a marble
// coming down on its top flies off the way the top goes (onto a desk bell). A tap while building sets
// it to start spinning when the machine runs (the side tapped goes down; again: still). Taken by
// the sphere, it is lifted off its stand (taken by the stand, the whole globe comes along); it also
// comes off when the stand tips over. Off, it rolls as a big light ball; let go at the stand's
// meridian, or dropped onto the stand, it goes back on its axle.
import RAPIER from '@dimforge/rapier2d-deterministic-compat';
import { Container } from 'pixi.js';
import { topple } from '../assists';
import { settle } from '../build';
import { toBell } from './duck';
import { Entity, Game, OBJ_GROUPS, Part, register } from '../game';
import { hum, sfx } from '../sound';
import { inCone } from '../systems';
import { sprite } from '../view';

/** Sphere radius; its middle on the stand (stand-local). */
const R = 0.4, CENTER = { x: 0, y: -0.92 };
/** Spin a tap adds and a tap while building starts with; the most (rad/s); spinning slows by DAMP per second. */
const FLICK = 7, START = 9, MAX = 18, DAMP = 0.25;
/** Spin per unit of wind strength on one side of it. */
const PER_WIND = 0.6;
/** Spinning faster than FLING rad/s, it sends what touches it (under LIGHT mass) off along its surface at up to its speed (at most THROW units/s), and off it at OUT. */
const FLING = 2, LIGHT = 1.5, THROW = 8, OUT = 0.8;
/** The sphere goes back on its axle let go within CATCH of it; comes off when the stand tips past TIP (cos). */
const CATCH = 0.4, TIP = 0.4;

register({
  kind: 'globe',
  gives: ['roll', 'push'],
  takes: ['push', 'wind'],
  material: { heatRate: 0.3, sound: 'metal' },

  create(game, e, x, y) {
    const s = e.state;
    s.off ??= false;
    s.spin ??= 0;
    const stand = game.addPart(e, x, y, 0, [
      RAPIER.ColliderDesc.roundCuboid(0.27, 0.05, 0.02).setTranslation(0, -0.03).setDensity(10).setFriction(0.8).setCollisionGroups(OBJ_GROUPS),
      RAPIER.ColliderDesc.cuboid(0.045, 0.17).setTranslation(0, -0.27).setDensity(2).setFriction(0.5).setCollisionGroups(OBJ_GROUPS),
    ], (() => { const v = new Container(); v.addChild(sprite('globe_stand', 1, 1.48, 0, -0.68)); return v; })());
    const view = new Container(), shine = sprite('globe_shine', 0.8, 0.8);
    view.addChild(sprite('globe_map', 0.8, 0.8), shine);
    e.rt.shine = shine;
    const ball = game.addPart(e, x + CENTER.x, y + CENTER.y, 0, [
      RAPIER.ColliderDesc.ball(R).setDensity(0.8).setFriction(0.9).setRestitution(0.3).setCollisionGroups(OBJ_GROUPS),
    ], view);
    ball.body.setAngularDamping(DAMP);
    if (!s.off) join(game, e);
    void stand;
  },

  update(game, e, dt) {
    const s = e.state, [stand, ball] = e.parts, b = ball.body;
    if (!e.rt.started) { e.rt.started = true; if (s.spin && !s.off) b.setAngvel(s.spin, true); }
    // Taken by the sphere, it comes off its stand (a tap puts it straight back). Let go of the
    // sphere off its stand: the let-go guides moved the stand along with it, so it goes back where
    // it was, and the sphere goes back on it if it is let go there.
    if (game.held !== ball) e.rt.grabW = undefined;
    if (game.held === ball) {
      if (!s.off) unjoin(game, e);
      e.rt.standPose = pose(stand);
      e.rt.wasHeld = true;
    } else if (e.rt.wasHeld) {
      e.rt.wasHeld = false;
      if (s.off) { setPose(game, stand, e.rt.standPose); tryJoin(game, e); }
    } else if (s.off && near(game, e, 0.12)) tryJoin(game, e); // come down on its stand (dropped over it): back on
    if (!s.off && Math.cos(stand.body.rotation()) < TIP) { unjoin(game, e); sfx('metal', { ...b.translation(), strength: 0.4, pitch: 1.3 }); }
    const c = b.translation();
    // Wind on one side of it spins it, the way the wind pushes that side.
    if (!s.off) for (const w of game.winds) {
      const f = w.from === e ? 0 : inCone(w, c);
      if (f <= 0) continue;
      const side = w.dx * (c.y - w.y) - w.dy * (c.x - w.x), target = Math.sign(side || 1) * Math.min(MAX, w.strength * f * PER_WIND);
      const v = b.angvel();
      if (Math.sign(v) !== Math.sign(target) || Math.abs(v) < Math.abs(target)) b.setAngvel(v + (target - v) * Math.min(1, dt * 1.5), true);
    }
    const w = b.angvel();
    if (Math.abs(w) > MAX) b.setAngvel(Math.sign(w) * MAX, true);
    // Off its stand, rolling, it is a big ball: a domino or bowling pin it runs into topples away
    // from it, and it gives its push to it (rolling on over it would press it down).
    if (s.off) {
      const v = b.linvel(), c = b.translation();
      game.touching(ball, ({ entity, part }) => {
        const away = Math.sign(part.body.translation().x - c.x) * Math.abs(v.x);
        if (entity !== e && topple(game, entity, part, away)) b.setLinvel({ x: v.x * 0.3, y: v.y }, true);
      });
      return;
    }
    if (Math.abs(w) <= FLING) return;
    hum(`globe:${e.id}`, 'whirr', { ...c, strength: Math.min(0.2, Math.abs(w) / 80), pitch: 0.7 });
    // What touches the spinning sphere goes off along it, as off a wheel.
    const touched: { entity: Entity; part: Part }[] = [];
    game.touching(ball, (o) => { if (o.entity !== e) touched.push(o); });
    const flung = (e.rt.flung ??= new Map<Part, number>()) as Map<Part, number>;
    for (const { part } of touched) {
      const ob = part.body, m = ob.mass();
      if (!ob.isDynamic() || part === game.held || m > LIGHT || game.time - (flung.get(part) ?? -1) < 0.3) continue;
      const t = ob.translation(), d = Math.hypot(t.x - c.x, t.y - c.y) || 1, n = { x: (t.x - c.x) / d, y: (t.y - c.y) / d };
      const u = { x: -w * R * n.y, y: w * R * n.x }, us = Math.hypot(u.x, u.y), want = Math.min(THROW, us * 1.4), tu = { x: u.x / us, y: u.y / us };
      const v = ob.linvel(), vt = v.x * tu.x + v.y * tu.y;
      if (vt >= want) continue;
      flung.set(part, game.time);
      ob.setLinvel({ x: v.x + (want - vt) * tu.x + n.x * OUT, y: v.y + (want - vt) * tu.y + n.y * OUT }, true);
      game.resetMotion(part);
      // Hidden guide: something small thrown off its top towards a desk bell or doorbell (as off the duck) comes down on it.
      const thrown = ob.linvel();
      if (n.y < -0.5 && m < 0.5) { toBell(game, entityOf(part)); if (Math.sign(ob.linvel().x) !== Math.sign(u.x)) ob.setLinvel(thrown, true); }
      b.setAngvel(b.angvel() * (1 - Math.min(0.3, m * 0.3)), true);
      sfx('tap', { ...t, pitch: 0.8 });
    }
  },

  // Something running into the sphere glancingly spins it on.
  hit(game, e, part, at, _speed, by) {
    const ball = e.parts[1];
    if (part !== ball || game.held === ball || by.parts[0].removed) return;
    const c = ball.body.translation(), v = by.parts[0].body.linvel(), d = Math.hypot(at.x - c.x, at.y - c.y) || 1;
    const dw = (((at.x - c.x) / d) * v.y - ((at.y - c.y) / d) * v.x) / R * 0.8;
    ball.body.setAngvel(ball.body.angvel() + Math.max(-8, Math.min(8, dw)), true);
  },

  // A tap flicks it: the side tapped goes down.
  poke(game, e, _part, p) {
    const b = e.parts[1].body, c = b.translation(), w = e.rt.grabW ?? b.angvel();
    b.setAngvel(Math.max(-MAX, Math.min(MAX, w + side(c.x, p.x, w) * FLICK)), true);
    sfx('swish', { ...c, strength: 0.5, pitch: 1.2 });
    return true;
  },

  // A tap while building sets it to start spinning that way (again: still).
  buildPoke(game, e, _part, p) {
    const s = e.state;
    if (s.off) return;
    s.spin = s.spin ? 0 : side(e.parts[1].body.translation().x, p.x, 0) * START;
    e.rt.spunAt = performance.now();
    sfx('swish', { ...e.parts[1].body.translation(), strength: 0.4, pitch: s.spin ? 1.3 : 0.9 });
  },

  grabbed(game, e, part) {
    e.rt.standPose = pose(e.parts[0]);
    e.rt.ballHeld = part === e.parts[1];
    e.rt.grabW = e.parts[1].body.angvel(); // (holding it stops it: a tap flicks it on from the spin it had)
    // Paused, no step sees it held: it comes off its stand now.
    if (game.paused && !game.building && e.rt.ballHeld && !e.state.off) unjoin(game, e);
  },

  // While building or paused the sphere is carried alone, off its stand (and so is the stand once the sphere is off).
  dragsAlone(_game, e, part) { return part === e.parts[1] || e.state.off; },

  // Let go while building: the stand stays where it was (the let-go guides moved it along with the
  // sphere); the sphere goes back on its axle let go there, else it is off, and each settles down on its own.
  released(game, e) {
    if (e.rt.ballHeld) setPose(game, e.parts[0], e.rt.standPose);
    const ballHeld = e.rt.ballHeld;
    e.rt.ballHeld = false;
    if (!ballHeld && !e.state.off) return false;
    if (!e.state.off) unjoin(game, e);
    if (tryJoin(game, e)) return false;
    for (const p of e.parts) settle(game, [{ ...e, parts: [p] }]);
    if (near(game, e, 0.12)) tryJoin(game, e); // come down on its stand: back on, as when running
    return true;
  },

  render(game, e) {
    const ball = e.parts[1];
    // Set to start spinning: it spins in looks while building.
    if (game.building && e.state.spin) ball.view.rotation += ((performance.now() - (e.rt.spunAt ?? 0)) / 1000) * e.state.spin;
    e.rt.shine.rotation = -ball.view.rotation;
    return game.building && !!e.state.spin;
  },
});

/** The way a tap at x spins a sphere at cx spinning at w: the side tapped goes down (on top, on as it spins). */
const side = (cx: number, x: number, w: number) => (Math.abs(x - cx) > 0.05 ? Math.sign(x - cx) : Math.sign(w) || 1);

const entityOf = (p: Part) => (p.body.userData as { entity: Entity }).entity;

const pose = (p: Part) => ({ ...p.body.translation(), a: p.body.rotation() });

function setPose(game: Game, p: Part, q?: { x: number; y: number; a: number }) {
  if (!q) return;
  p.body.setTranslation(q, true);
  p.body.setRotation(q.a, true);
  game.resetMotion(p);
  game.world.propagateModifiedBodyPositionsToColliders();
}

/** The sphere on its axle. */
function join(game: Game, e: Entity) {
  const [stand, ball] = e.parts;
  e.rt.joint = game.joint(RAPIER.JointData.revolute(CENTER, { x: 0, y: 0 }), stand.body, ball.body);
  e.state.off = false;
}

function unjoin(game: Game, e: Entity) {
  if (e.rt.joint) game.world.removeImpulseJoint(e.rt.joint, true);
  e.rt.joint = undefined;
  e.state.off = true;
}

/** The sphere is within `d` of its place on the axle. */
function near(game: Game, e: Entity, d: number) {
  const at = game.localToWorld(e.parts[0], CENTER), t = e.parts[1].body.translation();
  return Math.hypot(t.x - at.x, t.y - at.y) <= d;
}

/** Back on its axle when the sphere is within CATCH of it, the stand standing. */
function tryJoin(game: Game, e: Entity) {
  const [stand, ball] = e.parts, at = game.localToWorld(stand, CENTER);
  if (!near(game, e, CATCH) || Math.cos(stand.body.rotation()) < 0.8) return false;
  ball.body.setTranslation(at, true);
  ball.body.setLinvel(stand.body.linvel(), true);
  game.resetMotion(ball);
  game.world.propagateModifiedBodyPositionsToColliders();
  join(game, e);
  sfx('click', { ...at, pitch: 1.2 });
  return true;
}
