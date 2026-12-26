// Bucket: an open tin pail with a wire bail. What drops in (marbles, coins, a ball) stays in it
// and comes along when it is carried. Hung by its bail it swings: let go with the bail at a string,
// a plunger stuck to the wall or a driven nail it hangs there, a tack through the bail hangs it, and
// the pulley's hook takes it like anything else; what falls into a hanging bucket makes it heavier,
// so on a pulley a few marbles in it lift what is on the other side. Tipped over (a tap, something
// running hard into its upper half such as a toppling domino or a ball) it pours out what is in it.
// Water and sand poured in stay in it too and weigh it down, and pour out with the rest. Set full
// while building (a tap), it is full of water when the machine starts. Tin: the magnet pulls it, it clanks.
// Hidden guides: something let go above the mouth drops straight in; something falling just beside
// the mouth drifts in; a knock high up, or something coming to lean on its upper half (a domino
// standing close by toppling against it), tips it over rather than shoving it along.
import RAPIER from '@dimforge/rapier2d-deterministic-compat';
import { Container, Sprite } from 'pixi.js';
import { clearBelow, liftAboveFloor, turnEntity } from '../assists';
import { fixedInPlace, rigidGroup, settle } from '../build';
import { Entity, G_OBJ, Game, OBJ_GROUPS, Part, Vec, groups, mass, register, rot } from '../game';
import { WATER } from '../fluid/pool';
import { SPACING } from '../fluid/pbf';
import { sfx } from '../sound';
import { sprite } from '../view';
import { noContacts } from './gear';

/** Part-local: the rim's top, the inside bottom, where the bail is hinged on, the bail's grip; the inside's half width at the rim. */
const RIM = -0.41, FLOOR = 0.34, EAR = -0.237, BAIL: Vec = { x: 0, y: -0.62 }, IN_TOP = 0.36;
/** Its inside (part-local box), where water and sand stay. */
export const INSIDE = { x: 0, y: -0.03, hx: 0.36, hy: 0.4 };
/** Let go with the bail this close to something to hang on, it hangs there. */
const HANG_R = 0.35;
/** Tilted further than TIPPED it has tipped over; a knock with more momentum than KNOCK tips it at TIP rad/s. */
const TIPPED = 0.6, KNOCK = 0.15, TIP = 6;

/** Hung by the bail on part `part` of entity `e`, at (lx, ly) on it. */
interface Hung { e: number; part: number; lx: number; ly: number }
/** Something carried inside, held by `joint`, at `local` (bucket frame) turned by `rel`. */
interface Carried { part: Part; local: Vec; rel: number; joint: RAPIER.ImpulseJoint }

