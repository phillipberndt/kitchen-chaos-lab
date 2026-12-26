// Hand-drawn strokes: the player's ramps, shelves and furniture. A stroke is one body made of
// capsules. Its ends weld to strokes they touch, so tables drawn in several strokes hold together.
// Guidance: smoothing, straightening, angle snapping.
// A new stroke is fixed: a wooden board nailed to the wall at both ends, which stays where it is
// drawn. A long press (input.ts, nextLook) turns it into loose cardboard (e.state.loose), a real object that
// falls and tips (a stool with one leg falls over), the next one into a rope (objects/string.ts), the
// next one back into a board. Saves from before fixed strokes have
// no flag: their strokes are loose. Turned loose in a running world, it hangs still for a moment
// (holdStroke) so the player can tack it up; every tack restarts the wait, and grabbing it lets it
// go at once. Loose cardboard held by two tacks apart can't move anyway, so it becomes a fixed body
// (heavy things on it can't make it shake).
// A saw cuts a stroke in two, an eraser rubs a piece out of it (cutStroke). Soggy cardboard tears
// under a weight (tearSoggy).
import RAPIER from '@dimforge/rapier2d-deterministic-compat';
import { Container, Graphics } from 'pixi.js';
import { Entity, Game, OBJ_GROUPS, Part, STEP, Vec, pressOn, register, rot } from './game';
import { ignite, soggy } from './systems';
import { makeRope, ropeLines } from './objects/string';
import { dropDrawings } from './build';
import { sfx } from './sound';

export const RADIUS = 0.07;
const CARDBOARD = 0xc08457, WOOD = 0xf2c584, GRAIN = 0xd39a5c, NAIL = 0x868e96, INK = 0x2b2118;

/** Loose cardboard, or a fixed board (the default for new strokes; saves without the flag are loose). */
export const isLoose = (e: Entity) => e.state.loose !== false;

register({
  kind: 'stroke',
  gives: ['slope', 'support'],
  takes: ['fire', 'pin'],
  dispensable: false,
  material: { flammable: { ignite: 230, burnTime: 4 }, soaks: true, heatRate: 0.6 },

  create(game, e, x, y) {
    const pts: Vec[] = e.state.points.map(([px, py]: number[]) => ({ x: px, y: py }));
    const cols: RAPIER.ColliderDesc[] = [];
    for (let i = 1; i < pts.length; i++) {
      const a = pts[i - 1], b = pts[i];
      const len = Math.hypot(b.x - a.x, b.y - a.y);
      if (len < 1e-3) continue;
      cols.push(RAPIER.ColliderDesc.capsule(len / 2, RADIUS)
        .setTranslation((a.x + b.x) / 2, (a.y + b.y) / 2)
        .setRotation(Math.atan2(b.y - a.y, b.x - a.x) - Math.PI / 2)
        .setDensity(0.8).setFriction(0.9).setCollisionGroups(OBJ_GROUPS));
    }
    const view = new Container();
    view.addChild(new Graphics());
    const p = game.addPart(e, x, y, e.state.angle ?? 0, cols, view);
    e.state.welds ??= [];
    e.view.zIndex = 2;
    look(e);
    if (!isLoose(e)) p.body.setBodyType(RAPIER.RigidBodyType.Fixed, true);
  },

  restoreLinks(game, e) {
    for (const w of e.state.welds) weldJoint(game, e, w);
  },

  /** Not idle while it is held where it was drawn (holdStroke): it falls once that runs out. */
  idle: (game, e) => e.rt.holdUntil === undefined,

  update(game, e) {
    if (!isLoose(e)) return;
    if (e.rt.holdUntil !== undefined && game.time > e.rt.holdUntil) releaseStroke(e);
    const p = e.parts[0];
    if (e.rt.holdUntil !== undefined || p.removed) return;
    const fast = game.held !== p && tackedFast(game, p);
    if (fast !== !!e.rt.fast) p.body.setBodyType(fast ? RAPIER.RigidBodyType.Fixed : RAPIER.RigidBodyType.Dynamic, true);
    e.rt.fast = fast;
    if (soggy(p)) tearSoggy(game, e, p);
    else e.rt.sag = 0;
  },

  // A wobble when a long press turns it (input.ts sets rt.wobble to the time, in ms).
  render(game, e) {
    const at = e.rt.wobble as number | undefined, p = e.parts[0];
    if (at === undefined || p.removed) return;
    const k = (performance.now() - at) / WOBBLE_MS;
    if (k >= 1) { e.rt.wobble = undefined; return; }
    p.view.rotation += Math.sin(k * Math.PI * 4) * 0.04 * (1 - k);
    void game;
    return true;
  },
});

