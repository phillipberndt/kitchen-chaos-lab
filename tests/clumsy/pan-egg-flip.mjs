export default {
  name: 'pan-egg-flip',
  idea: 'put the pan on the toaster, start the toaster, crack an egg into the pan, let it fry, tap the pan: the fried egg flips',
  setup: () => {
    const g = window.kcl.game;
    S.toaster = g.add('toaster', -1.3, -0.56);
    S.pan = g.add('pan', 0.35, -0.06);
    S.egg = g.add('egg', 1.75, -0.25);
  },
  async play(p) {
    await p.wait(800);
    const t = await p.at(() => S.toaster.parts[0].body.translation());
    // Grab the pan by its bowl, set it down on the toaster.
    await p.drag(await p.at(() => window.kcl.game.localToWorld(S.pan.parts[0], { x: 0, y: -0.1 })), { x: t.x, y: t.y - 1.2 });
    await p.wait(800);
    await p.expect('pan on the toaster', () => { const l = window.kcl.game.worldToLocal(S.toaster.parts[0], S.pan.parts[0].body.translation()); return Math.abs(l.x) < 0.3 && l.y < -0.5; });
    await p.tap(await p.at(() => S.toaster.parts.find((q) => q.tag === 'lever').body.translation()));
    await p.wait(300);
    await p.expect('toaster started', () => S.toaster.state.latched);
    const pan = await p.at(() => S.pan.parts[0].body.translation());
    await p.drag(await p.at(() => S.egg.parts[0].body.translation()), { x: pan.x, y: pan.y - 2 });
    await p.wait(1000);
    await p.expect('egg cracked into the pan', () => S.egg.state.broken && Math.abs(window.kcl.game.worldToLocal(S.pan.parts[0], S.egg.parts[0].body.translation()).x) < 0.7);
    await p.wait(3500);
    await p.expect('egg fried', () => S.egg.state.fried);
    await p.at(() => { window.__y0 = S.egg.parts[0].body.translation().y; window.__minY = Infinity; window.__iv = setInterval(() => { window.__minY = Math.min(window.__minY, S.egg.parts[0].body.translation().y); }, 20); });
    await p.tap(await p.at(() => window.kcl.game.localToWorld(S.pan.parts[0], { x: 0.9, y: -0.24 })));
    await p.wait(1500);
  },
  goal: () => window.__y0 - window.__minY > 1,
};
