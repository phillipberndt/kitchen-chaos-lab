// Paper plane: glides. Let go of it in the air and it flies off the way your finger was moving
// (a flick throws it faster), nose first, sinking slowly with lift from its wings. It flies
// relative to the air: a fan or hair dryer carries it (head into the wind it soars, lying in one it
// takes off), and the warm air rising off a candle or a running toaster is a thermal that lifts it.
// Nose-down it stalls: thrown up high, it comes down slowly instead of diving. Paper: a hair
// dryer's hot blast or a flame sets it alight and it burns away in a moment. Crashing nose-first
// into something hard crumples it into a paper ball that rolls and no longer flies.
// Hidden guide: a plane let go while lying on something is put down, not thrown.
import RAPIER from '@dimforge/rapier2d-deterministic-compat';
import { Container } from 'pixi.js';
import { Entity, GRAVITY, Game, OBJ_GROUPS, Part, Vec, register, wrap } from '../game';
import { heatAt, inCone, soggy } from '../systems';
import { sfx } from '../sound';
import { sprite } from '../view';

const L = 0.88, H = 0.26;
/** Normal (flat-plate) and edge-on air drag coefficients; nose-up trim against the airflow (rad). */
const CN = 3, CD = 0.06, TRIM = 0.14;
/**
 * Extra edge-on drag with the nose down (from 30° down, full pointing straight down): it stalls
 * instead of diving, falling nose-first at most about 6 units/s, under CRUMPLE_V.
 */
const STALL = 0.5;
/** Lying in a wind faster than TAKEOFF units/s, it is lifted (upwards acceleration) TAKEOFF_LIFT per unit/s above that, at most 2 g. */
const TAKEOFF = 2, TAKEOFF_LIFT = 15;
/** How fast the nose turns into the airflow (1/s). */
const VANE = 9;
/** Air speed per unit of wind strength (a fan, strength 14, blows about 4 units/s at its face). */
const AIR = 0.75;
/** How much of the wind's plain shove it keeps. */
const SHOVE = 0.25;
/** Rising air above heat: units/s per °C, at most THERMAL_MAX. */
const THERMAL = 1 / 20, THERMAL_MAX = 6;
/** Throw speed: at least MIN_THROW when let go in the air, FLICK times the finger's speed, capped at MAX_THROW. */
const MIN_THROW = 5, FLICK = 0.8, MAX_THROW = 14;
/** Crumples when its forward speed drops by CRUMPLE in one step going nose-first faster than CRUMPLE_V. */
const CRUMPLE = 7, CRUMPLE_V = 9;
const BALL_R = 0.14;
/** Let go with anything solid this far below its middle, it lies on something. */
const REST_PROBE = BALL_R + 0.12;

