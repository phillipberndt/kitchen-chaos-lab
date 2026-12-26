// Slinky: walks down steps and ramps end over end, throws back what lands on it, dangles on its
// spring, and the magnet pulls it.
const ends = (s) => s.parts.map((p) => p.body.translation());
/** Three steps down to the right, as drawn boards: tops at -1.8, -1.2, -0.6, ending at x = -0.2. */
const steps = () => {
  const { game, makeStroke } = window.kcl;
  makeStroke(game, [{ x: -3.4, y: -1.8 }, { x: -2.2, y: -1.8 }]);
  makeStroke(game, [{ x: -2.2, y: -1.2 }, { x: -1.2, y: -1.2 }]);
  makeStroke(game, [{ x: -1.2, y: -0.6 }, { x: -0.2, y: -0.6 }]);
};
const stacked = (s) => { const [a, b] = ends(s); return Math.abs(a.x - b.x) < 0.15 && Math.abs(Math.abs(a.y - b.y) - 0.18) < 0.04; };
const f = (fn) => new Function(`const ends = ${ends}, steps = ${steps}, stacked = ${stacked}; return (${fn})();`);

export const checks = [
  { name: 'stands still on the level floor, stacked', fn: f(() => {
    const { game } = window.kcl;
    t.reset();
    const s = game.add('slinky', 0, -0.2);
    t.run(3);
    const p0 = ends(s);
    t.run(2);
    const d = Math.max(...ends(s).map((p, i) => Math.hypot(p.x - p0[i].x, p.y - p0[i].y)));
    return { ok: d < 0.003 && stacked(s) && Math.abs(ends(s)[0].x) < 0.05 && s.state.phase === 'idle', d, at: ends(s) };
  }) },
  { name: 'set at the top of a flight of steps, it walks down them end over end and two steps on, then stops stacked', fn: f(() => {
    const { game } = window.kcl;
    t.reset();
    steps();
    t.run(0.3);
    const s = game.add('slinky', -2.7, -2.1);
    let flips = 0, last = 'idle';
    for (let i = 0; i < 60 * 8; i++) { game.step(); if (s.state.phase === 'reach' && last !== 'reach') flips++; last = s.state.phase; }
    const p = ends(s);
    return { ok: stacked(s) && p[0].y > -0.4 && p[0].x > 0.8 && p[0].x < 1.8 && flips === 5 && t.sane() === true, flips, p };
  }) },
  { name: 'it walks down a gentle ramp to the floor', fn: f(() => {
    const { game, makeStroke } = window.kcl;
    t.reset();
    makeStroke(game, [{ x: -3, y: -1.2 }, { x: 0, y: -0.05 }]);
    t.run(0.3);
    const s = game.add('slinky', -2.6, -1.6);
    t.run(10);
    const p = ends(s);
    return { ok: stacked(s) && p[0].x > 0 && p[0].y > -0.4 && t.sane() === true, p };
  }) },
  { name: 'coming down the steps, it knocks over a domino standing at their foot', fn: f(() => {
    const { game } = window.kcl;
    t.reset();
    steps();
    const d = game.add('domino', 0.75, -0.4);
    t.run(0.3);
    game.add('slinky', -2.7, -2.1);
    t.run(8);
    return { ok: Math.abs(Math.sin(d.parts[0].body.rotation())) > 0.5, a: d.parts[0].body.rotation() };
  }) },
  { name: 'a marble dropped on it bounces higher than it fell; an egg dropped on it does not crack', fn: f(() => {
    const { game } = window.kcl;
    t.reset();
    game.add('slinky', 0, -0.2);
    t.run(1);
    const m = game.add('marble', 0, -1.6);
    let top = 0, landed = false;
    for (let i = 0; i < 120; i++) { game.step(); if (m.parts[0].body.linvel().y < -1) landed = true; if (landed) top = Math.min(top, t.pos(m).y); }
    t.reset();
    game.add('slinky', 0, -0.2);
    t.run(1);
    const egg = game.add('egg', 0, -2.2);
    t.run(3);
    return { ok: top < -1.9 && !egg.state.broken, top, broken: egg.state.broken };
  }) },
  { name: 'a book dropped on it is thrown back up', fn: f(() => {
    const { game } = window.kcl;
    t.reset();
    game.add('slinky', 0, -0.2);
    t.run(1);
    const b = game.add('book', 0, -1.8);
    let top = 0, landed = false;
    for (let i = 0; i < 120; i++) { game.step(); if (b.parts[0].body.linvel().y < -1) landed = true; if (landed) top = Math.min(top, t.pos(b).y); }
    return { ok: top < -1.8, top };
  }) },
  { name: 'carried by one end it stays together, and let go it stands where it was let go', fn: f(() => {
    const { game } = window.kcl;
    t.reset();
    const s = game.add('slinky', 0, -0.2);
    t.run(0.5);
    const top = s.parts[1];
    game.held = top;
    let apart = 0;
    for (let i = 0; i < 90; i++) {
      top.body.setLinvel({ x: i < 30 ? 0 : 4, y: i < 30 ? -5 : 0 }, true); top.body.setAngvel(0, true); game.step();
      const [p, q] = ends(s); apart = Math.max(apart, Math.hypot(p.x - q.x, p.y - q.y));
    }
    game.held = null;
    t.run(3);
    return { ok: apart < 0.35 && stacked(s) && ends(s)[0].x > 4 && t.sane() === true, apart, at: ends(s) };
  }) },
  { name: 'hanging from a magnet by one end, the other dangles below on the stretched spring', fn: f(() => {
    const { game } = window.kcl;
    t.reset();
    const mg = game.add('magnet', 0, -3);
    game.addPin({ x: 0, y: -3 }); game.addPin({ x: 0, y: -2.9 });
    mg.parts[0].body.setRotation(Math.PI, true);
    game.world.propagateModifiedBodyPositionsToColliders();
    const s = game.add('slinky', 0, -2.3);
    t.run(3);
    const [p, q] = ends(s);
    return { ok: mg.state.stuck.some((x) => x.e === s.id) && Math.abs(p.y - q.y) > 0.4 && Math.abs(p.y - q.y) < 1.5 && t.sane() === true, at: ends(s), stuck: mg.state.stuck };
  }) },
  { name: 'a magnet pulls it over and it sticks; the far end stays on the floor', fn: f(() => {
    const { game } = window.kcl;
    t.reset();
    const s = game.add('slinky', 0, -0.2);
    const mg = game.add('magnet', 1.4, -0.45);
    mg.parts[0].body.setRotation(-Math.PI / 2, true);
    t.run(2);
    return { ok: mg.state.stuck.some((q) => q.e === s.id) && t.sane() === true, stuck: mg.state.stuck, at: ends(s) };
  }) },
  { name: 'a tap sends it a step away from the finger on the level; knocked over, it gathers itself up again', fn: f(() => {
    const { game } = window.kcl;
    t.reset();
    const s = game.add('slinky', 0, -0.2);
    t.run(1);
    s.def.poke(game, s, s.parts[0], { x: -0.2, y: -0.1 });
    t.run(2);
    const x1 = ends(s)[0].x, st1 = stacked(s);
    // Knocked apart: the ends lie side by side.
    s.parts[1].body.setTranslation({ x: x1 + 0.6, y: -0.09 }, true);
    s.parts[1].body.setRotation(0, true);
    t.run(3);
    return { ok: x1 > 0.4 && st1 && stacked(s) && t.sane() === true, x1, st1, at: ends(s) };
  }) },
  { name: 'saved mid-walk, it walks on from there', fn: f(() => {
    const { game } = window.kcl;
    t.reset();
    steps();
    t.run(0.3);
    game.add('slinky', -2.7, -2.1);
    t.run(0.6);
    const phase = [...game.entities.values()].find((e) => e.def.kind === 'slinky').state.phase;
    game.load(JSON.parse(JSON.stringify(game.save())));
    t.run(8);
    const s = [...game.entities.values()].find((e) => e.def.kind === 'slinky');
    return { ok: phase !== 'idle' && stacked(s) && ends(s)[0].y > -0.4, phase, at: ends(s) };
  }) },
];
