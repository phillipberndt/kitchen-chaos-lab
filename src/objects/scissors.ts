// Scissors: a spring holds them open; squeezing the handles (or a tap) snips them shut, cutting any
// string between the blades. The blades are sharp, so balloons beware.
import RAPIER from '@dimforge/rapier2d-deterministic-compat';
import { BLADE_GROUPS, Entity, Part, register, motorPosition } from '../game';
import { sfx } from '../sound';
import { partView } from '../view';

const OPEN = 0.5;

register({
  kind: 'scissors',
  gives: ['cut', 'sharp'],
  takes: ['push', 'string'],
  material: { sharp: true, metal: true },

  create(game, e, x, y) {
    const cols = () => [
      RAPIER.ColliderDesc.ball(0.17).setTranslation(-0.3, 0).setDensity(1).setFriction(0.6).setCollisionGroups(BLADE_GROUPS),
      RAPIER.ColliderDesc.convexHull(new Float32Array([0, -0.07, 0.7, 0, 0, 0.07]))!.setDensity(1.5).setFriction(0.6).setCollisionGroups(BLADE_GROUPS),
    ];
    const a = game.addPart(e, x, y, -OPEN / 2, cols(), partView('scissors_blade_a', 1.2, 0.4, 0.1, 0));
    const b = game.addPart(e, x, y, OPEN / 2, cols(), partView('scissors_blade_b', 1.2, 0.4, 0.1, 0));
    e.rt.hinge = game.joint(RAPIER.JointData.revolute({ x: 0, y: 0 }, { x: 0, y: 0 }), a.body, b.body);
    // Revolute limits only take effect when set on the created joint.
    (e.rt.hinge as RAPIER.RevoluteImpulseJoint).setLimits(0, 0.7);
    a.view.zIndex = 1;
    e.state.snip ??= 0;
  },

  update(game, e, dt) {
    const [a, b] = e.parts;
    if (a.removed || b.removed) return;
    e.state.snip = Math.max(0, e.state.snip - dt);
    // Held open stiffly: lying on the floor, their own weight on the hinge spreads the two halves
    // touching it apart (an A-frame), which shuts them.
    motorPosition((e.rt.hinge as RAPIER.RevoluteImpulseJoint), e.state.snip > 0 ? 0 : OPEN, e.state.snip > 0 ? 300 : 10000, e.state.snip > 0 ? 20 : 1000);
    const angle = b.body.rotation() - a.body.rotation();
    const closing = angle < (e.rt.lastAngle ?? angle) - 1e-4;
    e.rt.lastAngle = angle;
    if (angle > 0.35 || !closing) return;
    // Cut rope inside the wedge between the blades (in blade A's frame, blade B points at `angle`).
    const cuts: [Entity, Part][] = [];
    for (const other of game.entities.values()) {
      for (const p of other.parts) {
        if (p.removed || p.tag !== 'rope') continue;
        const l = game.worldToLocal(a, p.body.translation());
        const d = Math.hypot(l.x, l.y), phi = Math.atan2(l.y, l.x);
        if (d > 0.05 && d < 0.72 && phi > Math.min(0, angle) - 0.15 && phi < Math.max(0, angle) + 0.15) cuts.push([other, p]);
      }
    }
    for (const [o, p] of cuts) game.removePart(o, p);
  },

  poke(game, e) {
    e.state.snip = 0.35;
    sfx('snip', e.parts[0].body.translation());
    void game;
    return true;
  },
});
