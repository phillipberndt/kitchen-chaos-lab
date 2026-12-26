// Fishing rod: a long springy rod with a cork grip and a reel, its line ending in a steel hook.
// Let go with its butt on something (laid over a shelf's edge, stood upright on the floor or in a
// bucket) it stays planted at the angle it was let go, as in a rod holder, and its line hangs from
// the tip. The hook catches what it touches that has something to hang by (a bucket's bail, a
// teacup's handle, a rubber duck or a teddy bear by the top of its head, a coat hanger, keys, a
// paper clip, a string, a yo-yo's loop, a popper's ring)
// and holds it; something like that let go at the hook hangs on it, and the hook let go at one
// catches it. Grabbing what hangs on it takes it off. A tap reels the line in, lifting what is
// hooked (a tap while building makes it reel in when the machine starts); another tap lets it
// out. The tip bends under the weight and bobs with it, and flicks back when it is freed; bent
// right down (a sandbag), the reel can't win. Dragging the hook pulls line off the reel. A flame
// under the line melts it through and the hook drops with what it holds. Steel hook and reel:
// the magnet pulls them.
//
// The tip is its own part on a sprung hinge; the line is a rope joint from the tip's end to the
// hook as long as the line paid out (state.len), as the yo-yo's string.
import RAPIER from '@dimforge/rapier2d-deterministic-compat';
import { Container, Graphics, Sprite } from 'pixi.js';
import { turnEntity } from '../assists';
import { rigidGroup, settle } from '../build';
import { Entity, G_OBJ, Game, OBJ_GROUPS, Part, Vec, groups, motorPosition, register, rot } from '../game';
import { heatAt } from '../systems';
import { sfx } from '../sound';
import { partView, sprite, WORLD } from '../view';

/** Rod-local (the grip's middle at the origin, the tip along +x): the butt's end, where the grip ends, the tip's hinge, the reel's axle. */
const BUTT: Vec = { x: -0.32, y: 0 }, GRIP_END = 0.16, HINGE: Vec = { x: 0.55, y: 0 }, REEL: Vec = { x: 0.24, y: 0.15 };
/** The tip, from its hinge (its origin) to its end, where the line comes off. */
const TIP = 1.2;
/** Hook-local: the eye the line is tied to, the bend things hang in. */
const EYE: Vec = { x: 0, y: -0.12 }, BEND: Vec = { x: 0, y: 0.08 };
/** Line paid out, tip to eye: wound in, at the start, all of it; reeling speed (units/s). */
const MIN = 0.25, START = 1, MAX = 4.5, REEL_V = 1.4;
/** Reeling in, the line is wound in at most this much shorter than it stretches to. */
const STRETCH = 0.4;
/** The tip's spring (force per rad), its damping, how far it bends. */
const STIFF = 55, DAMP = 0.4, BEND_MAX = 1.1;
/** The hook catches what has a hang point this close; let go this close to the hook (or the hook this close to it), it hangs on. */
const CATCH_R = 0.2, LET_GO_R = 0.4;
/** Taken off the hook, a thing isn't caught again for this long (s). */
const COOL = 0.8;
/** Let go with its butt this close above something, it stays planted. */
const PLANT_R = 0.3;
/** Heat (°C above ambient) at the line that melts it through. */
const MELT = 150;
/** Things it catches anywhere on them (wire, rings, keys), by their rings only (tag 'lever'), and by a handle (part-local). */
const WIRE = new Set(['keys', 'paperclip', 'coathanger', 'scissors']), RINGS = new Set(['yoyo', 'popper']);
/** (`tag`: on that part, not the main one.) */
const HANDLES: Record<string, Vec & { tag?: string }> = { teacup: { x: 0.3, y: -0.05 }, duck: { x: 0.08, y: -0.26 }, teddy: { tag: 'head', x: -0.01, y: -0.15 } };

