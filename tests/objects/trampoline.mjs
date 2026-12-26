// Trampoline: throws back what lands on it (higher the first time), settles, rips on sharp things and fire.
export const checks = [
  { name: 'rests stably, and so does a marble set gently on it', fn: () => {
    const { game } = window.kcl;
    t.reset();
    const tr = game.add('trampoline', 0, -0.25);
    t.run(1);
    const m = game.add('marble', 0.3, -0.68);
    t.run(2);
    const p0 = [t.pos(tr), t.pos(m)];
    t.run(2);
    const d = Math.max(Math.hypot(t.pos(tr).x - p0[0].x, t.pos(tr).y - p0[0].y), Math.hypot(t.pos(m).x - p0[1].x, t.pos(m).y - p0[1].y));
    return { ok: d < 0.005 && Math.abs(tr.parts[0].body.rotation()) < 0.01 && Math.abs(t.pos(m).y + 0.66) < 0.03, d, m: t.pos(m) };
  } },
  { name: 'a dropped marble bounces higher than it fell, then settles on the mat', fn: () => {
    const { game } = window.kcl;
    t.reset();
    game.add('trampoline', 0, -0.25);
    t.run(1);
    const m = game.add('marble', 0, -1.7); // 1.04 above the mat
    let top = 0, landed = false;
    for (let i = 0; i < 600; i++) { game.step(); const y = t.pos(m).y; if (m.parts[0].body.linvel().y < -1) landed = true; if (landed) top = Math.min(top, y); }
    t.run(6);
    const v = m.parts[0].body.linvel();
    return { ok: top < -1.7 - 0.3 && Math.abs(t.pos(m).y + 0.66) < 0.05 && Math.hypot(v.x, v.y) < 0.02 && t.sane() === true, top, at: t.pos(m) };
  } },
  { name: 'an egg dropped on it bounces instead of cracking', fn: () => {
    const { game } = window.kcl;
    t.reset();
    game.add('trampoline', 0, -0.25);
    t.run(0.5);
    const egg = game.add('egg', 0, -2.0);
    let top = -2;
    for (let i = 0; i < 60 * 8; i++) { game.step(); if (i > 40) top = Math.min(top, t.pos(egg).y); }
    return { ok: !egg.state.broken && top < -2.2 && Math.abs(t.pos(egg).x) < 0.7, broken: egg.state.broken, top, at: t.pos(egg) };
  } },
  { name: 'the same egg dropped on the floor cracks (control)', fn: () => {
    const { game } = window.kcl;
    t.reset();
    const egg = game.add('egg', 0, -2.0);
    t.run(2);
    return { ok: !!egg.state.broken };
  } },
  { name: 'scissors landing on the mat rip it; then things fall through', fn: () => {
    const { game } = window.kcl;
    t.reset();
    const tr = game.add('trampoline', 0, -0.25);
    t.run(0.5);
    const sc = game.add('scissors', 0, -1.4);
    t.run(1.5);
    game.remove(sc); // taken out again: lying open in the frame they would catch the marble
    const m = game.add('marble', 0.2, -1.5);
    t.run(2);
    return { ok: tr.state.torn && t.pos(m).y > -0.25 && t.sane() === true, torn: tr.state.torn, m: t.pos(m) };
  } },
  { name: 'fire burns the mat away; the frame stays', fn: () => {
    const { game } = window.kcl;
    t.reset();
    const tr = game.add('trampoline', 0, -0.25);
    t.run(0.5);
    tr.parts[0].T = 400;
    t.run(6);
    return { ok: !tr.removed && tr.state.torn && !(tr.parts[0].burn > 0) && t.sane() === true, removed: !!tr.removed, torn: tr.state.torn };
  } },
  { name: 'a ripped trampoline stays ripped across a snapshot', fn: () => {
    const { game } = window.kcl;
    t.reset();
    const tr = game.add('trampoline', 0, -0.25);
    t.run(0.5);
    tr.state.torn = true;
    game.load(JSON.parse(JSON.stringify(game.save())));
    t.run(0.5);
    const m = game.add('marble', 0, -1.5);
    t.run(2);
    const r = [...game.entities.values()].find((e) => e.def.kind === 'trampoline');
    return { ok: r.state.torn && t.pos(m).y > -0.25, m: t.pos(m) };
  } },
];
