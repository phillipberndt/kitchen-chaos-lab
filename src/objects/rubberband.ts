// Rubber band: an elastic loop with two ends and a pad in the middle. Drag an end onto something
// and it hooks on there (let go of it in mid-air, it hangs still for a moment so you can tack it).
// Stretched, it pulls its two ends together. Between two tacks (or two heavy things) it is a
// slingshot: put something in the pad (let go of it next to the pad), pull it or the pad back and
// let go: it shoots off what sits in it (carried off the other way, it is just let go). Scissors snipping it, or anything sharp pressing on it stretched,
// snap it with a crack: what its ends hold jumps back. Heat makes the rubber perish and go slack
// for good (a slingshot over a candle just plops its load); in a flame it burns.
// Hidden guides: something let go near the pad of a tacked-up band goes in the pad (on the side it
// came from, upper side on a level band); a tack dropped on the pad goes onto the nearest free end; the pad of a band hanging by one end, carried and let
// go, is taken for its loose end.
import RAPIER from '@dimforge/rapier2d-deterministic-compat';
import { Graphics } from 'pixi.js';
import { Entity, G_LOOSE, G_OBJ, G_ROPE, G_STATIC, Game, Part, Vec, groups, register } from '../game';
import { sfx } from '../sound';
import { partView } from '../view';

/** Relaxed length end to end; stiffness (force per unit stretch) and the most tension it takes. */
const L0 = 0.9, K = 30, TMAX = 70;
/** Pulls the pad back to the middle between the ends (acceleration per unit off-center). */
const CENTER = 200;
/** How fast the pad's swinging dies down once nothing is in it (1/s). */
const DAMP = 10;
const END_R = 0.12, PAD = { hx: 0.11, r: 0.07 };
/**
 * Collision groups. A loose end meets objects and walls, but not its own pad, which leaves out G_LOOSE: so it doesn't bump the pad lying
 * next to it. Hooked on or tacked up, an end only meets walls and the floor (it sits on or in what
 * holds it); so does a loose one pulled harder than SOLID_T (the light end would wedge against what
 * it lies on and shake).
 */
const PAD_GROUPS = groups(G_OBJ, G_STATIC | G_OBJ | G_ROPE), LOOSE_END = groups(G_LOOSE, G_STATIC | G_OBJ), FIXED_END = groups(G_OBJ, G_STATIC);
const SOLID_T = 15;
/** Let go stretched more than FIRE_MIN, what is in the pad shoots. */
const FIRE_MIN = 0.5, MAX_LAUNCH = 16;
/** Let go this close to the pad of a tacked-up band, a thing goes in the pad. */
const CATCH_R = 0.6;
/** Pulled out this long (end to pad to end), the load slips out of the pad. */
const MAX_TOTAL = 5;
/** Carried off this far from the band on the side it rested on, a load is let go of. */
const CARRY_OFF = 0.3;
/** An end let go in mid-air hangs still this long. */
const HOLD = 3;
/** Above SLACK_T °C the rubber perishes; fully slack after SLACK_DOSE degree-seconds above it. */
const SLACK_T = 90, SLACK_DOSE = 60;

interface Hook { e: number; part: number; lx: number; ly: number }
/**
 * What sits in the pad. pulled: a finger has held it there since (so letting go shoots it). rest: the
 * side of a level band it rests on (see sideOf), 0 on a steep one: carried off on that side, it is
 * let go instead of shot.
 */
interface Load { entity: Entity; part: Part; joint: RAPIER.ImpulseJoint; firing: boolean; pulled: boolean; rest: number; side: number; t0: number }
/** Saved form of a Load (e.state.load); age: seconds since it was shot. */
interface SavedLoad { e: number; part: number; pulled: boolean; rest: number; firing: boolean; side: number; age: number }

