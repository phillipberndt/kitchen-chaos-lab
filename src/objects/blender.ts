// Blender: a glass jar with no lid on a motor base. It comes switched on (a tap or a click toggles
// it); what falls into the jar is whirled round and rattled at the bottom for a moment, then shot
// up out of the top, spinning, and off to the left, over the jar's spout: a marble, a coin or a
// popcorn piece lands about two units away; an egg cracks rattling against the glass. Something
// small let go roughly above the jar drops straight in, and one falling at it that would just miss
// it (off the end of a ramp ending above it) drifts in. Its whirr is not a loud sound:
// a clapper next to it would only switch it straight back off.
import RAPIER from '@dimforge/rapier2d-deterministic-compat';
import type { Sprite } from 'pixi.js';
import { clearBelow } from '../assists';
import { Entity, Game, GRAVITY, OBJ_GROUPS, Part, register } from '../game';
import { hum, sfx } from '../sound';
import { partView, sprite } from '../view';

const W = 0.8, H = 1.35;
/** The jar (body-local): inner half width, rim and bottom. */
const JAR = { half: 0.21, rim: -0.675, bottom: 0.325 };
/** Whirled this long at the bottom (s), then shot up at UP units/s; past the rim it goes SIDE units/s left. */
const WHIRL = 0.6, UP = 8, SIDE = 3;
/** What fits the jar: let go roughly above it, it drops straight in. */
const FITS = new Set(['marble', 'coin', 'egg', 'popcorn', 'mentos', 'keys', 'ice']);
/** Falling up to `above` over the rim, to come down up to `side` beside the jar's middle, it is steered in. */
const AIM = { above: 2.5, side: 0.9 };

