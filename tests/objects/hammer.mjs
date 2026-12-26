// Hammer. Each fn runs in the page.
export const checks = [
  { name: 'falling, it turns head first; let go above fragile things it smashes them (cup, pig, bulb, egg)', fn: () => {
    const { game } = window.kcl;
    t.reset();
    const things = [game.add('teacup', -6, -0.2), game.add('piggybank', -3, -0.34), game.add('bulb', 0, -0.3), game.add('egg', 3, -0.22)];
    t.run(1);
    // Let go a little to the side and tipped: the guide turns it head down over the target.
    const hs = [-6, -3, 0, 3].map((x) => { const h = game.add('hammer', x + 0.4, -2.6); h.parts[0].body.setRotation(0.6, true); h.rt.wasHeld = true; return h; });
    // One more, far from everything, let go tipped: it turns head first by itself.
    const free = game.add('hammer', 8, -4); free.parts[0].body.setRotation(0.3, true);
    let a = 0;
    for (let i = 0; i < 120 && free.parts[0].body.translation().y < -1; i++) { game.step(); a = free.parts[0].body.rotation(); }
    t.run(1.5);
    const [cup, pig, bulb, egg] = things;
    const turned = Math.abs(Math.atan2(Math.sin(a - Math.PI), Math.cos(a - Math.PI))) < 1.6;
    return { ok: !!cup.removed && !!pig.removed && !!bulb.removed && !!egg.state.broken && turned && t.sane() === true,
      cup: !!cup.removed, pig: !!pig.removed, bulb: !!bulb.removed, egg: !!egg.state.broken, a, hs: hs.length };
  } },
  { name: 'set down gently next to a teacup it leaves it whole; a fall onto a balloon pops it', fn: () => {
    const { game } = window.kcl;
    t.reset();
    const cup = game.add('teacup', 0, -0.2), b = game.add('balloon', 4, -0.6);
    game.add('hammer', 0.9, -0.5);
    t.run(0.3);
    const h = game.add('hammer', 4, -2.6); h.rt.wasHeld = true;
    t.run(1.5);
    return { ok: !cup.removed && !!b.removed, cup: !cup.removed, balloon: !!b.removed };
  } },
  { name: 'dropped on a desk bell it rings it', fn: () => {
    const { game } = window.kcl;
    t.reset();
    const bell = game.add('bell', 0, -0.25);
    t.run(0.5);
    const h = game.add('hammer', 0, -2.5); h.parts[0].body.setRotation(Math.PI, true);
    let rang = false;
    for (let i = 0; i < 90; i++) { game.step(); if (bell.state.ring > 0) rang = true; }
    return { ok: rang, rang };
  } },
  { name: 'a tap on a lying hammer lifts its head and slams it down', fn: () => {
    const { game } = window.kcl;
    t.reset();
    const h = game.add('hammer', 0, -0.3); h.parts[0].body.setRotation(Math.PI / 2, true);
    t.run(1.5);
    const p = h.parts[0], head = () => game.localToWorld(p, { x: 0, y: -0.405 }), h0 = head(), x0 = t.pos(h).x;
    h.def.poke(game, h, p, t.pos(h));
    let top = h0.y, fast = 0;
    for (let i = 0; i < 90; i++) { game.step(); top = Math.min(top, head().y); const v = h.rt.hv; fast = Math.max(fast, Math.hypot(v.x, v.y)); }
    t.run(1);
    const dx = t.pos(h).x - x0;
    return { ok: h0.y - top > 0.25 && fast > 6 && Math.abs(dx) < 1.2 && t.sane() === true, rise: h0.y - top, fast, dx };
  } },
  { name: 'a tap on a hammer standing on its handle whacks it down the way it leans, the way its face points when upright', fn: () => {
    const { game } = window.kcl;
    t.reset();
    const a = game.add('hammer', -2, -0.49), b = game.add('hammer', 2, -0.49);
    a.parts[0].body.setRotation(-0.15, true);
    t.run(0.05);
    a.def.poke(game, a, a.parts[0], t.pos(a));
    b.def.poke(game, b, b.parts[0], { x: 2.1, y: -0.5 });
    t.run(1.5);
    const side = (h) => game.localToWorld(h.parts[0], { x: 0, y: -0.405 }).x - game.localToWorld(h.parts[0], { x: 0, y: 0.48 }).x;
    return { ok: side(a) < -0.5 && side(b) > 0.5, a: side(a), b: side(b) };
  } },
  { name: 'the magnet pulls it', fn: () => {
    const { game } = window.kcl;
    t.reset();
    const h = game.add('hammer', 1.4, -0.3); h.parts[0].body.setRotation(Math.PI / 2, true);
    t.run(1);
    const x0 = t.pos(h).x;
    game.add('magnet', 0, -0.43).parts[0].body.setRotation(Math.PI / 2, true);
    t.run(2);
    return { ok: t.pos(h).x < x0 - 0.3, x0, x: t.pos(h).x };
  } },
];
