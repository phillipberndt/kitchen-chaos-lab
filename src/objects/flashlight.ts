// Flashlight: a tap switches its beam on or off (so does a click: it is an appliance, the remote,
// doorbell, scale and clapper switch it). The beam shines out of its head, the way it points: turn
// it to aim it, or prop it on something. Its light (lightAt in systems.ts) falls on what the beam
// reaches, up to the first solid thing in the way, which casts a shadow: the solar car drives in
// it. Something landing hard on its button (a marble, a toppling domino) clicks it too. Metal.
import RAPIER from '@dimforge/rapier2d-deterministic-compat';
import { Graphics, Sprite } from 'pixi.js';
import { Entity, Game, Light, OBJ_GROUPS, register, rot } from '../game';
import { sfx } from '../sound';
import { partView, sprite } from '../view';

const W = 0.9, H = 0.26;
/** Where the light leaves the head (part frame); it shines along +x. */
const LENS = { x: W / 2, y: 0 };
const BEAM: Omit<Light, 'x' | 'y' | 'dx' | 'dy'> = { len: 7, width: 0.4, spread: 0.07, strength: 1.2 };
/** The button on top (part frame), and how far around it a hit still clicks it. */
const BUTTON = { x: -0.075, y: -0.11 }, BUTTON_R = 0.2, BUTTON_HIT = 1.2;

register({
  kind: 'flashlight',
  gives: ['light', 'switch'],
  takes: ['switch', 'push'],
  appliance: true,
  material: { metal: true, heatRate: 0.4 },

  create(game, e, x, y) {
    const view = partView('flashlight', W, H);
    const lens = sprite('flashlight_lens', 0.1, 0.22, W / 2 - 0.03, 0);
    view.addChild(lens);
    e.rt.lens = lens;
    const glow = new Graphics();
    glow.zIndex = -1;
    e.view.addChild(glow);
    e.rt.glow = glow;
    e.view.sortableChildren = true;
    game.addPart(e, x, y, 0, [
      RAPIER.ColliderDesc.roundCuboid(0.29, 0.06, 0.03).setTranslation(-0.12, 0.02).setDensity(1).setFriction(0.7).setCollisionGroups(OBJ_GROUPS),
      RAPIER.ColliderDesc.roundCuboid(0.1, 0.1, 0.03).setTranslation(0.32, 0.01).setDensity(1).setFriction(0.7).setCollisionGroups(OBJ_GROUPS),
    ], view);
    e.state.on ??= true;
  },

  buildPoke(game, e, part, p) { this.poke!(game, e, part, p); },

  poke(game, e) { toggle(game, e); return true; },

  hit(game, e, part, at, speed) {
    const q = game.worldToLocal(part, at);
    if (speed < BUTTON_HIT || Math.hypot(q.x - BUTTON.x, q.y - BUTTON.y) > BUTTON_R || game.time - (e.rt.hitAt ?? -1) < 0.3) return;
    e.rt.hitAt = game.time;
    toggle(game, e);
  },

  lights(game, e) {
    const b = beam(game, e);
    return b ? [{ ...b, ...BEAM, from: e }] : [];
  },

  render(game, e) {
    const g = e.rt.glow as Graphics, b = beam(game, e);
    (e.rt.lens as Sprite).tint = b ? 0xffffff : 0x868e96;
    g.clear();
    if (!b) return;
    // The beam, out to the first thing in the way (or the floor).
    const hit = game.rayHit(b, { x: b.dx, y: b.dy }, BEAM.len!, (o) => o === e);
    let len = hit ? hit.toi + 0.1 : BEAM.len!;
    if (b.dy > 0 && b.y + b.dy * len > 0) len = Math.max(0, -b.y / b.dy);
    const nx = -b.dy, ny = b.dx, h0 = 0.09, h1 = BEAM.width! / 2 + len * BEAM.spread!;
    const fx = b.x + b.dx * len, fy = b.y + b.dy * len;
    g.poly([b.x + nx * h0, b.y + ny * h0, fx + nx * h1, fy + ny * h1, fx - nx * h1, fy - ny * h1, b.x - nx * h0, b.y - ny * h0])
      .fill({ color: 0xffd43b, alpha: 0.22 });
  },
});

function beam(game: Game, e: Entity) {
  const p = e.parts[0];
  if (!e.state.on || p.removed) return null;
  const o = game.localToWorld(p, LENS), d = rot(p.body.rotation(), { x: 1, y: 0 });
  return { x: o.x, y: o.y, dx: d.x, dy: d.y };
}

function toggle(game: Game, e: Entity) {
  e.state.on = !e.state.on;
  sfx('click', { ...e.parts[0].body.translation(), pitch: e.state.on ? 1.5 : 1.2 });
  void game;
}
