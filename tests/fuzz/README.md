Combination fuzzer. Drops random sets of objects (some tacked, switched on, lit, poked), runs them,
and checks for page errors, NaN, things leaving the room or flying too fast, jitter at rest,
runaway spawning, slow steps, and save/restore changing the room. Build first
(`npx vite build --minify false`), run from the repo root:

    node tests/fuzz/fuzz.mjs 0 400 8           # seeds 0..399, 8 browsers -> tests/out/fuzz-0.jsonl
    node tests/fuzz/fuzz.mjs --plan p.json      # replay one plan (add --shot for a screenshot)
    node tests/fuzz/minimize.mjs tests/out/fuzz-0.jsonl <seed> <problem>   # shrink a failure

A seed whose page does not load twice in a row (a loaded machine) is written as `{ seed, skipped }`
and printed as skipped.
