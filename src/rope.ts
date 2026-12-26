// Ropes (string): chains of short capsule segments joined by hinges.
import RAPIER from '@dimforge/rapier2d-deterministic-compat';
import { Container, Graphics } from 'pixi.js';
import { Entity, Game, Part, ROPE_GROUPS, Vec } from './game';

export interface RopeOpts { segLen: number; radius: number; density: number; tag?: string }

/** Adds `n` segments starting at `start`, laid out along `angle`. Returns the new parts. */
export function addRope(game: Game, e: Entity, start: Vec, angle: number, n: number, o: RopeOpts): Part[] {
  const parts: Part[] = [];
  const dx = Math.cos(angle) * o.segLen, dy = Math.sin(angle) * o.segLen;
  for (let i = 0; i < n; i++) {
    const c = RAPIER.ColliderDesc.capsule(o.segLen / 2 - o.radius, o.radius)
      .setRotation(Math.PI / 2).setDensity(o.density).setFriction(0.9)
      .setCollisionGroups(ROPE_GROUPS);
    const p = game.addPart(e, start.x + dx * (i + 0.5), start.y + dy * (i + 0.5), angle, [c], new Container(), o.tag ?? 'rope');
    p.body.setAngularDamping(2);
    p.body.setLinearDamping(0.3);
    if (i > 0) linkSegments(game, parts[i - 1], p, o.segLen);
    parts.push(p);
  }
  return parts;
}

export function linkSegments(game: Game, a: Part, b: Part, segLen: number) {
  game.joint(RAPIER.JointData.revolute({ x: segLen / 2, y: 0 }, { x: -segLen / 2, y: 0 }), a.body, b.body);
}

/** The polylines (world) of consecutive (not removed) segments; a removed segment breaks the line. */
export function ropeRuns(parts: Part[], segLen: number): Vec[][] {
  const runs: Vec[][] = [];
  let run: Vec[] = [];
  for (const p of parts) {
    if (p.removed) { if (run.length) runs.push(run); run = []; continue; }
    const t = p.body.translation(), a = p.body.rotation();
    const hx = Math.cos(a) * segLen / 2, hy = Math.sin(a) * segLen / 2;
    if (!run.length) run.push({ x: t.x - hx, y: t.y - hy });
    run.push({ x: t.x + hx, y: t.y + hy });
  }
  if (run.length) runs.push(run);
  return runs;
}

/** Draws consecutive (not removed) segments as one line; a removed segment breaks the line. */
export function drawRope(g: Graphics, parts: Part[], segLen: number, width: number, color: number, inner?: number) {
  g.clear();
  const runs = ropeRuns(parts, segLen);
  for (const [w, c] of inner === undefined ? [[width, color]] : [[width, 0x2b2118], [width * 0.5, inner]]) {
    for (const r of runs) {
      g.moveTo(r[0].x, r[0].y);
      for (const q of r.slice(1)) g.lineTo(q.x, q.y);
    }
    g.stroke({ width: w, color: c, cap: 'round', join: 'round' });
  }
}
