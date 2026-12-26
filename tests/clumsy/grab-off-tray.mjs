export default {
  name: 'grab-off-tray',
  idea: 'build mode: a finger lands 10 to 30 px above the tack tray and drags onto loose cardboard: it pins it there, no line drawn',
  build: true,
  setup: () => {
    const { game, makeStroke, setLoose } = window.kcl;
    S.card = makeStroke(game, [{ x: -1, y: -2 }, { x: 1, y: -2 }]);
    setLoose(game, S.card, true);
    game.addPin({ x: -0.9, y: -2 });
  },
  async play(p) {
    await p.sleep(300);
    const box = await p.page.locator('.pin-tray').boundingBox();
    const x = box.x + box.width / 2 + p.r.pm(box.width * 0.6), y = box.y - 10 - p.r() * 20;
    await p.dragFromScreen(x, y, { x: 0.6, y: -2 }, 0, { dropErr: 0.1 });
    await p.sleep(300);
  },
  goal: () => window.kcl.game.pins.length === 2 && [...window.kcl.game.entities.values()].filter((e) => e.def.kind === 'stroke').length === 1,
};
