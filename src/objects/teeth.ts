// Chattering teeth: a wind-up toy. Each tap winds it by 4 seconds (up to 12, as with the alarm
// clock); then its jaw snaps open and shut, clacking, and every snap hops it a little along the way
// it faces, so it waddles off and nudges what it bumps (dominoes topple, marbles roll away). A tap
// while it runs turns it round. Each bite snaps string in its mouth (a hanging sandbag drops) and
// pops a balloon or a whoopee cushion it bites; a rubber duck it bites squeaks, a ketchup bottle
// squirts. Wind (a fan) turns its key and winds it up, so it
// waddles off downwind. Plastic: it burns.
// Hidden guide: setting off, it heads for its nearest neighbour at its own height, so putting it
// next to a domino row is enough.
import RAPIER from '@dimforge/rapier2d-deterministic-compat';
import { Container, Sprite } from 'pixi.js';
import { Entity, Game, OBJ_GROUPS, Part, register, wrap } from '../game';
import { inCone } from '../systems';
import { sfx } from '../sound';
import { sprite } from '../view';

const STEP_SET = 4, MAX_SET = 12;
/** Snaps a second, and how wide the jaw opens (radians). */
const CHATTER = 7, OPEN = 0.5;
/** Feet below the center, and the upper jaw's hinge (at the back, facing +x). */
const FEET = 0.26, HINGE = { x: -0.28, y: -0.1 };
/** The mouth (facing +x): what is in this box when the jaw snaps shut gets bitten. */
const MOUTH = { x0: 0.15, x1: 0.5, y0: -0.3, y1: 0.02 };
const KEY = { x: -0.4, y: 0.08 };
/** Squeezed when bitten, as by a squash (besides what pops on something sharp): a rubber duck squeaks, a ketchup bottle squirts. */
const CHEWY = new Set(['duck', 'ketchup']);

register({
  kind: 'teeth',
  gives: ['push', 'walk', 'cut', 'sound'],
  takes: ['wind', 'push'],
  upright: true,
  material: { flammable: { ignite: 260, burnTime: 6 }, heatRate: 0.3 },

  create(game, e, x, y) {
    e.state.wind ??= 0;
    e.state.dir ??= 1;
    const view = new Container();
    const key = sprite('toycar_key', 0.28, 0.2, KEY.x, KEY.y);
    key.rotation = -Math.PI / 2;
    const lower = sprite('teeth', 0.7, 0.34, 0, 0.11);
    const jaw = sprite('teeth_jaw', 0.7, 0.3);
    jaw.anchor.set(14 / 140, 44 / 60);
    jaw.position.set(HINGE.x, HINGE.y);
    view.addChild(key, jaw, lower);
    e.rt.sprites = { key, jaw };
    e.rt.keyScale = key.scale.y;
    e.rt.phase = 0;
    e.rt.keyPhase = 0;
    const p = game.addPart(e, x, y, 0, [
      RAPIER.ColliderDesc.roundCuboid(0.3, 0.2, 0.04).setTranslation(0, -0.06).setDensity(0.8).setFriction(0.6).setRestitution(0.1).setCollisionGroups(OBJ_GROUPS),
      RAPIER.ColliderDesc.cuboid(0.25, 0.05).setTranslation(0, FEET - 0.05).setDensity(2).setFriction(0.8).setCollisionGroups(OBJ_GROUPS),
    ], view);
    p.body.setAngularDamping(1);
  },

  update(game, e, dt) {
    const s = e.state, p = e.parts[0], held = game.held === p;

    // Wind turns the key: winds it up and sends it off downwind.
    const k = game.localToWorld(p, { x: KEY.x * s.dir, y: KEY.y });
    let blow = 0, gust = 0;
    for (const w of game.winds) { const b = w.strength * inCone(w, k); blow += b; gust += b * w.dx; }
    if (blow > 2 && !held) {
      if (s.wind <= 0 && Math.abs(gust) > blow * 0.3) s.dir = gust > 0 ? 1 : -1;
      s.wind = Math.min(MAX_SET, s.wind + blow * 0.4 * dt);
      e.rt.keyPhase += dt * 12;
    }

    if (s.wind <= 0) { e.rt.running = false; return; }
    if (!e.rt.running) {
      e.rt.running = true;
      // Wound by a tap, it sets off towards its neighbour; by the wind, downwind.
      if (s.aim) s.dir = towards(game, e) || s.dir;
      s.aim = false;
    }
    s.wind = Math.max(0, s.wind - dt);
    e.rt.keyPhase -= dt * 6;
    const before = Math.floor(e.rt.phase / Math.PI);
    e.rt.phase += dt * CHATTER * Math.PI * Math.min(1, s.wind / 0.8 + 0.4);
    if (Math.floor(e.rt.phase / Math.PI) === before) return;
    // The jaw snapped shut.
    sfx('clack', { ...p.body.translation(), strength: 0.5, pitch: 1.3 + 0.2 * game.random() });
    bite(game, e);
    if (held) return;
    e.rt.selfMoving = game.time; // a magnet lets go of it
    hop(game, e);
  },

  /** Not idle while it runs down (wound up). */
  idle: (game, e) => e.state.wind <= 0,

  buildPoke(game, e) {
    e.state.aim = true;
    e.state.wind = Math.min(MAX_SET, e.state.wind + STEP_SET);
    sfx('click', { ...e.parts[0].body.translation(), pitch: 1.5 });
    void game;
  },

  poke(game, e) {
    const s = e.state;
    if (s.wind > 0) s.dir = -s.dir;
    else { s.wind = STEP_SET; s.aim = true; }
    sfx('click', { ...e.parts[0].body.translation(), pitch: 1.5 });
    e.parts[0].body.wakeUp();
    void game;
    return true;
  },

  render(game, e) {
    const { key, jaw } = e.rt.sprites as { key: Sprite; jaw: Sprite };
    e.parts[0].view.scale.x = e.state.dir < 0 ? -1 : 1;
    jaw.rotation = e.state.wind > 0 ? -OPEN * Math.abs(Math.sin(e.rt.phase)) : 0;
    const c = Math.cos(e.rt.keyPhase);
    key.scale.y = e.rt.keyScale * (c >= 0 ? 1 : -1) * Math.max(0.15, Math.abs(c));
    void game;
  },
});

