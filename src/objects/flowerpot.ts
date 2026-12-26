// Flower pot: a heavy terracotta pot with a red flower in it, a good counterweight (on a seesaw, in a
// bucket on the pulley) until it breaks. A hard landing (a fall of more than about a unit), a slammed
// book, something heavy running into it fast (a bowling ball, a hammer) smashes it: terracotta
// shards (sharp, see teacup.ts) fly apart and pop balloons, crack eggs, rip the trampoline; the soil
// spills out in a soft heap that slows and stops what rolls into it (a marble); the flower flies off
// and flutters down (it burns). Falling fast onto something soft it squashes it (a balloon pops).
// Pushed on its upper half from the side (a toppling domino leaning on its flower) or tapped, it
// tips over away from that, so standing at a shelf's edge it goes over the edge and smashes below.
// A tap on a pot lying on its side stands it up again.
import RAPIER from '@dimforge/rapier2d-deterministic-compat';
import { Container } from 'pixi.js';
import { liftAboveFloor, turnEntity } from '../assists';
import { Entity, Game, OBJ_GROUPS, Part, Vec, register, rot, mass, wrap } from '../game';
import { sfx } from '../sound';
import { partView, sprite } from '../view';

/** Part-local: the pot's rim top and bottom, half widths there; the flower's head and its radius. */
const RIM = 0.13, BOTTOM = 0.6, RIM_X = 0.32, BOTTOM_X = 0.19, HEAD: Vec = { x: 0, y: -0.395 }, HEAD_R = 0.17;
/** Landing speed that breaks it: a fall of about 1.05 units. Let go just above a table, it is fine. */
const BREAK_V = 6.5;
/** Something at least HIT_MASS heavy running into it faster than HIT_V breaks it. */
const HIT_V = 3.5, HIT_MASS = 1;
/** Pushed on its upper half harder than PUSH (impulse per step), it tips over at TIP_W rad/s; lying (tilt past TIPPED), a tap stands it up. */
const PUSH = 0.005, TIP_W = 3.5, TIPPED = 0.8;
/** Tipping, it also moves SHOVE units/s the way it goes over. */
const SHOVE = 1.2;
/** Shards, from where on the pot (part-local). */
const SHARDS: Vec[] = [{ x: -0.25, y: 0.2 }, { x: 0.25, y: 0.2 }, { x: -0.15, y: 0.45 }, { x: 0.15, y: 0.45 }, { x: 0, y: 0.3 }];
/** The soil heap's half width and height; what is in it keeps DRAG of its speed per step. */
const SOIL_X = 0.32, SOIL_H = 0.2, DRAG = 0.85;

const loose = new Set(['shard', 'soil', 'flower']);

