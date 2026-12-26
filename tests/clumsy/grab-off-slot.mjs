export default {
  name: 'grab-off-slot',
  idea: 'build mode: a finger lands 10 to 34 px right of a slot (up to 30 px right of the column) and drags into the room: it takes the slot\'s object, no line drawn',
  build: true,
  setup: () => {
    const c = window.kcl.column;
    c.slots = [{ kind: 'book', n: 1 }, { kind: 'egg', n: 1 }, { kind: 'candle', n: 1 }, { kind: 'marble', n: 3 }, null];
    c.set(0, c.slots[0]);
    S.i = Math.floor(window.R() * 4);
  },
  async play(p) {
    await p.sleep(300);
    const i = await p.at(() => S.i), box = await p.page.locator('.slot').nth(i).boundingBox(), col = await p.page.locator('.column').boundingBox();
    const x = box.x + box.width + 10 + p.r() * (col.x + col.width + 30 - box.x - box.width - 10), y = box.y + box.height / 2 + p.r.pm(box.height * 0.45);
    await p.dragFromScreen(x, y, { x: 1, y: -1.5 });
  },
  goal: () => !window.kcl.column.slots[S.i] && [...window.kcl.game.entities.values()].some((e) => e.def.kind !== 'stroke')
    && ![...window.kcl.game.entities.values()].some((e) => e.def.kind === 'stroke'),
};
