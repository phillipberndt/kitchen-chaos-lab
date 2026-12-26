export default {
  name: 'car-trampoline',
  idea: 'drop the toy car onto the trampoline: it does a flip and lands on its wheels',
  setup: () => {
    const g = window.kcl.game;
    S.tramp = g.add('trampoline', 0.8, -0.25);
    S.car = g.add('toycar', -2.4, -0.25);
  },
  async play(p) {
    await p.wait(800);
    const t = await p.at(() => S.tramp.parts[0].body.translation());
    await p.at(() => {
      window.__spin = 0; window.__last = S.car.parts[0].body.rotation();
      window.__iv = setInterval(() => { const a = S.car.parts[0].body.rotation(), d = a - window.__last; window.__spin += Math.atan2(Math.sin(d), Math.cos(d)); window.__last = a; }, 16);
    });
    await p.drag(await p.at(() => S.car.parts[0].body.translation()), { x: t.x, y: t.y - 2 });
    await p.wait(4500);
    await p.log('spin', () => +window.__spin.toFixed(2));
    await p.expect('flipped', () => Math.abs(window.__spin) > 5);
  },
  goal: () => { clearInterval(window.__iv); const a = S.car.parts[0].body.rotation(); return Math.abs(Math.atan2(Math.sin(a), Math.cos(a))) < 0.2; },
};
