// Newton's cradle: a lifted end ball passes its swing through the row to the far ball, which knocks
// what stands beside it; marbles do the same; it comes along when carried, and keeps a lifted ball
// across a snapshot.
const lift = (c, i, ang) => {
  const { game } = window.kcl, f = c.parts[0], side = i === 0 ? -1 : 1;
  c.parts[1 + i].body.setTranslation(game.localToWorld(f, { x: (i - 2) * 0.286 + side * Math.sin(ang) * 0.97, y: -0.56 + Math.cos(ang) * 0.97 }), true);
};
// Offsets of the balls from where they hang (frame local x).
const offs = (c) => c.parts.slice(1).map((b, i) => +(window.kcl.game.worldToLocal(c.parts[0], b.body.translation()).x - (i - 2) * 0.286).toFixed(3));
/** A check that runs in the page with the helpers above. */
const f = (fn) => new Function(`const lift = ${lift}, offs = ${offs}; return (${fn})();`);

export const checks = [
  { name: 'rests stably on the floor, balls hanging still in a row', fn: f(() => {
    const { game } = window.kcl;
    t.reset();
    const c = game.add('cradle', 0, -0.7);
    t.run(2);
    const p0 = c.parts.map((p) => p.body.translation());
    t.run(2);
    const d = Math.max(...c.parts.map((p, i) => Math.hypot(p.body.translation().x - p0[i].x, p.body.translation().y - p0[i].y)));
    return { ok: d < 0.002 && Math.max(...offs(c).map(Math.abs)) < 0.01 && Math.abs(t.pos(c).y + 0.65) < 0.01, d, offs: offs(c), y: t.pos(c).y };
  }) },
  { name: 'a lifted end ball stops dead and the far ball swings out, the middle ones stay; it keeps clacking a while, then dies out', fn: f(() => {
    const { game } = window.kcl;
    t.reset();
    const c = game.add('cradle', 0, -0.65);
    t.run(0.5);
    lift(c, 0, 0.9);
    let far = 0, mid = 0, first = 0, late = 0;
    for (let i = 0; i < 60 * 6; i++) {
      game.step();
      const o = offs(c);
      far = Math.max(far, o[4]); mid = Math.max(mid, ...o.slice(1, 4).map(Math.abs));
      if (i === 60) first = far;
      if (i > 60 * 5) late = Math.max(late, ...o.map(Math.abs));
    }
    let still = 0;
    for (let i = 0; i < 60 * 30; i++) { game.step(); still = Math.max(...offs(c).map(Math.abs)); }
    return { ok: first > 0.5 && mid < 0.05 && late > 0.2 && still < 0.03 && t.sane() === true, first, far, mid, late, still };
  }) },
  { name: 'the far ball topples a domino standing next to the cradle', fn: f(() => {
    const { game } = window.kcl;
    t.reset();
    const c = game.add('cradle', 0, -0.65);
    const d = game.add('domino', 1.2, -0.4);
    t.run(0.5);
    lift(c, 0, 0.9);
    t.run(3);
    return { ok: Math.abs(Math.sin(d.parts[0].body.rotation())) > 0.5, a: d.parts[0].body.rotation() };
  }) },
  { name: 'a marble rolling down a ramp into an end ball sends the far ball out', fn: f(() => {
    const { game, makeStroke } = window.kcl;
    t.reset();
    makeStroke(game, [{ x: -3.6, y: -1.6 }, { x: -1.4, y: -0.15 }]);
    const c = game.add('cradle', 0, -0.65);
    t.run(0.5);
    const m = game.add('marble', -3.4, -2);
    let far = 0;
    for (let i = 0; i < 60 * 4; i++) { game.step(); far = Math.max(far, offs(c)[4]); }
    return { ok: far > 0.3 && t.pos(m).x < -0.6, far, m: t.pos(m) };
  }) },
  { name: 'tapping the cradle flicks the nearest end ball out; it swings back and the far ball goes', fn: f(() => {
    const { game } = window.kcl;
    t.reset();
    const c = game.add('cradle', 0, -0.65);
    t.run(0.5);
    c.def.poke(game, c, c.parts[0], { x: 0.6, y: -0.8 });
    let right = 0, left = 0;
    for (let i = 0; i < 60 * 2; i++) { game.step(); right = Math.max(right, offs(c)[4]); left = Math.min(left, offs(c)[0]); }
    return { ok: right > 0.3 && left < -0.3, right, left };
  }) },
  { name: 'carried off and dropped, it lands with all its balls still on their strings', fn: f(() => {
    const { game } = window.kcl;
    t.reset();
    const c = game.add('cradle', 0, -0.65), fr = c.parts[0];
    t.run(0.5);
    // A finger: lift, swing across, put down.
    for (let i = 0; i < 60 * 1.5; i++) {
      const tt = i / 60, v = tt < 0.5 ? { x: 0, y: -4 } : tt < 1.2 ? { x: 5, y: 0 } : { x: 0, y: 3 };
      fr.body.setLinvel(v, true); fr.body.setAngvel(0, true); game.step();
    }
    t.run(4);
    const dist = c.parts.slice(1).map((b, i) => Math.hypot(...((p, q) => [p.x - q.x, p.y - q.y])(b.body.translation(), game.localToWorld(fr, { x: (i - 2) * 0.286, y: -0.56 }))));
    const xs = c.parts.slice(1).map((b) => game.worldToLocal(fr, b.body.translation()).x);
    const ordered = xs.every((x, i) => i === 0 || x > xs[i - 1] + 0.2);
    return { ok: t.pos(c).x > 2 && dist.every((d) => d < 1) && ordered && Math.abs(fr.body.rotation()) < 0.2 && t.sane() === true, x: t.pos(c).x, dist, xs };
  }) },
  { name: 'a ball lifted while building stays lifted across a snapshot and swings down on play', fn: f(() => {
    const { game } = window.kcl;
    t.reset();
    const c = game.add('cradle', 0, -0.65);
    t.run(0.5);
    c.def.buildPoke(game, c, c.parts[5], c.parts[5].body.translation());
    const lifted = offs(c)[4];
    game.load(JSON.parse(JSON.stringify(game.save())));
    const r = [...game.entities.values()].find((e) => e.def.kind === 'cradle');
    const after = offs(r)[4];
    let left = 0;
    for (let i = 0; i < 60 * 1.5; i++) { game.step(); left = Math.min(left, offs(r)[0]); }
    return { ok: lifted > 0.5 && Math.abs(after - lifted) < 0.01 && left < -0.4, lifted, after, left };
  }) },
  { name: 'a magnet held beside it pulls the end ball out of the row', fn: f(() => {
    const { game } = window.kcl;
    t.reset();
    const c = game.add('cradle', 0, -0.65);
    const mg = game.add('magnet', 1.75, -0.6);
    mg.parts[0].body.setRotation(-Math.PI / 2, true);
    t.run(0.2);
    game.held = mg.parts[0];
    let out = 0;
    for (let i = 0; i < 60; i++) { mg.parts[0].body.setLinvel({ x: 0, y: 0 }, true); mg.parts[0].body.setTranslation({ x: 1.75, y: -0.6 }, true); game.step(); out = Math.max(out, offs(c)[4]); }
    game.held = null;
    return { ok: out > 0.15 && t.sane() === true, out, offs: offs(c) };
  }) },
  { name: 'set on a book while building, it stays there at play, still', fn: f(() => {
    const { game, play, buildRelease, restore } = window.kcl;
    restore({ v: 1, entities: [], pins: [] });
    const b = game.add('book', 0, -0.3);
    buildRelease(game, [b], b, b.parts[0]);
    const c0 = game.add('cradle', 0.1, -1.5);
    buildRelease(game, [c0], c0, c0.parts[0]);
    const built = t.pos(c0);
    play();
    game.paused = true;
    const c = [...game.entities.values()].find((e) => e.def.kind === 'cradle');
    t.run(2);
    const a = t.pos(c);
    t.run(4);
    const z = t.pos(c);
    return { ok: Math.abs(a.y - built.y) < 0.03 && Math.abs(a.x - built.x) < 0.01 && Math.hypot(z.x - a.x, z.y - a.y) < 0.002, built, a, z };
  }) },
  { name: 'the far ball swinging into the back of a bellows puffs it', fn: f(() => {
    const { game } = window.kcl;
    t.reset();
    const c = game.add('cradle', 0, -0.65), b = game.add('bellows', 1.5, -0.25);
    t.run(0.5);
    lift(c, 0, 0.9);
    let puffed = false;
    for (let i = 0; i < 120; i++) { game.step(); puffed ||= b.state.puff > 0; }
    return { ok: puffed, puffed };
  }) },
];
