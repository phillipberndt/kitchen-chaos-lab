// Coffee maker: a drip machine seen from the side: a tower with a water tank (its window shows the
// level), a head over a warming plate with the drip spout under it. An appliance: it comes switched
// on, a tap or a click (remote, clapper) toggles it. On, the plate heats up and warms what sits on it
// (a teacup steams, an egg fries, ice melts). Water poured onto its top (a kitchen tap, a watering can)
// goes into the tank; on and hot, it gurgles and drips hot water out of the spout, into a cup on the
// plate or onto whatever is under the spout. Without water it just heats. Something small let go in
// (or just beside) the gap over the plate sits down on the plate, under the spout.
import RAPIER from '@dimforge/rapier2d-deterministic-compat';
import { Graphics } from 'pixi.js';
import { placeUpright } from '../assists';
import { AMBIENT, OBJ_GROUPS, register } from '../game';
import { WATER } from '../fluid/pool';
import { hum, sfx } from '../sound';
import { partView } from '../view';
import { towards } from '../systems';

const W = 1.2, H = 1.4;
/** Part-local: where the water leaves the spout, the plate's middle (its top at PLATE.y), the tank's intake over the top. */
const SPOUT = { x: -0.25, y: -0.34 }, PLATE = { x: -0.25, y: 0.5 };
const INTAKE = { x: 0, y: -0.8, hx: W / 2 + 0.05, hy: 0.12 };
/** The tank window (part-local box) and how many particles fill it. */
const WINDOW = { x0: 0.26, x1: 0.49, y0: -0.5, y1: 0.19 }, TANK = 150;
/** Plate temperature running, how fast it warms and cools (1/s), the heat's reach; it brews above BREW °C. */
const HOT = 180, WARM = 0.8, REACH = 0.7, BREW = 90;
/** Drips a second. */
const DRIP = 12;

register({
  kind: 'coffeemaker',
  gives: ['heat', 'water'],
  takes: ['switch', 'water'],
  appliance: true,
  upright: true,
  material: { heatRate: 0.3 },

  create(game, e, x, y) {
    const box = (hx: number, hy: number, cx: number, cy: number, d: number) =>
      RAPIER.ColliderDesc.roundCuboid(hx - 0.03, hy - 0.03, 0.03).setTranslation(cx, cy).setDensity(d).setFriction(0.8).setCollisionGroups(OBJ_GROUPS);
    const view = partView('coffeemaker', W, H);
    const g = new Graphics();
    view.addChild(g);
    e.rt.g = g;
    game.addPart(e, x, y, 0, [
      box(0.225, 0.62, 0.375, -0.08, 0.8), // tower
      box(0.39, 0.15, -0.21, -0.55, 0.6), // head
      box(W / 2, 0.1, 0, 0.6, 3), // heavy base with the plate
    ], view);
    e.state.on ??= true;
    e.rt.tank = 0;
    e.rt.drip = 0;
  },

  buildPoke(game, e, part, p) { this.poke!(game, e, part, p); },

  poke(game, e) {
    e.state.on = !e.state.on;
    sfx('switch', { ...e.parts[0].body.translation(), pitch: e.state.on ? 1.15 : 0.85 });
    void game;
    return true;
  },

  update(game, e, dt) {
    const p = e.parts[0];
    if (p.removed) return;
    p.T = towards(p.T, e.state.on ? HOT : AMBIENT, Math.min(1, WARM * dt));
    // Water on its top runs into the tank (as long as it is about upright and there is room).
    if (Math.cos(p.body.rotation()) > 0.7 && e.rt.tank < TANK) e.rt.tank += game.fluid.remove(WATER, p, INTAKE, TANK - e.rt.tank);
    if (!e.state.on || p.T < BREW || e.rt.tank < 1) return;
    const out = game.localToWorld(p, SPOUT), v = p.body.linvel();
    hum(`coffee:${e.id}`, 'trickle', { ...out, strength: 0.25, pitch: 0.8 });
    if (game.random() < dt * 3) sfx('bubble', { ...out, strength: 0.4, pitch: 0.5 + game.random() * 0.3 });
    if (game.random() < dt * 2) { const t = game.localToWorld(p, { x: 0.375, y: -0.8 }); game.fx('steam', t.x, t.y); }
    for (e.rt.drip += DRIP * dt; e.rt.drip >= 1 && e.rt.tank >= 1; e.rt.drip--) {
      if (game.fluid.emit(WATER, out.x + (game.random() - 0.5) * 0.06, out.y, v.x, v.y + 0.5)) e.rt.tank--;
    }
  },

  /** Not idle while it brews (its plate warming or cooling: Game.idle). */
  idle: (game, e) => !(e.state.on && e.parts[0].T >= BREW && e.rt.tank >= 1),

  emitters(game, e) {
    const p = e.parts[0];
    if (p.T < AMBIENT + 5) return [];
    const c = game.localToWorld(p, PLATE);
    return [{ x: c.x, y: c.y, T: p.T, r: REACH, part: p }];
  },

  // Hidden guide: something small let go in the gap over the plate, or just beside it, sits down on the plate under the spout.
  catchRelease(game, e, other) {
    const p = e.parts[0], main = other.parts.find((q) => !q.removed);
    if (!main || other.def.appliance || p.removed || Math.cos(p.body.rotation()) < 0.9 || main.body.mass() > 2) return false;
    const q = game.worldToLocal(p, main.body.translation());
    if (q.x < -W / 2 - 0.35 || q.x > 0.1 || q.y < -0.45 || q.y > PLATE.y) return false;
    placeUpright(game, other, p, game.localToWorld(p, { x: SPOUT.x, y: Math.min(q.y, PLATE.y - 0.25) }));
    return true;
  },

  render(game, e) {
    const g = e.rt.g as Graphics, k = Math.min(1, (e.rt.tank ?? 0) / TANK);
    g.clear();
    if (k > 0) {
      const top = WINDOW.y1 - (WINDOW.y1 - WINDOW.y0) * k;
      g.roundRect(WINDOW.x0, top, WINDOW.x1 - WINDOW.x0, WINDOW.y1 - top, 0.03).fill(0x74c0fc);
    }
    // The power light: red while on.
    if (e.state.on) g.circle(0.37, 0.37, 0.04).fill(0xff6b6b).stroke({ width: 0.02, color: 0x2b2118 });
    void game;
  },
});

