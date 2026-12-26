// Balloon: barely heavier than air, floats up in hot air, pops on sharp things or once heat has
// softened its rubber, and shoves everything nearby.
import RAPIER from '@dimforge/rapier2d-deterministic-compat';
import { Entity, Game, OBJ_GROUPS, register } from '../game';
import { sfx } from '../sound';
import { partView } from '../view';

/** Above SOFT_T °C the rubber softens; it pops after SOFT_DOSE degree-seconds above it. */
const SOFT_T = 60, SOFT_DOSE = 30;

register({
  kind: 'balloon',
  gives: ['push', 'lift'],
  takes: ['heat', 'sharp', 'wind'],
  material: { airFilled: true, heatRate: 0.4 },

  create(game, e, x, y) {
    const c = RAPIER.ColliderDesc.ball(0.34).setTranslation(0, -0.2).setDensity(0.15).setRestitution(0.6).setCollisionGroups(OBJ_GROUPS);
    const p = game.addPart(e, x, y, 0, [c], partView('balloon', 0.7, 1.3));
    p.body.setGravityScale(0.12, true);
    p.body.setLinearDamping(1.2);
    p.body.setAngularDamping(1.5);
  },

  update(game, e, dt) {
    const p = e.parts[0];
    // Heat softens the rubber until it gives: a balloon in a hair dryer's hot wind flies a while first.
    e.state.soft = (e.state.soft ?? 0) + dt * Math.max(0, p.T - SOFT_T) / SOFT_DOSE;
    let hit = e.state.soft >= 1;
    game.touching(p, ({ entity }) => { if (entity.def.material.sharp) hit = true; });
    if (hit) { pop(game, e); return; }
    // Keep the string hanging down: a gentle restoring torque (not waking it, so a still balloon falls asleep).
    if (!p.body.isSleeping()) p.body.applyTorqueImpulse(-p.body.rotation() * 0.002, false);
  },

  /** Not idle while heat softens it towards popping. */
  idle: (game, e) => !(e.parts[0].T > SOFT_T),

  poke(game, e) { pop(game, e); return true; },

  squash(game, e) { pop(game, e); },
});

function pop(game: Game, e: Entity) {
  const c = game.localToWorld(e.parts[0], { x: 0, y: -0.2 });
  game.remove(e);
  sfx('balloon', c);
  for (const i of game.inBox(c, { x: 1.5, y: 1.5 })) {
    const t = i.part.body.translation(), dx = t.x - c.x, dy = t.y - c.y, d = Math.hypot(dx, dy);
    if (d > 0.01 && d < 1.5) {
      const k = Math.min(i.part.body.mass(), 1) * 3 * (1 - d / 1.5) / d;
      i.part.body.applyImpulse({ x: dx * k, y: dy * k }, true);
    }
  }
}
