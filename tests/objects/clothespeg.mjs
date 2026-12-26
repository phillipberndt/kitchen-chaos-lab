// Clothes peg. Origin at its middle, jaw to the left: it pinches at (-0.25, 0), its lever end is x > 0.08. Each fn runs in the page.
export const checks = [
  { name: 'let go on a hung coat hanger\'s bar it clips on jaw up; a string tied to it holds a book; a tap opens it and drops it all, and it snaps shut again', fn: () => {
    const { game } = window.kcl;
    t.reset();
    const hangerWithPeg = (x, y) => {
      const h = game.add('coathanger', x, y);
      game.addPin(game.localToWorld(h.parts[0], { x: 0, y: -0.36 }));
      const bar = game.localToWorld(h.parts[0], { x: 0.2, y: 0.27 });
      const pg = game.add('clothespeg', bar.x + 0.3, bar.y - 0.1);
      pg.def.released(game, pg);
      return { h, pg };
    };
    const { h, pg } = hangerWithPeg(0, -5.5);
    const clipped = pg.state.clips.some((c) => c.e === h.id), up = Math.abs(Math.sin(pg.parts[0].body.rotation()) - 1) < 0.01;
    const book = game.add('book', 0.3, -1.5), s = game.add('string', 0, -1);
    const tie = (seg, at) => {
      const a = seg.body.translation();
      for (const q of s.parts) { const p = q.body.translation(); q.body.setTranslation({ x: p.x + at.x - a.x, y: p.y + at.y - a.y }, true); }
      game.refresh();
      s.def.grabbed(game, s, seg); s.def.released(game, s);
    };
    tie(s.parts[15], book.parts[0].body.translation());
    tie(s.parts[0], game.localToWorld(pg.parts[0], { x: 0.3, y: 0 }));
    t.run(3);
    const hanging = t.pos(book).y < -1.2 && s.state.ties.some((x) => x.e === pg.id);
    pg.def.poke(game, pg, pg.parts[0], t.pos(pg));
    t.run(0.1);
    const open = pg.state.open > 0 && pg.state.clips.length === 0;
    t.run(2.5);
    return { ok: clipped && up && hanging && open && pg.state.open === 0 && t.pos(book).y > -0.5 && t.pos(pg).y > -3 && t.pos(h).y < -5 && t.sane() === true, clipped, up, hanging, open, book: t.pos(book), pg: t.pos(pg) };
  } },
  { name: 'let go on a tacked-up string it clips on; paper let go at its jaw hangs from it', fn: () => {
    const { game } = window.kcl;
    t.reset();
    const s = game.add('string', 0, -3);
    game.addPin(t.pos(s, 0)); game.addPin(t.pos(s, 15));
    t.run(2);
    const mid = t.pos(s, 8);
    const pg = game.add('clothespeg', mid.x + 0.2, mid.y - 0.1);
    pg.rt.wasHeld = true;
    t.run(0.05);
    const clipped = pg.state.clips.some((c) => c.e === s.id);
    const jaw = game.localToWorld(pg.parts[0], { x: -0.25, y: 0 });
    const paper = game.add('paper', jaw.x + 0.5, jaw.y + 0.1);
    const caught = pg.def.catchRelease(game, pg, paper);
    t.run(3);
    const pp = t.pos(paper), pgp = t.pos(pg);
    return { ok: clipped && caught && pp.y > pgp.y - 0.5 && pp.y < -2 && pgp.y < -2 && Math.abs(pp.x - mid.x) < 0.6 && t.sane() === true, clipped, caught, pp, pgp };
  } },
  { name: 'clipped on a board\'s edge it holds paper; a marble dropped on its lever end squeezes it: peg and paper fall', fn: () => {
    const { game, makeStroke } = window.kcl;
    t.reset();
    makeStroke(game, [{ x: -2, y: -2 }, { x: 0, y: -2 }]);
    const pg = game.add('clothespeg', 0.15, -2.02);
    pg.def.released(game, pg);
    const clipped = pg.state.clips.length === 1;
    const jaw = game.localToWorld(pg.parts[0], { x: -0.25, y: 0 });
    const paper = game.add('paper', jaw.x + 0.1, jaw.y + 0.25);
    const caught = pg.def.catchRelease(game, pg, paper);
    t.run(2);
    const held = t.pos(pg).y < -1.8 && t.pos(paper).y < -1.3;
    game.add('marble', game.localToWorld(pg.parts[0], { x: 0.28, y: 0 }).x, -3.5);
    t.run(3);
    return { ok: clipped && caught && held && t.pos(pg).y > -0.5 && t.pos(paper).y > -0.5 && t.sane() === true, clipped, caught, held, pg: t.pos(pg), paper: t.pos(paper) };
  } },
  { name: 'picked up it lets go of what it is clipped on; let go away from anything it clips on to nothing', fn: () => {
    const { game } = window.kcl;
    t.reset();
    const hangerWithPeg = (x, y) => {
      const h = game.add('coathanger', x, y);
      game.addPin(game.localToWorld(h.parts[0], { x: 0, y: -0.36 }));
      const bar = game.localToWorld(h.parts[0], { x: 0.2, y: 0.27 });
      const pg = game.add('clothespeg', bar.x + 0.3, bar.y - 0.1);
      pg.def.released(game, pg);
      return { h, pg };
    };
    const { pg } = hangerWithPeg(0, -4);
    const was = pg.state.clips.length;
    pg.def.grabbed(game, pg, pg.parts[0]);
    const off = pg.state.clips.length === 0;
    pg.parts[0].body.setTranslation({ x: 3, y: -2 }, true);
    game.refresh();
    pg.def.released(game, pg);
    t.run(2);
    return { ok: was === 1 && off && pg.state.clips.length === 0 && t.pos(pg).y > -0.5 && t.sane() === true, was, off, p: t.pos(pg) };
  } },
  { name: 'a book slammed on it squeezes it open', fn: () => {
    const { game } = window.kcl;
    t.reset();
    const hangerWithPeg = (x, y) => {
      const h = game.add('coathanger', x, y);
      game.addPin(game.localToWorld(h.parts[0], { x: 0, y: -0.36 }));
      const bar = game.localToWorld(h.parts[0], { x: 0.2, y: 0.27 });
      const pg = game.add('clothespeg', bar.x + 0.3, bar.y - 0.1);
      pg.def.released(game, pg);
      return { h, pg };
    };
    const { pg } = hangerWithPeg(0, -4);
    pg.def.squash(game, pg);
    t.run(0.05);
    return { ok: pg.state.clips.length === 0 && pg.state.open > 0, clips: pg.state.clips.length, open: pg.state.open };
  } },
  { name: 'on a shelf\'s end holding paper it stays clipped on when the paper burns away; let go on the middle of a shelf it just lies there', fn: () => {
    const { game, makeStroke } = window.kcl;
    t.reset();
    makeStroke(game, [{ x: -2, y: -2.6 }, { x: 0.4, y: -2.6 }]);
    const pg = game.add('clothespeg', 0.55, -2.6);
    pg.def.released(game, pg);
    const jaw = game.localToWorld(pg.parts[0], { x: -0.25, y: 0 }), pa = game.add('paper', jaw.x + 0.2, jaw.y + 0.2);
    window.kcl.assistRelease(game, pa, pa.parts[0]);
    const held = pg.state.clips.length === 2;
    t.run(1);
    game.remove(pa);
    t.run(1.5);
    const mid = game.add('clothespeg', -1, -2.75);
    mid.def.released(game, mid);
    return { ok: held && pg.state.clips.length === 1 && t.pos(pg).y < -2.5 && mid.state.clips.length === 0, held, clips: pg.state.clips.length, pg: t.pos(pg), mid: mid.state.clips.length };
  } },
  { name: 'clipped on a board\'s end, the board cut elsewhere: it stays clipped on its piece', fn: () => {
    const { game, makeStroke, cutStroke } = window.kcl;
    t.reset();
    const b = makeStroke(game, [{ x: -3, y: -3 }, { x: 3, y: -3 }]);
    const pg = game.add('clothespeg', 3.15, -3);
    pg.def.released(game, pg);
    const clipped = pg.state.clips.length === 1;
    const pieces = cutStroke(game, b, { x: 1, y: -3 });
    const on = pg.state.clips.length === 1 && pieces.some((q) => q.id === pg.state.clips[0].e);
    t.run(2);
    return { ok: clipped && on && t.pos(pg).y < -2.5, clipped, on, pg: t.pos(pg) };
  } },
  { name: 'paper hanging from its jaw, taken by a finger, slides out; the peg stays clipped on', fn: () => {
    const { game, makeStroke } = window.kcl;
    t.reset();
    makeStroke(game, [{ x: -2, y: -2.6 }, { x: 0.4, y: -2.6 }]);
    const pg = game.add('clothespeg', 0.55, -2.6);
    pg.def.released(game, pg);
    const jaw = game.localToWorld(pg.parts[0], { x: -0.25, y: 0 }), pa = game.add('paper', jaw.x + 0.2, jaw.y + 0.2);
    window.kcl.assistRelease(game, pa, pa.parts[0]);
    t.run(0.5);
    game.held = pa.parts[0];
    t.run(0.05);
    game.held = null;
    return { ok: pg.state.clips.length === 1 && pg.state.clips[0].e !== pa.id, clips: pg.state.clips.map((c) => game.entities.get(c.e)?.def.kind) };
  } },
];
