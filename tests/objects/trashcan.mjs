// Trash can: whatever lands inside disappears.
export const checks = [
  { name: 'stands still; a marble dropped in is gone, one rolling against it stays', fn: () => {
    const { game } = window.kcl;
    t.reset();
    const c = game.add('trashcan', 0, -0.6);
    t.run(1);
    const p0 = t.pos(c);
    const inside = game.add('marble', 0, -2), outside = game.add('marble', 1.2, -0.1);
    outside.parts[0].body.setLinvel({ x: -2, y: 0 }, true);
    t.run(2);
    const p1 = t.pos(c);
    return { ok: inside.removed && !outside.removed && Math.hypot(p1.x - p0.x, p1.y - p0.y) < 0.01 && t.sane() === true, inside: inside.removed, outside: outside.removed, p0, p1 };
  } },
];
