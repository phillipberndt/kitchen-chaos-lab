// Gestures, no modes:
//   one finger on an object: drag it (second finger rotates it); quick tap: poke it
//   one finger on empty space: draw a stroke (a fixed board); a finger held still on one turns it
//   into loose cardboard, the next time into a rope, then a board again. A touch held still for HOLD_MS near an object instead (not a mouse,
//   which aims well enough), the object wiggles and the finger drags it (for fingers that land
//   just off what they meant to grab).
//   just right of the object column or around the tack tray: take from there, as if on it
//   two fingers on empty space: pan and pinch-zoom
//   pins: drag one away to remove or move it; new ones come from the tray (ui.ts)
// A dragged object keeps its angle unless it hangs on something (pin, weld, rope); letting go
// runs the hidden guides in assists.ts. In build mode (and paused) the world stands still: a dragged
// object moves rigidly with the finger, with what is joined to it, its tacks and the water or sand
// in it (ObjectDef.holds), and letting go
// lets it go where it is, and while building one let go just above something sits down on it
// (build.ts); a tap sets how it starts (ObjectDef.buildPoke).
// Mouse: left = finger, right/middle drag = pan, wheel = zoom (or rotate while dragging).
import RAPIER from '@dimforge/rapier2d-deterministic-compat';
import { Container, Graphics } from 'pixi.js';
import { Entity, Game, Part, Pin, Snapshot, Vec, rot } from './game';
import { assistRelease, liftAboveFloor, turnEntity } from './assists';
import { backToOrigin, buildRelease, dropDrawings, rigidGroup } from './build';
import { drawing, holdStroke, isLoose, makeStroke, nextLook, RADIUS, releaseStroke, setLoose } from './strokes';
import { sfx } from './sound';
import { Camera, spriteUrl } from './view';

/** trail: the last few positions with times (ms), for the flick velocity at let-go. */
interface Ptr { id: number; type: string; x: number; y: number; sx: number; sy: number; t0: number; trail: [number, number, number][] }

type Mode =
  | { kind: 'none' }
  /**
   * stirred: the finger went more than LONG_SLOP_PX off where it came down (no long press in this gesture).
   * near: the finger came down beside it, not on it (GRAB_PX, STROKE_GRAB_PX, just beside the object column).
   */
  | { kind: 'drag'; entity: Entity; part: Part; local: Vec; joint?: RAPIER.ImpulseJoint; targetAngle: number; rotRef?: number; startAngle: number; free: boolean; at: Vec; damping: number; group: Entity[]; parts: Part[]; origin: Origin; rigid: boolean; stirred?: boolean; near?: boolean; dragged?: boolean; offset?: Vec; turned?: boolean; before?: Snapshot }
  /** noHold: the finger moved off its down point (HOLD_SLOP_PX), so it is a stroke for good. heldFrames: see hold(). */
  | { kind: 'draw'; points: Vec[]; noHold?: boolean; heldFrames?: number }
  | { kind: 'pan' }
  /** fromEdge: taken from beside the tray (see InputHooks.edgeDown). line: from the tray to the tack. target: what it would pin. */
  | { kind: 'pin'; ghost: HTMLElement; fromEdge?: boolean; id: number; line?: HTMLElement; target?: Entity };

/** Where a dragged group came from: a slot of the object column, or where its parts were. */
export interface Origin { slot?: number; parts: { part: Part; x: number; y: number; a: number }[] }

export interface InputHooks {
  onStroke(e: Entity): void;
  /**
   * The finger let go of `group` at screen point (x, y). True when that took it (put
   * it away into the object column, or back where it came from).
   */
  onDrop(group: Entity[], x: number, y: number, origin: Origin): boolean;
  /**
   * A finger came down on the room at screen point (x, y), on nothing: true when something next
   * to the room takes it (just right of the object column, around the tack tray).
   */
  edgeDown(ev: PointerEvent): boolean;
  /** A drag from `origin` ended, however it did (before onDrop). */
  letGo(origin: Origin): void;
}

/** GRAB_PX: how far off an object a finger still takes it; STROKE_GRAB_PX for a drawing (less, so the next board can start at the end of the last). */
const TAP_MS = 500, SLOW_TAP_MS = 1000, TAP_PX = 12, GRAB_PX = 40, STROKE_GRAB_PX = 28;
/**
 * A finger held still this long on empty space, never more than HOLD_SLOP_PX off where it came
 * down, grabs an object within HOLD_PX of that point. The slop is tighter than a tap's: a slow,
 * careful stroke leaves it within the hold time and stays a stroke.
 */
const HOLD_MS = 300, HOLD_PX = 90, HOLD_SLOP_PX = 6;
/**
 * Holding a finger this long on a drawing, never more than LONG_SLOP_PX off where it came down,
 * turns it into the next look (longPress); a ring of radius RING_PX around the finger (big enough to show around it) fills from RING_MS on.
 */
const LONG_PRESS_MS = 600, LONG_SLOP_PX = 10, RING_MS = 150, RING_PX = 44;
/** A finger that moved less than STILL_PX over the last STILL_MS before letting go throws nothing (see up()); the thing goes no faster than LET_GO_V then. */
const STILL_MS = 60, STILL_PX = 4, LET_GO_V = 1.5;
/**
 * Hidden guides for sloppy pinches, whose fingers come down and lift unevenly and which a phone
 * sometimes reads as a touch that ends and a new one: a second finger within PINCH_GAP_MS of a
 * stroke's end undoes that stroke, and a finger within PINCH_GAP_MS of a pinch's end pans. A
 * second finger within PINCH_MS of the first one, which hasn't moved PINCH_SLOP_PX, pinches even
 * when the first one took something it landed beside (not on it): that goes back.
 */
