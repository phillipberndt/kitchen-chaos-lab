export default {
  name: 'racket-lob-hoop',
  idea: 'build mode: a tennis ball lies on the strings of the lying racket; hang the hoop up ahead of it, play, tap the racket: it lobs the ball into the hoop, swish',
  build: true,
  setup: () => {
    const { game: g, buildRelease } = window.kcl;
    S.racket = g.add('tennisracket', -1.2, -0.235);
    g.refresh(); buildRelease(g, [S.racket], S.racket, S.racket.parts[0]);
    const h = g.localToWorld(S.racket.parts[0], { x: -0.42, y: 0 });
    S.ball = g.add('tennisball', h.x, h.y - 0.9);
    g.refresh(); buildRelease(g, [S.ball], S.ball, S.ball.parts[0]);
    S.hoop = g.add('hoop', 1.2, -4.6);
  },
  async play(p) {
    await p.sleep(300);
    await p.drag(await p.at(() => S.hoop.parts[0].body.translation()), { x: 3.4, y: -2.3 });
    await p.expect('hoop hung up ahead of the racket', () => { const t = S.hoop.parts[0].body.translation(); return t.x > 2.7 && t.x < 4.1 && t.y < -1.7 && t.y > -2.9; });
    await p.play();
    await p.wait(600);
    await p.tap(await p.at(() => window.kcl.game.localToWorld(S.racket.parts[0], { x: 0.45, y: 0 })));
    await p.wait(400);
    await p.expect('ball lobbed', () => S.ball.parts[0].body.translation().y < -1.5);
    await p.wait(2000);
  },
  goal: () => S.hoop.state.baskets > 0,
};
