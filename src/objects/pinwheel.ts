// Pinwheel: a paper wheel on a stick with a wooden foot. Wind spins it (downwind way round), and so
// does hot air rising from a candle or toaster next to it. Paper: held right over a flame it burns.
// Wind turbine: tack a stroke at the hub (a tack dropped on a stroke near the hub) and the tack
// becomes the axle: the stroke turns with the wheel, a crank arm that sweeps dominoes over.
// Stick and wheel stand behind everything (only the foot collides with objects): a stroke can be
// drawn right across the hub, and arms on the axle pass the foot, so they sweep all the way round.
import RAPIER from '@dimforge/rapier2d-deterministic-compat';
import { Entity, Game, G_OBJ, G_STATIC, groups, OBJ_GROUPS, Part, register, Vec, motorVelocity } from '../game';
import { isLoose, releaseStroke, setLoose } from '../strokes';
import { heatAt, inCone } from '../systems';
import { hum } from '../sound';
import { partView } from '../view';

const HUB = { x: 0, y: -0.62 };
/** A tack this close to the hub on a stroke makes that stroke an arm on the axle. */
const HUB_REACH = 0.45;
/** A stroke passing this close to the hub counts as across it. */
const NEAR_HUB = 0.4;
/** Spin (rad/s) per unit of wind across the hub, per °C of heat, and the most. */
const PER_WIND = 0.9, PER_HEAT = 1 / 18, MAX_SPIN = 12, MAX_ARM_SPIN = 5;
/**
 * Torque per rad/s the wheel is short of its target spin. Force-based: an acceleration-based motor
 * only knows the wheel's own tiny inertia and can't turn an arm fixed to it.
 */
const DRIVE = 0.6;
/** Same, undriven: a little friction, so it spins down; much more with an arm, so a lopsided one stops rocking. */
const IDLE = 0.003, IDLE_ARM = 0.15;
/** Seconds jammed before the clutch slips, and how long it slips. */
const JAM = 0.4, SLIP = 0.8;
/** Impulse per unit of mass an arm gives what it hits. */
const BAT = 2.5;
/** Tilt (rad) up to which the stand rights itself. */
const STURDY = 0.6;

interface Axle { s: number; b: Vec; rel: number }