const PINCH_GAP_MS = 250, PINCH_MS = 500, PINCH_SLOP_PX = 30;
/** Building, a thing let go no higher than this (about a fingertip) above what is under it sits down on it; higher, it stays in mid-air. */
const SETTLE_PX = 30;
/**
 * Drag on a carried thing: the finger's spring pulls only along the line to it, so a thing set
 * going round the finger (a marble swung to a stop) would circle it for good.
 */
const HELD_DAMPING = 4;
/** A carried thing turns towards its angle at STEER rad/s per rad off. */
const STEER = 30;

export class Input {
  ptrs = new Map<number, Ptr>();
  mode: Mode = { kind: 'none' };
  private get cursor() { return this.game.cursor; }
  preview = new Graphics();
  /** n: fingers (a touch pan with one finger left has no dist). */
  private gesture: { n: number; dist: number; mid: Vec } | null = null;
  /** Touch events came (see touch()); since when no finger is on the screen. */
  private touchSeen = false;
  private noTouch?: number;
  /** The last stroke a finger drew, and when it let go; when the last finger of a pinch let go (see PINCH_GAP_MS). */
  private lastStroke: { e: Entity; t: number } | null = null;
  private pinchEnd = -Infinity;
  /**
   * Building, a tack taken from the tray while finger `id` held something up (startPinDrag): what
   * it held, let go as a lift does once that finger is up and the tack is down, unless the tack
   * pinned it. lifted: the finger is up.
   */
  private heldUp: { id: number; group: Entity[]; entity: Entity; part: Part; lifted?: boolean } | null = null;

  constructor(private game: Game, private cam: Camera, private canvas: HTMLCanvasElement, overlay: Container, private hooks: InputHooks) {
    game.beforeStep = () => this.steer();
    overlay.addChild(this.preview);
    canvas.addEventListener('pointerdown', (ev) => this.down(ev));
    window.addEventListener('pointermove', (ev) => this.move(ev));
    window.addEventListener('pointerup', (ev) => this.up(ev));
    window.addEventListener('pointercancel', (ev) => this.up(ev, true));
    for (const k of ['touchstart', 'touchmove', 'touchend', 'touchcancel'] as const) window.addEventListener(k, (ev) => this.touch(ev), { passive: true });
    canvas.addEventListener('wheel', (ev) => this.wheel(ev), { passive: false });
    canvas.addEventListener('contextmenu', (ev) => ev.preventDefault());
  }

  private world(x: number, y: number) { return this.cam.toWorld(x, y); }

  /** How far above what is under it a thing let go while building still sits down on it (world units). */
  private gap() { return SETTLE_PX / this.cam.scale(); }

  /** The world stands still: dragged things move rigidly. */
  private get frozen() { return this.game.building || this.game.paused; }

  private down(ev: PointerEvent) {
    ev.preventDefault();
    const p: Ptr = { id: ev.pointerId, type: ev.pointerType, x: ev.clientX, y: ev.clientY, sx: ev.clientX, sy: ev.clientY, t0: performance.now(), trail: [[ev.timeStamp, ev.clientX, ev.clientY]] };
    this.ptrs.set(ev.pointerId, p);
    if (ev.pointerType === 'mouse' && ev.button !== 0) { this.cancel(); this.mode = { kind: 'pan' }; return; }
    if (this.mode.kind === 'pin' || this.ptrs.size === 2) { this.secondFinger(true); return; }
    if (this.ptrs.size > 2) return;
    if (ev.pointerType === 'touch' && performance.now() - this.pinchEnd < PINCH_GAP_MS) { this.mode = { kind: 'pan' }; return; }

    const w = this.world(p.x, p.y);
    const r = GRAB_PX / this.cam.scale();
    const pin = this.tackNear(w, r * 0.5);
    // A finger right on another object (a marble in a tacked-up rubber band) takes that object,
    // unless it lands right on the tack as drawn.
    const under = pin && this.game.partAt(w, 0);
    if (pin && (!under || under.part === pin.part || tackDist(pin, w) < r * 0.15)) {
      this.game.removePin(pin);
      this.startPinDrag(ev, false, false);
      return;
    }
    // On no object, just off the column or the tray: take from there, before what is near.
    if (!this.game.partAt(w, 0) && this.hooks.edgeDown(ev)) return;
    const hit = this.game.partAt(w, r, STROKE_GRAB_PX / this.cam.scale());
    if (hit) {
      this.grab(hit.entity, hit.part, w);
      if (this.mode.kind === 'drag') this.mode.near = !this.game.partAt(w, 0);
    } else this.mode = { kind: 'draw', points: [w] };
  }

