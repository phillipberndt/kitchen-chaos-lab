export default {
  name: 'strike-match',
  idea: 'tap the matchbox for a match, strike it across the box, light the candle with it',
  setup: () => {
    const g = window.kcl.game;
    S.box = g.add('matchbox', 1.4, -0.23);
    S.candle = g.add('candle', -1.8, -0.5);
    S.candle.state.lit = false;
  },
  async play(p) {
    await p.wait(600);
    await p.tap(await p.at(() => S.box.parts[0].body.translation()));
    await p.wait(1200);
    // A player looks: no match came out (the tap took too long and counted as a drag), so tap again.
    if (await p.at(() => S.box.state.left === 8)) { await p.tap(await p.at(() => S.box.parts[0].body.translation())); await p.wait(1200); }
    if (!await p.expect('match out', () => { S.match = [...window.kcl.game.entities.values()].find((e) => e.def.kind === 'match'); return !!S.match; })) return;
    await p.expect('match unlit before the swipe', () => !S.match.state.lit);
    // Swipe the match across the box, to its other side.
    const m = await p.at(() => S.match.parts[0].body.translation()), b = await p.at(() => S.box.parts[0].body.translation());
    await p.drag(m, { x: b.x + (b.x - m.x > 0 ? 1.2 : -1.2), y: b.y - 0.3 });
    await p.wait(300);
    await p.expect('match lit', () => S.match.state.lit);
    await p.log('after strike', () => { const t = S.match.parts[0].body.translation(); return [+t.x.toFixed(2), +t.y.toFixed(2), +S.candle.parts[0].body.rotation().toFixed(2)]; });
    // Bring its flame to the wick: aim the grab point so the head ends up there.
    const aim = await p.at(() => {
      const t = S.match.parts[0].body.translation(), h = window.kcl.game.localToWorld(S.match.parts[0], { x: 0.36, y: 0 });
      const w = window.kcl.game.localToWorld(S.candle.parts[0], { x: 0, y: -0.5 });
      return { from: t, to: { x: w.x - (h.x - t.x), y: w.y - 0.05 - (h.y - t.y) } };
    });
    await p.drag(aim.from, aim.to, { dropErr: 0.2 });
    await p.log('end', () => { const h = window.kcl.game.localToWorld(S.match.parts[0], { x: 0.36, y: 0 }); return [S.match.state.lit, +h.x.toFixed(2), +h.y.toFixed(2), +S.candle.parts[0].body.rotation().toFixed(2)]; });
    await p.wait(800);
  },
  goal: () => S.candle.state.lit,
};
