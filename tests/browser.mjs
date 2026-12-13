import { chromium } from "playwright";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { randomUUID } from "node:crypto";
import { once } from "node:events";
const temp = mkdtempSync(tmpdir() + "/lsm-browser-");
const port = "3180",
  base = "http://localhost:" + port;
delete process.env.DATABASE_URL;
delete process.env.RENDER_EXTERNAL_URL;
delete process.env.INDEX_CATALOG;
Object.assign(process.env, {
  PORT: port,
  DATA_DIR: temp,
  SITE_URL: base,
  PUBLIC_SITE: "false",
});
const { server } = await import("../src/server.ts");
const { db } = await import("../src/db.ts");
if (!server.listening) await once(server, "listening");
const b = await chromium.launch({
  executablePath: process.env.CHROMIUM || "/usr/bin/chromium",
});
try {
  const p = await b.newPage({
    viewport: { width: 1440, height: 940 },
    reducedMotion: "reduce",
  });
  p.setDefaultTimeout(5500);
  const errors = [];
  p.on("pageerror", (e) => {
    errors.push(e.message);
    console.log(e.message);
  });
  p.on("response", (r) => {
    if (r.status() >= 400) {
      console.log(r.url(), r.status());
      errors.push(r.url());
    }
  });
  await p.goto(base);
  await p.click('[data-move="1"]');
  assert.match(await p.innerText(".slide:not([hidden]) h2"), /comet/i);
  await p.click('[data-move="-1"]');
  await p.click(".slide:not([hidden]) [data-fav]");
  await p.click('[aria-label="Favoris"]');
  await p.waitForSelector(".card[data-id=zentorno]");
  await p.goto(base + "/catalogue");
  await p.click('.tabs a[href="/packs"]');
  await p.click('.tabs a[href*="IVPack"]');
  await p.selectOption(".packSearch select", "motorcycles");
  await p.fill(".packSearch [name=q]", "nrg900");
  await p.click(".packSearch button");
  await p.waitForSelector(".packList article:only-child");
  assert.match(await p.innerText(".packList h2"), /NRG 900/);
  await p.click(".packList summary");
  assert.match(await p.innerText(".packList details p"), /_CP_/);
  await p.goto(base + "/catalogue");
  await p.fill("#filters [name=q]", "zentorno");
  await p.waitForSelector("#results .card:only-child");
  await p.click("[data-compare=zentorno]");
  await p.click(".card a");
  await p.click('a[href="/configure/zentorno"]');
  await p.selectOption("[name=paint]", "Bleu saphir");
  await p.waitForFunction(
    () =>
      document.querySelector("#price").textContent.replace(/\D/g, "") ===
      "185900",
  );
  await p.click("#buy");
  await p.click("#register");
  await p.fill("[name=login]", "pilote");
  await p.fill("[name=rp]", "Éric Test");
  await p.fill("[name=password]", randomUUID());
  await p.click("#auth .primary");
  await p.waitForSelector("#order");
  await p.click("#order");
  await p.waitForSelector(".order");
  assert.match(await p.innerText(".order"), /Réservée/);
  await p.goto(base + "/appointments");
  await p.fill("[name=subject]", "Essai Zentorno");
  await p.fill(
    "[name=slot]",
    new Date(Date.now() + 86400000).toISOString().slice(0, 16),
  );
  await p.click("#rdv button");
  await p.waitForSelector(".split h3");
  await db.query("update users set role='Admin' where login='pilote'");
  await p.goto(base + "/admin?tab=Inventaire");
  await p.selectOption("#packFilter", "IVPack");
  assert.equal(await p.locator("#inventory option").count(), 24);
  await p.selectOption("#packFilter", "GTA V");
  await p.click("#edit");
  await p.waitForSelector("#editor [name=price]");
  await p.fill("#editor [name=stock]", "10");
  await p.click("#editor button");
  await p.waitForSelector("#editor[hidden]", { state: "attached" });
  console.log("Parcours complet validé");
  for (const width of [360, 390, 768, 1024, 1440]) {
    await p.setViewportSize({ width, height: 900 });
    for (const url of [
      "/",
      "/catalogue",
      "/packs",
      "/showroom/zentorno",
      "/configure/zentorno",
      "/orders",
      "/compare",
      "/profile",
      "/admin?tab=Inventaire",
    ]) {
      await p.goto(base + url);
      const pageWidth = await p.evaluate(
        () => document.documentElement.scrollWidth,
      );
      if (pageWidth > width + 1) errors.push([url, width, pageWidth]);
    }
  }
  console.log(errors);
  assert.deepEqual(errors, []);
} finally {
  await b.close();
  server.closeAllConnections();
  server.close();
  await db.close();
  rmSync(temp, { recursive: true, force: true });
}
