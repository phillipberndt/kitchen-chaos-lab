// Building blocks: chunky wooden toy blocks (three cubes, an arch, a triangle roof).
//
// They come as one set, packed together like in the box: carry it about whole. The moment it lands
// (or something runs into it, wind catches it, it burns, or you tap it) it comes apart into loose
// blocks that tumble a little apart.
//
// Loose blocks are grippy (high friction, hardly any bounce), so towers stand; something running
// into a tower sideways (a rolling lid, a marble, a toy car, a falling domino) tips the blocks above
// the hit away from it, so it goes over in one heap. Wind blows towers over. Wood: they burn.
// Hidden guide: a block let go roughly above another block (or above two side by side, for a
// bridge) sits down squarely on top of it, level, at rest; cubes keep their quarter turn, the arch
// and the roof come down the right way up.
import RAPIER from '@dimforge/rapier2d-deterministic-compat';
import { Container } from 'pixi.js';
import { Entity, G_OBJ, G_STATIC, Game, OBJ_GROUPS, Part, groups, register, wrap } from '../game';
import { sfx } from '../sound';
import { partView, sprite } from '../view';

type Shape = 'cube' | 'arch' | 'tri';
/** Half width and half height of each shape's bounding box (its body sits at the box's middle). */
const HALF: Record<Shape, { x: number; y: number }> = { cube: { x: 0.2, y: 0.2 }, arch: { x: 0.4, y: 0.3 }, tri: { x: 0.2, y: 0.175 } };
const SPRITE: Record<Shape, string> = { cube: 'block_cube', arch: 'block_arch', tri: 'block_tri' };
const DENSITY = 0.8, FRICTION = 1.2, RESTITUTION = 0.02;
/** The arch's opening: legs LEG wide, top bar TOP thick (a 0.44 × 0.44 opening). */
const LEG = 0.18, TOP = 0.16;

/** What is in the set, and where (set-local; the arch has a cube tucked under it). */
const SET: { shape: Shape; color?: string; x: number; y: number }[] = [
  { shape: 'arch', x: -0.2, y: 0.1 },
  { shape: 'cube', color: 'yellow', x: -0.2, y: 0.2 },
  { shape: 'cube', color: 'red', x: 0.4, y: 0.2 },
  { shape: 'cube', color: 'blue', x: 0.4, y: -0.2 },
  { shape: 'tri', x: -0.2, y: -0.375 },
];

/** Colliders of one block, relative to (cx, cy). */
function shapeColliders(shape: Shape, cx: number, cy: number, density = DENSITY): RAPIER.ColliderDesc[] {
  const d = (c: RAPIER.ColliderDesc) => c.setDensity(density).setFriction(FRICTION).setRestitution(RESTITUTION).setCollisionGroups(OBJ_GROUPS);
  if (shape === 'cube') return [d(RAPIER.ColliderDesc.cuboid(0.2, 0.2).setTranslation(cx, cy))];
  if (shape === 'tri') return [d(RAPIER.ColliderDesc.convexHull(new Float32Array([-0.2 + cx, 0.175 + cy, 0.2 + cx, 0.175 + cy, cx, -0.175 + cy]))!)];
  const legH = 0.6 - TOP;
  return [
    d(RAPIER.ColliderDesc.cuboid(0.4, TOP / 2).setTranslation(cx, cy - 0.3 + TOP / 2)),
    d(RAPIER.ColliderDesc.cuboid(LEG / 2, legH / 2).setTranslation(cx - 0.4 + LEG / 2, cy + 0.3 - legH / 2)),
    d(RAPIER.ColliderDesc.cuboid(LEG / 2, legH / 2).setTranslation(cx + 0.4 - LEG / 2, cy + 0.3 - legH / 2)),
  ];
}

const spriteName = (shape: Shape, color?: string) => shape === 'cube' ? `${SPRITE.cube}_${color ?? 'red'}` : SPRITE[shape];

/** Something moving into the set faster than this breaks it up; so does landing faster than LAND_V. */
const HIT_V = 0.8, LAND_V = 0.8, WIND = 2;

