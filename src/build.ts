// Build mode: the world stands still while the player sets a machine up (Game.building; main.ts
// switches it with the play button). Dragged things move rigidly with the finger (input.ts) and
// keep their tacks; this module does what letting go of them does there:
//   - the hidden guides run as they do in a running world (assists.ts, then the object's own
//     `released` guide), only without physics to finish the move;
//   - then the thing settles straight down onto whatever is under it (the floor, a drawing,
//     another object's top), resting, not overlapping, when it was let go just above it (within
//     `gap`) or a guide moved it. Let go higher, it stays there, and falls once the machine runs.
//     Tacked things, things hung on something and those whose guide keeps them up (a gear waiting
//     for its tack) stay where they were let go.
import RAPIER from '@dimforge/rapier2d-deterministic-compat';
import { assistRelease } from './assists';
import { Entity, G_OBJ, Game, Part } from './game';
import type { Origin } from './input';
import { sfx } from './sound';

/**
 * `e` and everything joined to it, which moves with it: strokes welded to it, things stuck to a
 * magnet or glued by yolk, a rubber band hooked on, a string tied on and what its other end is tied
 * to. Not through a string to something fixed in place (a nailed board, a plunger stuck to the
 * floor or a wall, a tacked thing): that stays, and the string stays tied to it. Not into a string
 * that holds fast further on (ObjectDef.staysPut): it stays, and its end follows.
 */
export function rigidGroup(game: Game, e: Entity): Entity[] {
  const out = [e], todo = [e];
  while (todo.length) {
    const cur = todo.pop()!;
    for (const p of cur.parts) {
      if (p.removed) continue;
      game.world.impulseJoints.forEachJointHandleAttachedToRigidBody(p.body.handle, (h) => {
        const j = game.world.getImpulseJoint(h);
        if (!j || !game.links(j)) return;
        for (const b of [j.body1(), j.body2()]) {
          const ud = b.userData as { entity: Entity; part: Part } | undefined;
          if (!ud || ud.part.removed || out.includes(ud.entity)) continue;
          if (p.tag === 'rope' && ud.entity !== cur && fixedInPlace(game, ud.entity)) continue;
          if (ud.entity !== cur && ud.entity.def.staysPut?.(game, ud.entity, cur)) continue;
          out.push(ud.entity);
          todo.push(ud.entity);
        }
      });
    }
  }
  return out;
}

/** A part of `e` (of `parts`) is fixed, or joined to the wall or to something fixed (tacked, stuck on by suction, glued down). */
export function fixedInPlace(game: Game, e: Entity, parts = e.parts): boolean {
  let found = false;
  for (const p of parts) {
    if (p.removed) continue;
    if (!p.body.isDynamic()) return true;
    game.world.impulseJoints.forEachJointHandleAttachedToRigidBody(p.body.handle, (h) => {
      const j = game.world.getImpulseJoint(h);
      if (j && game.links(j) && (!j.body1().isDynamic() || !j.body2().isDynamic())) found = true;
    });
  }
  return found;
}

/**
 * Tacked up, or hung on the wall some other way (a joint to the ground, as a yolk glued to the
 * floor), or tied to something fixed in place (a string to a plunger on the wall), or to a string that holds fast.
 */
function hung(game: Game, group: Entity[]) {
  let found = false;
  for (const e of group) for (const p of e.parts) {
    if (p.removed) continue;
    game.world.impulseJoints.forEachJointHandleAttachedToRigidBody(p.body.handle, (h) => {
      const j = game.world.getImpulseJoint(h);
      if (!j || !game.links(j)) return;
      if (j.body1().handle === game.ground.handle || j.body2().handle === game.ground.handle) found = true;
      for (const b of [j.body1(), j.body2()]) {
        const o = (b.userData as { entity: Entity } | undefined)?.entity;
        if (o && !group.includes(o) && (fixedInPlace(game, o) || o.def.staysPut?.(game, o, e))) found = true;
      }
    });
    if (!p.body.isDynamic()) found = true; // a fixed drawing
  }
  return found;
}

/** Colliders of the group that meet objects: not string or sensors. */
function solids(group: Entity[]): RAPIER.Collider[] {
  const out: RAPIER.Collider[] = [];
  for (const e of group) for (const p of e.parts) {
    if (p.removed || p.tag === 'rope') continue;
    for (let i = 0; i < p.body.numColliders(); i++) {
      const c = p.body.collider(i);
      if (!c.isSensor() && ((c.collisionGroups() >>> 16) & G_OBJ)) out.push(c);
    }
  }
  return out;
}

/** Moves every part of the group by (dx, dy), at rest, and brings the world's queries up to date. */
function shift(game: Game, group: Entity[], dx: number, dy: number) {
  for (const e of group) for (const p of e.parts) {
    if (p.removed) continue;
    const t = p.body.translation();
    p.body.setTranslation({ x: t.x + dx, y: t.y + dy }, true);
  }
  game.refresh();
}

function overlaps(game: Game, cols: RAPIER.Collider[], own: Set<number>) {
  let hit = false;
  for (const c of cols) {
    game.world.intersectionsWithShape(c.translation(), c.rotation(), c.shape, () => { hit = true; return false; },
      RAPIER.QueryFilterFlags.EXCLUDE_SENSORS, c.collisionGroups(), undefined, undefined, (o) => !own.has(o.handle));
    if (hit) return true;
  }
  return false;
}

