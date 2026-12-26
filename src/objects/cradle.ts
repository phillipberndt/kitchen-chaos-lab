// Newton's cradle: five steel balls hanging in a row from a heavy frame. Swing an end ball out (drag
// it, or tap the cradle: the end ball nearest the tap is flicked out) and let it fall back: it
// stops dead and the ball at the far end flies out, comes back, and so on, clack, clack, slowly
// dying out. Whatever hits an end ball (a marble rolling in) does the same, and the far ball knocks
// what stands next to it (a domino). A tap while building lifts an end ball (again: lowers it), so
// the machine starts with it swinging down. Metal: the magnet pulls the balls.
// The balls hang on strings (rope joints, so they can also bounce up and swing slack) and come
// along when the cradle is carried. Between the balls the physics engine would smear the push over
// the whole row, so update() passes it on itself: two balls about to touch swap their speeds along
// the line between them (less a little), one after another down the row in the same step.
// Of the frame only the low base meets objects (it stands on a book as on the floor): in a real
// cradle the posts stand in front of and behind the balls, so a ball swings out past them, and
// things roll over the base right up to the balls.
import RAPIER from '@dimforge/rapier2d-deterministic-compat';
import { Graphics } from 'pixi.js';
import { topple } from '../assists';
import { G_OBJ, G_STATIC, Game, Entity, OBJ_GROUPS, Part, STEP, Vec, groups, register, rot } from '../game';
import { sfx } from '../sound';
import { partView } from '../view';

const W = 2, H = 1.3;
/** Ball radius, the gap between resting balls, string length, the strings' top (frame local). */
const R = 0.14, GAP = 0.006, L = 0.97, TOP = -0.56;
const N = 5, PITCH = 2 * R + GAP;
/** Share of the speed a clack keeps; speeds below MIN (units/s) just touch. */
const KEEP = 0.97, MIN = 0.05;
/** A ball this close to where it hangs, this slow, is calmed down, up to CALM_T s after a clack (see update). */
const CALM_D = 0.07, CALM_V = 0.6, CALM = 10, CALM_T = 3;
/** Angle a tap while building lifts an end ball to; speed a tap while running flicks it out with. */
const LIFT = 0.9, FLICK = 3.2;

/** Where ball i's string is tied on (frame local). */
const anchor = (i: number): Vec => ({ x: (i - (N - 1) / 2) * PITCH, y: TOP });

