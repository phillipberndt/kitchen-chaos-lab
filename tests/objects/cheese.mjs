// Cheese wedge checks. (Each fn runs in the page on its own, so helpers are repeated in each.)
export const checks = [
  { name: 'rests on the floor without jitter, heavier than a book', fn: () => {
    const { game } = window.kcl;
    t.reset();
    const c = game.add('cheese', 0, -0.4), b = game.add('book', 3, -0.2);
    t.run(1);
    const p = t.pos(c);
    t.run(2);
    const moved = Math.hypot(t.pos(c).x - p.x, t.pos(c).y - p.y), m = c.parts[0].body.mass(), mb = b.parts[0].body.mass();
    return { ok: moved < 0.002 && m > mb && c.state.melt === 0 && c.state.glue.length === 0, moved, m, mb };
  } },
  { name: 'beside a space heater it melts, sags and sticks to the floor; a marble rolling into it sticks to it', fn: () => {
    const { game } = window.kcl;
    t.reset();
    game.add('spaceheater', -1.4, -0.6);
    const c = game.add('cheese', 0, -0.4);
    const top = () => -3 + game.rayHit({ x: 0.55, y: -3 }, { x: 0, y: 1 }, 5, (o) => o.def.kind !== 'cheese').toi;
    t.run(0.1);
    const top0 = top();
    let i = 0;
    for (; i < 20 * 60 && c.state.melt < 1; i++) game.step();
    const top1 = top(), floor = c.state.glue.some((g) => g.other === 0);
    const m = game.add('marble', 3, -0.2);
    m.parts[0].body.setLinvel({ x: -4, y: 0 }, true);
    t.run(2);
    const stuck = c.state.glue.some((g) => g.other === m.id), at = t.pos(m);
    t.run(1);
    const still = Math.hypot(t.pos(m).x - at.x, t.pos(m).y - at.y);
    return { ok: i < 15 * 60 && top1 - top0 > 0.25 && floor && stuck && still < 0.01, t: i / 60, sag: top1 - top0, floor, stuck, still };
  } },
  { name: 'on a running toaster it melts and sticks to the toaster', fn: () => {
    const { game } = window.kcl;
    t.reset();
    const to = game.add('toaster', 0, -0.5, { on: true });
    t.run(0.5);
    const c = game.add('cheese', 0, -1.7);
    t.run(0.5);
    to.def.poke(game, to, to.parts[0], t.pos(to));
    let i = 0;
    for (; i < 10 * 60 && !c.state.glue.some((g) => g.other === to.id); i++) game.step();
    return { ok: i < 8 * 60, t: i / 60, melt: c.state.melt };
  } },
  { name: "a lighter's flame beside it sets it alight and it burns up", fn: () => {
    const { game } = window.kcl;
    t.reset();
    game.add('lighter', 0.9, -0.4, { lit: true });
    const c = game.add('cheese', 0, -0.4);
    let lit = false, i = 0;
    for (; i < 25 * 60 && !c.removed; i++) { game.step(); lit ||= c.parts[0].burn > 0; }
    return { ok: lit && c.removed && t.sane() === true, lit, t: i / 60 };
  } },
  { name: 'saved and loaded, it stays stuck; picked up (also while building) it comes loose', fn: () => {
    const { game } = window.kcl;
    t.reset();
    game.add('spaceheater', -1.4, -0.6);
    const c = game.add('cheese', 0, -0.4);
    for (let i = 0; i < 12 * 60 && c.state.glue.length === 0; i++) game.step();
    const n = c.state.glue.length;
    game.load(game.save());
    const back = [...game.entities.values()].find((e) => e.def.kind === 'cheese');
    const kept = back.state.glue.length === n && back.rt.joints.length === n;
    game.building = true;
    back.def.grabbed(game, back, back.parts[0]);
    game.building = false;
    return { ok: n > 0 && kept && back.state.glue.length === 0 && back.rt.joints.length === 0, n, kept };
  } },
  { name: 'building: dragged by a finger and let go just above a toaster, it sits on its top; played, it stays there', fn: async () => {
    const { game, input } = window.kcl;
    t.reset(); game.paused = false; game.building = true;
    const to = game.add('toaster', 1.5, -0.5);
    const c = game.add('cheese', -1.5, -0.4);
    game.refresh();
    const cv = document.querySelector('canvas');
    const scr = (x, y) => { const cam = window.kcl.cam, s = cam.scale(); return [innerWidth / 2 + (x - cam.x) * s, innerHeight / 2 + (y - cam.y) * s]; };
    const ev = (type, [x, y]) => (type === 'pointerdown' ? cv : window).dispatchEvent(new PointerEvent(type, { pointerId: 1, clientX: x, clientY: y, button: 0, pointerType: 'mouse', bubbles: true }));
    const wait = () => new Promise((r) => setTimeout(r, 30));
    ev('pointerdown', scr(-1.3, -0.3)); await wait();
    const what = input.mode.kind === 'drag' ? input.mode.entity.def.kind : input.mode.kind;
    for (let i = 1; i <= 12; i++) { ev('pointermove', scr(-1.3 + 3 * i / 12, -0.3 - 1.25 * i / 12)); await wait(); }
    ev('pointerup', scr(1.7, -1.55)); await wait();
    const built = t.pos(c), top = game.localToWorld(to.parts[0], { x: 0, y: -0.55 });
    game.building = false; game.paused = true;
    t.run(2);
    const moved = Math.hypot(t.pos(c).x - built.x, t.pos(c).y - built.y);
    return { ok: what === 'cheese' && built.y < top.y - 0.3 && built.y > top.y - 0.5 && moved < 0.05, what, built, top, moved };
  } },
];
