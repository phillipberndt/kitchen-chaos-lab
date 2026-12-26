export default {
  name: 'hanger-peg-seesaw',
  idea: 'build mode: tack the coat hanger up by its hook, clip the clothes peg onto its bar and tie the string hanging from a book onto the peg, play: the book hangs over the raised end of the seesaw; a tap on the peg opens it and the book drops and throws the marble on the low end up',
  build: true,
  setup: () => {
    const g = window.kcl.game;
    S.seesaw = g.add('seesaw', 0.2, -0.25);
    const mk = g.localToWorld(S.seesaw.parts[1], { x: -0.7, y: -0.3 });
    S.marble = g.add('marble', mk.x, mk.y);
    S.hanger = g.add('coathanger', 0.7, -6.8);
    S.peg = g.add('clothespeg', 2.3, -0.09);
    // A book on a string, hanging where it will hang from the peg, its free end up top.
    S.string = g.add('string', 0, -1);
    S.string.parts.forEach((q, i) => { q.body.setTranslation({ x: 0.85, y: -5.9 + 0.16 * (i + 0.5) }, true); q.body.setRotation(Math.PI / 2, true); });
    S.book = g.add('book', 0.85, -3.2);
    g.refresh();
    S.string.def.grabbed(g, S.string, S.string.parts[15]);
    S.string.def.released(g, S.string);
  },
  async play(p) {
    await p.sleep(300);
    await p.expect('book on the string', () => S.string.state.ties.some((h) => h.e === S.book.id));
    await p.pin(await p.at(() => window.kcl.game.localToWorld(S.hanger.parts[0], { x: 0, y: -0.36 })));
    await p.expect('hanger tacked', () => window.kcl.game.pins.some((q) => q.entity === S.hanger));
    const bar = await p.at(() => window.kcl.game.localToWorld(S.hanger.parts[0], { x: 0.15, y: 0.27 }));
    await p.drag(await p.at(() => S.peg.parts[0].body.translation()), { x: bar.x + 0.25, y: bar.y }, { dropErr: 0.15 });
    await p.expect('peg on the bar', () => S.peg.state.clips.some((c) => c.e === S.hanger.id));
    const low = await p.at(() => window.kcl.game.localToWorld(S.peg.parts[0], { x: 0.3, y: 0 }));
    await p.drag(await p.at(() => S.string.parts[0].body.translation()), low, { dropErr: 0.1 });
    await p.expect('string tied to the peg', () => S.string.state.ties.some((h) => h.e === S.peg.id));
    await p.play();
    await p.wait(4000);
    await p.expect('book hanging', () => S.book.parts[0].body.translation().y < -1.5);
    await p.at(() => { const g = window.kcl.game, st = g.step.bind(g); S.y0 = S.marble.parts[0].body.translation().y; S.top = S.y0; g.step = () => { st(); S.top = Math.min(S.top, S.marble.parts[0].body.translation().y); }; });
    await p.tap(await p.at(() => window.kcl.game.localToWorld(S.peg.parts[0], { x: 0.1, y: 0 })));
    await p.wait(2500);
  },
  goal: () => S.top < S.y0 - 0.9,
};
