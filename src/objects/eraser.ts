// Eraser: a soft, bouncy pink rubber in a paper sleeve. Rubbed along a drawing (a finger dragging
// it to and fro, a toy train or a conveyor pushing it along a board, sliding down a ramp) or passed
// through one, it rubs out the part it goes over, in crumbs: the drawing falls apart there like
// under the saw, but a board stays nailed to the wall where it is, so what is left of it is a board
// with a gap (a marble rolling along it then drops through). Rubbed over a stamp's ink mark (on
// paper, a book, a board, the floor) it rubs that out too. While building, dragging it across a
// drawing rubs out what it passes at once. Rubber: it burns.
import RAPIER from '@dimforge/rapier2d-deterministic-compat';
import type { Container, Sprite } from 'pixi.js';
import { Entity, Game, OBJ_GROUPS, Part, Vec, register } from '../game';
import { sfx } from '../sound';
import { cutStroke, isLoose, setLoose } from '../strokes';
import { partView } from '../view';

/** Half size. */
const HX = 0.3, HY = 0.13;
/** Where it rubs: points along its outline (any face rubs). */
const EDGE = [-0.27, -0.18, -0.09, 0, 0.09, 0.18, 0.27].flatMap((x) => [{ x, y: HY }, { x, y: -HY }]).concat([{ x: -HX, y: 0 }, { x: HX, y: 0 }]);
/** Its middle line: a drawing there is one it is dragged through (not one it rests on or slides along). */
const CORE = [-0.24, -0.16, -0.08, 0, 0.08, 0.16, 0.24].map((x) => ({ x, y: 0 }));
/** A drawing this close to an edge point is under it. */
const REACH = 0.05;
/** Units of rubbing along a drawing that rub out a bit of it; rubbing slower than RUB_V doesn't count. */
const RUB = 0.07, RUB_V = 0.3;
/** While building, a drag through a drawing at least this steep (sine of the angle) rubs it out. */
const ACROSS = 0.6;
/** Seconds on a drawing before it rubs. */
const SETTLE = 0.12;
/** Units of rubbing across a stamp's ink mark that rub it out. */
const INK = 0.6;

register({
  kind: 'eraser',
  gives: ['erase', 'bounce'],
  takes: ['push'],
  material: { flammable: { ignite: 300, burnTime: 5 }, heatRate: 0.4, sound: 'soft' },

  create(game, e, x, y) {
    game.addPart(e, x, y, 0, [RAPIER.ColliderDesc.roundCuboid(HX - 0.05, HY - 0.05, 0.05)
      .setDensity(0.6).setFriction(0.45).setRestitution(0.8).setRestitutionCombineRule(RAPIER.CoefficientCombineRule.Max).setCollisionGroups(OBJ_GROUPS)], partView('eraser', 0.6, 0.26));
  },

  update(game, e, dt) {
    const p = e.parts[0];
    if (p.removed) return;
    rubInk(game, e, dt);
    const rub: Record<number, number> = e.rt.rub ??= {}, hits = under(game, e);
    // Only rubbing, not the skid of a bounce: it has been on a drawing for a moment.
    if (!hits.length) e.rt.on = undefined;
    if (game.time - (e.rt.on ??= game.time) < SETTLE) return;
    // One rub per drawing, at its hindmost point under the eraser: it rubs out what it has passed,
    // and rides on along what is still ahead.
    const seen = new Set<number>();
    for (const h of hits) {
      if (seen.has(h.entity.id)) continue;
      seen.add(h.entity.id);
      const q = h.entity.parts[0].body, a = p.body.velocityAtPoint(h.point), b = q.velocityAtPoint(h.point);
      const r = { x: a.x - b.x, y: a.y - b.y }, back = hits.filter((o) => o.entity === h.entity)
        .reduce((a, o) => (o.point.x * r.x + o.point.y * r.y < a.point.x * r.x + a.point.y * r.y ? o : a));
      // Along the drawing: what is left of its motion once the part towards the drawing is taken out.
      const n = back.normal, along = n ? Math.abs(r.x * -n.y + r.y * n.x) : Math.hypot(r.x, r.y);
      if (along < RUB_V) continue;
      rub[h.entity.id] = (rub[h.entity.id] ?? 0) + along * dt;
      if (rub[h.entity.id] < RUB) continue;
      delete rub[h.entity.id];
      rubOut(game, h.entity, back.point);
      break; // the drawings changed
    }
  },

  // While building, a drag across a drawing rubs out what it passes (build mode runs no update()):
  // once its middle has gone through the drawing and out the other side, steeply, so one carried
  // onto a board, dipping into it or grazing through it on the way, leaves it whole. The finger can move further in a frame
  // than a drawing is thick: it sweeps from where it was.
  render(game, e) {
    const p = e.parts[0];
    if (!game.building || game.held !== p || p.removed) { e.rt.last = undefined; e.rt.in = {}; e.rt.out = {}; return; }
    const t = p.body.translation(), from: Vec = e.rt.last ?? t;
    e.rt.last = { x: t.x, y: t.y };
    const inside: Record<number, { v?: Vec; path: Vec[] }> = e.rt.in ??= {}, out: Record<number, Vec> = e.rt.out ??= {};
    const n = Math.ceil(Math.hypot(t.x - from.x, t.y - from.y) / 0.03);
    let cut = false;
    for (let i = 1; i <= n; i++) {
      const c = { x: from.x + (t.x - from.x) * (i / n), y: from.y + (t.y - from.y) * (i / n) };
      const h = game.nearest(c, (o) => o.def.kind === 'stroke');
      if (!h || h.dist > 0.5) continue;
      const id = h.entity.id;
      if (h.inside) {
        const w = inside[id] ??= { v: out[id], path: [c] }, l = w.path[w.path.length - 1];
        if (Math.hypot(c.x - l.x, c.y - l.y) > 0.08) w.path.push(c);
        continue;
      }
      const v = { x: c.x - h.point.x, y: c.y - h.point.y }, was = inside[id];
      out[id] = v;
      delete inside[id];
      if (!was?.v || was.v.x * v.x + was.v.y * v.y >= 0) continue;
      // Across it, not grazing it at a slant (a finger carrying it along a board wobbles through it).
      const d = { x: c.x - was.path[0].x, y: c.y - was.path[0].y }, vl = Math.hypot(v.x, v.y) || 1;
      if (Math.abs(d.x * v.x + d.y * v.y) / vl < ACROSS * Math.hypot(d.x, d.y)) continue;
      // Through and out the other side: it rubs out its width all along where it went in it.
      for (const q of [...was.path, c]) {
        for (let k = 0; k < CORE.length; k++) {
          const hit = through(game, e, { x: q.x - t.x, y: q.y - t.y });
          if (!hit) break;
          rubOut(game, hit.entity, hit.point);
          cut = true;
        }
      }
    }
    if (cut) game.refresh();
  },
});

