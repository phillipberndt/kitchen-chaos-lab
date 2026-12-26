// Clothes peg: a wooden spring clip. Let go with its jaw on a string, a coat hanger's bar or a
// board's end it snaps shut on it and holds there (on a string or a bar it hangs jaw up, as on a
// clothesline), with whatever else is in its jaw: a second string, a sheet of paper, any light
// thing. Clipped on, it holds a light thing let go at its jaw too (paper hangs from it; pulled
// away by a finger it slides out), and a string tied to it holds a weight. Squeezed (something landing on or running into its lever end,
// a squash, a tap) it opens with a click and lets go of all it holds, itself included, and snaps
// shut again a moment later. Wood: it burns.
import RAPIER from '@dimforge/rapier2d-deterministic-compat';
import { Container, Sprite } from 'pixi.js';
import { clearBelow, turnEntity } from '../assists';
import { Entity, Game, OBJ_GROUPS, Part, Vec, register, mass } from '../game';
import { sfx } from '../sound';
import { RADIUS } from '../strokes';
import { sprite } from '../view';
import { noContacts } from './gear';

/** Half length and thickness; where it pinches (part-local, jaw to the left); its lever end starts at LEVER. */
const HX = 0.36, HY = 0.09, JAW: Vec = { x: -0.25, y: 0 }, LEVER = 0.08;
/** Let go with its jaw this close to something, it clips on; things this close to the jaw then are pinched too. */
const REACH = 0.3, PINCH = 0.15;
/** It pinches things lighter than this (mass units): paper, a teacup, keys. */
const LIGHT = 0.25;
/** Squeezed by something running into the lever faster than this (units/s), at least LIGHT_HIT heavy; open this long. */
const SQUEEZE = 1, LIGHT_HIT = 0.1, OPEN_T = 0.4;

/**
 * Pinched: part `part` of entity `e` at (lx, ly) on it, held at (px, py) on the peg; `rel` the
 * other's turn minus the peg's when fixed (what it is clipped on), null when it hangs from the jaw.
 */
interface Clip { e: number; part: number; lx: number; ly: number; px: number; py: number; rel: number | null }

register({
  kind: 'clothespeg',
  gives: ['pin', 'string', 'drop'],
  takes: ['string', 'push', 'weight', 'squash'],
  material: { flammable: { ignite: 320, burnTime: 4 }, sound: 'wood' },

  create(game, e, x, y) {
    e.state.clips ??= [];
    e.state.open ??= 0;
    const view = new Container(), shut = sprite('clothespeg', 0.76, 0.22), open = sprite('clothespeg_open', 0.76, 0.32);
    view.addChild(shut, open);
    e.rt.shut = shut;
    e.rt.openView = open;
    game.addPart(e, x, y, 0, [RAPIER.ColliderDesc.cuboid(HX, HY).setDensity(0.8).setFriction(0.8).setRestitution(0.2).setCollisionGroups(OBJ_GROUPS)], view);
    e.rt.joints = [];
  },

  restoreLinks(game, e) { e.state.clips = (e.state.clips as Clip[]).filter((c) => join(game, e, c)); },

  update(game, e, dt) {
    const p = e.parts[0], s = e.state;
    if (game.held === p) { e.rt.wasHeld = true; e.rt.freeUntil = game.time + OPEN_T; return; }
    if (e.rt.wasHeld) { e.rt.wasHeld = false; clip(game, e); }
    if (game.time > (e.rt.freeUntil ?? 0)) unfree(game, e);
    if (s.open > 0) {
      s.open = Math.max(0, s.open - dt);
      if (s.open === 0) sfx('click', { ...p.body.translation(), strength: 0.5, pitch: 1.6 });
    }
    // Something it held is gone (a string burnt through, a sheet of paper burnt): it keeps the
    // rest, and what hangs from its jaw only while what it is clipped on is all still there.
    const clips = s.clips as Clip[], keep = (c: Clip) => { const o = game.entities.get(c.e)?.parts[c.part]; return !!o && !o.removed; };
    if (!clips.every(keep)) {
      const on = clips.every((c) => c.rel === null || keep(c));
      rejoin(game, e, clips.filter((c) => keep(c) && (c.rel !== null || on)));
    }
    // Something hanging from its jaw taken by a finger slides out of it.
    const held = game.held && clips.find((c) => c.rel === null && game.entities.get(c.e)?.parts.includes(game.held!));
    if (held) rejoin(game, e, (s.clips as Clip[]).filter((c) => c !== held));
  },

  /** Not idle while open (it snaps shut) or passing what it was clipped on (it meets it again). */
  idle: (game, e) => !(e.state.open > 0) && !e.rt.free?.length,

  grabbed(game, e) { letGo(game, e); },

  // Clipped on a board that is cut: it holds on to the piece there.
  strokeCut(game, e, old, pieceOf) {
    const clips = e.state.clips as Clip[];
    if (!clips.some((c) => c.e === old.id)) return;
    rejoin(game, e, clips.flatMap((c) => {
      if (c.e !== old.id) return [c];
      const q = pieceOf({ x: c.lx, y: c.ly });
      return q ? [{ ...c, e: q.id, part: 0 }] : [];
    }));
  },

  // Let go while building: it clips on to what is at its jaw (and stays where that holds it).
  released(game, e) { clip(game, e); },

  // Clipped on, a light thing let go at its jaw is pinched too, hanging from it; something let go
  // above its lever, sticking out sideways, comes down right on it.
  catchRelease(game, e, other) {
    const p = e.parts[0];
    if (!e.state.clips.length || e.state.open > 0 || game.held === p || other.parts.some((q) => q.tag === 'rope')) return false;
    const jaw = game.localToWorld(p, JAW), n = game.nearest(jaw, (o) => o === other);
    if (!n) return false;
    if (n.dist > REACH || !light(other)) { aboveLever(game, e, other); return false; }
    // Turned to hang straight down from the jaw by that point.
    const main = other.parts.find((q) => !q.removed)!, c = main.body.translation();
    const v = { x: c.x - n.point.x, y: c.y - n.point.y }, r = Math.hypot(v.x, v.y);
    turnEntity(game, other, main, Math.PI / 2 - Math.atan2(v.y, v.x));
    const d = { x: jaw.x - c.x, y: jaw.y + r - c.y };
    for (const q of other.parts) {
      if (q.removed) continue;
      const t = q.body.translation();
      q.body.setTranslation({ x: t.x + d.x, y: t.y + d.y }, true);
      q.body.setLinvel(p.body.linvel(), true);
      game.resetMotion(q);
    }
    game.world.propagateModifiedBodyPositionsToColliders();
    pinch(game, e, other, n.part, jaw, false);
    sfx('snap', { ...jaw, strength: 0.4, pitch: 2 });
    return true;
  },

  poke(game, e) { squeeze(game, e); return true; },

  // A tap while building: taking hold of it let go of what it is clipped on, so it clips on again.
  buildPoke(game, e) { clip(game, e); },

  squash(game, e) { squeeze(game, e); },

  hit(game, e, part, at, speed, by) {
    if (speed < SQUEEZE || by.parts.includes(game.held!) || mass(by) < LIGHT_HIT) return;
    if ((e.state.clips as Clip[]).some((c) => c.e === by.id)) return;
    if (game.worldToLocal(part, at).x > LEVER) squeeze(game, e);
  },

  render(game, e) {
    const open = e.state.open > 0;
    (e.rt.shut as Sprite).visible = !open;
    (e.rt.openView as Sprite).visible = open;
    void game;
  },
});

