// Firework checks. (Each fn runs in the page on its own, so helpers are repeated in each.)
export const checks = [
  { name: 'rests planted without jitter standing and leaning, and lying, unlit at room temperature', fn: () => {
    const { game } = window.kcl;
    t.reset();
    const a = game.add('firework', 0, -0.8);
    const b = game.add('firework', 2, -0.78, { aim: 0.35 }); b.parts[0].body.setRotation(0.35, true);
    const c = game.add('firework', -2, -0.15, { aim: null }); c.parts[0].body.setRotation(Math.PI / 2, true);
    t.run(3);
    const p = [a, b, c].map((e) => t.pos(e));
    t.run(2);
    const moved = Math.max(...[a, b, c].map((e, i) => Math.hypot(t.pos(e).x - p[i].x, t.pos(e).y - p[i].y)));
    const ang = [a, b].map((e) => e.parts[0].body.rotation());
    return { ok: moved < 0.003 && Math.abs(ang[0]) < 0.02 && Math.abs(ang[1] - 0.35) < 0.03 && ![a, b, c].some((e) => e.state.lit) && t.sane() === true, moved, ang };
  } },
  { name: 'a lit lighter beside it lights the fuse; it hisses, shoots up and bursts high up into sparks; the clapper hears the bang', fn: () => {
    const { game } = window.kcl;
    t.reset();
    const f = game.add('firework', 0, -0.8);
    game.add('lighter', 0.5, -0.32, { lit: true });
    const cl = game.add('clapper', 2, -0.25), fan = game.add('fan', 3.5, -0.35, { on: false });
    let lit = null, off = null, burst = null;
    for (let i = 0; i < 6 * 60; i++) {
      game.step();
      if (lit === null && f.state.lit) lit = i / 60;
      if (off === null && t.pos(f).y < -1.2) off = i / 60;
      if (burst === null && f.state.burst) burst = { t: i / 60, ...t.pos(f), sparks: f.state.sparks.length };
    }
    void cl;
    return { ok: lit !== null && lit < 0.3 && off > 1 && burst && burst.y < -3.5 && burst.y > -6.5 && Math.abs(burst.x) < 1 && burst.sparks > 10 && fan.state.on && f.state.sparks.length === 0 && t.pos(f).y > -0.6 && t.sane() === true, lit, off, burst, fan: fan.state.on };
  } },
  { name: 'its sparks set paper on the floor around it alight, and light another firework', fn: () => {
    const { game } = window.kcl;
    t.reset();
    const f = game.add('firework', 0, -0.8, { lit: true });
    const papers = [-2.5, -1.5, 1.5, 2.5].map((x) => game.add('paper', x, -0.05));
    const f2 = game.add('firework', 2, -0.8);
    t.run(6);
    const burnt = papers.filter((p) => p.removed || p.parts[0].burn > 0).length;
    return { ok: f.state.burst && burnt >= 2 && (f2.state.lit || f2.state.burst) && t.sane() === true, burnt, f2: f2.state };
  } },
  { name: 'the burst shoves what is around it and pops a balloon close by', fn: () => {
    const { game } = window.kcl;
    t.reset();
    game.add('firework', 0, -0.8, { lit: true });
    const b = game.add('balloon', 0.5, -5.3); b.parts[0].body.setGravityScale(0, true);
    const pl = game.add('paperplane', -1.4, -5); pl.parts[0].body.setGravityScale(0, true);
    let maxV = 0;
    for (let i = 0; i < 4 * 60; i++) { game.step(); maxV = Math.max(maxV, Math.abs(pl.removed ? 0 : pl.parts[0].body.linvel().x)); }
    return { ok: !!b.removed && maxV > 2, popped: !!b.removed, maxV };
  } },
  { name: 'lying on the floor it shoots along the floor and bursts there, in the room', fn: () => {
    const { game } = window.kcl;
    t.reset();
    const f = game.add('firework', 0, -0.15, { lit: true, aim: null }); f.parts[0].body.setRotation(-Math.PI / 2, true);
    t.run(5);
    const x = t.pos(f).x;
    return { ok: f.state.burst && x < -2 && x > -15 && t.sane() === true, x };
  } },
  { name: 'a tap pinches out a burning fuse; a candle beside it relights it', fn: () => {
    const { game } = window.kcl;
    t.reset();
    const f = game.add('firework', 0, -0.8, { lit: true });
    t.run(0.3);
    const pinched = f.def.poke(game, f, f.parts[0], t.pos(f)) && !f.state.lit;
    t.run(2);
    const stayed = !f.state.lit && !f.state.burst && Math.abs(t.pos(f).y + 0.8) < 0.05;
    game.add('candle', 0.55, -0.5);
    let lit = false, up = 0;
    for (let i = 0; i < 4 * 60; i++) { game.step(); lit ||= f.state.lit; up = Math.min(up, t.pos(f).y); }
    return { ok: pinched && stayed && lit && up < -3 && f.state.burst, pinched, stayed, lit, up };
  } },
  { name: 'building: dragged by a finger and let go leaning just above the floor, it settles planted at that lean and keeps it at play', fn: async () => {
    const { game, input, play } = window.kcl;
    t.reset(); game.paused = false; game.building = true;
    const f = game.add('firework', 0, -0.8);
    f.parts[0].body.setRotation(0.3, true);
    game.refresh();
    const c = document.querySelector('canvas');
    const scr = (x, y) => { const cam = window.kcl.cam, s = cam.scale(); return [innerWidth / 2 + (x - cam.x) * s, innerHeight / 2 + (y - cam.y) * s]; };
    const ev = (type, [x, y]) => (type === 'pointerdown' ? c : window).dispatchEvent(new PointerEvent(type, { pointerId: 1, clientX: x, clientY: y, button: 0, pointerType: 'mouse', bubbles: true }));
    const wait = () => new Promise((r) => setTimeout(r, 30));
    const at = game.localToWorld(f.parts[0], { x: 0, y: -0.35 });
    ev('pointerdown', scr(at.x, at.y)); await wait();
    const what = input.mode.kind === 'drag' ? input.mode.entity.def.kind : input.mode.kind;
    for (let i = 1; i <= 12; i++) { ev('pointermove', scr(at.x + 1.5 * i / 12, at.y - 0.2 * i / 12)); await wait(); }
    ev('pointerup', scr(at.x + 1.5, at.y - 0.2)); await wait();
    // A tap while building leaves it as it is.
    const t0 = game.localToWorld(f.parts[0], { x: 0, y: -0.35 });
    ev('pointerdown', scr(t0.x, t0.y)); await wait(); ev('pointerup', scr(t0.x, t0.y)); await wait();
    const built = { ...t.pos(f), a: f.parts[0].body.rotation(), aim: f.state.aim, lit: f.state.lit };
    play();
    game.paused = true;
    const g = [...game.entities.values()].find((e) => e.def.kind === 'firework');
    t.run(3);
    const run = { ...t.pos(g), a: g.parts[0].body.rotation() };
    return { ok: what === 'firework' && Math.abs(built.a - 0.3) < 0.02 && Math.abs(built.aim - 0.3) < 0.02 && !built.lit && built.y > -0.95 && Math.abs(run.a - 0.3) < 0.03 && Math.hypot(run.x - built.x, run.y - built.y) < 0.05, what, built, run };
  } },
  { name: 'a spark of another firework landing on it lights it, whichever was added first; the spent stick burns', fn: () => {
    const { game } = window.kcl;
    const r = {};
    for (const first of ['lit', 'other']) {
      t.reset();
      const pair = first === 'lit' ? [game.add('firework', 0, -0.8), game.add('firework', 1.5, -0.8)] : [game.add('firework', 1.5, -0.8), game.add('firework', 0, -0.8)].reverse();
      t.run(1);
      const b = t.pos(pair[1]);
      pair[0].state.sparks.push([b.x, b.y - 0.5, 0, 0.5, 2, 0]);
      t.run(1);
      r[first] = !!(pair[1].state.lit || pair[1].state.burst);
    }
    t.reset();
    const f = game.add('firework', 0, -0.8, { lit: true });
    t.run(4);
    r.spentBurns = f.state.burst && (f.removed || f.parts[0].burn > 0);
    return { ok: r.lit && r.other && r.spentBurns && t.sane() === true, r };
  } },
];
