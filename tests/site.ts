import test, { after } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { createHmac, randomUUID } from "node:crypto";
import { once } from "node:events";
const temp = mkdtempSync(tmpdir() + "/lsm-");
const port = process.env.TEST_PORT || "3178";
const base = "http://localhost:" + port;
delete process.env.DATABASE_URL;
delete process.env.RENDER_EXTERNAL_URL;
delete process.env.INDEX_CATALOG;
Object.assign(process.env, {
  PORT: port,
  DATA_DIR: temp,
  SITE_URL: base,
  PUBLIC_SITE: "false",
  FIVEM_SECRET: randomUUID(),
});
const { server } = await import("../src/server.ts");
const { db, one, tx, rows } = await import("../src/db.ts");
if (!server.listening) await once(server, "listening");
after(async () => {
  server.closeAllConnections();
  server.close();
  await db.close();
  rmSync(temp, { recursive: true, force: true });
});
const send = (
  path: string,
  b?: unknown,
  cookie = "",
  headers = {},
  method = b ? "POST" : "GET",
) =>
  fetch(base + path, {
    method,
    headers: {
      "X-LSM": "1",
      Origin: base,
      "Content-Type": "application/json",
      cookie,
      ...headers,
    },
    body: JSON.stringify(b),
  });
async function register(login: string) {
  const r = await send("/api/register", {
    login,
    password: randomUUID(),
    rp: "John Doe",
  });
  assert.equal(r.status, 200, await r.text());
  return r.headers.get("set-cookie")!.split(";")[0];
}
const alice = await register("alice"),
  bob = await register("bob"),
  admin = await register("staff");
