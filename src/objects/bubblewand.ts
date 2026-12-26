// Bubble wand: a soap bottle with its wand standing in it. Wind blowing through the ring (a fan, the
// bellows, a leaf blower, a hair dryer) blows soap bubbles out of it, more the stronger it blows.
// Bubbles drift with the wind and rise slowly (fast over heat); they pop with a tiny plip on
// anything sharp (a cactus, a nail, a tack, shards), in heat or fire, and when they hit something
// fast. One drifting gently onto something sits there a moment, then pops. Bubbles are no bodies,
// they push nothing; at most MAX at a time per wand.
import RAPIER from '@dimforge/rapier2d-deterministic-compat';
import { Sprite } from 'pixi.js';
import { Entity, Game, OBJ_GROUPS, register } from '../game';
import { sfx } from '../sound';
import { heatAt, hotWindAt, inCone } from '../systems';
import { partView, sprite, WORLD } from '../view';

const W = 0.4, H = 1.1;
/** The ring's center (part frame). */
const RING = { x: 0, y: -0.38 };
/** Bubbles at once; wind (strength in the ring) it takes to blow them, bubbles per second per unit of it and at most. */
const MAX = 16, BLOW = 1.5, PER = 0.4, RATE = 10;
/** How much of the wind's strength a bubble drifts at (units/s), how fast it rises, how fast it follows the air. */
const AIR = 0.25, RISE = 0.3, FOLLOW = 3;
/** It pops hitting something faster than HIT units/s, in more heat than HOT; seconds it lives at most; seconds a popped one shows. */
const HIT = 1.5, HOT = 40, LIFE = 8, POP_T = 0.12;

interface Bubble { x: number; y: number; vx: number; vy: number; r: number; age: number; life: number; rest: boolean; pop: number; gone?: boolean; s: Sprite }

register({
  kind: 'bubblewand',
  gives: ['bubbles'],
  takes: ['wind'],
  upright: true,
  material: { flammable: { ignite: 300, burnTime: 6 }, heatRate: 0.3, sound: 'soft' },

  create(game, e, x, y) {
    const box = (hx: number, hy: number, cx: number, cy: number, d: number) =>
      RAPIER.ColliderDesc.roundCuboid(hx - 0.03, hy - 0.03, 0.03).setTranslation(cx, cy).setDensity(d).setFriction(0.8).setCollisionGroups(OBJ_GROUPS);
    game.addPart(e, x, y, 0, [
      box(0.17, 0.22, 0, 0.32, 6), box(0.04, 0.19, 0, -0.05, 0.3),
      RAPIER.ColliderDesc.ball(0.16).setTranslation(RING.x, RING.y).setDensity(0.3).setFriction(0.8).setCollisionGroups(OBJ_GROUPS),
    ], partView('bubblewand', W, H));
    e.rt.bubbles = [];
    e.rt.acc = 0;
  },

  update(game, e, dt) {
    const list = e.rt.bubbles as Bubble[], p = e.parts[0];
    // Wind through the ring blows new ones.
    const ring = game.localToWorld(p, RING), air = airAt(game, ring), s = game.windAt(ring);
    e.rt.acc = s > BLOW ? e.rt.acc + dt * Math.min(RATE, s * PER) : 0;
    for (; e.rt.acc >= 1; e.rt.acc--) {
      if (list.length >= MAX) continue;
      const v = Math.hypot(air.x, air.y) || 1, r = 0.07 + 0.07 * game.random();
      const b: Bubble = {
        x: ring.x + air.x / v * 0.2, y: ring.y + air.y / v * 0.2, vx: air.x + (game.random() - 0.5) * 0.6, vy: air.y + (game.random() - 0.5) * 0.6,
        r, age: 0, life: LIFE * (0.6 + 0.4 * game.random()), rest: false, pop: 0, s: sprite('soapbubble', 2 * r, 2 * r),
      };
      b.s.alpha = 0.6;
      b.s.zIndex = 2;
      e.view.addChild(b.s);
      list.push(b);
    }
    for (const b of list) {
      b.age += dt;
      if (b.pop > 0) { b.pop -= dt; b.gone = b.pop <= 0; continue; }
      if (b.age > b.life) { pop(game, e, b); continue; }
      if (!b.rest) {
        const a = airAt(game, b), h = heatAt(game, b.x, b.y) + hotWindAt(game, b), k = Math.min(1, FOLLOW * dt);
        if (h > HOT) { pop(game, e, b); continue; }
        b.vx += (a.x + Math.sin(b.age * 3 + b.life * 7) * 0.15 - b.vx) * k;
        b.vy += (a.y - RISE * (1 + h / 10) - b.vy) * k;
        b.x += b.vx * dt;
        b.y += b.vy * dt;
      }
      const t = touching(game, e, b);
      if (t === 'sharp' || t === 'hot') pop(game, e, b);
      else if (t && !b.rest) {
        if (Math.hypot(b.vx, b.vy) > HIT) pop(game, e, b);
        else { b.rest = true; b.life = Math.min(b.life, b.age + 0.5 + 1.5 * game.random()); }
      } else if (!t) b.rest = false;
    }
    for (const b of list) if (b.gone) b.s.destroy();
    e.rt.bubbles = list.filter((b) => !b.gone);
  },

  /** Not idle while bubbles are about (they drift, wobble and pop). */
  idle: (game, e) => !(e.rt.bubbles as Bubble[]).length,

  render(game, e) {
    for (const b of e.rt.bubbles as Bubble[]) {
      // Wobbling; popping, it swells and fades.
      const popping = b.pop > 0, w = popping ? 1.4 - b.pop / POP_T * 0.4 : 1 + 0.06 * Math.sin(b.age * 9 + b.life);
      b.s.position.set(b.x, b.y);
      b.s.width = 2 * b.r * w;
      b.s.height = 2 * b.r * (popping ? w : 2 - w);
      b.s.alpha = popping ? 0.6 * b.pop / POP_T : 0.6;
    }
    void game;
  },
});

