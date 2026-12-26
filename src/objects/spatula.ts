// Spatula: a flat metal turner whose wooden handle rises off the table on a bent neck, a little
// catapult. Hit the handle (something dropped on it, a toppling domino, a marble rolling into its
// neck, or a tap) and the blade kicks up: what lies on it is thrown up and forward over the handle
// in a high arc, turning over once on the way (a pancake flip), always just as far, so a machine
// can aim it (an egg about 3.5 units off, into a pan, onto a trampoline). Heavy things only hop,
// tacked ones stay; something landing on the blade is no hit. Unlike the frying pan, which flips
// in place, it throws. Metal: the magnet pulls it; on a running toaster or over a flame it heats
// up fast and passes the heat on to what lies on it (an egg fries, bread toasts), glowing.
// Hidden guides: something small let go above the blade lands in its middle; let go above the
// handle it drops straight down onto it, so it hits it.
import RAPIER from '@dimforge/rapier2d-deterministic-compat';
import { clearBelow, placeUpright } from '../assists';
import { AMBIENT, Entity, Game, GRAVITY, OBJ_GROUPS, Part, register, rot, mass } from '../game';
import { sfx } from '../sound';
import { heatAt, hotWindAt, towards } from '../systems';
import { partView } from '../view';

/** Blade half length and half thickness (origin: its middle); the neck's and the handle's center, half length and angle. */
const BLADE = 0.32, BLADE_T = 0.03;
const NECK = { x: 0.45, y: -0.09, half: 0.17, a: -0.62 };
const HANDLE = { x: 0.84, y: -0.27, half: 0.28, a: -0.32 };
/** Hits further out along the spatula than this (local x) are on the handle side. */
const HANDLE_X = 0.36;
/** A throw: speed for things up to THROW_M heavy (heavier ones slower), elevation (rad, forward = +x). */
const THROW_V = 9, THROW_M = 0.5, ELEVATION = 1.05;
/** Something hitting the handle with at least HIT_P momentum (mass times speed lost) throws. */
const HIT_P = 0.4;
/** The blade's kick (rad/s, turning about the blade's back edge), and no new throw this soon after one. */
const KICK = 5, GAP = 0.5;

register({
  kind: 'spatula',
  gives: ['launch', 'lever', 'metal', 'heat'],
  takes: ['weight', 'push', 'heat', 'metal'],
  // Its temperature is tracked in update(), from the hottest spot under the blade (heatRate 0 here).
  material: { metal: true, heatRate: 0, sound: 'metal' },

  create(game, e, x, y) {
    const box = (hx: number, hy: number, cx: number, cy: number, a: number, d: number, f = 0.8) =>
      RAPIER.ColliderDesc.cuboid(hx, hy).setTranslation(cx, cy).setRotation(a).setDensity(d).setFriction(f).setRestitution(0.05).setCollisionGroups(OBJ_GROUPS);
    // The blade is heavy metal and the handle light wood, so it rests on the blade with the handle up.
    game.addPart(e, x, y, 0, [
      box(BLADE, BLADE_T, 0, 0, 0, 8, 1),
      box(NECK.half, 0.025, NECK.x, NECK.y, NECK.a, 4),
      box(HANDLE.half, 0.055, HANDLE.x, HANDLE.y, HANDLE.a, 0.8),
    ], partView('spatula', 1.45, 0.5, 0.405, -0.2));
    e.view.zIndex = 2;
  },

  update(game, e, dt) {
    const p = e.parts[0];
    const h = Math.max(...[-0.25, 0, 0.25].map((x) => { const q = game.localToWorld(p, { x, y: 0.1 }); return heatAt(game, q.x, q.y, p); }), hotWindAt(game, p.body.translation()));
    p.T = towards(p.T, AMBIENT + Math.min(h, 330), Math.min(1, 1.5 * dt));
  },


  hit(game, e, part, at, speed, by) {
    if (e.parts.includes(game.held!) || game.time - (e.rt.flipAt ?? -1) < GAP) return;
    if (game.worldToLocal(part, at).x < HANDLE_X || by.parts.includes(game.held!)) return;
    if (speed * mass(by) >= HIT_P) flip(game, e);
  },

  poke(game, e) { flip(game, e); return true; },

  catchRelease(game, e, other) {
    const p = e.parts[0];
    if (other.def.appliance || mass(other) > 1 || Math.cos(p.body.rotation()) < 0.8) return false;
    const main = other.parts[0], l = game.worldToLocal(p, main.body.translation());
    if (l.y > -0.1 || l.y < -3 || l.x < -BLADE - 0.25 || l.x > HANDLE.x + HANDLE.half + 0.2) return false;
    if (!clearBelow(game, other, e, main.body.translation(), p.body.translation().y)) return false;
    if (l.x < HANDLE_X) {
      // Over the blade: onto its middle.
      placeUpright(game, other, p, game.localToWorld(p, { x: -0.04, y: Math.max(l.y, -0.6) }));
      return true;
    }
    // Over the handle: straight down onto it, from where it was let go.
    const to = game.localToWorld(p, { x: Math.min(Math.max(l.x, 0.65), 1.0), y: l.y }), t = main.body.translation();
    for (const q of other.parts) {
      if (q.removed) continue;
      const qt = q.body.translation();
      q.body.setTranslation({ x: qt.x + to.x - t.x, y: qt.y + to.y - t.y }, true);
      q.body.setLinvel({ x: 0, y: Math.max(0, q.body.linvel().y) }, true);
    }
    game.world.propagateModifiedBodyPositionsToColliders();
    return false;
  },

  emitters(game, e) {
    const p = e.parts[0];
    if (p.T < AMBIENT + 10) return [];
    const c = game.localToWorld(p, { x: 0, y: -0.1 });
    return [{ x: c.x, y: c.y, T: p.T, r: 0.5, part: p }];
  },

  render(game, e) {
    const k = Math.min(1, Math.max(0, (e.parts[0].T - 80) / 250));
    (e.parts[0].view.children[0] as any).tint = (255 << 16) | (Math.round(255 - 60 * k) << 8) | Math.round(255 - 90 * k);
    void game;
  },
});

