// Pulley: a wooden wheel with a rope over it, a basket on the left end and a hook on the right.
// Tack the wheel to the wall and the rope runs over it: put something heavy in the basket (or hang
// it on the hook) and that side goes down while the other goes up. The rising end stops just under
// the wheel with a jolt, so what rides in the basket keeps going and flies out. The wheel turns with
// the rope, and a tacked gear whose teeth touch its rim turns with it: a falling weight drives a
// gear train. The rope burns through over a flame and scissors snip it: both ends fall. In a fire
// the whole thing burns.
// Hidden guides: let go in mid-air, the wheel hangs still a moment for a tack; a tack anywhere near
// its middle goes into the centre; something let go above the basket drops straight in; something
// let go near the hook hangs on it (pick it up to take it off again); carried things pass through
// the basket and the hook rather than knocking them away.
//
// The rope is not a chain of segments (a heavy sandbag on a light chain stretches it and makes it
// shake): each side is a constraint between the wheel and its end, solved with the gears in
// drivetrain(). state.x is how much rope has run over to the hook's side.
import RAPIER from '@dimforge/rapier2d-deterministic-compat';
import { Graphics } from 'pixi.js';
import { Entity, Game, GRAVITY, OBJ_GROUPS, Part, register, STEP, Vec, wrap } from '../game';
import { heatAt } from '../systems';
import { hum, sfx } from '../sound';
import { partView } from '../view';
import { placeUpright } from '../assists';
import { axle, centreTack, drivetrain, holdInAir, inMidAir, noContacts, nudge, pullIntoMesh, setSpin, setVel, Wheel } from './gear';

/** Wheel radius (where the rope runs), its rim (where gears mesh), rope on each side when even, and the shortest a side gets. */
const R = 0.4, RIM = 0.45, HALF = 1.8, SHORT = 0.75;
/** The most rope that can run over to one side. */
const XMAX = HALF - SHORT;
/** The basket's inside bottom, in its own frame. */
const BASKET_FLOOR = 0.1;
/** Where the rope ties on: the basket's handle top and the hook's eye; the hook's catch point. */
const BASKET_TIE = { x: 0, y: -0.42 }, HOOK_TIE = { x: 0, y: -0.26 }, HOOK_TIP = { x: 0.026, y: 0.182 };
/** Share of rope stretch taken out per step, rising to all of it at STRETCHED (so a heavy load doesn't stretch it far). */
const STIFF = 0.25, STRETCHED = 0.04, SLACK = 0.01;
/** Axle friction: spin (rad/s) taken off per second. */
const FRICTION = 1.5;
/** What rides an end that slams to a stop goes on this much faster. */
const JOLT = 2, JOLT_MASS = 1.5;
/** Share per second of an end's swing taken out. */
const SWING_DRAG = 3;
/** Seconds over which the rope slows to a stop at the end of its run. */
const BRAKE = 0.1;
/** Still this long (moving less than REST_MOVE per step, turning slower than REST_SPIN), it falls asleep. */
const REST_TIME = 1, REST_MOVE = 2e-4, REST_SPIN = 0.05;
/** Mass of each end, empty. */
const END_MASS = 1;
/** Let go this close to the hook's catch point, a thing hangs on it. */
const HOOK_REACH = 0.7;
/** Heat (°C above ambient) that burns the rope, and for how long. */
const BURN_HEAT = 150, BURN_TIME = 1.2;

interface Hung { e: number; part: number; lx: number; ly: number }

