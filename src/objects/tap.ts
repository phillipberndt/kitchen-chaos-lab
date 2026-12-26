// Kitchen tap: a chrome tap on a wall plate. It hangs on the wall where it is let go (no tack; drag it
// to move it, turn it with a second finger to aim the spout), and things pass in front of it. A tap
// turns it on or off (its red lever shows which); on, it runs water out of its spout without end
// while the machine runs (the water budget makes room: old floor puddles dry up). Comes on.
import RAPIER from '@dimforge/rapier2d-deterministic-compat';
import type { Sprite } from 'pixi.js';
import { G_OBJ, groups, register, rot } from '../game';
import { WATER } from '../fluid/pool';
import { hum, sfx } from '../sound';
import { partView, sprite } from '../view';

const W = 0.9, H = 0.6;
/** Part-local: where water leaves the spout, and the lever's pivot. */
const SPOUT = { x: 0.275, y: 0.3 }, LEVER = { x: -0.01, y: -0.17 };
/** Particles a second, the speed they leave at (along the spout) and the stream's width. */
const FLOW = 80, OUT_V = 4, OUT_W = 0.14;

register({
  kind: 'tap',
  gives: ['water'],
  takes: [],
  material: { metal: true, heatRate: 0.3 },

  create(game, e, x, y) {
    e.state.on ??= true;
    const view = partView('tap', W, H);
    const lever = sprite('tap_handle', 0.4, 0.15, LEVER.x, LEVER.y);
    lever.anchor.set(0.5, 0.85);
    view.addChildAt(lever, 0);
    e.rt.lever = lever;
    const p = game.addPart(e, x, y, 0, [
      // It meets nothing: on the wall, things and water pass in front of it (taps still find it).
      RAPIER.ColliderDesc.cuboid(W / 2, H / 2).setDensity(1).setCollisionGroups(groups(G_OBJ, 0)),
    ], view);
    p.body.setBodyType(RAPIER.RigidBodyType.Fixed, true);
    e.view.zIndex = -1;
    e.rt.flow = 0;
  },

  // Let go anywhere, it stays there, on the wall.
  released() { return true; },

  buildPoke(game, e, part, p) { this.poke!(game, e, part, p); },

  poke(game, e) {
    e.state.on = !e.state.on;
    sfx('click', { ...e.parts[0].body.translation(), pitch: e.state.on ? 1.2 : 0.8 });
    return true;
  },

  update(game, e, dt) {
    const p = e.parts[0];
    if (p.removed) return;
    // Carried in a running world it follows the finger; let go, it is fixed to the wall again.
    const held = game.held === p;
    if (held !== p.body.isDynamic()) p.body.setBodyType(held ? RAPIER.RigidBodyType.Dynamic : RAPIER.RigidBodyType.Fixed, true);
    if (held) p.body.setAngvel(0, true);
    if (!e.state.on) return;
    const a = p.body.rotation(), out = game.localToWorld(p, SPOUT), v = rot(a, { x: 0, y: OUT_V }), side = rot(a, { x: OUT_W, y: 0 });
    hum(`tap:${e.id}`, 'trickle', { ...out, strength: 0.4, pitch: 1.4 });
    for (e.rt.flow += FLOW * dt; e.rt.flow >= 1; e.rt.flow--) {
      const k = game.random() - 0.5;
      game.fluid.emit(WATER, out.x + side.x * k, out.y + side.y * k, v.x, v.y);
    }
  },

  /** Not idle while it runs. */
  idle: (game, e) => !e.state.on,

  render(game, e) {
    // The lever along the pipe is off, turned up is on.
    (e.rt.lever as Sprite).rotation = e.state.on ? -0.7 : 0;
    void game;
  },
});
