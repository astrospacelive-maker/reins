// Internet speed for the status bar: latency, download and upload, measured against Cloudflare's
// public speed-test endpoints (speed.cloudflare.com). Only runs while the studio asks for it and
// can be turned off in Settings > Network. Works the same on Windows, macOS and Linux.
export interface Speed { online: boolean; ms: number | null; down: number | null; up: number | null; at: number; error?: string }

const base = () => process.env.REINS_SPEED_URL || "https://speed.cloudflare.com";
let last: Speed = { online: true, ms: null, down: null, up: null, at: 0 };
let running: Promise<Speed> | null = null;

const mbps = (bytes: number, ms: number) => Math.round(((bytes * 8) / (ms / 1000) / 1e6) * 10) / 10;

async function measure(full: boolean): Promise<Speed> {
  const t = (ms: number) => AbortSignal.timeout(ms);
  try {
    // latency: best of three tiny requests
    let best = Infinity;
    for (let i = 0; i < 3; i++) {
      const t0 = performance.now();
      const r = await fetch(`${base()}/__down?bytes=0`, { cache: "no-store", signal: t(5000) });
      await r.arrayBuffer();
      best = Math.min(best, performance.now() - t0);
    }
    const downBytes = full ? 10_000_000 : 1_500_000;
    let t0 = performance.now();
    const d = await fetch(`${base()}/__down?bytes=${downBytes}`, { cache: "no-store", signal: t(20000) });
    const got = (await d.arrayBuffer()).byteLength;
    const down = mbps(got, Math.max(1, performance.now() - t0 - best));
    const upBytes = full ? 3_000_000 : 500_000;
    t0 = performance.now();
    const u = await fetch(`${base()}/__up`, { method: "POST", body: new Uint8Array(upBytes), signal: t(20000) });
    await u.arrayBuffer();
    const up = mbps(upBytes, Math.max(1, performance.now() - t0 - best));
    last = { online: true, ms: Math.round(best), down: Math.max(0.1, down), up: Math.max(0.1, up), at: Date.now() };
  } catch (e) {
    last = { online: false, ms: null, down: null, up: null, at: Date.now(), error: (e as Error).name === "TimeoutError" ? "No answer from the speed test" : "Offline or blocked" };
  }
  return last;
}

/** The last result; a quick re-measure starts when it is older than `maxAge` ms. */
export async function speed(opts: { force?: boolean; full?: boolean; maxAge?: number } = {}): Promise<Speed> {
  const stale = Date.now() - last.at > (opts.maxAge ?? 60_000);
  if ((opts.force || stale) && !running) running = measure(!!opts.full).finally(() => (running = null));
  if (opts.force || !last.at) return running ?? last;
  return last;
}
