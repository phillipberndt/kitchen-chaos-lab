// Bubble wrap: a flat plastic sheet with a row of air bubbles on top. A bubble pops where something
// presses on it (a marble rolling across pops a trail, a standing domino is too light) or lands on
// it, with a small snap; a row popping at once under a slammed book or a dropped sandbag is a
// crackling volley loud enough for the clapper. Anything sharp (a cactus, scissors, a shard) pops
// every bubble it touches, however light. Whatever lands on whole bubbles comes down softly (an
// egg or a teacup survives the fall); popped, the sheet cushions nothing. Heat pops the bubbles one
// after another, a flame burns the plastic. A tap pops the bubble under the finger.
import RAPIER from '@dimforge/rapier2d-deterministic-compat';
import type { Sprite } from 'pixi.js';
import { Entity, Game, GRAVITY, OBJ_GROUPS, Part, register, rot, STEP, Vec } from '../game';
import { sfx } from '../sound';
import { partView, sprite, tex } from '../view';

/**
 * The sheet (half thickness) and its bubbles: how many, how far apart, the tops (part frame). One
 * flat collider up to the tops, so things roll across smoothly and press one bubble after another.
 */
const W = 1.6, HALF = 0.05, N = 8, GAP = 0.2, TOP = -HALF - 0.06;
const bx = (i: number) => (i - (N - 1) / 2) * GAP;
/** A bubble pops under more than PRESS mass units (a marble, not a domino). */
const PRESS = 0.25;
/** Whole bubbles take this share of a landing's speed away, if it comes down faster than MIN units/s. */
const CUSHION = 0.35, MIN = 2.5;
/** Hotter than HOT °C, a bubble pops every POP_EVERY seconds. */
const HOT = 90, POP_EVERY = 0.15;
/** This many popping in one step is a volley (a loud sound). */
const VOLLEY = 3;

register({
  kind: 'bubblewrap',
  gives: ['sound', 'cushion'],
  takes: ['weight', 'roll', 'sharp', 'heat'],
  material: { flammable: { ignite: 250, burnTime: 3 }, heatRate: 0.5, sound: 'soft' },

  create(game, e, x, y) {
    e.state.popped ??= new Array(N).fill(false);
    const view = partView('bubblewrap', W, 2 * HALF);
    const sprites: Sprite[] = [];
    for (let i = 0; i < N; i++) {
      const s = sprite(e.state.popped[i] ? 'bubble_popped' : 'bubble', 0.18, 0.11, bx(i), -HALF - 0.04);
      view.addChildAt(s, 0);
      sprites.push(s);
    }
    e.rt.sprites = sprites;
    const p = game.addPart(e, x, y, 0, [
      RAPIER.ColliderDesc.cuboid(W / 2, (HALF - TOP) / 2).setTranslation(0, (HALF + TOP) / 2).setDensity(0.6).setFriction(0.8).setCollisionGroups(OBJ_GROUPS),
    ], view);
    // What is about to land: a slab just above the bubbles.
    e.rt.zone = game.world.createCollider(RAPIER.ColliderDesc.cuboid(W / 2, 0.25).setTranslation(0, TOP - 0.25).setSensor(true), p.body);
    e.rt.heatT = 0;
  },

  update(game, e, dt) {
    const p = e.parts[0], s = e.state;
    if (p.removed) return;
    const pop = new Set<number>();
    cushion(game, e, pop);
    pressed(game, e, pop);
    // Heat: the air expands, one bubble after another.
    e.rt.heatT = p.T > HOT ? e.rt.heatT + dt : 0;
    if (e.rt.heatT >= POP_EVERY) {
      e.rt.heatT = 0;
      const left = whole(e);
      if (left.length) pop.add(left[Math.floor(game.random() * left.length)]);
    }
    for (const i of pop) if (s.popped[i]) pop.delete(i);
    if (!pop.size) return;
    const at = [...pop].map((i) => game.localToWorld(p, { x: bx(i), y: TOP }));
    for (const i of pop) s.popped[i] = true;
    if (pop.size >= VOLLEY) {
      const c = at.reduce((a, b) => ({ x: a.x + b.x / at.length, y: a.y + b.y / at.length }), { x: 0, y: 0 });
      sfx('bubbles', c);
    } else for (const a of at) sfx('bubble', { ...a, pitch: 0.85 + 0.3 * game.random() });
  },

  /** Not idle while heat pops its bubbles one after another. */
  idle: (game, e) => !(e.parts[0].T > HOT && whole(e).length > 0),

  // A tap pops the whole bubble nearest the finger.
  poke(game, e, part, at) {
    const x = game.worldToLocal(part, at).x, left = whole(e);
    if (!left.length) return false;
    const i = left.reduce((a, b) => (Math.abs(bx(b) - x) < Math.abs(bx(a) - x) ? b : a));
    e.state.popped[i] = true;
    sfx('bubble', { ...game.localToWorld(part, { x: bx(i), y: TOP }), pitch: 0.85 + 0.3 * game.random() });
    return true;
  },

  render(game, e) {
    const sprites: Sprite[] = e.rt.sprites;
    e.state.popped.forEach((gone: boolean, i: number) => {
      const name = gone ? 'bubble_popped' : 'bubble';
      if ((sprites[i] as any).shown !== name) { sprites[i].texture = tex(name); (sprites[i] as any).shown = name; }
    });
    void game;
  },
});

