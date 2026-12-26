export default {
  name: 'ruler-pencil-seesaw',
  idea: 'carry the ruler over the pencil lying on the floor (it turns end-on under it: a seesaw), put the marble on its left end, set the desk bell two hands left of that end and drop the book on the raised right end: the marble flies onto the bell, which rings',
  setup: () => {
    const g = window.kcl.game;
    S.pencil = g.add('pencil', -0.4, -0.13);
    S.book = g.add('book', 2.6, -0.4);
    S.ruler = g.add('ruler', 2.6, -0.62);
    S.marble = g.add('marble', -1.9, -0.2);
    S.bell = g.add('bell', -3, -0.25);
    S.rang = false;
    const step = g.step.bind(g);
    g.step = () => { step(); if (S.bell.state.ring > 0) S.rang = true; };
  },
  async play(p) {
    await p.wait(600);
    // By its end sticking out past the book under it.
    await p.drag(await p.at(() => window.kcl.game.localToWorld(S.ruler.parts[0], { x: -0.85, y: 0 })), { x: -1.15, y: -1.2 });
    await p.wait(1200);
    await p.expect('pencil end-on under the ruler', () => { const l = window.kcl.game.worldToLocal(S.ruler.parts[0], S.pencil.parts[0].body.translation()); return S.pencil.state.end && Math.abs(l.x) < 0.7 && l.y > 0 && l.y < 0.3; });
    // Its ends, left and right as seen.
    await p.at(() => { S.ends = () => [-1, 1].map((x) => window.kcl.game.localToWorld(S.ruler.parts[0], { x, y: 0 })).sort((a, b) => a.x - b.x); });
    const left = await p.at(() => { const [a, b] = S.ends(); return { x: a.x + (b.x - a.x) * 0.1, y: a.y }; });
    await p.drag(await p.at(() => S.marble.parts[0].body.translation()), { x: left.x, y: left.y - 0.6 });
    await p.wait(1200);
    await p.log('marble placed', () => { const f = (e) => { const t = e.parts[0].body.translation(); return [+t.x.toFixed(2), +t.y.toFixed(2)]; }; return { ruler: [...f(S.ruler), +S.ruler.parts[0].body.rotation().toFixed(2)], marble: f(S.marble), book: f(S.book), bell: f(S.bell) }; });
    await p.expect('marble on the left end, down', () => { const [a, b] = S.ends(), m = S.marble.parts[0].body.translation(); return m.x < a.x + 0.5 && m.x > a.x - 0.1 && m.y < a.y && a.y > b.y + 0.15; });
    const end = await p.at(() => S.ends()[0]);
    await p.drag(await p.at(() => S.bell.parts[0].body.translation()), { x: end.x - 1.7, y: -0.5 }, { dropErr: 0.15 });
    await p.wait(800);
    const right = await p.at(() => { const [a, b] = S.ends(); return { x: b.x - (b.x - a.x) * 0.1, y: b.y }; });
    await p.drag(await p.at(() => S.book.parts[0].body.translation()), { x: right.x, y: right.y - 2 });
    await p.wait(2500);
    await p.log('after book', () => { const f = (e) => { const t = e.parts[0].body.translation(); return [+t.x.toFixed(2), +t.y.toFixed(2)]; }; return { ruler: [...f(S.ruler), +S.ruler.parts[0].body.rotation().toFixed(2)], marble: f(S.marble), book: f(S.book), bell: f(S.bell) }; });
  },
  goal: () => S.rang,
};
