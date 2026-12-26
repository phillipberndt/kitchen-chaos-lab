export default {
  name: 'racket-ball-bell',
  idea: 'build mode: put the tennis ball on the strings of the lying racket, play, tap the racket: it lobs the ball over its handle onto the desk bell, which rings',
  build: true,
  setup: () => {
    const g = window.kcl.game;
    S.racket = g.add('tennisracket', -1.2, -0.235);
    S.bell = g.add('bell', 4.65, -0.25);
    S.ball = g.add('tennisball', 1.5, -0.2);
    S.rang = false;
    const step = g.step.bind(g);
    g.step = () => { step(); if (S.bell.state.ring > 0) S.rang = true; };
  },
  async play(p) {
    await p.sleep(300);
    const head = await p.at(() => window.kcl.game.localToWorld(S.racket.parts[0], { x: -0.42, y: 0 }));
    await p.drag(await p.at(() => S.ball.parts[0].body.translation()), { x: head.x, y: head.y - 0.9 });
    await p.expect('ball on the strings', () => { const t = S.ball.parts[0].body.translation(), h = window.kcl.game.localToWorld(S.racket.parts[0], { x: -0.42, y: 0 }); return Math.abs(t.x - h.x) < 0.4 && t.y < h.y - 0.3; });
    await p.play();
    await p.wait(600);
    await p.tap(await p.at(() => window.kcl.game.localToWorld(S.racket.parts[0], { x: 0.45, y: 0 })));
    await p.wait(400);
    await p.expect('ball lobbed', () => S.ball.parts[0].body.translation().y < -1.5);
    await p.wait(1500);
  },
  goal: () => S.rang,
};
