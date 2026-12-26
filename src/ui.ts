// HTML overlay: the big play/stop button, the toolbar and the Polaroid strip (the object column is
// column.ts). Icons only, no text.
import { isMuted, setMuted, sfx } from './sound';
import { spriteUrl } from './view';

const ink = 'stroke="#2b2118" stroke-width="7" stroke-linecap="round" stroke-linejoin="round"';

export const ICONS = {
  play: `<svg viewBox="0 0 100 100"><path d="M34 22 L78 50 L34 78 Z" fill="#8ce99a" ${ink}/></svg>`,
  pause: `<svg viewBox="0 0 100 100"><rect x="26" y="22" width="16" height="56" rx="5" fill="#ffd43b" ${ink}/><rect x="58" y="22" width="16" height="56" rx="5" fill="#ffd43b" ${ink}/></svg>`,
  undo: `<svg viewBox="0 0 100 100"><path d="M30 40 C40 22 74 22 78 50 C80 70 62 80 44 76" fill="none" ${ink}/><path d="M18 26 L30 42 L46 32" fill="none" ${ink}/></svg>`,
  camera: `<svg viewBox="0 0 100 100"><rect x="14" y="30" width="72" height="50" rx="10" fill="#74c0fc" ${ink}/><path d="M36 30 L42 20 H58 L64 30" fill="#74c0fc" ${ink}/><circle cx="50" cy="55" r="14" fill="#fff4e6" ${ink}/></svg>`,
  share: `<svg viewBox="0 0 100 100"><circle cx="28" cy="50" r="11" fill="#b197fc" ${ink}/><circle cx="72" cy="26" r="11" fill="#b197fc" ${ink}/><circle cx="72" cy="74" r="11" fill="#b197fc" ${ink}/><path d="M38 45 L62 31 M38 55 L62 69" ${ink}/></svg>`,
  home: `<svg viewBox="0 0 100 100"><path d="M64 26 V16 H74 V36" fill="#e8a265" ${ink}/><path d="M24 48 V84 H76 V48" fill="#fff4e6" ${ink}/><path d="M14 52 L50 18 L86 52" fill="#ff6b6b" ${ink}/><rect x="42" y="60" width="16" height="24" rx="2" fill="#ffa94d" ${ink}/></svg>`,
  broom: `<svg viewBox="0 0 100 100"><rect x="57" y="6" width="12" height="50" rx="6" transform="rotate(28 63 31)" fill="#e8a265" ${ink}/><path d="M36 44 L64 58 L54 88 Q32 86 16 72 Z" fill="#ffd43b" ${ink}/><path d="M29 74 L40 55 M41 80 L51 60" fill="none" stroke="#2b2118" stroke-width="4" stroke-linecap="round"/></svg>`,
  rewind: `<svg viewBox="0 0 100 100"><path d="M50 26 L22 50 L50 74 Z M80 26 L52 50 L80 74 Z" fill="#63e6be" ${ink}/></svg>`,
  sound: `<svg viewBox="0 0 100 100"><path d="M18 40 H34 L54 22 V78 L34 60 H18 Z" fill="#ffd43b" ${ink}/><path d="M66 36 Q76 50 66 64 M74 26 Q90 50 74 74" fill="none" ${ink}/></svg>`,
  muted: `<svg viewBox="0 0 100 100"><path d="M18 40 H34 L54 22 V78 L34 60 H18 Z" fill="#ced4da" ${ink}/><path d="M66 40 L84 60 M84 40 L66 60" fill="none" ${ink}/></svg>`,
  go: `<svg viewBox="0 0 100 100"><circle cx="50" cy="50" r="42" fill="#ff6b6b" ${ink}/><path d="M40 30 L70 50 L40 70 Z" fill="#fff" ${ink}/></svg>`,
  stop: `<svg viewBox="0 0 100 100"><circle cx="50" cy="50" r="42" fill="#ff6b6b" ${ink}/><rect x="33" y="33" width="34" height="34" rx="5" fill="#fff" ${ink}/></svg>`,
  reroll: `<svg viewBox="0 0 100 100"><circle cx="50" cy="50" r="44" fill="#ffd43b" ${ink}/><path d="M29.3 42.5 A22 22 0 0 1 69.1 39 M70.7 57.5 A22 22 0 0 1 30.9 61" fill="none" ${ink}/><path d="M76 35 L62.2 43 L74 47.7 Z M24 65 L37.8 57 L25.9 52.3 Z" fill="#2b2118" ${ink} stroke-width="4"/></svg>`,
};

/** Set once the tack tray's hint has been shown. */
const HINT_KEY = 'kcl-tack-hint';
/** A finger on a Polaroid that moves further than this (px) scrolls the strip instead of pressing. */
const SCROLL_PX = 10;

export interface UiHandlers {
  /** The big button: play in build mode, stop while it runs. */
  playStop(): void;
  togglePause(): boolean; // returns new paused state
  undo(): void;
  pinDown(ev: PointerEvent): void;
  photo(): void;
  rewind(): void;
  share(): void;
  home(): void;
  clearRoom(): void;
  restorePhoto(id: number): void;
  deletePhoto(id: number): void;
}

export class Ui {
  private pauseBtn: HTMLButtonElement;
  private big: HTMLButtonElement;
  private strip: HTMLElement;

