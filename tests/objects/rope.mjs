// Rope: a drawing turned into rope by long presses (strokes.ts nextLook, objects/string.ts makeRope).
export const checks = [
  { name: 'a board turns cardboard, then a rope keeping its tack and tying its ends on (reaching out to them), then a board again; undo takes each back with the drawing', fn: () => {
    const { game, makeStroke, nextLook } = window.kcl;
    t.reset();
    const shelf = makeStroke(game, [{ x: -3, y: -4 }, { x: -1.5, y: -4 }]);
    const bucket = game.add('bucket', 1, -2);
    const s = makeStroke(game, [{ x: -1, y: -3.9 }, { x: 1, y: -2.8 }]);
    const [c] = nextLook(game, s, 0.9);
    const pin = game.addPin({ x: 0, y: -3.35 });
    const [r] = nextLook(game, c, 0.9);
    const ties = r.state.ties.map((h) => h.e).sort();
    const pinned = game.pins.some((q) => q.entity === r && Math.abs(q.world.x - pin.world.x) < 1e-6);
    const ends = [r.parts[0], r.parts[r.parts.length - 1]].map((q) => q.body.translation());
    const [b] = nextLook(game, r, 0.9);
    return { ok: c === s && s.state.loose === true && r.def.kind === 'rope' && r.state.cutOf === s.id && ties.join() === [shelf.id, bucket.id].sort().join() && pinned
      && ends[0].x < -1.2 && ends[1].y < -2.4 && b.def.kind === 'stroke' && b.state.loose === false && b.state.cutOf === s.id && r.removed && !game.pins.length, ties, pinned, ends };
  } },
  { name: 'a rope drawn through a bunch of keys is threaded there (tied at that point); a bucket on its end hangs from a nail; it all survives a snapshot', fn: () => {
    const { game, makeRope } = window.kcl;
    t.reset();
    const nail = game.add('nail', -2, -4);
    game.addPin(t.pos(nail));
    const cup = game.add('keys', -0.9, -3.85), bucket = game.add('bucket', 0.2, -3.2);
    const r = makeRope(game, [{ x: -2, y: -4 }, { x: -0.9, y: -3.85 }, { x: 0.2, y: -3.82 }], [], 0.5);
    const tied = r.state.ties.map((h) => [h.e, h.end > 1 ? 'thread' : 'end']);
    game.load(JSON.parse(JSON.stringify(game.save())));
    const r2 = [...game.entities.values()].find((e) => e.def.kind === 'rope'), b2 = [...game.entities.values()].find((e) => e.def.kind === 'bucket');
    t.run(4);
    const keysY = t.pos([...game.entities.values()].find((e) => e.def.kind === 'keys')).y;
    return { ok: tied.some(([e, k]) => e === cup.id && k === 'thread') && tied.some(([e]) => e === bucket.id) && r2.state.ties.length === 3 && t.pos(b2).y < -0.8 && keysY < -1 && t.sane() === true, tied, y: t.pos(b2).y, keysY };
  } },
  { name: 'sawing the board it is tied to keeps it tied to the piece; it burns through and what hangs on it falls', fn: () => {
    const { game, makeStroke, makeRope, cutStroke } = window.kcl;
    t.reset();
    const shelf = makeStroke(game, [{ x: -3, y: -4 }, { x: 0, y: -4 }]);
    const r = makeRope(game, [{ x: -0.1, y: -4 }, { x: -0.1, y: -2.6 }], [], 0.5);
    const keys = game.add('keys', -0.1, -2.3);
    // (Tie the keys on as a let-go there would.)
    r.def.grabbed(game, r, r.parts[r.parts.length - 1]); r.def.released(game, r);
    t.run(1);
    const hung = t.pos(keys).y;
    const [, right] = cutStroke(game, shelf, { x: -2, y: -4 });
    const onPiece = r.state.ties.some((h) => h.e === right.id);
    r.parts[3].T = 1000;
    t.run(3);
    const burnt = r.parts.some((q) => q.removed);
    return { ok: hung < -1.5 && onPiece && burnt && t.pos(keys).y > -0.6 && t.sane() === true, hung, onPiece, burnt, fell: t.pos(keys).y };
  } },
  { name: 'reloaded, undo takes back a rope and the board it turned into, with the drawing they came from', fn: () => {
    const { game, makeStroke, nextLook, restore } = window.kcl;
    t.reset();
    makeStroke(game, [{ x: -2, y: -1 }, { x: 2, y: -1 }]);
    const s = makeStroke(game, [{ x: -2, y: -3 }, { x: 2, y: -3 }]);
    nextLook(game, nextLook(game, s, 0.5)[0], 0.5);
    restore(JSON.parse(JSON.stringify(game.save())));
    const kinds = () => [...game.entities.values()].map((e) => e.def.kind).join();
    const before = kinds();
    document.querySelector('[aria-label="Undo drawing"]').click();
    const once = kinds();
    nextLook(game, [...game.entities.values()][0], 0.5);
    nextLook(game, [...game.entities.values()][0], 0.5);
    document.querySelector('[aria-label="Undo drawing"]').click();
    return { ok: before === 'stroke,rope' && once === 'stroke' && kinds() === '', before, once, after: kinds() };
  } },
  { name: 'building: dragged by its middle, a rope tied to two shelves stays tied there and lies from them to the finger; one threaded through a bucket comes along when the bucket is dragged, as far as it reaches; played, all of it holds', fn: async () => {
    const { game, cam, makeStroke, makeRope, play } = window.kcl;
    t.reset(); game.paused = false; game.building = true;
    cam.x = 0; cam.y = -2; cam.zoom = 1;
    const c = document.querySelector('canvas');
    const scr = (x, y) => { const s = cam.scale(); return [innerWidth / 2 + (x - cam.x) * s, innerHeight / 2 + (y - cam.y) * s]; };
    const ev = (type, [x, y]) => (type === 'pointerdown' ? c : window).dispatchEvent(new PointerEvent(type, { pointerId: 1, clientX: x, clientY: y, button: 0, pointerType: 'mouse', bubbles: true }));
    const wait = () => new Promise((r) => setTimeout(r, 30));
    const drag = async (a, b) => { ev('pointerdown', scr(a.x, a.y)); await wait(); for (let i = 1; i <= 10; i++) { ev('pointermove', scr(a.x + (b.x - a.x) * i / 10, a.y + (b.y - a.y) * i / 10)); await wait(); } ev('pointerup', scr(b.x, b.y)); await wait(); };
    // How far each knot is off its tie, and the widest gap between two segments.
    const SEG = 0.16, tip = (r, h) => game.localToWorld(h.end === 0 ? r.parts[0] : h.end === 1 ? r.parts[r.parts.length - 1] : r.parts[h.end - 2], h.end > 1 ? { x: 0, y: 0 } : { x: h.end ? SEG / 2 : -SEG / 2, y: 0 });
    const knots = (r) => r.state.ties.map((h) => { const k = game.localToWorld(game.entities.get(h.e).parts[h.part], { x: h.lx, y: h.ly }), w = tip(r, h); return Math.hypot(k.x - w.x, k.y - w.y); });
    const gap = (r) => Math.max(...r.parts.slice(1).map((q, i) => { const a = game.localToWorld(r.parts[i], { x: SEG / 2, y: 0 }), b = game.localToWorld(q, { x: -SEG / 2, y: 0 }); return Math.hypot(a.x - b.x, a.y - b.y); }));
    const shelves = () => [makeStroke(game, [{ x: -3, y: -3 }, { x: -1, y: -3 }]), makeStroke(game, [{ x: 1, y: -3 }, { x: 3, y: -3 }])];
    shelves();
    const r = makeRope(game, [{ x: -1.05, y: -3.05 }, { x: 0, y: -2.2 }, { x: 1.05, y: -3.05 }], [], 0.3);
    game.refresh();
    const mid = r.parts[Math.floor(r.parts.length / 2)], m = t.pos(r, r.parts.indexOf(mid));
    await drag(m, { x: 0.2, y: -2.7 });
    const a = { ties: r.state.ties.length, knots: knots(r), gap: gap(r), mid: t.pos(r, r.parts.indexOf(mid)) };
    // Dragged further than it reaches: it goes as far as it does.
    await drag(a.mid, { x: 0.4, y: -0.5 });
    const far = { knots: knots(r), gap: gap(r), mid: t.pos(r, r.parts.indexOf(mid)) };
    game.clear();
    shelves();
    const b = game.add('bucket', 0, -1.6);
    game.refresh();
    const r2 = makeRope(game, [{ x: -1.05, y: -3.05 }, { x: 0, y: -1.6 }, { x: 1.05, y: -3.05 }], [], 0.3);
    game.refresh();
    const threaded = r2.state.ties.filter((h) => h.end > 1 && h.e === b.id).length;
    await drag({ x: 0, y: -1.35 }, { x: 0.3, y: -2.0 });
    const bk = { at: t.pos(b), knots: knots(r2), gap: gap(r2) };
    play(); game.paused = true;
    t.run(1.5);
    const r3 = [...game.entities.values()].find((e) => e.def.kind === 'rope'), b3 = [...game.entities.values()].find((e) => e.def.kind === 'bucket');
    const ran = { ties: r3.state.ties.length, moved: Math.hypot(t.pos(b3).x - bk.at.x, t.pos(b3).y - bk.at.y) };
    const ok = a.ties === 2 && Math.max(...a.knots) < 0.01 && a.gap < 0.12 && Math.hypot(a.mid.x - 0.2, a.mid.y + 2.7) < 0.01
      && Math.max(...far.knots) < 0.01 && far.gap < 0.12 && far.mid.y < -1.9
      && threaded === 1 && Math.abs(bk.at.x - 0.3) < 0.01 && Math.max(...bk.knots) < 0.01 && bk.gap < 0.12
      && ran.ties === 3 && ran.moved < 0.6 && t.sane() === true;
    return { ok, a, far, threaded, bk, ran };
  } },
];