/** Hung on the hook: part `part` of entity `e`, by (lx, ly) on it. */
interface Hooked { e: number; part: number; lx: number; ly: number }
/** Planted: its butt held on part `part` of entity `e` at (lx, ly) on it (e 0: the wall, (lx, ly) in the world), turned `rel` from it. */
interface Plant { e: number; part: number; lx: number; ly: number; rel: number }

register({
  kind: 'fishingrod',
  gives: ['lift', 'pull', 'carry', 'swing'],
  takes: ['string', 'metal', 'fire'],
  material: { metal: true, heatRate: 0.5 },

  create(game, e, x, y) {
    const s = e.state;
    s.len ??= START;
    s.reel ??= 0; // -1 reeling in, 1 letting out
    s.cut ??= false;
    s.hooked ??= [];
    s.plant ??= null;
    const c = (d: RAPIER.ColliderDesc, density: number) => d.setDensity(density).setFriction(0.8).setRestitution(0.2).setCollisionGroups(OBJ_GROUPS);
    const view = new Container(), crank = sprite('fishingrod_crank', 0.1, 0.24);
    crank.anchor.set(0.5, 0.15);
    crank.position.set(REEL.x, REEL.y);
    view.addChild(sprite('fishingrod', 0.72, 0.4, 0.04, 0.1), crank);
    e.rt.crank = crank;
    const rod = game.addPart(e, x, y, 0, [
      c(RAPIER.ColliderDesc.roundCuboid((GRIP_END - BUTT.x) / 2 - 0.03, 0.04, 0.03).setTranslation((GRIP_END + BUTT.x) / 2, 0), 2),
      // The reel: its weight, and for a finger; it meets nothing, so the rod lies flat on its grip.
      RAPIER.ColliderDesc.ball(0.11).setTranslation(REEL.x, REEL.y).setDensity(3).setCollisionGroups(groups(G_OBJ, 0)),
      // Around the grip, for a finger (a thin grip lying on a shelf is hard to hit).
      RAPIER.ColliderDesc.cuboid(0.36, 0.14).setTranslation(0.02, 0.04).setDensity(0).setCollisionGroups(groups(G_OBJ, 0)),
      c(RAPIER.ColliderDesc.capsule((HINGE.x - GRIP_END) / 2, 0.035).setRotation(Math.PI / 2).setTranslation((HINGE.x + GRIP_END) / 2, 0), 1),
    ], view);
    // The tip meets nothing (for a finger only), so it bends freely over a shelf's edge it lies across.
    const tip = game.addPart(e, x + HINGE.x, y, 0, [RAPIER.ColliderDesc.capsule(TIP / 2, 0.06).setRotation(Math.PI / 2).setTranslation(TIP / 2, 0).setDensity(0.5).setCollisionGroups(groups(G_OBJ, 0))], new Container(), 'tip');
    tip.body.setAdditionalMass(0.12, true);
    const hook = game.addPart(e, x + HINGE.x + TIP, y + s.len - EYE.y, 0, [
      c(RAPIER.ColliderDesc.ball(0.07), 4),
      // For a finger: it meets nothing.
      RAPIER.ColliderDesc.ball(0.17).setDensity(0).setCollisionGroups(groups(G_OBJ, 0)),
    ], partView('fishingrod_hook', 0.2, 0.32, 0, 0.01), 'hook');
    hook.body.setAdditionalMass(0.1, true);
    hook.body.setAngularDamping(1);
    // The tip on a sprung hinge: it bends under a load and springs back.
    const j = game.joint(RAPIER.JointData.revolute(HINGE, { x: 0, y: 0 }), rod.body, tip.body) as RAPIER.RevoluteImpulseJoint;
    j.setLimits(-BEND_MAX, BEND_MAX);
    j.configureMotorModel(RAPIER.MotorModel.ForceBased);
    motorPosition(j, 0, STIFF, DAMP);
    if (!s.cut) e.rt.line = game.joint(RAPIER.JointData.rope(s.len, { x: TIP, y: 0 }, EYE), tip.body, hook.body);
    // The rod's curve and the line, drawn in the rod's frame behind its grip (so a wiggle and a tint reach them as part views).
    const g = new Graphics();
    view.addChildAt(g, 0);
    e.view.sortableChildren = true;
    // In front of the shelf it lies on (its reel hangs over it).
    e.view.zIndex = 5;
    rod.view.zIndex = 2;
    hook.view.zIndex = 3;
    e.rt.g = g;
    e.rt.hookJoints = new Map<number, RAPIER.ImpulseJoint>();
    e.rt.cool = new Map<number, number>();
  },

  restoreLinks(game, e) {
    const list = e.state.hooked as Hooked[];
    e.state.hooked = [];
    for (const h of list) hookOn(game, e, h);
    if (e.state.plant && !plantJoint(game, e, e.state.plant)) e.state.plant = null;
  },

  update(game, e, dt) {
    const s = e.state, [rod, tip, hook] = e.parts;
    // Its hook pulled out on its own while paused: what hung on it stays where it was and falls,
    // the line pays out to where it was let go.
    if (e.rt.pulled && game.held !== hook) {
      e.rt.pulled = false;
      for (const h of [...s.hooked as Hooked[]]) unhook(game, e, h.e);
      payOut(game, e);
    }
    // Let go: planted where its butt rests.
    const held = game.held === rod || game.held === tip;
    if (e.rt.wasHeld && !held) plantNear(game, e);
    e.rt.wasHeld = held;
    if (s.plant && !plantTarget(game, s.plant)) unplant(game, e);
    // What hangs on it: gone, or taken off by a finger.
    for (const h of [...s.hooked as Hooked[]]) {
      const o = game.entities.get(h.e), q = o?.parts[h.part];
      if (!o || !q || q.removed) unhook(game, e, h.e);
      else if (game.held && o.parts.includes(game.held)) { unhook(game, e, h.e); e.rt.cool.set(h.e, game.time + COOL); }
    }
    flick(game, e);
    if (s.cut) return;
    const a = game.localToWorld(tip, { x: TIP, y: 0 }), b = game.localToWorld(hook, EYE), d = Math.hypot(b.x - a.x, b.y - a.y);
    for (const k of [0.3, 0.6, 0.9]) if (heatAt(game, a.x + (b.x - a.x) * k, a.y + (b.y - a.y) * k) > MELT) { melt(game, e, a); return; }
    if (game.held === hook) setLen(game, e, Math.max(MIN, Math.min(MAX, d)));
    else if (s.reel < 0) {
      // Winding in, never far shorter than the line stretches to: something it can't lift (tacked down) stays put.
      setLen(game, e, Math.max(MIN, s.len - REEL_V * dt, d - STRETCH));
      if (s.len <= MIN) { s.reel = 0; sfx('clack', { ...a, strength: 0.4, pitch: 1.6 }); }
    } else if (s.reel > 0) {
      setLen(game, e, Math.min(MAX, s.len + REEL_V * dt));
      if (s.len >= MAX) s.reel = 0;
    }
    catchNear(game, e, CATCH_R);
  },

  // Let go while building: the hook pulled out on its own catches what it is at (or hangs);
  // the rod settles and is planted where its butt rests, its line hanging from the tip.
  released(game, e) {
    const s = e.state, [rod, tip, hook] = e.parts;
    if (e.rt.pulled) {
      e.rt.pulled = false;
      // What hung on it stays where it was, so it comes down onto what is under it.
      for (const h of [...s.hooked as Hooked[]]) {
        unhook(game, e, h.e);
        const o = game.entities.get(h.e);
        if (o) settle(game, rigidGroup(game, o));
      }
      payOut(game, e);
      if (!catchNear(game, e, LET_GO_R)) hang(game, e);
      return true;
    }
    // The tip straight again.
    tip.body.setTranslation(game.localToWorld(rod, HINGE), true);
    tip.body.setRotation(rod.body.rotation(), true);
    if (!s.hooked.length) {
      // (The hook up at the tip, so it doesn't hold the rod up off what it comes down on.)
      hook.body.setTranslation(game.localToWorld(tip, { x: TIP, y: 0.12 }), true);
      settle(game, rigidGroup(game, e));
    }
    game.world.propagateModifiedBodyPositionsToColliders();
    const planted = plantNear(game, e);
    hang(game, e);
    if (!s.hooked.length) catchNear(game, e, CATCH_R);
    return planted || !s.hooked.length;
  },

  // Planted on a drawing that is cut (saw, eraser): planted on the piece under its butt.
  strokeCut(game, e, old, pieceOf) {
    const p = e.state.plant as Plant | null;
    if (!p || p.e !== old.id) return;
    unplant(game, e);
    const q = pieceOf({ x: p.lx, y: p.ly }), n = q && { ...p, e: q.id, part: 0 };
    if (n && plantJoint(game, e, n)) e.state.plant = n;
  },

  grabbed(game, e, part) {
    e.rt.pulled = (game.building || game.paused) && part === e.parts[2];
    if (part === e.parts[2]) return;
    e.rt.unplanted = e.state.plant;
    unplant(game, e);
  },

  // While building or paused, the hook taken by a finger comes out on its own, paying out line.
  dragsAlone(game, e, part) { return part === e.parts[2]; },

  // Something with a hang point let go at the hook hangs on it; what hangs on it, carried along
  // with the rod while building, plants the rod again where it was let go.
  catchRelease(game, e, other) {
    const s = e.state, hook = e.parts[2];
    if ((s.hooked as Hooked[]).some((h) => h.e === other.id)) {
      // Carried off while building, it took the rod along: the rod goes back where it was planted
      // and the line pays out to the hook (too far: it comes off the hook).
      const p = s.plant as Plant | null;
      if (!game.building || !p) return false;
      unplant(game, e);
      putBack(game, e, p, [e.parts[0], e.parts[1]]);
      const d = dist(game.localToWorld(e.parts[1], { x: TIP, y: 0 }), game.localToWorld(hook, EYE));
      if (d > MAX) { unhook(game, e, other.id); hang(game, e); } else setLen(game, e, Math.max(MIN, d));
      return false;
    }
    if (s.cut || other.def.appliance || other.parts.includes(game.held!)) return false;
    const at = game.localToWorld(hook, BEND);
    for (const q of other.parts) {
      const w = q.removed ? null : catchPoint(game, other, q, at, LET_GO_R);
      if (!w) continue;
      moveParts(game, other.parts, { x: at.x - w.x, y: at.y - w.y });
      for (const r of other.parts) if (!r.removed) { r.body.setLinvel(hook.body.linvel(), true); r.body.setAngvel(0, true); }
      hookOn(game, e, hooked(game, other, q, at));
      return true;
    }
    return false;
  },

  // A tap reels in, the next lets out (taking hold of it for the tap unplanted it: planted again as it was).
  poke(game, e) {
    const s = e.state;
    replant(game, e);
    s.reel = s.reel < 0 ? 1 : s.reel > 0 ? -1 : s.len <= MIN + 0.05 ? 1 : -1;
    sfx('click', { ...game.localToWorld(e.parts[0], REEL), strength: 0.5, pitch: s.reel < 0 ? 1.4 : 1 });
    return true;
  },

  // While building, a tap sets it to reel in when the machine starts, or not.
  buildPoke(game, e, part) {
    e.rt.pulled = false;
    if (part !== e.parts[2]) replant(game, e);
    e.state.reel = e.state.reel < 0 ? 0 : -1;
    sfx('click', { ...game.localToWorld(e.parts[0], REEL), strength: 0.5, pitch: e.state.reel < 0 ? 1.4 : 1 });
  },

  render(game, e) {
    const s = e.state, [rod, tip, hook] = e.parts, g = e.rt.g as Graphics;
    g.clear();
    const a = { x: GRIP_END - 0.05, y: 0 }, j = HINGE, t = game.worldToLocal(rod, game.localToWorld(tip, { x: TIP, y: 0 }));
    // The rod: one curve from the grip to the tip's end, through the bend, tapering.
    const pts: Vec[] = [];
    for (let i = 0; i <= 12; i++) {
      const k = i / 12, u = 1 - k;
      pts.push({ x: u * u * a.x + 2 * u * k * j.x + k * k * t.x, y: u * u * a.y + 2 * u * k * j.y + k * k * t.y });
    }
    for (const [extra, color] of [[0.07, 0x2b2118], [0, 0xff6b6b]] as const) {
      for (let i = 1; i < pts.length; i++) {
        g.moveTo(pts[i - 1].x, pts[i - 1].y).lineTo(pts[i].x, pts[i].y);
        g.stroke({ width: 0.05 - 0.035 * (i / pts.length) + extra, color, cap: 'round' });
      }
    }
    // The line, sagging when slack; melted through, two short ends.
    // (Down and right in the world, in the rod's frame.)
    const b = game.worldToLocal(rod, game.localToWorld(hook, EYE)), lines: Vec[][] = [], dn = rot(-rod.body.rotation(), { x: 0, y: 1 }), rt = { x: dn.y, y: -dn.x };
    const off = (p: Vec, x: number, y: number) => ({ x: p.x + rt.x * x + dn.x * y, y: p.y + rt.y * x + dn.y * y });
    if (s.cut) lines.push([t, off(t, 0.03, 0.3)], [b, off(b, -0.03, -0.25)]);
    else {
      const d = Math.hypot(b.x - t.x, b.y - t.y), slack = Math.max(0, s.len - d), sag = Math.min(1, Math.sqrt(slack * s.len) * 0.5);
      const m = off({ x: (t.x + b.x) / 2, y: (t.y + b.y) / 2 }, 0, sag * 2), l: Vec[] = [];
      for (let i = 0; i <= 10; i++) { const k = i / 10, u = 1 - k; l.push({ x: u * u * t.x + 2 * u * k * m.x + k * k * b.x, y: u * u * t.y + 2 * u * k * m.y + k * k * b.y }); }
      lines.push(l);
    }
    for (const [w, color] of [[0.045, 0x2b2118], [0.018, 0xe9ecef]] as const) {
      for (const l of lines) { g.moveTo(l[0].x, l[0].y); for (const p of l.slice(1)) g.lineTo(p.x, p.y); }
      g.stroke({ width: w, color, cap: 'round', join: 'round' });
    }
    // The crank turns with the line; set to reel in while building, it stands up.
    const cr = e.rt.crank as Sprite;
    cr.rotation = game.building ? (s.reel < 0 ? Math.PI : 0) : (s.len - START) * 6;
  },
});

