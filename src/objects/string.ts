// String: a rope to hang, tie and pull things with. Pin its ends with thumbtacks, or let go of an
// end on (or right next to) an object to tie it on there: a weight hangs from it, a plunger on the
// wall holds it. Grabbing a tied end again unties it. Burns segment by segment, and scissors cut it.
// A knot shows where it is tied.
// Rope: a drawing turned into rope (strokes.ts nextLook): thicker string laid along the drawing
// (makeRope). Its ends tie on to what they lie on or near, and it is threaded on what it is drawn
// through (a bucket, a cup's handle, a nail): tied there along its length.
import RAPIER from '@dimforge/rapier2d-deterministic-compat';
import { Graphics } from 'pixi.js';
import { Entity, Game, ObjectDef, Part, Vec, register } from '../game';
import { fixedInPlace } from '../build';
import { addRope, drawRope, ropeRuns } from '../rope';
import { sfx } from '../sound';

const SEG = 0.16, N = 16;
/** An end ties on to an object this close. */
const TIE_R = 0.25;
/** Held on one of the last 3 segments at an end, it is that end that is held. */
const GRAB = 3;
const INK = 0x2b2118, CREAM = 0xfff4e6, HEMP = 0xe0b075, TWIST = 0x8d5a3b;

/** End 0 or 1, or 2 + i for segment i along its length (threaded), tied to part `part` of entity `e`, at (lx, ly) on it. */
interface Tie { end: number; e: number; part: number; lx: number; ly: number }

/** The segment that tie end `end` is on. */
const segOf = (e: Entity, end: number) => e.parts[end === 0 ? 0 : end === 1 ? e.parts.length - 1 : end - 2];

