// Bucket. Origin at the middle of its body; its bail's grip is at (0, -0.62). Each fn runs in the page.
export const checks = [
  { name: 'marbles dropped in stay inside; one let go just beside the mouth goes in too', fn: () => {
    const { game } = window.kcl;
    t.reset();
    const b = game.add('bucket', 0, -0.43);
    t.run(0.5);
    const ms = [game.add('marble', 0, -1.6), game.add('marble', 0.5, -2.3)];
    b.def.catchRelease(game, b, ms[1]);
    t.run(2.5);
    const ls = ms.map((m) => game.worldToLocal(b.parts[0], m.parts[0].body.translation()));
    return { ok: ls.every((l) => Math.abs(l.x) < 0.36 && l.y > -0.41 && l.y < 0.34) && Math.cos(b.parts[0].body.rotation()) > 0.99 && t.sane() === true, ls };
  } },
  { name: 'a tap tips it over away from the finger and pours its marbles out; a tap stands it up again', fn: () => {
    const { game } = window.kcl;
    t.reset();
    const b = game.add('bucket', 0, -0.43);
    const ms = [0, 1].map((i) => game.add('marble', 0, -1 - i * 0.45));
    t.run(2);
    b.def.poke(game, b, b.parts[0], { x: -0.5, y: -0.6 });
    t.run(2);
    const a = b.parts[0].body.rotation(), out = ms.every((m) => t.pos(m).x > 0.6);
    b.def.poke(game, b, b.parts[0], t.pos(b));
    t.run(1);
    return { ok: Math.sin(a) > 0.9 && out && Math.cos(b.parts[0].body.rotation()) > 0.99 && t.sane() === true, a, ms: ms.map((m) => t.pos(m).x) };
  } },
  { name: 'a domino toppling into its upper half tips it over and pours it out', fn: () => {
    const { game } = window.kcl;
    t.reset();
    const b = game.add('bucket', 0, -0.43);
    const ms = [0, 1].map((i) => game.add('marble', 0, -1 - i * 0.45));
    t.run(1.5);
    const d = game.add('domino', -0.95, -0.39); d.parts[0].body.setRotation(0.35, true);
    t.run(2.5);
    return { ok: Math.sin(b.parts[0].body.rotation()) > 0.9 && ms.every((m) => t.pos(m).x > 0.6) && t.sane() === true, a: b.parts[0].body.rotation(), ms: ms.map((m) => t.pos(m).x) };
  } },
  { name: 'on the pulley\'s hook it hangs by its bail; three marbles in it lift the alarm clock in the basket', fn: () => {
    const { game } = window.kcl;
    t.reset();
    const pu = game.add('pulley', 0, -4.6); game.addPin({ x: 0, y: -4.6 });
    t.run(1);
    const hook = game.localToWorld(pu.parts[2], { x: 0.026, y: 0.182 });
    const b = game.add('bucket', hook.x + 0.2, hook.y + 0.5);
    const hooked = pu.def.catchRelease(game, pu, b);
    const bail = game.localToWorld(b.parts[0], { x: 0, y: -0.62 }), onBail = Math.hypot(bail.x - hook.x, bail.y - hook.y) < 0.05;
    const bk = game.localToWorld(pu.parts[1], { x: 0, y: 0 });
    const c = game.add('alarmclock', bk.x, bk.y - 0.6); pu.def.catchRelease(game, pu, c);
    t.run(2);
    const y0 = t.pos(c).y, still = Math.abs(t.pos(b).y - (hook.y + 0.62)) < 0.2;
    for (let i = 0; i < 3; i++) {
      const m = game.add('marble', t.pos(b).x + 0.15, t.pos(b).y - 1.2);
      b.def.catchRelease(game, b, m);
      t.run(0.7);
    }
    let top = y0;
    for (let i = 0; i < 180; i++) { game.step(); top = Math.min(top, t.pos(c).y); }
    return { ok: hooked && onBail && still && top < y0 - 0.7 && t.sane() === true, hooked, onBail, still, y0, top };
  } },
  { name: 'let go with its bail at the end of a tacked-up string it hangs from it and swings; picked up it comes off', fn: () => {
    const { game } = window.kcl;
    t.reset();
    const s = game.add('string', 0, -5);
    game.addPin(t.pos(s, 0));
    t.run(4);
    const end = game.localToWorld(s.parts[15], { x: 0.08, y: 0 });
    const b = game.add('bucket', end.x + 0.15, end.y + 0.72);
    b.rt.wasHeld = true;
    t.run(0.1);
    const hung = !!b.state.hung;
    b.parts[0].body.applyImpulse({ x: 0.3, y: 0 }, true);
    t.run(2);
    const p = t.pos(b), up = p.y < -0.5;
    b.def.grabbed(game, b, b.parts[0]);
    t.run(2);
    return { ok: hung && up && !b.state.hung && t.pos(b).y > -0.45 && t.sane() === true, hung, p, after: t.pos(b) };
  } },
  { name: 'let go with its bail at a plunger stuck under a shelf it hangs from it; a tack through its bail hangs it too', fn: () => {
    const { game, makeStroke } = window.kcl;
    t.reset();
    makeStroke(game, [{ x: -1, y: -3 }, { x: 1, y: -3 }]);
    const pl = game.add('plunger', 0, -2.4);
    pl.parts[0].body.setRotation(Math.PI, true);
    game.refresh();
    pl.def.released(game, pl);
    t.run(0.5);
    const tip = game.localToWorld(pl.parts[0], { x: 0, y: -0.55 });
    const b = game.add('bucket', tip.x + 0.1, tip.y + 0.62);
    b.rt.wasHeld = true;
    t.run(2);
    const onPlunger = !!b.state.hung && b.state.hung.e === pl.id && t.pos(b).y < -1;
    const b2 = game.add('bucket', 3, -3);
    game.addPin(game.localToWorld(b2.parts[0], { x: 0, y: -0.62 }));
    t.run(2);
    return { ok: onPlunger && t.pos(b2).y < -2.3 && Math.cos(b2.parts[0].body.rotation()) > 0.95 && t.sane() === true, onPlunger, b: t.pos(b), b2: t.pos(b2) };
  } },
  { name: 'building: dragged by a finger, what is in it comes along and is still in it where it is let go', fn: async () => {
    const { game, input } = window.kcl;
    t.reset(); game.paused = false; game.building = true;
    const b = game.add('bucket', 0, -0.43);
    const ms = [game.add('marble', -0.1, -0.2), game.add('marble', 0.1, -0.6)];
    for (const [m, l] of [[ms[0], { x: -0.1, y: 0.14 }], [ms[1], { x: 0.12, y: -0.22 }]]) m.parts[0].body.setTranslation(game.localToWorld(b.parts[0], l), true);
    game.refresh();
    const c = document.querySelector('canvas');
    const scr = (x, y) => { const cam = window.kcl.cam, s = cam.scale(); return [innerWidth / 2 + (x - cam.x) * s, innerHeight / 2 + (y - cam.y) * s]; };
    const ev = (type, [x, y]) => (type === 'pointerdown' ? c : window).dispatchEvent(new PointerEvent(type, { pointerId: 1, clientX: x, clientY: y, button: 0, pointerType: 'mouse', bubbles: true }));
    const wait = () => new Promise((r) => setTimeout(r, 30));
    ev('pointerdown', scr(0.3, -0.5)); await wait();
    const what = input.mode.kind === 'drag' ? input.mode.entity.def.kind : input.mode.kind;
    for (let i = 1; i <= 15; i++) { ev('pointermove', scr(0.3 + 2 * i / 15, -0.5 - 1.5 * i / 15)); await wait(); }
    ev('pointerup', scr(2.3, -2)); await wait();
    const ls = ms.map((m) => game.worldToLocal(b.parts[0], m.parts[0].body.translation()));
    const inside = ls.every((l) => Math.abs(l.x) < 0.36 && l.y > -0.41 && l.y < 0.34), down = Math.abs(t.pos(b).y + 0.42) < 0.03;
    // Let go, it carries nothing; a finger on it full (on a marble inside) takes it again, not the marble.
    const free = !(b.rt.carry ?? []).length;
    ev('pointerdown', scr(t.pos(ms[1]).x, t.pos(ms[1]).y)); await wait();
    const again = input.mode.kind === 'drag' ? input.mode.entity.def.kind : input.mode.kind;
    ev('pointerup', scr(t.pos(ms[1]).x, t.pos(ms[1]).y)); await wait();
    const stayed = free && again === 'bucket';
    return { ok: what === 'bucket' && inside && down && stayed, what, ls, free, again };
  } },
  { name: 'a tap while building fills it, the next lays it on its side (empty), mouth away from the finger, what is in it turned along; a tap stands it up', fn: () => {
    const { game } = window.kcl;
    t.reset(); game.building = true;
    const b = game.add('bucket', 0, -0.43), m = game.add('marble', 0, -0.29);
    game.refresh();
    b.def.buildPoke(game, b, b.parts[0], { x: -0.3, y: -0.4 });
    const filled = b.state.full && Math.abs(b.parts[0].body.rotation()) < 0.01;
    b.def.buildPoke(game, b, b.parts[0], { x: -0.3, y: -0.4 });
    const a = b.parts[0].body.rotation(), l = game.worldToLocal(b.parts[0], m.parts[0].body.translation()), y = t.pos(b).y;
    b.def.buildPoke(game, b, b.parts[0], t.pos(b));
    const a2 = b.parts[0].body.rotation();
    game.building = false;
    return { ok: filled && !b.state.full && Math.abs(a - Math.PI / 2) < 0.01 && Math.abs(l.x) < 0.36 && l.y > -0.41 && l.y < 0.34 && y > -0.6 && Math.abs(a2) < 0.01 && !b.state.full, filled, a, l, y, a2 };
  } },
  { name: 'building: a tap on a bucket hanging on the pulley hook or a tacked gear leaves it hanging there', fn: () => {
    const { game, buildRelease, stop } = window.kcl;
    t.reset(); stop(); game.clear(); game.building = true;
    const pul = game.add('pulley', 0, -4.6); game.refresh(); game.addPin({ x: 0, y: -4.6 });
    const b = game.add('bucket', 2.4, -0.43); game.refresh();
    const hook = game.localToWorld(pul.parts[2], { x: 0.026, y: 0.182 });
    b.parts[0].body.setTranslation({ x: hook.x, y: hook.y + 0.5 }, true); game.refresh();
    buildRelease(game, [b], b, b.parts[0]);
    const gear = game.add('gear', -2.5, -3); game.refresh(); game.addPin({ x: -2.5, y: -3 });
    const b2 = game.add('bucket', -2.5, -3 + 0.62 + 0.3); game.refresh();
    buildRelease(game, [b2], b2, b2.parts[0]);
    const before = [t.pos(pul, 0), t.pos(b), t.pos(b2)], hung = pul.state.hung?.e === b.id && !!b2.state.hung;
    for (const x of [b, b2]) { x.def.grabbed(game, x, x.parts[0]); x.def.buildPoke(game, x, x.parts[0], t.pos(x)); }
    const after = [t.pos(pul, 0), t.pos(b), t.pos(b2)], moved = Math.max(...after.map((q, i) => Math.hypot(q.x - before[i].x, q.y - before[i].y)));
    return { ok: hung && moved < 0.01 && pul.state.hung?.e === b.id && b2.state.hung?.e === gear.id, hung, moved, before, after };
  } },
  { name: 'water poured in stays in it and weighs it down (on the scale); tipped over, it pours out', fn: () => {
    const { game } = window.kcl;
    t.reset();
    const sc = game.add('scale', 0, -0.15);
    t.run(0.3);
    const b = game.add('bucket', 0, -0.8);
    t.run(1);
    const empty = sc.state.w, tap = game.add('tap', -0.275, -2.6);
    t.run(5);
    tap.def.poke(game, tap, tap.parts[0], t.pos(tap));
    t.run(3);
    const inside = () => game.fluid.count(0, b.parts[0], { x: 0, y: -0.03, hx: 0.36, hy: 0.4 });
    const full = sc.state.w, kept = inside();
    b.def.poke(game, b, b.parts[0], game.localToWorld(b.parts[0], { x: -0.3, y: -0.3 }));
    t.run(3);
    return { ok: kept > 40 && full - empty > 0.35 && inside() < kept / 3 && t.sane() === true, empty, full, kept, after: inside(), a: b.parts[0].body.rotation() };
  } },
  { name: 'set full while building (drawn full, no water yet), it is full to the brim when the machine runs and weighs that much; Stop empties it, the next Play fills it again', fn: () => {
    const { game, restore, play, stop } = window.kcl;
    const IN = { x: 0, y: -0.03, hx: 0.36, hy: 0.4 }, find = (k) => [...game.entities.values()].find((e) => e.def.kind === k);
    game.clear();
    game.add('scale', 0, -0.15); game.add('bucket', 0, -0.75);
    restore(game.save());
    let b = find('bucket');
    b.def.buildPoke(game, b, b.parts[0], b.parts[0].body.translation());
    game.render();
    const drawn = b.rt.water.visible, none = game.fluid.pool.n === 0;
    const run = () => {
      play(); game.paused = true;
      const sc = find('scale'), bk = find('bucket');
      for (let i = 0; i < 180; i++) game.step();
      game.render();
      let w = 0; for (let i = 0; i < 60; i++) { game.step(); w += sc.state.w / 60; }
      const r = { n: game.fluid.count(0, bk.parts[0], IN), w, hidden: !bk.rt.water.visible };
      stop();
      return r;
    };
    const a = run(), after = game.fluid.pool.n, c = run();
    // Weighed: 0.59 the empty tin, plus 0.01 a particle.
    return { ok: drawn && none && a.n >= 55 && a.n === c.n && Math.abs(a.w - 0.59 - a.n * 0.01) < 0.05 && a.hidden && after === 0, drawn, none, a, c, after };
  } },
  { name: 'hanging, a tap while building fills or empties it', fn: () => {
    const { game } = window.kcl;
    t.reset(); game.building = true;
    const b = game.add('bucket', 3, -3); game.refresh();
    game.addPin(game.localToWorld(b.parts[0], { x: 0, y: -0.62 }));
    b.def.buildPoke(game, b, b.parts[0], t.pos(b));
    const full = b.state.full, a = b.parts[0].body.rotation();
    b.def.buildPoke(game, b, b.parts[0], t.pos(b));
    game.building = false;
    return { ok: full && !b.state.full && Math.abs(a) < 0.01 && Math.abs(b.parts[0].body.rotation()) < 0.01, full, a };
  } },
  { name: 'paused: dragged and turned by real fingers, the water in it moves along as if frozen in it; a tap puts both back; going on, it is still in it', fn: async () => {
    const { game, input } = window.kcl;
    t.reset();
    const b = game.add('bucket', 0, -0.43), p = b.parts[0];
    t.run(0.5);
    for (let k = 0; k < 40; k++) { const w = game.localToWorld(p, { x: -0.25 + (k % 6) * 0.1, y: 0.25 - Math.floor(k / 6) * 0.1 }); game.fluid.emit(0, w.x, w.y, 0, 0); }
    t.run(1.5);
    const pool = game.fluid.pool, IN = { x: 0, y: -0.03, hx: 0.36, hy: 0.4 };
    const local = () => Array.from({ length: pool.n }, (_, i) => game.worldToLocal(p, { x: pool.x[i], y: pool.y[i] }));
    const off = (a, b) => Math.max(...a.map((q, i) => Math.hypot(q.x - b[i].x, q.y - b[i].y)));
    const n0 = game.fluid.count(0, p, IN), l0 = local(), w0 = Array.from({ length: pool.n }, (_, i) => ({ x: pool.x[i], y: pool.y[i] }));
    const c = document.querySelector('canvas');
    const scr = (x, y) => { const cam = window.kcl.cam, s = cam.scale(); return [innerWidth / 2 + (x - cam.x) * s, innerHeight / 2 + (y - cam.y) * s]; };
    const ev = (type, id, [x, y]) => (type === 'pointerdown' ? c : window).dispatchEvent(new PointerEvent(type, { pointerId: id, clientX: x, clientY: y, button: 0, pointerType: 'touch', isPrimary: id === 1, bubbles: true }));
    const wait = () => new Promise((r) => setTimeout(r, 30));
    // A tap shifts it a little while the finger is down: both go back where they were.
    ev('pointerdown', 1, scr(0.3, -0.5)); await wait();
    ev('pointermove', 1, scr(0.33, -0.5)); await wait(); await wait();
    ev('pointerup', 1, scr(0.33, -0.5)); await wait();
    const back = off(w0, Array.from({ length: pool.n }, (_, i) => ({ x: pool.x[i], y: pool.y[i] })));
    // (The tap tipped it, to go once the machine goes on: stopped again.)
    p.body.setAngvel(0, true); p.body.setLinvel({ x: 0, y: 0 }, true); pool.vx.fill(0); pool.vy.fill(0);
    // Dragged 2 right and 1 up, a second finger turning it about 0.4 rad on the way and back.
    ev('pointerdown', 1, scr(0.3, -0.5)); await wait();
    const what = input.mode.kind === 'drag' ? input.mode.entity.def.kind : input.mode.kind;
    for (let i = 1; i <= 10; i++) { ev('pointermove', 1, scr(0.3 + 2 * i / 10, -0.5 - i / 10)); await wait(); }
    const f = { x: 2.3, y: -1.5 };
    ev('pointerdown', 2, scr(f.x + 1, f.y)); await wait();
    for (let i = 1; i <= 5; i++) { ev('pointermove', 2, scr(f.x + Math.cos(0.08 * i), f.y + Math.sin(0.08 * i))); await wait(); }
    await wait();
    const turned = p.body.rotation(), mid = off(l0, local());
    for (let i = 4; i >= 0; i--) { ev('pointermove', 2, scr(f.x + Math.cos(0.08 * i), f.y + Math.sin(0.08 * i))); await wait(); }
    ev('pointerup', 2, scr(f.x + 1, f.y)); await wait();
    ev('pointerup', 1, scr(f.x, f.y)); await wait(); await wait();
    const moved = t.pos(b).x, end = off(l0, local()), n1 = game.fluid.count(0, p, IN);
    t.run(2);
    const n2 = game.fluid.count(0, p, IN);
    return { ok: what === 'bucket' && n0 >= 38 && back < 1e-4 && turned > 0.3 && mid < 0.01 && end < 0.01 && moved > 1.8 && n1 === n0 && n2 >= n0 - 2 && t.sane() === true, what, n0, back, turned, mid, end, moved, n1, n2 };
  } },
];
