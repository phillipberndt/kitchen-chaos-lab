// Bread: toasts in heat (white -> golden -> brown -> charcoal), and charcoal catches fire.
// Toast is stiffer and bouncier than fresh bread. Squashed (a rolling pin, a slammed book) it is
// pressed flat, for good; not when blown away, or standing in a toaster's slot.
import RAPIER from '@dimforge/rapier2d-deterministic-compat';
import { Entity, Game, OBJ_GROUPS, register } from '../game';
import { partView, sprite } from '../view';

const COLORS = [0xffffff, 0xffd8a8, 0xd9a066, 0x8d5a3b, 0x3b2a20];
/** Half size of the slice, and half thickness pressed flat (both with the rounding). */
const HALF = 0.38, FLAT = 0.07;

register({
  kind: 'bread',
  gives: ['bread'],
  takes: ['heat'],
  material: { flammable: { ignite: 300, burnTime: 5 }, heatRate: 0.8, sound: 'soft' },

  create(game, e, x, y) {
    const c = RAPIER.ColliderDesc.roundCuboid(HALF - 0.05, HALF - 0.05, 0.05).setDensity(0.4).setFriction(0.8).setRestitution(0.1).setCollisionGroups(OBJ_GROUPS);
    game.addPart(e, x, y, 0, [c], partView('bread', 0.8, 0.8));
    if (e.state.flat) { e.state.flat = false; flatten(game, e); }
    e.state.toast ??= 0;
    e.view.zIndex = 5;
  },

  update(game, e, dt) {
    const p = e.parts[0];
    const before = e.state.toast;
    e.state.toast = Math.min(4, before + dt * Math.max(0, p.T - 100) / 450);
    if (Math.floor(before) !== Math.floor(e.state.toast) && e.state.toast >= 1) {
      p.body.collider(0).setRestitution(Math.min(0.6, 0.15 * e.state.toast + 0.15));
    }
    // Charcoal no longer resists fire.
    if (e.state.toast >= 3.5 && p.T > 200 && p.burn <= 0) p.T = 320;
    void game;
  },

  /** Not idle while it toasts. */
  idle: (game, e) => !(e.parts[0].T > 100 && e.state.toast < 4),

  // Pressed under or against something, not blown away (dynamite, a rocket's nose), and not while
  // it stands in a gap (a toaster's slot), where it would sink in out of sight.
  squash(game, e) {
    const p = e.parts[0], v = p.body.linvel(), t = p.body.translation(), self = (o: Entity) => o === e;
    const side = (dx: number) => game.rayHit(t, { x: dx, y: 0 }, HALF + 0.15, self);
    if (!e.state.flat && Math.hypot(v.x, v.y) < 3 && !(side(1) && side(-1))) flatten(game, e);
  },

  render(game, e) {
    const t = e.state.toast, i = Math.min(3, Math.floor(t)), f = t - i;
    const a = COLORS[i], b = COLORS[i + 1];
    const mix = (s: number) => Math.round(((a >> s) & 255) * (1 - f) + ((b >> s) & 255) * f) << s;
    if (e.parts[0].burn <= 0) (e.parts[0].view.children[0] as any).tint = mix(16) | mix(8) | mix(0);
    void game;
  },
});

/** Pressed flat: a thin slab lying level where its bottom was. */
function flatten(game: Game, e: Entity) {
  const p = e.parts[0], t = p.body.translation();
  e.state.flat = true;
  while (p.body.numColliders()) game.world.removeCollider(p.body.collider(0), false);
  game.world.createCollider(RAPIER.ColliderDesc.roundCuboid(HALF - 0.05, FLAT - 0.03, 0.03).setDensity(2).setFriction(0.8).setRestitution(0.1).setCollisionGroups(OBJ_GROUPS), p.body);
  for (const ch of p.view.removeChildren()) ch.destroy();
  p.view.addChild(sprite('bread_flat', 0.88, 0.15));
  p.body.setTranslation({ x: t.x, y: t.y + HALF - FLAT }, true);
  p.body.setRotation(0, true);
  p.body.setAngvel(0, true);
  game.world.propagateModifiedBodyPositionsToColliders();
  game.resetMotion(p);
}
