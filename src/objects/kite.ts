// Kite: a paper diamond on a long string with a bow tail. In wind (a fan, a leaf blower, a bellows'
// puff, a hair dryer) it catches the air and rises on its string as far as the string lets it,
// leaning back: tethered to whatever its string end is tied to (let go of the end on something),
// tacked to, or held by. Pulling hard enough it lifts a light thing tied to its string
// (a teacup, paper) off the floor; a string tied to the kite itself carries things below it too.
// Without wind it flutters down to and fro, and hot air rising from a toaster or a candle carries it
// up a little. Cut its string (scissors, a mousetrap, teeth) and it blows away. Paper: fire burns
// it, and the string burns through.
import RAPIER from '@dimforge/rapier2d-deterministic-compat';
import { Graphics } from 'pixi.js';
import { Game, GRAVITY, OBJ_GROUPS, register, Vec, wrap } from '../game';
import { addRope, drawRope } from '../rope';
import { heatAt, inCone } from '../systems';
import { partView } from '../view';
import { tie, tieCut, tieEnd, tieNear, untie } from './yoyo';

const SEG = 0.18, N = 16;
/** Where the string ties on to the kite (its bottom corner), in the kite's frame. */
const BRIDLE = { x: 0, y: 0.6 };
/** Air speed (units/s) per unit of wind strength, as the kite feels it; rising air per °C of heat, and its cap. */
const AIR = 0.5, THERMAL = 1 / 120, THERMAL_MAX = 2;
/** Falling speed it settles at in still air (units/s); lift from air blowing across it, as a share of its drag. */
const FALL = 1.5, LIFT = 1.5;
/** Still air: it flutters to and fro this hard (share of its weight), this often (rad/s). */
const FLUTTER = 0.8, FLUTTER_W = 3;
/** It turns to lean back with the wind, top downwind (radians per unit/s of air, at most LEAN): spring and damping. */
const LEAN_K = 0.05, LEAN = 0.6, TURN = 40, TURN_DAMP = 8;
/** Held this many segments from its end, it is the end that is held; the end ties on to an object this close. */
const GRAB = 3, TIE_R = 0.25;
/** The tail: points, their spacing. */
const TAIL = 7, TAIL_SEG = 0.16;
const BOWS = [0xff6b6b, 0xffd43b, 0x74c0fc];

register({
  kind: 'kite',
  gives: ['lift', 'fly', 'string'],
  takes: ['wind', 'heat', 'fire', 'cut', 'pin', 'string'],
  material: { flammable: { ignite: 200, burnTime: 1.5 }, soaks: true, heatRate: 1.5, sound: 'soft' },

  create(game, e, x, y) {
    e.state.tie ??= null;
    e.state.phase ??= game.random() * Math.PI * 2;
    const hull = new Float32Array([0, -0.62, 0.48, -0.14, 0, 0.62, -0.48, -0.14]);
    const kite = game.addPart(e, x, y, 0, [RAPIER.ColliderDesc.convexHull(hull)!.setDensity(0.15).setFriction(0.5).setCollisionGroups(OBJ_GROUPS)],
      partView('kite', 1.04, 1.32));
    kite.body.setAngularDamping(2);
    // The string lies out to the right from its bottom corner.
    const start = game.localToWorld(kite, BRIDLE);
    const segs = addRope(game, e, start, 0, N, { segLen: SEG, radius: 0.035, density: 0.3 });
    game.joint(RAPIER.JointData.revolute(BRIDLE, { x: -SEG / 2, y: 0 }), kite.body, segs[0].body);
    const g = new Graphics();
    e.view.addChild(g);
    e.view.sortableChildren = true;
    kite.view.zIndex = 1;
    e.rt.g = g;
  },

  restoreLinks(game, e) { if (e.state.tie) tie(game, e, e.parts[N]); },

  strokeCut(game, e, old, pieceOf) { tieCut(game, e, e.parts[N], old, pieceOf); },

  update(game, e, dt) {
    const kite = e.parts[0], end = e.parts[N];
    const i = game.held ? e.parts.indexOf(game.held) : -1;
    tieEnd(game, e, end, i > N - GRAB, TIE_R);
    if (kite.removed || game.held === kite) return;
    const b = kite.body, m = b.mass(), c = b.translation();
    // The air around it: winds and the rising air over heat.
    const air = { x: 0, y: -Math.min(THERMAL_MAX, heatAt(game, c.x, c.y, kite) * THERMAL) };
    for (const w of game.winds) { const s = w.strength * inCone(w, c) * AIR; air.x += w.dx * s; air.y += w.dy * s; }
    const v = b.linvel(), r = { x: v.x - air.x, y: v.y - air.y };
    // Drag against the air moving past it, lift from the air blowing across it, and in still air,
    // falling, a flutter to and fro.
    const k = (m * GRAVITY) / FALL;
    let fx = -k * r.x;
    const fy = -k * r.y - LIFT * k * Math.abs(r.x);
    const still = Math.hypot(air.x, air.y) < 0.5;
    if (still) fx += m * GRAVITY * FLUTTER * Math.sin(game.time * FLUTTER_W + e.state.phase) * Math.min(1, Math.max(0, v.y) / FALL);
    // Asleep in still air it lies still; awake, the air doesn't keep it awake.
    if (b.isSleeping()) { if (!air.x && !air.y) return; b.wakeUp(); }
    b.applyImpulse({ x: fx * dt, y: fy * dt }, false);
    // Nose up, leaning back with the wind (and rocking as it flutters).
    const want = Math.max(-LEAN, Math.min(LEAN, -LEAN_K * r.x)) + (still ? 0.3 * Math.sin(game.time * FLUTTER_W + e.state.phase) : 0);
    const a = b.rotation(), d = wrap(want - a), w = b.angvel();
    b.setAngvel(w + (d * TURN - w * TURN_DAMP) * dt, false);
    e.rt.air = air;
  },

  // Let go while building with its string end on something: tied on there.
  released(game, e) { tieNear(game, e, e.parts[N], TIE_R); },

  // Grabbed by its string end, it comes untied (also while building, where update() doesn't run).
  grabbed(game, e, part) { if (e.parts.indexOf(part) > N - GRAB) untie(game, e); },

  burnOut(game, e, part) { game.removePart(e, part); },

  render(game, e) {
    const g = e.rt.g as Graphics, kite = e.parts[0];
    g.clear();
    drawRope(g, e.parts.slice(1), SEG, 0.06, 0x2b2118, 0xfff4e6);
    if (kite.removed) return;
    const v = kite.body.linvel();
    drawTail(game, e.rt, g, game.localToWorld(kite, BRIDLE), Math.min(1, Math.hypot(v.x, v.y) + Math.hypot(e.rt.air?.x ?? 0, e.rt.air?.y ?? 0)));
  },
});

