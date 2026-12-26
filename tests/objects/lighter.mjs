// Lighter: a tap (or a hit on its wheel, or a click) flicks a flame that lights things; wind or time puts it out; hot, it bursts.
export const checks = [
  { name: 'stands stably', fn: () => {
    const { game } = window.kcl;
    t.reset();
    const l = game.add('lighter', 0, -0.32);
    t.run(2);
    const p0 = t.pos(l); t.run(2); const p1 = t.pos(l);
    return { ok: Math.hypot(p1.x - p0.x, p1.y - p0.y) < 0.003 && Math.abs(l.parts[0].body.rotation()) < 0.02 && t.sane() === true, p0, p1 };
  } },
  { name: 'a tap lights it beside a candle, which catches; it goes out by itself after a while; a tap snuffs it', fn: () => {
    const { game } = window.kcl;
    t.reset();
    const l = game.add('lighter', 0, -0.32), c = game.add('candle', 0.41, -0.5, { lit: false });
    t.run(0.3);
    l.def.poke(game, l, l.parts[0]);
    t.run(1);
    const lit = l.state.lit, candle = c.state.lit;
    t.run(8);
    const out = !l.state.lit;
    l.def.poke(game, l, l.parts[0]); t.run(0.2);
    const again = l.state.lit;
    l.def.poke(game, l, l.parts[0]); t.run(0.1);
    return { ok: lit && candle && out && again && !l.state.lit, lit, candle, out, again };
  } },
  { name: 'it lights a dynamite fuse, paper above it and puffs a popcorn bag', fn: () => {
    const { game } = window.kcl;
    t.reset();
    const l = game.add('lighter', 0, -0.32, { lit: true }), d = game.add('dynamite', -0.75, -0.15);
    t.run(1.5);
    const tnt = d.state.lit || !!d.removed;
    t.reset();
    const l2 = game.add('lighter', 0, -0.32, { lit: true }), paper = game.add('paper', 0, -1.3);
    paper.parts[0].body.setGravityScale(0, true);
    t.run(2);
    const burnt = !!paper.removed || paper.parts[0].burn > 0;
    t.reset();
    game.add('lighter', 0, -0.32, { lit: true });
    const bag = game.add('popcornbag', 0, -1.0);
    t.run(4);
    return { ok: tnt && burnt && (!!bag.removed || bag.state.puff > 0.2), tnt, burnt, puff: bag.state.puff };
  } },
  { name: 'a marble dropped on its wheel flicks it; a click from the remote does too', fn: () => {
    const { game } = window.kcl;
    t.reset();
    const l = game.add('lighter', 0, -0.32);
    game.add('marble', 0.08, -1.5);
    t.run(1.5);
    const marble = l.state.lit;
    t.reset();
    const l2 = game.add('lighter', 2, -0.32), r = game.add('remote', 0, -0.1);
    t.run(0.3);
    r.def.poke(game, r, r.parts[0], t.pos(r));
    t.run(0.3);
    return { ok: marble && l2.state.lit, marble, remote: l2.state.lit };
  } },
  { name: 'the fan blows it out', fn: () => {
    const { game } = window.kcl;
    t.reset();
    const l = game.add('lighter', 0, -0.32, { lit: true });
    game.add('fan', 1.6, -0.35);
    t.run(1);
    return { ok: !l.state.lit, lit: l.state.lit };
  } },
  { name: 'unlit in a running toaster it bursts with a bang that lights paper beside it', fn: () => {
    const { game } = window.kcl;
    t.reset();
    const toaster = game.add('toaster', 0, -0.56);
    t.run(0.3);
    const l = game.add('lighter', 0, -1.4);
    t.run(1);
    toaster.def.poke(game, toaster, toaster.parts[0], { x: 0.5, y: -0.3 });
    t.run(12);
    const gone = !!l.removed;
    t.reset();
    const l2 = game.add('lighter', 0, -0.32), paper = game.add('paper', 0.7, -0.05);
    t.run(0.3);
    l2.parts[0].T = 100;
    t.run(0.5);
    return { ok: gone && !!l2.removed && (!!paper.removed || paper.parts[0].burn > 0) && t.sane() === true, gone, paper: !!paper.removed };
  } },
  { name: 'let go beside a candle it moves up close to it', fn: () => {
    const { game } = window.kcl;
    t.reset();
    const c = game.add('candle', 0, -0.5);
    const l = game.add('lighter', -0.9, -0.32);
    l.rt.wasHeld = true;
    t.run(0.2);
    const dx = t.pos(l).x - t.pos(c).x;
    return { ok: Math.abs(dx + 0.41) < 0.05, dx };
  } },
];
