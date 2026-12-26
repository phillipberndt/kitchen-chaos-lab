// Funnel: a light plastic funnel. What falls into its wide mouth comes out of its narrow spout,
// so a sloppy drop turns into a precise one; things bigger than the spout stay in the cone. Tack
// it up (two tacks hold it, one makes it swing); loose, it stands on its spout and tips easily.
// Its spout joins pipe pieces like a pipe end (see pipe.ts): a pipe under a tacked funnel's spout
// is held in place too, and so is a funnel set on a held pipe. Plastic: it burns.
// Hidden guide: something narrower than its mouth let go above it, or a little beside it, drops straight in.
import { clearBelow } from '../assists';
import { Entity, register } from '../game';
import { IN, WALL, releasePiece, runPiece, wallDesc } from './pipe';
import { partView } from '../view';

/** The inside: half width at the mouth (top), where the cone meets the spout, and the bottom. */
const MOUTH = 0.61, TOP = -0.65, NECK = 0.15, BOTTOM = 0.65;
/** Let go this far beside the mouth still drops in; it comes down at most INSIDE from the middle. */
const CATCH = 0.4, INSIDE = 0.3;

register({
  kind: 'funnel',
  gives: ['roll', 'guide'],
  takes: ['roll', 'fire'],
  upright: true,
  material: { flammable: { ignite: 280, burnTime: 6 }, heatRate: 0.4, sound: 'wood' },

  create(game, e, x, y) {
    const cols = [];
    for (const s of [-1, 1]) {
      // The cone wall, outside its inner surface, from the neck up to the rim.
      const vx = s * (MOUTH - IN), vy = TOP - NECK, len = Math.hypot(vx, vy);
      const n = { x: (s * -vy) / len, y: Math.abs(vx) / len }; // outwards, a little down
      cols.push(wallDesc(len / 2 + 0.03, s * IN + vx / 2 + n.x * WALL / 2, NECK + vy / 2 + n.y * WALL / 2, Math.atan2(vy, vx)));
      cols.push(wallDesc((BOTTOM - NECK) / 2, s * (IN + WALL / 2), (NECK + BOTTOM) / 2, Math.PI / 2));
    }
    game.addPart(e, x, y, 0, cols, partView('funnel', 1.46, 1.32, 0, -0.01));
    e.rt.ends = [{ p: { x: 0, y: BOTTOM }, d: { x: 0, y: 1 } }];
    e.view.zIndex = -1;
  },

  update(game, e) { runPiece(game, e); },

  released(game, e) { return releasePiece(game, e); },

  catchRelease(game, e, other) {
    const f = e.parts[0], main = other.parts.find((q) => !q.removed);
    if (f.removed || !main || game.held === f || other.rt.ends || halfWidth(other) > MOUTH || Math.cos(f.body.rotation()) < 0.8) return false;
    const c = f.body.translation(), t = main.body.translation(), dx = t.x - c.x, rim = c.y + TOP;
    if (Math.abs(dx) > MOUTH + CATCH || t.y > rim || t.y < rim - 3 || !clearBelow(game, other, e, t, rim)) return false;
    const x = c.x + Math.max(-INSIDE, Math.min(INSIDE, dx));
    for (const q of other.parts) {
      if (q.removed) continue;
      const qt = q.body.translation();
      q.body.setTranslation({ x: qt.x + x - t.x, y: qt.y }, true);
      q.body.setLinvel({ x: 0, y: q.body.linvel().y }, true);
    }
    game.world.propagateModifiedBodyPositionsToColliders();
    return false; // the usual straightening still runs
  },
});

/** How far the solid parts of `e` reach sideways from its main part's centre. */
function halfWidth(e: Entity) {
  const x0 = e.parts[0].body.translation().x;
  let w = 0;
  for (const p of e.parts) for (let i = 0; !p.removed && p.tag !== 'rope' && i < p.body.numColliders(); i++) {
    const c = p.body.collider(i), a = c.rotation(), s = c.shape as any;
    const ext = s.halfExtents ? Math.abs(s.halfExtents.x * Math.cos(a)) + Math.abs(s.halfExtents.y * Math.sin(a)) + (s.borderRadius ?? 0)
      : (s.radius ?? 0) + (s.halfHeight ? Math.abs(s.halfHeight * Math.sin(a)) : 0);
    if (!c.isSensor()) w = Math.max(w, Math.abs(c.translation().x - x0) + ext);
  }
  return w;
}