/**
 * Things about to land on whole bubbles, before they touch (as the trampoline does: a landing the
 * solver has already stopped can't be softened): they slow down, are marked `rt.cushioned` so an
 * egg or a teacup doesn't break, and the bubbles under them pop.
 */
function cushion(game: Game, e: Entity, pop: Set<number>) {
  const p = e.parts[0], up = rot(p.body.rotation(), { x: 0, y: -1 }), base = p.body.linvel();
  const done = new Set<Entity>();
  for (const { entity, part } of game.inSensor(e.rt.zone)) {
    if (entity === e || done.has(entity) || part.removed || part.tag === 'rope') continue;
    if (game.held && entity.parts.includes(game.held)) continue;
    const v = part.body.linvel(), toward = -((v.x - base.x) * up.x + (v.y - base.y) * up.y);
    if (toward < MIN) continue;
    const under = bubblesUnder(game, e, part, toward * STEP * 1.5 + 0.02);
    if (!under.length) continue;
    done.add(entity);
    for (const i of under) pop.add(i);
    entity.rt.cushioned = game.time;
    for (const q of entity.parts) {
      if (q.removed) continue;
      const qv = q.body.linvel(), n = (qv.x - base.x) * up.x + (qv.y - base.y) * up.y;
      q.body.setLinvel({ x: qv.x - up.x * n * (1 - CUSHION), y: qv.y - up.y * n * (1 - CUSHION) }, true);
    }
  }
}

const whole = (e: Entity) => (e.state.popped as boolean[]).flatMap((gone, i) => gone ? [] : [i]);

/** Whole bubbles whose tops are within `reach` of part q's shape. */
function bubblesUnder(game: Game, e: Entity, q: Part, reach: number) {
  const p = e.parts[0];
  return whole(e).filter((i) => {
    const top: Vec = game.localToWorld(p, { x: bx(i), y: TOP });
    for (let k = 0; k < q.body.numColliders(); k++) {
      const o = q.body.collider(k);
      if (o.isSensor()) continue;
      const pr = o.projectPoint(top, false);
      if (pr && (pr.isInside || Math.hypot(pr.point.x - top.x, pr.point.y - top.y) < reach)) return true;
    }
    return false;
  });
}

/**
 * Bubbles pressed down: whatever rests on the top with more than PRESS of weight, two steps running
 * (the jolt of being set down doesn't count), pops the bubbles under where it touches (a book across
 * them all of them), anything sharp every one it touches.
 */
function pressed(game: Game, e: Entity, pop: Set<number>) {
  const c = e.parts[0].body.collider(0), top = TOP - (HALF + TOP) / 2;
  const last: Map<number, number> = e.rt.press ?? new Map(), now = new Map<number, number>();
  e.rt.press = now;
  game.world.contactPairsWith(c, (o) => {
    const info = game.info(o);
    if (!info || info.entity === e) return;
    game.world.contactPair(c, o, (m, flipped) => {
      let sum = 0, lo = Infinity, hi = -Infinity;
      for (let k = 0; k < m.numContacts(); k++) {
        const q = flipped ? m.localContactPoint2(k) : m.localContactPoint1(k);
        if (!q || q.y > top + 0.02) continue; // its sides and bottom
        sum += m.contactImpulse(k);
        lo = Math.min(lo, q.x); hi = Math.max(hi, q.x);
      }
      if (lo > hi) return;
      const w = sum / (STEP * GRAVITY);
      now.set(o.handle, w);
      if (Math.min(w, last.get(o.handle) ?? 0) <= PRESS && !info.entity.def.material.sharp) return;
      for (let i = 0; i < N; i++) if (bx(i) >= lo - GAP / 2 && bx(i) < hi + GAP / 2) pop.add(i);
    });
  });
}
