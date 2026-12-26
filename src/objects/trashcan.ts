// Trash can: whatever lands inside disappears.
import RAPIER from '@dimforge/rapier2d-deterministic-compat';
import { OBJ_GROUPS, register } from '../game';
import { partView } from '../view';

register({
  kind: 'trashcan',
  gives: [],
  takes: [],
  upright: true,
  material: { sound: 'metal' },

  create(game, e, x, y) {
    const box = (hx: number, hy: number, cx: number, cy: number, d = 1.5) =>
      RAPIER.ColliderDesc.cuboid(hx, hy).setTranslation(cx, cy).setDensity(d).setFriction(0.8).setCollisionGroups(OBJ_GROUPS);
    const p = game.addPart(e, x, y, 0, [box(0.45, 0.06, 0, 0.54, 12), box(0.06, 0.6, -0.47, 0), box(0.06, 0.6, 0.47, 0)], partView('trashcan', 1.0, 1.2));
    e.rt.inside = game.world.createCollider(RAPIER.ColliderDesc.cuboid(0.38, 0.45).setTranslation(0, 0.05).setSensor(true), p.body);
  },

  update(game, e) {
    for (const { entity, part } of game.inSensor(e.rt.inside)) {
      if (entity !== e && part === entity.parts[0] && game.held !== part) game.remove(entity);
    }
  },
});
