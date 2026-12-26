// Slinky: a metal spring toy, two ends of stacked coils with the stretchable rest of the spring
// between them. Set at the top of a step, a stack of books or a ramp it walks down, end over end:
// the top end arcs over onto the lower ground, the back end follows over onto it, and so on, and
// once down it takes two more steps on the level (so it bumps into what stands at the foot). A tap
// sends it a step away from the finger. Something landing on it squashes it and is thrown back up
// higher than it fell (a marble, even a book).
// Metal: the magnet pulls it, and an end stuck to the magnet leaves the other dangling and
// bouncing on the spring; it clanks.
// Hidden guides: carried, it stays together (by either end); a lying, tangled one gathers itself
// up; something let go above it drops onto its top.
// The walk is steered, not simulated: a real slinky walks by its coils' momentum, which a spring
// of a few bodies can't do. A moving end follows its arc by velocity (so it still pushes what is
// in the way and gives up when blocked), weightless meanwhile; the spring is drawn between them.
import RAPIER from '@dimforge/rapier2d-deterministic-compat';
import { Graphics } from 'pixi.js';
import { clearBelow } from '../assists';
import { Entity, G_OBJ, Game, OBJ_GROUPS, Part, STEP, Vec, register, rot, wrap } from '../game';
import { sfx } from '../sound';
import { partView } from '../view';

/** An end's half width and half height; the two ends stacked are this far apart (centres). */
const HW = 0.25, HH = 0.09, STACK = 2 * HH;
/** Spring, per unit of mass: pull per unit of stretch, damping, its longest stretch. */
const K = 28, C = 1.4, LONGEST = 3;
/** A downhill step goes down at least DROP, at most MAX_DROP; how far ahead it looks for one. */
const DROP = 0.12, MAX_DROP = 1.2, AHEAD = [0.5, 0.65, 0.8, 0.95, 1.1, 1.25], LEVEL = 0.7;
/** Steps it walks on on the level once down. */
const COAST = 2;
/** Seconds still before the next step; before a lying one gathers itself up. */
const PAUSE = 0.12, GATHER_PAUSE = 0.4, GATHER = 1;
/** Throw speed per landing speed, the first time and again within CHAIN s; slower than MIN it just lands. */
const FIRST = 1.5, AGAIN = 0.55, CHAIN = 2.5, MIN = 1.6, MAX = 12;

