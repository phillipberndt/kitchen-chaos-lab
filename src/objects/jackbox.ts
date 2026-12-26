// Jack-in-the-box: a toy box with a crank on its side and a monkey on a spring inside. Turn the
// crank (drag its knob round, or tap the box: each tap gives it half a turn) and it plays "Pop goes
// the weasel", one note per eighth of a turn; on the POP the lid flies open and the monkey springs
// out with a boing, throwing up whatever sits on the lid. Tap it open: the monkey goes back in and
// the lid shuts, ready to go again. Wind (a fan) turns the crank too, slowly. Wooden: it burns.
// Hidden guides: something small let go above the shut lid lands on its middle; something carried
// into the box passes through it instead of knocking it over.
// The crank and knob collide with nothing, so they never jam against the box or its neighbours.
import RAPIER from '@dimforge/rapier2d-deterministic-compat';
import { Graphics } from 'pixi.js';
import { clearBelow, placeUpright } from '../assists';
import { G_OBJ, Entity, Game, OBJ_GROUPS, groups, motorPosition, motorVelocity, register, rot, wrap } from '../game';
import { sfx } from '../sound';
import { inCone } from '../systems';
import { partView } from '../view';

/** Jack's height in the box (box frame, y down): inside, and sprung out. */
const IN = 0.05, OUT = -0.95, OUT_LIMIT = -1.1;
const HINGE = { x: -0.48, y: -0.4 }, OPEN = -2.3;
const PIVOT = { x: 0.34, y: 0.06 }, ARM = 0.24;
/** Notes until the pop; crank angle per note; notes a tap plays. */
const NOTE = Math.PI / 4, TAP_NOTES = 4;
/** "All around the mulberry bush, the monkey thought..." in semitones from C6; then POP. */
const MELODY = [0, 0, 2, 2, 4, 7, 4, 0, -5, 0, 0, 2];
/** Crank speed (rad/s) for taps, and per unit of wind (capped). */
const TAP_SPIN = 9, WIND_SPIN = 0.4, MAX_WIND_SPIN = 5;
/** Speed what sits on the lid is thrown up with (heavier than M_FULL gets less). */
const THROW = 8, M_FULL = 1.2;