register({
  kind: 'flowerpot',
  gives: ['weight', 'sharp', 'shatter'],
  takes: ['push', 'weight', 'launch'],
  upright: true,
  material: { heatRate: 0.2, sound: 'thud' },

  create(game, e, x, y) {
    const view = new Container();
    view.addChild(sprite('flowerpot_flower', 0.4, 0.75, 0, -0.205), sprite('flowerpot_pot', 0.7, 0.5, 0, 0.36));
    const pot = RAPIER.ColliderDesc.convexHull(new Float32Array([-RIM_X, RIM, RIM_X, RIM, BOTTOM_X, BOTTOM, -BOTTOM_X, BOTTOM]))!
      .setDensity(9).setFriction(0.7).setRestitution(0).setCollisionGroups(OBJ_GROUPS);
    const green = (d: RAPIER.ColliderDesc) => d.setDensity(0.3).setFriction(0.6).setCollisionGroups(OBJ_GROUPS);
    const p = game.addPart(e, x, y, 0, [pot, green(RAPIER.ColliderDesc.cuboid(0.03, 0.215).setTranslation(0, -0.065)),
      green(RAPIER.ColliderDesc.ball(HEAD_R).setTranslation(HEAD.x, HEAD.y))], view);
    p.body.setAngularDamping(0.5);
  },

  update(game, e) {
    const p = e.parts[0], b = p.body;
    // Coming down turning (off a shelf) it lands on a corner: the speed that counts is its fastest corner's.
    const speed = cornerSpeed(p), was = e.rt.speed ?? speed;
    e.rt.speed = speed;
    if (game.held === p) return;
    const landed = was > BREAK_V && game.time - (e.rt.cushioned ?? -1) >= 0.1 && was - speed > BREAK_V * 0.4;
    if (landed || e.rt.smash) { smash(game, e); return; }
    // Heavy and falling fast, it squashes what soft thing it comes down on (a balloon pops), as a slammed book does.
    if (was > BREAK_V) {
      const soft = new Set<Entity>();
      game.touching(p, ({ entity }) => { if (entity.def.squash && entity.def.kind !== 'flowerpot') soft.add(entity); });
      for (const o of soft) if (!o.removed) o.def.squash!(game, o);
    }
    const a = wrap(b.rotation());
    const side = Math.abs(a) < TIPPED ? pushed(game, p) : 0;
    if (side) { e.rt.tip = side; e.rt.tipUntil = game.time + 0.8; }
    if (e.rt.tip && game.time < e.rt.tipUntil && b.angvel() * e.rt.tip < TIP_W && Math.abs(a) < 1.3) tip(p, e.rt.tip);
  },

  hit(game, e, _part, _at, speed, by) {
    const m = mass(by);
    if (speed > HIT_V && m >= HIT_MASS && !loose.has(by.def.kind)) e.rt.smash = true;
    void game;
  },

  // A slammed book, a hammer's head, dynamite: it breaks on its next step.
  squash(game, e) { e.rt.smash = true; void game; },

  // Standing, it tips over away from the finger; lying, it stands up again.
  poke(game, e, part, at) {
    const b = part.body, a = b.rotation();
    if (Math.cos(a) > Math.cos(TIPPED)) {
      e.rt.tip = at.x < b.translation().x ? 1 : -1;
      e.rt.tipUntil = game.time + 0.5;
      tip(part, e.rt.tip);
    } else {
      turnEntity(game, e, part, Math.round(a / (2 * Math.PI)) * 2 * Math.PI - a);
      liftAboveFloor(game, e);
      sfx('thud', { ...b.translation(), strength: 0.4 });
    }
    return true;
  },
});

/** How fast the pot's fastest corner moves. */
function cornerSpeed(p: Part) {
  const b = p.body, v = b.linvel(), w = b.angvel();
  let s = 0;
  for (const c of [{ x: -RIM_X, y: RIM }, { x: RIM_X, y: RIM }, { x: BOTTOM_X, y: BOTTOM }, { x: -BOTTOM_X, y: BOTTOM }]) {
    const r = rot(b.rotation(), c);
    s = Math.max(s, Math.hypot(v.x - w * r.y, v.y + w * r.x));
  }
  return s;
}

/** Turns it over its bottom corner on `side` (1: the right one, clockwise). */
function tip(p: Part, side: number) {
  const b = p.body, w = side * TIP_W, r = rot(b.rotation(), { x: -side * BOTTOM_X, y: -BOTTOM });
  b.setAngvel(w, true);
  // And a little along that way, so at a shelf's edge it tumbles off instead of hooking its rim on it.
  b.setLinvel({ x: -w * r.y + side * SHOVE, y: w * r.x }, true);
}

/**
 * Hidden guide: something pushing on its upper half from the side (a toppling domino leaning on the
 * flower) tips it over away from it: 1 tips it clockwise, -1 the other way, 0: nothing. As the paint can.
 */
function pushed(game: Game, p: Part): number {
  let side = 0;
  for (let i = 0; i < p.body.numColliders(); i++) {
    const c = p.body.collider(i);
    game.world.contactPairsWith(c, (o) => {
      const info = game.info(o);
      if (!info || info.part === game.held || loose.has(info.entity.def.kind)) return;
      game.world.contactPair(c, o, (m, flipped) => {
        const n = rot(-p.body.rotation(), m.normal()), k = flipped ? -1 : 1;
        const q = m.numSolverContacts() > 0 ? m.solverContactPoint(0) : null;
        let j = 0;
        for (let i = 0; i < m.numContacts(); i++) j += m.contactImpulse(i);
        if (!q || j < PUSH) return;
        const l = game.worldToLocal(p, q);
        if (l.y < (info.entity.def.kind === 'domino' ? 0.5 : 0.3) && Math.abs(n.x) > 0.3 && Math.sign(n.x * k) === Math.sign(l.x)) side = l.x < 0 ? 1 : -1;
      });
    });
  }
  return side;
}

