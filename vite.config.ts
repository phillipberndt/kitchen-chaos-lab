import { defineConfig, Plugin } from 'vite';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

/** Writes sw.js (the service worker, see there) into the build, with the list of the build's files to keep offline. */
function serviceWorker(): Plugin {
  return {
    name: 'service-worker',
    apply: 'build',
    writeBundle(opts) {
      const dir = opts.dir!, hash = createHash('sha256');
      const files = (fs.readdirSync(dir, { recursive: true }) as string[])
        .filter((f) => fs.statSync(path.join(dir, f)).isFile() && !f.endsWith('.zip')).sort();
      for (const f of files) hash.update(f).update(fs.readFileSync(path.join(dir, f)));
      const list = ['./', ...files.filter((f) => f !== 'index.html').map((f) => `./${f.split(path.sep).join('/')}`)];
      const src = fs.readFileSync('sw.js', 'utf8')
        .replace('self.__FILES__', JSON.stringify(list)).replace('self.__VERSION__', JSON.stringify(hash.digest('hex').slice(0, 12)));
      fs.writeFileSync(path.join(dir, 'sw.js'), src);
    },
  };
}

// base './' so the build runs from any static path (tunnel, bucket, GitHub Pages).
export default defineConfig({
  base: './', server: { host: '127.0.0.1' }, preview: { host: '127.0.0.1' },
  plugins: [serviceWorker()],
});
