// Soda bottle and Mentos.
// Shaking the bottle (dragging it fast, or a hard landing) and heat build up fizz. A tap opens the
// cap: the fizz shoots out of the neck as a foam jet that pushes the bottle the other way, so a
// bottle lying down zooms off along the floor and one standing on its head takes off; standing
// upright it is a geyser. The jet is wind (blows light things, lifts balloons, blows out candles)
// and wet (puts out burning things it hits). A closed bottle that gets hot blows its cap by itself.
// Tap an open bottle to put the cap back on (shake it again for another go, while soda is left).
// A Mentos dropped into the bottle (let go anywhere near it; it opens the cap for you) or rolling
// into its open neck sets off a much bigger jet that empties the bottle.
import RAPIER from '@dimforge/rapier2d-deterministic-compat';
import { Sprite } from 'pixi.js';
import { clearBelow } from '../assists';
import { Entity, Game, GRAVITY, OBJ_GROUPS, register, rot, Vec, Wind } from '../game';
import { hum, sfx } from '../sound';
import { extinguish, inCone } from '../systems';
import { partView, sprite } from '../view';

export const MOUTH = { x: 0, y: -0.56 };
/** Fizz below this only hisses when opened. */
const MIN_FIZZ = 0.1;
/**
 * Normal jet and the Mentos jet: thrust in multiples of the bottle's weight, top speed (lying down,
 * where nothing but friction slows it, and pushed straight up or down), soda used per second.
 * A Mentos rocket along the floor stays within about a phone screen's width of travel.
 */
const FIZZ_JET = { thrust: 2.4, vmax: 4.5, vmaxLying: 4.5, use: 0.3 };
const MEGA_JET = { thrust: 4.5, vmax: 9, vmaxLying: 4.5, use: 0.55 };
/** Pressure from heat: above HOT_T °C fizz builds; a closed bottle at full fizz and above POP_T blows its cap. */
const HOT_T = 45, POP_T = 70;

