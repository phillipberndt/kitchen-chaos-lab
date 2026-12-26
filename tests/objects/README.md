Per-object checks, picked up by `tests/run.mjs`. One file per object kind, `<kind>.mjs`:

```js
export const checks = [
  { name: 'marble rolls down a ramp', fn: () => {
    const { game, makeStroke } = window.kcl;
    t.reset();
    // ... t.run(seconds) steps the world; return true or { ok, ...details }
    return { ok: true };
  } },
];
```
