/** Collects frame times for the TD-004 performance gate (p50/p95/p99, fps). */
export class FrameStats {
  private samples: number[] = [];
  constructor(private max = 60 * 60 * 5) {}
  add(ms: number) {
    if (this.samples.length >= this.max) this.samples.shift();
    this.samples.push(ms);
  }
  reset() {
    this.samples = [];
  }
  summary() {
    const s = [...this.samples].sort((a, b) => a - b);
    const pct = (p: number) => s[Math.min(s.length - 1, Math.floor((p / 100) * s.length))] ?? 0;
    const mean = s.reduce((a, b) => a + b, 0) / Math.max(1, s.length);
    return {
      frames: s.length,
      meanMs: +mean.toFixed(2),
      p50Ms: +pct(50).toFixed(2),
      p95Ms: +pct(95).toFixed(2),
      p99Ms: +pct(99).toFixed(2),
      fps: +(1000 / Math.max(0.001, mean)).toFixed(1),
      passesGate: pct(95) <= 18,
    };
  }
}
