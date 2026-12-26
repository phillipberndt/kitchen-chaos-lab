// Yo-yo: a wooden spool on its own string, with a finger loop at the end. Hanging from its loop
// (a tack through it, tied on by letting the loop go on something, a plunger say, or held by a
// finger) it spins down its string and climbs back up, again and again, each time less high, then
// hangs at the bottom still spinning a while. It is a weight on a string: it swings, and knocks
// over what it swings into (a domino). Pulled away by its spool it pays string out, so let go
// beside its tack it swings down from there (a tack through the spool goes through the loop
// instead). A tap tugs a hanging one back up. Spinning into the
// floor it shoots off rolling, and rolling along the floor it pays its string out. A flame burns the
// string through. Wood: it burns.
//
// The string is not a chain of segments: it is a rope joint from loop to spool as long as the
// string paid out (state.len), which the spin changes (state.vs: units/s paid out).
import RAPIER from '@dimforge/rapier2d-deterministic-compat';
import { Graphics } from 'pixi.js';
import { Entity, Game, GRAVITY, OBJ_GROUPS, Part, register, Vec } from '../game';
import { heatAt } from '../systems';
import { sfx } from '../sound';
import { partView } from '../view';

/** Spool and loop radius; the axle the string winds on (sets the spin). */
const R = 0.26, LOOP_R = 0.1, AXLE = 0.12;
/** String paid out, loop centre to spool centre: wound up, and all of it. */
const MIN = R + 0.14, MAX = 2.4;
/** Hanging, it runs down its string at this share of gravity (its spin takes the rest). */
const FALL = 0.35;
/** At the bottom it climbs back with this share of its speed, unless slower than CATCH (units/s): then it stays down. */
const KEEP = 0.7, CATCH = 1.2;
/** The string counts as taut this close to its length; the spin dies down by this share per second. */
const TAUT = 0.03, SPIN_DECAY = 0.4;
/** Spinning slower than this (rad/s), it stops. */
const SPIN_STOP = 0.05;
/** The loop ties on to an object this close; heat (°C above ambient) at the string that burns it through. */
const TIE_R = LOOP_R + 0.15, BURN_HEAT = 150;

