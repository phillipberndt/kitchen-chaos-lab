// Kitchen Chaos Lab: wires physics, view, input and UI together and runs the frame loop.
import RAPIER from '@dimforge/rapier2d-deterministic-compat';
import { Application, Container, Rectangle, Ticker } from 'pixi.js';
import { Entity, Game, registry, Snapshot } from './game';
import { assistRelease } from './assists';
import { buildRelease, dropDrawings } from './build';
import { Column, pickKinds, placeSet, SETS, Slot } from './column';
import { Input } from './input';
import { cutStroke, drawing, makeStroke, nextLook, setLoose } from './strokes';
import { makeRope } from './objects/string';
import { lightAt } from './systems';
import './objects';
import * as sound from './sound';
import { loadCurrent, loadPhotos, loadRewind, onStorageFull, Photo, readShareLink, saveCurrent, savePhotos, saveRewind, shareLink } from './snapshots';
import { button, ICONS, restart, Ui } from './ui';
import { FluidView } from './fluid/render';

/** Example machines (tools/examples.mjs builds them), by file: a first visit, or one to an empty room, opens one of them. */
const EXAMPLES = import.meta.glob<Snapshot>('./examples/*.json', { eager: true, import: 'default' });
import { backdrop, Camera, loadTextures, PX, WORLD } from './view';

/** How far (px) beside the object column (right of it) and the tack tray (all round) a finger still means them. */
const EDGE_PX = 30;
/** A finger on a slot let go within this long (ms) and this near (px) where it came down taps it. */
const TAP_MS = 500, TAP_PX = 12;
/** For this long (ms) after input the frame loop draws every frame, and after the last physics step it keeps running (see poke()). */
const QUIET_MS = 500;