register({
  kind: 'pulley',
  gives: ['lift', 'spin'],
  takes: ['weight', 'pin', 'fire', 'cut'],
  material: { flammable: { ignite: 330, burnTime: 10 }, heatRate: 0.4, sound: 'wood' },

  create(game, e, x, y) {
    e.state.x ??= 0;
    e.state.cut ??= false;
    e.state.hung ??= null;
    const wheel = game.addPart(e, x, y, 0, [RAPIER.ColliderDesc.ball(R + 0.02).setDensity(2).setFriction(0.8).setCollisionGroups(OBJ_GROUPS)],
      partView('pulley_wheel', 0.94, 0.94));
    wheel.body.setAngularDamping(0.6);
    const box = (hx: number, hy: number, cx: number, cy: number) =>
      RAPIER.ColliderDesc.cuboid(hx, hy).setTranslation(cx, cy).setDensity(1.5).setFriction(0.8).setCollisionGroups(OBJ_GROUPS);
    // Hanging from the wheel, the rope just taut.
    const basket = game.addPart(e, x - R, y + HALF - 0.05 - BASKET_TIE.y, 0, [box(0.5, 0.045, 0, 0.2), box(0.035, 0.2, -0.47, 0.02), box(0.035, 0.2, 0.47, 0.02)],
      partView('pulley_basket', 1.08, 0.7, 0, -0.09), 'basket');
    const hook = game.addPart(e, x + R, y + HALF - 0.05 - HOOK_TIE.y, 0, [box(0.039, 0.208, -0.065, -0.052), box(0.104, 0.039, 0, 0.221), box(0.0325, 0.065, 0.078, 0.143)],
      partView('pulley_hook', 0.39, 0.65, 0, -0.026), 'hook');
    // Both ends weigh END_MASS, so empty they balance, and a sandbag is only a few times either
    // (much lighter ends give way under a load, and things bounce in the basket).
    basket.body.setAdditionalMass(Math.max(0, END_MASS - basket.body.mass()), true);
    hook.body.setAdditionalMass(Math.max(0, END_MASS - hook.body.mass()), true);
    // The two ends pass each other without catching.
    noContacts(game, basket.body, hook.body);
    for (const q of [basket, hook]) { q.body.setAngularDamping(1); q.body.setLinearDamping(0.2); }
    const g = new Graphics();
    e.view.addChild(g);
    e.view.sortableChildren = true;
    // The rope runs over the wheel's rim, in front of it.
    wheel.view.zIndex = 1;
    g.zIndex = 2;
    e.rt.g = g;
    e.rt.wheel = { part: wheel, r: RIM } as Wheel;
    e.rt.rope = (game: Game, first: boolean) => solveRope(game, e, first);
    e.rt.burnT = 0;
  },

  restoreLinks(game, e) { if (e.state.hung) hang(game, e, e.state.hung); },

  // Loose cardboard on the hook, sawn apart: the piece at the hook stays on it.
  strokeCut(game, e, old, pieceOf) {
    const h = e.state.hung as Hung | null;
    if (!h || h.e !== old.id) return;
    unhang(game, e);
    const q = pieceOf({ x: h.lx, y: h.ly });
    if (q) { e.state.hung = { ...h, e: q.id, part: 0 }; hang(game, e, e.state.hung); }
  },

  update(game, e, dt) {
    const [wheel, basket, hook] = e.parts;
    if (wheel.removed) return;
    holdInAir(game, e, wheel);
    if (centreTack(game, e, wheel)) pullIntoMesh(game, e, wheel);
    // Loose on the floor it rolls to a stop (tethered to its ends, it would roll to and fro).
    wheel.body.setAngularDamping(axle(game, wheel) ? 0.6 : 4);
    // Rope run over: follows the wheel's turn.
    const a = wheel.body.rotation(), da = axle(game, wheel) ? a - (e.rt.lastA ?? a) : 0;
    e.rt.lastA = a;
    e.state.x = Math.max(-XMAX, Math.min(XMAX, e.state.x + wrap(da) * R));
    // Picked up off the hook.
    const h = e.state.hung as Hung | null, he = h && game.entities.get(h.e);
    if (h && (!he || he.parts[h.part]?.removed || hook.removed || (game.held && he.parts.includes(game.held)))) unhang(game, e);
    if (!e.state.cut && !basket.removed && !hook.removed) { burn(game, e, dt); snipped(game, e); }
    // Hidden guide: something carried to the basket or the hook passes through them instead of
    // knocking the light ends away (once let go, the guides in catchRelease put it in or on).
    const held = game.held && (game.held.body.userData as { entity: Entity }).entity;
    if (held && held !== e) {
      let hit = false;
      for (const q of [basket, hook]) if (!q.removed) game.touching(q, ({ entity }) => { if (entity === held) hit = true; });
      if (hit) game.ghost(held);
    }
    rest(game, e, dt);
    drivetrain(game);
    joltOff(game, e);
    const w = Math.abs(wheel.body.angvel());
    if (w > 2 && axle(game, wheel)) hum(`pulley:${e.id}`, 'whirr', { ...wheel.body.translation(), strength: Math.min(0.3, w / 40), pitch: 0.5 });
  },

  /** Not idle while its wheel hangs still in mid-air (holdInAir), nor while a flame's burn on its rope builds or wears off. */
  idle: (_game, e) => e.rt.holdUntil === undefined && (e.state.cut || !e.rt.burnT),

  released(game, e) { return inMidAir(game, e, e.parts[0]); },

  catchRelease(game, e, other) {
    const [wheel, basket, hook] = e.parts;
    if (wheel.removed || other.def.appliance) return false;
    const main = other.parts.find((q) => !q.removed);
    if (!main) return false;
    // Over the basket's opening, it is meant for the basket even when the hook is close.
    const lb = basket.removed ? null : game.worldToLocal(basket, main.body.translation());
    const intoBasket = !!lb && Math.abs(lb.x) < 0.6 && lb.y < 0.6 && lb.y > -2;
    if (!hook.removed && !e.state.hung && !intoBasket) {
      const tip = game.localToWorld(hook, HOOK_TIP);
      const h = other.def.hangAt, at = h && game.localToWorld(main, h);
      const n = at ? { part: main, point: at, dist: Math.hypot(at.x - tip.x, at.y - tip.y) } : game.nearest(tip, (oe, q) => oe === other && q.tag !== 'rope');
      if (n && n.dist < HOOK_REACH) {
        // Hung by the point nearest the hook, moved onto the hook's catch point.
        const shift = { x: tip.x - n.point.x, y: tip.y - n.point.y + 0.02 };
        for (const q of other.parts) {
          if (q.removed) continue;
          const t = q.body.translation();
          q.body.setTranslation({ x: t.x + shift.x, y: t.y + shift.y }, true);
          q.body.setLinvel(hook.body.linvel(), true);
          q.body.setAngvel(0, true);
          game.resetMotion(q);
        }
        game.world.propagateModifiedBodyPositionsToColliders();
        const l = game.worldToLocal(n.part, tip);
        const hg: Hung = { e: other.id, part: other.parts.indexOf(n.part), lx: l.x, ly: l.y };
        e.state.hung = hg;
        hang(game, e, hg);
        sfx('click', { ...tip, pitch: 1.1 });
        return true;
      }
    }
    if (!basket.removed) {
      const l = game.worldToLocal(basket, main.body.translation());
      if (intoBasket || (Math.abs(l.x) < 0.75 && l.y < 0.6 && l.y > -1.3)) {
        // Close above (or carried into it): goes right in, in the middle, onto the bottom (a basket
        // near the top of its run sits close under the wheel, which a drop from above would hit).
        placeUpright(game, other, basket, game.localToWorld(basket, { x: 0, y: BASKET_FLOOR - below(other, main) }));
        // Carried through the basket it was passing through objects: solid at once, or it would drop through the bottom.
        game.unghost(other);
      } else if (Math.abs(l.x) < 0.75 && l.y < 0 && l.y > -2.5) {
        // Higher up: it drops straight down over the middle.
        const to = game.localToWorld(basket, { x: 0, y: l.y }), mt = main.body.translation(), v = basket.body.linvel();
        for (const q of other.parts) {
          if (q.removed) continue;
          const qt = q.body.translation();
          q.body.setTranslation({ x: qt.x + to.x - mt.x, y: qt.y }, true);
          q.body.setLinvel({ x: v.x, y: Math.max(0, q.body.linvel().y) }, true);
        }
        game.world.propagateModifiedBodyPositionsToColliders();
      }
    }
    return false;
  },

  render(game, e) {
    const [wheel, basket, hook] = e.parts, g = e.rt.g as Graphics;
    g.clear();
    if (wheel.removed) return;
    const c = wheel.body.translation();
    const lines: Vec[][] = [];
    if (e.state.cut) {
      // Two short ends dangle from what they were tied to.
      for (const [q, tie] of [[basket, BASKET_TIE], [hook, HOOK_TIE]] as const) {
        if (q.removed) continue;
        const a = game.localToWorld(q, tie);
        lines.push([a, { x: a.x + 0.06, y: a.y - 0.18 }, { x: a.x + 0.12, y: a.y - 0.3 }]);
      }
    } else {
      const ends = sides(game, e);
      const arc: Vec[] = [];
      for (let i = 0; i <= 12; i++) { const t = Math.PI + (i / 12) * Math.PI; arc.push({ x: c.x + Math.cos(t) * R, y: c.y + Math.sin(t) * R }); }
      const run = (s: (typeof ends)[number]) => {
        if (!s) return [];
        const slack = Math.max(0, s.rope - s.len);
        if (slack < 0.02) return [s.top, s.at];
        // Slack rope sags between the wheel and its end.
        const sag = Math.min(1.2, Math.sqrt(slack * s.rope) * 0.5), pts: Vec[] = [];
        const m = { x: (s.top.x + s.at.x) / 2, y: (s.top.y + s.at.y) / 2 + sag * 2 };
        for (let i = 0; i <= 10; i++) {
          const t = i / 10, u = 1 - t;
          pts.push({ x: u * u * s.top.x + 2 * u * t * m.x + t * t * s.at.x, y: u * u * s.top.y + 2 * u * t * m.y + t * t * s.at.y });
        }
        return pts;
      };
      lines.push([...run(ends[0]).reverse(), ...arc, ...run(ends[1])]);
    }
    for (const [w, col] of [[0.1, 0x2b2118], [0.05, 0xfff4e6]] as const) {
      for (const l of lines) {
        if (l.length < 2) continue;
        g.moveTo(l[0].x, l[0].y);
        for (const p of l.slice(1)) g.lineTo(p.x, p.y);
      }
      g.stroke({ width: w, color: col, cap: 'round', join: 'round' });
    }
  },
});