register({
  kind: 'rubberband',
  gives: ['launch', 'pull'],
  takes: ['pin', 'cut', 'heat', 'sharp'],
  material: { flammable: { ignite: 280, burnTime: 1.5 }, heatRate: 1.5, sound: 'soft' },

  create(game, e, x, y) {
    e.state.ends ??= [null, null];
    e.state.slack ??= 0;
    e.state.snapped ??= false;
    e.state.load ??= null;
    // Seconds an end let go in mid-air still hangs still, -1 when it doesn't.
    e.state.hold ??= [-1, -1];
    const g = new Graphics();
    e.view.addChild(g);
    e.rt.g = g;
    for (const sx of [-1, 1]) {
      const c = RAPIER.ColliderDesc.ball(END_R).setDensity(1).setFriction(0.9).setCollisionGroups(LOOSE_END);
      const p = game.addPart(e, x + sx * L0 / 2, y, 0, [c], partView('rubberband_end', 0.27, 0.27), 'end');
      // Rubber grips: it barely rolls.
      p.body.setLinearDamping(0.5);
      p.body.setAngularDamping(5);
      p.view.zIndex = 1;
    }
    const pad = RAPIER.ColliderDesc.capsule(PAD.hx, PAD.r).setRotation(Math.PI / 2).setDensity(0.6).setFriction(1).setCollisionGroups(PAD_GROUPS);
    const p = game.addPart(e, x, y, 0, [pad], partView('rubberband_pad', 0.36, 0.16), 'pocket');
    p.body.setLinearDamping(1);
    p.view.zIndex = 1;
    e.view.sortableChildren = true;
    e.rt.att = [null, null];
    e.rt.endHold = [-1, -1];
    e.rt.endHeld = [false, false];
  },

  strokeCut(game, e, old, pieceOf) {
    (e.state.ends as (Hook | null)[]).forEach((h, i) => {
      if (!h || h.e !== old.id) return;
      unhook(game, e, i);
      const q = pieceOf({ x: h.lx, y: h.ly });
      if (q) { e.state.ends[i] = { ...h, e: q.id, part: 0 }; hook(game, e, i, e.state.ends[i]); }
    });
  },

  restoreLinks(game, e) {
    e.state.ends.forEach((h: Hook | null, i: number) => { if (h) hook(game, e, i, h); });
    (e.state.hold as number[]).forEach((left, i) => { if (left > 0 && !e.parts[i].removed) startHold(game, e, i, left); });
    const L = e.state.load as SavedLoad | null, o = L && game.entities.get(L.e), q = L && o?.parts[L.part];
    if (L && o && q && !q.removed && !e.parts[2].removed && !e.state.snapped) {
      loadPad(game, e, { entity: o, part: q }, L.pulled, L.rest);
      Object.assign(e.rt.load as Load, { firing: L.firing, side: L.side, t0: game.time - L.age });
      saveLoad(game, e);
    } else e.state.load = null;
  },

  // Each end hooks onto what it was let go next to, or hangs still a moment in mid-air, as in a running world.
  released(game, e) {
    letGoEnd(game, e, 0);
    letGoEnd(game, e, 1);
  },

  catchRelease(game, e, other) {
    // Let go of something near the pad of a tacked-up band: it goes in the pad.
    const P = e.parts[2], main = other.parts[0];
    if (e.state.snapped || P.removed || e.rt.load || !main || main.removed || other.def.kind === 'stroke') return false;
    if (!anchored(game, e, 0) || !anchored(game, e, 1)) return false;
    const p = P.body.translation();
    if (near(main, p) > CATCH_R) return false;
    const a = e.parts[0].body.translation(), b = e.parts[1].body.translation();
    // Just on the upper side of a level band, at rest; on a steep one, on the side it came from.
    let n = { x: -(b.y - a.y), y: b.x - a.x };
    const nl = Math.hypot(n.x, n.y) || 1;
    n = { x: n.x / nl, y: n.y / nl };
    const o = main.body.translation();
    if (level(e) ? n.y > 0 : (o.x - p.x) * n.x + (o.y - p.y) * n.y < 0) n = { x: -n.x, y: -n.y };
    const t = main.body.translation(), dx = p.x + n.x * 0.12 - t.x, dy = p.y + n.y * 0.12 - t.y;
    for (const q of other.parts) {
      if (q.removed) continue;
      const u = q.body.translation();
      q.body.setTranslation({ x: u.x + dx, y: u.y + dy }, true);
      q.body.setLinvel({ x: 0, y: 0 }, true);
      q.body.setAngvel(0, true);
    }
    game.world.propagateModifiedBodyPositionsToColliders();
    loadPad(game, e, { entity: other, part: main }, false, level(e) ? sideOf(e, { x: p.x + n.x, y: p.y + n.y }) : 0);
    return true;
  },

  update(game, e, dt) {
    const [A, B, P] = e.parts;
    const s = e.state;
    if (A.removed || B.removed) return;
    const ends = [A, B];

    // Ends: grabbed off what they hook on; let go onto something, they hook on; in mid-air, they hang still.
    ends.forEach((end, i) => {
      const held = game.held === end;
      if (held && (s.ends[i] || e.rt.endHold[i] >= 0)) { unhook(game, e, i); stopHold(e, i); }
      if (e.rt.endHeld[i] && !held) letGoEnd(game, e, i);
      e.rt.endHeld[i] = held;
      if (e.rt.endHold[i] >= 0 && game.time > e.rt.endHold[i]) stopHold(e, i);
      s.hold[i] = e.rt.endHold[i] >= 0 ? e.rt.endHold[i] - game.time : -1;
      const h = s.ends[i] as Hook | null, o = h && game.entities.get(h.e);
      if (h && (!o || !o.parts[h.part] || o.parts[h.part].removed)) { s.ends[i] = null; e.rt.att[i] = null; }
      // A loose end bumps into things (see PAD_GROUPS).
      const loose = !s.ends[i] && !pinned(game, end) && (e.rt.tension ?? 0) < SOLID_T;
      const want = loose ? LOOSE_END : FIXED_END, c = end.body.collider(0);
      if (!e.rt.ghostGroups && c.collisionGroups() !== want) c.setCollisionGroups(want);
    });
    if (s.snapped || P.removed) return;

    // The pad of a band hanging by one end, carried somewhere and let go: the player meant the
    // loose end (it dangles right next to the pad), so the loose end goes there instead.
    const padHeld = game.held === P;
    if (e.rt.padHeld && !padHeld && !e.rt.load && anchored(game, e, 0) !== anchored(game, e, 1)) {
      const i = anchored(game, e, 0) ? 1 : 0, end = ends[i];
      end.body.setTranslation(P.body.translation(), true);
      end.body.setLinvel({ x: 0, y: 0 }, true);
      game.world.propagateModifiedBodyPositionsToColliders();
      letGoEnd(game, e, i);
    }
    e.rt.padHeld = padHeld;

    // A tack on the pad was meant for an end (with both ends tacked up, it stays on the pad).
    for (const pin of game.pins.filter((q) => q.part === P)) {
      const free = ends.filter((q) => !pinned(game, q));
      if (!free.length) continue;
      game.removePin(pin);
      const pt = pin.world;
      const end = free.sort((a, b) => dist(a.body.translation(), pt) - dist(b.body.translation(), pt))[0];
      game.pinAt(e, end, { x: 0, y: 0 }, end.body.translation());
    }

    // Heat perishes the rubber.
    const T = Math.max(A.T, B.T, P.T);
    s.slack = Math.min(1, s.slack + dt * Math.max(0, T - SLACK_T) / SLACK_DOSE);

    const a = A.body.translation(), b = B.body.translation(), p = P.body.translation();
    const da = dist(a, p), db = dist(b, p), total = da + db;
    const stretch = total - L0 * (1 + 1.5 * s.slack);
    const tension = Math.min(TMAX, K * (1 - 0.85 * s.slack) * Math.max(0, stretch));

    // Snipped, or pressed on something sharp while stretched: snap.
    if (cut(game, e, [a, p, b], stretch)) { snap(game, e, tension); return; }

    updateLoad(game, e, stretch, total);
    saveLoad(game, e);

    // The band's upkeep below never wakes a part and leaves sleeping ones alone (impulses on a
    // sleeping body pile up), so a band at rest falls asleep; one part on the move wakes the others,
    // and so does a part put somewhere else (the band got longer or shorter without moving).
    const moved = Math.abs(total - (e.rt.lastTotal ?? total)) > 1e-3;
    e.rt.lastTotal = total;
    if (moved || ends.concat(P).some((q) => !q.body.isSleeping() && Math.hypot(q.body.linvel().x, q.body.linvel().y) > 0.1)) for (const q of [A, B, P]) q.body.wakeUp();
    const live = (q: Part) => !q.body.isSleeping();

    // Tension: pulls the ends towards the pad and the pad back into line (not what a finger holds:
    // the finger is stronger than the rubber).
    // From the pad towards each end.
    const ua = unit(a, p), ub = unit(b, p);
    const load = e.rt.load as Load | null;
    const fingerOnPad = game.held === P || (!!load && !load.firing && game.held === load.part);
    if (!fingerOnPad && !load) {
      // Rubber is lossy: the pad's twang dies down quickly (relative to the ends).
      const va = A.body.linvel(), vb = B.body.linvel(), vp = P.body.linvel(), k = Math.exp(-DAMP * dt);
      const mx = (va.x + vb.x) / 2, my = (va.y + vb.y) / 2;
      if (live(P)) P.body.setLinvel({ x: mx + (vp.x - mx) * k, y: my + (vp.y - my) * k }, false);
      // ...and so does the bouncing of what rests on it.
      const on = new Set<Part>();
      game.touching(P, (o) => { if (o.entity !== e) on.add(o.part); });
      const nx = -(b.y - a.y), ny = b.x - a.x, nl = Math.hypot(nx, ny) || 1, kk = Math.exp(-DAMP * 0.4 * dt);
      for (const q of on) {
        const w = q.body.linvel(), vn = ((w.x - mx) * nx + (w.y - my) * ny) / nl;
        q.body.setLinvel({ x: w.x - vn * (1 - kk) * nx / nl, y: w.y - vn * (1 - kk) * ny / nl }, true);
      }
    }
    if (tension > 0) {
      if (game.held !== A && live(A)) A.body.applyImpulse({ x: -ua.x * tension * dt, y: -ua.y * tension * dt }, false);
      if (game.held !== B && live(B)) B.body.applyImpulse({ x: -ub.x * tension * dt, y: -ub.y * tension * dt }, false);
      if (!fingerOnPad && live(P)) {
        const j = { x: (ua.x + ub.x) * tension * dt, y: (ua.y + ub.y) * tension * dt };
        P.body.applyImpulse(load?.firing ? capLaunch(P, load.part, j) : j, false);
      }
    }
    if (!fingerOnPad && !load?.firing) {
      // Keep the pad (and what is in it) in the middle, along the line between the ends.
      const ab = unit(b, a), off = (p.x - (a.x + b.x) / 2) * ab.x + (p.y - (a.y + b.y) / 2) * ab.y;
      const m = P.body.mass() + (load ? load.part.body.mass() : 0);
      if (live(P)) P.body.applyImpulse({ x: -ab.x * off * CENTER * m * dt, y: -ab.y * off * CENTER * m * dt }, false);
    }
    // The pad lies along the band.
    const along = Math.atan2(b.y - a.y, b.x - a.x);
    if (live(P) && Math.abs(along - P.body.rotation()) > 1e-4) P.body.setRotation(along, false);
    if (live(P)) P.body.setAngvel(0, false);
    e.rt.tension = tension;
  },

  /** Not idle while an end hangs still in mid-air, nor while heat perishes the rubber. */
  idle: (_game, e) => (e.rt.endHold as number[]).every((t) => t < 0)
    && (e.state.snapped || e.state.slack >= 1 || Math.max(...e.parts.map((q) => q.T)) <= SLACK_T),

  render(_game, e) {
    const [A, B, P] = e.parts, g = e.rt.g as Graphics;
    g.clear();
    if (A.removed || B.removed) return;
    const a = A.body.translation(), b = B.body.translation();
    const lines: Vec[][] = [];
    if (e.state.snapped || P.removed) {
      // Two snapped tails, curling down from the ends.
      for (const [q, o] of [[a, b], [b, a]]) {
        const d = unit(o, q);
        lines.push([q, { x: q.x + d.x * 0.18, y: q.y + 0.12 }, { x: q.x + d.x * 0.22, y: q.y + 0.3 }]);
      }
    } else {
      const p = P.body.translation(), n = unit(b, a), off = { x: -n.y * 0.045, y: n.x * 0.045 };
      for (const k of [1, -1]) lines.push([a, { x: p.x + off.x * k, y: p.y + off.y * k }, b]);
      const pv = P.view.children[0];
      pv.rotation = Math.atan2(b.y - a.y, b.x - a.x) - P.body.rotation();
    }
    const total = e.state.snapped || P.removed ? L0 : dist(a, P.body.translation()) + dist(b, P.body.translation());
    const w = 0.075 * Math.min(1, Math.max(0.55, Math.sqrt(L0 / total)));
    for (const [width, color] of [[w, 0x2b2118], [w * 0.45, e.state.slack > 0.5 ? 0xc08457 : 0xffa94d]] as const) {
      for (const l of lines) { g.moveTo(l[0].x, l[0].y); for (const q of l.slice(1)) g.lineTo(q.x, q.y); }
      g.stroke({ width, color, cap: 'round', join: 'round' });
    }
  },
});