register({
  kind: 'slinky',
  gives: ['launch', 'bounce', 'push', 'metal'],
  takes: ['slope', 'push', 'metal'],
  material: { metal: true, heatRate: 0.6 },

  create(game, e, x, y) {
    const s = e.state;
    s.dir ??= 1;
    s.phase ??= 'idle';
    s.coast ??= 0;
    e.rt.zone = [];
    for (const dy of [HH, -HH]) {
      const p = game.addPart(e, x, y + dy, 0,
        [RAPIER.ColliderDesc.cuboid(HW, HH).setDensity(3).setFriction(0.9).setCollisionGroups(OBJ_GROUPS)], partView('slinky_end', 2 * HW, 2 * HH), 'end');
      p.body.setAngularDamping(1);
      e.rt.zone.push(game.world.createCollider(RAPIER.ColliderDesc.cuboid(HW - 0.02, HH + 0.25).setSensor(true), p.body));
    }
    if (s.phase !== 'idle') e.parts[s.mv].body.setGravityScale(0, true);
    const g = new Graphics();
    e.view.addChild(g);
    e.rt.g = g;
    e.rt.chain = new Map<number, number>();
    e.rt.rest = 0;
    e.rt.dip = 0; e.rt.dipV = 0;
  },

  update(game, e, dt) {
    const [a, b] = e.parts, s = e.state;
    if (a.removed || b.removed) return;
    const held = game.held === a || game.held === b, tied = jointed(game, e);
    if (s.phase !== 'idle') {
      if (held || tied) stop(e);
      else { move(game, e, dt); return; }
    }
    // Hidden guide: carried, it stays together, the other end right under the finger's (a dangling
    // end swings wide, catches on everything on the way and lands in a tangle).
    if (held) carry(game.held === a ? a : b, game.held === a ? b : a, dt);
    else spring(e, dt);
    const [g, f] = a.body.translation().y > b.body.translation().y ? [a, b] : [b, a];
    const stacked = isStacked(g, f);
    if (stacked) launch(game, e, f);
    e.rt.dipV += (-e.rt.dip * 400 - e.rt.dipV * 12) * dt;
    e.rt.dip += e.rt.dipV * dt;
    const still = [a, b].every((p) => { const v = p.body.linvel(); return Math.hypot(v.x, v.y) < 0.3 && Math.abs(p.body.angvel()) < 1; });
    e.rt.rest = held || tied || !still ? 0 : Math.min(1, e.rt.rest + dt);
    if (e.rt.rest < PAUSE) return;
    if (stacked) {
      // Downhill first, either way (it faces the drop), else on along the level if it has just come down, or a step if tapped.
      for (const dir of [s.dir, -s.dir]) {
        const land = probe(game, e, g, dir, true);
        if (land) { s.dir = dir; s.coast = COAST; s.kick = false; reach(game, e, g, f, land); return; }
      }
      if (s.kick || s.coast > 0) {
        // Something in the way (the domino at the foot): it steps into it all the same.
        const t = g.body.translation();
        const land = probe(game, e, g, s.dir, false) ?? { p: { x: t.x + s.dir * LEVEL, y: t.y + HH }, n: { x: 0, y: -1 } };
        s.coast = s.kick ? 0 : s.coast - 1; s.kick = false;
        reach(game, e, g, f, land);
      }
      return;
    }
    // Lying about (dropped, knocked over): it gathers itself up onto its flatter end, which first
    // lies down flat if it stands on its edge.
    const ta = a.body.translation(), tb = b.body.translation();
    if (Math.hypot(tb.x - ta.x, tb.y - ta.y) < GATHER && (s.kick || e.rt.rest > GATHER_PAUSE)) {
      s.kick = false;
      const tilt = (p: Part) => Math.abs(Math.sin(p.body.rotation()));
      const [m, o] = tilt(f) < tilt(g) ? [g, f] : [f, g];
      if (tilt(o) > 0.5) flop(game, e, o, m);
      else follow(game, e, m, o);
    }
  },

  // Hidden guide: something let go above it (up to 4 above, a bit to the side) drops straight
  // down onto its middle, instead of beside the narrow top.
  catchRelease(game, e, other) {
    const [a, b] = e.parts;
    if (other.def.appliance || a.removed || b.removed) return false;
    const f = a.body.translation().y < b.body.translation().y ? a : b, g = f === a ? b : a;
    const main = other.parts.find((q) => !q.removed);
    if (!main || !isStacked(g, f)) return false;
    const t = f.body.translation(), m = main.body.translation();
    if (Math.abs(m.x - t.x) > HW + 0.45 || m.y > t.y - 0.3 || m.y < t.y - 4 || !clearBelow(game, other, e, m, t.y)) return false;
    for (const q of other.parts) {
      if (q.removed) continue;
      const qt = q.body.translation();
      q.body.setTranslation({ x: qt.x + t.x - m.x, y: qt.y }, true);
      q.body.setLinvel({ x: 0, y: Math.max(0, q.body.linvel().y) }, true);
    }
    game.world.propagateModifiedBodyPositionsToColliders();
    return false;
  },

  // A step away from the finger (or the way it faces); a lying one gathers itself up.
  poke(game, e, part, p) {
    const s = e.state;
    if (s.phase !== 'idle') return true;
    const c = part.body.translation();
    if (Math.abs(c.x - p.x) > 0.08) s.dir = c.x > p.x ? 1 : -1;
    s.kick = true;
    e.rt.rest = Math.max(e.rt.rest, GATHER_PAUSE);
    return true;
  },

  render(game, e) {
    const [a, b] = e.parts, g = e.rt.g as Graphics, s = e.state;
    g.clear();
    if (a.removed || b.removed) return;
    // The inner faces, where the stretched coils come out: while it moves, as they were when it set
    // off; otherwise the faces turned towards each other.
    const inner = [a, b].map((p, i) => {
      const o = e.parts[1 - i], sign = s.phase !== 'idle' ? s.inner[i] : Math.sign(game.worldToLocal(p, o.body.translation()).y) || 1;
      return rot(p.body.rotation(), { x: 0, y: sign });
    });
    // Squashed by a landing (looks only): the top end dips into the bottom one.
    const hi = a.body.translation().y > b.body.translation().y ? 1 : 0;
    const dip = Math.max(-0.04, Math.min(0.1, e.rt.dip));
    e.parts[hi].view.position.x += inner[hi].x * dip;
    e.parts[hi].view.position.y += inner[hi].y * dip;
    const face = (i: number): Vec => { const t = e.parts[i].view.position; return { x: t.x + inner[i].x * HH, y: t.y + inner[i].y * HH }; };
    const p0 = face(0), p3 = face(1), len = Math.hypot(p3.x - p0.x, p3.y - p0.y);
    if (len < 0.04) return;
    const k = 0.45 * len, p1 = { x: p0.x + inner[0].x * k, y: p0.y + inner[0].y * k }, p2 = { x: p3.x + inner[1].x * k, y: p3.y + inner[1].y * k };
    const at = (t: number) => {
      const u = 1 - t;
      return {
        x: u * u * u * p0.x + 3 * u * u * t * p1.x + 3 * u * t * t * p2.x + t * t * t * p3.x,
        y: u * u * u * p0.y + 3 * u * u * t * p1.y + 3 * u * t * t * p2.y + t * t * t * p3.y,
      };
    };
    const n = Math.max(2, Math.round(len * 1.4 / 0.07));
    const rings: [Vec, Vec][] = [];
    for (let i = 1; i < n; i++) {
      const t = i / n, q = at(t), q2 = at(Math.min(1, t + 0.01)), q1 = at(Math.max(0, t - 0.01));
      const tx = q2.x - q1.x, ty = q2.y - q1.y, tl = Math.hypot(tx, ty) || 1, nx = -ty / tl * HW * 0.92, ny = tx / tl * HW * 0.92;
      rings.push([{ x: q.x - nx, y: q.y - ny }, { x: q.x + nx, y: q.y + ny }]);
    }
    for (const [w, c] of [[0.055, 0x2b2118], [0.022, 0xe9ecef]] as const) {
      for (const [u, v] of rings) g.moveTo(u.x, u.y).lineTo(v.x, v.y);
      g.stroke({ width: w, color: c, cap: 'round' });
    }
  },
});

