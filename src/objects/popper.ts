// Party popper: a paper cone with a pull string. Pull the string (drag its ring away until the
// string goes taut, or let anything pull a string that is tied, tacked or rubber-banded) and it
// bangs: a burst of confetti out of the wide end that blows light things away and blows out
// candles, and a little recoil. One use: then it is spent. Heat sets it off too (a candle, a hot
// toaster slot, fire), and so do a tap, a squash and a mousetrap snapping on it or its string.
// The ring let go on (or right next to) another object ties on to it, so that object moving away
// pulls the string (a jack-in-the-box lid flying open). Grabbing the ring again unties it.
// Paper: once spent, a flame burns it.
import RAPIER from '@dimforge/rapier2d-deterministic-compat';
import { Graphics, Sprite } from 'pixi.js';
import { Entity, Game, OBJ_GROUPS, Part, Vec, register, rot } from '../game';
import { addRope, drawRope } from '../rope';
import { sfx } from '../sound';
import { heatAt } from '../systems';
import { partView, tex } from '../view';

const SEG = 0.15, N = 7, TAB_R = 0.09, TAB_OFF = 0.08;
/** String length from where it leaves the cone to the ring's centre. */
const L = SEG * N + TAB_OFF;
const ANCHOR = { x: -0.34, y: 0 }, MOUTH = { x: 0.33, y: 0 };
/** Taut: the ring this share of the string's length away from the cone (a finger, a tie or a tack holding it). */
const TAUT = 0.9;
/** A taut string pulled apart this fast (units/s), or the cone dragged along it this fast, fires it. */
const JERK = 0.6, DRAG = 0.3;
/**
 * A finger on the ring (or string) fires it only once it has pulled this far away from the cone with
 * the string taut (the string starts out nearly taut, so lifting the ring would fire it), or by
 * yanking at FINGER_JERK.
 */
const FINGER_PAST = 0.3, FINGER_JERK = 2.4;
/** Heat that sets it off: part temperature, or heat at the cone. */
const FIRE_T = 110, FIRE_HEAT = 150;
/** The burst: seconds of wind, its strength, length and width. */
const BURST = 0.25, PUSH = 30, REACH = 3;
/** The ring ties on to an object this close. */
const TIE_R = 0.18;
const CONFETTI = [0xff6b6b, 0xffa94d, 0xffd43b, 0x8ce99a, 0x63e6be, 0x74c0fc, 0xb197fc, 0xf783ac];

interface Tie { e: number; part: number; lx: number; ly: number }
interface Bit { x: number; y: number; vx: number; vy: number; a: number; w: number; c: number; age: number; rest: boolean }