  /**
   * A second finger came down, with the first one in this.ptrs (or one holding a tack from the
   * tray): it turns what the first one drags, else they pan and zoom and what the first one did
   * goes. turn: the second finger is in this.ptrs (its pointerdown came), so there is an angle.
   */
  private secondFinger(turn: boolean) {
    const m = this.mode, first = this.ptrs.values().next().value, now = performance.now();
    // Taken by the first finger of a pinch that came down beside it, not meant.
    const quick = !!first && now - first.t0 < PINCH_MS && Math.hypot(first.x - first.sx, first.y - first.sy) < PINCH_SLOP_PX;
    // A tack in hand (from the tray, off something): another finger does nothing, unless the tack
    // came from beside the tray for a pinch.
    if (m.kind === 'pin') {
      if (!(m.fromEdge && quick && this.ptrs.has(m.id))) return;
      this.dropGhost(m);
    }
    const stroke = this.lastStroke && now - this.lastStroke.t < PINCH_GAP_MS && !this.lastStroke.e.removed ? this.lastStroke.e : null;
    if (m.kind === 'drag' && !(m.entity === stroke || ((m.near || m.offset) && quick))) {
      if (turn) { m.rotRef = this.pairAngle(); m.startAngle = m.part.body.rotation(); m.turned = true; }
      return;
    }
    this.cancelDraw();
    if (m.kind === 'drag') {
      // Put back: into its slot when it came out of the object column.
      this.release();
      if (this.frozen) backToOrigin(this.game, m.origin);
      const slot = m.origin.slot !== undefined && document.querySelector(`.slot[data-slot="${m.origin.slot}"]`)?.getBoundingClientRect();
      if (!(slot && this.hooks.onDrop(m.group, (slot.left + slot.right) / 2, (slot.top + slot.bottom) / 2, m.origin))) this.letGoAsIs(m);
    }
    if (stroke) { this.lastStroke = null; dropDrawings(this.game, [stroke]); }
    this.mode = { kind: 'pan' };
    this.gesture = turn ? { n: 2, ...this.pairGesture() } : null;
  }

  /**
   * Touch events, beside the pointer events: they pan and zoom (fingers on the room), so a finger
   * whose pointerdown never came (phones lose one when two fingers land together) still counts,
   * and a second finger seen only here still stops a stroke. Pointers left over once no finger is
   * on the screen any more (a lost pointerup) go on the next frame (update()).
   */
  private touch(ev: TouchEvent) {
    this.touchSeen = true;
    this.noTouch = ev.touches.length ? undefined : performance.now();
    const on = [...ev.touches].filter((t) => t.target === this.canvas).sort((a, b) => a.identifier - b.identifier);
    const touchPtrs = [...this.ptrs.values()].filter((q) => q.type === 'touch').length;
    if (ev.type === 'touchstart' && on.length >= 2 && touchPtrs < 2 && this.mode.kind !== 'pan') this.secondFinger(false);
    if (this.mode.kind !== 'pan' || this.ptrs.size > touchPtrs) return;
    const [a, b] = on;
    const g = b ? { n: 2, dist: Math.max(10, Math.hypot(b.clientX - a.clientX, b.clientY - a.clientY)), mid: { x: (a.clientX + b.clientX) / 2, y: (a.clientY + b.clientY) / 2 } }
      : a ? { n: 1, dist: 0, mid: { x: a.clientX, y: a.clientY } } : null;
    if (g && this.gesture?.n === g.n) {
      this.cam.pan(g.mid.x - this.gesture.mid.x, g.mid.y - this.gesture.mid.y);
      if (g.n === 2) this.cam.zoomAt(g.dist / this.gesture.dist, g.mid.x, g.mid.y);
    }
    this.gesture = g;
    if (!on.length && !touchPtrs) { this.mode = { kind: 'none' }; this.pinchEnd = performance.now(); }
  }

  private move(ev: PointerEvent) {
    const p = this.ptrs.get(ev.pointerId);
    const m = this.mode;
    if (m.kind === 'pin' && ev.pointerId === m.id) { this.placeGhost(m, ev.clientX, ev.clientY); }
    if (!p) return;
    const dx = ev.clientX - p.x, dy = ev.clientY - p.y;
    p.x = ev.clientX; p.y = ev.clientY;
    p.trail.push([ev.timeStamp, ev.clientX, ev.clientY]);
    if (p.trail.length > 10) p.trail.shift();

    if (m.kind === 'pan') {
      // (A touch's panning comes with its touch events.)
      if (p.type === 'touch' && this.touchSeen) return;
      if (this.ptrs.size >= 2) {
        const g = this.pairGesture();
        if (this.gesture) {
          this.cam.pan(g.mid.x - this.gesture.mid.x, g.mid.y - this.gesture.mid.y);
          this.cam.zoomAt(g.dist / this.gesture.dist, g.mid.x, g.mid.y);
        }
        this.gesture = { n: 2, ...g };
      } else this.cam.pan(dx, dy);
    } else if (m.kind === 'draw') {
      if (Math.hypot(p.x - p.sx, p.y - p.sy) > HOLD_SLOP_PX) m.noHold = true;
      const w = this.world(p.x, p.y), last = m.points[m.points.length - 1];
      if (Math.hypot(w.x - last.x, w.y - last.y) > 0.03) m.points.push(w);
      this.drawPreview(m.points);
    } else if (m.kind === 'drag') {
      if (Math.hypot(p.x - p.sx, p.y - p.sy) > LONG_SLOP_PX) m.stirred = true;
      if (this.ptrs.size >= 2 && m.rotRef !== undefined) m.targetAngle = m.startAngle + this.pairAngle() - m.rotRef;
    }
  }

