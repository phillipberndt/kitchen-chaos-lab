// Jelly: a wobbly red jelly from a fluted mould, a soft body of four blocks (two by two) held
// together by springs at the corners they share, drawn as one sprite stretched over them. It is very
// bouncy: what lands on it or runs into it bounces off (a marble dropped on it bounces onto a desk
// bell or doorbell beside it), and it jiggles when hit, landed on, squashed or tapped (a tap while
// building, picking it up and setting it down jiggle it too, as looks only). Heat (a candle under
// it, a toaster, a space heater beside it) softens it: it sags and wobbles more, then melts into a
// slippery puddle that things slide over. Soft: an egg, a teacup or a light bulb landing on it stays
// whole. Hidden guide: something let go above it comes down on its top.
import RAPIER from '@dimforge/rapier2d-deterministic-compat';
import { Container, MeshSimple } from 'pixi.js';
import { clearBelow } from '../assists';
import { cushion } from './ovenmitt';
import { Entity, Game, OBJ_GROUPS, Part, Vec, register, rot } from '../game';
import { sfx } from '../sound';
import { sprite, tex } from '../view';
import { toBell } from './duck';

/** Half size of one block; the jelly is 4·HX wide and 4·HY tall. */
const HX = 0.25, HY = 0.19;
/** Corner springs, per unit of block mass: pull per unit of stretch, damping. */
const K = 700, C = 1.5;
/** Above SOFT_T °C it softens; it is a puddle after MELT degree-seconds above it. Springs go down to SAG of their pull. */
const SOFT_T = 40, MELT = 400, SAG = 0.3;
/**
 * Something light (under LIGHT mass) that lands on its top faster than LAND is thrown back up at
 * FIRST times that, and AGAIN times that when it lands again within CHAIN s (so it settles); at most MAX.
 */
const LIGHT = 1.5, LAND = 1.5, FIRST = 1.1, AGAIN = 0.6, CHAIN = 2.5, MAX = 11;
/** Hit at least this hard (units/s), it wobbles with a sound. */
const WOBBLE = 1.2;
/** Mesh vertices per side. */
const N = 7;

/** Blocks in order top-left, top-right, bottom-left, bottom-right: column, row. */
const CELLS: [number, number][] = [[0, 0], [1, 0], [0, 1], [1, 1]];