register({
  kind: 'pinwheel',
  gives: ['spin', 'push'],
  takes: ['wind', 'heat', 'pin'],
  upright: true,
  material: { flammable: { ignite: 260, burnTime: 3 }, heatRate: 0.5 },

  create(game, e, x, y) {
    e.state.axles ??= [];
    // The stick collides only with the floor and walls; the foot is heavy so it stands.
    const stick = RAPIER.ColliderDesc.cuboid(0.04, 0.65).setTranslation(0, -0.04).setDensity(1).setCollisionGroups(groups(G_OBJ, G_STATIC));
    const foot = RAPIER.ColliderDesc.roundCuboid(0.21, 0.04, 0.03).setTranslation(0, 0.655).setDensity(40).setFriction(0.9).setCollisionGroups(OBJ_GROUPS);
    const body = game.addPart(e, x, y, 0, [stick, foot], partView('pinwheel_stick', 0.58, 1.48));
    const blades = [0, 1, 2, 3].map((i) => {
      const a = (i * Math.PI) / 2 + Math.PI / 4;
      return RAPIER.ColliderDesc.cuboid(0.17, 0.05).setTranslation(Math.cos(a) * 0.2, Math.sin(a) * 0.2).setRotation(a)
        .setDensity(0.4).setFriction(0.5).setCollisionGroups(groups(G_OBJ, G_STATIC));
    });
    const wheel = game.addPart(e, x + HUB.x, y + HUB.y, 0, blades, partView('pinwheel_wheel', 0.88, 0.88), 'wheel');
    wheel.body.setAngularDamping(0.3);
    e.rt.axle = game.joint(RAPIER.JointData.revolute(HUB, { x: 0, y: 0 }), body.body, wheel.body);
    (e.rt.axle as RAPIER.RevoluteImpulseJoint).configureMotorModel(RAPIER.MotorModel.ForceBased);
    e.view.zIndex = 1;
  },

  restoreLinks(game, e) {
    for (const a of e.state.axles as Axle[]) armJoint(game, e, a);
  },

  // An arm sawn apart: the piece at the hub stays on the axle (moved last, so armJoint joins it to every other arm).
  strokeCut(game, e, old, pieceOf) {
    const axles = e.state.axles as Axle[], a = axles.find((o) => o.s === old.id);
    if (!a) return;
    const q = pieceOf(a.b);
    e.state.axles = axles.filter((o) => o !== a);
    if (!q) return;
    a.s = q.id;
    e.state.axles.push(a);
    armJoint(game, e, a);
  },

  // A board drawn across the hub and tacked there is meant as an arm.
  takesArm(game, e, at) {
    const hub = e.parts[1].body.translation();
    void game;
    return !e.parts[1].removed && Math.hypot(at.x - hub.x, at.y - hub.y) <= HUB_REACH;
  },

  update(game, e, dt) {
    const [body, wheel] = e.parts;
    if (body.removed || wheel.removed) return;
    const hub = wheel.body.translation();
    tackArms(game, e, hub);
    // Hidden assist: a sturdy stand. Rocked a little (a lopsided arm, a gust), it rights itself;
    // a real shove still knocks it over.
    const a = body.body.rotation();
    if (game.held !== body && game.held !== wheel && Math.abs(a) < STURDY) {
      // Nearly upright, it doesn't wake the stand (so a still pinwheel can fall asleep).
      body.body.applyTorqueImpulse((-a * 25 - body.body.angvel() * 3) * dt, Math.abs(a) > 0.02);
    }

    let drive = 0;
    for (const w of game.winds) drive += w.strength * inCone(w, hub) * Math.sign(w.dx || w.dy) * PER_WIND;
    drive += heatAt(game, hub.x, hub.y, wheel) * PER_HEAT; // rising hot air turns it clockwise
    // A turbine turns slower: a lopsided arm spun fast would shake the pinwheel off its foot.
    const max = e.state.axles.length ? MAX_ARM_SPIN : MAX_SPIN;
    const target = Math.max(-max, Math.min(max, drive));
    // Slipping clutch: an arm jammed against something stops being driven for a moment, instead of
    // levering the whole pinwheel over.
    const j = e.rt.axle as RAPIER.RevoluteImpulseJoint;
    const slipping = game.time < (e.rt.slipUntil ?? -1);
    e.rt.jam = !slipping && Math.abs(target) > 2 && Math.abs(wheel.body.angvel()) < 0.4 ? (e.rt.jam ?? 0) + dt : 0;
    if (e.rt.jam > JAM) e.rt.slipUntil = game.time + SLIP;
    bat(game, e, hub, target);
    if (slipping) motorVelocity(j, 0, 0);
    else if (Math.abs(target) > 0.5) { motorVelocity(j, target, DRIVE); wheel.body.wakeUp(); }
    else motorVelocity(j, 0, e.state.axles.length ? IDLE_ARM : IDLE);
    const spin = Math.abs(wheel.body.angvel() - body.body.angvel());
    if (spin > 3) hum(`pinwheel:${e.id}`, 'whirr', { ...hub, strength: Math.min(0.5, spin / 30) });
  },
});

/**
 * A tack on a stroke near the hub: the stroke goes onto the axle and the tack becomes the axle.
 * A stroke also tacked down elsewhere can't turn: that tack stays, a plain hinge. Another tack on
 * an arm near the hub would nail the arm to the wall and stop the wheel: it goes onto the axle too.
 */
