// Ruler: a long, rigid wooden ruler, a lever. Lying over an edge (a shelf, a book) or over something
// small and round (a marble, a pencil end-on) it is a seesaw: something landing on one end (a
// dropped book) or a tap on an end flicks it down, and the other end flips up and throws what lies
// on it, the lighter the higher (a marble onto a desk bell); something heavier than what flicked it
// stays put. A flick twangs it: a buzzing note, higher the shorter the end that sticks out, and that
// end shivers. Wood: it burns.
// Hidden guides: on a pencil or a marble it is hinged where it rests, so it rocks instead of
// sliding off; the throw is stronger than the bare lever would give and always goes the same way,
// so it lands where the last one did; a tilted ruler keeps a marble on its lowered end; something
// let go above it drops straight onto it, above or a bit beside an end onto that end; let go over a
// pencil lying along under it, the pencil turns end-on under its middle, a fulcrum.
import RAPIER from '@dimforge/rapier2d-deterministic-compat';
import { Container, MeshRope, Point } from 'pixi.js';
import { clearBelow } from '../assists';
import { settle, rigidGroup } from '../build';
import { Entity, GRAVITY, Game, OBJ_GROUPS, Part, Vec, register, rot, mass } from '../game';
import { sfx } from '../sound';
import { tex } from '../view';
import { noContacts } from './gear';
import { shape } from './pencil';

/** Half length and half thickness; points of the drawn rope (it bends when it twangs). */
const HALF = 1, THICK = 0.05, N = 21;
/** An end overhangs its support by at least OVER to flick or twang; a tap flicks it at TAP_W rad/s. */
const OVER = 0.25, TAP_W = 7;
/** A landing with momentum over TWANG_P twangs it, at full strength from FLICK_P; one suddenly turning it faster than JOLT_W rad/s throws. */
const FLICK_P = 0.8, TWANG_P = 0.12, JOLT_W = 1.5;
/**
 * What rides on the rising end goes up at up to RIDE times its speed there (the more so the heavier
 * what pushes the other end down is; a tap counts as TAP_M), or at LAND_K times the momentum of what
 * landed over its own mass, at most RIDE_MAX units/s.
 */
const RIDE = 2.4, RIDE_MAX = 9, TAP_M = 0.4, LAND_K = 2.6;
/** The ruler's own spin after a tap's flick, as part of the throw's. */
const SELF = 0.5;
/**
 * Hidden guide: what it throws goes off THROW_A from upright (radians) whatever its tilt, and flies
 * true for FLY_TRUE seconds, so a throw lands where the last one did.
 */
const THROW_A = 0.24, FLY_TRUE = 0.25;

interface Flight { part: Part; vx: number; vy: number; t: number }
/** Tilted, what lies within LOW_END of its lowered end slower than HOLD_V (units/s) stays there. */
const LOW_END = 0.5, HOLD_V = 3.5;
/** The shiver: how long it lasts (s, decay), how fast (Hz), how far at most (units). */
const SHIVER_T = 0.35, SHIVER_HZ = 11, SHIVER = 0.09;

