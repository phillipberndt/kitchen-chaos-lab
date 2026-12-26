export default {
  name: 'build-marble-air-bell',
  idea: 'build mode: lift a marble high above a desk bell and let go: it stays up there; play: it falls onto the bell and rings it; stop: up in the air again',
  build: true,
  setup: () => {
    const { game: g } = window.kcl;
    S.marble = g.add('marble', -1.5, -0.2);
    S.bell = g.add('bell', 1.0, -0.25);
    S.rang = false;
    const step = g.step.bind(g);
    g.step = () => { step(); if (S.bell.state.ring > 0) S.rang = true; };
  },
  async play(p) {
    await p.sleep(300);
    await p.drag(await p.at(() => S.marble.parts[0].body.translation()), { x: 1.0, y: -3.2 }, { dropErr: 0.1 });
    await p.expect('marble left up in the air', () => S.marble.parts[0].body.translation().y < -2.5);
    await p.at(() => { S.y = S.marble.parts[0].body.translation().y; });
    await p.play();
    await p.wait(3000);
    await p.expect('the bell rang', () => S.rang);
    await p.play();
    await p.sleep(300);
  },
  goal: () => S.rang && window.kcl.game.building && Math.abs(S.marble.parts[0].body.translation().y - S.y) < 1e-4,
};
