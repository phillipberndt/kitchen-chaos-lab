// Pipe: a light plastic marble-run piece, straight or bent (a tap while building bends it into a
// 90° elbow, another straightens it). Small things (marbles, mentos, popcorn) roll and fall
// through it; bigger ones don't fit in. Pieces come as a pair. Plastic: it burns.
// Hidden guides, shared with the funnel's spout (anything with e.rt.ends):
//   - let go next to another piece's open end, it turns and moves so an end of it meets that end
//     exactly, whichever way moves it least (an elbow bends the way it was put down); let go in
//     mid-air while building, it stays there for its tacks;
//   - a piece whose end meets the end of a piece held in place (two tacks, or itself held so) is
//     held in place too: a run needs tacks on one piece only. Taken out of the run, or the run's
//     tacks gone, it is loose again.
import RAPIER from '@dimforge/rapier2d-deterministic-compat';
import { Entity, Game, OBJ_GROUPS, Part, Vec, register, rot, wrap } from '../game';
import { liftAboveFloor, turnEntity } from '../assists';
import { inMidAir } from './gear';
import { partView } from '../view';
import { tackedFast } from '../strokes';

/** Half the inside width, the wall thickness; half the straight piece's length. */
export const IN = 0.25, WALL = 0.1;
const HALF = 0.8;
/** Elbow: radius of its centre line, length of the straight stub at each end, offset centring it. */
const R = 0.6, STUB = 0.2, OFF = { x: -(R + IN + WALL - STUB) / 2, y: (R + IN + WALL - STUB) / 2 };
/** A piece let go where snapping onto another piece's end moves its centre less than this snaps on. */
const SNAP = 0.75;
/** Ends this close (and facing each other) are joined; a piece held in place by a joined one stays so while they are KEEP close (tacked pieces give a little). */
const JOINED = 0.06, KEEP = 0.25;

/** An open end: its centre and outward direction, in the part's local frame. */
export interface End { p: Vec; d: Vec }

/** A wall `hx` long each way from (cx, cy), turned by a. */
export const wallDesc = (hx: number, cx: number, cy: number, a: number) =>
  RAPIER.ColliderDesc.roundCuboid(hx - 0.02, WALL / 2 - 0.02, 0.02).setTranslation(cx, cy).setRotation(a)
    .setDensity(0.6).setFriction(0.2).setRestitution(0.1).setCollisionGroups(OBJ_GROUPS);

/** Wall segments along a quarter circle of radius r round c, from angle -90° to 0°. */
function arc(c: Vec, r: number, n: number) {
  const out: RAPIER.ColliderDesc[] = [], da = Math.PI / 2 / n;
  for (let i = 0; i < n; i++) {
    const m = -Math.PI / 2 + (i + 0.5) * da, h = r * Math.sin(da / 2) + 0.02;
    out.push(wallDesc(h, c.x + r * Math.cos(da / 2) * Math.cos(m), c.y + r * Math.cos(da / 2) * Math.sin(m), m + Math.PI / 2));
  }
  return out;
}

const W = IN + WALL / 2; // wall centre line's distance from the pipe's centre line

function shape(bent: boolean): { cols: RAPIER.ColliderDesc[]; ends: End[]; sprite: string; w: number; h: number } {
  if (!bent) {
    return {
      cols: [wallDesc(HALF, 0, -W, 0), wallDesc(HALF, 0, W, 0)],
      ends: [{ p: { x: -HALF, y: 0 }, d: { x: -1, y: 0 } }, { p: { x: HALF, y: 0 }, d: { x: 1, y: 0 } }],
      sprite: 'pipe', w: HALF * 2, h: (IN + WALL) * 2,
    };
  }
  // Centre line: from end A (left, opening left) a stub, a quarter circle round C, a stub down to end B.
  const C = OFF;
  return {
    cols: [
      // (Each stub reaches a little into the arc, so there is no gap.)
      wallDesc(STUB / 2 + 0.01, C.x - STUB / 2 + 0.01, C.y - R - W, 0), wallDesc(STUB / 2 + 0.01, C.x - STUB / 2 + 0.01, C.y - R + W, 0),
      wallDesc(STUB / 2 + 0.01, C.x + R - W, C.y + STUB / 2 - 0.01, Math.PI / 2), wallDesc(STUB / 2 + 0.01, C.x + R + W, C.y + STUB / 2 - 0.01, Math.PI / 2),
      ...arc(C, R + W, 6), ...arc(C, R - W, 3),
    ],
    ends: [{ p: { x: C.x - STUB, y: C.y - R }, d: { x: -1, y: 0 } }, { p: { x: C.x + R, y: C.y + STUB }, d: { x: 0, y: 1 } }],
    sprite: 'pipe_elbow', w: R + IN + WALL + STUB, h: R + IN + WALL + STUB,
  };
}

/** (Re)builds the colliders, sprite and ends of the piece for state.bent. */
function build(game: Game, e: Entity, p: Part) {
  while (p.body.numColliders() > 0) game.world.removeCollider(p.body.collider(0), true);
  const s = shape(!!e.state.bent);
  for (const c of s.cols) game.world.createCollider(c, p.body);
  p.view.removeChildren().forEach((c) => c.destroy());
  p.view.addChild(partView(s.sprite, s.w, s.h));
  e.rt.ends = s.ends;
}