register({
  kind: 'popper',
  gives: ['push', 'wind', 'bang'],
  takes: ['pull', 'heat', 'fire', 'string'],
  material: { flammable: { ignite: 260, burnTime: 2 }, heatRate: 1.2, sound: 'soft' },

  create(game, e, x, y) {
    e.state.spent ??= false;
    e.state.burst ??= 0;
    e.state.tie ??= null;
    const hull = new Float32Array([-0.33, -0.05, 0.21, -0.15, 0.3, -0.08, 0.32, 0, 0.3, 0.08, 0.21, 0.15, -0.33, 0.05]);
    const c = RAPIER.ColliderDesc.convexHull(hull)!.setDensity(1).setFriction(0.7).setRestitution(0.2).setCollisionGroups(OBJ_GROUPS);
    const cone = game.addPart(e, x, y, 0, [c], partView(e.state.spent ? 'popper_spent' : 'popper', 0.7, 0.36));
    cone.view.zIndex = 2;
    const start = game.localToWorld(cone, ANCHOR);
    const segs = addRope(game, e, start, Math.PI, N, { segLen: SEG, radius: 0.03, density: 0.5 });
    game.joint(RAPIER.JointData.revolute(ANCHOR, { x: -SEG / 2, y: 0 }), cone.body, segs[0].body);
    const end = game.localToWorld(segs[N - 1], { x: SEG / 2 + TAB_OFF, y: 0 });
    // Turned like the string, so its hinge point (-TAB_OFF along it) is the string's end.
    const tab = game.addPart(e, end.x, end.y, Math.PI,
      [RAPIER.ColliderDesc.ball(TAB_R).setDensity(0.8).setFriction(0.9).setCollisionGroups(OBJ_GROUPS)],
      partView('popper_tab', 0.2, 0.2), 'lever');
    tab.view.zIndex = 3;
    game.joint(RAPIER.JointData.revolute({ x: SEG / 2, y: 0 }, { x: -TAB_OFF, y: 0 }), segs[N - 1].body, tab.body);
    const g = new Graphics();
    g.zIndex = 1;
    const conf = new Graphics();
    conf.zIndex = 40;
    e.view.addChild(g, conf);
    e.view.sortableChildren = true;
    e.rt.g = g;
    e.rt.conf = conf;
    e.rt.bits = [] as Bit[];
    e.rt.born = game.time;
  },

  restoreLinks(game, e) { if (e.state.tie) tie(game, e, e.state.tie); },

  released(game, e) { layString(e); },

  strokeCut(game, e, old, pieceOf) {
    const h = e.state.tie as Tie | null;
    if (!h || h.e !== old.id) return;
    untie(game, e);
    const q = pieceOf({ x: h.lx, y: h.ly });
    if (q) { e.state.tie = { ...h, e: q.id, part: 0 }; tie(game, e, e.state.tie); }
  },

  update(game, e, dt) {
    const s = e.state, cone = e.parts[0], tab = e.parts[N + 1];
    if (cone.removed) return;
    s.burst = Math.max(0, s.burst - dt);
    if (tab.removed) return;
    const tabHeld = game.held === tab;
    if (tabHeld && s.tie) untie(game, e);
    if (e.rt.tabHeld && !tabHeld) tieNear(game, e);
    e.rt.tabHeld = tabHeld;
    if (s.tie) {
      const o = game.entities.get(s.tie.e);
      if (!o || !o.parts[s.tie.part] || o.parts[s.tie.part].removed) untie(game, e);
    }
    if (s.spent || game.time - e.rt.born < 0.3) return;

    // Heat: a flame at the cone or the string, a hot toaster slot, something burning on it.
    let hot = heatAt(game, cone.body.translation().x, cone.body.translation().y, cone) > FIRE_HEAT;
    for (const p of e.parts) if (!p.removed && (p.T > FIRE_T || p.burn > 0)) hot = true;
    game.touching(cone, ({ part }) => { if (part.burn > 0) hot = true; });
    if (hot || trapSnap(game, e) || pulled(game, e)) fire(game, e);
  },

  /** Not idle while its confetti flutters down and fades. */
  idle: (_game, e) => !(e.rt.bits as Bit[]).length,

  poke(game, e) {
    if (e.state.spent) return false;
    fire(game, e);
    return true;
  },

  squash(game, e) { if (!e.state.spent) fire(game, e); },

  burnOut(game, e, part) {
    if (part === e.parts[0]) game.remove(e);
    else game.removePart(e, part);
  },

  winds(game, e) {
    const s = e.state, cone = e.parts[0];
    if (s.burst <= 0 || cone.removed) return [];
    const m = game.localToWorld(cone, MOUTH), d = rot(cone.body.rotation(), { x: 1, y: 0 });
    return [{ x: m.x, y: m.y, dx: d.x, dy: d.y, len: REACH, width: 0.5, strength: PUSH * (0.4 + 0.6 * s.burst / BURST), from: e }];
  },

  render(game, e) {
    const cone = e.parts[0];
    if (!cone.removed) {
      const sp = cone.view.children[0] as Sprite, name = e.state.spent ? 'popper_spent' : 'popper';
      if (e.rt.shown !== name) { sp.texture = tex(name); e.rt.shown = name; }
    }
    drawRope(e.rt.g, e.parts.slice(1, N + 1), SEG, 0.07, 0x2b2118, 0xfff4e6);
    drawConfetti(game, e);
  },
});

const dist = (a: Vec, b: Vec) => Math.hypot(a.x - b.x, a.y - b.y);

/**
 * Let go while building with its string as it came (straight out of the cone), the string is laid
 * down to the level of the cone's lowest point, so that set down it lies on the floor with the cone
 * and doesn't drop (pulling the ring) when the machine starts. A string the player laid stays.
 */
function layString(e: Entity) {
  const cone = e.parts[0], segs = e.parts.slice(1, N + 1), tab = e.parts[N + 1];
  if ([cone, tab, ...segs].some((p) => p.removed)) return;
  const a = cone.body.rotation();
  if (segs.some((q) => Math.abs(Math.sin(q.body.rotation() - a - Math.PI)) > 0.01)) return;
  const c = cone.body.translation(), low = Math.max(...[[-0.33, 0.05], [0.21, 0.15], [0.3, 0.08], [0.32, 0], [0.3, -0.08], [0.21, -0.15], [-0.33, -0.05]].map(([x, y]) => c.y + rot(a, { x, y }).y));
  let p = { x: c.x + rot(a, ANCHOR).x, y: c.y + rot(a, ANCHOR).y };
  const dir = Math.sign(p.x - c.x) || -1, level = low - 0.03;
  for (const q of segs) {
    // Down at most 60° a segment, then along the level.
    const dy = Math.max(0, Math.min(level - p.y, SEG * 0.87)), dx = dir * Math.sqrt(SEG * SEG - dy * dy);
    q.body.setTranslation({ x: p.x + dx / 2, y: p.y + dy / 2 }, true);
    q.body.setRotation(Math.atan2(dy, dx), true);
    p = { x: p.x + dx, y: p.y + dy };
  }
  const ty = Math.max(-TAB_OFF, Math.min(TAB_OFF, low - TAB_R - p.y));
  const tx = dir * Math.sqrt(TAB_OFF * TAB_OFF - ty * ty);
  tab.body.setTranslation({ x: p.x + tx, y: p.y + ty }, true);
  tab.body.setRotation(Math.atan2(ty, tx), true);
}