register({
  kind: 'jelly',
  gives: ['bounce'],
  takes: ['push', 'weight', 'heat'],
  material: { heatRate: 0.5, sound: 'soft' },

  create(game, e, x, y) {
    const s = e.state;
    s.melt ??= 0;
    if (s.puddle) { puddle(game, e, game.addPart(e, x, y, 0, [], new Container())); return; }
    for (const [c, r] of CELLS) {
      const ox = (2 * c - 1) * HX, oy = (2 * r - 1) * HY;
      // The top blocks are cut off at their outer top corner, like the mould's dome.
      const k = r === 0 ? 0.12 : 0, sx = 2 * c - 1;
      const pts = [-HX, -HY + k * (sx < 0 ? 1 : 0), -HX + k * (sx < 0 ? 1 : 0), -HY, HX - k * (sx > 0 ? 1 : 0), -HY, HX, -HY + k * (sx > 0 ? 1 : 0), HX, HY, -HX, HY];
      const col = RAPIER.ColliderDesc.roundConvexHull(new Float32Array(pts.map((v) => v * 0.9)), 0.02)!.setDensity(1.2).setFriction(0.7)
        .setRestitution(0.9).setRestitutionCombineRule(RAPIER.CoefficientCombineRule.Max).setCollisionGroups(OBJ_GROUPS);
      const p = game.addPart(e, x + ox, y + oy, 0, [col], new Container(), 'block');
      p.body.setAngularDamping(1);
    }
    const uvs = new Float32Array(N * N * 2), idx: number[] = [];
    for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) {
      uvs[(i * N + j) * 2] = j / (N - 1); uvs[(i * N + j) * 2 + 1] = i / (N - 1);
      if (i < N - 1 && j < N - 1) { const a = i * N + j; idx.push(a, a + 1, a + N, a + 1, a + N + 1, a + N); }
    }
    const mesh = new MeshSimple({ texture: tex('jelly'), vertices: new Float32Array(N * N * 2), uvs, indices: new Uint32Array(idx) });
    // On the first block's view, in its frame: a wiggle and a tint reach it as they reach part views.
    e.parts[0].view.addChild(mesh);
    e.rt.mesh = mesh;
    springs(game, e);
  },

  update(game, e, dt) {
    const s = e.state;
    if (s.puddle) return;
    const T = Math.max(...e.parts.map((p) => p.T));
    if (T > SOFT_T) {
      s.melt = Math.min(1, s.melt + dt * (T - SOFT_T) / MELT);
      if (s.melt >= 1) { melt(game, e); return; }
      // Softer springs as it melts, in a few steps (each one makes new joints).
      if (Math.floor(s.melt * 4) !== e.rt.stage) springs(game, e);
    }
    // Soft: what would break landing on it (an egg, a teacup, a light bulb) sinks in gently and stays whole.
    cushion(game, e, e.parts, { x: 3 * HX + 0.3, y: 3 * HY + 0.5 }, (o) => o.def.gives.some((g) => g === 'shatter' || g === 'splat'));
    // Something light that landed on its top, once it is on its way off again: thrown back up, onto a bell if there is one beside it.
    const bo = e.rt.bouncer as { by: Entity; v: number; t: number } | undefined;
    if (!bo) return;
    const q = bo.by.parts[0];
    if (bo.by.removed || q.removed || game.time - bo.t > 0.3 || game.held === q) { e.rt.bouncer = undefined; return; }
    const v = q.body.linvel();
    if (v.y > -0.3) return;
    e.rt.bouncer = undefined;
    const chain: Map<number, number> = e.rt.chain ??= new Map(), c = chain.get(bo.by.id);
    const up = Math.min(MAX, bo.v * (c !== undefined && game.time - c < CHAIN ? AGAIN : FIRST));
    chain.set(bo.by.id, game.time);
    if (-v.y < up) { q.body.setLinvel({ x: v.x, y: -up }, true); game.resetMotion(q); }
    toBell(game, bo.by);
  },

  /** Not idle while it is warm enough to melt. */
  idle: (game, e) => e.state.puddle || e.parts.every((p) => p.T <= SOFT_T),

  hit(game, e, part, at, speed, by) {
    if (e.state.puddle || speed < WOBBLE) return;
    wobble(game, e, Math.min(1, speed / 8));
    const q = by.parts[0];
    // On its top: a top block, hit from above.
    const top = part === e.parts[0] || part === e.parts[1];
    if (top && by.parts.length === 1 && !q.removed && q.body.mass() < LIGHT && game.held !== q && speed > LAND && game.worldToLocal(part, at).y < 0) {
      // `speed` is what it lost in this step; what it still has going down is part of the landing too.
      const v = speed + Math.max(0, q.body.linvel().y);
      e.rt.bouncer = { by, v: Math.max(v, e.rt.bouncer?.by === by ? e.rt.bouncer.v : 0), t: game.time };
    }
  },

  // Hidden guide: something let go above it (up to 4 above, a bit to the side) drops straight onto its top.
  catchRelease(game, e, other) {
    const [a, b] = e.parts, main = other.parts.find((q) => !q.removed);
    if (e.state.puddle || !main || other.def.appliance || other.def.kind === 'stroke' || game.pins.some((q) => q.entity === other) || Math.cos(a.body.rotation()) < 0.8) return false;
    const ta = a.body.translation(), tb = b.body.translation(), top = { x: (ta.x + tb.x) / 2, y: (ta.y + tb.y) / 2 - HY };
    const m = main.body.translation();
    if (Math.abs(m.x - top.x) > 2 * HX + 0.4 || m.y > top.y - 0.2 || m.y < top.y - 4 || !clearBelow(game, other, e, m, top.y)) return false;
    // Over its middle half: its top's corners are rounded off, and a marble there bounces off sideways.
    const dx = Math.max(-HX, Math.min(HX, m.x - top.x)) + top.x - m.x;
    for (const q of other.parts) {
      if (q.removed) continue;
      const qt = q.body.translation();
      q.body.setTranslation({ x: qt.x + dx, y: qt.y }, true);
      q.body.setLinvel({ x: 0, y: Math.max(0, q.body.linvel().y) }, true);
    }
    game.world.propagateModifiedBodyPositionsToColliders();
    return false;
  },

  squash(game, e) { if (!e.state.puddle) squeeze(game, e, 3); },

  poke(game, e) { if (!e.state.puddle) squeeze(game, e, 2); return true; },

  buildPoke(game, e) { if (!e.state.puddle) wobble(game, e, 0.8); },
  grabbed(game, e) { if (game.building && !e.state.puddle) e.rt.jiggle = performance.now(); },
  released(game, e) { if (!e.state.puddle) e.rt.jiggle = performance.now(); },

  render(game, e) {
    const mesh = e.rt.mesh as MeshSimple | undefined;
    if (!mesh || e.state.puddle) return;
    const grid = controls(game, e), m = e.state.melt as number;
    // Looks only: a wobble after a tap, a pick-up or a let-go while building (no physics then), and the sag of melting.
    const k = (performance.now() - (e.rt.jiggle ?? -1e9)) / 1000, w = k < 1.2 ? Math.sin(k * 28) * Math.exp(-k * 4) : 0;
    const a = e.parts[0].body.rotation(), right = rot(a, { x: 1, y: 0 }), down = rot(a, { x: 0, y: 1 });
    for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) {
      const g = grid[r][c], lift = (2 - r) / 2, side = c - 1;
      const dx = w * 0.07 * lift + side * (m * 0.12 + Math.abs(w) * 0.03) * (r / 2 + 0.5), dy = lift * (m * 0.35 * 2 * HY * 2 - w * 0.04);
      grid[r][c] = { x: g.x + right.x * dx + down.x * dy, y: g.y + right.y * dx + down.y * dy };
    }
    const L = (u: number) => [2 * (u - 0.5) * (u - 1), -4 * u * (u - 1), 2 * u * (u - 0.5)];
    const v = mesh.vertices;
    for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) {
      const lv = L(i / (N - 1)), lu = L(j / (N - 1));
      let x = 0, y = 0;
      for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) { x += lv[r] * lu[c] * grid[r][c].x; y += lv[r] * lu[c] * grid[r][c].y; }
      const l = game.worldToLocal(e.parts[0], { x, y });
      v[(i * N + j) * 2] = l.x; v[(i * N + j) * 2 + 1] = l.y;
    }
    return k < 1.2;
  },
});

