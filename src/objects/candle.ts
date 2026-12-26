// Candle: a flame that heats and lights what's above it, and glows (light). Wind blows it out; fire relights it.
import RAPIER from '@dimforge/rapier2d-deterministic-compat';
import { OBJ_GROUPS, register } from '../game';
import { sfx } from '../sound';
import { heatAt } from '../systems';
import { partView, sprite } from '../view';

const FLAME = { x: 0, y: -0.45 };

register({
  kind: 'candle',
  gives: ['fire', 'heat'],
  takes: ['wind', 'fire'],
  material: { heatRate: 0.3 },
  upright: true,

  create(game, e, x, y) {
    const holder = RAPIER.ColliderDesc.cuboid(0.24, 0.07).setTranslation(0, 0.42).setDensity(2).setFriction(0.8).setCollisionGroups(OBJ_GROUPS);
    const wax = RAPIER.ColliderDesc.cuboid(0.12, 0.33).setTranslation(0, 0.05).setDensity(1).setFriction(0.8).setCollisionGroups(OBJ_GROUPS);
    const view = partView('candle', 0.5, 1.0);
    const flame = sprite('flame', 0.3, 0.45, 0, -0.5);
    (flame as any).isFlame = true;
    view.addChild(flame);
    e.rt.flame = flame;
    game.addPart(e, x, y, 0, [holder, wax], view);
    e.state.lit ??= true;
  },

  update(game, e) {
    const p = e.parts[0];
    const f = game.localToWorld(p, FLAME);
    if (e.state.lit && game.windAt(f) > 3) e.state.lit = false;
    if (!e.state.lit && heatAt(game, f.x, f.y, p) > 250) e.state.lit = true;
    // Whatever lit it or put it out (a tap, wind, ice, soda foam): whoosh or puff.
    if (e.rt.wasLit !== undefined && e.rt.wasLit !== e.state.lit && game.time - (e.rt.flipped ?? -1) > 0.3) {
      sfx(e.state.lit ? 'whoosh' : 'puff', f);
      e.rt.flipped = game.time;
    }
    e.rt.wasLit = e.state.lit;
  },

  emitters(game, e) {
    if (!e.state.lit) return [];
    const f = game.localToWorld(e.parts[0], FLAME);
    return [{ x: f.x, y: f.y, T: 700, r: 0.9, part: e.parts[0] }];
  },

  lights(game, e) {
    if (!e.state.lit) return [];
    const f = game.localToWorld(e.parts[0], FLAME);
    return [{ x: f.x, y: f.y, strength: 0.6, r: 2.5, from: e }];
  },

  buildPoke(game, e, part, p) { this.poke!(game, e, part, p); },

  poke(game, e) {
    e.state.lit = !e.state.lit; // tap to blow out / relight
    void game;
    return true;
  },

  render(game, e) {
    const fl = e.rt.flame;
    fl.visible = e.state.lit;
    fl.scale.y = fl.scale.x * (1 + 0.12 * Math.sin(game.time * 21 + e.id));
  },
});
