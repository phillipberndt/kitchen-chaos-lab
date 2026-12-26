// Pogo stick: a steel pogo stick that stands on its foot by itself, leaning a little the way it
// hops. A tap (or something landing on its handlebar, a squash) sets it bouncing: three hops the way
// it leans, each higher than the last (up to about 1.6 units, onto a shelf), boing, boing, BOING.
// What rides on its handlebar is thrown up higher still at each take-off, and something dropped on
// it is thrown back up. Dropped on its foot it boings back up a little. A tap while building turns
// which way it leans; a tap on a fallen one stands it up. Steel: the magnet pulls it.
// Hidden guides: it balances (a real one needs a rider); something let go above it drops onto its
// handlebar.
import RAPIER from '@dimforge/rapier2d-deterministic-compat';
import { clearBelow, turnEntity } from '../assists';
import { settle } from '../build';
import { Entity, Game, OBJ_GROUPS, Part, STEP, register, wrap } from '../game';
import { Container } from 'pixi.js';
import { sprite } from '../view';
import { sfx } from '../sound';

/** Handlebar top and half width, foot bottom (part-local). */
const TOP = -0.75, BAR = 0.25, FOOT = 0.75;
/** Take-off speeds of the hops (units/s up), sideways speed of each; a rider goes RIDE times as fast. */
const HOPS = [6, 7, 8], SIDE = 1.1, RIDE = 1.4;
/** Spring time on the ground between hops (s). */
const SQUASH = 0.08;
/** It leans this much (rad) the way it hops; tipped further than FALLEN it has fallen over. */
const LEAN = 0.05, FALLEN = 0.9;
/** Landing on the handlebar: slower than MIN just lands; the throw back is FIRST times as fast (at most MAX). */
const MIN = 1.6, FIRST = 1.3, MAX = 12;
/** Landing on its foot faster than LAND (no hops left) boings it back up at BACK of the speed. */
const LAND = 4, BACK = 0.45;

register({
  kind: 'pogo',
  gives: ['launch', 'bounce', 'push', 'metal'],
  takes: ['push', 'squash', 'metal'],
  upright: true,
  material: { metal: true, heatRate: 0.5 },

  create(game, e, x, y) {
    const s = e.state;
    s.dir ??= 1;
    s.hops ??= 0;
    const view = new Container();
    const foot = sprite('pogo_foot', 0.16, 0.3, 0, 0.6);
    view.addChild(foot, sprite('pogo', 0.5, 1.33, 0, -0.085));
    e.rt.foot = foot;
    const box = (hx: number, hy: number, cy: number, d: number) =>
      RAPIER.ColliderDesc.cuboid(hx, hy).setTranslation(0, cy).setDensity(d).setFriction(0.7).setCollisionGroups(OBJ_GROUPS);
    const body = game.addPart(e, x, y, 0, [
      box(BAR, 0.05, TOP + 0.05, 1), box(0.035, 0.25, -0.45, 1), box(0.08, 0.41, 0.17, 1), box(0.21, 0.035, 0.295, 1),
      RAPIER.ColliderDesc.ball(0.07).setTranslation(0, FOOT - 0.07).setDensity(3).setFriction(1.2).setCollisionGroups(OBJ_GROUPS),
    ], view);
    e.rt.bar = body.body.collider(0);
    // What sits on, or is about to land on, the handlebar.
    e.rt.zone = game.world.createCollider(RAPIER.ColliderDesc.cuboid(BAR + 0.02, 0.25).setTranslation(0, TOP - 0.25).setSensor(true), body.body);
    e.rt.thrown = new Map<number, number>();
    e.rt.dip = 0; e.rt.dipV = 0;
    e.rt.vy = 0;
  },

  update(game, e, dt) {
    const body = e.parts[0];
    if (body.removed) return;
    const s = e.state, b = body.body;
    const held = !!game.held && e.parts.includes(game.held);
    const a = wrap(b.rotation());
    const down = onFoot(game, e);
    const fallen = Math.abs(a) > FALLEN;
    // Hidden guide: it balances on its foot, leaning the way it hops.
    // (Not waking it: standing still, it falls asleep.)
    if (!held && !fallen && !b.isSleeping()) {
      const want = -(a - LEAN * s.dir) * 10;
      b.setAngvel(b.angvel() + (want - b.angvel()) * 0.3, false);
    }
    // Landed on its foot: the next hop, or a boing back if it was dropped.
    const vy = e.rt.vy;
    e.rt.vy = b.linvel().y;
    if (down && e.rt.air && !held && !fallen) {
      if (s.hops > 0) e.rt.kickAt = game.time + SQUASH;
      else if (vy > LAND) { s.hops = 1; e.rt.back = vy * BACK; e.rt.kickAt = game.time + SQUASH; }
      e.rt.dipV = Math.max(e.rt.dipV, Math.min(3, vy * 0.4));
    }
    e.rt.air = !down;
    if (e.rt.kickAt !== undefined && game.time >= e.rt.kickAt) {
      e.rt.kickAt = undefined;
      if (down && !held && !fallen && s.hops > 0) kick(game, e);
      else s.hops = 0;
    }
    if (held || fallen) s.hops = 0;
    catchLanding(game, e, down && !held && !fallen);
    e.rt.dipV += (-e.rt.dip * 400 - e.rt.dipV * 12) * dt;
    e.rt.dip += e.rt.dipV * dt;
  },

  // Hidden guide: something let go above it (up to 4 above, a bit to the side) drops straight down
  // onto its handlebar.
  catchRelease(game, e, other) {
    const body = e.parts[0];
    if (other.def.appliance || body.removed || Math.cos(body.body.rotation()) < 0.8) return false;
    const main = other.parts.find((q) => !q.removed);
    if (!main) return false;
    const top = game.localToWorld(body, { x: 0, y: TOP }), m = main.body.translation();
    if (Math.abs(m.x - top.x) > BAR + 0.45 || m.y > top.y - 0.2 || m.y < top.y - 4 || !clearBelow(game, other, e, m, top.y)) return false;
    for (const q of other.parts) {
      if (q.removed) continue;
      const qt = q.body.translation();
      q.body.setTranslation({ x: qt.x + top.x - m.x, y: qt.y }, true);
      q.body.setLinvel({ x: 0, y: Math.max(0, q.body.linvel().y) }, true);
    }
    game.world.propagateModifiedBodyPositionsToColliders();
    return false;
  },

  buildPoke(game, e, part) {
    e.state.dir = -e.state.dir;
    turnEntity(game, e, part, LEAN * e.state.dir - part.body.rotation());
    settle(game, [e]);
    sfx('click', { ...e.parts[0].body.translation(), pitch: 1.5 });
  },

  poke(game, e) {
    const b = e.parts[0].body;
    if (Math.cos(b.rotation()) < Math.cos(FALLEN)) {
      // Fallen over: up it gets, onto its foot.
      const t = b.translation();
      b.setTranslation({ x: t.x, y: t.y - 0.7 }, true);
      b.setRotation(0, true);
      b.setLinvel({ x: 0, y: 0 }, true);
      b.setAngvel(0, true);
      game.resetMotion(e.parts[0]);
      return true;
    }
    start(game, e);
    return true;
  },

  squash(game, e) { start(game, e); },

  render(game, e) {
    const body = e.parts[0];
    if (body.removed) return;
    e.rt.foot.position.y = 0.6 - Math.max(-0.03, Math.min(0.12, e.rt.dip));
    void game;
  },
});

