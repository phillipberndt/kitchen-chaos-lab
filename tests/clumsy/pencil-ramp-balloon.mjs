export default {
  name: 'pencil-ramp-balloon',
  idea: 'draw a ramp down to the floor and let go of the pencil over its top: it lies down along it point first, rolls down slowly and its point pops the balloon at the foot',
  setup: () => {
    const g = window.kcl.game;
    S.pencil = g.add('pencil', 2.6, -0.13);
    S.balloon = g.add('balloon', 1.0, -0.4);
  },
  async play(p) {
    await p.wait(600);
    await p.draw([{ x: -3, y: -2.2 }, { x: -1.5, y: -1.2 }, { x: 0, y: -0.25 }]);
    await p.expect('ramp drawn', () => [...window.kcl.game.entities.values()].some((e) => e.def.kind === 'stroke'));
    await p.drag(await p.at(() => S.pencil.parts[0].body.translation()), { x: -2.0, y: -2.4 });
    await p.wait(300);
    await p.expect('lying along the ramp, point downhill', () => { const a = S.pencil.parts[0].body.rotation(); return Math.cos(a) > 0.3 && Math.sin(a) > 0.1; });
    await p.wait(4000);
  },
  goal: () => !!S.balloon.removed,
};
