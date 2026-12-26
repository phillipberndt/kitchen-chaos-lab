export default {
  name: 'pipe-corner',
  idea: 'build mode: a funnel is tacked up; take the pair of pipes from the column, tap one to bend it, put the elbow under the spout (a bit to the right) and the straight one at its end: both hang on the funnel; play, drop a marble sloppily into the funnel: it turns the corner and knocks over the dominoes',
  build: true,
  setup: () => {
    const g = window.kcl.game, c = window.kcl.column;
    S.funnel = g.add('funnel', -0.6, -1.9);
    g.addPin({ x: -1.15, y: -2.3 }); g.addPin({ x: -0.05, y: -2.3 });
    S.dominoes = [2.2, 2.6, 3.0, 3.4].map((x) => g.add('domino', x, -0.4));
    S.marble = g.add('marble', -3, -0.2);
    c.slots = [{ kind: 'pipe', n: 2 }, { kind: 'toaster', n: 1 }, { kind: 'candle', n: 1 }];
    c.set(0, c.slots[0]);
  },
  async play(p) {
    await p.sleep(300);
    await p.fromSlot(0, { x: 1.2, y: -3.8 }, { dropErr: 0.15 });
    await p.at(() => { const ps = [...window.kcl.game.entities.values()].filter((e) => e.def.kind === 'pipe').sort((a, b) => a.parts[0].body.translation().x - b.parts[0].body.translation().x); S.elbow = ps[0]; S.straight = ps[1]; });
    await p.expect('two pipes up in the air', () => !!S.straight && [S.elbow, S.straight].every((e) => e.parts[0].body.translation().y < -3));
    await p.tap(await p.at(() => S.elbow.parts[0].body.translation()));
    await p.expect('one bent', () => S.elbow.state.bent);
    // Under the spout, a bit to the right: where an elbow turning right goes.
    await p.drag(await p.at(() => S.elbow.parts[0].body.translation()), { x: -0.35, y: -0.7 });
    await p.expect('elbow on the spout, held there', () => !S.elbow.parts[0].body.isDynamic() && Math.hypot(S.elbow.parts[0].body.translation().x + 0.375, S.elbow.parts[0].body.translation().y + 0.675) < 0.01);
    await p.drag(await p.at(() => S.straight.parts[0].body.translation()), { x: 1.0, y: -0.45 });
    await p.expect('straight one at its end, held there', () => !S.straight.parts[0].body.isDynamic() && Math.hypot(S.straight.parts[0].body.translation().x - 1.0, S.straight.parts[0].body.translation().y + 0.45) < 0.01);
    await p.play();
    await p.wait(300);
    await p.drag(await p.at(() => S.marble.parts[0].body.translation()), { x: -0.6, y: -3.4 }, { dropErr: 0.4 });
    await p.wait(4000);
    await p.at(() => { S.fell = S.dominoes.filter((d) => Math.abs(Math.sin(d.parts[0].body.rotation())) > 0.4).length; });
    await p.log('fell, marble', () => [S.fell, S.marble.parts[0].body.translation().x.toFixed(2)]);
  },
  goal: () => S.fell >= 3,
};
