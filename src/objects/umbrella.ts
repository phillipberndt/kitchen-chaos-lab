// Umbrella: a tap opens or closes it. Open, it is a sail and a parachute: wind (fan, hair dryer)
// catches the canopy and blows it away, the more when the wind blows into its hollow; falling canopy
// up, it floats down slowly. Hot air under an open canopy (a running toaster, a candle) lifts it like
// a hot-air balloon until it bobs where the heat thins out.
import RAPIER from '@dimforge/rapier2d-deterministic-compat';
import { Container } from 'pixi.js';
import { Entity, GRAVITY, OBJ_GROUPS, Part, register, rot, Vec } from '../game';
import { heatAt, inCone } from '../systems';
import { sfx } from '../sound';
import { sprite } from '../view';

/** Where drag, sail and lift act (canopy middle), local to the part. */
const CANOPY = { x: 0, y: -0.5 };
/** Falling speed it settles at under an open canopy (units/s). */
const FALL = 1.4;
/** Air speed (units/s) per unit of wind strength, as the canopy feels it. */
const AIR = 0.4;
/** Torque swinging a falling open umbrella canopy up. */
const UPRIGHT = 0.4;
/** Lift per °C of heat under the canopy (as a share of its weight), and its cap. */
const LIFT_PER_T = 1 / 110, LIFT_MAX = 1.4;

register({
  kind: 'umbrella',
  gives: ['lift', 'push', 'sail'],
  takes: ['wind', 'heat', 'push'],
  upright: true,
  material: { metal: true, heatRate: 0.4, sound: 'soft' },

  create(game, e, x, y) {
    e.state.open ??= false;
    const view = new Container();
    e.rt.openView = view.addChild(sprite('umbrella_open', 1.44, 1.46, 0, -0.03));
    e.rt.closedView = view.addChild(sprite('umbrella_closed', 0.32, 1.46, 0.02, -0.03));
    const p = game.addPart(e, x, y, 0, colliders(e.state.open), view);
    setLook(e, p);
  },

  buildPoke(game, e, part, p) { this.poke!(game, e, part, p); },

  poke(game, e) {
    const p = e.parts[0];
    e.state.open = !e.state.open;
    sfx('puff', { ...p.body.translation(), pitch: e.state.open ? 0.6 : 0.9 });
    for (let i = p.body.numColliders() - 1; i >= 0; i--) game.world.removeCollider(p.body.collider(i), false);
    for (const c of colliders(e.state.open)) game.world.createCollider(c, p.body);
    setLook(e, p);
    p.body.wakeUp();
    return true;
  },

  update(game, e, dt) {
    const p = e.parts[0];
    if (!e.state.open || p.removed || game.held === p) return;
    const b = p.body, m = b.mass(), c = game.localToWorld(p, CANOPY);
    // Drag against the air moving past the canopy: falling, that is a parachute; in wind, a sail.
    const air = { x: 0, y: 0 };
    for (const w of game.winds) { const s = w.strength * inCone(w, c) * AIR; air.x += w.dx * s; air.y += w.dy * s; }
    const lv = b.linvel(), v = { x: lv.x - air.x, y: lv.y - air.y };
    // u: from handle to tip. Air coming at the hollow side (moving against u) is caught.
    const u = rot(b.rotation(), { x: 0, y: -1 });
    const vu = v.x * u.x + v.y * u.y;
    const k = (m * GRAVITY) / FALL;
    const along = vu < 0 ? -k * vu : -0.1 * k * vu;
    const side = { x: v.x - vu * u.x, y: v.y - vu * u.y };
    let fy = along * u.y - 0.5 * k * side.y;
    const fx = along * u.x - 0.5 * k * side.x;
    // Hot air trapped under the canopy, if the canopy is more or less up.
    const h = heatAt(game, c.x, c.y + 0.25, p), up = -u.y;
    if (h > 10 && up > 0.3) fy -= m * GRAVITY * Math.min(LIFT_MAX, h * LIFT_PER_T) * up;
    // Applied at the canopy, above the weight of the shaft: it turns the hollow into the air flow.
    // Asleep it lies still unless heat lifts it (wind wakes it: systems.ts); awake, the air doesn't keep it awake.
    if (b.isSleeping()) { if (!(h > 10 && up > 0.3)) return; b.wakeUp(); }
    b.applyImpulseAtPoint({ x: fx * dt, y: fy * dt }, c, false);
    // Falling, it swings canopy up, like a parachute (and doesn't wobble itself into a tumble).
    if (lv.y > 0.2) b.applyTorqueImpulse(-Math.sin(b.rotation()) * UPRIGHT * Math.min(1, lv.y / FALL) * dt, false);
  },
});

function setLook(e: Entity, p: Part) {
  e.rt.openView.visible = e.state.open;
  e.rt.closedView.visible = !e.state.open;
  p.body.setAngularDamping(e.state.open ? 3 : 0.2);
}

function colliders(open: boolean): RAPIER.ColliderDesc[] {
  const cap = (a: Vec, b: Vec, r: number, d: number) => {
    const len = Math.hypot(b.x - a.x, b.y - a.y);
    return RAPIER.ColliderDesc.capsule(len / 2, r).setTranslation((a.x + b.x) / 2, (a.y + b.y) / 2)
      .setRotation(Math.atan2(b.y - a.y, b.x - a.x) - Math.PI / 2).setDensity(d).setFriction(0.6).setCollisionGroups(OBJ_GROUPS);
  };
  const shaft = [
    cap({ x: 0, y: open ? -0.35 : 0.05 }, { x: 0, y: 0.5 }, 0.035, 3),
    // J-shaped handle
    cap({ x: 0, y: 0.5 }, { x: 0, y: 0.6 }, 0.04, 3),
    cap({ x: 0, y: 0.62 }, { x: 0.12, y: 0.62 }, 0.04, 3),
    cap({ x: 0.12, y: 0.62 }, { x: 0.12, y: 0.52 }, 0.04, 3),
  ];
  const pts: number[] = [];
  if (open) {
    for (let i = 0; i <= 8; i++) { const a = (Math.PI * i) / 8; pts.push(0.69 * Math.cos(a), -0.3 - 0.4 * Math.sin(a)); }
  } else {
    pts.push(0, -0.69, 0.1, -0.3, 0.11, 0.03, 0, 0.12, -0.11, 0.03, -0.1, -0.3);
  }
  const canopy = RAPIER.ColliderDesc.convexHull(new Float32Array(pts))!.setDensity(open ? 0.4 : 0.8).setFriction(0.4).setCollisionGroups(OBJ_GROUPS);
  return [canopy, ...shaft];
}
