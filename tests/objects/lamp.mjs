// Desk lamp: jointed arm that holds its pose; switched on, its light cone heats what is under the shade.
// Helpers, prepended to each check (checks run in the page, so they can't close over module code).
const PRE = `
const lit = (bx = -1, on = true, state = {}) => {
  const { game } = window.kcl;
  t.reset();
  const L = game.add('lamp', bx, -0.1, { ...state, on });
  return L;
};
const rel = (L) => { const [b, a1, a2, h] = L.parts; return [a1.body.rotation() - b.body.rotation(), a2.body.rotation() - a1.body.rotation(), h.body.rotation() - a2.body.rotation()]; };
const mouth = (L) => L.parts[3].body.translation();

`;
const check = (name, fn) => ({ name, fn: new Function(PRE + `return (${fn})();`) });

export const checks = [
  check('rests stably and holds its pose', () => {
    const { game } = window.kcl;
    t.reset();
    const L = game.add('lamp', 0, -0.1);
    t.run(4);
    const r0 = rel(L), p0 = t.pos(L, 3);
    t.run(3);
    const r1 = rel(L), p1 = t.pos(L, 3), v = L.parts[3].body.linvel();
    const drift = Math.max(...r1.map((a, i) => Math.abs(a - r0[i])));
    const sag = Math.max(...r1.map((a, i) => Math.abs(a - L.state.pose[i])));
    return { ok: drift < 0.002 && sag < 0.03 && Math.hypot(p1.x - p0.x, p1.y - p0.y) < 0.01 && Math.hypot(v.x, v.y) < 0.01 && Math.abs(L.parts[0].body.rotation()) < 0.01, drift, sag, r1, p0, p1, v, a: L.parts[0].body.rotation() };
  }),
  check('bent by its shade, it keeps the new pose', () => {
    const { game } = window.kcl;
    t.reset();
    const L = game.add('lamp', 0, -0.1);
    t.run(1);
    const head = L.parts[3], h0 = t.pos(L, 3), target = { x: h0.x - 0.4, y: h0.y - 0.35 };
    game.held = head;
    for (let i = 0; i < 60; i++) {
      const p = head.body.translation();
      head.body.setLinvel({ x: (target.x - p.x) * 8, y: (target.y - p.y) * 8 }, true);
      head.body.setAngvel(-head.body.rotation() * 8, true);
      game.step();
    }
    game.held = null;
    game.step();
    const h1 = t.pos(L, 3);
    t.run(3);
    const h2 = t.pos(L, 3);
    return { ok: Math.hypot(h1.x - target.x, h1.y - target.y) < 0.1 && Math.hypot(h2.x - h1.x, h2.y - h1.y) < 0.08 && Math.abs(L.parts[0].body.rotation()) < 0.02, h0, h1, h2, pose: L.state.pose };
  }),
  check('switched on, it pops a balloon under the shade; switched off it does not', () => {
    const { game } = window.kcl;
    const res = [];
    for (const on of [false, true]) {
      const L = lit(-1, on);
      t.run(1);
      const m = mouth(L);
      const b = game.add('balloon', m.x, m.y + 1.2);
      b.parts[0].body.setGravityScale(0, true);
      t.run(5);
      res.push(!!b.removed);
    }
    return { ok: !res[0] && res[1], res };
  }),
  check('tap toggles the light', () => {
    const { game } = window.kcl;
    const L = lit();
    t.run(0.5);
    // Its light warms but doesn't blow.
    const a = game.winds.every((w) => w.strength === 0) && L.state.on;
    L.def.poke(game, L);
    const off = !L.state.on;
    L.def.poke(game, L);
    return { ok: a && off && L.state.on, a, off };
  }),
  check('popcorn under the lamp pops', () => {
    const { game } = window.kcl;
    const L = lit();
    t.run(1);
    const bag = game.add('popcornbag', mouth(L).x, -0.2);
    t.run(10);
    const pieces = [...game.entities.values()].filter((e) => e.def.kind === 'popcorn').length;
    return { ok: bag.removed && pieces > 5, removed: !!bag.removed, puff: bag.state.puff, pieces };
  }),
  check('an alarm clock under the lamp goes off', () => {
    const { game } = window.kcl;
    const L = lit();
    t.run(1);
    const c = game.add('alarmclock', mouth(L).x, -0.36);
    let at = -1;
    for (let i = 0; i < 8 * 60 && at < 0; i++) { game.step(); if (c.state.ring > 0) at = i / 60; }
    return { ok: at > 0.5 && at < 6, at, T: c.parts[0].T, sane: t.sane() };
  }),
  check('snapshot keeps pose and switch', () => {
    const { game } = window.kcl;
    const L = lit(-1, false, { pose: [0.6, -1.4, 0.8] });
    t.run(2);
    const r0 = rel(L);
    const s = JSON.parse(JSON.stringify(game.save()));
    game.load(s);
    const L2 = [...game.entities.values()].find((e) => e.def.kind === 'lamp');
    t.run(1);
    const r1 = rel(L2);
    return { ok: L2.state.on === false && Math.max(...r1.map((a, i) => Math.abs(a - r0[i]))) < 0.03 && t.sane() === true, r0, r1 };
  }),
  check('saved while the shade is being bent, it restores standing in the bent pose', () => {
    const { game } = window.kcl;
    t.reset();
    const L = game.add('lamp', 0, -0.1);
    t.run(1);
    const head = L.parts[3], h0 = t.pos(L, 3), target = { x: h0.x - 0.4, y: h0.y - 0.35 };
    game.held = head;
    for (let i = 0; i < 60; i++) {
      const p = head.body.translation();
      head.body.setLinvel({ x: (target.x - p.x) * 8, y: (target.y - p.y) * 8 }, true);
      head.body.setAngvel(-head.body.rotation() * 8, true);
      game.step();
    }
    const r0 = rel(L);
    game.load(JSON.parse(JSON.stringify(game.save())));
    const L2 = [...game.entities.values()].find((e) => e.def.kind === 'lamp');
    t.run(3);
    const r1 = rel(L2), h = t.pos(L2, 3);
    return { ok: Math.abs(L2.parts[0].body.rotation()) < 0.02 && Math.max(...r1.map((a, i) => Math.abs(a - r0[i]))) < 0.05 && Math.hypot(h.x - target.x, h.y - target.y) < 0.15 && t.sane() === true, r0, r1, h, target, a: L2.parts[0].body.rotation() };
  }),
  check('its light falls on what is in the cone; a book in the way casts a shadow', () => {
    const { game, lightAt } = window.kcl;
    t.reset();
    const L = game.add('lamp', 0, -0.1);
    t.run(1);
    // The lamp's default pose shines down and to the right: find the lit spot on the floor.
    const c = game.lights[0];
    const spot = { x: c.x + c.dx * 2.5, y: c.y + c.dy * 2.5 };
    const marble = game.add('marble', spot.x, Math.min(-0.2, spot.y));
    t.run(0.5);
    const at = t.pos(marble), lit = lightAt(game, at, marble);
    const dark = lightAt(game, { x: at.x - 6, y: at.y }, marble);
    // A book stood up between the shade and the marble.
    const mid = { x: (c.x + at.x) / 2, y: (c.y + at.y) / 2 };
    const book = game.add('book', mid.x, mid.y);
    book.parts[0].body.setGravityScale(0, true);
    game.step();
    const shaded = lightAt(game, at, marble);
    L.state.on = false;
    game.step();
    const off = lightAt(game, at, marble);
    return { ok: lit > 0.2 && dark === 0 && shaded < lit / 4 && off === 0, lit, dark, shaded, off, at };
  }),
  check('a candle and anything burning glow', () => {
    const { game, lightAt } = window.kcl;
    t.reset();
    const c = game.add('candle', 0, -0.5);
    const paper = game.add('paper', 6, -0.1);
    t.run(0.5);
    const candle = lightAt(game, { x: 1, y: -0.5 });
    paper.parts[0].T = 900;
    t.run(0.2);
    const burning = paper.parts[0].burn > 0 ? lightAt(game, { x: 7, y: -0.5 }) : -1;
    c.state.lit = false;
    t.run(0.1);
    return { ok: candle > 0.2 && burning > 0.2 && lightAt(game, { x: 1, y: -0.5 }) === 0, candle, burning };
  }),
  check('knocked over against a running vacuum, it stays on the floor', () => {
    const { game } = window.kcl;
    const res = [];
    for (const dx of [1, 1.3]) {
      t.reset();
      game.add('vacuum', 0, -0.45);
      game.add('paper', -1.1, -0.5); // stuck on the mouth: the vacuum never sleeps
      const L = game.add('lamp', dx, -1.6), c = L.parts[0].body.translation(), a = Math.PI / 2;
      for (const p of L.parts) {
        const q = p.body.translation(), x = q.x - c.x, y = q.y - c.y;
        p.body.setTranslation({ x: c.x + x * Math.cos(a) - y * Math.sin(a), y: c.y + x * Math.sin(a) + y * Math.cos(a) }, true);
        p.body.setRotation(p.body.rotation() + a, true);
      }
      let low = -Infinity;
      for (let i = 0; i < 8 * 60; i++) { game.step(); for (const p of L.parts) low = Math.max(low, p.body.translation().y); }
      res.push(low);
    }
    return { ok: res.every((y) => y < 0.1), res };
  }),
];
