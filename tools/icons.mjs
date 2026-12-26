// App icons: a toast popping out of the toaster on the game's cream background, from the game's own
// sprites. Writes public/icon-192.png, icon-512.png, icon-maskable-512.png (more margin: launchers
// crop it to a circle or squircle) and apple-touch-icon.png. Rerun after changing those sprites:
//   node tools/icons.mjs
import { chromium } from 'playwright';
import fs from 'node:fs';

const svg = (name) => `data:image/svg+xml;base64,${fs.readFileSync(`src/sprites/${name}.svg`).toString('base64')}`;
/** The icon at `size` px; the picture fills `fill` of it (the rest is background). */
const html = (size, fill) => {
  const s = (size * fill) / 100; // toaster 100 units wide, bread 48, centered as a pair
  return `<body style="margin:0"><div style="width:${size}px;height:${size}px;background:#fff4e6;position:relative">
    <div style="position:absolute;left:${(size - 100 * s) / 2}px;top:${(size - 112 * s) / 2}px;width:${100 * s}px;height:${112 * s}px">
      <img src="${svg('bread')}" style="position:absolute;width:${48 * s}px;left:${30 * s}px;top:0;transform:rotate(-14deg)">
      <img src="${svg('toaster')}" style="position:absolute;width:${100 * s}px;left:0;bottom:0">
    </div></div></body>`;
};

const browser = await chromium.launch();
const page = await browser.newPage();
for (const [file, size, fill] of [['icon-192.png', 192, 0.8], ['icon-512.png', 512, 0.8], ['icon-maskable-512.png', 512, 0.6], ['apple-touch-icon.png', 180, 0.75]]) {
  await page.setViewportSize({ width: size, height: size });
  await page.setContent(html(size, fill));
  await page.waitForLoadState('load');
  await page.screenshot({ path: `public/${file}`, clip: { x: 0, y: 0, width: size, height: size } });
}
await browser.close();
