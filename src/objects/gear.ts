// Gear: a wooden cog. Tack it to the wall through its centre and it turns freely; two tacked gears
// whose teeth touch drive each other, the other way round. A tacked gear also meshes with a tacked
// pulley wheel whose rim touches its teeth, so a weight falling on the pulley's rope turns it.
// A toy car set on top of a tacked gear runs it like a hamster wheel; a turning pinwheel arm bats
// its teeth round; things lying on a turning gear get carried along. Wood: it burns.
// Hidden guides: let go in mid-air (or with its teeth in a tacked gear's), it hangs still a moment so you can tack it; a tack anywhere
// near its middle goes right into the centre; a gear tacked a bit too close to or too far from
// another tacked gear slides over until the teeth touch, turned so they mesh; something let go
// above a tacked gear drops straight onto its top, and a car there is kept on top.
//
// Meshing is not left to tooth contacts (they jam and chatter): meshed wheels are coupled in
// drivetrain(), which every gear and pulley calls once per step, and their teeth stop colliding.
import RAPIER from '@dimforge/rapier2d-deterministic-compat';
import { clearBelow } from '../assists';
import { Entity, Game, OBJ_GROUPS, Part, register, STEP, Vec, wrap } from '../game';
import { dropHeight } from '../build';
import { hum, sfx } from '../sound';
import { partView } from '../view';

/** Teeth, pitch radius (where meshing teeth touch), tooth tip and root radius. */
const TEETH = 10, PITCH = 0.45, TIP = 0.53, ROOT = 0.38;
/** A tack this close to the centre goes into the centre. */
export const HUB_REACH = 0.42;
/** An axle tack's offset from the centre below which it counts as through the centre. */
const CENTRED = 0.02;
/** Wheel distances (beyond the sum of their radii) that mesh, and the wider band a fresh tack is pulled in from. */
const MESH_IN = -0.22, MESH_OUT = 0.1, PULL_IN = -0.4, PULL_OUT = 0.35;
/** Seconds a gear let go in mid-air hangs still. */
const HOLD = 3;
/** Share of the tooth misalignment corrected per step. */
const PHASE = 0.1;
/** Solver rounds per step for meshed wheels (a rope on a wheel driving a gear train needs a good few), and for a pulley on its own. */
const ROUNDS = 20, LONE_ROUNDS = 3;
/**
 * Velocity changes (rad/s or units/s) below EPS are skipped, and below WAKE a sleeping body is
 * left asleep: corrections that wake bodies every step keep them from ever falling asleep.
 */
const EPS = 1e-4, WAKE = 0.05;
/** Axle friction: spin (rad/s) taken off per second. */
const FRICTION = 1;
/** Height of a toy car's middle above a gear's centre when it sits on top. */
const CAR_ON_TOP = 0.85;

/** A tacked wheel the drivetrain couples: gears and pulley wheels set e.rt.wheel. */
export interface Wheel { part: Part; r: number; teeth?: number }

