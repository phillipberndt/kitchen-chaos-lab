// Microwave: a box whose cavity opens to the left through a door hinged at its bottom, which drops
// down flat like a drawbridge; the controls (a timer dial and a rocker switch) are on the right.
// A tap on the controls flips the switch, a tap anywhere else opens or shuts the door. Switched on
// with the door shut it runs: the light comes on, the plate turns (what stands on it shuffles to and
// fro) and what is inside heats up fast (a popcorn bag pops, a raw egg bursts and then fries, ice
// melts, a soda bottle blows its cap, a balloon bursts, paper burns, water boils away). Metal inside sparks and trips
// it off. Done, it dings (a loud sound: the clapper hears it) and the door pops open, nudging out
// what is inside; opening the door while it runs stops it. A click (remote, clapper) flips the
// switch. The switch won't go on with the door open. Something running hard into the controls
// flips the switch, as on the toaster.
import RAPIER from '@dimforge/rapier2d-deterministic-compat';
import type { Sprite } from 'pixi.js';
import { placeUpright } from '../assists';
import { Entity, Game, OBJ_GROUPS, Vec, motorPosition, register, wrap } from '../game';
import { WATER } from '../fluid/pool';
import { hum, sfx } from '../sound';
import { partView, sprite, tex } from '../view';

const W = 2.0, H = 1.3;
/** The cavity (body-local): open to the left, where the door is. */
const CAV = { l: -0.9, r: 0.4, top: -0.5, floor: 0.4 };
const CAV_BOX = { x: (CAV.l + CAV.r) / 2, y: (CAV.top + CAV.floor) / 2, hx: (CAV.r - CAV.l) / 2, hy: (CAV.floor - CAV.top) / 2 };
/** The door: a slab CAV height tall, hinged at the bottom left; open, it lies flat to the left. */
const HINGE = { x: -0.95, y: CAV.floor }, DOOR_L = CAV.floor - CAV.top, OPEN = -Math.PI / 2;
/** Controls: x right of PANEL; a tap SWITCH_OFF right of or below the box still means them. */
const PANEL = 0.42, SWITCH_OFF = 0.25, SWITCH_HIT = 1.5;
/** How long a run takes (s); what is inside heats towards HOT at HEAT_RATE per second. */
const RUN = 5, HOT = 260, HEAT_RATE = 2.5;
/** Metal inside sparks this long before it trips the switch (s). */
const SPARK_T = 0.6;
/** What fits, and how far to turn it so it goes in (a soda or champagne bottle and a balloon lie down). */
const FITS: Record<string, number> = {
  popcornbag: 0, egg: 0, ice: 0, soda: Math.PI / 2, champagne: Math.PI / 2, balloon: Math.PI / 2, marble: 0, coin: 0, keys: 0, scissors: 0,
  bread: 0, domino: Math.PI / 2, mentos: 0, bulb: 0, teacup: 0, dynamite: 0, rocket: Math.PI / 2, whoopee: 0, popper: 0,
  eggtimer: 0, alarmclock: 0, paper: 0, candle: 0, match: 0, toycar: 0, solarcar: 0, potlid: 0, popcorn: 0,
};