register({
  kind: 'yoyo',
  gives: ['swing', 'roll', 'push'],
  takes: ['string', 'pin', 'fire'],
  material: { floats: true, flammable: { ignite: 300, burnTime: 5 }, heatRate: 0.4, sound: 'wood' },

  create(game, e, x, y) {
    const s = e.state;
    s.len ??= MIN;
    s.vs ??= 0;
    s.spin ??= 0;
    s.dir ??= 1;
    s.cut ??= false;
    s.tie ??= null;
    const ball = (r: number, d: number) => RAPIER.ColliderDesc.ball(r).setDensity(d).setFriction(0.9).setRestitution(0.3).setCollisionGroups(OBJ_GROUPS);
    const spool = game.addPart(e, x, y, 0, [ball(R, 2.4)], partView('yoyo', 0.56, 0.56));
    const loop = game.addPart(e, x, y - MIN, 0, [ball(LOOP_R, 4)], partView('yoyo_loop', 0.24, 0.24), 'lever');
    const g = new Graphics();
    e.view.addChild(g);
    e.view.sortableChildren = true;
    spool.view.zIndex = 1;
    loop.view.zIndex = 2;
    e.rt.g = g;
    if (!s.cut) e.rt.joint = game.joint(RAPIER.JointData.rope(s.len, { x: 0, y: 0 }, { x: 0, y: 0 }), loop.body, spool.body);
  },

  restoreLinks(game, e) { if (e.state.tie) tie(game, e, e.parts[1]); },

  strokeCut(game, e, old, pieceOf) { tieCut(game, e, e.parts[1], old, pieceOf); },

  update(game, e, dt) {
    const s = e.state, [spool, loop] = e.parts;
    if (spool.removed || loop.removed) return;
    // Its spool pulled out on its own while paused: let go as while building.
    if (e.rt.pulled && game.held !== spool) this.released!(game, e);
    // Hidden guide: a tack through the spool goes through the loop instead (it hangs by its string).
    const through = game.pins.find((q) => q.part === spool);
    if (through && !game.pins.some((q) => q.part === loop) && game.held !== spool) {
      game.removePin(through);
      game.pinAt(e, loop, { x: 0, y: 0 }, { ...loop.body.translation() });
    }
    tieEnd(game, e, loop, game.held === loop, TIE_R);
    e.rt.hanging = false;
    if (s.cut) return;
    const a = loop.body.translation(), c = spool.body.translation(), d = Math.hypot(c.x - a.x, c.y - a.y), uy = (c.y - a.y) / Math.max(d, 1e-4);
    for (const k of [0.25, 0.5, 0.75]) {
      if (heatAt(game, a.x + (c.x - a.x) * k, a.y + (c.y - a.y) * k) > BURN_HEAT) { burnThrough(game, e); return; }
    }
    // Pulled out by the spool: the string pays out (or winds back) to where the finger has it.
    if (game.held === spool) { setLen(game, e, Math.max(MIN, Math.min(MAX, d))); s.vs = 0; return; }
    const anchored = !!s.tie || game.held === loop || game.pins.some((q) => q.part === loop);
    // On something (the floor too, which game.touching leaves out).
    let touching = false;
    const col = spool.body.collider(0);
    game.world.contactPairsWith(col, (o) => game.world.contactPair(col, o, (m) => { if (m.numContacts() > 0 && game.info(o)?.entity !== e) touching = true; }));
    if (anchored && uy > 0.2 && (d > s.len - TAUT || s.vs !== 0)) {
      // Hanging: it runs down its string, spinning, and back up it (thrown up slack by a fast climb, it winds on).
      e.rt.hanging = true;
      const was = s.vs;
      s.vs += FALL * GRAVITY * uy * dt;
      // Over the top of a climb it falls again unwinding the other way round.
      if (was < 0 && s.vs >= 0) s.dir = -s.dir;
      let len = s.len + s.vs * dt;
      if (len >= MAX) {
        len = MAX;
        if (s.vs > CATCH) {
          s.spin = s.vs / AXLE;
          s.vs = -s.vs * KEEP;
          sfx('clack', { ...c, strength: 0.3, pitch: 1.4 });
        } else {
          // Just got down: it hangs there spinning (only once: then the spin dies down).
          if (s.len < MAX) s.spin = Math.max(s.spin, s.vs / AXLE);
          s.vs = 0;
        }
      } else if (len <= MIN && s.vs < 0) {
        len = MIN;
        s.vs = -s.vs * 0.3;
        s.dir = -s.dir;
        sfx('clack', { ...c, strength: 0.4, pitch: 1.1 });
      }
      setLen(game, e, len);
      // Spinning as it runs (off the floor: on it, the spin rolls it along).
      // (Spun down, it is left alone, so it can go to sleep.)
      const w = s.dir * (s.vs ? Math.abs(s.vs) / AXLE : s.spin);
      if (!touching && (w !== 0 || spool.body.angvel() !== 0)) spool.body.setAngvel(w, true);
    } else {
      s.vs = 0;
      // Rolling along the floor away from its loop it pays its string out.
      const w = spool.body.angvel(), ux = (c.x - a.x) / Math.max(d, 1e-4);
      if (touching && w * ux > 0 && d > s.len - TAUT && s.len < MAX) setLen(game, e, Math.min(MAX, s.len + Math.abs(w) * R * dt));
    }
    s.spin = s.spin > SPIN_STOP ? s.spin * Math.exp(-SPIN_DECAY * dt) : 0;
  },

  /** Not idle while its spin dies down (it spins on, hanging; on the floor, it keeps it for later). */
  idle: (game, e) => e.state.cut || e.state.spin === 0,

  // Let go while building with its loop on something: tied on there. Its spool pulled out on its
  // own: the string pays out (or winds back) to where it was let go.
  released(game, e) {
    const [spool, loop] = e.parts;
    if (e.rt.pulled && !e.state.cut && !spool.removed && !loop.removed) {
      const a = loop.body.translation(), c = spool.body.translation(), d = Math.hypot(c.x - a.x, c.y - a.y);
      if (d > MAX) spool.body.setTranslation({ x: a.x + ((c.x - a.x) * MAX) / d, y: a.y + ((c.y - a.y) * MAX) / d }, true);
      setLen(game, e, Math.max(MIN, Math.min(MAX, d)));
    }
    e.rt.pulled = false;
    tieNear(game, e, loop, TIE_R);
  },

  // Grabbed by its loop, it comes untied (also while building, where update() doesn't run).
  grabbed(game, e, part) {
    if (part === e.parts[1]) untie(game, e);
    e.rt.pulled = (game.building || game.paused) && part === e.parts[0] && hangs(game, e);
  },

  // While building or paused, its spool taken with the loop tacked or tied on comes out on its own.
  dragsAlone(game, e, part) { return part === e.parts[0] && hangs(game, e); },

  // A tap on a hanging yo-yo tugs it: back up to the top (and down again).
  poke(game, e) {
    const s = e.state;
    if (!e.rt.hanging) return false;
    s.vs = s.len - MIN < 0.2 ? 3 : -Math.sqrt(2 * FALL * GRAVITY * (s.len - MIN));
    sfx('whoosh', { ...e.parts[0].body.translation(), strength: 0.3, pitch: 1.6 });
    return true;
  },

  render(game, e) {
    const g = e.rt.g as Graphics, s = e.state, [spool, loop] = e.parts;
    g.clear();
    if (spool.removed || loop.removed) return;
    const a = loop.body.translation(), c = spool.body.translation();
    const lines: Vec[][] = [];
    if (s.cut) {
      // A short end dangles from the loop and from the spool.
      lines.push([a, { x: a.x + 0.04, y: a.y + 0.25 }], [c, { x: c.x - 0.05, y: c.y - R - 0.15 }]);
    } else {
      const d = Math.hypot(c.x - a.x, c.y - a.y), slack = Math.max(0, s.len - d);
      if (slack < 0.02) lines.push([a, c]);
      else {
        // Slack string sags between the loop and the spool.
        const sag = Math.min(1.2, Math.sqrt(slack * s.len) * 0.5), m = { x: (a.x + c.x) / 2, y: (a.y + c.y) / 2 + sag * 2 }, pts: Vec[] = [];
        for (let i = 0; i <= 10; i++) {
          const t = i / 10, u = 1 - t;
          pts.push({ x: u * u * a.x + 2 * u * t * m.x + t * t * c.x, y: u * u * a.y + 2 * u * t * m.y + t * t * c.y });
        }
        lines.push(pts);
      }
    }
    for (const [w, col] of [[0.07, 0x2b2118], [0.035, 0xfff4e6]] as const) {
      for (const l of lines) {
        g.moveTo(l[0].x, l[0].y);
        for (const p of l.slice(1)) g.lineTo(p.x, p.y);
      }
      g.stroke({ width: w, color: col, cap: 'round', join: 'round' });
    }
    void game;
  },
});

