export default {
  name: 'hammer-mirror',
  idea: 'build mode: let go of the hammer high above the mirror; it waits there head down, and on play it falls and smashes the glass',
  build: true,
  setup: () => {
    const { game: g } = window.kcl;
    S.hammer = g.add('hammer', 2.6, -0.2);
    S.mirror = g.add('mirror', 0.3, -0.5);
  },
  async play(p) {
    await p.sleep(300);
    await p.drag(await p.at(() => S.hammer.parts[0].body.translation()), await p.at(() => { const t = S.mirror.parts[0].body.translation(); return { x: t.x, y: t.y - 2.2 }; }), { dropErr: 0.2 });
    await p.expect('hammer waiting above the mirror', () => S.hammer.parts[0].body.translation().y < -1.5);
    await p.play();
    await p.wait(2000);
  },
  goal: () => !!S.mirror.state.broken,
};