register({
  kind: 'bucket',
  gives: ['weight', 'carry', 'metal'],
  takes: ['roll', 'push', 'string', 'pin', 'metal', 'water', 'sand'],
  upright: true,
  holds: INSIDE,
  hangAt: BAIL,
  material: { metal: true, heatRate: 0.5 },

  create(game, e, x, y) {
    e.state.hung ??= null;
    const view = new Container();
    const bail = sprite('bucket_bail', 1, 0.475);
    bail.anchor.set(0.5, 0.92);
    bail.position.set(0, EAR);
    // Full while building: water up to the rim, behind its front.
    const water = sprite('bucket_water', 0.76, 0.24, 0, RIM + 0.01);
    view.addChild(bail, water, sprite('bucket', 1, 0.9));
    e.rt.bail = bail;
    e.rt.water = water;
    e.state.full ??= false;
    const tin = (d: RAPIER.ColliderDesc) => d.setDensity(4).setFriction(0.6).setRestitution(0.1).setCollisionGroups(OBJ_GROUPS);
    const wall = (s: number) => tin(RAPIER.ColliderDesc.cuboid(0.03, 0.4).setTranslation(s * 0.35, 0.02).setRotation(s * 0.1));
    game.addPart(e, x, y, 0, [
      tin(RAPIER.ColliderDesc.cuboid(0.32, 0.04).setTranslation(0, 0.38)), wall(-1), wall(1),
      // The bail's grip, for a finger, a tack or a string end, and the tin in front of what is in it,
      // for a finger: they meet nothing.
      RAPIER.ColliderDesc.ball(0.08).setTranslation(BAIL.x, BAIL.y).setDensity(0).setCollisionGroups(groups(G_OBJ, 0)),
      RAPIER.ColliderDesc.cuboid(IN_TOP - 0.04, (FLOOR - RIM) / 2).setTranslation(0, (FLOOR + RIM) / 2).setDensity(0).setCollisionGroups(groups(G_OBJ, 0)),
    ], view);
    // In front of what is in it.
    e.view.zIndex = 6;
    // Things just above the mouth, which the mouth guide pulls in.
    e.rt.mouth = game.world.createCollider(RAPIER.ColliderDesc.cuboid(0.75, 0.5).setTranslation(0, RIM - 0.5).setDensity(0).setSensor(true), e.parts[0].body);
  },

  restoreLinks(game, e) { if (e.state.hung && !hangOn(game, e, e.state.hung)) e.state.hung = null; },

  update(game, e) {
    const p = e.parts[0];
    if (e.state.full && !e.rt.filled) fill(game, e);
    if (game.held === p) { e.rt.wasHeld = true; return; }
    if (e.rt.wasHeld) {
      e.rt.wasHeld = false;
      dropCarry(game, e);
      if (!attached(game, e)) hangNear(game, e);
    }
    apart(game, e);
    const h = e.state.hung as Hung | null;
    const on = h && game.entities.get(h.e)?.parts[h.part];
    if (h && (!on || on.removed)) unhang(game, e);
    // Hidden guide: something small falling just beside the mouth drifts in.
    if (Math.cos(p.body.rotation()) < 0.8) return;
    if (!h) leanedOn(game, e);
    for (const { entity, part } of game.inSensor(e.rt.mouth)) {
      if (entity === e || part.tag === 'rope' || !part.body.isDynamic() || entity.parts.includes(game.held!) || halfWidth(part) > IN_TOP - 0.02) continue;
      const l = game.worldToLocal(p, part.body.translation()), v = part.body.linvel(), room = IN_TOP - halfWidth(part);
      if (v.y > 0.5 && Math.abs(l.x) > room) part.body.setLinvel({ x: p.body.linvel().x - Math.sign(l.x) * Math.min(3, (Math.abs(l.x) - room) * 8), y: v.y }, true);
    }
  },

  // Picked up: off what it hangs on, with what is in it.
  grabbed(game, e) {
    unhang(game, e);
    if (e.rt.apart) { game.world.removeImpulseJoint(e.rt.apart, true); e.rt.apart = undefined; }
    carry(game, e);
  },

  // Let go while building: what it carried goes back in place inside it; it hangs where its bail is,
  // or settles with what is in it.
  released(game, e) {
    for (const c of (e.rt.carry ?? []) as Carried[]) {
      if (c.part.removed) continue;
      c.part.body.setTranslation(game.localToWorld(e.parts[0], c.local), true);
      c.part.body.setRotation(e.parts[0].body.rotation() + c.rel, true);
    }
    game.world.propagateModifiedBodyPositionsToColliders();
    if (attached(game, e)) { dropCarry(game, e); return false; }
    if (hangNear(game, e)) { dropCarry(game, e); return true; }
    settle(game, rigidGroup(game, e));
    dropCarry(game, e);
    game.refresh();
    return true;
  },

  poke(game, e, part, at) {
    const b = part.body;
    if (e.state.hung || game.pins.some((q) => q.part === part)) {
      // Hanging: a push sets it swinging.
      b.applyImpulse({ x: Math.sign(b.translation().x - at.x) * b.mass() * 2, y: 0 }, true);
    } else if (Math.cos(b.rotation()) > Math.cos(TIPPED)) tip(game, e, Math.sign(b.translation().x - at.x) || 1);
    else {
      // Tipped over: it stands back up.
      turnEntity(game, e, part, Math.round(b.rotation() / (2 * Math.PI)) * 2 * Math.PI - b.rotation());
      liftAboveFloor(game, e);
      sfx('metal', { ...b.translation(), strength: 0.4 });
    }
    return true;
  },

  // A tap while building fills it with water to the rim, the next one lays the full one on its side
  // (mouth away from the finger: poured out, it is empty), the next one stands it up again; what is in
  // it turns with it. Hanging, a tap fills or empties it.
  buildPoke(game, e, part, at) {
    const b = part.body, a = b.rotation(), up = Math.round(a / (2 * Math.PI)) * 2 * Math.PI;
    // Hanging (the finger coming down took it off, and it hung itself back on): it stays hanging.
    if (hangNear(game, e) || attached(game, e) || (Math.cos(a) > Math.cos(TIPPED) && !e.state.full)) {
      e.state.full = !e.state.full;
      sfx('metal', { ...b.translation(), strength: 0.3, pitch: 0.8 });
      return;
    }
    e.state.full = false;
    const da = Math.cos(a) > Math.cos(TIPPED) ? (b.translation().x > at.x ? 1 : -1) * Math.PI / 2 : up - a;
    const inside = contents(game, e), c = b.translation();
    turnEntity(game, e, part, da);
    for (const q of inside) {
      const t = q.body.translation(), r = rot(da, { x: t.x - c.x, y: t.y - c.y });
      q.body.setTranslation({ x: c.x + r.x, y: c.y + r.y }, true);
      q.body.setRotation(q.body.rotation() + da, true);
    }
    game.world.propagateModifiedBodyPositionsToColliders();
    hold(game, e, inside);
    settle(game, rigidGroup(game, e));
    dropCarry(game, e);
    sfx('metal', { ...b.translation(), strength: 0.3 });
  },

  hit(game, e, part, at, speed, by) {
    const b = part.body;
    if (e.state.hung || by.parts.includes(game.held!) || Math.cos(b.rotation()) < Math.cos(TIPPED)) return;
    const c = by.parts.find((q) => !q.removed)?.body.translation() ?? at;
    // From the side: not landing on the rim from above, nor rattling about inside.
    const lc = game.worldToLocal(part, c);
    if (game.worldToLocal(part, at).y < 0 && lc.y > RIM && Math.abs(lc.x) > IN_TOP && speed * mass(by) > KNOCK) tip(game, e, Math.sign(b.translation().x - c.x) || 1);
  },

  catchRelease(game, e, other) {
    const p = e.parts[0], main = other.parts.find((q) => !q.removed);
    if (!main || game.held === p || other.def.appliance || Math.cos(p.body.rotation()) < 0.8) return false;
    const w = halfWidth(main);
    if (w > IN_TOP - 0.02 || other.parts.some((q) => !q.removed && q !== main && q.tag !== 'rope')) return false;
    const l = game.worldToLocal(p, main.body.translation());
    if (Math.abs(l.x) > IN_TOP + 0.15 || l.y > RIM || l.y < RIM - 3) return false;
    // Over the mouth: straight down into it. Hanging, it comes down beside what the bail hangs on,
    // not on top of it.
    const room = IN_TOP - w, hung = attached(game, e);
    const x = hung ? (Math.sign(l.x) || 1) * room : Math.max(-room, Math.min(room, l.x));
    const to = game.localToWorld(p, { x, y: l.y });
    if (!clearBelow(game, other, e, hung ? to : main.body.translation(), game.localToWorld(p, { x, y: RIM }).y)) return false;
    main.body.setTranslation(to, true);
    main.body.setLinvel({ x: p.body.linvel().x, y: Math.max(0, main.body.linvel().y) }, true);
    game.world.propagateModifiedBodyPositionsToColliders();
    return false;
  },

  render(game, e) {
    // Full: drawn full until the machine runs and the real water is in it.
    (e.rt.water as Sprite).visible = e.state.full && !e.rt.filled;
    // The bail stands up while it hangs or stands; tipped, it folds down flat along the rim.
    const a = e.parts[0].body.rotation(), up = e.state.hung || game.pins.some((q) => q.entity === e) ? 1 : Math.cos(a);
    const bail = e.rt.bail as Sprite;
    bail.scale.y = (e.rt.bailScale ??= bail.scale.y) * Math.max(0.2, up);
  },
});

