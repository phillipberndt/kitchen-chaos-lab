// Jelly checks. (Each fn runs in the page on its own, so helpers are repeated in each.)
export const checks = [
  { name: 'rests on the floor holding its shape, without jitter', fn: () => {
    const { game } = window.kcl;
    t.reset();
    const j = game.add('jelly', 0, -0.38);
    t.run(2);
    const a = j.parts.map((p, i) => t.pos(j, i));
    t.run(2);
    const moved = Math.max(...j.parts.map((p, i) => Math.hypot(t.pos(j, i).x - a[i].x, t.pos(j, i).y - a[i].y)));
    const w = a[1].x - a[0].x, h = a[2].y - a[0].y;
    return { ok: moved < 0.003 && Math.abs(w - 0.5) < 0.03 && Math.abs(h - 0.38) < 0.05 && a[2].y > -0.2, moved, w, h };
  } },
  { name: 'a marble dropped on it bounces back up higher than it fell the first time, then settles', fn: () => {
    const { game } = window.kcl;
    t.reset();
    const j = game.add('jelly', 0, -0.38);
    t.run(1);
    const m = game.add('marble', 0.05, -3);
    let top = 0, hit = false;
    for (let i = 0; i < 100; i++) { game.step(); if (t.pos(m).y > -1.2) hit = true; if (hit) top = Math.min(top, t.pos(m).y); }
    t.run(6);
    // Settled: done bouncing, down on the floor (where a marble may roll on).
    const v = m.parts[0].body.linvel();
    return { ok: top < -3 && Math.abs(v.y) < 0.5 && t.pos(m).y > -0.5 && t.sane() === true, top, end: t.pos(m), v };
  } },
  { name: 'a marble dropped on it bounces onto a desk bell beside it and rings it', fn: () => {
    const { game } = window.kcl;
    const out = [];
    for (const [bx, dx] of [[1.8, -0.15], [1.8, 0.15], [-1.8, 0], [-2.6, 0.2]]) {
      t.reset();
      game.add('jelly', 0, -0.38);
      const b = game.add('bell', bx, -0.2);
      t.run(0.5);
      game.add('marble', dx, -2.5);
      let rung = false;
      for (let i = 0; i < 180; i++) { game.step(); rung ||= b.state.ring > 0; }
      out.push(rung);
    }
    return { ok: out.every(Boolean), out };
  } },
  { name: 'a book dropped on it squashes it and it jiggles, then settles in shape', fn: () => {
    const { game } = window.kcl;
    t.reset();
    const j = game.add('jelly', 0, -0.38);
    t.run(1);
    const h0 = t.pos(j, 2).y - t.pos(j, 0).y;
    game.add('book', 0, -1.6);
    let lo = h0, hi = h0;
    for (let i = 0; i < 60; i++) { game.step(); const h = t.pos(j, 2).y - t.pos(j, 0).y; lo = Math.min(lo, h); hi = Math.max(hi, h); }
    t.run(4);
    const h1 = t.pos(j, 2).y - t.pos(j, 0).y;
    return { ok: h0 - lo > 0.05 && Math.abs(h1 - h0) < 0.06 && t.sane() === true, h0, lo, hi, h1 };
  } },
  { name: 'a tap jiggles it; a tap while building only wobbles its looks', fn: () => {
    const { game } = window.kcl;
    t.reset();
    const j = game.add('jelly', 0, -0.38);
    t.run(1);
    const y = t.pos(j, 0).y;
    const ok1 = j.def.poke(game, j, j.parts[0], t.pos(j));
    let lo = y;
    for (let i = 0; i < 20; i++) { game.step(); lo = Math.max(lo, t.pos(j, 0).y); }
    game.building = true;
    const before = JSON.stringify(game.save());
    j.def.buildPoke(game, j, j.parts[0], t.pos(j));
    const same = JSON.stringify(game.save()) === before, wob = j.rt.jiggle !== undefined;
    game.building = false;
    return { ok: ok1 && lo - y > 0.03 && same && wob, dip: lo - y, same, wob };
  } },
  { name: 'heat beside it (a space heater) softens it, then it melts into a slippery puddle', fn: () => {
    const { game } = window.kcl;
    t.reset();
    game.add('spaceheater', -1.4, -0.6);
    const j = game.add('jelly', 0, -0.38);
    let soft = 0, i = 0;
    for (; i < 30 * 60 && !j.state.puddle; i++) { game.step(); if (j.state.melt > 0.3 && !soft) soft = i / 60; }
    const puddle = j.state.puddle && j.parts.filter((p) => !p.removed).length === 1, at = t.pos(j);
    // A domino given a push slides far over the puddle (on the floor it stops almost at once).
    const d = game.add('domino', at.x - 0.4, -0.55);
    t.run(0.3);
    d.parts[0].body.setRotation(Math.PI / 2, true);
    d.parts[0].body.setTranslation({ x: at.x - 0.45, y: -0.17 }, true);
    d.parts[0].body.setLinvel({ x: 2, y: 0 }, true);
    t.run(1);
    const slid = t.pos(d).x - (at.x - 0.45);
    d.parts[0].body.setTranslation({ x: 4, y: -0.17 }, true);
    d.parts[0].body.setLinvel({ x: 2, y: 0 }, true);
    t.run(1);
    const floor = t.pos(d).x - 4;
    const snap = game.save();
    game.load(snap);
    const back = [...game.entities.values()].find((e) => e.def.kind === 'jelly');
    return { ok: soft > 0 && puddle && at.y > -0.12 && slid > 2 * floor && back.state.puddle && back.parts.length === 1, soft, t: i / 60, at, slid, floor };
  } },
  { name: 'saved and loaded, it comes back whole and in shape', fn: () => {
    const { game } = window.kcl;
    t.reset();
    const j = game.add('jelly', 1, -0.38);
    t.run(1);
    const snap = game.save(), a = t.pos(j, 3);
    game.load(snap);
    const back = [...game.entities.values()].find((e) => e.def.kind === 'jelly');
    t.run(1);
    const b = t.pos(back, 3);
    return { ok: back.parts.length === 4 && back.rt.springs.length === 8 && Math.hypot(a.x - b.x, a.y - b.y) < 0.01, a, b };
  } },
  { name: 'building: dragged by a finger and let go just above a shelf, it sits down on it in shape, wobbling; played, it rests there', fn: async () => {
    const { game, input, makeStroke } = window.kcl;
    t.reset(); game.paused = false; game.building = true;
    makeStroke(game, [{ x: 1, y: -1.5 }, { x: 3, y: -1.5 }]);
    const j = game.add('jelly', -1.5, -0.38);
    game.refresh();
    const c = document.querySelector('canvas');
    const scr = (x, y) => { const cam = window.kcl.cam, s = cam.scale(); return [innerWidth / 2 + (x - cam.x) * s, innerHeight / 2 + (y - cam.y) * s]; };
    const ev = (type, [x, y]) => (type === 'pointerdown' ? c : window).dispatchEvent(new PointerEvent(type, { pointerId: 1, clientX: x, clientY: y, button: 0, pointerType: 'mouse', bubbles: true }));
    const wait = () => new Promise((r) => setTimeout(r, 30));
    ev('pointerdown', scr(-1.4, -0.3)); await wait();
    const what = input.mode.kind === 'drag' ? input.mode.entity.def.kind : input.mode.kind;
    for (let i = 1; i <= 12; i++) { ev('pointermove', scr(-1.4 + 3.4 * i / 12, -0.3 - 1.7 * i / 12)); await wait(); }
    ev('pointerup', scr(2, -2)); await wait();
    const wob = j.rt.jiggle !== undefined, built = j.parts.map((p, i) => t.pos(j, i));
    const w = built[1].x - built[0].x, h = built[2].y - built[0].y;
    game.building = false; game.paused = true;
    t.run(2);
    const moved = Math.max(...j.parts.map((p, i) => Math.hypot(t.pos(j, i).x - built[i].x, t.pos(j, i).y - built[i].y)));
    return { ok: what === 'jelly' && wob && Math.abs(w - 0.5) < 0.01 && Math.abs(h - 0.38) < 0.06 && built[2].y > -1.8 && built[2].y < -1.6 && moved < 0.06, what, built, moved };
  } },
  { name: 'a teacup or a light bulb dropped on it from 2 units stays whole, a marble still bounces high', fn: () => {
    const { game } = window.kcl;
    const drop = (kind) => {
      t.reset();
      game.add('jelly', 0, -0.4);
      t.run(1);
      const o = game.add(kind, 0, -2.6);
      let top = 0;
      for (let i = 0; i < 150; i++) { t.run(1 / 60); if (i > 30 && !o.removed) top = Math.min(top, t.pos(o).y); }
      return { whole: !o.removed, top };
    };
    const cup = drop('teacup'), bulb = drop('bulb'), marble = drop('marble');
    return { ok: cup.whole && bulb.whole && marble.top < -1.8, cup, bulb, marble };
  } },
];
