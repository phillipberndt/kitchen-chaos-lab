export default {
  name: 'plane-slingshot',
  idea: 'put the paper plane into a rubber band tacked up as a slingshot, pull it back and let go: it shoots across the room',
  setup: () => {
    const g = window.kcl.game;
    S.band = g.add('rubberband', -1.6, -1.8);
    const a = { x: -1.6, y: -2.6 }, b = { x: -1.6, y: -1.0 };
    S.band.parts[0].body.setTranslation(a, true); S.band.parts[1].body.setTranslation(b, true);
    S.band.parts[2].body.setTranslation({ x: -1.6, y: -1.8 }, true);
    g.world.propagateModifiedBodyPositionsToColliders();
    g.addPin(a); g.addPin(b);
    S.plane = g.add('paperplane', 1.2 + window.R(), -0.15);
    window.__maxX = -99;
  },
  async play(p) {
    await p.wait(1000);
    const pad = await p.at(() => S.band.parts[2].body.translation());
    await p.drag(await p.at(() => S.plane.parts[0].body.translation()), { x: pad.x + 0.2, y: pad.y });
    await p.wait(300);
    await p.expect('plane in the pad', () => S.band.rt.load?.entity === S.plane);
    await p.at(() => { window.__iv = setInterval(() => { if (!S.plane.removed) window.__maxX = Math.max(window.__maxX, S.plane.parts[0].body.translation().x); }, 30); });
    const q = await p.at(() => S.plane.parts[0].body.translation());
    await p.drag(q, { x: q.x - 1.6, y: q.y }, { dropErr: 0.2 });
    await p.wait(2500);
  },
  goal: () => window.__maxX > 4,
};
