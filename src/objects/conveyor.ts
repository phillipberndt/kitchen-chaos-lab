// Conveyor belt: a flat rubber belt round two rollers on little legs. It comes switched on and
// carries what lies on top sideways at a steady pace, off its end; tilted a little it carries
// uphill too (a ramp only goes down). A tap in the middle switches it on or off (so does the remote
// control); a tap on one end makes it run towards that end (a tap on the end it already runs
// to stops it). Rubber: it burns.
//
// The belt itself does not move in the physics: its top is frictionless and update() is the belt's
// grip, pushing what lies on it towards the belt's speed (or holding it still while it is off).
// Round things ride along instead of rolling in place.
import RAPIER from '@dimforge/rapier2d-deterministic-compat';
import { Container, Graphics, Sprite } from 'pixi.js';
import { OBJ_GROUPS, Part, register, rot } from '../game';
import { hum, sfx } from '../sound';
import { sprite } from '../view';

const L = 2, R = 0.15;
/** Belt speed (units/s) and its grip: the most it speeds up or slows down what rides on it (units/s²). */
const SPEED = 2, GRIP = 25;
/** A tap this close to an end (units) is on that end. */
const END = 0.45;
/** Rollers' centres (x) and radius; the tick marks on the band, and their spacing. */
const ROLL_X = L / 2 - R, ROLL_R = 0.08, TICK = 0.25;

register({
  kind: 'conveyor',
  gives: ['push', 'carry'],
  takes: ['switch', 'fire'],
  appliance: true,
  material: { flammable: { ignite: 300, burnTime: 12 }, heatRate: 0.3 },

  create(game, e, x, y) {
    const view = new Container();
    view.addChild(sprite('conveyor', L, 0.44, 0, 0.07));
    const rollers = [-ROLL_X, ROLL_X].map((rx) => { const s = sprite('conveyor_roller', 0.22, 0.22, rx, 0); view.addChild(s); return s; });
    const ticks = new Graphics();
    view.addChild(ticks);
    e.rt.sprites = { rollers, ticks };
    const feet = (fx: number) => RAPIER.ColliderDesc.cuboid(0.17, 0.045).setTranslation(fx, 0.245).setDensity(4).setFriction(1).setCollisionGroups(OBJ_GROUPS);
    game.addPart(e, x, y, 0, [
      RAPIER.ColliderDesc.roundCuboid(L / 2 - R, 0.01, R - 0.01).setDensity(1).setFriction(0)
        .setFrictionCombineRule(RAPIER.CoefficientCombineRule.Min).setCollisionGroups(OBJ_GROUPS),
      RAPIER.ColliderDesc.cuboid(0.06, 0.08).setTranslation(-0.7, 0.13).setDensity(1).setFriction(1).setCollisionGroups(OBJ_GROUPS),
      RAPIER.ColliderDesc.cuboid(0.06, 0.08).setTranslation(0.7, 0.13).setDensity(1).setFriction(1).setCollisionGroups(OBJ_GROUPS),
      feet(-0.7), feet(0.7),
    ], view);
    e.state.on ??= true;
    e.state.dir ??= 1;
    e.rt.travel = 0;
  },

  update(game, e, dt) {
    const s = e.state, p = e.parts[0], b = p.body;
    const speed = s.on ? s.dir * SPEED : 0;
    if (s.on) {
      e.rt.travel += speed * dt;
      hum(`conveyor:${e.id}`, 'whirr', { ...b.translation(), strength: 0.2, pitch: 0.45 });
    }
    const a = b.rotation(), t = rot(a, { x: 1, y: 0 });
    // Only a top that faces up carries things (lying on it, they press on it).
    if (rot(a, { x: 0, y: -1 }).y > -0.3) return;
    const riders = new Set<Part>();
    game.touching(p, ({ entity, part }) => { if (entity !== e && part !== game.held && part.body.isDynamic()) riders.add(part); });
    for (const q of riders) {
      const c = q.body.translation(), l = game.worldToLocal(p, c);
      if (l.y > -R * 0.5 || Math.abs(l.x) > L / 2 - 0.05) continue;
      const vb = b.velocityAtPoint(game.localToWorld(p, { x: l.x, y: -R })), v = q.body.linvel();
      const rel = (v.x - vb.x) * t.x + (v.y - vb.y) * t.y;
      const dv = Math.max(-GRIP * dt, Math.min(GRIP * dt, speed - rel));
      if (Math.abs(dv) < 1e-3) continue;
      q.body.setLinvel({ x: v.x + dv * t.x, y: v.y + dv * t.y }, true);
      if (rolls(q)) q.body.setAngvel(q.body.angvel() * 0.8, true);
    }
  },

  /** Not idle while on (it whirrs, its belt runs). */
  idle: (game, e) => !e.state.on,

  buildPoke(game, e, part, p) { this.poke!(game, e, part, p); },

  poke(game, e, _part, p) {
    const s = e.state, lx = game.worldToLocal(e.parts[0], p).x;
    const end = Math.abs(lx) > L / 2 - END ? Math.sign(lx) : 0;
    if (end && !(s.on && s.dir === end)) { s.on = true; s.dir = end; } else s.on = !s.on;
    sfx('click', { ...e.parts[0].body.translation(), pitch: s.on ? 1.1 : 0.8 });
    return true;
  },

  render(game, e) {
    const { rollers, ticks } = e.rt.sprites as { rollers: Sprite[]; ticks: Graphics };
    const d = e.rt.travel as number;
    for (const r of rollers) r.rotation = d / ROLL_R;
    // Marks on the rubber: along the top run with the belt, back along the bottom.
    ticks.clear();
    const span = 2 * (ROLL_X - 0.1), off = ((d % TICK) + TICK) % TICK;
    for (let x = off; x < span; x += TICK) {
      const top = -span / 2 + x, bottom = span / 2 - x;
      ticks.moveTo(top, -0.11).lineTo(top, -0.065).moveTo(bottom, 0.065).lineTo(bottom, 0.11);
    }
    ticks.stroke({ width: 0.02, color: 0x2b2118, cap: 'round' });
    void game;
  },
});

/** Round things (marbles, wheels) ride the belt instead of rolling in place on it. */
function rolls(q: Part) {
  for (let i = 0; i < q.body.numColliders(); i++) if (q.body.collider(i).shape.type === RAPIER.ShapeType.Ball) return true;
  return false;
}
