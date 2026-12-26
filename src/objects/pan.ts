// Frying pan: a metal pan with a long wooden handle, and a lever. Hit the handle (something dropped
// on it, or a tap on the pan) and the pan flips what lies in it: up into the air, turning over
// once, back into the pan (a raw egg cracks when it comes down, a teacup shatters; heavy things
// only hop, tacked ones stay). Something landing in the bowl is no hit. Over a flame,
// on a running toaster or anywhere hot it heats up (metal: fast) and passes the heat on to what is
// in it, so eggs fry and bread toasts; a hot pan sizzles and steams with something in it, and glows.
// A raw egg splat sticks to the pan and won't flip; fried, it lets go.
// Hidden guides: a pan carried into a toaster passes through it, and a pan let go above a toaster
// lands centered on its top. Something light carried into the pan's handle or into the bowl from
// the side or below passes through the pan, and let go there it lands in the bowl. A tap anywhere
// on the pan counts as hitting the handle.
import RAPIER from '@dimforge/rapier2d-deterministic-compat';
import { clearBelow, placeUpright } from '../assists';
import { AMBIENT, Entity, Game, GRAVITY, OBJ_GROUPS, Part, register, rot, mass, wrap } from '../game';
import { sfx } from '../sound';
import { heatAt, hotWindAt, towards } from '../systems';
import { partView } from '../view';

/** Bowl: inner half width at the bottom and height of the walls; the handle's center and half length. */
const BOWL = 0.5, WALL_H = 0.22, HANDLE = { x: 0.97, y: -0.22, a: -0.08, half: 0.26 };
/** A flip throws things up at FLIP_V (a tap), up to MAX_V for a hard hit on the handle. */
const FLIP_V = 8, MAX_V = 11;
/** Things up to FLIP_M heavy fly at full speed, heavier ones slower (same push). */
const FLIP_M = 0.5;
/** Something landing on the handle from above with at least HIT_P momentum (mass times speed) is a hit. */
const HIT_P = 1;
/** No new flip this soon after one (the pan rocking back, what it threw landing again). */
const FLIP_GAP = 0.5;
const SIZZLE_T = 110;
/** Where the pan's origin sits on a toaster, in the toaster's frame (its top is at -0.55). */
const TOASTER_TOP = -0.6;