/**
 * On the pulley's hook it passes the basket going the other way (as the pulley's own ends pass
 * each other): too wide to hang beside it otherwise.
 */
function apart(game: Game, e: Entity) {
  const p = e.parts[0];
  let basket: Part | null = null;
  game.world.impulseJoints.forEachJointHandleAttachedToRigidBody(p.body.handle, (h) => {
    const j = game.world.getImpulseJoint(h);
    for (const b of j ? [j.body1(), j.body2()] : []) {
      const ud = b.userData as { entity: Entity; part: Part } | undefined;
      if (ud?.entity.def.kind === 'pulley' && ud.part.tag === 'hook' && !ud.entity.parts[1].removed) basket = ud.entity.parts[1];
    }
  });
  const j = e.rt.apart as RAPIER.ImpulseJoint | undefined;
  if (j && (!basket || !game.world.getImpulseJoint(j.handle) || (j.body2().handle !== (basket as Part).body.handle))) {
    if (game.world.getImpulseJoint(j.handle)) game.world.removeImpulseJoint(j, true);
    e.rt.apart = undefined;
  }
  if (basket && !e.rt.apart) e.rt.apart = noContacts(game, p.body, (basket as Part).body);
}

/** How far part `q`'s solid colliders reach sideways from its centre. */
function halfWidth(q: Part) {
  const x0 = q.body.translation().x;
  let w = 0;
  for (let i = 0; i < q.body.numColliders(); i++) {
    const c = q.body.collider(i), s = c.shape as any, a = c.rotation();
    if (c.isSensor()) continue;
    const ext = s.halfExtents ? Math.abs(s.halfExtents.x * Math.cos(a)) + Math.abs(s.halfExtents.y * Math.sin(a)) + (s.borderRadius ?? 0) : (s.radius ?? 0) + (s.halfHeight ? Math.abs(s.halfHeight * Math.sin(a)) : 0);
    w = Math.max(w, Math.abs(c.translation().x - x0) + ext);
  }
  return w;
}

