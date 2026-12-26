export default {
  name: 'egg-trampoline',
  idea: 'drop the egg onto the trampoline from high up: it bounces back up and stays whole',
  setup: () => {
    const g = window.kcl.game;
    S.tramp = g.add('trampoline', 0.6, -0.25);
    S.egg = g.add('egg', -2.4, -0.25);
  },
  async play(p) {
    await p.wait(800);
    const t = await p.at(() => S.tramp.parts[0].body.translation());
    await p.drag(await p.at(() => S.egg.parts[0].body.translation()), { x: t.x, y: t.y - 2.5 });
    await p.at(() => { window.__minY = Infinity; window.__up = false; window.__iv = setInterval(() => { if (S.egg.parts[0].body.linvel().y < -1) window.__up = true; if (window.__up) window.__minY = Math.min(window.__minY, S.egg.parts[0].body.translation().y); }, 30); });
    await p.wait(600);
    await p.expect('whole after the first bounce', () => !S.egg.state.broken);
    await p.wait(3000);
    await p.log('top', () => +window.__minY.toFixed(2));
  },
  goal: () => { clearInterval(window.__iv); return !S.egg.state.broken && window.__minY < -2.2; },
};
