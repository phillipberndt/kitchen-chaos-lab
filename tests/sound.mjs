// Sound checks (src/sound.ts), run by tests/run.mjs. Renders every sound offline to
// tests/out/sounds/<name>.wav and checks it as data: peak level, length, clipping, DC offset.
import fs from 'node:fs';
import path from 'node:path';

/** A busy scene: a long domino run, marbles raining down, a fan, a toaster, a fire, a kettle. */
function busyScene() {
  const { game, makeStroke } = window.kcl;
  t.reset();
  for (let i = 0; i < 40; i++) game.add('domino', -14 + i * 0.45, -0.4);
  game.entities.values().next().value.parts[0].body.setAngvel(4, true);
  for (let i = 0; i < 12; i++) game.add('marble', -13 + i * 1.5, -4 - (i % 4));
  game.add('fan', 12.5, -0.35);
  const toaster = game.add('toaster', 7, -0.56);
  game.add('bread', 7, -1.4);
  game.add('kettle', 14.5, -0.5);
  const s = makeStroke(game, [{ x: -3, y: -2.5 }, { x: 0, y: -2.5 }]);
  game.addPin({ x: -2.9, y: -2.5 }); game.addPin({ x: -0.1, y: -2.5 });
  s.parts[0].T = 400;
  game.add('book', -1.5, -3.2).parts[0].T = 400;
  return toaster;
}

/** Steps the paused game frame by frame in real time (so the audio clock runs), timing the steps. */
async function runLive(frames) {
  const { game, sound } = window.kcl;
  let ms = 0;
  for (let i = 0; i < frames; i++) {
    const t0 = performance.now();
    game.step();
    sound.update();
    ms += performance.now() - t0;
    await new Promise((r) => setTimeout(r, 16));
  }
  return ms / frames;
}