/** The tip springing back fast (freed of its load, or plucked) swishes. */
function flick(game: Game, e: Entity) {
  const w = Math.abs(e.parts[1].body.angvel() - e.parts[0].body.angvel());
  if (w > 8 && game.time - (e.rt.flickT ?? -1) > 0.5) {
    e.rt.flickT = game.time;
    sfx('swish', { ...game.localToWorld(e.parts[1], { x: TIP, y: 0 }), strength: Math.min(0.8, w / 25), pitch: 1.3 });
  }
}

/** Pays the line out (or winds it in) to `len`: the rope joint's length. Ratchet clicks as it goes. */
function setLen(game: Game, e: Entity, len: number) {
  const s = e.state;
  if (len === s.len) return;
  e.rt.ticks = (e.rt.ticks ?? 0) + Math.abs(len - s.len);
  if (e.rt.ticks > 0.1 && !game.building) { e.rt.ticks = 0; sfx('tick', { ...game.localToWorld(e.parts[0], REEL), strength: 0.3, pitch: 1.8 }); }
  s.len = len;
  const j = e.rt.line as RAPIER.ImpulseJoint | undefined;
  if (!j || !game.world.getImpulseJoint(j.handle)) return;
  // Rapier's JS RopeImpulseJoint has no setLimits(); a rope's length is its LinX limit (as yoyo.ts).
  (game.world.impulseJoints as any).raw.jointSetLimits(j.handle, RAPIER.JointAxis.LinX, 0, len);
  j.body1().wakeUp();
  j.body2().wakeUp();
}

