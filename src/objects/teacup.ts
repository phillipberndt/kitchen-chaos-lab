// Teacup on its saucer: fragile porcelain. A hard landing (a fall of more than about 1.2 units), a heavy
// thing landing on it or set down on it, a slammed book or a hot cup touching ice shatters it into a handful of
// sharp shards that fly apart, pop balloons, crack eggs and rip the trampoline, then fade away.
// Falling fast onto something soft (a balloon) it squashes it on the way down.
// Cup and saucer are one piece, so carrying it never spills the cup. Hot, the tea steams. Water
// poured into it (from the coffee maker) stays in it, up to a cupful: it shows in the cup and weighs
// it down; tipped over, the cup spills it.
import RAPIER from '@dimforge/rapier2d-deterministic-compat';
import { Graphics } from 'pixi.js';
import { Entity, Game, GRAVITY, OBJ_GROUPS, Part, Vec, register, rot } from '../game';
import { WATER } from '../fluid/pool';
import { sfx } from '../sound';
import { partView } from '../view';

/** Landing speed that breaks it: a fall of about 1.2 units. Letting go just above a table is safe. */
const BREAK_V = 7;
/** Something at least HIT_MASS heavy running into it faster than HIT_V breaks it. */
const HIT_V = 4.5, HIT_MASS = 0.15;
/** More than LOAD_M of mass resting on it for LOAD_T seconds crushes it (a sandbag, a toaster set down on it). */
const LOAD_M = 1.5, LOAD_T = 0.15;
/** A cup this hot touching ice cracks (thermal shock). */
const SHOCK_T = 70;
/** The cup's mouth (part-local) and how many water particles it takes. */
const MOUTH = { x: 0, y: -0.26, hx: 0.2, hy: 0.08 }, CUP = 60;
/** Tipped further than SPILL (rad) it pours what it holds out over its lower rim, POUR particles a second. */
const SPILL = 0.9, POUR = 40;
/** Shards live LIFE seconds, the last FADE of them fading out. */
const LIFE = 8, FADE = 2;

/** Where the shards come from (cup local) and which sprite each is. */
const SHARDS: { at: Vec; k: number }[] = [
  { at: { x: -0.12, y: -0.12 }, k: 0 }, { at: { x: 0.1, y: -0.1 }, k: 1 }, { at: { x: 0, y: 0.02 }, k: 2 },
  { at: { x: -0.22, y: 0.17 }, k: 1 }, { at: { x: 0.22, y: 0.17 }, k: 0 },
];
/** Shard outlines (world units, centered): long thin triangles, so they read as sharp. */
const SHARD_SHAPES = [
  [-0.12, 0.05, 0.12, 0.04, -0.02, -0.06],
  [-0.1, 0.06, 0.11, -0.02, -0.06, -0.06],
  [-0.08, 0.05, 0.09, 0.05, 0.02, -0.08],
].map((s) => s.map((v) => v * 1.3));
const SHARD_SIZES = [{ w: 0.39, h: 0.221 }, { w: 0.351, h: 0.234 }, { w: 0.299, h: 0.247 }];

