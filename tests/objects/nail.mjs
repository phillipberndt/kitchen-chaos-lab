// Nail. Each fn runs in the page.
export const checks = [
  { name: 'let go touching a board or a ramp it stands up in it point first, square to it', fn: () => {
    const { game, makeStroke } = window.kcl;
    t.reset();
    makeStroke(game, [{ x: -1, y: -1 }, { x: 1, y: -1 }]);
    makeStroke(game, [{ x: 3, y: -1 }, { x: 5, y: -2.155 }]); // a 30° ramp
    const a = game.add('nail', 0.1, -1.25), b = game.add('nail', 4, -1.95), far = game.add('nail', -3, -2);
    a.parts[0].body.setRotation(1.4, true); b.parts[0].body.setRotation(2, true);
    const stood = [a, b, far].map((n) => n.def.released(game, n) === true);
    t.run(1);
    const tip = (n) => game.localToWorld(n.parts[0], { x: 0, y: 0.28 });
    const ra = a.parts[0].body.rotation(), rb = b.parts[0].body.rotation();
    return { ok: stood[0] && stood[1] && !stood[2] && Math.abs(ra) < 0.02 && Math.abs(rb + Math.PI / 6) < 0.05 && Math.abs(tip(a).y + 1.05) < 0.03
      && !!a.rt.joint && t.pos(far).y > -0.3, stood, ra, rb, tipA: tip(a) };
  } },
  { name: 'standing in a board while building, it goes along when the board is dragged, as built after play and stop; picked up, it leaves the board', fn: async () => {
    const { game, makeStroke, buildRelease, cam, play, stop } = window.kcl;
    t.reset(); game.building = true; game.paused = false;
    cam.x = 0; cam.y = -2; cam.zoom = 1;
    const canvas = document.querySelector('canvas'), s = cam.scale(), frame = () => new Promise((r) => requestAnimationFrame(r));
    const ev = (w, buttons) => ({ clientX: innerWidth / 2 + (w.x - cam.x) * s, clientY: innerHeight / 2 + (w.y - cam.y) * s, pointerId: 7, pointerType: 'mouse', button: 0, buttons, isPrimary: true, bubbles: true });
    const drag = async (a, b) => {
      canvas.dispatchEvent(new PointerEvent('pointerdown', ev(a, 1)));
      for (let i = 1; i <= 15; i++) { window.dispatchEvent(new PointerEvent('pointermove', ev({ x: a.x + ((b.x - a.x) * i) / 15, y: a.y + ((b.y - a.y) * i) / 15 }, 1))); await frame(); }
      for (let i = 0; i < 8; i++) await frame();
      window.dispatchEvent(new PointerEvent('pointerup', ev(b, 0)));
      await frame();
    };
    const out = {};
    for (const loose of [false, true]) {
      game.clear();
      let b = makeStroke(game, [{ x: -1, y: -2 }, { x: 1, y: -2 }], loose);
      if (loose) buildRelease(game, [b], b, b.parts[0]);
      let n = game.add('nail', 0.2, t.pos(b).y - 0.4);
      buildRelease(game, [n], n, n.parts[0]);
      const rel = () => game.worldToLocal(b.parts[0], t.pos(n)), r0 = rel();
      await drag({ x: -0.6, y: t.pos(b).y }, { x: 1.4, y: t.pos(b).y - 0.5 });
      const r1 = rel();
      play(); t.run(1); stop();
      b = game.entities.get(b.id); n = game.entities.get(n.id); // stop builds the room anew
      const r2 = rel(), b0 = t.pos(b);
      await drag(t.pos(n), { x: t.pos(n).x + 1.5, y: t.pos(n).y - 1.5 });
      const moved = Math.hypot(t.pos(b).x - b0.x, t.pos(b).y - b0.y);
      const same = (r) => Math.hypot(r.x - r0.x, r.y - r0.y) < 0.01;
      out[loose ? 'loose' : 'fixed'] = { ok: same(r1) && same(r2) && !n.state.set && moved < 0.01, r0, r1, r2, moved };
    }
    return { ok: out.fixed.ok && out.loose.ok, ...out };
  } },
  { name: 'standing in loose cardboard it goes along with it', fn: () => {
    const { game, makeStroke } = window.kcl;
    t.reset();
    const c = makeStroke(game, [{ x: -1, y: -2 }, { x: 1, y: -2 }], true);
    const n = game.add('nail', 0.3, -2.3);
    n.def.released(game, n);
    const d0 = game.worldToLocal(c.parts[0], t.pos(n));
    t.run(1.5);
    const d1 = game.worldToLocal(c.parts[0], t.pos(n));
    return { ok: !!n.rt.joint && Math.hypot(d1.x - d0.x, d1.y - d0.y) < 0.03 && t.pos(c).y > -0.3, d0, d1, y: t.pos(c).y };
  } },
  { name: 'a hammer dropped on a nail standing in cardboard drives it: the cardboard is pinned and turns on it like a seesaw', fn: () => {
    const { game, makeStroke } = window.kcl;
    t.reset();
    // Cardboard balanced on a standing domino, which the seesaw knocks away.
    const d = game.add('domino', 0, -0.4);
    const c = makeStroke(game, [{ x: -1.5, y: -0.87 }, { x: 1.5, y: -0.87 }], true);
    const n = game.add('nail', 0.05, -1.2);
    n.def.released(game, n);
    const h = game.add('hammer', 0.3, -3); h.rt.wasHeld = true;
    t.run(1.5);
    const driven = n.state.driven?.other === c.id, pivot = game.localToWorld(c.parts[0], n.state.driven?.b ?? { x: 0, y: 0 });
    game.add('book', 1.1, -2.2);
    t.run(1.5);
    const after = game.localToWorld(c.parts[0], n.state.driven?.b ?? { x: 0, y: 0 }), a = c.parts[0].body.rotation();
    void d;
    return { ok: driven && n.parts[0].body.isFixed() && Math.abs(a) > 0.2 && Math.hypot(after.x - pivot.x, after.y - pivot.y) < 0.05 && t.sane() === true,
      driven, a, pivot, after };
  } },
  { name: 'a book dropped on a nail standing in a board drives it in; a marble does not; a nail lying on a board stays loose', fn: () => {
    const { game, makeStroke } = window.kcl;
    t.reset();
    makeStroke(game, [{ x: -1, y: -1 }, { x: 1, y: -1 }]);
    makeStroke(game, [{ x: 3, y: -1 }, { x: 5, y: -1 }]);
    makeStroke(game, [{ x: 7, y: -1 }, { x: 9, y: -1 }]);
    const a = game.add('nail', 0, -1.4), b = game.add('nail', 4, -1.4), lying = game.add('nail', 8, -1.2);
    a.def.released(game, a); b.def.released(game, b);
    lying.parts[0].body.setRotation(Math.PI / 2, true);
    t.run(0.5);
    const y0 = t.pos(a).y;
    game.add('book', 0, -2.6); game.add('marble', 4, -2.6); game.add('book', 8, -2.6);
    t.run(1.5);
    return { ok: !!a.state.driven && Math.abs(t.pos(a).y - y0 - 0.3) < 0.02 && !b.state.driven && !lying.state.driven && !lying.state.set,
      a: !!a.state.driven, dy: t.pos(a).y - y0, b: !!b.state.driven, lying: !!lying.state.driven };
  } },
  { name: 'driven through a book into the floor, it hangs the book on the wall; grabbed, it comes out', fn: () => {
    const { game } = window.kcl;
    t.reset();
    const book = game.add('book', 0, -1.5), n = game.add('nail', 0.2, -1.95);
    book.parts[0].body.setGravityScale(0, true); n.parts[0].body.setGravityScale(0, true);
    t.run(0.3);
    n.rt.drive = 999; game.step();
    book.parts[0].body.setGravityScale(1, true);
    t.run(1);
    const hangs = !!n.rt.joint && t.pos(book).y < -1, a = book.parts[0].body.rotation();
    game.held = n.parts[0];
    game.step();
    game.held = null;
    t.run(1.5);
    return { ok: hangs && Math.abs(a) > 0.3 && !n.state.driven && t.pos(book).y > -0.3, hangs, a, by: t.pos(book).y };
  } },
  { name: 'sharp: a nail pops a balloon; the magnet pulls it', fn: () => {
    const { game } = window.kcl;
    t.reset();
    const b = game.add('balloon', 0, -0.6);
    game.add('nail', 0, -1.6);
    const n = game.add('nail', 5.6, -0.05); n.parts[0].body.setRotation(Math.PI / 2, true);
    game.add("magnet", 4, -0.43).parts[0].body.setRotation(Math.PI / 2, true);
    t.run(2);
    return { ok: !!b.removed && t.pos(n).x < 5, popped: !!b.removed, x: t.pos(n).x };
  } },
];
