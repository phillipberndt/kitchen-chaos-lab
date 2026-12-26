// Light bulb: a loose glass bulb, no socket. It stands on its screw base, or lies about and rolls on its globe.
// Knocked (a marble rolling into it, a domino falling on it, a small drop) it flashes on and glows for a
// moment, the harder the brighter: a light source (lights() in systems.ts), so a solar car nearby
// drives a bit. A tap knocks it into a flash too. Hot (a candle under it), or in a beam of light (a
// flashlight, bounced off a mirror), it glows faintly. Hit hard (a fall of more than about 0.7
// units, a fast marble, a slammed book, a bowling ball, dynamite) it shatters with a loud pop (the
// clapper hears it) into sharp glass shards (see teacup.ts).
import RAPIER from '@dimforge/rapier2d-deterministic-compat';
import { Graphics, Sprite } from 'pixi.js';
import { Entity, Game, GRAVITY, OBJ_GROUPS, register, STEP, mass } from '../game';
import { sfx } from '../sound';
import { shine } from '../systems';
import { partView, sprite } from '../view';

const W = 0.4, H = 0.6;
/** The globe's middle (part frame) and radius. */
const GLOBE = { x: 0, y: -0.09, r: 0.18 };
/**
 * A jolt (its own change of velocity in one step: landing, or kicked by a marble) that breaks it (a fall
 * of about 0.7 units, a marble faster than 6 units/s), and one that makes it flash.
 */
const BREAK_V = 6, FLASH_V = 2;
/** Something heavier than HIT_MASS hitting it faster than HIT_V breaks it; slower (but a knock) makes it flash. */
const HIT_V = 5, HIT_MASS = 0.1;
/** A knock at speed v glows min(1, v / FULL_V); the glow fades out over GLOW_T seconds. */
const FULL_V = 3.5, GLOW_T = 1.6;
/** Light at full glow, and its reach. */
const STRENGTH = 0.9, REACH = 3;
/** Hot, from WARM_T, it glows faintly, at most WARM_GLOW. */
const WARM_T = 90, WARM_GLOW = 0.35;
/** In other light it glows LIT_K of that light, at most LIT_GLOW (under 1, so two bulbs don't light each other up). */
const LIT_K = 0.3, LIT_GLOW = 0.3;

register({
  kind: 'bulb',
  gives: ['light', 'sharp', 'shatter', 'sound'],
  takes: ['push', 'heat'],
  material: { heatRate: 0.5, sound: 'glass' },

  create(game, e, x, y) {
    e.state.glow ??= 0;
    const col = (c: RAPIER.ColliderDesc) => c.setDensity(0.8).setFriction(0.5).setRestitution(0.2).setCollisionGroups(OBJ_GROUPS);
    const view = partView('bulb', W, H);
    // Drawn 100 times larger and scaled down: a circle this small in world units comes out an octagon.
    const halo = new Graphics().circle(0, 0, 50).fill({ color: 0xffd43b, alpha: 0.25 });
    halo.scale.set(0.01);
    halo.position.set(GLOBE.x, GLOBE.y);
    view.addChildAt(halo, 0);
    const lit = sprite('bulb_lit', W, H);
    view.addChild(lit);
    e.rt.halo = halo;
    e.rt.lit = lit;
    game.addPart(e, x, y, 0, [
      col(RAPIER.ColliderDesc.ball(GLOBE.r).setTranslation(GLOBE.x, GLOBE.y)),
      col(RAPIER.ColliderDesc.roundCuboid(0.06, 0.08, 0.02).setTranslation(0, 0.18)),
    ], view);
  },

  update(game, e, dt) {
    const p = e.parts[0], s = e.state;
    s.glow = Math.max(0, s.glow - dt / GLOW_T);
    const v = p.body.linvel(), prev = e.rt.v ?? v;
    e.rt.v = { x: v.x, y: v.y };
    const c = game.localToWorld(p, GLOBE);
    e.rt.inLight = Math.min(LIT_GLOW, LIT_K * game.lights.reduce((sum, l) => (l.from === e ? sum : sum + l.strength * shine(game, l, c, e)), 0));
    if (game.held === p) return;
    const jolt = Math.hypot(v.x - prev.x, v.y - prev.y - GRAVITY * STEP);
    if (e.rt.smash || (jolt > BREAK_V && game.time - (e.rt.cushioned ?? -1) >= 0.1)) { shatter(game, e); return; }
    if (jolt > FLASH_V) flash(e, jolt);
  },

  /** Not idle while a flash fades. */
  idle: (game, e) => !(e.state.glow > 0),

  hit(game, e, _part, _at, speed, by) {
    const m = mass(by);
    if (m < HIT_MASS) return;
    if (speed > HIT_V) e.rt.smash = true;
    else flash(e, speed);
    void game;
  },

  poke(game, e) {
    flash(e, FULL_V);
    sfx('glass', { ...e.parts[0].body.translation(), strength: 0.3, pitch: 1.4 });
    void game;
    return true;
  },

  lights(game, e) {
    const g = glow(e);
    if (g < 0.02) return [];
    const c = game.localToWorld(e.parts[0], GLOBE);
    return [{ x: c.x, y: c.y, strength: STRENGTH * g, r: REACH, from: e }];
  },

  render(game, e) {
    const g = glow(e);
    (e.rt.lit as Sprite).alpha = Math.min(1, g * 1.5);
    (e.rt.halo as Graphics).alpha = g;
    void game;
  },

  // A slammed book, a bowling ball, dynamite: it shatters on its next step.
  squash(game, e) { e.rt.smash = true; void game; },
});

function flash(e: Entity, speed: number) { e.state.glow = Math.max(e.state.glow, Math.min(1, speed / FULL_V)); }

/** How brightly it glows now, 0..1: a knock's flash, warmth or light falling on it. */
function glow(e: Entity) {
  const p = e.parts[0];
  return Math.max(e.state.glow, e.rt.inLight ?? 0, Math.min(WARM_GLOW, Math.max(0, p.T - WARM_T) / 300));
}

function shatter(game: Game, e: Entity) {
  const p = e.parts[0], c = game.localToWorld(p, GLOBE), v = p.body.linvel(), T = p.T;
  const spots = [{ x: -0.1, y: -0.15 }, { x: 0.1, y: -0.15 }, { x: 0, y: -0.02 }, { x: -0.12, y: 0 }, { x: 0.12, y: 0.02 }]
    .map((q) => game.localToWorld(p, q));
  game.remove(e);
  game.fx('bang', c.x, c.y);
  sfx('balloon', { x: c.x, y: c.y, pitch: 1.3 });
  sfx('shatter', { x: c.x, y: c.y, pitch: 1.2 });
  spots.forEach((at, i) => {
    const sh = game.add('shard', at.x, at.y, { k: i % 3, look: 'glass' }), q = sh.parts[0];
    const dx = at.x - c.x, out = Math.abs(dx) < 0.05 ? (game.random() - 0.5) * 3 : Math.sign(dx) * (2 + game.random() * 2.5);
    q.T = T;
    q.body.setLinvel({ x: v.x * 0.3 + out, y: Math.min(0, v.y * -0.15) - 2 - game.random() * 2.5 }, true);
    q.body.setAngvel((game.random() - 0.5) * 24, true);
  });
}