interface Side { q: Part; sign: number; top: Vec; at: Vec; len: number; u: Vec; rope: number }

/** The two rope sides: basket (left, sign -1) and hook (right, sign +1), as they are now. */
function sides(game: Game, e: Entity): (Side | null)[] {
  const [wheel, basket, hook] = e.parts, c = wheel.body.translation();
  return ([[basket, BASKET_TIE, -1], [hook, HOOK_TIE, 1]] as const).map(([q, tie, sign]) => {
    if (q.removed) return null;
    const top = { x: c.x + sign * R, y: c.y }, at = game.localToWorld(q, tie);
    const dx = at.x - top.x, dy = at.y - top.y, len = Math.max(1e-4, Math.hypot(dx, dy));
    return { q, sign, top, at, len, u: { x: dx / len, y: dy / len }, rope: HALF + sign * e.state.x };
  });
}

/** Share of a stretch C taken out per step. */
const stiff = (C: number) => STIFF + (1 - STIFF) * Math.min(1, Math.max(0, C - SLACK) / STRETCHED);

/**
 * One round of the rope: each side keeps its end within its length (it only pulls) and no closer
 * than SHORT to the wheel (the end stops there), and the wheel turns with the rope it feeds out.
 */
function solveRope(game: Game, e: Entity, first: boolean) {
  const wheel = e.parts[0];
  if (e.state.cut || wheel.removed) return;
  const W = wheel.body, dyn = W.isDynamic();
  // Only a tacked wheel turns with the rope; loose (rolling on the floor, carried) the rope just
  // slides over it, so each side is a tether of its length.
  const onAxle = !!axle(game, wheel);
  const iw = dyn && onAxle ? 1 / Math.max(W.principalInertia(), 1e-4) : 0;
  const mw = dyn && !game.pins.some((p) => p.part === wheel) ? 1 / W.mass() : 0;
  // A little friction in the axle, so an even load stays where it is instead of creeping.
  if (first && iw) { const w = W.angvel(); setSpin(W, w - Math.sign(w) * Math.min(Math.abs(w), FRICTION * STEP)); }
  for (const s of sides(game, e)) {
    if (!s) continue;
    const B = s.q.body;
    if (!B.isDynamic()) continue;
    const com = B.worldCom(), rx = s.at.x - com.x, ry = s.at.y - com.y, rxu = rx * s.u.y - ry * s.u.x;
    const kEnd = 1 / B.mass() + rxu * rxu / Math.max(B.principalInertia(), 1e-4) + mw;
    // Air drag on the swing (across the rope), so an end carried up with the wheel settles.
    if (first) {
      const v = B.linvel(), along = v.x * s.u.x + v.y * s.u.y;
      const k = 1 - SWING_DRAG * STEP;
      setVel(B, { x: s.u.x * along + (v.x - s.u.x * along) * k, y: s.u.y * along + (v.y - s.u.y * along) * k });
    }
    const rel = () => { const v = B.velocityAtPoint(s.at), vw = W.linvel(); return s.u.x * (v.x - vw.x) + s.u.y * (v.y - vw.y); };
    const push = (l: number) => {
      nudge(B, { x: -l * s.u.x, y: -l * s.u.y }, s.at);
      if (mw) nudge(W, { x: l * s.u.x, y: l * s.u.y });
    };
    // Rope: pulls when the end runs away faster than the wheel feeds rope out. Its pull also
    // takes out what gravity will add in the physics step to the end and to what it carries (on a
    // loose wheel both fall alike), so an end at rest stays at rest and can fall asleep, and a load
    // doesn't stretch the rope; asleep, an end is left as it is unless the wheel turns. (A little
    // slack before the stretch is taken out, so a rope just taut between ends at rest and a loose
    // wheel doesn't keep nudging them; a rope not quite taut lets its end move as far as it is slack.)
    const i = s.sign < 0 ? 0 : 1, load = (e.rt.carried ??= [0, 0]) as number[];
    if (first) load[i] = carried(game, e, s.q);
    const asleep = B.isSleeping(), C = s.len - s.rope;
    const fall = mw || asleep ? 0 : s.u.y * GRAVITY * B.gravityScale() * STEP * (1 + load[i] / B.mass());
    const v = rel() + fall - s.sign * R * W.angvel() + (asleep ? 0 : C < 0 ? C / STEP : stiff(C) * Math.max(0, C - SLACK) / STEP);
    const l = v / (kEnd + R * R * iw);
    if (l > 0) {
      push(l);
      if (iw) setSpin(W, W.angvel() + s.sign * l * R * iw);
    }
    // Stop under the wheel (gravity counted in alike, or the two would fight).
    if (s.len < SHORT + 0.01 && !asleep) {
      const v = rel() + fall, target = STIFF * Math.max(0, SHORT - s.len) / STEP;
      if (v < target) {
        if (first && v < -1.5 && game.time - (e.rt.clack ?? -1) > 0.3) {
          e.rt.clack = game.time;
          sfx('clack', { ...s.at, strength: Math.min(1, -v / 5) });
          // Up and a bit outwards, so it clears the wheel.
          e.rt.jolt = { part: e.parts.indexOf(s.q), v: { x: -s.u.x * -v + s.sign * 0.4 * -v, y: -s.u.y * -v }, at: game.time };
        }
        push((v - target) / kEnd);
      }
    }
  }
  // No more rope than there is: near the end of its run the wheel slows down quickly (a sudden
  // stop would bounce a sandbag out of the basket), and stops when one side is as short as it gets.
  const w = W.angvel(), left = XMAX - Math.sign(w) * e.state.x, most = Math.max(0, left) / BRAKE;
  if (iw && Math.abs(w) * R > most) {
    setSpin(W, Math.sign(w) * most / R);
    // The end coming up stops under the wheel: what rides on it goes on up (see joltOff).
    const v = Math.abs(w) * R;
    if (first && v > 1.5 && game.time - (e.rt.clack ?? -1) > 0.5) {
      e.rt.clack = game.time;
      const s = sides(game, e).find((q) => q && q.sign === -Math.sign(w));
      if (s) {
        sfx('clack', { ...s.at, strength: Math.min(1, v / 5) });
        e.rt.jolt = { part: e.parts.indexOf(s.q), v: { x: -s.u.x * v + s.sign * 0.4 * v, y: -s.u.y * v }, at: game.time };
      }
    }
  }
}

