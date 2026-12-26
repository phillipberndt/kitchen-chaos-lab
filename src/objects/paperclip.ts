// Paper clip: a small, light steel wire clip. Let go with one of its ends at a sheet of paper it
// clips on to it there, like a tiny peg (and the paper comes along with it); at a string, a coat
// hanger or another paper clip it hooks on by that end and dangles there (straight down, where
// what it hooks on hangs), so clips let go one at another's end make a chain. The fishing hook
// catches it, the clothes peg pinches it; steel: the magnet pulls it (and the chain hanging on it
// comes along), it shorts a running toaster, it tinkles. Grabbing it takes it off what it is on,
// with what hangs on it.
import RAPIER from '@dimforge/rapier2d-deterministic-compat';
import { fixedInPlace, rigidGroup, settle } from '../build';
import { Entity, G_OBJ, Game, OBJ_GROUPS, Part, Vec, groups, register } from '../game';
import { sfx } from '../sound';
import { partView } from '../view';

/** Half length and width; its two ends (part-local). */
const HX = 0.2, HY = 0.06, ENDS: Vec[] = [{ x: -0.17, y: 0 }, { x: 0.17, y: 0 }];
/** Let go with an end this close to something it takes, it clips or hooks on. */
const REACH = 0.25;

/** On part `part` of entity `e` at (lx, ly) on it, by end `end`; `rel` its turn against it when clipped (paper), null when it dangles. */
interface Link { e: number; part: number; lx: number; ly: number; end: number; rel: number | null }

register({
  kind: 'paperclip',
  gives: ['metal', 'pin'],
  takes: ['metal', 'string'],
  material: { metal: true, heatRate: 1 },

  create(game, e, x, y) {
    e.state.link ??= null;
    const p = game.addPart(e, x, y, 0, [
      RAPIER.ColliderDesc.cuboid(HX, HY).setDensity(1.5).setFriction(0.6).setRestitution(0.2).setCollisionGroups(OBJ_GROUPS),
      // For a finger (a clip lying on a shelf is hard to hit): it meets nothing.
      RAPIER.ColliderDesc.cuboid(HX + 0.06, 0.2).setDensity(0).setCollisionGroups(groups(G_OBJ, 0)),
    ],
      partView('paperclip', 0.4, 0.14));
    p.body.setAngularDamping(0.5);
    e.view.zIndex = 4;
  },

  restoreLinks(game, e) { if (e.state.link && !join(game, e, e.state.link)) e.state.link = null; },

  update(game, e) {
    const p = e.parts[0], l = e.state.link as Link | null;
    if (game.held === p) { e.rt.wasHeld = true; return; }
    if (e.rt.wasHeld) { e.rt.wasHeld = false; clipOn(game, e); }
    const q = l && game.entities.get(l.e)?.parts[l.part];
    if (l && (!q || q.removed)) unlink(game, e);
  },

  grabbed(game, e) { unlink(game, e); },

  released(game, e) { clipOn(game, e); },

  // A tap while building: taking hold of it took it off what it is on, so it goes back on.
  buildPoke(game, e) { clipOn(game, e); },
});

/** The things an end takes: paper (clipped on), string, a coat hanger and other clips (hooked on). */
function takes(o: Entity, q: Part) {
  return q.tag === 'rope' || o.def.kind === 'paper' || o.def.kind === 'coathanger' || o.def.kind === 'paperclip';
}