  constructor(root: HTMLElement, private h: UiHandlers) {
    root.innerHTML = '';
    const bar = el('div', 'bar');
    this.pauseBtn = button(ICONS.pause, 'Pause', () => this.setPaused(h.togglePause()));
    this.pauseBtn.classList.add('hidden'); // shown while it runs (setRunning)
    const pin = el('div', 'tool pin-tray');
    pin.innerHTML = `<img src="${spriteUrl('pin')}" alt="">`.repeat(3);
    pin.title = 'Thumbtacks: drag one onto an object';
    // A tack hops out of the tray towards the room and back, as a hint that they are dragged from
    // there: the first time the game opens, and on a tap on the tray (no drag).
    const hint = () => restart(pin.children[1] as HTMLElement, 'hint');
    if (!localStorage.getItem(HINT_KEY)) setTimeout(() => { hint(); try { localStorage.setItem(HINT_KEY, '1'); } catch { /* shows again */ } }, 1500);
    let down: [number, number, number] | null = null;
    pin.addEventListener('pointerdown', (ev) => { ev.preventDefault(); down = [ev.clientX, ev.clientY, ev.timeStamp]; h.pinDown(ev); });
    pin.addEventListener('pointerup', (ev) => {
      if (!down || ev.timeStamp - down[2] > 500 || Math.hypot(ev.clientX - down[0], ev.clientY - down[1]) > 12) return;
      down = null;
      hint();
    });
    const mute = button(isMuted() ? ICONS.muted : ICONS.sound, 'Sound', () => {
      setMuted(!isMuted());
      mute.innerHTML = isMuted() ? ICONS.muted : ICONS.sound;
    }, 'tool', true);
    bar.append(button(ICONS.undo, 'Undo drawing', h.undo), pin, button(ICONS.camera, 'Snapshot', h.photo, 'tool', true),
      button(ICONS.share, 'Share', h.share), button(ICONS.home, 'Back to the start', h.home), button(ICONS.broom, 'Clear the room', h.clearRoom), mute, this.pauseBtn);
    this.big = button(ICONS.go, 'Play', h.playStop, 'play', true);
    this.strip = el('div', 'photos');
    root.append(bar, this.big, this.strip);
  }

  /** Running: the big button stops it, and pause shows. */
  setRunning(running: boolean) {
    this.big.innerHTML = running ? ICONS.stop : ICONS.go;
    this.big.title = running ? 'Stop' : 'Play';
    this.big.setAttribute('aria-label', this.big.title);
    this.pauseBtn.classList.toggle('hidden', !running);
    document.body.classList.toggle('running', running);
  }

  setPaused(p: boolean) {
    this.pauseBtn.innerHTML = p ? ICONS.play : ICONS.pause;
    document.body.classList.toggle('paused', p);
  }

  showPhotos(photos: { id: number; thumb: string }[], hasRewind: boolean) {
    this.strip.innerHTML = '';
    if (hasRewind) this.strip.append(button(ICONS.rewind, 'Rewind', this.h.rewind, 'photo rewind'));
    for (const p of photos) {
      const b = el('button', 'photo');
      b.innerHTML = `<img src="${p.thumb}" alt="">`;
      // Tap restores, long press deletes (the photo shrinks while you hold it). The pointer is
      // captured so a wobbly finger doesn't cancel the press, and the image itself takes no touches,
      // so the phone doesn't open its own long-press menu for it. A finger that moves further than
      // a wobble is scrolling the strip: neither.
      let timer = 0, from: [number, number] | null = null;
      const cancel = () => { if (timer) clearTimeout(timer); timer = 0; from = null; b.classList.remove('pressing'); };
      b.addEventListener('pointerdown', (ev) => {
        b.setPointerCapture(ev.pointerId);
        b.classList.add('pressing');
        from = [ev.clientX, ev.clientY];
        timer = window.setTimeout(() => { timer = 0; b.classList.add('gone'); setTimeout(() => this.h.deletePhoto(p.id), 200); }, 700);
      });
      b.addEventListener('pointermove', (ev) => { if (from && Math.hypot(ev.clientX - from[0], ev.clientY - from[1]) > SCROLL_PX) cancel(); });
      b.addEventListener('pointerup', () => { if (timer) { cancel(); this.h.restorePhoto(p.id); } });
      b.addEventListener('pointercancel', cancel);
      b.addEventListener('contextmenu', (ev) => ev.preventDefault());
      this.strip.append(b);
    }
  }

  /** Scrolls the strip to its end, where the newest photo is. */
  scrollToNewest() { this.strip.scrollTo({ left: this.strip.scrollWidth, behavior: 'smooth' }); }

  toast(html: string) {
    const t = el('div', 'toast');
    t.innerHTML = html;
    document.body.append(t);
    setTimeout(() => t.remove(), 2500);
  }
}

function el(tag: string, cls: string) { const e = document.createElement(tag); e.className = cls; return e; }

/** `quiet`: no tap sound (the handler makes its own). */
export function button(icon: string, title: string, fn: () => void, cls = 'tool', quiet = false) {
  const b = el('button', cls) as HTMLButtonElement;
  b.innerHTML = icon;
  b.title = title;
  b.setAttribute('aria-label', title);
  b.addEventListener('click', () => { if (!quiet) sfx('tap'); fn(); });
  return b;
}

/** Plays CSS animation class `cls` on `el` from its start. */
export function restart(el: HTMLElement, cls: string) {
  el.classList.remove(cls);
  void el.offsetWidth;
  el.classList.add(cls);
}