  private up(ev: PointerEvent, cancelled = false) {
    const p = this.ptrs.get(ev.pointerId);
    const m = this.mode;
    if (this.heldUp?.id === ev.pointerId) {
      this.ptrs.delete(ev.pointerId);
      this.heldUp.lifted = true;
      if (m.kind !== 'pin') this.letGoHeldUp();
      return;
    }
    if (m.kind === 'pin' && ev.pointerId === m.id) {
      this.dropGhost(m);
      // Taken from beside the tray and let go where it was taken: no tack.
      const stayed = !!m.fromEdge && !!p && Math.hypot(ev.clientX - p.sx, ev.clientY - p.sy) < TAP_PX;
      // A touch keeps sending its events to the tray it started on, so look at what is under the finger.
      if (!cancelled && !stayed && document.elementFromPoint(ev.clientX, ev.clientY) === this.canvas) {
        let pin = this.game.addPin(this.world(ev.clientX, ev.clientY), GRAB_PX / this.cam.scale());
        // A fixed board needs no tacks: back to the tray. Unless it is meant as a pinwheel's arm:
        // then it turns loose cardboard.
        if (pin && pin.entity.def.kind === 'stroke' && !isLoose(pin.entity)) {
          if (this.armAt(pin.world)) setLoose(this.game, pin.entity, true);
          else { this.game.removePin(pin); pin = null; }
        }
        if (pin) sfx('click', { ...pin.world, pitch: 1.4 });
        if (pin?.entity.rt.holdUntil !== undefined) holdStroke(this.game, pin.entity);
        if (this.game.building) this.game.refresh();
      }
      this.ptrs.delete(ev.pointerId);
      if (this.heldUp?.lifted) this.letGoHeldUp();
      return;
    }
    if (!p) return;
    // The finger that holds a drag (the first one down) lifting lets it go, even with a second one still down.
    const holder = this.ptrs.keys().next().value === ev.pointerId;
    this.ptrs.delete(ev.pointerId);
    const dt = performance.now() - p.t0, moved = Math.hypot(p.x - p.sx, p.y - p.sy);
    // Hidden guide: a slow or wobbly press on an object that didn't move it (let go within a
    // second) is a tap too; pressing something without moving it means "do your thing".
    // Only for objects that do something when tapped, and "didn't move" is measured on screen, so a
    // careful nudge while zoomed in stays a drag.
    const tappable = m.kind === 'drag' && !!(this.game.building ? m.entity.def.buildPoke : m.entity.def.poke);
    const still = m.kind === 'drag' && tappable && !m.part.removed
      && Math.hypot(...((t) => [t.x - m.at.x, t.y - m.at.y] as [number, number])(m.part.body.translation())) * this.cam.scale() < 8;
    const tap = !cancelled && !(m.kind === 'drag' && m.turned) && ((dt < TAP_MS && moved < TAP_PX) || (still && dt < SLOW_TAP_MS && moved < TAP_PX));

    if (m.kind === 'drag' && m.offset && !m.dragged && moved < TAP_PX) {
      // Held near something, which wiggled, then let go without moving: nothing happens.
      if (this.ptrs.size > 0) return;
      this.release();
      if (this.frozen) backToOrigin(this.game, m.origin);
      this.letGoAsIs(m);
      return;
    }
    if (m.kind === 'drag') {
      if (this.ptrs.size > 0 && !holder) { m.rotRef = undefined; return; }
      // How fast the finger was moving when it let go (world units/s), over its last 100 ms of
      // movement; nothing if it held still before letting go.
      const [t1, x1, y1] = p.trail[p.trail.length - 1];
      const i0 = Math.max(0, p.trail.findIndex(([t]) => t1 - t <= 100) - 1), [t0, x0, y0] = p.trail[i0];
      // Still: hardly moved over the last STILL_MS, or over its last 1.5 moves when the device sends
      // them less often (where it was then: the last move before, else the oldest one kept).
      const pace = p.trail.length > 1 ? t1 - p.trail[p.trail.length - 2][0] : 0, since = ev.timeStamp - Math.max(STILL_MS, 1.5 * pace);
      const [, xs, ys] = [...p.trail].reverse().find(([t]) => t <= since) ?? p.trail[0];
      const still = Math.hypot(p.x - xs, p.y - ys) < STILL_PX;
      // (Build mode throws nothing.)
      const k = t1 - t0 > 5 && !still && !this.game.building ? 1000 / (t1 - t0) / this.cam.scale() : 0;
      if (!m.part.removed) m.entity.rt.letGo = { v: { x: (x1 - x0) * k, y: (y1 - y0) * k }, time: this.game.time };
      // Standing still, it lands where the finger lifted, even when that came before the next frame.
      if ((m.rigid || this.frozen) && !tap && !m.part.removed) {
        const f = this.world(ev.clientX, ev.clientY);
        this.moveFrozen(m, m.offset ? { x: f.x + m.offset.x, y: f.y + m.offset.y } : f);
      }
      this.release();
      // Hidden guide: let go with the finger held still, it is put down, not thrown by the swing it
      // still has behind the finger (a marble swung past the top of a ramp and flew off it).
      if (still && !this.frozen) for (const q of m.entity.parts) {
        if (q.removed) continue;
        const v = q.body.linvel(), s = Math.hypot(v.x, v.y);
        if (s > LET_GO_V) q.body.setLinvel({ x: (v.x * LET_GO_V) / s, y: (v.y * LET_GO_V) / s }, true);
      }
      if (!cancelled && this.hooks.onDrop(m.group, ev.clientX, ev.clientY, m.origin)) { this.letGoAsIs(m); return; }
      // Frozen, a tap moves nothing: what the finger shifted a little while it was down goes back.
      if (tap && this.frozen) backToOrigin(this.game, m.origin);
      if (tap) this.poke(m.entity, m.part, this.world(p.x, p.y));
      // (Building, a cancelled drag is let go too, so it sits down when it was just above something.)
      else if (this.game.building) buildRelease(this.game, m.group, m.entity, m.part, this.gap());
      else if (!cancelled) assistRelease(this.game, m.entity, m.part);
      else this.letGoAsIs(m);
      if (this.game.building) this.game.refresh();
    } else if (m.kind === 'draw') {
      this.preview.clear();
      if (!tap && !cancelled) {
        const e = makeStroke(this.game, m.points);
        if (e) { this.hooks.onStroke(e); this.lastStroke = { e, t: performance.now() }; }
        if (this.game.building) this.game.refresh();
      }
      this.mode = { kind: 'none' };
    } else if (m.kind === 'pan' && !(p.type === 'touch' && this.touchSeen)) {
      // (A touch's pan ends with its touch events, once no finger is on the room.)
      if (this.ptrs.size === 0) this.mode = { kind: 'none' };
      this.gesture = null;
    }
  }

