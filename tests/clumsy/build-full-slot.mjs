export default {
  name: 'build-full-slot',
  idea: 'build mode: a toaster from the room dropped on a full slot is put away: gone from the room, the slot keeps its egg',
  build: true,
  setup: () => {
    const c = window.kcl.column, g = window.kcl.game;
    c.slots = [{ kind: 'book', n: 1 }, { kind: 'egg', n: 1 }, { kind: 'candle', n: 1 }, { kind: 'fan', n: 1 }, { kind: 'marble', n: 3 }];
    c.set(0, c.slots[0]);
    S.toaster = g.add('toaster', 0.5, -0.56);
    S.i = 1 + Math.floor(window.R() * 3);
  },
  async play(p) {
    await p.sleep(300);
    await p.toSlot(await p.at(() => S.toaster.parts[0].body.translation()), await p.at(() => S.i));
  },
  goal: () => S.toaster.removed && window.kcl.game.entities.size === 0
    && window.kcl.column.slots.map((s) => s.kind).join() === 'book,egg,candle,fan,marble',
};
