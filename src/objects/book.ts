// Book: a heavy hardcover block, for domino lines, ramps and weights. Dropped from a height it
// lands with a slam: a whoosh of air along the floor (blows out candles, scatters popcorn), and
// whatever soft thing it lands on gets squashed (balloons pop, a puffed popcorn bag bursts).
// It burns, slowly.
import RAPIER from '@dimforge/rapier2d-deterministic-compat';
import { Entity, OBJ_GROUPS, register } from '../game';
import { sfx } from '../sound';
import { partView } from '../view';

const W = 1.1, H = 0.3;
/** Falling faster than this (units/s) and stopping short is a slam (about a 0.5 unit drop). */
const SLAM_SPEED = 4.2;
const SLAM_TIME = 0.3;

register({
  kind: 'book',
  gives: ['push', 'weight', 'wind'],
  takes: ['push', 'fire'],
  material: { flammable: { ignite: 330, burnTime: 20 }, heatRate: 0.15, sound: 'wood' },

  create(game, e, x, y) {
    const c = RAPIER.ColliderDesc.roundCuboid(W / 2 - 0.03, H / 2 - 0.03, 0.03).setDensity(2.5).setFriction(0.7).setRestitution(0.05).setCollisionGroups(OBJ_GROUPS);
    game.addPart(e, x, y, 0, [c], partView('book', W, H));
    e.state.slam ??= 0;
  },

  update(game, e, dt) {
    const p = e.parts[0];
    e.state.slam = Math.max(0, e.state.slam - dt);
    const v = p.body.linvel(), vy = v.y, before = e.rt.vy ?? 0;
    e.rt.vy = vy;
    if (game.held === p || before < SLAM_SPEED || vy > before * 0.4) return;
    // It stopped short: what did it land on?
    const under: Entity[] = [];
    game.touching(p, ({ entity }) => { if (!under.includes(entity)) under.push(entity); });
    e.state.slam = SLAM_TIME;
    const t = p.body.translation();
    sfx('slam', { x: t.x, y: t.y });
    game.fx('dust', t.x - W / 2, t.y + H / 2);
    game.fx('dust', t.x + W / 2, t.y + H / 2);
    for (const o of under) if (!o.removed) o.def.squash?.(game, o);
  },

  // The slam: a short gust squeezed out to both sides, slightly upwards.
  winds(game, e) {
    if (e.state.slam <= 0) return [];
    const t = e.parts[0].body.translation(), k = e.state.slam / SLAM_TIME;
    return [-1, 1].map((s) => ({ x: t.x + s * W * 0.4, y: t.y - 0.3, dx: s * Math.cos(0.3), dy: -Math.sin(0.3), len: 3.5, width: 1.6, strength: 18 * k }));
  },
});
