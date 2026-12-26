export default {
  name: 'build-hinge',
  idea: 'build mode: draw a board, long-press it into loose cardboard, tack one end, play: it swings down on its tack',
  build: true,
  setup: () => {},
  async play(p) {
    await p.sleep(300);
    await p.draw([{ x: -1.5, y: -2.6 }, { x: 0, y: -2.6 }, { x: 1.2, y: -2.6 }]);
    await p.at(() => { S.s = [...window.kcl.game.entities.values()].find((e) => e.def.kind === 'stroke'); });
    await p.expect('board drawn, fixed', () => S.s && S.s.state.loose === false && S.s.parts[0].body.isFixed());
    await p.press(await p.at(() => window.kcl.game.localToWorld(S.s.parts[0], { x: 0.3, y: 0 })));
    await p.expect('loose cardboard now', () => S.s.state.loose === true && S.s.parts[0].body.isDynamic());
    await p.expect('still where it was drawn', () => Math.abs(S.s.parts[0].body.rotation()) < 0.01 && Math.abs(S.s.parts[0].body.translation().y + 2.6) < 0.05);
    await p.pin(await p.at(() => window.kcl.game.localToWorld(S.s.parts[0], { x: -1.2, y: 0 })));
    await p.expect('tacked once', () => window.kcl.game.pins.filter((q) => q.entity === S.s).length === 1);
    await p.play();
    await p.wait(2500);
  },
  goal: () => window.kcl.game.pins.filter((q) => q.entity === S.s).length === 1 && Math.abs(Math.sin(S.s.parts[0].body.rotation())) > 0.7,
};
