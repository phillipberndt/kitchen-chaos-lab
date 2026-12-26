// Microwave popcorn bag: in heat (a running toaster, a candle, fire) it puffs up, jiggles, and
// bursts into a shower of popcorn that shoves everything nearby. A book slammed onto a puffed bag
// bursts it early. The popcorn pieces are light: fans blow them around, heat burns them.
import RAPIER from '@dimforge/rapier2d-deterministic-compat';
import { Entity, Game, OBJ_GROUPS, Part, register } from '../game';
import { sfx } from '../sound';
import { partView, sprite } from '../view';

/** Flat and fully puffed size (world units). */
const W0 = 0.8, H0 = 0.4, W1 = 0.86, H1 = 0.7;
/** Puffing starts above POP_T °C and goes faster the hotter it is; at puff 1 it bursts. */
const POP_T = 90, PUFF_RATE = 1 / 110;
const PIECES = 12, COLS = 4;

const size = (puff: number) => ({ w: W0 + (W1 - W0) * puff, h: H0 + (H1 - H0) * puff });

function bagCollider(puff: number) {
  const { w, h } = size(puff), r = 0.05 + 0.12 * puff;
  return RAPIER.ColliderDesc.roundCuboid(w / 2 - r, h / 2 - r, r).setDensity(0.5).setFriction(0.6).setRestitution(0.2).setCollisionGroups(OBJ_GROUPS);
}

register({
  kind: 'popcornbag',
  gives: ['push', 'popcorn'],
  takes: ['heat', 'fire', 'weight'],
  material: { flammable: { ignite: 420, burnTime: 3 }, airFilled: true, soaks: true, heatRate: 0.6 },

  create(game, e, x, y) {
    e.state.puff ??= 0;
    const view = partView('popcornbag', W0, H0);
    const puffed = sprite('popcornbag_puffed', W1, H1);
    view.addChild(puffed);
    e.rt.flat = view.children[0];
    e.rt.puffed = puffed;
    game.addPart(e, x, y, 0, [bagCollider(e.state.puff)], view);
    e.rt.built = e.state.puff;
  },

  update(game, e, dt) {
    const p = e.parts[0];
    if (p.burn > 0 || (e.rt.squash && e.state.puff > 0.25)) { burst(game, e); return; }
    e.rt.squash = false;
    if (p.T > POP_T) e.state.puff = Math.min(1, e.state.puff + dt * (p.T - POP_T) * PUFF_RATE);
    if (e.state.puff >= 1) { burst(game, e); return; }
    if (e.state.puff - e.rt.built > 0.12) reshape(game, e, p);
    // Kernels popping inside: little kicks.
    if (e.state.puff > 0.15 && game.random() < dt * 12 * e.state.puff) {
      p.body.applyImpulse({ x: (game.random() - 0.5) * 0.06, y: -game.random() * 0.08 * e.state.puff }, true);
      sfx('popcorn', { ...p.body.translation(), strength: 0.25 + 0.3 * e.state.puff });
    }
  },

  /** Not idle while it puffs up (hot), nor once puffed: kernels keep popping (game.random every step). */
  idle: (_game, e) => e.parts[0].T <= POP_T && e.state.puff <= 0.15,

  // Sat on hard: a puffed bag bursts on its next step (not inside the squasher's update).
  squash(game, e) { e.rt.squash = true; void game; },

  render(game, e) {
    const puff = e.state.puff, { w, h } = size(puff);
    const flat = puff < 0.5;
    e.rt.flat.visible = flat;
    e.rt.puffed.visible = !flat;
    const s = flat ? e.rt.flat : e.rt.puffed;
    s.width = w; s.height = h;
    void game;
  },
});

/** Swaps in a bigger collider as the bag puffs up (carrying over a ghosted carry, see Game.ghost). */
function reshape(game: Game, e: Entity, p: Part) {
  const old = p.body.collider(0), groups = old.collisionGroups();
  const c = game.world.createCollider(bagCollider(e.state.puff).setCollisionGroups(groups), p.body);
  const ghost = e.rt.ghostGroups as Map<number, number> | undefined;
  if (ghost?.has(old.handle)) { ghost.set(c.handle, ghost.get(old.handle)!); ghost.delete(old.handle); }
  game.world.removeCollider(old, true);
  // Grow upwards if it sits on something, rather than pushing into it.
  const dh = size(e.state.puff).h - size(e.rt.built).h, t = p.body.translation();
  p.body.setTranslation({ x: t.x, y: t.y - dh / 2 }, true);
  e.rt.built = e.state.puff;
}

/** Bang: the bag is gone, popcorn flies out of where it was and everything close gets a shove. */
function burst(game: Game, e: Entity) {
  const p = e.parts[0], c = p.body.translation(), v = p.body.linvel();
  const { w, h } = size(e.state.puff);
  const spots = Array.from({ length: PIECES }, (_, i) => {
    const lx = ((i % COLS) + 0.5) / COLS - 0.5, ly = (Math.floor(i / COLS) + 0.5) / (PIECES / COLS) - 0.5;
    return { lx, at: game.localToWorld(p, { x: lx * (w - 0.2), y: ly * (h - 0.2) }) };
  });
  game.remove(e);
  game.fx('bang', c.x, c.y);
  game.fx('smoke', c.x, c.y - 0.2);
  sfx('burst', c);
  for (const i of game.inBox(c, { x: 1.4, y: 1.4 })) {
    const t = i.part.body.translation(), dx = t.x - c.x, dy = t.y - c.y, d = Math.hypot(dx, dy);
    if (d > 0.01 && d < 1.4) {
      const k = Math.min(i.part.body.mass(), 1) * 4 * (1 - d / 1.4) / d;
      i.part.body.applyImpulse({ x: dx * k, y: dy * k }, true);
    }
  }
  // Pieces on a grid inside the bag's outline, flying outwards and up.
  for (const { lx, at } of spots) {
    const piece = game.add('popcorn', at.x, at.y);
    const s = 3 + game.random() * 4;
    piece.parts[0].body.setLinvel({ x: v.x + lx * 2 * s + (game.random() - 0.5) * 2, y: v.y - s * (0.8 + game.random() * 0.5) }, true);
    piece.parts[0].body.setAngvel((game.random() - 0.5) * 20, true);
  }
}

register({
  kind: 'popcorn',
  gives: [],
  takes: ['wind', 'heat'],
  dispensable: false,
  material: { flammable: { ignite: 300, burnTime: 1.5 }, heatRate: 0.8, sound: 'soft' },

  create(game, e, x, y) {
    const c = RAPIER.ColliderDesc.ball(0.1).setDensity(0.4).setFriction(0.8).setRestitution(0.35).setCollisionGroups(OBJ_GROUPS);
    const p = game.addPart(e, x, y, game.random() * 6, [c], partView('popcorn', 0.26, 0.26));
    p.body.setLinearDamping(0.6);
    p.body.setAngularDamping(1);
  },
});
