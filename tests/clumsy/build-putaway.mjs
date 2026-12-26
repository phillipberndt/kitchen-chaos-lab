export default {
  name: 'build-putaway',
  idea: 'build mode: take a toaster out of the column; drag the egg out into the room and, changing your mind, back onto its own slot without letting go: it goes back in; drop the toaster on an empty slot it did not come from: it is gone and not kept in that slot',
  build: true,
  setup: () => {
    const c = window.kcl.column;
    c.slots = [{ kind: 'toaster', n: 1 }, { kind: 'egg', n: 1 }, null, { kind: 'candle', n: 1 }, { kind: 'book', n: 1 }];
    c.set(0, c.slots[0]);
  },
  async play(p) {
    await p.sleep(300);
    const kinds = () => [...window.kcl.game.entities.values()].map((e) => e.def.kind).sort().join();
    await p.fromSlot(0, { x: 1.5, y: -1.2 });
    const box = await p.page.locator('.slot').nth(1).boundingBox(), sx = box.x + box.width / 2 + p.r.pm(8), sy = box.y + box.height / 2 + p.r.pm(8);
    const [rx, ry] = await p.scr({ x: -0.5, y: -1.2 });
    await p.touch('touchStart', sx, sy);
    await p.sleep(50);
    await p.path(sx, sy, rx, ry);
    await p.expect('egg out, its slot empty', () => !window.kcl.column.slots[1] && [...window.kcl.game.entities.values()].some((e) => e.def.kind === 'egg'));
    await p.path(rx, ry, box.x + box.width / 2 + p.r.pm(12), box.y + box.height / 2 + p.r.pm(12));
    await p.sleep(100);
    await p.touch('touchEnd');
    await p.sleep(150);
    await p.expect('egg back in its slot', () => window.kcl.column.slots[1]?.kind === 'egg');
    await p.toSlot(await p.at(() => [...window.kcl.game.entities.values()].find((e) => e.def.kind === 'toaster').parts[0].body.translation()), 2);
    await p.log('kinds', kinds);
  },
  goal: () => {
    const c = window.kcl.column.slots;
    return window.kcl.game.entities.size === 0 && c[1]?.kind === 'egg' && c[2]?.kind !== 'toaster' && c[3]?.kind === 'candle';
  },
};
