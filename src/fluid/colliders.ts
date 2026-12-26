// Rapier colliders as the fluid sees them: once per step, every solid collider particles meet is
// read into a flat "proxy" (shape, pose, the body it is on), and particles test against proxies with
// signed distance functions written here, in JS. That keeps the WASM boundary at one crossing per
// collider per step, not one per particle.
import RAPIER from '@dimforge/rapier2d-deterministic-compat';
import { Entity, G_OBJ, G_STATIC } from '../game';

export const BALL = 0, BOX = 1, CAPSULE = 2, POLY = 3;
/** Density (water: 1) a floating material is to water: wood. */
const FLOAT_RHO = 0.6;

/**
 * A dynamic body as the fluid step sees it: its velocity, which sand contacts change as they go
 * (so the next grain meets the body as it moves now), and the impulse gathered for Rapier.
 */
export interface BodyState {
  body: RAPIER.RigidBody;
  vx: number; vy: number; w: number; comx: number; comy: number;
  /** Inverse mass and inverse moment of inertia. */
  im: number; ii: number;
  /** How many times harder water pushes it than its mass says: a floating material (Material.floats) heavier than FLOAT_RHO is pushed as if it were that dense. */
  wet: number;
  jx: number; jy: number; t: number;
  /** Pseudo-velocity that lifts it out of sand it sank into: moves it, gives it no speed (split impulse). */
  pvx: number; pvy: number; pw: number;
}

export interface Proxy {
  type: number;
  /** World pose. */
  cx: number; cy: number; cos: number; sin: number;
  /** Ball: radius in hx. Box: half extents. Capsule: half height in hy, radius in hx. */
  hx: number; hy: number;
  /** Rounded border (roundCuboid, roundConvexHull). */
  round: number;
  /** Polygon: local vertices and outward edge normals, interleaved x, y. */
  verts?: Float32Array; norms?: Float32Array;
  /** Bounding radius around (cx, cy) (hulls: in the local frame). */
  reach: number;
  /** Half extents of its world bounding box around (cx, cy). */
  ex: number; ey: number;
  /** Handle of the body it is on. */
  handle: number;
  /** Dynamic body it is on (else null: fixed or kinematic, which particles don't push), shared by its colliders. */
  bs: BodyState | null;
  friction: number;
}

type Hull = { verts: Float32Array; norms: Float32Array; reach: number };
/** Hull vertices and normals by collider handle, per world (hulls never change shape; a new world reuses handles). */
const hulls = new WeakMap<RAPIER.World, Map<number, Hull>>();

function hull(world: RAPIER.World, c: RAPIER.Collider) {
  let byHandle = hulls.get(world);
  if (!byHandle) hulls.set(world, (byHandle = new Map()));
  let h = byHandle.get(c.handle);
  if (h) return h;
  const v = c.vertices(), n = v.length / 2;
  // Orientation: outward normals point away from the centroid.
  let mx = 0, my = 0, reach = 0;
  for (let i = 0; i < n; i++) { mx += v[2 * i] / n; my += v[2 * i + 1] / n; reach = Math.max(reach, Math.hypot(v[2 * i], v[2 * i + 1])); }
  const norms = new Float32Array(2 * n);
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n, ex = v[2 * j] - v[2 * i], ey = v[2 * j + 1] - v[2 * i + 1], l = Math.hypot(ex, ey) || 1;
    let nx = ey / l, ny = -ex / l;
    if (nx * (v[2 * i] - mx) + ny * (v[2 * i + 1] - my) < 0) { nx = -nx; ny = -ny; }
    norms[2 * i] = nx; norms[2 * i + 1] = ny;
  }
  h = { verts: new Float32Array(v), norms, reach };
  byHandle.set(c.handle, h);
  return h;
}

/** Particles are object-like: they meet what objects meet (the room and objects), not sensors or finger-only colliders. */
function meets(c: RAPIER.Collider) {
  if (c.isSensor()) return false;
  const g = c.collisionGroups(), member = g >>> 16, filter = g & 0xffff;
  return (member & (G_STATIC | G_OBJ)) !== 0 && (filter & G_OBJ) !== 0;
}

