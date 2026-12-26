// Desk lamp: a heavy base, two arms and a shade, joined by stiff hinges that hold whatever pose
// the player leaves them in (drag the shade or an arm to bend it, which bends only the hinges
// between it and the base; drag the base to carry the lamp as it is). Switched on (tap it), the bulb shines a cone of warm light out of the
// shade that heats what is in it: balloons pop, popcorn pops, bread toasts very slowly, an alarm
// clock goes off. Hidden guides: a shade carried by the finger turns to
// point straight down, and what a held arm carries weighs nothing.
import RAPIER from '@dimforge/rapier2d-deterministic-compat';
import { Graphics } from 'pixi.js';
import { Entity, Game, OBJ_GROUPS, register, rot, Vec, Wind, wrap } from '../game';
import { partView, sprite } from '../view';
import { restWhenStill } from '../rest';
import { sfx } from '../sound';

const A1 = 0.9, A2 = 0.85;
const SHOULDER = { x: -0.2, y: -0.08 };
/** Where the light leaves the shade (head-local); it shines along the head's local +y. */
const MOUTH = { x: 0, y: 0.4 };
/** Joint angles (shoulder, elbow, head), each relative to the part before it, and their limits. */
const POSE = [0.25, -0.7, 0.45];
const LIMITS: [number, number][] = [[-1.0, 1.3], [-2.4, 1.2], [-1.6, 1.6]];
/** Hinge anchors: shoulder (base-arm1), elbow (arm1-arm2), head (arm2-head). */
const HINGES: [Vec, Vec][] = [[SHOULDER, { x: 0, y: A1 / 2 }], [{ x: 0, y: -A1 / 2 }, { x: -A2 / 2, y: 0 }], [{ x: A2 / 2, y: 0 }, { x: 0, y: 0 }]];
/** Hinge friction while the arm is being bent. */
const DAMP = [0.4, 0.3, 0.05];
/** Light temperature right at the bulb, °C; fades to ambient along the cone. */
const HOT = 220;
const CONE: Omit<Wind, 'x' | 'y' | 'dx' | 'dy'> = { len: 2.2, width: 0.8, strength: 0 };
/** How far its light reaches (lightAt in systems.ts). */
const LIGHT_LEN = 4;

/** The joint angles the parts are at now, within the hinge limits. */
function angles(e: Entity) {
  const r = e.parts.slice(0, 4).map((p) => p.body.rotation());
  return [1, 2, 3].map((i) => Math.max(LIMITS[i - 1][0], Math.min(LIMITS[i - 1][1], wrap(r[i] - r[i - 1]))));
}

register({
  kind: 'lamp',
  gives: ['heat', 'light'],
  takes: ['switch'],
  appliance: true,
  upright: true,
  material: { metal: true, heatRate: 0.3 },

  create(game, e, x, y) {
    const s = e.state;
    s.on ??= true;
    s.pose ??= [...POSE];
    const glow = new Graphics();
    e.view.addChild(glow);
    e.rt.glow = glow;
    const col = (c: RAPIER.ColliderDesc, d: number) => c.setDensity(d).setFriction(0.8).setCollisionGroups(OBJ_GROUPS);
    game.addPart(e, x, y, 0, [col(RAPIER.ColliderDesc.cuboid(0.45, 0.07).setTranslation(0, 0.03), 8)], partView('lamp_base', 0.9, 0.2));

    const a1 = s.pose[0], a2 = a1 + s.pose[1], a3 = a2 + s.pose[2];
    const sh = { x: x + SHOULDER.x, y: y + SHOULDER.y };
    const u1 = rot(a1, { x: 0, y: -1 }), el = { x: sh.x + u1.x * A1, y: sh.y + u1.y * A1 };
    const u2 = rot(a2, { x: 1, y: 0 }), hd = { x: el.x + u2.x * A2, y: el.y + u2.y * A2 };

    const v1 = partView('lamp_arm', A1 * 208 / 180, 0.16);
    v1.children[0].rotation = Math.PI / 2;
    game.addPart(e, (sh.x + el.x) / 2, (sh.y + el.y) / 2, a1, [col(RAPIER.ColliderDesc.cuboid(0.05, A1 / 2 - 0.04), 1)], v1, 'arm');
    const arm2 = game.addPart(e, (el.x + hd.x) / 2, (el.y + hd.y) / 2, a2, [col(RAPIER.ColliderDesc.cuboid(A2 / 2 - 0.04, 0.05), 1)],
      partView('lamp_arm', A2 * 208 / 180, 0.16), 'arm');
    const hv = partView('lamp_bulb', 0.24, 0.14, 0, 0.37);
    e.rt.bulb = hv.children[0];
    hv.addChild(sprite('lamp_head', 0.58, 0.48, 0, 0.16));
    const hull = RAPIER.ColliderDesc.convexHull(new Float32Array([-0.1, -0.02, 0.1, -0.02, 0.25, 0.36, 0.08, 0.43, -0.08, 0.43, -0.25, 0.36]))!;
    game.addPart(e, hd.x, hd.y, a3, [col(hull, 1.2)], hv, 'head');
    arm2.view.zIndex = 1;

    setJoints(game, e, 0);
  },

  // Saved mid-bend, the saved pose is the one before the bend: lock the parts where they are now.
  restoreLinks(game, e) {
    e.state.pose = angles(e);
    setJoints(game, e, 0);
  },

  buildPoke(game, e, part, p) { this.poke!(game, e, part, p); },

  poke(game, e) { e.state.on = !e.state.on; sfx('switch', { ...e.parts[0].body.translation(), pitch: e.state.on ? 1.2 : 0.9 }); void game; return true; },

  update(game, e) {
    const s = e.state, [base, arm1, arm2, head] = e.parts;
    if ([base, arm1, arm2, head].some((p) => p.removed)) return;
    // Held by an arm or the shade, the hinges between it and the base give; let go, they hold the
    // new pose. The ones beyond it stay as they were. (Locked by fixed joints: motor springs on a
    // chain sag and creep the whole lamp across the table.)
    const free = [arm1, arm2, head].indexOf(game.held!) + 1;
    if (free !== e.rt.free) {
      s.pose = angles(e);
      if (e.rt.heldHead) aim(game, e);
      setJoints(game, e, free);
    }
    e.rt.heldHead = game.held === head;
    // Hidden guide: a shade being carried turns to point straight down, so carrying it over
    // something aims the light at it.
    if (game.held === head) head.body.setAngvel(-wrap(head.body.rotation()) * 8, true);
    // Knocked over, its locked chain of parts would rock where it lies for ever.
    if (Math.abs(wrap(base.body.rotation())) > 0.6) restWhenStill(game, e);
  },

  // The light warms like windless hot air.
  winds(game, e) {
    const c = cone(game, e);
    return c ? [c] : [];
  },

  // And shines further than it warms.
  lights(game, e) {
    const c = cone(game, e);
    return c ? [{ x: c.x, y: c.y, dx: c.dx, dy: c.dy, len: LIGHT_LEN, width: c.width, strength: 1, from: e }] : [];
  },

  render(game, e) {
    const c = cone(game, e), g = e.rt.glow as Graphics;
    (e.rt.bulb as any).tint = c ? 0xffd43b : 0xffffff;
    g.clear();
    if (!c) return;
    // The light cone, cut off at the floor.
    const nx = -c.dy, ny = c.dx;
    const ray = (side: number) => {
      const hw = 0.18 * side, fw = (c.width / 2 + c.len * 0.25) * side;
      const o = { x: c.x + nx * hw, y: c.y + ny * hw };
      let dx = c.dx * c.len + nx * (fw - hw), dy = c.dy * c.len + ny * (fw - hw);
      if (o.y + dy > 0 && dy > 0) { const k = Math.max(0, -o.y) / dy; dx *= k; dy *= k; }
      return [o, { x: o.x + dx, y: o.y + dy }];
    };
    const [a0, a1] = ray(-1), [b0, b1] = ray(1);
    g.poly([a0.x, a0.y, a1.x, a1.y, b1.x, b1.y, b0.x, b0.y]).fill({ color: 0xffd43b, alpha: 0.22 });
  },
});

