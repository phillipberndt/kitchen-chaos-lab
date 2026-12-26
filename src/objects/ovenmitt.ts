// Oven mitt: a thick, quilted red mitt lying flat, thumb up. Heat does not go through it
// (Material.insulates, see heatAt in systems.ts): laid over a running toaster, paper or a pan on it
// stays cold, and laid over a candle, what is on it stays cold. It holds hot things: what burns in
// it (a burning domino, a lit candle standing on it) does not set it alight, its heat rises away.
// It is soft: what lands on it comes down gently (an egg, a teacup or a light bulb dropped on it
// stays whole). It burns, slowly: a flame right at it (a candle under it) lights it after a while.
// Hidden guides: something let go above it comes down in it, between thumb and fingertips. Let go
// at a frying pan's handle it slips onto the handle and stays on (picking it up pulls it off); a
// thing landing on it there flips the pan as it would landing on the bare handle. Let go above a
// candle, it is laid on it with its middle on the wick, where it balances.
import RAPIER from '@dimforge/rapier2d-deterministic-compat';
import { clearBelow } from '../assists';
import { AMBIENT, Entity, Game, OBJ_GROUPS, Part, register, rot, STEP, Vec, mass } from '../game';
import { sfx } from '../sound';
import { heatAt, towards } from '../systems';
import { partView } from '../view';

const W = 1.2, H = 0.5;
/** The flat of the mitt (half size, center), and its thumb (ball) on top, near the cuff. */
const SLAB = { hx: 0.57, hy: 0.14, y: 0.08 }, THUMB = { x: -0.07, y: -0.12, r: 0.1 };
/** Where things are held: the middle of its top between thumb and fingertips. */
const IN = { x: 0.26, y: SLAB.y - SLAB.hy };
/** It warms where heat reaches its outside (just off its top, bottom and ends), this fast per second. */
const SAMPLES: Vec[] = [{ x: -0.35, y: -0.1 }, { x: 0.3, y: -0.1 }, { x: -0.3, y: 0.26 }, { x: 0.3, y: 0.26 }, { x: -0.64, y: 0.08 }, { x: 0.64, y: 0.08 }];
const WARM = 0.3;
/** On a pan's handle: its middle this far out along the handle from the handle's middle (the cuff towards the pan). */
const ON_HANDLE = 0.32;
/** Let go with its middle this close to a pan's handle, or up to ABOVE over it, it goes on. */
const HANDLE_R = 0.45, ABOVE = 1.5;
/** A candle's top (candle.ts FLAME); let go with its middle this close beside one, above it, it is laid on it. */
const CANDLE_TOP = { x: 0, y: -0.45 }, CANDLE_R = 0.45;
/** The pan's handle (pan.ts HANDLE), in the pan's frame. */
const PAN_HANDLE = { x: 0.97, y: -0.22, a: -0.08 };

/** Landings slower than MIN units/s need no softening; faster ones keep KEEP of their speed into the cushion. */
const MIN = 1.5, KEEP = 0.3;
/** How far from its middle a thing can still be and land on it (about its half size). */
const REACH = 0.4;
/** How far to either side of its middle a landing thing still counts as coming down on it (about an egg's half width). */
const SIDE = 0.15;

