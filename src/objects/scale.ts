// Bathroom scale: a pressure plate. Its dial's needle swings with the weight on top, springy, so it
// overshoots when something lands on it. When the needle passes the red mark (a sandbag, a bowling
// ball, two books; or one book dropped from high up; heavy things peg it) it sends a click (clicks.ts) to the nearest
// appliance within 5 units, switching it like a tap; it clicks again only after the needle has
// stayed down a moment. Metal: the magnet pulls it.
import RAPIER from '@dimforge/rapier2d-deterministic-compat';
import { Graphics } from 'pixi.js';
import { click, nearestAppliance } from '../clicks';
import { Entity, Game, OBJ_GROUPS, register, weightOn } from '../game';
import { sfx } from '../sound';
import { partView } from '../view';

const W = 1.4, H = 0.3;
/** The weight (mass units) at the red mark; it re-arms after REARM_TIME below REARM (not on a bounce). */
const TRIP = 1, REARM = 0.5, REARM_TIME = 0.4;
/** The needle: a damped spring towards the weight (per s², per s), and its swing per mass unit at the dial (radians). */
const SPRING = 80, DAMP = 7, SWING = 2.37, DIAL = { x: 0, y: 0 };
/** The needle stops just past 3 o'clock (mass units): heavier things peg it. */
const PEG = 3.4 / SWING;
const RANGE = 5;

register({
  kind: 'scale',
  gives: ['switch'],
  takes: ['weight', 'push'],
  upright: true,
  material: { metal: true, heatRate: 0.3 },

  create(game, e, x, y) {
    const view = partView('scale', W, H);
    const needle = new Graphics().moveTo(0, 0).lineTo(0, -0.075).stroke({ width: 0.025, color: 0xff6b6b, cap: 'round' });
    needle.position.set(DIAL.x, DIAL.y);
    view.addChild(needle);
    e.rt.needle = needle;
    const body = game.addPart(e, x, y, 0, [
      RAPIER.ColliderDesc.roundCuboid(W / 2 - 0.05, H / 2 - 0.05, 0.05).setDensity(3).setFriction(0.8).setCollisionGroups(OBJ_GROUPS),
    ], view);
    e.rt.top = body.body.collider(0);
    e.state.w ??= 0;
    e.state.wv ??= 0;
    e.state.armed ??= true;
  },

  update(game, e, dt) {
    const s = e.state, w = weight(game, e);
    // What was put on it while building (or before a load) is no news: on the first running step the
    // needle reads it and only arms when it is low. That step's contacts carry no force yet (build mode
    // steps without solving), so it reads on the second.
    e.rt.ran = Math.min(3, (e.rt.ran ?? 0) + 1);
    if (e.rt.ran === 1) return;
    if (e.rt.ran === 2) { s.w = Math.min(PEG, w); s.wv = 0; s.armed = s.w < REARM; }
    s.wv += (SPRING * (w - s.w) - DAMP * s.wv) * dt;
    s.w += s.wv * dt;
    // At either stop it stays put: a landing's jolt pegs it instead of swinging it back past zero.
    if (s.w < 0 || s.w > PEG) { s.w = Math.max(0, Math.min(PEG, s.w)); s.wv = 0; }
    if (s.armed && s.w >= TRIP) {
      s.armed = false;
      const o = e.parts[0].body.translation();
      sfx('switch', { x: o.x, y: o.y, pitch: 1.3 });
      click(game, e, game.localToWorld(e.parts[0], DIAL), nearestAppliance(game, e, o, RANGE));
    }
    s.low = s.w < REARM ? Math.min(REARM_TIME + 1, (s.low ?? 0) + dt) : 0;
    if (s.low > REARM_TIME) s.armed = true;
  },

  render(game, e) {
    // The needle points at 9 o'clock empty and swings clockwise, pegged past 3 o'clock; the red mark at half past one.
    (e.rt.needle as Graphics).rotation = -Math.PI / 2 + e.state.w * SWING;
    void game;
  },
});

/** The weight pressing down on its top, in mass units: the contact impulses of the last step. */
function weight(game: Game, e: Entity) {
  // Contacts on its top face only, judged by its tilt alone (the y part of its up).
  return weightOn(game, [e.rt.top as RAPIER.Collider], { x: 0, y: -Math.cos(e.parts[0].body.rotation()) });
}
