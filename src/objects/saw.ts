// Saw: a hand saw, steel blade with teeth along its bottom edge, wooden handle. Its teeth rubbing
// across a drawing saw it in two there: a finger dragging it to and fro along a board, a toy train
// or a conveyor pushing it along one, a tap (it saws a few strokes by itself); dropped teeth first
// from a little height, or carried right through a drawing, it cuts at once. Loose cardboard falls
// apart in two; a board keeps its nails, so each piece hangs on its nail and its cut end swings
// down (a bridge opens, what was on it falls). It also cuts string, a pulley's rope and a rubber
// band its moving teeth pass. Through a cut it drops on down, past the pieces. Sharp: balloons pop on it. Steel: the magnet pulls it.
// While building: let go across a drawing (or tapped lying on one) it cuts it there; let go well
// above a drawing teeth down, it waits there, level, to drop onto it when the machine runs.
import RAPIER from '@dimforge/rapier2d-deterministic-compat';
import { Entity, Game, OBJ_GROUPS, Part, Vec, register, rot, wrap } from '../game';
import { turnEntity } from '../assists';
import { dropHeight, rigidGroup, settle } from '../build';
import { cutStroke } from '../strokes';
import { sfx } from '../sound';
import { partView } from '../view';

/** Sprite size; the part's origin is the middle of its teeth line (local y 0), the handle at -x. */
const W = 1.5, H = 0.5, SPRITE_Y = -0.17;
/** Where its teeth are, sampled along the edge. */
const TEETH = [-0.3, -0.15, 0, 0.15, 0.3, 0.45, 0.6, 0.72].map((x) => ({ x, y: 0 }));
/** A drawing this close to a tooth is under the teeth. */
const REACH = 0.1;
/** Units of rubbing along the blade that saw through a drawing; slower than RUB_V doesn't count. */
const RUB = 0.6, RUB_V = 0.3;
/** Landing teeth first faster than this (units/s, a drop of about 0.3 units) cuts at once; so does passing through faster than THROUGH_V. */
const DROP_V = 3.5, THROUGH_V = 1;
/** A tap saws on its own for SAW_T s, to and fro at up to SAW_V units/s, SAW_HZ strokes a second. */
const SAW_T = 1.2, SAW_V = 2.5, SAW_HZ = 3;
/** Seconds it passes through things after a cut (the pieces it cut). */
const THROUGH_T = 0.25;
/** Moving its teeth faster than this cuts string (relative to it). */
const STRING_V = 0.8;

register({
  kind: 'saw',
  gives: ['cut', 'sharp'],
  takes: ['push', 'metal'],
  material: { sharp: true, metal: true, heatRate: 0.3, sound: 'metal' },

  create(game, e, x, y) {
    game.addPart(e, x, y, 0, [
      RAPIER.ColliderDesc.convexHull(new Float32Array([-0.35, -0.36, 0.75, -0.14, 0.75, 0.04, -0.35, 0.04]))!
        .setDensity(1.5).setFriction(0.2).setCollisionGroups(OBJ_GROUPS),
      RAPIER.ColliderDesc.roundCuboid(0.2, 0.17, 0.03).setTranslation(-0.52, -0.21).setDensity(1).setFriction(0.7).setCollisionGroups(OBJ_GROUPS),
    ], partView('saw', W, H, 0, SPRITE_Y));
    e.state.saw ??= 0;
    e.state.snip ??= 0;
  },

  update(game, e, dt) {
    const p = e.parts[0], b = p.body, s = e.state;
    if (p.removed) return;
    const ax = rot(b.rotation(), { x: 1, y: 0 }), n = rot(b.rotation(), { x: 0, y: 1 }), v = b.linvel();
    // Sawing by itself after a tap: to and fro along the blade.
    if (s.saw > 0 && game.held !== p) {
      s.saw = Math.max(0, s.saw - dt);
      const want = SAW_V * Math.sin((SAW_T - s.saw) * SAW_HZ * 2 * Math.PI), now = v.x * ax.x + v.y * ax.y;
      b.setLinvel({ x: v.x + ax.x * (want - now), y: v.y + ax.y * (want - now) }, true);
    }
    // Moving teeth count as snipping for the rope and band that scissors cut (pulley, rubber band).
    if (Math.hypot(v.x, v.y) > STRING_V || s.saw > 0) s.snip = 0.1;
    else s.snip = Math.max(0, s.snip - dt);
    if (e.rt.through !== undefined && game.time > e.rt.through) { e.rt.wantGhost = false; e.rt.through = undefined; }
    const vn = e.rt.vn ?? 0;
    e.rt.vn = v.x * n.x + v.y * n.y;
    cutStrings(game, e, STRING_V);

    const c = under(game, e);
    if (!c || game.time < (e.rt.calm ?? -1)) { if (game.time - (e.rt.rubAt ?? -9) > 0.5) e.rt.rub = undefined; return; }
    const q = c.entity.parts[0].body, va = b.velocityAtPoint(c.point), vb = q.velocityAtPoint(c.point);
    const rel = { x: va.x - vb.x, y: va.y - vb.y }, along = Math.abs(rel.x * ax.x + rel.y * ax.y);
    if (vn > DROP_V || (c.inside && Math.hypot(rel.x, rel.y) > THROUGH_V)) { cut(game, e, c.entity, c.point); return; }
    if (along < RUB_V) return;
    const rub = e.rt.rub?.id === c.entity.id ? e.rt.rub : (e.rt.rub = { id: c.entity.id, d: 0, rasp: 0 });
    rub.d += along * dt;
    rub.rasp += along * dt;
    e.rt.rubAt = game.time;
    if (rub.rasp > 0.15) { rub.rasp = 0; sfx('rip', { ...c.point, strength: 0.6, pitch: 0.45 }); game.fx('dust', c.point.x, c.point.y + 0.05); }
    if (rub.d > RUB) cut(game, e, c.entity, c.point);
  },

  // Let go across a drawing: it saws it there.
  released(game, e) {
    cutStrings(game, e, 0);
    const c = under(game, e);
    if (c?.inside) { cut(game, e, c.entity, c.point); return false; }
    // Hidden guide: well above a drawing, teeth down, it waits there level, to drop flat onto it.
    const p = e.parts[0];
    if (Math.cos(p.body.rotation()) < 0.7 || dropHeight(game, [e]) < 0.4 || !onDrawingBelow(game, e)) return false;
    turnEntity(game, e, p, -wrap(p.body.rotation()));
    return true;
  },

  // A tap while building saws through what it lies on; the saw then settles onto what is below.
  buildPoke(game, e) {
    cutStrings(game, e, 0);
    const c = under(game, e);
    if (!c) return;
    cut(game, e, c.entity, c.point);
    settle(game, rigidGroup(game, e));
  },

  poke(game, e) {
    e.state.saw = SAW_T;
    sfx('whoosh', { ...e.parts[0].body.translation(), strength: 0.3, pitch: 1.8 });
    return true;
  },
});

