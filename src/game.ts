// The game world: Rapier physics, entities and the links between them (pins, welds).
//
// Units: 1 world unit is about one hand width; y points down. Every object is an Entity made of
// Parts (one rigid body + its view each). Object behavior lives in src/objects/<kind>.ts.
import { Effects, FxKind } from './fx';
import RAPIER from '@dimforge/rapier2d-deterministic-compat';
import { Container, Sprite } from 'pixi.js';
import { ignite, inCone, passiveSystems, runSystems } from './systems';
import { Noise, quietly, sfx } from './sound';
import { tex } from './view';
import { Box, PBF } from './fluid/pbf';

export const GRAVITY = 20;
export const AMBIENT = 20;
export const STEP = 1 / 60;
/** Safety net: no part moves faster than this (units/s). */
export const MAX_SPEED = 60;
const WIGGLE_MS = 350;
const SMOKE_KEEP = 5;
/** A running machine that stays idle (Game.idle) this long (s) goes to sleep (Game.asleep). */
const SLEEP_AFTER = 2;

/** Collision groups: membership in the high 16 bits, filter in the low 16 bits. */
/** G_LOOSE: a loose rubber band end, which meets objects but not its own pad (rubberband.ts). */
export const G_STATIC = 1, G_OBJ = 2, G_LOOSE = 4, G_ROPE = 8;
export const groups = (member: number, filter: number) => (member << 16) | filter;
export const OBJ_GROUPS = groups(G_OBJ, G_STATIC | G_OBJ | G_LOOSE | G_ROPE);
export const ROPE_GROUPS = groups(G_ROPE, G_STATIC | G_OBJ | G_ROPE);
/** Blades pass through string, so they can close on it and cut. */
export const BLADE_GROUPS = groups(G_OBJ, G_STATIC | G_OBJ);

export type Vec = { x: number; y: number };

export interface Part {
  body: RAPIER.RigidBody;
  view: Container;
  /** Temperature in °C. */
  T: number;
  /** Its temperature before the last step (Game.idle: still warming or cooling). */
  T0?: number;
  /** Seconds of burning left; 0 = not burning. */
  burn: number;
  /** Its flame while it burns (systems.ts ignite). */
  flame?: Sprite;
  /** Burnt out: it does not catch fire again. */
  burnt?: boolean;
  /** How wet it is, 0 (dry) to 1 (soaked), while the machine runs (systems.ts water()). */
  wet?: number;
  /** Optional role inside the entity, e.g. 'rope', 'lever'. */
  tag?: string;
  removed?: boolean;
  /** Velocity and angular velocity after the last step, for impact sounds and hits. */
  lastV?: Vec;
  lastW?: number;
  /** Game time of its last impact sound. */
  lastHit?: number;
}

/** What an object sounds like when it hits something (see Game.impacts). */
export type ImpactSound = 'thud' | 'wood' | 'metal' | 'soft' | 'glass';

export interface Material {
  /** Starts burning above `ignite` °C, burns for `burnTime` seconds. */
  flammable?: { ignite: number; burnTime: number };
  /** Metal: the magnet pulls it, it shorts a running toaster, it clanks. */
  metal?: boolean;
  /** Rises in hot air. */
  airFilled?: boolean;
  /** Floats in water however heavy it is in the game (wood, a ball): water lifts it as if it were wood (fluid/colliders.ts). */
  floats?: boolean;
  /** Pops balloons. */
  sharp?: boolean;
  /** Heat does not pass through it (heatAt in systems.ts): the oven mitt. */
  insulates?: boolean;
  /** Paper and cardboard: water soaks it, it goes dark and soggy (see soggy() in systems.ts) and dries slowly. */
  soaks?: boolean;
  /** How fast temperature follows its surroundings, per second. Default 0.5. */
  heatRate?: number;
  /** Impact sound. Default: metal for metal, soft when air-filled, else thud. */
  sound?: ImpactSound;
}

/** A heat source: temperature `T` at (x, y), fading to ambient over radius `r` (further upwards). */
export interface Emitter { x: number; y: number; T: number; r: number; part?: Part }

/**
 * A wind cone starting at (x, y) blowing along (dx, dy) (unit vector). `hot`: hot air, °C at the
 * start of the cone, fading to ambient at its end; it warms what it blows on (see systems.ts).
 * `from`: the entity blowing it, which its own wind leaves alone. `stop`: where a wall shelters what
 * is behind it (systems.ts sets it).
 */
export interface Wind { x: number; y: number; dx: number; dy: number; len: number; width: number; strength: number; hot?: number; from?: Entity; stop?: number }

/**
 * A light source at (x, y) (see lightAt in systems.ts): a glow fading out over radius `r`, or a beam
 * along (dx, dy) (unit vector) shaped like a wind cone (`len`, `width`), widening by `spread` per unit
 * (default 0.25, as wind). `strength` 1: a lamp right at its bulb. Things in the way cast shadows;
 * `from`, the entity shining it, doesn't.
 */
export interface Light { x: number; y: number; strength: number; r?: number; dx?: number; dy?: number; len?: number; width?: number; spread?: number; from?: Entity }

