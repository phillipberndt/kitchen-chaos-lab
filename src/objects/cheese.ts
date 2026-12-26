// Cheese wedge: a heavy-ish wedge of holey cheese (the holes are looks only). Heat (a running
// toaster under it, a space heater beside it, a candle) melts it: it sizzles, sags and runs flatter
// and wider, and once soft it sticks to what it touches with the egg's yolk glue: the floor, the
// toaster it sits on, a marble rolling into it. Grabbing it pulls it loose. It burns.
import RAPIER from '@dimforge/rapier2d-deterministic-compat';
import type { Sprite } from 'pixi.js';
import { AMBIENT, Game, Entity, OBJ_GROUPS, register } from '../game';
import { heatAt, towards } from '../systems';
import { sfx } from '../sound';
import { partView } from '../view';
import { glueCut, glueJoint, stick, unglueAll } from './egg';

const W = 1.3, H = 0.8;
/** Its outline (part frame, y down): the foot, the high back on the right, the tip on the left. */
const WEDGE = [-W / 2, H / 2, W / 2, H / 2, W / 2, -H / 2];
/** Where its temperature is measured (part frame), and how fast it follows. */
const SAMPLES = [{ x: -0.35, y: 0.25 }, { x: 0.1, y: 0.25 }, { x: 0.5, y: 0.25 }, { x: 0.5, y: -0.2 }, { x: 0.2, y: 0 }], HEAT_RATE = 0.5;
/** Melts above MELT_T °C, all melted after MELT degree-seconds above it; sticky from STICKY on. */
const MELT_T = 55, MELT = 300, STICKY = 0.2;
/** Melted, it is SAG lower and WIDEN wider (its foot stays); its shape follows in STAGES steps. */
const SAG = 0.4, WIDEN = 0.18, STAGES = 8;

register({
  kind: 'cheese',
  gives: ['sticky'],
  takes: ['heat', 'fire', 'roll'],
  material: { flammable: { ignite: 380, burnTime: 8 }, heatRate: 0 },

  create(game, e, x, y) {
    e.state.melt ??= 0;
    e.state.glue ??= [];
    e.rt.joints = [];
    const view = partView('cheese', W, H);
    e.rt.sprite = view.children[0];
    game.addPart(e, x, y, 0, [], view);
    shape(game, e);
  },

  restoreLinks(game, e) {
    e.state.glue = e.state.glue.filter((g: any) => glueJoint(game, e, g));
  },

  strokeCut(game, e, old, pieceOf) { glueCut(game, e, old, pieceOf); },

  // Picked up (also while building) it comes loose from what it stuck to.
  grabbed(game, e) { unglueAll(game, e); },

  update(game, e, dt) {
    const p = e.parts[0], s = e.state;
    // Its temperature is the hottest over its body (systems.ts measures only a part's center, as
    // broom.ts), so a candle beside its back melts it. Hence heatRate 0.
    const h = Math.max(...SAMPLES.map((v) => { const q = game.localToWorld(p, v); return heatAt(game, q.x, q.y, p); }));
    p.T = towards(p.T, AMBIENT + Math.min(h, 900), Math.min(1, HEAT_RATE * dt));
    if (p.T > MELT_T && s.melt < 1) {
      s.melt = Math.min(1, s.melt + dt * (p.T - MELT_T) / MELT);
      if (Math.floor(s.melt * STAGES) !== e.rt.stage) shape(game, e);
      if (game.time - (e.rt.sizzle ?? -1) > 0.6) { e.rt.sizzle = game.time; sfx('sizzle', { ...p.body.translation(), strength: 0.25 }); }
    }
    if (s.melt >= STICKY) stick(game, e, game.held === p);
  },

  /** Not idle while it melts. */
  idle: (game, e) => !(e.parts[0].T > MELT_T && e.state.melt < 1),

  render(_game, e) {
    const m = e.state.melt, sp = e.rt.sprite as Sprite, sy = 1 - SAG * m, sx = 1 + WIDEN * m;
    sp.scale.set((W / sp.texture.width) * sx, (H / sp.texture.height) * sy);
    sp.position.set(0, (H / 2) * (1 - sy));
    // Warmer, oilier yellow as it melts.
    const g = Math.round(255 - 30 * m), b = Math.round(255 - 110 * m);
    sp.tint = (255 << 16) | (g << 8) | b;
  },
});

/** Its colliders for how far it has melted: lower and wider, the foot where it was. */
function shape(game: Game, e: Entity) {
  const p = e.parts[0], stage = Math.floor(e.state.melt * STAGES), m = stage / STAGES;
  e.rt.stage = stage;
  while (p.body.numColliders()) game.world.removeCollider(p.body.collider(0), false);
  const sy = 1 - SAG * m, sx = 1 + WIDEN * m;
  const v = new Float32Array(WEDGE.map((c, i) => (i % 2 ? H / 2 - (H / 2 - c) * sy : c * sx) * 0.96));
  game.world.createCollider(RAPIER.ColliderDesc.roundConvexHull(v, 0.02)!.setDensity(1.8).setFriction(0.8).setRestitution(0.05)
    .setCollisionGroups(OBJ_GROUPS), p.body);
}
