// Toy rocket: a cardboard rocket with a short fuse at its tail. Fire (a candle, a lit match, a
// burning thing, a hot toaster slot, another rocket's exhaust) lights the fuse; it fizzes for
// FUSE seconds, then the rocket hisses off along its nose for FUEL seconds at a capped speed,
// trailing smoke, and tumbles down when it burns out. Its hot exhaust lights what it passes
// (dynamite, candles, string, other rockets), and its nose at speed breaks fragile things (balloons
// pop, popcorn bags burst, teacups smash). Anything that puts out small flames (`state.lit`: ice,
// sand, the extinguisher) stops it, fuse or flight; fire at its tail relights it while fuel is left.
// A tap pinches out a burning fuse. Spent, it is just cardboard and burns.
// Hidden guides: let go roughly above a flame and it drops onto it tail first, standing; let go
// over a toaster slot and it goes in nose up (toaster.ts FITS).
import RAPIER from '@dimforge/rapier2d-deterministic-compat';
import { Graphics, Sprite } from 'pixi.js';
import { alignOverHeat } from '../assists';
import { Entity, Game, GRAVITY, OBJ_GROUPS, Part, register, rot, Vec } from '../game';
import { hum, sfx } from '../sound';
import { heatAt } from '../systems';
import { partView, sprite } from '../view';

const W = 0.36, H = 1.0;
/** Seconds of fuse and of thrust. */
const FUSE = 0.9, FUEL = 1.5;
/** Thrust in multiples of its weight, top speed along the nose, how fast sideways speed dies in flight (fins). */
const THRUST = 3, VMAX = 6.5, FINS = 6;
/** The fuse lights at this much heat near it, or when the rocket itself gets this warm. */
const LIGHT_HEAT = 150, LIGHT_T = 170;
/** Its nose breaks fragile things it hits at this speed. */
const BREAK_V = 3;
const TAIL = { x: 0, y: 0.47 };

/** Fuse: a quadratic curve from the nozzle (u = 0) to its tip (u = 1), in the rocket's frame. */
const F0 = { x: 0.03, y: 0.42 }, F1 = { x: 0.1, y: 0.52 }, F2 = { x: 0.3, y: 0.47 };
function fuseAt(u: number): Vec {
  const a = (1 - u) * (1 - u), b = 2 * u * (1 - u), c = u * u;
  return { x: a * F0.x + b * F1.x + c * F2.x, y: a * F0.y + b * F1.y + c * F2.y };
}

register({
  kind: 'rocket',
  gives: ['launch', 'fire', 'heat', 'push'],
  takes: ['fire', 'heat'],
  material: { flammable: { ignite: 330, burnTime: 4 }, heatRate: 0.5, sound: 'soft' },

  create(game, e, x, y) {
    const s = e.state;
    s.lit ??= false;
    s.fuse ??= FUSE; // seconds of fuse left
    s.fuel ??= FUEL; // seconds of thrust left
    const c = (d: RAPIER.ColliderDesc) => d.setDensity(0.6).setFriction(0.6).setRestitution(0.2).setCollisionGroups(OBJ_GROUPS);
    const view = partView('rocket', W, H);
    const cord = new Graphics();
    view.addChildAt(cord, 0);
    const spark = sprite('dynamite_spark', 0.22, 0.22);
    view.addChild(spark);
    e.rt.fuseG = cord;
    e.rt.spark = spark;
    const p = game.addPart(e, x, y, 0, [
      c(RAPIER.ColliderDesc.convexHull(new Float32Array([-0.12, -0.2, 0.12, -0.2, 0.05, -0.44, 0, -0.49, -0.05, -0.44]))!),
      c(RAPIER.ColliderDesc.cuboid(0.12, 0.25).setTranslation(0, 0.05)),
      c(RAPIER.ColliderDesc.convexHull(new Float32Array([-0.12, 0.14, 0.12, 0.14, 0.17, 0.48, -0.17, 0.48]))!),
    ], view);
    p.body.setAngularDamping(0.8);
  },

  released(game, e) { dropOnFlame(game, e); },

  update(game, e, dt) {
    const p = e.parts[0], s = e.state;
    if (e.rt.wasHeld && game.held !== p) dropOnFlame(game, e);
    e.rt.wasHeld = game.held === p;
    const flying = s.lit && s.fuse <= 0;
    if (e.rt.flying && !flying) stopped(game, e);
    e.rt.flying = flying;
    if (s.lit && s.fuse > 0) {
      s.fuse -= dt;
      const at = game.localToWorld(p, fuseAt(Math.max(0, s.fuse) / FUSE));
      hum(`rfuse${e.id}`, 'fizz', { ...at, strength: 0.3 });
      e.rt.sparkT = (e.rt.sparkT ?? 0) - dt;
      if (e.rt.sparkT <= 0) { e.rt.sparkT = 0.12; game.fx('sparks', at.x, at.y); }
      if (s.fuse <= 0) {
        const t = game.localToWorld(p, TAIL);
        sfx('whoosh', { ...t, strength: 1, pitch: 0.8 });
        game.fx('bang', t.x, t.y);
      }
      return;
    }
    if (flying) { fly(game, e, p, dt); return; }
    if (s.fuel <= 0 || p.burn > 0) return;
    // Forgiving: a flame anywhere near the fuse or the tail lights it, and so does a rocket that got hot.
    let hot = p.T > LIGHT_T;
    for (const q of s.fuse > 0 ? [fuseAt(1), fuseAt(0.5), TAIL] : [TAIL]) {
      const w = game.localToWorld(p, q);
      if (heatAt(game, w.x, w.y, p) > LIGHT_HEAT) hot = true;
    }
    game.touching(p, ({ part }) => { if (part.burn > 0) hot = true; });
    if (hot) light(game, e);
  },

  emitters(game, e) {
    const s = e.state, p = e.parts[0];
    if (!s.lit) return [];
    // The fuse's spark (so ice and sand find it); in flight, the exhaust: hot enough to light what it passes.
    if (s.fuse > 0) { const at = game.localToWorld(p, fuseAt(Math.max(0, s.fuse) / FUSE)); return [{ x: at.x, y: at.y, T: 400, r: 0.35, part: p }]; }
    const t = game.localToWorld(p, { x: 0, y: 0.6 });
    return [{ x: t.x, y: t.y, T: 800, r: 1, part: p }];
  },

  buildPoke(game, e, part, p) { this.poke!(game, e, part, p); },

  poke(game, e) {
    const s = e.state;
    if (!s.lit || s.fuse <= 0) return false;
    s.lit = false;
    const at = game.localToWorld(e.parts[0], fuseAt(s.fuse / FUSE));
    game.fx('smoke', at.x, at.y - 0.1);
    sfx('puff', { ...at, strength: 0.6 });
    return true;
  },

  render(game, e) {
    const s = e.state, u = Math.max(0, s.fuse) / FUSE;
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
    const flying = s.lit && s.fuse <= 0, at = flying ? { x: 0, y: 0.5 } : fuseAt(u);
    sp.visible = s.lit;
    sp.position.set(at.x, at.y);
    sp.rotation = game.time * 9;
    sp.scale.set(((flying ? 0.42 : 0.22) / sp.texture.width) * (1 + 0.25 * Math.sin(game.time * 31 + e.id)));
  },
});

