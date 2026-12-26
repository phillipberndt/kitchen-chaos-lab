// Bowling ball and pins.
//
// Bowling ball: very heavy, rolls on and on. A drop lands with a heavy thud (smoke puffs, things
// nearby hop), squashing soft things under it (balloons pop, a puffed popcorn bag bursts); rolling
// into fragile or soft things at speed smashes them (a teacup shatters, a balloon pops). Wind barely
// moves it. It never breaks itself and dents nothing.
//
// Bowling pins: a set of 3 to 6 pins in a row, as one piece: drag it about whole.
// The moment something runs into it (or it tips, burns or catches wind) the set comes apart into
// loose pins: each one topples into its neighbour. All pins of a set down is a strike: stars and a
// ta-da. Tap a pin of a knocked-over set to stand the set up again, whole, where you tapped. Pins are wood:
// they burn, and a fan's wind topples them.
import RAPIER from '@dimforge/rapier2d-deterministic-compat';
import { Container, Sprite } from 'pixi.js';
import { liftAboveFloor } from '../assists';
import { Entity, Game, GRAVITY, OBJ_GROUPS, Part, register, STEP, Vec, wrap } from '../game';
import { hum, sfx } from '../sound';
import { partView, sprite, tex } from '../view';

// --- bowling ball ----------------------------------------------------------------------------------

const R = 0.3;
/** About 3.4: the heaviest thing around, as heavy as a full sandbag. */
const BALL_DENSITY = 12, GRAVITY_SCALE = 1.5;
/** Falling faster than this and stopping short is a thud; faster than JOLT_V also makes nearby things hop. */
const THUD_V = 4, JOLT_V = 7, JOLT_R = 1.6;
/** Running into something soft or fragile faster than this (relative speed) smashes it. */
const SMASH_V = 2;
/** Running into a pin faster than this sends it flying. */
const SCATTER_V = 1.5;
/** Let go slower than THROW_V, it settles at the finger for SETTLE_T seconds before it drops. */
const THROW_V = 5, SETTLE_T = 0.2, SETTLE_MAX = 0.4;
const FLING = new Set(['bowlingpin', 'domino']);
/** Rolling up a ramp steeper than UPHILL (sine of its slope, averaged over ROLL_T seconds), it may fly off its end. */
const UPHILL = 0.25, ROLL_T = 0.15;
/** A flung thing flies once: for REFLING seconds the ball doesn't fling it again (it would dribble it along). */
const REFLING = 2;
/**
 * Solver groups (contacts are still detected, just not resolved): a flung thing and a ball don't
 * push each other for FLY_T seconds, and after that while it still flies through a ball (faster
 * than FLY_V), but never longer than FLY_MAX: a pin come to rest on a ball would sink into it. Collision groups stay as
 * they are (see game.ts).
 */
const BALL_BIT = 1 << 5, FLY_BIT = 1 << 6, ALL_SOLVER = 0xffffffff, FLY_T = 0.4, FLY_MAX = 1, FLY_V = 1;
const BALL_SOLVER = (BALL_BIT << 16) | (0xffff & ~FLY_BIT), FLY_SOLVER = (FLY_BIT << 16) | (0xffff & ~BALL_BIT);

