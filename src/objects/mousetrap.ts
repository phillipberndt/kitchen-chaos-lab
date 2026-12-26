// Mousetrap: a wooden board with a spring bar. Set, the bar lies along the right half; anything
// landing on the yellow pad on the left half snaps it: the bar whips over, smashes what is on the
// pad, flings what was lying on the bar up and to the left, and cuts any string it sweeps
// through. Tap: snaps a set trap, sets a sprung one.
// Hidden guide: a small thing let go above a set trap lands on the bar's far end (right half) or the
// pad (left half and the hinge).
import RAPIER from '@dimforge/rapier2d-deterministic-compat';
import { clearBelow, placeUpright } from '../assists';
import { BLADE_GROUPS, Entity, Game, OBJ_GROUPS, Part, register, motorPosition, wrap } from '../game';
import { restWhenStill } from '../rest';
import { sfx } from '../sound';
import { partView } from '../view';

/**
 * Bar angle relative to the board: lying right (set) and lying left (sprung). A hair under a half
 * turn apart: exactly half a turn, the motor can't tell which way round to go. Set, it lies flat,
 * so a marble on it stays put.
 */
const SET = Math.PI / 2, SHUT = -Math.PI / 2 + 0.04;
const BAR = 0.625, HINGE = { x: 0, y: -0.1125 };
/** How long the spring drives the bar hard after a snap (s). */
const SNAP_TIME = 0.35;
/** Setting it gives up (stays sprung, a tap tries again) when the bar has not risen for this long (s): something holds it down. */
const STUCK = 0.5;

