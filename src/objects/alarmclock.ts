// Alarm clock: tap it to set it (each tap adds 4 seconds, up to 12; the hand shows what is left and
// the alarm goes off when it reaches 12 o'clock). Ringing, it rattles and hops across the table for
// a few seconds, jolting whatever it touches; tap it to stop it. Heat sets it off as well: warmed
// past 80 °C (a candle under it, a desk lamp shining on it) it rings for as long as it stays hot.
// Hidden guide: a ringing clock rattles towards its nearest neighbour at its own height (a domino,
// a balloon), so putting it next to something is enough to knock it.
import RAPIER from '@dimforge/rapier2d-deterministic-compat';
import { Container } from 'pixi.js';
import { Entity, Game, OBJ_GROUPS, Part, register, wrap } from '../game';
import { sprite } from '../view';
import { hum, sfx } from '../sound';

const STEP_SET = 4, MAX_SET = 12, RING_TIME = 4, HOT_ALARM = 80;
/** Seconds between hops while ringing. */
const HOP = 0.08;
/** Feet below the center (the face's middle). */
const FEET = 0.35;

register({
  kind: 'alarmclock',
  gives: ['push', 'shake'],
  takes: ['heat', 'push'],
  upright: true,
  material: { metal: true, heatRate: 0.15 },

  create(game, e, x, y) {
    const view = new Container();
    const bells = sprite('alarmclock_bells', 0.8, 0.35, 0, -0.36);
    const body = sprite('alarmclock', 0.8, 0.85, 0, -0.05);
    const hand = sprite('alarmclock_hand', 0.12, 0.35);
    hand.anchor.set(0.5, 58 / 70);
    view.addChild(bells, body, hand);
    e.rt.sprites = { bells, body, hand };
    game.addPart(e, x, y, 0, [
      RAPIER.ColliderDesc.ball(0.31).setDensity(1.5).setFriction(0.6).setRestitution(0.1).setCollisionGroups(OBJ_GROUPS),
      RAPIER.ColliderDesc.cuboid(0.26, 0.03).setTranslation(0, FEET - 0.03).setDensity(2).setFriction(0.9).setCollisionGroups(OBJ_GROUPS),
      RAPIER.ColliderDesc.cuboid(0.3, 0.06).setTranslation(0, -0.39).setDensity(0.5).setFriction(0.6).setCollisionGroups(OBJ_GROUPS),
    ], view);
    e.state.t ??= 0;
    e.state.ring ??= 0;
    e.state.dir ??= 1;
    e.state.hop ??= 0;
  },

  update(game, e, dt) {
    const s = e.state, p = e.parts[0];
    if (s.t > 0) {
      // Tick-tock twice a second while it counts down.
      const half = Math.ceil(s.t * 2);
      s.t -= dt;
      if (Math.ceil(s.t * 2) < half && s.t > 0) sfx('tick', { ...p.body.translation(), strength: 0.35, pitch: half % 2 ? 1 : 0.75 });
      if (s.t <= 0) { s.t = 0; s.ring = RING_TIME; }
    }
    if (p.T > HOT_ALARM) s.ring = Math.max(s.ring, 0.3);
    if (s.ring <= 0) return;
    s.ring = Math.max(0, s.ring - dt);
    hum(`alarm:${e.id}`, 'ring', p.body.translation());
    s.hop -= dt;
    if (game.held === p) return;
    e.rt.selfMoving = game.time; // a magnet lets go of it
    if (s.hop > 0) return;
    s.hop = HOP;
    rattle(game, e);
  },

  /** Not idle while it counts down or rings (hot, it rings on). */
  idle: (game, e) => !(e.state.t > 0) && !(e.state.ring > 0),

  buildPoke(game, e, part, p) { this.poke!(game, e, part, p); },

  poke(game, e) {
    const s = e.state;
    if (s.ring > 0) { s.ring = 0; s.t = 0; } else s.t = Math.min(MAX_SET, s.t + STEP_SET);
    sfx('click', { ...e.parts[0].body.translation(), pitch: 1.3 });
    void game;
    return true;
  },

  render(game, e) {
    const { bells, body, hand } = e.rt.sprites;
    hand.rotation = (e.state.t / MAX_SET) * Math.PI * 2;
    const ringing = e.state.ring > 0;
    bells.rotation = ringing ? 0.14 * Math.sin(game.time * 70) : 0;
    body.x = ringing ? 0.012 * Math.sin(game.time * 95) : 0;
  },
});

/** Deterministic noise in -1..1, so replays and checks behave the same every time. */
const noise = (x: number) => { const v = Math.sin(x * 12.9898) * 43758.5453; return (v - Math.floor(v)) * 2 - 1; };

/** One hop of the ringing clock, plus a jolt for everything it touches. */
function rattle(game: Game, e: Entity) {
  const s = e.state, p = e.parts[0], m = p.body.mass();
  const d = towards(game, e);
  if (d) s.dir = d;
  const n = noise(game.time + e.id * 7.13);
  p.body.applyImpulse({ x: m * (s.dir * 0.35 + n * 0.2), y: -m * 0.9 }, true);
  // A wobble that always comes back to upright.
  const a = wrap(p.body.rotation());
  p.body.setAngvel(-a * 6 + n * 1.5, true);
  const seen = new Set<Part>(), hits: Part[] = [];
  game.touching(p, ({ part }) => {
    if (seen.has(part)) return;
    seen.add(part);
    hits.push(part);
  });
  // Away from the clock, so a domino it shakes falls away instead of leaning back on it.
  const c = p.body.translation();
  for (const q of hits) {
    if (!q.body.isDynamic()) continue;
    const k = Math.min(q.body.mass(), 0.5);
    q.body.applyImpulse({ x: Math.sign(q.body.translation().x - c.x) * k * 0.6, y: -k * 0.8 }, true);
  }
}

/** -1 or 1 towards the nearest thing next to the clock (not what it stands on), 0 if none. */
function towards(game: Game, e: Entity): number {
  const c = e.parts[0].body.translation();
  let best = 0, bd = 2.5;
  for (const o of game.entities.values()) {
    if (o === e || o.def.kind === 'stroke' || o.def.dispensable === false) continue;
    const q = o.parts.find((q) => !q.removed && q.tag !== 'rope');
    if (!q) continue;
    const t = q.body.translation(), dx = t.x - c.x;
    if (t.y > c.y + FEET - 0.1 || t.y < c.y - 1.5 || Math.abs(dx) < 0.05) continue;
    if (Math.abs(dx) < bd) { bd = Math.abs(dx); best = Math.sign(dx); }
  }
  return best;
}
