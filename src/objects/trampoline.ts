// Trampoline: a mini trampoline whose mat throws back whatever lands on it, the first time higher
// than it fell, then like a real one, so a dropped thing settles after a few hops. Sharp things
// (scissors) landing on the mat rip it, and so does fire: a ripped mat lets everything fall through.
// Hidden guide: something let go above it drops straight down, and a bit beside the mat, onto it.
import RAPIER from '@dimforge/rapier2d-deterministic-compat';
import { clearBelow } from '../assists';
import { Entity, Game, OBJ_GROUPS, Part, register, rot, STEP, Vec, wrap } from '../game';
import { partView, sprite } from '../view';
import { sfx } from '../sound';
import { extinguish } from '../systems';

/** Mat top in local coordinates; the mat spans |x| < MAT_HALF. */
const MAT_TOP = -0.21, MAT_HALF = 0.72;
/** Speeds towards the mat (units/s): slower than MIN, it just lands; the throw never beats MAX. */
const MIN = 1.6, MAX = 12;
/** Throw speed per landing speed: first landing, and hops that follow within CHAIN seconds. */
const FIRST = 1.4, AGAIN = 0.55, CHAIN = 2.5;

register({
  kind: 'trampoline',
  gives: ['launch', 'bounce'],
  takes: ['roll', 'push', 'sharp', 'fire'],
  upright: true,
  material: { flammable: { ignite: 280, burnTime: 4 }, heatRate: 0.4 },

  create(game, e, x, y) {
    e.state.torn ??= false;
    const box = (hx: number, hy: number, cx: number, cy: number, d: number) =>
      RAPIER.ColliderDesc.cuboid(hx, hy).setTranslation(cx, cy).setDensity(d).setFriction(0.8).setCollisionGroups(OBJ_GROUPS);
    const view = partView('trampoline', 1.8, 0.5);
    const mat = sprite('trampoline_mat', 1.5, 0.12, 0, -0.17);
    const torn = sprite('trampoline_torn', 1.5, 0.24, 0, -0.11);
    view.addChild(mat, torn);
    e.rt.mat = mat; e.rt.tornView = torn;
    const body = game.addPart(e, x, y, 0, [
      box(0.1, 0.065, -0.8, -0.185, 1), box(0.1, 0.065, 0.8, -0.185, 1),
      box(0.05, 0.19, -0.72, 0.06, 1), box(0.05, 0.19, 0.72, 0.06, 1),
      box(0.12, 0.03, -0.72, 0.22, 8), box(0.12, 0.03, 0.72, 0.22, 8),
    ], view);
    if (!e.state.torn) e.rt.matCol = game.world.createCollider(box(MAT_HALF, 0.04, 0, MAT_TOP + 0.04, 0.5).setFriction(0.9), body.body);
    // What is about to land: a slab just above the mat, thicker than anything falls in one step.
    e.rt.zone = game.world.createCollider(RAPIER.ColliderDesc.cuboid(MAT_HALF - 0.02, 0.2).setTranslation(0, MAT_TOP - 0.2).setSensor(true), body.body);
    e.rt.chain = new Map<number, number>();
    e.rt.dip = 0; e.rt.dipV = 0;
  },

  update(game, e, dt) {
    const body = e.parts[0];
    if (body.removed) return;
    const s = e.state;
    const up = rot(body.body.rotation(), { x: 0, y: -1 });
    const base = body.body.linvel();
    // Entity id -> when it was last thrown.
    const chain: Map<number, number> = e.rt.chain;
    // Throws what is about to land in this step, before it touches: a landing the solver has
    // already stopped can't be told from something set down on the mat, and an egg would crack.
    const done = new Set<Entity>();
    for (const { entity, part } of s.torn ? [] : game.inSensor(e.rt.zone)) {
      if (entity === e || done.has(entity) || part.removed) continue;
      if (game.held && entity.parts.includes(game.held)) continue;
      const v = part.body.linvel(), toward = -((v.x - base.x) * up.x + (v.y - base.y) * up.y);
      if (toward < MIN || gap(e, part, up) > toward * STEP * 1.5 + 0.02) continue;
      if (entity.def.material.sharp) { rip(game, e); break; }
      // Tells fragile things (the egg) this was a soft catch, not a hard landing.
      entity.rt.cushioned = game.time;
      // A string bounces segment by segment; anything else as a whole.
      const parts = part.tag === 'rope' ? [part] : entity.parts.filter((q) => !q.removed);
      if (part.tag !== 'rope') done.add(entity);
      const c = chain.get(entity.id), again = c !== undefined && game.time - c < CHAIN;
      const out = Math.min(MAX, toward * (again ? AGAIN : FIRST));
      if (out < MIN && again) continue;
      chain.set(entity.id, game.time);
      for (const q of parts) {
        const qv = q.body.linvel(), n = (qv.x - base.x) * up.x + (qv.y - base.y) * up.y;
        q.body.setLinvel({ x: qv.x + up.x * (out - n), y: qv.y + up.y * (out - n) }, true);
      }
      e.rt.dipV = Math.max(e.rt.dipV, Math.min(3, toward * 0.25));
    }
    if (body.burn > 0 && !s.torn) rip(game, e, false);
    for (const [id, c] of chain) if (game.time - c > CHAIN) chain.delete(id);
    // Mat wobble after a landing (looks only).
    e.rt.dipV += (-e.rt.dip * 400 - e.rt.dipV * 12) * dt;
    e.rt.dip += e.rt.dipV * dt;
  },

  catchRelease(game, e, other) {
    if (e.state.torn) return false;
    const body = e.parts[0];
    if (Math.abs(wrap(body.body.rotation())) > 0.5) return false;
    const main = other.parts[0], p = game.worldToLocal(body, main.body.translation());
    if (Math.abs(p.x) > MAT_HALF + 0.5 || p.y > MAT_TOP - 0.25 || p.y < MAT_TOP - 4) return false;
    if (!clearBelow(game, other, e, main.body.translation(), game.localToWorld(body, { x: p.x, y: MAT_TOP }).y)) return false;
    // Let go over it, it drops straight down: the finger's sideways swing would throw it off the mat.
    // Up to 4 above the mat: players let go of an egg 2-3 above it, where 2 misses most drops.
    const v = body.body.linvel();
    for (const q of other.parts) if (!q.removed) q.body.setLinvel({ x: v.x, y: q.body.linvel().y }, true);
    if (Math.abs(p.x) < MAT_HALF - 0.2) return false;
    // A bit beside the mat: shift it over the mat, keeping its height, so it misses the rim.
    const to = game.localToWorld(body, { x: Math.sign(p.x) * (MAT_HALF - 0.3), y: p.y }), t = main.body.translation();
    for (const q of other.parts) {
      if (q.removed) continue;
      const qt = q.body.translation();
      q.body.setTranslation({ x: qt.x + to.x - t.x, y: qt.y + to.y - t.y }, true);
    }
    game.world.propagateModifiedBodyPositionsToColliders();
    return false; // let the usual straightening run as well
  },

  burnOut(game, e, part) {
    // The mat burns away; the steel frame stays.
    rip(game, e);
    extinguish(part);
  },

  render(game, e) {
    void game;
    e.rt.mat.visible = !e.state.torn;
    e.rt.tornView.visible = e.state.torn;
    e.rt.mat.position.y = -0.17 + Math.max(-0.04, Math.min(0.12, e.rt.dip));
  },
});

/** How far `part` is above the mat (negative: sunk in); Infinity when it isn't over the mat. */
function gap(e: Entity, part: Part, up: Vec) {
  let d = Infinity;
  for (let i = 0; i < part.body.numColliders(); i++) {
    const c = part.body.collider(i);
    if (c.isSensor()) continue;
    const hit = (e.rt.matCol as RAPIER.Collider).contactCollider(c, 0.6);
    if (hit && hit.normal1.x * up.x + hit.normal1.y * up.y > 0.7) d = Math.min(d, hit.distance);
  }
  return d;
}

function rip(game: Game, e: Entity, sound = true) {
  if (e.state.torn) return;
  e.state.torn = true;
  const body: Part = e.parts[0];
  if (e.rt.matCol) { game.world.removeCollider(e.rt.matCol, true); e.rt.matCol = null; }
  const p = game.localToWorld(body, { x: 0, y: MAT_TOP });
  if (sound) { game.fx('bang', p.x, p.y); sfx('balloon', { ...p, pitch: 0.6 }); }
  game.fx('dust', p.x, p.y);
  body.body.wakeUp();
}
