// Magnifying glass: lamp or flashlight light whose beam passes its lens (ObjectDef.bend) goes on
// through it, and is focused into a hot spot a short way behind it that heats like a candle flame:
// paper, a match or a fuse there catch fire, popcorn pops, a balloon bursts, a candle relights.
// Anywhere in a lamp's cone works, not just its middle. The stronger the light there, the hotter. Hidden guide: something next to the beam's middle, before
// the focus or up to 0.8 beyond it, gets the spot on it, as if the lens had been held at the right distance.
// A sturdy lens in a metal rim: it doesn't break.
import RAPIER from '@dimforge/rapier2d-deterministic-compat';
import { Graphics } from 'pixi.js';
import { AMBIENT, Emitter, OBJ_GROUPS, register, Vec } from '../game';
import { shine } from '../systems';
import { partView } from '../view';
import { drawBeam } from './mirror';

const R = 0.28, HANDLE = 0.5;
/** Lying on the floor its handle end rests on it too: made at that angle, it doesn't tip when the machine starts. */
const REST = 0.32;
/** The focus, behind the lens; something within NEAR of the beam's middle, up to SNAP beyond it (or anything before it), takes the spot. */
const F = 0.6, SNAP = 0.8, NEAR = 0.3;
/** How far into the thing it lands on the spot moves, towards its middle. */
const INTO = 0.1;
/** The spot's heat at full light (like a candle flame) and its radius. */
const HOT = 700, SPOT_R = 0.6;

interface Focus { at: Vec; spot: Vec; strength: number }

register({
  kind: 'magnifier',
  gives: ['heat', 'fire'],
  takes: ['light'],
  material: { heatRate: 0.3, sound: 'glass' },

  create(game, e, x, y) {
    const view = partView('magnifier', 2 * R + HANDLE, 2 * R, HANDLE / 2, 0);
    const glow = new Graphics();
    glow.zIndex = -1;
    e.view.addChild(glow);
    e.view.sortableChildren = true;
    e.rt.glow = glow;
    const col = (c: RAPIER.ColliderDesc) => c.setDensity(1).setFriction(1).setRestitution(0.1).setCollisionGroups(OBJ_GROUPS);
    // Damped, so the round lens doesn't roll off from where it was dropped.
    const p = game.addPart(e, x, y, REST, [
      col(RAPIER.ColliderDesc.ball(R)),
      col(RAPIER.ColliderDesc.roundCuboid(HANDLE / 2 - 0.05, 0.03, 0.03).setTranslation(R + HANDLE / 2 - 0.02, 0)),
    ], view);
    p.body.setAngularDamping(4);
  },

  // Nothing of its own: this is just where the last focus is forgotten, before the beams are
  // traced again (bend below finds it anew).
  lights(game, e) { e.rt.focus = null; void game; return []; },

  bend(game, e, l) {
    const p = e.parts[0];
    if (p.removed) return null;
    // Light only, not clicks. Anywhere in the beam (a lamp's wide cone too), the light through the
    // lens goes on away from the source through its middle.
    if (!l.strength) return null;
    const c = p.body.translation(), at = { x: c.x, y: c.y }, k = shine(game, l, at, e);
    if (k <= 0) return null;
    const along = Math.hypot(c.x - l.x, c.y - l.y), d = { x: (c.x - l.x) / along, y: (c.y - l.y) / along };
    // The first thing near the beam's middle behind the lens, up to SNAP beyond the focus, takes the spot.
    let spot = { x: at.x + d.x * F, y: at.y + d.y * F };
    for (let f = 0.2; f <= F + SNAP; f += 0.1) {
      const n = game.nearest({ x: at.x + d.x * f, y: at.y + d.y * f }, (o) => o !== e && o !== l.from);
      // A little towards its middle: heat is felt at the middles of things, a wick or a match head where it is.
      if (n && n.dist < NEAR) {
        const m = n.part.body.translation(), mx = m.x - n.point.x, my = m.y - n.point.y, q = Math.min(INTO, Math.hypot(mx, my)) / (Math.hypot(mx, my) || 1);
        spot = { x: n.point.x + mx * q, y: n.point.y + my * q };
        break;
      }
    }
    const s = l.strength * k, old: Focus | null = e.rt.focus;
    if (!old || old.strength < s) e.rt.focus = { at, spot, strength: s };
    return { ...l, x: at.x, y: at.y, dx: d.x, dy: d.y, len: l.len! - along, width: Math.min(2 * R, l.width! + 2 * along * (l.spread ?? 0.25)), strength: l.strength * k, from: e };
  },

  emitters(game, e): Emitter[] {
    const f: Focus | null = e.rt.focus;
    void game;
    return f ? [{ x: f.spot.x, y: f.spot.y, T: AMBIENT + (HOT - AMBIENT) * Math.min(1, f.strength), r: SPOT_R }] : [];
  },

  /** Not idle while it focuses light: the hot spot pulses (render). */
  idle: (game, e) => !e.rt.focus,

  render(game, e) {
    const g = e.rt.glow as Graphics, f: Focus | null = e.rt.focus;
    g.clear();
    if (!f) return;
    // The light narrowing from the lens to the spot, the bright spot, and the beam going on.
    const dx = f.spot.x - f.at.x, dy = f.spot.y - f.at.y, n = Math.hypot(dx, dy) || 1, nx = -dy / n * R * 0.8, ny = dx / n * R * 0.8;
    g.poly([f.at.x + nx, f.at.y + ny, f.spot.x, f.spot.y, f.at.x - nx, f.at.y - ny]).fill({ color: 0xffd43b, alpha: 0.35 });
    const pulse = 1 + 0.2 * Math.sin(game.time * 25 + e.id);
    g.circle(f.spot.x, f.spot.y, 0.09 * pulse).fill({ color: 0xffd43b, alpha: 0.8 });
    g.circle(f.spot.x, f.spot.y, 0.045 * pulse).fill({ color: 0xffffff, alpha: 0.9 });
    for (const l of game.lights) if (l.from === e && l.strength > 0) drawBeam(game, g, l, 0.12);
  },
});