/** `other` let go above its lever sticking out sideways (it lies clipped on a shelf's edge): moved over its middle. */
function aboveLever(game: Game, e: Entity, other: Entity) {
  const p = e.parts[0], main = other.parts.find((q) => !q.removed);
  if (!main || Math.abs(Math.cos(p.body.rotation())) < 0.9 || other.def.appliance) return;
  const mid = game.localToWorld(p, { x: (LEVER + HX) / 2, y: 0 }), t = main.body.translation();
  if (Math.abs(t.x - mid.x) > 0.8 || t.y > mid.y - 0.2 || t.y < mid.y - 3 || !clearBelow(game, other, e, t, mid.y)) return;
  for (const q of other.parts) {
    if (q.removed) continue;
    const u = q.body.translation();
    q.body.setTranslation({ x: u.x + mid.x - t.x, y: u.y }, true);
    q.body.setLinvel({ x: 0, y: q.body.linvel().y }, true);
  }
  game.world.propagateModifiedBodyPositionsToColliders();
}

const light = (o: Entity) => !o.def.appliance && o.def.kind !== 'stroke' && mass(o) < LIGHT;

/** Opens: lets go of everything, then snaps shut again by itself. */
function squeeze(game: Game, e: Entity) {
  const p = e.parts[0];
  if (e.state.open > 0) return;
  e.state.open = OPEN_T;
  letGo(game, e);
  p.body.wakeUp();
  sfx('click', { ...p.body.translation(), strength: 0.6, pitch: 1.1 });
}

/**
 * Let go: clips on to what is nearest its jaw, if within REACH (a string or a coat hanger's bar:
 * turned jaw up and moved onto it), then pinches what else is at the jaw.
 */
