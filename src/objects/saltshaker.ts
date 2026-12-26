// Salt shaker: a glass shaker with a steel cap, full of salt. Tipped past level (knocked over by a
// toppling domino, lying, upside down, carried upside down) it sprinkles salt out of its cap, the
// more the further it is over, and in bursts when shaken (carried fast, or a tap); the glass shows
// how much is left. The grains are cheap particles: they fall, land and lie on what they hit (and
// ride along with it) for a few seconds. Salt landing on ice melts it: each grain takes a bite as it
// dissolves, so a salted cube shrinks fast at room temperature and is gone. Salt pouring into an
// open soda bottle's neck fizzes it up until it spurts. Elsewhere salt just lies there. Lying it rolls a little (slides, as the rolling pin). Glass: a hard landing (a fall of
// over a unit) or a slammed book breaks it into sharp shards, the salt bursts out and the cap is
// left. Its steel cap is metal: the magnet pulls it. A tap tips it over away from the finger, a tap while building turns it a quarter round.
import RAPIER from '@dimforge/rapier2d-deterministic-compat';
import { Container, Graphics, Sprite } from 'pixi.js';
import { turnEntity } from '../assists';
import { settle } from '../build';
import { Entity, Game, GRAVITY, OBJ_GROUPS, Part, Vec, register, rot, wrap } from '../game';
import { MOUTH as SODA_MOUTH } from './soda';
import { hum, sfx } from '../sound';
import { sprite } from '../view';

/** Half width and height; where the salt comes out (local, the cap's top). */
const HX = 0.18, HY = 0.36, HOLES = { x: 0, y: -0.36 };
/** Grains a full shaker holds. */
const FULL = 120;
/** Grains per second: tipped just past level, more per unit of how far over it is (upside down: both), and shaken. */
const POUR = 10, POUR_OVER = 35, SHAKE = 40;
/** It pours once its cap points lower than this (up vector's y; 0: lying level). */
const POURS_AT = -0.15;
/** Carried faster than this (units/s), it is shaken; a tap shakes out SHAKE_TAP grains. */
const SHAKE_V = 3, SHAKE_TAP = 8;
/** Grains in the air and lying about at most; seconds a landed grain lies before it is gone (the last FADE fading). */
const MAX_GRAINS = 160, LIE = 5, FADE = 1;
/** A grain on ice dissolves in DISSOLVE s, melting this much of the cube's size (1 = full). */
const DISSOLVE = 1.2, MELT = 0.022;
/** Fizz one grain falling into an open soda bottle adds (soda.ts: past 0.3 an open bottle spurts). */
const SALT_FIZZ = 0.04;
/** Grains falling past an open soda bottle's mouth this close beside it go in (sprinkled salt is sloppy). */
const MOUTH_R = 0.3;
/** Falling speed that breaks it when it lands (a fall of about 1.2 units), as the teacup. */
const BREAK_V = 7;
/** Pushed on its upper half harder than PUSH (impulse per step), it tips over turning at TIP_W rad/s, as the paint can. */
const PUSH = 0.005, TIP_W = 3.5;
/** Friction standing and lying (lying it slides on along, as if rolling). */
const GRIP = 0.7, SLIDE = 0.3;

/** A grain of salt; `on`: where it landed (local to that part), `ice`: seconds it has been dissolving there, the cube's size then `size`. */
interface Grain { x: number; y: number; vx: number; vy: number; age: number; on?: { e: Entity; part: Part | null; l: Vec; size?: number }; ice?: number }