register({
  kind: 'teacup',
  gives: ['sharp', 'shatter'],
  takes: ['push', 'launch', 'weight'],
  upright: true,
  material: { heatRate: 0.4, sound: 'glass' },

  create(game, e, x, y) {
    const cup = RAPIER.ColliderDesc.convexHull(new Float32Array([-0.22, -0.2, 0.22, -0.2, 0.15, 0.13, -0.15, 0.13]))!
      .setDensity(1.2).setFriction(0.7).setRestitution(0.1).setCollisionGroups(OBJ_GROUPS);
    const saucer = RAPIER.ColliderDesc.roundCuboid(0.31, 0.02, 0.02).setTranslation(0, 0.16).setDensity(1.2).setFriction(0.8)
      .setRestitution(0.1).setCollisionGroups(OBJ_GROUPS);
    const view = partView('teacup', 0.8, 0.44, 0.03, -0.01);
    // What is in the cup, over the sprite's tea, in its pixels (160 × 88).
    const g = new Graphics();
    g.position.set(0.03 - 0.4, -0.01 - 0.22);
    g.scale.set(0.005);
    view.addChild(g);
    e.rt.g = g;
    game.addPart(e, x, y, 0, [cup, saucer], view);
    e.view.zIndex = 3;
  },

  update(game, e, dt) {
    const p = e.parts[0], held = game.held === p;
    const v = p.body.linvel(), prev: Vec = e.rt.v ?? v;
    e.rt.v = { x: v.x, y: v.y };
    const speed = Math.hypot(v.x, v.y), was = Math.hypot(prev.x, prev.y);
    // Landing on its rim it may keep turning, so it is the speed lost that counts, not the change of velocity.
    const landed = was > BREAK_V && game.time - (e.rt.cushioned ?? -1) >= 0.1 && was - speed > BREAK_V * 0.5;
    e.rt.loadT = !held && load(game, p, dt) > LOAD_M ? (e.rt.loadT ?? 0) + dt : 0;
    if (!held && (landed || hitHard(game, e) || shocked(game, e) || e.rt.loadT >= LOAD_T)) { shatter(game, e); return; }
    // Coming down fast on something soft (a balloon), it squashes it, as a slammed book does.
    if (!held && was > BREAK_V) {
      const soft = new Set<Entity>();
      game.touching(p, ({ entity }) => { if (entity.def.squash && entity.def.kind !== 'teacup') soft.add(entity); });
      for (const o of soft) if (!o.removed) o.def.squash!(game, o);
    }
    // Water poured into it (from the coffee maker) stays in it, up to CUP particles; then it runs over.
    const a = p.body.rotation();
    e.rt.filled ??= 0;
    if (!held && e.rt.filled < CUP && Math.cos(a) > 0.8) e.rt.filled += game.fluid.remove(WATER, p, MOUTH, CUP - e.rt.filled);
    // Tipped over, it spills out over the rim on the low side.
    if (e.rt.filled > 0 && Math.cos(a) < Math.cos(SPILL)) {
      const side = Math.sin(a) > 0 ? 1 : -1, at = game.localToWorld(p, { x: side * 0.27, y: -0.22 }), d = rot(a, { x: side, y: 0 }), v = p.body.linvel();
      for (e.rt.pour = (e.rt.pour ?? 0) + POUR * dt; e.rt.pour >= 1 && e.rt.filled > 0; e.rt.pour--, e.rt.filled--) {
        game.fluid.emit(WATER, at.x + (game.random() - 0.5) * 0.04, at.y, v.x + d.x * 0.5, v.y + d.y * 0.5);
      }
    }
    // What is in it weighs it down.
    const m = e.rt.filled * game.fluid.mass[WATER];
    if (m !== (e.rt.mass ?? 0)) { e.rt.mass = m; p.body.setAdditionalMass(m, true); }
    // Hot tea steams.
    if (p.T > 60) {
      e.rt.steam = (e.rt.steam ?? 0) - dt;
      if (e.rt.steam <= 0) { e.rt.steam = 0.6; const t = game.localToWorld(p, { x: 0, y: -0.3 }); game.fx('steam', t.x, t.y); }
    }
  },

  /** Not idle while hot tea steams. */
  idle: (game, e) => e.parts[0].T <= 60,

  // A slammed book on it.
  squash(game, e) { e.rt.squashed = true; void game; },

  // Its tea: empty, the inside; with water in it, the water's surface rising to the rim.
  render(game, e) {
    const g = e.rt.g as Graphics, k = Math.min(1, (e.rt.filled ?? 0) / CUP);
    if (e.rt.drawn === k) return;
    e.rt.drawn = k;
    g.clear();
    g.rect(31, 12, 86, 18).fill(0xfff4e6);
    if (k > 0) g.rect(31, 27 - 12 * k, 86, 12 * k + 2).fill(0x74c0fc).moveTo(31, 27 - 12 * k).lineTo(117, 27 - 12 * k).stroke({ width: 4, color: 0x2b2118 });
    // The sprite's shading and walls over it again.
    g.rect(108, 12, 10, 18).fill({ color: 0, alpha: 0.15 }).moveTo(30, 10).lineTo(30, 31).moveTo(118, 10).lineTo(118, 31).stroke({ width: 7, color: 0x2b2118 });
    void game;
  },
});

/** Something heavy ran into it fast (speeds of the step before the touch, as for the egg), or a book slammed onto it. */
function hitHard(game: Game, e: Entity) {
  if (e.rt.squashed) return true;
  const p = e.parts[0], prev: Map<Part, number> = e.rt.approach ?? new Map();
  let hit = false;
  for (const [part, speed] of prev) if (speed > HIT_V && !part.removed && near(p, part)) hit = true;
  const c = p.body.translation(), v = p.body.linvel(), next = new Map<Part, number>();
  for (const { part, entity } of game.inBox(c, { x: 0.7, y: 0.7 })) {
    if (part === p || part.body.mass() < HIT_MASS || entity.def.kind === 'shard' || game.held === part) continue;
    const o = part.body.translation(), w = part.body.angvel(), ov = part.body.linvel();
    const r = { x: c.x - o.x, y: c.y - o.y }, d = Math.hypot(r.x, r.y) || 1;
    const rx = ov.x - w * r.y - v.x, ry = ov.y + w * r.x - v.y;
    next.set(part, (rx * r.x + ry * r.y) / d);
  }
  e.rt.approach = next;
  return hit;
}

