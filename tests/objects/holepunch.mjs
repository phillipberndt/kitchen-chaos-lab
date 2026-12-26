// Hole punch checks. (Each fn runs in the page on its own, so the helpers are repeated in each.)
export const checks = [
  { name: 'rests stably, open', fn: () => {
    const { game } = window.kcl;
    t.reset();
    const hp = game.add('holepunch', 0, -0.07);
    t.run(2);
    const p = t.pos(hp);
    t.run(2);
    const moved = Math.hypot(t.pos(hp).x - p.x, t.pos(hp).y - p.y);
    return { ok: hp.state.open === 1 && moved < 0.005 && Math.abs(hp.parts[0].body.rotation()) < 0.01, moved };
  } },
  { name: 'a tap snaps it: it jumps, punches the paper under its die (dots fly), then springs open', fn: () => {
    const { game } = window.kcl;
    t.reset();
    const paper = game.add('paper', -0.2, -0.05);
    t.run(1);
    const hp = game.add('holepunch', 0, -0.15);
    t.run(1);
    const y0 = t.pos(hp).y, fx = game.effects.list.length;
    hp.def.poke(game, hp);
    let rise = 0, shut = false;
    for (let i = 0; i < 40; i++) { game.step(); rise = Math.max(rise, y0 - t.pos(hp).y); shut ||= hp.state.open === 0; }
    const dots = game.effects.list.some((f) => f.kind === 'dots');
    t.run(1.5);
    return { ok: shut && rise > 0.08 && t.decals(paper, 'punch_hole') === 1 && dots && hp.state.open === 1 && t.sane() === true, rise, holes: t.decals(paper, 'punch_hole'), dots, fx };
  } },
  { name: 'nothing under the die: no hole, no dots', fn: () => {
    const { game } = window.kcl;
    t.reset();
    const paper = game.add('paper', 2, -0.05);
    const hp = game.add('holepunch', 0, -0.07);
    t.run(1);
    hp.def.poke(game, hp);
    game.step();
    return { ok: !t.decals(paper, 'punch_hole') && !game.effects.list.some((f) => f.kind === 'dots') };
  } },
  { name: 'a marble dropped on the arm punches; one rolling past does not', fn: () => {
    const { game } = window.kcl;
    t.reset();
    const paper = game.add('paper', -0.2, -0.05);
    t.run(1);
    const hp = game.add('holepunch', 0, -0.15);
    const m = game.add('marble', -2.5, -0.25);
    t.run(1);
    m.parts[0].body.setLinvel({ x: -1, y: 0 }, true);
    t.run(0.5);
    const before = t.decals(paper, 'punch_hole') ?? 0;
    game.add('marble', -0.1, -1.6);
    t.run(1);
    return { ok: before === 0 && t.decals(paper, 'punch_hole') === 1, before, after: t.decals(paper, 'punch_hole') };
  } },
  { name: 'a book left on it keeps it shut', fn: () => {
    const { game } = window.kcl;
    t.reset();
    const hp = game.add('holepunch', 0, -0.07);
    t.run(1);
    game.add('book', 0, -1.4);
    t.run(3);
    return { ok: hp.state.open === 0, open: hp.state.open };
  } },
  { name: 'something let go above its arm comes down on it', fn: () => {
    const { game, assistRelease } = window.kcl;
    t.reset();
    const hp = game.add('holepunch', 0, -0.07);
    t.run(1);
    const m = game.add('marble', 0.1, -2.5);
    assistRelease(game, m, m.parts[0]);
    const x = t.pos(m).x;
    let shut = false;
    for (let i = 0; i < 90; i++) { game.step(); shut ||= hp.state.open === 0; }
    return { ok: Math.abs(x + 0.25) < 0.05 && shut, x, shut };
  } },
  { name: 'a tap while building turns it round; it punches to that side', fn: () => {
    const { game } = window.kcl;
    t.reset();
    const paper = game.add('paper', 0.2, -0.05);
    t.run(1);
    const hp = game.add('holepunch', 0, -0.15);
    t.run(1);
    hp.def.buildPoke(game, hp);
    game.step();
    hp.def.poke(game, hp);
    t.run(0.3);
    return { ok: hp.state.dir === -1 && t.decals(paper, 'punch_hole') === 1, holes: t.decals(paper, 'punch_hole') };
  } },
  { name: 'the hole outlasts the punch: it sits under the die, a crumpled sheet hides it, smoothed out it shows again', fn: () => {
    const { game } = window.kcl;
    t.reset();
    const paper = game.add('paper', 0.2, -0.05);
    t.run(1);
    const hp = game.add('holepunch', 0, -0.15, { dir: -1 });
    t.run(1);
    const die = game.localToWorld(hp.parts[0], { x: 0.29, y: 0.08 });
    hp.def.poke(game, hp);
    t.run(0.3);
    game.remove(hp);
    const h = paper.parts[0].view.children.find((c) => c.decal), at = h && game.layer.toLocal(h.getGlobalPosition());
    paper.def.poke(game, paper, paper.parts[0], t.pos(paper));
    t.run(0.2);
    const hidden = !h.visible;
    paper.def.poke(game, paper, paper.parts[0], t.pos(paper));
    t.run(0.2);
    return { ok: Math.abs(at.x - die.x) < 0.05 && hidden && h.visible, at, die, hidden };
  } },
  { name: 'the magnet pulls it', fn: () => {
    const { game } = window.kcl;
    t.reset();
    const hp = game.add('holepunch', 0, -0.07);
    game.add('magnet', 1.3, -0.3);
    const x0 = t.pos(hp).x;
    t.run(2);
    return { ok: t.pos(hp).x > x0 + 0.3, x: t.pos(hp).x };
  } },
];
