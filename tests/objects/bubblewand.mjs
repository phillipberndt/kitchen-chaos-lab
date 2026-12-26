// Bubble wand: wind through its ring blows soap bubbles that drift with the wind, rise and pop.
export const checks = [
  { name: 'stands still and makes no bubbles in still air', fn: () => {
    const { game } = window.kcl;
    t.reset();
    const w = game.add('bubblewand', 0, -0.55);
    t.run(3);
    const p0 = t.pos(w);
    t.run(1);
    const p1 = t.pos(w);
    return { ok: w.rt.bubbles.length === 0 && Math.hypot(p1.x - p0.x, p1.y - p0.y) < 0.005 && t.sane() === true, n: w.rt.bubbles.length, p0, p1 };
  } },
  { name: 'a fan through its ring blows bubbles that drift downwind and rise; never more than 16', fn: () => {
    const { game } = window.kcl;
    t.reset();
    game.add('fan', 2, -0.35);
    const w = game.add('bubblewand', 0.2, -0.55);
    let most = 0;
    for (let i = 0; i < 360; i++) { game.step(); most = Math.max(most, w.rt.bubbles.length); }
    const bs = w.rt.bubbles.filter((b) => b.pop === 0);
    const downwind = bs.filter((b) => b.x < -1).length, up = bs.filter((b) => b.y < -1.2).length;
    return { ok: most >= 6 && most <= 16 && downwind >= 3 && up >= 3 && t.pos(w).x > 0, most, downwind, up, x: t.pos(w).x };
  } },
  { name: 'a bellows puff blows a couple of bubbles', fn: () => {
    const { game } = window.kcl;
    t.reset();
    const b = game.add('bellows', -0.8, -0.25);
    const w = game.add('bubblewand', 0.8, -0.55);
    t.run(0.5);
    b.def.poke(game, b, b.parts[0], t.pos(b));
    let made = 0;
    for (let i = 0; i < 60; i++) { const n = w.rt.bubbles.length; game.step(); made += Math.max(0, w.rt.bubbles.length - n); }
    return { ok: made >= 1, made };
  } },
  { name: 'bubbles pop on a cactus downwind, with no hit needed', fn: () => {
    const { game } = window.kcl;
    t.reset();
    game.add('leafblower', 2.2, -0.65);
    const w = game.add('bubblewand', 0.6, -0.55);
    // Steps for `seconds`, counting the bubbles that start popping (where `at` says).
    const pops = (w, seconds, at = () => true) => { const seen = new Set(); for (let i = 0; i < seconds * 60; i++) { game.step(); for (const b of w.rt.bubbles) if (b.pop > 0 && at(b)) seen.add(b); } return seen.size; };
    game.add('cactus', -1.2, -0.6);
    const sharp = pops(w, 4, (b) => Math.abs(b.x + 1.2) < 0.55 + b.r && Math.abs(b.y + 0.6) < 0.75 + b.r);
    return { ok: sharp >= 3, sharp };
  } },
  { name: 'heat pops a bubble', fn: () => {
    const { game } = window.kcl;
    t.reset();
    game.add('fan', 2, -0.35);
    const w = game.add('bubblewand', 0.2, -0.55);
    t.run(1);
    const b = w.rt.bubbles.find((q) => q.pop === 0);
    game.add('candle', b.x, b.y + 0.9, { lit: true });
    t.run(0.3);
    return { ok: b.pop > 0 || b.gone === true };
  } },
  { name: 'with the fan off, bubbles rise gently against a shelf, sit there a moment, then pop', fn: () => {
    const { game, makeStroke } = window.kcl;
    t.reset();
    const fan = game.add('fan', 2, -0.35);
    const w = game.add('bubblewand', 0.2, -0.55);
    makeStroke(game, [{ x: -4, y: -2.2 }, { x: 1, y: -2.2 }]);
    t.run(1.5);
    fan.state.on = false;
    const rested = new Set();
    for (let i = 0; i < 600; i++) { game.step(); for (const b of w.rt.bubbles) if (b.rest) rested.add(b); }
    return { ok: rested.size >= 3 && [...rested].every((b) => b.gone) && w.rt.bubbles.length === 0, rested: rested.size, left: w.rt.bubbles.length };
  } },
  { name: 'tacks on a board in the stream pop the bubbles that drift into them', fn: () => {
    const { game, makeStroke } = window.kcl;
    // Steps for `seconds`, counting the bubbles that start popping (where `at` says).
    const pops = (w, seconds, at = () => true) => { const seen = new Set(); for (let i = 0; i < seconds * 60; i++) { game.step(); for (const b of w.rt.bubbles) if (b.pop > 0 && at(b)) seen.add(b); } return seen.size; };
    const run = (tacks) => {
      t.reset();
      game.add('fan', 2, -0.35);
      const w = game.add('bubblewand', 0.2, -0.55);
      makeStroke(game, [{ x: -1.5, y: -0.2 }, { x: -1.5, y: -2.4 }]);
      if (tacks) for (let y = -0.4; y > -2.4; y -= 0.25) game.addPin({ x: -1.5, y });
      return pops(w, 5, (b) => game.pins.some((pin) => Math.hypot(pin.world.x - b.x, pin.world.y - 0.13 - b.y) < b.r + 0.2));
    };
    const on = run(true), off = run(false);
    return { ok: on >= 5 && off === 0, on, off };
  } },
  { name: "a hair dryer's hot air blows bubbles and pops them soon", fn: () => {
    const { game } = window.kcl;
    t.reset();
    game.add('hairdryer', 2, -0.5);
    // Steps for `seconds`, counting the bubbles that start popping (where `at` says).
    const pops = (w, seconds, at = () => true) => { const seen = new Set(); for (let i = 0; i < seconds * 60; i++) { game.step(); for (const b of w.rt.bubbles) if (b.pop > 0 && at(b)) seen.add(b); } return seen.size; };
    const w = game.add('bubblewand', 0.3, -0.55);
    const popped = pops(w, 3);
    return { ok: popped >= 4 && w.rt.bubbles.length <= 3, popped, n: w.rt.bubbles.length };
  } },
  { name: 'it burns', fn: () => {
    const { game } = window.kcl;
    t.reset();
    const w = game.add('bubblewand', 0, -0.55);
    w.parts[0].T = 400;
    t.run(0.2);
    return { ok: w.parts[0].burn > 0 };
  } },
];
