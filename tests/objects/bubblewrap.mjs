// Bubble wrap: pops a bubble at a time where something presses or lands on it; whole bubbles cushion a fall.
export const checks = [
  { name: 'rests stably, all bubbles whole', fn: () => {
    const { game } = window.kcl;
    const popped = (b) => b.state.popped.filter(Boolean).length;
    t.reset();
    const b = game.add('bubblewrap', 0, -0.06);
    t.run(3);
    return { ok: popped(b) === 0 && Math.abs(t.pos(b).y + 0.05) < 0.01 && t.sane() === true, y: t.pos(b).y };
  } },
  { name: 'a marble rolling down a ramp onto it pops a trail and rolls on', fn: () => {
    const { game, makeStroke } = window.kcl;
    const popped = (b) => b.state.popped.filter(Boolean).length;
    t.reset();
    const b = game.add('bubblewrap', 0.5, -0.06);
    makeStroke(game, [{ x: -3, y: -1.5 }, { x: -0.5, y: -0.2 }]);
    const m = game.add('marble', -2.8, -1.9);
    t.run(4);
    return { ok: popped(b) >= 5 && t.pos(m).x > 1.5, popped: b.state.popped.map(Number).join(''), mx: t.pos(m).x };
  } },
  { name: 'a domino set down on it is too light to pop anything', fn: () => {
    const { game } = window.kcl;
    const popped = (b) => b.state.popped.filter(Boolean).length;
    t.reset();
    const b = game.add('bubblewrap', 0, -0.06);
    game.add('domino', 0.1, -0.57);
    t.run(2);
    return { ok: popped(b) === 0, popped: popped(b) };
  } },
  { name: 'an egg dropped on whole bubbles survives; on popped ones it cracks', fn: () => {
    const { game } = window.kcl;
    const popped = (b) => b.state.popped.filter(Boolean).length;
    t.reset();
    const b = game.add('bubblewrap', 0, -0.06);
    const egg = game.add('egg', 0, -2.5);
    t.run(2);
    const first = { broken: !!egg.state.broken, popped: popped(b) };
    game.remove(egg);
    const egg2 = game.add('egg', 0, -2.5);
    t.run(2);
    return { ok: !first.broken && first.popped >= 1 && !!egg2.state.broken, first, second: !!egg2.state.broken };
  } },
  { name: 'a dropped book pops a row at once, loud enough to set off a clapper', fn: () => {
    const { game } = window.kcl;
    const popped = (b) => b.state.popped.filter(Boolean).length;
    t.reset();
    const b = game.add('bubblewrap', 0, -0.06);
    const fan = game.add('fan', -3.2, -0.35, { on: false });
    game.add('clapper', -1.8, -0.25);
    game.add('book', 0, -1.2);
    t.run(1);
    return { ok: popped(b) >= 4 && fan.state.on, popped: popped(b), fan: fan.state.on };
  } },
  { name: 'a single marble pop is not loud', fn: () => {
    const { game, sound } = window.kcl;
    const popped = (b) => b.state.popped.filter(Boolean).length;
    t.reset();
    const b = game.add('bubblewrap', 0, -0.06);
    const fan = game.add('fan', -2.5, -0.35, { on: false });
    game.add('clapper', -1.4, -0.25);
    game.add('marble', 0.25, -0.6);
    t.run(1);
    return { ok: popped(b) === 1 && !fan.state.on && !sound.LOUD.bubble, popped: popped(b), fan: fan.state.on };
  } },
  { name: 'a sharp thing pops what it touches, however light; heat pops them all', fn: () => {
    const { game } = window.kcl;
    const popped = (b) => b.state.popped.filter(Boolean).length;
    t.reset();
    const b = game.add('bubblewrap', 0, -0.06);
    const s = game.add('scissors', 0.2, -0.4);
    t.run(1.5);
    const bySharp = popped(b);
    game.remove(s);
    const c = game.add('candle', 0, -0.5);
    b.parts[0].body.setTranslation({ x: 0, y: -1.05 }, true);
    game.addPin({ x: -0.7, y: -1.05 }); game.addPin({ x: 0.7, y: -1.05 });
    t.run(6);
    return { ok: bySharp >= 1 && popped(b) === 8, bySharp, all: popped(b), lit: c.state.lit };
  } },
  { name: 'a tap pops the bubble under the finger, one per tap', fn: () => {
    const { game } = window.kcl;
    t.reset();
    const w = game.add('bubblewrap', 0, -0.06);
    t.run(0.5);
    const at = game.localToWorld(w.parts[0], { x: 0.62, y: -0.1 });
    w.def.poke(game, w, w.parts[0], at);
    w.def.poke(game, w, w.parts[0], at);
    const p = w.state.popped;
    return { ok: p[7] && p[6] && p.filter(Boolean).length === 2, p };
  } },
];