register({
  kind: 'mousetrap',
  gives: ['launch', 'cut', 'push'],
  takes: ['push', 'roll', 'string'],
  upright: true,
  material: { flammable: { ignite: 300, burnTime: 6 }, sound: 'wood' },

  create(game, e, x, y) {
    const board = game.addPart(e, x, y, 0,
      [RAPIER.ColliderDesc.cuboid(0.75, 0.075).setDensity(1.6).setFriction(0.8).setCollisionGroups(OBJ_GROUPS)],
      partView('mousetrap_base', 1.55, 0.305, 0, -0.025));
    e.rt.pad = game.world.createCollider(RAPIER.ColliderDesc.cuboid(0.3, 0.125).setTranslation(-0.41, -0.2).setDensity(0).setSensor(true), board.body);
    e.state.set ??= true;
    const h = game.localToWorld(board, HINGE);
    const bar = game.addPart(e, h.x, h.y, e.state.set ? SET : SHUT,
      [RAPIER.ColliderDesc.cuboid(0.0375, BAR / 2).setTranslation(0, -BAR / 2).setDensity(2).setFriction(0.5).setCollisionGroups(BLADE_GROUPS)],
      partView('mousetrap_bar', 0.15, 0.72, 0, -0.3125), 'bar');
    e.rt.hinge = game.joint(RAPIER.JointData.revolute(HINGE, { x: 0, y: 0 }), board.body, bar.body);
    (e.rt.hinge as RAPIER.RevoluteImpulseJoint).setLimits(SHUT, SET);
    e.state.snapT ??= 0;
  },

  update(game, e, dt) {
    const [board, bar] = e.parts;
    if (board.removed || bar.removed) return;
    const s = e.state;
    const angle = angleOf(bar, board);
    if (s.set) {
      // Sensor overlaps date from the last step: something the guide just lifted off the pad doesn't count yet.
      const placed = game.time < (e.rt.placedUntil ?? -1) ? e.rt.placed : null;
      const on = game.inSensor(e.rt.pad).filter((i) => i.entity !== e);
      // What already lay on the pad when it was set (a splat of yolk) doesn't snap it until it leaves.
      const before: Set<Part> = e.rt.before ?? new Set();
      for (const q of before) if (!on.some((i) => i.part === q)) before.delete(q);
      if (on.some((i) => game.held !== i.part && i.part !== placed && !before.has(i.part))) snap(game, e);
    } else if (s.arming && angle > SET - 0.15) {
      s.set = true; s.arming = false; e.rt.armBest = undefined;
      sfx('click', board.body.translation());
      e.rt.before = new Set(game.inSensor(e.rt.pad).map((i) => i.part));
    } else if (s.arming) {
      if (angle > (e.rt.armBest ?? -Infinity) + 0.05) { e.rt.armBest = angle; e.rt.armSince = game.time; }
      else if (game.time - e.rt.armSince > STUCK) { s.arming = false; e.rt.armBest = undefined; }
    }
    s.snapT = Math.max(0, s.snapT - dt);
    const hinge = e.rt.hinge as RAPIER.RevoluteImpulseJoint;
    // Driving the bar takes a stiffness of 100 or more (below that the motor doesn't move it at all).
    // Sprung, gravity alone holds it down, so a bar lying on a squashed thing doesn't jitter against it.
    if (s.arming) motorPosition(hinge, SET, 300, 30);
    else if (s.set) motorPosition(hinge, SET, 150, 12);
    else if (s.snapT > 0) motorPosition(hinge, SHUT, 5000, 40);
    else motorPosition(hinge, SHUT, 0, 1);
    if (s.snapT > 0) cut(game, e, bar);
    // Lying upside down or on its side, it rests on its bar and would rock there for ever.
    if (!s.arming && s.snapT === 0 && Math.abs(wrap(board.body.rotation())) > 0.6) restWhenStill(game, e);
  },

  poke(game, e) {
    if (e.state.set) snap(game, e);
    else { e.state.arming = true; e.rt.armBest = undefined; e.parts[1].body.wakeUp(); }
    return true;
  },

  // Set or sprung at once, the bar where it then lies.
  buildPoke(game, e) {
    const [board, bar] = e.parts, s = e.state;
    s.set = !s.set;
    s.arming = false;
    s.snapT = 0;
    bar.body.setTranslation(game.localToWorld(board, HINGE), true);
    bar.body.setRotation(board.body.rotation() + (s.set ? SET : SHUT), true);
    game.world.propagateModifiedBodyPositionsToColliders();
    sfx('click', board.body.translation());
  },

  catchRelease(game, e, other) {
    if (!e.state.set || other.def.appliance || other.def.kind === 'mousetrap' || other.parts[0].body.mass() > 1) return false;
    const board = e.parts[0];
    if (Math.abs(wrap(board.body.rotation())) > 0.5) return false;
    const p = game.worldToLocal(board, other.parts[0].body.translation());
    if (Math.abs(p.x) > 1 || p.y > -0.05 || p.y < -1.6 || !clearBelow(game, other, e, other.parts[0].body.translation(), board.body.translation().y)) return false;
    // Let go over the hinge, it goes to the pad: a thing that close to the hinge would barely fly.
    placeUpright(game, other, board, game.localToWorld(board, { x: p.x < 0.05 ? -0.41 : 0.45, y: -0.6 }));
    e.rt.placed = other.parts[0];
    e.rt.placedUntil = game.time + 0.05;
    return true;
  },
});

function angleOf(bar: Part, board: Part) {
  const d = bar.body.rotation() - board.body.rotation();
  return wrap(d);
}

function snap(game: Game, e: Entity) {
  const s = e.state, board = e.parts[0];
  s.set = false;
  s.arming = false;
  s.snapT = SNAP_TIME;
  e.parts[1].body.wakeUp();
  const h = game.localToWorld(board, HINGE);
  game.fx('bang', h.x, h.y);
  sfx('snap', h);
  // The whole trap hops.
  board.body.applyImpulse({ x: 0, y: -board.body.mass() * 2 }, true);
}

/** Cuts string the swinging bar passes through (it doesn't collide with it). */
function cut(game: Game, e: Entity, bar: Part) {
  if (Math.abs(bar.body.angvel()) < 3) return;
  const a = bar.body.translation(), b = game.localToWorld(bar, { x: 0, y: -BAR });
  const dx = b.x - a.x, dy = b.y - a.y, l2 = dx * dx + dy * dy;
  const cuts: [Entity, Part][] = [];
  for (const o of game.entities.values()) {
    for (const p of o.parts) {
      if (p.removed || p.tag !== 'rope') continue;
      const t = p.body.translation(), k = Math.max(0, Math.min(1, ((t.x - a.x) * dx + (t.y - a.y) * dy) / l2));
      if (Math.hypot(t.x - a.x - k * dx, t.y - a.y - k * dy) < 0.09) cuts.push([o, p]);
    }
  }
  for (const [o, p] of cuts) game.removePart(o, p);
}
