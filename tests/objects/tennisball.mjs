// Tennis ball checks.
export const checks = [
  { name: 'dropped from 3 units it bounces back up over 1.8, and again and again', fn: () => {
    const { game } = window.kcl;
    t.reset();
    const b = game.add('tennisball', 0, -3);
    let down = false, peaks = [], top = 0;
    for (let i = 0; i < 240; i++) {
      const v0 = b.parts[0].body.linvel().y;
      game.step();
      const v = b.parts[0].body.linvel().y, y = b.parts[0].body.translation().y;
      if (v0 > 0 && v < 0) down = true;
      if (down) top = Math.min(top, y);
      if (down && v0 < 0 && v >= 0) { peaks.push(-top); top = 0; down = false; }
    }
    return { ok: peaks[0] > 1.8 && peaks.length >= 3 && t.sane() === true, peaks };
  } },
];