const def: ObjectDef = {
  kind: 'string',
  gives: ['string', 'pull'],
  takes: ['fire', 'cut', 'pin'],
  material: { flammable: { ignite: 200, burnTime: 0.5 }, heatRate: 2 },

  create(game, e, x, y) {
    e.state.ties ??= [];
    e.rt.joints = new Map<number, RAPIER.ImpulseJoint>();
    e.rt.knots = new Map<Tie, Vec>();
    if (e.state.points) layAlong(game, e, e.state.points.map(([px, py]: number[]) => ({ x: x + px, y: y + py })));
    else addRope(game, e, { x: x - (SEG * N) / 2, y }, 0, N, { segLen: SEG, radius: 0.04, density: 0.6 });
    const g = new Graphics();
    e.view.addChild(g);
    e.rt.g = g;
  },

  restoreLinks(game, e) { e.state.ties = e.state.ties.filter((h: Tie) => tie(game, e, h)); },

  strokeCut(game, e, old, pieceOf) {
    for (const h of [...e.state.ties as Tie[]]) {
      if (h.e !== old.id) continue;
      untie(game, e, h.end);
      const q = pieceOf({ x: h.lx, y: h.ly }), n: Tie = { ...h, e: q?.id ?? 0, part: 0 };
      if (q && tie(game, e, n)) e.state.ties.push(n);
    }
  },

  // A finger on (or a few segments in from) an end holds that end: grabbing unties it, letting go ties it.
  grabbed(game, e, part) {
    const i = e.parts.indexOf(part);
    e.rt.held = i < GRAB ? 0 : i >= e.parts.length - GRAB ? 1 : -1;
    e.rt.heldAt = i;
    if (e.rt.held >= 0) untie(game, e, e.rt.held);
  },

  // While building, held (by an end or in the middle) where it holds fast further on (tied to
  // something fixed, tacked), only what the finger holds moves, and the string is laid out between
  // it and where it holds (layAround), instead of all of it moving with the finger and its knots
  // and tacks coming apart.
  dragsAlone(game, e) { return e.rt.held !== undefined && [0, 1].some((end) => holdsToward(game, e, e.parts[e.rt.heldAt], end)); },

  // While building, tied (by an end, or threaded) to `by` and held fast further on (a shelf, a tack),
  // it stays where it is when `by` moves, and where it is tied follows `by` (render), instead of all
  // of it moving along.
  staysPut(game, e, by) {
    const h = (e.state.ties as Tie[]).find((t) => t.e === by.id);
    return game.building && !!h && [0, 1].some((end) => holdsToward(game, e, segOf(e, h.end), end));
  },

  update(game, e) {
    if (e.rt.held !== undefined && game.held !== e.parts[e.rt.heldAt]) {
      if (e.rt.held >= 0) tieNear(game, e, e.rt.held, e.parts[e.rt.heldAt]);
      e.rt.held = undefined;
    }
    for (const h of [...e.state.ties as Tie[]]) {
      const p = game.entities.get(h.e)?.parts[h.part];
      if (!p || p.removed || segOf(e, h.end).removed) untie(game, e, h.end);
    }
  },

  // Let go while building: dragged alone, it is laid out after the segment the finger held, which
  // goes back as far as the string reaches; the end the finger held ties on to what it is on.
  released(game, e) {
    const end = e.rt.held, by = e.parts[e.rt.heldAt];
    if (game.building && end !== undefined && !by.removed && e.def.dragsAlone!(game, e, by)) layAround(game, e, by.body.translation(), by);
    e.rt.held = undefined;
    if (end >= 0) tieNear(game, e, end, by);
  },

  burnOut(game, e, part) { game.removePart(e, part); },

  render(game, e) {
    if (game.building || game.paused) follow(game, e);
    const g: Graphics = e.rt.g, rope = e.def.kind === 'rope', fill = rope ? HEMP : CREAM;
    drawRope(g, e.parts, SEG, rope ? 0.15 : 0.1, INK, fill);
    // A rope's twist: two slanted marks on every segment.
    if (rope) {
      for (const p of e.parts) {
        if (p.removed) continue;
        const t = p.body.translation(), a = p.body.rotation(), c = Math.cos(a), s = Math.sin(a);
        for (const k of [-0.25, 0.25]) {
          const x = t.x + c * SEG * k, y = t.y + s * SEG * k;
          g.moveTo(x - c * 0.02 + s * 0.03, y - s * 0.02 - c * 0.03).lineTo(x + c * 0.02 - s * 0.03, y + s * 0.02 + c * 0.03);
        }
      }
      g.stroke({ width: 0.015, color: TWIST, cap: 'round' });
    }
    // A knot where it is tied.
    for (const h of e.state.ties as Tie[]) {
      const seg = segOf(e, h.end);
      if (seg.removed) continue;
      const w = game.localToWorld(seg, tip(h.end));
      g.circle(w.x, w.y, rope ? 0.065 : 0.05).fill(fill).stroke({ width: 0.025, color: INK });
    }
  },
};
register(def);
register({ ...def, kind: 'rope', dispensable: false });

/** Rope segments along world path `pts`, as many as fit its length, stretched a little to fill it. */
function layAlong(game: Game, e: Entity, pts: Vec[]) {
  const lens = pts.slice(1).map((b, i) => Math.hypot(b.x - pts[i].x, b.y - pts[i].y));
  const total = lens.reduce((a, l) => a + l, 0), n = Math.max(2, Math.round(total / SEG));
  const at = (s: number): Vec => {
    let i = 0;
    while (i < lens.length - 1 && s > lens[i]) s -= lens[i++];
    const k = lens[i] ? Math.min(1, s / lens[i]) : 0;
    return { x: pts[i].x + (pts[i + 1].x - pts[i].x) * k, y: pts[i].y + (pts[i + 1].y - pts[i].y) * k };
  };
  addRope(game, e, pts[0], 0, n, { segLen: SEG, radius: 0.05, density: 3 }).forEach((p, i) => {
    const a = at((i * total) / n), b = at(((i + 1) * total) / n);
    p.body.setTranslation({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }, true);
    p.body.setRotation(Math.atan2(b.y - a.y, b.x - a.x), true);
  });
  game.world.propagateModifiedBodyPositionsToColliders();
}

