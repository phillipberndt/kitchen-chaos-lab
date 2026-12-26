export default {
  name: 'mirror-car',
  idea: 'a flashlight tacked up shines down at the floor; put the mirror under it and tap it to swivel the glass: the beam turns the corner along the floor, the solar car drives in it and knocks the domino over',
  build: true,
  setup: () => {
    const g = window.kcl.game;
    S.light = g.add('flashlight', -0.5, -2.4);
    S.light.parts[0].body.setRotation(Math.PI / 2, true); // head down
    g.refresh();
    g.addPin({ x: -0.5, y: -2.65 }); g.addPin({ x: -0.5, y: -2.25 });
    S.mirror = g.add('mirror', 3, -0.5, { tilt: 0 });
    S.car = g.add('solarcar', 0.9, -0.3);
    S.domino = g.add('domino', 3.4, -0.4);
  },
  async play(p) {
    await p.sleep(300);
    await p.drag(await p.at(() => S.mirror.parts[0].body.translation()), { x: -0.5, y: -0.5 });
    await p.sleep(300);
    await p.expect('mirror under the beam', () => Math.abs(S.mirror.parts[0].body.translation().x + 0.5) < 0.6);
    await p.tap(await p.at(() => S.mirror.parts[0].body.translation()));
    await p.sleep(200);
    await p.expect('glass swivelled to \\', () => Math.abs(S.mirror.state.tilt - Math.PI / 4) < 0.01);
    await p.play();
    await p.wait(300);
    await p.expect('car in the reflected light', () => window.kcl.lightAt(window.kcl.game, S.car.parts[0].body.translation(), S.car) > 0.08);
    await p.wait(3500);
  },
  goal: () => Math.abs(Math.sin(S.domino.parts[0].body.rotation())) > 0.5,
};