register({
  kind: 'ruler',
  gives: ['lever', 'launch', 'sound'],
  takes: ['weight', 'push', 'roll', 'fire'],
  material: { floats: true, flammable: { ignite: 320, burnTime: 8 }, sound: 'wood' },

  create(game, e, x, y) {
    const c = RAPIER.ColliderDesc.cuboid(HALF, THICK).setDensity(1.5).setFriction(0.8).setRestitution(0)
      .setRestitutionCombineRule(RAPIER.CoefficientCombineRule.Min).setCollisionGroups(OBJ_GROUPS);
    const view = new Container();
    // A rope is as thick as its texture is high (it resets any other width), so it is drawn in
    // texture units, scaled down to the ruler: points hold world units times `k`.
    const t = tex('ruler'), k = t.height / 0.14;
    const points = Array.from({ length: N }, (_, i) => new Point((-HALF + (2 * HALF * i) / (N - 1)) * k, 0));
    view.addChild(new MeshRope({ texture: t, points })).scale.set(1 / k);
    e.rt.points = points;
    e.rt.k = k;
    game.addPart(e, x, y, 0, [c], view);
  },

  update(game, e) {
    const held = game.held === e.parts[0];
    if (e.rt.wasHeld && !held) underPencil(game, e);
    e.rt.wasHeld = held;
    hinge(game, e);
    if (held) return;
    holdAtLowEnd(game, e);
    // Suddenly turning (a landing pushed an end down): what lies on the rising end is thrown.
    const p = e.parts[0], w = p.body.angvel(), before = e.rt.w ?? 0;
    e.rt.w = w;
    if (Math.abs(w) > JOLT_W && Math.abs(w) > Math.abs(before) + 1 && game.time - (e.rt.thrownAt ?? -1) > 0.4) throwUp(game, e, w, pivotX(game, e, w), 0);
    // How fast what is over it falls, for the landing's momentum once it has landed (and slowed).
    const near = new Map<Part, number>();
    for (const { part } of game.inBox(p.body.translation(), { x: HALF + 0.3, y: 1.5 })) near.set(part, part.body.linvel().y);
    e.rt.near = near;
    letOut(game, e);
    // Hidden guide: a throw flies true for a moment (a shove from what landed doesn't bend it), so
    // it lands where the last one did; meeting something ends that.
    for (const f of (e.rt.flying ?? []) as Flight[]) {
      if (f.part.removed || game.time - f.t > FLY_TRUE) continue;
      let hit = false;
      game.touching(f.part, ({ part }) => { if (part !== p) hit = true; });
      if (hit) f.t = -Infinity;
      else f.part.body.setLinvel({ x: f.vx, y: f.vy + GRAVITY * f.part.body.gravityScale() * (game.time - f.t) }, true);
    }
  },

  released(game, e) { underPencil(game, e); },

  catchRelease(game, e, other) {
    // Let go above it, it drops straight down onto it; above the outer half of an arm or up to 0.6
    // beside an end (a book let go past the raised end), onto that end.
    const p = e.parts[0], main = other.parts.find((q) => !q.removed);
    if (!main || other.def.appliance || other.def.kind === 'stroke' || Math.abs(Math.sin(p.body.rotation())) > 0.6) return false;
    const l = game.worldToLocal(p, main.body.translation());
    // Carried in under its raised end (the finger let go just above it), it goes onto that end.
    const s = Math.sign(l.x) || 1, raised = game.localToWorld(p, { x: s * HALF, y: 0 }).y < p.body.translation().y - 0.05;
    if (raised && l.y > -0.15 && l.y < 0.45 && Math.abs(l.x) > HALF - 0.55 && Math.abs(l.x) < HALF + 0.1 && mass(other) < 1) {
      const to = game.localToWorld(p, { x: s * (HALF - 0.3), y: -0.4 }), t = main.body.translation();
      for (const q of other.parts) if (!q.removed) { const qt = q.body.translation(); q.body.setTranslation({ x: qt.x + to.x - t.x, y: qt.y + to.y - t.y }, true); q.body.setLinvel({ x: 0, y: 0 }, true); }
      game.world.propagateModifiedBodyPositionsToColliders();
      return false;
    }
    if (Math.abs(l.x) > HALF + 0.6 || l.y > -0.15 || l.y < -4) return false;
    if (!clearBelow(game, other, e, main.body.translation(), game.localToWorld(p, { x: l.x, y: 0 }).y)) return false;
    const t = main.body.translation(), to = Math.abs(l.x) > HALF - 0.55 ? game.localToWorld(p, { x: Math.sign(l.x) * (HALF - 0.3), y: 0 }) : t;
    for (const q of other.parts) {
      if (q.removed) continue;
      const qt = q.body.translation();
      q.body.setTranslation({ x: qt.x + to.x - t.x, y: qt.y }, true);
      q.body.setLinvel({ x: 0, y: Math.max(0, q.body.linvel().y) }, true);
    }
    game.world.propagateModifiedBodyPositionsToColliders();
    return false;
  },

  poke(game, e, part, at) {
    flick(game, e, Math.sign(game.worldToLocal(part, at).x) || 1, TAP_W);
    return true;
  },

  // Something landing on an end twangs it (the launch is in update: the landing turns it).
  hit(game, e, part, at, speed, by) {
    if (by.parts.includes(game.held!) || by.def.kind === 'stroke' || e.parts.includes(game.held!)) return;
    const l = game.worldToLocal(part, at), c = by.parts.find((q) => !q.removed)?.body.translation();
    if (!c || game.worldToLocal(part, c).y > -THICK || Math.abs(l.x) < 0.3) return;
    const p = speed * mass(by);
    if (p > TWANG_P) twang(game, e, Math.sign(l.x), supports(game, e), p / FLICK_P);
  },

  render(game, e) {
    // The shivering end bends: the further out past its support, the more.
    const tw = e.rt.twang as { t: number; s: number; xp: number; k: number } | undefined, pts = e.rt.points as Point[];
    const age = tw ? game.time - tw.t : Infinity, decay = Math.exp(-age / SHIVER_T);
    const k = e.rt.k as number;
    for (const q of pts) {
      const out = tw ? (q.x / k - tw.xp) * tw.s : 0, len = tw ? HALF - tw.s * tw.xp : 1;
      q.y = decay > 0.02 && out > 0 ? k * SHIVER * tw!.k * decay * Math.sin(age * SHIVER_HZ * 2 * Math.PI) * (out / len) ** 2 : 0;
    }
  },
});