export interface ObjectDef {
  kind: string;
  /** Dispenser bias tags. gives: what it produces (e.g. 'heat', 'roll'); takes: what triggers it. */
  gives: string[];
  takes: string[];
  /** false for furniture like the trash can. */
  dispensable?: boolean;
  material: Material;
  /** Has a natural up: picking it up stands it upright. */
  upright?: boolean;
  /** Its inside, on its first part, where water and sand stay: moved while the world stands still, what is in it comes along (PBF.carry). */
  holds?: Box;
  /** Electrical appliance: a tap switches it on or off (so does the remote control). */
  appliance?: boolean;
  /** No appliance, but the remote control's aimed click pokes it as a tap does (a toy car: an RC car). Other clicks pass it over. */
  remote?: boolean;
  /** Build parts at (x, y). `e.state` is either fresh ({}), or restored from a snapshot. */
  create(game: Game, e: Entity, x: number, y: number): void;
  /** Recreate links to other entities after a snapshot restore (all entities exist by then). */
  restoreLinks?(game: Game, e: Entity): void;
  update?(game: Game, e: Entity, dt: number): void;
  /**
   * Whether it is idle while the machine runs: nothing about it would change if no step ran
   * (Game.asleep). Without it, an object is idle when its bodies are asleep. Give it one when it
   * changes without a body moving: it counts down (an egg timer), runs (a fan), glows or animates.
   */
  idle?(game: Game, e: Entity): boolean;
  /**
   * Per-frame drawing beyond moving part views (ropes, tints). Returns true while its looks change
   * with the clock alone (performance.now(): a squeeze, a flicker), so main.ts keeps drawing frames.
   */
  render?(game: Game, e: Entity): boolean | void;
  /** Tapped by the player. Return true if handled; otherwise the default nudge applies. */
  poke?(game: Game, e: Entity, part: Part, p: Vec): boolean;
  /**
   * Tapped in build mode: set how it starts (lit, switched on, lever down), without starting
   * anything. Without it a tap in build mode does nothing.
   */
  buildPoke?(game: Game, e: Entity, part: Part, p: Vec): void;
  /**
   * The player let go of it in build mode (build.ts), after the catchRelease guides: the guides it
   * runs in update() on the first step after it is let go, where they apply without physics (an egg
   * let go above a candle moves over it). Return true when it stays where it is instead of settling
   * down (a gear let go in mid-air waits there for a tack).
   */
  released?(game: Game, e: Entity): boolean | void;
  /** The player just took hold of it, before what is joined to it is gathered to move along (a standing nail pulls itself out). */
  grabbed?(game: Game, e: Entity, part: Part): void;
  /**
   * Taken by `part` while the world stands still: true when that part moves with the finger on its
   * own, instead of the object with all that is joined to it (a yo-yo's spool pulled away from its
   * tacked loop, paying out string).
   */
  dragsAlone?(game: Game, e: Entity, part: Part): boolean;
  /**
   * `by`, joined to it, is dragged or let go while building: true when it stays where it is instead
   * of moving along (rigidGroup), and keeps up with `by` by itself (a rope tied to a shelf and a
   * bucket: only its bucket end follows the bucket).
   */
  staysPut?(game: Game, e: Entity, by: Entity): boolean;
  emitters?(game: Game, e: Entity): Emitter[];
  winds?(game: Game, e: Entity): Wind[];
  lights?(game: Game, e: Entity): Light[];
  /**
   * A beam `l` (a light, or a click with strength 0) shines towards it: the beam it sends on from
   * where `l` meets it (a mirror's reflection, what passes a lens), or null. See systems.ts.
   */
  bend?(game: Game, e: Entity, l: Light): Light | null;
  /** A loud sound happened somewhere in the room (see LOUD in sound.ts), on the step after it. */
  hear?(game: Game, e: Entity, noise: Noise): void;
  /**
   * Something (`by`) ran into its part hard: it lost `speed` units/s against it at `at` (world), just
   * now. For switches that a marble or a toppling domino flips (toaster.ts).
   */
  hit?(game: Game, e: Entity, part: Part, at: Vec, speed: number, by: Entity): void;
  /** The player let go of `other` (see assists.ts). Return true if this object took it, e.g. into a slot. */
  catchRelease?(game: Game, e: Entity, other: Entity): boolean;
  /**
   * A tack is dropped at `at` on a fixed board (which takes no tacks): true when that tack would
   * make the board part of this object (an arm on a pinwheel's hub), so the board turns loose
   * cardboard and keeps the tack.
   */
  takesArm?(game: Game, e: Entity, at: Vec): boolean;
  /** Where it hangs from on a hook (its handle), part-local on its main part; without it, the point nearest the hook. */
  hangAt?: Vec;
  /** Something heavy landed on it hard (a slammed book). */
  squash?(game: Game, e: Entity): void;
  /** A burning part ran out of fuel. Default: the whole entity disappears. */
  burnOut?(game: Game, e: Entity, part: Part): void;
  /**
   * Drawing `old` is cut in pieces (cutStroke in strokes.ts) and goes next: what it holds on to there
   * by entity id (a tie, glue, an axle) goes over to `pieceOf(local)`, the piece at that point of
   * `old` (null: a piece too short to keep, which is gone). The pieces have `old`'s frame, so
   * anchors local to `old` stay valid on them.
   */
  strokeCut?(game: Game, e: Entity, old: Entity, pieceOf: (local: Vec) => Entity | null): void;
}

export interface Entity {
  id: number;
  def: ObjectDef;
  /** JSON-safe state, saved in snapshots. */
  state: Record<string, any>;
  /** Runtime-only objects (joints, graphics), rebuilt by create/restoreLinks. */
  rt: Record<string, any>;
  parts: Part[];
  view: Container;
  removed?: boolean;
}

export interface Pin { entity: Entity; part: Part; local: Vec; world: Vec; joint: RAPIER.ImpulseJoint; view: Sprite }

export interface PartState { x: number; y: number; a: number; vx: number; vy: number; w: number; T: number; burn: number }
export interface Snapshot {
  v: 1;
  entities: { id: number; kind: string; state: any; parts: (PartState | null)[] }[];
  pins: { e: number; part: number; lx: number; ly: number; wx: number; wy: number }[];
  seed?: number;
}

export const registry = new Map<string, ObjectDef>();
export function register(def: ObjectDef) { registry.set(def.kind, def); }

/**
 * Joint motors that only reach Rapier when their settings change: configuring a motor wakes the
 * bodies on the joint, so doing it every step keeps them from ever falling asleep.
 */
export function motorPosition(j: RAPIER.UnitImpulseJoint, target: number, stiffness: number, damping: number) {
  const key = `p${target},${stiffness},${damping}`;
  if ((j as any).motorKey === key) return;
  (j as any).motorKey = key;
  j.configureMotorPosition(target, stiffness, damping);
}
export function motorVelocity(j: RAPIER.UnitImpulseJoint, target: number, factor: number) {
  const key = `v${target},${factor}`;
  if ((j as any).motorKey === key) return;
  (j as any).motorKey = key;
  j.configureMotorVelocity(target, factor);
}

/** p is on the main part of e, which has a natural up and lies tipped over. */
function onFallenBody(e: Entity, p: Vec) {
  const b = e.parts[0];
  if (!e.def.upright || b.removed || Math.cos(b.body.rotation()) > 0.5) return false;
  for (let i = 0; i < b.body.numColliders(); i++) if (!b.body.collider(i).isSensor() && b.body.collider(i).containsPoint(p)) return true;
  return false;
}

/** A collider that is a thin wire (a coat hanger's): a capsule no thicker than this radius. */
const WIRE_R = 0.04;
const thinWire = (c: RAPIER.Collider) => c.shapeType() === RAPIER.ShapeType.Capsule && c.radius() <= WIRE_R;
/** Small things (a peg, a paper clip, a marble) cover less than this, all their solid parts together. */
const SMALL_AREA = 0.25;
function area(e: Entity) {
  let a = 0;
  for (const p of e.parts) for (let i = 0; !p.removed && i < p.body.numColliders(); i++) {
    const c = p.body.collider(i);
    if (!c.isSensor() && (c.collisionGroups() & G_OBJ) !== 0) a += c.volume();
  }
  return a;
}

