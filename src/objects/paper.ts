// Sheet of paper: so light the air holds it up. Let go, it flutters down slowly, rocking from side
// to side and sliding off the way it tilts. It moves with the air: a fan or hair dryer carries it
// off (lying on the floor, the wind gets under it and lifts it), the warm air over a candle or a
// running toaster lifts it (and then it catches fire, and burns away in a moment), a vacuum
// cleaner sucks it flat onto its nozzle. Squashed (a book or a sandbag landing on it) or tapped,
// it crumples into a paper ball that rolls and gets swallowed by a vacuum; tap the ball and it is
// smoothed out flat again.
import RAPIER from '@dimforge/rapier2d-deterministic-compat';
import { Container } from 'pixi.js';
import { Entity, Game, GRAVITY, OBJ_GROUPS, Part, register, wrap } from '../game';
import { heatAt, inCone, soggy } from '../systems';
import { sfx } from '../sound';
import { sprite } from '../view';
import { unclipFrom } from './paperclip';

const L = 0.9, T = 0.05, BALL_R = 0.15;
/** Air drag across the sheet (what holds it up) and along it. */
const CN = 18, CD = 1;
/** Air speed per unit of wind strength (as the paper plane), rising air per °C above ambient. */
const AIR = 0.75, THERMAL = 1 / 120, THERMAL_MAX = 2.5;
/** Rocking while it falls: amplitude (rad) and angular frequency (1/s). */
const ROCK = 0.5, ROCK_W = 3;
/**
 * Lying in a wind faster than TAKEOFF units/s (on something less than REST_PROBE below its middle),
 * it is lifted (upwards acceleration) TAKEOFF_LIFT per unit/s above that, at most 2 g, tilted TILT rad.
 */
const TAKEOFF = 2, TAKEOFF_LIFT = 15, REST_PROBE = 0.3, TILT = 0.5;

register({
  kind: 'paper',
  gives: ['fly', 'fire'],
  takes: ['wind', 'heat', 'fire', 'weight', 'suck'],
  material: { flammable: { ignite: 110, burnTime: 0.8 }, soaks: true, heatRate: 2, sound: 'soft' },

  create(game, e, x, y) {
    e.state.crumpled ??= false;
    e.state.phase ??= game.random() * Math.PI * 2;
    const view = new Container();
    const flat = sprite('paper', L, 0.2);
    const ball = sprite('paper_ball', BALL_R * 2 + 0.02, BALL_R * 2 + 0.02);
    view.addChild(flat, ball);
    e.rt.ball = ball;
    const p = game.addPart(e, x, y, 0, [shape(e.state.crumpled)], view);
    p.body.setAngularDamping(2);
    showShape(e);
  },

  update(game, e, dt) {
    if (e.rt.crumple) { e.rt.crumple = false; if (!e.state.crumpled) setCrumpled(game, e, true); }
    const p = e.parts[0], b = p.body;
    // Soggy, it hangs limp: no fluttering, no riding the air.
    if (e.state.crumpled || game.held === p || soggy(p)) return;
    // The air around it: winds and the rising air over heat.
    const t = b.translation(), air = { x: 0, y: 0 };
    for (const w of game.winds) {
      const f = inCone(w, t);
      if (f > 0) { air.x += w.dx * w.strength * f * AIR; air.y += w.dy * w.strength * f * AIR; }
    }
    air.y -= Math.min(THERMAL_MAX, heatAt(game, t.x, t.y, p) * THERMAL);
    const v = b.linvel(), rx = v.x - air.x, ry = v.y - air.y, s = Math.hypot(rx, ry);
    // Lying in a wind (as the paper plane): the wind gets under it and lifts it.
    const wind = Math.hypot(air.x, air.y);
    const lift = wind > TAKEOFF && lying(game, p) ? Math.min(2 * GRAVITY, TAKEOFF_LIFT * (wind - TAKEOFF)) : 0;
    if (s > 0.05 || lift > 0) {
      const a = b.rotation(), n = { x: Math.cos(a), y: Math.sin(a) }, m = { x: -n.y, y: n.x };
      const un = rx * n.x + ry * n.y, wn = rx * m.x + ry * m.y;
      const kn = lift > 0 ? 0 : Math.min(1, CN * s * dt), kd = Math.min(1, CD * s * dt);
      b.setLinvel({ x: v.x - (wn * m.x * kn + un * n.x * kd), y: v.y - (wn * m.y * kn + un * n.y * kd) - lift * dt }, true);
    }
    // In the air it rocks from side to side, never far from lying flat; lifted off by the wind, its
    // upwind edge goes up, so the wind carries it off.
    let touching = false;
    game.touching(p, () => { touching = true; });
    if (lift > 0 || (!touching && s > 0.3)) {
      const want = lift > 0 ? TILT * Math.sign(air.x) : ROCK * Math.sin(game.time * ROCK_W + e.state.phase);
      const a = b.rotation(), d = wrap(2 * (want - a)) / 2;
      b.setAngvel(b.angvel() + (d * 6 - b.angvel()) * Math.min(1, dt * 8), true);
    }
  },

  buildPoke(game, e, part, p) { this.poke!(game, e, part, p); },

  poke(game, e) {
    setCrumpled(game, e, !e.state.crumpled);
    return true;
  },

  // Sat on hard: crumpled on its next step (not inside the squasher's update).
  squash(_game, e) { e.rt.crumple = true; },

  // (A mark stamped on it as a ball stays hidden.)
  render(_game, e) { showShape(e); },
});

/** Something right under it. */
function lying(game: Game, p: Part) {
  const ray = new RAPIER.Ray(p.body.translation(), { x: 0, y: 1 });
  return !!game.world.castRay(ray, REST_PROBE, true, RAPIER.QueryFilterFlags.EXCLUDE_SENSORS, undefined, p.body.collider(0));
}

function shape(crumpled: boolean) {
  const c = crumpled
    ? RAPIER.ColliderDesc.ball(BALL_R).setDensity(0.5).setRestitution(0.2)
    : RAPIER.ColliderDesc.cuboid(L / 2, T / 2).setDensity(0.8);
  return c.setFriction(0.7).setCollisionGroups(OBJ_GROUPS);
}

/** Flat: the sheet with what is on it (ink marks, holes); crumpled: the ball alone (and its flames). */
function showShape(e: Entity) {
  for (const ch of e.parts[0].view.children) if (!(ch as any).isFlame) ch.visible = (ch === e.rt.ball) === e.state.crumpled;
}

function setCrumpled(game: Game, e: Entity, crumpled: boolean) {
  const p = e.parts[0], b = p.body;
  e.state.crumpled = crumpled;
  for (let i = b.numColliders() - 1; i >= 0; i--) game.world.removeCollider(b.collider(i), false);
  game.world.createCollider(shape(crumpled), b);
  if (!crumpled) {
    // Smoothed out: flat, its underside where the ball's was.
    const t = b.translation();
    b.setRotation(0, true);
    b.setTranslation({ x: t.x, y: t.y + BALL_R - T / 2 - 0.01 }, true);
    b.setAngvel(0, true);
    game.resetMotion(p);
  }
  showShape(e);
  if (crumpled) unclipFrom(game, e);
  const t = b.translation();
  sfx(crumpled ? 'rip' : 'whoosh', { ...t, strength: 0.4, pitch: crumpled ? 1.8 : 1.6 });
}