register({
  kind: 'bowlingball',
  gives: ['roll', 'push', 'weight'],
  takes: ['push', 'slope', 'launch', 'lever'],
  material: { heatRate: 0.2, sound: 'thud' },

  create(game, e, x, y) {
    const c = RAPIER.ColliderDesc.ball(R).setDensity(BALL_DENSITY).setFriction(0.3).setRestitution(0.05)
      // Low friction against light things it runs into, so a domino or pin it pushes doesn't wedge
      // under it like a brake shoe; still enough to roll down a 45° ramp.
      .setFrictionCombineRule(RAPIER.CoefficientCombineRule.Min)
      .setRestitutionCombineRule(RAPIER.CoefficientCombineRule.Min).setCollisionGroups(OBJ_GROUPS);
    c.setSolverGroups(BALL_SOLVER);
    const p = game.addPart(e, x, y, 0, [c], partView('bowlingball', 2 * R, 2 * R));
    p.body.setAngularDamping(0.15);
    // Cartoon heavy: it falls faster than other things, and doesn't sail off the end of a bumpy ramp.
    p.body.setGravityScale(GRAVITY_SCALE, true);
  },

  update(game, e) {
    const p = e.parts[0], held = game.held === p, v = p.body.linvel(), t = p.body.translation();
    // A heavy ball lags behind the finger and swings: let go with the finger (nearly) still, it goes to
    // where the finger let go and drops from there, instead of flying off with its swing. A flick
    // still throws it.
    if (held) e.rt.finger = finger(game, p);
    if (e.rt.wasHeld && !held && e.rt.finger) {
      const g = e.rt.letGo?.v, flick = g ? Math.hypot(g.x, g.y) : 0;
      // Let go on top of something (the finger on the ramp), the spot just above it.
      const f = e.rt.finger as Vec;
      let at: Vec | undefined;
      for (let k = 0; k <= 24 && !at; k++) if (free(game, p, { x: f.x, y: f.y - k * 0.05 })) at = { x: f.x, y: f.y - k * 0.05 };
      // On its way there it passes through objects (it may hang under the ramp, behind the finger).
      if (flick < THROW_V && at) { e.rt.settle = { until: game.time + SETTLE_T, at }; game.ghost(e); }
    }
    const st = e.rt.settle as { until: number; at: Vec } | undefined;
    if (st && !held && game.time < st.until + SETTLE_MAX && (game.time < st.until || Math.hypot(st.at.x - t.x, st.at.y - t.y) > 0.05)) {
      const k = 10;
      // (minus what gravity adds during the step, so it really gets there)
      p.body.setLinvel({ x: (st.at.x - t.x) * k, y: (st.at.y - t.y) * k - GRAVITY * GRAVITY_SCALE * STEP }, true);
      p.body.setAngvel(0, true);
      game.resetMotion(p);
      v.x = 0; v.y = 0;
    } else if (st) { e.rt.settle = undefined; e.rt.wantGhost = false; }
    e.rt.wasHeld = held;
    const before = e.rt.vy ?? 0;
    e.rt.vy = v.y;
    const touched = new Map<Entity, Part>();
    game.touching(p, ({ entity, part }) => { if (entity !== e) touched.set(entity, part); });
    if (!held && before > THUD_V && v.y < before * 0.4) {
      sfx('slam', { x: t.x, y: t.y, strength: Math.min(1, before / 10), pitch: 0.7 });
      game.fx('dust', t.x - R, t.y + R * 0.8);
      game.fx('dust', t.x + R, t.y + R * 0.8);
      for (const o of touched.keys()) if (!o.removed && o.def.kind !== 'bowlingball') o.def.squash?.(game, o);
      if (before > JOLT_V) jolt(game, e, before);
    }
    // Rolling down a drawn ramp, it stays on it: a bump in a hand-drawn ramp would otherwise throw
    // it into the air (and over the pins). Only right after rolling on a stroke, so a seesaw or a
    // trampoline still throws it, and only where the ramp didn't point up (the way it rolled over
    // the last ROLL_T seconds), so the upturned end of a J-shaped ramp still launches it.
    const onStroke = [...touched.keys()].some((o) => o.def.kind === 'stroke'), speed = Math.hypot(v.x, v.y);
    if (onStroke && speed > 0.05 && Math.abs(Math.abs(p.body.angvel()) * R - speed) < 0.3 * speed + 0.2) {
      if (game.time - (e.rt.rolledAt ?? -99) > 0.25) e.rt.rollUp = 0;
      e.rt.rollUp += (-v.y / speed - e.rt.rollUp) * Math.min(1, STEP / ROLL_T);
      e.rt.rolledAt = game.time;
    }
    if (!held && !touched.size && v.y < 0 && game.time - (e.rt.rolledAt ?? -99) < 0.25 && e.rt.rollUp < UPHILL) { p.body.setLinvel({ x: v.x, y: 0 }, true); v.y = 0; }
    // What it runs into, at the speed they came together (velocities of the step before the touch:
    // after it, a light thing already moves along with the ball).
    const prev: Map<Part, Vec> = e.rt.near ?? new Map(), near = new Map<Part, Vec>();
    for (const { part } of game.inBox(t, { x: R + 0.6, y: R + 0.6 })) if (part !== p) { const w = part.body.linvel(); near.set(part, { x: w.x, y: w.y }); }
    e.rt.near = near;
    for (const [o, q] of touched) {
      if (held || o.removed || q.removed || q === game.held || o.def.kind === 'bowlingball') continue;
      const w = prev.get(q) ?? q.body.linvel(), rel = Math.hypot(v.x - w.x, v.y - w.y);
      // Soft or fragile things: smashed.
      if (o.def.squash && rel > SMASH_V) { o.def.squash(game, o); continue; }
      // Pins and dominoes fly (cartoon: a heavy ball plows through a row instead of shoving it
      // along or wedging under it), with a clatter.
      if (!FLING.has(o.def.kind) || Math.max(rel, Math.hypot(v.x, v.y)) < SCATTER_V || game.time - (o.rt.flung ?? -99) < REFLING) continue;
      fling(game, o, Math.sign(q.body.translation().x - t.x) || Math.sign(v.x) || 1, Math.hypot(v.x, v.y));
      if (game.time - (e.rt.clack ?? -1) > 0.15) { sfx('clack', { x: t.x, y: t.y, strength: Math.min(1, rel / 4), pitch: 0.8 }); e.rt.clack = game.time; }
    }
    cascade(game);
    const roll = Math.abs(p.body.angvel()) * R;
    if (!held && roll > 0.6 && Math.abs(v.y) < 1.5) hum(`ball:${e.id}`, 'roll', { x: t.x, y: t.y, strength: Math.min(0.8, roll / 5) });
  },
});

