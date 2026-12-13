import { parse } from "csv-parse/sync";
import { XMLParser, XMLValidator } from "fast-xml-parser";
import { unzipSync } from "fflate";
import { check, vehicle, type V } from "./domain.ts";
import { one, rows, audit } from "./db.ts";
import type { Transaction } from "./storage.ts";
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
function extract(name: string, b: Uint8Array): any[] {
  const text = new TextDecoder("utf-8", { fatal: true })
    .decode(b)
    .replace(/^\uFEFF/, "");
  if (/\.json$/i.test(name)) {
    const items = JSON.parse(text);
    return Array.isArray(items) ? items : [items];
  }
  if (/\.csv$/i.test(name))
    return parse(text, {
      columns: true,
      skip_empty_lines: true,
      trim: true,
      max_record_size: 16000,
    });
  check(
    /\.meta$/i.test(name) &&
      !/<!(?:DOCTYPE|ENTITY)/i.test(text) &&
      XMLValidator.validate(text) === true,
    "Format incorrect",
    422,
  );
  const xml = new XMLParser({
    processEntities: false,
    parseTagValue: false,
    ignoreAttributes: true,
  }).parse(text);
  const items = xml.CVehicleModelInfo__InitDataList?.InitDatas?.Item;
  check(items, "Fichier vehicles.meta attendu", 422);
  return [items].flat();
}
export async function ingest(t: Transaction, name: string, buf: Buffer) {
  let data: any[] = [];
  if (/\.zip$/i.test(name)) {
    let size = 0,
      count = 0;
    const files = unzipSync(buf, {
      filter(f) {
        if (!/(?:vehicles\.meta|\.json|\.csv)$/i.test(f.name)) return false;
        size += f.originalSize;
        check(
          ++count <= 50 &&
            size <= 6000000 &&
            f.originalSize <= 100 * Math.max(1, f.size),
          "Archive trop volumineuse",
          413,
        );
        return true;
      },
    });
    for (const [path, file] of Object.entries(files))
      data.push(...extract(path, file));
  } else data = extract(name, buf);
  check(
    data.length && data.length <= 1500,
    "Il faut entre 1 et 1 500 véhicules",
    422,
  );
  const current = (await rows(t, "select v from vehicles")).map(
    (x) => x.v as V,
  );
  const ids = new Set(current.map((x) => x.id)),
    hashes = new Set(current.map((x) => x.hash ?? joaat(x.id)));
  const added: V[] = [],
    ignored: string[] = [];
  for (const x of data) {
    const id = String(
      x?.spawnCode ?? x?.Name ?? x?.id ?? x?.modelName ?? "",
    ).toLowerCase();
    const type = (
      {
        car: "cars",
        cars: "cars",
        motorcycles: "motorcycles",
        motorcycle: "motorcycles",
        bike: "motorcycles",
        bicycle: "bicycles",
        bicycles: "bicycles",
      } as Record<string, string>
    )[
      String(x?.vehicleType ?? x?.Type ?? x?.type)
        .toLowerCase()
        .replace(/^vehicle_type_/, "")
    ];
    const hash = joaat(id);
    if (
      !type ||
      ids.has(id) ||
      hashes.has(hash) ||
      x?.HasSirens ||
      x?.Weapons?.length ||
      /emergency|military|commercial|service|industrial|utility|quad|weapon|arm[eé]|heavy|urgence|police|tank|militaire/i.test(
        [x?.Class, x?.vehicleClass, x?.category, x?.flags, id].join(" "),
      )
    ) {
      ignored.push(id.slice(0, 48));
      continue;
    }
    const res = vehicle.safeParse({
      id,
      hash,
      type,
      category: x?.category || x?.Class || x?.vehicleClass || "À classer",
      brand:
        x?.manufacturer ||
        x?.brand ||
        x?.Manufacturer ||
        x?.vehicleMakeName ||
        "À vérifier",
      name: x?.name || x?.DisplayName?.English || x?.gameName || id,
      origin: "Moddé",
      price: Number(x?.price || 0),
      stock: 0,
      source: x?.sourceUrl || x?.source || "https://docs.fivem.net/",
      license: "En attente",
      version: x?.version || "À vérifier",
      creator: x?.creator || "À vérifier",
      pack: x?.pack || name,
      added: Date.now(),
    });
    if (!res.success) {
      ignored.push(id.slice(0, 48));
      continue;
    }
    added.push(res.data);
    ids.add(id);
    hashes.add(hash);
  }
  await t.query(
    "insert into vehicles select j->>'id', j from jsonb_array_elements($1::jsonb) j",
    [JSON.stringify(added)],
  );
  const result = {
    added: added.length,
    ignored: ignored.length,
    examples: ignored.slice(0, 10),
  };
  await audit(t, "Import", { name, ...result });
  return result;
}
