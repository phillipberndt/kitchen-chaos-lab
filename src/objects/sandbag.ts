// Sandbag: a very heavy burlap sack. It lands with a dull thud and stays put (no bounce, it slumps),
// squashing soft things under it (balloons pop, a puffed popcorn bag bursts): the counterweight
// that makes the seesaw a catapult. Scissors (or anything sharp coming in fast) slit it, and fire
// burns a hole in it: sand (fine grains, game.fluid) trickles out of the hole and heaps up where it
// lands, and the sack gets lighter, down to an empty sack. The sand puts out what it lands on:
// candles, lit matches, burning things (systems.ts). An emptying sack sags (its collider gets lower,
// its bottom stays put).
// Hidden guide: for a moment after it lands, it doesn't slide along, bounce off or tumble over what
// it landed on, so a sack dropped on the raised end of a seesaw stays on the plank.
import RAPIER from '@dimforge/rapier2d-deterministic-compat';
import { Sprite } from 'pixi.js';
import { Entity, Game, OBJ_GROUPS, Part, register, Vec } from '../game';
import { SAND } from '../fluid/pool';
import { SAND_R } from '../fluid/pbf';
import { hum, sfx } from '../sound';
import { partView, sprite } from '../view';

/** Full size; corner radius; how much lower an empty sack is (share of H). */
const W = 0.8, H = 0.5, R = 0.12, SAG = 0.35;
/** Seconds after landing during which it holds on to what it landed on (see grip). */
const GRIP = 0.5;
/** Density when full; an empty sack keeps EMPTY of it. */
// (Rapier leaves the rounded border out of a round cuboid's mass: about 3.2 full.)
const DENSITY = 22, EMPTY = 0.03;
/** Sand left drops by this much per pinch; pinches come out every GRAIN_DT seconds, PER_PINCH grains each, laid out PINCH_COLS wide. */
const PER_GRAIN = 1 / 45, GRAIN_DT = 0.07, PER_PINCH = 20, PINCH_COLS = 5;
/** Falling faster than this (units/s) and stopping is a thud; faster than LAND_SPEED, a landing (see grip). */
const THUD_SPEED = 3.5, LAND_SPEED = 1.5;

