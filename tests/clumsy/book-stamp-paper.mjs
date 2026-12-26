export default {
  name: 'book-stamp-paper',
  idea: 'build mode: a rubber stamp stands on a sheet of paper; put a book on its knob, play: it stamps the paper; then drop the book on it again while it runs: another mark',
  build: true,
  setup: () => {
    const g = window.kcl.game;
    S.paper = g.add('paper', 0, -0.05);
    S.stamp = g.add('stamp', 0, -0.44);
    S.book = g.add('book', 2.4, -0.15);
    g.refresh();
  },
  async play(p) {
    await p.sleep(300);
    const knob = await p.at(() => S.stamp.parts[0].body.translation());
    await p.drag(await p.at(() => S.book.parts[0].body.translation()), { x: knob.x, y: knob.y - 1.2 });
    await p.expect('book on the knob', () => Math.abs(S.book.parts[0].body.translation().x - S.stamp.parts[0].body.translation().x) < 0.3 && S.book.parts[0].body.translation().y < -0.7);
    await p.expect('nothing stamped while building', () => !S.paper.parts[0].view.children.filter((c) => c.decal).length);
    await p.play();
    await p.wait(1500);
    await p.expect('stamped as it starts', () => S.paper.parts[0].view.children.filter((c) => c.decal).length >= 1);
    const st = await p.at(() => S.stamp.parts[0].body.translation());
    await p.drag(await p.at(() => S.book.parts[0].body.translation()), { x: st.x + 0.3, y: st.y - 2 });
    await p.wait(1500);
  },
  goal: () => S.paper.parts[0].view.children.filter((c) => c.decal).length >= 2,
};