/** All of an entity's parts together weigh this much. */
export function mass(e: Entity) { return e.parts.reduce((m, q) => m + (q.removed ? 0 : q.body.mass()), 0); }

/**
 * The weight resting on `colliders`, in mass units, from the contact impulses of the last step:
 * contacts whose normal points within 60° of `up` (a unit vector out of the face weighed), with
 * other objects only (not the floor or walls). E.g. weightOn(game, [p.body.collider(0)], { x: 0, y: -1 }).
 */
export function weightOn(game: Game, colliders: RAPIER.Collider[], up: Vec) { return pressOn(game, colliders, up).w; }

/**
 * weightOn() (w), and where it presses: `at`, the middle of what rests there, weighted by how hard
 * each presses (null with nothing there). E.g. { w: 0.2, at: { x: 1, y: -0.6 } } for a marble on a board.
 */
export function pressOn(game: Game, colliders: RAPIER.Collider[], up: Vec): { w: number; at: Vec | null } {
  let sum = 0, x = 0, y = 0;
  for (const c of colliders) game.world.contactPairsWith(c, (o) => {
    const by = game.info(o);
    if (!by) return;
    game.world.contactPair(c, o, (m, flipped) => {
      const n = m.normal(), k = flipped ? -1 : 1;
      if ((n.x * up.x + n.y * up.y) * k < 0.5) return;
      let j = 0;
      for (let i = 0; i < m.numContacts(); i++) j += m.contactImpulse(i);
      const t = by.part.body.translation();
      sum += j; x += t.x * j; y += t.y * j;
    });
  });
  return { w: sum / (STEP * GRAVITY), at: sum ? { x: x / sum, y: y / sum } : null };
}

/** p is on another part of e than `lever`, nearer its middle than the lever's (a yo-yo's spool below its loop; not a box's side by its crank's knob). */
function onOtherPart(e: Entity, lever: Part, p: Vec) {
  const d = (q: Part) => { const t = q.body.translation(); return Math.hypot(t.x - p.x, t.y - p.y); }, dl = d(lever);
  return e.parts.some((q) => {
    if (q === lever || q.removed || q.tag === 'rope' || d(q) >= dl) return false;
    for (let i = 0; i < q.body.numColliders(); i++) if (!q.body.collider(i).isSensor() && q.body.collider(i).containsPoint(p)) return true;
    return false;
  });
}

export const rot = (a: number, v: Vec): Vec => ({ x: v.x * Math.cos(a) - v.y * Math.sin(a), y: v.x * Math.sin(a) + v.y * Math.cos(a) });
/** Angle `a` wrapped into -π..π: wrap(3 * Math.PI / 2) is -Math.PI / 2. */
export const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));

export class Game {
  /**
   * Rapier's world, new on every clear() (so on every load): its handles and solver order depend on
   * everything that ever ran in it, and a machine loaded into a fresh world runs the same way every time.
   */
  world!: RAPIER.World;
  ground!: RAPIER.RigidBody;
  /** Stands in for the body of every removed part (see dropPart). No colliders, never moves things. */
  deadBody!: RAPIER.RigidBody;
  /** The finger's body, which pulls what it drags in a running world (input.ts). */
  cursor!: RAPIER.RigidBody;
  /** The room's walls and floor (addStatic), for every new world. */
  private statics: RAPIER.ColliderDesc[] = [];
  /** Handles of the joints noContacts() made in each world, which join nothing. */
  private passes = new WeakMap<RAPIER.World, Set<number>>();
  entities = new Map<number, Entity>();
  pins: Pin[] = [];
  nextId = 1;
  time = 0;
  paused = false;
  /** True while a running machine rests and physics steps are skipped; input calls wake(). */
  asleep = false;
  wake(): void { this.asleep = false; this.quietSince = this.time; }
  /** Game time since which the running machine has been idle (idle()): input (wake()) starts it afresh. */
  private quietSince = 0;
  /** runSystems said something still changes, in the last step. */
  private systemsBusy = false;
  /**
   * Build mode: the world stands still (advance() does nothing) while the player sets a machine up;
   * see build.ts. Off, it runs. main.ts switches it; game.step() runs either way.
   */
  building = false;
  /** Called at the start of every step (input.ts turns what a finger carries). */
  beforeStep: (() => void) | null = null;
  winds: Wind[] = [];
  emitters: Emitter[] = [];
  /** Parts of insulating things (Material.insulates), collected with the emitters (systems.ts heatAt). */
  insulators: Part[] = [];
  lights: Light[] = [];
  /** Loud sounds since the last step, for ObjectDef.hear. */
  private noises: Noise[] = [];
  /** Game time each looping loud sound (an alarm ringing) was last heard: a loop counts once, when it starts. */
  private loopsHeard = new Map<string, number>();
  /** Entity part currently held by the player (systems leave it alone where it matters). */
  held: Part | null = null;
  private acc = 0;
  /** State of random(); saved with snapshots, so a restored machine replays the same way. */
  seed = 0x9e3779b9;
  /** Short-lived effects (fx.ts); game.fx() adds the usual ones, clicks.ts draws its beam here. */
  readonly effects: Effects;
  /** Decals on the floor (view.ts decal(); ink marks), behind the objects. */
  readonly decals = new Container();
  private fxTime = 0;
  /** Smoke puffs (game.fx('smoke')) of the last SMOKE_KEEP seconds of a running world, for what smells smoke (the smoke detector). */
  smoke: { x: number; y: number; t: number }[] = [];
  /** Water and sand particles (fluid/pbf.ts), coupled to the bodies of the running world; clear() empties it, so they are never in a snapshot. */
  readonly fluid = new PBF(() => this.world);

  constructor(public layer: Container, public pinLayer: Container) {
    this.layer.sortableChildren = true;
    this.newWorld();
    this.effects = new Effects(layer);
    this.decals.zIndex = -1;
    layer.addChild(this.decals);
  }

  private newWorld() {
    this.world?.free();
    this.world = new RAPIER.World({ x: 0, y: GRAVITY });
    this.ground = this.world.createRigidBody(RAPIER.RigidBodyDesc.fixed());
    this.deadBody = this.world.createRigidBody(RAPIER.RigidBodyDesc.fixed().setTranslation(0, 1000));
    this.cursor = this.world.createRigidBody(RAPIER.RigidBodyDesc.kinematicPositionBased());
    for (const d of this.statics) this.world.createCollider(d, this.ground);
  }