/**
 * Rubbed over a stamp's ink mark (on paper, a board, a book, the floor), it rubs it out: the mark
 * fades with each INK units of rubbing across it, in crumbs, and is gone.
 */
function rubInk(game: Game, e: Entity, dt: number) {
  const p = e.parts[0], hosts: { view: Container; part: Part | null; v: Vec }[] = [];
  game.touching(p, ({ part }) => { if (!hosts.some((h) => h.part === part)) hosts.push({ view: part.view, part, v: part.body.linvel() }); });
  if (game.localToWorld(p, { x: 0, y: 0 }).y > -HY - 0.05) hosts.push({ view: game.decals, part: null, v: { x: 0, y: 0 } });
  const v = p.body.linvel();
  for (const h of hosts) {
    const along = Math.hypot(v.x - h.v.x, v.y - h.v.y);
    if (along < RUB_V) continue;
    for (const d of [...h.view.children] as Sprite[]) {
      if ((d as any).decal !== 'stamp_ink') continue;
      const sx = h.view.scale.x || 1, sy = h.view.scale.y || 1, l = { x: d.position.x * sx, y: d.position.y * sy };
      const at = h.part ? game.localToWorld(h.part, l) : l, q = game.worldToLocal(p, at);
      if (Math.abs(q.x) > HX + 0.05 || Math.abs(q.y) > HY + 0.1) continue;
      d.alpha -= (along * dt) / INK;
      if (Math.random() < 0.3) game.fx('crumbs', at.x, at.y, (Math.random() - 0.5) * 2, -1 - Math.random()); // (looks only)
      if (d.alpha > 0.05) continue;
      d.destroy();
      sfx('squeak', { ...at, strength: 0.3, pitch: 1.8 });
    }
  }
}

/** A drawing its middle line is in, with it moved by `off`, and where. */
function through(game: Game, e: Entity, off: Vec): { entity: Entity; point: Vec } | null {
  for (const l of CORE) {
    const w = game.localToWorld(e.parts[0], l), at = { x: w.x + off.x, y: w.y + off.y };
    const h = game.nearest(at, (o) => o.def.kind === 'stroke');
    if (h?.inside) return { entity: h.entity, point: at };
  }
  return null;
}

/** Drawings at its edge points, with where (and the direction from the drawing to that point; none: inside it). */
function under(game: Game, e: Entity): { entity: Entity; point: Vec; normal: Vec | null; inside: boolean }[] {
  const p = e.parts[0], out: { entity: Entity; point: Vec; normal: Vec | null; inside: boolean }[] = [];
  for (const l of EDGE) {
    const w = game.localToWorld(p, l), h = game.nearest(w, (o) => o.def.kind === 'stroke');
    if (!h || h.dist > REACH) continue;
    const d = Math.hypot(w.x - h.point.x, w.y - h.point.y);
    out.push({ entity: h.entity, point: h.inside ? w : h.point, inside: h.inside, normal: h.inside || d < 1e-4 ? null : { x: (w.x - h.point.x) / d, y: (w.y - h.point.y) / d } });
  }
  return out;
}

/** Rubs out stroke `s` at `at`, in crumbs: loose cardboard falls apart, a board's pieces stay boards. */
function rubOut(game: Game, s: Entity, at: Vec) {
  const board = !isLoose(s);
  for (const q of cutStroke(game, s, at)) if (board) setLoose(game, q, false);
  sfx('squeak', { ...at, strength: 0.4, pitch: 1.6 });
  for (let i = 0; i < 2; i++) game.fx('crumbs', at.x, at.y, (Math.random() - 0.5) * 2, -1 - Math.random()); // (looks only)
}
