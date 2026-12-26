// Sponge: a light yellow kitchen sponge with a green scourer on top. Soft: it bounces nothing, and
// an egg, a teacup or a light bulb landing on it stays whole. Water that runs into it (a kitchen tap,
// a puddle it lies in) is soaked up, up to CAP particles: it gets heavier (on a seesaw or the scale
// it weighs) and darker the wetter it is. Squeezed (something heavy landing or lying on it, a slammed
// book, a rolling pin) or tapped while wet, it lets the water out of its sides again; landing hard it
// lets some out. Heat (a toaster, a space heater) dries it, steaming; wet, it doesn't burn.
import RAPIER from '@dimforge/rapier2d-deterministic-compat';
import type { Sprite } from 'pixi.js';
import { Entity, Game, OBJ_GROUPS, register, rot, weightOn } from '../game';
import { WATER } from '../fluid/pool';
import { sfx } from '../sound';
import { partView } from '../view';
import { cushion } from './ovenmitt';

const W = 0.6, H = 0.3;
/** Water particles it holds at most; what it lets out a second when squeezed. */
const CAP = 150, OUT = 240;
/** More than SQUEEZE mass units on it squeeze it; after a squeeze it soaks nothing for DRY_FOR s (the water it let out gets away). */
const SQUEEZE = 0.3, DRY_FOR = 1.5;
/** It lets out LAND of its water when it lands faster than LAND_V. Above HEAT_T °C it dries, DRY particles a second per 100 °C. */
const LAND_V = 5, LAND = 0.3, HEAT_T = 60, DRY = 10;
/** Where water touching it is taken from: its box, a particle radius and a bit more around it. */
const SOAK = { x: 0, y: 0, hx: W / 2 + 0.08, hy: H / 2 + 0.08 };

register({
  kind: 'sponge',
  gives: ['cushion', 'water'],
  takes: ['water', 'weight', 'squash', 'heat'],
  material: { flammable: { ignite: 300, burnTime: 4 }, heatRate: 0.5, sound: 'soft' },

  create(game, e, x, y) {
    const view = partView('sponge', W, H);
    e.rt.sprite = view.children[0];
    game.addPart(e, x, y, 0, [
      RAPIER.ColliderDesc.roundCuboid(W / 2 - 0.05, H / 2 - 0.05, 0.05).setDensity(0.4).setFriction(1.2)
        .setRestitution(0).setRestitutionCombineRule(RAPIER.CoefficientCombineRule.Min).setCollisionGroups(OBJ_GROUPS),
    ], view);
    e.rt.water = 0;
    e.rt.out = 0;
  },

  update(game, e, dt) {
    const p = e.parts[0], b = p.body, held = game.held === p;
    cushion(game, e, [p], { x: W / 2 + 0.4, y: H / 2 + 0.5 });
    const v = b.linvel(), prev = e.rt.v ?? v;
    e.rt.v = { x: v.x, y: v.y };
    if (!held && Math.hypot(v.x - prev.x, v.y - prev.y) > LAND_V) squeeze(game, e, LAND);
    if (!held && weight(game, e) > SQUEEZE) squeeze(game, e, 1, false);
    // Wet, it can't get hotter than boiling water (so it doesn't burn); hot, it dries.
    if (e.rt.water > 0) {
      p.T = Math.min(p.T, 100);
      if (p.T > HEAT_T) {
        e.rt.water = Math.max(0, e.rt.water - DRY * (p.T / 100) * dt);
        if (game.random() < dt * 3) { const t = b.translation(); game.fx('steam', t.x, t.y - 0.2); }
      }
    }
    // Letting water out of its sides, alternately, moving out of it; or soaking up what touches it.
    if (e.rt.out >= 1) {
      for (e.rt.drip = (e.rt.drip ?? 0) + OUT * dt; e.rt.drip >= 1 && e.rt.out >= 1 && e.rt.water >= 1; e.rt.drip--) {
        const side = e.rt.side = -(e.rt.side ?? 1), a = b.rotation();
        const at = game.localToWorld(p, { x: side * (W / 2 + 0.07), y: (game.random() - 0.5) * (H - 0.1) }), d = rot(a, { x: side * 1.2, y: 0 });
        game.fluid.emit(WATER, at.x, at.y, v.x + d.x, v.y + d.y);
        e.rt.out--; e.rt.water--;
      }
      if (e.rt.water < 1) e.rt.out = 0;
    } else if (!held && game.time > (e.rt.dryUntil ?? -1) && e.rt.water < CAP && game.fluid.touched(WATER, p)) {
      e.rt.water += game.fluid.remove(WATER, p, SOAK, Math.floor(CAP - e.rt.water));
    }
    const m = Math.round(e.rt.water) * game.fluid.mass[WATER];
    if (m !== (e.rt.mass ?? 0)) { e.rt.mass = m; b.setAdditionalMass(m, true); }
  },

  /** Not idle while heat dries it (its water goes, it steams). */
  idle: (game, e) => !(e.rt.water > 0 && e.parts[0].T > HEAT_T),

  squash(game, e) { squeeze(game, e, 1); },

  poke(game, e) { squeeze(game, e, 1); return true; },

  buildPoke(game, e) { e.rt.squeezed = performance.now(); sfx('soft', { ...e.parts[0].body.translation(), strength: 0.3 }); },

  render(game, e) {
    // Squeezed: flatter for a moment (performance.now(), as build mode has no clock); wetter: darker.
    const k = Math.max(0, 1 - (performance.now() - (e.rt.squeezed ?? -1e9)) / 200), sy = 1 - 0.35 * k;
    const sp = e.rt.sprite as Sprite, wet = Math.min(1, (e.rt.water ?? 0) / CAP), c = Math.round(255 - 110 * wet);
    sp.scale.set((W / sp.texture.width) * (1 + 0.1 * k), (H / sp.texture.height) * sy);
    sp.position.set(0, (H / 2) * (1 - sy));
    sp.tint = (c << 16) | (c << 8) | Math.round(255 - 150 * wet);
    void game;
    return k > 0;
  },
});

/**
 * Squeezes it: it lets `share` of its water out over the next steps and soaks nothing for DRY_FOR s.
 * `once`: a squeeze that happens now (a squelch), not a weight lying on it.
 */
function squeeze(game: Game, e: Entity, share: number, once = true) {
  e.rt.dryUntil = game.time + DRY_FOR;
  if (!once) { e.rt.squeezed = performance.now(); if (e.rt.water >= 1) e.rt.out = e.rt.water; return; }
  e.rt.squeezed = performance.now();
  if (e.rt.water >= 1) e.rt.out = Math.max(e.rt.out, Math.ceil(e.rt.water * share));
  if (game.time - (e.rt.squelchT ?? -1) < 0.15) return;
  e.rt.squelchT = game.time;
  const t = e.parts[0].body.translation();
  sfx(e.rt.water >= 1 ? 'splat' : 'soft', { x: t.x, y: t.y, strength: 0.4, pitch: 1.3 });
}

/** The weight resting on its top, in mass units (as the rubber duck). */
function weight(game: Game, e: Entity) {
  const p = e.parts[0];
  return weightOn(game, [p.body.collider(0)], rot(p.body.rotation(), { x: 0, y: -1 }));
}
