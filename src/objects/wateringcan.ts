// Watering can: a green tin can with a long spout and a rose on its end, full of water. Tipped
// forward until the spout points about level or lower (a tap, a hard push), it pours out of the
// rose in a fine spray, the more the further it is over, until it is empty; a tap on a tipped can
// tips it back. Water falling in at its top (under the kitchen tap) fills it up
// again. Its water weighs: full it is heavy, empty it is light. A tap while building turns it round
// (spout left or right). Tin: the magnet pulls it, it clanks.
import RAPIER from '@dimforge/rapier2d-deterministic-compat';
import { Entity, G_OBJ, Game, OBJ_GROUPS, groups, register, rot, Vec } from '../game';
import { WATER } from '../fluid/pool';
import { hum, sfx } from '../sound';
import { partView } from '../view';

/** Sprite size and its middle; the tin body's middle and half size (spout to +x). */
const W = 1.2, H = 0.8, MID = { x: 0.05, y: 0 }, BODY = { x: -0.165, y: 0.12, hx: 0.285, hy: 0.28 };
/** The spout's foot and which way it points (up and forward); the rose on its end. */
const FOOT = { x: 0.1, y: 0.22 }, DIR = { x: 0.766, y: -0.643 }, SPOUT = 0.5, ROSE = { x: 0.52, y: -0.13 }, ROSE_R = 0.08;
/** Water particles a full can holds. */
export const FULL = 200;
/** It pours once the spout points lower than this (its direction's y; 0: level); per second then BASE, plus OVER per unit lower. */
const POURS_AT = -0.25, BASE = 30, OVER = 140;
/** Spray: speed out of the rose (units/s, plus up to as much again), spread either side (rad). */
const OUT_V = 1.6, SPREAD = 0.4;
/** Above its top (body frame, spout to +x): water in here goes in. */
const FILL = { x: BODY.x, y: BODY.y - BODY.hy - 0.07, hx: BODY.hx - 0.04, hy: 0.09 };
/** Tin's density empty, and what a full can's water adds to it (the water's own mass over the body's area). */
const TIN = 1.2, WET = 6;
/** A tap tips it over its front (or back) bottom corner at this rate (rad/s). */
const TIP_W = 5;

const local = (e: Entity, v: Vec) => ({ x: v.x * e.state.dir, y: v.y });

register({
  kind: 'wateringcan',
  gives: ['water', 'weight'],
  takes: ['push', 'water', 'metal'],
  material: { metal: true, heatRate: 0.4, sound: 'metal' },

  create(game, e, x, y) {
    e.state.dir ??= 1;
    e.state.water ??= FULL;
    game.addPart(e, x, y, 0, [], partView('wateringcan', W, H, MID.x, MID.y));
    shape(game, e);
    e.rt.flow = 0;
  },

  buildPoke(game, e) {
    e.state.dir = -e.state.dir;
    shape(game, e);
    sfx('click', e.parts[0].body.translation());
  },

  // Standing, it tips forward and pours; tipped, back.
  poke(game, e) {
    const p = e.parts[0], b = p.body, fwd = pointing(e).y > POURS_AT ? -1 : 1, w = fwd * e.state.dir * TIP_W;
    // Over the bottom corner it turns on: forward the front one, back the one under the rose.
    const r = rot(b.rotation(), local(e, fwd > 0 ? { x: -(BODY.x + BODY.hx), y: -(BODY.y + BODY.hy) } : { x: -ROSE.x, y: -ROSE.y - ROSE_R }));
    b.setAngvel(w, true);
    b.setLinvel({ x: -w * r.y, y: w * r.x }, true);
    sfx('metal', { ...b.translation(), strength: 0.4 });
    return true;
  },

  update(game, e, dt) {
    const p = e.parts[0], s = e.state;
    if (p.removed) return;
    // Water falling in at the top.
    if (s.water < FULL) s.water += game.fluid.remove(WATER, p, { ...FILL, x: FILL.x * s.dir }, FULL - s.water);
    const d = pointing(e);
    if (s.water > 0 && d.y > POURS_AT) {
      const rose = game.localToWorld(p, local(e, ROSE)), v = p.body.linvel(), side = { x: -d.y, y: d.x };
      hum(`can:${e.id}`, 'trickle', { ...rose, strength: 0.3, pitch: 1.6 });
      for (e.rt.flow += (BASE + OVER * (d.y - POURS_AT)) * dt; e.rt.flow >= 1 && s.water > 0; e.rt.flow--) {
        const k = game.random() - 0.5, a = (game.random() - 0.5) * 2 * SPREAD, sp = OUT_V * (1 + game.random());
        const o = rot(a, d), at = ROSE_R + 0.06;
        game.fluid.emit(WATER, rose.x + d.x * at + side.x * k * 0.12, rose.y + d.y * at + side.y * k * 0.12, v.x + o.x * sp, v.y + o.y * sp);
        s.water--;
      }
    } else e.rt.flow = 0;
    if (Math.abs(s.water - e.rt.weighed) >= 10 || (s.water === 0 && e.rt.weighed > 0)) weigh(e);
  },

  /** Not idle while it pours. */
  idle: (game, e) => e.state.water <= 0 || pointing(e).y <= POURS_AT,

  render(game, e) {
    const v = e.parts[0].view;
    v.scale.x = Math.abs(v.scale.x) * e.state.dir;
    void game;
  },
});

/** Which way the spout points, in the world. */
function pointing(e: Entity) {
  return rot(e.parts[0].body.rotation(), local(e, DIR));
}

/** Colliders for its facing: the tin body, the spout, the rose, and the handle for a finger. */
function shape(game: Game, e: Entity) {
  const b = e.parts[0].body;
  while (b.numColliders()) game.world.removeCollider(b.collider(0), true);
  const tin = (d: RAPIER.ColliderDesc) => d.setFriction(0.6).setRestitution(0.1).setCollisionGroups(OBJ_GROUPS);
  const at = (v: Vec) => local(e, v), mid = at({ x: FOOT.x + DIR.x * SPOUT / 2, y: FOOT.y + DIR.y * SPOUT / 2 });
  const c = at(BODY), r = at(ROSE), handle = at({ x: -0.17, y: -0.33 });
  game.world.createCollider(tin(RAPIER.ColliderDesc.roundCuboid(BODY.hx - 0.03, BODY.hy - 0.03, 0.03).setTranslation(c.x, c.y)).setDensity(TIN), b);
  game.world.createCollider(tin(RAPIER.ColliderDesc.cuboid(SPOUT / 2, 0.04).setTranslation(mid.x, mid.y).setRotation(Math.atan2(DIR.y, DIR.x * e.state.dir))).setDensity(TIN), b);
  game.world.createCollider(tin(RAPIER.ColliderDesc.ball(ROSE_R).setTranslation(r.x, r.y)).setDensity(TIN), b);
  game.world.createCollider(RAPIER.ColliderDesc.cuboid(0.24, 0.06).setTranslation(handle.x, handle.y).setDensity(0).setCollisionGroups(groups(G_OBJ, 0)), b);
  weigh(e);
}

/** The body as heavy as the tin and the water in it. */
function weigh(e: Entity) {
  const b = e.parts[0].body;
  e.rt.weighed = e.state.water;
  b.collider(0).setDensity(TIN + (WET * e.state.water) / FULL);
}
