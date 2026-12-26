// Egg: rolls in wobbly curves and cracks when it lands hard, gets whacked from the side or above,
// touches something sharp or is squashed (a rolling pin, a slammed book). Cracked, it is a splat
// whose yolk glues down whatever touches it (and itself to what it lies on), one part per thing;
// grabbing either pulls it loose. Heat cooks
// it: a whole egg goes hard-boiled (bouncy, never cracks), a splat fries and lets go of everything.
// Hidden guide: an egg let go above something hot (a running toaster, a candle) drops right onto it.
import RAPIER from '@dimforge/rapier2d-deterministic-compat';
import { Container } from 'pixi.js';
import { alignOverHeat } from '../assists';
import { Entity, Game, OBJ_GROUPS, Part, Vec, register } from '../game';
import { sfx } from '../sound';
import { sprite } from '../view';

/** Landing speed that cracks it: a fall of about two egg heights. */
const BREAK_V = 6;
/** Speed of something running into it that cracks it (from the side or above; a push from below just lifts it). */
const HIT_V = 5;
/** Cooks above COOK_T °C; done after about COOK_TIME seconds at 300 °C. */
const COOK_T = 60, COOK_TIME = 1.2;
const MAX_GLUE = 4, TEAR = 0.12;
/** The splat lies below the egg's center, so cracking doesn't move it. */
const SPLAT_Y = 0.12;

/** Egg outline: 0.344 wide, 0.444 tall, widest a bit below the middle. */
const SHELL = (() => {
  const pts: number[] = [];
  for (let i = 0; i <= 12; i++) {
    const y = -0.222 + (0.444 * i) / 12, mid = 0.067;
    const k = (y - mid) / (y < mid ? 0.289 : 0.155);
    const w = 0.172 * Math.sqrt(Math.max(0, 1 - k * k));
    pts.push(w, y, -w, y);
  }
  return new Float32Array(pts);
})();

export interface Glue { other: number; part: number; a: Vec; b: Vec; rel: number }

register({
  kind: 'egg',
  gives: ['sticky', 'roll', 'splat'],
  takes: ['heat', 'push', 'sharp', 'launch'],
  material: { heatRate: 0.6, sound: 'soft' },

  create(game, e, x, y) {
    e.state.cook ??= 0;
    e.state.glue ??= [];
    const p = game.addPart(e, x, y, 0, [], new Container());
    build(game, e, p);
    e.rt.joints = [];
  },

  restoreLinks(game, e) {
    e.state.glue = e.state.glue.filter((g: Glue) => glueJoint(game, e, g));
  },

  strokeCut(game, e, old, pieceOf) { glueCut(game, e, old, pieceOf); },

  released(game, e) { if (!e.state.broken) aimAtHeat(game, e); },

  update(game, e, dt) {
    const p = e.parts[0], s = e.state;
    const held = game.held === p;
    if (s.broken && !s.fried) stick(game, e, held);
    cook(game, e, dt);
    if (!s.broken && !s.boiled) {
      const v = p.body.linvel(), prev: Vec = e.rt.v ?? v;
      e.rt.v = { x: v.x, y: v.y };
      const speed = Math.hypot(v.x, v.y), was = Math.hypot(prev.x, prev.y);
      const hit = whacked(game, e), landed = was > BREAK_V && game.time - (e.rt.cushioned ?? -1) >= 0.1 && Math.hypot(v.x - prev.x, v.y - prev.y) > BREAK_V * 0.8 && speed < was;
      if (!held && (landed || hit)) crack(game, e);
    }
    if (e.rt.wasHeld && !held && !s.broken) aimAtHeat(game, e);
    e.rt.wasHeld = held;
  },

  /** Not idle while heat cooks it. */
  idle: (game, e) => e.state.fried || e.state.boiled || !(e.parts[0].T > COOK_T),

  // Pressed under or against something, not blown away (dynamite flings it first; it cracks landing).
  squash(game, e) {
    const v = e.parts[0].body.linvel();
    if (!e.state.broken && !e.state.boiled && Math.hypot(v.x, v.y) < 3) crack(game, e);
  },

  render(game, e) {
    // A hard-boiled egg looks a little warmer.
    if (e.state.boiled && !e.state.broken) (e.parts[0].view.children[0] as any).tint = 0xffe8cc;
    void game;
  },
});