/**
 * Hidden guide: resting on a pencil end-on or a marble away from its ends, it is hinged to the wall
 * there (still resting on it), so it rocks on it like a seesaw instead of sliding off it, and the
 * pencil doesn't roll out from under it. Taking either away, or the fulcrum going, unhinges it.
 */
function hinge(game: Game, e: Entity) {
  const p = e.parts[0], h = e.rt.hinge as { j: RAPIER.ImpulseJoint; o: Entity; at: Vec; l: Vec } | undefined;
  if (h) {
    const q = h.o.parts[0], t = q && !q.removed ? q.body.translation() : null;
    if (game.held === p || !t || game.held === q || !(h.o.def.kind === 'marble' || h.o.state.end) || Math.hypot(t.x - h.at.x, t.y - h.at.y) > 0.15) {
      if (game.world.getImpulseJoint(h.j.handle)) game.world.removeImpulseJoint(h.j, true);
      e.rt.hinge = undefined;
    }
    return;
  }
  if (game.held === p) return;
  game.touching(p, ({ entity, part }) => {
    if (e.rt.hinge || part === game.held || !(entity.def.kind === 'marble' || (entity.def.kind === 'pencil' && entity.state.end))) return;
    const t = part.body.translation(), l = game.worldToLocal(p, t);
    if (l.y < 0 || Math.abs(l.x) > HALF - 0.3) return;
    // About the fulcrum's middle; contacts stay on, with the floor too.
    const at = { x: t.x, y: t.y };
    e.rt.hinge = { j: game.world.createImpulseJoint(RAPIER.JointData.revolute(at, l), game.ground, p.body, true), o: entity, at, l };
  });
}

/**
 * Hidden guide: tilted as a seesaw, it keeps what lies slowly on its lowered end there (a marble
 * would roll off), so the flick finds it.
 */
function holdAtLowEnd(game: Game, e: Entity) {
  const p = e.parts[0], ax = rot(p.body.rotation(), { x: 1, y: 0 });
  if (Math.abs(ax.y) < 0.05 || Math.abs(ax.y) > 0.6) return;
  const low = ax.y > 0 ? 1 : -1, seen = new Set<Part>();
  game.touching(p, ({ entity, part }) => {
    if (seen.has(part) || entity.def.kind === 'stroke' || !part.body.isDynamic() || part === game.held) return;
    seen.add(part);
    const l = game.worldToLocal(p, part.body.translation()), v = part.body.linvel(), u = p.body.velocityAtPoint(part.body.translation());
    if (l.y > 0 || l.x * low < HALF - LOW_END || Math.hypot(v.x - u.x, v.y - u.y) > HOLD_V || part.body.isSleeping()) return;
    part.body.setLinvel(u, false);
    part.body.setAngvel(0, false);
  });
}

