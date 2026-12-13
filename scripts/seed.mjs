import fs from "node:fs";
import { execFileSync } from "node:child_process";
if (!process.argv.includes("--refresh"))
  throw Error(
    "Relancez avec --refresh pour régénérer le fichier de démonstration.",
  );
const sources = {
  handling:
    "https://raw.githubusercontent.com/DurtyFree/gta-v-data-dumps/master/vehicleHandlings.json",
  vehicles:
    "https://raw.githubusercontent.com/DurtyFree/gta-v-data-dumps/master/vehicles.json",
  pack: "https://raw.githubusercontent.com/SpiritsCreations/FiveM-Lore-Friendly-Pack/main/README.md",
};
const read = (k) =>
  execFileSync("curl", ["-fsSL", "--max-time", "60", sources[k]], {
    encoding: "utf8",
    maxBuffer: 30000000,
  });
const handling = JSON.parse(read("handling"));
const cats = {
  SUPER: "Supercar",
  MOTORCYCLE: "Moto",
  SPORT: "Sportive",
  SPORT_CLASSIC: "Sportive classique",
  SUV: "SUV",
  COUPE: "Coupé",
  SEDAN: "Berline",
  COMPACT: "Compacte",
  MUSCLE: "Muscle car",
  CYCLE: "Vélo",
  OFF_ROAD: "Tout-terrain",
  VAN: "Van",
  OPEN_WHEEL: "Monoplace",
};
const names = new Set();
const seed = [];
const index = (x, f) =>
  x == null || x < 0 ? null : Math.min(100, Math.round((100 * x) / f));
for (const x of JSON.parse(read("vehicles"))) {
  const id = x.Name.toLowerCase(),
    type = { CAR: "cars", BIKE: "motorcycles", BICYCLE: "bicycles" }[x.Type];
  if (
    !type ||
    !cats[x.Class] ||
    x.Weapons?.length ||
    x.HasSirens ||
    !x.DisplayName.English ||
    /^(dune[245]|monster|marshall|squaddie|winky|boxville.*|rcbandito|veto2?|ruiner3|voltic2|dukes2|jb700|tornado6|asea2|emperor3|mesa2|rancherxl2|burrito5|blista3|dilettante2)$/.test(
      id,
    )
  )
    continue;
  const h = handling.find(
    (h) => h.Id.toLowerCase() === x.HandlingId.toLowerCase(),
  );
  let brand =
    x.ManufacturerDisplayName?.English ||
    (type === "bicycles" ? "Cycles" : "Non renseigné");
  const name = x.DisplayName.English;
  const speed = index(x.MaxSpeed, 58),
    accel = index(x.Acceleration, 0.39);
  const score = Math.round((speed * 2 + accel) / 3);
  const grade =
    score >= 92
      ? "S+"
      : score >= 84
        ? "S"
        : score >= 76
          ? "A"
          : score >= 65
            ? "B"
            : score >= 55
              ? "C"
              : "D";
  const price =
    id === "zentorno"
      ? 185000
      : type === "bicycles"
        ? 150 + (x.Hash % 3650)
        : Math.round(
            ({ SUPER: 175, SPORT: 55, MOTORCYCLE: 18, COMPACT: 6 }[x.Class] ||
              22) +
              (x.Hash %
                ({ SUPER: 350, SPORT: 145, MOTORCYCLE: 67, COMPACT: 14 }[
                  x.Class
                ] || 60)),
          ) * 1000;
  const asset = fs.existsSync("public/img/" + id + ".webp");
  seed.push({
    id,
    brand,
    name,
    type,
    category: cats[x.Class],
    hash: x.Hash,
    version: x.DlcName,
    source: "https://github.com/DurtyFree/gta-v-data-dumps",
    creator: "Rockstar Games",
    pack: "GTA V",
    origin: "Natif",
    price,
    stock: 1 + (x.Hash % 12),
    grade,
    rarity:
      price > 400000
        ? "Légendaire"
        : price > 160000
          ? "Épique"
          : price > 80000
            ? "Rare"
            : price > 40000
              ? "Peu commun"
              : "Commun",
    stats: [speed, accel, index(x.MaxBraking, 1.35), index(x.MaxTraction, 3)],
    seats: x.Seats,
    drive:
      type === "bicycles"
        ? "Chaîne"
        : h
          ? h.DriveBiasFront === 0
            ? "Propulsion"
            : h.DriveBiasFront === 1
              ? "Traction"
              : "Intégrale"
          : null,
    fuel:
      x.Flags.includes("FLAG_IS_ELECTRIC") || id === "inductor2"
        ? "Électrique"
        : type === "bicycles"
          ? "Musculaire"
          : "Thermique",
    image: asset ? "/img/" + id + ".webp" : null,
    options:
      type === "bicycles"
        ? []
        : [
            "paint",
            "finish",
            ...(x.ModKits?.length && type === "cars" && x.Class !== "OPEN_WHEEL"
              ? ["wheels", "glass"]
              : []),
          ],
    published: asset,
    verified: false,
    license: "Illustration à contrôler avant diffusion",
    discount: [
      "turismor",
      "hakuchou",
      "scorcher",
      "elegy2",
      "neon",
      "dominator",
    ].includes(id)
      ? 10
      : 0,
  });
  names.add(id);
}
for (const line of read("pack").split("\n")) {
  const m = line.match(
    /^\| \*\*(.*?)\*\* \| (\w+) \| !\[Picture\].*? \| (.*?) \| .*?\((https:[^)]+)\)/,
  );
  if (!m) continue;
  const [, title, id, creator, source] = m;
  if (names.has(id)) continue;
  const [brand, ...rest] = title.replace(/^6STR /, "").split(" ");
  seed.push({
    id,
    brand,
    name: rest.join(" "),
    type: id === "bati901" ? "motorcycles" : "cars",
    category: "À classer",
    pack: "SpiritsCreations",
    version: "main · à vérifier",
    source,
    creator,
    origin: "Moddé",
    license: "À vérifier · redistribution et monétisation interdites",
    published: false,
    verified: false,
    options: [],
    stock: 0,
    price: 0,
    discount: 0,
    stats: [null, null, null, null],
  });
  names.add(id);
}
console.log(
  "Catalogue candidat",
  seed.length,
  "dont",
  seed.filter((x) => x.published).length,
  "avec visuel disponible",
);
fs.writeFileSync("data/candidat.json", JSON.stringify(seed, null, 1));