  private wheel(ev: WheelEvent) {
    ev.preventDefault();
    const m = this.mode;
    // A wheel notch (about 100 px) turns it 0.15 rad; a trackpad's many small deltas add up to as much.
    const px = ev.deltaY * (ev.deltaMode === 1 ? 33 : ev.deltaMode === 2 ? 800 : 1);
    if (m.kind === 'drag') { m.targetAngle += Math.max(-0.15, Math.min(0.15, px * 0.0015)); return; }
    this.cam.zoomAt(Math.exp(-ev.deltaY * 0.0015), ev.clientX, ev.clientY);
  }

  // --- dragging --------------------------------------------------------------------------------

  /**
   * A finger came down on a slot of the object column, and `group` was just made under it: drag it
   * from there. `main` is the one the finger holds.
   */
  startNewDrag(ev: PointerEvent, main: Entity, group: Entity[], slot: number) {
    this.cancel();
    // Only this finger drags it (another one still down kept dragging something else).
    this.ptrs.clear();
    this.ptrs.set(ev.pointerId, { id: ev.pointerId, type: ev.pointerType, x: ev.clientX, y: ev.clientY, sx: ev.clientX, sy: ev.clientY, t0: performance.now(), trail: [[ev.timeStamp, ev.clientX, ev.clientY]] });
    this.grab(main, main.parts[0], this.world(ev.clientX, ev.clientY), group);
    const m = this.mode;
    if (m.kind !== 'drag') return;
    m.origin.slot = slot;
    // (Beside the column, not on a slot.)
    m.near = ev.target === this.canvas;
    // Not in the room yet.
    const ids = new Set(group.map((g) => g.id));
    if (m.before) m.before = { ...m.before, entities: m.before.entities.filter((o) => !ids.has(o.id)), pins: m.before.pins.filter((q) => !ids.has(q.e)) };
  }

  /**
   * `offset`: the finger is that far (world) from the point `w` it holds, which then keeps that
   * distance from the finger (a hold just off the thing grabs it by its nearest point).
   */
  private grab(entity: Entity, part: Part, w: Vec, group = [entity], offset?: Vec) {
    const game = this.game;
    const before = game.building ? game.save() : undefined;
    releaseStroke(entity);
    entity.def.grabbed?.(game, entity, part);
    const free = part.tag === 'rope' || attached(game, entity, part);
    // Things with a natural up stand up the moment they are picked up (a fallen toaster rights
    // itself in your finger). Turned at once: turning it gradually jams it against the floor.
    // Measured on the main part: a lamp grabbed by its arm is upright when its base is.
    let target = part.body.rotation();
    if (entity.def.upright && !free) {
      const a = entity.parts[0].body.rotation(), up = Math.round(a / (2 * Math.PI)) * 2 * Math.PI;
      if (Math.abs(up - a) > 0.05) { const carry = game.fluid.carry(entity.parts); turnEntity(game, entity, part, up - a); liftAboveFloor(game, entity); carry(); }
      target += up - a;
    }
    const local = game.worldToLocal(part, w);
    this.cursor.setTranslation(w, true);
    this.cursor.setNextKinematicTranslation(w);
    let joint: RAPIER.ImpulseJoint | undefined;
    const damping = part.body.angularDamping();
    // Frozen, it moves rigidly, with what is joined to it (a weld, a magnet's keys). So does a fixed
    // board, also in a running world.
    const rigid = this.frozen || (entity.def.kind === 'stroke' && !isLoose(entity));
    const alone = this.frozen && !!entity.def.dragsAlone?.(game, entity, part);
    if (rigid && !alone) group = [...new Set(group.flatMap((g) => rigidGroup(game, g)))];
    // What moves with the finger while the world stands still.
    const parts = alone ? [part] : group.flatMap((g) => g.parts.filter((q) => !q.removed));
    if (!rigid) {
      const m = Math.max(part.body.mass(), 0.05);
      joint = game.world.createImpulseJoint(RAPIER.JointData.spring(0, 600 * m, 40 * m, { x: 0, y: 0 }, local), this.cursor, part.body, true);
      joint.setContactsEnabled(false);
      part.body.setAngularDamping(6);
      part.body.setLinearDamping(part.body.linearDamping() + HELD_DAMPING);
    }
    game.held = part;
    const at = { ...part.body.translation() };
    // (Dragged alone, the rest of it is laid out after it: all of it goes back.)
    const origin: Origin = { parts: (alone ? entity.parts.filter((q) => !q.removed) : parts).map((q) => ({ part: q, ...q.body.translation(), a: q.body.rotation() })) };
    this.mode = { kind: 'drag', entity, part, local, joint, targetAngle: target, startAngle: target, free, at, damping, group, parts, origin, rigid, offset, before };
  }