/** Something in the pad: held there while a finger pulls it back, shot off when let go. */
function updateLoad(game: Game, e: Entity, stretch: number, total: number) {
  const [A, B, P] = e.parts;
  if (e.rt.padSolidAt !== undefined && game.time > e.rt.padSolidAt) { padSolid(P, true); e.rt.padSolidAt = undefined; }
  let load = e.rt.load as Load | null;
  if (load && (load.part.removed || load.entity.removed)) { load.entity.rt.slung = false; e.rt.load = load = null; }
  const held = game.held;
  if (!held) e.rt.lastHeld = null;
  if (!load) {
    if (!held || held === A || held === B || !anchored(game, e, 0) || !anchored(game, e, 1)) return;
    // Picking up the pad, or something lying in it: the finger pulls the band back with it.
    if (e.rt.lastHeld === held) return;
    e.rt.lastHeld = held;
    let cand: { entity: Entity; part: Part } | null = null;
    game.touching(P, (o) => { if (!cand && o.entity !== e && loadable(o.part) && (held === P || o.part === held)) cand = o; });
    if (cand) loadPad(game, e, cand as { entity: Entity; part: Part }, true);
    return;
  }
  if (!load.firing) {
    if (held === P || held === load.part) {
      load.pulled = true;
      if (total > MAX_TOTAL) { unload(game, e); sfx('snip', { ...P.body.translation(), pitch: 0.6 }); }
      // Carried off on the side it rested on: the player is moving it, not pulling the band back.
      else if (load.rest && offLine(e) * load.rest > CARRY_OFF) { unload(game, e); padThrough(game, e); }
      return;
    }
    // Put in and left there, it sits in the pad until a finger pulls it back.
    if (!load.pulled) return;
    if (stretch < FIRE_MIN) { load.pulled = false; return; }
    load.firing = true;
    load.side = side(e);
    load.t0 = game.time;
    sfx('boing', { ...P.body.translation(), pitch: 1.6, strength: Math.min(1, stretch / 1.5) });
    return;
  }
  // Never faster than MAX_LAUNCH, however light the load (see capLaunch for the tension's share).
  for (const q of [load.part, P]) {
    const v = q.body.linvel(), sp = Math.hypot(v.x, v.y);
    if (sp > MAX_LAUNCH) q.body.setLinvel({ x: v.x * MAX_LAUNCH / sp, y: v.y * MAX_LAUNCH / sp }, true);
  }
  // Shot: the pad lets go of it as the band comes straight.
  if (side(e) !== load.side || game.time - load.t0 > 0.5 || stretch < 0.02) {
    unload(game, e);
    padThrough(game, e);
  }
}

