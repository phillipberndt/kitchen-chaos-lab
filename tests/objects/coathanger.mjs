// Coat hanger. Origin at the middle of its triangle; its hook rests at (0, -0.39), its bar runs along
// y = 0.27 from x = -0.62 to 0.62. Each fn runs in the page.
export const checks = [
  { name: 'a tack through its hook hangs it level; a tap swings it and it swings back to hang under the tack', fn: () => {
    const { game } = window.kcl;
    t.reset();
    const h = game.add('coathanger', 0, -3);
    h.parts[0].body.setRotation(0.6, true);
    game.refresh();
    game.addPin(game.localToWorld(h.parts[0], { x: 0, y: -0.36 }));
    t.run(8);
    const a0 = h.parts[0].body.rotation();
    h.def.poke(game, h, h.parts[0], { x: -1, y: -3 });
    let max = 0;
    for (let i = 0; i < 60; i++) { game.step(); max = Math.max(max, Math.abs(h.parts[0].body.rotation())); }
    t.run(8);
    const a1 = h.parts[0].body.rotation();
    return { ok: Math.abs(a0) < 0.1 && max > 0.3 && Math.abs(a1) < 0.1 && t.sane() === true, a0, max, a1 };
  } },
  { name: 'let go with its hook at the end of a tacked-up string it hangs from it; picked up it comes off', fn: () => {
    const { game } = window.kcl;
    t.reset();
    const s = game.add('string', 0, -5);
    game.addPin(t.pos(s, 0));
    t.run(4);
    const end = game.localToWorld(s.parts[15], { x: 0.08, y: 0 });
    const h = game.add('coathanger', end.x + 0.15, end.y + 0.5);
    h.rt.wasHeld = true;
    t.run(2);
    const hung = !!h.state.hung, y = t.pos(h).y;
    h.def.grabbed(game, h, h.parts[0]);
    t.run(2);
    return { ok: hung && y < -1.5 && !h.state.hung && t.pos(h).y > -0.5 && t.sane() === true, hung, y, after: t.pos(h) };
  } },
  { name: 'let go with its hook under a board it hangs on the board; a string end let go on its bar ties on and holds the keys', fn: () => {
    const { game, makeStroke } = window.kcl;
    t.reset();
    makeStroke(game, [{ x: -1.5, y: -5 }, { x: 1.5, y: -5 }]);
    const h = game.add('coathanger', 0.1, -4.5);
    h.rt.wasHeld = true;
    t.run(0.5);
    const hung = !!h.state.hung;
    const k = game.add('keys', 0.3, -0.2);
    const s = game.add('string', 0, -1);
    const bar = game.localToWorld(h.parts[0], { x: 0.3, y: 0.27 }), a = s.parts[0].body.translation();
    for (const q of s.parts) { const p = q.body.translation(); q.body.setTranslation({ x: p.x + bar.x + 0.08 - a.x, y: p.y + bar.y - a.y }, true); }
    game.refresh();
    s.def.grabbed(game, s, s.parts[0]); s.def.released(game, s);
    const e = s.parts[15].body.translation();
    k.parts[0].body.setTranslation({ x: e.x + 0.15, y: e.y }, true);
    game.refresh();
    s.def.grabbed(game, s, s.parts[15]); s.def.released(game, s);
    t.run(4);
    const ties = s.state.ties.map((x) => x.e);
    return { ok: hung && ties.includes(h.id) && ties.includes(k.id) && t.pos(h).y < -4.5 && t.pos(k).y < -1 && t.sane() === true, hung, ties, h: t.pos(h), k: t.pos(k) };
  } },
  { name: 'on the pulley\'s hook it hangs by its hook, and a bucket hung on its bar lifts the alarm clock in the basket', fn: () => {
    const { game } = window.kcl;
    t.reset();
    const pu = game.add('pulley', 0, -5.6); game.addPin({ x: 0, y: -5.6 });
    t.run(1);
    const hook = game.localToWorld(pu.parts[2], { x: 0.026, y: 0.182 });
    const h = game.add('coathanger', hook.x + 0.1, hook.y + 0.5);
    const hooked = pu.def.catchRelease(game, pu, h);
    const bk = game.localToWorld(pu.parts[1], { x: 0, y: 0 });
    const c = game.add('alarmclock', bk.x, bk.y - 0.6); pu.def.catchRelease(game, pu, c);
    const at = game.localToWorld(h.parts[0], { x: 0, y: -0.39 }), onHook = Math.hypot(at.x - hook.x, at.y - hook.y) < 0.05;
    const bar = game.localToWorld(h.parts[0], { x: 0.2, y: 0.27 });
    const b = game.add('bucket', bar.x, bar.y + 0.7);
    b.rt.wasHeld = true;
    const y0 = t.pos(c).y;
    let top = y0;
    for (let i = 0; i < 240; i++) { game.step(); top = Math.min(top, t.pos(c).y); }
    return { ok: hooked && onHook && b.state.hung?.e === h.id && top < y0 - 0.8 && t.sane() === true, hooked, onHook, hung: b.state.hung, y0, top };
  } },
  { name: 'the magnet held beside a hanging hanger pulls it over', fn: () => {
    const { game } = window.kcl;
    t.reset();
    const h = game.add('coathanger', 0, -3);
    game.addPin(game.localToWorld(h.parts[0], { x: 0, y: -0.36 }));
    const m = game.add('magnet', 1.3, -2.7);
    game.addPin(t.pos(m)); game.addPin({ x: t.pos(m).x + 0.2, y: t.pos(m).y + 0.1 });
    t.run(3);
    return { ok: t.pos(h).x > 0.1 && t.sane() === true, x: t.pos(h).x };
  } },
  { name: 'hung on a board that is cut elsewhere it hangs on its piece; a tap while hung makes no second joint', fn: () => {
    const { game, makeStroke, cutStroke } = window.kcl;
    t.reset();
    const b = makeStroke(game, [{ x: -3, y: -4.5 }, { x: 3, y: -2.5 }]);
    const h = game.add('coathanger', -2.4, -3.85);
    const hung = h.def.released(game, h) && !!h.state.hung;
    const joints = () => { let n = 0; game.world.impulseJoints.forEachJointHandleAttachedToRigidBody(h.parts[0].body.handle, () => n++); return n; };
    h.def.poke(game, h, h.parts[0], t.pos(h));
    const one = joints() === 1;
    const pieces = cutStroke(game, b, { x: 1, y: -3.2 });
    const on = joints() === 1 && pieces.some((q) => q.id === h.state.hung?.e);
    t.run(2);
    return { ok: hung && one && on && t.pos(h).y < -3, hung, one, on, h: t.pos(h) };
  } },
];