function cone(game: Game, e: Entity): Wind | null {
  if (!e.state.on) return null;
  const head = e.parts[3];
  if (!head || head.removed) return null;
  const o = game.localToWorld(head, MOUTH), d = rot(head.body.rotation(), { x: 0, y: 1 });
  return { x: o.x, y: o.y, dx: d.x, dy: d.y, ...CONE, hot: HOT, from: e };
}

/** Turns the shade towards the nearest object below it, if one is roughly in the light. */
function aim(game: Game, e: Entity) {
  const head = e.parts[3], arm2 = e.parts[2];
  const m = game.localToWorld(head, MOUTH), a = head.body.rotation();
  let best: number | null = null, bd = CONE.len;
  for (const o of game.entities.values()) {
    if (o === e || o.def.kind === 'stroke' || o.def.dispensable === false) continue;
    const q = o.parts.find((q) => !q.removed && q.tag !== 'rope');
    if (!q) continue;
    const t = q.body.translation(), dx = t.x - m.x, dy = t.y - m.y, d = Math.hypot(dx, dy);
    const turn = wrap(Math.atan2(-dx, dy) - a);
    if (d < bd && Math.abs(turn) < 0.8) { bd = d; best = turn; }
  }
  if (best === null) return;
  const i = 2, rel = wrap(a + best - arm2.body.rotation());
  e.state.pose[i] = Math.max(LIMITS[i][0], Math.min(LIMITS[i][1], rel));
}

/**
 * The first `free` hinges (from the base out) are damped hinges within their limits; the others
 * are fixed joints at their pose angles.
 */
function setJoints(game: Game, e: Entity, free: number) {
  for (const j of e.rt.joints ?? []) game.world.removeImpulseJoint(j, true);
  e.rt.joints = HINGES.map(([a, b], i) => {
    const p = e.parts[i].body, q = e.parts[i + 1].body;
    if (i >= free) return game.joint(RAPIER.JointData.fixed(a, e.state.pose[i], b, 0), p, q);
    const j = game.joint(RAPIER.JointData.revolute(a, b), p, q) as RAPIER.RevoluteImpulseJoint;
    j.setLimits(...LIMITS[i]);
    j.configureMotorModel(RAPIER.MotorModel.ForceBased);
    j.configureMotorVelocity(0, DAMP[i]);
    return j;
  });
  e.rt.free = free;
  // Held by an arm, what it carries weighs nothing: a finger on a thin arm couldn't hold the rest up.
  e.parts.slice(0, 4).forEach((p, i) => p.body.setGravityScale(free > 0 && free < 3 && i > free ? 0 : 1, true));
  for (const p of e.parts) if (!p.removed) p.body.wakeUp();
}
