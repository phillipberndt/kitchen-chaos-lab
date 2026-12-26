// TV remote: tap it (or drop something on its buttons) and it beams an infrared click out of its
// red front end at the nearest appliance it points at within 6 units (a click, clicks.ts), toggling
// it like a tap would: fans, hair dryers, kettles, lamps and vacuums switch on or off, a toaster's
// lever goes down. A faint red beam shows where it went. Plastic: it burns.
// Hidden guide: with nothing in front of it but an appliance behind it, it turns round to face
// that one (it lies flat either way), so the player only has to put it near the thing.
import RAPIER from '@dimforge/rapier2d-deterministic-compat';
import { Container } from 'pixi.js';
import { aimClick, click } from '../clicks';
import { Entity, Game, OBJ_GROUPS, Part, register, rot } from '../game';
import { sfx } from '../sound';
import { sprite } from '../view';

const W = 0.9, H = 0.22;
/** How far the beam reaches. */
const RANGE = 6;
/** Something must have been off the buttons this long before landing on them presses them again (s). */
const AWAY = 0.25, COOLDOWN = 0.35;

register({
  kind: 'remote',
  gives: ['switch'],
  takes: ['push', 'roll'],
  material: { flammable: { ignite: 280, burnTime: 6 }, heatRate: 0.4, sound: 'wood' },

  create(game, e, x, y) {
    const view = new Container();
    const s = sprite('remote', W, H);
    view.addChild(s);
    e.rt.sprite = s;
    const body = game.addPart(e, x, y, 0, [
      RAPIER.ColliderDesc.roundCuboid(W / 2 - 0.04, 0.09 - 0.04, 0.04).setTranslation(0, 0.02).setDensity(1).setFriction(0.7).setRestitution(0.1).setCollisionGroups(OBJ_GROUPS),
    ], view);
    // Over the buttons, generous: whatever comes down on the top half counts.
    e.rt.buttons = game.world.createCollider(RAPIER.ColliderDesc.cuboid(W / 2 - 0.05, 0.12).setTranslation(0, -0.16).setSensor(true), body.body);
    e.rt.seen = new Map<Part, number>();
    e.state.facing ??= -1; // -1: the front (red end) on the left
    e.state.cool ??= 0;
  },

  update(game, e, dt) {
    const s = e.state;
    s.cool = Math.max(0, s.cool - dt);
    const seen: Map<Part, number> = e.rt.seen;
    // Carried, it sweeps over things: they don't press it, nor do they once it is let go among them.
    const carried = !!game.held && e.parts.includes(game.held);
    let pressed = false;
    for (const i of game.inSensor(e.rt.buttons)) {
      if (i.entity === e || i.part.tag === 'rope') continue;
      const last = seen.get(i.part);
      if ((last === undefined || game.time - last > AWAY) && game.held !== i.part && !(game.held && i.entity.parts.includes(game.held)) && comingDown(game, e, i.part)) pressed = true;
      seen.set(i.part, game.time);
    }
    for (const [p, t] of seen) if (game.time - t > 1) seen.delete(p);
    // Only once it has been lying around for a moment: a remote just made doesn't count what it was put next to.
    if (pressed && e.rt.ready && !carried) press(game, e);
    e.rt.ready = true;
  },

  poke(game, e) { press(game, e, true); return true; },

  render(game, e) {
    const sp = e.rt.sprite;
    sp.scale.x = Math.abs(sp.scale.x) * (e.state.facing < 0 ? 1 : -1);
  },
});

/**
 * Whether `p` moves into the buttons (relative to the remote), rather than the remote bumping into
 * it. Measured where it is over the buttons, so a domino toppling onto them counts by its top.
 */
function comingDown(game: Game, e: Entity, p: Part) {
  const b = e.parts[0].body, w = b.linvel();
  const at = game.localToWorld(e.parts[0], { x: 0, y: -0.16 }), c = p.body.translation(), om = p.body.angvel(), lv = p.body.linvel();
  const v = { x: lv.x - om * (at.y - c.y), y: lv.y + om * (at.x - c.x) };
  const down = rot(b.rotation(), { x: 0, y: 1 });
  // It must be moving itself: a remote dropped upside down on something isn't pressed by it.
  return (v.x - w.x) * down.x + (v.y - w.y) * down.y > 0.3 && v.x * down.x + v.y * down.y > 0.3;
}

/** Where the beam leaves the remote, and which way it goes, for a facing (-1 left, 1 right). */
function front(game: Game, e: Entity, facing: number) {
  const p = e.parts[0];
  return { o: game.localToWorld(p, { x: facing * (W / 2), y: 0.02 }), d: rot(p.body.rotation(), { x: facing, y: 0 }) };
}

function press(game: Game, e: Entity, byTap = false) {
  const s = e.state;
  if (s.cool > 0 && !byTap) return;
  s.cool = COOLDOWN;
  const body = e.parts[0], c = body.body.translation();
  sfx('button', { x: c.x, y: c.y, pitch: 1.3 });
  // In front first; else turn round for one behind. A remote lying askew (propped on something)
  // that hits nothing beams level instead, where the player most likely meant.
  let t = null, level = false;
  for (const [f, l] of [[s.facing, false], [-s.facing, false], [s.facing, true], [-s.facing, true]] as [number, boolean][]) {
    const fr = front(game, e, f);
    t = aimClick(game, e, fr.o, l ? { x: Math.sign(fr.d.x) || f, y: 0 } : fr.d, RANGE);
    if (t) { s.facing = f; level = l; break; }
  }
  const fr = front(game, e, s.facing), o = fr.o;
  const d = level ? { x: Math.sign(fr.d.x) || s.facing, y: 0 } : fr.d;
  click(game, e, o, t, { x: o.x + d.x * RANGE, y: o.y + d.y * RANGE });
}
