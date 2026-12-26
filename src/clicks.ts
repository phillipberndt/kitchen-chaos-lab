// Clicks: how one thing switches another without a cord. A trigger (the remote control, the
// doorbell, the bathroom scale, the clapper) sends a click to an appliance, which then switches as
// if tapped at its middle (its poke: a fan goes on or off, a toaster's lever goes down). A faint red
// beam shows where it went. Find the target with aimClick (the first appliance in a widening beam,
// like the remote's infrared) or nearestAppliance (within a radius), then send it with click().
import { Entity, Game, Light, Vec } from './game';
import { BOUNCES } from './systems';

/** `via`: where a mirror sent it on, in order. */
export interface ClickTarget { target: Entity; at: Vec; via?: Vec[] }

/** An aimed click's beam: its half width at the sender, and how much wider it gets per unit. */
const WIDTH = 0.2, SPREAD = 0.15;

const switchable = (o: Entity, from: Entity) => o !== from && !o.removed && !!o.def.appliance;

/**
 * The first appliance an aimed click from `o` along unit vector `d` meets within `range`: the beam
 * widens as it goes, and walks out in small steps until something switchable is within it. What
 * the sender touches (a vacuum it lies on) only counts where the beam's middle runs into it, not
 * its widened edge: it points past an appliance under it, and still at a fan it leans on. A mirror
 * in the way sends it on as it does light (ObjectDef.bend), unless it reaches nothing that way but
 * something straight past the mirror; `via` lists where it bounced.
 */
export function aimClick(game: Game, from: Entity, o: Vec, d: Vec, range: number): ClickTarget | null {
  const r = trace(game, from, o, d, range, 0);
  return r.hit && { ...r.hit, via: r.via };
}

function trace(game: Game, from: Entity, o: Vec, d: Vec, range: number, bounces: number): { hit: ClickTarget | null; via: Vec[]; end: Vec } {
  // The nearest mirror that catches it: only what lies before it is looked at here.
  let next: Light | null = null;
  if (bounces < BOUNCES) {
    const beam: Light = { x: o.x, y: o.y, dx: d.x, dy: d.y, len: range, width: WIDTH * 2, spread: SPREAD, strength: 0, from };
    for (const m of game.entities.values()) {
      const b = m !== from && !m.removed && m.def.bend ? m.def.bend(game, m, beam) : null;
      if (b && (!next || b.len! > next.len!)) next = b;
    }
  }
  const reach = next ? range - next.len! : range;
  const touched = new Set<Entity>();
  game.touching(from.parts[0], ({ entity }) => touched.add(entity));
  // (Aimed clicks also reach what a remote control drives, ObjectDef.remote.)
  const targets = [...game.entities.values()].filter((t) => switchable(t, from) || (t.def.remote && t !== from && !t.removed));
  for (let s = 0; targets.length && s <= reach; s += 0.1) {
    const q = { x: o.x + d.x * s, y: o.y + d.y * s }, r = WIDTH + s * SPREAD;
    for (const t of targets) {
      for (const p of t.parts) {
        if (p.removed) continue;
        for (let i = 0; i < p.body.numColliders(); i++) {
          const c = p.body.collider(i);
          if (c.isSensor()) continue;
          const pr = c.projectPoint(q, false);
          // Only what is ahead of the sender.
          if (!pr || (pr.point.x - o.x) * d.x + (pr.point.y - o.y) * d.y < 0.05) continue;
          if (pr.isInside || (!touched.has(t) && Math.hypot(pr.point.x - q.x, pr.point.y - q.y) < r)) return { hit: { target: t, at: pr.isInside ? q : { x: pr.point.x, y: pr.point.y } }, via: [], end: q };
        }
      }
    }
  }
  if (!next) return { hit: null, via: [], end: { x: o.x + d.x * range, y: o.y + d.y * range } };
  const at = { x: next.x, y: next.y }, rest = trace(game, next.from!, at, { x: next.dx!, y: next.dy! }, next.len!, bounces + 1);
  // Off the mirror it reaches nothing: then it went past the mirror, if that reaches something.
  const past = rest.hit ? null : trace(game, from, o, d, range, BOUNCES);
  return past?.hit ? past : { ...rest, via: [at, ...rest.via] };
}

/** An appliance clicked this recently (s) is passed over by nearestAppliance: a doorbell and a clapper next to one fan switch it and the next one, not it twice. */
const BUSY = 0.5;

/** The appliance closest to `o`, if it is within `r`, leaving out those just clicked (BUSY). */
export function nearestAppliance(game: Game, from: Entity, o: Vec, r: number): ClickTarget | null {
  const n = game.nearest(o, (e) => switchable(e, from) && !(game.time - (e.rt.clickedAt ?? -Infinity) < BUSY));
  return n && n.dist <= r ? { target: n.entity, at: n.point } : null;
}

/**
 * Sends a click from `o` to `t` (from aimClick or nearestAppliance): the beam, and the target
 * switches. Without a target the beam fizzles out at `miss`, if given. Records it on the target as
 * `rt.clickedAt`; the target's poke() sees `rt.byClick` set (a click, not a tap).
 */
export function click(game: Game, from: Entity, o: Vec, t: ClickTarget | null, miss?: Vec) {
  // A miss shows where mirrors sent it too.
  const len = miss ? Math.hypot(miss.x - o.x, miss.y - o.y) || 1 : 0;
  const m = !t && miss ? trace(game, from, o, { x: (miss.x - o.x) / len, y: (miss.y - o.y) / len }, len, 0) : null;
  const path = t ? [o, ...(t.via ?? []), t.at] : m ? [o, ...m.via, m.end] : [];
  for (let i = 1; i < path.length; i++) game.effects.beam(path[i - 1], path[i], !!t && i === path.length - 1);
  const tp = t?.target.parts.find((p) => !p.removed);
  if (!t || !tp) return;
  t.target.rt.clickedAt = game.time;
  t.target.rt.byClick = true;
  t.target.def.poke?.(game, t.target, tp, tp.body.translation());
  t.target.rt.byClick = false;
  tp.body.wakeUp();
}
