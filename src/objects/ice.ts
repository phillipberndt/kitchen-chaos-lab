// Ice cube: almost no friction (it skids, and things on it slide off), cools whatever it touches,
// and douses small flames (a candle, a lit match) it comes close to, with a hiss. Heat and hot
// wind (a hair dryer, steam) melt it: it shrinks, steams and is gone, dripping water as it goes that
// makes a small puddle (or drips into what is below). Room temperature doesn't.
import RAPIER from '@dimforge/rapier2d-deterministic-compat';
import { clearBelow } from '../assists';
import { Entity, Game, OBJ_GROUPS, Part, register } from '../game';
import { WATER } from '../fluid/pool';
import { sfx } from '../sound';
import { heatAt, hotWindAt } from '../systems';
import { partView } from '../view';

const HALF = 0.21, MIN_SIZE = 0.3, COLD = -5;
/** Water particles a whole cube melts into (its own area of water, a bit less). */
const MELT_WATER = 16;

register({
  kind: 'ice',
  gives: ['cold', 'slide'],
  takes: ['heat', 'fire', 'push'],
  material: { heatRate: 0, sound: 'glass' }, // stays frozen; melting is tracked in state.size

  create(game, e, x, y) {
    e.state.size ??= 1;
    const c = RAPIER.ColliderDesc.cuboid(HALF * e.state.size, HALF * e.state.size).setDensity(0.9).setFriction(0.02)
      .setFrictionCombineRule(RAPIER.CoefficientCombineRule.Min).setRestitution(0.1).setCollisionGroups(OBJ_GROUPS);
    const p = game.addPart(e, x, y, 0, [c], partView('ice', 0.45, 0.45));
    p.body.setLinearDamping(0.3);
    p.T = COLD;
    e.rt.size = e.state.size;
    e.rt.size0 = e.state.size;
    e.rt.dripped = 0;
    p.view.scale.set(e.state.size);
  },

  released(game, e) { dropOnFlame(game, e); },

  update(game, e, dt) {
    const p = e.parts[0], s = e.state, t = p.body.translation();
    p.T = COLD;
    if (e.rt.held && game.held !== p) dropOnFlame(game, e);
    e.rt.held = game.held === p;
    // Melt in heat or hot wind (a hair dryer, steam), steaming while it goes fast.
    const h = Math.max(0, heatAt(game, t.x, t.y, p) - 30) + hotWindAt(game, t);
    if (h > 0) {
      s.size -= dt * h / 600;
      e.rt.steam = (e.rt.steam ?? 0) - dt;
      if (h > 90 && e.rt.steam <= 0) { e.rt.steam = 0.3; game.fx('steam', t.x, t.y - 0.25); sfx('sizzle', { ...t, strength: 0.35 }); }
    }
    drip(game, e, s.size < MIN_SIZE ? 0 : s.size);
    if (s.size < MIN_SIZE) { game.fx('steam', t.x, t.y - 0.1); game.remove(e); return; }
    if (e.rt.size - s.size > 0.02) {
      e.rt.size = s.size;
      p.body.collider(0).setHalfExtents({ x: HALF * s.size, y: HALF * s.size });
      p.view.scale.set(s.size);
    }
    // Cool what it touches (a running toaster struggles to toast).
    const cooled = new Set<Part>();
    game.touching(p, ({ part }) => cooled.add(part));
    for (const q of cooled) q.T += (COLD - q.T) * Math.min(1, 0.4 * dt);
    douse(game, e);
  },

  /** Not idle while heat or hot wind melts it. */
  idle: (game, e) => {
    const p = e.parts[0], t = p.body.translation();
    return heatAt(game, t.x, t.y, p) <= 30 && hotWindAt(game, t) <= 0;
  },
});

/** Lets out the water melted down to `size` so far, from its lower corners, turn about. */
function drip(game: Game, e: Entity, size: number) {
  const p = e.parts[0], v = p.body.linvel(), h = HALF * e.state.size;
  const owed = Math.floor(MELT_WATER * (e.rt.size0 ** 2 - Math.max(0, size) ** 2) + 1e-9);
  for (; e.rt.dripped < owed; e.rt.dripped++) {
    const q = game.localToWorld(p, { x: (e.rt.dripped % 2 ? 1 : -1) * (h + 0.06), y: h * 0.5 });
    game.fluid.emit(WATER, q.x, q.y, v.x, v.y);
  }
}

/**
 * Hidden guide: let go roughly above a small lit flame, the cube drops straight onto it instead of
 * flying off with the finger's swing.
 */
function dropOnFlame(game: Game, e: Entity) {
  const p = e.parts[0], t = p.body.translation();
  for (const em of game.emitters) {
    const o = (em.part?.body.userData as { entity: Entity } | undefined)?.entity;
    if (!o || o === e || o.state.lit !== true) continue;
    const dx = em.x - t.x, dy = em.y - t.y;
    if (Math.abs(dx) < 0.7 && dy > -0.2 && dy < 2.5 && clearBelow(game, e, o, t, em.y)) {
      p.body.setTranslation({ x: em.x, y: t.y }, true);
      p.body.setLinvel({ x: 0, y: Math.max(0, p.body.linvel().y) }, true);
      p.body.setAngvel(0, true);
      return;
    }
  }
}

/**
 * Puts out small lit flames near the cube: any object with a `state.lit` flag (candle, match)
 * whose heat emitter is within reach of the ice. Wider than the cube itself, so dropping it
 * roughly onto a candle does it.
 */
function douse(game: Game, e: Entity) {
  const p = e.parts[0], t = p.body.translation(), reach = HALF * e.state.size + 0.25;
  for (const em of game.emitters) {
    const o = (em.part?.body.userData as { entity: Entity } | undefined)?.entity;
    if (!o || o === e || o.state.lit !== true || o.removed) continue;
    if (Math.abs(em.x - t.x) < reach && Math.abs(em.y - t.y) < reach) {
      o.state.lit = false;
      game.fx('smoke', em.x, em.y - 0.1);
      sfx('sizzle', em);
      e.state.size -= 0.05; // the flame took a bite
    }
  }
}
