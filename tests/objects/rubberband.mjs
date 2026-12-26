// Rubber band: hooks its ends onto things, pulls them together, a slingshot between two tacks,
// snaps under scissors, goes slack in heat. (Each fn runs in the page on its own, so helpers repeat.)
const tackUp = () => {
  // Band between two tacks, ends at a and b.
  window.tackUp = (a, b) => {
    const { game } = window.kcl;
    const e = game.add('rubberband', (a.x + b.x) / 2, (a.y + b.y) / 2);
    e.parts[0].body.setTranslation(a, true); e.parts[1].body.setTranslation(b, true);
    e.parts[2].body.setTranslation({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }, true);
    game.world.propagateModifiedBodyPositionsToColliders();
    game.addPin(a); game.addPin(b);
    return e;
  };
  /** The player holds part `q` and pulls it to `to` over `n` steps, then lets go. */
  window.pullAndLetGo = (q, to, n = 30) => {
    const { game } = window.kcl;
    game.held = q; game.step();
    const t0 = q.body.translation();
    for (let i = 1; i <= n; i++) {
      q.body.setTranslation({ x: t0.x + (to.x - t0.x) * i / n, y: t0.y + (to.y - t0.y) * i / n }, true);
      q.body.setLinvel({ x: 0, y: 0 }, true);
      game.step();
    }
    game.held = null;
  };
};