/** The pad swings on through: it must not catch what it just let go of. */
function padThrough(game: Game, e: Entity) {
  padSolid(e.parts[2], false);
  e.rt.padSolidAt = game.time + 0.3;
}

/**
 * The tension's kick on the pad while it shoots, cut down so the pad and its load (they move
 * together) end up no faster than MAX_LAUNCH: a light load would otherwise fly off much faster.
 */
function capLaunch(P: Part, load: Part, j: Vec): Vec {
  const m = P.body.mass() + load.body.mass(), v = P.body.linvel();
  const nv = { x: v.x + j.x / m, y: v.y + j.y / m }, sp = Math.hypot(nv.x, nv.y);
  if (sp <= MAX_LAUNCH) return j;
  return { x: (nv.x * MAX_LAUNCH / sp - v.x) * m, y: (nv.y * MAX_LAUNCH / sp - v.y) * m };
}

/** Puts c in the pad. rest: see Load (default: the side its middle is on, if the band is level). */
function loadPad(game: Game, e: Entity, c: { entity: Entity; part: Part }, pulled: boolean, rest = level(e) ? sideOf(e, c.part.body.translation()) : 0) {
  const P = e.parts[2];
  // Held at the angle it went in at (a paper plane stays level instead of hanging down).
  const local = game.worldToLocal(c.part, P.body.translation());
  const joint = game.joint(RAPIER.JointData.fixed({ x: 0, y: 0 }, 0, local, P.body.rotation() - c.part.body.rotation()), P.body, c.part.body);
  e.rt.load = { entity: c.entity, part: c.part, joint, firing: false, pulled, rest, side: 0, t0: 0 } satisfies Load;
  c.entity.rt.slung = true;
  saveLoad(game, e);
}