function melt(game: Game, e: Entity, at: Vec) {
  const j = e.rt.line as RAPIER.ImpulseJoint | undefined;
  if (j && game.world.getImpulseJoint(j.handle)) game.world.removeImpulseJoint(j, true);
  e.rt.line = undefined;
  e.state.cut = true;
  e.state.reel = 0;
  sfx('snap', { ...at, strength: 0.3, pitch: 1.8 });
  game.fx('smoke', at.x, at.y);
}

/**
 * Where the hook at `at` takes part `q` of `o`, within `r`: wire, rings and string where it is
 * nearest; something with a bail or handle by that; or null.
 */
function catchPoint(game: Game, o: Entity, q: Part, at: Vec, r: number): Vec | null {
  if (o.def.kind === 'stroke' || o.def.kind === 'fishingrod') return null;
  if (q.tag === 'rope' || WIRE.has(o.def.kind) || (RINGS.has(o.def.kind) && q.tag === 'lever')) {
    const n = game.nearest(at, (_, p) => p === q);
    return n && n.dist <= r ? (n.inside ? at : n.point) : null;
  }
  const h: (Vec & { tag?: string }) | undefined = o.def.hangAt ?? HANDLES[o.def.kind];
  if (!h || q !== (h.tag ? o.parts.find((p) => p.tag === h.tag) : o.parts[0])) return null;
  const w = game.localToWorld(q, h);
  return Math.hypot(w.x - at.x, w.y - at.y) <= r ? w : null;
}