/** Its loop is tacked or tied on to something. */
function hangs(game: Game, e: Entity) {
  return !!e.state.tie || game.pins.some((q) => q.part === e.parts[1]);
}

/** Pays the string out (or winds it in) to `len`: the rope joint's length. */
function setLen(game: Game, e: Entity, len: number) {
  // Unchanged: nothing to wake (a yo-yo hanging still goes to sleep).
  if (len === e.state.len) return;
  e.state.len = len;
  const j = e.rt.joint as RAPIER.ImpulseJoint | undefined;
  if (!j || !game.world.getImpulseJoint(j.handle)) return;
  // Rapier's JS RopeImpulseJoint has no setLimits(); a rope's length is its LinX limit.
  (game.world.impulseJoints as any).raw.jointSetLimits(j.handle, RAPIER.JointAxis.LinX, 0, len);
  j.body1().wakeUp();
  j.body2().wakeUp();
}

function burnThrough(game: Game, e: Entity) {
  const j = e.rt.joint as RAPIER.ImpulseJoint | undefined;
  if (j && game.world.getImpulseJoint(j.handle)) game.world.removeImpulseJoint(j, true);
  e.rt.joint = undefined;
  e.state.cut = true;
  const c = e.parts[0].body.translation();
  sfx('snap', { ...c, strength: 0.3, pitch: 1.6 });
}

