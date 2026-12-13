import { performance } from "node:perf_hooks";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { once } from "node:events";
const temp = mkdtempSync(tmpdir() + "/lsm-load-");
delete process.env.DATABASE_URL;
delete process.env.RENDER_EXTERNAL_URL;
delete process.env.INDEX_CATALOG;
Object.assign(process.env, {
  PORT: "3181",
  DATA_DIR: temp,
  SITE_URL: "http://localhost:3181",
  PUBLIC_SITE: "false",
});
const { server } = await import("../src/server.ts");
const { db } = await import("../src/db.ts");
if (!server.listening) await once(server, "listening");
try {
  const timings = [];
  const start = performance.now();
  await Promise.all(
    Array.from({ length: 12 }, async () => {
      for (let i = 0; i < 20; i++) {
        const before = performance.now();
        const r = await fetch(
          "http://localhost:3181/api/vehicles?page=" + (i + 1),
        );
        assert.equal(r.status, 200);
        assert.equal((await r.json()).items.length, 24);
        timings.push(performance.now() - before);
      }
    }),
  );
  timings.sort((a, b) => a - b);
  const p = (n) => Math.ceil(timings[Math.floor(n * timings.length)]);
  console.log({
    requêtes: timings.length,
    concurrence: 12,
    duréeMs: Math.round(performance.now() - start),
    p50ms: p(0.5),
    p95ms: p(0.95),
    p99ms: p(0.99),
  });
} finally {
  server.closeAllConnections();
  server.close();
  await db.close();
  rmSync(temp, { recursive: true, force: true });
}
