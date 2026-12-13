export function setup(api, toast) {
  const $ = (s) => document.querySelector(s);
  const values = (f) => Object.fromEntries(new FormData(f));
  const inv = $("#inventory");
  for (const form of document.querySelectorAll("[data-post]"))
    form.onsubmit = async (e) => {
      e.preventDefault();
      const b = values(form),
        route = form.dataset.post;
      if (route === "bulk") {
        b.archive = !!b.archive;
        b.percent = Number(b.percent);
      }
      if ("rate" in b) b.rate = Number(b.rate);
      if (!confirm("Confirmer cette opération ?")) return;
      const r = await api("admin/" + route, b);
      if (r.n !== undefined) alert(r.n + " modèles mis à jour");
      location.reload();
    };
  for (const form of document.querySelectorAll("[data-upload]"))
    form.onsubmit = async (e) => {
      e.preventDefault();
      const pic = form.dataset.upload === "image";
      const r = await api(
        "admin/" + (pic ? "image/" + inv.value : "imports"),
        new FormData(form),
      );
      if (pic) location.reload();
      else
        $("output").textContent =
          r.added +
          " brouillon(s) ajouté(s), " +
          r.ignored +
          " entrée(s) exclue(s) ou en doublon. " +
          r.examples.join(", ");
    };
  if (!inv) return;
  const editor = $("#editor");
  const manager = editor.dataset.rank === "2";
  async function edit(create, copy) {
    const v =
      create && !copy
        ? {
            id: "",
            brand: "",
            name: "",
            price: 0,
            stock: 0,
            discount: 0,
            category: "Sportive",
            type: "cars",
            pack: "",
            version: "",
            creator: "",
            license: "En attente",
            source: "",
            options: [],
            stats: [null, null, null, null],
          }
        : await api("admin/vehicles/" + inv.value, undefined, "GET");
    const original = v.id;
    if (copy) {
      v.id = "";
      v.published = false;
      v.verified = false;
    }
    const grid = editor.querySelector(".formgrid");
    grid.replaceChildren();
    const keys = {
      price: "Prix",
      stock: "Stock",
      discount: "Remise (%)",
      ...(manager
        ? {}
        : {
            id: "Spawn code",
            brand: "Constructeur",
            name: "Nom",
            category: "Catégorie",
            pack: "Pack",
            creator: "Auteur",
            source: "Source HTTPS",
            version: "Version",
            license: "Droits et conditions",
            ...(!create
              ? {
                  verified: "Licence et compatibilité vérifiées",
                  published: "Publié",
                }
              : {}),
          }),
    };
    for (const [k, l] of Object.entries(keys)) {
      const label = document.createElement("label"),
        input = document.createElement("input");
      label.textContent = l;
      input.name = k;
      input.type = ["price", "stock", "discount"].includes(k)
        ? "number"
        : ["verified", "published"].includes(k)
          ? "checkbox"
          : "text";
      if (input.type === "checkbox") input.checked = v[k];
      else {
        input.value = v[k] ?? "";
        input.required = true;
      }
      if (k === "id" && !create) input.readOnly = true;
      label.append(input);
      grid.append(label);
      delete v[k];
    }
    editor.elements.details.value = JSON.stringify(v, null, 2);
    editor.hidden = false;
    editor.onsubmit = async (e) => {
      e.preventDefault();
      const b = values(editor);
      const rest = manager ? {} : JSON.parse(b.details);
      delete b.details;
      for (const k of ["price", "stock", "discount"]) b[k] = Number(b[k]);
      if (!create && !manager)
        for (const k of ["published", "verified"]) b[k] = !!b[k];
      await api(
        "admin/vehicles" + (create ? "" : "/" + original),
        { ...rest, ...b },
        create ? "POST" : "PATCH",
      );
      toast("Modèle enregistré");
      setTimeout(() => location.reload(), 600);
    };
  }
  const inventoryOptions = Array.from(inv.options);
  $("#packFilter").onchange = (e) => {
    const pack = e.target.value;
    inv.replaceChildren(
      ...inventoryOptions.filter(
        (option) => !pack || option.dataset.pack === pack,
      ),
    );
    inv.selectedIndex = 0;
    editor.hidden = true;
  };
  inv.onchange = () => (editor.hidden = true);
  $("#edit").onclick = () => edit(false, false);
  if (!manager) {
    $("#duplicate").onclick = () => edit(true, true);
    $("#create").onclick = () => edit(true, false);
  }
}
