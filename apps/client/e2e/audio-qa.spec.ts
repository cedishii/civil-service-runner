import { test } from "@playwright/test";
import { writeFileSync, mkdirSync } from "node:fs";

// Renders the built-in soundtrack offline through all intensity levels, reports loudness per level
// and peaks, and writes WAV previews (run with ART_QA=1).
const DIR = process.env.ART_QA_DIR ?? "test-results/art";
test.skip(!process.env.ART_QA, "audio QA only");

for (const name of (process.env.SCORES ?? "TempleScore,CityScore,MenuScore").split(",")) {
  test(`render ${name}`, async ({ page }) => {
    test.setTimeout(600_000);
    await page.addInitScript(() => localStorage.setItem("e2e-hooks", "1"));
    await page.goto("/");
    await page.waitForFunction(() => !!(window as any).__music);
    const res = await page.evaluate(async (name) => {
      const SR = 44100;
      const SEG = name === "MenuScore" ? 20 : 10; // seconds per intensity level
      const levels = name === "MenuScore" ? 1 : 5;
      const ctx = new OfflineAudioContext(2, SR * SEG * levels, SR);
      const out = ctx.createGain();
      out.gain.value = 0.75; // the default music volume
      // same compressor as the game's music bus
      const comp = ctx.createDynamicsCompressor();
      comp.threshold.value = -20; comp.knee.value = 8; comp.ratio.value = 3; comp.attack.value = 0.004; comp.release.value = 0.18;
      const makeup = ctx.createGain(); makeup.gain.value = 1.0;
      const lim = ctx.createDynamicsCompressor();
      lim.threshold.value = -1.5; lim.knee.value = 0; lim.ratio.value = 20; lim.attack.value = 0.001; lim.release.value = 0.08;
      out.connect(comp).connect(makeup).connect(lim).connect(ctx.destination);
      const Score = (window as any).__music[name];
      const s = new Score(ctx, out);
      (s as any).nextTime = 0.05;
      for (let l = 0; l < levels; l++) {
        s.setLevel(l);
        s.scheduleUntil((l + 1) * SEG);
      }
      const buf = await ctx.startRendering();
      const L = buf.getChannelData(0);
      const perLevel: { rms: number; peak: number }[] = [];
      for (let l = 0; l < levels; l++) {
        let sum = 0, peak = 0;
        const a = Math.floor((l * SEG + SEG * 0.5) * SR), b = Math.floor((l + 1) * SEG * SR);
        for (let i = a; i < b; i++) { sum += L[i]! * L[i]!; peak = Math.max(peak, Math.abs(L[i]!)); }
        perLevel.push({ rms: +(20 * Math.log10(Math.sqrt(sum / (b - a)) + 1e-9)).toFixed(1), peak: +peak.toFixed(3) });
      }
      // largest jump in short-term loudness between consecutive 250 ms windows (spikes)
      let maxJump = 0, prev = -100;
      for (let i = 0; i + SR / 4 < L.length; i += SR / 4) {
        let sum = 0;
        for (let k = i; k < i + SR / 4; k++) sum += L[k]! * L[k]!;
        const db = 20 * Math.log10(Math.sqrt(sum / (SR / 4)) + 1e-9);
        if (prev > -60 && db > prev) maxJump = Math.max(maxJump, db - prev);
        prev = db;
      }
      // 16-bit WAV
      const n = buf.length, ch = 2;
      const ab = new ArrayBuffer(44 + n * ch * 2);
      const v = new DataView(ab);
      const w = (o: number, s: string) => [...s].forEach((c, i) => v.setUint8(o + i, c.charCodeAt(0)));
      w(0, "RIFF"); v.setUint32(4, 36 + n * ch * 2, true); w(8, "WAVE"); w(12, "fmt "); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, ch, true);
      v.setUint32(24, SR, true); v.setUint32(28, SR * ch * 2, true); v.setUint16(32, ch * 2, true); v.setUint16(34, 16, true); w(36, "data"); v.setUint32(40, n * ch * 2, true);
      const R = buf.getChannelData(1);
      for (let i = 0; i < n; i++) for (let c = 0; c < ch; c++) v.setInt16(44 + (i * ch + c) * 2, Math.max(-1, Math.min(1, (c ? R : L)[i]!)) * 32767, true);
      let bin = "";
      const bytes = new Uint8Array(ab);
      for (let i = 0; i < bytes.length; i += 32768) bin += String.fromCharCode(...bytes.subarray(i, i + 32768));
      return { perLevel, maxJump: +maxJump.toFixed(1), wav: btoa(bin) };
    }, name);
    mkdirSync(DIR, { recursive: true });
    writeFileSync(`${DIR}/music-${name}.wav`, Buffer.from(res.wav, "base64"));
    console.log(name, JSON.stringify(res.perLevel), "max 250ms jump dB:", res.maxJump);
  });
}
