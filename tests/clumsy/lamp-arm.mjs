export default {
  name: 'lamp-arm',
  idea: 'lean a desk lamp over a little by its lower arm: the elbow and shade keep their bend, so the shade stays up in the air',
  setup: () => {
    const g = window.kcl.game;
    window.__heldArm = false;
    S.lamp = g.add('lamp', -0.5, -0.1);
    // Looked up each time: Play loads the machine into a fresh world, with new parts.
    window.__bend = () => { const [, a1, a2, h] = S.lamp.parts; return [a2.body.rotation() - a1.body.rotation(), h.body.rotation() - a2.body.rotation()]; };
  },
  async play(p) {
    await p.wait(800);
    await p.at(() => { window.__bend0 = window.__bend(); });
    const a = await p.at(() => S.lamp.parts[1].body.translation());
    await p.at(() => { window.__iv = setInterval(() => { if (window.kcl.game.held === S.lamp.parts[1]) window.__heldArm = true; }, 20); });
    await p.drag(a, { x: a.x + 0.15, y: a.y }, { dropErr: 0.1 });
    await p.expect('held the lower arm', () => { clearInterval(window.__iv); return !!window.__heldArm; });
    await p.wait(1000);
  },
  goal: () => {
    const b = window.__bend(), b0 = window.__bend0;
    return Math.abs(b[0] - b0[0]) < 0.15 && Math.abs(b[1] - b0[1]) < 0.15 && S.lamp.parts[3].body.translation().y < -0.8;
  },
};
