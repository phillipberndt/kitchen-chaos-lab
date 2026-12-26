export default {
  name: 'popcorn-toaster',
  idea: 'put the popcorn bag into a toaster and start it: popcorn everywhere',
  setup: () => {
    const g = window.kcl.game;
    S.toaster = g.add('toaster', -0.4, -0.56);
    S.bag = g.add('popcornbag', 2.4, -0.25);
  },
  async play(p) {
    await p.wait(800);
    const t = await p.at(() => S.toaster.parts[0].body.translation());
    await p.drag(await p.at(() => S.bag.parts[0].body.translation()), { x: t.x, y: t.y - 1.5 });
    await p.wait(1000);
    await p.expect('bag in slot', () => window.kcl.game.inSensor(S.toaster.rt.slot).some((s) => s.entity === S.bag));
    await p.tap(await p.at(() => S.toaster.parts.find((q) => q.tag === 'lever').body.translation()));
    await p.wait(500);
    await p.expect('toaster started', () => S.toaster.state.latched);
    await p.wait(7000);
  },
  goal: () => S.bag.removed && [...window.kcl.game.entities.values()].filter((e) => e.def.kind === 'popcorn').length >= 6,
};