/** The air's velocity at p: the winds there, scaled down. */
function airAt(game: Game, p: { x: number; y: number }) {
  const a = { x: 0, y: 0 };
  for (const w of game.winds) { const f = w.strength * inCone(w, p) * AIR; a.x += w.dx * f; a.y += w.dy * f; }
  return a;
}

/** What bubble b touches: something sharp (a tack too), something burning, anything else, or nothing. */
function touching(game: Game, e: Entity, b: Bubble): 'sharp' | 'hot' | 'solid' | null {
  // A tack's sprite stands up from where it is stuck in.
  for (const pin of game.pins) if (Math.hypot(pin.world.x - b.x, pin.world.y - 0.13 - b.y) < b.r + 0.13) return 'sharp';
  let out: 'sharp' | 'hot' | 'solid' | null = b.y + b.r > WORLD.floor || Math.abs(b.x) + b.r > WORLD.wall ? 'solid' : null;
  for (const i of game.inBox(b, { x: b.r, y: b.r })) {
    if (i.entity === e && b.age < 0.5) continue;
    for (let k = 0; k < i.part.body.numColliders(); k++) {
      const c = i.part.body.collider(k);
      if (c.isSensor()) continue;
      const pr = c.projectPoint(b, false);
      if (!pr || (!pr.isInside && Math.hypot(pr.point.x - b.x, pr.point.y - b.y) > b.r)) continue;
      if (i.entity.def.material.sharp) return 'sharp';
      if (i.part.burn > 0) out = 'hot';
      else out ??= 'solid';
    }
  }
  return out;
}

/** Pops every bubble within r of p (a pencil's point). */
export function popBubbles(game: Game, p: { x: number; y: number }, r: number) {
  for (const e of game.entities.values()) {
    if (e.def.kind !== 'bubblewand') continue;
    for (const b of e.rt.bubbles as Bubble[]) if (b.pop <= 0 && Math.hypot(b.x - p.x, b.y - p.y) < b.r + r) pop(game, e, b);
  }
}

function pop(game: Game, e: Entity, b: Bubble) {
  b.pop = POP_T;
  sfx('bubble', { x: b.x, y: b.y, pitch: 1.6 + 0.5 * game.random(), strength: 0.35 });
}
