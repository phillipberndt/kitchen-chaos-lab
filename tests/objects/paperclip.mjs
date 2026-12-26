// Paper clip. One part, 0.4 long; its ends at (±0.17, 0). Each fn runs in the page.
export const checks = [
  { name: 'let go with an end at a tacked coat hanger\'s bar it hooks on and dangles; clips let go at its lower end chain on below it; the chain survives a snapshot', fn: () => {
    const { game } = window.kcl;
    t.reset();
    const h = game.add('coathanger', 0, -4);
    game.addPin(game.localToWorld(h.parts[0], { x: 0, y: -0.36 }));
    const cs = [0, 1, 2].map((i) => game.add('paperclip', 2 + i, -0.1));
    t.run(0.2);
    const end = (c) => game.localToWorld(c.parts[0], { x: 0.17, y: 0 });
    // Let go with one end at the bar, then each next one at the end hanging lowest.
    let at = game.localToWorld(h.parts[0], { x: 0.3, y: 0.27 });
    for (const c of cs) {
      const p = end(c), t0 = c.parts[0].body.translation();
      c.parts[0].body.setTranslation({ x: t0.x + at.x + 0.1 - p.x, y: t0.y + at.y + 0.05 - p.y }, true);
      game.refresh();
      c.def.released(game, c);
      at = game.localToWorld(c.parts[0], { x: c.state.link.end ? -0.17 : 0.17, y: 0 });
    }
    t.run(2);
    const links = cs.map((c) => c.state.link?.e), ys = cs.map((c) => t.pos(c).y);
    const snap = JSON.parse(JSON.stringify(game.save()));
    game.load(snap);
    t.run(1);
    const after = [...game.entities.values()].filter((e) => e.def.kind === 'paperclip').map((c) => t.pos(c).y);
    return { ok: links[0] === h.id && links[1] === cs[0].id && links[2] === cs[1].id && ys[0] < ys[1] && ys[1] < ys[2] && ys[2] < -2.5 && after.every((y, i) => Math.abs(y - ys[i]) < 0.1) && t.sane() === true, links, ys, after };
  } },
  { name: 'let go at a sheet of paper it clips on; the fishing hook let go at the clip lifts the paper with it', fn: () => {
    const { game, makeStroke } = window.kcl;
    t.reset();
    makeStroke(game, [{ x: -3, y: -3 }, { x: -0.4, y: -3 }]);
    const r = game.add('fishingrod', -1.5, -3.2);
    t.run(0.05); r.rt.wasHeld = true; t.run(0.3);
    const tip = game.localToWorld(r.parts[1], { x: 1.2, y: 0 });
    const pa = game.add('paper', tip.x, -0.05);
    t.run(1);
    const c = game.add('paperclip', 0, -0.2), edge = game.localToWorld(pa.parts[0], { x: -0.4, y: 0 });
    c.parts[0].body.setTranslation({ x: edge.x + 0.1, y: edge.y - 0.08 }, true);
    game.refresh();
    c.def.released(game, c);
    const clipped = c.state.link?.e === pa.id;
    t.run(0.5);
    const cw = c.parts[0].body.translation();
    r.parts[2].body.setTranslation({ x: cw.x, y: cw.y - 0.1 }, true);
    game.held = r.parts[2]; game.step(); game.held = null; t.run(0.2);
    const hooked = r.state.hooked.some((h) => h.e === c.id);
    r.def.poke(game, r, r.parts[0], t.pos(r));
    t.run(3);
    return { ok: clipped && hooked && t.pos(pa).y < -1.5 && t.sane() === true, clipped, hooked, paper: t.pos(pa) };
  } },
  { name: 'the magnet held over a chain of clips on the floor picks the whole chain up', fn: () => {
    const { game } = window.kcl;
    t.reset();
    // Each let go at the end of the one before.
    const cs = [];
    for (let i = 0; i < 3; i++) { const c = game.add('paperclip', i * 0.38, -0.07); cs.push(c); game.refresh(); c.def.released(game, c); }
    t.run(0.3);
    const linked = cs.slice(1).every((c, i) => c.state.link?.e === cs[i].id);
    const m = game.add('magnet', 0.4, -1.2);
    m.parts[0].body.setRotation(Math.PI, true);
    game.addPin(t.pos(m)); game.addPin({ x: 0.6, y: -1.1 });
    t.run(3);
    return { ok: linked && cs.every((c) => t.pos(c).y < -0.6) && m.state.stuck.length > 0 && t.sane() === true, linked, ys: cs.map((c) => t.pos(c).y), stuck: m.state.stuck.length };
  } },
];
