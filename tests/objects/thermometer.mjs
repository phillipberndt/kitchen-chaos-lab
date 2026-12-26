// Thermometer: the column follows the heat; at the top the cap pops and it topples away from the heat.
const setup = () => {
  const { game } = window.kcl;
  t.reset();
  return { h: game.add('spaceheater', 0, -0.6), th: game.add('thermometer', -0.8, -0.78) };
};

export const checks = [
  { name: 'stands still at room temperature, cap on', fn: () => {
    const { game } = window.kcl;
    t.reset();
    const th = game.add('thermometer', 0, -0.78);
    t.run(4);
    return { ok: th.state.capped && Math.abs(th.parts[0].body.rotation()) < 0.02 && Math.abs(th.parts[0].T - 20) < 1, a: th.parts[0].body.rotation() };
  } },
  { name: 'beside a heater it pops its cap and topples away, knocking a domino row over', fn: new Function(`
    const { h, th } = (${setup})();
    const { game } = window.kcl;
    const d = [-1.5, -2.1, -2.7, -3.3].map((x) => game.add('domino', x, -0.4));
    t.run(1);
    const early = th.state.capped;
    t.run(5);
    const cap = [...game.entities.values()].find((e) => e.def.kind === 'thermocap');
    const down = d.every((q) => Math.abs(q.parts[0].body.rotation()) > 1);
    return { ok: early && !th.state.capped && !!cap && t.pos(cap).x < -0.8 && th.parts[0].body.rotation() < -1 && down && t.sane() === true, a: th.parts[0].body.rotation() };
  `) },
  { name: 'cools down again away from the heat; the cap let go at the top goes back on', fn: new Function(`
    const { h, th } = (${setup})();
    const { game } = window.kcl;
    t.run(6);
    h.def.poke(game, h);
    th.parts[0].body.setTranslation({ x: 3, y: -0.78 }, true); th.parts[0].body.setRotation(0, true);
    t.run(6);
    const T = th.parts[0].T;
    const cap = [...game.entities.values()].find((e) => e.def.kind === 'thermocap');
    const top = game.localToWorld(th.parts[0], { x: 0, y: -0.68 });
    cap.parts[0].body.setTranslation({ x: top.x + 0.1, y: top.y - 0.2 }, true);
    const took = th.def.catchRelease(game, th, cap);
    return { ok: T < 40 && took && th.state.capped && !!cap.removed, T };
  `) },
  { name: 'an ice cube against it sends the column below the room mark', fn: () => {
    const { game } = window.kcl;
    t.reset();
    const th = game.add('thermometer', 0, -0.78);
    game.add('ice', 0.4, -0.21);
    t.run(4);
    return { ok: th.parts[0].T < 15, T: th.parts[0].T };
  } },
];
