export default {
  name: 'extinguisher-candles',
  idea: 'slide the fire extinguisher lying on the floor towards two candles, horn first, and tap it: the jet puts both out and the canister scoots off backwards',
  setup: () => {
    const g = window.kcl.game;
    S.candles = [-2.6, -3.3].map((x) => g.add('candle', x, -0.5));
    S.ext = g.add('extinguisher', 2.4, -0.3);
    S.ext.parts[0].body.setRotation(-Math.PI / 2, true); // horn to the left
  },
  async play(p) {
    await p.wait(800);
    const from = await p.at(() => S.ext.parts[0].body.translation());
    await p.drag(from, { x: -0.6, y: from.y - 0.2 });
    await p.wait(800);
    await p.expect('still aimed at the candles', () => Math.abs(S.ext.parts[0].body.rotation() + Math.PI / 2) < 0.5);
    await p.tap(await p.at(() => S.ext.parts[0].body.translation()));
    await p.wait(400);
    await p.expect('spraying', () => S.ext.state.spray > 0 || S.ext.state.charges < 3);
    await p.wait(2500);
  },
  goal: () => S.candles.every((c) => !c.state.lit),
};