function clip(game: Game, e: Entity) {
  const p = e.parts[0];
  if (p.removed || e.state.open > 0) return;
  // (Let go with what it is clipped on, as part of it, it clips on again where it is.)
  unclip(game, e);
  unfree(game, e);
  e.state.clips = [];
  // (A drawing only at one of its ends: a peg let go on a shelf's top just lies there.)
  const can = (o: Entity, q: Part, at: Vec) => o !== e && (q.tag === 'rope' || (o.def.kind === 'stroke' ? nearEnd(game, o, at) : o.def.kind === 'coathanger' || light(o)));
  let jaw = game.localToWorld(p, JAW);
  const at = jaw, n = game.nearest(jaw, (o, q) => can(o, q, at));
  if (!n || n.dist > REACH) return;
  if (n.part.tag === 'rope' || n.entity.def.kind === 'coathanger') {
    // Jaw up, as on a clothesline.
    const a = p.body.rotation(), up = Math.PI / 2 + Math.round((a - Math.PI / 2) / (2 * Math.PI)) * 2 * Math.PI;
    turnEntity(game, e, p, up - a);
  }
  jaw = game.localToWorld(p, JAW);
  const to = n.inside ? jaw : n.point, t = p.body.translation();
  p.body.setTranslation({ x: t.x + to.x - jaw.x, y: t.y + to.y - jaw.y }, true);
  p.body.setLinvel(n.part.body.linvel(), true);
  p.body.setAngvel(0, true);
  game.resetMotion(p);
  game.world.propagateModifiedBodyPositionsToColliders();
  pinch(game, e, n.entity, n.part, to, true);
  // And what else is at its jaw: a second string (the nearest segment of each), paper.
  const seen = new Set<Entity>([n.entity]);
  for (const { entity, part } of game.inBox(to, { x: PINCH, y: PINCH })) {
    if (seen.has(entity) || !can(entity, part, to)) continue;
    const m = game.nearest(to, (o, q) => o === entity && (q.tag === 'rope') === (part.tag === 'rope'));
    if (!m || m.dist > PINCH) continue;
    seen.add(entity);
    pinch(game, e, entity, m.part, to, m.part.tag !== 'rope' && !light(entity));
  }
  sfx('snap', { ...to, strength: 0.5, pitch: 2 });
}

/** Whether world point `at` is within REACH of an end of drawing `o` (its rounded end, so also its corners there). */
function nearEnd(game: Game, o: Entity, at: Vec) {
  const pts = o.state.points as number[][], l = game.worldToLocal(o.parts[0], at);
  return [pts[0], pts[pts.length - 1]].some(([x, y]) => Math.hypot(l.x - x, l.y - y) <= REACH + RADIUS);
}

/** Lets go of all it holds, then holds `clips` again (clipped on first, so what hangs from the jaw passes it). */
function rejoin(game: Game, e: Entity, clips: Clip[]) {
  unclip(game, e);
  e.state.clips = [];
  for (const c of [...clips].sort((a, b) => Number(a.rel === null) - Number(b.rel === null))) if (join(game, e, c)) e.state.clips.push(c);
}

/** Pinches `part` of `o` at world point `at`: fixed to it (`fixed`), or hanging from the jaw. */
function pinch(game: Game, e: Entity, o: Entity, part: Part, at: Vec, fixed: boolean) {
  const p = e.parts[0], l = game.worldToLocal(part, at), pl = game.worldToLocal(p, at);
  const c: Clip = { e: o.id, part: o.parts.indexOf(part), lx: l.x, ly: l.y, px: pl.x, py: pl.y, rel: fixed ? part.body.rotation() - p.body.rotation() : null };
  if (join(game, e, c)) e.state.clips.push(c);
}

function join(game: Game, e: Entity, c: Clip): boolean {
  const o = game.entities.get(c.e)?.parts[c.part], p = e.parts[0];
  if (!o || o.removed || p.removed) return false;
  const a = { x: c.px, y: c.py }, b = { x: c.lx, y: c.ly };
  const data = c.rel === null ? RAPIER.JointData.revolute(a, b) : RAPIER.JointData.fixed(a, c.rel, b, 0), joints = e.rt.joints as RAPIER.ImpulseJoint[];
  // What hangs from the jaw passes what the peg is clipped on (paper from a peg on a shelf's edge hangs down past it).
  if (c.rel === null) for (const h of e.state.clips as Clip[]) {
    const q = h.rel !== null && game.entities.get(h.e)?.parts[h.part];
    if (q && !q.removed && q !== o) joints.push(noContacts(game, o.body, q.body));
  }
  joints.push(game.joint(data, p.body, o.body));
  return true;
}

/**
 * Lets go of all it holds. What it was clipped on (a hanger's bar, a board's end) is in its jaw,
 * inside its outline: they pass each other until it has been free of the finger for OPEN_T s, so
 * it drops off instead of staying caught on it.
 */
function letGo(game: Game, e: Entity) {
  const on = (e.state.clips as Clip[]).flatMap((c) => { const q = c.rel !== null && game.entities.get(c.e)?.parts[c.part]; return q && !q.removed ? [q.body] : []; });
  unclip(game, e);
  e.state.clips = [];
  unfree(game, e);
  e.rt.free = on.map((b) => noContacts(game, e.parts[0].body, b));
  e.rt.freeUntil = game.time + OPEN_T;
}

function unfree(game: Game, e: Entity) {
  for (const j of (e.rt.free ?? []) as RAPIER.ImpulseJoint[]) if (game.world.getImpulseJoint(j.handle)) game.world.removeImpulseJoint(j, true);
  e.rt.free = [];
}

function unclip(game: Game, e: Entity) {
  for (const j of e.rt.joints as RAPIER.ImpulseJoint[]) if (game.world.getImpulseJoint(j.handle)) game.world.removeImpulseJoint(j, true);
  e.rt.joints = [];
}
