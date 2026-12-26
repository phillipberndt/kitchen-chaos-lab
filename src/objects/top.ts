// Spinning top: a wooden top on a point. A tap spins it up (each tap 6 more seconds of spin, up to
// 12; a tap on a fallen top stands it up first). Spinning fast it stays upright on its point and
// wanders slowly about (off a shelf edge, too), and knocks light things it touches away, the faster
// the harder (marbles fly off, dominoes topple). As it slows down it wobbles more and more, then
// falls over and rolls about on its side. Wind (a fan) keeps it spinning and pushes it along; a hit
// shoves it. Wood: it burns.
import RAPIER from '@dimforge/rapier2d-deterministic-compat';
import { Container, Sprite } from 'pixi.js';
import { Entity, Game, OBJ_GROUPS, Part, register, wrap } from '../game';
import { hum, sfx } from '../sound';
import { sprite } from '../view';

const STEP_SPIN = 6, MAX_SPIN = 12;
/** Below WOBBLE seconds of spin left it wobbles, more and more; below FALL it falls over. */
const WOBBLE = 5, FALL = 1;
/** Wandering speed (units/s), and how hard a touch at full spin knocks a light thing away. */
const WANDER = 0.5, KNOCK = 3;
/** The point it spins on, below its center. */
const TIP = 0.33;
const BODY = [-0.27, -0.2, 0.27, -0.2, 0.3, -0.1, 0.25, 0.0, 0.04, TIP - 0.06, -0.04, TIP - 0.06, -0.25, 0.0, -0.3, -0.1];

register({
  kind: 'top',
  gives: ['push', 'spin', 'roll'],
  takes: ['wind', 'push'],
  upright: true,
  material: { floats: true, flammable: { ignite: 300, burnTime: 8 }, heatRate: 0.3, sound: 'wood' },

  create(game, e, x, y) {
    e.state.spin ??= 0;
    const view = new Container();
    const body = sprite('top', 0.6, 0.75, 0, -0.025);
    const stripes = sprite('top_stripes', 0.6, 0.75, 0, -0.025);
    const band = sprite('top_band', 0.6, 0.75, 0, -0.025);
    view.addChild(body, stripes, band);
    e.rt.stripes = stripes;
    e.rt.stripeScale = stripes.scale.x;
    e.rt.phase = 0;
    e.rt.knocked = new Map<Part, number>();
    const p = game.addPart(e, x, y, 0, [
      RAPIER.ColliderDesc.convexHull(new Float32Array(BODY))!.setDensity(1.5).setFriction(0.5).setRestitution(0.2).setCollisionGroups(OBJ_GROUPS),
      // Its point barely grips: it skates about on it.
      RAPIER.ColliderDesc.ball(0.04).setTranslation(0, TIP - 0.04).setDensity(1.5).setFriction(0.02)
        .setFrictionCombineRule(RAPIER.CoefficientCombineRule.Min).setCollisionGroups(OBJ_GROUPS),
      RAPIER.ColliderDesc.cuboid(0.05, 0.09).setTranslation(0, -0.29).setDensity(1).setFriction(0.5).setCollisionGroups(OBJ_GROUPS),
    ], view);
    p.body.setAngularDamping(0.5);
  },

  update(game, e, dt) {
    const s = e.state, p = e.parts[0], b = p.body;
    // Wind keeps it spinning.
    if (s.spin > FALL && game.windAt(b.translation()) > 2) s.spin = Math.min(MAX_SPIN, s.spin + dt * 1.5);
    if (s.spin <= 0) {
      e.rt.spinning = false;
      // Not spinning, it can't balance on its point.
      if (game.held !== p && Math.cos(b.rotation()) > 0.95 && onSomething(game, p)) b.setAngvel(b.angvel() + (game.random() - 0.5) * 0.3, true);
      return;
    }
    s.spin = Math.max(0, s.spin - dt);
    if (!e.rt.spinning) {
      // Hidden guide: spun up, it sets off towards its nearest neighbour.
      e.rt.spinning = true;
      e.rt.vx = towards(game, e) * WANDER;
      e.rt.turnAt = game.time + 4;
    }
    e.rt.phase += dt * (6 + 40 * Math.min(1, s.spin / WOBBLE));
    if (game.held === p) return;
    if (s.spin <= FALL) { fall(game, e); return; }
    e.rt.selfMoving = game.time; // a magnet lets go of it
    hum(`top:${e.id}`, 'whirr', { ...b.translation(), strength: 0.2 + 0.4 * s.spin / MAX_SPIN, pitch: 0.6 + 0.6 * Math.min(1, s.spin / WOBBLE) });

    // Upright on its point, wobbling more and more as it slows down: a lean that goes round and round.
    const slow = Math.max(0, 1 - (s.spin - FALL) / (WOBBLE - FALL));
    e.rt.wob = (e.rt.wob ?? 0) + dt * (5 + 6 * slow);
    const lean = 0.45 * slow * slow * Math.sin(e.rt.wob);
    const a = wrap(b.rotation());
    b.setAngvel((lean - a) * 15, true);

    // It wanders about on its point, now this way, now that.
    if (game.time > (e.rt.turnAt ?? -1)) { e.rt.vx = (game.random() * 2 - 1) * WANDER; e.rt.turnAt = game.time + 1 + 1.5 * game.random(); }
    if (onSomething(game, p)) {
      const v = b.linvel();
      b.setLinvel({ x: v.x + (e.rt.vx - v.x) * Math.min(1, 4 * dt), y: v.y }, true);
    }
    knock(game, e);
  },

  /** Not idle while it spins down, or stands on its point, which tips it at random every step. */
  idle: (game, e) => { const p = e.parts[0]; return e.state.spin <= 0 && !(Math.cos(p.body.rotation()) > 0.95 && onSomething(game, p)); },

  buildPoke(game, e, part, at) { this.poke!(game, e, part, at); },

  poke(game, e) {
    const s = e.state, p = e.parts[0], b = p.body;
    if (s.spin <= FALL) {
      // Fallen (or still): it stands back up on its point.
      const t = b.translation();
      b.setRotation(0, true);
      b.setTranslation({ x: t.x, y: t.y - 0.12 }, true);
      b.setLinvel({ x: 0, y: 0 }, true);
      b.setAngvel(0, true);
      game.resetMotion(p);
      game.world.propagateModifiedBodyPositionsToColliders();
      game.ghost(e);
      e.rt.wantGhost = false;
      s.spin = 0;
      e.rt.wob = 0;
    }
    s.spin = Math.min(MAX_SPIN, s.spin + STEP_SPIN);
    sfx('whoosh', { ...b.translation(), strength: 0.4, pitch: 1.5 });
    return true;
  },

  render(game, e) {
    // Stripes sweep round, faster as it spins faster (a blur at full speed).
    const c = Math.cos(e.rt.phase), st = e.rt.stripes as Sprite;
    st.scale.x = e.rt.stripeScale * c;
    st.alpha = e.state.spin > WOBBLE ? 0.6 : 1;
    void game;
  },
});

