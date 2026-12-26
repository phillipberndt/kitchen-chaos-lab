// Mirror: a little two-sided swivel mirror on a stand. Light beams (the flashlight, the lamp's cone)
// and the remote's clicks that meet its glass go off at the mirrored angle (ObjectDef.bend), so a
// beam can be banked round a corner onto a solar car, or a click onto a fan out of the remote's
// line. A tap swivels the glass on by 45° (/ - \ |). Glass: a hard landing, or something heavy
// running into the glass fast (a marble off a ramp), breaks it into shards (the teacup's) and
// leaves the empty frame.
import RAPIER from '@dimforge/rapier2d-deterministic-compat';
import { Graphics, Sprite } from 'pixi.js';
import { Entity, Game, Light, OBJ_GROUPS, register, Vec, mass } from '../game';
import { sfx } from '../sound';
import { shine } from '../systems';
import { partView, sprite, tex } from '../view';

/** The glass swivels about the part's origin; its half length, and the stand below it. */
const HALF = 0.36, FOOT_Y = 0.45;
/** Landing speed lost in one step that breaks it (the teacup's), and a hit that does. */
const BREAK_V = 7, HIT_V = 3.5, HIT_MASS = 0.1;

register({
  kind: 'mirror',
  gives: ['light', 'sharp', 'shatter'],
  takes: ['light', 'switch', 'push'],
  upright: true,
  material: { heatRate: 0.4, sound: 'glass' },

  create(game, e, x, y) {
    e.state.tilt ??= Math.PI / 4;
    const view = partView('mirror_stand', 0.6, 0.58, 0, 0.21);
    const glass = sprite(e.state.broken ? 'mirror_broken' : 'mirror_glass', 0.8, 0.14);
    view.addChild(glass);
    e.rt.glass = glass;
    const beams = new Graphics();
    beams.zIndex = -1;
    e.view.addChild(beams);
    e.view.sortableChildren = true;
    e.rt.beams = beams;
    const col = (c: RAPIER.ColliderDesc, d: number) => c.setDensity(d).setFriction(0.7).setRestitution(0.1).setCollisionGroups(OBJ_GROUPS);
    const p = game.addPart(e, x, y, 0, [
      col(RAPIER.ColliderDesc.roundCuboid(0.27, 0.02, 0.03).setTranslation(0, FOOT_Y), 6),
      col(RAPIER.ColliderDesc.cuboid(0.035, 0.2).setTranslation(0, 0.22), 1),
      // The glass; an empty frame has none.
      ...(e.state.broken ? [] : [col(RAPIER.ColliderDesc.roundCuboid(HALF, 0.03, 0.03).setRotation(e.state.tilt), 1)]),
    ], view);
    e.rt.glassCollider = p.body.numColliders() > 2 ? p.body.collider(2) : null;
  },

  buildPoke(game, e, part, p) { this.poke!(game, e, part, p); },

  // A tap swivels the glass on by 45°.
  poke(game, e) {
    e.state.tilt = (e.state.tilt + Math.PI / 4) % Math.PI;
    (e.rt.glassCollider as RAPIER.Collider | null)?.setRotationWrtParent(e.state.tilt);
    e.parts[0].body.wakeUp();
    sfx('click', { ...e.parts[0].body.translation(), pitch: 0.8 });
    return true;
  },

  update(game, e) {
    const p = e.parts[0], v = p.body.linvel(), prev: Vec = e.rt.v ?? v;
    e.rt.v = { x: v.x, y: v.y };
    if (!e.state.broken && game.held !== p && game.time - (e.rt.cushioned ?? -1) >= 0.1 && Math.hypot(prev.x, prev.y) - Math.hypot(v.x, v.y) > BREAK_V) shatter(game, e);
  },

  hit(game, e, part, at, speed, by) {
    if (e.state.broken || speed < HIT_V || game.held === part || mass(by) < HIT_MASS) return;
    const [a, b] = glass(game, e);
    if (distToSegment(at, a, b) < 0.12) shatter(game, e);
  },

  squash(game, e) { if (!e.state.broken) shatter(game, e); },

  bend(game, e, l) {
    if (e.state.broken) return null;
    const [a, b] = glass(game, e);
    // Where the beam's middle crosses the glass, or the end of the glass nearest to it. A click
    // (strength 0) passes through shelves on the way.
    const gx = b.x - a.x, gy = b.y - a.y, den = gx * l.dy! - gy * l.dx!;
    if (Math.abs(den) < 1e-6) return null;
    const s = Math.max(0, Math.min(1, ((l.x - a.x) * l.dy! - (l.y - a.y) * l.dx!) / den));
    const at = { x: a.x + gx * s, y: a.y + gy * s };
    const dx = at.x - l.x, dy = at.y - l.y, along = dx * l.dx! + dy * l.dy!;
    const side = Math.abs(-dx * l.dy! + dy * l.dx!);
    const k = l.strength ? shine(game, l, at, e) : +(along > 0 && along < l.len! && side < l.width! / 2 + along * (l.spread ?? 0.25));
    if (k <= 0) return null;
    // Mirrored about the glass as the beam goes (its rays taken as parallel), wherever on the glass it lands.
    const ux = l.dx!, uy = l.dy!;
    const nx = -gy / (2 * HALF), ny = gx / (2 * HALF), dot = ux * nx + uy * ny;
    return {
      x: at.x, y: at.y, dx: ux - 2 * dot * nx, dy: uy - 2 * dot * ny, len: l.len! - along,
      width: Math.min(2 * HALF, l.width! + 2 * along * (l.spread ?? 0.25)), spread: l.spread, strength: l.strength * k, from: e,
    };
  },

  render(game, e) {
    const p = e.parts[0], g = e.rt.glass as Sprite;
    g.rotation = e.state.tilt;
    g.texture = tex(e.state.broken ? 'mirror_broken' : 'mirror_glass');
    const beams = e.rt.beams as Graphics;
    beams.clear();
    if (p.removed) return;
    for (const l of game.lights) if (l.from === e && l.strength > 0) drawBeam(game, beams, l);
  },
});

