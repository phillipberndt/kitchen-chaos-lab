export default {
  name: 'trap-catapult',
  idea: 'put the marble on the set mousetrap bar, then tap the trap to fling it',
  setup: () => {
    const g = window.kcl.game;
    S.trap = g.add('mousetrap', -0.8, -0.08);
    S.marble = g.add('marble', 2.4, -0.2);
  },
  async play(p) {
    await p.wait(800);
    const bar = await p.at(() => window.kcl.game.localToWorld(S.trap.parts[0], { x: 0.45, y: -0.3 }));
    await p.drag(await p.at(() => S.marble.parts[0].body.translation()), { x: bar.x, y: bar.y - 0.6 });
    await p.wait(1200);
    await p.expect('marble on the bar', () => { const l = window.kcl.game.worldToLocal(S.trap.parts[0], S.marble.parts[0].body.translation()); return l.x > 0 && l.x < 0.75 && l.y > -0.5; });
    await p.expect('trap still set', () => S.trap.state.set);
    await p.at(() => { window.__y0 = S.marble.parts[0].body.translation().y; window.__minY = Infinity; window.__iv = setInterval(() => { window.__minY = Math.min(window.__minY, S.marble.parts[0].body.translation().y); }, 30); });
    await p.tap(await p.at(() => window.kcl.game.localToWorld(S.trap.parts[0], { x: -0.4, y: 0 })));
    await p.wait(300);
    await p.expect('trap snapped', () => !S.trap.state.set);
    await p.wait(1500);
  },
  goal: () => window.__y0 - window.__minY > 1,
};
