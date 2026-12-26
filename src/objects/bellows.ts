// Fireplace bellows: two wooden boards with leather between them and a brass nozzle. Squashed
// (something lands on it, a slammed book, a hit on its back end, a tap) it puffs a short strong
// gust out of its nozzle: candles go out, balloons, paper planes and pinwheels get blown along, a
// domino topples. A burning thing in the gust flares up and the gust carries its heat on (paper
// beyond it catches).
// Then it springs open again, slowly; half open it puffs weaker. A weight left on it keeps it shut.
// Wood and leather: it burns.
import RAPIER from '@dimforge/rapier2d-deterministic-compat';
import type { Sprite } from 'pixi.js';
import { Entity, Game, OBJ_GROUPS, Part, register, rot, Wind, weightOn } from '../game';
import { sfx } from '../sound';
import { fireAhead } from '../systems';
import { partView, tex } from '../view';

/** Sprite box; the boards' part open and shut (its bottom stays put); the nozzle's mouth (part frame). */
const W = 1.3, H = 0.5, BODY_W = 0.96, BODY_X = -0.15, SHUT = 0.24;
const MOUTH = { x: 0.65, y: 0.13 };
/** The gust: seconds, strength, reach, width; it leans up this much (radians). */
const PUFF = 0.3, PUSH = 55, REACH = 3.2, WIDE = 0.7, LEAN = 0.25;
/** Seconds to spring open again; something lands on it faster than LAND units/s, or more than SIT mass units rest on it. */
const OPEN = 2.5, LAND = 1.5, SIT = 0.5;
/** It puffs only when at least this open. A burning part up to FLARE along the gust flares for FLARE_T s: hot air (°C) out of it TONGUE units along. */
const MIN_OPEN = 0.3, FLARE = 1.2, FLARE_T = 1.5, HOT = 900, TONGUE = 2;

register({
  kind: 'bellows',
  gives: ['wind', 'push'],
  takes: ['push', 'weight', 'fire'],
  material: { flammable: { ignite: 320, burnTime: 10 }, heatRate: 0.2, sound: 'wood' },

  create(game, e, x, y) {
    e.state.open ??= 1;
    e.state.puff ??= 0;
    e.state.amt ??= 1;
    e.state.flare ??= 0;
    const view = partView('bellows', W, H);
    e.rt.sprite = view.children[0];
    const body = RAPIER.ColliderDesc.roundCuboid(BODY_W / 2 - 0.05, H / 2 - 0.05, 0.05).setTranslation(BODY_X, 0)
      .setDensity(0.7).setFriction(0.8).setRestitution(0.05).setCollisionGroups(OBJ_GROUPS);
    const nozzle = RAPIER.ColliderDesc.roundCuboid(0.14, 0.04, 0.03).setTranslation(0.48, 0.13)
      .setDensity(1).setFriction(0.6).setCollisionGroups(OBJ_GROUPS);
    const p = game.addPart(e, x, y, 0, [body, nozzle], view);
    p.body.setAngularDamping(1);
    shape(e);
  },

  update(game, e, dt) {
    const s = e.state;
    s.puff = Math.max(0, s.puff - dt);
    s.flare = Math.max(0, s.flare - dt);
    if (s.puff > 0) fan(game, e);
    if (s.puff > 0) s.open = Math.max(0, s.open - dt / PUFF);
    else if (weight(game, e) > SIT) { if (s.open >= MIN_OPEN && game.held !== e.parts[0]) squeeze(game, e); }
    else s.open = Math.min(1, s.open + dt / OPEN);
    shape(e);
  },

  /** Not idle while it puffs, a fire flares, or it springs open again (a weight keeps it shut). */
  idle: (game, e) => {
    const s = e.state;
    return !(s.puff > 0) && !(s.flare > 0) && (weight(game, e) > SIT ? s.open < MIN_OPEN : s.open >= 1);
  },

  hit(game, e, part, at, speed) {
    // From above (not from below, what it lands on, or at the nozzle end), or into its back end
    // (a Newton's cradle ball).
    const l = game.worldToLocal(part, at);
    if (speed > LAND && l.x < BODY_X + BODY_W / 2 && (l.y < 0 || l.x < BODY_X - BODY_W / 2 + 0.1)) squeeze(game, e);
  },

  squash(game, e) { squeeze(game, e); },

  poke(game, e) {
    if (e.state.open < MIN_OPEN || e.state.puff > 0) return false;
    squeeze(game, e);
    return true;
  },

  winds(game, e) {
    const s = e.state;
    if (s.puff <= 0 && s.flare <= 0) return [];
    const p = e.parts[0], m = game.localToWorld(p, MOUTH), d = rot(p.body.rotation() - LEAN, { x: 1, y: 0 });
    const strength = PUSH * s.amt * (0.4 + 0.6 * s.puff / PUFF);
    const out: Wind[] = s.puff > 0 ? [{ x: m.x, y: m.y, dx: d.x, dy: d.y, len: REACH * (0.5 + 0.5 * s.amt), width: WIDE, strength, from: e }] : [];
    // A fanned fire flares: a tongue of hot air out of it, along the gust, for a moment.
    const f = e.rt.fire as Part | undefined;
    if (s.flare > 0 && f && !f.removed && f.burn > 0) {
      const t = f.body.translation();
      out.push({ x: t.x, y: t.y, dx: d.x, dy: d.y, len: TONGUE, width: 0.6, strength: 2.5, hot: HOT });
    }
    return out;
  },

  render(game, e) {
    const s = e.state, name = s.open > 0.7 ? 'bellows' : s.open > 0.35 ? 'bellows_half' : 'bellows_shut';
    if (e.rt.shown !== name) { (e.rt.sprite as Sprite).texture = tex(name); e.rt.shown = name; }
    void game;
  },
});