  /** A static collider of the room (its floor and walls), in this world and every new one. */
  addStatic(desc: RAPIER.ColliderDesc) {
    this.statics.push(desc.setCollisionGroups(groups(G_STATIC, G_OBJ | G_LOOSE | G_ROPE)).setFriction(0.8));
    return this.world.createCollider(desc, this.ground);
  }

  add(kind: string, x: number, y: number, state: Record<string, any> = {}, id?: number): Entity {
    const def = registry.get(kind);
    if (!def) throw new Error(`unknown object ${kind}`);
    const e: Entity = { id: id ?? this.nextId++, def, state, rt: {}, parts: [], view: new Container() };
    this.nextId = Math.max(this.nextId, e.id + 1);
    this.layer.addChild(e.view);
    def.create(this, e, x, y);
    this.entities.set(e.id, e);
    return e;
  }

  /** New dynamic part at (x, y) with the given colliders. Colliders default to the object collision group. */
  addPart(e: Entity, x: number, y: number, angle: number, colliders: RAPIER.ColliderDesc[], view: Container, tag?: string): Part {
    const body = this.world.createRigidBody(RAPIER.RigidBodyDesc.dynamic().setTranslation(x, y).setRotation(angle).setCcdEnabled(true));
    for (const c of colliders) this.world.createCollider(c, body);
    const part: Part = { body, view, T: AMBIENT, burn: 0, tag };
    body.userData = { entity: e, part };
    // Water and sand asleep where it appears (a board drawn through a puddle) are pushed out of it.
    this.fluid.pool.asleep = false;
    e.view.addChild(view);
    e.parts.push(part);
    return part;
  }

  /** Joint between two parts. Contacts between them are off, since joined parts usually overlap. */
  joint(data: RAPIER.JointData, a: RAPIER.RigidBody, b: RAPIER.RigidBody) {
    const j = this.world.createImpulseJoint(data, a, b, true);
    j.setContactsEnabled(false);
    return j;
  }

  /**
   * A joint that holds nothing (a rope far longer than the room) but turns contacts between a and b
   * off: meshed gears, a peg just taken off a board. It joins nothing (see links), so taking one
   * of them doesn't take the other along.
   */
  noContacts(a: RAPIER.RigidBody, b: RAPIER.RigidBody) {
    const j = this.joint(RAPIER.JointData.rope(1000, { x: 0, y: 0 }, { x: 0, y: 0 }), a, b);
    let set = this.passes.get(this.world);
    if (!set) this.passes.set(this.world, (set = new Set()));
    set.add(j.handle);
    return j;
  }

  /** Joint `j` joins its bodies: it is not one of noContacts(). */
  links(j: RAPIER.ImpulseJoint) { return !this.passes.get(this.world)?.has(j.handle); }

  remove(e: Entity) {
    if (e.removed) return;
    e.removed = true;
    for (const p of e.parts) this.dropPart(e, p);
    e.view.destroy({ children: true });
    this.entities.delete(e.id);
  }

  /** Remove one part (a burnt rope segment) but keep the entity. */
  removePart(e: Entity, p: Part) {
    this.dropPart(e, p);
    p.view.destroy({ children: true });
    if (e.parts.every((q) => q.removed)) this.remove(e);
  }

  private dropPart(e: Entity, p: Part) {
    if (p.removed) return;
    p.removed = true;
    for (const pin of this.pins.filter((pin) => pin.part === p)) this.removePin(pin);
    if (this.held === p) this.held = null;
    this.world.removeRigidBody(p.body);
    // What lay on it falls: water and sand too.
    this.fluid.pool.asleep = false;
    // Safety net: code that forgets to check `removed` talks to an inert body instead of a freed
    // one (calling into a freed Rapier body kills the whole engine, and the player's room with it).
    p.body = this.deadBody;
    void e;
  }

  info(c: RAPIER.Collider): { entity: Entity; part: Part } | null {
    const ud = c.parent()?.userData as { entity: Entity; part: Part } | undefined;
    return ud && !ud.part.removed ? ud : null;
  }

  /**
   * Point queries go over every collider directly instead of Rapier's query tree, which only
   * catches up on the next physics step (so it misses things drawn or moved while paused).
   */
  private *solidColliders() {
    for (const entity of this.entities.values()) {
      for (const part of entity.parts) {
        if (part.removed) continue;
        for (let i = 0; i < part.body.numColliders(); i++) {
          const c = part.body.collider(i);
          if (!c.isSensor()) yield { c, entity, part };
        }
      }
    }
  }

  /**
   * What a finger at p means: a small handle (a lever) within a third of `radius` (they are
   * hard to hit), else the topmost object part under p, else a handle or anything else within `radius`
   * (a drawing within `strokeRadius`). Near, but not on, only counts what objects bump into: a
   * stroke drawn across a pinwheel's wheel and stick, which only meet the floor, still draws.
   * A finger on the body of a fallen upright thing (a vacuum on its back), or on another part of the
   * handle's own object nearer that part's middle (a yo-yo's spool, below its loop), means that, not
   * the handle;
   * one on an object means the object, not a string lying across it (one tied on to it there: the string);
   * one on an object drawn over the handle (an oven mitt on a pan's handle) means that object;
   * and one on or by a thin wire (a coat hanger) within a third of `radius` of a small thing (a peg
   * clipped on it) means the small thing.
   */
  partAt(p: Vec, radius: number, strokeRadius = radius): { entity: Entity; part: Part } | null {
    let best: { entity: Entity; part: Part } | null = null;
    const h = radius > 0 ? this.nearest(p, (_, part) => part.tag === 'lever') : null;
    if (h && h.dist <= radius / 3 && !(h.dist > 0 && (onFallenBody(h.entity, p) || onOtherPart(h.entity, h.part, p))) && !this.drawnOver(h.entity, p)) return h;
    // A string lying across an object doesn't take the finger from it, unless it is tied on to it there.
    let rope: { entity: Entity; part: Part } | null = null, bestC: RAPIER.Collider | null = null;
    for (const { c, entity, part } of this.solidColliders()) {
      if (!c.containsPoint(p)) continue;
      const top = part.tag === 'rope' ? rope : best;
      if (top && entity.view.zIndex < top.entity.view.zIndex) continue;
      if (part.tag === 'rope') rope = { entity, part }; else { best = { entity, part }; bestC = c; }
    }
    if (rope && (!best || this.joined(rope.entity, best.entity))) best = rope;
    const meets = (c: RAPIER.Collider) => (c.collisionGroups() & G_OBJ) !== 0;
    // On or by a thin wire (a coat hanger's), a small thing within a third of `radius` (a peg clipped on its bar) means that thing.
    const small = radius > 0 ? this.nearest(p, (e, q, c) => e.def.kind !== 'stroke' && q.tag !== 'rope' && meets(c) && !thinWire(c) && area(e) < SMALL_AREA) : null;
    const byWire = (e: Entity) => !!small && small.entity !== e && small.dist <= radius / 3;
    if (best && best !== rope && bestC && thinWire(bestC) && byWire(best.entity)) return small;
    if (best || radius <= 0) return best;
    if (h && h.dist <= radius) return h;
    const o = this.nearest(p, (e, _, c) => e.def.kind !== 'stroke' && meets(c)), s = this.nearest(p, (e, _, c) => e.def.kind === 'stroke' && meets(c));
    const wire = o && o.part.tag !== 'rope' && byWire(o.entity) ? this.nearest(p, (e, q, c) => e === o.entity && q.tag !== 'rope' && thinWire(c)) : null;
    if (o && wire && wire.dist <= o.dist) return small;
    const near = [o && o.dist <= radius ? o : null, s && s.dist <= strokeRadius ? s : null].filter((n) => n !== null);
    return near.sort((a, b) => a.dist - b.dist)[0] ?? null;
  }

