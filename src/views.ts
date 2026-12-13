import { directory, packNames } from "./packs.ts";
import * as icons from "lucide";
import fs from "node:fs";
import {
  featured,
  heroImg,
  types,
  fields,
  labels,
  steps,
  roles,
  slug,
  total,
  search,
  collections,
  type V,
} from "./domain.ts";
import { db, list, tx, rows, one, mode, type User } from "./db.ts";
import { admin } from "./admin.ts";
export const esc = (s: any) =>
  String(s ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
export const money = (n: number) => n.toLocaleString("fr-FR") + " $";
export function icon(name: string) {
  const paths = (icons as any)[name];
  if (!paths) throw new Error("Icône " + name);
  return `<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${paths
    .map(
      ([tag, a]: any) =>
        "<" +
        tag +
        " " +
        Object.entries(a)
          .map(([k, v]) => k + '="' + v + '"')
          .join(" ") +
        "/>",
    )
    .join("")}</svg>`;
}
const arrow = () => icon("ArrowRight");
const stripes = '<i class="stripes" aria-hidden="true"></i>';
const logo =
  '<a class="logo" href="/" aria-label="Los Santos Motors, accueil"><img src="/mark.svg" width="93" height="31" alt=""><b>LOS SANTOS<span>MOTORS</span></b></a>';
const full = (v: V) => esc(v.brand + " " + v.name);
export function assets(v: V) {
  const model = "/models/" + v.id + ".glb",
    folder = "/frames/" + v.id;
  const frames = Array.from(
    { length: 36 },
    (_, i) => folder + "/" + i + ".webp",
  ).filter((p) => fs.existsSync("public" + p));
  return {
    image: v.image,
    model: fs.existsSync("public" + model) ? model : null,
    frames: frames.length >= 24 ? frames : [],
  };
}
export const btn = (i: string, title: string, attr: string) =>
  `<button type="button" class="square" title="${title}" aria-label="${title}" ${attr}>${icon(i)}</button>`;
const fav = (v: V) =>
  btn("Heart", "Ajouter aux favoris", 'data-fav="' + v.id + '"');
const cmp = (v: V) =>
  btn("GitCompareArrows", "Comparer", 'data-compare="' + v.id + '"');
const price = (v: V) =>
  `${v.discount ? "<del>" + money(v.price) + "</del> " : ""}${money(total(v))}`;
const badge = (v: V) => (v.grade ? `<b class="grade">${esc(v.grade)}</b>` : "");
const nav = [
  ["/", "Accueil"],
  ["/catalogue", "Catalogue"],
  ["/collections", "Collections"],
  ["/brands", "Constructeurs"],
  ["/garage", "Mon garage"],
];
function header(path: string, user?: User) {
  const active = path.split("/")[1];
  return `<header>${logo}<nav id="nav">${nav
    .map(([url, label]) => {
      const cat = url === "/catalogue",
        current =
          url === "/" + active ||
          (cat &&
            (Object.hasOwn(types, active) ||
              ["showroom", "configure", "packs"].includes(active)));
      return `<div class="navitem ${current ? "current" : ""}"><a href="${url}">${label}</a>${
        cat
          ? `<button id="open-cat" aria-label="Catégories" aria-expanded="false">${icon("ChevronDown")}</button><div class="drop" hidden>${Object.entries(
              {
                ...types,
                packs: "Packs moddés",
                new: "Nouveautés",
                offers: "Promotions",
                compare: "Comparateur",
              },
            )
              .map(([k, v]) => '<a href="/' + k + '">' + v + "</a>")
              .join("")}</div>`
          : ""
      }</div>`;
    })
    .join(
      "",
    )}<a class="mobile" href="/orders">Commandes</a><a class="mobile" href="/appointments">Rendez-vous</a></nav>
 <div class="actions">${btn("Search", "Rechercher", 'id="find"')}<a class="square" href="/favorites" aria-label="Favoris">${icon("Heart")}<span id="dot" hidden></span></a><span class="divider"></span><a class="account" href="/profile">${icon("UserRound")}<span>${esc(user?.rp || "Connexion")}</span></a>${btn("Menu", "Menu", 'id="menu" aria-expanded="false"')}</div></header>
 <dialog id="searchBox"><form action="/catalogue" class="bar"><input type="search" name="q" placeholder="Modèle, marque ou spawn code" aria-label="Rechercher un véhicule" required><button class="primary">${icon("Search")} Rechercher</button></form></dialog>`;
}
function section(title: string, url: string, label: string, content: string) {
  return `<section class="section"><div class="heading"><h2>${stripes}${title}</h2><a href="${url}">${label} ${arrow()}</a></div>${content}</section>`;
}
async function home() {
  const popular = (
    await rows(
      db,
      "select vehicle,count(*) as likes from favorites group by vehicle order by likes desc,vehicle limit 4",
    )
  )
    .map((row) => list.find((x) => x.id === row.vehicle))
    .filter((v): v is V => !!v);
  const slides = featured
    .map((id, i) => ({ v: list.find((x) => x.id === id)!, img: heroImg[i] }))
    .filter((x) => x.v);
  return `${
    slides.length
      ? `<section class="hero" id="hero" aria-label="Véhicules à la une"><h1 class="sr">Los Santos Motors, concession GTA V RP et FiveM</h1>
 ${slides
   .map(
     (
       { v, img },
       i,
     ) => `<article class="slide" ${i ? "hidden" : ""}><img class="scene" src="${img}" alt="${full(v)} à Los Santos" ${i ? 'loading="lazy"' : 'fetchpriority="high"'}><div class="info"><div class="eyebrow">${stripes} Véhicule à la une</div>
 <div class="make">${esc(v.brand)}</div><h2>${esc(v.name)}</h2>
 <div class="spec">${badge(v)}${[
   v.category,
   v.drive,
   v.seats ? v.seats + (v.seats === 1 ? " place" : " places") : null,
 ]
   .filter(Boolean)
   .map((k) => "<span>" + esc(k) + "</span>")
   .join("")}</div>
 <div class="cost"><small>À partir de</small>${price(v)}</div>
 <div class="cta"><a class="primary" href="/showroom/${v.id}">Entrer dans le showroom ${arrow()}</a>${fav(v)}</div></div></article>`,
   )
   .join("")}
 <div class="herofoot"><div class="slidebar">${btn("ChevronLeft", "Précédent", 'data-move="-1"')}${btn("ChevronRight", "Suivant", 'data-move="1"')}<b id="num">01</b><div class="tracks">${slides.map((_, i) => `<button data-index="${i}" aria-label="Véhicule ${i + 1}" class="${i ? "" : "on"}"></button>`).join("")}</div><span>0${slides.length}</span></div>
 <div class="play"><button id="audio" aria-label="Ambiance sonore" aria-pressed="false">${icon("VolumeX")}<span>Son désactivé</span></button><span class="divider"></span>${btn("Maximize", "Plein écran", "data-photo")}</div></div>
 <button id="skip">Passer l’introduction</button></section>`
      : '<h1 class="sr">Concession Los Santos Motors</h1>'
  }
 ${section(
   "Explorer par catégorie",
   "/catalogue",
   "Tout le catalogue",
   `<div class="categories">${Object.entries(types)
     .map(
       ([k, name]) =>
         `<a href="/${k}" class="category"><img src="/${k}.webp" alt=""><div><h3>${name}</h3><span>${list.filter((v) => v.type === k).length} modèles</span></div>${arrow()}</a>`,
     )
     .join("")}</div>`,
 )}
 ${section("Nouveautés", "/new", "Tout voir", grid(search(list, { sort: "new" }).items.slice(0, 4)))}
 ${popular.length ? section("Favoris des joueurs", "/favorites", "Mes favoris", grid(popular)) : ""}
 ${section("Collections", "/collections", "Toutes les collections", groups(3))}
 ${section("Packs moddés", "/packs", "Toutes les références", packNames.map((name) => `<a class="chip" href="/packs?pack=${encodeURIComponent(name)}">${esc(name)} · ${directory.filter((v) => v.pack === name).length}</a>`).join(""))}
 ${section("Offres du moment", "/offers", "Toutes les offres", grid(list.filter((v) => v.discount).slice(0, 4)))}
 ${section(
   "Constructeurs",
   "/brands",
   "Toutes les marques",
   brands()
     .slice(0, 8)
     .map(
       ([k, n]) =>
         `<a class="chip" href="/brands/${slug(k)}">${esc(k)} · ${n}</a>`,
     )
     .join(""),
 )}
<section class="section faq"><h2>Préparer sa visite à la concession</h2>
<details><summary>Comment réserver un véhicule sur Los Santos Motors ?</summary><p>Ouvrez une fiche du <a href="/catalogue">catalogue</a>, choisissez une configuration et indiquez votre identité RP dans votre espace. Quand les réservations sont ouvertes, vous pouvez bloquer un exemplaire en stock. Un vendeur confirme ensuite la commande.</p></details>
<details><summary>Peut-on visiter le showroom sans FiveM ?</summary><p>Oui. Explorez les modèles et comparez leurs performances depuis un navigateur. Les essais, le règlement en dollars RP et la remise des clés se déroulent en jeu.</p></details>
<details><summary>À quoi correspondent les indices de performance ?</summary><p>Les quatre notes sur 100 permettent de comparer les véhicules du catalogue sur une même échelle. Elles proviennent des caractéristiques de GTA V. Le comportement peut varier selon les réglages de votre serveur FiveM.</p></details></section>`;
}
function brands(): [string, number][] {
  return [...new Set(list.map((x) => x.brand))]
    .map((k): [string, number] => [k, list.filter((v) => v.brand === k).length])
    .sort((a, b) => b[1] - a[1]);
}
function groups(n = 10) {
  return (
    '<div class="categories">' +
    Object.keys(collections)
      .slice(0, n)
      .map((k) => {
        const vs = list.filter(collections[k]);
        return vs.length
          ? `<a class="category group" href="/catalogue?group=${encodeURIComponent(k)}"><img alt="" loading="lazy" src="${vs[0].image}"><div><h3>${k}</h3><span>${vs.length} modèles</span></div>${arrow()}</a>`
          : "";
      })
      .join("") +
    "</div>"
  );
}
function stats(v: V) {
  return `<div class="stats">${["Vitesse", "Accélération", "Freinage", "Tenue de route"].map((k, i) => `<div>${k}<b>${v.stats[i] ?? "—"}</b><progress max="100" value="${v.stats[i] ?? 0}"></progress></div>`).join("")}</div>`;
}
function card(v: V, details = false) {
  return `<article class="card" data-id="${v.id}"><div class="cardtop">${badge(v)}${v.discount ? "<em>−" + v.discount + " %</em>" : ""}<div>${cmp(v)}${fav(v)}</div></div><a href="/showroom/${v.id}"><img width="340" height="175" loading="lazy" alt="${full(v)}" src="${v.image}"><div><small>${esc(v.brand)} · ${esc(v.category)}</small><h3>${esc(v.name)}</h3><strong>${v.stock ? price(v) : "Indisponible"}</strong></div></a>${details ? stats(v) + technical(v) : ""}</article>`;
}
function grid(vs: V[], details = false) {
  return (
    '<div class="grid">' + vs.map((v) => card(v, details)).join("") + "</div>"
  );
}
export const options = (values: string[], selected = "") =>
  values
    .map(
      (s) => `<option ${s === selected ? "selected" : ""}>${esc(s)}</option>`,
    )
    .join("");
type Q = Record<string, string>;
export function results(r: ReturnType<typeof search>, q: Q) {
  const link = (p: number) => {
    const s = new URLSearchParams(q);
    s.delete("html");
    s.set("page", String(p));
    return "?" + esc(s.toString());
  };
  return (
    (r.count
      ? grid(r.items)
      : '<p class="empty">Aucun véhicule ne correspond à ces critères.</p>') +
    `<div class="pager">${r.page > 1 ? `<a rel="prev" href="${link(r.page - 1)}">← Précédent</a>` : ""}${r.pages > 1 ? r.page + " / " + r.pages : ""}${r.page < r.pages ? `<a rel="next" href="${link(r.page + 1)}">Suivant →</a>` : ""}</div>`
  );
}
function packDirectory(q: Q) {
  const term = (q.q || "").trim().slice(0, 100);
  const pack = packNames.includes(q.pack) ? q.pack : "";
  const type = ["cars", "motorcycles"].includes(q.type) ? q.type : "";
  const words = slug(term).split("-").filter(Boolean);
  const matches = directory.filter((v) => {
    if ((pack && v.pack !== pack) || (type && v.type !== type)) return false;
    const text = slug([v.brand, v.name, v.id, v.pack, v.creator].join(" "));
    return words.every((w) => text.includes(w));
  });
  const page = Number(q.page || 1),
    pages = Math.max(1, Math.ceil(matches.length / 24));
  if (!Number.isInteger(page) || page < 1 || page > pages) return "";
  const link = (p: number, name = pack) => {
    const params = new URLSearchParams();
    if (term) params.set("q", term);
    if (name) params.set("pack", name);
    if (type) params.set("type", type);
    if (p > 1) params.set("page", String(p));
    return "/packs" + (params.size ? "?" + esc(params.toString()) : "");
  };
  const visible = new Set(
    list.filter((v) => v.origin === "Moddé" && v.verified).map((v) => v.id),
  );
  return `<div class="packIntro"><div class="eyebrow">${stripes} GTA V · FiveM</div><h1>${pack ? "Véhicules " + esc(pack) : "Packs de véhicules moddés"}</h1>
 <p>${pack ? `${directory.filter((v) => v.pack === pack).length} références du pack ${esc(pack)}.` : `${directory.length} références issues de ${packNames.length} packs.`} La réservation s’ouvre après validation des droits et essais sur le serveur FiveM.</p></div>
 <div class="bar tabs">${["", ...packNames].map((name) => `<a class="chip ${pack === name ? "active" : ""}" ${pack === name ? 'aria-current="true"' : ""} href="${link(1, name)}">${esc(name || "Tous les packs")} · ${name ? directory.filter((v) => v.pack === name).length : directory.length}</a>`).join("")}</div>
 <form class="bar packSearch" action="/packs">
 ${pack ? `<input type="hidden" name="pack" value="${esc(pack)}">` : ""}
 <input name="q" maxlength="100" type="search" aria-label="Rechercher dans les packs" placeholder="Nom, marque, auteur ou spawn code…" value="${esc(term)}">
 <select name="type" aria-label="Type de véhicule"><option value="">Tous les types</option>${["cars", "motorcycles"].map((k) => `<option value="${k}" ${k === type ? "selected" : ""}>${types[k as keyof typeof types]}</option>`).join("")}</select>
 <button class="primary">${icon("Search")} Rechercher</button>
 ${term || type || pack ? '<a class="secondary" href="/packs">Réinitialiser</a>' : ""}</form>
 <div class="bar"><strong>${matches.length} référence${matches.length === 1 ? "" : "s"}</strong><span class="spacer"></span><a class="source" href="/catalogue">Voir le catalogue ${arrow()}</a></div>
 ${
   matches.length
     ? `<div class="packList">${matches
         .slice(24 * (page - 1), 24 * page)
         .map(
           (
             v,
           ) => `<article><div><small>${esc(v.pack)} · ${v.type === "motorcycles" ? "Moto" : "Voiture"}</small>
 <h2>${esc(v.brand + " " + v.name)}</h2></div>
 <code title="Spawn code">${esc(v.id)}</code>
 <details><summary>${v.pack === "IVPack" ? "Crédits du pack" : "Crédits"}</summary><p>${esc(v.creator)}</p></details>
 ${visible.has(v.id) ? `<a class="source" href="/showroom/${v.id}">Showroom ${arrow()}</a>` : `<a class="source" href="${esc(v.source)}" rel="noopener noreferrer" target="_blank">${v.pack === "Gabz" ? "Fiche Gabz" : "Source"} ${icon("ArrowUpRight")}</a>`}
 </article>`,
         )
         .join("")}</div>`
     : '<p class="empty">Aucun modèle trouvé. Essayez un autre nom ou retirez un filtre.</p>'
 }
 <div class="pager">${page > 1 ? `<a rel="prev" href="${link(page - 1)}">← Précédent</a>` : ""}${pages > 1 ? page + " / " + pages : ""}${page < pages ? `<a rel="next" href="${link(page + 1)}">Suivant →</a>` : ""}</div>`;
}

function catalogue(q: Q, path: string) {
  const r = search(list, q);
  const filter = (key: keyof V, label: string) =>
    `<label>${label}<select name="${key}"><option value="">Tous</option>${options([...new Set(list.map((v) => String(v[key] ?? "")).filter(Boolean))].sort(), q[key])}</select></label>`;
  return `<form id="filters"><div class="bar"><input name="q" type="search" placeholder="Nom, marque, spawn code…" value="${esc(q.q)}" aria-label="Recherche"><select aria-label="Trier" name="sort">${[
    ["", "Sélection"],
    ["new", "Nouveautés"],
    ["price", "Prix croissant"],
    ["desc", "Prix décroissant"],
    ["speed", "Vitesse"],
  ]
    .map(
      ([k, s]) =>
        `<option value="${k}" ${q.sort === k ? "selected" : ""}>${s}</option>`,
    )
    .join(
      "",
    )}</select><button type="button" id="filterToggle" aria-expanded="false">${icon("SlidersHorizontal")} Filtres</button><a href="/compare" class="secondary">${icon("GitCompareArrows")} Comparer</a></div>
 <div class="bar tabs">${Object.entries({ "": "Tous", ...types })
   .map(
     ([k, s]) =>
       `<a class="chip ${(q.type || "") === k ? "active" : ""}" href="/${k || "catalogue"}">${s}</a>`,
   )
   .join(
     "",
   )}<a class="chip" href="/packs">Packs moddés ↗</a><span class="spacer"></span><span id="count" aria-live="polite">${r.count} modèles</span>${[
   ["LayoutGrid", "Grille"],
   ["List", "Liste"],
   ["GalleryHorizontal", "Collection"],
   ["Monitor", "Showroom"],
 ]
   .map(([i, s], j) => btn(i, s, 'data-layout="' + j + '"'))
   .join("")}</div>
 <div id="extra" hidden class="panel formgrid">${filter("brand", "Constructeur")}${filter("category", "Catégorie")}${filter("grade", "Classe")}${filter("drive", "Transmission")}${filter("fuel", "Énergie")}${filter("seats", "Places")}${filter("origin", "Origine")}${filter("rarity", "Rareté")}${[
   ["min", "Prix min."],
   ["max", "Prix max."],
   ["speed", "Vitesse min."],
   ["accel", "Accélération min."],
 ]
   .map(
     ([k, l]) =>
       `<label>${l}<input name="${k}" type="number" min="0" value="${esc(q[k])}"></label>`,
   )
   .join(
     "",
   )}<label><input type="checkbox" name="available" ${q.available ? "checked" : ""}> En stock</label><a href="${path}">Réinitialiser</a></div>
 ${["type", "group", "offers"].map((k) => (q[k] ? `<input type="hidden" name="${k}" value="${esc(q[k])}">` : "")).join("")}</form><div hidden class="bar mode-controls">${btn("ChevronLeft", "Modèle précédent", 'id="prevModel"')}<span id="modelNum"></span>${btn("ChevronRight", "Modèle suivant", 'id="nextModel"')}</div><div id="results">${results(r, q)}</div>`;
}
function technical(v: V) {
  return (
    "<dl>" +
    Object.entries({
      "Spawn code": v.id,
      Origine: v.origin,
      Transmission: v.drive,
      Énergie: v.fuel,
      Places: v.seats,
      Stock: v.stock,
      Rareté: v.rarity,
      Version: v.version,
      Auteur: v.creator,
      "Validation FiveM": v.verified ? "Confirmée" : "À vérifier",
    })
      .map(([k, s]) => `<dt>${k}</dt><dd>${esc(s ?? "—")}</dd>`)
      .join("") +
    `</dl><a class="source" href="${esc(v.source)}" rel="noopener noreferrer">Source des données ↗</a>`
  );
}
function studio(v: V, configure: boolean) {
  const a = assets(v),
    cover = !a.model && !a.frames.length && heroImg[featured.indexOf(v.id)];
  return `<div class="stage" data-assets="${esc(JSON.stringify(a))}"><div id="viewport"><img id="car" src="${a.image}" alt="${full(v)}"></div>
 <div class="topbar"><select id="env" aria-label="Environnement">${options(["Studio premium", "Studio blanc", "Underground", "Désert", "Ville de nuit", "Luxe", "Garage sportif", "Atelier moto"])}</select>${btn("Maximize", "Mode photo", "data-photo")}</div>
 <div class="tools">${cover ? btn("Images", "Changer de vue", 'data-scene="' + cover + '"') : ""}${btn("Minus", "Zoom arrière", 'data-zoom="-1"')}${btn("Plus", "Zoom avant", 'data-zoom="1"')}${btn("RotateCcw", "Réinitialiser", 'id="reset"')}${a.model || a.frames.length ? btn("Orbit", "Rotation automatique", 'id="spin"') : ""}<input type="range" min="60" max="160" value="100" id="light" aria-label="Éclairage"></div></div>`;
}
function show(v: V, configure: boolean, saved: any = {}) {
  return `<div class="bar crumb"><a href="/catalogue">Catalogue</a> / <a href="/brands/${slug(v.brand)}">${esc(v.brand)}</a> / ${esc(v.name)}<span class="spacer"></span><a href="/compare">Comparateur</a></div>
 <div class="showroom">${studio(v, configure)}<div class="panel showinfo"><div class="bar">${badge(v)} ${esc(v.category)}<span class="spacer"></span>${cmp(v)}${fav(v)}</div><div class="make">${esc(v.brand)}</div><h1>${esc(v.name)}</h1>
 ${
   configure
     ? `<form id="config" data-id="${v.id}">${
         v.options
           .map(
             (k) =>
               `<label>${labels[k]}<select name="${k}">${Object.entries(
                 fields[k],
               )
                 .map(
                   ([s, n]) =>
                     `<option value="${s}" ${saved[k] === s ? "selected" : ""}>${s} · ${n ? "+" + money(n) : "inclus"}</option>`,
                 )
                 .join("")}</select></label>`,
           )
           .join("") || "<p>Configuration d’origine uniquement.</p>"
       }<p class="note">Aperçu de teinte indicatif. Options RP à confirmer avec le vendeur.</p><div class="bar"><button type="button" id="save">Enregistrer</button><button type="button" id="copy">Copier</button></div></form>`
     : stats(v) +
       '<p class="note">Indices sur 100 calculés à partir des données GTA V.</p>'
 }
 <div class="cost"><small>${v.stock ? v.stock + " en stock" : "Indisponible"} · Prix RP</small><span id="price">${price(v)}</span></div>
 <div class="bar">${!configure ? `<a class="primary" href="/configure/${v.id}">Configurer ${icon("Settings2")}</a>` : ""}
 ${mode === "Réservation RP" && v.stock ? `<a class="${configure ? "primary" : "secondary"}" id="buy" href="/checkout?id=${v.id}">Réserver ${arrow()}</a>` : ""}</div><a class="source" href="/appointments?id=${v.id}">Prendre rendez-vous →</a>
 <details><summary>Fiche technique</summary><p>${full(v)} · ${esc(v.category)} pour GTA V RP et FiveM. ${v.verified ? "Compatibilité contrôlée par la concession." : "Compatibilité à confirmer en jeu avant la vente."}</p>${technical(v)}</details></div></div>`;
}
const accountNav = (u: User) =>
  `<div class="bar tabs">${Object.entries({
    profile: "Profil",
    garage: "Garage",
    favorites: "Favoris",
    orders: "Commandes",
    appointments: "Rendez-vous",
    ...(u.role === "Client" ? {} : { admin: "Gestion" }),
  })
    .map(([k, s]) => `<a class="chip" href="/${k}">${s}</a>`)
    .join("")}</div>`;
export const date = (s: string) =>
  new Date(s).toLocaleString("fr-FR", {
    timeZone: "Europe/Paris",
    dateStyle: "short",
    timeStyle: "short",
  }) + " (Paris)";
function login() {
  return `<div class="panel narrow"><form id="auth" class="stack"><h2>Mon espace RP</h2><label>Identifiant<input name="login" required autocomplete="username" minlength="3" maxlength="32" pattern="[a-zA-Z0-9._\\-]{3,32}" placeholder="Ex. alex_75"></label><label id="rp" hidden>Nom du personnage RP<input name="rp" minlength="3" maxlength="45" placeholder="Prénom et nom"></label><label>Mot de passe<input name="password" type="password" required autocomplete="current-password" minlength="12" maxlength="128" placeholder="12 caractères minimum"></label><button class="primary">Se connecter</button><button type="button" id="register">Créer un compte</button></form></div>`;
}
const choose = (items: V[]) =>
  `<form class="bar" id="choose"><select aria-label="Choisir un véhicule">${items.map((v) => `<option value="${v.id}">${full(v)} · ${v.id}</option>`).join("")}</select><button>Ajouter</button><a class="secondary" href="/catalogue">Catalogue</a></form>`;
async function account(path: string, q: Q, u: User) {
  const nav = accountNav(u);
  if (path === "/checkout") {
    const v = list.find((x) => x.id === q.id);
    if (!v) return '<a href="/catalogue">Sélectionner un véhicule →</a>';
    const opts = Object.fromEntries(
      v.options
        .filter((k) => Object.hasOwn(fields[k], q[k]))
        .map((k) => [k, q[k]]),
    );
    const amount = total(v, opts);
    return `<div class="showroom">${studio(v, false)}<div class="panel stack"><h2>${full(v)}</h2><p>Personnage · ${esc(u.rp)}</p><dl><dt>Véhicule</dt><dd>${price(v)}</dd>${Object.entries(
      opts,
    )
      .map(
        ([k, val]) =>
          `<dt>${labels[k as keyof typeof labels]}</dt><dd>${esc(val)}</dd>`,
      )
      .join(
        "",
      )}<dt>Options</dt><dd>${money(amount - total(v))}</dd></dl><h2>Total RP · ${money(amount)}</h2><p>Le stock sera bloqué jusqu’à validation ou annulation. Aucun débit en ligne. Le paiement se fait en jeu avec le vendeur.</p>${v.stock && mode === "Réservation RP" ? `<button id="order" class="primary" data-payload="${esc(JSON.stringify({ id: v.id, expected: amount, options: opts }))}">Confirmer la réservation</button>` : "Réservation indisponible"}<a href="/configure/${v.id}">Revenir au configurateur</a></div></div>`;
  }
  return (
    nav +
    (await tx(u, async (t) => {
      if (path === "/profile")
        return `<div class="panel narrow stack"><h2>${esc(u.rp)}</h2><p>@${esc(u.login)} · ${esc(u.role)}</p><button id="motion">Animations</button><button id="logout">Se déconnecter</button></div>`;
      if (path === "/appointments")
        return `<div class="split"><form class="panel stack" id="rdv"><h2>Rencontrer un vendeur</h2><label>Objet<input name="subject" required minlength="3" maxlength="160" value="${q.id ? "Essai · " + esc(q.id) : ""}"></label><label>Créneau souhaité (heure locale)<input name="slot" required type="datetime-local"></label><button class="primary">Demander un rendez-vous</button></form><div>${(await rows(t, "select * from appointments where owner=uid() order by slot desc")).map((x) => `<div class="panel"><h3>${esc(x.subject)}</h3><p>${date(x.slot)} · ${x.state}</p></div>`).join("")}</div></div>`;
      const orders = await rows(
        t,
        "select * from orders where owner=uid() order by stamp desc",
      );
      const garage = path === "/garage";
      const items = garage
        ? orders.filter((o) => o.status === "Livrée")
        : orders;
      const configs = garage
        ? await rows(t, "select * from configs where owner=uid()")
        : [];
      return (
        (garage
          ? `<div class="panel"><h3>Collectionneur · ${items.length} livraison(s)</h3><p>${items.length >= 1 ? "Première acquisition débloquée" : "Réservez votre premier véhicule"} · Objectif de collection ${Math.min(10, items.length)} / 10</p><progress max="10" value="${items.length}"></progress></div>`
          : "") +
        (items
          .map(
            (o) =>
              `<article class="panel order"><h2>${esc(o.label)}</h2><p>${date(o.stamp)} · ${money(o.amount)} · ${esc(o.rp)}</p><h3>${esc(o.status)} ${esc(o.plate)}</h3><p>${esc(Object.values(o.options).join(" · "))}</p><small>Réf. ${o.id}</small>${steps.slice(0, 3).includes(o.status) ? `<button data-cancel="${o.id}">Annuler la réservation</button>` : ""}</article>`,
          )
          .join("") ||
          `<p class="empty">${garage ? "Les véhicules livrés apparaîtront ici." : "Aucune commande en cours."} <a href="/catalogue">Explorer le catalogue →</a></p>`) +
        (configs.length
          ? "<h2>Configurations enregistrées</h2>" +
            grid(
              list.filter((v) => configs.some((c) => c.vehicle === v.id)),
            ).replaceAll("/showroom/", "/configure/")
          : "")
      );
    }))
  );
}
export async function render(
  path: string,
  q: Q,
  base: string,
  u: User | undefined,
  preview: boolean,
) {
  const [, key, sub, extra] = path.split("/");
  const names: Q = {
    ...types,
    catalogue: "Catalogue",
    new: "Nouveautés",
    offers: "Promotions",
    brands: "Constructeurs",
    collections: "Collections",
    packs: "Packs de véhicules moddés GTA V et FiveM",
    compare: "Comparateur",
    favorites: "Favoris",
    garage: "Mon garage",
    profile: "Mon espace",
    orders: "Mes commandes",
    appointments: "Rendez-vous",
    checkout: "Réservation",
    admin: "Gestion de la concession",
  };
  const personal = ["garage", "profile", "orders", "appointments", "checkout"];
  const faves = u
    ? (
        await tx(u, (t) =>
          rows(t, "select vehicle from favorites where owner=uid()"),
        )
      ).map((x) => x.vehicle)
    : [];
  let title = Object.hasOwn(names, key) ? names[key] : "",
    content = "",
    heading = true,
    desc = "",
    status = 200,
    photo = "/sunset.webp",
    schema: any = {
      "@type": "WebSite",
      url: base + "/",
      name: "Los Santos Motors",
      inLanguage: "fr-FR",
    };
  let indexable =
    [
      "",
      "catalogue",
      "new",
      "offers",
      "brands",
      "collections",
      "packs",
      ...Object.keys(types),
      "showroom",
    ].includes(key) && Object.keys(q).every((k) => k === "page");
  let canonical = base + path;
  if (path === "/") {
    title = "Concession GTA V RP et FiveM";
    heading = false;
    content = await home();
    desc =
      "Explorez les voitures, motos et vélos de Los Santos Motors. Comparez les performances, personnalisez votre véhicule et réservez en dollars RP.";
  } else if (
    path.split("/").length === 3 &&
    sub &&
    ["showroom", "configure"].includes(key)
  ) {
    const v = list.find((v) => v.id === sub);
    if (v) {
      const config = key === "configure";
      title =
        (config ? "Configurer " : "") +
        v.brand +
        " " +
        v.name +
        " · " +
        v.id +
        " GTA RP";
      desc = `${v.brand} ${v.name}, ${v.category.toLowerCase()} dans GTA V. Retrouvez la fiche ${v.id}, le prix de ${money(total(v))} RP et les options proposées par Los Santos Motors.`;
      photo = heroImg[featured.indexOf(v.id)] || v.image!;
      schema = {
        "@type":
          v.type === "cars"
            ? "Car"
            : v.type === "motorcycles"
              ? "Motorcycle"
              : "Vehicle",
        name: v.brand + " " + v.name,
        brand: { "@type": "Brand", name: v.brand },
        model: v.name,
        image: base + photo,
        url: canonical,
        description: desc,
        identifier: v.id,
      };
      const saved =
        u && config
          ? await tx(u, (t) =>
              one(
                t,
                "select options from configs where owner=uid() and vehicle=$1",
                [v.id],
              ),
            )
          : null;
      content = show(v, config, saved?.options);
      heading = false;
    }
  } else if (
    (!sub &&
      [
        "cars",
        "motorcycles",
        "bicycles",
        "catalogue",
        "offers",
        "new",
      ].includes(key)) ||
    (key === "brands" && sub && path.split("/").length === 3)
  ) {
    if (Object.hasOwn(types, key)) q.type = key;
    if (key === "offers") q.offers = "1";
    if (key === "new") q.sort = "new";
    if (key === "brands") {
      const brand = brands().find(([k]) => slug(k) === sub)?.[0];
      title = brand || "";
      q.brand = title;
    }
    if (q.group && Object.hasOwn(collections, q.group)) title = q.group;
    if (title) {
      const r = search(list, q);
      if (r.page > 1) {
        canonical += "?page=" + r.page;
        title += " · Page " + r.page;
      }
      if (r.page <= Math.max(1, r.pages)) {
        desc = `Découvrez la sélection ${title} de Los Santos Motors pour FiveM. Comparez les performances, le prix RP et le stock de ${r.count} modèles du catalogue.`;
        content = catalogue(q, path);
        schema = {
          "@type": "ItemList",
          name: title,
          itemListElement: r.items.map((v, i) => ({
            "@type": "ListItem",
            position: i + 1,
            url: base + "/showroom/" + v.id,
          })),
        };
      }
    }
  } else if (!sub) {
    if (key === "brands")
      content =
        '<div class="grid">' +
        brands()
          .map(
            ([k, n]) =>
              `<a class="panel" href="/brands/${slug(k)}"><h3>${esc(k)}</h3><p>${n} modèles →</p></a>`,
          )
          .join("") +
        "</div>";
    if (key === "packs") {
      heading = false;
      desc =
        "Recherchez les voitures et motos de Gabz, Vanillaworks Extended, IVPack et SpiritsCreations par nom, créateur ou spawn code et consultez les sources des packs.";
      if (packNames.includes(q.pack)) {
        const size = directory.filter((v) => v.pack === q.pack).length;
        title = "Véhicules " + q.pack + " pour GTA V et FiveM";
        desc = `Retrouvez les ${size} références ${q.pack} sélectionnées par Los Santos Motors, leurs spawn codes FiveM, les crédits et les liens vers les créateurs.`;
        canonical += "?pack=" + encodeURIComponent(q.pack);
        indexable = Object.keys(q).every((k) => k === "page" || k === "pack");
      }
      content = packDirectory(q);
      if (Number(q.page) > 1 && content) {
        canonical +=
          (canonical.includes("?") ? "&" : "?") + "page=" + Number(q.page);
        title += " · Page " + Number(q.page);
      }
      schema = {
        "@type": "CollectionPage",
        name: title,
        url: canonical,
        inLanguage: "fr-FR",
        description: desc,
      };
      if (!content) heading = true;
    }
    if (key === "collections") content = groups();
    if (["favorites", "compare"].includes(key)) {
      const fav = key === "favorites",
        ids =
          fav && u ? faves : (q.ids || "").split(",").slice(0, fav ? 100 : 4);
      const vs = list.filter((v) => ids.includes(v.id));
      content =
        (fav ? "" : choose(list)) +
        (vs.length
          ? grid(vs, !fav)
          : `<div class="empty">${fav ? "Ajoutez des véhicules avec le cœur." : "Sélectionnez jusqu’à quatre véhicules à comparer."} <a href="/catalogue">Voir le catalogue →</a></div>`);
    }
    if (personal.includes(key))
      content = u ? await account(path, q, u) : login();
    if (key === "admin" && u && u.role !== "Client")
      content = await admin(u, q);
  }
  if (!content || (path.endsWith("/") && path !== "/")) {
    heading = true;
    status = 404;
    title = "Page introuvable";
    content = '<a class="primary" href="/catalogue">Retour au catalogue</a>';
    indexable = false;
  }
  const pageTitle = esc(title) + " | Los Santos Motors";
  const description = esc(
    desc ||
      title +
        " de Los Santos Motors, concession virtuelle de véhicules pour GTA V RP et FiveM. Découvrez nos modèles et préparez votre prochaine visite.",
  );
  const html = `<!doctype html><html lang="fr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${pageTitle}</title><meta name="description" content="${description}"><meta name="robots" content="${(preview && process.env.INDEX_CATALOG !== "true") || !indexable ? "noindex,nofollow" : "index,follow,max-image-preview:large"}"><link rel="canonical" href="${esc(canonical)}"><meta property="og:locale" content="fr_FR"><meta property="og:type" content="website"><meta property="og:url" content="${esc(canonical)}"><meta property="og:title" content="${pageTitle}"><meta property="og:description" content="${description}"><meta property="og:image" content="${esc(base + photo)}"><meta name="twitter:card" content="summary_large_image"><meta name="theme-color" content="#08090d"><link rel="icon" href="/mark.svg"><link rel="preload" href="/space.woff2" as="font" type="font/woff2" crossorigin><link rel="stylesheet" href="/style.css?v=2"><script type="application/ld+json">${JSON.stringify({ "@context": "https://schema.org", ...schema }).replaceAll("<", "\\u003c")}</script><script type="module" src="/client.js?v=2"></script></head><body data-user="${u?.id ?? ""}" data-likes="${esc(faves.join(","))}"><a href="#main" class="sr skip">Aller au contenu</a>${header(path, u)}<main id="main" class="${path === "/" ? "home" : "inner"}">${heading ? `<h1>${stripes}${esc(title)}</h1>` : ""}${content}</main><footer>${logo}<div><a href="/appointments">Rendez-vous</a><a href="/orders">Commandes</a><a href="/compare">Comparateur</a><button id="reduce">Animations</button></div><small>Concession virtuelle indépendante · GTA V RP / FiveM · Paiements en jeu uniquement. ${preview ? "Démo · Prix, options et stocks indicatifs." : ""} Illustrations éditoriales et aperçus FiveM. Données GTA V © Rockstar Games, via DurtyFree.</small></footer><div hidden role="status" id="toast"></div><button hidden id="exitPhoto">Fermer ×</button></body></html>`;
  return { html, status };
}