register({
  kind: 'gear',
  gives: ['spin', 'push'],
  takes: ['pin', 'spin', 'drive', 'fire'],
  material: { flammable: { ignite: 330, burnTime: 10 }, heatRate: 0.4, sound: 'wood' },

  create(game, e, x, y) {
    const cols = [RAPIER.ColliderDesc.ball(ROOT + 0.02).setDensity(1).setFriction(0.9).setCollisionGroups(OBJ_GROUPS)];
    for (let i = 0; i < TEETH; i++) {
      const a = (i * 2 * Math.PI) / TEETH, r = (ROOT + TIP) / 2;
      cols.push(RAPIER.ColliderDesc.roundCuboid((TIP - ROOT) / 2 - 0.02, 0.05, 0.02).setTranslation(Math.cos(a) * r, Math.sin(a) * r)
        .setRotation(a).setDensity(1).setFriction(0.9).setCollisionGroups(OBJ_GROUPS));
    }
    const p = game.addPart(e, x, y, 0, cols, partView('gear', TIP * 2 + 0.04, TIP * 2 + 0.04));
    p.body.setAngularDamping(0.3);
    e.rt.wheel = { part: p, r: PITCH, teeth: TEETH } as Wheel;
    // On the wall, behind what it carries: a finger on a car riding it gets the car.
    e.view.zIndex = -1;
  },

  update(game, e, dt) {
    const p = e.parts[0];
    if (p.removed) return;
    holdInAir(game, e, p);
    const pin = centreTack(game, e, p);
    if (pin) pullIntoMesh(game, e, p);
    drivetrain(game);
    if (axle(game, p)) {
      // A little friction in the axle, so a gear rocked by something lying on it comes to rest.
      const w0 = p.body.angvel();
      if (w0 !== 0) p.body.setAngvel(w0 - Math.sign(w0) * Math.min(Math.abs(w0), FRICTION * dt), false);
      hamsterWheel(game, e, p);
      teethCatch(game, e, p);
    }
    // Clicks as teeth go by, and a wooden whirr when it turns fast.
    const w = Math.abs(p.body.angvel());
    e.rt.click = (e.rt.click ?? 0) + (w * dt * TEETH) / (2 * Math.PI);
    if (e.rt.click >= 1 && axle(game, p)) {
      e.rt.click %= 1;
      if (w > 0.5 && w < 10) sfx('tick', { ...p.body.translation(), strength: Math.min(0.6, 0.2 + w / 10), pitch: 0.8 });
    }
    if (w > 6) hum(`gear:${e.id}`, 'whirr', { ...p.body.translation(), strength: Math.min(0.35, w / 40), pitch: 0.6 });
  },

  /** Not idle while it hangs in mid-air waiting to fall (holdInAir). */
  idle: (game, e) => e.rt.holdUntil === undefined,

  released(game, e) { return inMidAir(game, e, e.parts[0]); },

  catchRelease(game, e, other) {
    // Let go above a tacked gear (a car to run it), it drops straight down onto the top; a car
    // carried into the gear (passing through it) goes on top. The nearest such gear takes it.
    const p = e.parts[0], main = other.parts.find((q) => !q.removed);
    if (p.removed || !main || other.def.appliance || other.rt.wheel || !axle(game, p)) return false;
    const c = p.body.translation(), t = main.body.translation(), car = other.def.kind === 'toycar';
    const reach = (q: Part) => { const g = q.body.translation(); return Math.abs(t.x - g.x) <= 0.6 && t.y < g.y + (car ? 0.5 : -0.3) && t.y > g.y - 2.5; };
    if (!reach(p) || !clearBelow(game, other, e, t, c.y - CAR_ON_TOP)) return false;
    for (const { w } of wheels(game, e)) {
      if (w.teeth && reach(w.part) && Math.abs(t.x - w.part.body.translation().x) < Math.abs(t.x - c.x)) return false;
    }
    const y = car ? Math.min(t.y, c.y - CAR_ON_TOP) : t.y;
    for (const q of other.parts) {
      if (q.removed) continue;
      const qt = q.body.translation();
      q.body.setTranslation({ x: qt.x + c.x - t.x, y: qt.y + y - t.y }, true);
      q.body.setLinvel({ x: 0, y: Math.max(0, q.body.linvel().y) }, true);
    }
    game.world.propagateModifiedBodyPositionsToColliders();
    return false; // the usual straightening still runs
  },
});

// --- tacking ---------------------------------------------------------------------------------------

/** The single tack through the centre of `p`, if that is all that holds it. */
export function axle(game: Game, p: Part) {
  let found = null, n = 0;
  for (const pin of game.pins) if (pin.part === p) { n++; if (Math.hypot(pin.local.x, pin.local.y) < CENTRED) found = pin; }
  return n === 1 ? found : null;
}

/**
 * Hidden guide: a lone tack near the middle of wheel part `p` moves into its centre, so it turns
 * round its axle instead of swinging like a pendulum. Returns the axle tack when it just moved one.
 */
export function centreTack(game: Game, e: Entity, p: Part) {
  const mine = game.pins.filter((q) => q.part === p);
  if (mine.length !== 1) return null;
  const pin = mine[0], d = Math.hypot(pin.local.x, pin.local.y);
  if (d < CENTRED || d > HUB_REACH) return null;
  game.removePin(pin);
  stopHold(e, p);
  return game.pinAt(e, p, { x: 0, y: 0 }, { ...p.body.translation() });
}

/**
 * Hidden guide: let go in mid-air (not resting on anything), the wheel hangs still for HOLD
 * seconds, so a tack can be fetched. Grabbing it or tacking it ends that.
 */