// --- string ends that tie on (the yo-yo's loop, the kite's string end) ---------------------------

/** What a string end is tied to (e.state.tie): part `part` of entity `e`, at (lx, ly) on it. */
export interface Tie { e: number; part: number; lx: number; ly: number }

/**
 * One step of a string end that ties on: grabbing it unties it; let go on (or within `r` of)
 * another object it ties on there; it comes loose when what it was tied to is gone.
 */
export function tieEnd(game: Game, e: Entity, end: Part, held: boolean, r: number) {
  if (held && e.state.tie) untie(game, e);
  if (e.rt.endHeld && !held) tieNear(game, e, end, r);
  e.rt.endHeld = held;
  const h = e.state.tie as Tie | null, o = h && game.entities.get(h.e)?.parts[h.part];
  if (h && (!o || o.removed || end.removed)) untie(game, e);
}

/** The end ties on to the object nearest it (before a drawing it lies on), if within `r` and not tacked. */
export function tieNear(game: Game, e: Entity, end: Part, r: number) {
  if (end.removed || e.state.tie || game.pins.some((q) => q.part === end)) return;
  const t = end.body.translation();
  const near = (strokes: boolean) => game.nearest(t, (oe, part) => oe !== e && part.tag !== 'rope' && (oe.def.kind === 'stroke') === strokes);
  let o = near(false);
  if (!o || o.dist > r) o = near(true);
  if (!o || o.dist > r) return;
  const l = game.worldToLocal(o.part, o.inside ? t : o.point);
  e.state.tie = { e: o.entity.id, part: o.entity.parts.indexOf(o.part), lx: l.x, ly: l.y } as Tie;
  tie(game, e, end);
  sfx('click', { ...t, pitch: 1.3 });
}

/** Joins the end to what e.state.tie names (or forgets the tie, when that is gone). */
export function tie(game: Game, e: Entity, end: Part) {
  const h = e.state.tie as Tie, o = game.entities.get(h.e)?.parts[h.part];
  if (!o || o.removed || end.removed) { e.state.tie = null; return; }
  e.rt.tieJoint = game.joint(RAPIER.JointData.revolute({ x: 0, y: 0 }, { x: h.lx, y: h.ly }), end.body, o.body);
}

/** ObjectDef.strokeCut for a string end that ties on: tied to drawing `old`, it stays tied to the piece there. */
export function tieCut(game: Game, e: Entity, end: Part, old: Entity, pieceOf: (local: Vec) => Entity | null) {
  const h = e.state.tie as Tie | null;
  if (!h || h.e !== old.id) return;
  untie(game, e);
  const q = pieceOf({ x: h.lx, y: h.ly });
  if (!q) return;
  e.state.tie = { ...h, e: q.id, part: 0 } as Tie;
  tie(game, e, end);
}

/** The end comes loose from what it is tied to. */
export function untie(game: Game, e: Entity) {
  const j = e.rt.tieJoint as RAPIER.ImpulseJoint | undefined;
  if (j && game.world.getImpulseJoint(j.handle)) game.world.removeImpulseJoint(j, true);
  e.rt.tieJoint = undefined;
  e.state.tie = null;
}
