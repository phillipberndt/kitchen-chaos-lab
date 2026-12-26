// Paint can checks. (Each fn runs in the page on its own, so the helpers are repeated in each.)
export const checks = [
  { name: 'rests stably with its lid on, also dropped a little', fn: () => {
    const { game } = window.kcl;
    t.reset();
    const a = game.add('paintcan', 0, -0.3), b = game.add('paintcan', 2, -0.7);
    t.run(3);
    const blobs = [...game.entities.values()].filter((e) => e.def.kind === 'paintblob').length;
    return { ok: a.state.lid && b.state.lid && blobs === 0 && Math.abs(a.parts[0].body.rotation()) < 0.01 && t.sane() === true, a: a.state.lid, b: b.state.lid };
  } },
  { name: 'a tap tips it away from the finger: the lid pops and it pours one puddle beside it, six blobs', fn: () => {
    const { game } = window.kcl;
    t.reset();
    const c = game.add('paintcan', 0, -0.3);
    t.run(0.5);
    c.def.poke(game, c, c.parts[0], { x: -0.1, y: -0.4 });
    t.run(3);
    const blobs = [...game.entities.values()].filter((e) => e.def.kind === 'paintblob');
    const xs = blobs.map((e) => t.pos(e).x), lid = [...game.entities.values()].find((e) => e.def.kind === 'paintlid');
    return { ok: !c.state.lid && !!lid && blobs.length === 6 && blobs.every((e) => e.state.puddle) && Math.min(...xs) > 0.2 && Math.max(...xs) - t.pos(c).x < 2 && t.sane() === true,
      n: blobs.length, xs: xs.map((x) => +x.toFixed(2)), lid: !!lid };
  } },
  { name: 'a toppling domino knocks it over and it spills away from it', fn: () => {
    const { game } = window.kcl;
    t.reset();
    const c = game.add('paintcan', 0, -0.3);
    const d = game.add('domino', -0.7, -0.4);
    t.run(0.5);
    d.parts[0].body.setAngvel(6, true);
    t.run(3);
    const blobs = [...game.entities.values()].filter((e) => e.def.kind === 'paintblob');
    return { ok: !c.state.lid && blobs.length >= 4 && blobs.every((e) => t.pos(e).x > 0), n: blobs.length, a: c.parts[0].body.rotation() };
  } },
  { name: 'a slow marble leaves it shut; the puddle glues a fast marble and paints it', fn: () => {
    const { game } = window.kcl;
    t.reset();
    const c = game.add('paintcan', 0, -0.3), m = game.add('marble', 1.5, -0.2);
    t.run(0.5);
    m.parts[0].body.setLinvel({ x: -1.2, y: 0 }, true);
    t.run(2);
    const shut = c.state.lid;
    c.def.poke(game, c, c.parts[0], { x: 0.1, y: -0.4 });
    t.run(3);
    // (The slow marble lies at the can's right, the paint ran out to its left.)
    const xs = [...game.entities.values()].filter((e) => e.def.kind === 'paintblob').map((e) => t.pos(e).x);
    // (The lid out of the marble's way.)
    game.remove([...game.entities.values()].find((e) => e.def.kind === 'paintlid'));
    const f = game.add('marble', Math.min(...xs) - 2, -0.2);
    t.run(0.3);
    f.parts[0].body.setLinvel({ x: 5, y: 0 }, true);
    t.run(3);
    const fx = t.pos(f).x;
    return { ok: shut && fx > Math.min(...xs) - 0.5 && fx < Math.max(...xs) + 0.3 && !!f.state.painted && t.sane() === true, shut, fx, xs };
  } },
  { name: 'stood up again it stops pouring', fn: () => {
    const { game } = window.kcl;
    t.reset();
    const c = game.add('paintcan', 0, -0.3);
    t.run(0.5);
    c.def.poke(game, c, c.parts[0], { x: -0.1, y: -0.4 });
    t.run(0.5);
    // Picked up (that pulls it out of any paint it lies in) and stood up somewhere else.
    game.held = c.parts[0];
    t.run(0.05);
    game.held = null;
    c.parts[0].body.setRotation(0, true);
    c.parts[0].body.setTranslation({ x: -2, y: -0.3 }, true);
    c.parts[0].body.setAngvel(0, true);
    c.parts[0].body.setLinvel({ x: 0, y: 0 }, true);
    t.run(2);
    const n = [...game.entities.values()].filter((e) => e.def.kind === 'paintblob').length;
    return { ok: c.state.left > 0 && n === 6 - c.state.left, left: c.state.left, n };
  } },
  { name: 'stop puts the full can back', fn: () => {
    const { game, play, stop } = window.kcl;
    t.reset();
    stop(); game.clear(); game.building = true;
    const c0 = game.add('paintcan', 0, -0.3);
    play(); game.paused = true;
    const c = game.entities.get(c0.id);
    c.def.poke(game, c, c.parts[0], { x: -0.1, y: -0.4 });
    t.run(2);
    stop();
    const back = [...game.entities.values()];
    const can = back.find((e) => e.def.kind === 'paintcan');
    return { ok: back.length === 1 && can.state.lid && can.state.left === 6, kinds: back.map((e) => e.def.kind) };
  } },
  { name: 'dropped from two units up the lid pops; painted, a candle keeps its flame yellow', fn: () => {
    const { game } = window.kcl;
    t.reset();
    const c = game.add('paintcan', 0, -2.3), k = game.add('candle', 3, -0.5);
    t.run(2);
    k.state.painted = 0x9fd3fd;
    game.render();
    return { ok: !c.state.lid && k.rt.flame.tint === 0xffffff && t.sane() === true, lid: c.state.lid, flame: k.rt.flame.tint };
  } },
];