/**
 * The mass an end carries: what hangs on the hook, and what lies in the basket (resting on its
 * bottom, not on something beside it).
 */
function carried(game: Game, e: Entity, end: Part) {
  let m = 0;
  const h = e.state.hung as Hung | null, hung = h && game.entities.get(h.e)?.parts[h.part];
  if (end === e.parts[2] && hung && !hung.removed) m += hung.body.mass();
  if (end === e.parts[1]) {
    const seen = new Set<Part>();
    game.touching(end, ({ entity, part }) => {
      if (entity === e || seen.has(part) || !part.body.isDynamic() || part === game.held) return;
      seen.add(part);
      const l = game.worldToLocal(end, part.body.translation());
      if (Math.abs(l.x) < 0.45 && l.y < BASKET_FLOOR) m += part.body.mass();
    });
  }
  return m;
}

/**
 * Puts a pulley that has been still for REST_TIME to sleep, with what hangs on its hook. Rapier
 * doesn't always: the rope holds the ends between physics steps, and the step's substeps leave
 * an end still carrying a load a little speed without moving it, too much to count as at rest.
 */
function rest(game: Game, e: Entity, dt: number) {
  const parts = e.parts.filter((q) => !q.removed), h = e.state.hung as Hung | null;
  const hung = h && game.entities.get(h.e)?.parts[h.part];
  if (hung && !hung.removed) parts.push(hung);
  const now = parts.map((q) => ({ ...q.body.translation(), a: q.body.rotation() })), last = e.rt.restAt as typeof now | undefined;
  e.rt.restAt = now;
  const still = !!last && last.length === now.length && parts.every((q, i) => q.body.isSleeping() || (q.body.isDynamic() && q !== game.held
    && Math.hypot(now[i].x - last[i].x, now[i].y - last[i].y) < REST_MOVE && Math.abs(q.body.angvel()) < REST_SPIN));
  // Only a tacked one (loose on the floor, Rapier puts it to sleep itself), and only counting from
  // when it woke up: put to sleep while its neighbours are awake, a part loses its contacts.
  const asleep = parts.every((q) => q.body.isSleeping());
  e.rt.restT = still && !asleep && game.pins.some((q) => q.part === e.parts[0]) ? (e.rt.restT ?? 0) + dt : 0;
  if (e.rt.restT > REST_TIME) { e.rt.restT = 0; for (const q of parts) q.body.sleep(); }
}