/**
 * The drawing closest under its teeth, within REACH, and the middle of where its teeth are on it
 * (inside: some teeth are in it).
 */
function under(game: Game, e: Entity): { entity: Entity; point: Vec; inside: boolean } | null {
  const p = e.parts[0], hits: { entity: Entity; point: Vec; inside: boolean; dist: number }[] = [];
  for (const t of TEETH) {
    const w = game.localToWorld(p, t), h = game.nearest(w, (o) => o.def.kind === 'stroke');
    if (h && h.dist <= REACH) hits.push({ entity: h.entity, point: h.inside ? w : h.point, inside: h.inside, dist: h.dist });
  }
  if (!hits.length) return null;
  const s = hits.reduce((a, b) => (b.dist < a.dist ? b : a)).entity, on = hits.filter((h) => h.entity === s);
  const point = { x: on.reduce((a, h) => a + h.point.x, 0) / on.length, y: on.reduce((a, h) => a + h.point.y, 0) / on.length };
  return { entity: s, point, inside: on.some((h) => h.inside) };
}

function cut(game: Game, e: Entity, s: Entity, at: Vec) {
  cutStroke(game, s, at);
  e.rt.rub = undefined;
  e.rt.calm = game.time + 0.8;
  e.state.saw = 0;
  // Sawing through takes its swing, and it goes on through the cut, down past the pieces.
  const b = e.parts[0].body, v = b.linvel();
  b.setLinvel({ x: v.x * 0.3, y: v.y * 0.3 }, true);
  b.setAngvel(b.angvel() * 0.3, true);
  if (!game.building) { game.ghost(e); e.rt.through = game.time + THROUGH_T; }
  sfx('rip', { ...at, pitch: 0.4 });
  sfx('wood', { ...at, strength: 0.6 });
  game.fx('dust', at.x, at.y);
  game.fx('dust', at.x, at.y + 0.15);
}

/** String segments at its teeth that move past them faster than `v` (0: all of them) are cut. */
function cutStrings(game: Game, e: Entity, v: number) {
  const p = e.parts[0], cuts: [Entity, Part][] = [];
  for (const o of game.entities.values()) for (const q of o.parts) {
    if (q.removed || q.tag !== 'rope') continue;
    const t = q.body.translation(), l = game.worldToLocal(p, t);
    if (l.x < -0.35 || l.x > 0.78 || l.y < -0.1 || l.y > 0.14) continue;
    const a = p.body.velocityAtPoint(t), c = q.body.linvel();
    if (Math.hypot(a.x - c.x, a.y - c.y) >= v) cuts.push([o, q]);
  }
  for (const [o, q] of cuts) game.removePart(o, q);
  if (cuts.length) sfx('snip', { ...p.body.translation(), pitch: 0.8 });
}

/** A drawing straight below its teeth. */
function onDrawingBelow(game: Game, e: Entity) {
  const p = e.parts[0];
  for (const t of TEETH) {
    const h = game.rayHit(game.localToWorld(p, t), { x: 0, y: 1 }, 6, (o) => o === e);
    if (h?.entity.def.kind === 'stroke') return h;
  }
  return null;
}
