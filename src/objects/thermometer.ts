// Thermometer: a big comic thermometer on a wooden board, standing on its foot. Its red column
// rises with the heat around it (a space heater, toaster or candle beside it, a hair dryer's hot
// wind) and sinks again as it cools; an ice cube against it sends it below the room mark. Nearly at
// the top it shivers; at the top the column shoots out of the tube and pops the cap off with a loud
// pop (the clapper hears it): the cap flies off away from the heat, and the kick topples the
// thermometer that way too, onto what stands there (a domino row). So heat can start a machine.
// The cap let go at the open top goes back on; it pops again once it has cooled a bit and heats up.
import RAPIER from '@dimforge/rapier2d-deterministic-compat';
import { Graphics, Sprite } from 'pixi.js';
import { Entity, Game, OBJ_GROUPS, register } from '../game';
import { sfx } from '../sound';
import { heatAt } from '../systems';
import { partView, sprite } from '../view';

const W = 0.5, H = 1.6;
/** The tube's bottom (just above the bulb) and top, where the cap sits (body-local y). */
const BOTTOM = 0.45, TOP = -0.62, CAP = { x: 0, y: -0.68 }, CAP_W = 0.24, CAP_H = 0.2;
/** Column at the bottom at LOW °C, at the top at POP_T, where the cap pops. Re-armed below REARM_T. */
const LOW = -10, POP_T = 100, REARM_T = 85;
/** Above this much of the scale it shivers. */
const SHIVER = 0.85;
/** The cap's launch (units/s, away from the heat and up), and the kick at the top (its masses · units/s). */
const CAP_V = { x: 4, y: -5 }, KICK = 2.5;
/** How long the column shoots out of the tube (s). */
const SPURT = 0.5;

register({
  kind: 'thermometer',
  gives: ['push', 'bang'],
  takes: ['heat', 'cold'],
  upright: true,
  material: { heatRate: 0.5, sound: 'wood' },

  create(game, e, x, y) {
    const view = partView('thermometer', W, H);
    const column = new Graphics();
    const cap = sprite('thermometer_cap', CAP_W, CAP_H, CAP.x, CAP.y);
    view.addChild(column, cap);
    e.rt.column = column;
    e.rt.cap = cap;
    const c = (d: RAPIER.ColliderDesc, density: number) => d.setDensity(density).setFriction(0.7).setCollisionGroups(OBJ_GROUPS);
    game.addPart(e, x, y, 0, [
      c(RAPIER.ColliderDesc.roundCuboid(0.13, 0.65, 0.04).setTranslation(0, 0.01), 0.6),
      c(RAPIER.ColliderDesc.roundCuboid(0.19, 0.03, 0.02).setTranslation(0, 0.73), 3),
    ], view);
    e.state.capped ??= true;
    e.state.armed ??= true;
    e.state.spurt ??= 0;
  },

  update(game, e, dt) {
    const s = e.state, p = e.parts[0];
    s.spurt = Math.max(0, s.spurt - dt);
    if (p.T < REARM_T) s.armed = true;
    if (s.capped && s.armed && p.T >= POP_T) pop(game, e);
  },

  /** Not idle while it shivers, nearly at the top with its cap on. */
  idle: (game, e) => !(e.state.capped && level(e.parts[0].T) > SHIVER),

  // The cap let go at the open top goes back on.
  catchRelease(game, e, other) {
    if (other.def.kind !== 'thermocap' || e.state.capped) return false;
    const m = game.localToWorld(e.parts[0], CAP), c = other.parts[0].body.translation();
    if (Math.hypot(c.x - m.x, c.y - m.y) > 0.5) return false;
    game.remove(other);
    e.state.capped = true;
    e.state.armed = false;
    sfx('click', { ...m, pitch: 1.4 });
    return true;
  },

  render(game, e) {
    const s = e.state, p = e.parts[0], f = level(p.T), g = e.rt.column as Graphics;
    // Shooting out of the tube just after the pop.
    const top = s.spurt > 0 ? TOP - 0.7 * Math.sin(Math.PI * s.spurt / SPURT) : BOTTOM - f * (BOTTOM - TOP);
    const shiver = s.capped && f > SHIVER ? 0.012 * Math.sin(game.time * 90) : 0;
    g.clear();
    g.rect(-0.035, top, 0.07, BOTTOM + 0.04 - top).fill(0xff6b6b);
    g.x = shiver;
    const cap = e.rt.cap as Sprite;
    cap.visible = s.capped;
    cap.position.set(shiver, CAP.y - (s.capped ? Math.max(0, f - SHIVER) * 0.15 : 0));
  },
});

register({
  kind: 'thermocap',
  gives: ['bounce'],
  takes: ['push'],
  dispensable: false, // pops off a thermometer
  material: { metal: true, heatRate: 0.6, sound: 'metal' },
  create(game, e, x, y) {
    const c = RAPIER.ColliderDesc.roundCuboid(0.08, 0.06, 0.03).setDensity(1).setFriction(0.6).setRestitution(0.4).setCollisionGroups(OBJ_GROUPS);
    game.addPart(e, x, y, 0, [c], partView('thermometer_cap', CAP_W, CAP_H));
  },
});

/** How high the column stands, 0 (bottom) to 1 (top). */
function level(T: number) {
  return Math.min(1, Math.max(0, (T - LOW) / (POP_T - LOW)));
}

/** Pop: the cap flies off away from the heat, the column spurts out, the kick topples it that way. */
function pop(game: Game, e: Entity) {
  const s = e.state, p = e.parts[0], b = p.body, c = b.translation();
  s.capped = false;
  s.armed = false;
  s.spurt = SPURT;
  // Away from where it is hotter (either way when it can't tell).
  const diff = heatAt(game, c.x - 0.6, c.y, p) - heatAt(game, c.x + 0.6, c.y, p);
  const dir = Math.abs(diff) > 1 ? Math.sign(diff) : game.random() < 0.5 ? -1 : 1;
  const m = game.localToWorld(p, CAP), bv = b.linvel();
  const cap = game.add('thermocap', m.x, m.y);
  cap.parts[0].body.setRotation(b.rotation(), true);
  cap.parts[0].body.setLinvel({ x: bv.x + dir * CAP_V.x, y: bv.y + CAP_V.y }, true);
  cap.parts[0].body.setAngvel(dir * (8 + 8 * game.random()), true);
  b.applyImpulseAtPoint({ x: dir * b.mass() * KICK, y: 0 }, m, true);
  sfx('balloon', { ...m, pitch: 1.5 });
  sfx('boing', { ...m, strength: 0.5, pitch: 1.6 });
  game.fx('bang', m.x, m.y);
}