export function holdInAir(game: Game, e: Entity, p: Part) {
  const held = game.held === p;
  if (held) stopHold(e, p);
  if (e.rt.wasHeld && !held && !game.pins.some((q) => q.part === p)) {
    let resting = false;
    // (Its teeth in another tacked gear's are no support: it was put there to mesh.)
    game.touching(p, ({ entity }) => { if (entity !== e && !(entity.rt.wheel && axle(game, entity.rt.wheel.part))) resting = true; });
    if (!resting) {
      e.rt.holdUntil = game.time + HOLD;
      p.body.setBodyType(RAPIER.RigidBodyType.Fixed, true);
      p.view.alpha = 0.75;
    }
  }
  e.rt.wasHeld = held;
  if (e.rt.holdUntil !== undefined && (game.time > e.rt.holdUntil || game.pins.some((q) => q.part === p))) stopHold(e, p);
}

/** Build mode: let go well above anything, untacked, it stays there (waiting for its tack) instead of settling. */
export function inMidAir(game: Game, e: Entity, p: Part) {
  return !game.pins.some((q) => q.part === p) && dropHeight(game, [e]) > 0.4;
}

function stopHold(e: Entity, p: Part) {
  if (e.rt.holdUntil === undefined) return;
  e.rt.holdUntil = undefined;
  if (p.removed) return;
  p.body.setBodyType(RAPIER.RigidBodyType.Dynamic, true);
  p.view.alpha = 1;
}

/** Other tacked wheels than `e`'s. */
function wheels(game: Game, skip?: Entity): { e: Entity; w: Wheel }[] {
  const out: { e: Entity; w: Wheel }[] = [];
  for (const o of game.entities.values()) {
    const w = o.rt.wheel as Wheel | undefined;
    if (o !== skip && w && !w.part.removed && axle(game, w.part)) out.push({ e: o, w });
  }
  return out;
}

/**
 * Hidden guide: a gear just tacked near another tacked wheel, its teeth not quite touching (or
 * pushed too far in), slides along the line between their centres until they mesh.
 */
export function pullIntoMesh(game: Game, e: Entity, p: Part) {
  const me = e.rt.wheel as Wheel, c = p.body.translation();
  let best: { c: Vec; ideal: number; off: number } | null = null;
  for (const { w } of wheels(game, e)) {
    const o = w.part.body.translation(), d = Math.hypot(c.x - o.x, c.y - o.y), ideal = w.r + me.r;
    if (d < 1e-3 || d - ideal < PULL_IN || d - ideal > PULL_OUT) continue;
    if (!best || Math.abs(d - ideal) < Math.abs(best.off)) best = { c: { x: o.x, y: o.y }, ideal, off: d - ideal };
  }
  if (!best || (best.off > MESH_IN + 0.08 && best.off < 0.02)) return;
  const d = Math.hypot(c.x - best.c.x, c.y - best.c.y), k = best.ideal / d;
  const to = { x: best.c.x + (c.x - best.c.x) * k, y: best.c.y + (c.y - best.c.y) * k };
  // Only if that spot is free (not inside a third wheel).
  for (const { w } of wheels(game, e)) {
    const o = w.part.body.translation();
    if (Math.hypot(to.x - o.x, to.y - o.y) < w.r + me.r + MESH_IN - 0.01) return;
  }
  for (const pin of game.pins.filter((q) => q.part === p)) game.removePin(pin);
  p.body.setTranslation(to, true);
  p.body.setLinvel({ x: 0, y: 0 }, true);
  game.resetMotion(p);
  game.world.propagateModifiedBodyPositionsToColliders();
  game.pinAt(e, p, { x: 0, y: 0 }, to);
}

// --- the drivetrain --------------------------------------------------------------------------------

interface Mesh { a: Part; b: Part; joint: RAPIER.ImpulseJoint }
const solvedAt = new WeakMap<Game, number>();
const meshes = new WeakMap<Game, Map<string, Mesh>>();
const reenable = new WeakMap<Game, Part[]>();

/**
 * Couples everything that turns together, once per step (any gear or pulley may call it; later
 * calls in the same step do nothing): meshed wheels turn the other way at the same rim speed, and
 * pulleys (e.rt.rope) keep their rope ends on the rope. Works on velocities before the physics
 * step, a few rounds so a chain of gears and a rope settle together.
 */
