export default {
  name: 'tap-toaster-boil',
  idea: 'build mode: push the toaster lever down and hang the kitchen tap over it, play: water runs into the slots and puddles there, tap the tap off, and the hot toaster boils the puddle off in steam',
  build: true,
  setup: () => {
    const g = window.kcl.game;
    S.toaster = g.add('toaster', -0.4, -0.56);
    S.tap = g.add('tap', 2.4, -3.2);
    // The water in the toaster's slots.
    window.inSlot = () => window.kcl.game.fluid.count(0, S.toaster.parts[0], { x: 0, y: -0.35, hx: 0.5, hy: 0.25 });
  },
  async play(p) {
    await p.sleep(300);
    await p.tap(await p.at(() => S.toaster.parts.find((q) => q.tag === 'lever').body.translation()));
    await p.expect('lever down', () => S.toaster.state.press > 0);
    const t = await p.at(() => S.toaster.parts[0].body.translation());
    // The tap's middle is left of its spout.
    await p.drag(await p.at(() => S.tap.parts[0].body.translation()), { x: t.x - 0.28, y: t.y - 2 });
    await p.expect('tap over the toaster', () => { const a = S.tap.parts[0].body.translation(), b = S.toaster.parts[0].body.translation(); return Math.abs(a.x + 0.275 - b.x) < 0.45 && a.y < b.y - 1; });
    await p.play();
    await p.wait(1000);
    await p.tap(await p.at(() => S.tap.parts[0].body.translation()));
    await p.expect('tap off', () => !S.tap.state.on);
    await p.expect('a puddle in the toaster', () => (window.peak = window.inSlot()) > 25);
    await p.wait(4500);
  },
  goal: () => window.inSlot() < window.peak * 0.25,
};
