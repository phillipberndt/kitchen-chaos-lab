export default {
  name: 'teddy-seesaw-marble',
  idea: 'put the marble on the low end of the seesaw, then carry the teddy bear by its head high over the raised end and let go: all of it drops onto that end and the marble flies up',
  setup: () => {
    const g = window.kcl.game;
    S.seesaw = g.add('seesaw', 0.2, -0.25);
    S.marble = g.add('marble', -1.6, -0.2);
    S.bear = g.add('teddy', 2.4, -0.34);
  },
  async play(p) {
    await p.wait(800);
    const low = await p.at(() => window.kcl.game.localToWorld(S.seesaw.parts[0], { x: -0.6, y: -0.55 }));
    await p.drag(await p.at(() => S.marble.parts[0].body.translation()), { x: low.x, y: low.y - 0.4 });
    await p.wait(1200);
    await p.expect('marble on the low end', () => { const l = window.kcl.game.worldToLocal(S.seesaw.parts[1], S.marble.parts[0].body.translation()); return l.x < -0.25 && l.x > -0.95 && l.y > -0.5 && l.y < 0; });
    await p.at(() => { window.__y0 = S.marble.parts[0].body.translation().y; window.__minY = Infinity; window.__iv = setInterval(() => { window.__minY = Math.min(window.__minY, S.marble.parts[0].body.translation().y); }, 30); });
    const high = await p.at(() => window.kcl.game.localToWorld(S.seesaw.parts[0], { x: 0.6, y: -3.2 }));
    await p.drag(await p.at(() => S.bear.parts.find((q) => q.tag === 'head').body.translation()), high);
    await p.wait(600);
    await p.expect('seesaw tipped', () => S.seesaw.parts[1].body.rotation() > 0.2);
    await p.wait(1200);
    await p.log('rise', () => +(window.__y0 - window.__minY).toFixed(2));
  },
  goal: () => window.__y0 - window.__minY > 1.5,
};
