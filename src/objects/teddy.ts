// Teddy bear: a soft, heavy-ish plush bear sitting with its leg out, a little ragdoll of four parts
// (body, head, arm, leg) on loose joints that pull back towards sitting only gently: knocked,
// dropped or dragged by an arm it flops, and set down it sits again. Soft: what lands on it comes
// down gently (an egg or a teacup dropped on it stays whole), and what lies on it stays there. Its
// tummy growls softly when squashed: something heavy landing on it, a slammed book, the bear itself
// landing hard. A tap growls too and pushes it over backwards (a tap on its back: forwards), heavy
// enough to knock over a domino row it falls on. It burns.
import RAPIER from '@dimforge/rapier2d-deterministic-compat';
import type { Sprite } from 'pixi.js';
import { Entity, Game, GRAVITY, motorPosition, OBJ_GROUPS, Part, register, rot, Vec, mass } from '../game';
import { sfx } from '../sound';
import { partView } from '../view';
import { cushion } from './ovenmitt';

/** Body size; the joints: where on the body, where on the limb, the limb's resting angle and how far it swings either way. */
const BODY = { w: 0.56, h: 0.66 };
const JOINTS = {
  head: { at: { x: 0.02, y: -0.27 }, on: { x: -0.02, y: 0.17 }, rest: 0, lo: -0.5, hi: 0.6 },
  arm: { at: { x: 0.1, y: -0.15 }, on: { x: 0, y: -0.13 }, rest: -0.35, lo: -1.9, hi: 0.5 },
  leg: { at: { x: 0.08, y: 0.22 }, on: { x: -0.13, y: 0 }, rest: 0, lo: -1.1, hi: 0.35 },
};
/** The gentle pull back to sitting (stiffness, damping; a force, so it is a bit stronger than gravity on each limb). */
const POSE = [3, 0.3];
/** It growls when something heavier than HEAVY lands on it, or it lands harder than SELF_HIT units/s; at most every GAP s. */
/** How fast what lies on it is slowed, per second. */
const FUR = 6;
/** What lies on it: touching it where its plush faces up at least this much (the normal's upward part). */
const ON = 0.2;
/** A tap tips it over this fast (rad/s). */
const TIP_W = 5;
/** A tap this far behind its middle (on its back) pushes it forwards instead. */
const BACK = 0.15;
const HEAVY = 0.15, HIT = 1.5, SELF_HIT = 3.5, GAP = 0.4;

