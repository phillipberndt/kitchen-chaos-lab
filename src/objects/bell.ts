// Desk bell (hotel bell): anything coming down on its plunger rings it, and so does a tap. The ding
// shakes what is within 1 unit of it: light things hop, a domino standing next to it topples away,
// so a bell keeps a domino run going. Something heavy left lying on it holds the plunger down:
// the clapper rests against the dome, and taps only give a dull clack until it is lifted off.
// Metal: the magnet pulls it.
import RAPIER from '@dimforge/rapier2d-deterministic-compat';
import { Container } from 'pixi.js';
import { Entity, Game, OBJ_GROUPS, Part, register } from '../game';
import { sfx } from '../sound';
import { sprite } from '../view';

const W = 0.8, H = 0.5;
/** Plunger cap top (part frame), and how far down it goes. */
const PLUNGER_Y = -0.175, TRAVEL = 0.035;
const RING_TIME = 1, REACH = 1;
/** Heavier than this, lying on it, keeps it pressed. */
const HEAVY = 0.5;
const AWAY = 0.25, COOLDOWN = 0.3;
/** The gap guide: how far below the bell it looks, and the widest gap it centers in. */
const GAP_DROP = 3, GAP_MAX = 2.6;

register({
  kind: 'bell',
  gives: ['push', 'shake'],
  takes: ['push', 'roll'],
  upright: true,
  material: { metal: true, heatRate: 0.3, sound: 'metal' },

  create(game, e, x, y) {
    const view = new Container();
    const plunger = sprite('bell_plunger', 0.2, 0.15, 0, PLUNGER_Y);
    const base = sprite('bell', W, H);
    view.addChild(plunger, base);
    e.rt.sprites = { plunger, base };
    const pts: number[] = [];
    for (let i = 0; i <= 8; i++) { const a = Math.PI + (i / 8) * Math.PI; pts.push(Math.cos(a) * 0.3, 0.13 + Math.sin(a) * 0.3); }
    const body = game.addPart(e, x, y, 0, [
      RAPIER.ColliderDesc.cuboid(W / 2, 0.06).setTranslation(0, 0.19).setDensity(3).setFriction(0.8).setCollisionGroups(OBJ_GROUPS),
      RAPIER.ColliderDesc.convexHull(new Float32Array(pts))!.setDensity(1).setFriction(0.5).setCollisionGroups(OBJ_GROUPS),
      RAPIER.ColliderDesc.cuboid(0.08, 0.04).setTranslation(0, -0.2).setDensity(1).setFriction(0.6).setCollisionGroups(OBJ_GROUPS),
    ], view);
    // Over the top of the dome: whatever comes down on it counts as on the plunger.
    e.rt.top = game.world.createCollider(RAPIER.ColliderDesc.cuboid(0.3, 0.17).setTranslation(0, -0.2).setSensor(true), body.body);
    e.rt.seen = new Map<Part, number>();
    e.state.ring ??= 0;
    e.state.cool ??= 0;
    e.state.pressed ??= false;
  },

  update(game, e, dt) {
    const s = e.state;
    const held = !!game.held && e.parts.includes(game.held);
    if (e.rt.wasHeld && !held) centerInGap(game, e);
    e.rt.wasHeld = held;
    s.ring = Math.max(0, s.ring - dt);
    s.cool = Math.max(0, s.cool - dt);
    // Its sensor is empty until the world has stepped once with the bell in it (just added, or just
    // restored from a snapshot): what sits on it then is not news, and the restored `pressed` stands.
    e.rt.bornT ??= game.time;
    if (game.time === e.rt.bornT) return;
    const seen: Map<Part, number> = e.rt.seen;
    let landed = false, heavy = false;
    for (const i of game.inSensor(e.rt.top)) {
      if (i.entity === e || i.part.tag === 'rope') continue;
      const held = game.held === i.part || (!!game.held && i.entity.parts.includes(game.held));
      const last = seen.get(i.part);
      if ((last === undefined || game.time - last > AWAY) && !held) landed = true;
      seen.set(i.part, game.time);
      if (!held && i.part.body.mass() > HEAVY && isAbove(game, e, i.part)) heavy = true;
    }
    for (const [p, t] of seen) if (game.time - t > 1) seen.delete(p);
    if (landed && e.rt.ready) ring(game, e);
    e.rt.ready = true;
    // Held down, the clapper sits on the dome: the ring dies at once.
    if (heavy && !s.pressed) s.ring = Math.min(s.ring, 0.1);
    s.pressed = heavy;
  },

  /** Not idle while it rings (it shakes). */
  idle: (game, e) => !(e.state.ring > 0),

  released(game, e) { centerInGap(game, e); },

  poke(game, e) {
    if (e.state.pressed) { sfx('nope', { ...e.parts[0].body.translation(), pitch: 0.8 }); return true; }
    ring(game, e, true);
    return true;
  },

  render(game, e) {
    const { plunger, base } = e.rt.sprites;
    const ringing = e.state.ring > 0;
    plunger.y = PLUNGER_Y + (e.state.pressed || e.state.ring > RING_TIME - 0.12 ? TRAVEL : 0);
    base.x = ringing ? 0.008 * e.state.ring * Math.sin(game.time * 120) : 0;
  },
});

