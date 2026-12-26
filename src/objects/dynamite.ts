// Dynamite: a cartoon TNT stick with a fuse. Fire (a candle, a lit match, a burning thing, a hot
// toaster slot) lights the fuse; sparks crawl down it for FUSE seconds, then BANG: everything
// nearby gets a shove (capped, so the solver stays calm), fragile things break (balloons pop,
// popcorn bags burst, eggs fly and crack), small flames are blown out, other dynamite close by goes
// off a moment later, and a cloud of smoke rises. A tap pinches the fuse out, and so does ice, sand
// or water touching the stick anywhere (they also put out the spark itself, through the usual
// `state.lit` flag); it can be relit. Unlit, a tap does nothing.
// Hidden guide: let go roughly above a flame, it drops right onto it.
import RAPIER from '@dimforge/rapier2d-deterministic-compat';
import { Graphics, Sprite } from 'pixi.js';
import { alignOverHeat } from '../assists';
import { Entity, Game, OBJ_GROUPS, Vec, register } from '../game';
import { SAND, WATER } from '../fluid/pool';
import { hum, sfx } from '../sound';
import { heatAt } from '../systems';
import { partView, sprite } from '../view';

const W = 0.88, H = 0.3;
/** Seconds from lighting to bang. */
const FUSE = 3;
/** Blast radius; velocity change at the center and its cap (units/s); mass that gets the full shove. */
const R = 2.6, DV = 16, DV_MAX = 12, M_FULL = 1.2;
/** Fragile things this close break; other dynamite this close goes off after CHAIN seconds. */
const BREAK_R = 1.8, CHAIN = 0.3;
/** Fuse lights at this much heat at the fuse, or when the stick itself gets this warm. */
const LIGHT_HEAT = 150, LIGHT_T = 170;

/** Fuse: a quadratic curve from the stick's end (u = 0) to its tip (u = 1), in the stick's frame. */
const F0 = { x: 0.43, y: 0 }, F1 = { x: 0.6, y: 0.02 }, F2 = { x: 0.62, y: -0.17 };
function fuseAt(u: number): Vec {
  const a = (1 - u) * (1 - u), b = 2 * u * (1 - u), c = u * u;
  return { x: a * F0.x + b * F1.x + c * F2.x, y: a * F0.y + b * F1.y + c * F2.y };
}

register({
  kind: 'dynamite',
  gives: ['push', 'bang'],
  takes: ['fire', 'heat'],
  material: { heatRate: 0.5, sound: 'wood' },

  create(game, e, x, y) {
    e.state.lit ??= false;
    e.state.fuse ??= FUSE; // seconds of fuse left
    const c = RAPIER.ColliderDesc.roundCuboid(W / 2 - 0.06, H / 2 - 0.06, 0.05).setDensity(1.2).setFriction(0.7).setRestitution(0.1).setCollisionGroups(OBJ_GROUPS);
    const view = partView('dynamite', W, H);
    const cord = new Graphics();
    view.addChildAt(cord, 0);
    const spark = sprite('dynamite_spark', 0.24, 0.24);
    view.addChild(spark);
    e.rt.fuseG = cord;
    e.rt.spark = spark;
    const p = game.addPart(e, x, y, 0, [c], view);
    p.body.setAngularDamping(0.8);
  },

  released(game, e) { dropOnFlame(game, e); },

  update(game, e, dt) {
    const p = e.parts[0], s = e.state;
    if (e.rt.wasHeld && game.held !== p) dropOnFlame(game, e);
    e.rt.wasHeld = game.held === p;
    if (s.lit && wet(game, e)) {
      s.lit = false;
      const at = game.localToWorld(p, fuseAt(s.fuse / FUSE));
      game.fx('smoke', at.x, at.y - 0.1);
      sfx('sizzle', { ...at, strength: 0.5 });
    }
    if (s.lit) {
      s.fuse -= dt;
      const at = game.localToWorld(p, fuseAt(Math.max(0, s.fuse) / FUSE));
      hum(`fuse${e.id}`, 'fizz', { ...at, strength: 0.35 });
      e.rt.sparkT = (e.rt.sparkT ?? 0) - dt;
      if (e.rt.sparkT <= 0) { e.rt.sparkT = 0.12; game.fx('sparks', at.x, at.y); }
      if (s.fuse <= 0) explode(game, e);
      return;
    }
    // Forgiving: a flame anywhere near the fuse lights it, and so does a stick that got hot (a toaster slot).
    let hot = p.T > LIGHT_T;
    for (const u of [1, 0.5, 0]) {
      const q = game.localToWorld(p, fuseAt(u));
      if (heatAt(game, q.x, q.y, p) > LIGHT_HEAT) hot = true;
    }
    game.touching(p, ({ part }) => { if (part.burn > 0) hot = true; });
    if (hot) light(game, e);
  },

  emitters(game, e) {
    if (!e.state.lit) return [];
    // A small hot spark, so ice and sand find it (they put out what is `lit`) and a fuse touching it catches.
    const at = game.localToWorld(e.parts[0], fuseAt(Math.max(0, e.state.fuse) / FUSE));
    return [{ x: at.x, y: at.y, T: 400, r: 0.35, part: e.parts[0] }];
  },

  buildPoke(game, e, part, p) { this.poke!(game, e, part, p); },

  poke(game, e) {
    // Unlit, nothing: not even the shove other things get, so a slow press stays a press.
    if (!e.state.lit) return true;
    e.state.lit = false;
    const at = game.localToWorld(e.parts[0], fuseAt(e.state.fuse / FUSE));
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
      g.moveTo(F0.x, F0.y);
      for (let i = 1; i <= n; i++) { const q = fuseAt((u * i) / n); g.lineTo(q.x, q.y); }
      g.stroke({ width: 0.06, color: 0x2b2118, cap: 'round', join: 'round' });
      g.moveTo(F0.x, F0.y);
      for (let i = 1; i <= n; i++) { const q = fuseAt((u * i) / n); g.lineTo(q.x, q.y); }
      g.stroke({ width: 0.022, color: 0xc08457, cap: 'round', join: 'round' });
    }
    const sp = e.rt.spark as Sprite, at = fuseAt(u);
    sp.visible = s.lit;
    sp.position.set(at.x, at.y);
    sp.rotation = game.time * 9;
    sp.scale.set((0.24 / sp.texture.width) * (1 + 0.25 * Math.sin(game.time * 31 + e.id)));
  },
});