/**
 * The bow tail trails from the bottom corner, blown with the air and flicking about as much as
 * `flick` (0 to 1: the kite lies still in still air, it hangs; looks only, frame-time based).
 */
function drawTail(game: Game, rt: Record<string, any>, g: Graphics, at: Vec, flick: number) {
  const dt = Math.min(0.1, Math.max(0, game.time - (rt.tailT ?? game.time)));
  rt.tailT = game.time;
  const pts: Vec[] = rt.tail ??= Array.from({ length: TAIL }, (_, i) => ({ x: at.x, y: at.y + i * TAIL_SEG }));
  const air: Vec = rt.air ?? { x: 0, y: 0 };
  pts[0] = { ...at };
  for (let i = 1; i < TAIL; i++) {
    const p = pts[i], q = pts[i - 1];
    p.x += (air.x * 0.3 + Math.sin(game.time * 9 + i) * 0.4 * flick) * dt;
    p.y += (air.y * 0.3 + 2) * dt;
    const dx = p.x - q.x, dy = p.y - q.y, l = Math.hypot(dx, dy) || 1;
    p.x = q.x + (dx / l) * TAIL_SEG;
    p.y = q.y + (dy / l) * TAIL_SEG;
  }
  for (const [w, col] of [[0.06, 0x2b2118], [0.025, 0xfff4e6]] as const) {
    g.moveTo(pts[0].x, pts[0].y);
    for (const p of pts.slice(1)) g.lineTo(p.x, p.y);
    g.stroke({ width: w, color: col, cap: 'round', join: 'round' });
  }
  // A bow on every other knot: two little triangles across the tail.
  for (let i = 2; i < TAIL; i += 2) {
    const p = pts[i], q = pts[i - 1], dx = p.x - q.x, dy = p.y - q.y, l = Math.hypot(dx, dy) || 1, nx = -dy / l * 0.09, ny = dx / l * 0.09;
    const ux = dx / l * 0.05, uy = dy / l * 0.05;
    g.poly([p.x, p.y, p.x + nx - ux, p.y + ny - uy, p.x + nx + ux, p.y + ny + uy]).poly([p.x, p.y, p.x - nx - ux, p.y - ny - uy, p.x - nx + ux, p.y - ny + uy])
      .fill({ color: BOWS[(i / 2 - 1) % BOWS.length] }).stroke({ width: 0.025, color: 0x2b2118, join: 'round' });
  }
}