/** Mass pressing down on it from above (stacks included): the contact impulses of the last step, over g. */
function load(game: Game, p: Part, dt: number) {
  let j = 0;
  for (let i = 0; i < p.body.numColliders(); i++) {
    const c = p.body.collider(i);
    game.world.contactPairsWith(c, (o) => {
      if (o.isSensor() || o.parent() === p.body) return;
      const q = game.info(o)?.part;
      if (q && q === game.held) return;
      game.world.contactPair(c, o, (m, flipped) => {
        // n points from the first collider to the second; with k from the cup to the other one: up means it lies on top.
        const k = flipped ? -1 : 1;
        if (m.normal().y * k > -0.5) return;
        for (let n = 0; n < m.numContacts(); n++) j += m.contactImpulse(n);
      });
    });
  }
  return j / (dt * GRAVITY);
}

function near(p: Part, q: Part) {
  for (let i = 0; i < p.body.numColliders(); i++) for (let j = 0; j < q.body.numColliders(); j++) {
    const o = q.body.collider(j);
    if (!o.isSensor() && p.body.collider(i).contactCollider(o, 0.04)) return true;
  }
  return false;
}

/** A hot cup touching ice cracks. (Ice cools what it touches, so "hot" means hot a moment ago.) */
function shocked(game: Game, e: Entity) {
  const p = e.parts[0];
  if (p.T >= SHOCK_T) e.rt.hotAt = game.time;
  if (game.time - (e.rt.hotAt ?? -Infinity) > 1) return false;
  let ice = false;
  game.touching(p, ({ entity }) => { if (entity.def.kind === 'ice') ice = true; });
  return ice;
}

function shatter(game: Game, e: Entity) {
  const p = e.parts[0], c = p.body.translation(), v = p.body.linvel(), T = p.T;
  const spots = SHARDS.map((s) => ({ ...s, at: game.localToWorld(p, s.at) }));
  game.remove(e);
  // What was in it splashes out.
  for (let i = 0; i < (e.rt.filled ?? 0); i++) game.fluid.emit(WATER, c.x + (game.random() - 0.5) * 0.3, c.y - 0.1 - (i % 3) * 0.08, v.x * 0.3 + (game.random() - 0.5) * 2, v.y * 0.3 - 1);
  game.fx('bang', c.x, c.y);
  sfx('shatter', c);
  for (const { at, k } of spots) {
    const sh = game.add('shard', at.x, at.y, { k });
    // Outwards, the side ones fast (they are what pops a balloon next to it), and up.
    const dx = at.x - c.x, out = Math.abs(dx) < 0.05 ? (game.random() - 0.5) * 3 : Math.sign(dx) * (2.5 + game.random() * 2.5), s = 2.5 + game.random() * 2.5;
    const q = sh.parts[0];
    q.T = T;
    q.body.setLinvel({ x: v.x * 0.3 + out, y: Math.min(0, v.y * -0.15) - s }, true);
    q.body.setAngvel((game.random() - 0.5) * 24, true);
  }
}

// A shard: `state.look` picks other sprites for other broken things ('pig', 'glass'), `state.k` the shape.
register({
  kind: 'shard',
  gives: ['sharp'],
  takes: [],
  dispensable: false,
  material: { sharp: true, heatRate: 0.4, sound: 'glass' },

  create(game, e, x, y) {
    e.state.k ??= 0;
    e.state.age ??= 0;
    const k = e.state.k % SHARD_SHAPES.length, sz = SHARD_SIZES[k];
    const c = RAPIER.ColliderDesc.convexHull(new Float32Array(SHARD_SHAPES[k]))!.setDensity(1.2).setFriction(0.9).setRestitution(0.2).setCollisionGroups(OBJ_GROUPS);
    const p = game.addPart(e, x, y, 0, [c], partView(`shard_${'abc'[k]}${e.state.look ? `_${e.state.look}` : ''}`, sz.w, sz.h));
    p.body.setAngularDamping(0.5);
    e.view.zIndex = 4;
  },

  update(game, e, dt) {
    e.state.age += dt;
    if (e.state.age >= LIFE) game.remove(e);
  },

  /** Never idle: it fades away. */
  idle: () => false,

  render(game, e) {
    e.view.alpha = Math.min(1, (LIFE - e.state.age) / FADE);
    void game;
  },
});
