// Tennis ball and tennis racket.
//
// Tennis ball: light and very bouncy: it bounces off everything nearly as high as it fell, and on
// and on. Felt and rubber: it burns.
//
// Tennis racket: a light paddle that swings about the end of its handle and smacks what is on or
// near its strings far, always just as far for light things, so a machine can aim it (a tennis
// ball onto a desk bell 5 units off); heavy things only get a shove. Lying down, its head kicks up
// and lobs what lies on the strings high over the handle; standing on its handle, it swings over
// the way it is pushed and drives what is in front of its head off low and far. A tap swings it
// (standing, away from the finger), and so does something running into it: lying, a hit on its
// handle end (a dropped marble, a toppling domino); standing, a knock anywhere (the last domino of
// a row), and it swings away from what knocked it. Something landing on the strings bounces off
// them. Wood: it burns.
// A tap while building stands it up or lays it down (head left, then right). Hidden guide:
// something small let go above its head, lying, lands in the middle of the strings.
import RAPIER from '@dimforge/rapier2d-deterministic-compat';
import { clearBelow } from '../assists';
import { Entity, Game, OBJ_GROUPS, Part, register, Vec, mass, wrap } from '../game';
import { settle, rigidGroup } from '../build';
import { sfx } from '../sound';
import { partView } from '../view';

// --- tennis ball -----------------------------------------------------------------------------------

const BALL_R = 0.2;

register({
  kind: 'tennisball',
  gives: ['roll', 'push', 'bounce'],
  takes: ['launch', 'push', 'slope', 'lever'],
  material: { floats: true, flammable: { ignite: 300, burnTime: 4 }, heatRate: 0.5, sound: 'soft' },
  create(game, e, x, y) {
    const c = RAPIER.ColliderDesc.ball(BALL_R).setDensity(0.9).setFriction(0.7).setRestitution(0.85)
      .setRestitutionCombineRule(RAPIER.CoefficientCombineRule.Max).setCollisionGroups(OBJ_GROUPS);
    game.addPart(e, x, y, 0, [c], partView('tennisball', 2 * BALL_R, 2 * BALL_R)).body.setAngularDamping(0.3);
  },
});

// --- tennis racket ---------------------------------------------------------------------------------

/**
 * Part frame: the racket along x, head at -x, handle end at +x. HEAD: the head's center and half
 * size; the handle from the throat to the butt cap at END.
 */
const HEAD = { x: -0.42, hx: 0.38, hy: 0.27 }, END = 0.8, GRIP = 0.06, CAP = 0.08;
/** Lying, it rests on its head's rim and its butt cap, turned by LIE (rad; as it settles). */
const LIE = 0.2;
/** Lying, the strings give a little under what lies on them, slower than CRADLE_V: it stays in the middle (rate per second). */
const CRADLE_V = 1.5, CRADLE = 8;
/** Hits further out than HANDLE_X (part frame) are on the handle. */
const HANDLE_X = 0.05;
/** The swing: how fast it turns (rad/s) and how far, and what of the turn it keeps afterwards. */
const W = 11, SWING = Math.PI / 2, KEEP = 0.4;
/** A smack: speed for things up to LIGHT heavy (heavier: slower, by the square root of the mass), its elevation between LOW and HIGH (rad). */
const SMACK_V = 12, LIGHT = 0.4, LOW = 0.45, HIGH = 1.05;
/** Something running into it with at least HIT_P momentum (mass times speed lost) swings it; not again within GAP s. */
const HIT_P = 0.2, GAP = 0.6;
/** Within this much of level (cosine of the angle), it lies; else it stands. */
const LYING = Math.cos(Math.PI / 4);