  /**
   * Let go of `m`'s object without the let-go guides (lifted where it did nothing, put back from a
   * full slot, a cancelled drag): while building it is let go where it is (ObjectDef.released), so
   * what taking hold of it undid holds again (a peg's clip, a hanger's hook, a barrow's load
   * joined for carrying). Running, objects redo that on their next step by themselves.
   */
  private letGoAsIs(m: Extract<Mode, { kind: 'drag' }>) {
    if (!this.game.building) return;
    if (!m.entity.removed) m.entity.def.released?.(this.game, m.entity);
    this.game.refresh();
  }

  /** Ends a drag where it is, without the let-go guides. */
  private dropDrag() {
    const m = this.mode;
    this.release();
    if (m.kind === 'drag') this.letGoAsIs(m);
  }

  private release() {
    const m = this.mode;
    if (m.kind !== 'drag') return;
    if (m.joint && !m.part.removed) this.game.world.removeImpulseJoint(m.joint, true);
    if (!m.part.removed) m.part.body.setAngularDamping(m.damping);
    if (m.joint && !m.part.removed) m.part.body.setLinearDamping(m.part.body.linearDamping() - HELD_DAMPING);
    this.game.held = null;
    this.preview.clear();
    m.entity.rt.wantGhost = false;
    // Paused, no step saw it held: objects whose let-go guides run on the step after they were
    // held (ObjectDef.update, rt.wasHeld) run them once it goes on (a peg clips on).
    if (this.game.paused && !this.game.building) m.entity.rt.wasHeld = true;
    this.mode = { kind: 'none' };
    this.hooks.letGo(m.origin);
  }

  /** Called every frame: move the cursor body, steer rotation, or teleport while paused. */
  update() {
    if (this.noTouch !== undefined && performance.now() - this.noTouch > 100) {
      this.noTouch = undefined;
      const lost = [...this.ptrs.values()].filter((q) => q.type === 'touch');
      for (const q of lost) this.ptrs.delete(q.id);
      if (lost.length && !this.ptrs.size) { this.letGo(); this.mode = { kind: 'none' }; }
    }
    const m = this.mode;
    if (m.kind === 'draw') this.hold(m);
    if (m.kind !== 'drag') return;
    if (m.part.removed) { this.release(); return; }
    const p = this.ptrs.values().next().value;
    if (!p) return;
    const f = this.world(p.x, p.y), w = m.offset ? { x: f.x + m.offset.x, y: f.y + m.offset.y } : f;
    if (this.longPress(m, p)) return;
    if (m.rigid || this.frozen) { this.moveFrozen(m, w); return; }
    this.cursor.setNextKinematicTranslation(w);
    // Stuck behind something while carried: pass through until it catches up with the finger.
    const lag = Math.hypot(...((g) => [g.x - w.x, g.y - w.y] as [number, number])(this.game.localToWorld(m.part, m.local)));
    if (!m.free && lag > 0.6) this.game.ghost(m.entity);
    else if (lag < 0.25) m.entity.rt.wantGhost = false;
  }

  /**
   * Called before every physics step: a carried object turns towards its angle. Every step, not
   * every frame: on a slow frame several steps run, and gravity pulling at a thing held by its edge
   * would turn it away in between.
   */
  private steer() {
    const m = this.mode;
    if (m.kind !== 'drag' || m.part.removed || m.rigid || this.frozen) return;
    if (!m.free || this.ptrs.size >= 2 || m.targetAngle !== m.startAngle) {
      const body = m.part.body;
      let d = m.targetAngle - body.rotation();
      d = Math.atan2(Math.sin(d), Math.cos(d));
      body.setAngvel(d * STEER, true);
    }
  }

  /**
   * Hidden guide: a touch (not a mouse) held still for HOLD_MS on empty space near an object (it meant to grab
   * it and landed just off it) takes that object, which wiggles to say so; it then drags it by its
   * nearest point. Drawings don't count: a finger next to a board is starting the next one.
   * Checked on frames, not on moves: a finger resting dead still sends none. A move reaches the
   * page a frame or two after it happened (more on a busy one), so it grabs only on the third
   * frame past the hold time: by then the moves made within it are in.
   */
  private hold(m: Extract<Mode, { kind: 'draw' }>) {
    const p = this.ptrs.values().next().value;
    if (m.noHold || !p || p.type === 'mouse' || this.ptrs.size !== 1 || performance.now() - p.t0 < HOLD_MS) return;
    m.heldFrames = (m.heldFrames ?? 0) + 1;
    if (m.heldFrames < 3) return;
    m.noHold = true;
    const w = this.world(p.x, p.y);
    const n = this.game.nearest(this.world(p.sx, p.sy), (e) => e.def.kind !== 'stroke');
    if (!n || n.dist > HOLD_PX / this.cam.scale()) return;
    this.preview.clear();
    n.entity.rt.wiggle = performance.now();
    sfx('tap', { ...n.point, pitch: 1.5 });
    this.grab(n.entity, n.part, n.point, [n.entity], { x: n.point.x - w.x, y: n.point.y - w.y });
  }

