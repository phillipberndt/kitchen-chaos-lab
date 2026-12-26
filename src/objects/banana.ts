// Banana peel: almost no friction. Anything that lands on it or rolls onto it shoots off fast,
// the way it was going, or (dropped straight down) the way the peel's stem points, and the peel
// squirts out the other way with a squeak: a book dropped on it skids into a domino row, a toy car
// gets a boost, a domino set on it skates off. The peel itself slides along when pushed. A tap
// while building turns it round; a tap while running flicks it along. Organic: heat browns it, fire burns it.
import RAPIER from '@dimforge/rapier2d-deterministic-compat';
import type { Sprite } from 'pixi.js';
import { Entity, Game, OBJ_GROUPS, Part, register, rot } from '../game';
import { sfx } from '../sound';
import { partView } from '../view';

const W = 0.8, H = 0.28, HALF_W = 0.36, HALF_H = 0.06, BODY_Y = 0.08;
/** What lands on it leaves at this speed (units/s) at least; the peel squirts back at PEEL. */
const SLIP = 5, PEEL = 3;
/** For this many seconds after, what slipped stays slippery everywhere (it skids on along the floor). */
const SKID = 0.8;
/** Above BROWN_T °C it browns, fully after BROWN_DOSE degree-seconds. */
const BROWN_T = 60, BROWN_DOSE = 120;

register({
  kind: 'banana',
  gives: ['slide', 'push'],
  takes: ['push', 'weight', 'heat', 'fire'],
  material: { flammable: { ignite: 280, burnTime: 4 }, heatRate: 0.5, sound: 'soft' },

  create(game, e, x, y) {
    e.state.dir ??= 1;
    e.state.brown ??= 0;
    const view = partView('banana', W, H);
    e.rt.sprite = view.children[0];
    const c = RAPIER.ColliderDesc.roundCuboid(HALF_W - HALF_H, 0.001, HALF_H - 0.001).setTranslation(0, BODY_Y).setDensity(0.6)
      .setFriction(0).setFrictionCombineRule(RAPIER.CoefficientCombineRule.Min).setRestitution(0.05).setCollisionGroups(OBJ_GROUPS);
    const p = game.addPart(e, x, y, 0, [c], view);
    p.body.setLinearDamping(0.6);
    e.rt.on = new Set<Part>();
  },

  buildPoke(game, e) { e.state.dir = -e.state.dir; void game; },

  poke(game, e) {
    const p = e.parts[0], d = rot(p.body.rotation(), { x: e.state.dir, y: 0 });
    p.body.applyImpulse({ x: -d.x * p.body.mass() * PEEL, y: -p.body.mass() }, true);
    squeak(game, p);
    return true;
  },

  update(game, e, dt) {
    const p = e.parts[0], s = e.state;
    s.brown = Math.min(1, s.brown + dt * Math.max(0, p.T - BROWN_T) / BROWN_DOSE);
    // What newly rests on its top shoots off.
    const up = rot(p.body.rotation(), { x: 0, y: -1 }), on = new Set<Part>(), c = p.body.collider(0);
    const fresh: { entity: Entity; part: Part }[] = [];
    game.world.contactPairsWith(c, (o) => {
      const i = game.info(o);
      if (!i || i.part === p) return;
      game.world.contactPair(c, o, (m, flipped) => {
        const n = m.normal(), k = flipped ? -1 : 1;
        if (m.numContacts() === 0 || (n.x * up.x + n.y * up.y) * k < 0.5) return;
        on.add(i.part);
        if (!e.rt.on.has(i.part) && !fresh.some((f) => f.entity === i.entity)) fresh.push(i);
      });
    });
    e.rt.on = on;
    for (const f of fresh) slip(game, e, f.entity, f.part);
    regrip(game, game.time);
  },

  /** Not idle while heat browns it. */
  idle: (game, e) => !(e.parts[0].T > BROWN_T && e.state.brown < 1),

  // Burnt up mid-skid: what slipped gets its grip back first (binned or lost, it skids until Stop).
  burnOut(game, e) {
    regrip(game, Infinity);
    game.remove(e);
  },

  render(game, e) {
    const b = e.state.brown, p = e.parts[0], sp = e.rt.sprite as Sprite;
    sp.scale.x = Math.abs(sp.scale.x) * e.state.dir;
    if (p.burn > 0 || p.burnt) return;
    // Yellow to brown: tinting the yellow towards #8d5a3b-ish.
    const ch = (a: number, z: number) => Math.round(a + (z - a) * b);
    sp.tint = (ch(255, 150) << 16) | (ch(255, 100) << 8) | ch(255, 70);
    void game;
  },
});

/**
 * Colliders of what slipped, shared by all peels: their own grip to give back, and until when they
 * skid. The first peel keeps the grip (a second slip only extends the skid), and any peel gives it
 * back when the skid is over.
 */
const skidsIn = new WeakMap<RAPIER.World, Map<RAPIER.Collider, { f: number; rule: RAPIER.CoefficientCombineRule; until: number }>>();
/** The skids of the game's physics world (each load starts a new world, see Game.clear). */
function skids(game: Game) {
  let m = skidsIn.get(game.world);
  if (!m) skidsIn.set(game.world, (m = new Map()));
  return m;
}

/** Skids over by `now` get their grip back. */
function regrip(game: Game, now: number) {
  const all = skids(game);
  for (const [c, k] of all) {
    if (now < k.until) continue;
    if (c.isValid()) { c.setFriction(k.f); c.setFrictionCombineRule(k.rule); }
    all.delete(c);
  }
}

/** Sends `o` (which just came onto the peel) off along it, and the peel the other way. */
function slip(game: Game, e: Entity, o: Entity, part: Part) {
  const kind = o.def.kind;
  if (kind === 'stroke' || kind === 'string' || part.tag === 'rope' || game.held === part || !part.body.isDynamic()) return;
  if (game.pins.some((pin) => pin.entity === o)) return;
  const p = e.parts[0], tan = rot(p.body.rotation(), { x: 1, y: 0 });
  const v = part.body.linvel(), along = v.x * tan.x + v.y * tan.y, across = -v.x * tan.y + v.y * tan.x;
  // Coming along it (rolling on): on the way it goes. Dropped on it: where the stem points.
  const dir = Math.abs(along) > 1.5 && Math.abs(along) > Math.abs(across) ? Math.sign(along) : e.state.dir;
  const dv = Math.max(0, SLIP - along * dir);
  if (dv <= 0) return;
  for (const q of o.parts) {
    if (q.removed || !q.body.isDynamic()) continue;
    const w = q.body.linvel();
    q.body.setLinvel({ x: w.x + tan.x * dir * dv, y: w.y + tan.y * dir * dv }, true);
    for (let i = 0; i < q.body.numColliders(); i++) {
      const c = q.body.collider(i), k = skids(game).get(c);
      if (k) { k.until = game.time + SKID; continue; }
      skids(game).set(c, { f: c.friction(), rule: c.frictionCombineRule(), until: game.time + SKID });
      c.setFriction(0);
      c.setFrictionCombineRule(RAPIER.CoefficientCombineRule.Min);
    }
  }
  part.body.setAngvel(part.body.angvel() + (game.random() - 0.5) * 3, true);
  const pv = p.body.linvel();
  p.body.setLinvel({ x: pv.x - tan.x * dir * PEEL, y: pv.y - tan.y * dir * PEEL }, true);
  squeak(game, p);
}

function squeak(game: Game, p: Part) {
  const t = p.body.translation();
  sfx('squeak', { x: t.x, y: t.y, pitch: 0.9 + 0.2 * game.random() });
}
