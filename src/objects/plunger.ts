// Plunger: a red rubber suction cup on a wooden stick. Pushed onto something flat (let go with its
// cup on or just off it) or thrown into it (it flies cup first, like a dart, and falls cup first
// too), it sticks there by suction: on a drawing, the room's walls, ceiling-like undersides,
// the floor, a box or a book. Square to it, it holds whatever hangs from it on strings (an end of
// string let go on its stick ties on) and whatever it holds stuck (a box lifted by a string tied to
// it). A tug pulls it off with a pop: grabbing it, a tap, or something heavy running hard into it
// (a bowling ball, a hammer). Rubber and wood: it burns.
import RAPIER from '@dimforge/rapier2d-deterministic-compat';
import { Entity, Game, OBJ_GROUPS, Part, Vec, register, rot, wrap } from '../game';
import { sfx } from '../sound';
import { partView, sprite } from '../view';
import { Glue, glueCut, glueJoint, unglueAll } from './egg';

/** Body-local: where the cup's rim is (the axis runs along +y, cup end). */
const RIM = 0.6;
/** Flying cup first into something faster than this (units/s) sticks it. */
const STICK_V = 2.5;
/** Let go with its rim this close to something flat, it sticks there; how square it must face it (cos). */
const REACH = 0.3, SQUARE = 0.7;
/** Let go faster than this, it is thrown. */
const THROWN = 4;
/** In flight it turns cup first: spring (per second², per radian) and damping. */
const TURN = 80, TURN_DAMP = 14;
/** Something running into it faster than this knocks it off. */
const KNOCK = 6;

register({
  kind: 'plunger',
  gives: ['anchor', 'string'],
  takes: ['push', 'string'],
  material: { flammable: { ignite: 300, burnTime: 6 }, heatRate: 0.5, sound: 'soft' },

  create(game, e, x, y) {
    e.state.glue ??= [];
    e.rt.joints = [];
    const view = partView('plunger_stick', 0.15, 1, 0, -0.12);
    const cup = sprite('plunger_cup', 0.45, 0.32, 0, 0.46);
    view.addChild(cup);
    e.rt.cup = cup;
    e.rt.cupScale = { x: cup.scale.x, y: cup.scale.y };
    const c = (d: RAPIER.ColliderDesc) => d.setFriction(0.8).setRestitution(0.1).setCollisionGroups(OBJ_GROUPS);
    game.addPart(e, x, y, 0, [
      c(RAPIER.ColliderDesc.roundCuboid(0.04, 0.46, 0.02).setTranslation(0, -0.13).setDensity(0.8)),
      c(RAPIER.ColliderDesc.convexHull(new Float32Array([-0.21, RIM, 0.21, RIM, 0.18, 0.44, 0.07, 0.31, -0.07, 0.31, -0.18, 0.44]))!.setDensity(1.5)),
    ], view);
  },

  restoreLinks(game, e) { e.state.glue = e.state.glue.filter((g: Glue) => glueJoint(game, e, g)); },

  // (Where its cup is on the drawing.)
  strokeCut(game, e, old, pieceOf) { glueCut(game, e, old, pieceOf, game.localToWorld(e.parts[0], { x: 0, y: RIM })); },

  update(game, e, dt) {
    const p = e.parts[0], held = game.held === p, s = e.state;
    const v = p.body.linvel(), prev: Vec = e.rt.v ?? v;
    e.rt.v = { x: v.x, y: v.y };
    const wasHeld = e.rt.wasHeld;
    e.rt.wasHeld = held;
    if (held) { if (s.glue.length) popOff(game, e); return; }
    if (s.glue.length) {
      // Torn loose: what it stuck to is gone, or was taken away.
      const g: Glue = s.glue[0], o = g.other ? game.entities.get(g.other)?.parts[g.part] : null;
      if (g.other && (!o || o.removed || game.held === o)) popOff(game, e);
      return;
    }
    const axis = rot(p.body.rotation(), { x: 0, y: 1 });
    if (wasHeld && Math.hypot(v.x, v.y) > THROWN) {
      // Hidden guide: thrown, it flies cup first from the start, and the way the finger flicked it
      // (not the way the swing lagging behind the finger carries it: up or down off a level flick).
      const f: Vec | undefined = e.rt.letGo && game.time - e.rt.letGo.time < 0.1 ? e.rt.letGo.v : undefined;
      const fs = f ? Math.hypot(f.x, f.y) : 0, vs = Math.hypot(v.x, v.y);
      const d = f && fs > THROWN ? { x: (f.x / fs) * vs, y: (f.y / fs) * vs } : v;
      p.body.setLinvel(d, true);
      p.body.setRotation(Math.atan2(-d.x, d.y), true);
      p.body.setAngvel(0, true);
      return;
    }
    if (wasHeld) { stickTo(game, e, REACH); return; }
    if (prev.x * axis.x + prev.y * axis.y > STICK_V && stickTo(game, e, 0.08)) return;
    cupFirst(game, p, dt);
  },

  // Let go while building, it sticks to what its cup is on or just off; then it stays there, if that is the room or a drawing.
  released(game, e) {
    unglueAll(game, e);
    if (!stickTo(game, e, REACH)) return false;
    return e.state.glue[0].other === 0 || game.entities.get(e.state.glue[0].other)?.def.kind === 'stroke';
  },

  // Grabbed, it pops off (before what it is stuck to is gathered to move along with it).
  grabbed(game, e) { if (e.state.glue.length) popOff(game, e); },

  // A tap pulls it off. (The finger coming down already did, if it was stuck: then it doesn't stick back on.)
  poke(game, e) {
    if (e.state.glue.length) popOff(game, e);
    else if (game.time - (e.rt.poppedAt ?? -1) > 0.5) return false;
    e.rt.wasHeld = false;
    return true;
  },

  hit(game, e, _part, _at, speed) { if (speed > KNOCK && e.state.glue.length) popOff(game, e); },

  render(game, e) {
    // Stuck, the cup is squashed flat against what it is on.
    const k = e.state.glue.length ? 1 : 0;
    const s0 = e.rt.cupScale;
    e.rt.cup.scale.set(s0.x * (1 + 0.12 * k), s0.y * (1 - 0.25 * k));
    e.rt.cup.position.y = 0.46 + 0.04 * k;
    void game;
  },
});

