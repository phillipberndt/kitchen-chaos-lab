export default {
  name: 'dominoes-bucket-marbles',
  idea: 'build mode: stand the last domino of a row close beside a bucket with two marbles in it, play, tap the first domino: the last one topples gently against the bucket, which tips over and pours the marbles out',
  build: true,
  setup: () => {
    const g = window.kcl.game;
    S.dominoes = [-2.1, -1.65, -1.2].map((x) => g.add('domino', x, -0.4));
    S.last = g.add('domino', 2.2, -0.4);
    S.bucket = g.add('bucket', 0, -0.43);
    S.marbles = [-0.3, -0.7].map((y) => g.add('marble', 0, y));
  },
  async play(p) {
    await p.sleep(300);
    await p.drag(await p.at(() => S.last.parts[0].body.translation()), { x: -0.72, y: -0.4 }, { dropErr: 0.1 });
    await p.expect('last domino between the row and the bucket', () => { const x = S.last.parts[0].body.translation().x; return x > -0.95 && x < -0.52; });
    await p.play();
    await p.wait(300);
    { const d = await p.at(() => S.dominoes[0].parts[0].body.translation()); await p.tap({ x: d.x - 0.25, y: d.y - 0.3 }); }
    await p.wait(3000);
    await p.log('end', () => [S.bucket.parts[0].body.rotation().toFixed(2), ...[...S.dominoes, S.last].map((d) => d.parts[0].body.translation().x.toFixed(2) + '/' + Math.sin(d.parts[0].body.rotation()).toFixed(2))]);
  },
  goal: () => Math.abs(Math.sin(S.bucket.parts[0].body.rotation())) > 0.8 && S.marbles.every((m) => Math.abs(m.parts[0].body.translation().x - S.bucket.parts[0].body.translation().x) > 0.5),
};
