// Fire extinguisher checks. (Each fn runs in the page on its own, so helpers are repeated in each.)
export const checks = [
  { name: 'rests without jitter standing and lying', fn: () => {
    const { game } = window.kcl;
    t.reset();
    const a = game.add('extinguisher', 0, -0.56);
    const b = game.add('extinguisher', 2, -0.3); b.parts[0].body.setRotation(Math.PI / 2, true);
    t.run(3);
    const p = [t.pos(a), t.pos(b)];
    t.run(2);
    const moved = Math.max(...[a, b].map((e, i) => Math.hypot(t.pos(e).x - p[i].x, t.pos(e).y - p[i].y)));
    return { ok: moved < 0.003 && t.sane() === true, moved };
  } },
  { name: 'lying down, a tap sprays at a candle: it goes out, and the recoil slides the canister away', fn: () => {
    const { game } = window.kcl;
    t.reset();
    const x = game.add('extinguisher', 0, -0.3); x.parts[0].body.setRotation(-Math.PI / 2, true); // horn to the left
    const c = game.add('candle', -2, -0.5);
    t.run(1);
    const x0 = t.pos(x).x;
    x.def.poke(game, x, x.parts[0], t.pos(x));
    t.run(0.4);
    const out = !c.state.lit;
    t.run(4);
    const dx = t.pos(x).x - x0;
    return { ok: out && dx > 3 && dx < 12 && x.state.spray === 0 && x.state.charges === 2 && t.sane() === true, out, dx };
  } },
  { name: 'standing on its head it hops up a little and lands', fn: () => {
    const { game } = window.kcl;
    t.reset();
    const x = game.add('extinguisher', 0, -0.6); x.parts[0].body.setRotation(Math.PI, true);
    t.run(1);
    const y0 = t.pos(x).y;
    x.def.poke(game, x, x.parts[0], t.pos(x));
    let top = 0;
    for (let i = 0; i < 180; i++) { game.step(); top = Math.min(top, t.pos(x).y - y0); }
    t.run(3);
    return { ok: top < -1 && top > -5 && t.sane() === true, top };
  } },
  { name: 'puts out burning paper, a lit dynamite fuse and blows a balloon away', fn: () => {
    const { game } = window.kcl;
    t.reset();
    const pp = game.add('paper', 1.5, -0.1); pp.parts.forEach((q) => { q.T = 500; });
    const d = game.add('dynamite', 2.4, -0.15, { lit: true, fuse: 3 });
    const b = game.add('balloon', 2.5, -1);
    const x = game.add('extinguisher', 0, -0.3); x.parts[0].body.setRotation(Math.PI / 2, true);
    game.addPin({ x: -0.2, y: -0.3 }); game.addPin({ x: 0.2, y: -0.3 });
    t.run(0.3);
    const burning = pp.parts.some((q) => q.burn > 0);
    const b0 = t.pos(b).x;
    x.def.poke(game, x, x.parts[0], t.pos(x));
    t.run(1);
    const paperOut = !pp.removed && pp.parts.every((q) => q.burn <= 0);
    return { ok: burning && paperOut && !d.state.lit && !d.removed && t.pos(b).x - b0 > 1, burning, paperOut, dyn: d.state.lit, balloon: t.pos(b).x - b0 };
  } },
  { name: 'its jet stops a flying rocket', fn: () => {
    const { game } = window.kcl;
    t.reset();
    const x = game.add('extinguisher', -2, -0.6); x.parts[0].body.setRotation(Math.PI / 2, true);
    game.addPin({ x: -2.2, y: -0.6 }); game.addPin({ x: -1.8, y: -0.6 });
    const r = game.add('rocket', 0, -0.52, { lit: true, fuse: 0.5 });
    x.def.poke(game, x, x.parts[0], t.pos(x));
    t.run(1.2);
    return { ok: !r.state.lit && r.state.fuel > 1 && t.pos(r).y > -2, lit: r.state.lit, fuel: r.state.fuel, y: t.pos(r).y };
  } },
  { name: 'empty after 3 sprays; a tap while spraying stops it; state survives a snapshot', fn: () => {
    const { game } = window.kcl;
    t.reset();
    const x = game.add('extinguisher', 0, -0.56);
    t.run(0.5);
    const poke = () => x.def.poke(game, x, x.parts[0], t.pos(x));
    poke(); t.run(0.5); poke();
    const stopped = x.state.spray === 0;
    poke(); t.run(3); poke(); t.run(3);
    const ch = x.state.charges;
    poke();
    const empty = x.state.spray === 0;
    const snap = JSON.parse(JSON.stringify(game.save()));
    game.load(snap);
    const y = [...game.entities.values()].find((e) => e.def.kind === 'extinguisher');
    return { ok: stopped && ch === 0 && empty && y.state.charges === 0 && t.sane() === true, stopped, ch, empty };
  } },
];