register({
  kind: 'blender',
  gives: ['launch', 'spin'],
  takes: ['switch', 'roll'],
  appliance: true,
  upright: true,
  material: { heatRate: 0.3 },

  create(game, e, x, y) {
    const box = (hx: number, hy: number, cx: number, cy: number, d: number) =>
      RAPIER.ColliderDesc.cuboid(hx, hy).setTranslation(cx, cy).setDensity(d).setFriction(0.5).setCollisionGroups(OBJ_GROUPS);
    const view = partView('blender_jar', W, 1.0, 0.025, (JAR.rim + JAR.bottom) / 2);
    const blade = sprite('blender_blade', 0.4, 0.12, 0, JAR.bottom - 0.06);
    view.addChild(blade, sprite('blender_base', 0.7, 0.35, 0, (JAR.bottom + H / 2) / 2));
    e.rt.blade = blade;
    e.rt.bladeScale = blade.scale.x;
    const wall = (sx: number) => box(0.03, (JAR.bottom - JAR.rim) / 2, sx * (JAR.half + 0.03), (JAR.rim + JAR.bottom) / 2, 0.5);
    const body = game.addPart(e, x, y, 0, [box(0.35, (H / 2 - JAR.bottom) / 2, 0, (JAR.bottom + H / 2) / 2, 3), wall(-1), wall(1)], view);
    // The bottom half of the jar: what is in here gets whirled.
    e.rt.jar = game.world.createCollider(RAPIER.ColliderDesc.cuboid(JAR.half, 0.25).setTranslation(0, JAR.bottom - 0.25).setSensor(true), body.body);
    e.view.zIndex = -1; // behind what is in the jar
    e.state.on ??= true;
    e.rt.whirl = new Map<Part, number>();
    e.rt.flung = new Set<Part>();
    e.rt.shot = new Map<Part, number>();
  },

  catchRelease(game, e, other) {
    if (!FITS.has(other.def.kind)) return false;
    const body = e.parts[0], p = other.parts[0], q = game.worldToLocal(body, p.body.translation());
    if (Math.abs(q.x) > 0.6 || q.y > JAR.rim || q.y < JAR.rim - 2 || Math.cos(body.body.rotation()) < 0.8) return false;
    if (!clearBelow(game, other, e, p.body.translation(), game.localToWorld(body, { x: q.x, y: JAR.rim }).y)) return false;
    p.body.setTranslation(game.localToWorld(body, { x: 0, y: Math.min(q.y, JAR.rim - 0.3) }), true);
    p.body.setLinvel({ x: 0, y: Math.max(0, p.body.linvel().y) }, true);
    game.world.propagateModifiedBodyPositionsToColliders();
    return true;
  },

  buildPoke(game, e, part, p) { this.poke!(game, e, part, p); },

  poke(game, e) {
    e.state.on = !e.state.on;
    sfx('click', e.parts[0].body.translation());
    void game;
    return true;
  },

  update(game, e, dt) {
    const body = e.parts[0], whirl = e.rt.whirl as Map<Part, number>, flung = e.rt.flung as Set<Part>;
    const a = body.body.rotation(), up = { x: Math.sin(a), y: -Math.cos(a) }, side = { x: -Math.cos(a), y: -Math.sin(a) };
    // Shot out past the rim: off over the spout, to the left.
    for (const p of flung) {
      if (p.removed || game.held === p) { flung.delete(p); continue; }
      if (game.worldToLocal(body, p.body.translation()).y > JAR.rim - 0.1) continue;
      flung.delete(p);
      const v = p.body.linvel(), s = SIDE * (0.95 + 0.1 * game.random());
      p.body.setLinvel({ x: v.x + side.x * s, y: v.y + side.y * s }, true);
    }
    aimIn(game, e);
    if (!e.state.on) { whirl.clear(); return; }
    const inside = game.inSensor(e.rt.jar).filter(({ entity, part }) => entity !== e && part.body.isDynamic() && part.tag !== 'rope' && game.held !== part && !flung.has(part));
    hum(`blender:${e.id}`, 'whirr', { ...body.body.translation(), strength: inside.length ? 0.7 : 0.45, pitch: inside.length ? 1.2 : 1.6 });
    for (const p of whirl.keys()) if (p.removed || game.held === p) whirl.delete(p);
    for (const { part } of inside) {
      const t = (whirl.get(part) ?? 0) + dt;
      whirl.set(part, t);
      // Spinning the way it flies off, so it rolls on when it lands.
      const spin = -(15 + 10 * game.random());
      if (t < WHIRL) {
        // Whirled round at the bottom: rattling to and fro, spinning.
        const k = Math.sin(game.time * 40 + part.body.handle) * 2;
        const v = part.body.linvel();
        part.body.setLinvel({ x: side.x * k + up.x * (v.x * up.x + v.y * up.y), y: side.y * k + up.y * (v.x * up.x + v.y * up.y) }, true);
        part.body.setAngvel(spin, true);
        continue;
      }
      whirl.delete(part);
      flung.add(part);
      (e.rt.shot as Map<Part, number>).set(part, game.time);
      const c = game.localToWorld(body, { x: 0, y: game.worldToLocal(body, part.body.translation()).y });
      part.body.setTranslation(c, true); // straight up the middle, so it clears the rim
      part.body.setLinvel({ x: up.x * UP, y: up.y * UP }, true);
      part.body.setAngvel(spin, true);
      game.resetMotion(part);
      sfx('whoosh', { ...c, strength: 0.5, pitch: 1.4 });
    }
  },

  /** Not idle while on (it whirrs, its blade spins). */
  idle: (game, e) => !e.state.on,

  render(game, e) {
    // The blade spins (seen from the side, it narrows and widens) and the base buzzes.
    const on = e.state.on, blade = e.rt.blade as Sprite;
    blade.scale.x = e.rt.bladeScale * (on ? Math.cos(game.time * 50) : 1);
    e.parts[0].view.children[2].position.x = on ? 0.008 * Math.sin(game.time * 80) : 0;
  },
});

/**
 * Hidden guide: something that fits, falling towards the jar's mouth but about to miss it (a marble
 * off the end of a ramp drawn to just above the jar, overshooting), is steered to come down into its
 * middle: on its way down it drifts there. What the jar itself just shot out is left alone.
 */
function aimIn(game: Game, e: Entity) {
  const body = e.parts[0], shot = e.rt.shot as Map<Part, number>;
  if (Math.cos(body.body.rotation()) < 0.8) return;
  const rim = game.localToWorld(body, { x: 0, y: JAR.rim }), c = body.body.translation();
  for (const { entity, part } of game.inBox({ x: rim.x, y: rim.y - AIM.above / 2 }, { x: AIM.side + 1, y: AIM.above / 2 })) {
    if (!FITS.has(entity.def.kind) || part !== entity.parts[0] || game.held === part || game.time - (shot.get(part) ?? -Infinity) < 2) continue;
    const t = part.body.translation(), v = part.body.linvel(), dy = rim.y - t.y;
    let free = true;
    game.touching(part, () => { free = false; });
    if (!free || v.y <= 0 || dy < 0.1 || dy > AIM.above) continue;
    // Where it would come down to the rim's height, and how long that takes.
    const g = GRAVITY * part.body.gravityScale(), tt = (-v.y + Math.sqrt(v.y * v.y + 2 * g * dy)) / g, land = t.x + v.x * tt - c.x;
    if (Math.abs(land) > AIM.side || Math.abs(land) < JAR.half - 0.1) continue;
    part.body.setLinvel({ x: (c.x - t.x) / tt, y: v.y }, true);
  }
}
