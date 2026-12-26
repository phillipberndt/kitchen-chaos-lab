// Piggy bank: a heavy ceramic pig on a round belly, so it rocks when knocked and rolls a little before its
// stubby legs stop it. Hit hard (a fall of more than about 1.8 units, a slammed book, a bowling ball,
// dynamite, a rocket's nose, something heavy running into it fast) it breaks into pink shards (sharp,
// see teacup.ts) and a handful of coins that roll out across the floor.
//
// Coins only come out of the pig. They roll on their edge like marbles (into dominoes, down ramps),
// clink, and once slow they fall over and lie flat; a tap stands one up and rolls it away from the
// finger. Metal: the magnet pulls them.
import RAPIER from '@dimforge/rapier2d-deterministic-compat';
import { Container } from 'pixi.js';
import { Entity, Game, OBJ_GROUPS, register, mass } from '../game';
import { sfx } from '../sound';
import { partView, sprite } from '../view';

/** Sprite size (190 × 136 viewBox); the body's origin is the sprite's center. */
const W = 0.95, H = 0.68;
/** The body (an ellipse); underneath, it stands on a rocker from belly to leg tips (y = ROCK.y - ROCK.k x², |x| < ROCK.x). */
const BELLY = { rx: 0.39, ry: 0.31, y: 0.02 };
const ROCK = { y: 0.33, k: 0.41, x: 0.33 };
const SNOUT = [{ x: 0.47, y: -0.07 }, { x: 0.47, y: 0.13 }];
/** Heavy, and bottom-heavy like a roly-poly (coins at the bottom): knocked askew, it rocks back onto its belly. */
const MASS = 1.3;
/** Landing speed that breaks it: a fall of about 1.8 units. */
const BREAK_V = 8.5;
/** Something at least HIT_MASS heavy running into it faster than HIT_V breaks it. */
const HIT_V = 3.5, HIT_MASS = 1;
/** Coins in a pig: COINS plus up to two more. */
const COINS = 4;

register({
  kind: 'piggybank',
  gives: ['roll', 'sharp', 'metal', 'shatter'],
  takes: ['push', 'weight', 'launch'],
  upright: true,
  material: { heatRate: 0.2, sound: 'thud' },

  create(game, e, x, y) {
    const pts: number[] = [];
    for (let i = 0; i < 20; i++) {
      const a = (i / 20) * Math.PI * 2;
      pts.push(BELLY.rx * Math.cos(a), BELLY.y + BELLY.ry * Math.sin(a));
    }
    for (let x = -ROCK.x; x <= ROCK.x + 1e-6; x += ROCK.x / 6) pts.push(x, ROCK.y - ROCK.k * x * x);
    for (const q of SNOUT) pts.push(q.x, q.y);
    const body = RAPIER.ColliderDesc.convexHull(new Float32Array(pts))!.setMassProperties(MASS, { x: 0, y: 0.05 }, MASS * 0.06).setFriction(0.6).setRestitution(0.05)
      .setCollisionGroups(OBJ_GROUPS);
    const p = game.addPart(e, x, y, 0, [body], partView('piggybank', W, H));
    p.body.setAngularDamping(0.4);
  },

  update(game, e) {
    const p = e.parts[0];
    const v = p.body.linvel(), prev = e.rt.v ?? v;
    e.rt.v = { x: v.x, y: v.y };
    if (game.held === p) return;
    const speed = Math.hypot(v.x, v.y), was = Math.hypot(prev.x, prev.y);
    const landed = was > BREAK_V && game.time - (e.rt.cushioned ?? -1) >= 0.1 && was - speed > BREAK_V * 0.5;
    if (landed || e.rt.smash) smash(game, e);
  },

  hit(game, e, _part, _at, speed, by) {
    const m = mass(by);
    if (speed > HIT_V && m >= HIT_MASS) e.rt.smash = true;
    void game;
  },

  // A slammed book, a bowling ball, dynamite: it breaks on its next step (not inside the squasher's update).
  squash(game, e) { e.rt.smash = true; void game; },
});

function smash(game: Game, e: Entity) {
  const p = e.parts[0], c = p.body.translation(), v = p.body.linvel();
  const shards = [{ x: -0.25, y: -0.15 }, { x: 0.2, y: -0.18 }, { x: 0, y: -0.25 }, { x: -0.12, y: -0.05 }, { x: 0.12, y: -0.05 }, { x: 0.32, y: -0.08 }]
    .map((q) => game.localToWorld(p, q));
  game.remove(e);
  game.fx('bang', c.x, c.y);
  sfx('shatter', { x: c.x, y: c.y, pitch: 0.8 });
  sfx('thud', { x: c.x, y: c.y, strength: 1, pitch: 0.7 });
  sfx('metal', { x: c.x, y: c.y, strength: 0.6, pitch: 1.3 });
  shards.forEach((at, i) => {
    const sh = game.add('shard', at.x, at.y, { k: i % 3, look: 'pig' });
    const dx = at.x - c.x, q = sh.parts[0];
    q.body.setLinvel({ x: v.x * 0.3 + dx * 3 + (game.random() - 0.5), y: -4 - game.random() * 2 }, true);
    q.body.setAngvel((game.random() - 0.5) * 24, true);
  });
  // Coins spill out low, both ways, rolling, the outer ones faster (so they spread out instead of
  // catching up with each other); the shards fly up and come down behind them, not in their way.
  const n = COINS + Math.floor(game.random() * 3);
  for (let i = 0; i < n; i++) {
    const side = i % 2 ? 1 : -1, j = Math.floor(i / 2), x = c.x + side * (0.1 + 0.32 * j), y = c.y + 0.12 - 0.1 * j;
    const coin = game.add('coin', x, y), b = coin.parts[0].body;
    const vx = v.x * 0.5 + side * (2.4 + 0.7 * j + game.random() * 0.8);
    b.setLinvel({ x: vx, y: -0.5 - game.random() }, true);
    b.setAngvel(vx / COIN_R, true);
  }
}

