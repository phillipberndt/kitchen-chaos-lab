// Teddy bear checks: sits, flops, cushions falls, growls softly when squashed, knocks dominoes over, burns.
export const checks = [
  { name: 'set on the floor it sits still, upright, without growling', fn: () => {
    const { game } = window.kcl;
    t.reset();
    const b = game.add('teddy', 0, -0.34);
    t.run(2);
    const p = b.parts.map((q) => q.body.translation());
    t.run(2);
    const moved = Math.max(...b.parts.map((q, i) => Math.hypot(q.body.translation().x - p[i].x, q.body.translation().y - p[i].y)));
    const head = b.parts.find((q) => q.tag === 'head'), body = b.parts[0];
    return { ok: moved < 0.01 && Math.abs(body.body.rotation()) < 0.15 && head.body.translation().y < body.body.translation().y - 0.35 && b.rt.growlT === undefined && t.sane() === true, moved, a: body.body.rotation() };
  } },
  { name: 'loose: a shove topples it and its head and limbs flop', fn: () => {
    const { game } = window.kcl;
    t.reset();
    const b = game.add('teddy', 0, -0.34);
    t.run(1);
    const rel = () => b.parts.slice(1).map((q) => q.body.rotation() - b.parts[0].body.rotation());
    const r0 = rel();
    for (const q of b.parts) q.body.setLinvel({ x: -2, y: -2 }, true);
    b.parts[0].body.setAngvel(-5, true);
    let flop = 0;
    for (let i = 0; i < 90; i++) { game.step(); flop = Math.max(flop, ...rel().map((r, k) => Math.abs(r - r0[k]))); }
    return { ok: flop > 0.3 && Math.abs(b.parts[0].body.rotation()) > 0.6, flop, a: b.parts[0].body.rotation() };
  } },
  { name: 'an egg and a teacup dropped on it stay whole; the teacup landing on it growls', fn: () => {
    const { game } = window.kcl;
    const out = {};
    for (const [kind, x] of [['egg', 0.05], ['teacup', 0]]) {
      t.reset();
      const b = game.add('teddy', 0, -0.34);
      t.run(0.5);
      const o = game.add(kind, x, -3.2);
      t.run(2);
      out[kind] = !o.removed && !o.state.broken;
      out[kind + 'Growl'] = b.rt.growlT !== undefined;
    }
    return { ok: out.egg && out.teacup && out.teacupGrowl, ...out };
  } },
  { name: 'a tap or a squash growls, softly (not a loud sound)', fn: () => {
    const { game, sound } = window.kcl;
    t.reset();
    const b = game.add('teddy', 0, -0.34);
    const fan = game.add('fan', -2.2, -0.35, { on: false });
    game.add('clapper', -1.2, -0.25);
    t.run(0.5);
    const handled = b.def.poke(game, b, b.parts[0], t.pos(b));
    const tap = b.rt.growlT;
    t.run(0.6);
    b.def.squash(game, b);
    const sq = b.rt.growlT;
    t.run(0.5);
    return { ok: tap !== undefined && sq > tap && handled && !fan.state.on && !sound.LOUD.growl, tap, sq };
  } },
  { name: 'pushed into a domino row it knocks it over', fn: () => {
    const { game } = window.kcl;
    t.reset();
    const b = game.add('teddy', -1, -0.34);
    const ds = [0, 0.45, 0.9, 1.35].map((x) => game.add('domino', x, -0.4));
    t.run(0.5);
    for (const q of b.parts) q.body.setLinvel({ x: 6, y: 0 }, true);
    t.run(3);
    const down = ds.filter((d) => Math.abs(Math.sin(d.parts[0].body.rotation())) > 0.7).length;
    return { ok: down === 4, down };
  } },
  { name: 'a lighter beside it sets it alight and it burns away', fn: () => {
    const { game } = window.kcl;
    t.reset();
    const b = game.add('teddy', 0, -0.34);
    game.add('lighter', -0.5, -0.25, { lit: true });
    let lit = false;
    for (let i = 0; i < 20 * 60 && !b.removed; i++) { game.step(); lit ||= b.parts.some((q) => q.burn > 0); }
    return { ok: lit && !!b.removed, lit, gone: !!b.removed };
  } },
  { name: 'building: dragged by a finger and let go just above the floor it sits down on the floor as it was; a tap growls; play and stop bring it back', fn: async () => {
    const { game, play, stop } = window.kcl;
    t.reset(); stop(); game.clear(); game.paused = false; game.building = true;
    const b = game.add('teddy', 0, -0.34);
    game.refresh();
    const rel0 = b.parts.map((q) => game.worldToLocal(b.parts[0], q.body.translation()));
    const c = document.querySelector('canvas');
    const scr = (x, y) => { const cam = window.kcl.cam, s = cam.scale(); return [innerWidth / 2 + (x - cam.x) * s, innerHeight / 2 + (y - cam.y) * s]; };
    const ev = (type, [x, y]) => (type === 'pointerdown' ? c : window).dispatchEvent(new PointerEvent(type, { pointerId: 1, clientX: x, clientY: y, button: 0, pointerType: 'mouse', bubbles: true }));
    const wait = () => new Promise((r) => setTimeout(r, 30));
    ev('pointerdown', scr(0, -0.3)); await wait();
    for (let i = 1; i <= 10; i++) { ev('pointermove', scr(1.5 * i / 10, -0.3 - 0.2 * i / 10)); await wait(); }
    ev('pointerup', scr(1.5, -0.5)); await wait();
    const at = t.pos(b), kept = Math.max(...b.parts.map((q, i) => { const l = game.worldToLocal(b.parts[0], q.body.translation()); return Math.hypot(l.x - rel0[i].x, l.y - rel0[i].y); }));
    ev('pointerdown', scr(at.x, at.y)); await wait();
    ev('pointerup', scr(at.x, at.y)); await wait();
    const growled = b.rt.growlT !== undefined;
    play(); game.paused = true;
    t.run(1);
    stop(); game.paused = true;
    const [b2] = [...game.entities.values()].filter((e) => e.def.kind === 'teddy');
    const back = Math.hypot(t.pos(b2).x - at.x, t.pos(b2).y - at.y);
    game.building = false;
    return { ok: Math.abs(at.x - 1.5) < 0.1 && Math.abs(at.y + 0.34) < 0.03 && kept < 0.01 && growled && back < 0.01, at, kept, growled, back };
  } },
];