/** Ice, sand or water touches the stick (anywhere, not just the spark). */
function wet(game: Game, e: Entity) {
  let w = false;
  game.touching(e.parts[0], ({ entity }) => { if (entity.def.kind === 'ice') w = true; });
  return w || game.fluid.touched(SAND, e.parts[0]) > 0 || game.fluid.touched(WATER, e.parts[0]) > 0;
}

/** Hidden guide: let go roughly above a flame (a candle), the stick drops straight onto it. */
function dropOnFlame(game: Game, e: Entity) {
  if (alignOverHeat(game, e, 600, 1, [-0.1, 3])) e.parts[0].body.setAngvel(0, true);
}

function light(game: Game, e: Entity) {
  if (e.state.lit || e.state.fuse <= 0) return;
  e.state.lit = true;
  const at = game.localToWorld(e.parts[0], fuseAt(e.state.fuse / FUSE));
  sfx('whoosh', { ...at, strength: 0.6 });
  game.fx('sparks', at.x, at.y);
}

/** BANG. Shoves everything in R away from the stick, breaks fragile things, and leaves a cloud of smoke. */
function explode(game: Game, e: Entity) {
  const c = e.parts[0].body.translation(), center = { x: c.x, y: c.y };
  game.remove(e);
  sfx('bang', { ...center, strength: 1.3, pitch: 0.55 });
  sfx('rumble', { ...center, strength: 1, pitch: 0.8 });
  game.fx('bang', center.x, center.y);
  game.fx('bang', center.x, center.y - 0.3);
  game.fx('sparks', center.x, center.y);
  // A cloud of smoke: puffs spread wide and up, so it reads as a cloud rising (a smoke detector smells them, so game.random).
  for (let i = 0; i < 12; i++) game.fx('smoke', center.x + (game.random() - 0.5) * 1.6, center.y - game.random() * 1.1);
  const broken: Entity[] = [];
  for (const o of game.entities.values()) {
    let near = Infinity;
    for (const q of o.parts) {
      if (q.removed || q === game.held) continue;
      const t = q.body.translation();
      let dx = t.x - center.x, dy = t.y - center.y;
      const d = Math.hypot(dx, dy);
      near = Math.min(near, d);
      if (d >= R) continue;
      if (d < 0.05) { dx = 0; dy = -1; } else { dx /= d; dy /= d; }
      // Away from the stick and a bit upwards; heavy things get less of it.
      dy -= 0.35;
      const L = Math.hypot(dx, dy), dv = Math.min(DV_MAX, DV * (1 - d / R)), m = q.body.mass();
      const k = dv * Math.min(m, M_FULL) / L;
      q.body.applyImpulse({ x: dx * k, y: dy * k }, true);
      // A tumble for loose things; upright ones (a candle, the cactus) are shoved, not spun.
      if (!o.def.upright) q.body.applyTorqueImpulse(dx * 0.15 * Math.min(m, M_FULL) * dv / DV_MAX, true);
    }
    if (near >= R) continue;
    // Small flames are blown out.
    if (o.state.lit === true && o.def.kind !== 'dynamite') o.state.lit = false;
    // Other dynamite goes off right after.
    if (o.def.kind === 'dynamite' && o.state.fuse > 0) {
      o.state.fuse = Math.min(o.state.fuse, CHAIN + 0.1 * near);
      o.state.lit = true;
    }
    if (near < BREAK_R) broken.push(o);
  }
  for (const o of broken) if (!o.removed) o.def.squash?.(game, o);
}