register({
  kind: 'jackbox',
  gives: ['launch', 'push', 'spring'],
  takes: ['push', 'wind'],
  upright: true,
  material: { flammable: { ignite: 320, burnTime: 8 }, sound: 'wood' },

  create(game, e, x, y) {
    const s = e.state;
    s.open ??= false;
    s.notes ??= 0;
    s.turn ??= 0;
    s.auto ??= 0;
    s.popT ??= 0;
    const box = (hx: number, hy: number, cx: number, cy: number, d: number) =>
      RAPIER.ColliderDesc.cuboid(hx, hy).setTranslation(cx, cy).setDensity(d).setFriction(0.8).setCollisionGroups(OBJ_GROUPS);
    const body = game.addPart(e, x, y, 0, [box(0.45, 0.06, 0, 0.34, 14), box(0.06, 0.34, -0.39, -0.06, 1), box(0.06, 0.34, 0.39, -0.06, 1)],
      partView('jackbox', 0.9, 0.8));
    body.view.zIndex = 2;
    const jack = game.addPart(e, x, y + IN, 0, [RAPIER.ColliderDesc.ball(0.2).setDensity(0.6).setFriction(0.6).setCollisionGroups(OBJ_GROUPS)],
      partView('jackbox_jack', 0.5, 0.44, 0, 0.02), 'jack');
    jack.view.zIndex = 1;
    const jd = RAPIER.JointData.prismatic({ x: 0, y: 0 }, { x: 0, y: 0 }, { x: 0, y: 1 });
    jd.limitsEnabled = true;
    jd.limits = [OUT_LIMIT, IN + 0.02];
    e.rt.spring = game.joint(jd, body.body, jack.body);
    const h = game.localToWorld(body, HINGE);
    const lid = game.addPart(e, h.x, h.y, 0,
      [RAPIER.ColliderDesc.cuboid(0.48, 0.045).setTranslation(0.48, -0.045).setDensity(0.8).setFriction(0.9).setCollisionGroups(OBJ_GROUPS)],
      partView('jackbox_lid', 0.96, 0.1, 0.48, -0.045), 'lid');
    lid.view.zIndex = 3;
    e.rt.hinge = game.joint(RAPIER.JointData.revolute(HINGE, { x: 0, y: 0 }), body.body, lid.body);
    (e.rt.hinge as RAPIER.RevoluteImpulseJoint).setLimits(OPEN - 0.1, 0);
    const ghost = groups(G_OBJ, 0);
    const pv = game.localToWorld(body, PIVOT);
    const arm = game.addPart(e, pv.x, pv.y, 0,
      [RAPIER.ColliderDesc.cuboid(0.13, 0.04).setTranslation(0.11, 0).setDensity(0.5).setCollisionGroups(ghost)],
      partView('jackbox_arm', 0.32, 0.1, 0.11, 0), 'crank');
    arm.view.zIndex = 4;
    e.rt.axle = game.joint(RAPIER.JointData.revolute(PIVOT, { x: 0, y: 0 }), body.body, arm.body);
    (e.rt.axle as RAPIER.RevoluteImpulseJoint).configureMotorModel(RAPIER.MotorModel.ForceBased);
    const knob = game.addPart(e, pv.x + ARM, pv.y, 0,
      [RAPIER.ColliderDesc.ball(0.09).setDensity(0.5).setCollisionGroups(ghost)], partView('jackbox_knob', 0.16, 0.16), 'lever');
    knob.view.zIndex = 5;
    // Weightless, so the crank stays where it was turned to instead of swinging down (which would play notes).
    arm.body.setGravityScale(0, true);
    knob.body.setGravityScale(0, true);
    game.joint(RAPIER.JointData.revolute({ x: ARM, y: 0 }, { x: 0, y: 0 }), arm.body, knob.body);
    const g = new Graphics();
    g.zIndex = 0;
    e.view.addChild(g);
    e.view.sortableChildren = true;
    e.rt.g = g;
  },

  update(game, e, dt) {
    const [box, jack, lid, arm, knob] = e.parts;
    if (e.parts.some((p) => p.removed)) return;
    const s = e.state;
    const held = game.held === knob || game.held === arm;
    // Hidden guide: something a finger carries into the box passes through instead of knocking it
    // over (it is usually on its way onto the lid).
    const carried = game.held;
    if (carried && !e.parts.includes(carried)) {
      let hit = false;
      for (const q of [box, lid, jack]) game.touching(q, ({ part }) => { if (part === carried) hit = true; });
      const ud = carried.body.userData as { entity: Entity } | undefined;
      if (hit && ud) game.ghost(ud.entity);
    }

    // The crank: a finger turns it, taps and wind drive it.
    let blow = 0;
    const k = knob.body.translation();
    for (const w of game.winds) blow += w.strength * inCone(w, k);
    const axle = e.rt.axle as RAPIER.RevoluteImpulseJoint;
    const spin = s.auto > 0 ? TAP_SPIN : !s.open && blow > 2 ? Math.min(MAX_WIND_SPIN, blow * WIND_SPIN) : 0;
    if (held) motorVelocity(axle, 0, 0);
    else if (spin > 0) { motorVelocity(axle, spin, 0.05); arm.body.wakeUp(); }
    else motorVelocity(axle, 0, 0.01);

    // Notes come from how far the crank really turned one way round (either way), so a crank that
    // wobbles back and forth plays nothing.
    const a = arm.body.rotation() - box.body.rotation();
    if (e.rt.lastArm !== undefined) {
      const da = wrap(a - e.rt.lastArm);
      s.auto = Math.max(0, s.auto - Math.max(0, da));
      if (!s.open) {
        s.turn += da;
        while (Math.abs(s.turn) >= NOTE && !s.open) { s.turn -= Math.sign(s.turn) * NOTE; note(game, e); }
      }
    }
    e.rt.lastArm = a;

    // Lid and spring.
    s.popT = Math.max(0, s.popT - dt);
    const jy = game.worldToLocal(box, jack.body.translation()).y;
    const spring = e.rt.spring as RAPIER.PrismaticImpulseJoint, hinge = e.rt.hinge as RAPIER.RevoluteImpulseJoint;
    // Upside down the box stands on its lid. Holding the monkey up against gravity there, or the lid
    // against the floor, makes the box shake and creep along, so the monkey rests on the lid and the
    // lid is left to hang.
    const flipped = Math.cos(box.body.rotation()) < -0.3;
    if (s.open && s.popT <= 0) {
      if (!e.rt.boinged) { e.rt.boinged = true; e.rt.swayT = game.time; sfx('boing', { ...jack.body.translation(), pitch: 1.2 }); jack.body.wakeUp(); }
      motorPosition(spring, OUT, 260, 3);
    } else if (flipped) motorPosition(spring, IN, 0, 0);
    else motorPosition(spring, IN, 300, 30);
    if (!s.open) e.rt.boinged = false;
    // The lid shuts only once the monkey is back inside.
    if (flipped) motorPosition(hinge, 0, 0, 2);
    else if (s.open || jy < IN - 0.12) motorPosition(hinge, OPEN, 120, 15);
    else motorPosition(hinge, 0, 200, 20);
  },

  /** Not idle while the sprung monkey still sways (render). */
  idle: (game, e) => game.time - (e.rt.swayT ?? -10) >= 3,

  // Hidden guide: a small thing let go above the shut lid drops straight onto its middle, at rest.
  catchRelease(game, e, other) {
    const box = e.parts[0];
    if (e.state.open || other.def.appliance || other.def.kind === 'jackbox' || other.parts[0].body.mass() > 2) return false;
    if (Math.abs(wrap(box.body.rotation())) > 0.5) return false;
    const p = game.worldToLocal(box, other.parts[0].body.translation());
    if (Math.abs(p.x) > 0.75 || p.y > -0.55 || p.y < -2.2 || !clearBelow(game, other, e, other.parts[0].body.translation(), game.localToWorld(box, { x: p.x, y: -0.55 }).y)) return false;
    placeUpright(game, other, box, game.localToWorld(box, { x: 0.05, y: Math.min(p.y, -0.75) }));
    return true;
  },

  // Only shuts the lid: cranking it is what a running machine does.
  buildPoke(game, e, part, p) { if (e.state.open) this.poke!(game, e, part, p); },

  poke(game, e) {
    const s = e.state;
    if (s.open) {
      s.open = false;
      sfx('click', e.parts[0].body.translation());
      for (const p of e.parts) p.body.wakeUp();
    } else s.auto += TAP_NOTES * NOTE;
    return true;
  },

  render(game, e) {
    const [box, jack] = e.parts, g = e.rt.g as Graphics;
    g.clear();
    if (box.removed || jack.removed) return;
    // The monkey wobbles on its spring after popping out (drawing only).
    const t = game.time - (e.rt.swayT ?? -10);
    const sway = t < 3 ? 0.35 * Math.sin(t * 14) * Math.exp(-1.6 * t) : 0;
    jack.view.children[0].rotation = sway;
    // Spring: a zigzag from the box floor to the bottom of the head.
    const jy = game.worldToLocal(box, jack.body.translation()).y, top = jy + 0.15, bottom = 0.28;
    const n = 9, pts = [];
    for (let i = 0; i <= n; i++) {
      const y = bottom + (top - bottom) * (i / n), x = i === 0 || i === n ? 0 : (i % 2 ? 0.13 : -0.13);
      pts.push(game.localToWorld(box, { x: x + sway * 0.4 * (i / n) * (bottom - y), y }));
    }
    for (const [w, c] of [[0.06, 0x2b2118], [0.025, 0xadb5bd]] as const) {
      g.moveTo(pts[0].x, pts[0].y);
      for (const p of pts.slice(1)) g.lineTo(p.x, p.y);
      g.stroke({ width: w, color: c, cap: 'round', join: 'round' });
    }
  },
});