register({
  kind: 'cradle',
  gives: ['push', 'metal', 'sound'],
  takes: ['push', 'roll', 'metal'],
  upright: true,
  material: { metal: true, heatRate: 0.3 },

  create(game, e, x, y) {
    // Posts and top bar meet the floor and drawings only (see the top).
    const frameGroups = groups(G_OBJ, G_STATIC);
    const box = (hx: number, hy: number, cx: number, cy: number, d: number, g: number) =>
      RAPIER.ColliderDesc.cuboid(hx, hy).setTranslation(cx, cy).setDensity(d).setFriction(0.8).setCollisionGroups(g);
    // The base meets objects only with its bottom sliver, so it stands on a book as on the floor and
    // a marble rolls over it without catching on its edge.
    const base = RAPIER.ColliderDesc.cuboid(0.95, 0.012).setTranslation(0, H / 2 - 0.012).setDensity(35).setFriction(0.8).setCollisionGroups(OBJ_GROUPS);
    const frame = game.addPart(e, x, y, 0, [
      base,
      box(0.04, 0.58, -0.9, -0.02, 1, frameGroups), box(0.04, 0.58, 0.9, -0.02, 1, frameGroups), box(0.96, 0.04, 0, -0.6, 1, frameGroups),
    ], partView('cradle', W, H));
    frame.view.zIndex = 0;
    for (let i = 0; i < N; i++) {
      const a = anchor(i), p = game.localToWorld(frame, { x: a.x, y: a.y + L });
      const ball = game.addPart(e, p.x, p.y, 0,
        [RAPIER.ColliderDesc.ball(R).setDensity(6).setFriction(0.3).setRestitution(0.5).setCollisionGroups(OBJ_GROUPS)],
        partView('cradle_ball', 2 * R, 2 * R), 'ball');
      ball.view.zIndex = 2;
      ball.body.setLinearDamping(0.05);
      game.joint(RAPIER.JointData.rope(L, a, { x: 0, y: 0 }), frame.body, ball.body);
    }
    const g = new Graphics();
    g.zIndex = 1;
    e.view.addChild(g);
    e.view.sortableChildren = true;
    e.rt.g = g;
  },

  update(game, e, dt) {
    const frame = e.parts[0], balls = e.parts.slice(1).filter((p) => !p.removed);
    // A clack never lands quite on time, so each one leaves the middle balls a little wobble that
    // grows into a jumble within a few swings. A real cradle keeps it clean longer: so balls that
    // hang almost still are calmed, and the swinging end balls do the show. Only for a while after
    // a clack: calmed for good, the cradle never falls asleep, and awake on a book it creeps along.
    if (game.time - (e.rt.swapT ?? -Infinity) < CALM_T) e.parts.slice(1).forEach((b, i) => {
      if (b.removed || b === game.held) return;
      const a = anchor(i), l = game.worldToLocal(frame, b.body.translation()), v = b.body.linvel(), fv = frame.body.linvel();
      if (Math.abs(l.x - a.x) > CALM_D || Math.hypot(v.x - fv.x, v.y - fv.y) > CALM_V) return;
      const k = Math.max(0, 1 - CALM * dt);
      b.body.setLinvel({ x: fv.x + (v.x - fv.x) * k, y: fv.y + (v.y - fv.y) * k }, true);
    });
    // Pairs in order down the row and back: a push from the left runs through in the first pass,
    // one from the right in the second.
    const pairs: [Part, Part][] = [];
    for (let i = 0; i < balls.length; i++) for (let j = i + 1; j < balls.length; j++) pairs.push([balls[i], balls[j]]);
    let loudest = 0, at: Vec | null = null;
    for (let pass = 0; pass < 6; pass++) {
      let any = false;
      for (const [a, b] of pass % 2 ? [...pairs].reverse() : pairs) {
        const pa = a.body.translation(), pb = b.body.translation();
        const dx = pb.x - pa.x, dy = pb.y - pa.y, d = Math.hypot(dx, dy);
        if (d > 2 * R + 0.3 || d < 1e-6) continue;
        const n = { x: dx / d, y: dy / d }, va = a.body.linvel(), vb = b.body.linvel();
        const closing = (va.x - vb.x) * n.x + (va.y - vb.y) * n.y;
        if (closing < MIN || d - closing * STEP > 2 * R + GAP * 2) continue;
        // Equal steel balls: they swap speeds along n. One held by a finger doesn't give way.
        const ha = game.held === a, hb = game.held === b;
        const ka = ha ? 0 : hb ? 1 + KEEP : (1 + KEEP) / 2, kb = hb ? 0 : ha ? 1 + KEEP : (1 + KEEP) / 2;
        a.body.setLinvel({ x: va.x - n.x * closing * ka, y: va.y - n.y * closing * ka }, true);
        b.body.setLinvel({ x: vb.x + n.x * closing * kb, y: vb.y + n.y * closing * kb }, true);
        game.resetMotion(a); game.resetMotion(b);
        any = true;
        e.rt.swapT = game.time;
        if (closing > loudest) { loudest = closing; at = { x: (pa.x + pb.x) / 2, y: (pa.y + pb.y) / 2 }; }
      }
      if (!any) break;
    }
    // A ball swinging into a domino hits it low: it topples it away instead of shoving its foot.
    e.parts.slice(1).forEach((b, i) => {
      const prev: Vec[] = e.rt.bv ??= [], vx = prev[i]?.x ?? 0, v = b.body.linvel();
      prev[i] = { x: v.x, y: v.y };
      if (b.removed) return;
      game.touching(b, ({ entity, part }) => {
        if (entity !== e && topple(game, entity, part, vx)) b.body.setLinvel({ x: vx * 0.3, y: v.y }, true);
      });
    });
    if (at && loudest > 0.3 && game.time - (e.rt.clackT ?? -1) > 0.05) {
      e.rt.clackT = game.time;
      sfx('clack', { ...at, strength: Math.min(1, loudest / 4), pitch: 1.5 });
    }
  },

  // An end ball lifted out (or let down again), so the machine starts with it swinging down.
  buildPoke(game, e, part, p) {
    const i = endBall(game, e, p), ball = e.parts[1 + i], frame = e.parts[0];
    const a = anchor(i), side = i === 0 ? -1 : 1;
    const l = game.worldToLocal(frame, ball.body.translation());
    const up = Math.hypot(l.x - a.x, l.y - (a.y + L)) > 0.05;
    const ang = up ? 0 : LIFT;
    ball.body.setTranslation(game.localToWorld(frame, { x: a.x + side * Math.sin(ang) * L, y: a.y + Math.cos(ang) * L }), true);
    game.world.propagateModifiedBodyPositionsToColliders();
    sfx('click', ball.body.translation());
    void part;
  },

  // Flicks the end ball nearest the tap out (it swings back into the row).
  poke(game, e, part, p) {
    const i = endBall(game, e, p), ball = e.parts[1 + i], frame = e.parts[0];
    const out = rot(frame.body.rotation(), { x: i === 0 ? -FLICK : FLICK, y: 0 });
    ball.body.setLinvel(out, true);
    void part;
    return true;
  },

  render(game, e) {
    const g = e.rt.g as Graphics, frame = e.parts[0];
    g.clear();
    if (frame.removed) return;
    e.parts.slice(1).forEach((ball, i) => {
      if (ball.removed) return;
      const top = game.localToWorld(frame, anchor(i)), c = ball.body.translation();
      const dx = c.x - top.x, dy = c.y - top.y, d = Math.hypot(dx, dy) || 1;
      g.moveTo(top.x, top.y).lineTo(c.x - (dx / d) * R, c.y - (dy / d) * R);
    });
    g.stroke({ width: 0.025, color: 0x2b2118, cap: 'round' });
  },
});

/** Index of the end ball (0 or N-1) on the side of p. */
function endBall(game: Game, e: Entity, p: Vec) {
  return game.worldToLocal(e.parts[0], p).x < 0 ? 0 : N - 1;
}
