// Plunger checks (and tying string to it).
export const checks = [
  { name: 'standing on its cup, not stuck, it rests', fn: () => {
    const { game } = window.kcl;
    t.reset();
    const p = game.add('plunger', 0, -0.63);
    t.run(3);
    return { ok: p.state.glue.length === 0 && Math.abs(p.parts[0].body.rotation()) < 0.01 && Math.abs(t.pos(p).y + 0.6) < 0.05 && t.sane() === true, y: t.pos(p).y };
  } },
  { name: 'thrown at a wall it flies cup first and sticks there; it holds still', fn: () => {
    const { game, makeStroke } = window.kcl;
    t.reset();
    makeStroke(game, [{ x: 3, y: -4 }, { x: 3, y: -0.1 }]);
    const p = game.add('plunger', 0, -2);
    p.parts[0].body.setRotation(-2.5, true); // cup up and back
    p.parts[0].body.setLinvel({ x: 9, y: -2 }, true);
    t.run(2);
    const a = t.pos(p);
    t.run(2);
    const b = t.pos(p), axis = Math.sin(p.parts[0].body.rotation());
    return { ok: p.state.glue.length === 1 && b.y < -1.2 && Math.hypot(a.x - b.x, a.y - b.y) < 0.01 && axis < -0.95 && t.sane() === true, b, axis };
  } },
  { name: 'dropped cup first it sticks to the floor; dropped on its side it does not', fn: () => {
    const { game } = window.kcl;
    t.reset();
    const a = game.add('plunger', -1, -2.5), b = game.add('plunger', 1.5, -0.3);
    b.parts[0].body.setRotation(Math.PI / 2, true);
    t.run(2.5);
    return { ok: a.state.glue.length === 1 && a.state.glue[0].other === 0 && b.state.glue.length === 0, a: a.state.glue.length, b: b.state.glue.length };
  } },
  { name: 'a string end let go on it ties on, and a book hangs from it on a wall; a tap pops it off and the book falls', fn: () => {
    const { game, makeStroke } = window.kcl;
    t.reset();
    makeStroke(game, [{ x: 2, y: -6 }, { x: 2, y: -0.1 }]);
    const p = game.add('plunger', 1.2, -4.3); p.parts[0].body.setRotation(-Math.PI / 2, true); // cup to the right, at the wall
    game.held = p.parts[0]; game.step(); game.held = null; game.step();
    const stuck = p.state.glue.length === 1;
    // A string laid out leftwards from the plunger's stick, with a book at its far end.
    const st = game.localToWorld(p.parts[0], { x: 0, y: -0.4 });
    const s = game.add('string', st.x - 0.08 - 1.28, st.y);
    const end = (i) => s.parts[i ? s.parts.length - 1 : 0];
    const far = game.localToWorld(end(0), { x: -0.08, y: 0 }), book = game.add('book', far.x - 0.2, far.y);
    for (const i of [0, 1]) { game.held = end(i); s.def.grabbed(game, s, end(i)); game.step(); game.held = null; game.step(); }
    const ties = s.state.ties.map((h) => h.e).sort((a, b) => a - b).join(',');
        t.run(3);
    const hung = t.pos(book).y < -0.6, still = p.state.glue.length === 1;
    p.def.poke(game, p);
    t.run(2);
    return { ok: stuck && ties === [p.id, book.id].sort((a, b) => a - b).join(',') && hung && still && p.state.glue.length === 0 && t.pos(book).y > -0.6 && t.sane() === true, stuck, ties, hung, by: t.pos(book).y };
  } },
  { name: 'dropped onto a book it sticks to it; grabbing it pulls it off', fn: () => {
    const { game } = window.kcl;
    t.reset();
    const box = game.add('book', 0, -0.2), p = game.add('plunger', 0, -1.3);
    t.run(1.5);
    const onBox = p.state.glue[0]?.other === box.id;
    game.held = p.parts[0]; game.step();
    const off = p.state.glue.length === 0;
    game.held = null;
    return { ok: onBox && off, onBox, off };
  } },
  { name: 'stuck survives a snapshot; a bowling ball knocks it off', fn: () => {
    const { game } = window.kcl;
    t.reset();
    const p = game.add('plunger', 0, -2.5);
    t.run(2);
    game.load(JSON.parse(JSON.stringify(game.save())));
    const p2 = [...game.entities.values()].find((e) => e.def.kind === 'plunger');
    t.run(0.5);
    const kept = p2.state.glue.length === 1 && p2.rt.joints.length === 1;
    const ball = game.add('bowlingball', -2, -0.8);
    ball.parts[0].body.setLinvel({ x: 9, y: 0 }, true);
    t.run(1.5);
    return { ok: kept && p2.state.glue.length === 0 && t.sane() === true, kept, glue: p2.state.glue.length };
  } },
];