/** Where (local x) something holds it up from below: [first, last], or null. */
function supports(game: Game, e: Entity): [number, number] | null {
  const p = e.parts[0], down = rot(p.body.rotation(), { x: 0, y: 1 });
  let lo = Infinity, hi = -Infinity;
  for (let i = 0; i < N; i++) {
    const x = -HALF + (2 * HALF * i) / (N - 1), from = game.localToWorld(p, { x, y: THICK - 0.01 });
    if (game.rayHit(from, down, 0.07, (o) => o === e)) { lo = Math.min(lo, x); hi = Math.max(hi, x); }
  }
  // The floor holds it up too.
  for (const s of [-1, 1]) {
    const w = game.localToWorld(p, { x: s * HALF, y: THICK });
    if (w.y > -0.03) { lo = Math.min(lo, s * HALF); hi = Math.max(hi, s * HALF); }
  }
  return lo <= hi ? [lo, hi] : null;
}

/** Twangs end `s` (±1 in local x) about its support nearest that end, strength k (0..1). */
function twang(game: Game, e: Entity, s: number, sup: [number, number] | null, k: number) {
  const xp = sup ? (s > 0 ? sup[1] : sup[0]) : 0, over = HALF - s * xp;
  if (over < OVER || game.time - (e.rt.twang?.t ?? -1) < 0.25) return;
  e.rt.twang = { t: game.time, s, xp, k: Math.min(1, k) };
  sfx('twang', { ...game.localToWorld(e.parts[0], { x: s * HALF, y: 0 }), strength: 0.3 + 0.6 * Math.min(1, k), pitch: Math.min(2, 0.9 / over) });
}

/** A tap on end `s` (±1 in local x): pushed down, it turns about its support nearest that end at `w` rad/s and throws what lies on the other end. */
function flick(game: Game, e: Entity, s: number, w: number) {
  const p = e.parts[0], sup = supports(game, e);
  if (game.time - (e.rt.flickAt ?? -1) < 0.3) return;
  e.rt.flickAt = game.time;
  twang(game, e, s, sup, 1);
  if (!sup || HALF - s * (s > 0 ? sup[1] : sup[0]) < OVER) return;
  const xp = s > 0 ? sup[1] : sup[0], pivot = game.localToWorld(p, { x: xp, y: THICK });
  // The flicked end moves along (-w r.y, w r.x): down for w of the sign of r.x.
  const end = game.localToWorld(p, { x: s * HALF, y: 0 }), sw = Math.sign(end.x - pivot.x) * w, c = p.body.translation();
  p.body.setAngvel(sw, true);
  p.body.setLinvel({ x: -sw * (c.y - pivot.y), y: sw * (c.x - pivot.x) }, true);
  throwUp(game, e, sw, xp, TAP_M);
  // It turns on slower than it throws, so it doesn't fly off after what it threw.
  p.body.setAngvel(sw * SELF, true);
  p.body.setLinvel({ x: -sw * SELF * (c.y - pivot.y), y: sw * SELF * (c.x - pivot.x) }, true);
}

/** What lies on top of it (loose things, not drawings or string), each with the part touching it. */
function onTop(game: Game, e: Entity): Map<Entity, Part> {
  const p = e.parts[0], out = new Map<Entity, Part>();
  game.touching(p, ({ entity, part }) => {
    if (out.has(entity) || entity.def.kind === 'stroke' || part.tag === 'rope' || !part.body.isDynamic() || part === game.held) return;
    if (game.worldToLocal(p, part.body.translation()).y < 0) out.set(entity, part);
  });
  return out;
}

/** What it threw that is clear of it meets it again. */
function letOut(game: Game, e: Entity) {
  const through = e.rt.through as Map<Part, RAPIER.ImpulseJoint> | undefined, p = e.parts[0].body.collider(0);
  if (!through) return;
  for (const [q, j] of through) {
    let near = false;
    for (let i = 0; !q.removed && i < q.body.numColliders(); i++) { const hit = p.contactCollider(q.body.collider(i), 0.05); if (hit && hit.distance < 0.05) near = true; }
    if (near) continue;
    if (game.world.getImpulseJoint(j.handle)) game.world.removeImpulseJoint(j, true);
    through.delete(q);
  }
}

/** Where it turns about at `w` rad/s (local x): its hinge, or its support nearest the end going down. */
function pivotX(game: Game, e: Entity, w: number): number {
  const h = e.rt.hinge as { l: Vec } | undefined, p = e.parts[0];
  if (h) return h.l.x;
  const sup = supports(game, e);
  if (!sup) return 0;
  // An end at world x goes down for w (x - pivot.x) > 0.
  return sup.map((x) => ({ x, d: Math.sign(w) * game.localToWorld(p, { x, y: 0 }).x })).sort((u, v) => v.d - u.d)[0].x;
}