export function drivetrain(game: Game) {
  if (solvedAt.get(game) === game.time) return;
  solvedAt.set(game, game.time);
  const now = new Map<string, { a: Wheel; b: Wheel; ea: Entity; eb: Entity }>();
  const ws = wheels(game);
  for (let i = 0; i < ws.length; i++) for (let j = i + 1; j < ws.length; j++) {
    const A = ws[i], B = ws[j], ca = A.w.part.body.translation(), cb = B.w.part.body.translation();
    const off = Math.hypot(ca.x - cb.x, ca.y - cb.y) - A.w.r - B.w.r;
    if (off > MESH_IN && off < MESH_OUT) now.set(`${A.e.id}:${B.e.id}`, { a: A.w, b: B.w, ea: A.e, eb: B.e });
  }
  // Meshed wheels pass through each other (see noContacts); a new
  // gear pair is turned so the teeth go into each other's gaps.
  const off: Part[] = [];
  for (const q of reenable.get(game) ?? []) for (let i = 0; !q.removed && i < q.body.numColliders(); i++) q.body.collider(i).setEnabled(true);
  reenable.set(game, off);
  let list = meshes.get(game);
  if (!list) meshes.set(game, (list = new Map()));
  for (const [k, m] of list) {
    if (m.a.removed || m.b.removed) list.delete(k);
    else if (!now.has(k)) { game.world.removeImpulseJoint(m.joint, true); list.delete(k); }
  }
  for (const [k, m] of now) {
    if (list.has(k)) continue;
    const joint = noContacts(game, m.a.part.body, m.b.part.body);
    list.set(k, { a: m.a.part, b: m.b.part, joint });
    // Contacts that already exist (it was let go with its teeth in the other's) stay despite the
    // joint: switching its colliders off for one step drops them.
    const B = m.b.part.body;
    for (let i = 0; i < B.numColliders(); i++) B.collider(i).setEnabled(false);
    off.push(m.b.part);
    if (m.a.teeth && m.b.teeth) {
      const e = phaseError(m.a, m.b);
      m.b.part.body.setRotation(m.b.part.body.rotation() - e / m.b.teeth, true);
    }
  }
  // What sleeps stays asleep (it moves nothing); a lone pulley needs few rounds.
  const asleep = (q: Part) => q.removed || q.body.isSleeping();
  const pairs = [...now.values()].filter((m) => !asleep(m.a.part) || !asleep(m.b.part));
  const meshed = new Set(pairs.flatMap((m) => [m.a.part, m.b.part]));
  const ropes = [...game.entities.values()].filter((o) => o.rt.rope && !o.removed && !o.parts.every(asleep))
    .map((o) => ({ o, rounds: meshed.has((o.rt.wheel as Wheel).part) ? ROUNDS : LONE_ROUNDS }));
  const rounds = pairs.length ? ROUNDS : Math.max(0, ...ropes.map((r) => r.rounds));
  for (let it = 0; it < rounds; it++) {
    for (const m of pairs) couple(m.a, m.b);
    for (const r of ropes) if (it < r.rounds) r.o.rt.rope(game, it === 0);
  }
}

/** Sets a body's spin; a tiny change is skipped, and a small one doesn't wake it. */
export function setSpin(b: RAPIER.RigidBody, w: number) {
  const d = Math.abs(w - b.angvel()), sleeping = b.isSleeping();
  if (d < EPS || (sleeping && d < WAKE)) return;
  b.setAngvel(w, sleeping);
}

/** Sets a body's velocity; a tiny change is skipped, and a small one doesn't wake it. */
export function setVel(b: RAPIER.RigidBody, v: Vec) {
  const u = b.linvel(), d = Math.hypot(v.x - u.x, v.y - u.y), sleeping = b.isSleeping();
  if (d < EPS || (sleeping && d < WAKE)) return;
  b.setLinvel(v, sleeping);
}

/** Applies an impulse (at a point); a tiny one is skipped, and a small one doesn't wake the body. */
export function nudge(b: RAPIER.RigidBody, j: Vec, at?: Vec) {
  const d = Math.hypot(j.x, j.y) / b.mass(), sleeping = b.isSleeping();
  if (d < EPS || (sleeping && d < WAKE)) return;
  if (at) b.applyImpulseAtPoint(j, at, sleeping);
  else b.applyImpulse(j, sleeping);
}

/** Game.noContacts. */
export function noContacts(game: Game, a: RAPIER.RigidBody, b: RAPIER.RigidBody) { return game.noContacts(a, b); }

/** How far (in tooth phase, radians of N·angle) two meshed gears are from teeth-in-gaps. */
function phaseError(a: Wheel, b: Wheel) {
  const ca = a.part.body.translation(), cb = b.part.body.translation(), phi = Math.atan2(cb.y - ca.y, cb.x - ca.x);
  const S = a.teeth! * phi + b.teeth! * (phi + Math.PI) - Math.PI;
  const d = a.teeth! * a.part.body.rotation() + b.teeth! * b.part.body.rotation() - S;
  return wrap(d);
}