function tackArms(game: Game, e: Entity, hub: Vec) {
  const axles = e.state.axles as Axle[], isArm = (o: Entity) => axles.some((a) => a.s === o.id);
  const nearHub = (p: Vec) => Math.hypot(p.x - hub.x, p.y - hub.y) <= HUB_REACH;
  const across = (ok: (o: Entity) => boolean) => {
    const n = game.nearest(hub, (o) => o.def.kind === 'stroke' && ok(o));
    return n && n.dist < NEAR_HUB ? n.entity : null;
  };
  for (const pin of [...game.pins]) {
    if (!nearHub(pin.world)) continue;
    // A tack that missed the stroke and went into the pinwheel itself still means the stroke across
    // the hub (a new one first).
    const s = pin.entity === e ? across((o) => !isArm(o)) ?? across(() => true) ?? e : pin.entity;
    if (s.def.kind !== 'stroke') continue;
    if (isArm(s)) { game.removePin(pin); continue; }
    if (game.pins.some((q) => q.entity === s && !nearHub(q.world))) continue;
    game.removePin(pin);
    // A board (fixed to the wall) turns loose cardboard to turn with the wheel.
    if (!isLoose(s)) setLoose(game, s, true);
    releaseStroke(s);
    const wheel = e.parts[1];
    const a: Axle = { s: s.id, b: game.worldToLocal(s.parts[0], hub), rel: wheel.body.rotation() - s.parts[0].body.rotation() };
    axles.push(a);
    armJoint(game, e, a);
    s.parts[0].body.wakeUp();
  }
  // Forget arms that burnt away.
  e.state.axles = (e.state.axles as Axle[]).filter((a) => game.entities.has(a.s));
}

/**
 * Hidden assist: what a turning arm runs into gets batted along the sweep, instead of the arm just
 * pressing it into the floor. Once per touch; `w` is the spin the wheel is driven at.
 */
function bat(game: Game, e: Entity, hub: Vec, w: number) {
  const now = new Set<Part>(), hits: { entity: Entity; part: Part }[] = [];
  if (Math.abs(w) > 1) for (const a of e.state.axles as Axle[]) {
    const s = game.entities.get(a.s);
    if (!s || s.parts[0].removed) continue;
    game.touching(s.parts[0], (o) => {
      if (o.entity === e || o.entity === s || now.has(o.part) || (e.state.axles as Axle[]).some((q) => q.s === o.entity.id)) return;
      now.add(o.part);
      hits.push(o);
    });
  }
  const before = (e.rt.batted ?? new Set()) as Set<Part>;
  for (const o of hits) {
    if (before.has(o.part)) continue;
    const t = o.part.body.translation(), rx = t.x - hub.x, ry = t.y - hub.y, d = Math.hypot(rx, ry) || 1;
    // Tangent of the sweep at the hit (y points down, so positive spin turns (1, 0) towards (0, 1)).
    const k = Math.min(o.part.body.mass(), 1) * BAT * Math.sign(w);
    o.part.body.applyImpulse({ x: (-ry / d) * k, y: (rx / d) * k }, true);
  }
  e.rt.batted = now;
}

function armJoint(game: Game, e: Entity, a: Axle) {
  const s = game.entities.get(a.s);
  if (!s || s.parts[0].removed) return;
  game.joint(RAPIER.JointData.fixed({ x: 0, y: 0 }, 0, a.b, a.rel), e.parts[1].body, s.parts[0].body);
  // The same hinge again, to the stick and to the arms put on before it: it changes nothing but
  // turns off contacts, so the arm doesn't catch on the foot, and arms crossing at the hub don't jam.
  game.joint(RAPIER.JointData.revolute(HUB, a.b), e.parts[0].body, s.parts[0].body);
  for (const q of e.state.axles as Axle[]) {
    if (q === a) break;
    const o = game.entities.get(q.s);
    if (o && !o.parts[0].removed) game.joint(RAPIER.JointData.revolute(q.b, a.b), o.parts[0].body, s.parts[0].body);
  }
}