/** It is joined to something besides what it carries: hung on the pulley's hook, tacked, a string tied to it. */
function attached(game: Game, e: Entity) {
  const p = e.parts[0], own = new Set(((e.rt.carry ?? []) as Carried[]).map((c) => c.joint.handle));
  if (e.rt.apart) own.add(e.rt.apart.handle);
  let found = false;
  game.world.impulseJoints.forEachJointHandleAttachedToRigidBody(p.body.handle, (h) => { if (!own.has(h)) found = true; });
  return found;
}

/** Tips over about its bottom edge on side `dir` (±1 in x). */
/**
 * Hidden guide: something coming to lean on its upper half from outside, however gently (the last
 * domino of a row, standing too close to it to hit it hard), tips it over away from it. What
 * touched it already when the machine started or it was let go doesn't.
 */
function leanedOn(game: Game, e: Entity) {
  const p = e.parts[0], now = new Map<Part, number>();
  for (let i = 0; i < p.body.numColliders(); i++) {
    const c = p.body.collider(i);
    if (c.isSensor()) continue;
    game.world.contactPairsWith(c, (o) => {
      const info = game.info(o);
      if (!info || info.entity === e || info.part.tag === 'rope' || !info.part.body.isDynamic() || info.part === game.held) return;
      game.world.contactPair(c, o, (m) => {
        if (m.numSolverContacts() === 0) return;
        const l = game.worldToLocal(p, m.solverContactPoint(0)!), lc = game.worldToLocal(p, info.part.body.translation());
        if (l.y < 0 && lc.y > RIM && Math.abs(lc.x) > IN_TOP + 0.05) now.set(info.part, Math.sign(lc.x));
      });
    });
  }
  const was = e.rt.leaning as Map<Part, number> | undefined;
  e.rt.leaning = now;
  if (was) for (const [q, side] of now) if (!was.has(q)) { tip(game, e, -side); return; }
}

function tip(game: Game, e: Entity, dir: number) {
  const p = e.parts[0];
  if (game.time - (e.rt.tipAt ?? -1) < 0.5) return;
  e.rt.tipAt = game.time;
  // About the bottom edge, with what is in it (or it would only tip out from under it).
  const pivot = game.localToWorld(p, { x: dir * 0.34, y: 0.42 }), c = p.body.translation(), w = dir * TIP;
  for (const q of [p, ...contents(game, e)]) {
    const t = q.body.translation();
    q.body.setAngvel(w, true);
    q.body.setLinvel({ x: -w * (t.y - pivot.y), y: w * (t.x - pivot.x) }, true);
  }
  game.fluid.follow(p, INSIDE);
  sfx('metal', { ...c, strength: 0.5, pitch: 1.2 });
}

/** Let go with its bail at something to hang on (a string, a coat hanger, a plunger, a nail, anything fixed in place): it hangs there. */
function hangNear(game: Game, e: Entity): boolean {
  const p = e.parts[0], at = game.localToWorld(p, BAIL), carried = new Set(((e.rt.carry ?? []) as Carried[]).map((c) => c.part));
  const n = game.nearest(at, (o, q) => o !== e && o.def.kind !== 'stroke' && !carried.has(q) && (q.tag === 'rope' || o.def.kind === 'coathanger' || fixedInPlace(game, o, [q])));
  if (!n || n.dist > HANG_R) return false;
  // Moved so the bail's grip is on it.
  const t = p.body.translation(), dx = n.point.x - at.x, dy = n.point.y - at.y + 0.02;
  p.body.setTranslation({ x: t.x + dx, y: t.y + dy }, true);
  p.body.setLinvel(n.part.body.linvel(), true);
  p.body.setAngvel(0, true);
  game.resetMotion(p);
  game.world.propagateModifiedBodyPositionsToColliders();
  const l = game.worldToLocal(n.part, n.point), h: Hung = { e: n.entity.id, part: n.entity.parts.indexOf(n.part), lx: l.x, ly: l.y };
  if (!hangOn(game, e, h)) return false;
  e.state.hung = h;
  sfx('metal', { ...n.point, strength: 0.4, pitch: 1.5 });
  return true;
}

