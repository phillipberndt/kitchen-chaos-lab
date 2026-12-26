export default {
  name: 'kite-blower-teacup',
  idea: 'build mode: the kite hangs over a leaf blower pointing up, its string end dangling over a teacup; drop the string end on the cup to tie it on, play: the jet flies the kite up and it lifts the teacup off the floor',
  build: true,
  setup: () => {
    const g = window.kcl.game;
    S.blower = g.add('leafblower', -0.6, -0.77);
    S.blower.parts[0].body.setRotation(Math.PI / 2, true);
    S.cup = g.add('teacup', 1.8, -0.25);
    S.kite = g.add('kite', -0.66, -3.15);
    // Its string runs straight from the kite down to just above the cup.
    const a = g.localToWorld(S.kite.parts[0], { x: 0, y: 0.6 }), b = { x: 1.8, y: -1.05 }, n = S.kite.parts.length - 1;
    const ang = Math.atan2(b.y - a.y, b.x - a.x);
    for (let i = 1; i <= n; i++) {
      const k = (i - 0.5) / n;
      S.kite.parts[i].body.setTranslation({ x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k }, true);
      S.kite.parts[i].body.setRotation(ang, true);
    }
    g.refresh();
  },
  async play(p) {
    await p.sleep(300);
    const end = await p.at(() => S.kite.parts[S.kite.parts.length - 1].body.translation());
    await p.drag(end, await p.at(() => window.kcl.game.localToWorld(S.cup.parts[0], { x: 0, y: -0.15 })), { dropErr: 0.2 });
    await p.expect('string tied to the cup', () => S.kite.state.tie?.e === S.cup.id);
    await p.play();
    await p.wait(3000);
    await p.expect('kite flying', () => S.kite.parts[0].body.translation().y < -3);
    await p.wait(1000);
  },
  goal: () => !S.cup.removed && S.cup.parts[0].body.translation().y < -1.2,
};