register({
  kind: 'ovenmitt',
  gives: ['cushion', 'insulate'],
  takes: ['heat', 'fire', 'weight'],
  // Its temperature is tracked in update() (heatRate 0 here).
  material: { insulates: true, flammable: { ignite: 380, burnTime: 10 }, heatRate: 0, sound: 'soft' },

  create(game, e, x, y) {
    const c = (d: RAPIER.ColliderDesc) => d.setDensity(0.5).setFriction(1).setRestitution(0).setCollisionGroups(OBJ_GROUPS);
    game.addPart(e, x, y, 0, [
      c(RAPIER.ColliderDesc.roundCuboid(SLAB.hx - 0.06, SLAB.hy - 0.06, 0.06).setTranslation(0, SLAB.y)),
      c(RAPIER.ColliderDesc.ball(THUMB.r).setTranslation(THUMB.x, THUMB.y)),
    ], partView('ovenmitt', W, H));
    e.state.pan ??= null;
  },

  restoreLinks(game, e) { if (e.state.pan !== null && !weld(game, e)) e.state.pan = null; },

  grabbed(game, e) { unweld(game, e); },

  released(game, e) { onHandle(game, e); overCandle(game, e); },

  // A tap while building takes hold of it (grabbed() pulls it off the pan) without a let-go: it goes back on.
  buildPoke(game, e) { onHandle(game, e); },

  update(game, e, dt) {
    const p = e.parts[0], held = game.held === p;
    if (e.state.pan !== null && !game.entities.get(e.state.pan)) unweld(game, e);
    warm(game, e, dt);
    if (e.state.pan === null) for (const o of cushion(game, e, [p], { x: SLAB.hx + 0.4, y: SLAB.hy + 0.5 })) if (mass(o) > 0.1) sfx('soft', { ...o.parts[0].body.translation(), strength: 0.3 });
    if (e.rt.wasHeld && !held) { onHandle(game, e); overCandle(game, e); }
    e.rt.wasHeld = held;
  },


  // On a pan's handle, something landing on it hits the handle: the pan flips.
  hit(game, e, part, at, speed) {
    const pan = e.state.pan !== null ? game.entities.get(e.state.pan) : undefined;
    if (pan && speed > 2 && game.worldToLocal(part, at).y < 0 && game.time - (e.rt.flipT ?? -1) > 0.5) {
      e.rt.flipT = game.time;
      pan.def.poke!(game, pan, pan.parts[0], at);
    }
  },

  // Hidden guide: something let go above it (up to 3 above, a bit to the side) comes down in it.
  catchRelease(game, e, other) {
    const p = e.parts[0], main = other.parts.find((q) => !q.removed);
    if (!main || other.def.appliance || other.def.kind === 'stroke' || e.state.pan !== null || game.pins.some((q) => q.entity === other) || Math.cos(p.body.rotation()) < 0.8) return false;
    const at = game.localToWorld(p, IN), m = main.body.translation();
    if (Math.abs(m.x - at.x) > 0.8 || m.y > at.y - 0.2 || m.y < at.y - 3 || !clearBelow(game, other, e, m, at.y)) return false;
    for (const q of other.parts) {
      if (q.removed) continue;
      const qt = q.body.translation();
      q.body.setTranslation({ x: qt.x + at.x - m.x, y: qt.y }, true);
      q.body.setLinvel({ x: 0, y: Math.max(0, q.body.linvel().y) }, true);
    }
    game.world.propagateModifiedBodyPositionsToColliders();
    return false;
  },
});

/**
 * Its temperature: the hottest heat just outside it (heat coming through it from the other side is
 * stopped by heatAt), so a flame at its tip or under it reaches it, while what lies on it, its
 * heat rising away, hardly does.
 */
function warm(game: Game, e: Entity, dt: number) {
  const p = e.parts[0];
  if (p.burn > 0) return;
  const h = Math.max(...SAMPLES.map((v) => { const q = game.localToWorld(p, v); return heatAt(game, q.x, q.y, p); }));
  p.T = towards(p.T, AMBIENT + Math.min(h, 900), Math.min(1, WARM * dt));
}

/**
 * Soft landing (as bubble wrap, which is softer still): things within `half` of the middle of soft
 * `parts[0]` heading for one of `parts` faster than MIN, about to touch it, are slowed to KEEP of
 * their speed, and marked `rt.cushioned`, so an egg, a teacup or a light bulb landing on it doesn't
 * break. Returns the things it slowed. Also for the teddy bear, and for the jelly with `only` (what
 * breaks: a bouncing marble keeps its bounce).
 */
