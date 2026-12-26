// Pot lid: a light metal disc with a knob.
//
// Lying flat it is a little dome (seen from the side). Tap it and it stands up on its edge and rolls
// off, away from the finger, a long way (seen face on, a wheel); a flick when you let go of it does
// the same. Once it has slowed down it wobbles down like a spinning coin, faster and faster, and
// clatters flat. Hit hard (dropped, or something heavy or fast running into it) it rings like a gong
// and shivers. Metal: the magnet pulls it.
// A lid put over a candle snuffs it out. Hidden guide: a lid let go roughly above a lit candle comes
// down centered on it.
import RAPIER from '@dimforge/rapier2d-deterministic-compat';
import { Container } from 'pixi.js';
import { clearBelow } from '../assists';
import { Entity, Game, GRAVITY, OBJ_GROUPS, Part, STEP, register } from '../game';
import { sfx } from '../sound';
import { sprite } from '../view';

const R = 0.45;
/** Side view: the dome's outline (centered on the body) and the knob on top. */
const DOME = [-0.45, 0.07, 0.45, 0.07, 0.44, 0.02, 0.3, -0.06, 0, -0.11, -0.3, -0.06, -0.44, 0.02];
const KNOB = { hx: 0.08, hy: 0.055, y: -0.155 };
/** Lowest point of the flat lid below its center; on its edge, it's R. */
const FLAT_BOTTOM = 0.07;
/** About 0.3 both ways (densities measured, see tests/objects/potlid.mjs). */
const FLAT_DENSITY = 2.3, EDGE_DENSITY = 0.47;
/** Rolling resistance on its edge (units/s²): a tap rolls it about ROLL_V² / 2 ROLL_DECEL far. */
const ROLL_DECEL = 0.8;
/** Rolling speed a tap gives it; a flick faster than FLICK sideways sends it rolling. */
const ROLL_V = 3.2, FLICK = 5;
/** Slower than this (rolling on something), it starts to wobble down; the wobble takes WOBBLE_T seconds. */
const WOBBLE_V = 0.5, WOBBLE_T = 1.6;
/** Struck harder than this (speed lost, or the speed of what ran into it), it gongs. */
const GONG_V = 3.5, GONG_T = 0.9;

type Mode = 'flat' | 'edge';

