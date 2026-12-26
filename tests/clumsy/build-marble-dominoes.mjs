export default {
  name: 'build-marble-dominoes',
  idea: 'build mode: draw a ramp, take marbles and a domino row from the column, set them on the ramp and at its foot, play: the marbles knock the row over; stop: all back as built',
  build: true,
  setup: () => {
    const c = window.kcl.column;
    c.slots = [{ kind: 'marble', n: 3 }, { kind: 'domino', n: 5 }, { kind: 'toaster', n: 1 }, { kind: 'candle', n: 1 }, { kind: 'book', n: 1 }];
    c.set(0, c.slots[0]);
  },
  async play(p) {
    await p.sleep(300);
    // Started further right than the column takes a finger.
    await p.draw([{ x: -1.4, y: -3.0 }, { x: 0.2, y: -1.4 }]);
    await p.expect('ramp drawn', () => [...window.kcl.game.entities.values()].some((e) => e.def.kind === 'stroke'));
    await p.fromSlot(0, { x: -1.1, y: -3.8 }, { dropErr: 0.2 });
    await p.expect('marbles on the ramp', () => { const ms = [...window.kcl.game.entities.values()].filter((e) => e.def.kind === 'marble'); return ms.length === 3 && ms.filter((m) => m.parts[0].body.translation().y < -1.4).length >= 2; });
    await p.fromSlot(1, { x: 1.7, y: -0.9 }, { dropErr: 0.15 });
    await p.expect('dominoes standing on the floor', () => { const ds = [...window.kcl.game.entities.values()].filter((e) => e.def.kind === 'domino'); return ds.length === 5 && ds.every((d) => Math.abs(d.parts[0].body.translation().y + 0.4) < 0.02); });
    await p.at(() => { S.before = JSON.stringify(window.kcl.game.save()); });
    await p.play();
    await p.expect('running', () => !window.kcl.game.building);
    await p.wait(5000);
    await p.at(() => { S.fell = [...window.kcl.game.entities.values()].filter((e) => e.def.kind === 'domino' && Math.abs(Math.sin(e.parts[0].body.rotation())) > 0.4).length; });
    await p.log('fell', () => S.fell);
    await p.expect('the row went over', () => S.fell >= 4);
    await p.play();
    await p.sleep(300);
    await p.expect('back in build mode', () => window.kcl.game.building);
  },
  goal: () => S.fell >= 4 && JSON.stringify(window.kcl.game.save()) === S.before,
};
