export default {
  name: 'build-column-edges',
  idea: 'build mode: a toaster let go on the column\'s edge, beside an empty slot, is put away and the slot stays empty; so is a kettle let go on the reroll button, which shuffles nothing',
  build: true,
  setup: () => {
    const c = window.kcl.column, g = window.kcl.game;
    c.slots = [{ kind: 'book', n: 1 }, { kind: 'egg', n: 1 }, { kind: 'fan', n: 1 }, { kind: 'candle', n: 1 }, null];
    c.set(0, c.slots[0]);
    S.toaster = g.add('toaster', -0.3, -0.56);
    S.kettle = g.add('kettle', 1.5, -0.5);
  },
  async play(p) {
    await p.sleep(300);
    const kinds = () => [...window.kcl.game.entities.values()].map((e) => e.def.kind).sort().join();
    // Let go on the column's padding, left of slot 5.
    const [ax, ay] = await p.scr(await p.at(() => S.toaster.parts[0].body.translation()));
    const col = await p.page.locator('.column').boundingBox(), slot = await p.page.locator('.slot').nth(4).boundingBox();
    await p.touch('touchStart', ax, ay);
    await p.sleep(60);
    await p.path(ax, ay, col.x + 2, slot.y + slot.height / 2);
    await p.sleep(150);
    await p.touch('touchEnd');
    await p.sleep(150);
    await p.expect('toaster put away, slot 5 still empty', () => S.toaster.removed && !window.kcl.column.slots[4]);
    await p.at(() => { S.before = window.kcl.column.slots.map((s) => s?.kind).join(); });
    const [kx, ky] = await p.scr(await p.at(() => S.kettle.parts[0].body.translation()));
    const rr = await p.page.locator('.reroll').boundingBox();
    await p.touch('touchStart', kx, ky);
    await p.sleep(60);
    await p.path(kx, ky, rr.x + rr.width / 2 + p.r.pm(12), rr.y + rr.height / 2 + p.r.pm(12));
    await p.sleep(150);
    await p.touch('touchEnd');
    await p.sleep(150);
    await p.log('kinds', kinds);
  },
  goal: () => S.toaster.removed && S.kettle.removed && window.kcl.column.slots.map((s) => s?.kind).join() === S.before,
};
