// Paint can: a tin of blue paint with its lid pressed on. Tipped over (a toppling domino leaning on
// it tips it), knocked hard (a domino or a fast marble running into it, a drop, a slammed book) or
// tapped (it tips away from the finger), the lid pops off with a pop and flies, and lying on its
// side it pours its paint out of the open top: six blobs that land as one sticky puddle, which glues
// what rolls into it like the egg's yolk (a marble stops dead) and paints what it touches blue.
// Stood up again, it stops pouring. Tin: the magnet pulls it.
import RAPIER from '@dimforge/rapier2d-deterministic-compat';
import { Container } from 'pixi.js';
import { Entity, G_LOOSE, G_OBJ, G_STATIC, Game, OBJ_GROUPS, Part, Vec, groups, register, rot, wrap } from '../game';
import { sfx } from '../sound';
import { partView, sprite } from '../view';
import { glueCut, glueJoint, stick } from './egg';
import { landing } from './ketchup';

/** Can half size; blobs of paint in a full can. */
const HX = 0.22, HY = 0.3, PAINT = 6;
/** Tipped further than TIPPED (rad), knocked harder than KNOCK (units/s) or landing itself harder than DROP (units/s lost: a fall of over half a unit), the lid pops. */
const TIPPED = 0.8, KNOCK = 2.5, DROP = 5;
/** Pushed on the upper half of a side harder than PUSH (impulse per step), it tips over turning at TIP_W rad/s. */
const PUSH = 0.005, TIP_W = 3.5;
/** Lying with its open top lower than this (up vector's y), it pours a blob every POUR_EVERY s at POUR_V to POUR_V + POUR_RANDOM units/s. */
const POURS_AT = -0.3, POUR_EVERY = 0.18, POUR_V = 0.3, POUR_RANDOM = 0.6;
/** The lid flies off at LID_V units/s. */
const LID_V = 3.5;
/** What paint does to a thing's colours (a tint multiplies them), see Game.render. */
export const PAINTED = 0x9fd3fd;
/** A blob's radius; how far along a puddle the next one lies (each one's collider is that long, so they don't overlap and push each other; the sprites overlap). */
const BLOB_R = 0.08, STEP = 0.26;
/** What is in the puddle keeps this much of its speed per step. */
const DRAG = 0.8;

register({
  kind: 'paintcan',
  gives: ['sticky', 'paint'],
  takes: ['push', 'roll', 'metal'],
  upright: true,
  material: { metal: true, heatRate: 0.3, sound: 'metal' },

  create(game, e, x, y) {
    e.state.lid ??= true;
    e.state.left ??= PAINT;
    const view = partView('paintcan', 0.44, 0.6);
    e.rt.lid = sprite('paintcan_lid', 0.5, 0.1, 0, -0.29);
    view.addChild(e.rt.lid);
    game.addPart(e, x, y, 0, [RAPIER.ColliderDesc.roundCuboid(HX - 0.03, HY - 0.03, 0.03).setDensity(1.2).setFriction(0.8).setRestitution(0).setCollisionGroups(OBJ_GROUPS)], view);
  },

  update(game, e) {
    const p = e.parts[0], b = p.body, s = e.state;
    const held = game.held === p;
    const a = wrap(b.rotation());
    // Dropped (landing on the floor, which tells it nothing), the lid pops too; not just let go.
    const v = b.linvel(), prev = e.rt.v ?? v;
    if (!held && !e.rt.wasHeld && Math.hypot(v.x - prev.x, v.y - prev.y) > DROP) e.rt.knock ??= 0;
    e.rt.v = { x: v.x, y: v.y };
    e.rt.wasHeld = held;
    if (s.lid && !held && (e.rt.knock !== undefined || Math.abs(a) > TIPPED)) {
      popLid(game, e);
      // Knocked standing, it goes over the way it was knocked.
      if (Math.abs(a) < TIPPED && e.rt.knock) { e.rt.tip = e.rt.knock; e.rt.tipUntil = game.time + 0.8; }
    }
    e.rt.knock = undefined;
    // Once pushed, it goes on over (for a moment at most: something may hold it).
    const side = s.lid && !held ? pushed(game, p) : 0;
    if (side) { e.rt.tip = side; e.rt.tipUntil = game.time + 0.8; }
    if (e.rt.tip && game.time < e.rt.tipUntil && b.angvel() * e.rt.tip < TIP_W && Math.abs(a) < 1.3) tip(p, e.rt.tip);
    if (!s.lid && s.left > 0 && rot(b.rotation(), { x: 0, y: -1 }).y > POURS_AT && game.time - (e.rt.poured ?? -9) > POUR_EVERY) pour(game, e);
  },

  hit(game, e, part, at, speed, by) {
    if (speed <= KNOCK || by.def.kind === 'paintblob' || by.def.kind === 'paintlid') return;
    // Away from what hit it.
    if (e.state.lid) e.rt.knock = part.body.translation().x > by.parts[0].body.translation().x ? 1 : -1;
    void game; void at;
  },

  squash(game, e) { e.rt.knock ??= 0; void game; },

  // It tips over away from the finger.
  poke(game, e, part, at) {
    if (!e.state.lid) return false;
    e.rt.tip = at.x < part.body.translation().x ? 1 : -1;
    e.rt.tipUntil = game.time + 0.5;
    tip(part, e.rt.tip);
    return true;
  },

  render(game, e) { e.rt.lid.visible = e.state.lid; void game; },
});

