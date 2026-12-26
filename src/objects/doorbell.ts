// Doorbell button: a brass plate with a big push button. Anything coming down on the button (a
// marble, a toppling domino, a book put on it) or a tap presses it: it rings ding-dong (a loud
// sound: the clapper hears it) and sends a click (clicks.ts) to the nearest appliance within
// 5 units, switching it like a tap. Something heavy left on it keeps it pressed: it rings once.
// Something running hard into its side (a toy car, a marble) presses it too.
// Brass: the magnet pulls it.
import RAPIER from '@dimforge/rapier2d-deterministic-compat';
import { Container, Sprite } from 'pixi.js';
import { click, nearestAppliance } from '../clicks';
import { Entity, Game, OBJ_GROUPS, Part, register } from '../game';
import { sfx } from '../sound';
import { sprite } from '../view';

const W = 0.7, H = 0.2;
/** The button cap (part frame) and how far down it goes. */
const BUTTON_Y = -0.15, TRAVEL = 0.05;
const RANGE = 5;
/** Something must have been off the button this long before landing on it presses it again (s). */
const AWAY = 0.25, COOLDOWN = 0.5;
/** How hard something must run into it to press it (units/s it loses there). */
const HIT = 1.5;

register({
  kind: 'doorbell',
  gives: ['switch', 'sound'],
  takes: ['push', 'roll'],
  upright: true,
  material: { metal: true, heatRate: 0.3 },

  create(game, e, x, y) {
    const view = new Container();
    const button = sprite('doorbell_button', 0.32, 0.15, 0, BUTTON_Y);
    view.addChild(button, sprite('doorbell', W, H, 0, 0.0));
    e.rt.button = button;
    const body = game.addPart(e, x, y, 0, [
      RAPIER.ColliderDesc.roundCuboid(W / 2 - 0.04, H / 2 - 0.04, 0.04).setDensity(2).setFriction(0.8).setCollisionGroups(OBJ_GROUPS),
      RAPIER.ColliderDesc.roundCuboid(0.12, 0.03, 0.03).setTranslation(0, BUTTON_Y + 0.02).setDensity(1).setFriction(0.6).setCollisionGroups(OBJ_GROUPS),
    ], view);
    // Over the button, generous: whatever comes down on the top counts.
    e.rt.top = game.world.createCollider(RAPIER.ColliderDesc.cuboid(W / 2 - 0.05, 0.13).setTranslation(0, -0.22).setSensor(true), body.body);
    e.rt.seen = new Map<Part, number>();
    e.state.cool ??= 0;
  },

  update(game, e, dt) {
    const s = e.state;
    s.cool = Math.max(0, s.cool - dt);
    // Its sensor is empty until the world has stepped once with it in it: what sits on it then is not news.
    e.rt.bornT ??= game.time;
    if (game.time === e.rt.bornT) return;
    const seen: Map<Part, number> = e.rt.seen;
    const carried = !!game.held && e.parts.includes(game.held);
    let landed = false, on = false;
    for (const i of game.inSensor(e.rt.top)) {
      if (i.entity === e || i.part.tag === 'rope') continue;
      const held = game.held === i.part || (!!game.held && i.entity.parts.includes(game.held));
      const last = seen.get(i.part);
      if ((last === undefined || game.time - last > AWAY) && !held) landed = true;
      seen.set(i.part, game.time);
      if (!held) on = true;
    }
    for (const [p, t] of seen) if (game.time - t > 1) seen.delete(p);
    if (landed && e.rt.ready && !carried) ring(game, e);
    e.rt.ready = true;
    e.rt.down = on;
  },

  /** Not idle while the button is down after a ring. */
  idle: (game, e) => !(e.state.cool > COOLDOWN - 0.15),

  poke(game, e) { ring(game, e, true); return true; },

  hit(game, e, _part, _at, speed) { if (speed >= HIT && !e.rt.down) ring(game, e); },

  render(game, e) {
    (e.rt.button as Sprite).y = BUTTON_Y + (e.rt.down || e.state.cool > COOLDOWN - 0.15 ? TRAVEL : 0);
    void game;
  },
});

function ring(game: Game, e: Entity, byTap = false) {
  if (e.state.cool > 0 && !byTap) return;
  e.state.cool = COOLDOWN;
  const p = e.parts[0], o = p.body.translation();
  sfx('dingdong', { x: o.x, y: o.y });
  click(game, e, game.localToWorld(p, { x: 0, y: BUTTON_Y }), nearestAppliance(game, e, o, RANGE));
}