/**
 * Hidden guide: an end that just slammed to a stop under the wheel throws what rides on it on
 * upwards, a bit harder than it was going (cartoon catapult), instead of just setting it down.
 */
function joltOff(game: Game, e: Entity) {
  const j = e.rt.jolt;
  if (!j || game.time - j.at > STEP * 1.5) return;
  e.rt.jolt = null;
  const end = e.parts[j.part], riders = new Set<Part>();
  game.touching(end, ({ entity, part }) => { if (entity !== e && part !== game.held) riders.add(part); });
  // Also what already left it this step (contacts are from the step before).
  const c = end.body.translation();
  for (const i of game.inBox({ x: c.x, y: c.y - 0.3 }, { x: 0.35, y: 0.4 })) if (i.entity !== e && i.part !== game.held) riders.add(i.part);
  // Only light things fly: a sandbag just put in the basket at the top of its run is no rider
  // to fling, it is the new weight.
  // (What hangs on the hook is no rider: its joint holds it.)
  const hung = e.state.hung && game.entities.get(e.state.hung.e);
  for (const q of riders) {
    if (q.removed || q.body.mass() > JOLT_MASS || hung?.parts.includes(q)) continue;
    const v = q.body.linvel(), k = JOLT;
    if (v.x * j.v.x + v.y * j.v.y < k * (j.v.x * j.v.x + j.v.y * j.v.y)) q.body.setLinvel({ x: j.v.x * k, y: j.v.y * k }, true);
  }
}