/** Sets it bouncing: three hops, the first after a moment on the spring. */
function start(game: Game, e: Entity) {
  if (e.state.hops > 0 || !onFoot(game, e)) return;
  e.state.hops = HOPS.length;
  e.rt.kickAt = game.time + SQUASH;
  e.rt.dipV = Math.max(e.rt.dipV, 2);
  e.parts[0].body.wakeUp();
}

/** One hop: off the ground, the way it leans, throwing up what rides on the handlebar. */
function kick(game: Game, e: Entity) {
  const s = e.state, b = e.parts[0].body;
  const back: number | undefined = e.rt.back;
  e.rt.back = undefined;
  const v = back ?? HOPS[HOPS.length - s.hops];
  s.hops--;
  // A boing back after a drop goes straight up.
  const vx = back === undefined ? SIDE * s.dir : 0;
  for (const { entity } of game.inSensor(e.rt.zone)) {
    if (entity === e || entity.def.kind === 'stroke' || (game.held && entity.parts.includes(game.held))) continue;
    e.rt.thrown.set(entity.id, game.time);
    for (const q of entity.parts) if (!q.removed) q.body.setLinvel({ x: q.body.linvel().x + vx, y: Math.min(q.body.linvel().y, -v * RIDE) }, true);
  }
  b.setLinvel({ x: vx, y: -v }, true);
  e.rt.air = true;
  sfx('boing', { ...b.translation(), strength: Math.min(1, v / 8), pitch: 0.9 + 0.1 * s.hops });
}

/** Throws back up what is about to land on the handlebar (see trampoline.ts); on the ground that sets it bouncing. */
function catchLanding(game: Game, e: Entity, standing: boolean) {
  const body = e.parts[0], base = body.body.linvel(), thrown: Map<number, number> = e.rt.thrown;
  const done = new Set<Entity>();
  for (const { entity, part } of game.inSensor(e.rt.zone)) {
    if (entity === e || done.has(entity) || part.removed || entity.def.kind === 'stroke' || (game.held && entity.parts.includes(game.held))) continue;
    const toward = part.body.linvel().y - base.y;
    if (toward < MIN || game.time - (thrown.get(entity.id) ?? -9) < 0.2 || gap(e, part) > toward * STEP * 1.5 + 0.02) continue;
    done.add(entity);
    entity.rt.cushioned = game.time;
    thrown.set(entity.id, game.time);
    const out = Math.min(MAX, Math.max(toward * FIRST, standing ? HOPS[0] * RIDE : 0));
    for (const q of entity.parts) if (!q.removed) q.body.setLinvel({ x: q.body.linvel().x, y: base.y - out }, true);
    if (standing) start(game, e);
    else sfx('boing', { ...body.body.translation(), strength: Math.min(1, toward / 6), pitch: 1.2 });
  }
  for (const [id, t] of thrown) if (game.time - t > 2) thrown.delete(id);
}

/** How far `part` is above the handlebar (Infinity: not over it). */
function gap(e: Entity, part: Part) {
  let d = Infinity;
  const bar = e.rt.bar as RAPIER.Collider;
  for (let i = 0; i < part.body.numColliders(); i++) {
    const c = part.body.collider(i);
    if (c.isSensor()) continue;
    const hit = bar.contactCollider(c, 0.6);
    if (hit && hit.normal1.y < -0.7) d = Math.min(d, hit.distance);
  }
  return d;
}

/** Whether its foot is on something solid (not itself). */
function onFoot(game: Game, e: Entity) {
  const o = game.localToWorld(e.parts[0], { x: 0, y: FOOT - 0.02 });
  const ray = new RAPIER.Ray(o, { x: 0, y: 1 });
  return !!game.world.castRay(ray, 0.06, true, RAPIER.QueryFilterFlags.EXCLUDE_SENSORS, undefined, undefined, undefined, (c) => game.info(c)?.entity !== e);
}