  /** An object (not a drawing) drawn over `e` covers p: an oven mitt on a pan's handle. */
  private drawnOver(e: Entity, p: Vec): boolean {
    for (const { c, entity } of this.solidColliders()) if (entity !== e && entity.def.kind !== 'stroke' && entity.view.zIndex > e.view.zIndex && c.containsPoint(p)) return true;
    return false;
  }

  /** Some part of `a` has a joint to a part of `b`. */
  joined(a: Entity, b: Entity): boolean {
    let found = false;
    for (const p of a.parts) {
      if (p.removed) continue;
      this.world.impulseJoints.forEachJointHandleAttachedToRigidBody(p.body.handle, (h) => {
        const j = this.world.getImpulseJoint(h);
        if (!j || !this.links(j)) return;
        for (const o of [j.body1(), j.body2()]) if ((o.userData as { entity?: Entity } | undefined)?.entity === b) found = true;
      });
    }
    return found;
  }

  /** Closest point on any object accepted by `filter`. */
  nearest(p: Vec, filter: (e: Entity, part: Part, c: RAPIER.Collider) => boolean): { entity: Entity; part: Part; point: Vec; dist: number; inside: boolean } | null {
    let best: { entity: Entity; part: Part; point: Vec; dist: number; inside: boolean } | null = null;
    for (const { c, entity, part } of this.solidColliders()) {
      if (!filter(entity, part, c)) continue;
      const pr = c.projectPoint(p, false);
      if (!pr) continue;
      const d = pr.isInside ? 0 : Math.hypot(pr.point.x - p.x, pr.point.y - p.y);
      if (!best || d < best.dist) best = { entity, part, point: { x: pr.point.x, y: pr.point.y }, dist: d, inside: pr.isInside };
    }
    return best;
  }

  /** Calls fn for every part touching part `p` (contacts and sensor overlaps). fn must not change bodies. */
  touching(p: Part, fn: (other: { entity: Entity; part: Part }) => void) {
    for (let i = 0; i < p.body.numColliders(); i++) {
      const c = p.body.collider(i);
      this.world.contactPairsWith(c, (o) => {
        let touch = false;
        this.world.contactPair(c, o, (m) => { if (m.numContacts() > 0) touch = true; });
        const info = touch ? this.info(o) : null;
        if (info && info.part !== p) fn(info);
      });
      this.world.intersectionPairsWith(c, (o) => {
        const info = this.info(o);
        if (info && info.part !== p) fn(info);
      });
    }
  }

  /** Parts overlapping a sensor collider. (Returns a list: changing bodies inside Rapier callbacks is not allowed.) */
  inSensor(sensor: RAPIER.Collider): { entity: Entity; part: Part }[] {
    const out: { entity: Entity; part: Part }[] = [];
    // One entry per part, however many of its colliders overlap.
    this.world.intersectionPairsWith(sensor, (o) => { const i = this.info(o); if (i && !out.some((q) => q.part === i.part)) out.push(i); });
    return out;
  }

  /** Distinct object parts whose colliders' bounding boxes touch the box around `c`. */
  inBox(c: Vec, half: Vec): { entity: Entity; part: Part }[] {
    const seen = new Set<Part>(), out: { entity: Entity; part: Part }[] = [];
    this.world.collidersWithAabbIntersectingAabb(c, half, (col) => {
      const i = this.info(col);
      if (i && !seen.has(i.part)) { seen.add(i.part); out.push(i); }
      return true;
    });
    return out;
  }

  localToWorld(part: Part, v: Vec): Vec {
    const t = part.body.translation();
    const r = rot(part.body.rotation(), v);
    return { x: t.x + r.x, y: t.y + r.y };
  }

  worldToLocal(part: Part, p: Vec): Vec {
    const t = part.body.translation();
    return rot(-part.body.rotation(), { x: p.x - t.x, y: p.y - t.y });
  }

  windAt(p: Vec): number {
    let s = 0;
    for (const w of this.winds) s += w.strength * inCone(w, p);
    return s;
  }

  // --- pins ------------------------------------------------------------------------------------

  /** Pins the object at `p`; a near miss up to `reach` away pins the closest point of the nearest object. */
  addPin(p: Vec, reach = 0.08): Pin | null {
    const s = this.pinSpot(p, reach);
    return s && this.pinAt(s.entity, s.part, this.worldToLocal(s.part, s.world), s.world);
  }

  /** What addPin(p, reach) would pin, and where. */
  pinSpot(p: Vec, reach = 0.08): { entity: Entity; part: Part; world: Vec } | null {
    const hit = this.partAt(p, 0);
    if (hit) return { ...hit, world: p };
    const n = this.nearest(p, () => true);
    if (!n || n.dist > reach) return null;
    // Just inside the edge, so the tack sits on the object rather than on its outline.
    const d = Math.max(n.dist, 1e-6), k = 0.03 / d;
    return { entity: n.entity, part: n.part, world: { x: n.point.x + (n.point.x - p.x) * k, y: n.point.y + (n.point.y - p.y) * k } };
  }

