// Marble and domino: the classic chain-reaction basics.
import RAPIER from '@dimforge/rapier2d-deterministic-compat';
import { OBJ_GROUPS, register } from '../game';
import { partView } from '../view';

register({
  kind: 'marble',
  gives: ['roll', 'push'],
  takes: ['push', 'slope'],
  material: { heatRate: 0.4, sound: 'glass' },
  create(game, e, x, y) {
    const c = RAPIER.ColliderDesc.ball(0.2).setDensity(3).setFriction(0.4).setRestitution(0.35).setCollisionGroups(OBJ_GROUPS);
    game.addPart(e, x, y, 0, [c], partView('marble', 0.4, 0.4));
  },
});

register({
  kind: 'domino',
  gives: ['push'],
  takes: ['push', 'roll'],
  material: { floats: true, flammable: { ignite: 350, burnTime: 6 }, sound: 'wood' },
  create(game, e, x, y) {
    const c = RAPIER.ColliderDesc.cuboid(0.1, 0.4).setDensity(1).setFriction(0.6).setCollisionGroups(OBJ_GROUPS);
    game.addPart(e, x, y, 0, [c], partView('domino', 0.2, 0.8));
  },
});
