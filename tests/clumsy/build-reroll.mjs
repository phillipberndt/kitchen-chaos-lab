export default {
  name: 'build-reroll',
  idea: 'build mode: take one thing out, then press the reroll button under the slots: ten new, different things fill the column (all ten fit on a phone held upright), the room keeps what is in it',
  build: true,
  setup: () => {
    const c = window.kcl.column;
    c.slots = [{ kind: 'toaster', n: 1 }, { kind: 'egg', n: 1 }, { kind: 'fan', n: 1 }, { kind: 'candle', n: 1 }, { kind: 'book', n: 1 }];
    c.set(0, c.slots[0]);
  },
  async play(p) {
    await p.sleep(300);
    await p.fromSlot(3, { x: 0.5, y: -1 });
    await p.at(() => { S.before = window.kcl.column.slots.map((s) => s && s.kind).join(); });
    await p.button('.reroll');
    await p.log('slots', () => window.kcl.column.slots.map((s) => s && s.kind + s.n).join());
  },
  goal: () => {
    const s = window.kcl.column.slots, kinds = s.map((q) => q && q.kind);
    return s.every((q) => q) && s.length === 10 && new Set(kinds).size === 10 && window.kcl.column.shown === 10 && kinds.join() !== S.before && [...window.kcl.game.entities.values()].map((e) => e.def.kind).join() === 'candle'
      && [...document.querySelectorAll('.slot:not(.off) img')].length === 10;
  },
};
