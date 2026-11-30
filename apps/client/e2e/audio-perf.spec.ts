import { test } from "@playwright/test";
// Quick soundtrack check per level (ART_QA=1): 16 s at each level for each mode, through the game's
// music chain. Reports render speed, loudness, peaks and band balance (dB relative to the full mix:
// low < 150 Hz, presence ~3.5 kHz, air > 7 kHz).
test.skip(!process.env.ART_QA, "audio QA only");
test("soundtrack per level", async ({ page }) => {
  test.setTimeout(900_000);
  await page.addInitScript(() => localStorage.setItem("e2e-hooks", "1"));
  await page.goto("/");
  await page.waitForFunction(() => !!(window as any).__music);
  await page.evaluate(() => { window.requestAnimationFrame = () => 0; });
  for (const lite of process.env.LITE ? [false, true] : [false])
  for (const mute of (process.env.MUTE ?? "").split(","))
  for (const style of (process.env.STYLES ?? "city,temple,menu").split(",")) for (const level of style === "menu" ? [0] : (process.env.LEVELS ?? "0,1,2,3,4,5").split(",").map(Number)) {
    const r = await page.evaluate(async ([style, level, lite, mute]) => {
      (globalThis as any).__qaMute = mute;
      const SR = 44100, SECS = 16;
      const ctx = new OfflineAudioContext(2, SR * SECS, SR);
      const out = ctx.createGain(); out.gain.value = 0.75;
      const comp = ctx.createDynamicsCompressor();
      comp.threshold.value = -20; comp.knee.value = 8; comp.ratio.value = 3; comp.attack.value = 0.004; comp.release.value = 0.18;
      const lim = ctx.createDynamicsCompressor();
      lim.threshold.value = -1.5; lim.knee.value = 0; lim.ratio.value = 20; lim.attack.value = 0.001; lim.release.value = 0.08;
      out.connect(comp).connect(lim).connect(ctx.destination);
      const M = (window as any).__music;
      (window as any).__bank ??= new Map();
      const o = new M.Orchestra(ctx, out, style, new M.SampleBank(ctx), () => level, lite);
      await o.whenReady();
      o.render(0.1, SECS - 0.5);
      const t = performance.now();
      const buf = await ctx.startRendering();
      const ms = performance.now() - t;
      const L = buf.getChannelData(0);
      const band = async (type: BiquadFilterType, f: number, q = 0.7) => {
        const c2 = new OfflineAudioContext(1, buf.length, SR);
        const src = c2.createBufferSource(); src.buffer = buf;
        const fl = c2.createBiquadFilter(); fl.type = type; fl.frequency.value = f; fl.Q.value = q;
        src.connect(fl).connect(c2.destination); src.start();
        return (await c2.startRendering()).getChannelData(0);
      };
      const a = SR * 2, b = L.length - SR;
      const rms = (d: Float32Array) => { let s = 0; for (let i = a; i < b; i++) s += d[i]! * d[i]!; return 20 * Math.log10(Math.sqrt(s / (b - a)) + 1e-9); };
      let peak = 0; for (let i = a; i < b; i++) peak = Math.max(peak, Math.abs(L[i]!));
      const full = rms(L);
      const f1 = (x: number) => Math.round(x * 10) / 10;
      return { realtimeX: f1((SECS * 1000) / ms), rmsDb: f1(full), peak: f1(peak * 100) / 100, low: f1(rms(await band("lowpass", 150)) - full), presence: f1(rms(await band("bandpass", 3500, 0.9)) - full), air: f1(rms(await band("highpass", 7000)) - full) };
    }, [style, level, lite, mute] as const);
    console.log(`${style}${lite ? " (lite)" : ""}${mute ? ` -${mute}` : ""} L${level}`, JSON.stringify(r));
  }
});
