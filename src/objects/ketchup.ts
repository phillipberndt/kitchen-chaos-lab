// Ketchup bottle: a squeeze bottle that squirts a blob of ketchup out of its nozzle, the way the
// nozzle points. A tap squeezes it; so does something running into it or landing on it, and
// something heavy squashing it (a slammed book, a rolling pin) squirts hard and far. The blob
// lands as a sticky puddle that glues what touches it, like the egg's yolk. Five squirts, then
// it is an empty, light plastic bottle. Heat makes it splutter blobs by itself. A tap while
// building turns it a quarter round (lying down, it squirts along the floor). Hidden guide:
// something let go above it comes down on its middle.
import RAPIER from '@dimforge/rapier2d-deterministic-compat';
import { Container } from 'pixi.js';
import { Entity, Game, OBJ_GROUPS, Part, Vec, register, rot } from '../game';
import { turnEntity } from '../assists';
import { settle } from '../build';
import { sfx } from '../sound';
import { partView, sprite } from '../view';
import { glueCut, glueJoint, stick } from './egg';

const SQUIRTS = 5;
/** Where the nozzle ends (local, the nozzle points up). */
const TIP = { x: 0, y: -0.47 };
/** Squirt speeds (units/s) for a squeeze, a squash and a hot splutter; every squirt also goes up by LIFT of that. */
const SOFT_V = 5, HARD_V = 8, HOT_V = 3.5, LIFT = 0.3;
/** Something running into it this fast squeezes it, this much faster it squashes it. */
const HIT_V = 2, SQUASH_V = 4;
/** Hotter than this (°C) it splutters a blob every HOT_EVERY seconds. */
const HOT_T = 70, HOT_EVERY = 0.7;
const BLOB_R = 0.08;

register({
  kind: 'ketchup',
  gives: ['sticky', 'push'],
  takes: ['weight', 'push', 'heat'],
  material: { flammable: { ignite: 380, burnTime: 6 }, heatRate: 0.4, sound: 'soft' },

  create(game, e, x, y) {
    e.state.left ??= SQUIRTS;
    const view = partView('ketchup', 0.4, 0.95);
    e.rt.empty = sprite('ketchup_empty', 0.4, 0.95);
    view.addChild(e.rt.empty);
    const density = e.state.left > 0 ? 0.7 : 0.25;
    const c = (d: RAPIER.ColliderDesc) => d.setDensity(density).setFriction(0.6).setRestitution(0.15).setCollisionGroups(OBJ_GROUPS);
    game.addPart(e, x, y, 0, [
      c(RAPIER.ColliderDesc.roundCuboid(0.17, 0.27, 0.03).setTranslation(0, 0.14)),
      c(RAPIER.ColliderDesc.convexHull(new Float32Array([-0.2, -0.15, 0.2, -0.15, 0.12, -0.4, -0.12, -0.4]))!),
      c(RAPIER.ColliderDesc.roundCuboid(0.1, 0.02, 0.02).setTranslation(0, -0.43)),
    ], view);
  },

  update(game, e) {
    const p = e.parts[0], q = e.rt.squeeze as { at: number; v: number } | undefined;
    // A landing is a hit and, a few steps later, a squash: wait a moment and squirt once, as hard as the hardest.
    if (q && game.time - q.at > 0.1) { e.rt.squeeze = undefined; squirt(game, e, q.v); }
    if (p.T > HOT_T && e.state.left > 0 && game.time - (e.rt.last ?? -1) > HOT_EVERY) squirt(game, e, HOT_V);
  },

  /** Not idle while it is hot enough to splutter. */
  idle: (game, e) => !(e.parts[0].T > HOT_T && e.state.left > 0),

  poke(game, e) { squirt(game, e, SOFT_V); return true; },

  buildPoke(game, e, part) {
    turnEntity(game, e, part, Math.PI / 2);
    settle(game, [e]);
  },

  hit(game, e, _part, _at, speed, by) {
    if (by.def.kind !== 'ketchupblob' && speed > HIT_V) squeeze(game, e, speed > SQUASH_V ? HARD_V : SOFT_V);
  },

  squash(game, e) { squeeze(game, e, HARD_V); },

  // Hidden guide: something let go above it comes down on its middle, so a dropped book squashes it.
  catchRelease(game, e, other) {
    if (other.def.kind === 'ketchup' || other.def.kind === 'ketchupblob' || other.def.kind === 'stroke' || other.def.appliance || game.pins.some((q) => q.entity === other)) return false;
    const c = e.parts[0].body.translation(), m = other.parts[0].body.translation(), dx = c.x - m.x;
    if (Math.abs(dx) > 0.8 || m.y > c.y - 0.3 || m.y < c.y - 3) return false;
    // Something else right under it (a toaster's slot) gets it instead.
    const under = game.rayHit(m, { x: 0, y: 1 }, c.y - m.y, (o) => o === other);
    if (under && under.entity !== e) return false;
    for (const q of other.parts) {
      if (q.removed) continue;
      const t = q.body.translation();
      q.body.setTranslation({ x: t.x + dx, y: t.y }, true);
      q.body.setLinvel({ x: 0, y: Math.max(0, q.body.linvel().y) }, true);
    }
    return true;
  },

  render(game, e) {
    const empty = e.state.left <= 0;
    e.parts[0].view.children[0].visible = !empty;
    e.rt.empty.visible = empty;
    void game;
  },
});

