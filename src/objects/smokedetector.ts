// Smoke detector: hangs on the wall where it is let go (no tack needed; drag it to move it). Smoke
// rising from below reaches it after a moment (game.smoke: burning things, burnt toast, a dynamite
// cloud, a smouldering vacuum bag; a candle or a lit lighter alone make none), and enough of it
// sets it off: it beeps, loud (the clapper hears it, once per alarm), and shakes, jolting what
// touches it or stands right by it. It goes on until the smoke has cleared for a few seconds. A tap
// while it beeps hushes it for a while; a tap while it is quiet is its test button: a short alarm.
import RAPIER from '@dimforge/rapier2d-deterministic-compat';
import type { Sprite } from 'pixi.js';
import { Entity, G_OBJ, Game, groups, Part, register } from '../game';
import { hum, sfx } from '../sound';
import { partView, sprite } from '../view';

const D = 0.7, R = 0.33;
const LED = { x: 0.18, y: -0.15 };
/** Smoke rises at RISE units/s and reaches it from up to REACH below, in a plume widening as it rises. */
const RISE = 1.5, REACH = 4;
/** Smoke puffs that have reached it, fading at DECAY per second; at ALARM puffs it goes off. */
const DECAY = 0.6, ALARM = 3;
/** It beeps HOLD s past the last smoke; a test beeps TEST s, a hush lasts HUSH s. */
const HOLD = 3, TEST = 1.5, HUSH = 10;
/** While beeping it jolts what is within SHAKE_R of it every SHAKE_EVERY s. */
const SHAKE_R = 0.25, SHAKE_EVERY = 0.2;

register({
  kind: 'smokedetector',
  gives: ['sound', 'shake'],
  takes: ['fire', 'heat'],
  upright: true,
  material: { flammable: { ignite: 300, burnTime: 6 }, heatRate: 0.3, sound: 'wood' },

  create(game, e, x, y) {
    const view = partView('smokedetector', D, D);
    const led = sprite('smokedetector_led', 0.11, 0.11, LED.x, LED.y);
    view.addChild(led);
    e.rt.led = led;
    const p = game.addPart(e, x, y, 0, [
      // It meets nothing: on the wall, things pass in front of it (taps still find it).
      RAPIER.ColliderDesc.ball(R).setDensity(1).setFriction(0.6).setCollisionGroups(groups(G_OBJ, 0)),
    ], view);
    p.body.setBodyType(RAPIER.RigidBodyType.Fixed, true);
    // On the wall, behind what is in front of it.
    e.view.zIndex = -1;
    e.state.smoke ??= 0;
    e.state.alarm ??= 0;
    e.state.hush ??= 0;
  },

  // Let go anywhere, it stays there, on the wall.
  released() { return true; },

  update(game, e, dt) {
    const p = e.parts[0], s = e.state;
    if (p.removed) return;
    // Carried in a running world it follows the finger; let go, it is fixed to the wall again.
    const held = game.held === p;
    if (held !== p.body.isDynamic()) p.body.setBodyType(held ? RAPIER.RigidBodyType.Dynamic : RAPIER.RigidBodyType.Fixed, true);
    if (held) { p.body.setRotation(0, true); p.body.setAngvel(0, true); }
    const c = p.body.translation();
    s.smoke = Math.max(0, s.smoke + smelt(game, c.x, c.y, dt) - DECAY * dt);
    s.hush = Math.max(0, s.hush - dt);
    if (s.smoke >= ALARM && s.hush <= 0) s.alarm = Math.max(s.alarm, HOLD);
    if (s.alarm <= 0) return;
    s.alarm -= dt;
    hum(`smokedetector:${e.id}`, 'beep', { x: c.x, y: c.y });
    e.rt.shake = (e.rt.shake ?? 0) - dt;
    if (e.rt.shake <= 0) { e.rt.shake = SHAKE_EVERY; jolt(game, e); }
  },

  /** Not idle while it beeps or is hushed, or smoke it smelt still fades (enough left sets it off once a hush ends). */
  idle: (game, e) => e.state.alarm <= 0 && e.state.hush <= 0 && e.state.smoke === 0,

  poke(game, e) {
    const s = e.state, c = e.parts[0].body.translation();
    sfx('button', { x: c.x, y: c.y });
    if (s.alarm > 0) { s.alarm = 0; s.hush = HUSH; s.smoke = 0; }
    else { s.hush = 0; s.alarm = TEST; }
    return true;
  },

  render(game, e) {
    const s = e.state, v = e.parts[0].view;
    // Blinks while beeping, and the whole thing rattles on the wall.
    (e.rt.led as Sprite).visible = s.alarm > 0 && Math.floor(game.time * 6) % 2 === 0;
    if (s.alarm > 0) { v.position.x += Math.sin(game.time * 90) * 0.025; v.rotation += Math.sin(game.time * 70) * 0.05; }
  },
});

/** How many smoke puffs reach (x, y) during this step: those below it, risen up to it just now. */
function smelt(game: Game, x: number, y: number, dt: number) {
  let n = 0;
  for (const q of game.smoke) {
    const rise = q.y - y;
    if (rise < -R || rise > REACH || Math.abs(q.x - x) > R + 0.4 + 0.25 * Math.max(0, rise)) continue;
    const at = q.t + Math.max(0, rise) / RISE;
    if (at >= game.time - dt && at < game.time) n++;
  }
  return n;
}

/** A hop and a push away for what touches it or stands right by it. */
function jolt(game: Game, e: Entity) {
  const c = e.parts[0].body.translation();
  for (const o of game.entities.values()) {
    if (o === e || o.removed || o.def.kind === 'stroke') continue;
    for (const p of o.parts) {
      if (p.removed || p.tag === 'rope' || game.held === p || !p.body.isDynamic() || !near(e.parts[0], p)) continue;
      const t = p.body.translation(), k = Math.min(p.body.mass(), 0.5), side = Math.sign(t.x - c.x) || 1;
      p.body.applyImpulseAtPoint({ x: side * k * 0.35, y: -k * 0.35 }, { x: t.x, y: t.y - 0.35 }, true);
    }
  }
}

function near(d: Part, p: Part) {
  const a = d.body.collider(0);
  for (let j = 0; j < p.body.numColliders(); j++) {
    const b = p.body.collider(j);
    if (!b.isSensor() && a.contactCollider(b, SHAKE_R)) return true;
  }
  return false;
}