/** (Re)builds the collider and sprite for the egg's current form. */
function build(game: Game, e: Entity, p: Part) {
  const s = e.state;
  while (p.body.numColliders()) game.world.removeCollider(p.body.collider(0), false);
  for (const ch of p.view.removeChildren()) ch.destroy();
  if (s.broken) {
    game.world.createCollider(RAPIER.ColliderDesc.roundCuboid(0.26, 0.025, 0.02).setTranslation(0, SPLAT_Y)
      .setDensity(1).setFriction(1).setRestitution(s.fried ? 0.2 : 0).setCollisionGroups(OBJ_GROUPS), p.body);
    // The yolk dome, so a splat in the toaster's slot sits in the slot, not just on its floor.
    game.world.createCollider(RAPIER.ColliderDesc.ball(s.fried ? 0.06 : 0.07).setTranslation(0, SPLAT_Y - 0.04)
      .setDensity(1).setFriction(1).setCollisionGroups(OBJ_GROUPS), p.body);
    p.view.addChild(sprite(s.fried ? 'egg_fried' : 'egg_splat', 0.64, 0.24, 0, 0.074));
    e.view.zIndex = 3;
  } else {
    game.world.createCollider(RAPIER.ColliderDesc.convexHull(SHELL)!.setDensity(1.2).setFriction(0.5)
      .setRestitution(s.boiled ? 0.55 : 0.1).setCollisionGroups(OBJ_GROUPS), p.body);
    p.view.addChild(sprite('egg', 0.4, 0.51));
  }
}

/**
 * Something sharp, or something that was running fast into it from the side or from above. Speeds
 * are those of the step before the touch: the collision itself has already stopped the hitter.
 */
function whacked(game: Game, e: Entity) {
  const p = e.parts[0], prev: Map<Part, number> = e.rt.approach ?? new Map();
  let hit = false;
  game.touching(p, ({ entity }) => { if (entity.def.material.sharp) hit = true; });
  // Contacts of a hit that fast are often gone again by the next step, so look at the gap instead.
  for (const [part, speed] of prev) if (speed > HIT_V && !part.removed && near(p, part)) hit = true;
  const c = p.body.translation(), v = p.body.linvel(), next = new Map<Part, number>();
  for (const { part } of game.inBox(c, { x: 0.6, y: 0.6 })) {
    if (part === p) continue;
    const o = part.body.translation(), w = part.body.angvel(), ov = part.body.linvel();
    const r = { x: c.x - o.x, y: c.y - o.y }, d = Math.hypot(r.x, r.y) || 1;
    // Velocity of the other part at the egg's center, relative to the egg, towards the egg.
    const rx = ov.x - w * r.y - v.x, ry = ov.y + w * r.x - v.y;
    if (r.y / d > -0.6) next.set(part, (rx * r.x + ry * r.y) / d);
  }
  e.rt.approach = next;
  return hit;
}

function near(p: Part, q: Part) {
  const c = p.body.collider(0);
  for (let i = 0; i < q.body.numColliders(); i++) {
    const o = q.body.collider(i);
    if (!o.isSensor() && c.contactCollider(o, 0.04)) return true;
  }
  return false;
}

function crack(game: Game, e: Entity) {
  const p = e.parts[0], t = p.body.translation(), v = p.body.linvel();
  e.state.broken = true;
  p.body.setRotation(0, true);
  p.body.setAngvel(0, true);
  p.body.setLinvel({ x: v.x * 0.2, y: Math.min(v.y, 0) * 0.2 }, true);
  build(game, e, p);
  game.world.propagateModifiedBodyPositionsToColliders();
  game.fx('bang', t.x, t.y);
  sfx('splat', t);
}

function cook(game: Game, e: Entity, dt: number) {
  const s = e.state, p = e.parts[0];
  if (s.fried || s.boiled || p.T <= COOK_T) return;
  s.cook = Math.min(1, s.cook + dt * (p.T - COOK_T) / (240 * COOK_TIME));
  s.steam = (s.steam ?? 0) - dt;
  if (s.steam <= 0) {
    s.steam = 0.5;
    const t = p.body.translation();
    game.fx('steam', t.x, t.y - 0.1);
    if (s.broken) sfx('sizzle', { ...t, strength: 0.3 }); // frying
  }
  if (s.cook < 1) return;
  if (s.broken) { s.fried = true; unglueAll(game, e); } else s.boiled = true;
  build(game, e, p);
}

// --- sticky yolk ---------------------------------------------------------------------------------

/**
 * Glues touching things (and the floor or whatever it lies on) to the splat; drops torn or grabbed ones.
 * Other sticky things use it too (ketchup), with e.state.glue = [] and e.rt.joints = []; `skip`
 * says what they leave unglued (paint: other paint and its can).
 */