/** What lies on the blade: entities touching it from above, over the blade (one part each). */
function onBlade(game: Game, e: Entity): Map<Entity, Part> {
  const p = e.parts[0], out = new Map<Entity, Part>();
  game.touching(p, ({ entity, part }) => {
    if (entity === e || out.has(entity) || part.tag === 'rope') return;
    const l = game.worldToLocal(p, part.body.translation());
    if (l.x > -BLADE - 0.15 && l.x < HANDLE_X && l.y < 0) out.set(entity, part);
  });
  return out;
}

/**
 * The blade kicks up (turning about its back edge) and everything on it flies off up and forward,
 * light things at THROW_V, turning over once. Pinned and held things stay.
 */
function flip(game: Game, e: Entity) {
  const p = e.parts[0], b = p.body;
  e.rt.flipAt = game.time;
  const items = onBlade(game, e);
  for (const pin of game.pins) items.delete(pin.entity);
  for (const [o] of items) if (o.parts.includes(game.held!)) items.delete(o);
  const edge = game.localToWorld(p, { x: BLADE, y: BLADE_T }), com = b.worldCom();
  sfx('metal', { ...edge, strength: 0.6, pitch: 1.2 });
  if (items.size) sfx('whoosh', { ...edge, strength: 0.6 });
  // Kick: turning clockwise about the blade's back edge, which stays put.
  if (b.angvel() < KICK) {
    const r = { x: com.x - edge.x, y: com.y - edge.y };
    b.setAngvel(KICK, true);
    b.setLinvel({ x: -KICK * r.y, y: KICK * r.x }, true);
  }
  const d = rot(b.rotation(), { x: Math.cos(ELEVATION), y: -Math.sin(ELEVATION) });
  for (const [o] of items) {
    const u = THROW_V * Math.min(1, THROW_M / mass(o));
    // Half a turn during the flight up and down, turning forward; a heavy thing barely lifted just hops.
    const vy = u * Math.sin(ELEVATION), spin = u > THROW_V / 2 ? Math.PI * GRAVITY / (2 * vy) : 0;
    for (const q of o.parts) {
      if (q.removed) continue;
      q.body.setLinvel({ x: d.x * u, y: d.y * u }, true);
      q.body.setAngvel(spin, true);
      game.resetMotion(q);
    }
  }
}