register({
  kind: 'tennisracket',
  gives: ['launch', 'lever', 'push'],
  takes: ['push', 'roll', 'weight'],
  material: { floats: true, flammable: { ignite: 320, burnTime: 6 }, sound: 'wood' },

  create(game, e, x, y) {
    const head = RAPIER.ColliderDesc.roundCuboid(HEAD.hx - 0.12, HEAD.hy - 0.12, 0.12).setTranslation(HEAD.x, 0)
      .setDensity(0.6).setFriction(0.6).setRestitution(0.5).setCollisionGroups(OBJ_GROUPS);
    const handle = RAPIER.ColliderDesc.cuboid((END - HEAD.x - HEAD.hx) / 2, GRIP).setTranslation((END + HEAD.x + HEAD.hx) / 2, 0)
      .setDensity(1.5).setFriction(0.8).setCollisionGroups(OBJ_GROUPS);
    const cap = RAPIER.ColliderDesc.roundCuboid(0.02, CAP - 0.02, 0.02).setTranslation(END - 0.04, 0)
      .setDensity(1.5).setFriction(0.9).setCollisionGroups(OBJ_GROUPS);
    const p = game.addPart(e, x, y, LIE, [head, handle, cap], partView('tennisracket', 1.6, 0.6));
    // What lies on its strings or is near them: a little bigger than the head.
    e.rt.zone = game.world.createCollider(RAPIER.ColliderDesc.roundCuboid(HEAD.hx - 0.12, HEAD.hy - 0.12, 0.27).setTranslation(HEAD.x, 0).setSensor(true), p.body);
  },

  update(game, e, dt) {
    const sw = e.rt.swing as Swing | undefined, p = e.parts[0];
    if (p.removed) return;
    if (!sw) { cradle(game, e, dt); return; }
    const b = p.body;
    if (game.held === p) { e.rt.swing = undefined; return; }
    // Turning about the butt, which stays put.
    const d = b.rotation() - sw.a0, turned = Math.abs(wrap(d));
    const m = motion(game, e, sw.sense);
    for (const { entity, part } of game.inSensor(e.rt.zone)) {
      if (entity === e || sw.hit.has(entity) || !smackable(game, entity, part)) continue;
      const t = part.body.translation(), h = game.localToWorld(p, { x: HEAD.x, y: 0 });
      if ((t.x - h.x) * m.x + (t.y - h.y) * m.y < -0.05) continue;
      sw.hit.add(entity);
      smack(game, e, entity, m, sw);
    }
    // What it smacks flies off freely: the head, coming down on a ball on the floor, would pin it.
    if (sw.hit.size) { game.ghost(e); e.rt.wantGhost = false; }
    if (turned >= SWING || game.time - sw.t0 > 0.4 || sw.hit.size) {
      b.setAngvel(b.angvel() * KEEP, true);
      b.setLinvel({ x: b.linvel().x * KEEP, y: b.linvel().y * KEEP }, true);
      e.rt.swing = undefined;
      return;
    }
    turn(game, e, sw);
  },

  poke(game, e, _part, at) { swing(game, e, at.x); return true; },

  hit(game, e, part, at, speed, by) {
    if (by.parts.includes(game.held!) || speed * mass(by) < HIT_P) return;
    if (lying(e) && game.worldToLocal(part, at).x < HANDLE_X) return;
    const c = by.parts.find((q) => !q.removed)?.body.translation() ?? at;
    swing(game, e, c.x);
  },

  buildPoke(game, e) {
    // Lying head left -> standing -> lying head right -> standing -> ...
    const b = e.parts[0].body, a = b.rotation();
    // What lies on its strings comes down onto whatever is under it after the turn.
    const on = [...new Set(game.inSensor(e.rt.zone).filter((q) => q.entity !== e && smackable(game, q.entity, q.part)).map((q) => q.entity))];
    const next = lying(e) ? Math.PI / 2 : Math.cos(e.rt.lastLie ?? LIE) > 0 ? Math.PI - LIE : LIE;
    if (lying(e)) e.rt.lastLie = a;
    b.setRotation(next, true);
    settle(game, rigidGroup(game, e));
    for (const o of on) if (!o.removed) settle(game, rigidGroup(game, o));
    sfx('wood', { ...b.translation(), strength: 0.3 });
  },

  catchRelease(game, e, other) {
    const p = e.parts[0];
    if (!lying(e) || other.def.appliance || mass(other) > 1) return false;
    const main = other.parts.find((q) => !q.removed);
    if (!main) return false;
    const top = game.localToWorld(p, { x: HEAD.x, y: 0 }), m = main.body.translation();
    if (Math.abs(m.x - top.x) > HEAD.hx + 0.25 || m.y > top.y - HEAD.hy || m.y < top.y - 4 || !clearBelow(game, other, e, m, top.y)) return false;
    for (const q of other.parts) {
      if (q.removed) continue;
      const qt = q.body.translation();
      q.body.setTranslation({ x: qt.x + top.x - m.x, y: qt.y }, true);
      q.body.setLinvel({ x: 0, y: Math.max(0, q.body.linvel().y) }, true);
    }
    game.world.propagateModifiedBodyPositionsToColliders();
    return false;
  },
});

