// Kettle: switched on, it heats its water; at 100 °C the whistle on the spout screams and a steam jet
// shoots up and left out of the spout for a few seconds (hot wind: pushes light things, knocks
// dominoes over, blows out candles, heats balloons), then it clicks off. Tap: on/off (start again).
// On or off, it also boils when it stands on something hot, like a running toaster, until it has
// boiled dry; cooled down, it can boil again. Tipped past level (knocked over, carried tilted) it pours
// the water it holds out of its spout until it is empty; empty, it no longer boils. Water falling on
// its lid (under the kitchen tap) fills it up again.
import RAPIER from '@dimforge/rapier2d-deterministic-compat';
import { liftAboveFloor, placeUpright, turnEntity } from '../assists';
import { AMBIENT, Entity, G_OBJ, G_STATIC, Game, groups, OBJ_GROUPS, register, rot, Wind, wrap } from '../game';
import { WATER } from '../fluid/pool';
import { hum, sfx } from '../sound';
import { partView, sprite } from '../view';
import { towards } from '../systems';

const SPOUT = { x: -0.56, y: -0.17 };
const SPOUT_DIR = { x: -0.71, y: -0.71 };
/** Degrees per second on the heating element; seconds of boiling before it switches itself off. */
const HEAT_RATE = 22, BOIL_TIME = 4;
/** Boiling this long on outside heat (no switch to click off) boils it dry, until it cools below DRY_COOL °C. */
const DRY_TIME = 8, DRY_COOL = 60;
/** Water particles it holds; most it pours a second, tipped right over, and how fast it leaves the spout. */
const HOLDS = 40, POUR = 50, POUR_V = 1.5;
/** Water falling in here (part-local, just over the lid) fills it up. */
const FILL = { x: 0, y: -0.66, hx: 0.28, hy: 0.09 };
const JET: Omit<Wind, 'x' | 'y' | 'dx' | 'dy'> = { len: 2.6, width: 0.4, strength: 18 };

register({
  kind: 'kettle',
  gives: ['wind', 'heat', 'push'],
  takes: ['switch', 'heat'],
  appliance: true,
  upright: true,
  material: { heatRate: 0.6 },

  create(game, e, x, y) {
    const box = (hx: number, hy: number, cx: number, cy: number, d: number) =>
      RAPIER.ColliderDesc.cuboid(hx, hy).setTranslation(cx, cy).setDensity(d).setFriction(0.8).setCollisionGroups(OBJ_GROUPS);
    const spout = RAPIER.ColliderDesc.convexHull(new Float32Array([-0.38, 0.21, -0.57, -0.12, -0.54, -0.19, -0.37, 0.02]))!
      .setDensity(0.5).setFriction(0.8).setCollisionGroups(OBJ_GROUPS);
    const view = partView('kettle', 1.3, 1.1, -0.05, -0.05);
    const whistle = sprite('kettle_whistle', 0.2, 0.15, SPOUT.x, SPOUT.y);
    whistle.rotation = Math.atan2(SPOUT_DIR.y, SPOUT_DIR.x) + Math.PI / 2;
    view.addChild(whistle);
    e.rt.whistle = whistle;
    game.addPart(e, x, y, 0, [
      box(0.56, 0.055, 0, 0.365, 3),
      RAPIER.ColliderDesc.roundCuboid(0.33, 0.23, 0.05).setTranslation(0, 0.06).setDensity(1).setFriction(0.8).setCollisionGroups(OBJ_GROUPS),
      spout, box(0.26, 0.045, 0, -0.53, 0.3),
    ], view);
    e.state.on ??= true;
    e.state.water ??= AMBIENT;
    e.state.boil ??= 0;
    e.rt.left = HOLDS;
    e.rt.pour = 0;
  },

  buildPoke(game, e, part, p) { this.poke!(game, e, part, p); },

  released(game, e) { sitOnToaster(game, e); },

  poke(game, e) {
    e.state.on = !e.state.on;
    if (e.state.on) e.state.boil = 0;
    sfx('click', e.parts[0].body.translation());
    void game;
    return true;
  },

  update(game, e, dt) {
    const s = e.state, body = e.parts[0];
    e.rt.water = s.water;
    const held = game.held === body;
    if (e.rt.wasHeld && !held) sitOnToaster(game, e);
    e.rt.wasHeld = held;
    pour(game, e, dt);
    if (e.rt.left < HOLDS && Math.cos(body.body.rotation()) > 0.8) e.rt.left += game.fluid.remove(WATER, body, FILL, HOLDS - e.rt.left);
    const element = s.on;
    if (element) s.water += HEAT_RATE * dt;
    // Heat from below (a running toaster, a candle): the water follows the kettle's own temperature.
    if (body.T > s.water) s.water = towards(s.water, body.T, Math.min(1, 0.8 * dt));
    else if (!element) s.water = towards(s.water, AMBIENT, Math.min(1, 0.05 * dt));
    s.water = Math.min(100, s.water);
    // Boiled dry: no more steam until it has cooled down (and, cartoon-wise, filled up again).
    if (s.dry && body.T < DRY_COOL) s.dry = false;
    if (s.dry || e.rt.left <= 0) s.water = Math.min(s.water, 99);
    if (s.water < 100) { s.boil = 0; return; }
    s.boil += dt;
    if (element && s.boil > BOIL_TIME) { s.on = false; s.water = 98; s.boil = 0; sfx('clickOff', body.body.translation()); return; } // click
    if (s.boil > DRY_TIME) { s.dry = true; s.water = 99; s.boil = 0; const t = body.body.translation(); game.fx('smoke', t.x, t.y - 0.5); return; }
    const w = jet(game, e)!;
    hum(`kettle:${e.id}`, 'whistle', { x: w.x, y: w.y, strength: Math.min(1, 0.3 + s.boil) });
    s.puff = (s.puff ?? 0) - dt;
    if (s.puff <= 0) {
      s.puff = 0.08;
      const k = 0.2 + game.random() * 1.2;
      game.fx('steam', w.x + w.dx * k, w.y + w.dy * k);
    }
  },

  /** Not idle while its water warms, cools (rt.water: before the last step) or boils. On but empty or boiled dry, it holds at 99 °C: idle. */
  idle: (game, e) => e.state.water < 100 && e.state.water === e.rt.water,

  winds(game, e) {
    const w = jet(game, e);
    return w ? [w] : [];
  },

  render(game, e) {
    const wh = e.rt.whistle, boiling = e.state.water >= 100;
    wh.position.set(SPOUT.x + (boiling ? 0.015 * Math.sin(game.time * 110) : 0), SPOUT.y);
  },
});

