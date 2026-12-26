// Lighter: a tap flicks its wheel and a small flame stands on top for FLAME seconds: it lights
// candles, paper, fuses (dynamite, rockets) and string, pops popcorn bags and balloons, and glows.
// A machine flicks it too: something hitting its wheel end (a marble dropped on it, a toppling
// domino, a hammer) or a click (remote, doorbell, clapper: it is an appliance, if not an electric
// one). Wind blows the flame out, so does a tap while it burns; a leaf blower's jet instead flares it
// into a blowtorch: a long tongue of hot air along the jet. Unlit and hot (a running toaster, a
// microwave, a fire), it bursts with a bang and a flash of flame that lights what is around it.
import RAPIER from '@dimforge/rapier2d-deterministic-compat';
import type { Sprite } from 'pixi.js';
import { Entity, Game, OBJ_GROUPS, register, Vec, Wind } from '../game';
import { hum, sfx } from '../sound';
import { inCone } from '../systems';
import { partView, sprite } from '../view';

const W = 0.32, H = 0.64;
/** Where the flame stands (part frame), and the wheel's middle, where a hit flicks it. */
const FLAME = { x: -0.03, y: -0.33 }, WHEEL = { x: 0.08, y: -0.2 }, WHEEL_R = 0.2, WHEEL_HIT = 1.5;
/** Seconds a flick burns. */
const FLAME_TIME = 8;
/** Unlit, it bursts this hot (°C); the flash then reaches this far and shoves things. */
const BURST_T = 90, BURST_R = 1.1;
/** Let go this close beside a candle (centre to centre), it stands CLOSE beside it. */
const NEAR = 1.1, CLOSE = 0.41;
/** A blowtorch: hot air (°C) TORCH units along the jet from the flame. */
const TORCH_T = 900, TORCH = 2.5;

register({
  kind: 'lighter',
  gives: ['fire', 'heat', 'light', 'sound'],
  takes: ['switch', 'push', 'heat'],
  appliance: true,
  upright: true,
  material: { heatRate: 0.4, sound: 'wood' },

  create(game, e, x, y) {
    const view = partView('lighter', W, H);
    const flame = sprite('flame', 0.24, 0.36, FLAME.x, FLAME.y + 0.02);
    flame.anchor.set(0.5, 0.85);
    (flame as any).isFlame = true;
    view.addChild(flame);
    e.rt.flame = flame;
    game.addPart(e, x, y, 0, [
      RAPIER.ColliderDesc.roundCuboid(W / 2 - 0.03, H / 2 - 0.03, 0.03).setDensity(1.2).setFriction(0.7).setRestitution(0.1).setCollisionGroups(OBJ_GROUPS),
    ], view);
    e.state.lit ??= false;
    e.state.left ??= FLAME_TIME;
  },

  update(game, e, dt) {
    const s = e.state, p = e.parts[0], f = game.localToWorld(p, FLAME);
    if (e.rt.wasHeld && game.held !== p) besideCandle(game, e);
    e.rt.wasHeld = game.held === p;
    e.rt.torch = s.lit ? blower(game, f) : undefined;
    if (s.lit) {
      s.left -= dt;
      if (s.left <= 0 || (game.windAt(f) > 3 && !e.rt.torch)) out(game, e);
      else if (e.rt.torch) hum(`lighter:${e.id}`, 'fire', { ...f, strength: 0.7 });
    } else if (p.T > BURST_T) burst(game, e);
  },

  emitters(game, e) {
    if (!e.state.lit) return [];
    const f = game.localToWorld(e.parts[0], FLAME);
    return [{ x: f.x, y: f.y, T: 800, r: 1.2, part: e.parts[0] }];
  },

  winds(game, e) {
    const f = game.localToWorld(e.parts[0], FLAME), w = e.state.lit && (e.rt.torch as Wind | undefined);
    return w ? [{ x: f.x, y: f.y, dx: w.dx, dy: w.dy, len: TORCH, width: 0.5, strength: 3, hot: TORCH_T, from: e }] : [];
  },

  lights(game, e) {
    if (!e.state.lit) return [];
    const f = game.localToWorld(e.parts[0], FLAME);
    return [{ x: f.x, y: f.y, strength: 0.4, r: 1.5, from: e }];
  },

  released(game, e) { besideCandle(game, e); },

  buildPoke(game, e) { e.state.lit = !e.state.lit; e.state.left = FLAME_TIME; void game; },

  poke(game, e) {
    if (e.state.lit) out(game, e);
    else flick(game, e);
    return true;
  },

  hit(game, e, part, at, speed) {
    const q = game.worldToLocal(part, at);
    if (speed < WHEEL_HIT || Math.hypot(q.x - WHEEL.x, q.y - WHEEL.y) > WHEEL_R) return;
    flick(game, e);
  },

  render(game, e) {
    const fl = e.rt.flame as Sprite, s = e.state;
    fl.visible = s.lit;
    // Smaller as it runs out, flickering, always pointing up.
    const k = 0.7 + 0.3 * Math.max(0, s.left) / FLAME_TIME;
    fl.width = 0.24 * k;
    fl.height = 0.36 * k * (1 + 0.15 * Math.sin(game.time * 25 + e.id));
    fl.rotation = -e.parts[0].body.rotation();
    // A blowtorch: long, along the jet.
    const w = s.lit && (e.rt.torch as Wind | undefined);
    if (w) { fl.height *= 2.5; fl.rotation += Math.atan2(w.dx, -w.dy); }
  },
});