/** Hidden guide: lying still, it keeps what lies slowly on its strings over their middle (it lies a bit askew). */
function cradle(game: Game, e: Entity, dt: number) {
  const p = e.parts[0];
  if (!lying(e) || Math.abs(p.body.angvel()) > 0.5) return;
  const h = game.localToWorld(p, { x: HEAD.x, y: 0 });
  for (const { entity, part } of game.inSensor(e.rt.zone)) {
    if (entity === e || !smackable(game, entity, part)) continue;
    const t = part.body.translation(), v = part.body.linvel();
    if (t.y > h.y - HEAD.hy || Math.abs(t.x - h.x) > HEAD.hx || Math.hypot(v.x, v.y) > CRADLE_V || part.body.isSleeping()) continue;
    part.body.setLinvel({ x: v.x + ((h.x - t.x) * CRADLE - v.x * 2) * CRADLE * dt, y: v.y }, false);
  }
}

interface Swing { t0: number; a0: number; sense: number; pivot: Vec; hit: Set<Entity> }

/** The racket's long axis is within 45° of level (upside down too). */
function lying(e: Entity) {
  return Math.abs(Math.cos(e.parts[0].body.rotation())) > LYING;
}

/**
 * Starts a swing about the butt: lying, the head goes up; standing, it goes over away from
 * `fromX` (a finger, or what knocked it).
 */
function swing(game: Game, e: Entity, fromX: number) {
  const p = e.parts[0];
  if (e.rt.swing || game.time - (e.rt.swungAt ?? -99) < GAP || e.parts.includes(game.held!)) return;
  const pivot = game.localToWorld(p, { x: END, y: 0 }), h = game.localToWorld(p, { x: HEAD.x, y: 0 });
  const r = { x: h.x - pivot.x, y: h.y - pivot.y };
  // Which way the head goes at +1 rad/s: (-r.y, r.x); lying it should go up, standing away from fromX.
  const want = lying(e) ? { x: 0, y: -1 } : { x: Math.sign(h.x - fromX) || 1, y: 0 };
  const sense = Math.sign(-r.y * want.x + r.x * want.y) || 1;
  e.rt.swungAt = game.time;
  const sw: Swing = { t0: game.time, a0: p.body.rotation(), sense, pivot, hit: new Set() };
  e.rt.swing = sw;
  sfx('whoosh', { ...h, strength: 0.5, pitch: 1.4 });
  turn(game, e, sw);
}

/** Drives the turn for the next step: about the pivot, at W. */
function turn(game: Game, e: Entity, sw: Swing) {
  const b = e.parts[0].body, c = b.translation(), w = sw.sense * W;
  b.setAngvel(w, true);
  b.setLinvel({ x: -w * (c.y - sw.pivot.y), y: w * (c.x - sw.pivot.x) }, true);
  void game;
}

/** Which way the head moves in the swing (unit). */
function motion(game: Game, e: Entity, sense: number): Vec {
  const p = e.parts[0], pivot = game.localToWorld(p, { x: END, y: 0 }), h = game.localToWorld(p, { x: HEAD.x, y: 0 });
  const r = { x: h.x - pivot.x, y: h.y - pivot.y }, l = Math.hypot(r.x, r.y);
  return { x: (-r.y * sense) / l, y: (r.x * sense) / l };
}

function smackable(game: Game, o: Entity, q: Part) {
  if (o.def.kind === 'stroke' || q.tag === 'rope' || !q.body.isDynamic() || o.parts.includes(game.held!)) return false;
  return !game.pins.some((pin) => pin.entity === o);
}

/**
 * Sends `o` off the way the head moves, tipped up to between LOW and HIGH above level: straight
 * up (lying, at the start) is a lob over the handle.
 */
function smack(game: Game, e: Entity, o: Entity, m: Vec, sw: Swing) {
  const h = game.localToWorld(e.parts[0], { x: HEAD.x, y: 0 });
  const side = Math.abs(m.x) > 0.2 ? Math.sign(m.x) : Math.sign(sw.pivot.x - h.x) || 1;
  const el = Math.min(HIGH, Math.max(LOW, Math.atan2(-m.y, Math.abs(m.x))));
  const u = SMACK_V * Math.min(1, Math.sqrt(LIGHT / mass(o)));
  for (const q of o.parts) {
    if (q.removed) continue;
    q.body.setLinvel({ x: side * u * Math.cos(el), y: -u * Math.sin(el) }, true);
    q.body.setAngvel(side * 8, true);
    game.resetMotion(q);
  }
  sfx('thwack', { ...h, strength: 0.7, pitch: 1.6 });
}