/** Keeps e.state.load up to date with what is in the pad, so snapshots keep it. */
function saveLoad(game: Game, e: Entity) {
  const L = e.rt.load as Load | null;
  e.state.load = L ? { e: L.entity.id, part: L.entity.parts.indexOf(L.part), pulled: L.pulled, rest: L.rest, firing: L.firing, side: L.side, age: game.time - L.t0 } satisfies SavedLoad : null;
}

function padSolid(P: Part, solid: boolean) {
  P.body.collider(0).setCollisionGroups(solid ? PAD_GROUPS : groups(G_OBJ, G_STATIC));
}

function unload(game: Game, e: Entity) {
  const load = e.rt.load as Load | null;
  if (!load) return;
  if (game.world.getImpulseJoint(load.joint.handle)) game.world.removeImpulseJoint(load.joint, true);
  load.entity.rt.slung = false;
  e.rt.load = null;
  e.state.load = null;
}

const loadable = (p: Part) => p.tag !== 'rope';

/** Which side of the line between the ends the pad is on. */
const side = (e: Entity) => sideOf(e, e.parts[2].body.translation());

/** Which side of the line between the ends point q is on (1 or -1, 0 on it). */
const sideOf = (e: Entity, q: Vec) => Math.sign(cross(e, q));

/** Less than about 45° from level: things rest on it. */
function level(e: Entity) {
  const [a, b] = e.parts.map((p) => p.body.translation());
  return Math.abs(b.x - a.x) > Math.abs(b.y - a.y);
}

