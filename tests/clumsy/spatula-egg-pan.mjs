export default {
  name: 'spatula-egg-pan',
  idea: 'put the egg on the spatula\'s blade, drop a marble on its handle: the egg flies up and over into the frying pan',
  setup: () => {
    const g = window.kcl.game;
    S.spatula = g.add('spatula', -1.65, -0.04);
    S.egg = g.add('egg', -2.9, -0.25);
    S.marble = g.add('marble', 0.9, -0.2);
    S.pan = g.add('pan', 2.2, -0.06);
  },
  async play(p) {
    await p.wait(600);
    const blade = await p.at(() => S.spatula.parts[0].body.translation());
    await p.drag(await p.at(() => S.egg.parts[0].body.translation()), { x: blade.x, y: blade.y - 0.6 });
    await p.wait(800);
    await p.expect('egg on the blade', () => !S.egg.state.broken && Math.abs(window.kcl.game.worldToLocal(S.spatula.parts[0], S.egg.parts[0].body.translation()).x) < 0.35);
    const handle = await p.at(() => window.kcl.game.localToWorld(S.spatula.parts[0], { x: 0.85, y: -0.3 }));
    await p.drag(await p.at(() => S.marble.parts[0].body.translation()), { x: handle.x, y: handle.y - 1.2 });
    await p.wait(400);
    await p.expect('thrown', () => S.spatula.rt.flipAt !== undefined);
    await p.wait(1500);
  },
  goal: () => S.egg.state.broken && Math.abs(window.kcl.game.worldToLocal(S.pan.parts[0], S.egg.parts[0].body.translation()).x) < 0.6,
};
