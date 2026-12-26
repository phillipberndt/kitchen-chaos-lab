export default {
  name: 'champagne-clapper-train',
  idea: 'build mode: switch the toy train off with a tap on its switch, play, tap the champagne bottle: its bang sets off the clapper, whose click switches the train on and it chuffs off',
  build: true,
  setup: () => {
    const g = window.kcl.game;
    S.bottle = g.add('champagne', -2, -0.6);
    S.clapper = g.add('clapper', 0, -0.3);
    S.tr = g.add('toytrain', 1.4, -0.4);
  },
  async play(p) {
    await p.sleep(300);
    await p.tap(await p.at(() => window.kcl.game.localToWorld(S.tr.parts[0], { x: -0.6 * S.tr.state.dir, y: -0.12 })));
    await p.expect('train switched off', () => !S.tr.state.on);
    await p.play();
    await p.wait(500);
    await p.at(() => { S.x0 = S.tr.parts[0].body.translation().x; });
    await p.tap(await p.at(() => S.bottle.parts[0].body.translation()));
    await p.expect('cork popped', () => !S.bottle.state.corked);
    await p.wait(2000);
  },
  goal: () => S.tr.state.on && Math.abs(S.tr.parts[0].body.translation().x - S.x0) > 1,
};