register({
  kind: 'soda',
  gives: ['wind', 'launch', 'push'],
  takes: ['shake', 'heat', 'mentos'],
  material: { heatRate: 0.4 },

  create(game, e, x, y) {
    const s = e.state;
    s.fizz ??= 0;
    s.soda ??= 1;
    s.open ??= false;
    s.jet ??= 0;      // seconds of jet left
    s.mega ??= false; // the current jet is a Mentos one
    const view = partView('soda_bottle', 0.4, 1.1);
    // Fill levels, fullest first: what is drawn for soda above each threshold.
    const levels = [view.children[0], ...['soda_bottle_half', 'soda_bottle_low', 'soda_bottle_empty'].map((n) => sprite(n, 0.4, 1.1))];
    const bubbles = sprite('soda_bubbles', 0.27, 0.45, 0, 0.18);
    const cap = sprite('soda_cap', 0.2, 0.12, 0, -0.58);
    view.addChild(...levels.slice(1), bubbles, cap);
    Object.assign(e.rt, { levels, bubbles, cap });
    const c = (d: RAPIER.ColliderDesc) => d.setDensity(1.5).setFriction(0.6).setRestitution(0.1).setCollisionGroups(OBJ_GROUPS);
    game.addPart(e, x, y, 0, [
      c(RAPIER.ColliderDesc.roundCuboid(0.14, 0.26, 0.04).setTranslation(0, 0.24)),
      c(RAPIER.ColliderDesc.convexHull(new Float32Array([-0.18, -0.05, 0.18, -0.05, 0.07, -0.33, -0.07, -0.33]))!),
      c(RAPIER.ColliderDesc.cuboid(0.07, 0.12).setTranslation(0, -0.43)).setDensity(0.5),
    ], view);
  },

  update(game, e, dt) {
    const s = e.state, p = e.parts[0], b = p.body;
    const v = b.linvel(), speed = Math.hypot(v.x, v.y);
    // Shaking: a fast drag fizzes it up, and so does a hard landing (a sudden change of speed).
    const last = e.rt.v as Vec | undefined;
    e.rt.v = { x: v.x, y: v.y };
    if (s.jet <= 0 && s.soda > 0.05) {
      if (game.held === p && speed > 1.5) s.fizz += (speed - 1.5) * dt * 0.09;
      if (last && !s.open && game.held !== p) { const dv = Math.hypot(v.x - last.x, v.y - last.y); if (dv > 3) s.fizz += (dv - 3) * 0.06; }
      if (p.T > HOT_T) s.fizz += (p.T - HOT_T) / 120 * dt;
      s.fizz = Math.min(1, Math.max(0, s.fizz - 0.02 * dt));
      if (!s.open && s.fizz >= 1 && p.T > POP_T) open(game, e);
      else if (s.open && s.fizz > 0.3) startJet(e, false); // shaking an open bottle: it spurts
    }
    catchMentos(game, e);
    if (s.jet > 0) jetStep(game, e, dt);
  },

  /** Not idle while it jets, or its fizz still changes (goes flat; heat builds it, and its bubbles rise). */
  idle: (game, e) => e.state.jet <= 0 && (e.state.fizz === 0 || e.state.soda <= 0.05),

  // A Mentos let go anywhere near the bottle goes in (and pops the cap if it is still on).
  catchRelease(game, e, other) {
    if (other.def.kind !== 'mentos' || e.state.jet > 0 || e.state.soda < 0.2) return false;
    const m = other.parts[0].body.translation(), c = e.parts[0].body.translation(), mo = game.localToWorld(e.parts[0], MOUTH);
    const above = Math.abs(m.x - c.x) < 0.9 && m.y - c.y > -2.2 && m.y - c.y < 0.5;
    if ((Math.hypot(m.x - mo.x, m.y - mo.y) > 1.1 && !above) || !clearBelow(game, other, e, m, mo.y)) return false;
    dropIn(game, e, other);
    return true;
  },

  // Cap on or off (opened, a shaken bottle spurts once it runs).
  buildPoke(game, e) {
    if (e.state.jet > 0) return;
    e.state.open = !e.state.open;
    sfx('click', e.parts[0].body.translation());
    void game;
  },

  poke(game, e) {
    const s = e.state;
    if (s.jet > 0) return true;
    if (s.open) { s.open = false; sfx('click', e.parts[0].body.translation()); return true; } // cap back on
    open(game, e);
    return true;
  },

  winds(game, e) {
    const w = jetWind(game, e);
    return w ? [w] : [];
  },

  render(game, e) {
    const s = e.state, rt = e.rt;
    const level = s.soda > 0.66 ? 0 : s.soda > 0.33 ? 1 : s.soda > 0.1 ? 2 : 3;
    rt.levels.forEach((v: Sprite, i: number) => { v.visible = i === level; });
    (rt.bubbles as Sprite).visible = s.soda > 0.1 && s.fizz > 0.05;
    rt.bubbles.alpha = Math.min(1, s.fizz * 1.3);
    rt.bubbles.position.y = 0.18 - ((game.time * 0.6) % 0.12);
    rt.cap.visible = !s.open;
    // A cap under pressure rattles.
    rt.cap.position.x = !s.open && s.fizz > 0.6 ? 0.012 * Math.sin(game.time * 70) : 0;
  },
});

register({
  kind: 'mentos',
  gives: ['mentos', 'roll'],
  takes: ['slope', 'push', 'fire'],
  material: { flammable: { ignite: 300, burnTime: 3 }, heatRate: 0.6 },
  create(game, e, x, y) {
    const c = RAPIER.ColliderDesc.ball(0.13).setDensity(1).setFriction(0.5).setRestitution(0.3).setCollisionGroups(OBJ_GROUPS);
    game.addPart(e, x, y, 0, [c], partView('mentos', 0.26, 0.26));
  },
});

function open(game: Game, e: Entity) {
  const s = e.state, mo = game.localToWorld(e.parts[0], MOUTH);
  s.open = true;
  if (s.fizz < MIN_FIZZ || s.soda <= 0.05) { game.fx('steam', mo.x, mo.y); sfx('pssht', { ...mo, strength: 0.3 }); return; } // flat: psst
  sfx('pssht', mo);
  game.fx('bang', mo.x, mo.y);
  startJet(e, false);
}

