// Champagne bottle and its cork.
// The bottle comes under pressure. A jolt (knocked over, dropped, carried off a conveyor's end), a
// hard hit (a marble, a hammer), shaking (dragging it fast) or heat (a toaster, the microwave, a
// candle) pushes it over the top and the cork pops off with a loud bang and flies far along the
// neck, the bottle recoils and foams over for a moment (the foam is wind: it blows out a candle).
// A cork that flies off towards a desk bell or doorbell comes down on it. A tap pops it too, so
// does a slammed book. A tap while building lays it down a quarter turn.
// Pushed back into the neck (let go near the open bottle), the cork goes back in; that bottle is
// flat, shake it up again for another go.
import RAPIER from '@dimforge/rapier2d-deterministic-compat';
import { turnEntity } from '../assists';
import { settle } from '../build';
import { Entity, Game, GRAVITY, OBJ_GROUPS, register, rot, Vec } from '../game';
import { sfx } from '../sound';
import { partView, sprite } from '../view';

const MOUTH = { x: 0, y: -0.62 };
/** Pressure of a fresh bottle; it pops at 1. Below FLAT a tap only eases the cork out. */
const BASE = 0.6, FLAT = 0.3;
/** A change of speed over JOLT (units/s) in one step adds pressure; so does a hit over HIT. */
const JOLT = 2.5, HIT = 0.8;
/** Above HOT_T °C pressure builds. */
const HOT_T = 45;
/** Cork launch speed, and the slowest and fastest the aim at a bell may use; the lowest it flies. */
const CORK_V = 11, AIM_V = [5, 14], MIN_RISE = 0.35;
/** How far a bell may be for the cork to aim at it. */
const AIM_RANGE = [0.8, 7];
/** Seconds of foaming over, and its push (bottle weights). */
const FOAM = 1.2, FOAM_PUSH = 0.6;

register({
  kind: 'champagne',
  gives: ['launch', 'bang', 'wind'],
  takes: ['shake', 'heat', 'push'],
  material: { heatRate: 0.5, sound: 'glass' },

  create(game, e, x, y) {
    const s = e.state;
    s.fizz ??= BASE;
    s.corked ??= true;
    s.foam ??= 0;
    const view = partView('champagne', 0.44, 1.2);
    const cork = sprite('cork', 0.2, 0.22, 0, -0.62);
    view.addChildAt(cork, 0);
    e.rt.cork = cork;
    const c = (d: RAPIER.ColliderDesc) => d.setDensity(1.2).setFriction(0.6).setRestitution(0.1).setCollisionGroups(OBJ_GROUPS);
    game.addPart(e, x, y, 0, [
      c(RAPIER.ColliderDesc.roundCuboid(0.17, 0.23, 0.04).setTranslation(0, 0.31)),
      c(RAPIER.ColliderDesc.convexHull(new Float32Array([-0.2, 0.06, 0.2, 0.06, 0.08, -0.25, -0.08, -0.25]))!),
      c(RAPIER.ColliderDesc.cuboid(0.07, 0.17).setTranslation(0, -0.4)).setDensity(0.6),
    ], view);
  },

  update(game, e, dt) {
    const s = e.state, p = e.parts[0], b = p.body;
    const v = b.linvel(), last = e.rt.v as Vec | undefined;
    e.rt.v = { x: v.x, y: v.y };
    if (s.foam > 0) foamStep(game, e, dt);
    if (!s.corked) return;
    const held = game.held === p, speed = Math.hypot(v.x, v.y);
    if (held && speed > 1.5) s.fizz += (speed - 1.5) * dt * 0.15;
    if (last && !held) { const dv = Math.hypot(v.x - last.x, v.y - last.y); if (dv > JOLT) s.fizz += (dv - JOLT) * 0.35; }
    if (p.T > HOT_T) s.fizz += (p.T - HOT_T) / 40 * dt;
    if (s.fizz > BASE) s.fizz = Math.max(BASE, s.fizz - 0.05 * dt);
    if (s.fizz >= 1) pop(game, e);
  },

  /** Not idle while it foams over, or corked its pressure still changes (heat builds it, it eases back to BASE). */
  idle: (game, e) => {
    const s = e.state;
    return !(s.foam > 0) && !(s.corked && (s.fizz > BASE || e.parts[0].T > HOT_T));
  },

  hit(game, e, part, at, speed) {
    if (e.state.corked && speed > HIT) e.state.fizz += (speed - HIT) * 0.8;
    void game; void part; void at;
  },

  // A quarter turn: standing, lying neck right, on its head, lying neck left.
  buildPoke(game, e, part) {
    turnEntity(game, e, part, Math.PI / 2);
    settle(game, [e]);
  },

  squash(game, e) { if (e.state.corked) pop(game, e); },

  poke(game, e) {
    if (!e.state.corked) return false;
    pop(game, e);
    return true;
  },

  // The cork let go near the open neck goes back in.
  catchRelease(game, e, other) {
    if (other.def.kind !== 'cork' || e.state.corked) return false;
    const m = game.localToWorld(e.parts[0], MOUTH), c = other.parts[0].body.translation();
    if (Math.hypot(c.x - m.x, c.y - m.y) > 0.5) return false;
    game.remove(other);
    e.state.corked = true;
    e.state.fizz = 0;
    sfx('pop', { ...m, strength: 0.4, pitch: 1.4 });
    return true;
  },

  winds(game, e) {
    const s = e.state;
    if (s.foam <= 0) return [];
    const p = e.parts[0], o = game.localToWorld(p, MOUTH), d = rot(p.body.rotation(), { x: 0, y: -1 });
    return [{ x: o.x, y: o.y, dx: d.x, dy: d.y, len: 1.8, width: 0.3, strength: 14 * Math.min(1, s.foam / 0.4), from: e }];
  },

  render(game, e) {
    const s = e.state, cork = e.rt.cork;
    cork.visible = s.corked;
    // A cork under pressure creeps and rattles.
    cork.position.set(s.fizz > 0.85 ? 0.01 * Math.sin(game.time * 70) : 0, -0.62 - Math.max(0, s.fizz - 0.85) * 0.2);
  },
});