/**
 * The hook catches the first thing within `r` of its bend that it can take; while building the
 * hook moves onto it (the thing stays). Returns whether it caught something.
 */
function catchNear(game: Game, e: Entity, r: number): boolean {
  const s = e.state, hook = e.parts[2], at = game.localToWorld(hook, BEND), cool = e.rt.cool as Map<number, number>;
  for (const { entity: o, part: q } of game.inBox(at, { x: r + 0.6, y: r + 0.6 })) {
    if (o === e || o.id === s.plant?.e || (s.hooked as Hooked[]).some((h) => h.e === o.id) || (cool.get(o.id) ?? -1) > game.time || o.parts.includes(game.held!)) continue;
    const w = catchPoint(game, o, q, at, r);
    if (!w) continue;
    if (game.building) moveParts(game, [hook], { x: w.x - at.x, y: w.y - at.y });
    hookOn(game, e, hooked(game, o, q, w));
    if (game.building) setLen(game, e, Math.max(MIN, Math.min(MAX, dist(game.localToWorld(e.parts[1], { x: TIP, y: 0 }), game.localToWorld(hook, EYE)))));
    sfx('metal', { ...w, strength: 0.3, pitch: 2 });
    return true;
  }
  return false;
}

/** Part `q` of `o` hung on the hook by world point `w`. */
function hooked(game: Game, o: Entity, q: Part, w: Vec): Hooked {
  const l = game.worldToLocal(q, w);
  return { e: o.id, part: o.parts.indexOf(q), lx: l.x, ly: l.y };
}