register({
  kind: 'saltshaker',
  gives: ['salt', 'sharp'],
  takes: ['push', 'roll', 'weight', 'metal'],
  // The steel cap: the magnet pulls it (broken, the cap alone).
  material: { metal: true, heatRate: 0.4, sound: 'glass' },

  create(game, e, x, y) {
    e.state.salt ??= FULL;
    e.state.broken ??= false;
    e.rt.grains = [] as Grain[];
    e.rt.g = new Graphics();
    const view = new Container();
    const p = game.addPart(e, x, y, 0, [], view);
    if (e.state.broken) capOnly(game, e, p);
    else {
      game.world.createCollider(RAPIER.ColliderDesc.roundCuboid(HX - 0.04, 0.25, 0.03).setTranslation(0, 0.07).setDensity(1.6).setFriction(GRIP).setRestitution(0.1).setCollisionGroups(OBJ_GROUPS), p.body);
      game.world.createCollider(RAPIER.ColliderDesc.roundCuboid(0.13, 0.065, 0.03).setTranslation(0, -0.255).setDensity(1.6).setFriction(GRIP).setRestitution(0.1).setCollisionGroups(OBJ_GROUPS), p.body);
      view.addChild(sprite('saltshaker', 2 * HX, 2 * HY));
      // The salt in the glass, shrinking from the bottom up as it runs out (render()).
      e.rt.salt = view.addChild(sprite('saltshaker_salt', 0.24, 0.35));
    }
    e.view.addChild(e.rt.g);
    e.view.zIndex = 3;
  },

  update(game, e, dt) {
    const p = e.parts[0], b = p.body, s = e.state;
    grains(game, e, dt);
    if (s.broken || p.removed) return;
    const held = game.held === p, v = b.linvel(), prev: Vec = e.rt.v ?? v;
    e.rt.v = { x: v.x, y: v.y };
    // A landing: it was falling fast and stopped (skidding on along the floor or not).
    const speed = Math.hypot(v.x, v.y);
    if (!held && (e.rt.squashed || (prev.y > BREAK_V && prev.y - v.y > BREAK_V * 0.5))) { shatter(game, e); return; }
    const a = wrap(b.rotation()), up = rot(a, { x: 0, y: -1 });
    // Standing, something pushing on its upper half tips it over away from it.
    const side = !held && Math.abs(a) < 0.8 ? pushed(game, p) : 0;
    if (side) { e.rt.tip = side; e.rt.tipUntil = game.time + 0.6; }
    if (e.rt.tip && game.time < e.rt.tipUntil && b.angvel() * e.rt.tip < TIP_W && Math.abs(a) < 1.2) tip(p, e.rt.tip);
    // Lying, it slides on along, as if rolling.
    const lying = Math.abs(up.x) > 0.8;
    if (lying !== e.rt.lying) { e.rt.lying = lying; for (let i = 0; i < b.numColliders(); i++) b.collider(i).setFriction(lying ? SLIDE : GRIP); }
    if (lying && Math.abs(v.x) > 0.3) hum(`salt-roll:${e.id}`, 'roll', { ...b.translation(), strength: Math.min(0.3, Math.abs(v.x) / 8), pitch: 1.6 });
    // Over past level, it pours; shaken, more.
    if (up.y > POURS_AT && s.salt > 0) {
      e.rt.due = (e.rt.due ?? 0) + dt * (POUR + POUR_OVER * Math.max(0, up.y) + (held && speed > SHAKE_V ? SHAKE : 0));
      for (; e.rt.due >= 1 && s.salt > 0; e.rt.due--) sprinkle(game, e, 0.4);
      hum(`salt:${e.id}`, 'trickle', { ...game.localToWorld(p, HOLES), strength: 0.15, pitch: 1.8 });
    }
  },

  /** Not idle while grains fall, lie or dissolve, nor while it lies tipped over pouring. */
  idle: (_game, e) => !(e.rt.grains as Grain[]).length
    && (e.state.broken || !(e.state.salt > 0) || rot(e.parts[0].body.rotation(), { x: 0, y: -1 }).y <= POURS_AT),

  // A slammed book on it.
  squash(game, e) { e.rt.squashed = true; void game; },

  // Standing, it tips over away from the finger; over, it gets a shake.
  poke(game, e, part, at) {
    if (e.state.broken) return false;
    if (Math.cos(part.body.rotation()) > 0.6) {
      e.rt.tip = at.x < part.body.translation().x ? 1 : -1;
      e.rt.tipUntil = game.time + 0.5;
      tip(part, e.rt.tip);
    } else for (let i = 0; i < SHAKE_TAP && e.state.salt > 0; i++) sprinkle(game, e, 1.2);
    return true;
  },

  buildPoke(game, e, part) {
    if (e.state.broken) return;
    turnEntity(game, e, part, Math.PI / 2);
    settle(game, [e]);
  },

  render(game, e) {
    const k = e.state.salt / FULL, salt = e.rt.salt as Sprite | undefined;
    if (salt) { salt.visible = k > 0; salt.height = 0.35 * k; salt.y = 0.3 - salt.height / 2; }
    // The grains, as little white squares.
    const g = e.rt.g as Graphics;
    g.clear();
    for (const q of e.rt.grains as Grain[]) {
      const alpha = q.on ? Math.min(1, (q.ice !== undefined ? DISSOLVE - q.ice : LIE - q.age) / FADE) : 1;
      g.rect(q.x - 0.024, q.y - 0.024, 0.048, 0.048).fill({ color: 0xffffff, alpha }).stroke({ width: 0.012, color: 0x868e96, alpha });
    }
    void game;
  },
});