/** Proxies for every collider in `world` particles meet. */
export function readProxies(world: RAPIER.World, out: Proxy[]): Proxy[] {
  out.length = 0;
  const states = new Map<number, BodyState>();
  world.colliders.forEach((c) => {
    if (!meets(c)) return;
    const st = c.shapeType();
    const t = c.translation(), a = c.rotation();
    const b = c.parent();
    const dyn = b && b.isDynamic() ? b : null;
    const p: Proxy = { type: BALL, cx: t.x, cy: t.y, cos: Math.cos(a), sin: Math.sin(a), hx: 0, hy: 0, round: 0, reach: 0, ex: 0, ey: 0, handle: b ? b.handle : -1, bs: null, friction: c.friction() };
    if (st === RAPIER.ShapeType.Ball) { p.type = BALL; p.hx = c.radius(); p.reach = p.hx; }
    else if (st === RAPIER.ShapeType.Cuboid || st === RAPIER.ShapeType.RoundCuboid) {
      const he = c.halfExtents()!;
      p.type = BOX; p.hx = he.x; p.hy = he.y;
      p.round = st === RAPIER.ShapeType.RoundCuboid ? c.roundRadius() : 0;
      p.reach = Math.hypot(he.x, he.y) + p.round;
    } else if (st === RAPIER.ShapeType.Capsule) { p.type = CAPSULE; p.hx = c.radius(); p.hy = c.halfHeight(); p.reach = p.hx + p.hy; }
    else if (st === RAPIER.ShapeType.ConvexPolygon || st === RAPIER.ShapeType.RoundConvexPolygon) {
      const h = hull(world, c);
      p.type = POLY; p.verts = h.verts; p.norms = h.norms;
      p.round = st === RAPIER.ShapeType.RoundConvexPolygon ? c.roundRadius() : 0;
      p.reach = h.reach + p.round;
    } else return; // no other shapes in the game
    const ac = Math.abs(p.cos), as = Math.abs(p.sin);
    if (p.type === BALL) { p.ex = p.ey = p.hx; }
    else if (p.type === BOX) { p.ex = p.hx * ac + p.hy * as + p.round; p.ey = p.hx * as + p.hy * ac + p.round; }
    else if (p.type === CAPSULE) { p.ex = p.hy * as + p.hx; p.ey = p.hy * ac + p.hx; }
    else {
      const v = p.verts!;
      for (let i = 0; i < v.length; i += 2) {
        p.ex = Math.max(p.ex, Math.abs(v[i] * p.cos - v[i + 1] * p.sin));
        p.ey = Math.max(p.ey, Math.abs(v[i] * p.sin + v[i + 1] * p.cos));
      }
      p.ex += p.round; p.ey += p.round;
    }
    if (dyn) {
      let bs = states.get(dyn.handle);
      if (!bs) {
        const v = dyn.linvel(), com = dyn.worldCom();
        bs = { body: dyn, vx: v.x, vy: v.y, w: dyn.angvel(), comx: com.x, comy: com.y, im: dyn.invMass(), ii: dyn.effectiveWorldInvInertia(), wet: wet(dyn), jx: 0, jy: 0, t: 0, pvx: 0, pvy: 0, pw: 0 };
        states.set(dyn.handle, bs);
      }
      p.bs = bs;
    }
    out.push(p);
  });
  return out;
}

/** BodyState.wet of body `b`. */
function wet(b: RAPIER.RigidBody) {
  if (!(b.userData as { entity?: Entity } | undefined)?.entity?.def.material.floats) return 1;
  let area = 0;
  for (let i = 0; i < b.numColliders(); i++) { const c = b.collider(i); if (c.density() > 0) area += c.mass() / c.density(); }
  return area > 0 ? Math.max(1, b.mass() / area / FLOAT_RHO) : 1;
}

/** Result of sdf(): outward normal (world) at the closest surface point. */
export const hit = { nx: 0, ny: 0 };

/** Signed distance from (x, y) to proxy p's surface (negative inside); sets hit.nx/ny. */
export function sdf(p: Proxy, x: number, y: number): number {
  // Into the collider's frame.
  const dx = x - p.cx, dy = y - p.cy;
  const lx = dx * p.cos + dy * p.sin, ly = -dx * p.sin + dy * p.cos;
  let d: number, nx: number, ny: number;
  if (p.type === BALL) {
    const l = Math.sqrt(lx * lx + ly * ly);
    d = l - p.hx;
    if (l > 1e-9) { nx = lx / l; ny = ly / l; } else { nx = 0; ny = -1; }
  } else if (p.type === BOX) {
    const qx = Math.abs(lx) - p.hx, qy = Math.abs(ly) - p.hy;
    if (qx > 0 || qy > 0) {
      const ox = Math.max(qx, 0), oy = Math.max(qy, 0), l = Math.sqrt(ox * ox + oy * oy);
      d = l; nx = (ox / l) * Math.sign(lx); ny = (oy / l) * Math.sign(ly);
    } else if (qx > qy) { d = qx; nx = Math.sign(lx) || 1; ny = 0; }
    else { d = qy; nx = 0; ny = Math.sign(ly) || 1; }
    d -= p.round;
  } else if (p.type === CAPSULE) {
    const cy = Math.max(-p.hy, Math.min(p.hy, ly)), ex = lx, ey = ly - cy, l = Math.sqrt(ex * ex + ey * ey);
    d = l - p.hx;
    if (l > 1e-9) { nx = ex / l; ny = ey / l; } else { nx = 1; ny = 0; }
  } else {
    // Convex polygon: the edge plane with the largest signed distance; outside past a corner, the corner.
    const v = p.verts!, n = p.norms!, m = v.length / 2;
    let best = -Infinity, bi = 0;
    for (let i = 0; i < m; i++) {
      const s = n[2 * i] * (lx - v[2 * i]) + n[2 * i + 1] * (ly - v[2 * i + 1]);
      if (s > best) { best = s; bi = i; }
    }
    d = best; nx = n[2 * bi]; ny = n[2 * bi + 1];
    if (best > 0) {
      // Exact distance outside: the closest point on the nearest edges (this one and its neighbours).
      let bd = Infinity;
      for (let o = -1; o <= 1; o++) {
        const k = (bi + o + m) % m;
        const ax = v[2 * k], ay = v[2 * k + 1], j = (k + 1) % m, bx = v[2 * j], by = v[2 * j + 1];
        const ex = bx - ax, ey = by - ay, t = Math.max(0, Math.min(1, ((lx - ax) * ex + (ly - ay) * ey) / (ex * ex + ey * ey || 1)));
        const qx = lx - (ax + t * ex), qy = ly - (ay + t * ey), l = Math.sqrt(qx * qx + qy * qy);
        if (l < bd) { bd = l; if (l > 1e-9) { nx = qx / l; ny = qy / l; } }
      }
      d = bd;
    }
    d -= p.round;
  }
  // Back to world.
  hit.nx = nx * p.cos - ny * p.sin;
  hit.ny = nx * p.sin + ny * p.cos;
  return d;
}
