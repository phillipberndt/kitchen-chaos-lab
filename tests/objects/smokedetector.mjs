// Smoke detector: hangs where it is put; smoke rising from below sets it off: a loud beep (the clapper hears it) and a shake.
export const checks = [
  { name: 'it hangs still in mid-air on the wall', fn: () => {
    const { game } = window.kcl;
    t.reset();
    const d = game.add('smokedetector', 0, -3);
    t.run(2);
    return { ok: Math.abs(t.pos(d).y + 3) < 1e-6 && t.pos(d).x === 0 && t.sane() === true, d: t.pos(d) };
  } },
  { name: 'paper burning under it sets it off after a moment; a candle alone does not', fn: () => {
    const { game } = window.kcl;
    t.reset();
    const alarmAt = (game, d, seconds) => { for (let i = 0; i < seconds * 60; i++) { game.step(); if (d.state.alarm > 0) return i / 60; } return null; };
    const d = game.add('smokedetector', 0, -3.5);
    game.add('candle', 0, -0.5);
    const candle = alarmAt(game, d, 5);
    const paper = game.add('paper', 0, -1.6);
    paper.parts[0].body.setGravityScale(0, true);
    const at = alarmAt(game, d, 5);
    return { ok: candle === null && at !== null && at > 0.5, candle, at };
  } },
  { name: 'toast toasted again and again until it smokes sets it off, toasted once it does not; so does a dynamite cloud; the dust of two books landing does not', fn: () => {
    const { game } = window.kcl;
    t.reset();
    const alarmAt = (game, d, seconds) => { for (let i = 0; i < seconds * 60; i++) { game.step(); if (d.state.alarm > 0) return i / 60; } return null; };
    const d = game.add('smokedetector', 0, -3);
    const toaster = game.add('toaster', 0, -0.56);
    t.run(0.3);
    game.add('bread', 0, -1.4);
    t.run(1);
    const lever = () => toaster.def.poke(game, toaster, toaster.parts[0], { x: 0.5, y: -0.3 });
    lever();
    const once = alarmAt(game, d, 9);
    let burnt = null;
    for (let k = 0; k < 3 && burnt === null; k++) { lever(); burnt = alarmAt(game, d, 9); }
    t.reset();
    const d2 = game.add('smokedetector', 0, -3);
    game.add('dynamite', 0, -0.15, { lit: true });
    const tnt = alarmAt(game, d2, 8);
    t.reset();
    const d3 = game.add('smokedetector', 0, -3.3);
    game.add('book', -0.2, -2.4);
    let book = alarmAt(game, d3, 1.5);
    game.add('book', 0.2, -2.4);
    book ??= alarmAt(game, d3, 3);
    return { ok: once === null && burnt !== null && tnt !== null && book === null, once, burnt, tnt, book };
  } },
  { name: 'its beep makes a clapper switch the fan, once; it stops when the smoke has cleared', fn: () => {
    const { game } = window.kcl;
    t.reset();
    const d = game.add('smokedetector', 0, -3);
    game.add('clapper', 2, -0.25);
    const fan = game.add('fan', 3.5, -0.35, { on: false });
    t.run(0.3);
    let flips = 0, was = fan.state.on;
    d.def.poke(game, d, d.parts[0]);
    d.state.alarm = 3;
    for (let i = 0; i < 2.5 * 60; i++) { game.step(); if (fan.state.on !== was) { flips++; was = fan.state.on; } }
    const beeping = d.state.alarm > 0;
    t.run(2);
    return { ok: flips === 1 && fan.state.on && beeping && d.state.alarm <= 0, flips, beeping };
  } },
  { name: 'it meets nothing: put over a book, the book stays where it lies', fn: () => {
    const { game, stop, play } = window.kcl;
    // Cleared after stop(): the built state is otherwise the example machine the page opened with, at random.
    t.reset(); stop(); game.clear(); game.building = true;
    const b0 = game.add('book', 0, -0.15);
    game.add('smokedetector', 0.3, -0.3);
    play();
    game.paused = true;
    const b = game.entities.get(b0.id);
    t.run(1);
    return { ok: Math.hypot(t.pos(b).x, t.pos(b).y + 0.15) < 0.01, b: t.pos(b) };
  } },
  { name: 'beeping it jolts a domino standing by it; a tap hushes it, a tap when quiet tests it', fn: () => {
    const { game, makeStroke } = window.kcl;
    t.reset();
    const d = game.add('smokedetector', 0, -2);
    makeStroke(game, [{ x: 0.3, y: -1.55 }, { x: 1.5, y: -1.55 }]);
    const dom = game.add('domino', 0.42, -1.9);
    t.run(1);
    const a0 = dom.parts[0].body.rotation();
    d.def.poke(game, d, d.parts[0]);
    const test = d.state.alarm > 0;
    t.run(1.4);
    const fell = Math.abs(dom.parts[0].body.rotation() - a0) > 0.6;
    d.state.alarm = 3;
    d.def.poke(game, d, d.parts[0]);
    const hushed = d.state.alarm <= 0;
    d.state.smoke = 5;
    t.run(0.5);
    return { ok: test && fell && hushed && d.state.alarm <= 0, test, fell, hushed, still: d.state.alarm };
  } },
];
