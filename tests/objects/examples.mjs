// Example machines (src/examples, built by tools/examples.mjs): each one, loaded and played, reaches
// its finale by itself, whatever the physics seed.
import { examples, finaleTimes } from '../../tools/examples.mjs';

const names = JSON.stringify(examples.map((x) => x.name).sort());

export const checks = [
  { name: 'every example file has its machine in tools/examples.mjs', fn: `(() => {
    const files = Object.keys(window.kcl.examples).map((f) => f.match(/([\\w-]+)\\.json$/)[1]).sort();
    return { ok: JSON.stringify(files) === ${JSON.stringify(names)}, files };
  })()` },
  ...examples.map((x) => ({
    name: `${x.name}: ${x.idea}`,
    fn: `(() => {
      const times = (${finaleTimes})(window.kcl.examples['./examples/${x.name}.json'], ${x.finale}, [1, 2, 3]);
      return { ok: times.every((s) => s !== null && s < 20), times };
    })()`,
  })),
];
