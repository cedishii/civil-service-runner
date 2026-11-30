import { test } from "@playwright/test";
import { mkdirSync, writeFileSync } from "node:fs";

// Profiles a real run (ART_QA=1): frame-time distribution, long frames, time in world updates vs
// the draw call, draw calls / triangles / geometries / textures, slot rebuilds, entities built, and
// JS heap with GC drops. CPU throttling (CPU_X, default 4) approximates a mid-range phone's CPU.
// Note: headless Chrome renders WebGL in software, so draw time here is far above a real GPU's.
test.skip(!process.env.ART_QA, "QA only");
test.use({ viewport: { width: 390, height: 844 }, deviceScaleFactor: Number(process.env.DPR ?? 1) });

for (const mode of (process.env.MODES ?? "city,temple").split(",")) {
  test(`profile ${mode}`, async ({ page }) => {
    test.setTimeout(400_000);
    const cdp = await page.context().newCDPSession(page);
    await page.addInitScript((m) => { localStorage.setItem("e2e-hooks", "1"); localStorage.setItem("last-mode", m); }, mode);
    await page.goto("/");
    await page.getByText("Daily goal").waitFor();
    await page.evaluate(([q, mute]) => (window as any).__store.updateSettings({ quality: q, musicMuted: mute === "1" }), [process.env.QUALITY ?? "medium", process.env.MUTE ?? "0"] as const);
    await page.getByRole("button", { name: "Play", exact: true }).click();
    await page.getByRole("button", { name: "Start run" }).click();
    await page.waitForFunction(() => (window as any).__sim?.z > 3, null, { timeout: 240_000 });
    // stay alive, take corners, answer nothing (gates resolve by lane), skip question stops
    await page.evaluate(() => setInterval(() => {
      const s = (window as any).__sim; if (!s) return;
      s.shield = true;
      const j = s.junctions?.find((k: any) => !k.resolved && !k.turned && k.z - s.z < 8 && k.z - s.z > 0);
      if (j) s.input(j.dir);
      if (s.state === "question") s.encounters?.forEach((e: any) => (e.resolved = true));
    }, 40));
    await cdp.send("Emulation.setCPUThrottlingRate", { rate: Number(process.env.CPU_X ?? 4) });
    const r = await page.evaluate(async (secs) => {
      const v = (window as any).__view;
      const p0 = { ...v.perf };
      const frames: number[] = [];
      const heap: number[] = [];
      let last = performance.now();
      const t0 = last;
      await new Promise<void>((done) => {
        const f = () => {
          const t = performance.now();
          frames.push(t - last);
          last = t;
          if (t - t0 < secs * 1000) requestAnimationFrame(f); else done();
        };
        requestAnimationFrame(f);
        const h = setInterval(() => { const m = (performance as any).memory; if (m) heap.push(m.usedJSHeapSize / 1048576); if (performance.now() - t0 > secs * 1000) clearInterval(h); }, 200);
      });
      const p1 = v.perf;
      const n = p1.frames - p0.frames;
      const sorted = [...frames].sort((a, b) => a - b);
      const q = (k: number) => +sorted[Math.floor(sorted.length * k)]!.toFixed(1);
      let gcDrops = 0;
      for (let i = 1; i < heap.length; i++) if (heap[i - 1]! - heap[i]! > 1.5) gcDrops++;
      return {
        fps: +(frames.length / secs).toFixed(1),
        frameMs: { p50: q(0.5), p95: q(0.95), p99: q(0.99), max: +sorted[sorted.length - 1]!.toFixed(1) },
        longFrames: { over33: frames.filter((x) => x > 33.4).length, over50: frames.filter((x) => x > 50).length, over100: frames.filter((x) => x > 100).length },
        updateMsAvg: +((p1.updateMs - p0.updateMs) / n).toFixed(2),
        drawMsAvg: +((p1.drawMs - p0.drawMs) / n).toFixed(2),
        maxUpdateMs: +p1.maxUpdateMs.toFixed(1),
        calls: p1.calls, triangles: p1.triangles, geometries: p1.geometries, textures: p1.textures,
        slotRebuilds: p1.slotRebuilds - p0.slotRebuilds, spikesMs: { slots: +p1.maxSlotMs.toFixed(0), build: +p1.maxBuildMs.toFixed(0), curve: +p1.maxCurveMs.toFixed(0), entities: +p1.maxEntityMs.toFixed(0) }, entitiesBuilt: p1.entitiesBuilt - p0.entitiesBuilt,
        heapMB: { start: +(heap[0] ?? 0).toFixed(1), end: +(heap[heap.length - 1] ?? 0).toFixed(1), max: +Math.max(...heap).toFixed(1) }, gcDrops,
        pixelRatio: v.renderer.getPixelRatio(), distance: Math.round((window as any).__sim.z),
      };
    }, Number(process.env.SECS ?? 25));
    await cdp.send("Emulation.setCPUThrottlingRate", { rate: 1 });
    mkdirSync("test-results-perf", { recursive: true });
    writeFileSync(`test-results-perf/${mode}-${process.env.TAG ?? "now"}.json`, JSON.stringify(r, null, 1));
    console.log(mode, process.env.TAG ?? "", JSON.stringify(r));
  });
}