  pinAt(entity: Entity, part: Part, local: Vec, world: Vec): Pin {
    const joint = this.world.createImpulseJoint(RAPIER.JointData.revolute(world, local), this.ground, part.body, true);
    const view = new Sprite(tex('pin'));
    view.anchor.set(0.5, 0.9);
    view.width = 0.25;
    view.height = 0.3;
    view.position.set(world.x, world.y);
    this.pinLayer.addChild(view);
    const pin = { entity, part, local, world, joint, view };
    this.pins.push(pin);
    return pin;
  }

  /** The part moved (build mode moves tacked things rigidly): the tack goes along, pinning the same spot. */
  movePin(pin: Pin) {
    if (pin.part.removed) return;
    pin.world = this.localToWorld(pin.part, pin.local);
    this.world.removeImpulseJoint(pin.joint, true);
    pin.joint = this.world.createImpulseJoint(RAPIER.JointData.revolute(pin.world, pin.local), this.ground, pin.part.body, true);
    pin.view.position.set(pin.world.x, pin.world.y);
  }

  removePin(pin: Pin) {
    this.pins = this.pins.filter((p) => p !== pin);
    if (!pin.part.removed) this.world.removeImpulseJoint(pin.joint, true);
    pin.view.destroy();
  }

  // --- ghosting --------------------------------------------------------------------------------
  // A carried object that gets stuck behind another one passes through objects (never walls or the
  // floor) until it is free again, so lifting a marble past a ramp doesn't leave it under the ramp.

  /** Start ghosting `e`; it stays a ghost while e.rt.wantGhost is set, then until nothing overlaps it. */
  ghost(e: Entity) {
    e.rt.wantGhost = true;
    if (e.rt.ghostGroups) return;
    const saved = new Map<number, number>();
    for (const p of e.parts) for (let i = 0; !p.removed && i < p.body.numColliders(); i++) {
      const c = p.body.collider(i);
      if (c.isSensor()) continue;
      saved.set(c.handle, c.collisionGroups());
      c.setCollisionGroups(groups(c.collisionGroups() >>> 16, G_STATIC));
    }
    e.rt.ghostGroups = saved;
    e.view.alpha = 0.7;
  }

  /** Stop ghosting `e` now, overlapping or not (a thing put in the pulley's basket). */
  unghost(e: Entity) {
    const saved = e.rt.ghostGroups as Map<number, number> | undefined;
    if (!saved) return;
    for (const p of e.parts) for (let i = 0; !p.removed && i < p.body.numColliders(); i++) {
      const c = p.body.collider(i), g = saved.get(c.handle);
      if (g !== undefined) c.setCollisionGroups(g);
    }
    e.rt.ghostGroups = undefined;
    e.rt.wantGhost = false;
    e.view.alpha = 1;
  }

  private updateGhosts() {
    for (const e of this.entities.values()) {
      const saved = e.rt.ghostGroups as Map<number, number> | undefined;
      if (saved && !e.rt.wantGhost && !this.overlapsOthers(e, saved)) this.unghost(e);
    }
  }

  private overlapsOthers(e: Entity, saved: Map<number, number>) {
    for (const p of e.parts) for (let i = 0; !p.removed && i < p.body.numColliders(); i++) {
      const c = p.body.collider(i), g = saved.get(c.handle);
      if (g === undefined) continue;
      // Only collect handles inside the query: calling into Rapier from its callbacks panics.
      const hits: number[] = [];
      this.world.intersectionsWithShape(c.translation(), c.rotation(), c.shape, (o) => { hits.push(o.handle); return true; },
        RAPIER.QueryFilterFlags.EXCLUDE_SENSORS | RAPIER.QueryFilterFlags.EXCLUDE_FIXED, g);
      for (const h of hits) if (this.info(this.world.getCollider(h))?.entity !== e) return true;
    }
    return false;
  }

  // --- sounds and beams ------------------------------------------------------------------------

  /** A loud sound was played (main.ts passes on what sound.ts reports). Ignored while building. */
  heard(n: Noise) {
    if (this.building) return;
    if (n.loop) {
      const last = this.loopsHeard.get(n.loop);
      this.loopsHeard.set(n.loop, this.time);
      if (last !== undefined && this.time - last < 0.25) return;
    }
    this.noises.push(n);
  }

  /** The first solid object part on the ray from `o` along unit vector `d` within `len`, skipping entities `skip` accepts. */
  rayHit(o: Vec, d: Vec, len: number, skip: (e: Entity) => boolean): { entity: Entity; part: Part; toi: number } | null {
    const hit = this.world.castRay(new RAPIER.Ray(o, d), len, true, RAPIER.QueryFilterFlags.EXCLUDE_SENSORS,
      undefined, undefined, undefined, (c) => { const i = this.info(c); return !!i && !skip(i.entity); });
    const i = hit && this.info(hit.collider);
    return i ? { ...i, toi: hit.timeOfImpact } : null;
  }

  // --- simulation ------------------------------------------------------------------------------

  /** Advance by real elapsed seconds, in fixed steps. */
  advance(elapsed: number) {
    if (this.paused || this.building || this.asleep) return;
    this.acc = Math.min(this.acc + elapsed, STEP * 4);
    while (this.acc >= STEP) {
      this.acc -= STEP;
      this.step();
      if (!this.idle()) this.quietSince = this.time;
      else if (this.time - this.quietSince >= SLEEP_AFTER - 1e-9) { this.asleep = true; this.acc = 0; return; }
    }
  }

  /**
   * Nothing would change if the next step didn't run: every body asleep, the water and sand too,
   * no part warming or cooling (temperatures settle: systems.ts towards()), burning or drying, no
   * sound or effect under way, nothing held, and every object idle by itself (ObjectDef.idle). Lit
   * flames flicker: a lit thing is never idle.
   */
  idle(): boolean {
    if (this.held || this.noises.length || this.smoke.length || this.systemsBusy || this.effects.busy) return false;
    if (this.fluid.pool.n && !this.fluid.pool.asleep) return false;
    for (const e of this.entities.values()) {
      if (e.state.lit === true || e.rt.ghostGroups || (e.def.idle && !e.def.idle(this, e))) return false;
      for (const p of e.parts) {
        if (p.removed) continue;
        if (p.T !== p.T0) return false;
        const b = p.body;
        if (b.isDynamic() ? !b.isSleeping() : b.isKinematic() && (b.linvel().x || b.linvel().y || b.angvel())) return false;
      }
    }
    return true;
  }