/** Rim speeds equal and opposite: r_a·ω_a + r_b·ω_b = 0 (plus a nudge that keeps gear teeth in their gaps). */
function couple(a: Wheel, b: Wheel) {
  const A = a.part.body, B = b.part.body;
  const ia = A.isDynamic() ? 1 / Math.max(A.principalInertia(), 1e-4) : 0, ib = B.isDynamic() ? 1 / Math.max(B.principalInertia(), 1e-4) : 0;
  const k = a.r * a.r * ia + b.r * b.r * ib;
  if (k <= 0) return;
  const bias = a.teeth && b.teeth ? (PHASE * phaseError(a, b) * a.r) / a.teeth / STEP : 0;
  const jv = a.r * A.angvel() + b.r * B.angvel() + bias;
  const l = -jv / k;
  if (ia) setSpin(A, A.angvel() + l * a.r * ia);
  if (ib) setSpin(B, B.angvel() + l * b.r * ib);
}

// --- toy car ---------------------------------------------------------------------------------------

/**
 * A driving toy car on top of the gear runs it like a hamster wheel: its wheels push the teeth
 * round, and a hidden guide keeps the car on top instead of letting it drive off the side.
 */
function hamsterWheel(game: Game, e: Entity, p: Part) {
  const cars = new Set<Entity>();
  game.touching(p, ({ entity }) => { if (entity.def.kind === 'toycar') cars.add(entity); });
  const c = p.body.translation();
  for (const car of cars) {
    if (car.parts.some((q) => q === game.held || q.removed) || !(car.state.wind > 0)) continue;
    const body = car.parts[0], t = body.body.translation();
    if (t.y > c.y - 0.2) continue; // beside or under it: just a push
    const dx = t.x - c.x;
    for (const q of car.parts) {
      const v = q.body.linvel();
      q.body.setLinvel({ x: v.x + (-dx * 6 - v.x) * 0.3, y: v.y }, true);
    }
    // Upright on top, not tipping over the edge.
    const a = body.body.rotation();
    body.body.setAngvel(-wrap(a) * 6, true);
    // The car's push on the teeth (its wheel motors do too, but a light car slips on them).
    const want = -car.state.dir * 3.2 / PITCH;
    p.body.setAngvel(p.body.angvel() + (want - p.body.angvel()) * 0.15, true);
    // A wheel is easy work: the spring runs down at half the pace.
    if (game.time - (car.rt.selfMoving ?? -1) < STEP * 1.5) car.state.wind += STEP * 0.5;
  }
}

/**
 * Hidden guide: something sweeping past the teeth (a pinwheel turbine's arm, a rolling marble)
 * catches a tooth and takes the gear along, instead of jamming against a tooth flank. It only
 * speeds the gear up (or turns it round), never brakes it, so what just lies on it gets carried.
 */
function teethCatch(game: Game, e: Entity, p: Part) {
  const c = p.body.translation(), hits: { body: RAPIER.RigidBody; at: Vec; mass: number }[] = [];
  for (let i = 0; i < p.body.numColliders(); i++) {
    const col = p.body.collider(i);
    game.world.contactPairsWith(col, (o) => {
      const info = game.info(o);
      if (!info || info.entity === e || info.entity.def.kind === 'toycar' || info.entity.rt.wheel || info.part === game.held) return;
      game.world.contactPair(col, o, (m) => {
        if (m.numSolverContacts() > 0 && !hits.some((h) => h.body === info.part.body)) {
          const at = m.solverContactPoint(0)!;
          hits.push({ body: info.part.body, at: { x: at.x, y: at.y }, mass: info.part.body.mass() });
        }
      });
    });
  }
  for (const h of hits) {
    const rx = h.at.x - c.x, ry = h.at.y - c.y, r = Math.hypot(rx, ry);
    if (r < 0.2) continue;
    const v = h.body.velocityAtPoint(h.at), want = (v.x * -ry + v.y * rx) / (r * r), w = p.body.angvel();
    if (Math.abs(want) < 0.5 || (Math.sign(want) === Math.sign(w) && Math.abs(want) <= Math.abs(w))) continue;
    p.body.setAngvel(w + (want - w) * Math.min(0.5, 0.3 * h.mass / Math.max(p.body.mass(), 0.1) + 0.15), true);
  }
}
