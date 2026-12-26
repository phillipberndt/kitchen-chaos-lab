Clumsy-player scenarios, picked up by `tests/clumsy.mjs`. One file per scenario, default-exporting
`{ name, idea, setup, play, goal }`; see the built-in scenarios at the top of `tests/clumsy.mjs`.
`setup` and `goal` run in the page (named entities go in `window.S`), `play(p)` drives the sloppy
finger: `p.drag(from, to)`, `p.tap(w)`, `p.draw(points)`, `p.pin(w)`, `p.wait(ms)`, `p.at(pageFn)`,
`p.expect(label, pageFn)`, `p.dragFromScreen(x, y, to, holdMs)` (from a screen point), and for building `p.press(w)` (long press), `p.fromSlot(i, to)`,
`p.toSlot(from, i)`, `p.button(selector)`, `p.play()`. Setup runs in build mode and the harness
presses play before `play(p)`; a scenario with `build: true` builds first and presses play itself.