const HOLD = 3, WOBBLE_MS = 350;

/** Soggy cardboard carrying more than TEAR_W (mass units: a marble is 0.38) for TEAR_T s tears. */
const TEAR_W = 0.15, TEAR_T = 0.3;

/**
 * Soggy cardboard gives way under a weight: what presses down on it (contacts from above, as
 * pressOn in game.ts) for a moment tears it there, where the weight sits, and the soggy pieces
 * fold down: a soaked bridge drops its marble.
 */
function tearSoggy(game: Game, e: Entity, p: Part) {
  const { w, at } = pressOn(game, Array.from({ length: p.body.numColliders() }, (_, i) => p.body.collider(i)), { x: 0, y: -1 });
  e.rt.sag = w > TEAR_W ? (e.rt.sag ?? 0) + STEP : 0;
  if (e.rt.sag < TEAR_T || !at) return;
  sfx('rip', { ...at, strength: 0.5, pitch: 0.6 });
  for (const q of cutStroke(game, e, at)) q.parts[0].wet = p.wet;
}

/** Draws the stroke as cardboard (loose) or as a board with a nail at each end (fixed). */
function look(e: Entity) {
  const pts: Vec[] = e.state.points.map(([px, py]: number[]) => ({ x: px, y: py }));
  const g = e.parts[0].view.children[0] as Graphics, loose = isLoose(e);
  g.clear();
  const line = (w: number, color: number) => {
    g.moveTo(pts[0].x, pts[0].y);
    for (const p of pts.slice(1)) g.lineTo(p.x, p.y);
    g.stroke({ width: w, color, cap: 'round', join: 'round' });
  };
  line(RADIUS * 2 + 0.05, INK);
  line(RADIUS * 2 - 0.04, loose ? CARDBOARD : WOOD);
  if (loose) return;
  line(0.025, GRAIN);
  for (const p of [pts[0], pts[pts.length - 1]]) g.circle(p.x, p.y, 0.05).fill(NAIL).stroke({ width: 0.02, color: INK });
}

/** A drawing: a board, cardboard, or a rope drawn (nextLook). */
export function drawing(e: Entity) { return e.def.kind === 'stroke' || e.def.kind === 'rope'; }

/** Turns a stroke into loose cardboard or a fixed board. Turned loose in a running world, it hangs still a moment for a tack. */
export function setLoose(game: Game, e: Entity, loose: boolean) {
  const p = e.parts[0];
  if (e.removed || p.removed) return;
  e.state.loose = loose;
  e.rt.holdUntil = undefined;
  e.rt.fast = false;
  e.view.alpha = 1;
  look(e);
  p.body.setBodyType(loose ? RAPIER.RigidBodyType.Dynamic : RAPIER.RigidBodyType.Fixed, true);
  // Fixed, it holds no tacks.
  if (!loose) for (const pin of game.pins.filter((q) => q.part === p)) game.removePin(pin);
  if (loose && !game.building) holdStroke(game, e);
}

/**
 * A long press on drawing `e` (input.ts): a board turns into loose cardboard, cardboard into a rope
 * along it (its tacks stay, its ends tie on to what is within `reach`), and a rope into a board
 * where it lies (one per piece of a cut rope). Returns what is there now: `e`, the rope, or the
 * boards. What held on to a drawing that goes lets go of it, and building sits down (dropDrawings); undo takes the new one back with the
 * drawing it came from (state.cutOf).
 */
export function nextLook(game: Game, e: Entity, reach: number): Entity[] {
  if (e.def.kind === 'stroke' && !isLoose(e)) { setLoose(game, e, true); return [e]; }
  const cutOf = e.state.cutOf ?? e.id, p = e.parts[0];
  const rope = e.def.kind === 'stroke' && { pts: e.state.points.map(([x, y]: number[]) => game.localToWorld(p, { x, y })), pins: game.pins.filter((q) => q.part === p).map((q) => q.world) };
  const lines = rope ? [] : ropeLines(e);
  return dropDrawings(game, [e], () => {
    if (rope) return [makeRope(game, rope.pts, rope.pins, reach, { cutOf })];
    const boards = lines.map((l) => makeStroke(game, l)).filter((q) => q !== null);
    for (const q of boards) q.state.cutOf = cutOf;
    return boards;
  });
}