function hookOn(game: Game, e: Entity, h: Hooked) {
  const q = game.entities.get(h.e)?.parts[h.part], hook = e.parts[2];
  if (!q || q.removed) return;
  (e.rt.hookJoints as Map<number, RAPIER.ImpulseJoint>).set(h.e, game.joint(RAPIER.JointData.revolute(BEND, { x: h.lx, y: h.ly }), hook.body, q.body));
  e.state.hooked.push(h);
}

function unhook(game: Game, e: Entity, id: number) {
  const joints = e.rt.hookJoints as Map<number, RAPIER.ImpulseJoint>, j = joints.get(id);
  if (j && game.world.getImpulseJoint(j.handle)) game.world.removeImpulseJoint(j, true);
  joints.delete(id);
  e.state.hooked = (e.state.hooked as Hooked[]).filter((h) => h.e !== id);
}

/**
 * While building: the hook hangs straight down from the tip on its line, or rests on what is
 * under it, and what hangs on it comes along, hanging straight down from it too.
 */
/** The line as long as from the tip to where the hook is (at most MAX: the hook comes back to that). */
function payOut(game: Game, e: Entity) {
  const [, tip, hook] = e.parts, a = game.localToWorld(tip, { x: TIP, y: 0 }), b = game.localToWorld(hook, EYE), d = Math.hypot(b.x - a.x, b.y - a.y);
  if (d > MAX) moveParts(game, [hook], { x: (a.x - b.x) * (1 - MAX / d), y: (a.y - b.y) * (1 - MAX / d) });
  setLen(game, e, Math.max(MIN, Math.min(MAX, d)));
}