/** The glass's two ends, in the world. */
function glass(game: Game, e: Entity): [Vec, Vec] {
  const p = e.parts[0], c = Math.cos(e.state.tilt) * HALF, s = Math.sin(e.state.tilt) * HALF;
  return [game.localToWorld(p, { x: -c, y: -s }), game.localToWorld(p, { x: c, y: s })];
}

function distToSegment(p: Vec, a: Vec, b: Vec) {
  const gx = b.x - a.x, gy = b.y - a.y, s = Math.max(0, Math.min(1, ((p.x - a.x) * gx + (p.y - a.y) * gy) / (gx * gx + gy * gy)));
  return Math.hypot(p.x - a.x - gx * s, p.y - a.y - gy * s);
}

/**
 * Draws beam `l` as the flashlight draws its own: out to the first thing in the way or the floor.
 * For the beams a mirror or a lens sends on (magnifier.ts draws its own with it).
 */
export function drawBeam(game: Game, g: Graphics, l: Light, alpha = 0.22) {
  const hit = game.rayHit(l, { x: l.dx!, y: l.dy! }, l.len!, (o) => o === l.from);
  let len = hit ? hit.toi + 0.1 : l.len!;
  if (l.dy! > 0 && l.y + l.dy! * len > 0) len = Math.max(0, -l.y / l.dy!);
  const nx = -l.dy!, ny = l.dx!, h0 = l.width! / 2, h1 = h0 + len * (l.spread ?? 0.25);
  const fx = l.x + l.dx! * len, fy = l.y + l.dy! * len;
  g.poly([l.x + nx * h0, l.y + ny * h0, fx + nx * h1, fy + ny * h1, fx - nx * h1, fy - ny * h1, l.x - nx * h0, l.y - ny * h0])
    .fill({ color: 0xffd43b, alpha: alpha * Math.min(1, l.strength) });
}

/** The glass breaks into shards that fly off; the empty frame stays. */
function shatter(game: Game, e: Entity) {
  const p = e.parts[0], v = p.body.linvel(), [a, b] = glass(game, e);
  e.state.broken = true;
  game.world.removeCollider(e.rt.glassCollider, true);
  e.rt.glassCollider = null;
  const c = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
  game.fx('bang', c.x, c.y);
  sfx('shatter', c);
  for (let i = 0; i < 3; i++) {
    const f = (i + 0.5) / 3, at = { x: a.x + (b.x - a.x) * f, y: a.y + (b.y - a.y) * f };
    const sh = game.add('shard', at.x, at.y, { k: i, look: 'glass' });
    sh.parts[0].body.setLinvel({ x: v.x * 0.3 + (f - 0.5) * 6 + (game.random() - 0.5) * 2, y: -2.5 - game.random() * 2.5 }, true);
    sh.parts[0].body.setAngvel((game.random() - 0.5) * 24, true);
  }
}
