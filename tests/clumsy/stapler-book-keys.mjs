export default {
  name: 'stapler-book-keys',
  idea: 'build mode: a string runs from the stapler\'s jaw on a shelf over the edge down to a bunch of keys; put a book on the stapler, play: it snaps, staples the string to the shelf and the keys hang',
  build: true,
  setup: () => {
    const g = window.kcl.game, Y = -3.2, top = Y - 0.27;
    S.keys = g.add('keys', 0.5, top + 1.95);
    // A string: its first three segments lie in the jaw and to the shelf's edge, the rest hangs down to the keys.
    S.string = g.add('string', 0, top);
    S.string.parts.forEach((q, i) => {
      if (i < 3) { q.body.setTranslation({ x: 0.02 + 0.16 * i, y: top }, true); q.body.setRotation(0, true); }
      else { q.body.setTranslation({ x: 0.46, y: top + 0.08 + 0.16 * (i - 3) }, true); q.body.setRotation(Math.PI / 2, true); }
    });
    g.refresh();
    S.string.rt.held = 1; S.string.rt.heldAt = S.string.parts.length - 1;
    S.string.def.released(g, S.string);
    window.kcl.makeStroke(g, [{ x: -3, y: Y }, { x: 0.35, y: Y }]);
    S.stapler = g.add('stapler', -0.4, Y - 0.15, { dir: -1 });
    S.book = g.add('book', 2.6, -0.15);
  },
  async play(p) {
    await p.sleep(300);
    await p.expect('string tied to the keys', () => S.string.state.ties.some((h) => h.e === S.keys.id));
    const st = await p.at(() => S.stapler.parts[0].body.translation());
    await p.drag(await p.at(() => S.book.parts[0].body.translation()), { x: st.x, y: st.y - 0.9 });
    await p.expect('book on the stapler', () => Math.abs(S.book.parts[0].body.translation().x - S.stapler.parts[0].body.translation().x) < 0.6 && S.book.parts[0].body.translation().y < -3.4);
    await p.play();
    await p.wait(2500);
    await p.expect('string stapled', () => window.kcl.game.pins.some((q) => q.entity === S.string));
  },
  goal: () => S.keys.parts[0].body.translation().y < -0.8 && !S.keys.removed,
};
