// Fire extinguisher: a heavy red canister with a horn on top. A tap sprays a white jet out of the
// horn for SPRAY seconds: it puts out whatever burns or is lit in it (fires, candles, matches,
// fuses, a flying rocket), cools what it hits, and blows light things away (it is wind). The jet
// pushes the canister the other way: standing it just presses down, lying on the floor it slides
// off like a rocket, standing on its head it hops up. Empty after CHARGES sprays (a tap then only
// clicks). A tap while spraying stops it.
import RAPIER from '@dimforge/rapier2d-deterministic-compat';
import { AMBIENT, Entity, Game, GRAVITY, OBJ_GROUPS, Part, register, rot, Wind } from '../game';
import { hum, sfx } from '../sound';
import { extinguish, inCone } from '../systems';
import { partView } from '../view';

const W = 0.5, H = 1.1;
const HORN = { x: 0, y: -0.55 };
const SPRAY = 2.2, CHARGES = 3;
/** Recoil in multiples of its weight; top speed it pushes itself to, sliding and straight up or down. */
const RECOIL = 1.25, VMAX = 3.5, VMAX_UP = 1.5;

register({
  kind: 'extinguisher',
  gives: ['wind', 'push', 'launch'],
  takes: ['fire'],
  material: { metal: true, heatRate: 0.2, sound: 'metal' },

  create(game, e, x, y) {
    const s = e.state;
    s.charges ??= CHARGES;
    s.spray ??= 0; // seconds of spray left
    const c = (d: RAPIER.ColliderDesc, density = 5) => d.setDensity(density).setFriction(0.6).setRestitution(0.05).setCollisionGroups(OBJ_GROUPS);
    const p = game.addPart(e, x, y, 0, [
      c(RAPIER.ColliderDesc.roundCuboid(0.19, 0.33, 0.05).setTranslation(0, 0.17)),
      c(RAPIER.ColliderDesc.cuboid(0.1, 0.1).setTranslation(0, -0.3), 2),
      c(RAPIER.ColliderDesc.cuboid(0.07, 0.07).setTranslation(0, -0.47), 1),
    ], partView('extinguisher', W, H));
    p.body.setAngularDamping(0.6);
  },

  update(game, e, dt) {
    const s = e.state, p = e.parts[0];
    if (s.spray <= 0) return;
    const w = spray(game, e)!, b = p.body;
    s.spray -= dt;
    hum(`ext${e.id}`, 'fizz', { x: w.x, y: w.y, strength: 1, pitch: 0.7 });
    // White powder flying out about as far as the jet reaches.
    e.rt.puff = (e.rt.puff ?? 0) - dt;
    if (e.rt.puff <= 0) {
      e.rt.puff = 0.025;
      const bv = b.linvel();
      for (let i = 0; i < 2; i++) {
        const sp = w.len * 2.6 * (0.6 + 0.4 * game.random()), side = (game.random() - 0.5) * 0.45 * sp;
        game.fx('spray', w.x, w.y, bv.x + w.dx * sp - w.dy * side, bv.y + w.dy * sp + w.dx * side);
      }
    }
    // Recoil, at its center so it slides rather than spins; up to VMAX.
    const d = { x: -w.dx, y: -w.dy }, v = b.linvel(), vmax = VMAX + (VMAX_UP - VMAX) * Math.abs(d.y);
    if (game.held !== p && v.x * d.x + v.y * d.y < vmax) {
      const k = b.mass() * GRAVITY * RECOIL * dt;
      b.applyImpulse({ x: d.x * k, y: d.y * k }, true);
    }
    douse(game, e, w, dt);
    if (s.spray <= 0) { s.spray = 0; sfx('puff', { x: w.x, y: w.y, strength: 0.6 }); }
  },

  /** Not idle while it sprays. */
  idle: (game, e) => !(e.state.spray > 0),

  poke(game, e) {
    const s = e.state, h = game.localToWorld(e.parts[0], HORN);
    if (s.spray > 0) { s.spray = 0; sfx('click', h); return true; }
    if (s.charges <= 0) { sfx('click', h); sfx('puff', { ...h, strength: 0.3 }); game.fx('steam', h.x, h.y); return true; }
    s.charges--;
    s.spray = SPRAY;
    sfx('pssht', { ...h, strength: 1, pitch: 0.8 });
    return true;
  },

  winds(game, e) {
    const w = spray(game, e);
    return w ? [w] : [];
  },
});

function spray(game: Game, e: Entity): Wind | null {
  if (e.state.spray <= 0) return null;
  const p = e.parts[0], o = game.localToWorld(p, HORN), d = rot(p.body.rotation(), { x: 0, y: -1 });
  return { x: o.x, y: o.y, dx: d.x, dy: d.y, len: 3.6, width: 0.45, strength: 22, from: e };
}

/**
 * Everything the jet reaches: burning parts go out, small lit flames (any `state.lit`: candle,
 * match, dynamite fuse, rocket) go out, and what it hits cools down. Heat sources are found by
 * their emitters too, so a candle's flame counts even when the candle's middle is outside the jet.
 */
function douse(game: Game, e: Entity, w: Wind, dt: number) {
  const hit = new Set<Part>();
  for (const em of game.emitters) if (em.part && inCone(w, em) > 0) hit.add(em.part);
  for (const o of game.entities.values()) {
    if (o === e) continue;
    for (const q of o.parts) if (!q.removed && inCone(w, q.body.translation()) > 0) hit.add(q);
  }
  for (const q of hit) {
    const o = (q.body.userData as { entity: Entity } | undefined)?.entity;
    if (!o || o === e || q.removed) continue;
    const t = q.body.translation();
    if (q.burn > 0) { extinguish(q); sfx('sizzle', t); game.fx('smoke', t.x, t.y - 0.2); }
    if (o.state.lit === true) { o.state.lit = false; game.fx('steam', t.x, t.y - 0.2); }
    q.T += (AMBIENT - q.T) * Math.min(1, 4 * dt);
  }
}