/**
 * Whether any object part is moving faster than HIT_V this step. Only a fast thing can break up a
 * set or knock a tower, so with nothing fast about, sets and blocks skip looking at their
 * surroundings (a resting heap then costs next to nothing). Worked out once per step.
 */
let fastCache: { world: unknown; time: number; any: boolean } | null = null;
function anyFast(game: Game) {
  if (fastCache && fastCache.world === game.world && fastCache.time === game.time) return fastCache.any;
  let any = false;
  for (const o of game.entities.values()) {
    if (o.removed) continue;
    for (const q of o.parts) {
      if (q.removed || q.body.isSleeping() || !q.body.isDynamic()) continue;
      const w = q.body.linvel();
      if (w.x * w.x + w.y * w.y > HIT_V * HIT_V) { any = true; break; }
    }
    if (any) break;
  }
  fastCache = { world: game.world, time: game.time, any };
  return any;
}

register({
  kind: 'blocks',
  gives: ['push', 'stack'],
  takes: ['push', 'roll', 'wind'],
  material: { flammable: { ignite: 350, burnTime: 8 }, sound: 'wood' },

  create(game, e, x, y) {
    const cols = SET.flatMap((b) => shapeColliders(b.shape, b.x, b.y, DENSITY * 0.8));
    const view = new Container();
    for (const b of SET) view.addChild(sprite(spriteName(b.shape, b.color), 2 * HALF[b.shape].x, 2 * HALF[b.shape].y, b.x, b.y));
    game.addPart(e, x, y, 0, cols, view);
  },

  update(game, e) {
    const p = e.parts[0], v = p.body.linvel(), t = p.body.translation();
    const before = e.rt.vy ?? 0;
    e.rt.vy = v.y;
    if (game.held === p) { e.rt.near = undefined; return; }
    // Speeds of fast things near it last step: a hit slows the hitter down before it is seen.
    let hit = false;
    const prev: Map<Part, number> | undefined = e.rt.near;
    e.rt.near = undefined;
    if (prev || anyFast(game)) {
      const near = new Map<Part, number>();
      for (const { part } of game.inBox(t, { x: 1.2, y: 1.2 })) if (part !== p) { const w = part.body.linvel(), sp = Math.hypot(w.x, w.y); if (sp > HIT_V) near.set(part, sp); }
      if (near.size) e.rt.near = near;
      game.touching(p, ({ part }) => {
        const w = part.body.linvel();
        if (part !== game.held && Math.max(prev?.get(part) ?? 0, Math.hypot(w.x, w.y)) > HIT_V) hit = true;
      });
    }
    // (The floor is no object, so a landing is a fall that suddenly stops.)
    const landed = before > LAND_V && v.y < before * 0.5;
    if (landed || hit || p.burn > 0 || game.windAt(t) > WIND) split(game, e, landed ? Math.min(1, before / 6) : 0.3);
  },

  // Comes apart where it is.
  buildPoke(game, e) { split(game, e, 0); },
  poke(game, e) { split(game, e, 0.5); return true; },
});

/** The set comes apart into loose blocks, each where it sat in the set, tumbling a little apart. */
function split(game: Game, e: Entity, scatter: number) {
  const p = e.parts[0], a = p.body.rotation(), v = p.body.linvel(), w = p.body.angvel(), c = p.body.translation(), T = p.T, burn = p.burn;
  const spots = SET.map((b) => ({ b, at: game.localToWorld(p, { x: b.x, y: b.y }) }));
  game.remove(e);
  sfx('wood', { x: c.x, y: c.y, strength: 0.4 + 0.5 * scatter });
  spots.forEach(({ b, at }, i) => {
    const o = game.add('block', at.x, at.y, { shape: b.shape, color: b.color });
    const q = o.parts[0];
    q.body.setRotation(a, true);
    const dx = at.x - c.x;
    q.body.setLinvel({ x: v.x - w * (at.y - c.y) + scatter * (dx * 2 + (game.random() - 0.5) * 0.8), y: v.y + w * dx - scatter * game.random() * 1.2 }, true);
    q.body.setAngvel(w + scatter * (game.random() - 0.5) * 3, true);
    q.T = T;
    if (burn > 0 && i === 0) q.T = 400;
  });
}