export async function soundChecks({ page, browser, url, check, pass, out, helpers }) {
  await page.evaluate(() => { localStorage.clear(); });
  await page.reload();
  await page.waitForFunction(() => window.kcl?.ready, null, { timeout: 30000 });
  await helpers();

  await check('sound: before any gesture every call is a no-op', () => {
    const { sound } = window.kcl;
    sound.sfx('bang'); sound.hum('x', 'fan');
    return { ok: sound.contextState() === 'none' && sound.stats.requested === 0, state: sound.contextState() };
  });

  // A tap anywhere unlocks audio (here: on the photo strip, which does nothing else).
  await page.mouse.click(450, 20);
  await page.waitForFunction(() => window.kcl.sound.contextState() === 'running', null, { timeout: 5000 });

  await page.evaluate(`window.busyScene = ${busyScene}; window.runLive = ${runLive};`);
  await check('sound: a busy scene stays under the voice cap, with impacts and loops', async () => {
    const { game, sound } = window.kcl;
    const toaster = busyScene();
    Object.assign(sound.stats, { requested: 0, started: 0, dropped: 0, peakVoices: 0, loops: 0, peakLoops: 0, names: {} });
    await runLive(60);
    toaster.def.poke(game, toaster);
    await runLive(440);
    const s = { ...sound.stats };
    const kinds = ['wood', 'glass', 'fan', 'fire', 'pop', 'click'].filter((n) => !s.names[n]);
    return { ok: s.started > 30 && s.peakVoices <= sound.MAX_VOICES && kinds.length === 0, missing: kinds, ...s };
  });

  await check('sound: 50 dominoes landing at once, and every sound at once, stay under the voice cap', async () => {
    const { game, sound } = window.kcl;
    t.reset();
    for (let i = 0; i < 50; i++) game.add('domino', -12 + i * 0.5, -3).parts[0].body.setRotation(Math.PI / 2, true);
    Object.assign(sound.stats, { requested: 0, started: 0, dropped: 0, peakVoices: 0 });
    await runLive(90);
    const landed = { ...sound.stats };
    for (const n of sound.SFX) for (let k = 0; k < 3; k++) sound.sfx(n, { x: 0, y: -2 });
    const all = { ...sound.stats };
    return { ok: landed.started >= 3 && landed.dropped > 0 && all.peakVoices <= sound.MAX_VOICES && all.dropped > landed.dropped, landed: { started: landed.started, dropped: landed.dropped }, all: { started: all.started, dropped: all.dropped, peak: all.peakVoices } };
  });

  await check('sound: things at rest are quiet', async () => {
    const { game, sound, makeStroke } = window.kcl;
    t.reset();
    const kinds = ['toaster', 'kettle', 'book', 'domino', 'marble', 'egg', 'mousetrap', 'pinwheel', 'toycar', 'alarmclock', 'soda', 'scissors', 'keys', 'magnet', 'lamp', 'umbrella', 'ice', 'matchbox', 'balloon', 'bread'];
    kinds.forEach((k, i) => game.add(k, -14 + i * 1.5, -1));
    makeStroke(game, [{ x: -3, y: -3 }, { x: 0, y: -2.5 }]);
    game.addPin({ x: -2.9, y: -2.98 }); game.addPin({ x: -0.1, y: -2.52 });
    t.run(4);
    Object.assign(sound.stats, { requested: 0, started: 0, dropped: 0, names: {} });
    await runLive(180);
    return { ok: sound.stats.requested === 0, names: sound.stats.names };
  });

  await check('sound: a release guide stopping something mid-air is no impact', async () => {
    const { game, sound, assistRelease } = window.kcl;
    t.reset();
    const s = game.add('seesaw', 0, -0.25);
    t.run(0.5);
    // Carried sideways over the raised end and let go: the seesaw's guide stops it and drops it straight.
    const bag = game.add('sandbag', 1.0, -2.2), p = bag.parts[0];
    p.body.setGravityScale(0, true);
    game.held = p;
    for (let i = 0; i < 3; i++) { p.body.setLinvel({ x: 4, y: 0 }, true); game.step(); }
    p.body.setGravityScale(1, true);
    game.held = null;
    assistRelease(game, bag, p);
    Object.assign(sound.stats, { requested: 0, names: {} });
    await runLive(8);
    void s;
    return { ok: sound.stats.requested === 0 && Math.abs(t.pos(bag).x - 0.55) < 0.05, names: sound.stats.names, x: t.pos(bag).x };
  });

  await check('sound: with every loop slot taken, a louder loop replaces the quietest', async () => {
    const { sound } = window.kcl;
    t.reset();
    await runLive(20);
    const keep = async (n) => { for (let f = 0; f < n; f++) { for (let i = 0; i < 6; i++) sound.hum(`q${i}`, 'fan', { strength: 0.1 + i * 0.05 }); sound.hum('loud', 'ring', { strength: 1 }); sound.update(); await new Promise((r) => setTimeout(r, 16)); } };
    Object.assign(sound.stats, { loops: 0, peakLoops: 0, names: {} });
    await keep(10);
    const s = { ...sound.stats };
    await runLive(30); // all fade out
    return { ok: s.names.ring === 1 && s.peakLoops === sound.MAX_LOOPS && s.loops === 7, ...s };
  });

  await check('sound: step cost with sound on vs muted', async () => {
    const { game, sound } = window.kcl;
    const cost = async () => { busyScene(); await runLive(30); return runLive(240); };
    const on = await cost();
    sound.setMuted(true);
    const off = await cost();
    sound.setMuted(false);
    await new Promise((r) => setTimeout(r, 100));
    void game;
    console.log(`step+update ms: sound on ${on.toFixed(3)}, muted ${off.toFixed(3)}`);
    return { ok: on < off * 1.5 + 0.5, onMs: +on.toFixed(3), mutedMs: +off.toFixed(3) };
  });

  await check('sound: offline render of a crowd (14 clinks, 6 fans) is far faster than real time', async () => {
    const { sound } = window.kcl;
    let t0 = performance.now();
    const a = await sound.render('metal', 1, 2, 14);
    const metalMs = performance.now() - t0;
    t0 = performance.now();
    await sound.render('fan', 1, 2, 6);
    const fanMs = performance.now() - t0;
    let peak = 0;
    for (const x of a.left) peak = Math.max(peak, Math.abs(x));
    return { ok: metalMs < 1000 && fanMs < 1000 && peak < 0.99, metalMs: Math.round(metalMs), fanMs: Math.round(fanMs), crowdPeak: +peak.toFixed(3) };
  });

  // Listen check, as data.
  const dir = path.join(out, 'sounds');
  fs.mkdirSync(dir, { recursive: true });
  const names = await page.evaluate(() => ({ sfx: window.kcl.sound.SFX, hums: window.kcl.sound.HUMS }));
  const rows = [];
  for (const [name, loop] of [...names.sfx.map((n) => [n, false]), ...names.hums.map((n) => [n, true])]) {
    const r = await page.evaluate(async ([name, loop]) => {
      const { left, right, rate } = await window.kcl.sound.render(name, 1, loop ? 1.5 : 1.2);
      let peak = 0, sum = 0, clip = 0, last = 0, sq = 0;
      for (let i = 0; i < left.length; i++) {
        const m = (left[i] + right[i]) / 2;
        peak = Math.max(peak, Math.abs(left[i]), Math.abs(right[i]));
        if (Math.abs(left[i]) >= 0.999 || Math.abs(right[i]) >= 0.999) clip++;
        sum += m; sq += m * m;
        if (Math.abs(m) > 0.003) last = i;
      }
      // 16-bit stereo PCM for the WAV file.
      const pcm = new Int16Array(left.length * 2);
      for (let i = 0; i < left.length; i++) { pcm[2 * i] = Math.round(left[i] * 32767); pcm[2 * i + 1] = Math.round(right[i] * 32767); }
      let bin = '';
      const bytes = new Uint8Array(pcm.buffer);
      for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
      return { rate, peak, dc: sum / left.length, rms: Math.sqrt(sq / left.length), clip, dur: last / rate, pcm: btoa(bin) };
    }, [name, loop]);
    fs.writeFileSync(path.join(dir, `${name}.wav`), wav(Buffer.from(r.pcm, 'base64'), r.rate));
    const ok = r.clip === 0 && r.peak > 0.05 && r.peak < 0.99 && Math.abs(r.dc) < 0.01 && (loop || r.dur < 1);
    rows.push({ name, ok, peak: +r.peak.toFixed(3), rms: +r.rms.toFixed(3), dur: +r.dur.toFixed(3), dc: +r.dc.toFixed(4), clip: r.clip });
  }
  console.log('sound renders (peak, rms, seconds until quiet, DC offset):');
  for (const r of rows) console.log(`  ${r.ok ? ' ' : '!'} ${r.name.padEnd(9)} peak ${r.peak.toFixed(3)}  rms ${r.rms.toFixed(3)}  ${r.dur.toFixed(2)} s  dc ${r.dc}`);
  const bad = rows.filter((r) => !r.ok);
  pass(bad.length === 0, `sound: ${rows.length} renders are loud enough, short, unclipped, without DC offset (tests/out/sounds/)`, bad);

  // Mute button: remembered across reloads; muted, nothing plays.
  await page.click('button[aria-label="Sound"]');
  const m = await page.evaluate(() => { const { sound } = window.kcl; const n = sound.stats.requested; sound.sfx('bang'); return { muted: sound.isMuted(), stored: localStorage.getItem('kcl-muted'), silent: sound.stats.requested === n }; });
  await page.reload();
  await page.waitForFunction(() => window.kcl?.ready, null, { timeout: 30000 });
  const after = await page.evaluate(() => window.kcl.sound.isMuted());
  // Loaded muted, the first tap makes the audio context but leaves it suspended.
  await page.mouse.click(450, 20);
  await page.waitForTimeout(300);
  const idle = await page.evaluate(() => window.kcl.sound.contextState());
  await page.click('button[aria-label="Sound"]');
  await page.waitForTimeout(300);
  const unmuted = await page.evaluate(() => !window.kcl.sound.isMuted() && localStorage.getItem('kcl-muted') === '0' && window.kcl.sound.contextState() === 'running');
  pass(m.muted && m.stored === '1' && m.silent && after && idle === 'suspended' && unmuted, 'sound: the mute button silences, and is remembered; loaded muted, audio stays suspended', { ...m, after, idle, unmuted });

  // A browser without Web Audio: the game plays on in silence.
  {
    const ctx = await browser.newContext({ viewport: { width: 900, height: 600 } });
    await ctx.addInitScript(() => { delete window.AudioContext; delete window.webkitAudioContext; delete window.OfflineAudioContext; });
    const p = await ctx.newPage();
    const errs = [];
    p.on('pageerror', (e) => errs.push(String(e)));
    await p.goto(url);
    await p.waitForFunction(() => window.kcl?.ready, null, { timeout: 30000 });
    await p.mouse.click(450, 20);
    await p.evaluate(`window.t = { reset() { window.kcl.game.paused = true; window.kcl.game.clear(); } }; (${busyScene})(); for (let i = 0; i < 300; i++) window.kcl.game.step();`);
    await p.click('button[aria-label="Sound"]');
    const st = await p.evaluate(() => window.kcl.sound.contextState());
    pass(errs.length === 0 && st === 'none', 'sound: without Web Audio everything is a silent no-op', { errs, st });
    await ctx.close();
  }
}

function wav(pcm, rate) {
  const h = Buffer.alloc(44);
  h.write('RIFF', 0); h.writeUInt32LE(36 + pcm.length, 4); h.write('WAVE', 8);
  h.write('fmt ', 12); h.writeUInt32LE(16, 16); h.writeUInt16LE(1, 20); h.writeUInt16LE(2, 22);
  h.writeUInt32LE(rate, 24); h.writeUInt32LE(rate * 4, 28); h.writeUInt16LE(4, 32); h.writeUInt16LE(16, 34);
  h.write('data', 36); h.writeUInt32LE(pcm.length, 40);
  return Buffer.concat([h, pcm]);
}