  /**
   * A finger held still on a drawing (board, cardboard or rope) for LONG_PRESS_MS, never more than
   * LONG_SLOP_PX off where it came down: it turns into the next look (nextLook), with a wobble, and
   * the finger holds nothing more. Meanwhile a ring around the finger fills up, so the player sees it
   * coming: lifting or moving before it is full keeps the drawing as it is. True when it turned.
   */
  private longPress(m: Extract<Mode, { kind: 'drag' }>, p: Ptr): boolean {
    if (Math.hypot(p.x - p.sx, p.y - p.sy) >= TAP_PX) m.dragged = true;
    const e = m.entity, t = performance.now() - p.t0;
    const can = !m.stirred && !m.turned && !m.offset && drawing(e) && this.ptrs.size === 1;
    this.ring(can ? (t - RING_MS) / (LONG_PRESS_MS - RING_MS) : 0, p);
    if (!can || t < LONG_PRESS_MS) return false;
    this.release();
    if (this.frozen) backToOrigin(this.game, m.origin);
    this.letGoAsIs(m);
    // A drawing can't start within GRAB_PX of an object (the finger takes it), so a rope's ends reach that far.
    const now = nextLook(this.game, e, (GRAB_PX + TAP_PX) / this.cam.scale());
    for (const q of now) q.rt.wobble = performance.now();
    const w = this.world(p.x, p.y), look = now[0]?.def.kind === 'rope' ? 'rope' : now[0] && isLoose(now[0]) ? 'cardboard' : 'board';
    sfx(look === 'board' ? 'wood' : 'soft', { ...w, strength: 0.5 });
    sfx('click', { ...w, pitch: { board: 1.3, cardboard: 0.8, rope: 1 }[look] });
    if (this.game.building) this.game.refresh();
    return true;
  }

  /** The long-press ring around finger p, filled up to k (1: full; 0 or less: none). */
  private ring(k: number, p: Ptr) {
    const g = this.preview;
    g.clear();
    if (k <= 0) return;
    const w = this.world(p.x, p.y), s = this.cam.scale(), r = RING_PX / s, a = -Math.PI / 2;
    g.circle(w.x, w.y, r).stroke({ width: 9 / s, color: 0xfff4e6, alpha: 0.7 });
    g.moveTo(w.x, w.y - r).arc(w.x, w.y, r, a, a + 2 * Math.PI * Math.min(k, 1)).stroke({ width: 5 / s, color: 0x2b2118, cap: 'round' });
  }

  /**
   * The world stands still: move the dragged group rigidly to the finger (turned by two fingers or
   * the wheel), so joints between its parts stay intact. Its tacks come along.
   */
  private moveFrozen(m: Extract<Mode, { kind: 'drag' }>, w: Vec) {
    const game = this.game;
    let da = m.targetAngle - m.part.body.rotation();
    da = Math.atan2(Math.sin(da), Math.cos(da));
    const grabbed = game.localToWorld(m.part, m.local);
    const moved = new Set<Part>(), carry = game.fluid.carry(m.parts);
    for (const q of m.parts) {
      if (q.removed) continue;
      const t = q.body.translation();
      const r = rot(da, { x: t.x - grabbed.x, y: t.y - grabbed.y });
      q.body.setTranslation({ x: w.x + r.x, y: w.y + r.y }, true);
      q.body.setRotation(q.body.rotation() + da, true);
      q.body.setLinvel({ x: 0, y: 0 }, true);
      q.body.setAngvel(0, true);
      moved.add(q);
    }
    game.world.propagateModifiedBodyPositionsToColliders();
    carry();
    for (const pin of [...game.pins]) if (moved.has(pin.part)) game.movePin(pin);
  }

  private poke(e: Entity, part: Part, p: Vec) {
    if (this.game.building) {
      e.def.buildPoke?.(this.game, e, part, p);
      for (const q of e.parts) if (!q.removed) { q.body.setLinvel({ x: 0, y: 0 }, true); q.body.setAngvel(0, true); }
      return;
    }
    if (e.def.poke?.(this.game, e, part, p)) return;
    const t = part.body.translation();
    const m = part.body.mass();
    part.body.applyImpulseAtPoint({ x: (t.x > p.x ? 1 : -1) * m * 2.5, y: -m * 1 }, p, true);
  }

  /**
   * The room to save (autosave, photo, share link): as it is, or while building with something in
   * the finger, as it was before the finger took it (not floating where the finger has it).
   */
  snapshot(): Snapshot {
    const m = this.mode;
    return m.kind === 'drag' && m.before && this.game.building ? m.before : this.game.save();
  }

  // --- pins ------------------------------------------------------------------------------------

  /** fromTray: taken from the tray (or beside it), not off something in the room: a line leads from the tray to it, which misses one. */
  startPinDrag(ev: PointerEvent, fromEdge = false, fromTray = true) {
    const m = this.mode, id = this.ptrs.keys().next().value;
    if (m.kind === 'drag' && this.game.building && id !== undefined && id !== ev.pointerId) this.heldUp = { id, group: m.group, entity: m.entity, part: m.part };
    this.dropDrag();
    const ghost = document.createElement('img');
    ghost.src = spriteUrl('pin');
    ghost.className = 'pin-ghost';
    const line = fromTray ? document.createElement('div') : undefined;
    if (line) { line.className = 'pin-line'; document.body.append(line); document.body.classList.add('tack-out'); }
    document.body.appendChild(ghost);
    const pin: Extract<Mode, { kind: 'pin' }> = { kind: 'pin', ghost, fromEdge, id: ev.pointerId, line };
    this.mode = pin;
    this.placeGhost(pin, ev.clientX, ev.clientY);
  }

  /** Lets go of what heldUp held, as a lift does, unless a tack holds it now. */
  private letGoHeldUp() {
    const h = this.heldUp;
    this.heldUp = null;
    if (!h || !this.game.building || h.part.removed) return;
    const group = new Set(h.group.flatMap((g) => rigidGroup(this.game, g)));
    if (this.game.pins.some((q) => group.has(q.entity))) return;
    buildRelease(this.game, h.group, h.entity, h.part, this.gap());
    this.game.refresh();
  }

