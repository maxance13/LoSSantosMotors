import express, {
  type RequestHandler,
  type ErrorRequestHandler,
} from "express";
import { rateLimit } from "express-rate-limit";
import helmet from "helmet";
import multer from "multer";
import sharp from "sharp";
import fs from "node:fs";
import { createHmac, timingSafeEqual } from "node:crypto";
import { z } from "zod";
import {
  check,
  fail,
  fields,
  roles,
  role,
  joaat,
  search,
  selection,
  id,
  slug,
  total,
  vehicle,
  type V,
} from "./domain.ts";
import {
  db,
  dir,
  tx,
  rows,
  one,
  refresh,
  locked,
  save,
  list,
  mode,
  audit,
  hash,
  verify,
  random,
  password,
  type User,
} from "./db.ts";
import { reserve, advance } from "./sales.ts";
import { packNames } from "./packs.ts";
import { ingest } from "./import.ts";
import { render, results, assets } from "./views.ts";
const app = express(),
  port = Number(process.env.PORT || 3000);
const base = new URL(
  process.env.SITE_URL ||
    process.env.RENDER_EXTERNAL_URL ||
    "http://localhost:" + port,
).origin;
const secure = base.startsWith("https:"),
  cookie = secure ? "__Host-lsm" : "lsm";
const preview = process.env.PUBLIC_SITE !== "true";
const privatePreview = preview && process.env.INDEX_CATALOG !== "true";
check(privatePreview || secure, "HTTPS obligatoire en production");
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 12_000_000, files: 1, fields: 0, parts: 2 },
}).single("file");
app.disable("x-powered-by");
app.set("case sensitive routing", true);
app.set("strict routing", true);
if (process.env.TRUST_PROXY === "1") app.set("trust proxy", 1);
app.use(
  helmet({
    contentSecurityPolicy: {
      useDefaults: false,
      directives: {
        defaultSrc: ["'self'"],
        scriptSrc: ["'self'"],
        styleSrc: ["'self'"],
        imgSrc: ["'self'", "blob:", "data:"],
        workerSrc: ["'self'", "blob:"],
        objectSrc: ["'none'"],
        frameAncestors: ["'none'"],
        baseUri: ["'none'"],
        formAction: ["'self'"],
      },
    },
    strictTransportSecurity: secure ? {} : false,
  }),
);
app.use(
  express.static("public", { index: false, maxAge: "1h", redirect: false }),
);
// When the deployment has no local image cache, only fetch known public model IDs.
const images = new Map<string, Promise<Buffer>>();
app.get("/img/:file", limitImage(), async (req, res) => {
  const key = req.params.file;
  if (
    !/^[a-z0-9_]{1,48}\.webp$/.test(key) ||
    !list.some((v) => v.image === "/img/" + key)
  )
    return void res.sendStatus(404);
  let pending = images.get(key);
  if (!pending) {
    pending = fetch("https://docs.fivem.net/vehicles/" + key, {
      signal: AbortSignal.timeout(9000),
      redirect: "error",
    }).then(async (response) => {
      if (
        !response.ok ||
        !response.headers.get("content-type")?.startsWith("image/webp")
      )
        throw Error("Illustration indisponible");
      const data = Buffer.from(await response.arrayBuffer());
      if (data.length > 2000000 || data.toString("ascii", 8, 12) !== "WEBP")
        throw Error("Image non valide");
      return data;
    });
    images.set(key, pending);
    if (images.size > 200) images.delete(images.keys().next().value!);
  }
  try {
    const img = await pending;
    res
      .set("Cache-Control", "public, max-age=86400")
      .type("image/webp")
      .send(img);
  } catch {
    images.delete(key);
    res.sendStatus(502);
  }
});
function limitImage() {
  return rateLimit({ windowMs: 60000, limit: 600, legacyHeaders: false });
}
app.get("/healthz", (_req, res) => {
  res
    .set("Cache-Control", "no-store")
    .json({ status: "ok", vehicles: list.length });
});
app.get("/media/:name", async (req, res, next) => {
  if (!process.env.DATABASE_URL) return next();
  if (!/^[a-f0-9]{64}\.webp$/.test(req.params.name))
    return void res.sendStatus(404);
  const row = await one(db, "select bytes from vehicle_media where name=$1", [
    req.params.name,
  ]);
  if (!row) return void res.sendStatus(404);
  res
    .set("Cache-Control", "public,max-age=604800")
    .type("image/webp")
    .send(row.bytes);
});
app.use(
  "/media",
  express.static(dir + "/media", {
    index: false,
    redirect: false,
    maxAge: "7d",
  }),
);
app.use((_req, res, next) => {
  res.set("Cache-Control", "private, no-store");
  if (privatePreview) res.set("X-Robots-Tag", "noindex");
  next();
});
const limit = (n: number) =>
  rateLimit({
    windowMs: 60000,
    limit: n,
    standardHeaders: "draft-8",
    legacyHeaders: false,
    message: { error: "Trop de requêtes. Réessayez dans une minute." },
  });
