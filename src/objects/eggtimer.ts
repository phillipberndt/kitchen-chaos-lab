// Kitchen egg timer: a twist timer shaped like an egg. Tap it to wind it (each tap turns the dial
// on by 4 seconds, up to 12, as with the alarm clock); it ticks down, then rings loudly for a couple of
// seconds: the first ring makes it jump, shoving what is next to it away (a domino topples, a marble
// rolls off), then it rattles in place, jolting what it touches. A tap while it rings stops it. The
// delay piece of a machine. Warm (a candle under it, a running toaster) its spring runs fast: it
// ticks frantically and rings early. Plastic: it burns.
import RAPIER from '@dimforge/rapier2d-deterministic-compat';
import { Container, Sprite } from 'pixi.js';
import { Entity, Game, OBJ_GROUPS, Part, register, wrap } from '../game';
import { hum, sfx } from '../sound';
import { sprite } from '../view';

const STEP_SET = 4, MAX_SET = 12, RING_TIME = 2.5;
/** Warmer than HOT (°C), it counts down FAST times as fast. */
const HOT = 70, FAST = 4;
/** The first ring's jump shoves things within JUMP (units of its middle) away. */
const JUMP = 1.1;
/** Seconds between rattles while ringing. */
const HOP = 0.07;

register({
  kind: 'eggtimer',
  gives: ['push', 'shake', 'delay'],
  takes: ['heat', 'push'],
  upright: true,
  material: { flammable: { ignite: 260, burnTime: 6 }, heatRate: 0.3 },

  create(game, e, x, y) {
    const view = new Container();
    const body = sprite('eggtimer', 0.56, 0.7, 0, -0.01);
    const dial = sprite('eggtimer_dial', 0.38, 0.38, 0, 0.02);
    view.addChild(body, dial);
    e.rt.sprites = { body, dial };
    game.addPart(e, x, y, 0, [
      RAPIER.ColliderDesc.ball(0.26).setDensity(0.8).setFriction(0.6).setRestitution(0.1).setCollisionGroups(OBJ_GROUPS),
      RAPIER.ColliderDesc.cuboid(0.17, 0.07).setTranslation(0, 0.25).setDensity(2.5).setFriction(0.9).setCollisionGroups(OBJ_GROUPS),
    ], view);
    e.state.t ??= 0;
    e.state.ring ??= 0;
    e.state.hop ??= 0;
  },

  update(game, e, dt) {
    const s = e.state, p = e.parts[0];
    if (s.t > 0) {
      const rate = p.T > HOT ? FAST : 1, ticks = Math.ceil(s.t * 2);
      s.t -= dt * rate;
      if (Math.ceil(s.t * 2) < ticks && s.t > 0) sfx('tick', { ...p.body.translation(), strength: 0.3, pitch: 1.4 });
      if (s.t <= 0) {
        s.t = 0;
        s.ring = RING_TIME;
        sfx('ding', { ...p.body.translation(), pitch: 1.2 });
        if (game.held !== p) jump(game, e);
      }
    }
    if (s.ring <= 0) return;
    s.ring = Math.max(0, s.ring - dt);
    hum(`eggtimer:${e.id}`, 'ring', { ...p.body.translation(), strength: 1, pitch: 1.4 });
    if (game.held === p) return;
    e.rt.selfMoving = game.time; // a magnet lets go of it
    s.hop -= dt;
    if (s.hop > 0) return;
    s.hop = HOP;
    rattle(game, e);
  },

  /** Not idle while it counts down or rings. */
  idle: (game, e) => !(e.state.t > 0) && !(e.state.ring > 0),

  buildPoke(game, e, part, p) { this.poke!(game, e, part, p); },

  poke(game, e) {
    const s = e.state;
    if (s.ring > 0) s.ring = 0;
    else s.t = Math.min(MAX_SET, s.t + STEP_SET);
    sfx('click', { ...e.parts[0].body.translation(), pitch: 1.5 });
    void game;
    return true;
  },

  render(game, e) {
    const { body, dial } = e.rt.sprites as { body: Sprite; dial: Sprite };
    const ringing = e.state.ring > 0;
    // Winding turns the dial on; it turns back to its mark at the pointer as it runs down.
    dial.rotation = (e.state.t / MAX_SET) * Math.PI * 2 + (ringing ? 0.12 * Math.sin(game.time * 80) : 0);
    body.x = dial.x = ringing ? 0.015 * Math.sin(game.time * 100) : 0;
  },
});

/** Things near the timer, but not the timer itself, string, or what can't move. */
function near(game: Game, e: Entity, r: number) {
  const c = e.parts[0].body.translation();
  return game.inBox(c, { x: r, y: r }).filter(({ entity, part }) => entity !== e && part.tag !== 'rope' && part !== game.held && part.body.isDynamic());
}

/** The first ring: it jumps, and shoves what is around it away. */
function jump(game: Game, e: Entity) {
  const p = e.parts[0], m = p.body.mass(), c = p.body.translation();
  p.body.applyImpulse({ x: m * (game.random() - 0.5), y: -m * 3.5 }, true);
  for (const { part } of near(game, e, JUMP)) {
    const t = part.body.translation(), dx = t.x - c.x, d = Math.hypot(dx, t.y - c.y);
    if (d > JUMP) continue;
    const k = Math.min(part.body.mass(), 0.6) * (1 - 0.5 * d / JUMP);
    part.body.applyImpulse({ x: Math.sign(dx || 1) * k * 2.2, y: -k * 0.6 }, true);
  }
}

/** One rattle while ringing: a little hop and wobble, and a jolt for everything it touches. */
function rattle(game: Game, e: Entity) {
  const p = e.parts[0], m = p.body.mass(), n = game.random() * 2 - 1;
  p.body.applyImpulse({ x: m * n * 0.35, y: -m * 0.7 }, true);
  // A wobble that always comes back to upright.
  const a = wrap(p.body.rotation());
  p.body.setAngvel(-a * 6 + n * 2, true);
  const hits = new Set<Part>();
  game.touching(p, ({ part }) => { if (part.body.isDynamic() && part.tag !== 'rope') hits.add(part); });
  const c = p.body.translation();
  for (const q of hits) {
    const k = Math.min(q.body.mass(), 0.5);
    q.body.applyImpulse({ x: Math.sign(q.body.translation().x - c.x) * k * 0.6, y: -k * 0.8 }, true);
  }
}