/**
 * Hidden guide: let go standing beside a candle (within NEAR of it), it moves up close to it, so
 * its flame reaches the wick.
 */
function besideCandle(game: Game, e: Entity) {
  const p = e.parts[0], t = p.body.translation();
  if (Math.cos(p.body.rotation()) < 0.8) return;
  for (const c of game.entities.values()) {
    if (c.def.kind !== 'candle' || c.removed) continue;
    const ct = c.parts[0].body.translation(), dx = t.x - ct.x;
    // Its bottom about level with the candle's.
    if (Math.abs(dx) > NEAR || Math.abs(t.y + H / 2 - (ct.y + 0.5)) > 0.5) continue;
    p.body.setTranslation({ x: ct.x + (dx < 0 ? -1 : 1) * CLOSE, y: t.y }, true);
    game.resetMotion(p);
    game.world.propagateModifiedBodyPositionsToColliders();
    return;
  }
}

/** The leaf blower jet blowing at the flame at f, if any. */
function blower(game: Game, f: Vec): Wind | undefined {
  return game.winds.find((w) => w.from?.def.kind === 'leafblower' && inCone(w, f) > 0);
}

function flick(game: Game, e: Entity) {
  const f = game.localToWorld(e.parts[0], FLAME);
  sfx('strike', { ...f, strength: 0.7, pitch: 1.3 });
  game.fx('sparks', f.x, f.y);
  if (e.state.lit) return;
  e.state.lit = true;
  e.state.left = FLAME_TIME;
}

function out(game: Game, e: Entity) {
  e.state.lit = false;
  const f = game.localToWorld(e.parts[0], FLAME);
  game.fx('smoke', f.x, f.y - 0.1);
  sfx('puff', { ...f, strength: 0.5 });
}

/** BANG: a flash of flame that sets what burns around it alight and shoves things away; it is gone. */
function burst(game: Game, e: Entity) {
  const c = e.parts[0].body.translation();
  sfx('bang', { x: c.x, y: c.y, strength: 0.8 });
  game.fx('bang', c.x, c.y);
  game.fx('sparks', c.x, c.y - 0.2);
  game.remove(e);
  for (const o of game.entities.values()) {
    if (o.def.kind === 'stroke') continue;
    for (const p of o.parts) {
      if (p.removed) continue;
      const t = p.body.translation(), dx = t.x - c.x, dy = t.y - c.y, d = Math.hypot(dx, dy);
      if (d > BURST_R) continue;
      const fl = o.def.material.flammable;
      if (fl) p.T = Math.max(p.T, fl.ignite + 10);
      if (!p.body.isDynamic()) continue;
      const k = Math.min(p.body.mass(), 0.5) * 3 * (1 - d / BURST_R);
      p.body.applyImpulse({ x: (dx / (d || 1)) * k, y: (dy / (d || 1)) * k - k }, true);
    }
  }
}