function startJet(e: Entity, mega: boolean) {
  const s = e.state, jet = mega ? MEGA_JET : FIZZ_JET;
  s.mega = mega;
  // Seconds until the fizz (or, for Mentos, the soda) runs out: up to 1.2 s for fizz, 1.8 s for Mentos.
  s.jet = Math.min(s.soda / jet.use, mega ? 1.8 : 0.3 + 0.9 * s.fizz);
  s.fizz = 0;
}

/** A Mentos that falls or rolls into the open neck goes in by itself. */
function catchMentos(game: Game, e: Entity) {
  const s = e.state;
  if (!s.open || s.jet > 0 || s.soda < 0.2) return;
  const mo = game.localToWorld(e.parts[0], MOUTH);
  for (const o of game.entities.values()) {
    if (o.def.kind !== 'mentos' || o.removed || game.held === o.parts[0]) continue;
    const m = o.parts[0].body.translation();
    if (Math.hypot(m.x - mo.x, m.y - mo.y) < 0.3) { dropIn(game, e, o); return; }
  }
}

function dropIn(game: Game, e: Entity, mentos: Entity) {
  const mo = game.localToWorld(e.parts[0], MOUTH);
  game.remove(mentos);
  e.state.open = true;
  sfx('pssht', mo);
  game.fx('bang', mo.x, mo.y);
  startJet(e, true);
}

function jetWind(game: Game, e: Entity): Wind | null {
  const s = e.state;
  if (s.jet <= 0) return null;
  const p = e.parts[0], o = game.localToWorld(p, MOUTH), d = rot(p.body.rotation(), { x: 0, y: -1 });
  return s.mega ? { x: o.x, y: o.y, dx: d.x, dy: d.y, len: 5, width: 0.5, strength: 30 }
    : { x: o.x, y: o.y, dx: d.x, dy: d.y, len: 3, width: 0.35, strength: 16 };
}

function jetStep(game: Game, e: Entity, dt: number) {
  const s = e.state, p = e.parts[0], b = p.body, jet = s.mega ? MEGA_JET : FIZZ_JET;
  const w = jetWind(game, e)!;
  hum(`soda:${e.id}`, 'fizz', { x: w.x, y: w.y, strength: s.mega ? 1 : 0.6 });
  s.jet -= dt;
  s.soda = Math.max(0, s.soda - jet.use * dt);
  // Pushed away from the neck, up to a top speed, kept pointing straight while it flies.
  const d = rot(b.rotation(), { x: 0, y: 1 }), v = b.linvel();
  const vmax = jet.vmaxLying + (jet.vmax - jet.vmaxLying) * Math.abs(d.y);
  if (v.x * d.x + v.y * d.y < vmax) {
    const k = b.mass() * GRAVITY * jet.thrust * dt;
    b.applyImpulse({ x: d.x * k, y: d.y * k }, true);
  }
  if (game.held !== p) b.setAngularDamping(s.jet > 0 ? 4 : 0);
  // Foam gushing out of the mouth, flying about as far as the jet blows (it stops after half its
  // speed times its 0.5 s life). Thicker for Mentos.
  s.puff = (s.puff ?? 0) - dt;
  if (s.puff <= 0) {
    s.puff = s.mega ? 0.02 : 0.04;
    const bv = b.linvel();
    for (let i = 0; i < (s.mega ? 3 : 1); i++) {
      const sp = w.len * 3.2 * (0.6 + 0.4 * game.random()), side = (game.random() - 0.5) * 0.5 * sp;
      game.fx('foam', w.x, w.y, bv.x + w.dx * sp - w.dy * side, bv.y + w.dy * sp + w.dx * side);
    }
  }
  douse(game, e, w);
  if (s.jet <= 0) { s.jet = 0; s.mega = false; }
}

/**
 * The foam is wet: it puts out burning parts in the jet. Small flames (candle, match) need nothing
 * here: the jet is wind, which blows them out.
 */
function douse(game: Game, e: Entity, w: Wind) {
  for (const o of game.entities.values()) {
    if (o === e) continue;
    for (const q of o.parts) {
      if (q.removed || q.burn <= 0 || inCone(w, q.body.translation()) <= 0) continue;
      extinguish(q);
      const t = q.body.translation();
      sfx('sizzle', t);
      game.fx('smoke', t.x, t.y - 0.2);
    }
  }
}