/**
 * A rope along world path `pts` (a drawing turned rope), e.g. makeRope(game, [{ x: -2, y: -3 },
 * { x: 0, y: -1 }], [], 0.9): tacked at `pins` (world points on it), each end tied on to what is
 * within `reach` of it (the rope reaches out to it), and threaded on what it passes through.
 */
export function makeRope(game: Game, pts: Vec[], pins: Vec[], reach: number, state: Record<string, any> = {}): Entity {
  const ends = [pts[0], pts[pts.length - 1]].map((p) => target(game, p, reach, null));
  const path = [...pts];
  if (ends[0] && Math.hypot(ends[0].at.x - pts[0].x, ends[0].at.y - pts[0].y) > 0.01) path.unshift(ends[0].at);
  if (ends[1] && Math.hypot(ends[1].at.x - path[path.length - 1].x, ends[1].at.y - path[path.length - 1].y) > 0.01) path.push(ends[1].at);
  const e = game.add('rope', 0, 0, { ...state, points: path.map((p) => [p.x, p.y]) });
  for (const w of pins) { const n = game.nearest(w, (o) => o === e); if (n) game.pinAt(e, n.part, game.worldToLocal(n.part, w), w); }
  ends.forEach((g, end) => {
    if (!g || game.pins.some((q) => q.part === segOf(e, end))) return;
    const h: Tie = { end, ...g.tie };
    if (tie(game, e, h)) e.state.ties.push(h);
  });
  // Threaded: tied on, at the segment's middle, to what that is inside of (one knot an object).
  const tied = new Set((e.state.ties as Tie[]).map((h) => h.e));
  for (let i = 1; i < e.parts.length - 1; i++) {
    const c = e.parts[i].body.translation();
    const o = game.nearest(c, (oe, q) => oe !== e && !tied.has(oe.id) && q.tag !== 'rope' && oe.def.kind !== 'stroke');
    if (!o?.inside) continue;
    const g = target(game, c, 0, o), h: Tie = { end: 2 + i, ...g!.tie };
    if (tie(game, e, h)) { e.state.ties.push(h); tied.add(h.e); }
  }
  return e;
}

/** World polylines of what is left of it (one per piece, when cut). */
export const ropeLines = (e: Entity) => ropeRuns(e.parts, SEG);

const tip = (end: number) => (end > 1 ? { x: 0, y: 0 } : { x: end ? SEG / 2 : -SEG / 2, y: 0 });

/**
 * What a rope end at `t` ties on to within `reach`: an object, unless one is not within TIE_R and a
 * drawing is nearer; on its handle (ObjectDef.hangAt) when that is within reach too (a bucket by its
 * bail). `o`: that one, already found. `at`: the world point it is tied at.
 */
function target(game: Game, t: Vec, reach: number, o: ReturnType<Game['nearest']>, skip?: Entity) {
  const near = (strokes: boolean) => game.nearest(t, (oe, part) => oe !== skip && part.tag !== 'rope' && (oe.def.kind === 'stroke') === strokes);
  if (!o) {
    o = near(false);
    if (!o || o.dist > TIE_R) { const s = near(true); if (s && (!o || s.dist < o.dist)) o = s; }
  }
  if (!o || o.dist > reach) return null;
  const main = o.entity.parts[0], h = o.entity.def.hangAt, hw = h && !main.removed ? game.localToWorld(main, h) : null;
  const handle = hw && Math.hypot(hw.x - t.x, hw.y - t.y) <= Math.max(reach, TIE_R);
  const part = handle ? main : o.part, at = handle ? hw : o.inside ? t : o.point, l = game.worldToLocal(part, at);
  return { at, tie: { e: o.entity.id, part: o.entity.parts.indexOf(part), lx: l.x, ly: l.y } };
}

