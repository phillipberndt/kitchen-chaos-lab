// Hair dryer: switched on (tap it), it blows hot wind out of its nozzle to the left.
// The wind pushes things like the fan's; the hot air also heats whatever it blows on: balloons fly
// off sideways and pop, bread toasts from afar, string catches fire, candles go out.
import RAPIER from '@dimforge/rapier2d-deterministic-compat';
import { Graphics } from 'pixi.js';
import { Entity, Game, OBJ_GROUPS, register, rot, Wind } from '../game';
import { hum, sfx } from '../sound';
import { partView } from '../view';

const NOZZLE = { x: -0.5, y: -0.2 };
const BLOW: Omit<Wind, 'x' | 'y' | 'dx' | 'dy'> = { len: 4, width: 0.8, strength: 10 };
/** Air temperature right at the nozzle, °C. */
const HOT = 340;
/** Hot-air streaks drawn in the blast. */
const STREAKS = 5;

register({
  kind: 'hairdryer',
  gives: ['wind', 'heat'],
  takes: ['switch'],
  appliance: true,
  upright: true,
  material: { heatRate: 0.3 },

  create(game, e, x, y) {
    const box = (hx: number, hy: number, cx: number, cy: number, d: number) =>
      RAPIER.ColliderDesc.roundCuboid(hx - 0.03, hy - 0.03, 0.03).setTranslation(cx, cy).setDensity(d).setFriction(0.8).setCollisionGroups(OBJ_GROUPS);
    // Light barrel, heavy foot, so it stands on its stand.
    game.addPart(e, x, y, 0, [
      box(0.425, 0.2, 0.075, -0.2, 0.3), box(0.11, 0.12, -0.4, -0.2, 0.3),
      box(0.11, 0.205, 0.14, 0.155, 0.5), box(0.3, 0.0625, 0.2, 0.3875, 10),
    ], partView('hairdryer', 1.1, 1.0));
    const air = new Graphics();
    air.zIndex = 1;
    e.view.addChild(air);
    e.rt.air = air;
    e.state.on ??= true;
  },

  buildPoke(game, e, part, p) { this.poke!(game, e, part, p); },

  poke(game, e) {
    e.state.on = !e.state.on;
    sfx('click', e.parts[0].body.translation());
    void game;
    return true;
  },

  update(game, e) {
    if (e.state.on) hum(`hairdryer:${e.id}`, 'dryer', { ...e.parts[0].body.translation(), strength: 0.6 });
    void game;
  },

  /** Not idle while it runs: it hums, its air streaks drift and it shakes. */
  idle: (game, e) => !e.state.on,

  winds(game, e) {
    const w = blast(game, e);
    return w ? [w] : [];
  },

  render(game, e) {
    drawAir(game, e);
    // Hum while running.
    const v = e.parts[0].view.children[0];
    v.position.y = e.state.on ? 0.01 * Math.sin(game.time * 80) : 0;
  },
});

function blast(game: Game, e: Entity): Wind | null {
  if (!e.state.on) return null;
  const p = e.parts[0];
  const o = game.localToWorld(p, NOZZLE), d = rot(p.body.rotation(), { x: -1, y: 0 });
  return { x: o.x, y: o.y, dx: d.x, dy: d.y, ...BLOW, hot: HOT, from: e };
}

/** A few faint wavy streaks drifting down the cone, so the hot air shows. */
function drawAir(game: Game, e: Entity) {
  const g = e.rt.air as Graphics, w = blast(game, e);
  g.clear();
  if (!w) return;
  const nx = -w.dy, ny = w.dx;
  for (let i = 0; i < STREAKS; i++) {
    const u = (game.time * 0.8 + i / STREAKS) % 1, along = 0.1 + u * w.len * 0.75;
    const side = Math.sin(i * 2.4 + 1) * (w.width / 2 + along * 0.25) * 0.6;
    const alpha = 0.6 * Math.min(1, u * 6) * (1 - u);
    for (let k = 0; k <= 4; k++) {
      const a = along + k * 0.09, o = side + 0.03 * Math.sin(k * 1.6 + game.time * 9 + i);
      const x = w.x + w.dx * a + nx * o, y = w.y + w.dy * a + ny * o;
      if (k === 0) g.moveTo(x, y); else g.lineTo(x, y);
    }
    g.stroke({ width: 0.045, color: 0xffa94d, alpha, cap: 'round', join: 'round' });
  }
}
