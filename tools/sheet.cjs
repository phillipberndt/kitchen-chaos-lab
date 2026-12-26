// Render SVGs to PNG and build a contact sheet per variant.
// Usage: node tools/sheet.cjs <dir> [<dir> ...]   (writes sheet.png in the current dir)
// One row per dir, of its *.svg (rendered in a temporary dir) and *.png.
const { chromium } = require(process.env.PLAYWRIGHT || require.resolve('playwright', { paths: [__dirname] }));
const fs = require('fs');
const os = require('os');
const path = require('path');

(async () => {
  const variants = process.argv.slice(2);
  const browser = await chromium.launch();
  const page = await browser.newPage();
  const rows = [], tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'sheet-'));
  for (const v of variants) {
    const dir = path.resolve(v);
    const names = [...new Set(fs.readdirSync(dir).map((f) => f.replace(/\.(svg|png)$/, '')))].sort();
    const cells = [];
    for (const n of names) {
      const svg = path.join(dir, n + '.svg');
      let png = path.join(dir, n + '.png');
      if (fs.existsSync(svg)) {
        png = path.join(tmp, n + '.png');
        await page.setViewportSize({ width: 512, height: 512 });
        await page.setContent(`<body style="margin:0;background:transparent">${fs.readFileSync(svg, 'utf8').replace('<svg', '<svg width="512" height="512"')}</body>`);
        await page.screenshot({ path: png, omitBackground: true });
      }
      cells.push(`<img src="data:image/png;base64,${fs.readFileSync(png).toString('base64')}">`);
    }
    rows.push(`<div class="row"><b>${path.basename(v)}</b>${cells.join('')}</div>`);
  }
  await page.setViewportSize({ width: 1400, height: 200 * variants.length });
  await page.setContent(`<style>body{margin:0;background:#f3ead8;font:20px sans-serif}.row{display:flex;flex-wrap:wrap;align-items:center;border-bottom:2px solid #ccc}b{width:110px;padding-left:10px}img{width:190px;height:190px;object-fit:contain}</style>${rows.join('')}`);
  const sheet = path.resolve('sheet.png');
  await page.screenshot({ path: sheet, fullPage: true });
  console.log(sheet);
  await browser.close();
  fs.rmSync(tmp, { recursive: true, force: true });
})();