  /**
   * Brings what the world knows up to date without moving anything: the query tree, contacts and
   * sensor overlaps (a step of zero length), heat sources and winds. For build mode, where
   * no steps run but the guides still ask what is where.
   */
  refresh() {
    // A step of zero length leaves Rapier dividing by zero on the next real step (it compares step
    // lengths) and panicking: so a millionth of a second, and everything put back as it was. Without
    // solver iterations: impulses solved over a millionth of a second are huge, and the next real
    // step starts from them (things flew off right after a load).
    const kept: [RAPIER.RigidBody, RAPIER.Vector, number, RAPIER.Vector, number][] = [];
    this.world.bodies.forEach((b) => { if (b.isDynamic()) kept.push([b, b.translation(), b.rotation(), b.linvel(), b.angvel()]); });
    const dt = this.world.timestep, iters = this.world.numSolverIterations;
    this.world.timestep = 1e-6;
    this.world.numSolverIterations = 0;
    this.world.step();
    this.world.timestep = dt;
    this.world.numSolverIterations = iters;
    for (const [b, t, a, v, w] of kept) {
      b.setTranslation(t, false);
      b.setRotation(a, false);
      b.setLinvel(v, false);
      b.setAngvel(w, false);
    }
    this.world.propagateModifiedBodyPositionsToColliders();
    passiveSystems(this);
  }

  step() {
    this.beforeStep?.();
    // Safety net: whatever escapes the room (squeezed through the floor, flung off) disappears.
    if (Math.round(this.time / STEP) % 30 === 0) {
      for (const e of [...this.entities.values()]) {
        const t = e.parts.find((p) => !p.removed)?.body.translation();
        if (t && (t.y > 6 || t.y < -60 || Math.abs(t.x) > 45)) this.remove(e);
      }
    }
    this.updateGhosts();
    for (const e of this.entities.values()) for (const p of e.parts) p.T0 = p.T;
    const noises = this.noises;
    this.noises = [];
    for (const n of noises) for (const e of [...this.entities.values()]) if (!e.removed) e.def.hear?.(this, e, n);
    this.systemsBusy = runSystems(this, STEP);
    for (const e of [...this.entities.values()]) if (!e.removed) e.def.update?.(this, e, STEP);
    this.world.step();
    this.clampSpeeds();
    this.impacts();
    this.fluid.step(STEP);
    this.time += STEP;
    while (this.smoke.length && this.time - this.smoke[0].t >= SMOKE_KEEP) this.smoke.shift();
  }

  /** A part squeezed out between two others can leave at hundreds of units/s: slow it to MAX_SPEED. */
  private clampSpeeds() {
    for (const e of this.entities.values()) for (const p of e.parts) {
      if (p.removed || p.body.isSleeping()) continue;
      const v = p.body.linvel(), s = Math.hypot(v.x, v.y);
      if (s > MAX_SPEED) p.body.setLinvel({ x: (v.x * MAX_SPEED) / s, y: (v.y * MAX_SPEED) / s }, true);
    }
  }

  /**
   * Impact sounds, from velocity changes: a part whose speed along its direction of travel dropped
   * sharply in one step hit something (gravity's own change is taken out first). Changes that only
   * turn it (a crank arm going round) or speed it up (a kick, the toaster's spring) are no impacts.
   * Loudness grows with the speed lost and the part's mass; heavier things sound lower. A thing a
   * trampoline just threw back (it marks it `rt.cushioned`) boings instead. Whatever it ran into
   * hears about it (ObjectDef.hit).
   */
  private impacts() {
    const g = GRAVITY * STEP;
    const hits: (() => void)[] = [];
    for (const e of this.entities.values()) {
      const held = !!this.held && e.parts.includes(this.held);
      for (const p of e.parts) {
        if (p.removed || p.tag === 'rope') continue;
        const v = p.body.linvel(), prev = p.lastV, w = p.body.angvel(), prevW = p.lastW ?? w;
        p.lastV = { x: v.x, y: v.y };
        p.lastW = w;
        if (!prev || held) continue;
        const dvx = v.x - prev.x, dvy = v.y - prev.y - g * p.body.gravityScale();
        const sp = Math.hypot(prev.x, prev.y), dv = Math.hypot(dvx, dvy);
        const lost = sp > 0 ? -(dvx * prev.x + dvy * prev.y) / sp : 0;
        if (lost < 1.2 || lost < 0.6 * dv || this.time - (p.lastHit ?? -1) < 0.08) continue;
        p.lastHit = this.time;
        const t = p.body.translation(), m = p.body.mass();
        for (const o of this.contacts(p)) {
          if (o.entity === e || !o.entity.def.hit) continue;
          const at = o.at;
          // The speed lost there along the contact normal, into the part it hit, which turning adds to
          // (the top of a toppling domino).
          const rx = at.x - t.x, ry = at.y - t.y, nx = o.n.x, ny = o.n.y, gy = g * p.body.gravityScale();
          const there = (prev.x - prevW * ry - (v.x - w * ry)) * nx + (prev.y + prevW * rx + gy - (v.y + w * rx)) * ny;
          if (there > 0) hits.push(() => { if (!o.part.removed) o.entity.def.hit!(this, o.entity, o.part, at, there, e); });
        }
        const strength = Math.min(1.2, ((lost - 1) / 6) * Math.min(1.2, 0.35 + 0.35 * Math.sqrt(m)));
        const pitch = Math.min(1.4, Math.max(0.7, m ** -0.15));
        if (this.time - (e.rt.cushioned ?? -1) < STEP * 1.5) { sfx('boing', { x: t.x, y: t.y, strength: Math.min(1, lost / 5), pitch }); continue; }
        const mat = e.def.material;
        sfx(mat.sound ?? (mat.metal ? 'metal' : mat.airFilled ? 'soft' : 'thud'), { x: t.x, y: t.y, strength, pitch });
      }
    }
    for (const h of hits) h();
  }

  /** Parts in solid contact with part `p` (sensor overlaps aside), each with where they touch (world) and the contact normal from p into it. */
  private contacts(p: Part): { entity: Entity; part: Part; at: Vec; n: Vec }[] {
    const out: { entity: Entity; part: Part; at: Vec; n: Vec }[] = [];
    for (let i = 0; i < p.body.numColliders(); i++) {
      const c = p.body.collider(i);
      if (c.isSensor()) continue;
      this.world.contactPairsWith(c, (o) => {
        let at: Vec | null = null, n: Vec = { x: 0, y: 0 };
        this.world.contactPair(c, o, (m, flipped) => {
          const q = m.numSolverContacts() > 0 ? m.solverContactPoint(0) : null, k = flipped ? -1 : 1;
          if (q) { at = { x: q.x, y: q.y }; n = { x: m.normal().x * k, y: m.normal().y * k }; }
        });
        const info = at && !o.isSensor() ? this.info(o) : null;
        if (info && info.part !== p && !out.some((q) => q.part === info.part)) out.push({ ...info, at: at!, n });
      });
    }
    return out;
  }


