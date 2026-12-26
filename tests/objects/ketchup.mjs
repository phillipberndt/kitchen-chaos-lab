// Ketchup bottle checks. Helpers: a bottle lying with its nozzle to the right, and the blobs.
export const checks = [
  { name: 'rests stably, standing and lying', fn: () => {
    const lying = (x) => { const e = window.kcl.game.add('ketchup', x, -0.22); e.parts[0].body.setRotation(Math.PI / 2, true); return e; };
    const blobs = () => [...window.kcl.game.entities.values()].filter((e) => e.def.kind === 'ketchupblob');
    t.reset();
    const a = window.kcl.game.add('ketchup', 0, -0.5), b = lying(2);
    t.run(2);
    const p = [a, b].map((e) => t.pos(e));
    t.run(2);
    const moved = Math.max(...[a, b].map((e, i) => Math.hypot(t.pos(e).x - p[i].x, t.pos(e).y - p[i].y)));
    return { ok: moved < 0.01 && a.state.left === 5 && blobs().length === 0 && t.sane() === true, moved };
  } },
  { name: 'a tap squirts a blob out of the nozzle that lands as a puddle', fn: () => {
    const lying = (x) => { const e = window.kcl.game.add('ketchup', x, -0.22); e.parts[0].body.setRotation(Math.PI / 2, true); return e; };
    const blobs = () => [...window.kcl.game.entities.values()].filter((e) => e.def.kind === 'ketchupblob');
    const { game } = window.kcl;
    t.reset();
    const k = lying(0);
    t.run(1);
    k.def.poke(game, k);
    t.run(2);
    const b = blobs()[0];
    return { ok: !!b && b.state.puddle && t.pos(b).x > 0.8 && k.state.left === 4 && b.state.glue.some((g) => g.other === 0) && t.sane() === true, x: b && t.pos(b).x, puddle: b?.state.puddle };
  } },
  { name: 'a book dropped on it squirts hard, further than a tap', fn: () => {
    const lying = (x) => { const e = window.kcl.game.add('ketchup', x, -0.22); e.parts[0].body.setRotation(Math.PI / 2, true); return e; };
    const blobs = () => [...window.kcl.game.entities.values()].filter((e) => e.def.kind === 'ketchupblob');
    const { game } = window.kcl;
    t.reset();
    const k = lying(0), soft = lying(-6);
    t.run(1);
    soft.def.poke(game, soft);
    game.add('book', -0.2, -1.4);
    t.run(2.5);
    const [s, h] = [...blobs()].sort((a, b) => t.pos(a).x - t.pos(b).x);
    const ds = s && t.pos(s).x + 6, dh = h && t.pos(h).x;
    return { ok: !!h && k.state.left === 4 && dh > ds + 0.5 && t.sane() === true, soft: ds, hard: dh, left: k.state.left };
  } },
  { name: 'the puddle glues a rolling marble down', fn: () => {
    const lying = (x) => { const e = window.kcl.game.add('ketchup', x, -0.22); e.parts[0].body.setRotation(Math.PI / 2, true); return e; };
    const blobs = () => [...window.kcl.game.entities.values()].filter((e) => e.def.kind === 'ketchupblob');
    const { game } = window.kcl;
    t.reset();
    const k = lying(-2);
    t.run(1);
    k.def.poke(game, k);
    t.run(1.5);
    const b = blobs()[0], x = t.pos(b).x;
    const m = game.add('marble', x - 1.2, -0.2);
    m.parts[0].body.setLinvel({ x: 4, y: 0 }, true);
    t.run(3);
    return { ok: Math.abs(t.pos(m).x - x) < 0.5 && b.state.glue.some((g) => g.other === m.id) && t.sane() === true, x, marble: t.pos(m).x };
  } },
  { name: 'five squirts, then it is empty and light', fn: () => {
    const lying = (x) => { const e = window.kcl.game.add('ketchup', x, -0.22); e.parts[0].body.setRotation(Math.PI / 2, true); return e; };
    const blobs = () => [...window.kcl.game.entities.values()].filter((e) => e.def.kind === 'ketchupblob');
    const { game } = window.kcl;
    t.reset();
    const k = lying(0), m0 = k.parts[0].body.mass();
    t.run(0.5);
    for (let i = 0; i < 7; i++) { k.def.poke(game, k); t.run(0.5); }
    return { ok: k.state.left === 0 && blobs().length === 5 && k.parts[0].body.mass() < m0 / 2 && t.sane() === true, n: blobs().length, m0, m: k.parts[0].body.mass() };
  } },
  { name: 'a blocked nozzle squirts nothing', fn: () => {
    const lying = (x) => { const e = window.kcl.game.add('ketchup', x, -0.22); e.parts[0].body.setRotation(Math.PI / 2, true); return e; };
    const blobs = () => [...window.kcl.game.entities.values()].filter((e) => e.def.kind === 'ketchupblob');
    const { game } = window.kcl;
    t.reset();
    const k = game.add('ketchup', 0, -0.5);
    k.parts[0].body.setRotation(Math.PI, true); // on its cap
    t.run(1);
    k.def.poke(game, k);
    t.run(0.5);
    return { ok: k.state.left === 5 && blobs().length === 0, left: k.state.left };
  } },
  { name: 'hot, it splutters by itself', fn: () => {
    const lying = (x) => { const e = window.kcl.game.add('ketchup', x, -0.22); e.parts[0].body.setRotation(Math.PI / 2, true); return e; };
    const blobs = () => [...window.kcl.game.entities.values()].filter((e) => e.def.kind === 'ketchupblob');
    const { game } = window.kcl;
    t.reset();
    const k = lying(0);
    t.run(0.5);
    for (let i = 0; i < 120; i++) { k.parts[0].T = 120; game.step(); }
    return { ok: k.state.left <= 3 && t.sane() === true, left: k.state.left };
  } },
  { name: 'a glued puddle survives a snapshot round trip', fn: () => {
    const lying = (x) => { const e = window.kcl.game.add('ketchup', x, -0.22); e.parts[0].body.setRotation(Math.PI / 2, true); return e; };
    const blobs = () => [...window.kcl.game.entities.values()].filter((e) => e.def.kind === 'ketchupblob');
    const { game } = window.kcl;
    t.reset();
    const k = lying(-1);
    t.run(0.5);
    k.def.poke(game, k);
    t.run(1.5);
    const x = t.pos(blobs()[0]).x;
    game.add('marble', x, -0.6);
    t.run(1.5);
    const before = blobs()[0].state.glue.length;
    game.load(JSON.parse(JSON.stringify(game.save())));
    t.run(1);
    const after = blobs()[0].state.glue.length;
    return { ok: before >= 2 && after === before && t.sane() === true, before, after };
  } },
  { name: 'its let-go guide leaves bread over a toaster beside it, appliances and tacked things be', fn: () => {
    const { game, buildRelease, makeStroke } = window.kcl;
    t.reset(); game.building = true;
    game.add('ketchup', -0.7, -0.48); game.add('toaster', 0, -0.56);
    const bread = game.add('bread', 0.05, -2.2);
    buildRelease(game, [bread], bread, bread.parts[0]);
    const bx = t.pos(bread).x;
    t.reset(); game.building = true;
    game.add('ketchup', 0, -0.48);
    const fan = game.add('fan', 0.7, -3);
    buildRelease(game, [fan], fan, fan.parts[0]);
    const fx = t.pos(fan).x;
    t.reset(); game.building = true;
    game.add('ketchup', 0, -0.48);
    const book = game.add('book', 0.6, -2.5);
    game.addPin({ x: 0.6, y: -2.5 }); game.addPin({ x: 0.75, y: -2.5 });
    buildRelease(game, [book], book, book.parts[0]);
    const book2 = game.add('book', -0.5, -2.5);
    buildRelease(game, [book2], book2, book2.parts[0]);
    game.building = false;
    return { ok: Math.abs(bx) < 0.1 && Math.abs(fx - 0.7) < 0.01 && Math.abs(t.pos(book).x - 0.6) < 0.01 && Math.abs(t.pos(book2).x) < 0.01, bx, fan: fx, book: t.pos(book).x, book2: t.pos(book2).x };
  } },
];