function smash(game: Game, e: Entity) {
  const p = e.parts[0], c = p.body.translation(), v = p.body.linvel();
  const shards = SHARDS.map((q) => game.localToWorld(p, q)), head = game.localToWorld(p, HEAD), base = game.localToWorld(p, { x: 0, y: BOTTOM - SOIL_H / 2 - 0.05 });
  game.remove(e);
  game.fx('bang', c.x, c.y);
  game.fx('dust', base.x, base.y);
  sfx('shatter', { x: c.x, y: c.y, pitch: 0.7 });
  sfx('thud', { x: c.x, y: c.y, strength: 1, pitch: 0.8 });
  shards.forEach((at, i) => {
    const q = game.add('shard', at.x, at.y, { k: i % 3, look: 'pot' }).parts[0];
    // Outwards, the side ones fast (they pop a balloon beside it), and up.
    const dx = at.x - c.x, out = Math.abs(dx) < 0.05 ? (game.random() - 0.5) * 3 : Math.sign(dx) * (2.5 + game.random() * 2.5);
    q.body.setLinvel({ x: v.x * 0.3 + out, y: -2.5 - game.random() * 2.5 }, true);
    q.body.setAngvel((game.random() - 0.5) * 24, true);
  });
  const soil = game.add('soil', base.x, base.y).parts[0];
  soil.body.setLinvel({ x: v.x * 0.2, y: Math.min(0, v.y * -0.1) }, true);
  // The flower flies off up, spinning, to one side.
  const f = game.add('flower', head.x, head.y).parts[0], s = game.random() < 0.5 ? -1 : 1;
  f.body.setRotation(p.body.rotation(), true);
  f.body.setLinvel({ x: v.x * 0.3 + s * (1.5 + game.random() * 1.5), y: -5 - game.random() * 2 }, true);
  f.body.setAngvel(s * (6 + game.random() * 6), true);
}

// --- the soil heap ---------------------------------------------------------------------------------

register({
  kind: 'soil',
  gives: ['soft'],
  takes: [],
  dispensable: false,
  material: { heatRate: 0.3, sound: 'soft' },

  create(game, e, x, y) {
    const pts: number[] = [];
    for (let i = 0; i <= 8; i++) { const a = (i / 8) * Math.PI; pts.push(-Math.cos(a) * SOIL_X, SOIL_H / 2 - Math.sin(a) * SOIL_H); }
    const heap = RAPIER.ColliderDesc.convexHull(new Float32Array(pts))!.setDensity(2).setFriction(1.5).setRestitution(0)
      .setRestitutionCombineRule(RAPIER.CoefficientCombineRule.Min).setCollisionGroups(OBJ_GROUPS);
    const p = game.addPart(e, x, y, 0, [heap], partView('soil', 0.65, 0.22, 0, -0.01));
    p.body.setAngularDamping(3);
    // What rolls into it, just around and above the heap.
    e.rt.in = game.world.createCollider(RAPIER.ColliderDesc.cuboid(SOIL_X + 0.12, SOIL_H / 2 + 0.1).setTranslation(0, -0.08).setDensity(0).setSensor(true), p.body);
    e.view.zIndex = 3;
  },

  update(game, e) {
    // Soft and loose: what moves through it slows down and stops.
    for (const { entity, part } of game.inSensor(e.rt.in)) {
      // (Not waking what lies still in it.)
      if (entity === e || part === game.held || !part.body.isDynamic() || part.tag === 'rope' || part.body.isSleeping()) continue;
      const v = part.body.linvel();
      part.body.setLinvel({ x: v.x * DRAG, y: v.y < 0 ? v.y : v.y * DRAG }, false);
      part.body.setAngvel(part.body.angvel() * DRAG, false);
    }
  },
});

// --- the flower ------------------------------------------------------------------------------------

register({
  kind: 'flower',
  gives: [],
  takes: ['wind', 'fire'],
  dispensable: false,
  material: { flammable: { ignite: 250, burnTime: 3 }, heatRate: 0.6, sound: 'soft' },

  create(game, e, x, y) {
    const green = (d: RAPIER.ColliderDesc) => d.setDensity(0.3).setFriction(0.6).setRestitution(0.1).setCollisionGroups(OBJ_GROUPS);
    const p = game.addPart(e, x, y, 0, [green(RAPIER.ColliderDesc.ball(HEAD_R)), green(RAPIER.ColliderDesc.cuboid(0.03, 0.215).setTranslation(0, 0.33))],
      partView('flowerpot_flower', 0.4, 0.75, 0, 0.19));
    // Light and leafy: it drifts down.
    p.body.setLinearDamping(1.2);
    p.body.setAngularDamping(1);
  },
});
