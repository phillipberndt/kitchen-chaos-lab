// Yo-yo checks: spins down its string and back up, swings, ties on, burns through.
export const checks = [
  { name: 'hanging from a tack it runs down and climbs back up a few times, each less high, then hangs at the bottom spinning', fn: () => {
    const { game } = window.kcl;
    t.reset();
    const y = game.add('yoyo', 0, -3);
    game.pinAt(y, y.parts[1], { x: 0, y: 0 }, y.parts[1].body.translation());
    const tops = [];
    let last = y.state.vs, bottom = 0;
    for (let i = 0; i < 60 * 5; i++) {
      game.step();
      if (last < 0 && y.state.vs >= 0) tops.push(y.state.len);
      if (y.state.len > 2.35) bottom++;
      last = y.state.vs;
    }
    const spin = Math.abs(y.parts[0].body.angvel()), hang = t.pos(y).y;
    return { ok: tops.length >= 3 && tops.every((l, i) => i === 0 || l > tops[i - 1]) && tops[0] < 1.6 && y.state.len > 2.35 && y.state.vs === 0 && spin > 3 && hang > -1 && t.sane() === true, tops, spin, hang };
  } },
  { name: 'pulled out sideways from its tack and let go, it swings down and knocks over a domino', fn: () => {
    const { game } = window.kcl;
    t.reset();
    const y = game.add('yoyo', 0, -2.64);
    game.pinAt(y, y.parts[1], { x: 0, y: 0 }, y.parts[1].body.translation());
    const d = game.add('domino', 0.45, -0.4);
    game.held = y.parts[0];
    y.parts[0].body.setTranslation({ x: -1.6, y: -2.2 }, true);
    game.step();
    game.held = null;
    const paid = y.state.len;
    t.run(2);
    return { ok: paid > 1.6 && Math.abs(d.parts[0].body.rotation()) > 1.2 && t.sane() === true, paid, dominoA: d.parts[0].body.rotation() };
  } },
  { name: 'paused, its spool taken from its tack comes out alone and the string pays out to it once it goes on', fn: () => {
    const { game } = window.kcl;
    t.reset();
    const y = game.add('yoyo', 0, -3);
    game.pinAt(y, y.parts[1], { x: 0, y: 0 }, y.parts[1].body.translation());
    t.run(4);
    const [spool] = y.parts, a = t.pos(y, 1), len0 = y.state.len;
    y.def.grabbed(game, y, spool);
    const alone = y.def.dragsAlone(game, y, spool);
    spool.body.setTranslation({ x: a.x - 2, y: a.y + 0.5 }, true);
    game.world.propagateModifiedBodyPositionsToColliders();
    t.run(0.02);
    const paid = y.state.len;
    return { ok: alone && Math.abs(len0 - 2.06) > 0.2 && Math.abs(paid - Math.hypot(2, 0.5)) < 0.05 && Math.hypot(t.pos(y, 1).x - a.x, t.pos(y, 1).y - a.y) < 0.01, alone, len0, paid };
  } },
  { name: 'its loop let go on a plunger on the wall ties on and it yo-yos from there; grabbing the loop unties it', fn: () => {
    const { game, makeStroke } = window.kcl;
    t.reset();
    makeStroke(game, [{ x: 2, y: -6 }, { x: 2, y: -0.1 }]);
    const p = game.add('plunger', 1.2, -4.3);
    p.parts[0].body.setRotation(-Math.PI / 2, true);
    game.held = p.parts[0]; game.step(); game.held = null; game.step();
    const y = game.add('yoyo', 0, 0);
    const at = game.localToWorld(p.parts[0], { x: 0, y: -0.3 });
    for (const [i, q] of y.parts.entries()) q.body.setTranslation({ x: at.x, y: at.y + (i ? 0 : 0.36) }, true);
    game.held = y.parts[1]; game.step(); game.held = null; game.step();
    const tied = y.state.tie?.e === p.id;
    t.run(1.5);
    const ran = y.state.len > 1, low = t.pos(y).y;
    game.held = y.parts[1]; game.step(); game.held = null;
    const untied = !y.state.tie;
    return { ok: tied && ran && low > -3.6 && p.state.glue.length === 1 && untied && t.sane() === true, tied, ran, low, untied };
  } },
  { name: 'tied on and part paid out, it survives a snapshot', fn: () => {
    const { game } = window.kcl;
    t.reset();
    const box = game.add('book', 0, -0.2);
    const y = game.add('yoyo', 0, -1.2);
    game.held = y.parts[1]; y.parts[1].body.setTranslation({ x: 0.1, y: -0.45 }, true); game.step(); game.held = null; game.step();
    y.state.len = 1.3;
    const snap = JSON.parse(JSON.stringify(game.save()));
    game.load(snap);
    const y2 = [...game.entities.values()].find((e) => e.def.kind === 'yoyo');
    t.run(0.5);
    return { ok: y2.state.tie?.e === box.id && !!y2.rt.tieJoint && y2.state.len === 1.3 && !!y2.rt.joint, tie: y2.state.tie, len: y2.state.len };
  } },
  { name: 'a tap on one hanging at the bottom tugs it back up', fn: () => {
    const { game } = window.kcl;
    t.reset();
    const y = game.add('yoyo', 0, -3.5);
    game.pinAt(y, y.parts[1], { x: 0, y: 0 }, y.parts[1].body.translation());
    t.run(5);
    const was = y.state.len;
    y.def.poke(game, y, y.parts[0], t.pos(y));
    let least = was;
    for (let i = 0; i < 60; i++) { game.step(); least = Math.min(least, y.state.len); }
    return { ok: was > 2.35 && least < 0.6, was, least };
  } },
  { name: 'a candle under its string burns it through and it drops', fn: () => {
    const { game } = window.kcl;
    t.reset();
    // Strung across above the candle, between two tacks.
    const y = game.add('yoyo', -1, -1.24);
    game.pinAt(y, y.parts[1], { x: 0, y: 0 }, y.parts[1].body.translation());
    game.held = y.parts[0];
    y.parts[0].body.setTranslation({ x: 1, y: -1.6 }, true);
    game.step();
    game.held = null;
    const spoolPin = game.pinAt(y, y.parts[0], { x: 0, y: 0 }, y.parts[0].body.translation());
    game.add('candle', 0, -0.5);
    t.run(3);
    game.removePin(spoolPin);
    t.run(1.5);
    return { ok: y.state.cut && t.pos(y).y > -0.4 && t.sane() === true, cut: y.state.cut, y: t.pos(y).y };
  } },
  { name: 'rolled along the floor away from its loop it pays its string out', fn: () => {
    const { game } = window.kcl;
    t.reset();
    const y = game.add('yoyo', 0, -0.27);
    t.run(0.5);
    y.parts[0].body.setAngvel(30, true);
    t.run(1.5);
    const d = Math.hypot(t.pos(y).x - t.pos(y, 1).x, t.pos(y).y - t.pos(y, 1).y);
    return { ok: t.pos(y).x > 1 && y.state.len > 1 && Math.abs(d - y.state.len) < 0.1 && t.sane() === true, x: t.pos(y).x, len: y.state.len, d };
  } },
  { name: 'hanging by its loop, a finger on the top of the spool takes the spool, one on the loop the loop', fn: () => {
    const { game } = window.kcl;
    t.reset();
    const y = game.add('yoyo', 0, -2.5);
    game.pinAt(y, y.parts[1], { x: 0, y: 0 }, { ...y.parts[1].body.translation() });
    game.refresh();
    const s = t.pos(y, 0), l = t.pos(y, 1), top = { x: s.x, y: s.y - 0.18 };
    const a = game.partAt(top, 0.5)?.part, b = game.partAt({ x: l.x + 0.05, y: l.y }, 0.5)?.part;
    return { ok: a === y.parts[0] && b === y.parts[1], spool: a === y.parts[0], loop: b === y.parts[1] };
  } },
];
