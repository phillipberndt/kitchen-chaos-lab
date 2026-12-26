// Tennis racket checks. Its origin is near the throat; lying, the head is at the left, the handle
// end at the right.
export const checks = [
  { name: 'lies still on its head and butt, a tennis ball let go above its head lies on the strings', fn: () => {
    const { game } = window.kcl;
    t.reset();
    const r = game.add('tennisracket', 0, -0.3);
    t.run(1);
    const head = game.localToWorld(r.parts[0], { x: -0.42, y: 0 });
    const b = game.add('tennisball', head.x, head.y - 0.5);
    r.def.catchRelease(game, r, b);
    b.parts[0].body.setTranslation({ x: b.parts[0].body.translation().x, y: head.y - 0.45 }, true);
    t.run(2);
    const p = t.pos(r), a = r.parts[0].body.rotation();
    t.run(1);
    const moved = Math.hypot(t.pos(r).x - p.x, t.pos(r).y - p.y), bp = t.pos(b);
    return { ok: moved < 0.01 && Math.abs(bp.x - head.x) < 0.2 && bp.y < head.y - 0.3 && t.sane() === true, moved, a, bp, head };
  } },
  { name: 'a tap lobs the ball on its strings high over the handle, about 4 to 7 units off', fn: () => {
    const { game } = window.kcl;
    t.reset();
    const r = game.add('tennisracket', 0, -0.3);
    t.run(1);
    const head = game.localToWorld(r.parts[0], { x: -0.42, y: 0 });
    const b = game.add('tennisball', head.x, head.y - 0.45);
    t.run(1);
    r.def.poke(game, r, r.parts[0], t.pos(r));
    let top = 0, land = null;
    for (let i = 0; i < 180 && land === null; i++) { game.step(); const q = b.parts[0].body.translation(); top = Math.min(top, q.y); if (i > 20 && q.y > -0.4) land = q.x; }
    return { ok: top < -2 && land > 4 && land < 7 && t.sane() === true, top, land };
  } },
  { name: 'standing, a tap swings it over away from the finger and drives a ball in front of the head far', fn: () => {
    const { game } = window.kcl;
    t.reset();
    const r = game.add('tennisracket', 0, -0.81);
    r.parts[0].body.setRotation(Math.PI / 2, true);
    const b = game.add('tennisball', 1.25, -0.17);
    t.run(1);
    const stood = Math.abs(r.parts[0].body.rotation() - Math.PI / 2) < 0.01;
    r.def.poke(game, r, r.parts[0], { x: -0.3, y: -1.2 });
    let land = null;
    for (let i = 0; i < 180 && land === null; i++) { game.step(); const q = b.parts[0].body.translation(); if (i > 20 && q.y > -0.3) land = q.x; }
    return { ok: stood && land > 4 && t.sane() === true, stood, land };
  } },
  { name: 'lying, a marble dropped on the handle swings it; one dropped on the strings just bounces', fn: () => {
    const { game } = window.kcl;
    t.reset();
    const r = game.add('tennisracket', 0, -0.3);
    t.run(1);
    game.add('marble', 0.55, -1.5);
    t.run(1);
    const swung = r.rt.swungAt !== undefined;
    t.reset();
    const r2 = game.add('tennisracket', 0, -0.3);
    t.run(1);
    game.add('marble', -0.42, -1.5);
    t.run(1);
    return { ok: swung && r2.rt.swungAt === undefined && t.sane() === true, swung, other: r2.rt.swungAt };
  } },
  { name: 'standing, a domino row toppling into it swings it the way the row falls', fn: () => {
    const { game } = window.kcl;
    t.reset();
    const r = game.add('tennisracket', 0, -0.81);
    r.parts[0].body.setRotation(Math.PI / 2, true);
    const d = [0, 1, 2].map((i) => game.add('domino', -1.6 + i * 0.5, -0.4));
    t.run(0.5);
    { const b = d[0].parts[0].body; b.applyImpulseAtPoint({ x: b.mass() * 1.5, y: 0 }, game.localToWorld(d[0].parts[0], { x: 0, y: -0.35 }), true); }
    t.run(3);
    return { ok: r.rt.swungAt !== undefined && t.pos(r).x > 0.3 && t.sane() === true, swung: r.rt.swungAt, x: t.pos(r).x };
  } },
  { name: 'a tap while building stands it up, then lays it down the other way', fn: () => {
    const { game } = window.kcl;
    t.reset();
    const r = game.add('tennisracket', 0, -0.3);
    t.run(1);
    const b = r.parts[0].body;
    r.def.buildPoke(game, r);
    const up = b.rotation(), upY = t.pos(r).y;
    r.def.buildPoke(game, r);
    const down = b.rotation();
    return { ok: Math.abs(up - Math.PI / 2) < 0.01 && upY < -0.5 && Math.cos(down) < -0.9 && t.sane() === true, up, upY, down };
  } },
];
