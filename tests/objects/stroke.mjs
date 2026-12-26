// Strokes: drawn boards and cardboard. (Most stroke checks live in tests/run.mjs.)
export const checks = [
  { name: 'held by two tacks it is fixed: heavy things on it rest still; take a tack away and it swings down', fn: () => {
    const { game, makeStroke } = window.kcl;
    t.reset();
    const s = makeStroke(game, [{ x: -1.5, y: -1.5 }, { x: 0, y: -1.5 }, { x: 1.5, y: -1.5 }], true);
    game.addPin({ x: -1.3, y: -1.5 });
    const right = game.addPin({ x: 1.3, y: -1.5 });
    const bag = game.add('sandbag', 0.6, -2), book = game.add('book', -0.6, -2);
    t.run(3);
    const fixed = s.parts[0].body.isFixed();
    const p0 = [t.pos(bag), t.pos(book)];
    let path = 0, last = p0;
    for (let i = 0; i < 120; i++) { game.step(); const p = [t.pos(bag), t.pos(book)]; path += p.reduce((a, q, k) => a + Math.hypot(q.x - last[k].x, q.y - last[k].y), 0); last = p; }
    game.removePin(right);
    t.run(1.5);
    const swung = s.parts[0].body.isDynamic() && Math.abs(s.parts[0].body.rotation()) > 0.5;
    return { ok: fixed && path < 0.01 && swung && t.sane() === true, fixed, path, swung };
  } },
  { name: 'a new drawing is a fixed board with a sandbag on it; one saved without a flag is loose and falls; turned loose while it runs, it hangs still a moment, then falls', fn: () => {
    const { game, makeStroke, setLoose } = window.kcl;
    t.reset();
    const board = makeStroke(game, [{ x: -3, y: -2 }, { x: -1, y: -2 }]);
    game.add('sandbag', -2, -2.5);
    const old = game.add('stroke', 1, -2, { points: [[-1, 0], [1, 0]], angle: 0 });
    const turned = makeStroke(game, [{ x: 3, y: -2 }, { x: 5, y: -2 }]);
    setLoose(game, turned, true);
    const y = (e) => t.pos(e).y;
    t.run(2);
    const waits = y(turned);
    t.run(2);
    return { ok: !board.state.loose && Math.abs(y(board) + 2) < 1e-6 && y(old) > -0.5 && waits === -2 && y(turned) > -0.5 && t.sane() === true, board: y(board), old: y(old), waits, turned: y(turned) };
  } },
  { name: 'a board turned loose and back is fixed again where it is, and keeps across a snapshot', fn: () => {
    const { game, makeStroke, setLoose } = window.kcl;
    t.reset();
    const s = makeStroke(game, [{ x: -1, y: -2 }, { x: 1, y: -1.5 }]);
    setLoose(game, s, true); t.run(0.5); setLoose(game, s, false);
    const at = t.pos(s);
    game.load(JSON.parse(JSON.stringify(game.save())));
    const s2 = [...game.entities.values()].find((e) => e.def.kind === 'stroke');
    t.run(1);
    return { ok: s2.state.loose === false && s2.parts[0].body.isFixed() && Math.hypot(t.pos(s2).x - at.x, t.pos(s2).y - at.y) < 1e-4, at, now: t.pos(s2) };
  } },
  { name: 'a burning board cut in two burns on in both pieces', fn: () => {
    const { game, makeStroke, cutStroke } = window.kcl;
    t.reset();
    const b = makeStroke(game, [{ x: -2, y: -2 }, { x: 2, y: -2 }]);
    b.parts[0].T = 1000;
    t.run(0.5);
    const pieces = cutStroke(game, b, { x: 0, y: -2 });
    t.run(0.1);
    const burns = pieces.map((q) => q.parts[0].burn);
    return { ok: pieces.length === 2 && burns.every((x) => x > 0), burns };
  } },
];