register({
  kind: 'microwave',
  gives: ['heat', 'sound', 'push'],
  takes: ['switch', 'popcorn'],
  appliance: true,
  upright: true,
  material: { metal: true, heatRate: 0.3 },

  create(game, e, x, y) {
    const box = (hx: number, hy: number, cx: number, cy: number, d = 0.6) =>
      RAPIER.ColliderDesc.cuboid(hx, hy).setTranslation(cx, cy).setDensity(d).setFriction(0.7).setCollisionGroups(OBJ_GROUPS);
    const view = partView('microwave_cavity', 1.36, 0.96, (CAV.l + CAV.r) / 2 - 0.05, (CAV.top + CAV.floor) / 2);
    const plate = sprite('microwave_plate', 1.0, 0.11, -0.3, CAV.floor - 0.03);
    const notch = sprite('microwave_notch', 0.1, 0.11, -0.3, CAV.floor - 0.03);
    const knob = sprite('microwave_knob', 0.3, 0.3, 0.7, -0.2);
    const sw = sprite('toaster_switch_off', 0.34, 0.26, 0.7, 0.2);
    view.addChild(sprite('microwave', W, H), plate, notch, knob, sw);
    Object.assign(e.rt, { cavity: view.children[0], notch, knob, switch: sw });
    const body = game.addPart(e, x, y, 0, [
      box(W / 2, (H / 2 + CAV.top) / 2, 0, (-H / 2 + CAV.top) / 2),
      box(W / 2, (H / 2 - CAV.floor) / 2, 0, (H / 2 + CAV.floor) / 2, 3),
      box((W / 2 - CAV.r) / 2, (CAV.floor - CAV.top) / 2, (W / 2 + CAV.r) / 2, (CAV.top + CAV.floor) / 2),
    ], view);
    e.rt.cav = game.world.createCollider(RAPIER.ColliderDesc.cuboid((CAV.r - CAV.l) / 2 + 0.03, (CAV.floor - CAV.top) / 2 - 0.03)
      .setTranslation((CAV.l + CAV.r) / 2 - 0.03, (CAV.top + CAV.floor) / 2).setSensor(true), body.body);
    e.view.zIndex = -1; // behind what is inside it

    e.state.on ??= false;
    e.state.open ??= true;
    e.state.timer ??= 0;
    const door = game.addPart(e, x + HINGE.x, y + HINGE.y, e.state.open ? OPEN : 0,
      [RAPIER.ColliderDesc.cuboid(0.05, DOOR_L / 2).setTranslation(0, -DOOR_L / 2).setDensity(1).setFriction(0.7).setCollisionGroups(OBJ_GROUPS)],
      partView('microwave_door', 0.18, 0.9, -0.025, -DOOR_L / 2), 'door');
    e.rt.hinge = game.joint(RAPIER.JointData.revolute(HINGE, { x: 0, y: 0 }), body.body, door.body);
    (e.rt.hinge as RAPIER.RevoluteImpulseJoint).setLimits(OPEN - 0.05, 0);
  },

  update(game, e, dt) {
    const [body, door] = e.parts, s = e.state;
    // Shut, it is latched: a popcorn bag bursting inside does not blow it open.
    if (s.open) motorPosition(e.rt.hinge, OPEN, 200, 20);
    else motorPosition(e.rt.hinge, 0, 3000, 80);
    const shut = !s.open && door.body.rotation() - body.body.rotation() > -0.15;
    if (!s.on || !shut) { e.rt.spark = 0; return; }
    hum(`microwave:${e.id}`, 'fan', { ...body.body.translation(), strength: 0.35, pitch: 0.55 });
    s.timer -= dt;
    if (cook(game, e, dt)) return;
    if (s.timer <= 0) done(game, e);
  },

  /** Not idle while it runs (on, door shut): its timer counts down, it hums, the plate turns. */
  idle: (game, e) => !e.state.on || e.state.open || e.parts[1].body.rotation() - e.parts[0].body.rotation() <= -0.15,

  catchRelease(game, e, other) {
    const turn = FITS[other.def.kind];
    if (turn === undefined) return false;
    const body = e.parts[0], q = game.worldToLocal(body, other.parts[0].body.translation());
    if (q.x < CAV.l - 0.1 || q.x > CAV.r || q.y < CAV.top - 0.1 || q.y > CAV.floor) return false;
    if (Math.abs(wrap(body.body.rotation())) > 0.5) return false;
    placeUpright(game, other, body, game.localToWorld(body, { x: Math.min(Math.max(q.x, CAV.l + 0.35), CAV.r - 0.35), y: (CAV.top + CAV.floor) / 2 }), turn);
    return true;
  },

  poke(game, e, part, p) {
    if (e.rt.byClick || (part === e.parts[0] && onControls(game, e, p))) flip(game, e);
    else setDoor(game, e, !e.state.open);
    return true;
  },

  buildPoke(game, e, part, p) {
    if (part === e.parts[0] && onControls(game, e, p)) { flip(game, e); return; }
    setDoor(game, e, !e.state.open);
    const [body, door] = e.parts;
    door.body.setTranslation(game.localToWorld(body, HINGE), true);
    door.body.setRotation(body.body.rotation() + (e.state.open ? OPEN : 0), true);
    game.world.propagateModifiedBodyPositionsToColliders();
  },

  // Hit hard on the controls (below the dial), the switch flips.
  hit(game, e, part, at, speed) {
    const q = game.worldToLocal(e.parts[0], at);
    if (part !== e.parts[0] || speed < SWITCH_HIT || q.x < PANEL || q.y < -0.05 || game.time - (e.rt.hitAt ?? -1) < 0.3) return;
    e.rt.hitAt = game.time;
    flip(game, e);
  },

  render(game, e) {
    const s = e.state, running = s.on && !s.open;
    (e.rt.switch as Sprite).texture = tex(s.on ? 'toaster_switch_on' : 'toaster_switch_off');
    (e.rt.cavity as Sprite).tint = running ? 0xffffff : 0xb4bac0; // the light inside comes on
    (e.rt.knob as Sprite).rotation = running ? -Math.max(0, s.timer) / RUN * Math.PI * 1.5 : 0;
    // The plate turning: a mark on its rim goes round, seen from the side.
    const a = running ? game.time * 2.5 : Math.PI / 2, notch = e.rt.notch as Sprite;
    notch.x = -0.3 + 0.45 * Math.cos(a);
    notch.visible = Math.sin(a) > 0;
  },
});