/** f sits on g: above it, about centred, touching. */
function isStacked(g: Part, f: Part) {
  const tg = g.body.translation(), tf = f.body.translation();
  return tg.y - tf.y > STACK * 0.7 && Math.abs(tf.x - tg.x) < 0.2 && Math.hypot(tf.x - tg.x, tf.y - tg.y) < STACK + 0.08;
}

/** End o is moved along with the held end h, stacked under it. */
function carry(h: Part, o: Part, dt: number) {
  const th = h.body.translation(), to = o.body.translation(), v = h.body.linvel();
  o.body.setLinvel({ x: v.x + (th.x - to.x) / dt, y: v.y + (th.y + STACK - to.y) / dt }, true);
  const da = h.body.rotation() - o.body.rotation();
  o.body.setAngvel(wrap(da) / dt, true);
}

/** Tacked, stuck to a magnet, hooked on: joined to something else. */
function jointed(game: Game, e: Entity) {
  let found = false;
  for (const p of e.parts) game.world.impulseJoints.forEachJointHandleAttachedToRigidBody(p.body.handle, (h) => {
    const j = game.world.getImpulseJoint(h);
    if (j && j.isValid()) for (const q of [j.body1(), j.body2()]) if (!e.parts.some((o) => o.body.handle === q.handle)) found = true;
  });
  return found;
}

/** The spring pulls the ends together when stretched, hard past its longest stretch. */
function spring(e: Entity, dt: number) {
  const [a, b] = e.parts, ta = a.body.translation(), tb = b.body.translation();
  const dx = tb.x - ta.x, dy = tb.y - ta.y, d = Math.hypot(dx, dy);
  if (d < STACK + 0.03) return;
  const n = { x: dx / d, y: dy / d }, va = a.body.linvel(), vb = b.body.linvel();
  const along = (vb.x - va.x) * n.x + (vb.y - va.y) * n.y, m = Math.min(a.body.mass(), b.body.mass());
  const f = (K * (d - STACK) + (d > LONGEST ? 60 * (d - LONGEST) : 0) + C * along) * m * dt;
  if (f <= 0) return;
  a.body.applyImpulse({ x: n.x * f, y: n.y * f }, true);
  b.body.applyImpulse({ x: -n.x * f, y: -n.y * f }, true);
}

