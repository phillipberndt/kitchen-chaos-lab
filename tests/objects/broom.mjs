// Broom. Its axis is its local y, straw end at +y. Each fn runs in the page.
// Leaning: a broom standing on its straw, tilted by a, as when let go so. Lying: on the floor, straw end left, knob right.
export const checks = [
  { name: 'let go standing tilted, it leans at that angle and stays there', fn: () => {
    const { game } = window.kcl;
    t.reset();
    const b = game.add('broom', 0, -1.2);
    b.parts[0].body.setRotation(0.3, true);
    b.def.released(game, b);
    t.run(3);
    const a = b.parts[0].body.rotation(), p = t.pos(b);
    return { ok: Math.abs(a - 0.3) < 0.05 && p.y > -1.05 && p.y < -0.9 && b.state.lean !== null && t.sane() === true, a, p };
  } },
  { name: 'a toppling domino knocks the leaning broom over away from it, and its fall sweeps a marble on the floor off ahead', fn: () => {
    const { game } = window.kcl;
    const leaning = (x, a) => { const b = game.add('broom', x, -1.0); b.parts[0].body.setRotation(a, true); b.state.lean = a; return b; };
    t.reset();
    const b = leaning(0, 0.3);
    t.run(0.5);
    const d = game.add('domino', -0.85, -0.39); d.parts[0].body.setRotation(0.35, true);
    const m = game.add('marble', 1.2, -0.2);
    t.run(2);
    const a = b.parts[0].body.rotation(), mx = t.pos(m).x;
    return { ok: Math.abs(Math.cos(a)) < 0.3 && t.pos(b).x > 0.5 && mx > 3 && t.sane() === true, a, mx, bx: t.pos(b).x };
  } },
  { name: 'a marble resting at its foot as the machine starts leaves it leaning; a tap knocks it over away from the finger', fn: () => {
    const { game } = window.kcl;
    const leaning = (x, a) => { const b = game.add('broom', x, -1.0); b.parts[0].body.setRotation(a, true); b.state.lean = a; return b; };
    t.reset();
    const b = leaning(0, 0);
    game.add('marble', 0.45, -0.2);
    game.refresh();
    t.run(2);
    const stood = Math.abs(b.parts[0].body.rotation()) < 0.05;
    b.def.poke(game, b, b.parts[0], { x: 0.3, y: -1.5 });
    t.run(2);
    const a = b.parts[0].body.rotation();
    return { ok: stood && Math.sin(a) < -0.9 && t.pos(b).x < -0.5 && t.sane() === true, stood, a, x: t.pos(b).x };
  } },
  { name: 'the fan blowing at a leaning broom blows it over downwind', fn: () => {
    const { game } = window.kcl;
    const leaning = (x, a) => { const b = game.add('broom', x, -1.0); b.parts[0].body.setRotation(a, true); b.state.lean = a; return b; };
    t.reset();
    game.add('fan', 2, -0.4); // blowing left
    const b = leaning(0, 0);
    t.run(2.5);
    const a = b.parts[0].body.rotation();
    return { ok: Math.sin(a) < -0.9 && t.sane() === true, a };
  } },
  { name: 'lying, a marble put on its handle rolls against the knob and stays; a book dropped on the straw flicks the handle up and throws the marble high', fn: () => {
    const { game } = window.kcl;
    const lying = (x) => { const b = game.add('broom', x, -0.3); b.parts[0].body.setRotation(Math.PI / 2, true); return b; };
    t.reset();
    const b = lying(0);
    t.run(1);
    const knob = game.localToWorld(b.parts[0], { x: 0, y: -0.92 }), head = game.localToWorld(b.parts[0], { x: 0, y: 0.7 });
    const m = game.add('marble', knob.x - 0.5, knob.y - 0.4); // over the handle, left of the knob
    t.run(3.5);
    const rest = t.pos(m), v = Math.hypot(m.parts[0].body.linvel().x, m.parts[0].body.linvel().y), still = v < 0.05;
    game.add('book', head.x, head.y - 1.6);
    let top = 0;
    for (let i = 0; i < 120; i++) { game.step(); top = Math.min(top, m.parts[0].body.translation().y); }
    return { ok: still && rest.y < -0.25 && Math.abs(rest.x - knob.x) < 0.4 && top < -2 && t.sane() === true, rest, knob, v, top };
  } },
  { name: 'lying, a marble dropped on its handle just lands; one dropped on the straw from high up flicks it', fn: () => {
    const { game } = window.kcl;
    const lying = (x) => { const b = game.add('broom', x, -0.3); b.parts[0].body.setRotation(Math.PI / 2, true); return b; };
    t.reset();
    const b = lying(0);
    t.run(1);
    const mid = game.localToWorld(b.parts[0], { x: 0, y: -0.3 }), head = game.localToWorld(b.parts[0], { x: 0, y: 0.7 });
    game.add('marble', mid.x, mid.y - 1.5);
    t.run(1);
    const quiet = b.rt.flickAt === undefined;
    game.add('marble', head.x, head.y - 2);
    t.run(1);
    return { ok: quiet && b.rt.flickAt !== undefined && t.sane() === true, quiet, flicked: b.rt.flickAt !== undefined };
  } },
  { name: 'lying, something let go above the straw lands on its middle; above the handle end, against the knob', fn: () => {
    const { game } = window.kcl;
    const lying = (x) => { const b = game.add('broom', x, -0.3); b.parts[0].body.setRotation(Math.PI / 2, true); return b; };
    t.reset();
    const b = lying(0);
    t.run(1);
    const head = game.localToWorld(b.parts[0], { x: 0, y: 0.69 }), seat = game.localToWorld(b.parts[0], { x: 0, y: -0.62 });
    const m1 = game.add('marble', head.x + 0.3, head.y - 1.5), m2 = game.add('marble', seat.x - 0.35, seat.y - 1.5);
    b.def.catchRelease(game, b, m1);
    b.def.catchRelease(game, b, m2);
    return { ok: Math.abs(t.pos(m1).x - head.x) < 0.01 && Math.abs(t.pos(m2).x - seat.x) < 0.01, m1: t.pos(m1), m2: t.pos(m2), head, seat };
  } },
  { name: 'it burns in a flame', fn: () => {
    const { game } = window.kcl;
    t.reset();
    game.add('candle', 0, -0.5);
    const b = game.add('broom', 0, -1.4);
    b.parts[0].body.setRotation(Math.PI / 2, true);
    const c = b.parts[0].body.worldCom();
    b.parts[0].body.setTranslation({ x: -c.x, y: -1.4 + (b.parts[0].body.translation().y - c.y) }, true);
    game.addPin({ x: 0, y: -1.4 });
    let burnt = false;
    for (let i = 0; i < 20 * 60 && !burnt; i++) { game.step(); burnt = !!b.removed || b.parts[0].burn > 0; }
    return { ok: burnt, burnt };
  } },
];
