// Firework: a stick rocket, a paper tube on a long wooden stick, with a fuse at the tube's foot.
// Let go with its stick down (roughly upright, or leaning) it stays planted at that angle, as if
// stuck in a lawn: its aim. Fire at its fuse (a lighter or a candle beside it, a lit match, a
// burning thing, another firework's exhaust or sparks) or heat lights it: it hisses for FUSE
// seconds, then shoots off along its stick for FUEL seconds and, near the top, bursts with a loud
// bang (the clapper hears it): a flash, a shove of everything around (balloons close by pop) and a
// shower of colourful sparks that drift down and set what burns alight where they land (paper, a
// board, string, another firework's fuse). The spent stick tumbles down and burns. A tap pinches a
// burning fuse out; ice, sand or the extinguisher put it out (`state.lit`), and fire relights it.
// Lying down it shoots along the floor and bursts there.
import RAPIER from '@dimforge/rapier2d-deterministic-compat';
import { Graphics, Sprite } from 'pixi.js';
import { Entity, Game, GRAVITY, Light, OBJ_GROUPS, Part, register, rot, STEP, Vec, wrap } from '../game';
import { hum, sfx } from '../sound';
import { heatAt } from '../systems';
import { partView, sprite, tex, WORLD } from '../view';

const W = 0.4, H = 1.6;
/** Seconds of fuse, of thrust, and of coasting up after it before the burst. */
const FUSE = 1.4, FUEL = 0.45, COAST = 0.3;
/** Thrust in multiples of its weight, top speed along the stick, how fast sideways speed dies in flight. */
const THRUST = 3.2, VMAX = 7, FINS = 6;
/** The fuse lights at this much heat near it, or when the firework itself gets this warm. */
const LIGHT_HEAT = 150, LIGHT_T = 170;
/** Let go within PLANT (rad) of upright it stays planted at that angle; knocked further off it, it falls over. */
const PLANT = 0.6;
/** The burst: shove radius, velocity change at the center and its cap, mass that gets the full shove; fragile things this close break. */
const R = 2.2, DV = 10, DV_MAX = 7, M_FULL = 0.6, BREAK_R = 0.9;
/** Sparks: how many, their speed range, seconds they live, share of gravity, drag per second. */
const SPARKS = 24, SPARK_V = [3, 5.5], SPARK_LIFE = [1.6, 2.4], SPARK_G = 0.35, DRAG = 1;
const COLORS = [0xff6b6b, 0xffd43b, 0x8ce99a, 0x74c0fc, 0xb197fc, 0xf783ac, 0xffa94d];
/** The nozzle at the tube's foot (part frame). */
const TAIL = { x: 0, y: -0.04 }, FOOT = { x: 0, y: 0.78 };

/** Fuse: a quadratic curve from the tube's foot (u = 0) to its tip (u = 1), in the part's frame. */
const F0 = { x: 0.07, y: -0.07 }, F1 = { x: 0.17, y: 0.02 }, F2 = { x: 0.23, y: -0.11 };
function fuseAt(u: number): Vec {
  const a = (1 - u) * (1 - u), b = 2 * u * (1 - u), c = u * u;
  return { x: a * F0.x + b * F1.x + c * F2.x, y: a * F0.y + b * F1.y + c * F2.y };
}

/** A spark: position, velocity, seconds left, colour index (JSON-safe, it is saved with the state). */
type Spark = [number, number, number, number, number, number];