/** The end let go on another object (not tacked) ties on there; `by`: the segment the finger held, a little in from the end. */
function tieNear(game: Game, e: Entity, end: number, by?: Part) {
  const seg = segOf(e, end);
  if (seg.removed || game.pins.some((q) => q.part === seg)) return;
  const t = by && by !== seg && !by.removed ? by.body.translation() : game.localToWorld(seg, tip(end));
  // An object before a drawing it lies on.
  const g = target(game, t, TIE_R, null, e);
  if (!g) return;
  const h: Tie = { end, ...g.tie };
  if (!tie(game, e, h)) return;
  e.state.ties.push(h);
  sfx('click', { ...t, pitch: 1.3 });
}

function tie(game: Game, e: Entity, h: Tie): boolean {
  const o = game.entities.get(h.e)?.parts[h.part], seg = segOf(e, h.end);
  if (!o || o.removed || seg.removed) return false;
  e.rt.joints.set(h.end, game.joint(RAPIER.JointData.revolute(tip(h.end), { x: h.lx, y: h.ly }), seg.body, o.body));
  return true;
}

function untie(game: Game, e: Entity, end: number) {
  const j = e.rt.joints.get(end) as RAPIER.ImpulseJoint | undefined;
  if (j && game.world.getImpulseJoint(j.handle)) game.world.removeImpulseJoint(j, true);
  e.rt.joints.delete(end);
  e.state.ties = e.state.ties.filter((h: Tie) => h.end !== end);
}

/** Segment `p` of `e` is tacked, or tied (an end, or threaded) to something fixed in place. */
function holds(game: Game, e: Entity, p: Part) {
  if (p.removed) return false;
  if (game.pins.some((q) => q.part === p)) return true;
  return (e.state.ties as Tie[]).some((h) => { const o = game.entities.get(h.e); return segOf(e, h.end) === p && !!o && fixedInPlace(game, o, [o.parts[h.part]]); });
}

/** The segment nearest end `end` that holds fast, past the `from`-th from that end: its index counted from that end, or -1. */
function hold(game: Game, e: Entity, end: number, from: number) {
  const segs = end ? [...e.parts].reverse() : e.parts;
  return segs.findIndex((p, i) => i > from && holds(game, e, p));
}

/** Whether the string holds fast somewhere between segment `p` (not counted) and end `end`. */
function holdsToward(game: Game, e: Entity, p: Part, end: number) {
  const from = 1 - end, i = e.parts.indexOf(p);
  return i >= 0 && hold(game, e, from, from ? e.parts.length - 1 - i : i) >= 0;
}

/**
 * Lays the string out from segment `p`, which goes to F, or as near it as the string reaches, to
 * where it holds fast on either side of it; a side that holds nowhere hangs down from there.
 */
function layAround(game: Game, e: Entity, F: Vec, p: Part) {
  const sides = [0, 1].filter((end) => holdsToward(game, e, p, end)), rs = sides.map((end) => reach(game, e, 1 - end, p)!);
  // The point nearest F within reach of both (projecting onto each circle in turn finds it).
  let G = { ...F };
  for (let i = 0; i < 20; i++) for (const { A, L } of rs) {
    const d = Math.hypot(G.x - A.x, G.y - A.y);
    if (d > L) G = { x: A.x + ((G.x - A.x) * L) / d, y: A.y + ((G.y - A.y) * L) / d };
  }
  for (const end of sides) layOut(game, e, 1 - end, G, p, sides.length < 2);
}

/**
 * Building (or paused): lays the string out after what it holds on to moved without it. The
 * segment the finger holds (dragsAlone) goes to the finger; building, where it is tied on to
 * something that moved off on its own (staysPut: a bucket dragged away, settling) goes to its knot there.
 */