// --- coin ------------------------------------------------------------------------------------------

const COIN_R = 0.15, FLAT_H = 0.035;
const EDGE_DENSITY = 3, FLAT_DENSITY = (EDGE_DENSITY * Math.PI * COIN_R * COIN_R) / (4 * COIN_R * FLAT_H);
/** Slower than SLOW for SLOW_T seconds, standing on something, a coin on its edge falls flat. */
const SLOW = 0.25, SLOW_T = 0.5;
/** Rolling resistance on its edge (units/s²): a coin rolling at 3 units/s goes about 7 units. */
const ROLL_DECEL = 0.6;
/** A tap stands a coin up and rolls it this fast. */
const ROLL_V = 2.5;

register({
  kind: 'coin',
  gives: ['roll', 'push', 'metal'],
  takes: ['push', 'slope', 'metal'],
  dispensable: false,
  material: { metal: true, heatRate: 0.8, sound: 'metal' },

  create(game, e, x, y) {
    e.state.flat ??= false;
    const view = new Container();
    e.rt.face = sprite('coin', 2 * COIN_R, 2 * COIN_R);
    e.rt.side = sprite('coin_flat', 2 * COIN_R, 0.08);
    view.addChild(e.rt.face, e.rt.side);
    game.addPart(e, x, y, 0, [coinCollider(e.state.flat)], view);
  },

  update(game, e, dt) {
    const p = e.parts[0];
    if (e.state.flat || game.held === p) { e.rt.slow = 0; return; }
    const v = p.body.linvel();
    let below = false;
    game.world.contactPairsWith(p.body.collider(0), (o) => {
      game.world.contactPair(p.body.collider(0), o, (m) => { if (m.numContacts() > 0) below = true; });
    });
    const sp = Math.abs(v.x);
    if (below && sp > 0.01) {
      const k = Math.max(0, sp - ROLL_DECEL * dt) / sp;
      p.body.setLinvel({ x: v.x * k, y: v.y }, true);
      p.body.setAngvel(p.body.angvel() * k, true);
    }
    e.rt.slow = below && Math.hypot(v.x, v.y) < SLOW ? (e.rt.slow ?? 0) + dt : 0;
    if (e.rt.slow < SLOW_T) return;
    setFlat(game, e, true);
    const t = p.body.translation();
    sfx('metal', { x: t.x, y: t.y, strength: 0.4, pitch: 1.3 });
  },

  /** Not idle on its edge while it counts towards falling flat. */
  idle: (_game, e) => e.state.flat || !e.rt.slow,

  poke(game, e, part, at) {
    const t = part.body.translation(), dir = t.x > at.x ? 1 : -1;
    if (e.state.flat) setFlat(game, e, false);
    part.body.setLinvel({ x: dir * ROLL_V, y: Math.min(0, part.body.linvel().y) }, true);
    part.body.setAngvel((dir * ROLL_V) / COIN_R, true);
    e.rt.slow = 0;
    sfx('metal', { x: t.x, y: t.y, strength: 0.3, pitch: 1.4 });
    return true;
  },

  render(game, e) {
    e.rt.face.visible = !e.state.flat;
    e.rt.side.visible = e.state.flat;
    void game;
  },
});

function coinCollider(flat: boolean) {
  const c = flat ? RAPIER.ColliderDesc.cuboid(COIN_R, FLAT_H).setDensity(FLAT_DENSITY) : RAPIER.ColliderDesc.ball(COIN_R).setDensity(EDGE_DENSITY);
  return c.setFriction(0.5).setRestitution(0.3).setCollisionGroups(OBJ_GROUPS);
}

/** Lies it down flat or stands it on its edge, keeping the point it rests on where it is. */
function setFlat(game: Game, e: Entity, flat: boolean) {
  const p = e.parts[0], b = p.body;
  e.state.flat = flat;
  if (b === game.deadBody) return;
  game.world.removeCollider(b.collider(0), false);
  game.world.createCollider(coinCollider(flat), b);
  const t = b.translation();
  b.setTranslation({ x: t.x, y: t.y + (flat ? COIN_R - FLAT_H : FLAT_H - COIN_R) }, true);
  b.setRotation(0, true);
  b.setAngvel(0, true);
  game.resetMotion(p);
  game.world.propagateModifiedBodyPositionsToColliders();
}