async function main() {
  await RAPIER.init();
  const app = new Application();
  await app.init({ resizeTo: window, background: 0xfff4e6, antialias: true, resolution: Math.min(window.devicePixelRatio, 2), autoDensity: true });
  document.body.prepend(app.canvas);
  await loadTextures();

  const stage = new Container();
  app.stage.addChild(stage);
  const layer = new Container(), pinLayer = new Container(), overlay = new Container();
  stage.addChild(backdrop(), layer, pinLayer, overlay);

  const game = new Game(layer, pinLayer);
  buildRoom(game);
  // Water and sand: over drawings and most objects, behind a bucket's front (zIndex 6) and a toaster's.
  const fluidView = new FluidView(new Rectangle(-WORLD.wall, WORLD.top - 20, 2 * WORLD.wall, 24 - WORLD.top));
  fluidView.root.zIndex = 4;
  layer.addChild(fluidView.root);
  const cam = new Camera(app, stage);
  sound.setListener(() => ({ x: cam.x, y: cam.y, halfW: app.screen.width / 2 / cam.scale(), halfH: app.screen.height / 2 / cam.scale(), zoom: cam.zoom }));
  sound.onNoise((n) => game.heard(n));
  // Browsers only start audio from a user gesture.
  window.addEventListener('pointerdown', () => sound.unlock(), { capture: true });
  // About 5 units across on a phone (small things stay recognisable), more on wider screens, centered on the room's middle right of
  // the object column; floor near the bottom, above the toolbar. With `box` (a machine's world bounds), zoomed out as far as it
  // takes to show all of it, centered on it.
  const startView = (box?: { minX: number; maxX: number; minY: number }) => {
    cam.zoom = Math.min(1.2, Math.max(0.8, app.screen.width / 700));
    // The floor just above the toolbar where the toolbar wraps to more rows (small phones).
    const bar = document.querySelector('.bar')?.getBoundingClientRect().top ?? app.screen.height;
    const left = column.width(), floor = Math.min(0.8 * app.screen.height, bar - 16);
    // Below the photo strip (as high up as the column starts).
    if (box) cam.zoom = Math.min(cam.zoom, (app.screen.width - left - 20) / (box.maxX - box.minX) / PX, (floor - 90) / -box.minY / PX);
    cam.x = (box ? (box.minX + box.maxX) / 2 : 0) - left / 2 / cam.scale();
    cam.y = -(floor - app.screen.height / 2) / cam.scale();
  };

  let strokes: number[] = [];
  let photos: Photo[] = loadPhotos();
  const input = new Input(game, cam, app.canvas, overlay, {
    onStroke: (e) => { strokes.push(e.id); },
    onDrop: (group, x, y, origin) => {
      const i = column.slotAt(x, y), live = group.filter((e) => !e.removed);
      if (i < 0 || !live.length) return false;
      // A tap on a slot: its object goes into the middle of the view.
      const t = tapped;
      tapped = null;
      if (t && origin.slot === t.i && performance.now() - t.t < TAP_MS && Math.hypot(x - t.x, y - t.y) < TAP_PX) {
        for (const e of group) game.remove(e);
        const w = cam.toWorld((column.width() + app.screen.width) / 2, app.screen.height / 2);
        const es = placeSet(game, t.s.kind, t.s.n, w.x, w.y), main = es[Math.floor((es.length - 1) / 2)];
        if (game.building) buildRelease(game, es, main, main.parts[0]);
        sound.sfx('tap');
        return true;
      }
      // Put away: gone from the room, and the slot keeps what it shows (an empty one fills up by
      // itself). Taken out of this slot and let go on it while it is still empty: back in.
      if (origin.slot === i && !column.slots[i]) putAway(i, live);
      else for (const e of live) game.remove(e);
      column.gulp(i);
      if (game.building) game.refresh();
      sound.sfx('tap');
      return true;
    },
    edgeDown: (ev) => edgeDown(ev),
    letGo: (origin) => { if (origin.slot !== undefined) column.letGo(origin.slot); },
  });

  /** The last slot a finger took from, where and when: let go there at once, it was a tap. */
  let tapped: { i: number; s: Slot; x: number; y: number; t: number } | null = null;
  /** A finger came down on slot i (or beside it), which holds `s`: drag its object out. */
  function take(ev: PointerEvent, i: number, s: Slot) {
    tapped = { i, s, x: ev.clientX, y: ev.clientY, t: performance.now() };
    const w = cam.toWorld(ev.clientX, ev.clientY);
    const group = placeSet(game, s.kind, s.n, w.x, w.y);
    column.take(i);
    sound.sfx('tap', { pitch: 1.3 });
    input.startNewDrag(ev, group[Math.floor((group.length - 1) / 2)], group, i);
  }

  /**
   * A finger meant for a slot or the tack tray that lands just beside it (on the room, or on the
   * column's padding, where a phone's touch adjustment also puts a finger that lands near the
   * column): there. Where both are in reach, in the bottom left corner, the nearer one.
   */
  function edgeDown(ev: PointerEvent) {
    const t = document.querySelector('.pin-tray')!.getBoundingClientRect(), x = ev.clientX, y = ev.clientY;
    const toTray = Math.hypot(Math.max(t.left - x, 0, x - t.right), Math.max(t.top - y, 0, y - t.bottom));
    const i = column.slotAt(x, y, EDGE_PX), s = i >= 0 ? column.slots[i] : null;
    if (s && Math.max(0, x - column.el.getBoundingClientRect().right) <= toTray) { take(ev, i, s); return true; }
    if (toTray > EDGE_PX) return false;
    input.startPinDrag(ev, true);
    return true;
  }

  /**
   * Puts `group` back into its empty slot i; it comes out fresh next time, as many as a slot holds
   * of its kind. What is joined to it (a magnet's keys, welded drawings) goes along. Pieces that
   * never come out of the column (a drawing, a loose block, a match) just go.
   */
  function putAway(i: number, group: Entity[]) {
    const def = group[0].def, n = group.filter((e) => e.def === def).length;
    for (const e of group) game.remove(e);
    if (def.dispensable !== false) column.set(i, { kind: def.kind, n: Math.min(n, SETS[def.kind]?.n ?? 1) });
  }

  /** Thumbnails for the object column, by kind and count: the objects as built, drawn once. */
  const thumbs = new Map<string, string>();
  let thumbGame: Game | undefined;
  function thumb(kind: string, n: number): string {
    const key = `${kind}:${n}`;
    if (thumbs.has(key)) return thumbs.get(key)!;
    // Built in a world of their own, so the room's physics doesn't change by a single body.
    const tg = thumbGame ??= new Game(new Container(), new Container());
    const es = placeSet(tg, kind, n, 0, 0), box = new Container();
    for (const e of es) {
      for (const p of e.parts) {
        if (p.removed) continue;
        const t = p.body.translation();
        p.view.position.set(t.x, t.y);
        p.view.rotation = p.body.rotation();
      }
      e.def.render?.(tg, e);
      box.addChild(e.view);
    }
    // Scaled up to pixels first: extracting world units at a high resolution comes out empty.
    const b = box.getLocalBounds(), frame = new Container();
    box.scale.set(Math.min(150, 96 / Math.max(b.width, b.height, 0.1)));
    frame.addChild(box);
    const canvas = app.renderer.extract.canvas({ target: frame, antialias: true });
    const url = (canvas as HTMLCanvasElement).toDataURL();
    for (const e of es) tg.remove(e);
    frame.destroy();
    thumbs.set(key, url);
    return url;
  }

  // --- build and run ---------------------------------------------------------------------------
  // The game starts in build mode (game.building: the world stands still). Play remembers the built
  // state and runs the machine; Stop always goes back to exactly that. Saves, photos and share links
  // keep the built state, also when taken while it runs.
  let built: Snapshot | null = null;
  /** The machine as built. */
  const current = () => built ?? input.snapshot();

  function play() {
    if (!game.building) return;
    input.letGo();
    built = game.save();
    // Every run starts from the machine as built, loaded into a fresh world, so it goes the same way each time.
    game.load(built);
    game.refresh();
    game.render(); // a build-mode frame of what was loaded (a duck with a weight on it starts squeezed)
    game.building = false;
    game.paused = false;
    showMode();
  }

  function stop() {
    if (game.building) return;
    const b = built;
    if (b) restore(b); else enterBuild();
  }

  /** Into build mode with what is in the room now. */
  function enterBuild() {
    built = null;
    game.building = true;
    game.paused = false;
    showMode();
    game.refresh();
  }

  function showMode() {
    ui.setRunning(!game.building);
    ui.setPaused(game.paused);
    column.setHidden(!game.building);
  }

  const uiRoot = document.getElementById('ui')!;
  const ui = new Ui(uiRoot, {
    playStop: () => { if (game.building) play(); else stop(); sound.sfx('button', { pitch: game.building ? 0.8 : 1 }); },
    togglePause: () => {
      game.paused = !game.paused;
      return game.paused;
    },
    undo: () => {
      while (strokes.length) {
        // A drawing sawn or rubbed apart, or turned into a rope and back (strokes.ts nextLook): what it is now.
        const id = strokes.pop()!, e = game.entities.get(id);
        const gone = e ? [e] : [...game.entities.values()].filter((o) => drawing(o) && o.state.cutOf === id);
        dropDrawings(game, gone);
        if (gone.length) break;
      }
      if (game.building) game.refresh();
    },
    pinDown: (ev) => input.startPinDrag(ev),
    photo: async () => {
      sound.sfx('shutter');
      const thumb = await app.renderer.extract.base64({ target: app.stage, frame: app.screen, resolution: 0.25, format: 'jpg' });
      photos.push({ id: Date.now(), thumb, data: current() });
      dropped(savePhotos(photos));
      refreshPhotos();
      ui.scrollToNewest();
    },
    rewind: () => { const s = loadRewind(); if (s) restore(s); },
    share: async () => {
      const url = await shareLink(current());
      if (navigator.share) navigator.share({ url }).catch(() => {});
      else { await navigator.clipboard?.writeText(url).catch(() => {}); ui.toast('🔗 ✓'); }
    },
    home: startView,
    // Back to the starting room, an empty one; the rewind slot keeps what was there.
    clearRoom: () => {
      // Sweeping an empty room brings out an example machine.
      if (!game.entities.size) { showExample(); return; }
      saveRewind(current());
      input.cancel();
      game.clear();
      strokes = [];
      enterBuild();
      refreshPhotos();
    },
    // The rewind slot keeps the room the photo replaces.
    restorePhoto: (id) => {
      const p = photos.find((q) => q.id === id);
      if (!p) return;
      saveRewind(current());
      restore(p.data);
      refreshPhotos();
    },
    deletePhoto: (id) => { photos = photos.filter((q) => q.id !== id); savePhotos(photos); refreshPhotos(); },
  });

  // A finger that lands beside the reroll button and that the phone puts on it anyway (touch
  // adjustment) means the tack tray or a slot when one is near: that, and no new objects.
  let notReroll = false;
  const reroll = button(ICONS.reroll, 'New objects', () => {
    if (notReroll) { notReroll = false; return; }
    column.reroll(); restart(reroll, 'spin'); sound.sfx('rumble', { strength: 0.3, pitch: 1.6 });
  }, 'reroll', true);
  reroll.addEventListener('pointerdown', (ev) => {
    const b = reroll.getBoundingClientRect();
    notReroll = (ev.clientX < b.left || ev.clientX > b.right || ev.clientY < b.top || ev.clientY > b.bottom) && edgeDown(ev);
    if (notReroll) ev.preventDefault();
  });
  const column = new Column(uiRoot, {
    take,
    roll: (n, not) => pickKinds(game, n, not),
    thumb,
  }, reroll);
  // The column's padding and the gaps between its slots.
  column.el.addEventListener('pointerdown', (ev) => { if (ev.target === column.el) { ev.preventDefault(); edgeDown(ev); } });
  startView();

  /** Loads a machine (a save, a photo, a share link, the built state); it always lands in build mode. */
  function restore(s: Snapshot) {
    input.cancel();
    game.load(s);
    strokes = [...new Set([...game.entities.values()].filter(drawing).map((e) => e.state.cutOf ?? e.id))];
    enterBuild();
  }

  /** Loads an example machine (by default one at random: UI, not physics, so Math.random) and shows all of it. */
  function showExample(s?: Snapshot) {
    const list = Object.values(EXAMPLES);
    restore(s ?? list[Math.floor(Math.random() * list.length)]);
    game.render();
    // (Without the water's layer, whose bounds are the whole room.)
    fluidView.root.visible = false;
    const b = layer.getLocalBounds();
    fluidView.root.visible = true;
    startView({ minX: b.minX - 0.3, maxX: b.maxX + 0.3, minY: Math.min(b.minY - 0.3, -1) });
  }

  function refreshPhotos() { ui.showPhotos(photos, !!loadRewind()); }
  /** Photos dropped to make room: say so with the oldest one's picture. */
  function dropped(list: Photo[]) {
    if (list.length) ui.toast(`<img src="${list[0].thumb}" alt="">🗑${list.length > 1 ? ` ×${list.length}` : ''}`);
  }
  onStorageFull(() => {
    if (!photos.length) return false;
    const p = photos.shift()!;
    dropped([p, ...savePhotos(photos)]);
    refreshPhotos();
    return true;
  });
  refreshPhotos();

  // A share link, else the room as left (unless it was left empty), else an example.
  const saved = loadCurrent(), start = (await readShareLink()) ?? (saved?.entities.length ? saved : null);
  try {
    if (start) restore(start);
    else showExample();
  } catch (err) {
    // A save the game can't load must not leave a dead page: drop it and start over. The physics
    // engine may be unusable after an error, so reload instead of continuing.
    console.error('could not restore the saved room', err);
    localStorage.removeItem('kcl-current');
    if (!sessionStorage.getItem('kcl-recovered')) { sessionStorage.setItem('kcl-recovered', '1'); location.replace(location.pathname); return; }
  }
  sessionStorage.removeItem('kcl-recovered');
  history.replaceState(null, '', location.pathname);
  window.addEventListener('pagehide', () => saveCurrent(current()));

  // --- the frame loop ---------------------------------------------------------------------------
  // To save battery, a frame is drawn only when the picture can change: a physics step ran, a finger
  // is down or the player did something in the last QUIET_MS (which covers what input.ts does on the
  // frames after: a lost touch let go), the camera or the screen size changed, or the last frame
  // had something moving by the clock (game.render()). A frame that draws nothing while no step can
  // run (building, paused, game.asleep) and none ran for QUIET_MS (sound.update() fades out what
  // hummed) stops the loop, and Pixi's own (Ticker.system: texture clean-up) with it, until poke().
  // The first frame after a stop draws and steps as any other.
  let poked = performance.now(), stepped = poked, moving = false, shown = '', stopped = false, saving = 0;
  /** The room is saved within 5 s of a touch (and when the page is hidden or goes away), not on a timer that wakes an idle page. */
  const saveSoon = () => { saving ||= window.setTimeout(() => { saving = 0; saveCurrent(current()); }, 5000); };
  /** Something reached the room (input, a resize, the tab shown again, a test): the loop runs and draws. */
  function poke() {
    poked = performance.now();
    game.wake();
    saveSoon();
    if (stopped && !document.hidden) { stopped = false; app.ticker.start(); Ticker.system.start(); }
  }
  function stopLoop() { stopped = true; app.ticker.stop(); Ticker.system.stop(); }
  for (const k of ['pointerdown', 'pointermove', 'pointerup', 'pointercancel', 'touchstart', 'touchmove', 'touchend', 'touchcancel', 'wheel', 'keydown', 'keyup', 'resize']) {
    window.addEventListener(k, poke, { capture: true, passive: true });
  }
  // Hidden (another tab, the screen off): no frames, no sound, saved once. Shown again, it goes on
  // where it was: the ticker's first frame after start() is one frame long, so no steps catch up.
  document.addEventListener('visibilitychange', () => {
    sound.setHidden(document.hidden);
    if (!document.hidden) { poke(); return; }
    stopLoop();
    saveCurrent(current());
  });
  saveSoon();

  app.ticker.remove(app.render, app);
  app.ticker.add((t) => {
    input.update();
    const time = game.time;
    game.advance(t.deltaMS / 1000);
    sound.update();
    const now = performance.now(), view = `${cam.x} ${cam.y} ${cam.zoom} ${app.screen.width} ${app.screen.height}`;
    if (game.time !== time) stepped = now;
    if (game.time !== time || moving || input.ptrs.size || now - poked < QUIET_MS || view !== shown) {
      moving = game.render();
      fluidView.update(game.fluid.pool, cam.scale(), app.renderer.resolution);
      cam.apply();
      app.render();
      shown = view;
    } else if ((game.building || game.paused || game.asleep) && now - stepped > QUIET_MS) stopLoop();
  });

  // Hooks for the headless tests and for poking around in the console.
  Object.assign(window, { kcl: { app, game, cam, column, thumb, buildRelease, pickKinds, placeSet, restore, play, stop, poke, built: () => built, examples: EXAMPLES, showExample, RAPIER, input, makeStroke, cutStroke, setLoose, nextLook, makeRope, assistRelease, registry, sound, lightAt, ready: true } });

  // The loading screen (index.html) fades out once the first frame is on screen.
  requestAnimationFrame(() => requestAnimationFrame(() => {
    const el = document.querySelector('.loading')!;
    el.classList.add('done');
    el.addEventListener('transitionend', () => el.remove());
  }));
}

/** Floor and walls. */
function buildRoom(game: Game) {
  const C = RAPIER.ColliderDesc;
  game.addStatic(C.cuboid((WORLD.right - WORLD.left) / 2 + 6, 2).setTranslation(0, 2)); // reaches under the walls
  game.addStatic(C.cuboid(1, 30).setTranslation(-WORLD.wall - 1, -20));
  game.addStatic(C.cuboid(1, 30).setTranslation(WORLD.wall + 1, -20));
}

main().catch((err) => {
  document.querySelector('.loading p')!.textContent = 'Kitchen Chaos Lab could not start.';
  throw err;
});

// Offline and installable as an app (sw.js, written by vite.config.ts). Not in the dev server, and
// not in the headless tests (navigator.webdriver), which load a fresh build every run.
if (import.meta.env.PROD && 'serviceWorker' in navigator && !navigator.webdriver) navigator.serviceWorker.register('./sw.js');