register({
  kind: 'pipe',
  gives: ['roll', 'guide'],
  takes: ['roll', 'fire'],
  material: { flammable: { ignite: 280, burnTime: 6 }, heatRate: 0.4, sound: 'wood' },

  create(game, e, x, y) {
    e.state.bent ??= false;
    const p = game.addPart(e, x, y, 0, [], partView('pipe', 0.1, 0.1));
    build(game, e, p);
    // On the wall, behind what runs through it.
    e.view.zIndex = -1;
  },

  buildPoke(game, e) {
    e.state.bent = !e.state.bent;
    build(game, e, e.parts[0]);
    liftAboveFloor(game, e);
    game.refresh();
  },

  update(game, e) { runPiece(game, e); },

  released(game, e) { return releasePiece(game, e); },
});

// --- shared with the funnel ------------------------------------------------------------------------

const worldEnd = (game: Game, e: Entity, end: End): End => ({ p: game.localToWorld(e.parts[0], end.p), d: rot(e.parts[0].body.rotation(), end.d) });
const pieces = (game: Game) => [...game.entities.values()].filter((o) => o.rt.ends && !o.removed && !o.parts[0].removed);

/** Every step: a piece let go in the running world snaps onto a nearby end; then which pieces are held in place. */
export function runPiece(game: Game, e: Entity) {
  const held = game.held === e.parts[0];
  if (e.rt.wasHeld && !held) snap(game, e);
  e.rt.wasHeld = held;
  holdRuns(game);
}

/** Build mode, let go: snaps onto a nearby end; stays where it is when it did, or when let go in mid-air. */
export function releasePiece(game: Game, e: Entity) {
  const snapped = snap(game, e);
  holdRuns(game, true);
  return snapped || inMidAir(game, e, e.parts[0]);
}

/**
 * Hidden guide: a piece let go next to another piece's free end turns and moves so one of its ends
 * meets it, whichever way moves it least (so an elbow bends the way it was put: let go below and to
 * the right of a pipe's end, it turns the run right).
 */
function snap(game: Game, e: Entity) {
  const me = e.parts[0], c = me.body.translation(), a = me.body.rotation();
  const all = pieces(game).filter((o) => o !== e);
  let best: { da: number; at: Vec; score: number } | null = null;
  for (const o of all) for (const oe of o.rt.ends as End[]) {
    const to = worldEnd(game, o, oe);
    // Taken already by a third piece.
    if (all.some((q) => q !== o && (q.rt.ends as End[]).some((qe) => { const w = worldEnd(game, q, qe); return Math.hypot(w.p.x - to.p.x, w.p.y - to.p.y) < JOINED; }))) continue;
    for (const end of e.rt.ends as End[]) {
      const d = rot(a, end.d), da = wrap(Math.atan2(-to.d.y, -to.d.x) - Math.atan2(d.y, d.x));
      const r = rot(a + da, end.p), at = { x: to.p.x - r.x, y: to.p.y - r.y };
      const moved = Math.hypot(at.x - c.x, at.y - c.y), score = moved + 0.05 * Math.abs(da);
      if (moved < SNAP && (!best || score < best.score)) best = { da, at, score };
    }
  }
  if (!best) return false;
  turnEntity(game, e, me, best.da);
  me.body.setTranslation(best.at, true);
  me.body.setLinvel({ x: 0, y: 0 }, true);
  me.body.setAngvel(0, true);
  game.resetMotion(me);
  game.world.propagateModifiedBodyPositionsToColliders();
  for (const pin of game.pins) if (pin.part === me) game.movePin(pin);
  return true;
}

const solvedAt = new WeakMap<Game, number>();

/**
 * Which pieces are held in place: those with two tacks apart (tackedFast, as cardboard), and those whose end meets an end of a piece
 * held so. They turn fixed bodies, like a board: a light tacked piece would give way under a
 * bowling ball and let it squeeze in. The rest are loose; so is the one in the player's hand. Once per step
 * (`now`: again, for build mode, where the clock stands still).
 */
function holdRuns(game: Game, now = false) {
  if (!now && solvedAt.get(game) === game.time) return;
  solvedAt.set(game, game.time);
  const all = pieces(game).filter((o) => o.parts[0] !== game.held);
  const ends = new Map(all.map((o) => [o, (o.rt.ends as End[]).map((end) => worldEnd(game, o, end))]));
  const meets = (a: Entity, b: Entity) => ends.get(a)!.some((x) => ends.get(b)!.some((y) =>
    Math.hypot(x.p.x - y.p.x, x.p.y - y.p.y) < (b.rt.fixed ? KEEP : JOINED) && x.d.x * y.d.x + x.d.y * y.d.y < (b.rt.fixed ? -0.8 : -0.95)));
  const reached = new Set(all.filter((o) => tackedFast(game, o.parts[0]))), todo = [...reached];
  while (todo.length) {
    const cur = todo.pop()!;
    for (const o of all) if (!reached.has(o) && meets(cur, o)) { reached.add(o); todo.push(o); }
  }
  for (const o of pieces(game)) {
    const b = o.parts[0].body, hold = reached.has(o);
    if (hold && !o.rt.fixed) {
      b.setBodyType(RAPIER.RigidBodyType.Fixed, true);
      o.rt.fixed = true;
    } else if (!hold && o.rt.fixed) {
      b.setBodyType(RAPIER.RigidBodyType.Dynamic, true);
      o.rt.fixed = false;
    }
  }
}