export const checks = [
  { name: 'rests stably on the floor and tacked up taut', fn: new Function(`
    (${tackUp})();
    const { game } = window.kcl;
    t.reset();
    const a = game.add('rubberband', 0, -0.2);
    const b = window.tackUp({ x: 3, y: -2 }, { x: 4.6, y: -2 });
    t.run(3);
    const p0 = [...a.parts, ...b.parts].map((q) => ({ ...q.body.translation() }));
    t.run(2);
    const moved = [...a.parts, ...b.parts].map((q, i) => Math.hypot(q.body.translation().x - p0[i].x, q.body.translation().y - p0[i].y));
    return { ok: moved.every((d) => d < 0.003) && b.rt.tension > 5 && game.pins.length === 2 && t.sane() === true, moved: Math.max(...moved), tension: b.rt.tension };
  `) },
  { name: 'between two tacks it is a slingshot: a marble pulled back and let go flies high', fn: new Function(`
    (${tackUp})();
    const { game } = window.kcl;
    t.reset();
    const b = window.tackUp({ x: -0.8, y: -2 }, { x: 0.8, y: -2 });
    t.run(1);
    const m = game.add('marble', 0, -2.4);
    t.run(1.5);
    const sits = Math.abs(t.pos(m).x) < 0.1 && t.pos(m).y < -2;
    window.pullAndLetGo(m.parts[0], { x: 0.05, y: -0.8 });
    const loaded = !!b.rt.load;
    let minY = 0;
    for (let i = 0; i < 120; i++) { game.step(); minY = Math.min(minY, t.pos(m).y); }
    t.run(3);
    const v = Math.hypot(b.parts[2].body.linvel().x, b.parts[2].body.linvel().y);
    return { ok: sits && loaded && minY < -4.5 && !b.rt.load && v < 0.2 && t.sane() === true, sits, loaded, minY, padV: v };
  `) },
  { name: 'pulling the pad itself back shoots what lies in it', fn: new Function(`
    (${tackUp})();
    const { game } = window.kcl;
    t.reset();
    const b = window.tackUp({ x: -0.8, y: -2 }, { x: 0.8, y: -2 });
    t.run(1);
    const d = game.add('domino', 0, -2.3); d.parts[0].body.setRotation(Math.PI / 2, true);
    t.run(1.5);
    window.pullAndLetGo(b.parts[2], { x: 0, y: -0.9 });
    let minY = 0;
    for (let i = 0; i < 120; i++) { game.step(); minY = Math.min(minY, t.pos(d).y); }
    return { ok: minY < -3.5, minY };
  `) },
  { name: 'it shoots a paper plane far across the room', fn: new Function(`
    (${tackUp})();
    const { game } = window.kcl;
    t.reset();
    const b = window.tackUp({ x: 0, y: -2.4 }, { x: 0, y: -0.8 });
    t.run(1);
    const p = game.add('paperplane', 0.6, -1.6);
    const caught = b.def.catchRelease(game, b, p); // let go next to the pad: it goes in
    t.run(0.5);
    window.pullAndLetGo(p.parts[0], { x: -2.2, y: -1.6 });
    let maxX = 0;
    for (let i = 0; i < 360; i++) { game.step(); maxX = Math.max(maxX, t.pos(p).x); }
    return { ok: caught && maxX > 9 && !p.state.crumpled && t.sane() === true, caught, maxX };
  `) },
  { name: 'an end let go in mid-air hangs still for a moment; a tack dropped on the pad goes onto an end', fn: new Function(`
    const { game } = window.kcl;
    t.reset();
    const b = game.add('rubberband', 0, -0.2);
    t.run(1);
    const A = b.parts[0];
    game.held = A; A.body.setTranslation({ x: -1, y: -2.5 }, true); game.step(); game.held = null; game.step();
    const y0 = A.body.translation().y;
    t.run(1.5);
    const hung = y0 < -2.3 && Math.abs(A.body.translation().y - y0) < 0.01;
    game.addPin(b.parts[2].body.translation());
    t.run(0.1);
    const onEnd = game.pins.length === 1 && game.pins[0].part !== b.parts[2] && b.parts.indexOf(game.pins[0].part) < 2;
    t.run(3);
    const pinnedEnd = game.pins[0]?.part;
    return { ok: hung && onEnd && Math.abs(pinnedEnd.body.translation().y - y0) < 0.05 && t.sane() === true, hung, onEnd, y0 };
  `) },
  { name: 'ends let go on two toy cars hook on and pull them together; this survives a snapshot', fn: new Function(`
    const { game } = window.kcl;
    t.reset();
    const c1 = game.add('toycar', -1.5, -0.3), c2 = game.add('toycar', 1.5, -0.3);
    const b = game.add('rubberband', 0, -1);
    t.run(1);
    const drop = (q, at) => { game.held = q; q.body.setTranslation(at, true); game.step(); game.held = null; game.step(); };
    drop(b.parts[0], game.localToWorld(c1.parts[0], { x: 0.3, y: -0.05 }));
    drop(b.parts[1], game.localToWorld(c2.parts[0], { x: -0.3, y: -0.05 }));
    const hooked = !!b.state.ends[0] && !!b.state.ends[1];
    const d0 = t.pos(c2).x - t.pos(c1).x;
    t.run(0.5);
    const snap = JSON.parse(JSON.stringify(game.save()));
    game.load(snap);
    const [k1, k2] = [...game.entities.values()].filter((e) => e.def.kind === 'toycar');
    const bb = [...game.entities.values()].find((e) => e.def.kind === 'rubberband');
    t.run(3);
    const d1 = t.pos(k2).x - t.pos(k1).x;
    return { ok: hooked && !!bb.state.ends[0] && !!bb.state.ends[1] && d1 < d0 - 1 && t.sane() === true, hooked, d0, d1 };
  `) },
  { name: 'scissors snap it with a crack: what it holds drops, and it stays snapped across a snapshot', fn: new Function(`
    (${tackUp})();
    const { game } = window.kcl;
    t.reset();
    const b = window.tackUp({ x: -0.8, y: -2 }, { x: 0.8, y: -2 });
    const m = game.add('marble', 0, -2.4);
    t.run(1.5);
    const sc = game.add('scissors', 0.45, -2.15);
    game.addPin({ x: 0.45, y: -2.15 });
    t.run(0.1);
    sc.def.poke(game, sc);
    t.run(0.5);
    const snapped = b.state.snapped && !!b.parts[2].removed;
    t.run(1);
    const dropped = t.pos(m).y > -0.5;
    const s = JSON.parse(JSON.stringify(game.save()));
    game.load(s);
    const bb = [...game.entities.values()].find((e) => e.def.kind === 'rubberband');
    t.run(1);
    return { ok: snapped && dropped && bb.state.snapped && bb.parts[2].removed && t.sane() === true, snapped, dropped };
  `) },
  { name: 'a stretched band pressed on a cactus snaps; slack it does not', fn: new Function(`
    const { game } = window.kcl;
    t.reset();
    const cactus = game.add('cactus', 0, -0.6);
    t.run(1);
    const run = (stretched) => {
      const b = game.add('rubberband', 0, -1.8);
      const tip = t.pos(cactus).y - 0.5, y = tip + 0.4;
      const w = stretched ? 1.1 : 0.3;
      b.parts[0].body.setTranslation({ x: -w, y }, true); b.parts[1].body.setTranslation({ x: w, y }, true);
      b.parts[2].body.setTranslation({ x: 0, y: tip - 0.12 }, true);
      game.world.propagateModifiedBodyPositionsToColliders();
      game.addPin({ x: -w, y }); game.addPin({ x: w, y });
      t.run(2);
      const r = b.state.snapped;
      for (const pin of [...game.pins]) game.removePin(pin);
      game.remove(b);
      return r;
    };
    const s = run(true), l = run(false);
    return { ok: s && !l, stretched: s, slack: l };
  `) },
  { name: 'a candle under it perishes the rubber: it goes slack, sags into the flame, burns and drops its marble', fn: new Function(`
    (${tackUp})();
    const { game } = window.kcl;
    t.reset();
    const b = window.tackUp({ x: -0.8, y: -2.4 }, { x: 0.8, y: -2.4 });
    const m = game.add('marble', 0, -2.8);
    t.run(1);
    const T0 = b.rt.tension;
    game.add('candle', 0, -0.5);
    let slackAt = null, minT = T0, goneAt = null;
    for (let i = 0; i < 900 && goneAt === null; i++) {
      game.step();
      if (b.removed) { goneAt = i / 60; break; }
      if (slackAt === null && b.state.slack > 0.9) slackAt = i / 60;
      minT = Math.min(minT, b.rt.tension);
    }
    t.run(1.5);
    return { ok: slackAt !== null && goneAt !== null && slackAt < goneAt && t.pos(m).y > -1.5 && t.sane() === true, slackAt, goneAt, T0, minT, my: t.pos(m).y };
  `) },
  { name: 'a snapshot keeps what sits in the pad, and an end hanging still in mid-air', fn: new Function(`
    (${tackUp})();
    const { game } = window.kcl;
    t.reset();
    const b = window.tackUp({ x: -0.8, y: -2 }, { x: 0.8, y: -2 });
    t.run(1);
    const m = game.add('marble', 0, -2.4);
    b.def.catchRelease(game, b, m);
    const loose = game.add('rubberband', 3, -0.2);
    t.run(0.5);
    const A = loose.parts[0];
    game.held = A; A.body.setTranslation({ x: 3, y: -2.5 }, true); game.step(); game.held = null; game.step();
    t.run(1);
    game.load(JSON.parse(JSON.stringify(game.save())));
    const [bb, ll] = [...game.entities.values()].filter((e) => e.def.kind === 'rubberband');
    const mm = [...game.entities.values()].find((e) => e.def.kind === 'marble');
    const loaded = bb.rt.load?.entity === mm;
    t.run(1);
    const hung = Math.abs(ll.parts[0].body.translation().y + 2.5) < 0.02;
    t.run(1.5);
    const fell = ll.parts[0].body.translation().y > -1;
    window.pullAndLetGo(mm.parts[0], { x: 0.05, y: -0.8 });
    let minY = 0;
    for (let i = 0; i < 120; i++) { game.step(); minY = Math.min(minY, t.pos(mm).y); }
    return { ok: loaded && hung && fell && minY < -4.5 && t.sane() === true, loaded, hung, fell, minY };
  `) },
  { name: 'however light the load, it leaves the pad no faster than about 16 u/s', fn: new Function(`
    (${tackUp})();
    const { game } = window.kcl;
    const out = {};
    for (const kind of ['marble', 'mentos', 'match', 'paperplane']) {
      t.reset();
      const b = window.tackUp({ x: -0.8, y: -2 }, { x: 0.8, y: -2 });
      t.run(1);
      const m = game.add(kind, 0, -2.4);
      b.def.catchRelease(game, b, m);
      t.run(0.5);
      window.pullAndLetGo(m.parts[0], { x: 0.05, y: -0.5 });
      let v = 0;
      for (let i = 0; i < 60; i++) { game.step(); const w = m.parts[0].body.linvel(); v = Math.max(v, Math.hypot(w.x, w.y)); }
      out[kind] = +v.toFixed(1);
    }
    return { ok: Object.values(out).every((v) => v > 12 && v < 19), ...out };
  `) },
  { name: 'something lying on a tacked band and picked up off it is not shot', fn: new Function(`
    (${tackUp})();
    const { game } = window.kcl;
    t.reset();
    const b = window.tackUp({ x: -0.8, y: -2 }, { x: 0.8, y: -2 });
    t.run(1);
    const m = game.add('marble', 0, -2.4);
    t.run(1.5);
    window.pullAndLetGo(m.parts[0], { x: 0.3, y: -3.2 });
    const unloaded = !b.rt.load;
    let minY = 0, maxV = 0;
    for (let i = 0; i < 120; i++) { game.step(); minY = Math.min(minY, t.pos(m).y); maxV = Math.max(maxV, -m.parts[0].body.linvel().y); }
    return { ok: unloaded && minY > -3.3 && maxV < 2 && t.sane() === true, unloaded, minY, maxUp: maxV };
  `) },
  { name: 'a loose end lands on a stroke instead of dangling through it; a tack on the pad of a band tacked up at both ends stays', fn: new Function(`
    (${tackUp})();
    const { game, makeStroke } = window.kcl;
    t.reset();
    const s = makeStroke(game, [{ x: -2, y: -1.5 }, { x: 0, y: -1.5 }, { x: 2, y: -1.5 }]);
    game.addPin({ x: -1.8, y: -1.5 }); game.addPin({ x: 1.8, y: -1.5 });
    const b = game.add('rubberband', 0, -2.2);
    t.run(2);
    const ends = [b.parts[0], b.parts[1]].map((q) => q.body.translation().y);
    const onStroke = ends.every((y) => y < -1.55 && y > -1.9);
    const c = window.tackUp({ x: 3, y: -2 }, { x: 4.6, y: -2 });
    t.run(0.5);
    game.addPin(c.parts[2].body.translation());
    t.run(0.5);
    const kept = game.pins.filter((q) => q.entity === c).length === 3;
    return { ok: onStroke && kept && t.sane() === true, ends, kept };
  `) },
  { name: 'a finger on a tack head drawn over a marble takes the tack, a finger on the marble the marble', fn: new Function(`
    (${tackUp})();
    const { game, input, cam } = window.kcl;
    t.reset();
    cam.x = 0; cam.y = -2; cam.zoom = 1;
    const b = window.tackUp({ x: -0.8, y: -2 }, { x: 0.8, y: -2 });
    const m = game.add('marble', -0.8, -2.24);
    const canvas = document.querySelector('canvas'), s = cam.scale();
    const at = (w) => ({ clientX: innerWidth / 2 + (w.x - cam.x) * s, clientY: innerHeight / 2 + (w.y - cam.y) * s, pointerId: 7, pointerType: 'touch', button: 0, bubbles: true });
    const press = (w) => { canvas.dispatchEvent(new PointerEvent('pointerdown', at(w))); const k = input.mode.kind; const what = k === 'drag' ? input.mode.entity.def.kind : k; window.dispatchEvent(new PointerEvent('pointerup', at(w))); return what; };
    const pin = game.pins.find((q) => q.part === b.parts[0]);
    const onMarble = press({ x: -0.8, y: -2.37 });
    const onHead = press({ x: pin.world.x, y: pin.world.y - 0.17 });
    return { ok: onHead === 'pin' && onMarble === 'marble' && game.pins.length === 2, onHead, onMarble, scale: s, pins: game.pins.length };
  `) },
];