/** One grain out of the cap, along where it points, `spread` units/s at most to the side. */
function sprinkle(game: Game, e: Entity, spread: number) {
  const p = e.parts[0], up = rot(p.body.rotation(), { x: 0, y: -1 }), at = game.localToWorld(p, HOLES), v = p.body.linvel();
  const side = (game.random() - 0.5) * 2 * spread, out = 0.3 + game.random() * 0.4;
  (e.rt.grains as Grain[]).push({ x: at.x, y: at.y, vx: v.x + up.x * out - up.y * side, vy: v.y + up.y * out + up.x * side, age: 0 });
  e.state.salt--;
}

/**
 * Moves the grains: falling ones land on the first thing in their way (riding along with it), or on
 * the floor; on ice they dissolve, melting it. The oldest go first past MAX_GRAINS.
 */
function grains(game: Game, e: Entity, dt: number) {
  const list = e.rt.grains as Grain[];
  if (!list.length) return;
  const sodas = [...game.entities.values()].filter((o) => o.def.kind === 'soda' && o.state.open && !(o.state.jet > 0) && !o.parts[0].removed);
  for (const q of list) {
    q.age += dt;
    if (q.on) {
      const { e: o, part, l } = q.on;
      if (o.removed || part?.removed) { q.on = undefined; q.ice = undefined; q.vx = q.vy = 0; continue; }
      // (On ice it stays on the shrinking cube's face.)
      const k = q.on.size ? o.state.size / q.on.size : 1;
      if (part) ({ x: q.x, y: q.y } = game.localToWorld(part, { x: l.x * k, y: l.y * k }));
      if (q.ice !== undefined) {
        q.ice += dt;
        o.state.size -= (MELT * dt) / DISSOLVE;
        if (game.time - (e.rt.fizz ?? -1) > 0.25) { e.rt.fizz = game.time; sfx('sizzle', { x: q.x, y: q.y, strength: 0.15, pitch: 1.6 }); }
      }
      continue;
    }
    q.vy += GRAVITY * dt;
    const len = Math.hypot(q.vx, q.vy) * dt;
    if (len < 1e-6) continue;
    const d = { x: (q.vx * dt) / len, y: (q.vy * dt) / len };
    // Falling past an open soda bottle's mouth, close by: in it goes, and it fizzes the soda up (enough spurts it out).
    const into = sodas.find((o) => { const m = game.localToWorld(o.parts[0], SODA_MOUTH); return q.y <= m.y && q.y + d.y * len > m.y && Math.abs(q.x - m.x) < MOUTH_R; });
    if (into) { into.state.fizz = Math.min(1, into.state.fizz + SALT_FIZZ); q.on = { e, part: null, l: { x: 0, y: 0 } }; q.age = LIE; continue; }
    const hit = game.rayHit(q, d, len + 0.02, (o) => o === e || o.def.kind === 'string');
    if (hit) {
      q.x += d.x * hit.toi; q.y += d.y * hit.toi;
      q.on = { e: hit.entity, part: hit.part, l: game.worldToLocal(hit.part, q) };
      q.age = 0;
      if (hit.entity.def.kind === 'ice') { q.ice = 0; q.on.size = hit.entity.state.size; }
    } else if (q.y + d.y * len >= -0.025) {
      q.x += d.x * len; q.y = -0.025;
      q.on = { e, part: null, l: { x: 0, y: 0 } };
      q.age = 0;
    } else { q.x += d.x * len; q.y += d.y * len; }
  }
  e.rt.grains = list.filter((q) => (q.ice !== undefined ? q.ice < DISSOLVE : !q.on || q.age < LIE) && q.age < 10).slice(-MAX_GRAINS);
}