register({
  kind: 'firework',
  gives: ['launch', 'fire', 'heat', 'push', 'bang', 'light'],
  takes: ['fire', 'heat'],
  material: { flammable: { ignite: 330, burnTime: 4 }, heatRate: 0.5, sound: 'wood' },

  create(game, e, x, y) {
    const s = e.state;
    s.lit ??= false;
    s.fuse ??= FUSE; // seconds of fuse left
    s.fuel ??= FUEL; // seconds of thrust left
    s.coast ??= COAST;
    s.burst ??= false;
    s.aim ??= 0; // the angle it stands planted at, or null: lying, fallen, flying
    s.sparks ??= [];
    const c = (d: RAPIER.ColliderDesc, density: number) => d.setDensity(density).setFriction(0.7).setRestitution(0.2).setCollisionGroups(OBJ_GROUPS);
    const view = partView(s.burst ? 'firework_spent' : 'firework', W, H);
    e.rt.sprite = view.children[0];
    const cord = new Graphics();
    view.addChildAt(cord, 0);
    const spark = sprite('dynamite_spark', 0.22, 0.22);
    view.addChild(spark);
    e.rt.fuseG = cord;
    e.rt.spark = spark;
    const p = game.addPart(e, x, y, 0, [
      c(RAPIER.ColliderDesc.convexHull(new Float32Array([-0.13, -0.04, 0.13, -0.04, 0.13, -0.53, 0, -0.78, -0.13, -0.53]))!, 0.6),
      c(RAPIER.ColliderDesc.cuboid(0.035, 0.44).setTranslation(0, 0.34), 0.8),
    ], view);
    p.body.setAngularDamping(0.8);
    // The sparks fly in world coordinates: e.view itself is not moved.
    const g = new Graphics();
    g.zIndex = 50;
    e.view.addChild(g);
    e.rt.sparksG = g;
  },

  released(game, e) { plant(e); },

  update(game, e, dt) {
    const p = e.parts[0], s = e.state;
    if (e.rt.wasHeld && game.held !== p) plant(e);
    e.rt.wasHeld = game.held === p;
    sparks(game, e, dt);
    if (s.burst) return;
    const flying = s.lit && s.fuse <= 0;
    if (e.rt.flying && !flying && s.fuel > 0) p.body.setAngularDamping(0.8); // put out mid-flight: it tumbles
    e.rt.flying = flying;
    if (s.fuel <= 0) { coast(game, e, p, dt); return; }
    if (flying) { fly(game, e, p, dt); return; }
    balance(game, e, p);
    if (s.lit) {
      s.fuse -= dt;
      const at = game.localToWorld(p, fuseAt(Math.max(0, s.fuse) / FUSE));
      hum(`fwfuse${e.id}`, 'fizz', { ...at, strength: 0.5 });
      e.rt.sparkT = (e.rt.sparkT ?? 0) - dt;
      if (e.rt.sparkT <= 0) { e.rt.sparkT = 0.1; game.fx('sparks', at.x, at.y); }
      if (s.fuse <= 0) {
        const t = game.localToWorld(p, TAIL);
        s.aim = null;
        sfx('whoosh', { ...t, strength: 1, pitch: 1.1 });
        game.fx('bang', t.x, t.y);
      }
      return;
    }
    // Forgiving: a flame anywhere near the fuse or the nozzle lights it, and so does a firework that got hot.
    let hot = p.T > LIGHT_T;
    for (const q of s.fuse > 0 ? [fuseAt(1), fuseAt(0.5), TAIL] : [TAIL]) {
      const w = game.localToWorld(p, q);
      if (heatAt(game, w.x, w.y, p) > LIGHT_HEAT) hot = true;
    }
    game.touching(p, ({ part }) => { if (part.burn > 0) hot = true; });
    if (hot) light(game, e);
  },

  /** Not idle while its sparks fly (lit, it is not idle anyway). */
  idle: (game, e) => !e.state.sparks.length,

  emitters(game, e) {
    const s = e.state, p = e.parts[0], out = (s.sparks as Spark[]).map(([x, y]) => ({ x, y, T: 500, r: 0.3, part: p }));
    if (s.lit && !s.burst) {
      // The fuse's spark (so ice and sand find it); in flight, the exhaust, which lights what it passes.
      const at = game.localToWorld(p, s.fuse > 0 ? fuseAt(Math.max(0, s.fuse) / FUSE) : { x: 0, y: 0.15 });
      out.push(s.fuse > 0 ? { x: at.x, y: at.y, T: 400, r: 0.35, part: p } : { x: at.x, y: at.y, T: 800, r: 0.8, part: p });
    }
    return out;
  },

  lights(game, e) {
    const sp = e.state.sparks as Spark[];
    if (!sp.length) return [];
    let x = 0, y = 0;
    for (const q of sp) { x += q[0]; y += q[1]; }
    return [{ x: x / sp.length, y: y / sp.length, strength: 0.4 + 0.04 * sp.length, r: 3, from: e } as Light];
  },

  poke(game, e) {
    const s = e.state;
    if (!s.lit || s.fuse <= 0 || s.burst) return false;
    s.lit = false;
    const at = game.localToWorld(e.parts[0], fuseAt(s.fuse / FUSE));
    game.fx('smoke', at.x, at.y - 0.1);
    sfx('puff', { ...at, strength: 0.6 });
    return true;
  },

  render(game, e) {
    const s = e.state, u = s.burst ? 0 : Math.max(0, s.fuse) / FUSE;
    const g = e.rt.fuseG as Graphics;
    g.clear();
    if (u > 0.01) {
      const n = Math.max(2, Math.ceil(u * 10));
      for (const [width, color] of [[0.055, 0x2b2118], [0.02, 0xc08457]]) {
        g.moveTo(F0.x, F0.y);
        for (let i = 1; i <= n; i++) { const q = fuseAt((u * i) / n); g.lineTo(q.x, q.y); }
        g.stroke({ width, color, cap: 'round', join: 'round' });
      }
    }
    const sp = e.rt.spark as Sprite;
    const flying = s.lit && s.fuse <= 0 && !s.burst, at = flying ? { x: 0, y: 0 } : fuseAt(u);
    sp.visible = s.lit && !s.burst;
    sp.position.set(at.x, at.y);
    sp.rotation = game.time * 9;
    sp.scale.set(((flying ? 0.4 : 0.22) / sp.texture.width) * (1 + 0.25 * Math.sin(game.time * 31 + e.id)));
    const name = s.burst ? 'firework_spent' : 'firework';
    if (e.rt.shown !== name) { (e.rt.sprite as Sprite).texture = tex(name); e.rt.shown = name; }
    // The sparks: a coloured dot with a short streak behind it, fading out at the end.
    const sg = e.rt.sparksG as Graphics;
    sg.clear();
    for (const [x, y, vx, vy, left, c] of s.sparks as Spark[]) {
      const a = Math.min(1, left / 0.5), color = COLORS[c];
      sg.moveTo(x - vx * 0.1, y - vy * 0.1).lineTo(x, y).stroke({ width: 0.06, color, alpha: 0.6 * a, cap: 'round' });
      sg.circle(x, y, 0.075).fill({ color, alpha: a }).stroke({ width: 0.025, color: 0x2b2118, alpha: a });
    }
  },
});