function light(game: Game, e: Entity) {
  const s = e.state;
  if (s.lit || s.fuel <= 0) return;
  s.lit = true;
  const at = game.localToWorld(e.parts[0], s.fuse > 0 ? fuseAt(s.fuse / FUSE) : TAIL);
  sfx('whoosh', { ...at, strength: 0.5 });
  game.fx('sparks', at.x, at.y);
}

/** Thrust along the nose up to VMAX; the fins kill sideways speed and keep it pointing straight. */
function fly(game: Game, e: Entity, p: Part, dt: number) {
  const s = e.state, b = p.body;
  s.fuel -= dt;
  const t = game.localToWorld(p, TAIL);
  hum(`rocket${e.id}`, 'whistle', { ...t, strength: 0.7, pitch: 0.75 });
  hum(`rjet${e.id}`, 'fizz', { ...t, strength: 0.8 });
  e.rt.trail = (e.rt.trail ?? 0) - dt;
  if (e.rt.trail <= 0) { e.rt.trail = 0.035; game.fx('smoke', t.x, t.y + 0.1); if (game.random() < 0.3) game.fx('sparks', t.x, t.y); }
  const d = rot(b.rotation(), { x: 0, y: -1 }), v = b.linvel();
  const along = v.x * d.x + v.y * d.y;
  if (game.held !== p) {
    const side = { x: v.x - d.x * along, y: v.y - d.y * along }, k = Math.min(1, FINS * dt);
    b.setLinvel({ x: v.x - side.x * k, y: v.y - side.y * k }, true);
    b.setAngularDamping(6);
  }
  if (along < VMAX) {
    const f = b.mass() * GRAVITY * THRUST * dt;
    b.applyImpulse({ x: d.x * f, y: d.y * f }, true);
  }
  // The nose breaks fragile things it hits at speed (once each).
  if (Math.hypot(v.x, v.y) > BREAK_V) {
    const hit = new Set<Entity>();
    game.touching(p, ({ entity }) => { if (entity.def.squash && entity !== e) hit.add(entity); });
    for (const o of hit) if (!o.removed) o.def.squash!(game, o);
  }
  if (s.fuel <= 0) { s.fuel = 0; s.lit = false; }
}

/** Burnt out or put out: a puff, and it tumbles. */
function stopped(game: Game, e: Entity) {
  const p = e.parts[0], t = game.localToWorld(p, TAIL);
  p.body.setAngularDamping(0.8);
  game.fx('smoke', t.x, t.y);
  sfx('puff', { ...t, strength: 0.6 });
  // A little spin, so it tumbles down instead of falling like a dart.
  p.body.applyTorqueImpulse((game.random() - 0.5) * 0.02, true);
}

/** Hidden guide: let go roughly above a flame (a candle), it drops onto it standing, tail first. */
function dropOnFlame(game: Game, e: Entity) {
  const p = e.parts[0], t = p.body.translation();
  if (e.state.lit || e.state.fuel <= 0) return;
  const f = alignOverHeat(game, e, 600, 1, [-0.1, 3]);
  if (!f) return;
  p.body.setTranslation({ x: f.x, y: Math.min(t.y, f.y - 0.6) }, true);
  p.body.setRotation(0, true);
  p.body.setAngvel(0, true);
}
