// Flower pot, its soil heap and flower. Each fn runs in the page, so each defines its helper kinds(k) there.
export const checks = [
  { name: 'stands still and heavy on the floor', fn: () => {
    const { game } = window.kcl;
    t.reset();
    const pot = game.add('flowerpot', 0, -0.62);
    t.run(2);
    const p0 = t.pos(pot);
    t.run(1);
    const moved = Math.hypot(t.pos(pot).x - p0.x, t.pos(pot).y - p0.y), m = pot.parts[0].body.mass();
    return { ok: !pot.removed && moved < 0.003 && Math.abs(pot.parts[0].body.rotation()) < 0.02 && m > 1.5 && t.sane() === true, moved, m };
  } },
  { name: 'a low drop survives; a high drop smashes it into pot shards, a soil heap and a flower that flies up', fn: () => {
    window.kinds ??= (k) => [...window.kcl.game.entities.values()].filter((e) => e.def.kind === k);
    const { game } = window.kcl;
    t.reset();
    const low = game.add('flowerpot', -4, -1.1), high = game.add('flowerpot', 2, -2.6);
    let top = 0, flower = null;
    for (let i = 0; i < 120; i++) { game.step(); flower ??= kinds('flower')[0]; if (flower) top = Math.min(top, t.pos(flower).y); }
    t.run(2);
    const shards = kinds('shard'), soil = kinds('soil');
    return { ok: !low.removed && high.removed && shards.length === 5 && shards.every((s) => s.state.look === 'pot' && s.def.material.sharp) && soil.length === 1
      && !!flower && top < -1.5 && t.pos(flower).y > -0.6 && Math.abs(t.pos(soil[0]).x - 2) < 0.6 && t.sane() === true,
      low: !low.removed, shards: shards.length, soil: soil.length, top };
  } },
  { name: 'a marble rolling into the soil heap stops in it', fn: () => {
    const { game } = window.kcl;
    t.reset();
    const soil = game.add('soil', 1, -0.1);
    const m = game.add('marble', -2, -0.2);
    t.run(0.5);
    m.parts[0].body.setLinvel({ x: 4, y: 0 }, true);
    t.run(3);
    const x = t.pos(m).x;
    return { ok: x > 0.3 && x < 1.7 && Math.abs(m.parts[0].body.linvel().x) < 0.05 && Math.abs(t.pos(soil).x - 1) < 0.3, x };
  } },
  { name: 'a toppling domino on a shelf tips it over the edge: it smashes below, a shard pops the balloon there', fn: () => {
    const { game, makeStroke } = window.kcl;
    t.reset();
    makeStroke(game, [{ x: -3, y: -1.8 }, { x: 0, y: -1.8 }]);
    const pot = game.add('flowerpot', -0.35, -2.47);
    const d = game.add('domino', -0.9, -2.28);
    const b = game.add('balloon', 1.1, -0.6);
    d.parts[0].body.setRotation(0.3, true);
    t.run(3);
    return { ok: pot.removed && b.removed, pot: pot.removed, balloon: b.removed };
  } },
  { name: 'a marble rolling into it only bumps it; a bowling ball or a slammed book smashes it', fn: () => {
    const { game } = window.kcl;
    t.reset();
    const a = game.add('flowerpot', 0, -0.62), b = game.add('flowerpot', 8, -0.62), c = game.add('flowerpot', -8, -0.62);
    const m = game.add('marble', -2, -0.2), ball = game.add('bowlingball', 6, -0.4);
    t.run(0.5);
    m.parts[0].body.setLinvel({ x: 5, y: 0 }, true);
    ball.parts[0].body.setLinvel({ x: 4, y: 0 }, true); ball.parts[0].body.setAngvel(10, true);
    const book = game.add('book', -8, -2.2); book.state.rested = true;
    t.run(2);
    return { ok: !a.removed && b.removed && c.removed, marble: !a.removed, ball: b.removed, book: c.removed };
  } },
  { name: 'set gently on the raised end of a seesaw it is a counterweight that throws a marble', fn: () => {
    const { game } = window.kcl;
    t.reset();
    game.add('seesaw', 0, -0.25);
    const m = game.add('marble', -0.6, -0.65);
    t.run(2);
    const y0 = t.pos(m).y, pot = game.add('flowerpot', 0.65, -1.9);
    let minY = y0;
    for (let i = 0; i < 180; i++) { game.step(); minY = Math.min(minY, t.pos(m).y); }
    return { ok: !pot.removed && y0 - minY > 1, rise: y0 - minY, pot: !pot.removed };
  } },
  { name: 'a tap tips it over away from the finger; a tap on it lying stands it up', fn: () => {
    const { game } = window.kcl;
    t.reset();
    const pot = game.add('flowerpot', 0, -0.62);
    t.run(0.5);
    const p = pot.parts[0];
    pot.def.poke(game, pot, p, { x: -0.2, y: -0.3 });
    t.run(1.5);
    const lying = p.body.rotation(), x = t.pos(pot).x;
    pot.def.poke(game, pot, p, t.pos(pot));
    t.run(1);
    return { ok: !pot.removed && lying > 1.2 && x > 0 && Math.abs(p.body.rotation()) < 0.05, lying, up: p.body.rotation() };
  } },
  { name: 'the flower burns', fn: () => {
    const { game } = window.kcl;
    t.reset();
    const f = game.add('flower', 0, -0.4);
    game.add('candle', 0, -0.3, { lit: true });
    f.parts[0].body.setTranslation({ x: 0, y: -1.3 }, true);
    t.run(8);
    return { ok: f.removed, gone: f.removed };
  } },
];