/** Its boards' collider follows how open it is, bottom fixed. */
function shape(e: Entity) {
  const h = SHUT + (H - SHUT) * e.state.open;
  if (e.rt.h === h) return;
  e.rt.h = h;
  const c = e.parts[0].body.collider(0);
  c.setHalfExtents({ x: BODY_W / 2 - 0.05, y: h / 2 - 0.05 });
  c.setTranslationWrtParent({ x: BODY_X, y: H / 2 - h / 2 });
}

/** Open enough, it is squeezed shut: the gust, a whoomph, a little recoil. */
function squeeze(game: Game, e: Entity) {
  const s = e.state, p = e.parts[0];
  if (s.open < MIN_OPEN || s.puff > 0) return;
  s.puff = PUFF;
  s.amt = s.open;
  const m = game.localToWorld(p, MOUTH), d = rot(p.body.rotation(), { x: 1, y: 0 });
  sfx('puff', { x: m.x, y: m.y, pitch: 0.55 + 0.1 * game.random(), strength: s.amt });
  sfx('whoosh', { x: m.x, y: m.y, pitch: 0.5, strength: 0.4 * s.amt });
  game.fx('steam', m.x + d.x * 0.25, m.y + d.y * 0.25);
  const k = p.body.mass() * 0.8 * s.amt;
  p.body.applyImpulse({ x: -d.x * k, y: -d.y * k * 0.3 }, true);
}

/** A burning thing close in front of the nozzle flares up. */
function fan(game: Game, e: Entity) {
  const p = e.parts[0], m = game.localToWorld(p, MOUTH), d = rot(p.body.rotation() - LEAN, { x: 1, y: 0 });
  const f = fireAhead(game, e, m, d, FLARE, 0.6);
  if (!f) return;
  const t = f.body.translation();
  if (e.state.flare <= 0) { sfx('whoosh', { x: t.x, y: t.y, pitch: 0.7 }); game.fx('sparks', t.x, t.y - 0.2); }
  e.state.flare = FLARE_T;
  e.rt.fire = f;
}

/** The weight resting on its top, in mass units: the contact impulses of the last step. */
function weight(game: Game, e: Entity) {
  const p = e.parts[0];
  return weightOn(game, [p.body.collider(0)], rot(p.body.rotation(), { x: 0, y: -1 }));
}
