// Banana peel: what lands or rolls on it shoots off fast and the peel squirts the other way; heat browns it.
export const checks = [
  { name: 'rests stably', fn: () => {
    const { game } = window.kcl;
    t.reset();
    const b = game.add('banana', 0, -0.14);
    t.run(2);
    const p0 = t.pos(b);
    t.run(2);
    const p1 = t.pos(b);
    return { ok: Math.hypot(p1.x - p0.x, p1.y - p0.y) < 0.005 && t.sane() === true, p0, p1 };
  } },
  { name: 'a book dropped on it shoots off the way the stem points, the peel the other way', fn: () => {
    const { game } = window.kcl;
    t.reset();
    const b = game.add('banana', 0, -0.14);
    t.run(0.5);
    const book = game.add('book', -0.1, -1.5);
    t.run(2);
    return { ok: t.pos(book).x > 2 && t.pos(b).x < -1, book: t.pos(book).x, peel: t.pos(b).x };
  } },
  { name: 'turned round while building, it sends things the other way', fn: () => {
    const { game } = window.kcl;
    t.reset();
    const b = game.add('banana', 0, -0.14);
    b.def.buildPoke(game, b, b.parts[0], t.pos(b));
    t.run(0.5);
    const book = game.add('book', 0.1, -1.5);
    t.run(2);
    return { ok: t.pos(book).x < -2 && t.pos(b).x > 1, book: t.pos(book).x, peel: t.pos(b).x };
  } },
  { name: 'a marble rolling onto it keeps its way and speeds up', fn: () => {
    const { game } = window.kcl;
    t.reset();
    game.add('banana', 0, -0.14);
    const m = game.add('marble', -1.5, -0.2);
    t.run(0.3);
    m.parts[0].body.setLinvel({ x: -2.5, y: 0 }, true);
    m.parts[0].body.setAngvel(-12, true);
    m.parts[0].body.setTranslation({ x: 1.5, y: -0.2 }, true);
    let maxV = 0;
    for (let i = 0; i < 90; i++) { game.step(); maxV = Math.min(maxV, m.parts[0].body.linvel().x); }
    return { ok: maxV < -4.5, maxV };
  } },
  { name: 'a book dropped on it on a shelf skids off into dominoes', fn: () => {
    const { game, makeStroke } = window.kcl;
    t.reset();
    makeStroke(game, [{ x: -1.6, y: -1.4 }, { x: 0, y: -1.4 }]);
    game.add('banana', -0.6, -1.6);
    const ds = [0, 1, 2, 3].map((i) => game.add('domino', 1.3 + i * 0.4, -0.4));
    t.run(0.5);
    game.add('book', -0.5, -2.8);
    t.run(4);
    const down = ds.filter((d) => Math.abs(d.parts[0].body.rotation()) > 0.8).length;
    return { ok: down >= 3, down };
  } },
  { name: 'heat browns it, fire burns it', fn: () => {
    const { game } = window.kcl;
    t.reset();
    const b = game.add('banana', 0, -0.14);
    for (let i = 0; i < 120; i++) { b.parts[0].T = 150; game.step(); }
    const brown = b.state.brown;
    b.parts[0].T = 400;
    t.run(0.2);
    return { ok: brown === 1 && b.parts[0].burn > 0, brown };
  } },
  { name: 'a book dropped across two peels gets its grip back and stops', fn: () => {
    const { game } = window.kcl;
    t.reset();
    game.add('banana', -0.4, -0.15); game.add('banana', 0.4, -0.15);
    t.run(0.5);
    const k = game.add('book', 0, -1.2);
    t.run(4);
    const f = k.parts[0].body.collider(0).friction();
    return { ok: f > 0.5 && Math.abs(t.pos(k).x) < 8, f, x: t.pos(k).x };
  } },
  { name: 'a peel burning up mid-skid gives the grip back', fn: () => {
    const { game } = window.kcl;
    t.reset();
    const b = game.add('banana', 0, -0.15);
    t.run(0.3);
    b.parts[0].T = 400;
    for (let i = 0; i < 60 && !(b.parts[0].burn > 0); i++) game.step();
    while (b.parts[0].burn > 0.35) game.step();
    const k = game.add('book', 0, -0.5);
    t.run(3);
    const f = k.parts[0].body.collider(0).friction();
    return { ok: b.removed && f > 0.5 && Math.abs(t.pos(k).x) < 8, removed: b.removed, f, x: t.pos(k).x };
  } },
];
