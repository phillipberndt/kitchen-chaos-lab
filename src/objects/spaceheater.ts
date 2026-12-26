// Space heater: a stout floor heater seen from the front, its grille of heating bars facing out.
// It comes switched on and a tap toggles it. Running, the bars warm up to a red-orange glow over a
// second or two (ticking as the metal expands) and it is a strong heat source: red-hot right at its
// grille and on its top, warm to about a unit beside it and far above it, where the hot air rises.
// So it melts ice, pops popcorn, bursts a lighter, lights paper or a candle close by, softens and
// pops balloons, lifts balloons and kites on its hot air, and its glow drives a solar car a bit.
// Switched off it cools down again just as slowly.
import RAPIER from '@dimforge/rapier2d-deterministic-compat';
import { Graphics, Sprite } from 'pixi.js';
import { AMBIENT, Entity, Game, OBJ_GROUPS, register } from '../game';
import { sfx } from '../sound';
import { partView, sprite } from '../view';
import { towards } from '../systems';

const W = 1.0, H = 1.2;
/** The grille's middle (body-local), where the heat comes from. */
const GRILLE = { x: 0, y: -0.05 };
/** Temperature of its bars running; how fast they warm up and cool down (1/s). */
const HOT = 600, WARM = 1.2;
/** Heat: red-hot right at the grille (CORE), and a broad warm reach around and above it (REACH). */
const CORE_R = 1.0, REACH_T = 300, REACH_R = 2.8;
/** Hot-air shimmer streaks drawn above it. */
const STREAKS = 4;

register({
  kind: 'spaceheater',
  gives: ['heat', 'light', 'lift'],
  takes: ['switch'],
  appliance: true,
  upright: true,
  material: { metal: true, heatRate: 0.3 },

  create(game, e, x, y) {
    const box = (hx: number, hy: number, cx: number, cy: number, d: number) =>
      RAPIER.ColliderDesc.roundCuboid(hx - 0.04, hy - 0.04, 0.04).setTranslation(cx, cy).setDensity(d).setFriction(0.8).setCollisionGroups(OBJ_GROUPS);
    const view = partView('spaceheater', W, H);
    const glow = sprite('spaceheater_glow', W, H);
    view.addChild(glow);
    e.rt.glow = glow;
    // Heavy feet, so it stands its ground.
    game.addPart(e, x, y, 0, [box(0.47, 0.5, 0, -0.04, 1.2), box(0.42, 0.07, 0, 0.53, 6)], view);
    const air = new Graphics();
    air.zIndex = 1;
    e.view.addChild(air);
    e.rt.air = air;
    e.state.on ??= true;
  },

  buildPoke(game, e, part, p) { this.poke!(game, e, part, p); },

  poke(game, e) {
    e.state.on = !e.state.on;
    sfx('switch', { ...e.parts[0].body.translation(), pitch: e.state.on ? 1.15 : 0.85 });
    void game;
    return true;
  },

  update(game, e, dt) {
    const p = e.parts[0], target = e.state.on ? HOT : AMBIENT;
    p.T = towards(p.T, target, Math.min(1, WARM * dt));
    // The bars tick now and then while they warm up or cool down.
    if (Math.abs(target - p.T) > 40 && game.random() < dt * 3) sfx('tick', { ...p.body.translation(), strength: 0.15, pitch: 1.8 + game.random() * 0.4 });
  },

  /** Not idle while on (its bars glow and shimmer). */
  idle: (game, e) => !e.state.on,

  emitters(game, e) {
    const p = e.parts[0], k = glowOf(e);
    if (k <= 0) return [];
    const c = game.localToWorld(p, GRILLE);
    return [
      { x: c.x, y: c.y, T: p.T, r: CORE_R, part: p },
      { x: c.x, y: c.y, T: AMBIENT + (REACH_T - AMBIENT) * k, r: REACH_R, part: p },
    ];
  },

  lights(game, e) {
    const k = glowOf(e);
    if (k < 0.2) return [];
    const c = game.localToWorld(e.parts[0], GRILLE);
    return [{ x: c.x, y: c.y, strength: 0.5 * k, r: 2, from: e }];
  },

  render(game, e) {
    const k = glowOf(e);
    (e.rt.glow as Sprite).alpha = k * (0.9 + 0.1 * Math.sin(game.time * 7 + e.id));
    drawAir(game, e, k);
  },
});

/** How far the bars have warmed up, 0 (cold) to 1 (glowing). */
function glowOf(e: Entity) {
  return Math.min(1, Math.max(0, (e.parts[0].T - AMBIENT - 10) / (HOT - AMBIENT - 60)));
}

/** Wavy streaks rising off its top while it is hot, so the hot air shows. */
function drawAir(game: Game, e: Entity, k: number) {
  const g = e.rt.air as Graphics;
  g.clear();
  if (k < 0.1) return;
  const top = game.localToWorld(e.parts[0], { x: 0, y: -H / 2 });
  for (let i = 0; i < STREAKS; i++) {
    const u = (game.time * 0.5 + i / STREAKS) % 1, rise = 0.1 + u * 2;
    const side = (i / (STREAKS - 1) - 0.5) * 0.7;
    const alpha = 0.5 * k * Math.min(1, u * 5) * (1 - u);
    for (let j = 0; j <= 4; j++) {
      const y = top.y - rise - j * 0.1, x = top.x + side + 0.04 * Math.sin(j * 1.7 + game.time * 6 + i);
      if (j === 0) g.moveTo(x, y); else g.lineTo(x, y);
    }
    g.stroke({ width: 0.045, color: 0xffa94d, alpha, cap: 'round', join: 'round' });
  }
}
