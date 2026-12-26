// Nail: a sharp steel nail (it pops balloons; the magnet pulls it). Let go touching a drawing, it
// stands up in it point first. Hit hard on its head (a hammer, a dropped book, a bowling ball) while
// its point is in something, it is driven in, and like a tack it pins what it went through to the
// wall: one nail makes a hinge (a loose cardboard plank on it is a seesaw), an object it goes through
// hangs on it. Its head still sticks out. Grab a standing or driven nail to pull it out.
//
// A standing nail is welded to what it stands in, so it goes along when that is dragged or falls.
// A driven nail is fixed for good, and a revolute joint at its point holds what it went through.
import RAPIER from '@dimforge/rapier2d-deterministic-compat';
import { Entity, Game, OBJ_GROUPS, Part, Vec, register, rot, mass } from '../game';
import { sfx } from '../sound';
import { isLoose } from '../strokes';
import { partView } from '../view';

/** Sprite size (48 × 120 viewBox); head on top (local -y), point down. */
const W = 0.24, H = 0.6;
const HEAD = { y: -0.25, hx: 0.1, hy: 0.03 };
const TIP_Y = 0.28;
/** Let go within this of a drawing (from its middle), it stands up in it; the point goes this far in. */
const STAND_REACH = 0.5, SET_DEPTH = 0.02;
/** Something at least DRIVE_M heavy hitting its head faster than DRIVE_V drives it in by SINK. */
const DRIVE_V = 3, DRIVE_M = 0.5, SINK = 0.3;
/** Its point within POINT_GAP of something, its head at least HEAD_GAP from it: it stands in it. */
const POINT_GAP = 0.08, HEAD_GAP = 0.3;

/** What it stands in or was driven through: entity id and part index; `a`/`b`: the joint's anchors (nail, target local). */
interface Hold { other: number; part: number; a?: Vec; b?: Vec }

register({
  kind: 'nail',
  gives: ['sharp', 'metal', 'pin'],
  takes: ['push', 'metal'],
  material: { metal: true, sharp: true, heatRate: 0.8, sound: 'metal' },

  create(game, e, x, y) {
    const col = (c: RAPIER.ColliderDesc) => c.setDensity(4).setFriction(0.6).setRestitution(0.2).setCollisionGroups(OBJ_GROUPS);
    const p = game.addPart(e, x, y, 0, [
      col(RAPIER.ColliderDesc.cuboid(HEAD.hx, HEAD.hy).setTranslation(0, HEAD.y)),
      col(RAPIER.ColliderDesc.convexHull(new Float32Array([-0.04, -0.22, 0.04, -0.22, 0.04, 0.19, 0, TIP_Y, -0.04, 0.19]))!),
    ], partView('nail', W, H));
    e.view.zIndex = 1; // behind drawings, so its point goes into them
    if (e.state.driven) {
      p.body.setBodyType(RAPIER.RigidBodyType.Fixed, true);
      p.body.collider(1).setSensor(true);
    }
  },

  restoreLinks(game, e) {
    const t = e.state.set && target(game, e.state.set);
    if (t) weld(game, e, t.part);
    else if (e.state.set) pullOut(game, e);
  },

  // What it stands in or was driven through is sawn apart: it holds the piece there.
  strokeCut(game, e, old, pieceOf) {
    const s = e.state, h: Hold | undefined = s.set ?? s.driven, p = e.parts[0];
    if (!h || h.other !== old.id) return;
    const q = pieceOf(s.set ? game.worldToLocal(old.parts[0], pointAt(game, p)) : h.b!);
    const j = e.rt.joint as RAPIER.ImpulseJoint | undefined;
    if (j && game.world.getImpulseJoint(j.handle)) game.world.removeImpulseJoint(j, true);
    e.rt.joint = undefined;
    e.rt.linked = false;
    if (!q) { if (s.set) pullOut(game, e); return; }
    h.other = q.id;
    h.part = 0;
    if (s.set) weld(game, e, q.parts[0]); else link(game, e);
  },

  // Picked up while standing: pulled out first, so it doesn't bring its board along.
  grabbed(game, e) { if (e.state.set) pullOut(game, e); },

  released(game, e) {
    if (stand(game, e)) return true;
    pullOut(game, e);
  },

  update(game, e) {
    const p = e.parts[0], s = e.state, held = game.held === p;
    if (held && (s.set || s.driven)) pullOut(game, e);
    if (e.rt.wasHeld && !held) stand(game, e);
    e.rt.wasHeld = held;
    if (held) return;
    if (s.set || s.driven) link(game, e);
    if (e.rt.drive !== undefined) drive(game, e, e.rt.drive);
    e.rt.drive = undefined;
  },

  // Hit hard on the head: driven in on its next step (not inside the impact loop).
  hit(game, e, part, at, speed, by) {
    if (e.state.driven || speed < DRIVE_V || mass(by) < DRIVE_M) return;
    const l = game.worldToLocal(part, at);
    if (l.y < HEAD.y + 0.06 && Math.abs(l.x) < HEAD.hx + 0.08) e.rt.drive = by.id;
  },
});

const pointAt = (game: Game, p: Part) => game.localToWorld(p, { x: 0, y: TIP_Y });