/** How far the pad is off the line between the ends, positive on side 1. */
function offLine(e: Entity) {
  const [a, b] = e.parts.map((p) => p.body.translation());
  return cross(e, e.parts[2].body.translation()) / (dist(a, b) || 1);
}

function cross(e: Entity, q: Vec) {
  const [a, b] = e.parts.map((p) => p.body.translation());
  return (b.x - a.x) * (q.y - a.y) - (b.y - a.y) * (q.x - a.x);
}

function letGoEnd(game: Game, e: Entity, i: number) {
  const end = e.parts[i];
  if (end.removed || pinned(game, end)) return;
  const t = end.body.translation();
  const o = game.nearest(t, (oe, part) => oe !== e && loadable(part));
  if (o && o.dist <= END_R + 0.05) {
    const h: Hook = { e: o.entity.id, part: o.entity.parts.indexOf(o.part), ...((l) => ({ lx: l.x, ly: l.y }))(game.worldToLocal(o.part, t)) };
    e.state.ends[i] = h;
    hook(game, e, i, h);
    sfx('click', { ...t, pitch: 1.2 });
    return;
  }
  let resting = false;
  game.touching(end, () => { resting = true; });
  if (!resting) startHold(game, e, i, HOLD);
}

/** End i hangs still in mid-air for `secs` seconds. */
function startHold(game: Game, e: Entity, i: number, secs: number) {
  const end = e.parts[i];
  e.rt.endHold[i] = game.time + secs;
  e.state.hold[i] = secs;
  end.body.setBodyType(RAPIER.RigidBodyType.Fixed, true);
  end.view.alpha = 0.75;
}