/** Too slow: it tips over the way it leans and rolls off a little. */
function fall(game: Game, e: Entity) {
  const b = e.parts[0].body;
  e.state.spin = 0;
  const a = wrap(b.rotation());
  const side = Math.abs(a) > 0.02 ? Math.sign(a) : game.random() < 0.5 ? -1 : 1;
  b.setAngvel(side * 4, true);
  b.applyImpulse({ x: side * b.mass() * 0.8, y: 0 }, true);
  sfx('wood', { ...b.translation(), strength: 0.5 });
}

/** Light things it touches fly off, away from it, the harder the faster it spins. */
function knock(game: Game, e: Entity) {
  const p = e.parts[0], c = p.body.translation(), k0 = KNOCK * Math.min(1, e.state.spin / WOBBLE);
  const knocked = e.rt.knocked as Map<Part, number>;
  const hits = new Set<Part>();
  game.touching(p, ({ part }) => { if (part.body.isDynamic() && part.tag !== 'rope' && part !== game.held) hits.add(part); });
  for (const q of hits) {
    const t = q.body.translation();
    if (t.y > c.y + TIP - 0.05 || game.time - (knocked.get(q) ?? -9) < 0.3) continue; // what it spins on, or just knocked
    knocked.set(q, game.time);
    const m = Math.min(q.body.mass(), 0.6), dx = Math.sign(t.x - c.x) || 1;
    // A little above its middle, so a standing thing (a domino) tips over away from it.
    q.body.applyImpulseAtPoint({ x: dx * m * k0, y: -m * k0 * 0.4 }, { x: t.x, y: t.y - 0.2 }, true);
    p.body.applyImpulse({ x: -dx * p.body.mass() * 0.3, y: 0 }, true);
    sfx('clack', { x: t.x, y: t.y, strength: 0.4, pitch: 0.9 });
  }
}

/** -1 or 1 towards the nearest thing next to it at its own height (not what it stands on), 0 if none. */
function towards(game: Game, e: Entity): number {
  const c = e.parts[0].body.translation();
  let best = 0, bd = 2.5;
  for (const o of game.entities.values()) {
    if (o === e || o.def.kind === 'stroke' || o.def.dispensable === false) continue;
    const q = o.parts.find((q) => !q.removed && q.tag !== 'rope');
    if (!q) continue;
    const t = q.body.translation(), dx = t.x - c.x;
    if (t.y > c.y + TIP - 0.05 || t.y < c.y - 1 || Math.abs(dx) < 0.05) continue;
    if (Math.abs(dx) < bd) { bd = Math.abs(dx); best = Math.sign(dx); }
  }
  return best;
}

/** Whether its point is on something (an object, the floor, a board). */
function onSomething(game: Game, p: Part): boolean {
  const t = game.localToWorld(p, { x: 0, y: TIP });
  const ray = new RAPIER.Ray({ x: t.x, y: t.y - 0.02 }, { x: 0, y: 1 });
  return !!game.world.castRay(ray, 0.08, true, RAPIER.QueryFilterFlags.EXCLUDE_SENSORS, undefined, undefined, undefined, (c) => game.info(c)?.part !== p);
}