/**
 * Where an end set off from g along dir lands: a surface that far ahead, lower than g's bottom by
 * DROP to MAX_DROP (`down`), or about level, wide enough for a whole end. Null when there is none,
 * or something stands in the way.
 */
function probe(game: Game, e: Entity, g: Part, dir: number, down: boolean): { p: Vec; n: Vec } | null {
  const t = g.body.translation(), bottom = t.y + HH;
  /** The first surface straight down from above x. */
  const below = (x: number) => {
    const o = { x, y: t.y - 1 };
    const hit = game.world.castRayAndGetNormal(new RAPIER.Ray(o, { x: 0, y: 1 }), 4, true, RAPIER.QueryFilterFlags.EXCLUDE_SENSORS,
      undefined, undefined, undefined, (c) => game.info(c)?.entity !== e && ((c.collisionGroups() & 0xffff) & G_OBJ) !== 0);
    if (!hit || hit.timeOfImpact < 0.05 || hit.normal.y > -0.5) return null;
    return { p: { x, y: o.y + hit.timeOfImpact }, n: { x: hit.normal.x, y: hit.normal.y } };
  };
  for (const dist of down ? AHEAD : [LEVEL]) {
    const mid = below(t.x + dir * dist);
    if (!mid) return null;
    const drop = mid.p.y - bottom;
    if (down ? drop < -0.15 : drop < -0.25) return null;
    if (down ? drop < DROP || drop > MAX_DROP : drop >= DROP) continue;
    // Room for the whole end there, on a flat or an even slope: not on a corner.
    const [back, front] = [below(mid.p.x - dir * HW), below(mid.p.x + dir * HW)];
    if (back && front && Math.abs((back.p.y + front.p.y) / 2 - mid.p.y) < 0.08 && Math.abs(front.p.y - back.p.y) < 2 * HW * 1.2) return mid;
  }
  return null;
}

/** The top end f arcs over to land at `land`. */
function reach(game: Game, e: Entity, g: Part, f: Part, land: { p: Vec; n: Vec }) {
  const sf = Math.sign(game.worldToLocal(f, g.body.translation()).y) || 1;
  start(e, f, sf, upFace(g), { x: land.p.x + land.n.x * HH, y: land.p.y + land.n.y * HH }, land.n, e.state.dir * Math.PI, 'reach');
}

/** End m arcs over onto end o; the coils come out of both their upper faces. */
function follow(game: Game, e: Entity, m: Part, o: Part) {
  const so = upFace(o), up = rot(o.body.rotation(), { x: 0, y: so });
  const t = o.body.translation(), p1 = { x: t.x + up.x * STACK, y: t.y + up.y * STACK };
  const dir = Math.sign(p1.x - m.body.translation().x) || e.state.dir;
  start(e, m, upFace(m), so, p1, { x: -up.x, y: -up.y }, dir * Math.PI, 'follow');
}

/** End o, standing on its edge, lies down flat where it is, its face towards end m up. */
function flop(game: Game, e: Entity, o: Part, m: Part) {
  const so = Math.sign(game.worldToLocal(o, m.body.translation()).y) || 1, sm = Math.sign(game.worldToLocal(m, o.body.translation()).y) || 1;
  const t = o.body.translation();
  start(e, o, so, sm, { x: t.x, y: t.y + HW - HH }, { x: 0, y: -1 }, 0, 'flop');
}

/** Which face of an end (local y sign) looks up. */
const upFace = (p: Part) => (Math.cos(p.body.rotation()) < 0 ? 1 : -1);

/**
 * Sends end m along an arc to p1, turning about `turn` (π: over forwards) so that its inner face
 * (local y sign sm, where the coils come out) ends up along `want`; so: the other end's inner face.
 */
function start(e: Entity, m: Part, sm: number, so: number, p1: Vec, want: Vec, turn: number, phase: string) {
  const s = e.state, mi = e.parts.indexOf(m);
  const r0 = m.body.rotation();
  let r1 = Math.atan2(-want.x * sm, want.y * sm);
  const aim = r0 + turn;
  r1 += Math.round((aim - r1) / (2 * Math.PI)) * 2 * Math.PI;
  const p0 = m.body.translation(), dx = Math.abs(p1.x - p0.x);
  s.phase = phase; s.mv = mi; s.t = 0;
  s.p0 = { x: p0.x, y: p0.y }; s.p1 = p1; s.r0 = r0; s.r1 = r1;
  s.h = phase === 'reach' ? 0.45 + 0.2 * dx : phase === 'follow' ? 0.3 + 0.15 * dx : 0.1;
  s.dur = (phase === 'reach' ? 0.42 : phase === 'follow' ? 0.36 : 0.3) + 0.06 * Math.abs(p1.y - p0.y);
  s.inner = mi === 0 ? [sm, so] : [so, sm];
  m.body.setGravityScale(0, true);
  m.body.wakeUp();
}