/** Let go with its stick down, it stays planted at that angle; otherwise it lies. */
function plant(e: Entity) {
  const s = e.state, a = e.parts[0].body.rotation(), n = wrap(a);
  if (s.burst || (s.lit && s.fuse <= 0)) return;
  s.aim = Math.abs(n) < PLANT ? n : null;
  e.rt.anchor = undefined;
  e.rt.lean = 0;
}

/**
 * Hidden guide: planted, it holds its aim with its stick's foot where it came to rest (a real one
 * stands in a bottle or the lawn); knocked well off it, it falls over.
 */
function balance(game: Game, e: Entity, p: Part) {
  const s = e.state;
  if (s.aim === null || game.held === p) { e.rt.anchor = undefined; e.rt.lean = 0; return; }
  const b = p.body, a = b.rotation(), d = wrap(a - s.aim);
  const foot = game.localToWorld(p, FOOT), v = b.linvel();
  e.rt.anchor ??= Math.hypot(v.x, v.y) < 0.5 ? foot : undefined;
  const at = e.rt.anchor as Vec | undefined;
  if (Math.abs(d) > PLANT || (at && Math.hypot(foot.x - at.x, foot.y - at.y) > 0.2)) { s.aim = null; e.rt.anchor = undefined; return; }
  // Asleep it stands still; awake, the holding doesn't keep it awake.
  if (b.isSleeping()) return;
  // Leaning, the floor's push on its foot keeps turning it over: an integral term holds against that.
  e.rt.lean = (e.rt.lean ?? 0) + d * STEP;
  const w = b.angvel() + (-d * 10 - e.rt.lean * 20 - b.angvel()) * 0.3;
  b.setAngvel(w, false);
  if (!at) return;
  // The foot drifts back to where it stands: the body moves so the foot does, given the turn.
  const c = b.translation(), rx = foot.x - c.x, ry = foot.y - c.y;
  const want = { x: (at.x - foot.x) * 10 + w * ry, y: (at.y - foot.y) * 10 - w * rx };
  b.setLinvel({ x: v.x + (want.x - v.x) * 0.3, y: v.y + (want.y - v.y) * 0.3 }, false);
}

function light(game: Game, e: Entity) {
  const s = e.state;
  if (s.lit || s.fuel <= 0 || s.burst) return;
  s.lit = true;
  const at = game.localToWorld(e.parts[0], s.fuse > 0 ? fuseAt(s.fuse / FUSE) : TAIL);
  sfx('whoosh', { ...at, strength: 0.5 });
  game.fx('sparks', at.x, at.y);
}

/** Thrust along the stick up to VMAX; the stick kills sideways speed and keeps it pointing straight (as rocket.ts). */
function fly(game: Game, e: Entity, p: Part, dt: number) {
  const s = e.state, b = p.body;
  s.fuel -= dt;
  const t = game.localToWorld(p, TAIL);
  hum(`fw${e.id}`, 'whistle', { ...t, strength: 0.7, pitch: 1.2 });
  hum(`fwjet${e.id}`, 'fizz', { ...t, strength: 0.8 });
  e.rt.trail = (e.rt.trail ?? 0) - dt;
  if (e.rt.trail <= 0) { e.rt.trail = 0.035; game.fx('smoke', t.x, t.y + 0.1); game.fx('sparks', t.x, t.y + 0.1); }
  const d = rot(b.rotation(), { x: 0, y: -1 }), v = b.linvel(), along = v.x * d.x + v.y * d.y;
  if (game.held !== p) {
    const side = { x: v.x - d.x * along, y: v.y - d.y * along }, k = Math.min(1, FINS * dt);
    b.setLinvel({ x: v.x - side.x * k, y: v.y - side.y * k }, true);
    b.setAngularDamping(6);
  }
  if (along < VMAX) {
    const f = b.mass() * GRAVITY * THRUST * dt;
    b.applyImpulse({ x: d.x * f, y: d.y * f }, true);
  }
  if (s.fuel <= 0) s.fuel = 0;
}

