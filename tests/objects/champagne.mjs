// Champagne bottle and cork checks.

export const checks = [
  { name: 'rests standing and lying, corked', fn: () => {
    const { game } = window.kcl;
    const lying = (game, x, neck = 1) => { const b = game.add('champagne', x, -0.215); b.parts[0].body.setRotation(neck * Math.PI / 2, true); return b; };
    const cork = () => [...game.entities.values()].find((e) => e.def.kind === 'cork');
    t.reset();
    const a = game.add('champagne', -1, -0.62), b = lying(game, 1.5);
    t.run(4);
    const still = [a, b].every((e) => Math.hypot(e.parts[0].body.linvel().x, e.parts[0].body.linvel().y) < 0.01);
    return { ok: still && a.state.corked && b.state.corked && !cork() && Math.abs(a.parts[0].body.rotation()) < 0.01 && t.sane() === true };
  } },
  { name: 'a tap pops the cork off with a bang: it flies far, the bottle kicks back and foams', fn: () => {
    const { game } = window.kcl;
    const lying = (game, x, neck = 1) => { const b = game.add('champagne', x, -0.215); b.parts[0].body.setRotation(neck * Math.PI / 2, true); return b; };
    const cork = () => [...game.entities.values()].find((e) => e.def.kind === 'cork');
    t.reset();
    const b = lying(game, 0);
    t.run(0.5);
    b.def.poke(game, b);
    const foam = b.state.foam;
    t.run(3);
    const c = cork();
    return { ok: !b.state.corked && foam > 0 && !!c && t.pos(c).x > 3 && t.pos(b).x < -0.3 && b.state.foam === 0 && t.sane() === true, cx: c && t.pos(c).x, bx: t.pos(b).x };
  } },
  { name: 'a domino run knocks the lying bottle: the cork comes down on a desk bell', fn: () => {
    const { game } = window.kcl;
    const lying = (game, x, neck = 1) => { const b = game.add('champagne', x, -0.215); b.parts[0].body.setRotation(neck * Math.PI / 2, true); return b; };
    const cork = () => [...game.entities.values()].find((e) => e.def.kind === 'cork');
    const ring = (bellX) => {
      t.reset();
      const ds = [-2, -1.45, -0.9].map((x) => game.add('domino', x, -0.4));
      const b = lying(game, 0.3), bell = game.add('bell', bellX, -0.25);
      t.run(0.5);
      ds[0].parts[0].body.applyImpulseAtPoint({ x: 0.4, y: 0 }, { x: -2, y: -0.7 }, true);
      let rang = false;
      for (let i = 0; i < 240; i++) { game.step(); if (bell.state.ring > 0) rang = true; }
      return rang && !b.state.corked;
    };
    const rang = [2.5, 3.8, 5.5].map(ring);
    return { ok: rang.every(Boolean), rang };
  } },
  { name: 'dropped from high up it pops; set down gently it does not', fn: () => {
    const { game } = window.kcl;
    const lying = (game, x, neck = 1) => { const b = game.add('champagne', x, -0.215); b.parts[0].body.setRotation(neck * Math.PI / 2, true); return b; };
    const cork = () => [...game.entities.values()].find((e) => e.def.kind === 'cork');
    t.reset();
    const hi = game.add('champagne', -1.5, -2), lo = game.add('champagne', 1.5, -0.8);
    t.run(2);
    return { ok: !hi.state.corked && lo.state.corked, hi: hi.state.corked, lo: lo.state.fizz };
  } },
  { name: 'a fast marble knocks it; a slow one does not', fn: () => {
    const { game } = window.kcl;
    const lying = (game, x, neck = 1) => { const b = game.add('champagne', x, -0.215); b.parts[0].body.setRotation(neck * Math.PI / 2, true); return b; };
    const cork = () => [...game.entities.values()].find((e) => e.def.kind === 'cork');
    const knock = (v) => {
      t.reset();
      const b = lying(game, 0.5), m = game.add('marble', -1.5, -0.2);
      t.run(0.3);
      m.parts[0].body.setLinvel({ x: v, y: 0 }, true);
      t.run(2);
      return b.state.corked;
    };
    const slow = knock(0.8), fast = knock(4);
    return { ok: slow && !fast, slow, fast };
  } },
  { name: 'standing on a candle it heats up and pops, the cork flies straight up', fn: () => {
    const { game } = window.kcl;
    const cork = () => [...game.entities.values()].find((e) => e.def.kind === 'cork');
    t.reset();
    const candle = game.add('candle', 0, -0.5); candle.state.lit = true;
    const b = game.add('champagne', 0, -1.6);
    game.addPin({ x: -0.15, y: -1.6 }); game.addPin({ x: 0.15, y: -1.6 });
    let at = null, top = 0;
    for (let i = 0; i < 12 * 60; i++) {
      game.step();
      if (!b.state.corked && at === null) at = i / 60;
      const c = cork(); if (c) top = Math.min(top, t.pos(c).y);
    }
    return { ok: at > 0.2 && top < -4 && t.sane() === true, at, top };
  } },
  { name: 'in a running microwave it pops; the shut door holds the cork in', fn: () => {
    const { game } = window.kcl;
    t.reset();
    const mw = game.add('microwave', 0, -0.66);
    t.run(0.3);
    const b = game.add('champagne', -0.3, -0.9);
    t.run(0.5);
    mw.def.catchRelease(game, mw, b);
    mw.def.poke(game, mw, mw.parts[1], mw.parts[1].body.translation()); t.run(0.5);
    mw.def.poke(game, mw, mw.parts[0], game.localToWorld(mw.parts[0], { x: 0.7, y: 0.2 }));
    let at = null;
    for (let i = 0; i < 5 * 60 && at === null; i++) { game.step(); if (!b.state.corked) at = i / 60; }
    t.run(0.5);
    const c = [...game.entities.values()].find((e) => e.def.kind === 'cork');
    const inside = c && Math.abs(game.worldToLocal(mw.parts[0], c.parts[0].body.translation()).x + 0.25) < 0.7;
    return { ok: at !== null && inside && t.sane() === true, at, c: c && t.pos(c) };
  } },
  { name: 'shaking it in the hand pops it there', fn: () => {
    const { game } = window.kcl;
    const lying = (game, x, neck = 1) => { const b = game.add('champagne', x, -0.215); b.parts[0].body.setRotation(neck * Math.PI / 2, true); return b; };
    const cork = () => [...game.entities.values()].find((e) => e.def.kind === 'cork');
    t.reset();
    const b = game.add('champagne', 0, -2);
    game.held = b.parts[0];
    for (let i = 0; i < 4 * 60 && b.state.corked; i++) { b.parts[0].body.setLinvel({ x: Math.sin(i / 4) * 6, y: 0 }, true); b.parts[0].body.setGravityScale(0, true); game.step(); }
    game.held = null; b.parts[0].body.setGravityScale(1, true);
    t.run(1);
    return { ok: !b.state.corked && !!cork(), fizz: b.state.fizz };
  } },
  { name: 'the foam blows out a candle in front of the neck', fn: () => {
    const { game } = window.kcl;
    const lying = (game, x, neck = 1) => { const b = game.add('champagne', x, -0.215); b.parts[0].body.setRotation(neck * Math.PI / 2, true); return b; };
    const cork = () => [...game.entities.values()].find((e) => e.def.kind === 'cork');
    t.reset();
    const b = game.add('champagne', 0, -1.2); b.parts[0].body.setRotation(Math.PI / 2, true);
    game.addPin({ x: -0.15, y: -1.2 }); game.addPin({ x: 0.3, y: -1.2 });
    const candle = game.add('candle', 1.4, -0.5);
    candle.state.lit = true;
    t.run(0.5);
    const lit = candle.state.lit;
    b.def.poke(game, b);
    t.run(1.5);
    return { ok: lit && !candle.state.lit, lit: candle.state.lit };
  } },
  { name: 'the cork pushed back in corks it flat: a tap then only eases it out', fn: () => {
    const { game } = window.kcl;
    const lying = (game, x, neck = 1) => { const b = game.add('champagne', x, -0.215); b.parts[0].body.setRotation(neck * Math.PI / 2, true); return b; };
    const cork = () => [...game.entities.values()].find((e) => e.def.kind === 'cork');
    t.reset();
    const b = game.add('champagne', 0, -0.62);
    t.run(0.3);
    b.def.poke(game, b);
    t.run(3);
    const c = cork(), m = game.localToWorld(b.parts[0], { x: 0, y: -0.7 });
    c.parts[0].body.setTranslation({ x: m.x + 0.1, y: m.y - 0.2 }, true);
    const took = b.def.catchRelease(game, b, c);
    t.run(0.5);
    b.def.poke(game, b);
    t.run(2);
    const c2 = cork();
    return { ok: took && c.removed && !b.state.corked && !!c2 && Math.hypot(t.pos(c2).x, t.pos(c2).y + 0.6) < 1.5 && t.sane() === true, at: c2 && t.pos(c2) };
  } },
  { name: 'a foaming bottle survives a snapshot', fn: () => {
    const { game } = window.kcl;
    const lying = (game, x, neck = 1) => { const b = game.add('champagne', x, -0.215); b.parts[0].body.setRotation(neck * Math.PI / 2, true); return b; };
    const cork = () => [...game.entities.values()].find((e) => e.def.kind === 'cork');
    t.reset();
    const b = lying(game, 0);
    t.run(0.3); b.def.poke(game, b); t.run(0.3);
    const foam = b.state.foam;
    game.load(JSON.parse(JSON.stringify(game.save())));
    const b2 = [...game.entities.values()].find((e) => e.def.kind === 'champagne');
    const same = b2.state.foam === foam && !b2.state.corked && !!cork();
    t.run(2);
    return { ok: same && b2.state.foam === 0 && t.sane() === true };
  } },
];