/** How far the group's solid colliders could move straight down before touching something (Infinity: nothing under it). */
function fall(game: Game, cols: RAPIER.Collider[], own: Set<number>) {
  let toi = Infinity;
  for (const c of cols) {
    const hit = game.world.castShape(c.translation(), c.rotation(), { x: 0, y: 1 }, c.shape, 0.002, 60, false,
      RAPIER.QueryFilterFlags.EXCLUDE_SENSORS, c.collisionGroups(), undefined, undefined, (o) => !own.has(o.handle));
    if (hit) toi = Math.min(toi, hit.time_of_impact);
  }
  return toi;
}

/** How high above whatever is under it the group is (0 when it rests on something). Needs a current refresh(). */
export function dropHeight(game: Game, group: Entity[]): number {
  const cols = solids(group);
  return cols.length ? fall(game, cols, new Set(cols.map((c) => c.handle))) : 0;
}

/**
 * Settles the group straight down onto the first thing under it; let go inside something, it first
 * comes up out of it. Returns how far it went down.
 */
export function settle(game: Game, group: Entity[]): number {
  game.refresh();
  const cols = solids(group), own = new Set(group.flatMap((e) => e.parts.filter((p) => !p.removed).flatMap((p) => Array.from({ length: p.body.numColliders() }, (_, i) => p.body.collider(i).handle))));
  if (!cols.length) return 0;
  let up = 0;
  while (up < 3 && overlaps(game, cols, own)) { shift(game, group, 0, -0.05); up += 0.05; }
  const toi = fall(game, cols, own);
  if (!Number.isFinite(toi) || toi < 0.002) return -up;
  shift(game, group, 0, toi);
  return toi - up;
}

/** Everything in the group at rest. */
function still(group: Entity[]) {
  for (const e of group) for (const p of e.parts) {
    if (p.removed) continue;
    p.body.setLinvel({ x: 0, y: 0 }, true);
    p.body.setAngvel(0, true);
  }
}

/**
 * The player let go of `group` (one object, or a set out of the object column; `main` is the one
 * the finger held, `part` its part under the finger) in build mode. Each one settles when it was
 * let go no more than `gap` (world units) above what is under it, or a guide moved it (bread put
 * over the toaster's slot); else it stays where it was let go.
 */
export function buildRelease(game: Game, group: Entity[], main: Entity, part: Part, gap = Infinity) {
  game.refresh();
  for (const e of group) {
    if (e.removed) continue;
    const p = e === main ? part : e.parts.find((q) => !q.removed);
    if (!p) continue;
    game.refresh();
    const near = dropHeight(game, rigidGroup(game, e)) <= gap, at = { ...p.body.translation() };
    const caught = assistRelease(game, e, p);
    if (e.removed || p.removed) continue;
    game.refresh();
    const stays = e.def.released?.(game, e) === true;
    if (e.removed || p.removed) continue;
    const t = p.body.translation(), moved = caught || Math.hypot(t.x - at.x, t.y - at.y) > 1e-4;
    const g = rigidGroup(game, e);
    still(g);
    if (!stays && (near || moved) && !hung(game, g)) {
      const fell = settle(game, g);
      if (fell > 0.05) {
        const t = p.body.translation(), m = e.def.material;
        sfx(m.sound ?? (m.metal ? 'metal' : m.airFilled ? 'soft' : 'thud'), { x: t.x, y: t.y, strength: Math.min(0.5, 0.15 + fell * 0.1) });
      }
    }
  }
  game.refresh();
}

/**
 * Puts what was dragged back exactly where it was picked up (`origin`, from input.ts), at rest,
 * with its tacks.
 */
export function backToOrigin(game: Game, origin: Origin) {
  const carry = game.fluid.carry(origin.parts.map((o) => o.part));
  for (const o of origin.parts) {
    if (o.part.removed) continue;
    o.part.body.setTranslation(o, true);
    o.part.body.setRotation(o.a, true);
    o.part.body.setLinvel({ x: 0, y: 0 }, true);
    o.part.body.setAngvel(0, true);
    game.resetMotion(o.part);
  }
  game.world.propagateModifiedBodyPositionsToColliders();
  carry();
  const parts = new Set(origin.parts.map((o) => o.part));
  for (const pin of [...game.pins]) if (parts.has(pin.part)) game.movePin(pin);
}

/**
 * Drawings `gone` go (undone; turned into a rope or boards, which `make` then makes): what held on to
 * them lets go, as on a piece too short to keep (ObjectDef.strokeCut). Building, what stood on them
 * or hung from them is then let go where it is, so it sits down on what is under it. Returns what
 * `make` made.
 */
export function dropDrawings(game: Game, gone: Entity[], make = (): Entity[] => []): Entity[] {
  const others = [...game.entities.values()].filter((o) => !o.removed && !gone.includes(o) && o.def.kind !== 'stroke');
  const under = new Map(game.building ? others.map((o) => [o, dropHeight(game, [o])]) : []);
  // Only what rested on something comes down with it: what was left in mid-air stays there.
  const freed = new Set(others.filter((o) => gone.some((g) => game.joined(o, g))));
  for (const g of gone) { for (const o of others) o.def.strokeCut?.(game, o, g, () => null); game.remove(g); }
  const made = make();
  if (game.building) {
    game.refresh();
    // From the bottom up, so what stands on something that comes down follows it.
    for (const o of others.sort((a, b) => b.parts[0].body.translation().y - a.parts[0].body.translation().y)) {
      if (o.removed || !(freed.has(o) || (under.get(o)! < 0.01 && dropHeight(game, [o]) > under.get(o)! + 0.01))) continue;
      buildRelease(game, [o], o, o.parts.find((q) => !q.removed)!);
    }
  }
  return made;
}
