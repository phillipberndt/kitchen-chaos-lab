// Tape roll: a roll of sticky tape. It rolls, and small light things it touches (popcorn, coins,
// a Mentos; four at most) stick on its rim and roll along with it, katamari-style. Thrown at a
// wall or a steep drawing, it sticks there (glued like the egg's yolk) and catches small things
// that fly into it. A tap (or grabbing it) rips it free of everything: what it carried drops off.
// Plastic and paper: it burns.
// What it carries stops being a thing of its own until then: only its picture rides on the rim, so
// the roll rolls on smoothly instead of hopping over what sticks out.
import RAPIER from '@dimforge/rapier2d-deterministic-compat';
import { Container } from 'pixi.js';
import { Entity, Game, OBJ_GROUPS, Part, Vec, register } from '../game';
import { sfx } from '../sound';
import { RADIUS } from '../strokes';
import { partView } from '../view';
import { Glue, glueCut, glueJoint, unglueAll } from './egg';

const R = 0.2, MAX = 4;
/** What it picks up: single things lighter than this, no bigger than SMALL across their middle. */
const LIGHT = 0.25, SMALL = 0.16;
/** Running into a wall or a surface steeper than about 60° faster than this (units/s), it sticks there. */
const THROWN_V = 3, STEEP = 0.5;
/** It sticks only coming at the surface head-on: this much of its speed goes into it (falling past a steep bit, it does not). */
const HEAD_ON = 0.7;
/** Seconds what dropped off must be clear of the roll before it sticks again. */
const CLEAR = 0.5;
/** Let go this close to a ramp's top end, it sits on the top end. */
const TOP_REACH = 0.7;

/** A thing on the rim: what to bring back when it comes off, and where it sits (local to the roll). */
interface Carried { kind: string; state: any; x: number; y: number; a: number }

register({
  kind: 'tape',
  gives: ['sticky', 'roll'],
  takes: ['push', 'slope', 'fire'],
  material: { flammable: { ignite: 330, burnTime: 5 }, heatRate: 0.5, sound: 'soft' },

  create(game, e, x, y) {
    e.state.glue ??= [];
    e.state.carried ??= [];
    e.rt.joints = [];
    e.rt.views = [];
    const c = RAPIER.ColliderDesc.ball(R).setDensity(0.8).setFriction(0.9).setRestitution(0.1).setCollisionGroups(OBJ_GROUPS);
    const p = game.addPart(e, x, y, 0, [c], partView('tape', 0.44, 0.44));
    p.body.setAngularDamping(0.4);
  },

  // The wall glue, and the pictures of what it carries (made from a real one, which goes again).
  restoreLinks(game, e) {
    e.state.glue = e.state.glue.filter((g: Glue) => glueJoint(game, e, g));
    for (const c of e.state.carried as Carried[]) {
      const o = game.add(c.kind, 0, -10, structuredClone(c.state));
      ride(game, e, o, c);
    }
  },

  strokeCut(game, e, old, pieceOf) { glueCut(game, e, old, pieceOf); },

  update(game, e) {
    const p = e.parts[0], s = e.state;
    const held = game.held === p, letGo = e.rt.wasHeld && !held;
    e.rt.wasHeld = held;
    if (held) { if (s.glue.length || s.carried.length) ripOff(game, e); return; }
    if (letGo) toRampTop(game, e);
    const v = p.body.linvel(), prev: Vec = e.rt.v ?? v;
    e.rt.v = { x: v.x, y: v.y };
    if (Math.hypot(prev.x, prev.y) > THROWN_V) toWall(game, e, p, prev);
    // What dropped off sticks again only once it has been clear of the roll for a moment.
    const take: Entity[] = [], dropped: Map<number, number> = e.rt.dropped ??= new Map();
    game.touching(p, ({ entity, part }) => {
      if ((dropped.get(entity.id) ?? -1) > game.time) dropped.set(entity.id, game.time + CLEAR);
      else if (!take.includes(entity) && small(game, entity, part)) take.push(entity);
    });
    for (const o of take.slice(0, MAX - s.carried.length)) pickUp(game, e, o);
  },

  released(game, e) { toRampTop(game, e); },

  poke(game, e) { ripOff(game, e); return true; },

  // Burnt away: what it carried drops off.
  burnOut(game, e) { ripOff(game, e, false); game.remove(e); },
});