register({
  kind: 'block',
  gives: ['push', 'stack'],
  takes: ['push', 'roll', 'wind'],
  dispensable: false,
  material: { flammable: { ignite: 350, burnTime: 8 }, sound: 'wood' },

  create(game, e, x, y) {
    e.state.shape ??= 'cube';
    const shape = e.state.shape as Shape, h = HALF[shape];
    game.addPart(e, x, y, 0, shapeColliders(shape, 0, 0), partView(spriteName(shape, e.state.color), 2 * h.x, 2 * h.y));
  },

  released(game, e) { stackOn(game, e); },

  update(game, e) {
    const p = e.parts[0], held = game.held === p;
    if (e.rt.wasHeld && !held) stackOn(game, e);
    e.rt.wasHeld = held;
    if (!held) knock(game, e);
  },
});

/** Hit sideways faster than this (relative speed), a block's tower leans away from the hit. */
const KNOCK_V = 1;

/**
 * Cartoon topple: something running into a block sideways (a marble, a domino, a rolling lid, a
 * block flying off another tower) tips the blocks stacked on it (and on those) away from the hit, the higher the
 * more, so the tower goes over in one heap instead of soaking the hit up by friction.
 */
function knock(game: Game, e: Entity) {
  const p = e.parts[0], t = p.body.translation(), v = p.body.linvel();
  // Velocities of what is near and fast over the last few steps: a hit takes a few steps to slow
  // the hitter down. Only fast things can knock, so with none about there is nothing to look at.
  const hist: Map<Part, { x: number; y: number }>[] = e.rt.hist ??= [];
  if (!anyFast(game) && hist.every((h) => h.size === 0)) { if (hist.length) hist.length = 0; return; }
  const near = new Map<Part, { x: number; y: number }>();
  for (const { part } of game.inBox(t, { x: 1, y: 1 })) if (part !== p) { const w = part.body.linvel(); if (Math.hypot(w.x, w.y) > KNOCK_V) near.set(part, { x: w.x, y: w.y }); }
  hist.unshift(near);
  if (hist.length > 4) hist.pop();
  if (game.time - (e.rt.knocked ?? -99) < 0.5) return;
  let hit: { dir: number; speed: number } | null = null;
  const hits = new Set<Part>();
  game.touching(p, ({ part }) => { if (part !== game.held) hits.add(part); });
  for (const q of hits) {
    let w = q.body.linvel() as { x: number; y: number };
    for (const h of hist.slice(1)) { const o = h.get(q); if (o && Math.abs(o.x) > Math.abs(w.x)) w = o; }
    const rx = w.x - v.x, dx = t.x - q.body.translation().x;
    // Coming at it sideways, towards it.
    if (Math.abs(rx) > KNOCK_V && Math.sign(rx) === Math.sign(dx) && Math.abs(rx) > Math.abs(w.y - v.y) && (!hit || Math.abs(rx) > hit.speed)) hit = { dir: Math.sign(rx), speed: Math.abs(rx) };
  }
  if (!hit) return;
  e.rt.knocked = game.time;
  const kick = Math.min(3, 0.9 + 0.45 * hit.speed);
  // The tower: blocks reached by going up from this one through blocks that touch.
  const tower = new Set<Entity>([e]), todo = [e];
  while (todo.length) {
    const c = todo.pop()!, cy = c.parts[0].body.translation().y;
    game.touching(c.parts[0], ({ entity, part }) => {
      if (entity.def.kind === 'block' && !tower.has(entity) && part !== game.held && part.body.translation().y < cy - 0.1) { tower.add(entity); todo.push(entity); }
    });
  }
  for (const o of tower) {
    if (o === e) continue;
    const q = o.parts[0], u = q.body.translation(), h = t.y - u.y;
    if (h < 0.15 || h > 3.5) continue;
    const w = q.body.linvel();
    q.body.setLinvel({ x: w.x + hit.dir * kick * Math.min(1.2, 0.4 + h / 1.4), y: w.y }, true);
    o.rt.knocked = game.time;
  }
}

const QUARTER = Math.PI / 2;