/** How far the lowest point of `e` (ropes aside) is below its part `main`'s centre, upright. */
function below(e: Entity, main: Part) {
  const y0 = main.body.translation().y;
  let low = 0;
  for (const p of e.parts) for (let i = 0; !p.removed && p.tag !== 'rope' && i < p.body.numColliders(); i++) {
    const c = p.body.collider(i), t = c.translation(), a = c.rotation(), sh = c.shape as any;
    const ext = sh.halfExtents ? Math.abs(sh.halfExtents.x * Math.sin(a)) + Math.abs(sh.halfExtents.y * Math.cos(a)) + (sh.borderRadius ?? 0)
      : (sh.radius ?? 0) + (sh.halfHeight ? Math.abs(sh.halfHeight * Math.cos(a)) : 0);
    low = Math.max(low, t.y + ext - y0);
  }
  return low;
}

/** Points along the rope, for heat and blades. */
function ropePoints(game: Game, e: Entity): Vec[] {
  const out: Vec[] = [], c = e.parts[0].body.translation();
  for (const s of sides(game, e)) {
    if (!s) continue;
    for (let i = 0; i <= 8; i++) out.push({ x: s.top.x + (s.at.x - s.top.x) * i / 8, y: s.top.y + (s.at.y - s.top.y) * i / 8 });
  }
  out.push({ x: c.x, y: c.y - R });
  return out;
}