/** The string is pulled: taut, with its ring held, tied, tacked or hooked, and pulled apart. */
function pulled(game: Game, e: Entity) {
  const cone = e.parts[0], tab = e.parts[N + 1], rope = e.parts.slice(1, N + 1);
  if (rope.some((p) => p.removed)) return false; // cut: nothing pulls the cap any more
  const a = game.localToWorld(cone, ANCHOR), t = tab.body.translation();
  if (dist(a, t) < TAUT * L) { e.rt.finger = e.rt.pull = undefined; return false; }
  const stringHeld = game.held === tab || rope.includes(game.held as Part);
  if (!stringHeld) e.rt.finger = e.rt.pull = undefined;
  const anchored = stringHeld || !!e.state.tie || game.pins.some((q) => q.entity === e && q.part !== cone) || hooked(game, e);
  if (!anchored) return false;
  // Velocity of the cone where the string leaves it.
  const c = cone.body.translation(), w = cone.body.angvel(), v = cone.body.linvel();
  const va = { x: v.x - w * (a.y - c.y), y: v.y + w * (a.x - c.x) }, vt = tab.body.linvel();
  const l = dist(a, t), u = { x: (a.x - t.x) / l, y: (a.y - t.y) / l };
  const apart = (va.x - vt.x) * u.x + (va.y - vt.y) * u.y, dragged = -(va.x * u.x + va.y * u.y);
  if (stringHeld) {
    // How far the finger has moved away from the cone along the taut string.
    const f = finger(game, game.held!), last = e.rt.finger as Vec | undefined;
    e.rt.finger = f;
    if (f && last) e.rt.pull = (e.rt.pull ?? 0) + Math.max(0, -((f.x - last.x) * u.x + (f.y - last.y) * u.y));
    return apart > FINGER_JERK || (e.rt.pull ?? 0) > FINGER_PAST;
  }
  return apart > JERK || dragged > DRAG;
}

/** Where the finger holding `p` is: the kinematic body the drag joint ties it to (null without one). */
function finger(game: Game, p: Part): Vec | null {
  let at: Vec | null = null;
  game.world.impulseJoints.forEachJointHandleAttachedToRigidBody(p.body.handle, (h) => {
    const j = game.world.impulseJoints.get(h);
    const o = j && (j.body1().handle === p.body.handle ? j.body2() : j.body1());
    if (o && o.isKinematic()) at = { ...o.translation() };
  });
  return at;
}

/** Something holds the ring: a rubber band end hooked on it, the fishing hook. */
function hooked(game: Game, e: Entity) {
  // Held by its ring on something else's joint (the fishing hook).
  let held = false;
  game.world.impulseJoints.forEachJointHandleAttachedToRigidBody(e.parts[N + 1].body.handle, (h) => {
    const j = game.world.getImpulseJoint(h);
    for (const b of j ? [j.body1(), j.body2()] : []) if ((b.userData as { entity?: Entity } | undefined)?.entity && (b.userData as { entity: Entity }).entity !== e) held = true;
  });
  if (held) return true;
  for (const o of game.entities.values()) {
    if (o.def.kind !== 'rubberband' || o.state.snapped) continue;
    if ((o.state.ends as (Tie | null)[]).some((h) => h && h.e === e.id && h.part === N + 1)) return true;
  }
  return false;
}

/** A mousetrap snapping on the popper or its string (its bar may already have cut the string). */
function trapSnap(game: Game, e: Entity) {
  const alive = e.parts.filter((p) => !p.removed).length, cut = alive < (e.rt.alive ?? alive);
  e.rt.alive = alive;
  for (const o of game.entities.values()) {
    if (o.def.kind !== 'mousetrap' || !(o.state.snapT > 0) || o.parts[1].removed) continue;
    const bar = o.parts[1], b0 = bar.body.translation(), b1 = game.localToWorld(bar, { x: 0, y: -0.625 });
    if (cut && dist(b0, e.parts[0].body.translation()) < 2) return true;
    for (const p of e.parts) if (!p.removed && segDist(p.body.translation(), b0, b1) < 0.3) return true;
  }
  return false;
}

