import { tx, rows, one, mode, type User } from "./db.ts";
import { steps, roles, type V } from "./domain.ts";
import { date, esc, money, options } from "./views.ts";
export async function admin(u: User, q: Record<string, string>) {
  const rank = roles.indexOf(u.role as any);
  const tabs = [
    "Ventes",
    "Agenda",
    ...(rank >= 2 ? ["Inventaire"] : []),
    ...(rank === 4 ? ["Équipe", "Imports", "Journal"] : []),
  ];
  const tab = tabs.includes(q.tab) ? q.tab : tabs[0];
  const nav = `<div class="bar tabs">${tabs.map((s) => `<a href="?tab=${encodeURIComponent(s)}" class="chip ${s === tab ? "active" : ""}">${s}</a>`).join("")}</div>`;
  return (
    nav +
    (await tx(u, async (t) => {
      if (tab === "Ventes") {
        const orders = await rows(
          t,
          "select o.*,u.rp agent from orders o left join users u on u.id=o.seller order by stamp desc",
        );
        const sales = orders.filter(
          (o) => o.status === "Livrée" && (rank > 1 || o.seller === u.id),
        );
        return (
          `<div class="panel"><h2>${rank === 1 ? "Mes ventes" : "Chiffre d’affaires"} · ${money(sales.reduce((n, o) => n + o.amount, 0))}</h2><p>${sales.length} livraison(s) · ${money(sales.reduce((n, o) => n + o.commission, 0))} de commissions</p></div>` +
          (rank === 4
            ? `<form data-post="mode" class="bar"><select name="mode">${options(["Catalogue simple", "Réservation RP"], mode)}</select><button>Appliquer</button></form>`
            : "") +
          orders
            .map((o) => {
              const i = steps.indexOf(o.status);
              return `<article class="panel"><h3>${esc(o.label)} · ${money(o.amount)} · ${esc(o.status)}</h3><p>${esc(o.rp)} · ${date(o.stamp)} · ${esc(o.agent)} · ${esc(o.plate)} ${esc(Object.values(o.options).join(" · "))}</p><small>${o.id}</small>${i >= 0 && i < 6 ? `<form class="bar" data-post="orders/${o.id}/approve"><select name="action">${options([steps[i + 1], i < 3 ? "Annulée" : "Remboursée"])}</select>${i === 5 ? '<input name="plate" placeholder="Immatriculation" maxlength="8">' : ""}<button>Valider le statut</button></form>` : ""}</article>`;
            })
            .join("") +
          (orders.length ? "" : "<p>Aucune réservation.</p>")
        );
      }
      if (tab === "Agenda")
        return (
          (await rows(t, "select * from appointments order by slot desc"))
            .map(
              (x) =>
                `<form class="panel bar" data-post="appointments/${x.id}">${date(x.slot)} · ${esc(x.rp)} · ${esc(x.subject)} · ${x.state}<select name="state">${options(["Confirmé", "Annulé", "Terminé"])}</select><button>Valider</button></form>`,
            )
            .join("") || "Aucun rendez-vous."
        );
      if (tab === "Équipe")
        return (
          await rows(
            t,
            "select u.id,u.role,u.rp,u.login,u.rate,count(o.id) ventes,sum(o.commission) gains from users u left join orders o on o.seller=u.id and o.status='Livrée' group by u.id order by u.login",
          )
        )
          .map(
            (x) =>
              `<form class="panel bar" data-post="users/${x.id}">${esc(x.rp)} · @${esc(x.login)} · ${x.ventes} ventes · ${money(+x.gains)}<select name="role">${options([...roles], x.role)}</select><label>Commission (%)<input type="number" name="rate" min="0" max="100" value="${x.rate}"></label>${x.id !== u.id ? "<button>Enregistrer</button>" : ""}</form>`,
          )
          .join("");
      if (tab === "Journal")
        return (
          await rows(t, "select * from audit order by seq desc limit 200")
        )
          .map(
            (x) =>
              `<details><summary>${date(x.stamp)} · ${esc(x.action)} · ${x.actor ?? "FiveM"}</summary><pre>${esc(JSON.stringify(x.detail, null, 2))}</pre></details>`,
          )
          .join("");
      if (tab === "Imports")
        return '<form class="stack panel" data-upload="imports"><h2>Importer des brouillons</h2><p>JSON, CSV, vehicles.meta ou archive ZIP de métadonnées. Les scripts ne sont jamais exécutés.</p><input required type="file" name="file" accept=".json,.csv,.meta,.zip"><button>Importer</button><output></output></form>';
      const all: V[] = (
        await rows(t, "select v from vehicles order by id")
      ).map((x) => x.v);
      return `<p>${all.length} références · ${all.filter((v) => !v.published).length} brouillons</p>
 <div class="panel"><div class="bar"><select id="packFilter" aria-label="Filtrer par pack"><option value="">Tous les packs</option>${options([...new Set(all.map((v) => v.pack))].sort())}</select><select id="inventory" aria-label="Véhicule">${all.map((v) => `<option data-pack="${esc(v.pack)}" value="${v.id}">${v.published ? "" : "[Brouillon] "}${esc(v.brand + " " + v.name + " · " + v.id)}</option>`).join("")}</select><button id="edit">Modifier</button>${rank >= 3 ? '<button id="duplicate">Dupliquer</button><button id="create">Créer</button>' : ""}</div>
 <form hidden class="stack" id="editor" data-rank="${rank}"><div class="formgrid"></div><label ${rank === 2 ? "hidden" : ""}>Données techniques et provenance (JSON)<textarea name="details" rows="16"></textarea></label><button>Enregistrer</button></form>
 ${rank >= 3 ? '<form data-upload="image" class="bar"><input type="file" required name="file" accept=".png,.webp"><button>Remplacer le visuel sélectionné</button></form>' : ""}</div>
 <form class="panel stack" data-post="bulk"><h2>Modification groupée</h2>${(["category", "pack"] as const).map((k) => `<label>${k === "pack" ? "Pack" : "Catégorie"}<select name="${k}"><option value="">Tous</option>${options([...new Set(all.map((v) => v[k]))].sort())}</select></label>`).join("")}<label>Variation des prix (%)<input type="number" name="percent" min="-80" max="100" value="0" required></label>${rank >= 3 ? '<label><input name="archive" type="checkbox"> Archiver la sélection</label>' : ""}<button>Appliquer au groupe</button></form>`;
    }))
  );
}
