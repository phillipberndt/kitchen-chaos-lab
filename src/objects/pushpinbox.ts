// Pushpin box: a small open box full of pushpins. Tipped over (a toppling domino, a fall), knocked
// hard (a fast marble, a slammed book) or tapped (it tips away from the finger), it spills its
// handful of pins out of its open top, once. A spilled pin is a loose sharp thing (balloons, bubbles
// and whoopee cushions pop on it, eggs crack, the magnet pulls it) until it lands on a drawing: there
// it is a tack where it lands, pinning loose cardboard, or a string or paper lying on a board, to the
// wall. On a fixed board with nothing on it, it just lies there. Plastic box: it burns.
import RAPIER from '@dimforge/rapier2d-deterministic-compat';
import type { Sprite } from 'pixi.js';
import { Entity, Game, OBJ_GROUPS, Part, Vec, register, rot, wrap } from '../game';
import { sfx } from '../sound';
import { isLoose } from '../strokes';
import { partView, tex } from '../view';

/** Box half size; pins in a full box; tipped further than TIPPED (rad), hit harder than KNOCK or shoved sideways by more than SHOVE units/s, it spills. */
const HX = 0.2, HY = 0.22, PINS = 6, TIPPED = 0.8, KNOCK = 3.5, SHOVE = 2;
/** Pushed on the upper half of a side harder than PUSH (impulse per step), it tips over turning at TIP_W rad/s. */
const PUSH = 0.005, TIP_W = 6;
/** Spilled pins leave its mouth at OUT to OUT + OUT_RANDOM units/s, spread SPREAD units/s sideways. */
const OUT = 1.8, OUT_RANDOM = 1.5, SPREAD = 2.5;
/** A pin touching a string or paper within NEAR of a drawing tacks it. */
const NEAR = 0.35;

register({
  kind: 'pushpinbox',
  gives: ['sharp', 'pin'],
  takes: ['push', 'roll', 'fire'],
  upright: true,
  material: { flammable: { ignite: 250, burnTime: 4 }, heatRate: 0.5, sound: 'wood' },

  create(game, e, x, y) {
    e.state.pins ??= PINS;
    const view = partView(e.state.pins ? 'pushpinbox' : 'pushpinbox_empty', 0.44, 0.56, 0, -0.05);
    e.rt.sprite = view.children[0];
    game.addPart(e, x, y, 0, [RAPIER.ColliderDesc.roundCuboid(HX - 0.03, HY - 0.03, 0.03).setDensity(0.6).setFriction(0.6).setRestitution(0.1).setCollisionGroups(OBJ_GROUPS)], view);
  },

  update(game, e) {
    const p = e.parts[0], a = p.body.rotation(), v = p.body.linvel(), u = e.rt.v ?? v;
    // Shoved: its own speed sideways changed hard in one step (a fast marble). Landing doesn't count: one let go a bit high stays full.
    if (game.held !== p && Math.abs(v.x - u.x) > SHOVE) e.rt.knock = true;
    e.rt.v = { x: v.x, y: v.y };
    if (e.state.pins && (e.rt.knock || Math.abs(wrap(a)) > TIPPED)) spill(game, e);
    e.rt.knock = false;
    // Once pushed, it goes on over until it spills (for a moment at most: something may hold it).
    const side = e.state.pins && game.held !== p ? pushed(game, p) : 0;
    if (side) { e.rt.tip = side; e.rt.tipUntil = game.time + 0.5; }
    if (e.state.pins && e.rt.tip && game.time < e.rt.tipUntil && p.body.angvel() * e.rt.tip < TIP_W) tip(p, e.rt.tip);
  },

  hit(game, e, part, at, speed) { if (speed > KNOCK) e.rt.knock = true; void game; void part; void at; },

  squash(game, e) { e.rt.knock = true; void game; },

  // It tips over away from the finger, spilling.
  poke(game, e, part, at) {
    if (!e.state.pins) return false;
    tip(part, at.x < part.body.translation().x ? 1 : -1);
    return true;
  },

  render(game, e) {
    const name = e.state.pins ? 'pushpinbox' : 'pushpinbox_empty';
    if (e.rt.shown !== name) { (e.rt.sprite as Sprite).texture = tex(name); e.rt.shown = name; }
    void game;
  },
});

/** Turns it over its bottom corner on `side` (1: the right one, clockwise). */
function tip(p: Part, side: number) {
  const b = p.body, w = side * TIP_W, r = rot(b.rotation(), { x: -side * HX, y: -HY });
  b.setAngvel(w, true);
  b.setLinvel({ x: -w * r.y, y: w * r.x }, true);
}

/**
 * Hidden guide: something pushing on the upper half of a side (a toppling domino leaning on it)
 * tips it over away from it, as a real box would: 1 tips it clockwise, -1 the other way, 0: nothing.
 */