function small(game: Game, o: Entity, part: Part) {
  // Not burning or alight (it would stop burning on the rim), nor a blob of ketchup.
  if (o.def.kind === 'stroke' || o.def.kind === 'ketchupblob' || part.burn > 0 || o.state.lit) return false;
  if (o.parts.length !== 1 || game.held === part || !part.body.isDynamic() || part.body.mass() >= LIGHT) return false;
  // Not tacked, glued or tied to anything.
  let joined = false;
  game.world.impulseJoints.forEachJointHandleAttachedToRigidBody(part.body.handle, () => { joined = true; });
  if (joined) return false;
  for (let i = 0; i < part.body.numColliders(); i++) {
    if (halfWidth(part.body.collider(i).shape as any) > SMALL) return false;
  }
  return true;
}

/** Half its thickness the thin way (a flat coin, a paper plane are thin). */
function halfWidth(sh: { halfExtents?: Vec; radius?: number; borderRadius?: number; vertices?: Float32Array }) {
  if (sh.halfExtents) return Math.min(sh.halfExtents.x, sh.halfExtents.y) + (sh.borderRadius ?? 0);
  if (sh.vertices) {
    const xs = sh.vertices.filter((_, i) => i % 2 === 0), ys = sh.vertices.filter((_, i) => i % 2 === 1);
    return Math.min(Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys)) / 2 + (sh.borderRadius ?? 0);
  }
  return sh.radius ?? Infinity;
}

/** `o` sticks on the rim where it touches, half sunk into the tape. */
function pickUp(game: Game, e: Entity, o: Entity) {
  const p = e.parts[0], q = o.parts[0], l = game.worldToLocal(p, q.body.translation()), d = Math.hypot(l.x, l.y) || 1;
  const c: Carried = { kind: o.def.kind, state: structuredClone(o.state), x: (l.x * R) / d, y: (l.y * R) / d, a: q.body.rotation() - p.body.rotation() };
  e.state.carried.push(c);
  ride(game, e, o, c);
  sfx('splat', { ...p.body.translation(), strength: 0.3, pitch: 1.6 });
}

/** Moves the picture of `o` onto the roll at `c`; `o` itself is gone. */
function ride(game: Game, e: Entity, o: Entity, c: Carried) {
  const view = o.parts[0].view;
  o.view.removeChild(view);
  game.remove(o);
  view.position.set(c.x, c.y);
  view.rotation = c.a;
  e.parts[0].view.addChild(view);
  e.rt.views.push(view);
}

/** Free of the wall, and what it carried drops off, a little outwards. */
function ripOff(game: Game, e: Entity, sound = true) {
  const p = e.parts[0], v = p.body.linvel(), t = p.body.translation(), dropped = new Map<number, number>();
  unglueAll(game, e);
  for (const view of e.rt.views as Container[]) view.destroy({ children: true });
  e.rt.views = [];
  for (const c of e.state.carried as Carried[]) {
    const d = Math.hypot(c.x, c.y) || 1, w = game.localToWorld(p, { x: (c.x * (R + SMALL)) / d, y: (c.y * (R + SMALL)) / d });
    const o = game.add(c.kind, w.x, Math.min(w.y, -SMALL), c.state), b = o.parts[0].body;
    dropped.set(o.id, game.time + CLEAR);
    b.setRotation(p.body.rotation() + c.a, true);
    b.setLinvel({ x: v.x + (w.x - t.x) * 4, y: v.y + (w.y - t.y) * 4 }, true);
  }
  e.state.carried = [];
  e.rt.dropped = dropped;
  if (sound) sfx('rip', { ...t, strength: 0.6 });
}

/**
 * Touching the wall or a drawing that isn't floor-like, having just come flying into it at `v` (not
 * rolling along a steep bit of a ramp): it sticks there.
 */