register({
  kind: 'cork',
  gives: ['bounce'],
  takes: ['push', 'fire'],
  dispensable: false, // comes out of a champagne bottle
  material: { flammable: { ignite: 300, burnTime: 4 }, heatRate: 0.6, sound: 'wood' },
  create(game, e, x, y) {
    const c = RAPIER.ColliderDesc.roundCuboid(0.07, 0.08, 0.025).setDensity(0.5).setFriction(0.6).setRestitution(0.45).setCollisionGroups(OBJ_GROUPS);
    game.addPart(e, x, y, 0, [c], partView('cork', 0.2, 0.22));
  },
});

/** Bang: the cork flies off along the neck, the bottle kicks back and foams over. */
function pop(game: Game, e: Entity) {
  const s = e.state, p = e.parts[0], b = p.body, m = game.localToWorld(p, MOUTH), bv = b.linvel();
  const strong = s.fizz >= FLAT;
  s.corked = false;
  s.fizz = 0;
  const a = b.rotation(), at = game.localToWorld(p, { x: 0, y: MOUTH.y - 0.08 }), cork = game.add('cork', at.x, at.y);
  cork.parts[0].body.setRotation(a, true);
  const v = strong ? launch(game, e, m, rot(a, { x: 0, y: -1 })) : { x: rot(a, { x: 0, y: -3 }).x, y: rot(a, { x: 0, y: -3 }).y };
  cork.parts[0].body.setLinvel({ x: bv.x + v.x, y: bv.y + v.y }, true);
  cork.parts[0].body.setAngvel((game.random() - 0.5) * 30, true);
  if (!strong) { sfx('pop', { ...m, strength: 0.5 }); return; }
  // The kick: a comic multiple of the cork's momentum, at the neck.
  const k = cork.parts[0].body.mass() * 5;
  b.applyImpulseAtPoint({ x: -v.x * k, y: -v.y * k }, m, true);
  s.foam = FOAM;
  sfx('balloon', { ...m, pitch: 0.75 });
  sfx('pssht', m);
  game.fx('bang', m.x, m.y);
}

/**
 * The cork's velocity: CORK_V along the neck d, but never flying lower than MIN_RISE up (out of a
 * bottle lying on the floor it arcs off). Hidden guide: a desk bell or doorbell off the way it
 * points, it flies on an arc that comes down on it.
 */
function launch(game: Game, e: Entity, m: Vec, d: Vec): Vec {
  if (d.y > -MIN_RISE && Math.abs(d.x) > 0.1) { const x = Math.sign(d.x) * Math.sqrt(1 - MIN_RISE * MIN_RISE); d = { x, y: -MIN_RISE }; }
  let best: Vec | null = null;
  if (Math.abs(d.x) > 0.3) {
    for (const o of game.entities.values()) {
      if (o === e || o.removed || (o.def.kind !== 'bell' && o.def.kind !== 'doorbell') || o.parts[0].removed) continue;
      const t = game.localToWorld(o.parts[0], { x: 0, y: -0.25 }), dx = (t.x - m.x) * Math.sign(d.x);
      if (dx < AIM_RANGE[0] || dx > AIM_RANGE[1] || t.y < m.y - 2) continue;
      if (!best || Math.abs(t.x - m.x) < Math.abs(best.x - m.x)) best = t;
    }
  }
  if (best) {
    // Speed for the arc at d's elevation through `best`: dx·tanθ - g·dx²/(2v²cos²θ) = rise.
    const dx = Math.abs(best.x - m.x), rise = m.y - best.y, c = Math.abs(d.x), tan = -d.y / c;
    const den = 2 * c * c * (dx * tan - rise);
    if (den > 0) {
      const v = Math.sqrt((GRAVITY * dx * dx) / den);
      if (v >= AIM_V[0] && v <= AIM_V[1]) return { x: d.x * v, y: d.y * v };
    }
  }
  return { x: d.x * CORK_V, y: d.y * CORK_V };
}

/** Foaming over: foam out of the neck and a push the other way. */
function foamStep(game: Game, e: Entity, dt: number) {
  const s = e.state, p = e.parts[0], b = p.body, o = game.localToWorld(p, MOUTH), d = rot(b.rotation(), { x: 0, y: -1 });
  s.foam = Math.max(0, s.foam - dt);
  const k = b.mass() * GRAVITY * FOAM_PUSH * dt * Math.min(1, s.foam / 0.4);
  b.applyImpulse({ x: -d.x * k, y: -d.y * k }, true);
  s.puff = (s.puff ?? 0) - dt;
  if (s.puff > 0) return;
  s.puff = 0.04;
  const bv = b.linvel(), sp = 5 * (0.5 + 0.5 * game.random()), side = (game.random() - 0.5) * 0.6 * sp;
  game.fx('foam', o.x, o.y, bv.x + d.x * sp - d.y * side, bv.y + d.y * sp + d.x * side);
}