/** Turns it over its bottom corner on `side` (1: the right one, clockwise). */
function tip(p: Part, side: number) {
  const b = p.body, w = side * TIP_W, r = rot(b.rotation(), { x: -side * HX, y: -HY });
  b.setAngvel(w, true);
  b.setLinvel({ x: -w * r.y, y: w * r.x }, true);
}

/**
 * Hidden guide: something pushing on the upper half of a side (a toppling domino leaning on it)
 * tips it over away from it: 1 tips it clockwise, -1 the other way, 0: nothing. As the pushpin box.
 */
function pushed(game: Game, p: Part): number {
  const c = p.body.collider(0);
  let side = 0;
  game.world.contactPairsWith(c, (o) => {
    const info = game.info(o);
    if (!info || info.part === game.held || info.entity.def.kind === 'paintblob') return;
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

function popLid(game: Game, e: Entity) {
  const p = e.parts[0], b = p.body, v = b.linvel(), up = rot(b.rotation(), { x: 0, y: -1 });
  e.state.lid = false;
  const at = game.localToWorld(p, { x: 0, y: -HY - 0.08 }), lid = game.add('paintlid', at.x, at.y);
  const q = lid.parts[0].body, k = 0.7 + game.random() * 0.3;
  q.setRotation(b.rotation(), true);
  // Up out of the can, and up some more even when it pops lying down.
  q.setLinvel({ x: v.x + up.x * LID_V * k, y: v.y + (up.y - 0.6) * LID_V * k }, true);
  q.setAngvel((game.random() - 0.5) * 30, true);
  sfx('pop', { ...at, strength: 0.7, pitch: 1.3 });
}

/** One blob of paint out of the open top, along where it faces. */
function pour(game: Game, e: Entity) {
  const p = e.parts[0], b = p.body, up = rot(b.rotation(), { x: 0, y: -1 }), side = { x: -up.y, y: up.x };
  e.rt.poured = game.time;
  e.state.left--;
  const k = (game.random() - 0.5) * 1.4 * HX, at = game.localToWorld(p, { x: k, y: -HY - BLOB_R - 0.02 });
  const blob = game.add('paintblob', at.x, at.y, { from: e.id });
  const s = POUR_V + POUR_RANDOM * game.random(), v = b.linvel();
  blob.parts[0].body.setLinvel({ x: v.x + up.x * s + side.x * k, y: v.y + up.y * s + side.y * k }, true);
  sfx('splat', { ...at, strength: 0.3, pitch: 1.2 });
}

// --- the lid -------------------------------------------------------------------------------------

register({
  kind: 'paintlid',
  gives: [],
  takes: ['metal'],
  dispensable: false,
  material: { metal: true, heatRate: 0.5, sound: 'metal' },

  // Out of the way: it lands on the floor and drawings, and nothing else bumps into it (it flies
  // through the domino that knocked the can over; a marble rolls past where it lies or leans).
  create(game, e, x, y) {
    game.addPart(e, x, y, 0, [RAPIER.ColliderDesc.roundCuboid(0.22, 0.02, 0.02).setDensity(1.5).setFriction(0.5).setRestitution(0.3).setCollisionGroups(groups(G_OBJ, G_STATIC | G_LOOSE))],
      partView('paintcan_lid', 0.5, 0.1));
  },
});

// --- blob and puddle -----------------------------------------------------------------------------

register({
  kind: 'paintblob',
  gives: ['sticky', 'paint'],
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
    paint(game, e, p);
    // Not to other paint, the can or what other paint holds: glued in a loop with the floor they
    // would tear each other apart.
    if (e.state.puddle) {
      stick(game, e, game.held === p, (o) => o.def.kind === 'paintblob' || o.def.kind === 'paintcan'
        || [...game.entities.values()].some((b) => b !== e && b.def.kind === 'paintblob' && b.state.glue.some((g: { other: number }) => g.other === o.id)));
      return;
    }
    // Paint landing on the puddle runs on along it: the puddle grows at that end.
    let on: Part | null = null;
    game.touching(p, ({ entity, part }) => { if (entity.def.kind === 'paintblob' && entity.state.puddle) on = part; });
    let n: Vec | null = null;
    if (!on) {
      // Paint runs down over the can's rim before it lands.
      n = landing(game, e, p, 0.6);
      if (!n) return;
      // Landed right beside a puddle: it runs into that one.
      on = nearPuddle(game, e, p.body.translation());
    }
    e.state.puddle = true;
    if (on) {
      // The nearest free spot along the puddles lying there, on the side it landed on first; with
      // none free, it just runs into them.
      const q = on as Part, first = game.worldToLocal(q, p.body.translation()).x >= 0 ? 1 : -1;
      const at = spill(game, e, q, first) ?? spill(game, e, q, -first);
      if (!at) { game.remove(e); return; }
      p.body.setTranslation(at, true);
      p.body.setRotation(q.body.rotation(), true);
    } else {
      // Lies flat on what it hit, its underside towards it.
      p.body.setRotation(Math.atan2(n!.y, n!.x) - Math.PI / 2, true);
    }
    p.body.setAngvel(0, true);
    p.body.setLinvel({ x: 0, y: 0 }, true);
    build(game, e, p);
    game.world.propagateModifiedBodyPositionsToColliders();
    sfx('splat', { ...p.body.translation(), strength: 0.6 });
  },
});

/** The flying blob, or the puddle: it lies BLOB_R above the surface, as the blob touched it. */
function build(game: Game, e: Entity, p: Part) {
  while (p.body.numColliders()) game.world.removeCollider(p.body.collider(0), false);
  for (const ch of p.view.removeChildren()) ch.destroy();
  if (e.state.puddle) {
    game.world.createCollider(RAPIER.ColliderDesc.roundCuboid(STEP / 2 - 0.03, 0.02, 0.02).setTranslation(0, BLOB_R - 0.04)
      .setDensity(1).setFriction(1).setRestitution(0).setCollisionGroups(OBJ_GROUPS), p.body);
    p.view.addChild(sprite('paint_splat', 0.6, 0.14, 0, BLOB_R - 0.07));
    e.view.zIndex = 3;
  } else {
    game.world.createCollider(RAPIER.ColliderDesc.ball(BLOB_R).setDensity(1.5).setFriction(1).setRestitution(0)
      .setCollisionGroups(OBJ_GROUPS), p.body);
    p.view.addChild(sprite('paint_blob', 0.2, 0.2));
  }
}

/**
 * Where a puddle can lie next to puddle `q` going `side` (part-local x), past the puddles lying
 * there: a spot no solid is in (not under the can). Null: none.
 */
function spill(game: Game, e: Entity, q: Part, side: number): Vec | null {
  const shape = new RAPIER.Cuboid(STEP / 2, 0.02), skip = (c: RAPIER.Collider) => {
    const k = game.info(c)?.entity.def.kind;
    // (The lid lies where it likes: paint passes through it.)
    return k !== 'paintblob' && k !== e.def.kind && k !== 'paintlid';
  };
  for (let i = 1; i <= PAINT; i++) {
    const at = game.localToWorld(q, { x: side * STEP * i, y: BLOB_R - 0.04 });
    // Looked for a little above the surface, so a slightly tilted row of puddles doesn't find the floor.
    if (game.world.intersectionWithShape(game.localToWorld(q, { x: side * STEP * i, y: 0 }), q.body.rotation(), shape, RAPIER.QueryFilterFlags.EXCLUDE_SENSORS, undefined, undefined, undefined, skip)) return null;
    const taken = [...game.entities.values()].some((o) => o !== e && o.def.kind === 'paintblob' && o.state.puddle
      && Math.hypot(o.parts[0].body.translation().x - at.x, o.parts[0].body.translation().y - at.y + BLOB_R - 0.04) < STEP / 2);
    if (!taken) return game.localToWorld(q, { x: side * STEP * i, y: 0 });
  }
  return null;
}

/** A puddle (not e) whose middle is less than STEP from p: one a blob landing at p would overlap. */
function nearPuddle(game: Game, e: Entity, p: Vec): Part | null {
  for (const o of game.entities.values()) {
    if (o === e || o.def.kind !== 'paintblob' || !o.state.puddle || o.parts[0].removed) continue;
    const t = o.parts[0].body.translation();
    if (Math.hypot(t.x - p.x, t.y - p.y) < STEP) return o.parts[0];
  }
  return null;
}

/** Whatever touches the paint is painted (its own can already is). */
function paint(game: Game, e: Entity, p: Part) {
  const wading: Part[] = [];
  game.touching(p, ({ entity, part }) => {
    if (entity.def.kind === 'paintblob' || entity.def.kind === 'paintcan') return;
    entity.state.painted = PAINTED;
    if (e.state.puddle && part.body.isDynamic()) wading.push(part);
  });
  // Thick paint: what moves through the puddle slows down, so the glue gets hold of it (not waking what lies still in it).
  for (const q of wading) {
    if (q.body.isSleeping()) continue;
    const v = q.body.linvel();
    q.body.setLinvel({ x: v.x * DRAG, y: v.y * DRAG }, false);
    q.body.setAngvel(q.body.angvel() * DRAG, false);
  }
}