function toWall(game: Game, e: Entity, p: Part, v: Vec) {
  const s = e.state, c = p.body.collider(0);
  if (s.glue.length) return;
  let hit: { other: number; part: Part | null } | null = null;
  game.world.contactPairsWith(c, (o) => {
    const body = o.parent(), ud = body?.userData as { entity: Entity; part: Part } | undefined;
    const other = body?.handle === game.ground.handle ? 0 : ud?.entity.def.kind === 'stroke' ? ud.entity.id : -1;
    if (hit || other < 0) return;
    game.world.contactPair(c, o, (m, flipped) => {
      const k = flipped ? -1 : 1, n = { x: m.normal().x * k, y: m.normal().y * k };
      const into = v.x * n.x + v.y * n.y;
      if (m.numContacts() > 0 && n.y < STEEP && into > THROWN_V && into > HEAD_ON * Math.hypot(v.x, v.y)) hit = { other, part: other ? ud!.part : null };
    });
  });
  if (!hit) return;
  const { other, part } = hit as { other: number; part: Part | null }, t = p.body.translation();
  const g: Glue = part
    ? { other, part: 0, a: game.worldToLocal(p, part.body.translation()), b: { x: 0, y: 0 }, rel: p.body.rotation() - part.body.rotation() }
    : { other: 0, part: -1, a: { x: 0, y: 0 }, b: { x: t.x, y: t.y }, rel: p.body.rotation() };
  if (glueJoint(game, e, g)) s.glue.push(g);
  sfx('splat', { ...t, strength: 0.4, pitch: 1.4 });
}

/**
 * Hidden guide: let go near the top end of a ramp (beside, behind or under it, where it would miss
 * the ramp, or on a flat or uphill bit at its very top), it sits on the top end, where the ramp
 * starts going down, and rolls down. Not when thrown.
 */
function toRampTop(game: Game, e: Entity) {
  const p = e.parts[0], c = p.body.translation(), g: Vec | undefined = e.rt.letGo?.v;
  if (g && Math.hypot(g.x, g.y) > THROWN_V) return;
  for (const o of game.entities.values()) {
    if (o.def.kind !== 'stroke' || o.removed || o.parts[0].removed) continue;
    const q = o.parts[0], pts = (o.state.points as [number, number][]).map(([x, y]) => game.localToWorld(q, { x, y }));
    if (pts.length < 2) continue;
    const first = pts[0].y < pts[pts.length - 1].y, top = first ? pts[0] : pts[pts.length - 1], foot = first ? pts[pts.length - 1] : pts[0];
    if (foot.y - top.y < 0.3 * Math.abs(foot.x - top.x) || Math.hypot(c.x - top.x, c.y - top.y) > TOP_REACH) continue;
    // From the top down, the first bit that goes down towards the foot, not straight down.
    const path = first ? pts : [...pts].reverse(), dir = Math.sign(foot.x - top.x);
    const downhill = (a: Vec, b: Vec) => { const l = Math.hypot(b.x - a.x, b.y - a.y); return b.y - a.y > 0.2 * l && (b.x - a.x) * dir > 0.3 * l; };
    let i = 0;
    while (i < path.length - 2 && !downhill(path[i], path[i + 1])) i++;
    const a = path[i], b = path[i + 1], l = Math.hypot(b.x - a.x, b.y - a.y) || 1;
    const d = { x: (b.x - a.x) / l, y: (b.y - a.y) / l }, up = d.x > 0 ? { x: d.y, y: -d.x } : { x: -d.y, y: d.x };
    const k = Math.min(0.2, l / 2), r = R + RADIUS + 0.01;
    p.body.setTranslation({ x: a.x + d.x * k + up.x * r, y: a.y + d.y * k + up.y * r }, true);
    p.body.setLinvel({ x: 0, y: 0 }, true);
    p.body.setAngvel(0, true);
    game.resetMotion(p);
    game.world.propagateModifiedBodyPositionsToColliders();
    return;
  }
}