/** One step of the moving end along its arc; at the end, the next move or rest. */
function move(game: Game, e: Entity, dt: number) {
  const s = e.state, m = e.parts[s.mv];
  s.t += dt / s.dur;
  // Over and turned before it comes down, so the last bit is straight down, flat.
  const k = Math.min(1, s.t), kx = Math.min(1, k / 0.8), kr = Math.min(1, k / 0.75);
  const at = { x: s.p0.x + (s.p1.x - s.p0.x) * kx, y: s.p0.y + (s.p1.y - s.p0.y) * k - s.h * Math.sin(Math.PI * k) };
  const t = m.body.translation(), cap = (v: number, c: number) => Math.max(-c, Math.min(c, v));
  m.body.setLinvel({ x: cap((at.x - t.x) / dt, 14), y: cap((at.y - t.y) / dt, 14) }, true);
  const da = s.r0 + (s.r1 - s.r0) * kr - m.body.rotation();
  m.body.setAngvel(cap(wrap(da) / dt, 30), true);
  if (s.t < 1) return;
  const there = Math.hypot(s.p1.x - t.x, s.p1.y - t.y) < 0.12;
  if (!there && s.t < 1.5) return;
  const was = s.phase;
  stop(e);
  m.body.setLinvel({ x: 0, y: 0.5 }, true);
  m.body.setAngvel(0, true);
  game.resetMotion(m);
  sfx('metal', { ...t, strength: 0.25, pitch: 1.7 });
  if (was === 'reach' && there) follow(game, e, e.parts[1 - s.mv], m);
  if (was === 'flop') follow(game, e, e.parts[1 - s.mv], m);
}

function stop(e: Entity) {
  const s = e.state;
  if (s.phase === 'idle') return;
  e.parts[s.mv].body.setGravityScale(1, true);
  s.phase = 'idle';
  e.rt.rest = 0;
}

/** Throws what is about to land on the top end f back up (see trampoline.ts, which this copies). */
function launch(game: Game, e: Entity, f: Part) {
  const zone = e.rt.zone[e.parts.indexOf(f)] as RAPIER.Collider, base = f.body.linvel(), chain: Map<number, number> = e.rt.chain;
  const done = new Set<Entity>();
  for (const { entity, part } of game.inSensor(zone)) {
    if (entity === e || done.has(entity) || part.removed || (game.held && entity.parts.includes(game.held))) continue;
    const toward = part.body.linvel().y - base.y;
    if (toward < MIN || part.body.translation().y > f.body.translation().y || gap(f, part) > toward * STEP * 1.5 + 0.02) continue;
    entity.rt.cushioned = game.time;
    const parts = part.tag === 'rope' ? [part] : entity.parts.filter((q) => !q.removed);
    if (part.tag !== 'rope') done.add(entity);
    const c = chain.get(entity.id), again = c !== undefined && game.time - c < CHAIN;
    const out = Math.min(MAX, toward * (again ? AGAIN : FIRST));
    if (out < MIN && again) continue;
    chain.set(entity.id, game.time);
    for (const q of parts) q.body.setLinvel({ x: q.body.linvel().x, y: base.y - out }, true);
    e.rt.dipV = Math.max(e.rt.dipV, Math.min(3, toward * 0.3));
    sfx('boing', { ...f.body.translation(), strength: Math.min(1, toward / 6), pitch: 1.3 });
  }
  for (const [id, c] of chain) if (game.time - c > CHAIN) chain.delete(id);
}

/** How far `part` is above f's top (Infinity: not over it). */
function gap(f: Part, part: Part) {
  let d = Infinity;
  const own = f.body.collider(0);
  for (let i = 0; i < part.body.numColliders(); i++) {
    const c = part.body.collider(i);
    if (c.isSensor()) continue;
    const hit = own.contactCollider(c, 0.6);
    if (hit && hit.normal1.y < -0.7) d = Math.min(d, hit.distance);
  }
  return d;
}