/** Two of its tacks at least FAST_GAP apart: it can't move. */
const FAST_GAP = 0.15;
export function tackedFast(game: Game, p: Part) {
  const pins = game.pins.filter((q) => q.part === p);
  return pins.some((a) => pins.some((b) => Math.hypot(a.world.x - b.world.x, a.world.y - b.world.y) >= FAST_GAP));
}

/** Keeps a stroke where it was drawn for HOLD more seconds. */
export function holdStroke(game: Game, e: Entity) {
  if (e.def.kind !== 'stroke' || e.removed || !isLoose(e)) return;
  e.rt.holdUntil = game.time + HOLD;
  e.rt.fast = false;
  e.parts[0].body.setBodyType(RAPIER.RigidBodyType.Fixed, true);
  e.view.alpha = 0.75;
}

export function releaseStroke(e: Entity) {
  if (e.rt.holdUntil === undefined || e.removed || !isLoose(e)) return;
  e.rt.holdUntil = undefined;
  e.rt.fast = false;
  e.parts[0].body.setBodyType(RAPIER.RigidBodyType.Dynamic, true);
  e.view.alpha = 1;
}

interface Weld { other: number; a: Vec; b: Vec; rel: number }

function weldJoint(game: Game, e: Entity, w: Weld) {
  const o = game.entities.get(w.other);
  if (!o || o.parts[0].removed) return;
  game.joint(RAPIER.JointData.fixed(w.a, 0, w.b, w.rel), e.parts[0].body, o.parts[0].body);
}

/** Half the gap a cut leaves (wider than a stroke, so the cut ends don't touch), and the shortest piece kept. */
const KERF = RADIUS * 1.2, MIN_PIECE = 0.12;

/**
 * Cuts stroke `e` in two where it passes closest to `at` (world), e.g. cutStroke(game, shelf,
 * { x: 0, y: -2 }) → [left piece, right piece]; a piece shorter than MIN_PIECE is gone. The pieces
 * are loose cardboard keeping the tacks and welds on their side and the stroke's motion; a fixed
 * board's piece hangs on a tack where its nail was (unless welded there), so its cut end falls.
 * Decals and what else holds on to the stroke move over to its piece (ObjectDef.strokeCut); on a piece too
 * short to keep, it lets go.
 */
