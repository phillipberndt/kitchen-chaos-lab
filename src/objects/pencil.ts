// Pencil: a long hexagonal pencil, eraser at one end, sharpened point at the other. Lying, it rolls
// along slopes and floors, slowly (a hexagon bumps from face to face, ticking) and soon stops; a
// tap rolls it off away from the finger. Its point is sharp: balloons and soap bubbles it touches
// pop, eggs crack, a whoopee cushion lets its air out; the rest of it is blunt. Stood on its point
// it can't balance and topples the way it leans (built so, it falls over as the machine starts);
// stood on its eraser it is a tall domino. Seen end-on (lying across, a tap while building turns
// it so) it is a little hexagon that really rolls, a fulcrum for a ruler. Wood: it burns.
// Hidden guide: let go above a slope it lies down along it, point downhill.
import RAPIER from '@dimforge/rapier2d-deterministic-compat';
import { Container, Sprite } from 'pixi.js';
import { rigidGroup, settle } from '../build';
import { Entity, Game, OBJ_GROUPS, Part, Vec, register, rot } from '../game';
import { sfx } from '../sound';
import { sprite } from '../view';
import { popBubbles } from './bubblewand';

/** Half length (point at +x, eraser at -x), half thickness, where the sharpened cone starts; end-on: the hexagon's corner radius. */
const HALF = 0.8, T = 0.12, CONE = 0.45, TIP = 0.78, R = 0.14;
/** Its point pricks what is this close to it. */
const PRICK = 0.06;
/** Lying along: speed a tap gives it, slowing down rolling (units/s²), top speed rolling down a slope. */
const TAP_V = 2.2, ROLL_DECEL = 1.4, VMAX = 2.5;
/** End-on: spin a tap gives it, top spin (rad/s). */
const TAP_W = 12, WMAX = 14;
/** Standing on its point: the push over it gets (rad/s). */
const TIP_OVER = 1.5;

register({
  kind: 'pencil',
  gives: ['sharp', 'roll', 'push', 'lever'],
  takes: ['push', 'slope', 'fire'],
  material: { floats: true, flammable: { ignite: 300, burnTime: 8 }, sound: 'wood' },

  create(game, e, x, y) {
    const p = game.addPart(e, x, y, 0, [], new Container());
    p.body.setAngularDamping(0.5);
    shape(game, e);
    e.rt.turn = 0;
  },

  update(game, e, dt) {
    const p = e.parts[0], b = p.body, held = game.held === p;
    if (e.rt.wasHeld && !held) layDown(game, e);
    e.rt.wasHeld = held;
    if (held) return;
    if (e.state.end) {
      // A hexagon rolls only so fast.
      if (Math.abs(b.angvel()) > WMAX) b.setAngvel(Math.sign(b.angvel()) * WMAX, true);
      return;
    }
    const ax = rot(b.rotation(), { x: 1, y: 0 }), v = b.linvel(), lying = Math.abs(ax.y) < 0.9;
    // Lying it slides along itself (the rolling is drawn); standing it grips like a domino.
    b.collider(0).setFriction(lying ? 0.03 : 0.6);
    const along = v.x * ax.x + v.y * ax.y, resting = onSomething(game, p);
    if (lying && resting && along) {
      const slow = Math.min(Math.abs(along), ROLL_DECEL * dt) * Math.sign(along), over = Math.max(0, Math.abs(along) - slow - VMAX) * Math.sign(along);
      b.setLinvel({ x: v.x - ax.x * (slow + over), y: v.y - ax.y * (slow + over) }, false);
      const before = Math.floor(e.rt.turn / (Math.PI / 3));
      e.rt.turn += along * dt / T;
      if (Math.floor(e.rt.turn / (Math.PI / 3)) !== before) sfx('tick', { ...b.translation(), strength: 0.25, pitch: 0.45 });
    }
    // On its point: over it goes, the way it leans.
    // Propped so it can't fall that way (against a wall, a ramp's end), the next try goes the other way.
    if (ax.y > 0.9 && resting && Math.abs(b.angvel()) < 0.5 && game.time - (e.rt.tipAt ?? -Infinity) > 0.5) {
      const again = game.time - (e.rt.tipAt ?? -Infinity) < 1.2;
      e.rt.tipAt = game.time;
      e.rt.tipDir = again ? -e.rt.tipDir : Math.sign(-ax.x) || (game.random() < 0.5 ? -1 : 1);
      spin(b, game.localToWorld(p, { x: TIP, y: 0 }), e.rt.tipDir * TIP_OVER);
    }
    prick(game, e);
  },

  poke(game, e, part, at) {
    const b = part.body, l = game.worldToLocal(part, at), c = b.translation();
    if (e.state.end) {
      // Rolls off away from the finger.
      const s = at.x < c.x ? 1 : -1;
      b.setAngvel(s * TAP_W, true);
      b.setLinvel({ x: s * TAP_W * R * 0.8, y: b.linvel().y }, true);
    } else if (Math.abs(rot(b.rotation(), { x: 1, y: 0 }).y) > 0.9) {
      // Standing: tipped over away from the finger, about its foot.
      const foot = [TIP, -HALF].map((x) => game.localToWorld(part, { x, y: 0 })).sort((u, v) => v.y - u.y)[0];
      spin(b, foot, (at.x < c.x ? 1 : -1) * 2.5);
    } else {
      const ax = rot(b.rotation(), { x: 1, y: 0 }), s = l.x > 0 ? -1 : 1;
      b.setLinvel({ x: ax.x * s * TAP_V, y: ax.y * s * TAP_V }, true);
    }
    sfx('wood', { ...c, strength: 0.25, pitch: 1.4 });
    return true;
  },

  // Lying -> end-on -> standing on its eraser -> lying.
  buildPoke(game, e) {
    const b = e.parts[0].body, standing = !e.state.end && Math.abs(Math.sin(b.rotation())) > 0.7;
    if (standing) b.setRotation(0, true);
    else if (e.state.end) { e.state.end = false; shape(game, e); b.setRotation(-Math.PI / 2, true); }
    else { e.state.end = true; shape(game, e); b.setRotation(0, true); }
    settle(game, rigidGroup(game, e));
    sfx('wood', { ...b.translation(), strength: 0.3, pitch: 1.4 });
  },

  released(game, e) { layDown(game, e); },

  render(game, e) {
    // The facet edges facing us, at sin(angle round it) of its half thickness.
    for (const [i, g] of ((e.rt.edges ?? []) as Sprite[]).entries()) {
      const a = e.rt.turn + (i * Math.PI) / 3;
      g.visible = Math.cos(a) > 0.2;
      g.y = Math.sin(a) * (T - 0.03);
    }
    void game;
  },
});