app.use(limit(300));
const paths = () => [
  "/",
  "/catalogue",
  "/cars",
  "/motorcycles",
  "/bicycles",
  "/brands",
  "/offers",
  "/new",
  "/collections",
  "/packs",
  ...packNames.map((name) => "/packs?pack=" + encodeURIComponent(name)),
  ...new Set(list.map((v) => "/brands/" + slug(v.brand))),
  ...list.map((v) => "/showroom/" + v.id),
];
app.get("/robots.txt", (_, r) =>
  r
    .type("text")
    .send(
      "User-agent: *\n" +
        (privatePreview
          ? "Disallow: /"
          : "Allow: /\nDisallow: /api/\nDisallow: /admin\nSitemap: " +
            base +
            "/sitemap.xml") +
        "\n",
    ),
);
app.get("/sitemap.xml", (_, r) =>
  r.type("xml").send(
    '<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">' +
      paths()
        .map((path) => "<url><loc>" + base + path + "</loc></url>")
        .join("") +
      "</urlset>",
  ),
);
app.use(
  express.json({
    limit: "80kb",
    verify(req, res, b) {
      (req as any).raw = b;
    },
  }),
);
app.post(
  [
    "/api/fivem/payment-result",
    "/api/fivem/delivery-result",
    "/api/fivem/sync",
  ],
  limit(25),
  async (req, res) => {
    const secret = process.env.FIVEM_SECRET,
      stamp = req.get("X-Time") || "",
      nonce = req.get("X-Nonce") || "",
      sig = req.get("X-Signature") || "";
    check(
      secret &&
        secret.length >= 32 &&
        /^\d{10}$/.test(stamp) &&
        Math.abs(Date.now() / 1000 - Number(stamp)) < 90 &&
        /^[a-zA-Z0-9-]{24,64}$/.test(nonce) &&
        /^[a-f0-9]{64}$/.test(sig) &&
        (req as any).raw,
    );
    const mac = createHmac("sha256", secret)
      .update([req.path, stamp, nonce, ""].join("\n"))
      .update((req as any).raw)
      .digest();
    check(timingSafeEqual(mac, Buffer.from(sig, "hex")));
    const data = await db.transaction(async (t) => {
      await t.query(
        "delete from events where stamp<now()-interval '10 minutes'",
      );
      check(
        await one(
          t,
          "insert into events(nonce) values($1) on conflict do nothing returning nonce",
          [nonce],
        ),
        "Rejeu refusé",
        409,
      );
      if (req.path.endsWith("/sync"))
        return rows(
          t,
          "select id,vehicle,owner,amount,status,options from orders where status in ('En attente de paiement','Prête')",
        );
      const b = z
        .object({
          id: z.uuid(),
          owner: z.uuid(),
          amount: z.int(),
          success: z.literal(true),
          plate: z.string().optional(),
        })
        .parse(req.body);
      const o = await one(
        t,
        "select * from orders where id=$1 and owner=$2 and amount=$3 for update",
        [b.id, b.owner, b.amount],
      );
      check(o, "Transaction invalide", 409);
      const action = req.path.endsWith("/payment-result") ? "Payée" : "Livrée";
      if (o.status !== action)
        await advance(t, b.id, action, b.plate, false, true);
      return { ok: true };
    });
    res.json(data);
  },
);
app.use(async (req, res, next) => {
  if (!["GET", "HEAD"].includes(req.method)) {
    check(
      req.get("Origin") === base &&
        req.get("X-LSM") === "1" &&
        (req.is("application/json") || req.is("multipart/form-data")),
      "Origine ou format refusé",
    );
  }
  const token = hash(
    req.headers.cookie
      ?.split("; ")
      .find((s) => s.startsWith(cookie + "="))
      ?.slice(cookie.length + 1) || "",
  );
  res.locals.token = token;
  if (req.headers.cookie?.includes(cookie + "="))
    res.locals.user = await one(
      db,
      "select id,rp,login,role from users join sessions on owner=id where token=$1 and expires>now()",
      [token],
    );
  next();
});
const guard =
  (rank = 0): RequestHandler =>
  (req, res, next) => {
    check(res.locals.user, "Connectez-vous pour continuer", 401);
    check(roles.indexOf(res.locals.user.role) >= rank);
    next();
  };
