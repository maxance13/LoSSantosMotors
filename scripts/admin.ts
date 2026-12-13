import { db, one } from "../src/db.ts";
import { check } from "../src/domain.ts";
try {
  const login = process.argv[2]?.toLowerCase();
  check(
    login && process.argv[3] === "--confirm",
    "Usage hors ligne : npm run admin -- identifiant --confirm",
  );
  await db.transaction(async (t) => {
    const u = await one(
      t,
      "update users set role='Admin' where login=$1 returning id",
      [login],
    );
    check(u, "Compte introuvable", 404);
    await t.query("delete from sessions where owner=$1", [u.id]);
    await t.query(
      "insert into audit(actor,action) values($1,'Activation Admin hors ligne')",
      [u.id],
    );
  });
  console.log("Droits accordés à %s. Reconnexion nécessaire.", login);
} finally {
  await db.close();
}
