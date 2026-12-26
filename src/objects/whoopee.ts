// Whoopee cushion: a rubber cushion full of air with a neck at one end. Something landing on it,
// something heavy set down on it (a book), a squash or a tap lets the air out: a short gust out of
// its neck (blows light things away, blows out a candle, scoots the cushion back) and a long loud
// raspberry (the clapper hears it). It goes flat, then slowly fills up again before it can go
// again; something heavy left on it keeps it flat. Air-filled: wind pushes it, over a hot toaster
// or a candle a full one rises a bit, and too much heat or anything sharp (a cactus, scissors, a
// shard) bursts it with a bang for good. Rubber: it burns.
import RAPIER from '@dimforge/rapier2d-deterministic-compat';
import type { Sprite } from 'pixi.js';
import { Entity, Game, OBJ_GROUPS, register, rot, weightOn } from '../game';
import { sfx } from '../sound';
import { partView, tex } from '../view';

/** Sprite box; the body inflated and flat (its bottom stays put); the neck's mouth (part frame). */
const W = 0.9, H = 0.34, BODY_W = 0.74, BODY_X = -0.07, FLAT = 0.1;
const MOUTH = { x: 0.43, y: 0.12 };
/** The gust out of the neck: seconds, strength, reach; it leans up this much (radians). */
const PUFF = 0.35, PUSH = 30, REACH = 2.6, LEAN = 0.25;
/** Seconds to fill up again; something lands on it faster than LAND units/s, or more than SIT mass units rest on it. */
const REFILL = 3, LAND = 1.5, SIT = 0.5;
/** Full, it falls at this share of gravity (air-filled rubber), so heat under it lifts it. */
const FLOAT = 0.7;
/** Above SOFT_T °C the rubber softens; it bursts after SOFT_DOSE degree-seconds above it. */
const SOFT_T = 70, SOFT_DOSE = 40;

register({
  kind: 'whoopee',
  gives: ['wind', 'sound', 'push'],
  takes: ['push', 'weight', 'sharp', 'heat'],
  material: { airFilled: true, flammable: { ignite: 300, burnTime: 4 }, heatRate: 0.4, sound: 'soft' },

  create(game, e, x, y) {
    e.state.air ??= 1;
    e.state.puff ??= 0;
    e.state.soft ??= 0;
    const view = partView('whoopee', W, H);
    e.rt.sprite = view.children[0];
    const c = RAPIER.ColliderDesc.roundCuboid(BODY_W / 2 - 0.06, H / 2 - 0.06, 0.06).setTranslation(BODY_X, 0)
      .setDensity(0.6).setFriction(0.9).setRestitution(0.1).setCollisionGroups(OBJ_GROUPS);
    const p = game.addPart(e, x, y, 0, [c], view);
    p.body.setAngularDamping(1);
    shape(e);
  },

  update(game, e, dt) {
    const s = e.state, p = e.parts[0];
    s.puff = Math.max(0, s.puff - dt);
    if (s.torn) return;
    s.soft += dt * Math.max(0, p.T - SOFT_T) / SOFT_DOSE;
    let sharp = false;
    game.touching(p, ({ entity }) => { if (entity.def.material.sharp) sharp = true; });
    if (sharp || s.soft >= 1) { burst(game, e); return; }
    const w = weight(game, e);
    if (s.puff > 0) s.air = Math.max(0, s.air - dt / PUFF);
    else if (s.air >= 1 && w > SIT && game.held !== p) letGo(game, e);
    else if (w <= SIT) s.air = Math.min(1, s.air + dt / REFILL);
    shape(e);
    p.body.setGravityScale(FLOAT + (1 - FLOAT) * (1 - s.air), false);
  },

  /** Not idle while it fills up again (unless a weight keeps it flat), or heat softens it towards bursting. */
  idle: (game, e) => e.state.torn || ((e.state.air >= 1 || weight(game, e) > SIT) && e.parts[0].T <= SOFT_T),

  hit(game, e, part, at, speed) {
    // From above or the side, not from below (what it lands on).
    if (speed > LAND && game.worldToLocal(part, at).y < H / 2 - 0.05) letGo(game, e);
  },

  squash(game, e) { letGo(game, e); },

  poke(game, e) {
    if (e.state.torn || e.state.air < 1) return false;
    letGo(game, e);
    return true;
  },

  winds(game, e) {
    const s = e.state;
    if (s.puff <= 0) return [];
    const p = e.parts[0], m = game.localToWorld(p, MOUTH), d = rot(p.body.rotation() - LEAN, { x: 1, y: 0 });
    return [{ x: m.x, y: m.y, dx: d.x, dy: d.y, len: REACH * (s.torn ? 1.5 : 1), width: 0.35, strength: PUSH * (0.4 + 0.6 * s.puff / PUFF), from: e }];
  },

  render(game, e) {
    const s = e.state, name = s.torn ? 'whoopee_torn' : s.air > 0.7 ? 'whoopee' : s.air > 0.3 ? 'whoopee_half' : 'whoopee_flat';
    if (e.rt.shown !== name) { (e.rt.sprite as Sprite).texture = tex(name); e.rt.shown = name; }
    void game;
  },
});

/** Its collider follows how full it is, bottom fixed. */
function shape(e: Entity) {
  const s = e.state, h = FLAT + (H - FLAT) * (s.torn ? 0 : s.air);
  if (e.rt.h === h) return;
  e.rt.h = h;
  const c = e.parts[0].body.collider(0), r = Math.min(0.06, h / 2 - 0.01);
  c.setRoundRadius(r);
  c.setHalfExtents({ x: BODY_W / 2 - r, y: h / 2 - r });
  c.setTranslationWrtParent({ x: BODY_X, y: H / 2 - h / 2 });
}

/** Full, it lets its air out: the gust, the raspberry, a little recoil. */
function letGo(game: Game, e: Entity) {
  const s = e.state, p = e.parts[0];
  if (s.torn || s.air < 1 || s.puff > 0) return;
  s.puff = PUFF;
  const m = game.localToWorld(p, MOUTH), d = rot(p.body.rotation() - LEAN, { x: 1, y: 0 });
  sfx('raspberry', { x: m.x, y: m.y, pitch: 0.9 + 0.2 * game.random() });
  game.fx('steam', m.x + d.x * 0.2, m.y + d.y * 0.2);
  const k = p.body.mass() * 1.5;
  p.body.applyImpulse({ x: -d.x * k, y: -d.y * k * 0.3 }, true);
}

/** Torn for good: a bang, one last gust, flat. */
function burst(game: Game, e: Entity) {
  const s = e.state, p = e.parts[0], c = p.body.translation();
  s.torn = true;
  s.puff = s.air > 0.3 ? PUFF : 0;
  s.air = 0;
  shape(e);
  p.body.setGravityScale(1, true);
  sfx('balloon', { x: c.x, y: c.y });
  game.fx('steam', c.x, c.y);
}

/** The weight resting on its top, in mass units: the contact impulses of the last step. */
function weight(game: Game, e: Entity) {
  const p = e.parts[0];
  return weightOn(game, [p.body.collider(0)], rot(p.body.rotation(), { x: 0, y: -1 }));
}