/**
 * Something flat within `reach` of its rim, straight ahead of the cup and facing it squarely
 * enough: the plunger turns square onto it, rim on it, and sticks. Round things don't take it.
 */
function stickTo(game: Game, e: Entity, reach: number): boolean {
  const p = e.parts[0], o = p.body.translation(), d = rot(p.body.rotation(), { x: 0, y: 1 });
  const hit = game.world.castRayAndGetNormal(new RAPIER.Ray(o, d), RIM + reach, true, RAPIER.QueryFilterFlags.EXCLUDE_SENSORS,
    undefined, undefined, p.body, (c) => {
      if (c.shape.type === RAPIER.ShapeType.Ball) return false;
      const i = game.info(c);
      return !c.parent() || c.parent()!.handle === game.ground.handle || (!!i && i.part.tag !== 'rope' && game.held !== i.part);
    });
  if (!hit || -(hit.normal.x * d.x + hit.normal.y * d.y) < SQUARE) return false;
  const info = game.info(hit.collider), q = info ? info.part : null;
  const n = hit.normal, a = Math.atan2(n.x, -n.y), at = { x: o.x + d.x * hit.timeOfImpact, y: o.y + d.y * hit.timeOfImpact };
  const r = rot(a, { x: 0, y: RIM }), t = { x: at.x - r.x, y: at.y - r.y };
  p.body.setRotation(a, true);
  p.body.setTranslation(t, true);
  const qv = q ? q.body.linvel() : { x: 0, y: 0 };
  p.body.setLinvel(qv, true);
  p.body.setAngvel(0, true);
  game.resetMotion(p);
  const g: Glue = q
    ? { other: info!.entity.id, part: info!.entity.parts.indexOf(q), a: game.worldToLocal(p, q.body.translation()), b: { x: 0, y: 0 }, rel: a - q.body.rotation() }
    : { other: 0, part: -1, a: { x: 0, y: 0 }, b: t, rel: a };
  if (!glueJoint(game, e, g)) return false;
  e.state.glue.push(g);
  sfx('splat', { ...at, strength: 0.5, pitch: 0.7 });
  return true;
}

/** Pulled off: a pop, and it lets go of what it was stuck to. */
function popOff(game: Game, e: Entity) {
  unglueAll(game, e);
  e.rt.poppedAt = game.time;
  sfx('pop', { ...game.localToWorld(e.parts[0], { x: 0, y: RIM }), strength: 0.7, pitch: 1.6 });
}

/** Flying free, it turns so its cup leads. */
function cupFirst(game: Game, p: Part, dt: number) {
  const v = p.body.linvel();
  if (Math.hypot(v.x, v.y) < 3) return;
  let touching = false;
  game.touching(p, () => { touching = true; });
  if (touching) return;
  const want = Math.atan2(-v.x, v.y), a = p.body.rotation(), d = wrap(want - a), w = p.body.angvel();
  p.body.setAngvel(w + (d * TURN - w * TURN_DAMP) * dt, true);
}
