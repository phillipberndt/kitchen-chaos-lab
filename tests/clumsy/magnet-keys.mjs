export default {
  name: 'magnet-keys',
  idea: 'pick up the magnet, hold it over the keys so they jump up to it, then carry both off to the left',
  setup: () => {
    const g = window.kcl.game;
    S.magnet = g.add('magnet', -1.8, -0.45);
    S.keys = g.add('keys', 1.6, -0.3);
  },
  async play(p) {
    await p.wait(800);
    const k = await p.at(() => S.keys.parts[0].body.translation());
    // Grab the magnet anywhere and bring it to about a hand above the keys.
    await p.drag(await p.at(() => S.magnet.parts[0].body.translation()), { x: k.x, y: k.y - 1.1 });
    await p.log('released', () => { const b = S.magnet.parts[0].body, t = b.translation(), v = b.linvel(); return [+t.x.toFixed(2), +t.y.toFixed(2), +v.x.toFixed(1), +v.y.toFixed(1), +b.angvel().toFixed(1), S.magnet.state.stuck.length]; });
    await p.wait(600);
    await p.expect('keys stuck', () => S.magnet.state.stuck.some((s) => s.e === S.keys.id));
    await p.log('magnet', () => { const t = S.magnet.parts[0].body.translation(); return [+t.x.toFixed(2), +t.y.toFixed(2), +S.magnet.parts[0].body.rotation().toFixed(2)]; });
    await p.drag(await p.at(() => S.magnet.parts[0].body.translation()), { x: -2, y: -1.5 });
    await p.log('magnet', () => { const t = S.magnet.parts[0].body.translation(); return [+t.x.toFixed(2), +t.y.toFixed(2), S.magnet.state.stuck.length]; });
    await p.wait(800);
  },
  goal: () => S.magnet.state.stuck.some((s) => s.e === S.keys.id) && S.keys.parts[0].body.translation().x < 0,
};