/**
 * It turns at `w` rad/s about local x `xp`: what lies on its rising side goes up, THROW_A off
 * upright away over that end, as fast as RIDE times the speed it has there or LAND_K times the
 * momentum of what lands on the falling side (units/s × mass) over its own mass, at most RIDE_MAX;
 * unless it is heavier than what lies on the falling side (plus `extra`, a tap).
 */
function throwUp(game: Game, e: Entity, w: number, xp: number, extra: number) {
  const p = e.parts[0], pivot = game.localToWorld(p, { x: xp, y: THICK });
  e.rt.thrownAt = game.time;
  const up: [Entity, Part][] = [];
  let heavy = extra, push = 0;
  for (const [o, q] of onTop(game, e)) {
    const t = q.body.translation();
    // A point at x moves down (+y) at w (x - pivot.x).
    if (w * (t.x - pivot.x) < 0) { up.push([o, q]); continue; }
    heavy += mass(o);
    push += mass(o) * Math.max(0, q.body.linvel().y, (e.rt.near as Map<Part, number> | undefined)?.get(q) ?? 0);
  }
  let thrown = 0;
  const flying: Flight[] = (e.rt.flying = []);
  for (const [o, q] of up) {
    if (mass(o) > heavy) continue;
    const t = q.body.translation(), m = Math.max(mass(o), 0.01), speed = Math.abs(w) * Math.hypot(t.x - pivot.x, t.y - pivot.y);
    const u = Math.min(RIDE_MAX, Math.max(speed * Math.min(RIDE, 0.8 + heavy / m), LAND_K * push / m));
    const out = Math.sign(t.x - pivot.x) * Math.sin(THROW_A);
    const through: Map<Part, RAPIER.ImpulseJoint> = (e.rt.through ??= new Map());
    for (const r of o.parts) {
      if (r.removed) continue;
      r.body.setLinvel({ x: out * u, y: -Math.cos(THROW_A) * u }, true);
      game.resetMotion(r);
      // The end still rising doesn't knock it on: it passes through the ruler until clear of it.
      if (!through.has(r)) through.set(r, noContacts(game, p.body, r.body));
      flying.push({ part: r, vx: out * u, vy: -Math.cos(THROW_A) * u, t: game.time });
    }
    thrown++;
  }
  // The end going down twangs as it slams.
  if (thrown && !extra) twang(game, e, game.worldToLocal(p, up[0][1].body.translation()).x > xp ? -1 : 1, supports(game, e), 1);
}

/**
 * Hidden guide: let go over a pencil lying along under it, the pencil turns end-on there (seen
 * from its point, lying across under the ruler), so the ruler is a seesaw on it.
 */
function underPencil(game: Game, e: Entity) {
  const p = e.parts[0], c = p.body.translation();
  if (Math.abs(Math.sin(p.body.rotation())) > 0.5) return;
  for (const o of game.entities.values()) {
    const q = o.parts[0];
    if (o.def.kind !== 'pencil' || o.state.end || !q || q.removed || Math.abs(Math.sin(q.body.rotation())) > 0.5) continue;
    const t = q.body.translation();
    if (t.y < c.y || t.y > c.y + 3 || Math.abs(t.x - c.x) > HALF || !clearBelow(game, e, o, { x: t.x, y: c.y }, t.y)) continue;
    // Under its middle.
    const at: Vec = { x: c.x, y: t.y };
    o.state.end = true;
    shape(game, o);
    // And the ruler drops straight onto it (the finger's swing would carry it off).
    p.body.setLinvel({ x: 0, y: Math.max(0, p.body.linvel().y) }, true);
    p.body.setAngvel(0, true);
    q.body.setTranslation(at, true);
    q.body.setRotation(0, true);
    q.body.setLinvel({ x: 0, y: 0 }, true);
    q.body.setAngvel(0, true);
    game.resetMotion(q);
    game.world.propagateModifiedBodyPositionsToColliders();
    if (game.building) settle(game, rigidGroup(game, o));
    return;
  }
}
