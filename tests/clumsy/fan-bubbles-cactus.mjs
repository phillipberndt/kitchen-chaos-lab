export default {
  name: 'fan-bubbles-cactus',
  idea: 'take the bubble wand off the shelf and stand it in front of the running fan: bubbles stream out of its ring and pop on the cactus downwind',
  setup: () => {
    const g = window.kcl.game;
    S.fan = g.add('fan', 2, -0.35);
    window.kcl.makeStroke(g, [{ x: 2.3, y: -2.2 }, { x: 3.6, y: -2.2 }]);
    S.wand = g.add('bubblewand', 3, -2.85);
    S.cactus = g.add('cactus', -1.6, -0.6);
    // Counts the bubbles that start popping at the cactus, every frame.
    S.popped = new Set();
    const watch = () => {
      const c = S.cactus.parts[0].body.translation();
      for (const b of S.wand.rt.bubbles) if (b.pop > 0 && Math.abs(b.x - c.x) < 0.55 + b.r && Math.abs(b.y - c.y) < 0.75 + b.r) S.popped.add(b);
      requestAnimationFrame(watch);
    };
    requestAnimationFrame(watch);
  },
  async play(p) {
    await p.wait(600);
    await p.drag(await p.at(() => S.wand.parts[0].body.translation()), { x: 0.8, y: -0.8 });
    await p.wait(1500);
    await p.expect('bubbles', () => S.wand.rt.bubbles.length >= 3);
    await p.wait(3000);
  },
  goal: () => S.popped.size >= 3,
};
