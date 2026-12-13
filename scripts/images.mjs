import fs from "node:fs/promises";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import sharp from "sharp";
import seed from "../data/catalogue.json" with { type: "json" };
const run = promisify(execFile);
const queue = seed.filter((v) => v.image);
const missing = [];
await fs.mkdir("public/img", { recursive: true });
async function worker() {
  for (let v; (v = queue.shift());) {
    const name = v.id;
    if (!/^[a-z0-9_]+$/.test(name)) throw Error("Identifiant invalide");
    const file = "public/img/" + name + ".webp";
    try {
      if (!(await fs.stat(file).catch(() => null))) {
        const { stdout } = await run(
          "curl",
          [
            "--max-time",
            "20",
            "--retry",
            "2",
            "-fsS",
            "https://docs.fivem.net/vehicles/" + name + ".webp",
          ],
          { encoding: "buffer", maxBuffer: 2e6 },
        );
        const meta = await sharp(stdout, {
          limitInputPixels: 16000000,
        }).metadata();
        if (meta.format !== "webp") throw Error("Format invalide");
        await fs.writeFile(file, stdout);
        await new Promise((resolve) => setTimeout(resolve, 250));
      }
      await sharp(file).metadata();
    } catch {
      missing.push(name);
    }
  }
}
await Promise.all(Array.from({ length: 5 }, worker));
if (missing.length) {
  console.error("Illustrations indisponibles", missing);
  process.exitCode = 1;
} else console.log("Tous les aperçus du catalogue sont disponibles.");
