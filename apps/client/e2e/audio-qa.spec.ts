import { test } from "@playwright/test";
import { writeFileSync, mkdirSync } from "node:fs";

// Renders each mode's soundtrack offline through a whole escalating run (two phrases per level,
// levels 0..5), through the same compressor and limiter as the game, and reports per level:
// loudness, peaks, band balance (is anything harsh or boomy?), and which instruments play.
// Writes a WAV of the whole progression to listen to (run with ART_QA=1).
const DIR = process.env.ART_QA_DIR ?? "test-results/art";
test.skip(!process.env.ART_QA, "audio QA only");

for (const style of (process.env.STYLES ?? "city,temple,menu").split(",")) {
  test(`render ${style}`, async ({ page }) => {
    test.setTimeout(1_500_000);
    await page.addInitScript(() => localStorage.setItem("e2e-hooks", "1"));
    await page.goto("/");
    await page.waitForFunction(() => !!(window as any).__music);
    page.on("console", (m) => m.text().includes(" ms") && console.log("page:", m.text()));
    // stop the lobby's 3D view so it doesn't compete with the render
    await page.evaluate(() => { window.requestAnimationFrame = () => 0; });
    const res = await page.evaluate(async ([style, secsOverride]) => {
      const SR = 44100;
      const PER = style === "menu" ? 4 : 2; // phrases per level
      const LEVELS = style === "menu" ? 1 : 6;
      const SECS = Number(secsOverride) || (style === "menu" ? 85 : 190);
      const T0 = performance.now();
      const lap = (what: string) => console.log(what, Math.round(performance.now() - T0), "ms");
      const ctx = new OfflineAudioContext(2, SR * SECS, SR);
      const out = ctx.createGain();
      out.gain.value = 0.75; // the default music volume
      const comp = ctx.createDynamicsCompressor();
      comp.threshold.value = -20; comp.knee.value = 8; comp.ratio.value = 3; comp.attack.value = 0.004; comp.release.value = 0.18;
      const lim = ctx.createDynamicsCompressor();
      lim.threshold.value = -1.5; lim.knee.value = 0; lim.ratio.value = 20; lim.attack.value = 0.001; lim.release.value = 0.08;
      out.connect(comp).connect(lim).connect(ctx.destination);
      const M = (window as any).__music;
      const bank = new M.SampleBank(ctx);
      const starts: number[] = [];
      let k = 0;
      const o = new M.Orchestra(ctx, out, style, bank, (t: number) => {
        starts.push(t);
        return Math.min(LEVELS - 1, Math.floor(k++ / PER));
      });
      o.stats = {};
      await o.whenReady();
      lap("samples ready");
      o.render(0.1, SECS - 4);
      lap("scheduled");
      const buf = await ctx.startRendering();
      lap("rendered");
      const L = buf.getChannelData(0), R = buf.getChannelData(1);
      // level boundaries (every PER phrases)
      const bounds: number[] = [];
      for (let l = 0; l < LEVELS; l++) bounds.push(starts[l * PER] ?? SECS);
      bounds.push(Math.min(SECS - 4, starts[LEVELS * PER] ?? SECS - 4));
      const db = (x: number) => +(20 * Math.log10(x + 1e-9)).toFixed(1);
      const rms = (d: Float32Array, a: number, b: number) => { let s = 0; for (let i = a; i < b; i++) s += d[i]! * d[i]!; return Math.sqrt(s / Math.max(1, b - a)); };
      // band energy through filters, rendered offline from the mix
      const band = async (type: BiquadFilterType, f: number, q = 0.7) => {
        const c2 = new OfflineAudioContext(1, buf.length, SR);
        const src = c2.createBufferSource(); src.buffer = buf;
        const fl = c2.createBiquadFilter(); fl.type = type; fl.frequency.value = f; fl.Q.value = q;
        src.connect(fl).connect(c2.destination); src.start();
        return (await c2.startRendering()).getChannelData(0);
      };
      lap("before bands");
      const low = await band("lowpass", 150), pres = await band("bandpass", 3500, 0.9), air = await band("highpass", 7000);
      const perLevel = [] as any[];
      for (let l = 0; l < LEVELS; l++) {
        const a = Math.floor(bounds[l]! * SR), b = Math.floor(bounds[l + 1]! * SR);
        let peak = 0; for (let i = a; i < b; i++) peak = Math.max(peak, Math.abs(L[i]!), Math.abs(R[i]!));
        const full = rms(L, a, b);
        perLevel.push({ level: l, from: +bounds[l]!.toFixed(1), rmsDb: db(full), peak: +peak.toFixed(3), lowDb: db(rms(low, a, b)) - db(full), presenceDb: db(rms(pres, a, b)) - db(full), airDb: db(rms(air, a, b)) - db(full), notes: o.stats[l] });
      }
      // 16-bit WAV
      const n = buf.length, ch = 2;
      const ab = new ArrayBuffer(44 + n * ch * 2);
      const v = new DataView(ab);
      const w = (o: number, s: string) => [...s].forEach((c, i) => v.setUint8(o + i, c.charCodeAt(0)));
      w(0, "RIFF"); v.setUint32(4, 36 + n * ch * 2, true); w(8, "WAVE"); w(12, "fmt "); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, ch, true);
      v.setUint32(24, SR, true); v.setUint32(28, SR * ch * 2, true); v.setUint16(32, ch * 2, true); v.setUint16(34, 16, true); w(36, "data"); v.setUint32(40, n * ch * 2, true);
      for (let i = 0; i < n; i++) for (let c = 0; c < ch; c++) v.setInt16(44 + (i * ch + c) * 2, Math.max(-1, Math.min(1, (c ? R : L)[i]!)) * 32767, true);
      const bytes = new Uint8Array(ab);
      const parts: string[] = [];
      for (let i = 0; i < bytes.length; i += 32768) parts.push(String.fromCharCode(...bytes.subarray(i, i + 32768)));
      lap("encoded");
      return { perLevel, wav: btoa(parts.join("")) };
    }, [style, process.env.SECS ?? ""] as const);
    mkdirSync(DIR, { recursive: true });
    writeFileSync(`${DIR}/soundtrack-${style}.wav`, Buffer.from(res.wav, "base64"));
    writeFileSync(`${DIR}/soundtrack-${style}.json`, JSON.stringify(res.perLevel, null, 1));
    for (const l of res.perLevel) console.log(style, JSON.stringify(l));
  });
}
