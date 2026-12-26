export default {
  name: 'train-champagne-bell',
  idea: 'build mode: put the champagne bottle (lying, neck back towards the train) on the board in front of the toy train, set the desk bell down on the floor past the board end, play: the train pushes the bottle off the end, the drop pops it and the cork comes down on the bell',
  build: true,
  setup: () => {
    const g = window.kcl.game;
    window.kcl.makeStroke(g, [{ x: -3.5, y: -1.2 }, { x: 0.5, y: -1.2 }]);
    S.tr = g.add('toytrain', -3, -1.6);
    S.bottle = g.add('champagne', -1.2, -0.25);
    S.bottle.parts[0].body.setRotation(-Math.PI / 2, true); // lying on the floor, neck to the left
    S.bell = g.add('bell', 1.6, -0.3);
    S.rang = false;
    const step = g.step.bind(g);
    g.step = () => { step(); if (S.bell.state.ring > 0 && !S.bottle.state.corked) S.rang = true; };
  },
  async play(p) {
    await p.sleep(300);
    await p.drag(await p.at(() => S.bottle.parts[0].body.translation()), { x: -0.5, y: -1.6 }, { dropErr: 0.2 });
    await p.expect('bottle on the board, neck to the train', () => { const b = S.bottle.parts[0].body; return b.translation().y < -1.2 && b.translation().x > -2 && Math.abs(b.rotation() + Math.PI / 2) < 0.2; });
    await p.drag(await p.at(() => S.bell.parts[0].body.translation()), { x: 3.8, y: -0.6 });
    await p.expect('bell on the floor past the board', () => { const t = S.bell.parts[0].body.translation(); return t.y > -0.4 && t.x > 2.6 && t.x < 5; });
    await p.play();
    await p.wait(5000);
    await p.expect('cork popped', () => !S.bottle.state.corked);
    await p.wait(1500);
  },
  goal: () => S.rang,
};