/** A flame under the rope burns it through. */
function burn(game: Game, e: Entity, dt: number) {
  let hot: Vec | null = null, h = 0;
  for (const p of ropePoints(game, e)) {
    const k = heatAt(game, p.x, p.y);
    if (k > h) { h = k; hot = p; }
  }
  if (h > BURN_HEAT && hot) {
    e.rt.burnT += dt;
    if (Math.floor(e.rt.burnT / 0.25) !== Math.floor((e.rt.burnT - dt) / 0.25)) game.fx('smoke', hot.x, hot.y);
    if (e.rt.burnT > BURN_TIME) { cut(game, e, hot); game.fx('sparks', hot.x, hot.y); }
  } else e.rt.burnT = Math.max(0, e.rt.burnT - dt);
}

/** Scissors snipping across the rope cut it. */
function snipped(game: Game, e: Entity) {
  for (const o of game.entities.values()) {
    if (!o.def.material.sharp || !(o.state.snip > 0)) continue;
    for (const q of o.parts) {
      if (q.removed) continue;
      const a = q.body.translation(), b = game.localToWorld(q, { x: 0.7, y: 0 });
      for (const p of ropePoints(game, e)) {
        const dx = b.x - a.x, dy = b.y - a.y, t = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / (dx * dx + dy * dy)));
        if (Math.hypot(p.x - a.x - t * dx, p.y - a.y - t * dy) < 0.12) { cut(game, e, p); return; }
      }
    }
  }
}

function cut(game: Game, e: Entity, at: Vec) {
  e.state.cut = true;
  sfx('snap', { ...at, strength: 0.6, pitch: 1.3 });
  for (const q of e.parts) q.body.wakeUp();
}

function hang(game: Game, e: Entity, h: Hung) {
  const o = game.entities.get(h.e)?.parts[h.part], hook = e.parts[2];
  if (!o || o.removed || hook.removed) { e.state.hung = null; return; }
  e.rt.hangJoint = game.joint(RAPIER.JointData.revolute(HOOK_TIP, { x: h.lx, y: h.ly }), hook.body, o.body);
}

function unhang(game: Game, e: Entity) {
  const j = e.rt.hangJoint as RAPIER.ImpulseJoint | undefined;
  const h = e.state.hung as Hung, o = game.entities.get(h.e)?.parts[h.part];
  if (j && o && !o.removed && !e.parts[2].removed) game.world.removeImpulseJoint(j, true);
  e.rt.hangJoint = undefined;
  e.state.hung = null;
}
