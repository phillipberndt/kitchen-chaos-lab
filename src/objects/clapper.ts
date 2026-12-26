// Clapper: a box with a microphone that switches the nearest appliance (a click, clicks.ts)
// whenever a loud sound happens near it (sound.ts LOUD): a desk bell, a party popper, a balloon
// popping, dynamite, a ringing alarm clock, a pot lid gong, the doorbell. The louder, the further
// away it still hears it. After each switch it is deaf for a moment, so the switching (or what
// the switched thing does) can't set it off again right away. A tap claps for you. Plastic: it burns.
import RAPIER from '@dimforge/rapier2d-deterministic-compat';
import type { Sprite } from 'pixi.js';
import { click, nearestAppliance } from '../clicks';
import { Entity, Game, OBJ_GROUPS, register } from '../game';
import { sfx } from '../sound';
import { partView, sprite } from '../view';

const W = 0.7, H = 0.45;
/** It hears a sound of loudness 1 (a bang) up to HEAR units away, quieter ones less far. */
const HEAR = 6;
/** How far the appliance it switches may be; deaf this long after each switch (s). */
const RANGE = 5, DEAF = 1.2;
const LIGHT = { x: 0.19, y: -0.075 };

register({
  kind: 'clapper',
  gives: ['switch'],
  takes: ['sound'],
  upright: true,
  material: { flammable: { ignite: 280, burnTime: 6 }, heatRate: 0.4, sound: 'wood' },

  create(game, e, x, y) {
    const view = partView('clapper', W, H);
    const light = sprite('clapper_light', 0.1, 0.1, LIGHT.x, LIGHT.y);
    view.addChild(light);
    e.rt.light = light;
    game.addPart(e, x, y, 0, [
      RAPIER.ColliderDesc.roundCuboid(W / 2 - 0.05, H / 2 - 0.05, 0.05).setDensity(1).setFriction(0.7).setRestitution(0.1).setCollisionGroups(OBJ_GROUPS),
    ], view);
    e.state.deaf ??= 0;
  },

  update(game, e, dt) { e.state.deaf = Math.max(0, e.state.deaf - dt); },

  /** Not idle while its light shows after a switch. */
  idle: (game, e) => !(e.state.deaf > DEAF - 0.4),

  hear(game, e, n) {
    const c = e.parts[0].body.translation();
    if (e.state.deaf > 0 || Math.hypot(n.x - c.x, n.y - c.y) > HEAR * n.loudness) return;
    clap(game, e);
  },

  poke(game, e) { clap(game, e); return true; },

  render(game, e) {
    (e.rt.light as Sprite).visible = e.state.deaf > DEAF - 0.4;
    void game;
  },
});

function clap(game: Game, e: Entity) {
  e.state.deaf = DEAF;
  const o = e.parts[0].body.translation();
  sfx('click', { x: o.x, y: o.y, pitch: 1.4 });
  click(game, e, game.localToWorld(e.parts[0], LIGHT), nearestAppliance(game, e, o, RANGE));
}
