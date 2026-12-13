import fs from "node:fs";
import { z } from "zod";
import { joaat, vehicle, type V } from "./domain.ts";
import type { Transaction } from "./storage.ts";

export const initialCatalogue = vehicle
  .array()
  .parse(JSON.parse(fs.readFileSync("data/catalogue.json", "utf8")));
const metadata = vehicle
  .pick({
    pack: true,
    version: true,
    source: true,
    license: true,
    creator: true,
  })
  .partial({ creator: true });
const model = vehicle
  .pick({
    id: true,
    name: true,
    brand: true,
    type: true,
    category: true,
    creator: true,
    source: true,
  })
  .partial({ creator: true, source: true });
const manifest = metadata
  .extend({ vehicles: model.array() })
  .array()
  .parse(JSON.parse(fs.readFileSync("data/packs.json", "utf8")));
export const additions = manifest.flatMap(({ vehicles, ...pack }) =>
  vehicles.map((v) =>
    vehicle.parse({
      ...pack,
      ...v,
      hash: joaat(v.id),
      origin: "Moddé",
      price: 0,
      stock: 0,
    }),
  ),
);

// Only public credits from the versioned files belong in the directory.
// Never read the staff inventory, unpublished edits or private imports here.
export const directory = [
  ...additions,
  ...initialCatalogue.filter((v) => v.origin === "Moddé"),
].map(({ id, brand, name, type, pack, creator, source }) => ({
  id,
  brand,
  name,
  type,
  pack,
  creator,
  source,
}));

export const packNames = [...new Set(directory.map((v) => v.pack))];

export async function seedPacks(t: Transaction) {
  const { rows } = await t.query("SELECT id,v->>'hash' AS hash FROM vehicles");
  const ids = new Set<string>(),
    hashes = new Set<number>();
  for (const { id, hash } of rows) {
    ids.add(id);
    hashes.add(joaat(id));
    if (hash != null) hashes.add(Number(hash) >>> 0);
  }
  const fresh: V[] = [];
  for (const v of additions) {
    if (ids.has(v.id) || hashes.has(v.hash!)) continue;
    ids.add(v.id);
    hashes.add(v.hash!);
    fresh.push(v);
  }
  if (!fresh.length) return 0;
  const inserted = await t.query(
    "INSERT INTO vehicles SELECT j->>'id', j FROM jsonb_array_elements($1::jsonb) j ON CONFLICT DO NOTHING RETURNING id",
    [JSON.stringify(fresh)],
  );
  if (inserted.rows.length)
    await t.query(
      "INSERT INTO audit(action,detail) VALUES ('Import des packs', $1::jsonb)",
      [JSON.stringify({ ids: inserted.rows.map((r) => r.id) })],
    );
  return inserted.rows.length;
}