function note(game: Game, e: Entity) {
  const s = e.state, k = e.parts[4].body.translation();
  sfx('plink', { ...k, pitch: 2 ** ((MELODY[s.notes % MELODY.length]) / 12) });
  s.notes++;
  if (s.notes >= MELODY.length) pop(game, e);
}

/** POP: the lid flies open, the monkey springs out a moment later, and what sits on top is thrown up. */
function pop(game: Game, e: Entity) {
  const s = e.state, [box, jack, lid] = e.parts;
  s.open = true;
  s.notes = 0;
  s.turn = 0;
  s.auto = 0;
  s.popT = 0.05;
  sfx('pop', { ...lid.body.translation(), pitch: 0.9 });
  for (const p of e.parts) p.body.wakeUp();
  const up = rot(box.body.rotation(), { x: 0, y: -1 });
  // Whole objects are thrown (a toy car touching the lid with its wheels goes up body and all).
  const on = new Set<Entity>();
  for (const q of [lid, jack]) game.touching(q, ({ entity, part }) => { if (entity !== e) on.add(entity); });
  for (const o of on) {
    const parts = o.parts.filter((p) => !p.removed);
    const m = parts.reduce((sum, p) => sum + p.body.mass(), 0), dv = THROW * Math.min(1, M_FULL / Math.max(m, 1e-3));
    const side = (game.random() - 0.5) * 0.15;
    for (const p of parts) { const k = p.body.mass() * dv; p.body.applyImpulse({ x: (up.x + side) * k, y: up.y * k }, true); }
  }
}
