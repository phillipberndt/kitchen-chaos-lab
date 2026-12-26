// Sloppy pinches while building: the fingers land up to 400 ms apart, the first one already moving,
// one of them lands just beside a toaster, and they lift unevenly. None of it may draw a board or
// move a thing; every pinch zooms.
/** An expect that fails the run (the goal checks S.bad). */
const must = async (p, label, fn) => { if (!(await p.expect(label, fn))) await p.at(() => { S.bad = true; }); };
const strokes = () => [...window.kcl.game.entities.values()].filter((e) => e.def.kind === 'stroke').length;
export default {
  name: 'pinch-sloppy',
  idea: 'build mode: three sloppy two-finger pinches, one starting just beside a toaster: they zoom, draw nothing, move nothing',
  build: true,
  setup: () => {
    const g = window.kcl.game;
    S.toaster = g.add('toaster', 1.2, -0.56);
    window.kcl.makeStroke(g, [{ x: -2.5, y: -3.4 }, { x: -0.8, y: -3.2 }]);
    g.refresh();
    S.at = () => ({ ...S.toaster.parts[0].body.translation(), a: S.toaster.parts[0].body.rotation() });
    S.start = S.at();
    S.strokes = [...g.entities.values()].filter((e) => e.def.kind === 'stroke').length;
  },
  async play(p) {
    await p.wait(300);
    // A spot near (x, y) where neither finger lands on or near anything (a board under a finger turns).
    const free = (x, y) => p.at(`(() => {
      const { game, cam } = window.kcl, s = cam.scale(), ok = (x, y) => { const n = game.nearest(cam.toWorld(x, y), () => true); return !n || n.dist * s > 70; };
      for (let d = 0; d < 300; d += 4) for (let a = 0; a < 6.3; a += 0.5) { const X = ${x} + d * Math.cos(a), Y = ${y} + d * Math.sin(a); if (X > 150 && X < 300 && ok(X - 45, Y) && ok(X + 45, Y)) return [X, Y]; }
      return [${x}, ${y}];
    })()`);
    // Where a finger lands 22-28 px left of the toaster, on nothing.
    const beside = () => p.at(() => {
      const { game, cam } = window.kcl, s = cam.scale();
      for (let y = 300; y < 800; y += 3) for (let x = 100; x < 380; x += 3) {
        const n = game.nearest(cam.toWorld(x, y), (e) => e === S.toaster);
        if (n && !n.inside && n.dist * s > 22 && n.dist * s < 28 && n.point.x > cam.toWorld(x, y).x) return [x, y];
      }
      return null;
    });
    const r = p.r, lift = () => Math.round(r.pm(200));
    const pinches = [
      async () => { const b = (await beside()) ?? [200, 450]; return [b[0] + 35, b[1], { stagger: Math.round(r() * 300), pre: Math.round(r() * 15), spread: -20, lift: lift() }]; },
      async () => [...(await free(215 + r.pm(30), 330 + r.pm(60))), { stagger: Math.round(r() * 400), pre: Math.round(r() * 40), spread: 40, lift: lift() }],
      async () => [...(await free(230 + r.pm(30), 400 + r.pm(80))), { stagger: Math.round(r() * 250), pre: Math.round(r() * 40), spread: -25, lift: lift() }],
    ];
    for (const [i, at] of pinches.entries()) {
      const [x, y, o] = await at();
      const z = await p.at(() => window.kcl.cam.zoom);
      await p.pinch(x, y, o);
      await p.log(`pinch ${i}`, `${JSON.stringify(JSON.stringify(o))}`);
      await must(p, `pinch ${i} zoomed`, `Math.abs(window.kcl.cam.zoom / ${z} - 1) > 0.05`);
      await must(p, `pinch ${i} drew nothing`, `(${strokes})() === S.strokes`);
      await must(p, `pinch ${i} moved nothing`, () => { const a = S.at(); return Math.hypot(a.x - S.start.x, a.y - S.start.y) < 0.01 && Math.abs(a.a - S.start.a) < 0.01; });
    }
  },
  goal: () => !S.bad && [...window.kcl.game.entities.values()].filter((e) => e.def.kind === 'stroke').length === S.strokes,
};