await db.query("update users set role='Admin' where login='staff'");
const b = {
  id: "zentorno",
  options: { paint: "Bleu saphir" },
  expected: 185900,
  request: randomUUID(),
};
test("HTML public, sitemap, protections et pagination", async () => {
  for (const path of [
    "/",
    "/catalogue",
    "/cars",
    "/motorcycles",
    "/bicycles",
    "/brands",
    "/brands/pegassi",
    "/showroom/zentorno",
    "/configure/zentorno",
    "/compare",
    "/new",
    "/offers",
    "/collections",
    "/packs",
    "/favorites",
    "/garage",
    "/profile",
    "/checkout?id=zentorno",
    "/orders",
    "/appointments",
    "/admin",
    "/admin?tab=Inventaire",
    "/admin?tab=Imports",
    "/admin?tab=%C3%89quipe",
    "/admin?tab=Journal",
  ]) {
    const r = await send(path, undefined, admin);
    assert.equal(r.status, 200, path);
    const text = await r.text();
    assert.equal(text.match(/<h1(?: |>)/g)?.length, 1, path);
    assert.match(text, /rel="canonical"/);
    assert.match(
      r.headers.get("content-security-policy")!,
      /frame-ancestors 'none'/,
    );
  }
  assert.match(await (await send("/sitemap.xml")).text(), /showroom\/zentorno/);
  assert.equal((await send("/showroom/absent")).status, 404);
  const paged = await (await send("/api/vehicles")).json();
  assert.equal(paged.items.length, 24);
  assert.ok(paged.count >= 500);
  assert.equal((await send("/api/vehicles/bati901")).status, 404);
});
test("Packs publics, imports idempotents et brouillons protégés", async () => {
  const { seedPacks, additions, directory } = await import("../src/packs.ts");
  const { joaat } = await import("../src/domain.ts");
  assert.equal(joaat("zentorno"), 2891838741);
  assert.equal(additions.length, 296);
  assert.equal(new Set(directory.map((v) => v.id)).size, 367);
  const items = await rows(
    db,
    "SELECT v FROM vehicles WHERE v->>'pack' IN ('Gabz','Vanillaworks Extended','IVPack')",
  );
  assert.equal(items.length, additions.length);
  for (const { v } of items) {
    assert.ok(!v.published && !v.verified && !v.price && !v.stock);
    assert.deepEqual(v.stats, [null, null, null, null]);
    assert.equal(v.hash, joaat(v.id));
  }
  const gabz = directory.filter((v) => v.pack === "Gabz");
  assert.equal(gabz.length, 91);
  assert.equal(new Set(gabz.map((v) => v.source)).size, 89);
  assert.ok(
    gabz.every(
      (v) =>
        v.source.startsWith("https://fivem.gabzv.com/package/") &&
        v.id.startsWith("gb"),
    ),
  );
  const duo = await (await send("/packs?pack=Gabz&q=marinara")).text();
  assert.match(duo, /gbmarinara</);
  assert.match(duo, /gbmarinarab</);
  assert.match(duo, /fivem.gabzv.com\/package\/7869629/);
  assert.match(duo, /rel="canonical" href="[^"]+\/packs\?pack=Gabz"/);
  assert.equal((await send("/api/vehicles/gbzeta")).status, 404);
  const id = "vwe_elegy1";
  const path = "/api/admin/vehicles/" + id;
  const record = await (await send(path, undefined, admin)).json();
  assert.equal(record.name, "Elegy RH5");
  assert.equal(
    (await send(path, { published: true }, admin, {}, "PATCH")).status,
    422,
  );
  assert.equal(
    (await send(path, { creator: "Crédit privé" }, admin, {}, "PATCH")).status,
    200,
  );
  assert.equal(await db.transaction(seedPacks), 0);
  assert.equal(
    (await (await send(path, undefined, admin)).json()).creator,
    "Crédit privé",
  );
  const page = await (await send("/packs?q=" + id)).text();
  assert.match(page, /Annis Elegy RH5/);
  assert.doesNotMatch(page, /Crédit privé/);
  assert.match(await (await send("/sitemap.xml")).text(), /\/packs<\/loc>/);
  assert.equal((await send("/packs?page=17")).status, 404);
  for (const prefix of ["/showroom/", "/configure/", "/api/vehicles/"])
    assert.equal((await send(prefix + id)).status, 404);
  assert.equal(
    (await send("/api/orders", { ...b, id, request: randomUUID() }, alice))
      .status,
    404,
  );
});
test("RBAC et contrôle d’origine", async () => {
  assert.equal((await send("/api/admin/vehicles/zentorno")).status, 401);
  assert.equal(
    (await send("/api/admin/vehicles/zentorno", undefined, alice)).status,
    403,
  );
  assert.equal(
    (await send("/api/orders", b, bob, { Origin: "https://example.invalid" }))
      .status,
    403,
  );
  assert.equal(
    (await send("/api/quotes", { id: "bmx", options: { glass: "Teintées" } }))
      .status,
    422,
  );
  assert.equal(
    (await send("/api/orders", { ...b, expected: 1 }, alice)).status,
    409,
  );
});
test("Dernier exemplaire, idempotence, RLS et annulation", async () => {
  assert.equal(
    (
      await send(
        "/api/admin/inventory/zentorno",
        { stock: 1 },
        admin,
        {},
        "PATCH",
      )
    ).status,
    200,
  );
  const race = await Promise.all([
    send("/api/orders", b, alice),
    send("/api/orders", { ...b, request: randomUUID() }, bob),
  ]);
  assert.deepEqual(race.map((x) => x.status).sort(), [200, 409]);
  const i = race.findIndex((r) => r.ok),
    winner = [alice, bob][i],
    loser = [bob, alice][i];
  const o = await race[i].json();
  assert.equal(o.amount, 185900);
  assert.equal(
    (
      await (
        await send("/api/orders", { ...b, request: o.request }, winner)
      ).json()
    ).id,
    o.id,
  );
  assert.equal(
    (await send("/api/orders/" + o.id + "/cancel", {}, loser)).status,
    404,
  );
  const other = await one(
    db,
    "select id,rp,role,login from users where id<>$1 and role=$2",
    [o.owner, "Client"],
  );
  assert.deepEqual(await tx(other, (t) => rows(t, "select * from orders")), []);
  assert.equal(
    (await send("/api/orders/" + o.id + "/cancel", {}, winner)).status,
    200,
  );
  assert.equal((await (await send("/api/vehicles/zentorno")).json()).stock, 1);
});
test("Paiement signé, rejeu, livraison unique et commission", async () => {
  const order = await (
    await send("/api/orders", { ...b, request: randomUUID() }, alice)
  ).json();
  async function act(action: string) {
    return send(
      "/api/admin/orders/" + order.id + "/approve",
      { action, plate: "TEST 201" },
      admin,
    );
  }
  for (const step of ["Acceptée", "En attente de paiement"])
    assert.equal((await act(step)).status, 200);
  const p = "/api/fivem/payment-result",
    stamp = String(Math.floor(Date.now() / 1000)),
    nonce = randomUUID();
  const payload = {
    id: order.id,
    owner: order.owner,
    amount: order.amount,
    success: true,
  };
  const sig = createHmac("sha256", process.env.FIVEM_SECRET!)
    .update([p, stamp, nonce, JSON.stringify(payload)].join("\n"))
    .digest("hex");
  const h = { "X-Time": stamp, "X-Nonce": nonce, "X-Signature": sig };
  assert.equal((await send(p, payload)).status, 403);
  assert.equal((await send(p, payload, "", h)).status, 200);
  assert.equal((await send(p, payload, "", h)).status, 409);
  for (const step of ["En préparation", "Prête", "Livrée"])
    assert.equal((await act(step)).status, 200);
  assert.equal((await act("Livrée")).status, 409);
  const garage = await (await send("/api/garage", undefined, alice)).json();
  assert.equal(garage.length, 1);
  assert.equal(garage[0].commission, 9295);
  assert.deepEqual(
    await (await send("/api/garage", undefined, bob)).json(),
    [],
  );
});
test("Import JSON, CSV et META en brouillon", async () => {
  for (const [name, data] of [
    ["one.json", '[{"id":"testa","type":"cars"},{"id":"testa","type":"cars"}]'],
    ["two.csv", "spawnCode,vehicleType\ntestb,bicycle"],
    [
      "vehicles.meta",
      "<CVehicleModelInfo__InitDataList><InitDatas><Item><modelName>testc</modelName><type>VEHICLE_TYPE_BIKE</type></Item></InitDatas></CVehicleModelInfo__InitDataList>",
    ],
  ]) {
    const f = new FormData();
    f.append("file", new Blob([data]), name);
    const r = await fetch(base + "/api/admin/imports", {
      method: "POST",
      headers: { Origin: base, "X-LSM": "1", cookie: admin },
      body: f,
    });
    assert.equal(r.status, 200);
    assert.equal((await r.json()).added, 1);
  }
  assert.equal((await send("/api/vehicles/testa")).status, 404);
});
test("Fiches indexables uniques, données structurées et mode public", async () => {
  const { render } = await import("../src/views.ts");
  const catalog = await import("../src/db.ts");
  const titles = new Set();
  const all = catalog.list.slice();
  for (const v of all) {
    const url = "/showroom/" + v.id;
    const { html, status } = await render(
      url,
      {},
      "https://example.org",
      undefined,
      false,
    );
    assert.equal(status, 200);
    const title = html.match(/<title>(.*?)<\/title>/)![1];
    assert.ok(!titles.has(title));
    titles.add(title);
    assert.match(html, /content="index,follow/);
    assert.ok(html.includes('href="https://example.org' + url + '"'));
    const json = JSON.parse(
      html.match(/<script type="application\/ld\+json">(.*?)<\/script>/)![1],
    );
    assert.equal(json.identifier, v.id);
  }
  assert.equal(titles.size, all.length);
  try {
    process.env.PUBLIC_SITE = "true";
    await catalog.refresh();
    assert.ok(catalog.list.every((v) => v.verified));
    assert.equal((await send("/api/vehicles/zentorno")).status, 404);
  } finally {
    process.env.PUBLIC_SITE = "false";
    await catalog.refresh();
  }
});
test("Les privilèges et les prix sont aussi protégés en base", async () => {
  const client = await one(
    db,
    "select id,rp,login,role from users where login='alice'",
  );
  await assert.rejects(
    tx(client, (t) => t.query("update users set role='Admin' where id=uid()")),
  );
  await assert.rejects(
    tx(client, (t) =>
      t.query(
        "update vehicles set v=jsonb_set(v,'{price}','1') where id='zentorno'",
      ),
    ),
  );
});