export function cutStroke(game: Game, e: Entity, at: Vec): Entity[] {
  const p = e.parts[0], pts: Vec[] = e.state.points.map(([x, y]: number[]) => ({ x, y }));
  const lens = pts.slice(1).map((b, i) => Math.hypot(b.x - pts[i].x, b.y - pts[i].y));
  const total = lens.reduce((s, l) => s + l, 0);
  // Arc length of the point closest to `at`.
  const l = game.worldToLocal(p, at);
  let cut = 0, best = Infinity;
  for (let i = 0, s = 0; i < lens.length; s += lens[i++]) {
    const a = pts[i], b = pts[i + 1], len = lens[i] || 1e-9;
    const k = Math.max(0, Math.min(1, ((l.x - a.x) * (b.x - a.x) + (l.y - a.y) * (b.y - a.y)) / (len * len)));
    const d = Math.hypot(a.x + (b.x - a.x) * k - l.x, a.y + (b.y - a.y) * k - l.y);
    if (d < best) { best = d; cut = s + k * len; }
  }
  /** The polyline between arc lengths s0 and s1. */
  const slice = (s0: number, s1: number): Vec[] => {
    const out: Vec[] = [], pointAt = (s: number) => {
      let i = 0;
      while (i < lens.length - 1 && s > lens[i]) s -= lens[i++];
      const k = Math.min(1, s / (lens[i] || 1e-9));
      return { x: pts[i].x + (pts[i + 1].x - pts[i].x) * k, y: pts[i].y + (pts[i + 1].y - pts[i].y) * k };
    };
    out.push(pointAt(s0));
    for (let i = 1, s = lens[0]; i < pts.length - 1; s += lens[i++]) if (s > s0 && s < s1) out.push(pts[i]);
    out.push(pointAt(s1));
    return out;
  };
  const spans = [[0, cut - KERF], [cut + KERF, total]].filter(([a, b]) => b - a >= MIN_PIECE);
  const t = p.body.translation(), fixed = !isLoose(e);
  // Same origin and angle as the stroke: its points, weld anchors and tacks stay valid on the pieces.
  // (cutOf: the drawing they came from, which undo takes back.)
  const pieces = spans.map(([a, b]) => game.add('stroke', t.x, t.y, { points: slice(a, b).map((q) => [q.x, q.y]), angle: p.body.rotation(), loose: true, welds: [], cutOf: e.state.cutOf ?? e.id }));
  for (const q of pieces) {
    const b = q.parts[0].body;
    if (e.state.scorch) q.state.scorch = e.state.scorch;
    if (e.state.painted) q.state.painted = e.state.painted;
    // A burning board burns on in pieces.
    q.parts[0].T = p.T;
    if (p.burn > 0) ignite(q.parts[0], p.burn);
    b.setLinvel(p.body.velocityAtPoint(b.worldCom()), true);
    b.setAngvel(p.body.angvel(), true);
  }
  const onStroke = (v: Vec): Vec => {
    let best = pts[0], d = Infinity;
    for (let i = 1; i < pts.length; i++) {
      const q = closestOnSegment(v, pts[i - 1], pts[i]), dq = Math.hypot(q.x - v.x, q.y - v.y);
      if (dq < d) { d = dq; best = q; }
    }
    return best;
  };
  /** The piece at local point v of the stroke (where it is on the stroke, then the piece there), null on a piece too short to keep. */
  const pieceOf = (v: Vec): Entity | null => {
    const at = onStroke(v);
    const d = (q: Entity) => { const s: number[][] = q.state.points; return Math.min(...s.slice(1).map((b, i) => distToSegment(at, { x: s[i][0], y: s[i][1] }, { x: b[0], y: b[1] }))); };
    const q = pieces.length ? pieces.reduce((a, b) => (d(b) < d(a) ? b : a)) : null;
    return q && d(q) <= KERF + 1e-6 ? q : null;
  };
  for (const w of e.state.welds as Weld[]) { const q = pieceOf(w.a); if (q) { q.state.welds.push(w); weldJoint(game, q, w); } }
  for (const o of game.entities.values()) {
    if (o.def.kind !== 'stroke' || o === e || pieces.includes(o)) continue;
    o.state.welds = (o.state.welds as Weld[]).filter((w) => {
      if (w.other !== e.id) return true;
      const q = pieceOf(w.b);
      if (q) { w.other = q.id; weldJoint(game, o, w); }
      return !!q;
    });
  }
  // Tacks and staples stay where they are, on their piece.
  for (const pin of game.pins.filter((q) => q.part === p)) {
    const q = pieceOf(pin.local);
    if (!q) continue;
    const v = game.pinAt(q, q.parts[0], pin.local, pin.world).view;
    v.texture = pin.view.texture;
    v.anchor.copyFrom(pin.view.anchor);
    v.scale.copyFrom(pin.view.scale);
    v.rotation = pin.view.rotation;
  }
  // Decals (ink marks) too.
  for (const d of [...p.view.children]) { const q = (d as any).decal ? pieceOf(d.position) : null; if (q) q.parts[0].view.addChild(d); }
  if (fixed) for (const end of [pts[0], pts[pts.length - 1]]) {
    const q = pieceOf(end);
    if (!q || q.state.welds.some((w: Weld) => Math.hypot(w.a.x - end.x, w.a.y - end.y) < RADIUS * 3)) continue;
    game.pinAt(q, q.parts[0], end, game.localToWorld(p, end));
  }
  // What else holds on to it goes over to its piece.
  for (const o of [...game.entities.values()]) if (o !== e && !o.removed && !pieces.includes(o)) o.def.strokeCut?.(game, o, e, pieceOf);
  game.remove(e);
  return pieces;
}

