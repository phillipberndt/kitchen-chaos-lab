// Microwave: the door, the switch, what heating does to what is inside, metal, the ding.
const setup = (kind, state = {}, at = { x: -0.3, y: -0.75 }) => {
  const { game } = window.kcl;
  t.reset();
  const mw = game.add('microwave', 0, -0.66);
  t.run(0.3);
  const it = kind ? game.add(kind, at.x, at.y, state) : null;
  t.run(0.5);
  return { game, mw, it };
};
const tapDoor = (game, mw) => mw.def.poke(game, mw, mw.parts[1], mw.parts[1].body.translation());
const tapSwitch = (game, mw) => mw.def.poke(game, mw, mw.parts[0], game.localToWorld(mw.parts[0], { x: 0.7, y: 0.2 }));
const doorAngle = (mw) => mw.parts[1].body.rotation() - mw.parts[0].body.rotation();
const start = (game, mw) => { tapDoor(game, mw); t.run(0.5); tapSwitch(game, mw); };
const count = (game, kind) => [...game.entities.values()].filter((e) => e.def.kind === kind).length;
/** A check that runs in the page with the helpers above. */
const f = (fn) => new Function(`const setup = ${setup}, tapDoor = ${tapDoor}, tapSwitch = ${tapSwitch}, doorAngle = ${doorAngle}, start = ${start}, count = ${count}; return (${fn})();`);

export const checks = [
  { name: 'it opens and shuts its door on a tap; the switch will not go on with the door open', fn: f(() => {
    const { game, mw } = setup();
    const open = doorAngle(mw);
    tapSwitch(game, mw);
    const refused = !mw.state.on;
    tapDoor(game, mw);
    t.run(0.5);
    const shut = doorAngle(mw);
    tapSwitch(game, mw);
    return { ok: open < -1.4 && refused && Math.abs(shut) < 0.05 && mw.state.on, open, refused, shut, on: mw.state.on };
  }) },
  { name: 'running, it pops a popcorn bag; done, it dings, switches off and the door opens', fn: f(() => {
    const { game, mw, it } = setup('popcornbag');
    start(game, mw);
    t.run(3);
    const popped = it.removed && count(game, 'popcorn') >= 10, stillOn = mw.state.on;
    t.run(3);
    return { ok: popped && stillOn && !mw.state.on && mw.state.open && doorAngle(mw) < -1.4, popped, stillOn, on: mw.state.on, door: doorAngle(mw) };
  }) },
  { name: 'a raw egg bursts, then fries; ice melts away', fn: f(() => {
    const a = setup('egg');
    start(a.game, a.mw);
    t.run(4.5);
    const egg = { broken: a.it.state.broken, fried: a.it.state.fried };
    const b = setup('ice');
    start(b.game, b.mw);
    t.run(4.5);
    return { ok: egg.broken && egg.fried && b.it.removed, egg, ice: b.it.removed };
  }) },
  { name: 'a closed soda bottle blows its cap, a balloon bursts', fn: f(() => {
    const a = setup('soda', {}, { x: -0.3, y: -0.9 });
    a.mw.def.catchRelease(a.game, a.mw, a.it);
    t.run(0.5);
    start(a.game, a.mw);
    t.run(4.5);
    const soda = a.it.state.open;
    const b = setup('balloon', {}, { x: -0.3, y: -0.9 });
    b.mw.def.catchRelease(b.game, b.mw, b.it);
    t.run(0.3);
    start(b.game, b.mw);
    t.run(2);
    return { ok: soda === true && b.it.removed, soda, balloon: b.it.removed };
  }) },
  { name: 'metal inside sparks and trips it off without a ding; opening the door stops it', fn: f(() => {
    const a = setup('keys');
    start(a.game, a.mw);
    t.run(1.5);
    const tripped = !a.mw.state.on && !a.mw.state.open;
    const b = setup('popcornbag');
    start(b.game, b.mw);
    t.run(0.2);
    tapDoor(b.game, b.mw);
    t.run(3);
    return { ok: tripped && !b.mw.state.on && !b.it.removed, tripped, on: b.mw.state.on, puff: b.it.state.puff };
  }) },
  { name: 'its ding sets off a clapper, which switches on a fan; a click flips its switch', fn: f(() => {
    const { game, mw } = setup();
    const clapper = game.add('clapper', 2.6, -0.25);
    const fan = game.add('fan', 4, -0.35, { on: false });
    t.run(0.3);
    start(game, mw);
    t.run(5.5);
    const fanOn = fan.state.on;
    tapDoor(game, mw);
    t.run(0.5);
    mw.rt.byClick = true;
    mw.def.poke(game, mw, mw.parts[0], mw.parts[0].body.translation());
    mw.rt.byClick = false;
    return { ok: fanOn && mw.state.on && !mw.state.open && t.sane() === true, fanOn, on: mw.state.on, clapper: clapper.state.deaf };
  }) },
  { name: 'its door swinging open knocks over a domino standing at it', fn: f(() => {
    const { game } = window.kcl;
    t.reset();
    const mw = game.add('microwave', 0, -0.66, { open: false });
    const d = game.add('domino', -1.35, -0.4);
    t.run(0.5);
    tapDoor(game, mw);
    t.run(1.5);
    const a = d.parts[0].body.rotation();
    return { ok: Math.abs(Math.abs(a) - Math.PI / 2) < 0.2, a };
  }) },
];