/**
 * A pin hit hard flies up and away spinning, and knocks the pins it flies into the same way: the
 * ball plows through the set in a cartoon burst instead of pushing the pins along as a train.
 */
function fling(game: Game, pin: Entity, dir: number, speed: number) {
  const q = pin.parts[0], s = Math.min(8, speed), lift = 1;
  pin.rt.flung = pin.rt.flungAt = game.time;
  pin.rt.flingV = s;
  pin.rt.flingDir = dir;
  q.body.setLinvel({ x: dir * s * (1.1 + 0.4 * game.random()), y: -lift * (1.5 + s * (0.5 + 0.3 * game.random())) }, true);
  q.body.setAngvel(dir * (8 + 6 * game.random()), true);
  // Balls pass through it for a moment, so the ball rolls on under the flying pins instead of
  // shoving them along in a pack (it still touches it, for the cascade).
  q.body.collider(0).setSolverGroups(FLY_SOLVER);
  pin.rt.flySolver = true;
}

/** When cascade() last ran: it goes over every entity, so once per step however many balls there are. */
const cascaded = new WeakMap<Game, number>();

/** Pins and dominoes flying from a ball's hit knock the standing ones they run into flying too. */
function cascade(game: Game) {
  if (cascaded.get(game) === game.time) return;
  cascaded.set(game, game.time);
  const hits: [Entity, number, number][] = [];
  for (const e of game.entities.values()) {
    const q = e.parts[0];
    // Balls pass through it until it is clear of them.
    if (e.rt.flySolver && game.time - e.rt.flungAt > FLY_T && !q.removed) {
      let onBall = false;
      // (Only while it still moves through the ball: one at rest on it would sink in.)
      const w = q.body.linvel();
      if (game.time - e.rt.flungAt < FLY_MAX) {
        game.touching(q, ({ entity, part }) => {
          const u = part.body.linvel();
          if (entity.def.kind === 'bowlingball' && Math.hypot(w.x - u.x, w.y - u.y) > FLY_V) onBall = true;
        });
      }
      if (!onBall) { q.body.collider(0).setSolverGroups(ALL_SOLVER); e.rt.flySolver = false; }
    }
    // Sent flying, it doesn't land back on its feet: knocked down is knocked down. It is tipped the
    // way it leans (or flew), again every half second while it still stands.
    if (game.time - (e.rt.flungAt ?? -99) < 4 && game.time - (e.rt.tipAt ?? -99) > 0.5 && game.time - e.rt.flungAt > 0.3 && !q.removed && q !== game.held) {
      const w = q.body.linvel(), a = wrap(q.body.rotation());
      if (Math.abs(Math.sin(a)) < 0.5 && Math.hypot(w.x, w.y) < 0.5) {
        const dir = Math.abs(Math.sin(a)) > 0.03 ? Math.sign(Math.sin(a)) * Math.sign(Math.cos(a)) : e.rt.flingDir;
        const c = q.body.translation();
        q.body.applyImpulseAtPoint({ x: dir * q.body.mass() * 1.5, y: 0 }, { x: c.x, y: c.y - 0.3 }, true);
        e.rt.tipAt = game.time;
      }
    }
    if (!FLING.has(e.def.kind) || game.time - (e.rt.flung ?? -1) >= 0.5 || !(e.rt.flingV > 1)) continue;
    const p = e.parts[0], x = p.body.translation().x, v = p.body.linvel();
    game.touching(p, ({ entity, part }) => {
      if (!FLING.has(entity.def.kind) || part === game.held || game.time - (entity.rt.flung ?? -1) < 0.5) return;
      hits.push([entity, Math.sign(part.body.translation().x - x) || Math.sign(v.x) || 1, e.rt.flingV * 0.85]);
    });
  }
  for (const [o, dir, s] of hits) if (!o.removed && game.time - (o.rt.flung ?? -1) >= 0.5) fling(game, o, dir, s);
}

