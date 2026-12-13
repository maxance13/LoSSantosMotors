import { z } from "zod";
export const id = z.string().regex(/^[a-z0-9_]{1,48}$/);
export const types = {
  cars: "Voitures",
  motorcycles: "Motos",
  bicycles: "Vélos",
};
export const roles = [
  "Client",
  "Vendeur",
  "Manager",
  "Directeur",
  "Admin",
] as const;
export const steps = [
  "Réservée",
  "Acceptée",
  "En attente de paiement",
  "Payée",
  "En préparation",
  "Prête",
  "Livrée",
];
export const fields = {
  paint: {
    Origine: 0,
    "Bleu saphir": 900,
    "Rouge course": 900,
    "Blanc polaire": 600,
    "Noir obsidienne": 600,
    "Or solaire": 1200,
  },
  finish: { Standard: 0, Mate: 3500, Nacrée: 5000, Métallisée: 2000 },
  wheels: { Origine: 0, Sport: 3000, Carbone: 8000 },
  glass: { Origine: 0, Teintées: 1500 },
};
export const labels = {
  paint: "Peinture",
  finish: "Finition",
  wheels: "Jantes",
  glass: "Vitres",
};
export const role = z.enum(roles);
const short = z.string().trim().min(1).max(100);
export const vehicle = z.object({
  id,
  brand: short,
  name: short,
  type: z.enum(["cars", "motorcycles", "bicycles"]),
  category: short,
  origin: z.enum(["Natif", "Moddé"]),
  price: z.number().int().min(0).max(100000000),
  stock: z.number().int().min(0).max(99999),
  discount: z.number().int().min(0).max(90).default(0),
  rarity: short.nullish(),
  grade: short.nullish(),
  drive: short.nullish(),
  seats: z.number().int().min(1).max(60).nullish(),
  fuel: short.nullish(),
  hash: z.number().int().nullish(),
  options: z
    .array(z.enum(["paint", "finish", "wheels", "glass"]))
    .max(4)
    .default([]),
  creator: z.string().trim().min(1).max(300),
  version: short,
  source: z.url({ protocol: /^https$/ }).max(500),
  pack: short,
  license: z.string().min(1).max(400),
  verified: z.boolean().default(false),
  published: z.boolean().default(false),
  stats: z
    .array(z.number().min(0).max(100).nullable())
    .length(4)
    .default([null, null, null, null]),
  image: z
    .string()
    .regex(/^\/(img|media)\/[a-z0-9_-]+\.webp$/)
    .nullish(),
  added: z.number().default(0),
});
export type V = z.infer<typeof vehicle>;
export const selection = z.object({
  id,
  options: z
    .partialRecord(
      z.enum(["paint", "finish", "wheels", "glass"]),
      z.string().max(40),
    )
    .default({}),
});
export function fail(message: string, status = 400): never {
  throw Object.assign(new Error(message), { status, public: true });
}
export function check(
  value: unknown,
  message = "Accès refusé",
  status = 403,
): asserts value {
  if (!value) fail(message, status);
}
export function total(v: V, opts: Record<string, string> = {}) {
  let extra = 0;
  for (const [key, val] of Object.entries(opts)) {
    const k = key as keyof typeof fields;
    check(
      v.options.includes(k) && Object.hasOwn(fields[k], val),
      "Option incompatible",
      422,
    );
    extra += (fields[k] as Record<string, number>)[val];
  }
  return Math.round((v.price * (100 - v.discount)) / 100) + extra;
}
export function slug(s: string) {
  return s
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
}
export const collections: Record<string, (v: V) => boolean> = {
  "Italian Supercars": (v) =>
    ["Pegassi", "Grotti", "Lampadati"].includes(v.brand) &&
    v.category === "Supercar",
  "JDM Legends": (v) =>
    ["Annis", "Dinka", "Karin", "Maibatsu"].includes(v.brand) &&
    v.type === "cars",
  "American Muscle": (v) => v.category === "Muscle car",
  "Drift Masters": (v) => v.id.startsWith("drift"),
  "Off-Road Adventure": (v) => v.category === "Tout-terrain",
  "Classic Collection": (v) => v.category === "Sportive classique",
  "Motorcycle Legends": (v) => v.type === "motorcycles",
};
export const featured = ["zentorno", "comet6", "bati", "scorcher"];
export const heroImg = [
  "/sunset.webp",
  "/cars.webp",
  "/motorcycles.webp",
  "/bicycles.webp",
];
export function search(all: V[], q: Record<string, string>) {
  let rows = all;
  for (const key of [
    "type",
    "category",
    "brand",
    "drive",
    "fuel",
    "seats",
    "origin",
    "rarity",
    "grade",
  ] as const)
    if (q[key]) rows = rows.filter((v) => String(v[key]) === q[key]);
  if (q.q)
    rows = rows.filter((v) =>
      slug(v.brand + " " + v.name + " " + v.id).includes(slug(q.q)),
    );
  if (q.group)
    rows = rows.filter(
      (v) => Object.hasOwn(collections, q.group) && collections[q.group](v),
    );
  if (q.min) rows = rows.filter((v) => total(v) >= Number(q.min));
  if (q.max) rows = rows.filter((v) => total(v) <= Number(q.max));
  if (q.speed) rows = rows.filter((v) => (v.stats[0] ?? 0) >= Number(q.speed));
  if (q.accel) rows = rows.filter((v) => (v.stats[1] ?? 0) >= Number(q.accel));
  if (q.available) rows = rows.filter((v) => v.stock > 0);
  if (q.offers) rows = rows.filter((v) => v.discount > 0);
  if (q.sort === "price") rows = [...rows].sort((a, b) => total(a) - total(b));
  if (q.sort === "desc") rows = [...rows].sort((a, b) => total(b) - total(a));
  if (q.sort === "speed")
    rows = [...rows].sort((a, b) => (b.stats[0] || 0) - (a.stats[0] || 0));
  if (q.sort === "new")
    rows = [...rows].sort(
      (a, b) =>
        b.added - a.added ||
        b.version.localeCompare(a.version, "fr", { numeric: true }),
    );
  const count = rows.length,
    pages = Math.ceil(count / 24),
    page = Math.max(1, Math.trunc(+q.page) || 1);
  return { count, pages, page, items: rows.slice((page - 1) * 24, page * 24) };
}
export function joaat(s: string) {
  let h = 0;
  for (const c of s) {
    h += c.charCodeAt(0);
    h += h << 10;
    h ^= h >>> 6;
  }
  h += h << 3;
  h ^= h >>> 11;
  return (h + (h << 15)) >>> 0;
}