/**
 * Hidden guide: a bell let go over a gap between two things (the end of one domino row and the
 * start of the next) comes down in the middle of the gap, so its ding reaches both sides.
 */
function centerInGap(game: Game, e: Entity) {
  const p = e.parts[0], c = p.body.translation();
  let left = -Infinity, right = Infinity;
  for (const o of game.entities.values()) {
    if (o === e || o.removed || o.def.kind === 'stroke') continue;
    for (const q of o.parts) {
      if (q.removed || q.tag === 'rope' || !q.body.isDynamic()) continue;
      const t = q.body.translation();
      if (t.y < c.y - 0.3 || t.y > c.y + GAP_DROP) continue; // only what it comes down between
      if (t.x < c.x && t.x > left) left = t.x;
      if (t.x >= c.x && t.x < right) right = t.x;
    }
  }
  const mid = (left + right) / 2, gap = right - left;
  if (!Number.isFinite(gap) || gap < W + 0.3 || gap > GAP_MAX || Math.abs(mid - c.x) > 0.6) return;
  for (const q of e.parts) { const t = q.body.translation(); q.body.setTranslation({ x: t.x + mid - c.x, y: t.y }, true); q.body.setLinvel({ x: 0, y: q.body.linvel().y }, true); }
  game.world.propagateModifiedBodyPositionsToColliders();
}

/** Whether `p` lies on top of the bell rather than leaning on its side. */
function isAbove(game: Game, e: Entity, p: Part) {
  return game.worldToLocal(e.parts[0], p.body.translation()).y < -0.15;
}

function ring(game: Game, e: Entity, byTap = false) {
  const s = e.state;
  if (s.pressed) return;
  if (s.cool > 0 && !byTap) return;
  s.cool = COOLDOWN;
  s.ring = RING_TIME;
  const body = e.parts[0], c = body.body.translation();
  sfx('ding', { x: c.x, y: c.y });
  // The ding shakes what is within REACH of it: a hop and a push away, a little above the middle, so standing
  // things (dominoes) tip over away from the bell. What sits on the plunger is left alone.
  const on = new Set(game.inSensor(e.rt.top).map((i) => i.part));
  const hits: Part[] = [];
  for (const o of game.entities.values()) {
    if (o === e || o.removed || o.def.kind === 'stroke') continue;
    for (const p of o.parts) {
      if (p.removed || p.tag === 'rope' || on.has(p) || game.held === p || !p.body.isDynamic()) continue;
      if (distance(e.parts[0], p) < REACH) hits.push(p);
    }
  }
  for (const p of hits) {
    const t = p.body.translation(), m = p.body.mass(), k = Math.min(m, 0.5);
    const side = Math.sign(t.x - c.x) || 1;
    p.body.applyImpulseAtPoint({ x: side * k * 0.45, y: -k * 0.9 }, { x: t.x, y: t.y - 0.25 }, true);
  }
}

/** Gap between the bell's solid shape and part p (0 when touching), up to REACH. */
function distance(bell: Part, p: Part) {
  let d = Infinity;
  for (let i = 0; i < bell.body.numColliders(); i++) {
    const a = bell.body.collider(i);
    if (a.isSensor()) continue;
    for (let j = 0; j < p.body.numColliders(); j++) {
      const b = p.body.collider(j);
      if (b.isSensor()) continue;
      const hit = a.contactCollider(b, REACH);
      if (hit) d = Math.min(d, Math.max(0, hit.distance));
    }
  }
  return d;
}