function target(game: Game, h: Hold): { entity: Entity; part: Part } | null {
  const o = game.entities.get(h.other), part = o?.parts[h.part];
  return o && part && !part.removed ? { entity: o, part } : null;
}

/**
 * Hidden guide: let go touching a drawing, it stands up in it point first, square to its surface.
 * Returns whether it did.
 */
function stand(game: Game, e: Entity): boolean {
  const p = e.parts[0], c = p.body.translation();
  if (e.state.driven) return false;
  const n = game.nearest(c, (o) => o.def.kind === 'stroke');
  if (!n || n.dist > STAND_REACH) return false;
  // Out of the surface towards the nail (lying inside the drawing: straight up).
  const d = n.dist > 1e-3 ? { x: (c.x - n.point.x) / n.dist, y: (c.y - n.point.y) / n.dist } : { x: 0, y: -1 };
  pullOut(game, e);
  const a = Math.atan2(d.x, -d.y), tip = rot(a, { x: 0, y: TIP_Y });
  p.body.setRotation(a, true);
  p.body.setTranslation({ x: n.point.x - d.x * SET_DEPTH - tip.x, y: n.point.y - d.y * SET_DEPTH - tip.y }, true);
  p.body.setLinvel({ x: 0, y: 0 }, true);
  p.body.setAngvel(0, true);
  game.resetMotion(p);
  game.world.propagateModifiedBodyPositionsToColliders();
  e.state.set = { other: n.entity.id, part: n.entity.parts.indexOf(n.part) } as Hold;
  weld(game, e, n.part);
  sfx('tap', { ...pointAt(game, p), pitch: 0.9 });
  return true;
}

/** Welded on where its point is to `part`, what it stands in. */
function weld(game: Game, e: Entity, part: Part) {
  const p = e.parts[0], tip = pointAt(game, p);
  e.rt.joint = game.joint(RAPIER.JointData.fixed({ x: 0, y: TIP_Y }, 0, game.worldToLocal(part, tip), p.body.rotation() - part.body.rotation()), p.body, part.body);
}

/** Joins a driven nail to what it went through, unless that is a fixed board; a standing one falls when what it stood in is gone. */
function link(game: Game, e: Entity) {
  const p = e.parts[0], s = e.state, h: Hold = s.driven ?? s.set, t = target(game, h);
  if (s.set) { if (!t) pullOut(game, e); return; }
  if (e.rt.linked) return;
  e.rt.linked = true;
  if (t && (t.entity.def.kind !== 'stroke' || isLoose(t.entity))) e.rt.joint = game.joint(RAPIER.JointData.revolute(h.a!, h.b!), p.body, t.part.body);
}

/** Back to a loose nail: no joint, solid, free to move. */
function pullOut(game: Game, e: Entity) {
  const p = e.parts[0], s = e.state, j = e.rt.joint as RAPIER.ImpulseJoint | undefined;
  if (j && game.world.getImpulseJoint(j.handle)) game.world.removeImpulseJoint(j, true);
  e.rt.joint = undefined;
  e.rt.linked = false;
  if (!s.set && !s.driven) return;
  s.set = undefined;
  s.driven = undefined;
  p.body.collider(1).setSensor(false);
  p.body.setBodyType(RAPIER.RigidBodyType.Dynamic, true);
}

/** Driven in: sunk along its length, fixed, pinning what its point was in. `by`: the hitter, which it can't go into. */
function drive(game: Game, e: Entity, by: number) {
  const p = e.parts[0], s = e.state, tip = pointAt(game, p);
  let t = s.set ? target(game, s.set) : null;
  if (!t) {
    const head = game.localToWorld(p, { x: 0, y: HEAD.y });
    const ok = (o: Entity, q: Part) => o !== e && o.id !== by && game.held !== q;
    const n = game.nearest(tip, ok);
    if (!n || n.dist > POINT_GAP) return;
    // Standing up out of it, not lying on it.
    const h = game.nearest(head, (_o, q) => q === n.part);
    if (h && h.dist < HEAD_GAP) return;
    t = n;
  }
  pullOut(game, e);
  const axis = rot(p.body.rotation(), { x: 0, y: 1 }), c = p.body.translation();
  // The hinge: just inside the surface, about a board's middle.
  const pivot = { x: tip.x + axis.x * 0.06, y: tip.y + axis.y * 0.06 };
  p.body.setBodyType(RAPIER.RigidBodyType.Fixed, true);
  p.body.setTranslation({ x: c.x + axis.x * SINK, y: c.y + axis.y * SINK }, true);
  p.body.setLinvel({ x: 0, y: 0 }, true);
  p.body.setAngvel(0, true);
  // Only the head sticks out; the shank inside would shove what lies under the target.
  p.body.collider(1).setSensor(true);
  game.resetMotion(p);
  game.world.propagateModifiedBodyPositionsToColliders();
  s.driven = { other: t.entity.id, part: t.entity.parts.indexOf(t.part), a: game.worldToLocal(p, pivot), b: game.worldToLocal(t.part, pivot) } as Hold;
  sfx('thwack', { ...tip, strength: 0.8, pitch: 1.3 });
  sfx('metal', { ...tip, strength: 0.6, pitch: 1.5 });
}