function hangOn(game: Game, e: Entity, h: Hung): boolean {
  const o = game.entities.get(h.e)?.parts[h.part], p = e.parts[0];
  if (!o || o.removed || p.removed) return false;
  e.rt.hangJoint = game.joint(RAPIER.JointData.revolute(BAIL, { x: h.lx, y: h.ly }), p.body, o.body);
  return true;
}

function unhang(game: Game, e: Entity) {
  const j = e.rt.hangJoint as RAPIER.ImpulseJoint | undefined;
  if (j && game.world.getImpulseJoint(j.handle)) game.world.removeImpulseJoint(j, true);
  e.rt.hangJoint = undefined;
  e.state.hung = null;
}

/**
 * Picked up: what lies inside is joined to it so it comes along, carried as it is (build mode moves
 * what is joined with it). Turned upright first, with what is in it, so input.ts has nothing to turn.
 */
function carry(game: Game, e: Entity) {
  dropCarry(game, e);
  const p = e.parts[0], a = p.body.rotation(), da = Math.round(a / (2 * Math.PI)) * 2 * Math.PI - a;
  if (Math.abs(da) > TIPPED) return;
  const inside = contents(game, e), c = p.body.translation();
  turnEntity(game, e, p, da);
  for (const q of inside) {
    const t = q.body.translation(), r = rot(da, { x: t.x - c.x, y: t.y - c.y });
    q.body.setTranslation({ x: c.x + r.x, y: c.y + r.y }, true);
    q.body.setRotation(q.body.rotation() + da, true);
    game.resetMotion(q);
  }
  game.world.propagateModifiedBodyPositionsToColliders();
  hold(game, e, inside);
}

/** Joins `inside` to it where they are, so they move with it. */
function hold(game: Game, e: Entity, inside: Part[]) {
  const p = e.parts[0];
  e.rt.carry = inside.map((q): Carried => {
    const local = game.worldToLocal(p, q.body.translation()), rel = q.body.rotation() - p.body.rotation();
    return { part: q, local, rel, joint: game.joint(RAPIER.JointData.fixed(local, rel, { x: 0, y: 0 }, 0), p.body, q.body) };
  });
}

/**
 * Set full: when the machine starts, water fills it to the rim (rows of particles at the water's
 * spacing, moving with it), taken from the water budget like any other.
 */
function fill(game: Game, e: Entity) {
  e.rt.filled = true;
  const p = e.parts[0], v = p.body.linvel(), w = p.body.angvel(), c = p.body.translation(), r = SPACING / 2;
  // Rows as close as standing water lies at that depth, up to the brim.
  for (let y = FLOOR - r; y > RIM - 2 * r; y -= SPACING * 0.82) {
    // The tin's sides lean out towards the rim.
    const half = IN_TOP - (y - RIM) * 0.1 - r, n = Math.floor((2 * half) / SPACING + 1e-6) + 1;
    for (let i = 0; i < n; i++) {
      const q = game.localToWorld(p, { x: (i - (n - 1) / 2) * SPACING, y });
      game.fluid.emit(WATER, q.x, q.y, v.x - w * (q.y - c.y), v.y + w * (q.x - c.x));
    }
  }
}

/** What lies inside it (loose things, not string). */
function contents(game: Game, e: Entity): Part[] {
  const p = e.parts[0], out: Part[] = [];
  for (const { entity, part } of game.inBox(p.body.translation(), { x: 0.6, y: 0.6 })) {
    if (entity === e || part.tag === 'rope' || entity.def.kind === 'stroke' || !part.body.isDynamic() || out.includes(part) || part === game.held) continue;
    const l = game.worldToLocal(p, part.body.translation());
    if (Math.abs(l.x) < IN_TOP && l.y > RIM - 0.1 && l.y < FLOOR) out.push(part);
  }
  return out;
}

function dropCarry(game: Game, e: Entity) {
  for (const c of (e.rt.carry ?? []) as Carried[]) if (!c.part.removed && game.world.getImpulseJoint(c.joint.handle)) game.world.removeImpulseJoint(c.joint, true);
  e.rt.carry = [];
}