function stopHold(e: Entity, i: number) {
  if (e.rt.endHold[i] < 0) return;
  e.rt.endHold[i] = -1;
  e.state.hold[i] = -1;
  const end = e.parts[i];
  if (end.removed) return;
  end.body.setBodyType(RAPIER.RigidBodyType.Dynamic, true);
  end.view.alpha = 1;
}

function hook(game: Game, e: Entity, i: number, h: Hook) {
  const o = game.entities.get(h.e)?.parts[h.part];
  if (!o || o.removed) { e.state.ends[i] = null; return; }
  e.rt.att[i] = game.joint(RAPIER.JointData.revolute({ x: 0, y: 0 }, { x: h.lx, y: h.ly }), e.parts[i].body, o.body);
}

function unhook(game: Game, e: Entity, i: number) {
  const j = e.rt.att[i] as RAPIER.ImpulseJoint | null;
  if (j && game.world.getImpulseJoint(j.handle)) game.world.removeImpulseJoint(j, true);
  e.rt.att[i] = null;
  e.state.ends[i] = null;
}

const pinned = (game: Game, p: Part) => game.pins.some((q) => q.part === p);
const anchored = (game: Game, e: Entity, i: number) => pinned(game, e.parts[i]) || !!e.state.ends[i] || e.rt.endHold[i] >= 0;

/** Scissors closing on the band, or a sharp thing pressing on the stretched pad. */
function cut(game: Game, e: Entity, line: Vec[], stretch: number) {
  for (const o of game.entities.values()) {
    if (o === e || !o.def.material.sharp || !((o.state.snip ?? 0) > 0) || o.parts[0].removed) continue;
    for (const u of [0.15, 0.3, 0.45, 0.6]) {
      const q = game.localToWorld(o.parts[0], { x: u, y: 0 });
      if (Math.min(segDist(q, line[0], line[1]), segDist(q, line[1], line[2])) < 0.18) return true;
    }
  }
  if (stretch < 0.3) return false;
  let sharp = false;
  game.touching(e.parts[2], ({ entity }) => { if (entity !== e && entity.def.material.sharp && (entity.state.snip ?? 0) <= 0) sharp = true; });
  return sharp;
}

function snap(game: Game, e: Entity, tension: number) {
  const [A, B, P] = e.parts;
  unload(game, e);
  const a = A.body.translation(), b = B.body.translation();
  e.state.snapped = true;
  sfx('snap', { ...P.body.translation(), pitch: 1.5 });
  game.removePart(e, P);
  // Whatever the ends hold jumps back, away from the other end.
  e.state.ends.forEach((h: Hook | null, i: number) => {
    const o = h && game.entities.get(h.e)?.parts[h.part];
    const d = i === 0 ? unit(a, b) : unit(b, a);
    const k = Math.min(1.5, tension * 0.04);
    if (o && !o.removed) o.body.applyImpulse({ x: d.x * k, y: d.y * k - 0.2 * k }, true);
    const end = e.parts[i];
    end.body.applyImpulse({ x: d.x * end.body.mass() * 3, y: d.y * end.body.mass() * 3 }, true);
  });
}

/** Distance from point p to the nearest point of the part's shape (0 inside). */
function near(part: Part, p: Vec) {
  let best = Infinity;
  for (let i = 0; i < part.body.numColliders(); i++) {
    const c = part.body.collider(i);
    if (c.isSensor()) continue;
    const pr = c.projectPoint(p, false);
    if (pr) best = Math.min(best, pr.isInside ? 0 : dist(pr.point, p));
  }
  return best;
}

const dist = (a: Vec, b: Vec) => Math.hypot(a.x - b.x, a.y - b.y);
/** Unit vector from `from` towards `to`. */
function unit(to: Vec, from: Vec): Vec {
  const dx = to.x - from.x, dy = to.y - from.y, l = Math.hypot(dx, dy);
  return l > 1e-6 ? { x: dx / l, y: dy / l } : { x: 0, y: 0 };
}
function segDist(p: Vec, a: Vec, b: Vec) {
  const dx = b.x - a.x, dy = b.y - a.y, l2 = dx * dx + dy * dy;
  const t = l2 ? Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / l2)) : 0;
  return Math.hypot(p.x - a.x - t * dx, p.y - a.y - t * dy);
}