/**
 * The 3×3 grid of points the sprite is stretched over: the jelly's corners, edge middles and
 * middle, each where the blocks meeting there have that corner (averaged).
 */
function controls(game: Game, e: Entity): Vec[][] {
  const sum = Array.from({ length: 3 }, () => Array.from({ length: 3 }, () => ({ x: 0, y: 0, n: 0 })));
  CELLS.forEach(([c, r], i) => {
    for (const [cc, rr] of CELLS) {
      const p = game.localToWorld(e.parts[i], { x: (2 * cc - 1) * HX, y: (2 * rr - 1) * HY }), s = sum[r + rr][c + cc];
      s.x += p.x; s.y += p.y; s.n++;
    }
  });
  return sum.map((row) => row.map((s) => ({ x: s.x / s.n, y: s.y / s.n })));
}

/** (Re)makes the springs: between neighbouring blocks, one at each end of the edge they share, pulling those corners together. */
function springs(game: Game, e: Entity) {
  for (const j of e.rt.springs ?? []) if (game.world.getImpulseJoint(j.handle)) game.world.removeImpulseJoint(j, true);
  const stage = Math.floor(e.state.melt * 4), m = e.parts[0].body.mass(), k = K * m * (1 - (1 - SAG) * stage / 4), c = C * m;
  e.rt.stage = stage;
  e.rt.springs = [];
  // [a, b, the shared edge's two ends in a's frame, the same points in b's frame].
  const pairs: [number, number, Vec[], Vec[]][] = [
    [0, 1, [{ x: HX, y: -HY }, { x: HX, y: HY }], [{ x: -HX, y: -HY }, { x: -HX, y: HY }]],
    [2, 3, [{ x: HX, y: -HY }, { x: HX, y: HY }], [{ x: -HX, y: -HY }, { x: -HX, y: HY }]],
    [0, 2, [{ x: -HX, y: HY }, { x: HX, y: HY }], [{ x: -HX, y: -HY }, { x: HX, y: -HY }]],
    [1, 3, [{ x: -HX, y: HY }, { x: HX, y: HY }], [{ x: -HX, y: -HY }, { x: HX, y: -HY }]],
  ];
  for (const [a, b, pa, pb] of pairs) for (let i = 0; i < 2; i++) {
    e.rt.springs.push(game.joint(RAPIER.JointData.spring(0, k, c, pa[i], pb[i]), e.parts[a].body, e.parts[b].body));
  }
}

