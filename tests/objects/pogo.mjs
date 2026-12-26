// Pogo stick: stands by itself; a tap or something landing on it sets it hopping three times, higher
// each time, the way it leans; riders are thrown up; a fallen one stands up on a tap.
export const checks = [
  { name: 'stands on its foot by itself, leaning a little', fn: () => {
    const { game } = window.kcl;
    t.reset();
    const pg = game.add('pogo', 0, -0.76);
    t.run(3);
    const a = pg.parts[0].body.rotation();
    return { ok: a > 0.02 && a < 0.2 && Math.abs(t.pos(pg).x) < 0.3 && t.pos(pg).y > -0.8, a, p: t.pos(pg) };
  } },
  { name: 'a tap: three hops the way it leans, the last up past 1.3, and it lands standing', fn: () => {
    const { game } = window.kcl;
    /** Steps n times; the highest e gets (smallest y). */
    const highest = (e, n) => { let top = 0; for (let i = 0; i < n; i++) { game.step(); top = Math.min(top, t.pos(e).y); } return top; };
    t.reset();
    const pg = game.add('pogo', 0, -0.76);
    t.run(0.5);
    const y0 = t.pos(pg).y;
    pg.def.poke(game, pg, pg.parts[0], t.pos(pg));
    const top = highest(pg, 60 * 4);
    return { ok: y0 - top > 1.3 && t.pos(pg).x > 2 && Math.cos(pg.parts[0].body.rotation()) > 0.9 && pg.state.hops === 0 && t.sane() === true, rise: y0 - top, p: t.pos(pg) };
  } },
  { name: 'a tap while building turns its lean: it hops off the other way', fn: () => {
    const { game } = window.kcl;
    t.reset();
    const pg = game.add('pogo', 0, -0.76);
    pg.def.buildPoke(game, pg, pg.parts[0], t.pos(pg));
    t.run(0.5);
    pg.def.poke(game, pg, pg.parts[0], t.pos(pg));
    t.run(4);
    return { ok: pg.state.dir === -1 && t.pos(pg).x < -2, x: t.pos(pg).x };
  } },
  { name: 'a tap while building on a lying one stands it up on its foot, on the floor', fn: () => {
    const { game } = window.kcl;
    t.reset();
    const pg = game.add('pogo', 0, -0.25);
    pg.parts[0].body.setRotation(Math.PI / 2, true);
    game.refresh();
    pg.def.buildPoke(game, pg, pg.parts[0], t.pos(pg));
    const foot = game.localToWorld(pg.parts[0], { x: 0, y: 0.75 }).y, a = pg.parts[0].body.rotation();
    return { ok: Math.abs(foot) < 0.03 && Math.abs(a) < 0.1, foot, a };
  } },
  { name: 'knocked over mid-hop it keeps no hops: stood up again, it stands still', fn: () => {
    const { game } = window.kcl;
    t.reset();
    const pg = game.add('pogo', 0, -0.76);
    t.run(0.5);
    pg.def.poke(game, pg, pg.parts[0], t.pos(pg));
    t.run(0.12);
    pg.parts[0].body.setRotation(1.5, true);
    t.run(2.5);
    const hops = pg.state.hops;
    pg.def.poke(game, pg, pg.parts[0], t.pos(pg));
    t.run(1);
    return { ok: hops === 0 && pg.state.hops === 0 && t.pos(pg).y > -0.8, hops, p: t.pos(pg) };
  } },
  { name: 'a marble dropped on its handlebar is thrown back up higher and sets it bouncing', fn: () => {
    const { game } = window.kcl;
    t.reset();
    const pg = game.add('pogo', 0, -0.76);
    t.run(0.5);
    const m = game.add('marble', 0.1, -3.5);
    let top = 0, up = false;
    for (let i = 0; i < 180; i++) { game.step(); if (m.parts[0].body.linvel().y < -1) up = true; if (up) top = Math.min(top, t.pos(m).y); }
    return { ok: top < -3.6 && t.pos(pg).x > 1, top, x: t.pos(pg).x };
  } },
  { name: 'a book riding on it is thrown up well above the pogo stick', fn: () => {
    const { game } = window.kcl;
    /** Steps n times; the highest e gets (smallest y). */
    const highest = (e, n) => { let top = 0; for (let i = 0; i < n; i++) { game.step(); top = Math.min(top, t.pos(e).y); } return top; };
    t.reset();
    const pg = game.add('pogo', 0, -0.76);
    t.run(0.5);
    const b = game.add('book', 0, -1.7);
    t.run(1);
    const y0 = t.pos(b).y;
    pg.def.poke(game, pg, pg.parts[0], t.pos(pg));
    const top = highest(b, 90);
    return { ok: y0 - top > 1.5, y0, top };
  } },
  { name: 'dropped onto its foot it boings back up; knocked over it lies, a tap stands it up', fn: () => {
    const { game } = window.kcl;
    /** Steps n times; the highest e gets (smallest y). */
    const highest = (e, n) => { let top = 0; for (let i = 0; i < n; i++) { game.step(); top = Math.min(top, t.pos(e).y); } return top; };
    t.reset();
    const pg = game.add('pogo', 0, -3);
    t.run(0.8);
    const top = highest(pg, 30);
    t.run(2);
    const boing = top < t.pos(pg).y - 0.2;
    pg.parts[0].body.setRotation(Math.PI / 2, true);
    t.run(1.5);
    const lying = Math.abs(Math.cos(pg.parts[0].body.rotation())) < 0.3;
    pg.def.poke(game, pg, pg.parts[0], t.pos(pg));
    t.run(1.5);
    return { ok: boing && lying && Math.cos(pg.parts[0].body.rotation()) > 0.9 && t.pos(pg).y > -0.8, boing, lying, a: pg.parts[0].body.rotation() };
  } },
  { name: 'it rings a desk bell it lands on', fn: () => {
    const { game } = window.kcl;
    t.reset();
    const bell = game.add('bell', 1.1, -0.25);
    const pg = game.add('pogo', 0, -0.76);
    t.run(0.5);
    pg.def.poke(game, pg, pg.parts[0], t.pos(pg));
    let rang = false;
    for (let i = 0; i < 240; i++) { game.step(); if (bell.state.ring > 0) rang = true; }
    return { ok: rang && t.sane() === true, rang };
  } },
];