  /**
   * The dragged tack follows the finger, at (x, y): what it would pin there wiggles once and gets a
   * ring at the spot; over nothing it pins (a fixed board too) it fades.
   */
  private placeGhost(m: Extract<Mode, { kind: 'pin' }>, x: number, y: number) {
    const g = m.ghost, s = 0.3 * this.cam.scale();
    g.style.width = `${s * 0.83}px`;
    g.style.height = `${s}px`;
    g.style.left = `${x - s * 0.42}px`;
    g.style.top = `${y - s * 0.9}px`;
    if (m.line) {
      const t = document.querySelector('.pin-tray')!.getBoundingClientRect(), x0 = (t.left + t.right) / 2, y0 = (t.top + t.bottom) / 2;
      m.line.style.left = `${x0}px`;
      m.line.style.top = `${y0}px`;
      m.line.style.width = `${Math.hypot(x - x0, y - y0)}px`;
      m.line.style.transform = `rotate(${Math.atan2(y - y0, x - x0)}rad)`;
    }
    let spot = document.elementFromPoint(x, y) === this.canvas ? this.game.pinSpot(this.world(x, y), GRAB_PX / this.cam.scale()) : null;
    if (spot?.entity.def.kind === 'stroke' && !isLoose(spot.entity) && !this.armAt(spot.world)) spot = null;
    g.classList.toggle('nothing', !spot);
    if (spot && spot.entity !== m.target) spot.entity.rt.wiggle = performance.now();
    m.target = spot?.entity;
    this.preview.clear();
    if (spot) this.preview.circle(spot.world.x, spot.world.y, 0.13).fill({ color: 0xffd43b, alpha: 0.6 }).stroke({ width: 0.03, color: 0x2b2118 });
  }

  /** Whether a tack at `at` on a fixed board makes it a pinwheel's arm. */
  private armAt(at: Vec) { return [...this.game.entities.values()].some((o) => o.def.takesArm?.(this.game, o, at)); }

  // --- helpers ---------------------------------------------------------------------------------

  /** The tack whose drawn sprite is nearest p, within radius. */
  private tackNear(p: Vec, radius: number): Pin | null {
    let best: Pin | null = null, bd = radius;
    for (const pin of this.game.pins) {
      const d = tackDist(pin, p);
      if (d < bd) { bd = d; best = pin; }
    }
    return best;
  }

  private pair(): [Ptr, Ptr] { const [a, b] = [...this.ptrs.values()]; return [a, b]; }
  private pairAngle() { const [a, b] = this.pair(); return Math.atan2(b.y - a.y, b.x - a.x); }
  private pairGesture() {
    const [a, b] = this.pair();
    return { dist: Math.max(10, Math.hypot(b.x - a.x, b.y - a.y)), mid: { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 } };
  }

  /** The tack in hand goes, and the finger holds nothing more. */
  private dropGhost(m: Extract<Mode, { kind: 'pin' }>) {
    m.ghost.remove();
    m.line?.remove();
    this.preview.clear();
    document.body.classList.remove('tack-out');
    this.mode = { kind: 'none' };
  }

  private cancelDraw() { if (this.mode.kind === 'draw') { this.preview.clear(); this.mode = { kind: 'none' }; } }

  /** Drops whatever the finger is doing (a drag ends where it is, without the release guides). */
  cancel() { this.dropDrag(); this.cancelDraw(); }

  /**
   * Drops whatever the finger is doing, but while building a drag is let go as a lift there does
   * (just above something, it sits down on it): play pressed mid-drag.
   */
  letGo() {
    if (this.heldUp) this.letGoHeldUp();
    const m = this.mode;
    if (m.kind !== 'drag' || !this.game.building || m.part.removed || (m.offset && !m.dragged)) { this.cancel(); return; }
    this.release();
    buildRelease(this.game, m.group, m.entity, m.part, this.gap());
    this.game.refresh();
  }

  private drawPreview(pts: Vec[]) {
    const g = this.preview;
    g.clear();
    g.moveTo(pts[0].x, pts[0].y);
    for (const p of pts.slice(1)) g.lineTo(p.x, p.y);
    g.stroke({ width: RADIUS * 2, color: 0x2b2118, alpha: 0.5, cap: 'round', join: 'round' });
  }
}

/** Distance from p to a tack as drawn (its sprite's box; the head sits above the point it pins). */
function tackDist(pin: Pin, p: Vec) {
  const v = pin.view, x0 = v.x - v.width * v.anchor.x, y0 = v.y - v.height * v.anchor.y;
  return Math.hypot(Math.max(x0 - p.x, 0, p.x - x0 - v.width), Math.max(y0 - p.y, 0, p.y - y0 - v.height));
}

/** Whether the part hangs on something outside its own object: a pin, a weld, a string. */
function attached(game: Game, e: Entity, part: Part) {
  let found = false;
  game.world.impulseJoints.forEachJointHandleAttachedToRigidBody(part.body.handle, (h) => {
    const j = game.world.getImpulseJoint(h);
    if (!j || !game.links(j)) return;
    for (const b of [j.body1(), j.body2()]) {
      if (b.handle === part.body.handle) continue;
      const ud = b.userData as { entity: Entity } | undefined;
      if (b === game.ground || b.handle === game.ground.handle || (ud && ud.entity !== e)) found = true;
    }
  });
  return found;
}
