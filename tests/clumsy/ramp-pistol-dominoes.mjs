export default {
  name: 'ramp-pistol-dominoes',
  idea: 'build mode: set the water pistol down at the foot of a ramp, nozzle towards a domino row; play and let the marble go: it rolls into the pistol\'s grip, which squirts and the jet knocks the row over',
  build: true,
  setup: () => {
    const { game: g, makeStroke } = window.kcl;
    makeStroke(g, [{ x: -3.4, y: -1.7 }, { x: -1.7, y: -0.06 }]);
    S.marble = g.add('marble', -3.1, -2.1);
    S.row = [0.3, 0.85, 1.4, 1.95].map((x) => g.add('domino', x, -0.41));
    S.gun = g.add('waterpistol', 1.2, -1.6);
    makeStroke(g, [{ x: 0.5, y: -1.3 }, { x: 2.2, y: -1.3 }]);
    g.refresh();
  },
  async play(p) {
    await p.wait(400);
    await p.drag(await p.at(() => S.gun.parts[0].body.translation()), { x: -1.1, y: -0.4 });
    await p.expect('pistol on the floor between ramp and row, facing the row', () => { const t = S.gun.parts[0].body.translation(); return t.y > -0.4 && t.x > -1.6 && t.x < -0.3 && Math.abs(S.gun.parts[0].body.rotation()) < 0.1; });
    await p.play();
    await p.wait(2000);
    await p.expect('squirted', () => S.gun.state.water < 200);
    await p.wait(2500);
  },
  goal: () => Math.abs(Math.sin(S.row[3].parts[0].body.rotation())) > 0.4,
};