/** Nothing solid but the ball itself where the ball would be at `at`. */
function free(game: Game, p: Part, at: Vec) {
  let hit = false;
  game.world.intersectionsWithShape(at, 0, new RAPIER.Ball(R + 0.05), (c) => { if (c.parent() !== p.body) hit = true; return !hit; },
    RAPIER.QueryFilterFlags.EXCLUDE_SENSORS);
  return !hit;
}

/** Where the finger dragging part `p` is: the kinematic body its drag spring hangs from. */
function finger(game: Game, p: Part): Vec | undefined {
  let at: Vec | undefined;
  game.world.impulseJoints.forEachJointHandleAttachedToRigidBody(p.body.handle, (h) => {
    const j = game.world.impulseJoints.get(h);
    for (const b of j ? [j.body1(), j.body2()] : []) if (b.handle !== p.body.handle && b.isKinematic()) { const t = b.translation(); at = { x: t.x, y: t.y }; }
  });
  return at;
}

/** A hard landing makes light things nearby hop (a cartoon floor shake). */
function jolt(game: Game, e: Entity, v: number) {
  const c = e.parts[0].body.translation(), k = Math.min(1, 0.4 + (v - JOLT_V) / 6);
  for (const o of game.entities.values()) {
    if (o === e) continue;
    for (const q of o.parts) {
      if (q.removed || q === game.held || q.body.mass() > 1 || q.tag === 'rope') continue;
      const t = q.body.translation(), d = Math.hypot(t.x - c.x, t.y - c.y);
      if (d > JOLT_R || t.y < c.y - 1.2) continue;
      const w = q.body.linvel();
      q.body.setLinvel({ x: w.x + Math.sign(t.x - c.x) * 0.5 * k, y: w.y - (1.5 + 2.5 * (1 - d / JOLT_R)) * k }, true);
    }
  }
}

// --- bowling pins ----------------------------------------------------------------------------------

const PIN_W = 0.22, PIN_H = 0.7;
/** Distance between neighbouring pins' centers: a toppling pin's head lands on the next one. */
const GAP = 0.3;
/** Pin outline (centered on the sprite): narrow base, round belly, head. */
const PIN_HULL = [-0.045, 0.335, 0.045, 0.335, 0.092, 0.12, 0.07, -0.05, 0.066, -0.26, 0, -0.335, -0.066, -0.26, -0.07, -0.05, -0.092, 0.12];
const PIN_DENSITY = 1.5;
/** The set tipping further than this, or wind this strong at its middle, breaks it up. */
const TIP = 0.3, WIND = 2;
/** Something running into the set faster than this breaks it up. */
const HIT_V = 0.8;
/** A pin tilted more than DOWN is down; less than UP, standing. */
const DOWN = 0.35, UP = 0.15;
/** How long the strike stars last. */
const PARTY_T = 1.6;

const offset = (i: number, n: number) => (i - (n - 1) / 2) * GAP;