/** A loose block that can carry another: level enough, not the roof, not carried, not flying. */
function support(game: Game, o: Entity) {
  if (o.def.kind !== 'block' || o.removed || o.state.shape === 'tri') return null;
  const q = o.parts[0], a = q.body.rotation(), tilt = wrap(a - Math.round(a / QUARTER) * QUARTER);
  const v = q.body.linvel();
  if (q === game.held || Math.abs(tilt) > 0.2 || Math.hypot(v.x, v.y) > 1) return null;
  // Lying on its side, a cube is the same; the arch then stands 0.6 wide.
  const h = HALF[o.state.shape as Shape], side = Math.abs(Math.sin(a)) > 0.7;
  const half = side ? { x: h.y, y: h.x } : h, t = q.body.translation();
  return { e: o, part: q, x: t.x, top: t.y - half.y, half: half.x, angle: a - tilt };
}

/**
 * Hidden guide: let go roughly above a block (the top one of a tower: whatever is straight under
 * it first), a block sits down on it squarely; over two blocks at the same height whose middles it
 * spans, it sits on both, centered between them (a bridge, the arch over two cubes).
 */
function stackOn(game: Game, e: Entity) {
  const p = e.parts[0], t = p.body.translation(), g = e.rt.letGo?.v;
  if (g && Math.hypot(g.x, g.y) > 4) return; // thrown
  const shape = e.state.shape as Shape;
  // The angle it will sit at, relative to its support: cubes keep their quarter turn; the arch and roof sit up.
  const rel = (angle: number) => shape === 'cube' ? Math.round(wrap(p.body.rotation() - angle) / QUARTER) * QUARTER : 0;
  const hy = HALF[shape].y, hx = HALF[shape].x;
  const supports = [...game.entities.values()].filter((o) => o !== e).map((o) => support(game, o)).filter((s) => !!s);
  // Slots: over one block, or between two at the same height.
  type S = NonNullable<ReturnType<typeof support>>;
  const slots: { x: number; top: number; under: S[] }[] = [];
  for (const s of supports) slots.push({ x: s.x, top: s.top, under: [s] });
  for (const a of supports) for (const b of supports) {
    if (a.x >= b.x || Math.abs(a.top - b.top) > 0.06 || b.x - a.x > 2 * hx + 0.01 || b.x - a.x < a.half + b.half - 0.02) continue;
    slots.push({ x: (a.x + b.x) / 2, top: Math.min(a.top, b.top), under: [a, b] });
  }
  let best: (typeof slots)[number] | null = null;
  for (const s of slots) {
    if (Math.abs(s.x - t.x) > 0.35 + (s.under.length > 1 ? 0.1 : 0)) continue;
    // Let go above it (its bottom up to a hand's width into it: the player pressed it down a bit) and not too far up.
    const bottom = t.y + hy;
    if (bottom > s.top + 0.25 || bottom < s.top - 2.5) continue;
    if (!s.under.every((u) => clearDown(game, e, u.x, t.y, u.e))) continue;
    if (!best || Math.abs(s.x - t.x) < Math.abs(best.x - t.x) - 0.05 || (s.under.length > best.under.length && Math.abs(s.x - t.x) < 0.3)) best = s;
  }
  if (!best) return;
  const base = best.under[0], a = base.angle + rel(base.angle);
  p.body.setRotation(a, true);
  p.body.setTranslation({ x: best.x, y: best.top - hy - 0.005 }, true);
  p.body.setLinvel(base.part.body.linvel(), true);
  p.body.setAngvel(0, true);
  game.resetMotion(p);
  game.world.propagateModifiedBodyPositionsToColliders();
  sfx('wood', { x: best.x, y: best.top, strength: 0.25, pitch: 1.2 });
}

/** Whether straight down from height y at x, the first solid thing (the block aside) is `under`. */
function clearDown(game: Game, e: Entity, x: number, y: number, under: Entity) {
  const h = game.world.castRay(new RAPIER.Ray({ x, y }, { x: 0, y: 1 }), 4, true, RAPIER.QueryFilterFlags.EXCLUDE_SENSORS,
    groups(0xffff, G_STATIC | G_OBJ), undefined, e.parts[0].body);
  const o = h ? game.info(h.collider)?.entity : undefined;
  return o === under;
}