register({
  kind: 'paperplane',
  gives: ['fly', 'fire'],
  takes: ['wind', 'heat', 'fire', 'launch'],
  material: { flammable: { ignite: 150, burnTime: 1.2 }, soaks: true, heatRate: 2, sound: 'soft' },

  create(game, e, x, y) {
    e.state.crumpled ??= false;
    const view = new Container();
    const flat = sprite('paperplane', L, 0.28);
    const ball = sprite('paperplane_crumpled', BALL_R * 2 + 0.02, BALL_R * 2 + 0.02);
    view.addChild(flat, ball);
    e.rt.flat = flat; e.rt.ball = ball;
    const p = game.addPart(e, x, y, 0, [shape(e.state.crumpled)], view);
    p.body.setAngularDamping(1);
    showShape(e);
  },

  update(game, e, dt) {
    const p = e.parts[0], b = p.body;
    const held = game.held === p;
    const v = b.linvel();
    if (held) {
      // Where the finger is heading, smoothed, for the throw.
      const dv = e.rt.dragV ?? { x: 0, y: 0 }, k = Math.min(1, dt * 15);
      e.rt.dragV = { x: dv.x + (v.x - dv.x) * k, y: dv.y + (v.y - dv.y) * k };
    } else if (e.rt.wasHeld && !e.rt.slung) throwIt(game, e, p);
    e.rt.wasHeld = held;
    // Shot off a slingshot: nose into the flight.
    if (e.rt.wasSlung && !e.rt.slung && !held) { const w = b.linvel(), sp = Math.hypot(w.x, w.y); if (sp > 1) launch(e, norm(w), sp); }
    e.rt.wasSlung = !!e.rt.slung;
    if (held) { e.rt.dragV ??= { x: 0, y: 0 }; e.rt.pv = { x: v.x, y: v.y }; return; }
    e.rt.dragV = undefined;
    // Soggy, it doesn't fly: it drops like a wet rag.
    if (e.state.crumpled || e.rt.slung || soggy(p)) { e.rt.pv = { x: v.x, y: v.y }; return; }

    const a = b.rotation(), n = { x: Math.cos(a), y: Math.sin(a) };
    // Nose-first into something hard: crumple.
    const pv = e.rt.pv as Vec | undefined;
    if (pv) {
      const u0 = pv.x * n.x + pv.y * n.y, u1 = v.x * n.x + v.y * n.y;
      if (u0 > CRUMPLE_V && u0 - u1 > CRUMPLE && Math.hypot(v.x, v.y) < 0.6 * Math.hypot(pv.x, pv.y) && u0 > 0.85 * Math.hypot(pv.x, pv.y)) {
        crumple(game, e);
        e.rt.pv = { x: v.x, y: v.y };
        return;
      }
    }
    // As it leaves this step: just thrown (above), that is the throw, not the swing in the hand.
    e.rt.pv = b.linvel();

    // Fly relative to the air: wind and the rising air over heat.
    const t = b.translation(), air = { x: 0, y: 0 };
    for (const w of game.winds) {
      const f = inCone(w, t);
      if (f <= 0) continue;
      air.x += w.dx * w.strength * f * AIR; air.y += w.dy * w.strength * f * AIR;
      // Most of the wind's plain shove (systems.ts) is taken back: the wings take the wind instead.
      const k = (1 - SHOVE) * Math.min(b.mass(), 0.4) * w.strength * f * dt;
      b.applyImpulse({ x: -w.dx * k, y: -w.dy * k }, true);
    }
    air.y -= Math.min(THERMAL_MAX, heatAt(game, t.x, t.y, p) * THERMAL);
    const v1 = b.linvel(), rx = v1.x - air.x, ry = v1.y - air.y, s = Math.hypot(rx, ry);
    if (s < 0.4) return;
    const m = { x: -n.y, y: n.x };
    const un = rx * n.x + ry * n.y, wn = rx * m.x + ry * m.y;
    // Flat-plate drag across the wings (this is the lift), a little along them, more nose-down
    // (the stall). Never more than stops it.
    const cd = CD + STALL * Math.max(0, n.y - 0.5) * 2;
    const kn = Math.min(1, CN * s * dt), kd = Math.min(1, cd * s * dt);
    let touching = false;
    game.touching(p, () => { touching = true; });
    // Lying in a wind: the wind gets under it and it takes off (the ground keeps the wind off the
    // top of its wings), nosing up into the wind.
    const wind = Math.hypot(air.x, air.y);
    const lift = wind > TAKEOFF && lying(game, p) ? Math.min(2 * GRAVITY, TAKEOFF_LIFT * (wind - TAKEOFF)) : 0;
    const kw = lift > 0 ? 0 : kn;
    b.setLinvel({ x: v1.x - (wn * m.x * kw + un * n.x * kd), y: v1.y - (wn * m.y * kw + un * n.y * kd) - lift * dt }, true);
    // Weathervane: in flight (or taking off), the nose turns into the airflow, trimmed a little nose-up.
    if (s > 1 && (!touching || lift > 0)) {
      const target = Math.atan2(ry, rx) - TRIM * Math.sign(rx || 1);
      let d = target - a;
      d = wrap(d);
      const want = d * VANE * Math.min(1, s / 3);
      b.setAngvel(b.angvel() + (want - b.angvel()) * Math.min(1, dt * 12), true);
    }
  },

  render(_game, e) {
    // Never upside down: flying left, the sprite flips.
    const a = e.parts[0].body.rotation();
    e.rt.flat.scale.y = Math.abs(e.rt.flat.scale.y) * (Math.cos(a) < 0 ? -1 : 1);
  },
});