export function cushion(game: Game, e: Entity, parts: Part[], half: Vec, only?: (o: Entity) => boolean): Entity[] {
  const c = parts[0].body.translation(), base = parts[0].body.linvel(), out: Entity[] = [];
  for (const { entity, part } of game.inBox(c, half)) {
    if (entity === e || out.includes(entity) || part.removed || part.tag === 'rope' || entity.def.kind === 'stroke') continue;
    if ((game.held && entity.parts.includes(game.held)) || (only && !only(entity))) continue;
    const v = part.body.linvel(), rx = v.x - base.x, ry = v.y - base.y, speed = Math.hypot(rx, ry);
    if (speed < MIN) continue;
    // Its middle, or a point SIDE to either side of it across its way (a glancing landing), reaches the soft thing within REACH plus two steps on.
    const t = part.body.translation(), dir = { x: rx / speed, y: ry / speed }, reach = REACH + speed * STEP * 2;
    const rays = [0, SIDE, -SIDE].map((s) => new RAPIER.Ray({ x: t.x - dir.y * s, y: t.y + dir.x * s }, dir));
    if (!parts.some((p) => !p.removed && Array.from({ length: p.body.numColliders() }, (_, i) => p.body.collider(i)).some((k) => !k.isSensor() && rays.some((ray) => k.castRay(ray, reach, true) >= 0)))) continue;
    out.push(entity);
    entity.rt.cushioned = game.time;
    for (const q of entity.parts) {
      if (q.removed) continue;
      const qv = q.body.linvel();
      q.body.setLinvel({ x: base.x + (qv.x - base.x) * KEEP, y: base.y + (qv.y - base.y) * KEEP }, true);
    }
  }
  return out;
}

/** Let go at a frying pan's handle (or above it, nothing in between): it slips on. */
function onHandle(game: Game, e: Entity) {
  if (e.state.pan !== null) return;
  const p = e.parts[0], m = game.localToWorld(p, { x: 0, y: SLAB.y });
  for (const o of game.entities.values()) {
    if (o.def.kind !== 'pan' || o.parts[0].removed) continue;
    const h = game.localToWorld(o.parts[0], PAN_HANDLE), dx = m.x - h.x, dy = m.y - h.y;
    const near = Math.hypot(dx, dy) < HANDLE_R || (Math.abs(dx) < HANDLE_R && dy < 0 && dy > -ABOVE && clearBelow(game, e, o, m, h.y));
    if (!near) continue;
    e.state.pan = o.id;
    // Placed along the handle, then welded on.
    const a = o.parts[0].body.rotation() + PAN_HANDLE.a, at = game.localToWorld(o.parts[0], { x: PAN_HANDLE.x, y: PAN_HANDLE.y });
    const along = rot(a, { x: ON_HANDLE, y: -SLAB.y });
    p.body.setTranslation({ x: at.x + along.x, y: at.y + along.y }, true);
    p.body.setRotation(a, true);
    p.body.setLinvel(o.parts[0].body.linvel(), true);
    p.body.setAngvel(0, true);
    game.resetMotion(p);
    game.world.propagateModifiedBodyPositionsToColliders();
    if (!weld(game, e)) { e.state.pan = null; continue; }
    sfx('soft', { ...at, strength: 0.4 });
    return;
  }
}

/** Let go above a candle (nothing in between), it comes down with its middle on the wick, where it balances. */
function overCandle(game: Game, e: Entity) {
  const p = e.parts[0];
  if (e.state.pan !== null || Math.cos(p.body.rotation()) < 0.8) return;
  const m = game.localToWorld(p, { x: 0, y: SLAB.y });
  for (const o of game.entities.values()) {
    if (o.def.kind !== 'candle' || o.parts[0].removed) continue;
    const top = game.localToWorld(o.parts[0], CANDLE_TOP), dx = top.x - m.x;
    if (Math.abs(dx) > CANDLE_R || m.y > top.y || m.y < top.y - ABOVE || !clearBelow(game, e, o, m, top.y)) continue;
    const t = p.body.translation();
    p.body.setTranslation({ x: t.x + dx, y: t.y }, true);
    game.world.propagateModifiedBodyPositionsToColliders();
    return;
  }
}

/** The weld to the pan in state.pan, as the mitt now sits on it. */
function weld(game: Game, e: Entity): boolean {
  const pan = game.entities.get(e.state.pan), p = e.parts[0];
  if (!pan || pan.def.kind !== 'pan' || pan.parts[0].removed || p.removed) return false;
  const b = pan.parts[0], l = game.worldToLocal(b, p.body.translation());
  e.rt.weld = game.joint(RAPIER.JointData.fixed(l, p.body.rotation() - b.body.rotation(), { x: 0, y: 0 }, 0), b.body, p.body);
  e.view.zIndex = 2; // over the handle
  return true;
}

function unweld(game: Game, e: Entity) {
  const j = e.rt.weld as RAPIER.ImpulseJoint | undefined;
  if (j && game.world.getImpulseJoint(j.handle)) game.world.removeImpulseJoint(j, true);
  e.rt.weld = undefined;
  e.state.pan = null;
  e.view.zIndex = 0;
}