/** Burnt out: it coasts on a moment, then bursts (sooner when it stops going up its stick). */
function coast(game: Game, e: Entity, p: Part, dt: number) {
  const s = e.state;
  if (!s.lit) return; // put out on its way: a dud
  s.coast -= dt;
  const b = p.body, d = rot(b.rotation(), { x: 0, y: -1 }), v = b.linvel();
  if (s.coast <= 0 || v.x * d.x + v.y * d.y < 1) burst(game, e, p);
}

/** BANG: a flash, a shove of what is around, balloons close by pop, and the sparks fly. */
function burst(game: Game, e: Entity, p: Part) {
  const s = e.state, c = game.localToWorld(p, { x: 0, y: -0.4 });
  s.burst = true;
  s.lit = false;
  s.aim = null;
  p.T = Math.max(p.T, 400); // the spent stick burns
  p.body.setAngularDamping(0.8);
  p.body.applyTorqueImpulse((game.random() - 0.5) * 0.02, true);
  sfx('bang', { ...c, strength: 1.3, pitch: 0.75 });
  game.fx('bang', c.x, c.y);
  game.fx('bang', c.x + 0.3, c.y - 0.2);
  game.fx('smoke', c.x, c.y);
  const k0 = game.random() * Math.PI * 2;
  for (let i = 0; i < SPARKS; i++) {
    const a = k0 + (i / SPARKS) * Math.PI * 2 + (game.random() - 0.5) * 0.3;
    const v = SPARK_V[0] + game.random() * (SPARK_V[1] - SPARK_V[0]);
    const life = SPARK_LIFE[0] + game.random() * (SPARK_LIFE[1] - SPARK_LIFE[0]);
    (s.sparks as Spark[]).push([c.x, c.y, Math.cos(a) * v, Math.sin(a) * v, life, i % COLORS.length]);
  }
  const broken: Entity[] = [];
  for (const o of game.entities.values()) {
    if (o === e) continue;
    let near = Infinity;
    for (const q of o.parts) {
      if (q.removed || q === game.held) continue;
      const t = q.body.translation();
      let dx = t.x - c.x, dy = t.y - c.y;
      const d = Math.hypot(dx, dy);
      near = Math.min(near, d);
      if (d >= R || !q.body.isDynamic()) continue;
      if (d < 0.05) { dx = 0; dy = -1; } else { dx /= d; dy /= d; }
      const dv = Math.min(DV_MAX, DV * (1 - d / R)), k = dv * Math.min(q.body.mass(), M_FULL);
      q.body.applyImpulse({ x: dx * k, y: dy * k }, true);
    }
    if (near < BREAK_R) broken.push(o);
  }
  for (const o of broken) if (!o.removed) o.def.squash?.(game, o);
}

/** The sparks fall, slowed by the air; one landing on something that burns sets it alight, and is gone. */
function sparks(game: Game, e: Entity, dt: number) {
  const list = e.state.sparks as Spark[];
  if (!list.length) return;
  const keep: Spark[] = [];
  for (const q of list) {
    q[3] += GRAVITY * SPARK_G * dt;
    q[2] *= 1 - DRAG * dt; q[3] *= 1 - DRAG * dt;
    q[4] -= dt;
    if (q[4] <= 0) continue;
    // Along the step's path, so a fast spark doesn't pass through a sheet of paper.
    const n = Math.ceil(Math.hypot(q[2], q[3]) * dt / 0.04);
    let gone = false;
    for (let i = 0; i < n && !gone; i++) {
      q[0] += q[2] * dt / n; q[1] += q[3] * dt / n;
      const hit = game.partAt({ x: q[0], y: q[1] }, 0);
      if (hit && hit.entity !== e) {
        const fl = hit.entity.def.material.flammable;
        if (fl && hit.part !== game.held) hit.part.T = Math.max(hit.part.T, fl.ignite + 20);
        gone = true;
      } else if (q[1] >= WORLD.floor || Math.abs(q[0]) > WORLD.wall) gone = true;
    }
    if (gone) { game.fx('sparks', q[0], q[1]); continue; }
    keep.push(q);
  }
  e.state.sparks = keep;
  // A crackle as they fall (sound only, so Math.random).
  if (keep.length && Math.random() < 0.12) { const q = keep[Math.floor(Math.random() * keep.length)]; sfx('bubble', { x: q[0], y: q[1], strength: 0.5, pitch: 0.7 + Math.random() * 0.6 }); }
}