function shape(crumpled: boolean) {
  const c = crumpled
    ? RAPIER.ColliderDesc.ball(BALL_R).setDensity(1.2).setRestitution(0.2)
    : RAPIER.ColliderDesc.convexHull(new Float32Array([L / 2, 0, -L / 2, -H / 2, -L / 2, H / 2]))!.setDensity(0.6);
  return c.setFriction(0.6).setCollisionGroups(OBJ_GROUPS);
}

function showShape(e: Entity) {
  e.rt.flat.visible = !e.state.crumpled;
  e.rt.ball.visible = e.state.crumpled;
}

/** Let go: placed if it lies on something and isn't moving, otherwise launched nose-first. */
function throwIt(game: Game, e: Entity, p: Part) {
  if (e.state.crumpled) return;
  const v = p.body.linvel(), sp = Math.hypot(v.x, v.y);
  if (sp < 2 && lying(game, p)) return;
  // The flick: how fast the finger itself was moving when it let go (a quick flick is over before
  // the plane catches up), else how the plane was moving.
  const lg = e.rt.letGo as { v: Vec; time: number } | undefined;
  const dv = lg && game.time - lg.time < 0.1 && Math.hypot(lg.v.x, lg.v.y) > 1.2 ? lg.v : (e.rt.dragV as Vec | undefined ?? { x: 0, y: 0 });
  e.rt.letGo = undefined;
  const a = p.body.rotation(), fs = Math.hypot(dv.x, dv.y);
  const dir = fs > 1.2 ? norm(dv) : { x: Math.cos(a), y: Math.sin(a) };
  const speed = Math.min(MAX_THROW, Math.max(MIN_THROW, sp * 1.3, fs * FLICK));
  launch(e, dir, speed);
  sfx('whoosh', { ...p.body.translation(), strength: Math.min(1, speed / 12), pitch: 1.3 });
}

/** Lying on something (the floor too): anything solid just below its middle. */
function lying(game: Game, p: Part) {
  const ray = new RAPIER.Ray(p.body.translation(), { x: 0, y: 1 });
  return !!game.world.castRay(ray, REST_PROBE, true, RAPIER.QueryFilterFlags.EXCLUDE_SENSORS, undefined, p.body.collider(0));
}

/** Sends it flying along `dir` at `speed`, nose first (thrown, or shot off a slingshot). */
function launch(e: Entity, dir: Vec, speed: number) {
  const b = e.parts[0].body;
  if (!e.state.crumpled) b.setRotation(Math.atan2(dir.y, dir.x) - TRIM * Math.sign(dir.x || 1), true);
  b.setLinvel({ x: dir.x * speed, y: dir.y * speed }, true);
  b.setAngvel(0, true);
  e.rt.pv = undefined;
}

function crumple(game: Game, e: Entity) {
  const p = e.parts[0], b = p.body;
  e.state.crumpled = true;
  for (let i = b.numColliders() - 1; i >= 0; i--) game.world.removeCollider(b.collider(i), false);
  game.world.createCollider(shape(true), b);
  showShape(e);
  const t = b.translation();
  sfx('puff', { ...t, pitch: 1.6 });
  sfx('soft', { ...t, strength: 0.8 });
}

const norm = (v: Vec) => { const l = Math.hypot(v.x, v.y) || 1; return { x: v.x / l, y: v.y / l }; };
