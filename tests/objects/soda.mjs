export const checks = [
  { name: 'rests standing and lying, closed and flat', fn: () => {
    const { game } = window.kcl;
    t.reset();
    const a = game.add('soda', -1, -0.6);
    const b = game.add('soda', 1, -0.25); b.parts[0].body.setRotation(Math.PI / 2, true);
    t.run(4);
    const still = [a, b].every((e) => Math.hypot(e.parts[0].body.linvel().x, e.parts[0].body.linvel().y) < 0.01 && Math.abs(e.parts[0].body.angvel()) < 0.01);
    return { ok: still && a.state.fizz === 0 && b.state.fizz === 0 && !a.state.open && Math.abs(a.parts[0].body.rotation()) < 0.01 && t.sane() === true, fa: a.state.fizz, fb: b.state.fizz };
  } },
  { name: 'opening a flat bottle just hisses; a shaken one jets', fn: () => {
    const { game } = window.kcl;
    t.reset();
    const flat = game.add('soda', -1.5, -0.6), shaken = game.add('soda', 1.5, -0.6, { fizz: 0.8 });
    t.run(1);
    flat.def.poke(game, flat); shaken.def.poke(game, shaken);
    const jets = [flat.state.jet, shaken.state.jet];
    t.run(2);
    return { ok: flat.state.open && jets[0] === 0 && jets[1] > 0.5 && shaken.state.soda < 0.8 && flat.state.soda === 1, jets, soda: shaken.state.soda };
  } },
  { name: 'shaken and opened lying down, it shoots off along the floor, neck last', fn: () => {
    const { game } = window.kcl;
    t.reset();
    const b = game.add('soda', 0, -0.25, { fizz: 1 }); b.parts[0].body.setRotation(Math.PI / 2, true); // neck to the right
    t.run(1);
    b.def.poke(game, b);
    t.run(5);
    const x = t.pos(b).x;
    return { ok: x < -3 && t.sane() === true, x };
  } },
  { name: 'standing on its head it takes off; a Mentos one flies much higher but stays in the room', fn: () => {
    const { game } = window.kcl;
    const fly = (mentos) => {
      t.reset();
      const b = game.add('soda', 0, -0.6, { fizz: 1 }); b.parts[0].body.setRotation(Math.PI, true);
      t.run(1);
      if (mentos) b.def.catchRelease(game, b, game.add('mentos', 0.2, -1.6)); else b.def.poke(game, b);
      let top = 0;
      for (let i = 0; i < 8 * 60; i++) { game.step(); top = Math.min(top, b.parts[0].body.translation().y); }
      return { top, sane: t.sane() === true, v: Math.hypot(b.parts[0].body.linvel().x, b.parts[0].body.linvel().y) };
    };
    const a = fly(false), m = fly(true);
    return { ok: a.top < -3 && m.top < 2 * a.top && m.top > -20 && a.sane && m.sane && m.v < 0.1, a, m };
  } },
  { name: 'dragging it fast fizzes it up, a slow carry does not', fn: async () => {
    const { game, input } = window.kcl;
    t.reset(); game.paused = false;
    const drag = async (fast) => {
      const b = game.add('soda', 0, -0.6);
      await new Promise((r) => setTimeout(r, 300));
      const c = document.querySelector('canvas');
      const scr = (x, y) => { const cam = window.kcl.cam, s = cam.scale(); return [innerWidth / 2 + (x - cam.x) * s, innerHeight / 2 + (y - cam.y) * s]; };
      const ev = (type, [x, y]) => (type === 'pointerdown' ? c : window).dispatchEvent(new PointerEvent(type, { pointerId: 1, clientX: x, clientY: y, button: 0, pointerType: 'mouse', bubbles: true }));
      ev('pointerdown', scr(0, -0.4));
      for (let i = 1; i <= 20; i++) { ev('pointermove', scr(0, -0.4 - 1.1 * i / 20)); await new Promise((r) => setTimeout(r, 30)); }
      const n = fast ? 6 : 60;
      for (let k = 0; k < 2; k++) for (let i = 0; i <= n; i++) {
        const x = (k % 2 ? 3 - 3 * i / n : 3 * i / n);
        ev('pointermove', scr(x, -1.5)); await new Promise((r) => setTimeout(r, 30));
      }
      ev('pointerup', scr(0, -1.5));
      void input;
      const f = b.state.fizz; game.remove(b); return f;
    };
    const slow = await drag(false), fast = await drag(true);
    game.paused = true;
    return { ok: fast > 0.3 && slow < 0.1, slow, fast };
  } },
  { name: 'on a running toaster it heats up and blows its cap by itself', fn: () => {
    const { game } = window.kcl;
    t.reset();
    const T = game.add('toaster', 0, -0.56);
    const b = game.add('soda', 0.45, -1.3);
    t.run(1); T.def.poke(game, T);
    let at = null;
    for (let i = 0; i < 12 * 60 && at === null; i++) { game.step(); if (b.state.open) at = i / 60; if (!T.state.latched && i > 60) T.def.poke(game, T); }
    t.run(3);
    return { ok: at !== null && b.state.soda < 1 && t.sane() === true, at, T: b.parts[0].T, fizz: b.state.fizz };
  } },
  { name: 'the jet blows out a candle and lifts a balloon', fn: () => {
    const { game } = window.kcl;
    t.reset();
    const b = game.add('soda', 0, -0.6, { fizz: 1 });
    const balloon = game.add('balloon', 0, -2.4), candle = game.add('candle', 3.5, -0.5);
    // Tacked up sideways at flame height, neck towards the candle.
    const b2 = game.add('soda', 2.2, -0.95, { fizz: 1 }); b2.parts[0].body.setRotation(Math.PI / 2, true);
    game.addPin({ x: 2.0, y: -0.95 }); game.addPin({ x: 2.4, y: -0.95 });
    t.run(0.5);
    const y0 = t.pos(balloon).y;
    b.def.poke(game, b); b2.def.poke(game, b2);
    let minY = y0;
    for (let i = 0; i < 90; i++) { game.step(); if (!balloon.removed) minY = Math.min(minY, balloon.parts[0].body.translation().y); }
    return { ok: y0 - minY > 1.5 && !candle.state.lit, rose: y0 - minY, lit: candle.state.lit };
  } },
  { name: 'the foam puts out a burning domino', fn: () => {
    const { game } = window.kcl;
    t.reset();
    const b = game.add('soda', 0, -0.25, { fizz: 1 }); b.parts[0].body.setRotation(Math.PI / 2, true); // neck towards the domino
    const d = game.add('domino', 1.6, -0.4); game.addPin({ x: 1.6, y: -0.4 }); game.addPin({ x: 1.6, y: -0.1 });
    t.run(0.3);
    d.parts[0].T = 500; t.run(0.2);
    const burning = d.parts[0].burn > 0;
    b.def.poke(game, b);
    t.run(1.5);
    return { ok: burning && !d.removed && d.parts[0].burn === 0, burning, burn: d.parts[0].burn };
  } },
  { name: 'a jetting bottle survives a snapshot mid-flight', fn: () => {
    const { game } = window.kcl;
    t.reset();
    const b = game.add('soda', 0, -0.25, { fizz: 1 }); b.parts[0].body.setRotation(Math.PI / 2, true);
    t.run(0.5); b.def.poke(game, b); t.run(0.3);
    const st = { ...b.state };
    game.load(JSON.parse(JSON.stringify(game.save())));
    const b2 = [...game.entities.values()].find((e) => e.def.kind === 'soda');
    const same = b2.state.jet === st.jet && b2.state.open && b2.state.soda === st.soda;
    t.run(4);
    return { ok: same && b2.state.jet === 0 && t.pos(b2).x < -3 && t.sane() === true, x: t.pos(b2).x };
  } },
  { name: 'tap an open bottle to recap it, shake it again for another go', fn: () => {
    const { game } = window.kcl;
    t.reset();
    const b = game.add('soda', 0, -0.6, { fizz: 0.4 });
    t.run(0.5); b.def.poke(game, b); t.run(1.5);
    const left = b.state.soda;
    b.def.poke(game, b); const closed = !b.state.open;
    b.state.fizz = 0.5; b.def.poke(game, b);
    const again = b.state.jet > 0;
    t.run(2);
    return { ok: left < 1 && left > 0.3 && closed && again && b.state.soda < left, left, closed, again };
  } },
  { name: 'set down gently it stays flat; dropped from a height it fizzes up', fn: () => {
    const { game } = window.kcl;
    t.reset();
    const b = game.add('soda', 0, -0.7);
    t.run(4);
    const gentle = b.state.fizz;
    const p = t.pos(b);
    b.parts[0].body.setTranslation({ x: p.x, y: p.y - 2.5 }, true);
    t.run(2);
    return { ok: gentle === 0 && b.state.fizz > 0.1, gentle, dropped: b.state.fizz };
  } },
  { name: 'a Mentos rocket lying down stays within about a phone screen of the start', fn: () => {
    const { game } = window.kcl;
    t.reset();
    const b = game.add('soda', 0, -0.25, { fizz: 1 }); b.parts[0].body.setRotation(Math.PI / 2, true);
    t.run(1);
    b.def.catchRelease(game, b, game.add('mentos', 0.8, -0.8));
    let x = 0;
    for (let i = 0; i < 8 * 60; i++) { game.step(); x = Math.min(x, t.pos(b).x); }
    return { ok: x < -6 && x > -11 && t.sane() === true, x };
  } },
];