register({
  kind: 'sandbag',
  gives: ['weight', 'sand'],
  takes: ['sharp', 'fire', 'lever'],
  material: { flammable: { ignite: 330, burnTime: 6 }, heatRate: 0.2 },
  upright: true,

  create(game, e, x, y) {
    e.state.sand ??= 1;
    e.state.hole ??= null; // point the sand comes out of, once it is cut: local to the full sack
    delete e.state.rested; // saved by older builds, unused
    const view = partView('sandbag', W, H + 0.06, 0, -0.03);
    const slit = sprite('sandbag_slit', 0.3, 0.12);
    slit.visible = false;
    view.addChild(slit);
    e.rt.sack = view.children[0];
    e.rt.slit = slit;
    const c = RAPIER.ColliderDesc.roundCuboid(W / 2 - R, H / 2 - R, R).setDensity(density(e.state.sand))
      .setFriction(1.2).setRestitution(0).setRestitutionCombineRule(RAPIER.CoefficientCombineRule.Min).setCollisionGroups(OBJ_GROUPS);
    const p = game.addPart(e, x, y, 0, [c], view);
    p.body.setAngularDamping(2);
    fit(p.body.collider(0), e.state.sand);
    e.rt.grainT = 0;
    e.rt.slump = 0;
    e.rt.grip = 0;
  },

  update(game, e, dt) {
    const p = e.parts[0], s = e.state;
    const v = p.body.linvel(), vy = v.y, before = e.rt.vy ?? 0;
    e.rt.vy = vy;
    // Thud: it was falling fast and stopped short. Soak up the rest of the bounce, squash what is under.
    if (game.held !== p && before > THUD_SPEED && vy < before * 0.4) {
      const under = new Set<Entity>();
      game.touching(p, ({ entity }) => { if (entity !== e) under.add(entity); });
      p.body.setAngvel(p.body.angvel() * 0.3, true);
      const t = p.body.translation();
      game.fx('dust', t.x - W / 2, t.y + H / 2);
      game.fx('dust', t.x + W / 2, t.y + H / 2);
      e.rt.slump = Math.min(1, before / 8);
      for (const o of under) if (!o.removed && o.def.kind !== 'sandbag') o.def.squash?.(game, o);
    }
    e.rt.slump = Math.max(0, e.rt.slump - dt * 4);
    if (game.held !== p && before > LAND_SPEED && vy < before * 0.4) e.rt.grip = GRIP;
    if (game.held === p) e.rt.grip = 0;
    if (e.rt.grip > 0) { e.rt.grip -= dt; grip(game, p); }
    if (!s.hole) {
      const cut = slitBy(game, e);
      if (cut) { open(game, e, cut); }
      else if (p.burn > 0) open(game, e, p.body.translation(), true);
    }
    if (s.hole && s.sand > 0) {
      leak(game, e, dt);
      hum(`sand:${e.id}`, 'trickle', { ...game.localToWorld(p, holeAt(e)), strength: 0.3 });
    }
  },

  /** Not idle while sand runs out of its hole. */
  idle: (_game, e) => !e.state.hole || !(e.state.sand > 0),

  burnOut(game, e, part) {
    // The sack burns away: what sand is left spills out, filling where the sack was.
    const t = part.body.translation(), d = 2 * SAND_R, h = H * e.state.sand;
    game.remove(e);
    for (let y = t.y + H / 2 - SAND_R; y > t.y + H / 2 - h; y -= d) {
      for (let x = t.x - W / 2 + SAND_R; x < t.x + W / 2; x += d) game.fluid.emit(SAND, x + (game.random() - 0.5) * 0.01, y, 0, 0);
    }
  },

  render(game, e) {
    // A thud squashes it flat for a moment; an emptying sack sags. Both keep its bottom where it is.
    const k = e.rt.slump, sack = e.rt.sack as Sprite, h = (H + 0.06) * (height(e.state.sand) / H) * (1 - 0.15 * k);
    sack.width = W * (1 + 0.12 * k);
    sack.height = h;
    sack.y = H / 2 - h / 2;
    (e.rt.slit as Sprite).visible = !!e.state.hole;
    if (e.state.hole) { const at = holeAt(e); e.rt.slit.position.set(at.x * (1 + 0.12 * k), at.y); }
    void game;
  },
});

/** Mass follows the sand left. */
const density = (sand: number) => DENSITY * (EMPTY + (1 - EMPTY) * sand);
/** Height of the sack with this much sand left. */
const height = (sand: number) => H * (1 - SAG * (1 - sand));

/** Sizes the collider to the sand left, its bottom at H / 2 below the body's origin. */
function fit(c: RAPIER.Collider, sand: number) {
  const h = height(sand);
  c.setHalfExtents({ x: W / 2 - R, y: h / 2 - R });
  c.setTranslationWrtParent({ x: 0, y: (H - h) / 2 });
}

/** The hole (state.hole, on the full sack) on the sack as it is now, sagged. */
function holeAt(e: Entity): Vec {
  const k = height(e.state.sand) / H;
  return { x: e.state.hole.x, y: H / 2 - (H / 2 - e.state.hole.y) * k };
}

/**
 * Takes out its sliding along the surface under it (relative to that surface, which may be a
 * swinging seesaw plank), keeping the push into it, and its bounce off it, so it lands and stays
 * where it came down.
 */
