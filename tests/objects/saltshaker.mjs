// Salt shaker: tipped past level it sprinkles salt; salt on ice melts it; glass, it breaks.
const grainsOf = (e) => e.rt.grains;
const helpers = `const grainsOf = ${grainsOf};`;

export const checks = [
  { name: 'standing, it rests and keeps its salt', fn: () => {
    const { game } = window.kcl;
    t.reset();
    const s = game.add('saltshaker', 0, -0.37);
    t.run(3);
    return { ok: s.state.salt === 120 && Math.abs(s.parts[0].body.rotation()) < 0.01 && t.sane() === true, salt: s.state.salt };
  } },
  { name: 'lying it trickles salt out of its cap, upside down it pours much faster, and grains land on the floor', fn: new Function(`${helpers}
    const { game } = window.kcl;
    t.reset();
    const l = game.add('saltshaker', -2, -0.2); l.parts[0].body.setRotation(Math.PI / 2, true);
    // Upside down, held up on a shelf with a gap under its cap.
    const { makeStroke } = window.kcl;
    makeStroke(game, [{ x: 1, y: -1.2 }, { x: 1.9, y: -1.2 }]); makeStroke(game, [{ x: 2.3, y: -1.2 }, { x: 3, y: -1.2 }]);
    const u = game.add('saltshaker', 2.1, -1.6); u.parts[0].body.setRotation(Math.PI, true);
    t.run(1.5);
    const lying = 120 - l.state.salt, upside = 120 - u.state.salt;
    const onFloor = grainsOf(l).filter((q) => q.on && q.y > -0.05).length;
    return { ok: lying > 8 && upside > 2 * lying && onFloor > 3 && l.parts[0].body.translation().x > -2.2, lying, upside, onFloor };
  `) },
  { name: 'salt on an ice cube melts it away at room temperature; unsalted ice stays', fn: new Function(`${helpers}
    const { game, makeStroke } = window.kcl;
    t.reset();
    const i = game.add('ice', 0, -0.21), plain = game.add('ice', 3, -0.21);
    makeStroke(game, [{ x: -0.9, y: -1.4 }, { x: -0.2, y: -1.4 }]); makeStroke(game, [{ x: 0.2, y: -1.4 }, { x: 0.9, y: -1.4 }]);
    const s = game.add('saltshaker', 0, -1.8); s.parts[0].body.setRotation(Math.PI, true);
    t.run(2);
    const mid = i.state.size;
    t.run(3);
    return { ok: mid < 0.95 && !!i.removed && plain.state.size === 1, mid, gone: !!i.removed };
  `) },
  { name: 'a toppling domino knocks it over away from it, and lying it sprinkles', fn: () => {
    const { game } = window.kcl;
    t.reset();
    const s = game.add('saltshaker', 0, -0.37);
    const d = game.add('domino', -0.6, -0.4);
    t.run(0.5);
    d.parts[0].body.setAngvel(6, true);
    t.run(2.5);
    const a = s.parts[0].body.rotation();
    return { ok: a > 1.2 && s.state.salt < 110 && !s.state.broken, a, salt: s.state.salt };
  } },
  { name: 'dropped from a shelf it breaks: glass shards, a burst of salt, the cap left', fn: () => {
    const { game } = window.kcl;
    t.reset();
    const s = game.add('saltshaker', 0, -2.2);
    t.run(1.5);
    const shards = [...game.entities.values()].filter((e) => e.def.kind === 'shard' && e.state.look === 'glass').length;
    return { ok: s.state.broken && shards >= 3 && !s.removed && s.parts[0].body.numColliders() === 1 && s.rt.grains.length > 10 && t.sane() === true, shards, grains: s.rt.grains.length };
  } },
  { name: 'set down from a little height it stays whole', fn: () => {
    const { game } = window.kcl;
    t.reset();
    const s = game.add('saltshaker', 0, -0.9);
    t.run(1.5);
    return { ok: !s.state.broken, broken: s.state.broken };
  } },
  { name: 'a slammed book breaks it', fn: () => {
    const { game } = window.kcl;
    t.reset();
    const s = game.add('saltshaker', 0, -0.37);
    t.run(0.3);
    s.def.squash(game, s);
    t.run(0.2);
    return { ok: s.state.broken, broken: s.state.broken };
  } },
  { name: 'a tap tips it over away from the finger', fn: () => {
    const { game } = window.kcl;
    t.reset();
    const s = game.add('saltshaker', 0, -0.37);
    t.run(0.3);
    s.def.poke(game, s, s.parts[0], { x: -0.1, y: -0.5 });
    t.run(1.5);
    return { ok: s.parts[0].body.rotation() > 1.2 && !s.state.broken, a: s.parts[0].body.rotation() };
  } },
  { name: 'broken, a snapshot keeps just the cap', fn: () => {
    const { game } = window.kcl;
    t.reset();
    const s = game.add('saltshaker', 0, -0.37);
    t.run(0.3);
    s.def.squash(game, s);
    t.run(1);
    game.load(JSON.parse(JSON.stringify(game.save())));
    const s2 = [...game.entities.values()].find((e) => e.def.kind === 'saltshaker');
    t.run(1);
    return { ok: !!s2 && s2.state.broken && s2.parts[0].body.numColliders() === 1 && t.sane() === true };
  } },
];