/** Tipped so its spout points below level, water runs out of it, faster the further down it points. */
function pour(game: Game, e: Entity, dt: number) {
  const p = e.parts[0], d = rot(p.body.rotation(), SPOUT_DIR);
  if (e.rt.left <= 0 || d.y <= 0) { e.rt.pour = 0; return; }
  const o = game.localToWorld(p, SPOUT), v = p.body.linvel();
  hum(`kettle-pour:${e.id}`, 'trickle', { ...o, strength: 0.3, pitch: 1.3 });
  for (e.rt.pour += POUR * Math.min(1, d.y / 0.7) * dt; e.rt.pour >= 1 && e.rt.left > 0; e.rt.pour--, e.rt.left--) {
    const k = (game.random() - 0.5) * 0.06;
    game.fluid.emit(WATER, o.x + d.x * 0.06 - d.y * k, o.y + d.y * 0.06 + d.x * k, v.x + d.x * POUR_V, v.y + d.y * POUR_V);
  }
}

function jet(game: Game, e: Entity): Wind | null {
  if (e.state.water < 100) return null;
  const p = e.parts[0];
  const o = game.localToWorld(p, SPOUT), d = rot(p.body.rotation(), SPOUT_DIR);
  return { x: o.x, y: o.y, dx: d.x, dy: d.y, ...JET, hot: 100, from: e };
}

/**
 * Hidden guide: a kettle let go roughly above a toaster sits down on top of it, centered and
 * upright, instead of landing on an edge and tipping off. Only with nothing but the toaster below
 * it: a kettle put on a shelf over a toaster stays on the shelf.
 */
function sitOnToaster(game: Game, e: Entity) {
  const k = e.parts[0].body.translation();
  for (const o of game.entities.values()) {
    if (o.def.kind !== 'toaster' || o.removed || !overOnly(game, e, o)) continue;
    const top = o.parts[0], t = top.body.translation();
    const tilt = wrap(top.body.rotation());
    // Measured in the world, not the toaster's frame: the kettle often bumps the toaster over on the way.
    if (Math.abs(k.x - t.x) > 1.5 || k.y - t.y > -0.3 || k.y - t.y < -2.8 || Math.abs(tilt) > 1.3) continue;
    if (tilt !== 0) {
      turnEntity(game, o, top, -tilt);
      liftAboveFloor(game, o);
      for (const q of o.parts) if (!q.removed) q.body.setLinvel({ x: 0, y: 0 }, true);
    }
    // Toaster top at -0.55, kettle bottom 0.42 below its center.
    placeUpright(game, e, top, game.localToWorld(top, { x: 0, y: -0.98 }));
    return;
  }
}

/**
 * Whether straight down from the kettle's bottom the first thing in the way is `toaster` (or the
 * floor), looking from under the kettle and from its bottom's height right over the toaster (a
 * kettle let go beside the toaster sees only the floor under itself).
 */
function overOnly(game: Game, e: Entity, toaster: Entity) {
  const p = e.parts[0], over = { x: toaster.parts[0].body.translation().x, y: game.localToWorld(p, { x: 0, y: 0.43 }).y };
  let hit = false;
  for (const from of [...[-0.45, 0, 0.45].map((x) => game.localToWorld(p, { x, y: 0.43 })), over]) {
    const h = game.world.castRay(new RAPIER.Ray(from, { x: 0, y: 1 }), 3, true, RAPIER.QueryFilterFlags.EXCLUDE_SENSORS,
      groups(0xffff, G_STATIC | G_OBJ), undefined, p.body);
    const o = h ? game.info(h.collider)?.entity : undefined;
    if (o === toaster) hit = true;
    else if (o) return false;
  }
  return hit;
}