register({
  kind: 'pan',
  gives: ['heat', 'launch', 'lever', 'metal'],
  takes: ['heat', 'fire', 'weight', 'push'],
  upright: true,
  holds: { x: 0, y: -0.14, hx: 0.6, hy: 0.1 },
  // Its temperature is tracked in update(): the hottest spot under its bottom (heatRate 0 here).
  material: { metal: true, heatRate: 0 },

  create(game, e, x, y) {
    const box = (hx: number, hy: number, cx: number, cy: number, a: number, d: number) =>
      RAPIER.ColliderDesc.cuboid(hx, hy).setTranslation(cx, cy).setRotation(a).setDensity(d).setFriction(0.8).setRestitution(0.05).setCollisionGroups(OBJ_GROUPS);
    // Origin: middle of the bottom plate. Walls lean outwards. The handle, rising a little, is a
    // collider of the bowl: as a light part welded on, contacts made it buzz against the heavy bowl.
    const bowl = game.addPart(e, x, y, 0, [
      box(BOWL, 0.05, 0, 0, 0, 7), // heavy, so it sits steady
      box(0.035, WALL_H / 2, -(BOWL + 0.06), -WALL_H / 2 + 0.02, -0.35, 4),
      box(0.035, WALL_H / 2, BOWL + 0.06, -WALL_H / 2 + 0.02, 0.35, 4),
      box(0.1, 0.04, BOWL + 0.19, -0.18, 0, 2),
      box(HANDLE.half, 0.06, HANDLE.x, HANDLE.y, HANDLE.a, 1),
    ], partView('pan', 1.45, 0.36, 0.085, -0.12));
    e.rt.handle = bowl.body.collider(4);
    // The handle's own part, welded on, only carries its sprite and the 'lever' tag (a finger finds
    // it before the toaster's lever): its collider touches nothing and weighs next to nothing.
    const h = game.localToWorld(bowl, HANDLE);
    const ghost = RAPIER.ColliderDesc.cuboid(HANDLE.half, 0.06).setDensity(0.05).setCollisionGroups(0);
    const handle = game.addPart(e, h.x, h.y, HANDLE.a, [ghost], partView('pan_handle', 0.54, 0.13), 'lever');
    e.rt.weld = game.joint(RAPIER.JointData.fixed(HANDLE, HANDLE.a, { x: 0, y: 0 }, 0), bowl.body, handle.body);
    e.view.zIndex = 1; // behind what lies in it, so a fried egg shows
  },

  update(game, e, dt) {
    const p = e.parts[0], s = e.state;
    // Heat: the hottest of three spots just under the bottom, or hot wind on it.
    const h = Math.max(...[-0.4, 0, 0.4].map((x) => { const q = game.localToWorld(p, { x, y: 0.12 }); return heatAt(game, q.x, q.y, p); }),
      hotWindAt(game, p.body.translation()));
    p.T = towards(p.T, AMBIENT + Math.min(h, 330), Math.min(1, 1.5 * dt));

    const hit = handleHit(game, e);
    if (hit > HIT_P && game.time - (e.rt.flipAt ?? -1) > FLIP_GAP && !e.parts.includes(game.held!)) flip(game, e, Math.min(MAX_V, FLIP_V - 2 + hit), false);

    // Sizzle and steam with something in it.
    s.sizzle = Math.max(0, (s.sizzle ?? 0) - dt);
    if (p.T > SIZZLE_T && s.sizzle <= 0 && contents(game, e).size) {
      s.sizzle = 0.5;
      const c = game.localToWorld(p, { x: 0, y: -0.25 });
      sfx('sizzle', { ...c, strength: Math.min(0.6, 0.2 + (p.T - SIZZLE_T) / 400) });
      game.fx('smoke', c.x + (game.random() - 0.5) * 0.6, c.y); // (a smoke detector smells it, so game.random)
    }
    const held = e.parts.includes(game.held!);
    if (held) passToaster(game, e);
    else if (game.held) passCarried(game, e);
    if (e.rt.wasHeld && !held) onToaster(game, e);
    e.rt.wasHeld = held;
  },

  /** Not idle while it sizzles with something in it. */
  idle: (game, e) => !(e.parts[0].T > SIZZLE_T && contents(game, e).size),

  // Let go while passing through the bowl (carried in from the side): it lands in the pan, not through it.
  released(game, e) { onToaster(game, e); },

  catchRelease(game, e, other) {
    const bowl = e.parts[0];
    if (other.rt.ghostBy !== e.id || !other.rt.ghostGroups) return false;
    const main = other.parts[0], l = game.worldToLocal(bowl, main.body.translation());
    if (Math.abs(l.x) > BOWL + 0.1 || l.y < -0.6 || l.y > 0.3) return false;
    const to = game.localToWorld(bowl, { x: l.x, y: -0.35 }), t = main.body.translation();
    for (const q of other.parts) {
      if (q.removed) continue;
      const qt = q.body.translation();
      q.body.setTranslation({ x: qt.x + to.x - t.x, y: qt.y + to.y - t.y }, true);
      q.body.setLinvel(bowl.body.linvel(), true);
    }
    game.world.propagateModifiedBodyPositionsToColliders();
    return false; // the usual straightening still runs
  },

  poke(game, e) {
    // A little jolt of the pan, and the flip.
    const p = e.parts[0];
    p.body.applyTorqueImpulse(p.body.mass() * 0.05, true);
    flip(game, e, FLIP_V, true);
    return true;
  },

  emitters(game, e) {
    const p = e.parts[0];
    if (p.T < AMBIENT + 5) return [];
    const c = game.localToWorld(p, { x: 0, y: -0.15 });
    return [{ x: c.x, y: c.y, T: p.T, r: 0.75, part: p }];
  },

  render(game, e) {
    const k = Math.min(1, Math.max(0, (e.parts[0].T - 80) / 250));
    const g = Math.round(255 - 60 * k), b = Math.round(255 - 90 * k);
    (e.parts[0].view.children[0] as any).tint = (255 << 16) | (g << 8) | b;
    void game;
  },
});

/** What lies in the pan: entities touching it above the bottom plate, inside the bowl (one part each). */
function contents(game: Game, e: Entity): Map<Entity, Part> {
  const p = e.parts[0], out = new Map<Entity, Part>();
  game.touching(p, ({ entity, part }) => {
    if (entity === e || out.has(entity) || part.tag === 'rope') return;
    const l = game.worldToLocal(p, part.body.translation());
    if (Math.abs(l.x) < BOWL + 0.15 && l.y < 0.02) out.set(entity, part);
  });
  return out;
}

/**
 * How hard something just landed on the handle from above: the largest momentum (mass times speed
 * into the handle, the step before it touched) of the things newly touching it. Something landing
 * in the bowl tips the pan too, but is no hit.
 */
function handleHit(game: Game, e: Entity) {
  const h = e.parts[1], prev: Map<Part, number> = e.rt.approach ?? new Map();
  let hit = 0;
  // Only what comes down beside the bowl: a book landing in the pan and across the handle is no hit.
  const touching = new Set<Part>();
  touchingHandle(game, e, ({ entity, part }) => { if (entity !== e && game.worldToLocal(e.parts[0], part.body.translation()).x > BOWL + 0.1) touching.add(part); });
  for (const q of touching) if (!q.removed && !(e.rt.onHandle as Set<Part> | undefined)?.has(q)) hit = Math.max(hit, prev.get(q) ?? 0);
  e.rt.onHandle = touching;
  // Momentum into the handle from above of everything near it, for the next step.
  const c = h.body.translation(), down = rot(h.body.rotation(), { x: 0, y: 1 }), next = new Map<Part, number>();
  for (const { entity, part } of game.inBox(c, { x: HANDLE.half + 0.4, y: 0.5 })) {
    if (entity === e || part.tag === 'rope') continue;
    const t = part.body.translation();
    if (game.worldToLocal(h, t).y > 0) continue; // below the handle
    const v = part.body.linvel(), hv = h.body.velocityAtPoint(t);
    next.set(part, Math.max(0, (v.x - hv.x) * down.x + (v.y - hv.y) * down.y) * part.body.mass());
  }
  e.rt.approach = next;
  return hit;
}

