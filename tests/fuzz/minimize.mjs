// Minimizes a failing fuzz plan: node tests/fuzz/minimize.mjs <jsonl> <seed> <problemKind> [filter-substring]
// Writes tests/out/min-<seed>-<kind>.json (run it with: node tests/fuzz/fuzz.mjs --plan <file> [--shot]).
import fs from 'node:fs';
import { execFileSync } from 'node:child_process';
const [file, seedS, kind, sub] = process.argv.slice(2);
const r = fs.readFileSync(file, 'utf8').trim().split('\n').map(JSON.parse).find((x) => x.seed === +seedS);
let plan = r.plan;
const tmp = `tests/out/.try-${seedS}.json`;
function fails(p) {
  fs.writeFileSync(tmp, JSON.stringify(p));
  try {
    const o = JSON.parse(execFileSync('node', ['tests/fuzz/fuzz.mjs', '--plan', tmp], { encoding: 'utf8', timeout: 180000 }).trim().split('\n').pop());
    const pr = o.problems.find((q) => q.k === kind && (!sub || JSON.stringify(q).includes(sub)));
    return pr ? o : null;
  } catch (e) { return null; }
}
let last = fails(plan);
if (!last) { console.log('does not reproduce in a fresh page'); process.exit(1); }
// Remove objects (re-indexing pokes), pokes, strokes, one at a time until nothing more can go.
const without = (p, i) => ({ ...p, objs: p.objs.filter((_, k) => k !== i), pokes: p.pokes.filter((q) => q.obj !== i).map((q) => ({ ...q, obj: q.obj > i ? q.obj - 1 : q.obj })) });
let changed = true;
while (changed) {
  changed = false;
  for (let i = plan.objs.length - 1; i >= 0; i--) { const p = without(plan, i); const o = fails(p); if (o) { plan = p; last = o; changed = true; } }
  for (let i = plan.pokes.length - 1; i >= 0; i--) { const p = { ...plan, pokes: plan.pokes.filter((_, k) => k !== i) }; const o = fails(p); if (o) { plan = p; last = o; changed = true; } }
  for (let i = plan.strokes.length - 1; i >= 0; i--) {
    const p = { ...plan, strokes: plan.strokes.filter((_, k) => k !== i), objs: plan.objs.map((o) => o.how === 'onStroke' ? (o.stroke === i ? { ...o, how: 'add' } : { ...o, stroke: o.stroke > i ? o.stroke - 1 : o.stroke }) : o) };
    const o = fails(p); if (o) { plan = p; last = o; changed = true; }
  }
}
const out = `tests/out/min-${seedS}-${kind}.json`;
fs.writeFileSync(out, JSON.stringify(plan, null, 1));
console.log(out, plan.objs.map((o) => `${o.kind}(${o.how}${o.on ? ',on' : ''}${o.flip ? ',flip' : ''})`).join(' '), 'pokes', plan.pokes.length, 'strokes', plan.strokes.length, JSON.stringify(last.problems.find((q) => q.k === kind)));