/** Turns it over its bottom corner on `side` (1: the right one, clockwise), as the paint can. */
function tip(p: Part, side: number) {
  const b = p.body, w = side * TIP_W, r = rot(b.rotation(), { x: -side * HX, y: -HY });
  b.setAngvel(w, true);
  b.setLinvel({ x: -w * r.y, y: w * r.x }, true);
}

/** Something pushing on the upper half of a side (a toppling domino leaning on it): 1 tips it clockwise, -1 the other way, 0: nothing. As the paint can. */
function pushed(game: Game, p: Part): number {
  let side = 0;
  for (let i = 0; i < p.body.numColliders(); i++) {
    const c = p.body.collider(i);
    game.world.contactPairsWith(c, (o) => {
      const info = game.info(o);
      if (!info || info.part === game.held) return;
      game.world.contactPair(c, o, (m, flipped) => {
        const n = rot(-p.body.rotation(), m.normal()), k = flipped ? -1 : 1;
        const q = m.numSolverContacts() > 0 ? m.solverContactPoint(0) : null;
        let j = 0;
        for (let i = 0; i < m.numContacts(); i++) j += m.contactImpulse(i);
        if (!q || j < PUSH) return;
        const l = game.worldToLocal(p, q);
        if (l.y < -HY * 0.2 && Math.abs(n.x) > 0.3 && Math.sign(n.x * k) === Math.sign(l.x)) side = l.x < 0 ? 1 : -1;
      });
    });
  }
  return side;
}

/** Just the steel cap, what is left of a broken shaker: on part `p`, which keeps the grains. */
function capOnly(game: Game, e: Entity, p: Part) {
  game.world.createCollider(RAPIER.ColliderDesc.roundCuboid(0.13, 0.07, 0.03).setDensity(2).setFriction(0.6).setRestitution(0.2).setCollisionGroups(OBJ_GROUPS), p.body);
  p.view.addChild(sprite('saltshaker_cap', 0.32, 0.24, 0, -0.01));
}

function shatter(game: Game, e: Entity) {
  const p = e.parts[0], b = p.body, c = b.translation(), v = b.linvel();
  const spots = [{ x: -0.1, y: 0.15 }, { x: 0.1, y: 0.2 }, { x: -0.08, y: -0.05 }, { x: 0.09, y: 0 }].map((l) => game.localToWorld(p, l));
  // The salt bursts out every way.
  for (let i = 0; i < 30 && e.state.salt > 0; i++) {
    const at = game.localToWorld(p, { x: (game.random() - 0.5) * 0.25, y: (game.random() - 0.3) * 0.4 }), a = game.random() * Math.PI * 2, s = 1 + game.random() * 2;
    (e.rt.grains as Grain[]).push({ x: at.x, y: at.y, vx: v.x * 0.2 + Math.cos(a) * s, vy: -Math.abs(Math.sin(a)) * s, age: 0 });
    e.state.salt--;
  }
  // The glass goes; the cap stays, the same body.
  e.state.broken = true;
  e.state.salt = 0;
  const cap = game.localToWorld(p, { x: 0, y: -0.24 });
  while (b.numColliders()) game.world.removeCollider(b.collider(0), true);
  for (const ch of [...p.view.children]) ch.destroy();
  e.rt.salt = undefined;
  b.setTranslation(cap, true);
  b.setLinvel({ x: v.x * 0.3, y: -2 }, true);
  b.setAngvel((game.random() - 0.5) * 12, true);
  game.resetMotion(p);
  capOnly(game, e, p);
  game.fx('bang', c.x, c.y);
  sfx('shatter', c);
  spots.forEach((at, k) => {
    const sh = game.add('shard', at.x, at.y, { k: k % 3, look: 'glass' });
    const out = (at.x - c.x >= 0 ? 1 : -1) * (2 + game.random() * 2.5);
    sh.parts[0].body.setLinvel({ x: v.x * 0.3 + out, y: -2.5 - game.random() * 2.5 }, true);
    sh.parts[0].body.setAngvel((game.random() - 0.5) * 24, true);
  });
}