register({
  kind: 'bowlingpins',
  gives: ['push'],
  takes: ['roll', 'push', 'wind'],
  upright: true,
  material: { floats: true, flammable: { ignite: 350, burnTime: 6 }, sound: 'wood' },

  create(game, e, x, y) {
    e.state.n ??= 3 + Math.floor(game.random() * 4);
    e.state.set ??= e.id;
    const n = e.state.n, pts: number[] = [];
    for (let i = 0; i < n; i++) for (let k = 0; k < PIN_HULL.length; k += 2) pts.push(PIN_HULL[k] + offset(i, n), PIN_HULL[k + 1]);
    // One outline around all pins.
    const c = RAPIER.ColliderDesc.convexHull(new Float32Array(pts))!.setDensity(PIN_DENSITY * 0.7).setFriction(0.6)
      .setRestitution(0.1).setCollisionGroups(OBJ_GROUPS);
    const view = new Container();
    for (let i = 0; i < n; i++) view.addChild(sprite('bowlingpin', PIN_W, PIN_H, offset(i, n), 0));
    game.addPart(e, x, y, 0, [c], view);
  },

  update(game, e) {
    const p = e.parts[0], v = p.body.linvel();
    if (game.held === p) return;
    // Something moving runs into it (landing on a book is no hit: the book stands still). Speeds of
    // the step before the touch: after it, what hit it has stopped against it.
    const prev: Map<Part, number> = e.rt.near ?? new Map(), near = new Map<Part, number>();
    const c = p.body.translation(), half = ((e.state.n - 1) / 2) * GAP + 0.5;
    for (const { part } of game.inBox(c, { x: half, y: 0.9 })) if (part !== p) { const w = part.body.linvel(); near.set(part, Math.hypot(w.x, w.y)); }
    e.rt.near = near;
    let hit = false;
    game.touching(p, ({ part }) => {
      const w = part.body.linvel();
      if (part !== game.held && Math.max(prev.get(part) ?? 0, Math.hypot(w.x, w.y)) > HIT_V) hit = true;
    });
    // Something fast about to hit it: come apart first, so it hits a pin, not the whole set (a ball
    // would glance off the set's outline and fly over it).
    for (const [part, speed] of near) if (speed > 2 && part !== game.held && closeTo(p, part, speed * STEP * 1.5)) hit = true;
    // Tipped over.
    const tipped = Math.abs(wrap(p.body.rotation())) > TIP && Math.hypot(v.x, v.y) < 0.5;
    if (hit || tipped || p.burn > 0 || game.windAt(p.body.translation()) > WIND) split(game, e);
  },
});

function closeTo(p: Part, q: Part, d: number) {
  const c = p.body.collider(0);
  for (let j = 0; j < q.body.numColliders(); j++) { const o = q.body.collider(j); if (!o.isSensor() && c.contactCollider(o, d)) return true; }
  return false;
}

/** The set comes apart into loose pins, each where it was in the set, moving as the set did. */
function split(game: Game, e: Entity) {
  const p = e.parts[0], a = p.body.rotation(), v = p.body.linvel(), w = p.body.angvel(), T = p.T, burn = p.burn;
  // Nearly upright: stand them straight.
  const ang = Math.abs(wrap(a)) < 0.35 ? 0 : a;
  const n = e.state.n, set = e.state.set, c = p.body.translation();
  const spots = Array.from({ length: n }, (_, i) => game.localToWorld(p, { x: offset(i, n), y: 0 }));
  game.remove(e);
  spots.forEach((s, i) => {
    const pin = game.add('bowlingpin', s.x, s.y, { set, n, up: ang === 0 });
    const q = pin.parts[0];
    q.body.setRotation(ang, true);
    q.body.setLinvel({ x: v.x - w * (s.y - c.y), y: v.y + w * (s.x - c.x) }, true);
    q.body.setAngvel(w, true);
    q.T = T;
    if (burn > 0 && i === 0) q.T = 400;
  });
}

