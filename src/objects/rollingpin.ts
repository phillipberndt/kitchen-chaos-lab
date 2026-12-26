// Rolling pin: a long, heavy wooden roller with a handle at each end, lying on its side. It rolls
// down slopes and keeps rolling a long way on the flat; a tap rolls it off
// away from the finger, wind rolls it along. Rolling into something soft or air-filled, or coming
// down on it, flattens it and rolls on over it: bread is squashed flat, an egg cracks, a whoopee
// cushion lets its air out, a puffed popcorn bag bursts, a balloon pops, a party popper goes off,
// paper crumples; glass things (a teacup, a light bulb) smash. Heavy enough to knock a domino row
// over (dominoes and bowling pins it runs into topple away from it). Wood: it burns.
// Hidden guide: let go above a slope, it lies down along it.
// Seen from the side, the roller's turning shows as grain lines running round it.
import RAPIER from '@dimforge/rapier2d-deterministic-compat';
import { Container, Sprite } from 'pixi.js';
import { topple } from '../assists';
import { Entity, Game, GRAVITY, OBJ_GROUPS, Part, register, rot } from '../game';
import { hum, sfx } from '../sound';
import { sprite } from '../view';

/** Roller radius and half length (with its rounded ends); handles' half length, half thickness. */
const R = 0.2, HALF = 0.7, GRIP = 0.11, GRIP_T = 0.065;
/** Coming into something soft or glass faster than this (units/s) flattens or smashes it. */
const SQUASH_V = 1.2;
/** Speed a tap gives it; slowing down rolling on something (units/s²): a tap rolls it about 6 units. */
const TAP_V = 3.5, ROLL_DECEL = 1;

