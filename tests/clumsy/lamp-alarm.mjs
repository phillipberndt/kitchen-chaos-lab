export default {
  name: 'lamp-alarm',
  idea: 'switch on a desk lamp that points the wrong way and bend its shade over the alarm clock: the heat sets the clock off',
  setup: () => {
    const g = window.kcl.game;
    // Arm leaning back, shade aimed up and to the left at nothing.
    S.lamp = g.add('lamp', -1.0, -0.1, { pose: [-0.4, -1.6, 1.5], on: false });
    S.clock = g.add('alarmclock', 0.0, -0.36);
    window.__rang = false;
  },
  async play(p) {
    await p.wait(800);
    await p.tap(await p.at(() => S.lamp.parts[0].body.translation()));
    await p.wait(300);
    await p.expect('switched on', () => !!S.lamp.state.on);
    await p.at(() => { window.__iv = setInterval(() => { if (S.clock.state.ring > 0) window.__rang = true; }, 50); });
    const c = await p.at(() => S.clock.parts[0].body.translation());
    await p.drag(await p.at(() => S.lamp.parts[3].body.translation()), { x: c.x, y: c.y - 1.15 });
    await p.wait(500);
    await p.expect('light on the clock', () => {
      const h = S.lamp.parts[3].body, c = S.clock.parts[0].body.translation();
      return Math.abs(h.translation().x - c.x) < 0.6 && Math.cos(h.rotation()) > 0.8;
    });
    await p.wait(5000);
  },
  goal: () => window.__rang,
};
