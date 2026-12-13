import { z } from "zod";
import type { Transaction } from "./storage.ts";
import { check, selection, total, steps, fail } from "./domain.ts";
import { tx, locked, one, audit, save, type User } from "./db.ts";
export async function reserve(user: User, body: unknown) {
  const b = selection
    .extend({ request: z.uuid(), expected: z.number().int() })
    .parse(body);
  return tx(user, async (t) => {
    // Serialize reservations for the same account on multi-connection PostgreSQL.
    await t.query("select id from users where id=uid() for update");
    const v = await locked(t, b.id);
    const old = await one(
      t,
      "select * from orders where owner=uid() and request=$1",
      [b.request],
    );
    if (old) {
      check(old.vehicle === v.id, "Référence déjà utilisée", 409);
      return old;
    }
    check(
      (await one(t, "select mode from settings")).mode === "Réservation RP",
      "Réservations fermées",
      409,
    );
    check(
      v.published &&
        v.stock > 0 &&
        (process.env.PUBLIC_SITE !== "true" || v.verified),
      "Ce modèle est indisponible",
      409,
    );
    const amount = total(v, b.options);
    check(b.expected === amount, "Tarif modifié. Actualisez le devis.", 409);
    check(
      !(await one(
        t,
        "select 1 from orders where owner=uid() and vehicle=$1 and status not in ('Annulée','Remboursée','Livrée')",
        [v.id],
      )),
      "Vous avez déjà une réservation active pour ce modèle.",
      409,
    );
    check(
      +(
        await one(
          t,
          "select count(*) n from orders where owner=uid() and status=$1",
          [steps[0]],
        )
      ).n < 5,
      "Limite de cinq demandes en cours",
      409,
    );
    v.stock--;
    await save(t, v);
    const order = await one(
      t,
      "insert into orders(owner,rp,vehicle,label,options,amount,status,request) values(uid(),$1,$2,$3,$4,$5,$6,$7) returning *",
      [
        user.rp,
        v.id,
        v.brand + " " + v.name,
        JSON.stringify(b.options),
        amount,
        steps[0],
        b.request,
      ],
    );
    await audit(t, "Réservation", { order: order.id, amount });
    return order;
  });
}
export async function advance(
  t: Transaction,
  id: string,
  action: string,
  plate?: string,
  personal = false,
  bridge = false,
) {
  const order = await one(t, "select * from orders where id=$1 for update", [
    z.uuid().parse(id),
  ]);
  check(order, "Réservation introuvable", 404);
  const i = steps.indexOf(order.status);
  if (personal)
    check(
      order.owner === (await one(t, "select uid() as id")).id &&
        i >= 0 &&
        i < 3 &&
        action === "Annulée",
    );
  if (bridge) check(action === "Payée" || action === "Livrée");
  if (
    (action === "Annulée" && i >= 0 && i < 3) ||
    (action === "Remboursée" && i >= 3 && i < 6)
  ) {
    const v = await locked(t, order.vehicle);
    v.stock++;
    await save(t, v);
  } else if (i < 0 || action !== steps[i + 1])
    fail("Changement de statut impossible", 409);
  if (action === "Livrée") {
    plate = z
      .string()
      .trim()
      .toUpperCase()
      .regex(/^[A-Z0-9 -]{2,8}$/)
      .parse(plate);
    check(order.seller, "Vendeur manquant", 409);
  }
  const result = await one(
    t,
    `update orders set status=$2, seller=coalesce(seller,case when $2='Acceptée' then uid() end),
 plate=case when $2='Livrée' then $3 end,
 commission=case when $2='Livrée' then round(amount::numeric*(select rate from users where id=seller)/100) end
 where id=$1 returning *`,
    [id, action, plate ?? null],
  );
  await audit(t, action, { order: id, bridge });
  return result;
}