/** Let go: the end nearest something it takes clips or hooks on there, if within REACH and nothing (the fishing hook, a peg) holds it already. */
function clipOn(game: Game, e: Entity) {
  const p = e.parts[0];
  if (e.state.link || heldBy(game, e)) return;
  let best: { end: number; o: Entity; q: Part; at: Vec; d: number } | null = null;
  ENDS.forEach((end, i) => {
    const w = game.localToWorld(p, end);
    // (Solid parts only: not a finger's collider, its own included.)
    const n = game.nearest(w, (o, q, c) => o !== e && (c.collisionGroups() & 0xffff) !== 0 && !hangsOn(game, o, e) && takes(o, q));
    if (!n || n.dist > REACH || (best && n.dist >= best.d)) return;
    // Onto another clip: by its nearer end, so they chain.
    const at = n.entity.def.kind === 'paperclip' ? nearer(game, n.part, w) : n.inside ? w : n.point;
    best = { end: i, o: n.entity, q: n.part, at, d: n.dist };
  });
  if (!best) return;
  const { end, o, q, at } = best as { end: number; o: Entity; q: Part; at: Vec };
  const paper = o.def.kind === 'paper';
  // Hooked on something that hangs (not lying on the floor), it hangs straight down from that end.
  if (!paper && rigidGroup(game, o).some((x) => fixedInPlace(game, x))) p.body.setRotation(ENDS[end].x > 0 ? -Math.PI / 2 : Math.PI / 2, true);
  const w = game.localToWorld(p, ENDS[end]), t = p.body.translation();
  p.body.setTranslation({ x: t.x + at.x - w.x, y: t.y + at.y - w.y }, true);
  p.body.setLinvel(q.body.linvel(), true);
  p.body.setAngvel(0, true);
  game.resetMotion(p);
  game.world.propagateModifiedBodyPositionsToColliders();
  const l = game.worldToLocal(q, at), link: Link = { e: o.id, part: o.parts.indexOf(q), lx: l.x, ly: l.y, end, rel: paper ? p.body.rotation() - q.body.rotation() : null };
  if (!join(game, e, link)) return;
  e.state.link = link;
  sfx('metal', { ...at, strength: 0.25, pitch: 2.4 });
}

/**
 * Something else holds it by a joint (the fishing hook, a peg, the magnet): not what hangs on it,
 * a string tied on or a clip hooked on.
 */
function heldBy(game: Game, e: Entity) {
  let found = false;
  game.world.impulseJoints.forEachJointHandleAttachedToRigidBody(e.parts[0].body.handle, (h) => {
    const j = game.world.getImpulseJoint(h);
    for (const b of j ? [j.body1(), j.body2()] : []) {
      const ud = b.userData as { entity: Entity; part: Part } | undefined;
      if (ud && ud.entity !== e && ud.part.tag !== 'rope' && !(ud.entity.def.kind === 'paperclip' && ud.entity.state.link?.e === e.id)) found = true;
    }
  });
  return found;
}

/** Paper `paper` crumpled into a ball: the clips on it come off (while building they drop onto what is below). */
export function unclipFrom(game: Game, paper: Entity) {
  for (const o of game.entities.values()) {
    if (o.def.kind !== 'paperclip' || o.state.link?.e !== paper.id) continue;
    unlink(game, o);
    if (game.building) settle(game, rigidGroup(game, o));
  }
}

/** The end of clip part `q` nearer `w` (world). */
function nearer(game: Game, q: Part, w: Vec) {
  const [a, b] = ENDS.map((v) => game.localToWorld(q, v));
  return Math.hypot(a.x - w.x, a.y - w.y) < Math.hypot(b.x - w.x, b.y - w.y) ? a : b;
}

/** Clip `o` hangs on clip `e`, directly or down a chain (hooking `e` onto it would make a ring). */
function hangsOn(game: Game, o: Entity, e: Entity): boolean {
  for (let c: Entity | undefined = o, i = 0; c && c.def.kind === 'paperclip' && i < 50; i++) {
    const l = c.state.link as Link | null;
    if (!l) return false;
    if (l.e === e.id) return true;
    c = game.entities.get(l.e);
  }
  return false;
}

function join(game: Game, e: Entity, l: Link): boolean {
  const q = game.entities.get(l.e)?.parts[l.part], p = e.parts[0];
  if (!q || q.removed || p.removed) return false;
  const a = ENDS[l.end], b = { x: l.lx, y: l.ly };
  e.rt.joint = game.joint(l.rel === null ? RAPIER.JointData.revolute(a, b) : RAPIER.JointData.fixed(a, 0, b, l.rel), p.body, q.body);
  return true;
}

function unlink(game: Game, e: Entity) {
  const j = e.rt.joint as RAPIER.ImpulseJoint | undefined;
  if (j && game.world.getImpulseJoint(j.handle)) game.world.removeImpulseJoint(j, true);
  e.rt.joint = undefined;
  e.state.link = null;
}
