export default {
  name: 'build-refill',
  idea: 'build mode: take the egg out of the column; a few seconds later a new object, one no other slot holds, pops into the emptied slot and can be taken too',
  build: true,
  setup: () => {
    const c = window.kcl.column;
    c.slots = [{ kind: 'book', n: 1 }, { kind: 'egg', n: 1 }, { kind: 'candle', n: 1 }, { kind: 'fan', n: 1 }, { kind: 'marble', n: 3 }];
    c.set(0, c.slots[0]);
  },
  async play(p) {
    await p.sleep(300);
    await p.fromSlot(1, { x: 0.5, y: -1 });
    await p.expect('egg in the room, slot empty', () => !window.kcl.column.slots[1] && [...window.kcl.game.entities.values()].some((e) => e.def.kind === 'egg'));
    await p.sleep(3300);
    await p.expect('slot refilled with a new kind', () => { const s = window.kcl.column.slots; return !!s[1] && new Set(s.map((q) => q?.kind)).size === 5 && !!document.querySelectorAll('.slot')[1].querySelector('img'); });
    await p.at(() => { S.kind = window.kcl.column.slots[1].kind; });
    await p.fromSlot(1, { x: 1.5, y: -1 });
  },
  goal: () => [...window.kcl.game.entities.values()].some((e) => e.def.kind === S.kind) && !window.kcl.column.slots[1],
};
