// Leaf blower: comes switched on, a tap toggles it (an appliance: clicks too). It blows a strong
// narrow jet of wind out of its long tube, to the left, the way the tube points: turn it to aim it,
// or prop it on something. Stronger and further than the fan: balloons, paper, paper planes and
// light things are blown away, candles go out, a domino row topples. A burning thing in the jet
// flares and the jet carries its fire on as a tongue of hot air (a fuse beyond catches); a lit lighter
// in it becomes a blowtorch. The jet pushes it back a little: lying on the floor it stays put, on
// wheels (a toy car) it drives off backwards.
import RAPIER from '@dimforge/rapier2d-deterministic-compat';
import { Graphics } from 'pixi.js';
import { Entity, Game, GRAVITY, OBJ_GROUPS, Part, register, rot, Wind } from '../game';
import { hum, sfx } from '../sound';
import { fireAhead } from '../systems';
import { partView } from '../view';

const W = 1.6, H = 0.6;
/** The tube's mouth (part frame); it blows along -x. */
const MOUTH = { x: -0.8, y: 0.065 };
const JET: Omit<Wind, 'x' | 'y' | 'dx' | 'dy'> = { len: 7, width: 0.3, strength: 30 };
/** A burning part up to FLARE along the jet flares: hot air (°C) out of it TONGUE units along. */
const FLARE = 2.5, HOT = 900, TONGUE = 2.5;
/** Air streaks drawn in the jet. */
const STREAKS = 6;
/** Recoil in multiples of its weight, up to VMAX units/s backwards. */
const RECOIL = 0.2, VMAX = 2.5;

register({
  kind: 'leafblower',
  gives: ['wind'],
  takes: ['switch'],
  appliance: true,
  material: { heatRate: 0.3 },

  create(game, e, x, y) {
    const box = (hx: number, hy: number, cx: number, cy: number, d: number) =>
      RAPIER.ColliderDesc.roundCuboid(hx - 0.03, hy - 0.03, 0.03).setTranslation(cx, cy).setDensity(d).setFriction(0.8).setCollisionGroups(OBJ_GROUPS);
    // A heavy engine and a light tube, so it rests on the engine with the tube in the air.
    game.addPart(e, x, y, 0, [
      box(0.32, 0.2, 0.45, 0.09, 2), box(0.22, 0.04, 0.45, -0.23, 0.5),
      box(0.49, 0.065, -0.28, 0.065, 0.3), box(0.06, 0.095, -0.72, 0.065, 0.3),
    ], partView('leafblower', W, H));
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

  update(game, e, dt) {
    const w = jet(game, e);
    e.rt.fire = undefined;
    if (!w) return;
    const p = e.parts[0], b = p.body, v = b.linvel();
    hum(`leafblower:${e.id}`, 'dryer', { ...b.translation(), strength: 0.9, pitch: 0.55 });
    // Recoil, at its center, as the extinguisher's.
    if (game.held !== p && -(v.x * w.dx + v.y * w.dy) < VMAX) {
      const k = b.mass() * GRAVITY * RECOIL * dt;
      b.applyImpulse({ x: -w.dx * k, y: -w.dy * k }, true);
    }
    // The nearest burning thing in the jet flares.
    e.rt.fire = fireAhead(game, e, w, { x: w.dx, y: w.dy }, FLARE, 0.5) ?? undefined;
    if (e.rt.fire && e.rt.fire !== e.rt.fanned) { const t = e.rt.fire.body.translation(); sfx('whoosh', { x: t.x, y: t.y, pitch: 0.7 }); game.fx('sparks', t.x, t.y - 0.2); }
    e.rt.fanned = e.rt.fire;
  },

  /** Not idle while it runs: it hums, its air streaks shoot and it shakes. */
  idle: (game, e) => !e.state.on,

  winds(game, e) {
    const w = jet(game, e);
    if (!w) return [];
    const f = e.rt.fire as Part | undefined;
    if (!f || f.removed || f.burn <= 0) return [w];
    const t = f.body.translation();
    return [w, { x: t.x, y: t.y, dx: w.dx, dy: w.dy, len: TONGUE, width: 0.5, strength: 3, hot: HOT }];
  },

  render(game, e) {
    drawAir(game, e);
    // The engine shakes while running.
    const v = e.parts[0].view.children[0];
    v.position.y = e.state.on ? 0.012 * Math.sin(game.time * 110) : 0;
  },
});

function jet(game: Game, e: Entity): Wind | null {
  const p = e.parts[0];
  if (!e.state.on || p.removed) return null;
  const o = game.localToWorld(p, MOUTH), d = rot(p.body.rotation(), { x: -1, y: 0 });
  return { x: o.x, y: o.y, dx: d.x, dy: d.y, ...JET, from: e };
}

/** Fast faint streaks shooting down the jet, so the wind shows. */
function drawAir(game: Game, e: Entity) {
  const g = e.rt.air as Graphics, w = jet(game, e);
  g.clear();
  if (!w) return;
  const nx = -w.dy, ny = w.dx;
  for (let i = 0; i < STREAKS; i++) {
    const u = (game.time * 1.6 + i / STREAKS) % 1, along = 0.1 + u * w.len * 0.7;
    const side = Math.sin(i * 2.4 + 1) * (w.width / 2 + along * 0.25) * 0.6;
    const alpha = 0.7 * Math.min(1, u * 6) * (1 - u);
    const x = w.x + w.dx * along + nx * side, y = w.y + w.dy * along + ny * side;
    g.moveTo(x, y).lineTo(x + w.dx * 0.4, y + w.dy * 0.4).stroke({ width: 0.04, color: 0xadb5bd, alpha, cap: 'round' });
  }
}