export function stick(game: Game, e: Entity, held: boolean, skip?: (o: Entity) => boolean) {
  const p = e.parts[0], s = e.state;
  if (held) { unglueAll(game, e); return; }
  // Torn loose: the other part is gone, grabbed, or moved away by something other than physics (a
  // hidden guide); the glue joint itself is too stiff for a pull to stretch it that far.
  for (let i = s.glue.length - 1; i >= 0; i--) {
    const g: Glue = s.glue[i], other = target(game, g);
    const a = game.localToWorld(p, g.a);
    const b = other ? (other.part === null ? g.b : game.localToWorld(other.part, g.b)) : null;
    if (!b || (other?.part && game.held === other.part) || Math.hypot(a.x - b.x, a.y - b.y) > TEAR) unglue(game, e, i);
  }
  if (s.glue.length >= MAX_GLUE) return;
  const t = p.body.translation(), add: Glue[] = [];
  // At most one part per thing: a splat gluing a mousetrap's board to its bar jams it for good.
  const has = (other: number) => [...s.glue, ...add].some((g: Glue) => g.other === other);
  // The floor and walls.
  let ground = false;
  game.world.contactPairsWith(p.body.collider(0), (o) => {
    if (o.parent()?.handle !== game.ground.handle) return;
    game.world.contactPair(p.body.collider(0), o, (m) => { if (m.numContacts() > 0) ground = true; });
  });
  if (ground && Math.hypot(p.body.linvel().x, p.body.linvel().y) < 1 && !has(0)) {
    add.push({ other: 0, part: -1, a: { x: 0, y: 0 }, b: { x: t.x, y: t.y }, rel: p.body.rotation() });
  }
  // Of a thing touching it with several parts, the first one (a mousetrap's board, not its bar).
  const touched = new Map<Entity, number>();
  game.touching(p, ({ entity, part }) => {
    const i = entity.parts.indexOf(part);
    if (entity === e || game.held === part || has(entity.id) || skip?.(entity)) return;
    touched.set(entity, Math.min(i, touched.get(entity) ?? i));
  });
  for (const [entity, i] of touched) {
    const part = entity.parts[i], o = part.body.translation();
    add.push({ other: entity.id, part: i, a: game.worldToLocal(p, o), b: { x: 0, y: 0 }, rel: p.body.rotation() - part.body.rotation() });
  }
  for (const g of add.slice(0, MAX_GLUE - s.glue.length)) if (glueJoint(game, e, g)) s.glue.push(g);
}

/** The glued part (part null: the room itself), or null when it is gone. */
function target(game: Game, g: Glue): { part: Part | null } | null {
  if (g.other === 0) return { part: null };
  const o = game.entities.get(g.other), part = o?.parts[g.part];
  return part && !part.removed ? { part } : null;
}

export function glueJoint(game: Game, e: Entity, g: Glue): boolean {
  const t = target(game, g);
  if (!t) return false;
  const j = game.joint(RAPIER.JointData.fixed(g.a, 0, g.b, g.rel), e.parts[0].body, t.part ? t.part.body : game.ground);
  e.rt.joints ??= [];
  e.rt.joints.push(j);
  return true;
}

function unglue(game: Game, e: Entity, i: number) {
  const j = e.rt.joints[i];
  if (j && game.world.getImpulseJoint(j.handle)) game.world.removeImpulseJoint(j, true);
  e.rt.joints.splice(i, 1);
  e.state.glue.splice(i, 1);
}

export function unglueAll(game: Game, e: Entity) {
  for (let i = e.state.glue.length - 1; i >= 0; i--) unglue(game, e, i);
}

/**
 * ObjectDef.strokeCut for what sticks by e.state.glue: glued to drawing `old` at `at` (world; its
 * middle), it stays glued to the piece there.
 */
export function glueCut(game: Game, e: Entity, old: Entity, pieceOf: (local: Vec) => Entity | null, at: Vec = e.parts[0].body.translation()) {
  const s = e.state;
  for (let i = s.glue.length - 1; i >= 0; i--) {
    const g: Glue = s.glue[i];
    if (g.other !== old.id) continue;
    unglue(game, e, i);
    const q = pieceOf(game.worldToLocal(old.parts[0], at)), n: Glue = { ...g, other: q?.id ?? 0, part: 0 };
    if (q && glueJoint(game, e, n)) s.glue.push(n);
  }
}

/** Let go above something hot: line up with it, so the egg lands on the toaster, not beside it. */
const aimAtHeat = (game: Game, e: Entity) => alignOverHeat(game, e, 80, 0.9, [0.4, 4]);