register({
  kind: 'teddy',
  gives: ['cushion', 'sound', 'push'],
  takes: ['push', 'weight', 'fire'],
  material: { flammable: { ignite: 260, burnTime: 7 }, heatRate: 0.4, sound: 'soft' },

  create(game, e, x, y) {
    const soft = (d: RAPIER.ColliderDesc, dens: number) => d.setDensity(dens).setFriction(0.9).setRestitution(0.05).setCollisionGroups(OBJ_GROUPS);
    // Drawn back to front: body, leg, head, arm.
    const body = game.addPart(e, x, y, 0, [soft(RAPIER.ColliderDesc.roundCuboid(BODY.w / 2 - 0.08, BODY.h / 2 - 0.08, 0.08), 2.4)], partView('teddy_body', BODY.w, BODY.h), 'body');
    const limb = (name: keyof typeof JOINTS, w: number, h: number, c: RAPIER.ColliderDesc, dens: number) => {
      const j = JOINTS[name], at = game.localToWorld(body, j.at), off = rot(j.rest, j.on);
      const p = game.addPart(e, at.x - off.x, at.y - off.y, j.rest, [soft(c, dens)], partView(`teddy_${name}`, w, h), name);
      const joint = game.joint(RAPIER.JointData.revolute(j.at, j.on), body.body, p.body) as RAPIER.RevoluteImpulseJoint;
      joint.setLimits(j.rest + j.lo, j.rest + j.hi);
      joint.configureMotorModel(RAPIER.MotorModel.ForceBased);
      motorPosition(joint, j.rest, POSE[0], POSE[1]);
      p.body.setAngularDamping(1.5);
      return p;
    };
    limb('leg', 0.44, 0.24, RAPIER.ColliderDesc.roundCuboid(0.16, 0.06, 0.05), 1.6);
    limb('head', 0.52, 0.48, RAPIER.ColliderDesc.ball(0.2).setTranslation(-0.01, 0.03), 1.6);
    // The arm's collider stops just short of the head above it and the leg it rests on: touching
    // them, it would push all three out of their pose.
    limb('arm', 0.18, 0.38, RAPIER.ColliderDesc.capsule(0.05, 0.08), 1.6);
    e.rt.tummy = body.view.children[0];
  },

  update(game, e, dt) {
    const body = e.parts[0];
    // Soft all over: landings are cushioned; something heavy landing on it squeezes its tummy.
    for (const o of cushion(game, e, e.parts, { x: 0.75, y: 1 })) if (mass(o) > HEAVY) growl(game, e, 0.7);
    fur(game, e, dt);
    // Landing hard itself.
    const v = body.body.linvel(), prev: Vec = e.rt.v ?? v;
    e.rt.v = { x: v.x, y: v.y };
    if (Math.hypot(v.x - prev.x, v.y - prev.y) > SELF_HIT && !e.parts.includes(game.held!)) growl(game, e, 0.5);
  },

  hit(game, e, part, _at, speed, by) {
    if (speed > HIT && mass(by) > HEAVY && part.tag !== 'arm') growl(game, e, Math.min(1, speed / 6));
  },

  squash(game, e) { growl(game, e, 1); },

  // A tap squeezes a growl out of it and pushes it over backwards (away from its leg), wherever on
  // it the finger lands (a nudge of its arm alone would only wave it); only a tap clearly on its
  // back pushes it forwards.
  poke(game, e, _part, p) {
    growl(game, e, 0.8);
    // It tips over its bottom edge on that side, all of it turning together.
    const body = e.parts[0], s = game.worldToLocal(body, p).x < -BACK ? 1 : -1, w = s * TIP_W;
    const pivot = game.localToWorld(body, { x: s * BODY.w / 2, y: BODY.h / 2 });
    for (const q of e.parts) {
      if (q.removed) continue;
      const t = q.body.translation(), v = q.body.linvel();
      q.body.setLinvel({ x: v.x - w * (t.y - pivot.y), y: v.y + w * (t.x - pivot.x) }, true);
      q.body.setAngvel(q.body.angvel() + w, true);
    }
    return true;
  },

  buildPoke(game, e) { growl(game, e, 0.8); },

  render(game, e) {
    // Squeezed: the tummy flatter and wider for a moment (performance.now(): build mode has no clock).
    const k = Math.max(0, 1 - (performance.now() - (e.rt.squeezed ?? -1e9)) / 300), sp = e.rt.tummy as Sprite;
    const sy = 1 - 0.15 * k, sx = 1 + 0.1 * k;
    sp.scale.set((BODY.w / sp.texture.width) * sx, (BODY.h / sp.texture.height) * sy);
    sp.position.set(0, (BODY.h / 2) * (1 - sy));
    void game;
    return k > 0;
  },
});

/**
 * Plush: what lies on it (its head, its lap, a shoulder) sinks in and stays: it neither slides nor
 * rolls off, so an egg that lands on its round head settles there instead of dropping on the floor.
 * Its speed on the bear fades at FUR per second, and the pull of gravity along the plush is held.
 */
function fur(game: Game, e: Entity, dt: number) {
  const on = new Map<Part, Vec>();
  for (const p of e.parts) {
    if (p.removed) continue;
    const c = p.body.collider(0);
    game.world.contactPairsWith(c, (o) => {
      const info = game.info(o);
      if (!info || info.entity === e || info.part.tag === 'rope' || !info.part.body.isDynamic() || info.part === game.held) return;
      // The normal from the bear out to the thing: any that points upwards at all.
      game.world.contactPair(c, o, (m, flipped) => {
        const n = m.normal(), s = flipped ? -1 : 1;
        if (m.numContacts() > 0 && n.y * s < -ON) on.set(info.part, { x: n.x * s, y: n.y * s });
      });
    });
  }
  const k = Math.exp(-FUR * dt), base = e.parts[0].body.linvel();
  for (const [q, n] of on) {
    // (Asleep on it, it stays so; awake, the plush doesn't keep it awake.)
    if (q.body.isSleeping()) continue;
    const v = q.body.linvel(), g = GRAVITY * q.body.gravityScale() * dt;
    // Gravity's push along the plush (what is left of it once the plush holds it up), taken back.
    const hx = -(0 - g * n.y * n.x), hy = -(g - g * n.y * n.y);
    q.body.setLinvel({ x: base.x + (v.x - base.x) * k + hx, y: base.y + (v.y - base.y) * k + hy }, false);
    q.body.setAngvel(q.body.angvel() * k, false);
  }
}

/** The tummy's soft growl (never loud), and the squeeze it shows. */
function growl(game: Game, e: Entity, strength: number) {
  e.rt.squeezed = performance.now();
  if (game.time - (e.rt.growlT ?? -1) < GAP && !game.building) return;
  e.rt.growlT = game.time;
  // (Sound only, so Math.random.)
  sfx('growl', { ...e.parts[0].body.translation(), strength: 0.6 * strength, pitch: 0.9 + 0.2 * Math.random() });
}