const charName = z
  .string()
  .trim()
  .min(3)
  .max(45)
  .regex(/^[\p{L} .’'-]+$/u);
const credentials = z.object({
  login: z
    .string()
    .trim()
    .toLowerCase()
    .regex(/^[a-z0-9._-]{3,32}$/),
  password: z.string().min(12).max(128),
});
const authLimit = limit(10);
app.post(["/api/login", "/api/register"], authLimit, async (req, res) => {
  const { login, password: pass } = credentials.parse(req.body);
  const reg = req.path === "/api/register";
  const data = reg ? await password(pass) : null;
  const rp = reg ? charName.parse(req.body.rp) : null;
  const existing = await one(db, "select * from users where login=$1", [login]);
  if (!reg)
    check(await verify(pass, existing?.pass), "Identifiants invalides", 401);
  const token = random();
  await db.transaction(async (t) => {
    const u = reg
      ? await one(
          t,
          "insert into users(login,rp,pass) values($1,$2,$3) returning id",
          [login, rp, data],
        )
      : existing;
    await t.query("delete from sessions where expires<now() or token=$1", [
      res.locals.token,
    ]);
    await t.query(
      "insert into sessions values($1,$2,now()+interval '12 hours')",
      [hash(token), u.id],
    );
    await t.query("insert into audit(actor,action) values($1,$2)", [
      u.id,
      reg ? "Inscription" : "Connexion",
    ]);
  });
  res
    .cookie(cookie, token, {
      httpOnly: true,
      secure,
      sameSite: "lax",
      path: "/",
      maxAge: 43200000,
    })
    .json({ ok: true });
});
app.post("/api/logout", async (req, res) => {
  await db.query("delete from sessions where token=$1", [res.locals.token]);
  res
    .clearCookie(cookie, { secure, httpOnly: true, sameSite: "lax" })
    .json({ ok: true });
});
function find(s: string) {
  const v = list.find((x) => x.id === s);
  check(v, "Véhicule introuvable", 404);
  return v;
}
function query(url: string) {
  return Object.fromEntries(new URL(url, base).searchParams);
}
app.get("/api/vehicles", (req, res) => {
  const q = query(req.url),
    r = search(list, q);
  res.json(q.html ? { html: results(r, q), count: r.count } : r);
});
app.get("/api/vehicles/:id", (req, res) => res.json(find(req.params.id)));
app.get("/api/vehicles/:id/options", (req, res) =>
  res.json(find(req.params.id).options.map((k) => [k, fields[k]])),
);
app.get("/api/vehicles/:id/assets", (req, res) =>
  res.json(assets(find(req.params.id))),
);
for (const [url, key] of [
  ["manufacturers", "brand"],
  ["categories", "category"],
] as const)
  app.get("/api/" + url, (_, res) =>
    res.json([...new Set(list.map((v) => v[key]))].sort()),
  );
app.post("/api/quotes", (req, res) => {
  const b = selection.parse(req.body);
  res.json({ total: total(find(b.id), b.options) });
});
app.use("/api", guard());
app.post("/api/favorites", async (req, res) => {
  const b = z.object({ id, active: z.boolean() }).parse(req.body);
  if (b.active) find(b.id);
  await tx(res.locals.user, (t) =>
    t.query(
      b.active
        ? "insert into favorites values(uid(),$1) on conflict do nothing"
        : "delete from favorites where owner=uid() and vehicle=$1",
      [b.id],
    ),
  );
  res.json({ ok: true });
});
app.post("/api/configurations", async (req, res) => {
  const b = selection.parse(req.body);
  total(find(b.id), b.options);
  await tx(res.locals.user, (t) =>
    t.query(
      "insert into configs values(uid(),$1,$2) on conflict(owner,vehicle) do update set options=excluded.options",
      [b.id, JSON.stringify(b.options)],
    ),
  );
  res.json({ ok: true });
});
app.post("/api/orders", limit(15), async (req, res) => {
  const o = await reserve(res.locals.user, req.body);
  await refresh();
  res.json(o);
});
app.post("/api/orders/:id/cancel", async (req, res) => {
  await tx(res.locals.user, (t) =>
    advance(t, req.params.id, "Annulée", undefined, true),
  );
  await refresh();
  res.json({ ok: true });
});
app.get(["/api/orders/me", "/api/garage"], async (req, res) =>
  res.json(
    await tx(res.locals.user, (t) =>
      rows(
        t,
        "select * from orders where owner=uid()" +
          (req.path === "/api/garage" ? " and status='Livrée'" : "") +
          " order by stamp desc",
      ),
    ),
  ),
);
app.post("/api/appointments", limit(10), async (req, res) => {
  const { subject, slot } = z
    .object({
      slot: z.iso.datetime(),
      subject: z.string().trim().min(3).max(160),
    })
    .parse(req.body);
  check(
    Date.parse(slot) > Date.now() &&
      Date.parse(slot) < Date.now() + 90 * 86400000,
    "Choisissez une date dans les 90 prochains jours",
    422,
  );
  await tx(res.locals.user, (t) =>
    t.query(
      "insert into appointments(owner,rp,subject,slot) values(uid(),$1,$2,$3)",
      [res.locals.user.rp, subject, slot],
    ),
  );
  res.json({ ok: true });
});
app.use("/api/admin", guard(1));
app.post("/api/admin/orders/:id/approve", async (req, res) => {
  await tx(res.locals.user, (t) =>
    advance(
      t,
      req.params.id,
      z.string().parse(req.body.action),
      req.body.plate,
    ),
  );
  await refresh();
  res.json({ ok: true });
});
app.post("/api/admin/appointments/:id", async (req, res) => {
  await tx(res.locals.user, async (t) => {
    const state = z
      .enum(["Confirmé", "Annulé", "Terminé"])
      .parse(req.body.state);
    await t.query("update appointments set state=$2,seller=uid() where id=$1", [
      z.uuid().parse(req.params.id),
      state,
    ]);
    await audit(t, state, { rdv: req.params.id });
  });
  res.json({ ok: true });
});
app.use("/api/admin", guard(2));
app.get("/api/admin/vehicles/:id", async (req, res) =>
  res.json(
    await tx(res.locals.user, (t) => locked(t, id.parse(req.params.id))),
  ),
);
app.post("/api/admin/bulk", async (req, res) => {
  const b = z
    .object({
      category: z.string().max(100).optional(),
      pack: z.string().max(100).optional(),
      percent: z.int().min(-80).max(100),
      archive: z.boolean(),
    })
    .parse(req.body);
  check(b.category || b.pack, "Choisissez une catégorie ou un pack", 422);
  if (b.archive) check(["Directeur", "Admin"].includes(res.locals.user.role));
  const n = await tx(res.locals.user, async (t) => {
    const items = await rows(
      t,
      "select v from vehicles where ($1='' or v->>'category'=$1) and ($2='' or v->>'pack'=$2) for update",
      [b.category || "", b.pack || ""],
    );
    for (const { v } of items)
      await save(t, {
        ...v,
        price: v.price
          ? Math.max(1, Math.round((v.price * (100 + b.percent)) / 100))
          : 0,
        published: v.published && !b.archive,
      });
    await audit(t, "Mise à jour groupée", { ...b, count: items.length });
    return items.length;
  });
  await refresh();
  res.json({ n });
});
app.patch(
  ["/api/admin/vehicles/:id", "/api/admin/inventory/:id"],
  async (req, res) => {
    await tx(res.locals.user, async (t) => {
      const before = await locked(t, id.parse(req.params.id));
      const payload = vehicle
        .pick({ price: true, stock: true, discount: true })
        .partial()
        .strict();
      const manager = res.locals.user.role === "Manager";
      const v = vehicle.parse({
        ...before,
        ...(manager ? payload.parse(req.body) : req.body),
        id: before.id,
        hash: before.hash,
        origin: before.origin,
        added: before.added,
        image: before.image,
      });
      if (v.published) {
        check(v.price && v.image, "Prix et image requis", 422);
        if (v.verified || !before.published || !preview || v.origin === "Moddé")
          check(
            v.verified &&
              ![v.creator, v.version, v.license, v.category].some((s) =>
                /attente|à vérifier|à classer|à contrôler/i.test(s),
              ) &&
              v.source !== "https://docs.fivem.net/",
            "Validez la source, les droits, la version et le serveur avant publication.",
            422,
          );
      }
      await save(t, v);
      await audit(t, "Modification", { before, after: v });
    });
    await refresh();
    res.json({ ok: true });
  },
);
app.post("/api/admin/vehicles", guard(3), async (req, res) => {
  const v = vehicle.parse({
    ...req.body,
    origin: "Moddé",
    added: Date.now(),
    image: null,
    verified: false,
    published: false,
    hash: joaat(id.parse(req.body.id)),
  });
  await tx(res.locals.user, async (t) => {
    await t.query("insert into vehicles values($1,$2)", [
      v.id,
      JSON.stringify(v),
    ]);
    await audit(t, "Création", { id: v.id });
  });
  res.json({ ok: true });
});
app.post(
  "/api/admin/image/:id",
  guard(3),
  limit(10),
  upload,
  async (req, res) => {
    check(req.file, "Image requise", 422);
    const file = sharp(req.file.buffer, { limitInputPixels: 16000000 });
    check(
      ["png", "webp"].includes((await file.metadata()).format),
      "PNG ou WebP requis",
      422,
    );
    const name = random() + ".webp";
    const bytes = await file
      .resize({ width: 1920, withoutEnlargement: true })
      .webp()
      .toBuffer();
    if (!process.env.DATABASE_URL)
      await fs.promises.writeFile(dir + "/media/" + name, bytes);
    await tx(res.locals.user, async (t) => {
      const v = await locked(t, id.parse(req.params.id));
      if (process.env.DATABASE_URL)
        await t.query("insert into vehicle_media(name,bytes) values($1,$2)", [
          name,
          bytes,
        ]);
      await save(t, { ...v, image: "/media/" + name });
      await audit(t, "Image", { id: v.id, name });
    });
    await refresh();
    res.json({ ok: true });
  },
);
app.use("/api/admin", guard(4));
app.post("/api/admin/imports", limit(6), upload, async (req, res) => {
  check(req.file, "Fichier requis", 422);
  const { originalname, buffer } = req.file;
  try {
    res.json(await tx(res.locals.user, (t) => ingest(t, originalname, buffer)));
  } catch (e: any) {
    if (e.public) throw e;
    fail("Import invalide. Vérifiez le format et les doublons.", 422);
  }
});
app.post("/api/admin/users/:id", async (req, res) => {
  const u = z.uuid().parse(req.params.id),
    r = role.parse(req.body.role),
    rate = z.int().min(0).max(100).parse(req.body.rate);
  check(u !== res.locals.user.id);
  await tx(res.locals.user, async (t) => {
    await t.query("update users set role=$2,rate=$3 where id=$1", [u, r, rate]);
    await audit(t, "Équipe", { u, r, rate });
  });
  res.json({ ok: true });
});
app.post("/api/admin/mode", async (req, res) => {
  const m = z.enum(["Catalogue simple", "Réservation RP"]).parse(req.body.mode);
  await tx(res.locals.user, async (t) => {
    await t.query("update settings set mode=$1", [m]);
    await audit(t, "Vente", { m });
  });
  await refresh();
  res.json({ ok: true });
});
app.use("/api", () => fail("Route inconnue", 404));
app.get("/admin", (req, res, next) => {
  if (!res.locals.user) return res.redirect("/profile?next=admin");
  guard(1)(req, res, next);
});
app.get(/.*/, async (req, res) => {
  const user = res.locals.user as User | undefined;
  const page = await render(req.path, query(req.url), base, user, preview);
  res.status(page.status).type("html").send(page.html);
});
const errors: ErrorRequestHandler = (e, req, res, next) => {
  const code =
    e instanceof z.ZodError || e instanceof multer.MulterError
      ? 422
      : e.code === "23505"
        ? 409
        : e.status || 500;
  if (code >= 500)
    console.error(
      "Erreur serveur",
      e.name,
      e.code,
      e.stack?.split("\n").slice(-4),
    );
  const error = e.public
    ? e.message
    : code === 409
      ? "Identifiant, référence ou créneau déjà utilisé."
      : code >= 500
        ? "Service momentanément indisponible."
        : "Vérifiez les données saisies.";
  if (req.path === "/admin")
    return void res.status(code).type("text").send(error);
  res.status(code).json({ error });
};
app.use(errors);
export const server = app.listen(port, process.env.LSM_BIND || "0.0.0.0", () =>
  console.log("Los Santos Motors", port, list.length),
);
for (const signal of ["SIGINT", "SIGTERM"]) {
  process.once(signal, () =>
    server.close(async () => {
      await db.close();
    }),
  );
}
