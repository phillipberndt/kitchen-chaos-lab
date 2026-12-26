export default {
  name: 'teddy-bulb',
  idea: 'build mode: set the teddy bear under a light bulb hanging high in the air, play: the bulb drops onto the soft bear and stays whole, while one dropping as high beside it onto the floor shatters',
  build: true,
  setup: () => {
    const g = window.kcl.game;
    S.bear = g.add('teddy', 2.4, -0.34);
    S.bulb = g.add('bulb', 0, -2.8);
    S.floor = g.add('bulb', -2.4, -2.8);
  },
  async play(p) {
    await p.sleep(300);
    await p.drag(await p.at(() => S.bear.parts[0].body.translation()), { x: 0, y: -0.8 }, { dropErr: 0.25 });
    await p.expect('bear under the bulb', () => Math.abs(S.bear.parts[0].body.translation().x) < 0.4);
    await p.play();
    await p.wait(2000);
    await p.log('bulb', () => [!!S.bulb.removed, S.bulb.rt.cushioned !== undefined]);
  },
  goal: () => !S.bulb.removed && S.bulb.rt.cushioned !== undefined && !!S.floor.removed,
};