  /**
   * Move part views to their bodies and let objects draw. Called once per frame drawn. True while
   * something moves by the clock alone (a wiggle, ObjectDef.render): the next frame changes too.
   */
  render(): boolean {
    let moving = false;
    this.effects.update(this.time - this.fxTime);
    this.fxTime = this.time;
    for (const e of this.entities.values()) {
      for (const p of e.parts) {
        if (p.removed) continue;
        const t = p.body.translation();
        p.view.position.set(t.x, t.y);
        p.view.rotation = p.body.rotation();
      }
      // A wiggle (input.ts sets rt.wiggle to the time, in ms): a finger has taken it.
      const wg = e.rt.wiggle as number | undefined;
      if (wg !== undefined) {
        const k = (performance.now() - wg) / WIGGLE_MS;
        if (k >= 1) e.rt.wiggle = undefined;
        else {
          moving = true;
          for (const p of e.parts) if (!p.removed) p.view.rotation += Math.sin(k * Math.PI * 4) * 0.1 * (1 - k);
        }
      }
      if (e.def.render?.(this, e)) moving = true;
      // Painted things (paintcan.ts) take the paint's colour; scorched things (a domino left in a
      // toaster; state.scorch runs 0..1) darken, decals on them aside. Both on top of the tint the object set itself
      // (toast browning, a glowing toaster), not instead of it.
      const sc = e.state.scorch, v = Math.round(255 * (1 - 0.65 * sc));
      let tint = e.state.painted ?? 0xffffff;
      if (sc > 0) tint = mulTint(tint, (v << 16) | (Math.round(v * 0.85) << 8) | Math.round(v * 0.7));
      if (tint !== 0xffffff) for (const p of e.parts) for (const ch of p.view.children as any[]) {
        if (ch.isFlame || ch.decal) continue;
        // What the object set, or, unchanged since the last frame, what it had set then.
        const own = ch.kclTinted === ch.tint ? ch.kclOwn : ch.tint;
        ch.kclOwn = own;
        ch.tint = ch.kclTinted = mulTint(own, tint);
      }
    }
    return moving;
  }

  /**
   * Game code moved `part` or set its velocity (a guide catching something let go, a snap upright):
   * the next step's velocity change is no impact, so forget the velocity the impact sounds compare with.
   */
  resetMotion(part: Part) { part.lastV = undefined; part.lastW = undefined; }

  /** Deterministic random number in [0, 1) for anything that affects physics (use instead of Math.random). */
  random() {
    let t = (this.seed = (this.seed + 0x6d2b79f5) >>> 0);
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }

  /** Adds a smoke, dust or steam puff, sparks, a bang flash or foam at (x, y); foam flies off at (vx, vy). */
  fx(kind: FxKind, x: number, y: number, vx = 0, vy = 0) {
    this.effects.add(kind, x, y, vx, vy);
    if (kind !== 'smoke' || this.building) return;
    this.smoke.push({ x, y, t: this.time });
  }

  // --- snapshots -------------------------------------------------------------------------------

  save(): Snapshot {
    const entities = [...this.entities.values()].map((e) => ({
      id: e.id,
      kind: e.def.kind,
      state: structuredClone(e.state),
      parts: e.parts.map((p) => {
        if (p.removed) return null;
        const t = p.body.translation(), v = p.body.linvel();
        return { x: t.x, y: t.y, a: p.body.rotation(), vx: v.x, vy: v.y, w: p.body.angvel(), T: p.T, burn: p.burn };
      }),
    }));
    const pins = this.pins.map((pin) => ({
      e: pin.entity.id, part: pin.entity.parts.indexOf(pin.part), lx: pin.local.x, ly: pin.local.y, wx: pin.world.x, wy: pin.world.y,
    }));
    return { v: 1, entities, pins, seed: this.seed };
  }

  clear() {
    this.noises = [];
    this.smoke = [];
    this.fluid.clear();
    this.effects.clear();
    for (const d of this.decals.removeChildren()) d.destroy();
    this.seed = 0x9e3779b9;
    for (const pin of [...this.pins]) this.removePin(pin);
    for (const e of [...this.entities.values()]) this.remove(e);
    this.held = null;
    // A fresh world and clock: what is loaded runs the same way every time.
    this.newWorld();
    this.time = this.fxTime = this.acc = this.quietSince = 0;
    this.asleep = this.systemsBusy = false;
    this.loopsHeard.clear();
  }

  load(s: Snapshot) { quietly(() => this.loadSnapshot(s)); }

  private loadSnapshot(s: Snapshot) {
    this.clear();
    if (s.seed !== undefined) this.seed = s.seed;
    for (const se of s.entities) {
      if (!registry.has(se.kind)) continue;
      const e = this.add(se.kind, 0, 0, structuredClone(se.state), se.id);
      e.parts.forEach((p, i) => {
        const ps = se.parts[i];
        if (!ps) return;
        p.body.setTranslation({ x: ps.x, y: ps.y }, true);
        p.body.setRotation(ps.a, true);
        p.body.setLinvel({ x: ps.vx, y: ps.vy }, true);
        p.body.setAngvel(ps.w, true);
        p.T = ps.T;
        if (ps.burn > 0) ignite(p, ps.burn); // with its flame sprite, which fire() animates
      });
      // Parts that were gone (burnt rope segments) go after positioning, so joints break cleanly.
      e.parts.forEach((p, i) => { if (!se.parts[i]) this.removePart(e, p); });
    }
    for (const e of this.entities.values()) e.def.restoreLinks?.(this, e);
    for (const sp of s.pins) {
      const e = this.entities.get(sp.e);
      const part = e?.parts[sp.part];
      if (e && part && !part.removed) this.pinAt(e, part, { x: sp.lx, y: sp.ly }, { x: sp.wx, y: sp.wy });
    }
  }
}

/** Multiplies two 0xRRGGBB colours, as layered tints do: mulTint(0xffffff, c) is c. */
function mulTint(a: number, b: number) {
  const ch = (s: number) => Math.round((((a >> s) & 255) * ((b >> s) & 255)) / 255) << s;
  return ch(16) | ch(8) | ch(0);
}