function squeeze(game: Game, e: Entity, v: number) {
  e.rt.squeeze = { at: e.rt.squeeze?.at ?? game.time, v: Math.max(v, e.rt.squeeze?.v ?? 0) };
}

/** One blob out of the nozzle at `speed`, unless something blocks the nozzle (then just a squelch). */
function squirt(game: Game, e: Entity, speed: number) {
  const p = e.parts[0], b = p.body;
  if (game.time - (e.rt.last ?? -1) < 0.3) return;
  e.rt.last = game.time;
  const tip = game.localToWorld(p, TIP), d = rot(b.rotation(), { x: 0, y: -1 });
  if (e.state.left <= 0) { sfx('puff', { ...tip, strength: 0.3, pitch: 1.6 }); return; }
  // Off the floor: a bottle lying a little nose down still squirts along it (one on its head doesn't).
  const at = { x: tip.x + d.x * (BLOB_R + 0.02), y: tip.y + d.y * (BLOB_R + 0.02) };
  if (d.y < 0.5) at.y = Math.min(at.y, -BLOB_R - 0.01);
  const blocked = game.world.intersectionWithShape(at, 0, new RAPIER.Ball(BLOB_R), RAPIER.QueryFilterFlags.EXCLUDE_SENSORS, undefined, undefined, b);
  if (blocked) { sfx('splat', { ...tip, strength: 0.3, pitch: 0.7 }); return; }
  e.state.left--;
  // Not adding the bottle's own speed: squashed, it is moving down fast, but the ketchup shoots out.
  const blob = game.add('ketchupblob', at.x, at.y, { from: e.id });
  const bv = { x: d.x * speed, y: (d.y - LIFT) * speed };
  blob.parts[0].body.setLinvel(bv, true);
  const m = blob.parts[0].body.mass();
  b.applyImpulseAtPoint({ x: -bv.x * m, y: -bv.y * m }, tip, true);
  if (e.state.left === 0) for (let i = 0; i < b.numColliders(); i++) b.collider(i).setDensity(0.25);
  sfx('puff', { ...tip, strength: speed / HARD_V, pitch: 0.8 });
}

// --- blob and puddle -----------------------------------------------------------------------------

register({
  kind: 'ketchupblob',
  gives: ['sticky'],
  takes: [],
  dispensable: false,
  material: { heatRate: 0.5, sound: 'soft' },

  create(game, e, x, y) {
    e.state.glue ??= [];
    e.rt.joints = [];
    const p = game.addPart(e, x, y, 0, [], new Container());
    build(game, e, p);
  },

  restoreLinks(game, e) {
    e.state.glue = e.state.glue.filter((g: any) => glueJoint(game, e, g));
  },

  strokeCut(game, e, old, pieceOf) { glueCut(game, e, old, pieceOf); },

  update(game, e) {
    const p = e.parts[0];
    if (e.state.puddle) { stick(game, e, game.held === p); return; }
    const n = landing(game, e, p);
    if (!n) return;
    // Lies flat on what it hit, its underside towards it.
    e.state.puddle = true;
    p.body.setRotation(Math.atan2(n.y, n.x) - Math.PI / 2, true);
    p.body.setAngvel(0, true);
    p.body.setLinvel({ x: 0, y: 0 }, true);
    build(game, e, p);
    game.world.propagateModifiedBodyPositionsToColliders();
    sfx('splat', p.body.translation());
  },
});

/** The flying blob, or the puddle: it lies BLOB_R above the surface, as the blob touched it. */
function build(game: Game, e: Entity, p: Part) {
  while (p.body.numColliders()) game.world.removeCollider(p.body.collider(0), false);
  for (const ch of p.view.removeChildren()) ch.destroy();
  if (e.state.puddle) {
    game.world.createCollider(RAPIER.ColliderDesc.roundCuboid(0.19, 0.02, 0.02).setTranslation(0, BLOB_R - 0.04)
      .setDensity(1).setFriction(1).setRestitution(0).setCollisionGroups(OBJ_GROUPS), p.body);
    p.view.addChild(sprite('ketchup_splat', 0.48, 0.14, 0, BLOB_R - 0.07));
    e.view.zIndex = 3;
  } else {
    game.world.createCollider(RAPIER.ColliderDesc.ball(BLOB_R).setDensity(1.5).setFriction(1).setRestitution(0)
      .setCollisionGroups(OBJ_GROUPS), p.body);
    p.view.addChild(sprite('ketchup_blob', 0.2, 0.2));
  }
}

/** The normal (from the blob into it) of what the blob just hit, its own bottle (e.state.from) aside for `early` s after the squirt. */
export function landing(game: Game, e: Entity, p: Part, early = 0.15): Vec | null {
  const c = p.body.collider(0), first = game.time - (e.rt.born ??= game.time) < early;
  let n: Vec | null = null;
  game.world.contactPairsWith(c, (o) => {
    const ud = o.parent()?.userData as { entity: Entity } | undefined;
    if (n || o.isSensor() || (first && ud?.entity.id === e.state.from)) return;
    game.world.contactPair(c, o, (m, flipped) => {
      if (m.numContacts() === 0) return;
      const k = flipped ? -1 : 1;
      n = { x: m.normal().x * k, y: m.normal().y * k };
    });
  });
  return n;
}
