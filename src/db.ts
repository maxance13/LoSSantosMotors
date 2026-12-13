import { connect, type Transaction } from "./storage.ts";
import fs from "node:fs";
import { randomBytes, createHash, scrypt, timingSafeEqual } from "node:crypto";
import { vehicle, check, featured, type V } from "./domain.ts";
export const dir = process.env.DATA_DIR || ".runtime";
fs.mkdirSync(dir + "/media", { recursive: true, mode: 0o700 });
export const db = await connect(dir);
export const rows = async (
  t: Transaction,
  sql: string,
  params: unknown[] = [],
) => (await t.query(sql, params)).rows;
export const one = async (
  t: Transaction,
  sql: string,
  params: unknown[] = [],
) => (await rows(t, sql, params))[0];
if (!(await one(db, "select 1 from vehicles limit 1"))) {
  const data = vehicle
    .array()
    .parse(JSON.parse(fs.readFileSync("data/catalogue.json", "utf8")));
  await db.query(
    "insert into vehicles select j->>'id', j from jsonb_array_elements($1::jsonb) j on conflict(id) do nothing",
    [JSON.stringify(data)],
  );
}
export type User = { id: string; rp: string; login: string; role: string };
export async function tx<T>(
  user: User | undefined,
  fn: (t: Transaction) => Promise<T>,
) {
  return db.transaction(async (t) => {
    await t.exec("SET LOCAL ROLE lsm");
    await t.query(
      "select set_config('app.uid',$1,true),set_config('app.role',$2,true)",
      [user?.id || "", user?.role || ""],
    );
    return fn(t);
  });
}
export async function audit(t: Transaction, action: string, detail: unknown) {
  await t.query("insert into audit(actor,action,detail) values(uid(),$1,$2)", [
    action,
    JSON.stringify(detail),
  ]);
}
export const hash = (s: string) => createHash("sha256").update(s).digest("hex");
export const random = () => randomBytes(32).toString("hex");
async function derive(s: string, salt: string) {
  return new Promise<Buffer>((resolve, reject) =>
    scrypt(
      s,
      salt,
      64,
      { N: 32768, r: 8, p: 3, maxmem: 64 * 1024 * 1024 },
      (e, b) => (e ? reject(e) : resolve(b)),
    ),
  );
}
export async function password(s: string) {
  const salt = random();
  return salt + ":" + (await derive(s, salt)).toString("hex");
}
export async function verify(s: string, saved?: string) {
  const [salt, key] = saved?.split(":") ?? [random(), "0".repeat(128)];
  return (
    timingSafeEqual(await derive(s, salt), Buffer.from(key, "hex")) && !!saved
  );
}
export let list: V[] = [];
export let mode = "";
export async function refresh() {
  const priority = (v: V) =>
    featured.includes(v.id) ? featured.indexOf(v.id) - 10 : 0;
  list = (
    await tx(undefined, (t) => rows(t, "select v from vehicles order by id"))
  )
    .map(({ v }) => v as V)
    .filter((v) => process.env.PUBLIC_SITE !== "true" || v.verified)
    .sort((a, b) => priority(a) - priority(b) || b.added - a.added);
  mode = (await one(db, "select mode from settings")).mode;
}
await refresh();
export async function locked(t: Transaction, id: string): Promise<V> {
  const row = await one(t, "select v from vehicles where id=$1 for update", [
    id,
  ]);
  check(row, "Modèle introuvable", 404);
  return row.v;
}
export async function save(t: Transaction, v: V) {
  if (!v.published) {
    check(
      !(await one(
        t,
        "select 1 from orders where vehicle=$1 and status not in ('Livrée','Annulée','Remboursée') limit 1",
        [v.id],
      )),
      "Terminez les commandes en cours avant archivage.",
      409,
    );
  }
  await t.query("update vehicles set v=$2 where id=$1", [
    v.id,
    JSON.stringify(vehicle.parse(v)),
  ]);
}