register({
  kind: 'potlid',
  gives: ['roll', 'push', 'metal', 'sound'],
  takes: ['push', 'metal', 'heat'],
  upright: true,
  material: { metal: true, heatRate: 0.8, sound: 'metal' },

  create(game, e, x, y) {
    e.state.mode ??= 'flat';
    const view = new Container();
    e.rt.flat = sprite('potlid', 0.9, 0.3, 0, -0.07);
    e.rt.face = sprite('potlid_face', 2 * R, 2 * R);
    view.addChild(e.rt.flat, e.rt.face);
    const p = game.addPart(e, x, y, 0, colliders(e.state.mode), view);
    p.body.setAngularDamping(0.05);
    e.rt.mode = e.state.mode;
  },

  update(game, e, dt) {
    const p = e.parts[0], s = e.state, held = game.held === p, v = p.body.linvel(), t = p.body.translation();
    if (s.mode !== e.rt.mode) setMode(game, e, s.mode);
    gong(game, e);
    if (e.rt.wasHeld && !held) letGo(game, e);
    e.rt.wasHeld = held;
    if (s.mode === 'flat') { snuff(game, e); return; }

    // On its edge: rolling, then wobbling down once it is slow.
    let below = false;
    game.touching(p, () => { below = true; });
    if (floorContacts(game, p)) below = true;
    if (s.wobble === undefined) {
      const sp = Math.abs(v.x);
      if (below && !held && sp > 0.01) {
        const k = Math.max(0, sp - ROLL_DECEL * dt) / sp;
        p.body.setLinvel({ x: v.x * k, y: v.y }, true);
        p.body.setAngvel(p.body.angvel() * k, true);
      }
      e.rt.slow = !held && below && Math.hypot(v.x, v.y) < WOBBLE_V ? (e.rt.slow ?? 0) + dt : 0;
      if (e.rt.slow > 0.15) { s.wobble = 0; e.rt.clatter = 0; }
      return;
    }
    if (held) { s.wobble = undefined; return; }
    s.wobble += dt;
    p.body.setLinvel({ x: v.x * 0.8, y: v.y }, true);
    p.body.setAngvel(0, true);
    // Clatters as its rim slaps round: faster and faster, higher and higher.
    const phase = wobblePhase(s.wobble);
    if (Math.floor(phase / Math.PI) > (e.rt.clatter ?? 0)) {
      e.rt.clatter = Math.floor(phase / Math.PI);
      sfx('metal', { x: t.x, y: t.y + R, strength: 0.15 + 0.2 * s.wobble / WOBBLE_T, pitch: 0.8 + 0.5 * s.wobble / WOBBLE_T });
    }
    if (s.wobble >= WOBBLE_T) {
      s.wobble = undefined;
      s.mode = 'flat';
      setMode(game, e, 'flat');
      sfx('metal', { x: t.x, y: t.y, strength: 0.7, pitch: 0.9 });
    }
  },

  /** Not idle on its edge while it slows towards a wobble or wobbles down. */
  idle: (_game, e) => e.state.mode === 'flat' || (e.state.wobble === undefined && !e.rt.slow),

  released(game, e) { if (e.state.mode === 'flat') onCandle(game, e); },

  poke(game, e, part, at) {
    const t = part.body.translation(), dir = t.x > at.x ? 1 : -1;
    if (e.state.mode === 'flat') { e.state.mode = 'edge'; setMode(game, e, 'edge'); }
    e.state.wobble = undefined;
    roll(e, dir * ROLL_V);
    sfx('metal', { x: t.x, y: t.y, strength: 0.3, pitch: 1.2 });
    return true;
  },

  render(game, e) {
    const s = e.state, flat = e.rt.flat, face = e.rt.face;
    flat.visible = s.mode === 'flat';
    face.visible = s.mode === 'edge';
    // A coin settling: its face tips over (shorter) and spins round (narrower and back), ever faster.
    if (s.mode === 'edge' && s.wobble !== undefined) {
      const k = Math.min(1, s.wobble / WOBBLE_T), sy = 1 - 0.75 * k * k;
      face.width = 2 * R * (0.25 + 0.75 * Math.abs(Math.cos(wobblePhase(s.wobble))));
      face.height = 2 * R * sy;
      face.position.set(0, R * (1 - sy));
      face.rotation = -e.parts[0].body.rotation();
    } else {
      face.width = face.height = 2 * R;
      face.position.set(0, 0);
      face.rotation = 0;
    }
    // Rings: shivers for a moment.
    const r = game.time - (e.rt.rang ?? -99);
    const shiver = r < GONG_T ? 0.03 * (1 - r / GONG_T) * Math.sin(r * 140) : 0;
    e.parts[0].view.scale.set(1 + shiver, 1 - shiver);
  },
});

/** How far round a wobbling lid has spun after `w` seconds: from 2 to about 14 half-turns a second. */
const wobblePhase = (w: number) => Math.PI * (2 * w + 3.8 * w * w);

function colliders(mode: Mode): RAPIER.ColliderDesc[] {
  const d = (c: RAPIER.ColliderDesc, density: number) => c.setDensity(density).setFriction(0.7).setRestitution(0.25).setCollisionGroups(OBJ_GROUPS);
  if (mode === 'edge') return [d(RAPIER.ColliderDesc.ball(R), EDGE_DENSITY)];
  return [
    d(RAPIER.ColliderDesc.convexHull(new Float32Array(DOME))!, FLAT_DENSITY),
    d(RAPIER.ColliderDesc.cuboid(KNOB.hx, KNOB.hy).setTranslation(0, KNOB.y), FLAT_DENSITY),
  ];
}

/** Swaps the lid's colliders, keeping the point it stands on where it is (it passes through things while it straightens out). */
function setMode(game: Game, e: Entity, mode: Mode) {
  const p = e.parts[0], b = p.body;
  e.rt.mode = mode;
  if (b === game.deadBody) return;
  for (let i = b.numColliders() - 1; i >= 0; i--) game.world.removeCollider(b.collider(i), false);
  for (const c of colliders(mode)) game.world.createCollider(c, b);
  const t = b.translation(), dy = mode === 'edge' ? -(R - FLAT_BOTTOM) : R - FLAT_BOTTOM;
  b.setTranslation({ x: t.x, y: t.y + dy }, true);
  b.setRotation(0, true);
  b.setAngvel(0, true);
  game.resetMotion(p);
  game.world.propagateModifiedBodyPositionsToColliders();
  game.ghost(e);
  e.rt.wantGhost = false;
}

function roll(e: Entity, vx: number) {
  const b = e.parts[0].body;
  b.setLinvel({ x: vx, y: Math.min(0, b.linvel().y) }, true);
  b.setAngvel(vx / R, true);
  e.rt.slow = 0;
}