/** Turns a raw finger path (world coordinates) into a stroke entity (fixed unless `loose`), or null if too short. */
export function makeStroke(game: Game, raw: Vec[], loose = false): Entity | null {
  let pts = simplify(smooth(raw), 0.04);
  const len = pts.reduce((s, p, i) => (i ? s + Math.hypot(p.x - pts[i - 1].x, p.y - pts[i - 1].y) : 0), 0);
  if (len < 0.25) return null;
  pts = straighten(trimHooks(pts));
  pts = pts.map((p, i) => (i === 0 || i === pts.length - 1 ? snapToStroke(game, p) : p));

  const cx = pts.reduce((s, p) => s + p.x, 0) / pts.length, cy = pts.reduce((s, p) => s + p.y, 0) / pts.length;
  const e = game.add('stroke', cx, cy, { points: pts.map((p) => [p.x - cx, p.y - cy]), angle: 0, loose });

  // Weld each end to another stroke it touches.
  for (const end of [pts[0], pts[pts.length - 1]]) {
    const other = game.nearest(end, (o) => o !== e && o.def.kind === 'stroke');
    if (!other || other.dist > RADIUS * 2.5) continue;
    if (e.state.welds.some((w: Weld) => w.other === other.entity.id)) continue;
    const w: Weld = {
      other: other.entity.id,
      a: game.worldToLocal(e.parts[0], end),
      b: game.worldToLocal(other.part, end),
      rel: e.parts[0].body.rotation() - other.part.body.rotation(),
    };
    e.state.welds.push(w);
    weldJoint(game, e, w);
  }
  return e;
}

function smooth(pts: Vec[]): Vec[] {
  if (pts.length < 3) return pts;
  return pts.map((p, i) => {
    if (i === 0 || i === pts.length - 1) return p;
    const a = pts[i - 1], b = pts[i + 1];
    return { x: (a.x + 2 * p.x + b.x) / 4, y: (a.y + 2 * p.y + b.y) / 4 };
  });
}

/** Ramer-Douglas-Peucker. */
function simplify(pts: Vec[], eps: number): Vec[] {
  if (pts.length < 3) return pts;
  const a = pts[0], b = pts[pts.length - 1];
  let maxD = 0, idx = 0;
  for (let i = 1; i < pts.length - 1; i++) {
    const d = distToSegment(pts[i], a, b);
    if (d > maxD) { maxD = d; idx = i; }
  }
  if (maxD < eps) return [a, b];
  return [...simplify(pts.slice(0, idx + 1), eps).slice(0, -1), ...simplify(pts.slice(idx), eps)];
}

function closestOnSegment(p: Vec, a: Vec, b: Vec): Vec {
  const dx = b.x - a.x, dy = b.y - a.y, l2 = dx * dx + dy * dy;
  const t = l2 ? Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / l2)) : 0;
  return { x: a.x + t * dx, y: a.y + t * dy };
}

function distToSegment(p: Vec, a: Vec, b: Vec) {
  const q = closestOnSegment(p, a, b);
  return Math.hypot(p.x - q.x, p.y - q.y);
}

/** Drops a short flick at either end (a finger landing or lifting off sideways). */
function trimHooks(pts: Vec[]): Vec[] {
  const hook = (a: Vec, b: Vec, c: Vec) => {
    const l1 = Math.hypot(b.x - a.x, b.y - a.y), l2 = Math.hypot(c.x - b.x, c.y - b.y);
    const turn = Math.abs(Math.atan2((b.x - a.x) * (c.y - b.y) - (b.y - a.y) * (c.x - b.x), (b.x - a.x) * (c.x - b.x) + (b.y - a.y) * (c.y - b.y)));
    return l2 < 0.25 && l2 < l1 * 0.3 && turn > Math.PI / 4;
  };
  let out = pts;
  if (out.length >= 3 && hook(out[out.length - 3], out[out.length - 2], out[out.length - 1])) out = out.slice(0, -1);
  if (out.length >= 3 && hook(out[2], out[1], out[0])) out = out.slice(1);
  return out;
}

/** Nearly straight strokes become straight; straight ones snap to 15° steps when within 4°. */
function straighten(pts: Vec[]): Vec[] {
  const a = pts[0], b = pts[pts.length - 1];
  const len = Math.hypot(b.x - a.x, b.y - a.y);
  const dev = Math.max(...pts.map((p) => distToSegment(p, a, b)));
  if (dev > Math.max(0.06, len * 0.1)) return pts;
  const ang = Math.atan2(b.y - a.y, b.x - a.x);
  const step = Math.PI / 12, snapped = Math.round(ang / step) * step;
  if (Math.abs(snapped - ang) > (4 * Math.PI) / 180) return [a, b];
  const d = rot(snapped, { x: len, y: 0 });
  return [a, { x: a.x + d.x, y: a.y + d.y }];
}

/** Pull an end point onto a nearby stroke's surface so it welds. */
function snapToStroke(game: Game, p: Vec): Vec {
  const hit = game.nearest(p, (o) => o.def.kind === 'stroke');
  if (!hit || hit.inside || hit.dist > 0.3) return p;
  return hit.point;
}