/** Its colliders and view for how it lies: along (seen from the side) or end-on. */
export function shape(game: Game, e: Entity) {
  const p = e.parts[0], b = p.body;
  while (b.numColliders()) game.world.removeCollider(b.collider(0), true);
  const c = e.state.end
    ? RAPIER.ColliderDesc.convexHull(new Float32Array([0, 1, 2, 3, 4, 5].flatMap((i) => [R * Math.cos(i * Math.PI / 3), R * Math.sin(i * Math.PI / 3)])))!.setFriction(0.8).setDensity(6)
    : RAPIER.ColliderDesc.convexHull(new Float32Array([-HALF, -T, CONE, -T, TIP, 0, CONE, T, -HALF, T]))!.setFriction(0.6).setDensity(1);
  // End-on it weighs as much as lying along (its length goes into the screen).
  game.world.createCollider(c.setRestitution(0.1).setFrictionCombineRule(RAPIER.CoefficientCombineRule.Min).setCollisionGroups(OBJ_GROUPS), b);
  const view = p.view;
  view.removeChildren().forEach((s) => s.destroy());
  if (e.state.end) {
    view.addChild(sprite('pencil_end', 2 * R + 0.04, R * Math.sqrt(3) + 0.04));
    e.rt.edges = [];
  } else {
    view.addChild(sprite('pencil', 2 * HALF, 2 * T + 0.02));
    e.rt.edges = [0, 1, 2].map(() => view.addChild(sprite('pencil_edge', 0.93, 0.03, -0.08, 0)));
  }
}

/** Its point pricks what minds sharp things (squashed: a balloon pops, an egg cracks), and soap bubbles. */
function prick(game: Game, e: Entity) {
  const tip = game.localToWorld(e.parts[0], { x: TIP, y: 0 });
  popBubbles(game, tip, PRICK);
  for (const { entity, part } of game.inBox(tip, { x: 0.1, y: 0.1 })) {
    if (entity === e || entity.removed || !entity.def.takes.includes('sharp') || !entity.def.squash) continue;
    for (let i = 0; i < part.body.numColliders(); i++) {
      const c = part.body.collider(i), pr = c.isSensor() ? null : c.projectPoint(tip, false);
      if (pr && (pr.isInside || Math.hypot(pr.point.x - tip.x, pr.point.y - tip.y) < PRICK)) { entity.def.squash(game, entity); break; }
    }
  }
}

/** Let go lying above a slope (a drawn ramp, a book), it lies down along it, point downhill. */
function layDown(game: Game, e: Entity) {
  const p = e.parts[0], t = p.body.translation();
  // Lying or tilted (carried into a ramp it turns up), not standing.
  if (e.state.end || Math.abs(Math.sin(p.body.rotation())) > 0.9) return;
  const hit = (dx: number) => game.rayHit({ x: t.x + dx, y: t.y }, { x: 0, y: 1 }, 3, (o) => o === e);
  const a = hit(-0.3), b = hit(0.3);
  if (!a || !b) return;
  const slope = Math.atan2(b.toi - a.toi, 0.6);
  if (Math.abs(slope) > 1.1 || Math.abs(slope) < 0.08) return;
  // Downhill is +x for a positive slope (y down).
  p.body.setRotation(slope > 0 ? slope : slope + Math.PI, true);
  p.body.setAngvel(0, true);
  game.world.propagateModifiedBodyPositionsToColliders();
}

/** Turns it about `pivot` (world) at `w` rad/s: its top goes +x for w > 0. */
function spin(b: RAPIER.RigidBody, pivot: Vec, w: number) {
  const c = b.translation();
  b.setAngvel(w, true);
  b.setLinvel({ x: -w * (c.y - pivot.y), y: w * (c.x - pivot.x) }, true);
}

/** Touching anything solid, the floor and drawings included. */
function onSomething(game: Game, p: Part) {
  let on = false;
  game.world.contactPairsWith(p.body.collider(0), (o) => {
    if (!o.isSensor()) game.world.contactPair(p.body.collider(0), o, (m) => { if (m.numContacts() > 0) on = true; });
  });
  return on;
}
