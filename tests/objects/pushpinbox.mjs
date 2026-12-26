// Pushpin box checks. (Each fn runs in the page on its own, so the helpers are repeated in each.)
export const checks = [
  { name: 'rests stably, full', fn: () => {
    const { game } = window.kcl;
    t.reset();
    const box = game.add('pushpinbox', 0, -0.22);
    t.run(3);
    const pins = [...game.entities.values()].filter((e) => e.def.kind === 'pushpin').length;
    return { ok: box.state.pins === 6 && pins === 0 && Math.abs(box.parts[0].body.rotation()) < 0.01, pins: box.state.pins };
  } },
  { name: 'a tap tips it over away from the finger and it spills six pins, once', fn: () => {
    const { game } = window.kcl;
    t.reset();
    const box = game.add('pushpinbox', 0, -0.22);
    t.run(0.5);
    box.def.poke(game, box, box.parts[0], { x: -0.1, y: -0.2 });
    t.run(1.5);
    const pins = [...game.entities.values()].filter((e) => e.def.kind === 'pushpin');
    const right = pins.filter((e) => t.pos(e).x > 0.2).length;
    box.def.poke(game, box, box.parts[0], { x: -0.1, y: -0.2 });
    t.run(1);
    const after = [...game.entities.values()].filter((e) => e.def.kind === 'pushpin').length;
    return { ok: box.state.pins === 0 && pins.length === 6 && right >= 4 && after === 6 && t.sane() === true, n: pins.length, right, after };
  } },
  { name: 'a toppling domino knocks it over; the pins pop a balloon beyond it', fn: () => {
    const { game } = window.kcl;
    t.reset();
    const box = game.add('pushpinbox', 0, -0.22);
    const d = game.add('domino', -0.7, -0.4);
    const b = game.add('balloon', 1.2, -0.55);
    t.run(0.5);
    d.parts[0].body.setAngvel(6, true);
    t.run(3);
    return { ok: box.state.pins === 0 && !!b.removed, pins: box.state.pins, popped: !!b.removed };
  } },
  { name: 'a fast marble knocks it hard and it spills', fn: () => {
    const { game } = window.kcl;
    t.reset();
    const box = game.add('pushpinbox', 0, -0.22);
    const m = game.add('marble', -1.5, -0.2);
    t.run(0.5);
    m.parts[0].body.setLinvel({ x: 5, y: 0 }, true);
    t.run(1.5);
    return { ok: box.state.pins === 0, pins: box.state.pins };
  } },
  { name: 'a slow marble rolling into it and a short drop leave it full', fn: () => {
    const { game } = window.kcl;
    t.reset();
    const box = game.add('pushpinbox', 0, -0.22);
    const m = game.add('marble', -1.5, -0.2);
    const high = game.add('pushpinbox', 2, -0.8);
    t.run(0.5);
    m.parts[0].body.setLinvel({ x: 1.2, y: 0 }, true);
    t.run(2);
    return { ok: box.state.pins === 6 && high.state.pins === 6, box: box.state.pins, high: high.state.pins };
  } },
  { name: 'pins landing on drawings tack loose cardboard and a string on a board; on a bare board one just lies', fn: () => {
    const { game, makeStroke } = window.kcl;
    t.reset();
    makeStroke(game, [{ x: -2, y: -1.5 }, { x: 2, y: -1.5 }]);
    const plank = makeStroke(game, [{ x: -0.5, y: -3 }, { x: 1.2, y: -3 }], true);
    const s = game.add('string', -1.2, -1.7);
    t.run(1);
    for (const [x, y] of [[0.3, -3.6], [-1.3, -1.9], [1.8, -1.9]]) game.add('pushpin', x, y);
    t.run(1.5);
    const p0 = t.pos(plank);
    t.run(1);
    const loose = [...game.entities.values()].filter((e) => e.def.kind === 'pushpin').length;
    const on = (e) => game.pins.filter((q) => q.entity === e).length;
    return { ok: on(plank) === 1 && on(s) === 1 && loose === 1 && Math.abs(t.pos(plank).y - p0.y) < 0.3 && t.sane() === true, plank: on(plank), string: on(s), loose };
  } },
  { name: 'a pushpin is sharp: a balloon dropped on one pops', fn: () => {
    const { game } = window.kcl;
    t.reset();
    game.add('pushpin', 0, -0.2);
    t.run(0.5);
    const b = game.add('balloon', 0, -1.2);
    t.run(4);
    return { ok: !!b.removed, popped: !!b.removed };
  } },
];
