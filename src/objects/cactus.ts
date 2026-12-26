// Cactus: a heavy terracotta pot with a spiny cactus in it. It stands upright and is hard to tip.
// Knocked over, it rocks back upright from any angle except upside down: the righting torque
// works below about 75 degrees and the heavy pot rolls it there from further over. It stands
// square on what it stands on, so on a ramp it leans with the slope and stays put. It is sharp, so the shared rules do the rest: balloons that touch it pop, eggs that hit it crack,
// a sandbag dropped on it is slit and leaks, a trampoline it lands on rips.
// Hidden guide: something that minds spines (a balloon, an egg, a sandbag), let go roughly above
// the cactus, lines up and comes down right on it.
import RAPIER from '@dimforge/rapier2d-deterministic-compat';
import { clearBelow } from '../assists';
import { Game, OBJ_GROUPS, Part, register, wrap } from '../game';
import { partView } from '../view';

/** Sprite size; the part's origin is the sprite's center. */
const W = 0.7, H = 1.15;
/** How far to the side and above the cactus's top a release still counts as aimed at it. */
const AIM_X = 0.8, AIM_UP = 3;
/** Tilts below RIGHT_UP (radians) get a righting torque of RIGHT_K per radian; under FLAT it stands square already. */
const RIGHT_UP = 1.3, RIGHT_K = 20, FLAT = 0.06;

register({
  kind: 'cactus',
  gives: ['sharp', 'weight'],
  takes: ['push'],
  material: { sharp: true, heatRate: 0.2, sound: 'thud' },
  upright: true,

  create(game, e, x, y) {
    const green = (hx: number, hy: number, cx: number, cy: number) =>
      RAPIER.ColliderDesc.cuboid(hx, hy).setTranslation(cx, cy).setDensity(0.6).setFriction(0.8).setCollisionGroups(OBJ_GROUPS);
    const pot = RAPIER.ColliderDesc.convexHull(new Float32Array([-0.32, 0.18, 0.32, 0.18, 0.23, 0.555, -0.23, 0.555]))!
      .setDensity(8).setFriction(0.5).setRestitution(0).setCollisionGroups(OBJ_GROUPS);
    const p = game.addPart(e, x, y, 0, [
      pot,
      green(0.13, 0.35, 0, -0.15),
      green(0.06, 0.17, 0.25, -0.2),
      green(0.06, 0.14, -0.24, -0.1),
    ], partView('cactus', W, H));
    p.body.setAngularDamping(1.5);
  },

  update(game, e, dt) {
    // Bottom-heavy like a roly-poly toy: knocked askew (a bang, a shove), it rocks back upright.
    const p = e.parts[0];
    if (game.held === p) return;
    // Tilt against what the pot stands on (a ramp, a plank), not against the vertical, so on a slope it rests.
    const r = p.body.rotation(), s = support(game, p), a = wrap(r - s);
    // Not waking it: one stuck leaning (against a wall) falls asleep.
    if (Math.abs(a) < RIGHT_UP && Math.abs(a) > FLAT && !p.body.isSleeping()) p.body.applyTorqueImpulse(-a * RIGHT_K * dt, false);
  },

  catchRelease(game, e, other) {
    if (!other.def.takes.includes('sharp') || other.parts.length !== 1) return false;
    const p = e.parts[0], top = game.localToWorld(p, { x: 0, y: -0.5 });
    const q = other.parts[0], o = q.body.translation();
    if (Math.abs(o.x - top.x) > AIM_X || o.y > top.y - 0.1 || o.y < top.y - AIM_UP || !clearBelow(game, other, e, o, top.y)) return false;
    q.body.setTranslation({ x: top.x, y: o.y }, true);
    q.body.setLinvel({ x: 0, y: Math.max(0, q.body.linvel().y) }, true);
    return true;
  },
});

/** Angle of the surface under the pot (0 for a floor), from its most upward contact normal; 0 with nothing below it. */
function support(game: Game, p: Part) {
  const pot = p.body.collider(0);
  let best: { x: number; y: number } | null = null;
  game.world.contactPairsWith(pot, (o) => {
    if (o.isSensor() || o.parent() === p.body) return;
    game.world.contactPair(pot, o, (m, flipped) => {
      if (m.numContacts() === 0) return;
      // n points from the first collider to the second; with k it points from the pot into what it touches.
      const n = m.normal(), k = flipped ? -1 : 1;
      if (n.y * k > 0.6 && (!best || n.y * k > best.y)) best = { x: n.x * k, y: n.y * k };
    });
  });
  const n = best as { x: number; y: number } | null;
  return n ? Math.atan2(-n.x, n.y) : 0;
}