register({
  kind: 'bowlingpin',
  gives: ['push'],
  takes: ['roll', 'push', 'wind'],
  dispensable: false,
  upright: true,
  material: { floats: true, flammable: { ignite: 350, burnTime: 6 }, sound: 'wood' },

  create(game, e, x, y) {
    e.state.set ??= e.id;
    e.state.n ??= 1;
    const c = RAPIER.ColliderDesc.convexHull(new Float32Array(PIN_HULL))!.setDensity(PIN_DENSITY).setFriction(0.6)
      .setRestitution(0.1).setCollisionGroups(OBJ_GROUPS);
    game.addPart(e, x, y, 0, [c], partView('bowlingpin', PIN_W, PIN_H));
  },

  update(game, e) {
    // Knocked: it fell over or went flying at some point since the set last stood (a pin landing on
    // its feet after flying still counts).
    if (game.time - (e.rt.flung ?? -1) < STEP * 2 || Math.abs(wrap(e.parts[0].body.rotation())) > DOWN) e.state.knocked = true;
    const pins = setOf(game, e);
    if (pins[0] !== e) return; // the first pin of a set keeps the score
    const s = e.state;
    if (s.up && pins.length >= s.n && pins.every((q) => q.state.knocked)) {
      for (const q of pins) q.state.up = false;
      strike(game, e, pins);
    }
    if (!s.up && pins.length >= s.n && pins.every((q) => standing(game, q))) for (const q of pins) { q.state.up = true; q.state.knocked = false; }
  },

  /** Not idle while a strike's stars fly. */
  idle: (game, e) => game.time - (e.rt.party?.at ?? -Infinity) >= PARTY_T,

  render(game, e) {
    const party = e.rt.party as { at: number; stars: Sprite[]; x: number; y: number } | undefined;
    if (!party) return;
    const k = (game.time - party.at) / PARTY_T;
    if (k >= 1 || k < 0) { for (const s of party.stars) s.destroy(); e.rt.party = undefined; return; }
    party.stars.forEach((s, i) => {
      const a = -Math.PI / 2 + (i - (party.stars.length - 1) / 2) * 0.45, r = 0.3 + 1.3 * Math.sqrt(k);
      s.position.set(party.x + Math.cos(a) * r, party.y + Math.sin(a) * r + 0.6 * k * k);
      s.rotation = k * 4 * (i % 2 ? 1 : -1);
      s.alpha = Math.min(1, 3 * (1 - k));
      s.width = s.height = 0.3 * (0.6 + 0.6 * Math.min(1, k * 4));
    });
  },

  // Stands a knocked-over set up again.
  buildPoke(game, e, part, p) { this.poke!(game, e, part, p); },

  poke(game, e, part) {
    const pins = setOf(game, e);
    if (pins.every((q) => standing(game, q))) return false; // standing: the default nudge knocks it
    // Stand the whole set up again, centered on this pin, its feet where this pin's lowest point is.
    let bottom = -Infinity;
    for (let k = 0; k < PIN_HULL.length; k += 2) bottom = Math.max(bottom, game.localToWorld(part, { x: PIN_HULL[k], y: PIN_HULL[k + 1] }).y);
    const x = part.body.translation().x, { set } = e.state;
    for (const q of pins) game.remove(q);
    const rack = game.add('bowlingpins', x, bottom - 0.335, { n: pins.length, set });
    liftAboveFloor(game, rack);
    game.ghost(rack);
    rack.rt.wantGhost = false;
    sfx('clack', { x, y: bottom, strength: 0.6 });
    return true;
  },
});

/** The live pins of e's set, oldest first. */
function setOf(game: Game, e: Entity): Entity[] {
  const out: Entity[] = [];
  for (const o of game.entities.values()) if (o.def.kind === 'bowlingpin' && !o.removed && o.state.set === e.state.set) out.push(o);
  return out.sort((a, b) => a.id - b.id);
}

function standing(game: Game, e: Entity) {
  const p = e.parts[0], v = p.body.linvel();
  return game.held !== p && Math.abs(wrap(p.body.rotation())) < UP && Math.hypot(v.x, v.y) < 0.2;
}

function strike(game: Game, e: Entity, pins: Entity[]) {
  let x = 0, y = Infinity;
  for (const q of pins) { const t = q.parts[0].body.translation(); x += t.x / pins.length; y = Math.min(y, t.y); }
  y -= 0.5;
  sfx('tada', { x, y });
  game.fx('sparks', x - 0.4, y);
  game.fx('sparks', x + 0.4, y);
  game.fx('bang', x, y);
  e.view.zIndex = 40;
  const old = e.rt.party as { stars: Sprite[] } | undefined;
  if (old) for (const s of old.stars) s.destroy();
  const stars = Array.from({ length: 5 }, () => {
    const s = new Sprite(tex('bowling_star'));
    s.anchor.set(0.5);
    e.view.addChild(s); // in world coordinates, like the part views; goes with the pin
    return s;
  });
  e.rt.party = { at: game.time, stars, x, y };
  e.state.strikes = (e.state.strikes ?? 0) + 1;
}
