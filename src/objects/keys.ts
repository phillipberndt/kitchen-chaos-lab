// Keys: two keys on a ring. Jingly metal: a magnet yanks them through the air, and
// dropped into a running toaster they short it with a bang. One rigid body (a ring with two jointed
// keys kept jittering against itself); the keys only swing in the picture, jingling when shaken.
import RAPIER from '@dimforge/rapier2d-deterministic-compat';
import { Container, Sprite } from 'pixi.js';
import { OBJ_GROUPS, register, rot, Vec } from '../game';
import { sprite } from '../view';

/** The keys hang from this point (body-local), fanned out at these angles (down = π/2). */
const HANG = { x: 0, y: 0.07 };
const FAN = [Math.PI / 2 - 0.35, Math.PI / 2 + 0.35];
/** The hole in a key's head sits this far from the key sprite's center. */
const HOLE = 0.195;

register({
  kind: 'keys',
  gives: ['metal', 'push'],
  takes: ['metal', 'push'],
  material: { metal: true, heatRate: 0.6 },

  create(game, e, x, y) {
    const view = new Container(), hull: number[] = [];
    const swing: Container[] = [];
    FAN.forEach((a, i) => {
      // Each key in its own container pivoting at the hang point, so it can swing in render().
      const pivot = new Container();
      pivot.position.set(HANG.x, HANG.y);
      pivot.rotation = a;
      pivot.addChild(sprite(i ? 'key_silver' : 'key_gold', 0.56, 0.24, HOLE, 0));
      view.addChild(pivot);
      swing.push(pivot);
      // Key tip corners, for the hull below.
      for (const side of [-0.05, 0.05]) { const r = rot(a, { x: HOLE + 0.25, y: side }); hull.push(HANG.x + r.x, HANG.y + r.y); }
    });
    view.addChild(sprite('keys_ring', 0.24, 0.24));
    // One collider, a wedge from the ring to the key tips: toaster slots and sensors then see one
    // thing, not five (the toaster pops each collider it finds).
    hull.push(-0.1, -0.1, 0.1, -0.1, -0.12, 0.05, 0.12, 0.05);
    const col = RAPIER.ColliderDesc.convexHull(new Float32Array(hull))!.setDensity(1.2).setFriction(0.6).setCollisionGroups(OBJ_GROUPS);
    const p = game.addPart(e, x, y, 0, [col], view);
    p.body.setAngularDamping(0.5);
    e.rt.swing = swing;
    e.rt.jingle = [{ a: 0, w: 0 }, { a: 0, w: 0 }];
  },

  // The keys swing a little around the ring when the bundle is shaken or spun (a damped spring
  // driven by the body's acceleration and spin); purely visual.
  render(game, e) {
    // Driven by game time: no swing while paused, and the same swing at any frame rate.
    const dt = Math.min(0.1, game.time - (e.rt.lastT ?? game.time));
    e.rt.lastT = game.time;
    if (dt <= 0) return;
    const b = e.parts[0].body, v = b.linvel(), w = b.angvel();
    const last: Vec = e.rt.lastV ?? v;
    const acc = rot(-b.rotation(), { x: (v.x - last.x) / dt, y: (v.y - last.y) / dt });
    e.rt.lastV = { x: v.x, y: v.y };
    (e.rt.jingle as { a: number; w: number }[]).forEach((j, i) => {
      const drive = -acc.x * 0.02 - (w - (e.rt.lastW ?? w)) * 0.5 + (i ? 0.3 : -0.3) * Math.abs(acc.y) * 0.002;
      j.w += (drive - j.a * 60 - j.w * 4) * dt;
      j.a = Math.max(-0.5, Math.min(0.5, j.a + j.w * dt));
      (e.rt.swing[i] as Sprite).rotation = FAN[i] + j.a;
    });
    e.rt.lastW = w;
  },
});