register({
  kind: 'rollingpin',
  gives: ['roll', 'push', 'weight'],
  takes: ['push', 'slope', 'wind', 'fire'],
  material: { floats: true, flammable: { ignite: 320, burnTime: 10 }, sound: 'wood' },

  create(game, e, x, y) {
    // A capsule lying along x. It slides rather than turns (the turning is drawn): almost no
    // friction, so it rolls on and on, down a ramp as on the floor.
    const roller = RAPIER.ColliderDesc.capsule(HALF - R, R).setRotation(Math.PI / 2).setDensity(1.6).setFriction(0.02)
      .setFrictionCombineRule(RAPIER.CoefficientCombineRule.Min).setRestitution(0.05).setCollisionGroups(OBJ_GROUPS);
    const grip = (s: number) => RAPIER.ColliderDesc.roundCuboid(GRIP - 0.03, GRIP_T - 0.03, 0.03).setTranslation(s * (HALF + GRIP - 0.02), 0)
      .setDensity(1).setFriction(0.02).setFrictionCombineRule(RAPIER.CoefficientCombineRule.Min).setCollisionGroups(OBJ_GROUPS);
    const view = new Container();
    view.addChild(sprite('rollingpin', 2 * (HALF + 2 * GRIP), 2 * R + 0.04));
    // Grain lines on the roller, moved round it in render().
    e.rt.grain = [0, 1, 2].map(() => view.addChild(sprite('rollingpin_grain', 2 * HALF - 0.3, 0.03)));
    const p = game.addPart(e, x, y, 0, [roller, grip(-1), grip(1)], view);
    p.body.setLinearDamping(0.05);
    p.body.setAngularDamping(2);
    e.rt.turn = 0;
  },

  update(game, e, dt) {
    const p = e.parts[0], held = game.held === p, v = p.body.linvel(), t = p.body.translation();
    if (e.rt.wasHeld && !held) layDown(game, e);
    e.rt.wasHeld = held;
    const prev = e.rt.v ?? { x: v.x, y: v.y };
    e.rt.v = { x: v.x, y: v.y };
    // Turning, as far as it moved along itself (its axis).
    const ax = rot(p.body.rotation(), { x: 1, y: 0 }), along = v.x * ax.x + v.y * ax.y;
    e.rt.turn += along * dt / R;
    const touching = new Set<Entity>();
    game.touching(p, ({ entity }) => { if (entity !== e) touching.add(entity); });
    const resting = onSomething(game, p);
    if (!held && resting && along) {
      const slow = Math.min(Math.abs(along), ROLL_DECEL * dt) * Math.sign(along);
      p.body.setLinvel({ x: v.x - ax.x * slow, y: v.y - ax.y * slow }, false);
    }
    if (!held && resting && Math.abs(along) > 0.5) hum(`pin:${e.id}`, 'roll', { x: t.x, y: t.y, strength: Math.min(0.7, Math.abs(along) / 6), pitch: 0.8 });
    // Soft or glass things it newly runs into (or comes down on) fast: flattened or smashed, and it rolls on over them.
    const before: Set<Entity> = e.rt.touching ?? new Set();
    e.rt.touching = touching;
    if (held) return;
    for (const o of touching) {
      if (before.has(o) || o.removed || o.parts.includes(game.held!)) continue;
      if (topple(game, o, o.parts[0], prev.x)) {
        // It gives its push to the domino: pushing on at its foot would trip it backwards.
        p.body.setLinvel({ x: prev.x * 0.3, y: prev.y }, true);
        continue;
      }
      if (!o.def.squash) continue;
      if (Math.hypot(prev.x, prev.y) < SQUASH_V || (!o.def.material.airFilled && o.def.material.sound !== 'soft' && o.def.material.sound !== 'glass')) continue;
      o.def.squash(game, o);
      if (o.def.material.sound !== 'glass') sfx('splat', { ...o.parts[0].body.translation(), strength: 0.5, pitch: 0.7 });
      // Over it: its old speed back, plus a hop over what is left of it.
      const top = game.rayHit({ x: o.parts[0].body.translation().x, y: t.y - 1.5 }, { x: 0, y: 1 }, 3, (q) => q === e);
      const h = top && top.entity === o ? t.y + R - (t.y - 1.5 + top.toi) : 0;
      p.body.setLinvel({ x: prev.x, y: Math.min(prev.y, h > 0.02 ? -Math.sqrt(2 * GRAVITY * (h + 0.05)) : 0) }, true);
      game.resetMotion(p);
    }
  },

  poke(game, e, _part, at) {
    // Off away from the finger, along itself.
    const p = e.parts[0], ax = rot(p.body.rotation(), { x: 1, y: 0 });
    const s = game.worldToLocal(p, at).x > 0 ? -1 : 1;
    p.body.setLinvel({ x: ax.x * s * TAP_V, y: ax.y * s * TAP_V }, true);
    sfx('wood', { ...p.body.translation(), strength: 0.3 });
    return true;
  },

  render(game, e) {
    // A line on the roller's surface at angle a round it shows at height sin(a), on the front half only.
    (e.rt.grain as Sprite[]).forEach((g, i) => {
      const a = e.rt.turn + (i * 2 * Math.PI) / 3;
      g.visible = Math.cos(a) > 0.15;
      g.y = Math.sin(a) * (R - 0.05);
    });
    void game;
  },
});

/**
 * Let go above a slope (a drawn ramp, a book), it turns to lie along it, so it lands on it and rolls
 * instead of catching on it with one end.
 */
function layDown(game: Game, e: Entity) {
  const p = e.parts[0], t = p.body.translation();
  const hit = (dx: number) => game.rayHit({ x: t.x + dx, y: t.y }, { x: 0, y: 1 }, 3, (o) => o === e);
  const a = hit(-0.5), b = hit(0.5);
  if (!a || !b) return;
  const slope = Math.atan2(b.toi - a.toi, 1);
  if (Math.abs(slope) > 1.1) return;
  p.body.setRotation(slope, true);
  p.body.setAngvel(0, true);
  game.world.propagateModifiedBodyPositionsToColliders();
}

/** Touching anything solid, the floor and drawings included. */
function onSomething(game: Game, p: Part) {
  let on = false;
  for (let i = 0; i < p.body.numColliders(); i++) {
    game.world.contactPairsWith(p.body.collider(i), (o) => {
      if (!o.isSensor()) game.world.contactPair(p.body.collider(i), o, (m) => { if (m.numContacts() > 0) on = true; });
    });
  }
  return on;
}