function follow(game: Game, e: Entity) {
  if (e.rt.held !== undefined && game.held === e.parts[e.rt.heldAt]) {
    const p = e.parts[e.rt.heldAt];
    if (e.def.dragsAlone!(game, e, p)) layAround(game, e, p.body.translation(), p);
    return;
  }
  if (!game.building) return;
  // Where the knot is off the end's tip (a drawn rope is stretched a little to its knots): it moved when that changes.
  const off = (h: Tie, o: Part) => { const k = game.localToWorld(o, { x: h.lx, y: h.ly }), t = game.localToWorld(segOf(e, h.end), tip(h.end)); return { k, d: { x: k.x - t.x, y: k.y - t.y } }; };
  for (const h of e.state.ties as Tie[]) {
    const o = game.entities.get(h.e)?.parts[h.part];
    if (!o || o.removed || segOf(e, h.end).removed) continue;
    let { k, d } = off(h, o);
    const was = e.rt.knots.get(h) ?? d;
    if (Math.hypot(d.x - was.x, d.y - was.y) > 1e-3) { if (h.end > 1) layAround(game, e, k, segOf(e, h.end)); else layOut(game, e, h.end, k); d = off(h, o).d; }
    e.rt.knots.set(h, d);
  }
}

/**
 * Where the string holds fast nearest end `end`, past `held` (or the end itself), counted from that
 * end: segs (from that end), k (`held`'s index there), j (the one that holds), A (its tip on `held`'s
 * side) and L (how far the string reaches from A to `held`'s middle, or to the end's tip). Null when
 * it holds nowhere there.
 */
function reach(game: Game, e: Entity, end: number, held?: Part) {
  const segs = end ? [...e.parts].reverse() : e.parts, k = held ? segs.indexOf(held) : 0, j = hold(game, e, end, k);
  if (j < 0) return null;
  return { segs, k, j, A: game.localToWorld(segs[j], tip(end)), L: (j - k - (held ? 0.5 : 0)) * SEG };
}

/**
 * Lays the string out towards F from the segment nearest end `end` that holds fast (hold()), which
 * stays: a straight line when taut, else sagging in a V of the string's length. `held`: the segment
 * that goes to F (where the finger has it), and the ones past it hang on down (unless `hang` is
 * false: they stay); without it, end `end`'s tip goes to F.
 */
function layOut(game: Game, e: Entity, end: number, F: Vec, held?: Part, hang = true) {
  const r = reach(game, e, end, held);
  if (!r) return;
  const { segs, k, j, A, L } = r;
  const d = Math.hypot(F.x - A.x, F.y - A.y), mid = { x: (A.x + F.x) / 2, y: (A.y + F.y) / 2 };
  let lo = 0, hi = L;
  for (let i = 0; i < 30; i++) { const h = (lo + hi) / 2, M = { x: mid.x, y: mid.y + h }; if (Math.hypot(M.x - A.x, M.y - A.y) + Math.hypot(F.x - M.x, F.y - M.y) < L) lo = h; else hi = h; }
  const M = d >= L ? null : { x: mid.x, y: mid.y + lo };
  const pts: Vec[] = M ? [A, M, F] : [A, { x: A.x + ((F.x - A.x) * L) / d, y: A.y + ((F.y - A.y) * L) / d }];
  const at = (s: number): [Vec, number] => {
    for (let i = 1; i < pts.length; i++) {
      const p = pts[i - 1], q = pts[i], l = Math.hypot(q.x - p.x, q.y - p.y);
      if (s <= l || i === pts.length - 1) { const t = Math.min(s / l, 1); return [{ x: p.x + (q.x - p.x) * t, y: p.y + (q.y - p.y) * t }, Math.atan2(q.y - p.y, q.x - p.x)]; }
      s -= l;
    }
    return [F, 0];
  };
  segs.slice(0, j).forEach((p, i) => {
    if (p.removed || (i < k && !hang)) return;
    const [c, ang] = i >= k ? at((j - i - 0.5) * SEG) : [{ x: F.x, y: F.y + (k - i) * SEG }, Math.PI / 2];
    p.body.setTranslation(c, false);
    p.body.setRotation(end ? ang : ang + Math.PI, false);
  });
  game.world.propagateModifiedBodyPositionsToColliders();
}