function pushed(game: Game, p: Part): number {
  const c = p.body.collider(0);
  let side = 0;
  game.world.contactPairsWith(c, (o) => {
    if (!game.info(o) || game.info(o)!.part === game.held) return;
    game.world.contactPair(c, o, (m, flipped) => {
      const n = rot(-p.body.rotation(), m.normal()), k = flipped ? -1 : 1;
      const q = m.numSolverContacts() > 0 ? m.solverContactPoint(0) : null;
      let j = 0;
      for (let i = 0; i < m.numContacts(); i++) j += m.contactImpulse(i);
      if (!q || j < PUSH) return;
      const l = game.worldToLocal(p, q);
      if (l.y < -HY * 0.2 && Math.abs(n.x) > 0.3 && Math.sign(n.x * k) === Math.sign(l.x)) side = l.x < 0 ? 1 : -1;
    });
  });
  return side;
}

/** Its pins fly out of its mouth, along where its top faces. */
function spill(game: Game, e: Entity) {
  const p = e.parts[0], b = p.body, v = b.linvel(), up = rot(b.rotation(), { x: 0, y: -1 }), side = { x: -up.y, y: up.x };
  const n = e.state.pins;
  e.state.pins = 0;
  for (let i = 0; i < n; i++) {
    const k = (i + 0.5) / n - 0.5, at = game.localToWorld(p, { x: k * HX * 1.6, y: -HY - 0.12 });
    const pin = game.add('pushpin', at.x, at.y);
    const out = OUT + OUT_RANDOM * game.random(), s = SPREAD * (k + (game.random() - 0.5) * 0.5);
    const q = pin.parts[0].body;
    q.setRotation(b.rotation() + (game.random() - 0.5) * 2, true);
    q.setLinvel({ x: v.x + up.x * out + side.x * s, y: v.y + up.y * out + side.y * s }, true);
    q.setAngvel((game.random() - 0.5) * 20, true);
  }
  const c = b.translation();
  sfx('plink', { ...c, pitch: 1.6 });
  sfx('metal', { ...c, strength: 0.4, pitch: 2 });
}

// A spilled pushpin: sharp, steel point, until it lands on a drawing and turns into a tack there.
register({
  kind: 'pushpin',
  gives: ['sharp', 'pin'],
  takes: ['metal'],
  dispensable: false,
  material: { sharp: true, metal: true, heatRate: 0.5, sound: 'metal' },

  create(game, e, x, y) {
    const hull = new Float32Array([-0.085, 0.03, -0.085, -0.06, -0.05, -0.125, 0.05, -0.125, 0.085, -0.06, 0.085, 0.03, 0, 0.13]);
    const p = game.addPart(e, x, y, 0, [RAPIER.ColliderDesc.convexHull(hull)!.setDensity(2).setFriction(0.8).setRestitution(0.2).setCollisionGroups(OBJ_GROUPS)], partView('pin', 0.25, 0.3));
    p.body.setAngularDamping(0.5);
    e.view.zIndex = 4;
  },

  update(game, e) {
    const p = e.parts[0];
    if (game.held === p) return;
    const t = target(game, e, p);
    if (!t) return;
    game.remove(e);
    game.pinAt(t.entity, t.part, game.worldToLocal(t.part, t.at), t.at);
    sfx('click', { ...t.at, pitch: 1.4 });
  },
});

/**
 * What a pin lying or landing here tacks: a string or paper it touches that lies on (or by) a
 * drawing, else loose cardboard it touches; and where.
 */
function target(game: Game, e: Entity, p: Part): { entity: Entity; part: Part; at: Vec } | null {
  let sheet: { entity: Entity; part: Part } | null = null, board: { entity: Entity; part: Part } | null = null, stroke = false;
  game.touching(p, (o) => {
    if (o.entity === e || (game.held && o.entity.parts.includes(game.held))) return;
    if (o.entity.def.kind === 'stroke') { stroke = true; if (isLoose(o.entity)) board = o; }
    else if (o.part.tag === 'rope' || o.entity.def.kind === 'paper') sheet ??= o;
  });
  const c = p.body.translation();
  const hit = sheet && (stroke || (game.nearest(c, (o) => o.def.kind === 'stroke')?.dist ?? Infinity) < NEAR) ? sheet : board;
  if (!hit) return null;
  const { entity, part } = hit as { entity: Entity; part: Part };
  if (part.tag === 'rope') return { entity, part, at: { ...part.body.translation() } };
  const n = game.nearest(c, (_o, q) => q === part);
  if (!n || n.inside) return { entity, part, at: { x: c.x, y: c.y } };
  // Just inside the edge, like game.addPin, so the tack sits on it rather than on its outline.
  const k = 0.03 / Math.max(n.dist, 1e-6);
  return { entity, part, at: { x: n.point.x + (n.point.x - c.x) * k, y: n.point.y + (n.point.y - c.y) * k } };
}