function hang(game: Game, e: Entity) {
  const s = e.state, [, tip, hook] = e.parts, t = game.localToWorld(tip, { x: TIP, y: 0 });
  if (s.cut) return;
  const own = new Set<number>([e.id, ...(s.hooked as Hooked[]).map((h) => h.e)]);
  const hit = game.world.castRay(new RAPIER.Ray(t, { x: 0, y: 1 }), s.len + 0.25, true, RAPIER.QueryFilterFlags.EXCLUDE_SENSORS, undefined, undefined, undefined,
    (c) => { const i = game.info(c); return !i || (!own.has(i.entity.id) && i.part.tag !== 'rope' && ((c.collisionGroups() & G_OBJ) !== 0)); });
  const drop = Math.min(s.len, hit ? hit.timeOfImpact - 0.2 : Infinity);
  hook.body.setRotation(0, true);
  hook.body.setAngvel(0, true);
  const b = game.localToWorld(hook, EYE), d = { x: t.x - b.x, y: t.y + Math.max(0, drop) - b.y };
  moveParts(game, [hook], d);
  for (const h of s.hooked as Hooked[]) {
    const o = game.entities.get(h.e), q = o?.parts[h.part];
    if (!o || !q || q.removed) continue;
    const main = o.parts.find((p) => !p.removed)!, w = game.localToWorld(q, { x: h.lx, y: h.ly }), c = main.body.translation();
    if (q.tag !== 'rope' && Math.hypot(c.x - w.x, c.y - w.y) > 0.05) turnEntity(game, o, main, Math.PI / 2 - Math.atan2(c.y - w.y, c.x - w.x));
    const w2 = game.localToWorld(q, { x: h.lx, y: h.ly }), at = game.localToWorld(hook, BEND);
    moveParts(game, o.parts, { x: at.x - w2.x, y: at.y - w2.y });
  }
}

/**
 * Let go with its butt on something (just above it, or in it): planted there at the angle it was
 * let go. On the floor or anything fixed it holds on the wall; on a drawing or a loose thing (a
 * bucket it stands in) it holds on that.
 */