/** One snap's hop: up and along the way it faces, wobbling back towards upright; a nudge for what it touches. */
function hop(game: Game, e: Entity) {
  const s = e.state, p = e.parts[0], m = p.body.mass(), n = game.random() * 2 - 1;
  let below = false;
  game.touching(p, () => { below = true; });
  if (!below && !onFloor(game, p)) return;
  p.body.applyImpulse({ x: m * (s.dir * 0.7 + n * 0.1), y: -m * 1.5 }, true);
  const a = wrap(p.body.rotation());
  p.body.setAngvel(-a * 6 - s.dir * 1.5 + n, true);
  const hits = new Set<Part>();
  game.touching(p, ({ part }) => { if (part.body.isDynamic() && part.tag !== 'rope') hits.add(part); });
  const c = p.body.translation();
  for (const q of hits) {
    const t = q.body.translation();
    if (t.y > c.y + FEET - 0.08) continue; // what it stands on
    const k = Math.min(q.body.mass(), 0.5);
    q.body.applyImpulse({ x: Math.sign(t.x - c.x) * k * 0.5, y: -k * 0.4 }, true);
  }
}

/** The jaw snapped shut: string in its mouth snaps, a balloon or whoopee cushion in it pops, a duck squeaks, ketchup squirts. */
function bite(game: Game, e: Entity) {
  const p = e.parts[0], dir = e.state.dir;
  const inMouth = (w: { x: number; y: number }) => {
    const l = game.worldToLocal(p, w), x = l.x * dir;
    return x > MOUTH.x0 && x < MOUTH.x1 && l.y > MOUTH.y0 && l.y < MOUTH.y1;
  };
  const cuts: [Entity, Part][] = [];
  const bitten = new Set<Entity>();
  const m = game.localToWorld(p, { x: dir * (MOUTH.x0 + MOUTH.x1) / 2, y: (MOUTH.y0 + MOUTH.y1) / 2 });
  for (const { entity, part } of game.inBox(m, { x: 0.6, y: 0.6 })) {
    if (entity === e) continue;
    if (part.tag === 'rope') { if (inMouth(part.body.translation())) cuts.push([entity, part]); continue; }
    if (!entity.def.squash || !(entity.def.takes.includes('sharp') || CHEWY.has(entity.def.kind))) continue;
    const pr = part.body.collider(0).projectPoint(m, true);
    if (pr && (pr.isInside || inMouth(pr.point))) bitten.add(entity);
  }
  for (const [o, q] of cuts) game.removePart(o, q);
  for (const o of bitten) o.def.squash!(game, o);
}

/** Whether it touches the floor or another fixed thing (game.touching only sees objects). */
function onFloor(game: Game, p: Part): boolean {
  let out = false;
  for (let i = 0; i < p.body.numColliders(); i++) {
    const c = p.body.collider(i);
    game.world.contactPairsWith(c, (o) => {
      if (o.parent()?.isFixed()) game.world.contactPair(c, o, (mf) => { if (mf.numContacts() > 0) out = true; });
    });
  }
  return out;
}

/** -1 or 1 towards the nearest thing next to it at its own height (not what it stands on), 0 if none. */
function towards(game: Game, e: Entity): number {
  const c = e.parts[0].body.translation();
  let best = 0, bd = 2.5;
  for (const o of game.entities.values()) {
    if (o === e || o.def.kind === 'stroke' || o.def.dispensable === false) continue;
    const q = o.parts.find((q) => !q.removed && q.tag !== 'rope');
    if (!q) continue;
    const t = q.body.translation(), dx = t.x - c.x;
    if (t.y > c.y + FEET - 0.1 || t.y < c.y - 1.2 || Math.abs(dx) < 0.05) continue;
    if (Math.abs(dx) < bd) { bd = Math.abs(dx); best = Math.sign(dx); }
  }
  return best;
}