/** Jiggles it for real: the top blocks pushed down (and a bit apart) by `v` units/s. */
function squeeze(game: Game, e: Entity, v: number) {
  const a = e.parts[0].body.rotation(), d = rot(a, { x: 0, y: 1 }), r = rot(a, { x: 1, y: 0 });
  e.parts.forEach((p, i) => {
    const [c, row] = CELLS[i], side = (2 * c - 1) * 0.3, down = row === 0 ? 1 : 0;
    const pv = p.body.linvel();
    p.body.setLinvel({ x: pv.x + (d.x * down + r.x * side) * v, y: pv.y + (d.y * down + r.y * side) * v }, true);
  });
  wobble(game, e, v / 4);
}

/** Its wobbly sound, and the looks-only wobble (all a tap does while building). */
function wobble(game: Game, e: Entity, strength: number) {
  if (game.time - (e.rt.wobbleT ?? -1) < 0.15 && !game.building) return;
  e.rt.wobbleT = game.time;
  if (game.building) e.rt.jiggle = performance.now();
  const t = e.parts[0].body.translation();
  sfx('boing', { x: t.x, y: t.y, strength: 0.5 * strength, pitch: 0.45 * (1 - 0.3 * e.state.melt) });
}

/** Melted: the first block becomes a puddle where its bottom was, the other three go. */
function melt(game: Game, e: Entity) {
  const [a, , c, d] = e.parts, l = game.localToWorld(c, { x: HX, y: HY }), r = game.localToWorld(d, { x: -HX, y: HY });
  const x = (l.x + r.x) / 2, y = Math.max(l.y, r.y) - 0.06;
  e.state.puddle = true;
  for (const p of e.parts.slice(1)) game.removePart(e, p);
  (e.rt.mesh as MeshSimple).destroy();
  e.rt.mesh = undefined;
  game.world.removeCollider(a.body.collider(0), false);
  a.body.setTranslation({ x, y }, true);
  a.body.setRotation(0, true);
  a.body.setAngvel(0, true);
  a.body.setLinvel({ x: 0, y: 0 }, true);
  puddle(game, e, a);
  game.world.propagateModifiedBodyPositionsToColliders();
  game.fx('steam', x, y - 0.2);
  sfx('splat', { x, y, strength: 0.4, pitch: 0.7 });
}

/** The melted jelly: a flat, slippery puddle on part `p`. */
function puddle(game: Game, e: Entity, p: Part) {
  p.view.addChild(sprite('jelly_puddle', 1.2, 0.18));
  game.world.createCollider(RAPIER.ColliderDesc.roundCuboid(0.54, 0.03, 0.02).setDensity(1).setFriction(0.02)
    .setFrictionCombineRule(RAPIER.CoefficientCombineRule.Min).setRestitution(0).setCollisionGroups(OBJ_GROUPS), p.body);
  e.view.zIndex = 3;
}