/**
 * One step of microwaving what is in the cavity: the plate shuffles it to and fro, metal sparks
 * (and after SPARK_T trips the switch: true), ice melts, a raw egg bursts, the rest heats up.
 */
function cook(game: Game, e: Entity, dt: number): boolean {
  const body = e.parts[0], sway = Math.sin(game.time * 2.5) * 1.5 * dt;
  const side = { x: Math.cos(body.body.rotation()), y: Math.sin(body.body.rotation()) };
  let metal = false;
  for (const { entity, part } of game.inSensor(e.rt.cav)) {
    if (entity === e || game.held === part) continue;
    const t = part.body.translation(), m = part.body.mass();
    part.body.applyImpulse({ x: side.x * m * sway, y: side.y * m * sway }, true);
    if (entity.def.material.metal) {
      metal = true;
      if (game.random() < 0.3) { game.fx('sparks', t.x, t.y); sfx('snap', { ...t, strength: 0.25, pitch: 1.6 }); }
    } else if (entity.def.kind === 'ice') {
      entity.state.size -= dt * 0.3;
      if (game.random() < dt * 4) game.fx('steam', t.x, t.y - 0.2);
    } else if (entity.def.kind === 'egg' && !entity.state.broken && !entity.state.boiled && entity.state.cook > 0.5) {
      game.fx('bang', t.x, t.y);
      sfx('burst', { ...t, strength: 0.7 });
      entity.def.squash?.(game, entity);
    } else part.T += (HOT - part.T) * Math.min(1, HEAT_RATE * dt);
  }
  // Water in it boils away, a particle a step, steaming.
  if (game.fluid.remove(WATER, body, CAV_BOX, 1) && game.random() < 0.15) { const c = game.localToWorld(body, CAV_BOX); game.fx('steam', c.x, c.y); }
  e.rt.spark = metal ? (e.rt.spark ?? 0) + dt : 0;
  if (e.rt.spark < SPARK_T) return false;
  const c = game.localToWorld(body, { x: (CAV.l + CAV.r) / 2, y: 0 });
  game.fx('sparks', c.x, c.y);
  game.fx('bang', c.x, c.y);
  sfx('short', c);
  e.state.on = false;
  return true;
}

/** The run is over: ding, the door pops open and what is inside gets a nudge out of it. */
function done(game: Game, e: Entity) {
  const body = e.parts[0], t = body.body.translation();
  e.state.on = false;
  sfx('ding', { ...t, pitch: 1.25 });
  setDoor(game, e, true);
  const out = game.localToWorld(body, { x: -1, y: -0.3 });
  for (const { entity, part } of game.inSensor(e.rt.cav)) {
    if (entity === e) continue;
    const m = part.body.mass();
    part.body.applyImpulse({ x: (out.x - t.x) * m * 2.5, y: (out.y - t.y) * m * 2.5 }, true);
  }
}

/** Opens or shuts the door; opened while running, it stops. */
function setDoor(game: Game, e: Entity, open: boolean) {
  e.state.open = open;
  if (open) e.state.on = false;
  sfx('click', { ...e.parts[0].body.translation(), pitch: open ? 0.7 : 0.9 });
  e.parts[1].body.wakeUp();
}

/** Flips the switch; it won't go on with the door open (a nope). On, the timer starts over. */
function flip(game: Game, e: Entity) {
  const t = e.parts[0].body.translation(), s = e.state;
  if (!s.on && s.open) { sfx('nope', t); return; }
  s.on = !s.on;
  if (s.on) s.timer = RUN;
  sfx('switch', { ...t, pitch: s.on ? 1.15 : 0.85 });
  void game;
}

/** Whether a tap at p (world) is meant for the controls: right of PANEL, and SWITCH_OFF beside the box. */
function onControls(game: Game, e: Entity, p: Vec | undefined) {
  if (!p) return false;
  const q = game.worldToLocal(e.parts[0], p);
  return q.x > PANEL && q.x < W / 2 + SWITCH_OFF && q.y > -H / 2 && q.y < H / 2 + SWITCH_OFF;
}