/** Calls fn for every part in contact with the pan's handle (a collider of the bowl). */
function touchingHandle(game: Game, e: Entity, fn: (other: { entity: Entity; part: Part }) => void) {
  const c = e.rt.handle as RAPIER.Collider;
  game.world.contactPairsWith(c, (o) => {
    let touch = false;
    game.world.contactPair(c, o, (m) => { if (m.numContacts() > 0) touch = true; });
    const info = touch ? game.info(o) : null;
    if (info) fn(info);
  });
}

/**
 * Throws everything in the pan up along its normal, light things at speed v and heavier ones
 * slower, turning over once on the way. Pinned things stay. `tapped`: the clang plays even with
 * the pan empty (a hit on the handle sounds through its own impact).
 */
function flip(game: Game, e: Entity, v: number, tapped: boolean) {
  const p = e.parts[0];
  e.rt.flipAt = game.time;
  const n = rot(p.body.rotation(), { x: 0, y: -1 }), pv = p.body.linvel();
  const c = game.localToWorld(p, { x: 0, y: -0.2 });
  const items = contents(game, e);
  for (const pin of game.pins) items.delete(pin.entity);
  for (const [o] of items) if (o.parts.some((q) => q === game.held)) items.delete(o);
  if (items.size || tapped) sfx('metal', { ...c, strength: 0.7, pitch: 0.75 });
  if (items.size) sfx('whoosh', { ...c, strength: 0.6 });
  for (const [o] of items) {
    const u = v * Math.min(1, FLIP_M / mass(o));
    // Half a turn during the flight up and down (2 u / g), the way the pan turns (towards the
    // handle); a heavy thing barely lifted just hops.
    const spin = u > FLIP_V / 2 ? Math.PI * GRAVITY / (2 * u) : 0;
    for (const q of o.parts) {
      if (q.removed) continue;
      q.body.setLinvel({ x: pv.x + n.x * u, y: pv.y + n.y * u }, true);
      q.body.setAngvel(spin, true);
    }
  }
}

/** Carried into a toaster from the side (lower than its top) it passes through (Game.ghost), rather than knocking the toaster over. */
function passToaster(game: Game, e: Entity) {
  const t = e.parts[0].body.translation();
  for (const o of game.entities.values()) {
    if (o.def.kind !== 'toaster' || o.parts[0].removed) continue;
    const l = game.worldToLocal(o.parts[0], t);
    if (Math.abs(l.x) < 2.1 && l.y > TOASTER_TOP + 0.15) { game.ghost(e); return; }
  }
}

/**
 * Something light carried into the pan (its handle, or the bowl from the side or below) passes
 * through it instead of knocking it off what it stands on; set down into the bowl from above, it
 * stays solid.
 */
function passCarried(game: Game, e: Entity) {
  const other = (game.held!.body.userData as { entity: Entity }).entity, bowl = e.parts[0];
  if (other.rt.ghostGroups && other.rt.ghostBy === e.id) { game.ghost(other); return; } // still inside: stay a ghost
  // Only things lighter than the pan: never what it stands on (a toaster whose lever is pressed).
  if (mass(other) >= mass(e)) return;
  let hit = false;
  touchingHandle(game, e, ({ entity }) => { if (entity === other) hit = true; });
  if (!hit && game.worldToLocal(bowl, game.held!.body.translation()).y > -0.15) game.touching(bowl, ({ entity }) => { if (entity === other) hit = true; });
  if (hit) { game.ghost(other); other.rt.ghostBy = e.id; }
}

/** Let go above a toaster: land centered on its top (the bottom is barely wider than its slot). */
function onToaster(game: Game, e: Entity) {
  const p = e.parts[0], t = p.body.translation();
  for (const o of game.entities.values()) {
    if (o.def.kind !== 'toaster' || o.parts[0].removed) continue;
    const b = o.parts[0], l = game.worldToLocal(b, t);
    if (Math.abs(l.x) > 1.1 || l.y > 0.6 || l.y < -3 || !clearBelow(game, e, o, t, game.localToWorld(b, { x: l.x, y: TOASTER_TOP }).y)) continue;
    if (Math.abs(wrap(b.body.rotation())) > 0.4) continue;
    placeUpright(game, e, b, game.localToWorld(b, { x: 0, y: Math.min(l.y, TOASTER_TOP) }));
    return;
  }
}