function grip(game: Game, p: Part) {
  // Asleep, it lies where it came down; awake, gripping doesn't keep it awake.
  if (p.body.isSleeping()) return;
  const bag = p.body.collider(0), below: { o: RAPIER.Collider; n: Vec; at: Vec }[] = [];
  game.world.contactPairsWith(bag, (o) => {
    if (o.isSensor()) return;
    game.world.contactPair(bag, o, (m, flipped) => {
      if (m.numContacts() === 0 || m.numSolverContacts() === 0) return;
      const n = m.normal(), s = flipped ? -1 : 1, at = m.solverContactPoint(0)!;
      // n points from the first collider to the second: from the bag towards what it touches.
      if (n.y * s > 0.5) below.push({ o, n: { x: n.x * s, y: n.y * s }, at: { x: at.x, y: at.y } });
    });
  });
  const b = below[0];
  if (!b) {
    // Thrown up off what it landed on (a plank springing back): no bounce, it drops back.
    const v = p.body.linvel();
    if (v.y < 0) { p.body.setLinvel({ x: v.x * 0.5, y: 0 }, false); game.resetMotion(p); }
    return;
  }
  const body = b.o.parent(), vs = body ? body.velocityAtPoint(b.at) : { x: 0, y: 0 }, v = p.body.linvel();
  // It also slumps flat onto the surface (onto a long side) instead of tumbling off a corner.
  const ws = body ? body.angvel() : 0, surface = Math.atan2(-b.n.x, b.n.y), a = p.body.rotation();
  const off = a - surface - Math.round((a - surface) / Math.PI) * Math.PI;
  p.body.setAngvel(ws - Math.max(-6, Math.min(6, off * 12)), false);
  const tx = -b.n.y, ty = b.n.x, along = (v.x - vs.x) * tx + (v.y - vs.y) * ty;
  if (Math.abs(along) < 0.05) return;
  p.body.setLinvel({ x: v.x - tx * along, y: v.y - ty * along }, false);
  if (Math.abs(along) > 0.5) game.resetMotion(p);
}

/**
 * Where a sharp thing slits it: scissors snipping close by (their blades open and close around
 * the cloth, so near is enough), or anything sharp hitting it fast.
 */
function slitBy(game: Game, e: Entity) {
  const p = e.parts[0], bag = p.body.collider(0), v = p.body.linvel();
  for (const o of game.entities.values()) {
    if (o === e || !o.def.material.sharp) continue;
    for (const q of o.parts) {
      if (q.removed) continue;
      const w = q.body.linvel(), fast = Math.hypot(w.x - v.x, w.y - v.y) > 3, snip = (o.state.snip ?? 0) > 0;
      if (!fast && !snip) continue;
      for (let i = 0; i < q.body.numColliders(); i++) {
        const c = q.body.collider(i);
        if (c.isSensor()) continue;
        const hit = bag.contactCollider(c, snip ? 0.2 : 0.02);
        if (hit) return { x: hit.point1.x, y: hit.point1.y };
      }
    }
  }
  return null;
}

function open(game: Game, e: Entity, at: { x: number; y: number }, burnt = false) {
  const p = e.parts[0];
  const l = game.worldToLocal(p, at);
  // (In the full sack's frame, which state.hole uses.)
  l.y = H / 2 - (H / 2 - l.y) * H / height(e.state.sand);
  // The hole sits on the sack's outline nearest to where it was cut.
  const hx = Math.max(-W / 2 + 0.12, Math.min(W / 2 - 0.12, l.x)), hy = Math.max(-H / 2 + 0.08, Math.min(H / 2 - 0.08, l.y));
  e.state.hole = { x: hx, y: hy };
  game.fx('dust', at.x, at.y);
  sfx('rip', burnt ? { ...at, strength: 0.5, pitch: 0.8 } : at);
}

function leak(game: Game, e: Entity, dt: number) {
  const p = e.parts[0], s = e.state;
  e.rt.grainT -= dt;
  if (e.rt.grainT > 0) return;
  e.rt.grainT = GRAIN_DT;
  // Sand runs out downhill: from the hole, or from the sack's lowest edge near it.
  const hole = game.localToWorld(p, holeAt(e)), c = p.body.translation();
  const out = { x: hole.x, y: Math.max(hole.y, c.y + H * 0.3) };
  s.sand = Math.max(0, s.sand - PER_GRAIN);
  p.body.collider(0).setDensity(density(s.sand));
  fit(p.body.collider(0), s.sand);
  // A little block of grains just touching, so they don't burst apart.
  const pv = p.body.linvel(), vx = pv.x + (hole.x - c.x) * 0.8, vy = pv.y + 0.5, d = 2 * SAND_R, rows = PER_PINCH / PINCH_COLS;
  const x0 = out.x + (game.random() - 0.5) * 0.06, y0 = out.y + 0.08;
  for (let k = 0; k < PER_PINCH; k++) {
    const cx = (k % PINCH_COLS) - (PINCH_COLS - 1) / 2, cy = Math.floor(k / PINCH_COLS) - (rows - 1) / 2;
    game.fluid.emit(SAND, x0 + cx * d + (game.random() - 0.5) * 0.01, y0 + cy * d, vx, vy);
  }
}
