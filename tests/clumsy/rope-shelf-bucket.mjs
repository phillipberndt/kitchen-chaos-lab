export default {
  name: 'rope-shelf-bucket',
  idea: 'build mode: draw a line from just off a shelf to a bucket in mid-air, hold a finger still on it twice (cardboard, then rope), play: the bucket hangs from the shelf on the rope',
  build: true,
  setup: () => {
    const g = window.kcl.game;
    S.shelf = window.kcl.makeStroke(g, [{ x: -3, y: -4.6 }, { x: -1.4, y: -4.6 }]);
    S.bucket = g.add('bucket', 0.3, -2.9);
    g.refresh();
  },
  async play(p) {
    await p.sleep(300);
    await p.draw([{ x: -0.75, y: -4.5 }, { x: 0.3, y: -3.6 }]);
    await p.at(() => { S.line = [...window.kcl.game.entities.values()].find((e) => e.def.kind === 'stroke' && e !== S.shelf); });
    await p.expect('line drawn, a board', () => S.line && S.line.state.loose === false);
    const mid = await p.at(() => { const ps = S.line.state.points, i = Math.floor((ps.length - 1) / 2), a = { x: (ps[i][0] + ps[i + 1][0]) / 2, y: (ps[i][1] + ps[i + 1][1]) / 2 }; return window.kcl.game.localToWorld(S.line.parts[0], a); });
    await p.press(mid);
    await p.expect('held still once: cardboard', () => S.line.state.loose === true && !S.line.removed);
    await p.press(mid);
    await p.at(() => { S.rope = [...window.kcl.game.entities.values()].find((e) => e.def.kind === 'rope'); });
    await p.expect('held still twice: a rope', () => !!S.rope && S.line.removed);
    await p.expect('rope tied to the shelf', () => S.rope.state.ties.some((h) => h.e === S.shelf.id));
    await p.expect('rope tied to the bucket', () => S.rope.state.ties.some((h) => h.e === S.bucket.id));
    await p.play();
    await p.wait(3000);
  },
  goal: () => S.rope && S.rope.state.ties.length === 2 && S.bucket.parts[0].body.translation().y < -0.8,
};
