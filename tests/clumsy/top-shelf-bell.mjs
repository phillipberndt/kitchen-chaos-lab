export default {
  name: 'top-shelf-bell',
  idea: 'build mode: set the spinning top on a shelf with a marble near its edge, tap it to spin it up, play: it wanders into the marble and knocks it off the shelf onto the desk bell below',
  build: true,
  setup: () => {
    const { game: g, makeStroke } = window.kcl;
    makeStroke(g, [{ x: -2.5, y: -1.2 }, { x: 0.3, y: -1.2 }]);
    S.marble = g.add('marble', -0.2, -1.45);
    S.bell = g.add('bell', 1.0, -0.25);
    S.top = g.add('top', 2.4, -0.35);
    S.rang = false;
    const step = g.step.bind(g);
    g.step = () => { step(); if (S.bell.state.ring > 0) S.rang = true; };
  },
  async play(p) {
    await p.sleep(300);
    await p.drag(await p.at(() => S.top.parts[0].body.translation()), { x: -1.5, y: -1.7 }, { dropErr: 0.25 });
    await p.expect('top on the shelf', () => { const t = S.top.parts[0].body.translation(); return t.y < -1.4 && t.y > -1.7 && t.x > -2.4 && t.x < -0.5; });
    await p.tap(await p.at(() => S.top.parts[0].body.translation()));
    await p.expect('top spun up', () => S.top.state.spin > 0);
    await p.log('top', () => +S.top.parts[0].body.translation().x.toFixed(2));
    await p.play();
    await p.wait(7000);
    await p.log('marble', () => { const t = S.marble.parts[0].body.translation(); return [+t.x.toFixed(2), +t.y.toFixed(2)]; });
  },
  goal: () => S.rang,
};
