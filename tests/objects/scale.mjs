// Bathroom scale: its needle follows the weight on top; past the mark it clicks the nearest appliance.
export const checks = [
  { name: 'rests stably, reading zero', fn: () => {
    const { game } = window.kcl;
    t.reset();
    const s = game.add('scale', 0, -0.15);
    t.run(2);
    const p0 = t.pos(s);
    t.run(2);
    const p1 = t.pos(s);
    return { ok: Math.hypot(p1.x - p0.x, p1.y - p0.y) < 0.005 && s.state.w < 0.02 && t.sane() === true, p0, p1, w: s.state.w };
  } },
  { name: 'it weighs what lies on it: a book, two books', fn: () => {
    const { game } = window.kcl;
    t.reset();
    const s = game.add('scale', 0, -0.15);
    t.run(0.5);
    const b1 = game.add('book', 0, -0.6);
    t.run(3);
    const one = s.state.w;
    game.add('book', 0, -1.2);
    t.run(3);
    const two = s.state.w;
    const m = b1.parts[0].body.mass();
    return { ok: Math.abs(one - m) < 0.1 && Math.abs(two - 2 * m) < 0.15, one, two, m };
  } },
  { name: 'a sandbag put on it switches the fan on, once; taken off and put back, again', fn: () => {
    const { game } = window.kcl;
    t.reset();
    const fan = game.add('fan', -1.6, -0.35, { on: false });
    const s = game.add('scale', 0.5, -0.15);
    t.run(0.5);
    const bag = game.add('sandbag', 0.5, -0.8);
    t.run(3);
    const on = fan.state.on;
    bag.parts[0].body.setTranslation({ x: 5, y: -0.5 }, true);
    t.run(2);
    const still = fan.state.on;
    bag.parts[0].body.setTranslation({ x: 0.5, y: -0.8 }, true);
    t.run(3);
    return { ok: on && still && !fan.state.on, on, still, off: !fan.state.on, w: s.state.w };
  } },
  { name: 'a book laid on it gently does not trip it, dropped from high up it does (the needle overshoots)', fn: () => {
    const { game } = window.kcl;
    t.reset();
    const fan = game.add('fan', -1.6, -0.35, { on: false });
    const s = game.add('scale', 0.5, -0.15);
    t.run(0.5);
    const b = game.add('book', 0.5, -0.45);
    t.run(3);
    const gentle = fan.state.on;
    b.parts[0].body.setTranslation({ x: 0.5, y: -4 }, true);
    b.parts[0].body.setLinvel({ x: 0, y: 0 }, true);
    let peak = 0;
    for (let i = 0; i < 3 * 60; i++) { game.step(); peak = Math.max(peak, s.state.w); }
    return { ok: !gentle && fan.state.on, gentle, dropped: fan.state.on, peak };
  } },
  { name: 'snapshot keeps the reading', fn: () => {
    const { game } = window.kcl;
    t.reset();
    game.add('scale', 0, -0.15);
    game.add('sandbag', 0, -0.8);
    t.run(3);
    game.load(JSON.parse(JSON.stringify(game.save())));
    const s = [...game.entities.values()].find((e) => e.def.kind === 'scale');
    const w0 = s.state.w;
    t.run(1);
    return { ok: w0 > 1.4 && Math.abs(s.state.w - w0) < 0.01, w0, w1: s.state.w };
  } },
  { name: 'a sandbag put on it while building does not click when the machine starts', fn: () => {
    const { game, play, stop, buildRelease } = window.kcl;
    stop();
    game.clear();
    const fan = game.add('fan', -1.6, -0.35, { on: false });
    const s = game.add('scale', 0.5, -0.15);
    const bag = game.add('sandbag', 0.5, -0.8);
    buildRelease(game, [bag], bag, bag.parts[0]);
    play();
    game.paused = true;
    t.run(2);
    const sc = [...game.entities.values()].find((e) => e.def.kind === 'scale');
    void s;
    return { ok: !fan.state.on && !!sc && sc.state.w > 1, on: fan.state.on, w: sc && sc.state.w };
  } },
];
