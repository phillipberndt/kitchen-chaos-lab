export default {
  name: 'cradle-lift',
  idea: 'pull the left ball of the Newton\'s cradle out and up and let go: the right ball swings out and knocks over a domino row',
  setup: () => {
    const g = window.kcl.game;
    S.c = g.add('cradle', -0.6 + window.R() * 0.3, -0.65);
    const x0 = S.c.parts[0].body.translation().x + 1.0;
    S.ds = [0, 1, 2, 3].map((i) => g.add('domino', x0 + i * 0.5, -0.4));
  },
  async play(p) {
    await p.wait(600);
    const b = await p.at(() => S.c.parts[1].body.translation());
    await p.drag(b, { x: b.x - 0.75, y: b.y - 0.6 }, { dropErr: 0.2 });
    await p.log('ball at release', () => { const l = window.kcl.game.worldToLocal(S.c.parts[0], S.c.parts[1].body.translation()); return [+l.x.toFixed(2), +l.y.toFixed(2)]; });
    await p.at(() => { window.__far = 0; window.__iv = setInterval(() => { window.__far = Math.max(window.__far, window.kcl.game.worldToLocal(S.c.parts[0], S.c.parts[5].body.translation()).x); }, 20); });
    await p.wait(2500);
    await p.log('far ball reached', () => +window.__far.toFixed(2));
    await p.log('fell', () => S.ds.map((d) => +d.parts[0].body.rotation().toFixed(1)));
  },
  goal: () => S.ds.filter((d) => Math.abs(Math.sin(d.parts[0].body.rotation())) > 0.5).length >= 3,
};
