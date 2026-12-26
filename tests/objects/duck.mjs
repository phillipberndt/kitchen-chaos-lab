// Rubber duck checks. (Each fn runs in the page on its own, so helpers are repeated in each.)
export const checks = [
  { name: 'rests upright without jitter, and falls more slowly than a marble', fn: () => {
    const { game } = window.kcl;
    t.reset();
    const d = game.add('duck', 0, -0.32);
    t.run(2);
    const p = t.pos(d);
    t.run(2);
    const moved = Math.hypot(t.pos(d).x - p.x, t.pos(d).y - p.y), upright = Math.abs(d.parts[0].body.rotation()) < 0.01, quiet = d.rt.squeakT === undefined;
    t.reset();
    const a = game.add('duck', 0, -4), m = game.add('marble', 2, -4);
    t.run(0.4);
    return { ok: moved < 0.002 && upright && t.pos(a).y < t.pos(m).y - 0.2 && quiet, moved, duck: t.pos(a).y, marble: t.pos(m).y };
  } },
  { name: 'a book dropped on it squeaks it and squeezes it; lifted off, it squeaks again', fn: () => {
    const { game } = window.kcl;
    t.reset();
    game.add('book', 0, -0.3);
    const d = game.add('duck', 0, -0.95);
    t.run(1);
    const bk = game.add('book', 0.05, -2.5);
    let last = d.rt.squeakT, n = 0, sat = false;
    for (let i = 0; i < 120; i++) { game.step(); sat ||= !!d.rt.sat; if (d.rt.squeakT !== last) { n++; last = d.rt.squeakT; } }
    return { ok: n >= 2 && sat, n, sat, book: t.pos(bk) };
  } },
  { name: 'a weight set on it squeezes it with one squeak, and taken off it squeaks once more', fn: () => {
    const { game } = window.kcl;
    t.reset();
    const d = game.add('duck', 0, -0.32);
    t.run(0.5);
    const top = game.localToWorld(d.parts[0], { x: -0.1, y: -0.2 });
    const s = game.add('sandbag', top.x, top.y - 0.35);
    let last = d.rt.squeakT, n = 0, sat = 0;
    for (let i = 0; i < 90; i++) { game.step(); if (d.rt.sat) sat++; if (d.rt.squeakT !== last) { n++; last = d.rt.squeakT; } }
    const onIt = n;
    game.remove(s);
    for (let i = 0; i < 30; i++) { game.step(); if (d.rt.squeakT !== last) { n++; last = d.rt.squeakT; } }
    return { ok: onIt >= 1 && onIt <= 3 && sat > 30 && n === onIt + 1 && !d.rt.sat, onIt, n, sat };
  } },
  { name: 'a marble dropped on it bounces off it onto a desk bell beside it and rings it', fn: () => {
    const { game } = window.kcl;
    const out = [];
    for (const [bx, dx] of [[1.8, -0.2], [1.8, 0.15], [-1.8, 0], [-2.5, 0.25]]) {
      t.reset();
      game.add('duck', 0, -0.32);
      const b = game.add('bell', bx, -0.2);
      t.run(0.5);
      game.add('marble', dx, -2.5);
      let rung = false;
      for (let i = 0; i < 180; i++) { game.step(); rung ||= b.state.ring > 0; }
      out.push(rung);
    }
    return { ok: out.every(Boolean), out };
  } },
  { name: 'a tap squeaks it; a tap while building squeaks it and changes nothing', fn: () => {
    const { game } = window.kcl;
    t.reset();
    const d = game.add('duck', 0, -0.32);
    t.run(0.5);
    const ok1 = d.def.poke(game, d, d.parts[0], t.pos(d)) && d.rt.squeakT !== undefined;
    game.building = true;
    const before = JSON.stringify(game.save());
    d.def.buildPoke(game, d, d.parts[0], t.pos(d));
    const same = JSON.stringify(game.save()) === before;
    game.building = false;
    return { ok: ok1 && same, ok1, same };
  } },
  { name: 'a fan blows it along the floor', fn: () => {
    const { game } = window.kcl;
    t.reset();
    game.add('fan', 0, -0.35);
    const d = game.add('duck', -1.5, -0.32);
    t.run(3);
    return { ok: t.pos(d).x < -4 && t.sane() === true, x: t.pos(d).x };
  } },
  { name: 'over a candle the hot air lifts it a little; the heat melts it (no more squeaks) and it burns', fn: () => {
    const { game } = window.kcl;
    t.reset();
    game.add('candle', 0, -0.5);
    const d = game.add('duck', 0, -1.6);
    let minY = 0, melt = 0, burnt = false;
    for (let i = 0; i < 8 * 60; i++) { game.step(); if (d.removed) { burnt = true; break; } minY = Math.min(minY, t.pos(d).y); melt = d.state.melt; }
    return { ok: minY < -2 && melt >= 1 && burnt && t.sane() === true, minY, melt, burnt };
  } },
  { name: 'building: a marble dragged by a finger and let go a bit beside it, high up, sits down on its back', fn: async () => {
    const { game, input } = window.kcl;
    t.reset(); game.paused = false; game.building = true;
    const d = game.add('duck', 0, -0.32);
    const m = game.add('marble', -1.5, -0.2);
    game.refresh();
    const c = document.querySelector('canvas');
    const scr = (x, y) => { const cam = window.kcl.cam, s = cam.scale(); return [innerWidth / 2 + (x - cam.x) * s, innerHeight / 2 + (y - cam.y) * s]; };
    const ev = (type, [x, y]) => (type === 'pointerdown' ? c : window).dispatchEvent(new PointerEvent(type, { pointerId: 1, clientX: x, clientY: y, button: 0, pointerType: 'mouse', bubbles: true }));
    const wait = () => new Promise((r) => setTimeout(r, 30));
    ev('pointerdown', scr(-1.5, -0.2)); await wait();
    const what = input.mode.kind === 'drag' ? input.mode.entity.def.kind : input.mode.kind;
    for (let i = 1; i <= 12; i++) { ev('pointermove', scr(-1.5 + 1.9 * i / 12, -0.2 - 2 * i / 12)); await wait(); }
    ev('pointerup', scr(0.4, -2.2)); await wait();
    const l = game.worldToLocal(d.parts[0], t.pos(m)), duck = t.pos(d);
    game.building = false; game.paused = true;
    return { ok: what === 'marble' && Math.abs(l.x + 0.08) < 0.25 && l.y < -0.1 && l.y > -0.45 && Math.abs(duck.x) < 0.01 && d.rt.squeakT === undefined, what, l };
  } },
  { name: 'building: a marble let go on a shelf above it stays there; built with a sandbag on it, it is squeezed and the machine starts without a squeak', fn: () => {
    const { game, buildRelease, stop, play, makeStroke } = window.kcl;
    t.reset(); stop(); game.clear(); game.building = true;
    makeStroke(game, [{ x: 0.2, y: -2 }, { x: 3, y: -2 }]);
    const d = game.add('duck', 0, -0.32), m = game.add('marble', 0.6, -2.3);
    game.refresh();
    buildRelease(game, [m], m, m.parts[0]);
    const shelf = t.pos(m);
    stop(); game.clear(); game.building = true;
    const d2 = game.add('duck', 0, -0.6);
    game.refresh();
    buildRelease(game, [d2], d2, d2.parts[0]);
    const bag = game.add('sandbag', -0.08, -1.5);
    game.refresh();
    buildRelease(game, [bag], bag, bag.parts[0]);
    game.render();
    const squeezed = !!d2.rt.sat;
    play(); game.paused = true;
    const d3 = game.entities.get(d2.id);
    t.run(0.5);
    void d;
    return { ok: Math.abs(shelf.x - 0.6) < 0.05 && shelf.y < -2 && squeezed && d3.rt.squeakT === undefined && !!d3.rt.sat, shelf, squeezed, squeak: d3.rt.squeakT, sat: !!d3.rt.sat };
  } },
];