/** Whether it touches the floor and other fixed things (game.touching only sees objects). */
function floorContacts(game: Game, p: Part): boolean {
  let out = false;
  const c = p.body.collider(0);
  game.world.contactPairsWith(c, (o) => {
    if (o.parent()?.isFixed()) game.world.contactPair(c, o, (m) => { if (m.numContacts() > 0) out = true; });
  });
  return out;
}

/** Let go over a lit candle: it comes down on it. Else, let go with a sideways flick: it goes up on its edge and rolls off. */
function letGo(game: Game, e: Entity) {
  const g = e.rt.letGo?.v;
  if (e.state.mode === 'flat' && onCandle(game, e)) return;
  if (g && Math.abs(g.x) > FLICK && Math.abs(g.x) > Math.abs(g.y)) {
    if (e.state.mode === 'flat') { e.state.mode = 'edge'; setMode(game, e, 'edge'); }
    roll(e, Math.sign(g.x) * Math.min(6, Math.abs(g.x)));
  }
}

/** Guide: let go roughly above a lit candle (even still moving a bit), it comes down centered on it. */
function onCandle(game: Game, e: Entity) {
  const p = e.parts[0], t = p.body.translation();
  for (const c of game.entities.values()) {
    if (c.def.kind !== 'candle' || !c.state.lit) continue;
    const top = game.localToWorld(c.parts[0], { x: 0, y: -0.28 });
    if (Math.abs(top.x - t.x) > 0.5 || t.y > top.y + 0.1 || t.y < top.y - 2.5 || Math.abs(Math.sin(c.parts[0].body.rotation())) > 0.3 || !clearBelow(game, e, c, t, top.y)) continue;
    p.body.setRotation(c.parts[0].body.rotation(), true);
    p.body.setTranslation({ x: top.x, y: top.y - FLAT_BOTTOM - 0.01 }, true);
    p.body.setLinvel({ x: 0, y: 0 }, true);
    p.body.setAngvel(0, true);
    game.resetMotion(p);
    game.world.propagateModifiedBodyPositionsToColliders();
    return true;
  }
  return false;
}

/** A lid over a candle's flame puts it out. */
function snuff(game: Game, e: Entity) {
  const p = e.parts[0];
  if (game.held === p) return;
  for (const c of game.entities.values()) {
    if (c.def.kind !== 'candle' || !c.state.lit) continue;
    const f = game.worldToLocal(p, game.localToWorld(c.parts[0], { x: 0, y: -0.45 }));
    if (Math.abs(f.x) > 0.42 || f.y < -0.15 || f.y > 0.3) continue;
    c.state.lit = false;
    const w = game.localToWorld(c.parts[0], { x: 0, y: -0.45 });
    game.fx('smoke', w.x + 0.45, w.y);
    game.fx('smoke', w.x - 0.45, w.y);
  }
}

/** Struck hard: a gong (the louder, the harder), and it shivers. */
function gong(game: Game, e: Entity) {
  const p = e.parts[0], v = p.body.linvel(), prev = e.rt.v as { x: number; y: number } | undefined;
  e.rt.v = { x: v.x, y: v.y };
  let hit = 0;
  if (game.held === p) { e.rt.near = undefined; return; }
  if (prev) {
    // Speed lost this step, beyond what gravity added.
    const dvx = v.x - prev.x, dvy = v.y - prev.y - GRAVITY * STEP;
    const sp = Math.hypot(prev.x, prev.y);
    if (sp > 0) hit = Math.max(hit, -(dvx * prev.x + dvy * prev.y) / sp);
  }
  // Something heavy enough running into it (speeds of the step before: after the hit it has slowed).
  const near: Map<Part, number> = e.rt.near ?? new Map(), now = new Map<Part, number>();
  const t = p.body.translation();
  for (const { part } of game.inBox(t, { x: R + 0.8, y: R + 0.8 })) if (part !== p) { const w = part.body.linvel(); now.set(part, Math.hypot(w.x - v.x, w.y - v.y)); }
  e.rt.near = now;
  game.touching(p, ({ part }) => { if (part.body.mass() > 0.08) hit = Math.max(hit, near.get(part) ?? 0); });
  if (hit < GONG_V || game.time - (e.rt.rang ?? -99) < 0.3) return;
  e.rt.rang = game.time;
  e.rt.rings = (e.rt.rings ?? 0) + 1;
  sfx('gong', { x: t.x, y: t.y, strength: Math.min(1, 0.4 + (hit - GONG_V) / 6) });
}