function segDist(p: Vec, a: Vec, b: Vec) {
  const dx = b.x - a.x, dy = b.y - a.y, l2 = dx * dx + dy * dy;
  const t = l2 ? Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / l2)) : 0;
  return Math.hypot(p.x - a.x - t * dx, p.y - a.y - t * dy);
}

function fire(game: Game, e: Entity) {
  const s = e.state, cone = e.parts[0];
  s.spent = true;
  s.burst = BURST;
  const m = game.localToWorld(cone, MOUTH), d = rot(cone.body.rotation(), { x: 1, y: 0 });
  sfx('bang', { ...m, strength: 0.6, pitch: 1.9 });
  sfx('pop', { ...m, pitch: 1.3 });
  game.fx('bang', m.x, m.y);
  // Recoil: the light cone hops back.
  const k = cone.body.mass() * 3;
  cone.body.applyImpulse({ x: -d.x * k, y: -d.y * k - k * 0.3 }, true);
  // Confetti is visual only (the push is the wind), so Math.random.
  const bits = e.rt.bits as Bit[];
  for (let i = 0; i < 45; i++) {
    const sp = 3 + Math.random() * 6, a = (Math.random() - 0.5) * 0.9;
    const dx = d.x * Math.cos(a) - d.y * Math.sin(a), dy = d.x * Math.sin(a) + d.y * Math.cos(a);
    bits.push({ x: m.x, y: m.y, vx: dx * sp, vy: dy * sp, a: Math.random() * 6, w: (Math.random() - 0.5) * 20, c: CONFETTI[i % CONFETTI.length], age: 0, rest: false });
  }
  e.rt.confT = game.time;
}

/** Confetti flutters down and lies on the floor a while (frame-time based, freezes when paused). */
function drawConfetti(game: Game, e: Entity) {
  const g = e.rt.conf as Graphics, bits = e.rt.bits as Bit[];
  const dt = Math.min(0.1, Math.max(0, game.time - (e.rt.confT ?? game.time)));
  e.rt.confT = game.time;
  g.clear();
  if (!bits.length) return;
  const LIFE = 5;
  for (const b of bits) {
    b.age += dt;
    if (!b.rest) {
      const k = Math.exp(-3 * dt);
      b.vx *= k; b.vy = b.vy * k + 8 * dt;
      if (b.vy > 0.9) b.vy = 0.9;
      b.x += (b.vx + Math.sin(b.age * 7 + b.a) * 0.3) * dt;
      b.y += b.vy * dt;
      b.a += b.w * dt;
      if (b.y > -0.02) { b.y = -0.02; b.rest = true; }
    }
    const alpha = Math.min(1, (LIFE - b.age) / 1);
    if (alpha <= 0) continue;
    const ca = Math.cos(b.a), sa = Math.sin(b.a), hw = 0.04, hh = 0.022 * Math.abs(Math.cos(b.age * 9 + b.a)) + 0.006;
    g.poly([b.x - ca * hw + sa * hh, b.y - sa * hw - ca * hh, b.x + ca * hw + sa * hh, b.y + sa * hw - ca * hh,
      b.x + ca * hw - sa * hh, b.y + sa * hw + ca * hh, b.x - ca * hw - sa * hh, b.y - sa * hw + ca * hh]).fill({ color: b.c, alpha });
  }
  e.rt.bits = bits.filter((b) => b.age < LIFE);
}

/** The ring let go on another object ties on there. */
function tieNear(game: Game, e: Entity) {
  const tab = e.parts[N + 1], t = tab.body.translation();
  if (game.pins.some((q) => q.part === tab)) return;
  const o = game.nearest(t, (oe, part) => oe !== e && part.tag !== 'rope');
  if (!o || o.dist > TAB_R + TIE_R) return;
  const l = game.worldToLocal(o.part, o.inside ? t : o.point);
  const h: Tie = { e: o.entity.id, part: o.entity.parts.indexOf(o.part), lx: l.x, ly: l.y };
  e.state.tie = h;
  tie(game, e, h);
  sfx('click', { ...t, pitch: 1.3 });
}

function tie(game: Game, e: Entity, h: Tie) {
  const o = game.entities.get(h.e)?.parts[h.part];
  if (!o || o.removed) { e.state.tie = null; return; }
  e.rt.tieJoint = game.joint(RAPIER.JointData.revolute({ x: 0, y: 0 }, { x: h.lx, y: h.ly }), e.parts[N + 1].body, o.body);
}

function untie(game: Game, e: Entity) {
  const j = e.rt.tieJoint as RAPIER.ImpulseJoint | undefined;
  if (j && game.world.getImpulseJoint(j.handle)) game.world.removeImpulseJoint(j, true);
  e.rt.tieJoint = undefined;
  e.state.tie = null;
}

