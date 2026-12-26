// Pinches as a phone may garble them, with the machine running: two fingers landing together read
// as one quick touch that ends before the pinch, and a second finger whose pointer events never come
// (only its touch events do). Neither may leave a board; both zoom.
/** An expect that fails the run (the goal checks S.bad). */
const must = async (p, label, fn) => { if (!(await p.expect(label, fn))) await p.at(() => { S.bad = true; }); };
const strokes = () => [...window.kcl.game.entities.values()].filter((e) => e.def.kind === 'stroke').length;
export default {
  name: 'pinch-lost-touch',
  idea: 'running: a pinch right after a stray quick touch, and a pinch whose second finger only sends touch events: they zoom and draw nothing',
  setup: () => { S.ball = window.kcl.game.add('marble', 2.5, -0.2); },
  async play(p) {
    await p.wait(300);
    const r = p.r;
    // A stray touch: lands, slides 20-40 px, lifts; the pinch follows 0-200 ms later.
    const x = 220 + r.pm(30), y = 380 + r.pm(60), d = 20 + r() * 20;
    await p.touch('touchStart', x, y);
    for (let i = 1; i <= 6; i++) { await p.wait(16); await p.touch('touchMove', x - (d * i) / 6, y + i); }
    await p.touch('touchEnd');
    await p.wait(Math.round(r() * 200));
    let z = await p.at(() => window.kcl.cam.zoom);
    await p.pinch(x - d, y, { stagger: Math.round(r() * 150), pre: Math.round(r() * 10), spread: 60, lift: Math.round(r.pm(150)) });
    await must(p, 'stray touch + pinch zoomed', `Math.abs(window.kcl.cam.zoom / ${z} - 1) > 0.05`);
    await must(p, 'stray touch + pinch drew nothing', `(${strokes})() === 0`);
    // The second finger's pointer events get lost on the way (its touch events still come).
    await p.at(() => { for (const k of ['pointerdown', 'pointermove', 'pointerup', 'pointercancel']) addEventListener(k, (e) => { if (!e.isPrimary) e.stopImmediatePropagation(); }, true); });
    z = await p.at(() => window.kcl.cam.zoom);
    await p.pinch(200 + r.pm(30), 420 + r.pm(60), { stagger: Math.round(r() * 300), pre: Math.round(r() * 30), spread: -45, lift: Math.round(r.pm(150)) });
    await must(p, 'lost pointers: zoomed', `Math.abs(window.kcl.cam.zoom / ${z} - 1) > 0.05`);
    await must(p, 'lost pointers: drew nothing', `(${strokes})() === 0`);
    // Afterwards one finger still draws.
    await p.wait(400);
    await p.draw(await p.at(() => [window.kcl.cam.toWorld(150, 380), window.kcl.cam.toWorld(320, 440)]));
  },
  goal: () => !S.bad && [...window.kcl.game.entities.values()].filter((e) => e.def.kind === 'stroke').length === 1,
};
