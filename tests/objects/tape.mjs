// Tape roll checks.
export const checks = [
  { name: 'rests stably on the floor', fn: () => {
    t.reset();
    const e = window.kcl.game.add('tape', 0, -0.25);
    t.run(2);
    const p = t.pos(e);
    t.run(2);
    return { ok: Math.hypot(t.pos(e).x - p.x, t.pos(e).y - p.y) < 0.01 && e.state.glue.length === 0 && t.sane() === true };
  } },
  { name: 'rolling down a ramp it collects popcorn and coins, up to four', fn: () => {
    const { game } = window.kcl;
    t.reset();
    window.kcl.makeStroke(game, [{ x: -3, y: -2 }, { x: 0.2, y: -0.07 }]);
    const tape = game.add('tape', -2.7, -2.4);
    const small = [0.6, 1.0, 1.4, 1.8, 2.2].map((x, i) => game.add(i % 2 ? 'coin' : 'popcorn', x, -0.16, i % 2 ? { flat: true } : {}));
    const m = game.add('marble', 3.2, -0.2);
    t.run(5);
    const got = tape.state.carried.map((c) => c.kind), left = small.filter((s) => !s.removed).length;
    return { ok: got.length >= 3 && got.length <= 4 && left === 5 - got.length && !m.removed && t.sane() === true, got, x: t.pos(tape).x };
  } },
  { name: 'thrown at a wall it sticks there; dropped on the floor it does not', fn: () => {
    const { game, makeStroke } = window.kcl;
    t.reset();
    makeStroke(game, [{ x: 2, y: -3 }, { x: 2, y: -0.1 }]);
    const tape = game.add('tape', 0, -1.5), floor = game.add('tape', -3, -2);
    tape.parts[0].body.setLinvel({ x: 8, y: -2 }, true);
    t.run(2);
    const p = t.pos(tape);
    t.run(1);
    return { ok: tape.state.glue.length === 1 && p.y < -0.8 && Math.abs(t.pos(tape).y - p.y) < 0.02 && floor.state.glue.length === 0 && t.sane() === true, y: p.y, glue: tape.state.glue.length };
  } },
  { name: 'stuck on a wall it catches a paper plane', fn: () => {
    const { game, makeStroke } = window.kcl;
    t.reset();
    makeStroke(game, [{ x: 2, y: -3 }, { x: 2, y: -0.1 }]);
    const tape = game.add('tape', 0, -1.5);
    tape.parts[0].body.setLinvel({ x: 8, y: -2 }, true);
    t.run(1.5);
    const p = t.pos(tape), plane = game.add('paperplane', p.x - 0.7, p.y);
    plane.parts[0].body.setLinvel({ x: 4, y: 0 }, true);
    t.run(2);
    return { ok: tape.state.glue.length === 1 && plane.removed && tape.state.carried[0]?.kind === 'paperplane' && t.sane() === true, carried: tape.state.carried.length };
  } },
  { name: 'grabbing it rips everything off, and what it carried drops off again', fn: () => {
    const { game } = window.kcl;
    t.reset();
    const tape = game.add('tape', 0, -0.25);
    game.add('popcorn', 0.05, -0.6);
    game.add('coin', -0.1, -0.7, { flat: true });
    t.run(1.5);
    const before = tape.state.carried.length;
    game.held = tape.parts[0]; t.run(0.05); game.held = null;
    t.run(1);
    const kinds = [...game.entities.values()].map((e) => e.def.kind).sort().join(',');
    return { ok: before === 2 && tape.state.carried.length === 0 && kinds === 'coin,popcorn,tape' && t.sane() === true, before, kinds };
  } },
  { name: 'what it carries survives a snapshot round trip', fn: () => {
    const { game } = window.kcl;
    t.reset();
    const tape = game.add('tape', 0, -0.25);
    game.add('popcorn', 0.05, -0.6);
    t.run(1.5);
    game.load(JSON.parse(JSON.stringify(game.save())));
    const t2 = [...game.entities.values()].find((e) => e.def.kind === 'tape');
    t.run(0.5);
    return { ok: game.entities.size === 1 && t2.state.carried.length === 1 && t2.rt.views.length === 1 && t.sane() === true, n: game.entities.size };
  } },
  { name: 'a tap rips it free: what it carried drops off', fn: () => {
    const { game } = window.kcl;
    t.reset();
    const tape = game.add('tape', 0, -0.25);
    game.add('popcorn', 0.05, -0.6);
    t.run(1.5);
    const before = tape.state.carried.length, handled = tape.def.poke(game, tape, tape.parts[0], t.pos(tape));
    t.run(0.5);
    return { ok: before === 1 && handled && tape.state.carried.length === 0 && [...game.entities.values()].some((e) => e.def.kind === 'popcorn'), before, handled };
  } },
  { name: 'it leaves a lit match and a ketchup blob be; burnt away, it drops what it carried', fn: () => {
    const { game } = window.kcl;
    t.reset();
    const k = game.add('ketchup', -1.2, -0.22); k.parts[0].body.setRotation(Math.PI / 2, true);
    const a = game.add('tape', -0.3, -0.2);
    t.run(0.5); k.def.poke(game, k); t.run(1.5);
    const blob = a.state.carried.length;
    t.reset();
    const m = game.add('match', 0.5, -0.1); m.parts[0].body.setRotation(Math.PI / 2, true);
    t.run(0.3); m.state.lit = true;
    const b = game.add('tape', -1, -0.2); b.parts[0].body.setLinvel({ x: 4, y: 0 }, true);
    t.run(1.5);
    const match = b.state.carried.length;
    t.reset();
    const c = game.add('tape', 0, -0.25);
    game.add('coin', 0.05, -0.6, { flat: true });
    t.run(1.5);
    const carried = c.state.carried.length;
    c.parts[0].T = 400;
    t.run(7);
    return { ok: blob === 0 && match === 0 && carried === 1 && c.removed && [...game.entities.values()].some((e) => e.def.kind === 'coin'), blob, match, carried, gone: !!c.removed };
  } },
  { name: 'let go just behind a ramp\'s top end it sits on it and rolls down; dropped past a steep bit it does not stick there', fn: () => {
    const { game, makeStroke, buildRelease } = window.kcl;
    t.reset(); game.building = true;
    makeStroke(game, [{ x: 2, y: -2 }, { x: 0, y: -0.1 }]);
    const a = game.add('tape', 2.3, -1.7);
    buildRelease(game, [a], a, a.parts[0]);
    game.building = false;
    t.run(3);
    const ax = t.pos(a).x;
    t.reset();
    makeStroke(game, [{ x: 0, y: -2.5 }, { x: 0.97, y: -0.6 }]);
    const b = game.add('tape', 0.3, -4.5);
    t.run(2);
    return { ok: ax < 0 && !b.state.glue.length && t.pos(b).y > -0.3, ax, glued: b.state.glue.length, by: t.pos(b).y };
  } },
];