function plantNear(game: Game, e: Entity): boolean {
  const rod = e.parts[0], b = game.localToWorld(rod, BUTT), own = new Set<number>([e.id, ...(e.state.hooked as Hooked[]).map((h) => h.e)]);
  if (e.state.plant) return true;
  let p: Plant | null = null;
  if (b.y > WORLD.floor - PLANT_R) p = { e: 0, part: 0, lx: b.x, ly: b.y, rel: rod.body.rotation() };
  else {
    const hit = game.world.castRay(new RAPIER.Ray(b, { x: 0, y: 1 }), PLANT_R, true, RAPIER.QueryFilterFlags.EXCLUDE_SENSORS, undefined, undefined, undefined,
      (c) => { const i = game.info(c); return !i || (!own.has(i.entity.id) && i.part.tag !== 'rope' && game.held !== i.part); });
    const i = hit && game.info(hit.collider);
    // (A drawing holds it itself: sawn or turned loose, it takes the rod along.)
    if (hit && (!i || (!i.part.body.isDynamic() && i.entity.def.kind !== 'stroke'))) p = { e: 0, part: 0, lx: b.x, ly: b.y, rel: rod.body.rotation() };
    else if (i) {
      const l = game.worldToLocal(i.part, b);
      p = { e: i.entity.id, part: i.entity.parts.indexOf(i.part), lx: l.x, ly: l.y, rel: rod.body.rotation() - i.part.body.rotation() };
    }
  }
  if (!p || !plantJoint(game, e, p)) return false;
  e.state.plant = p;
  return true;
}

/** What the plant holds on: the wall (game.ground), or a part of something. */
function plantTarget(game: Game, p: Plant): RAPIER.RigidBody | null {
  if (!p.e) return game.ground;
  const q = game.entities.get(p.e)?.parts[p.part];
  return q && !q.removed ? q.body : null;
}

function plantJoint(game: Game, e: Entity, p: Plant): boolean {
  const on = plantTarget(game, p);
  if (!on) return false;
  e.rt.plantJoint = game.joint(RAPIER.JointData.fixed({ x: p.lx, y: p.ly }, p.rel, BUTT, 0), on, e.parts[0].body);
  return true;
}

function unplant(game: Game, e: Entity) {
  const j = e.rt.plantJoint as RAPIER.ImpulseJoint | undefined;
  if (j && game.world.getImpulseJoint(j.handle)) game.world.removeImpulseJoint(j, true);
  e.rt.plantJoint = undefined;
  e.state.plant = null;
}

/** Taken hold of for a tap: planted again exactly as it was. */
function replant(game: Game, e: Entity) {
  const p = e.rt.unplanted as Plant | null | undefined;
  e.rt.unplanted = undefined;
  if (p && !e.state.plant) putBack(game, e, p, e.parts);
}

/** Moves `parts` (rod first) rigidly so the rod is where plant `p` held it, and plants it there again. */
function putBack(game: Game, e: Entity, p: Plant, parts: Part[]) {
  const on = plantTarget(game, p), rod = e.parts[0];
  if (!on) return;
  const a = on.rotation() + p.rel, t = on.translation(), base = rot(on.rotation(), { x: p.lx, y: p.ly });
  const butt = p.e ? { x: t.x + base.x, y: t.y + base.y } : { x: p.lx, y: p.ly }, r = rot(a, BUTT);
  const da = a - rod.body.rotation(), c = rod.body.translation(), to = { x: butt.x - r.x, y: butt.y - r.y };
  for (const q of parts) {
    const u = rot(da, { x: q.body.translation().x - c.x, y: q.body.translation().y - c.y });
    q.body.setTranslation({ x: to.x + u.x, y: to.y + u.y }, true);
    q.body.setRotation(q.body.rotation() + da, true);
    game.resetMotion(q);
  }
  game.world.propagateModifiedBodyPositionsToColliders();
  if (plantJoint(game, e, p)) e.state.plant = p;
}

function moveParts(game: Game, parts: Part[], d: Vec) {
  for (const q of parts) {
    if (q.removed) continue;
    const t = q.body.translation();
    q.body.setTranslation({ x: t.x + d.x, y: t.y + d.y }, true);
    game.resetMotion(q);
  }
  game.world.propagateModifiedBodyPositionsToColliders();
}

const dist = (a: Vec, b: Vec) => Math.hypot(b.x - a.x, b.y - a.y);
