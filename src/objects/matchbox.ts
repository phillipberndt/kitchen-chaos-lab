// Matchbox: tap it and a match pops out (8 per box). Rub a match across the box (drag it over it
// quickly, anywhere near the box will do, or drag the box over a match) and the match lights. The box is cardboard: if it
// catches fire, the matches inside flare up with a bang and the last few shoot out burning.
import RAPIER from '@dimforge/rapier2d-deterministic-compat';
import { Entity, Game, OBJ_GROUPS, register } from '../game';
import { sfx } from '../sound';
import { partView } from '../view';
import { light } from './match';

const MATCHES = 8, RUB_SPEED = 1.5, RUB_NEEDED = 0.35;
/** Seconds a match just out of the box can't catch fire from heat nearby (a lit one lying on the box). */
const FRESH = 1;

register({
  kind: 'matchbox',
  gives: ['fire'],
  takes: ['heat', 'fire'],
  material: { flammable: { ignite: 200, burnTime: 3 }, soaks: true, heatRate: 0.4 },

  create(game, e, x, y) {
    const c = RAPIER.ColliderDesc.cuboid(0.43, 0.23).setDensity(2.5).setFriction(0.9).setCollisionGroups(OBJ_GROUPS);
    const p = game.addPart(e, x, y, 0, [c], partView('matchbox', 0.9, 0.5));
    // Generous strike zone around the box: a quick swipe near it counts.
    e.rt.strike = game.world.createCollider(RAPIER.ColliderDesc.cuboid(0.65, 0.45).setSensor(true), p.body);
    e.rt.rub = new Map<number, number>();
    e.state.left ??= MATCHES;
  },

  update(game, e, dt) {
    const box = e.parts[0], s = e.state;
    if (box.burn > 0 && !s.flared) { s.flared = true; flare(game, e); }
    const rub = e.rt.rub as Map<number, number>, seen = new Set<number>();
    const bv = box.body.linvel();
    for (const { entity, part } of game.inSensor(e.rt.strike)) {
      if (entity.def.kind !== 'match' || entity.state.lit || entity.state.spent || seen.has(entity.id)) continue;
      seen.add(entity.id);
      // Only the player rubs: a match falling past the box (one just tapped out) doesn't count.
      const rubbing = game.held === box || game.held === part;
      const v = part.body.linvel(), speed = Math.hypot(v.x - bv.x, v.y - bv.y);
      const r = (rub.get(entity.id) ?? 0) + (rubbing && speed > RUB_SPEED ? speed * dt : -dt);
      rub.set(entity.id, Math.max(0, r));
      if (r >= RUB_NEEDED) { light(game, entity, true); rub.delete(entity.id); }
    }
    for (const id of rub.keys()) if (!seen.has(id)) rub.delete(id);
  },

  poke(game, e) {
    if (e.state.left <= 0) return false;
    e.state.left--;
    sfx('tap', { ...e.parts[0].body.translation(), pitch: 0.6 });
    shootMatch(game, e, false);
    return true;
  },

  emitters(game, e) {
    const p = e.parts[0];
    if (p.burn <= 0) return [];
    const t = p.body.translation();
    return [{ x: t.x, y: t.y - 0.2, T: 800, r: 1.3, part: p }];
  },
});

function shootMatch(game: Game, e: Entity, lit: boolean) {
  const box = e.parts[0];
  const at = game.localToWorld(box, { x: 0.1, y: -0.45 });
  const m = game.add('match', at.x, at.y, lit ? { lit: true } : {});
  m.rt.fresh = game.time + FRESH;
  const q = m.parts[0].body;
  q.setRotation(box.body.rotation(), true);
  const bv = box.body.linvel();
  q.setLinvel({ x: bv.x + (lit ? (game.random() - 0.5) * 6 : 1.2), y: bv.y - (lit ? 7 : 4) }, true);
  q.setAngvel((game.random() - 0.5) * (lit ? 12 : 4), true);
}

/** The box caught fire: whoosh, and up to three burning matches shoot out. */
function flare(game: Game, e: Entity) {
  const t = e.parts[0].body.translation();
  game.fx('bang', t.x, t.y);
  game.fx('sparks', t.x, t.y - 0.2);
  sfx('whoosh', { ...t, pitch: 0.7 });
  sfx('bang', { ...t, strength: 0.6, pitch: 1.3 });
  const n = Math.min(3, e.state.left);
  e.state.left -= n;
  for (let i = 0; i < n; i++) shootMatch(game, e, true);
}
