const $ = (s) => document.querySelector(s),
  $$ = (s) => [...document.querySelectorAll(s)];
const on = (s, e, f) => $(s)?.addEventListener(e, f);
const click = (s, f) => on(s, "click", f);
const user = document.body.dataset.user,
  path = location.pathname,
  params = new URLSearchParams(location.search);
let timer;
function toast(s, url) {
  const el = $("#toast");
  el.textContent = s;
  if (url) {
    const a = document.createElement("a");
    a.textContent = " Voir →";
    a.href = url;
    el.append(a);
  }
  el.hidden = false;
  clearTimeout(timer);
  timer = setTimeout(() => (el.hidden = true), 3400);
}
async function api(url, body, method = "POST", signal) {
  const file = body instanceof FormData;
  const r = await fetch("/api/" + url, {
    method,
    signal,
    headers: {
      "X-LSM": "1",
      ...(file ? {} : { "Content-Type": "application/json" }),
    },
    body: file ? body : JSON.stringify(body),
  });
  const data = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(data.error || "Opération impossible.");
  return data;
}
window.addEventListener("unhandledrejection", (e) => {
  if (e.reason.name !== "AbortError")
    toast(e.reason.message || "Service indisponible");
});
const data = (form) => Object.fromEntries(new FormData(form));
const local = (key, defaultValue = "") => {
  try {
    return localStorage.getItem("lsm." + key) ?? defaultValue;
  } catch {
    return defaultValue;
  }
};
const put = (key, value) => {
  try {
    localStorage.setItem("lsm." + key, value);
  } catch {}
};
const fmt = (n) => n.toLocaleString("fr-FR") + " $";
const here = () => path + location.search;
function gotoProfile() {
  location.href = "/profile?next=" + encodeURIComponent(here());
}
function toggle(button, target, cls) {
  click(button, () => {
    const el = $(target);
    if (cls) el.classList.toggle(cls);
    else el.hidden = !el.hidden;
    $(button).setAttribute(
      "aria-expanded",
      cls ? el.classList.contains(cls) : !el.hidden,
    );
  });
}
toggle("#open-cat", ".drop");
toggle("#menu", "nav", "open");
toggle("#filterToggle", "#extra");
document.addEventListener("click", (e) => {
  if (!e.target.closest(".navitem")) {
    $(".drop").hidden = true;
    $("#open-cat").setAttribute("aria-expanded", "false");
  }
  if (!e.target.closest("header")) {
    $("nav").classList.remove("open");
    $("#menu").setAttribute("aria-expanded", "false");
  }
});
click("#find", () => {
  $("#searchBox").showModal();
  $("#searchBox input").focus();
});
click("#searchBox", (e) => {
  if (e.target === $("#searchBox")) $("#searchBox").close();
});
function motion() {
  const off =
    local("motion") === "0" ||
    matchMedia("(prefers-reduced-motion: reduce)").matches;
  document.body.classList.toggle("still", off);
  for (const el of $$("#motion,#reduce"))
    el.textContent = off ? "Animations désactivées" : "Animations activées";
}
motion();
for (const el of $$("#motion,#reduce"))
  el.onclick = () => {
    put("motion", document.body.classList.contains("still") ? "1" : "0");
    motion();
    if (matchMedia("(prefers-reduced-motion: reduce)").matches)
      toast("Réduction des animations activée sur votre appareil.");
  };
let slide = 0;
const slides = $$(".slide");
function move(n) {
  slide = (n + slides.length) % slides.length;
  slides.forEach((s, i) => (s.hidden = slide !== i));
  $$("[data-index]").forEach((el, i) => el.classList.toggle("on", i === slide));
  $("#num").textContent = "0" + (slide + 1);
}
if (slides.length) {
  const skip = () => $("#hero").classList.remove("intro");
  if (!local("intro") && !document.body.classList.contains("still")) {
    $("#hero").classList.add("intro");
    setTimeout(skip, 1800);
    put("intro", "done");
  }
  click("#skip", skip);
  $$("[data-move]").forEach(
    (b) => (b.onclick = () => move(slide + Number(b.dataset.move))),
  );
  $$("[data-index]").forEach((b) => (b.onclick = () => move(+b.dataset.index)));
  let start = 0;
  on("#hero", "touchstart", (e) => (start = e.touches[0].clientX));
  on("#hero", "touchend", (e) => {
    const d = start - e.changedTouches[0].clientX;
    if (Math.abs(d) > 70) move(slide + Math.sign(d));
  });
  let ctx;
  click("#audio", async () => {
    if (!ctx) {
      ctx = new AudioContext();
      const mix = ctx.createGain();
      mix.gain.value = 0.032;
      mix.connect(ctx.destination);
      for (const [i, hz] of [
        55, 82.4, 110, 164.81, 220, 246.94, 329.63,
      ].entries()) {
        const wave = ctx.createOscillator(),
          gain = ctx.createGain(),
          lfo = ctx.createOscillator(),
          depth = ctx.createGain();
        lfo.frequency.value = 0.07 + i * 0.022;
        depth.gain.value = 0.32;
        gain.gain.value = 0.35;
        lfo.connect(depth);
        depth.connect(gain.gain);
        wave.frequency.value = hz;
        wave.connect(gain);
        gain.connect(mix);
        wave.start();
        lfo.start();
      }
    } else if (ctx.state === "running") await ctx.suspend();
    else await ctx.resume();
    const playing = ctx.state === "running";
    $("#audio").setAttribute("aria-pressed", String(playing));
    $("#audio span").textContent = playing ? "Son activé" : "Son désactivé";
    $("#audio svg").innerHTML = playing
      ? '<path d="M11 5 6 9H3v6h3l5 4zm5 4a5 5 0 0 1 0 6m3-9a9 9 0 0 1 0 12"/>'
      : '<path d="M11 5 6 9H3v6h3l5 4zm5 5 5 5m0-5-5 5"/>';
  });
}
click("[data-photo]", () => {
  ($(".stage") || $("#hero")).classList.add("photo");
  $("#exitPhoto").hidden = false;
  $("#exitPhoto").focus();
});
click("#exitPhoto", () => {
  $(".photo")?.classList.remove("photo");
  $("#exitPhoto").hidden = true;
});
const ids = (s) => s.split(",").filter((x) => /^[a-z0-9_]{1,48}$/.test(x));
let likes = ids(user ? document.body.dataset.likes : local("likes")),
  compare = ids(local("compare"));
function syncLinks() {
  for (const b of $$("[data-fav],[data-compare]")) {
    const fav = b.dataset.fav,
      on = fav ? likes.includes(fav) : compare.includes(b.dataset.compare);
    b.classList.toggle("on", on);
    b.setAttribute("aria-pressed", String(on));
    b.title = fav
      ? on
        ? "Retirer des favoris"
        : "Ajouter aux favoris"
      : on
        ? "Retirer du comparateur"
        : "Comparer";
    b.setAttribute("aria-label", b.title);
  }
  $("#dot").hidden = !likes.length;
  for (const a of $$('a[href^="/compare"]'))
    a.href = "/compare" + (compare.length ? "?ids=" + compare.join(",") : "");
  if (!user)
    $('a[aria-label="Favoris"]').href =
      "/favorites" + (likes.length ? "?ids=" + likes.join(",") : "");
}
if (path === "/compare" && params.has("ids"))
  compare = ids(params.get("ids")).slice(0, 4);
function reloadGroup() {
  const query =
    path === "/favorites" && !user ? likes : path === "/compare" ? compare : [];
  location.replace(path + (query.length ? "?ids=" + query.join(",") : ""));
}
if (
  !params.has("ids") &&
  ((path === "/compare" && compare.length) ||
    (path === "/favorites" && !user && likes.length))
)
  reloadGroup();
syncLinks();
function compareToggle(id, adding = false) {
  if (!compare.includes(id) && compare.length >= 4)
    return toast("Quatre véhicules maximum. Retirez un modèle pour continuer.");
  if (adding && compare.includes(id)) return toast("Déjà dans le comparateur.");
  compare = compare.includes(id)
    ? compare.filter((s) => s !== id)
    : [...compare, id];
  put("compare", compare.join(","));
  syncLinks();
  if (path === "/compare") reloadGroup();
  else
    toast(
      compare.includes(id) ? "Ajouté au comparateur" : "Retiré du comparateur",
      compare.length ? "/compare?ids=" + compare.join(",") : null,
    );
}
on("#choose", "submit", (e) => {
  e.preventDefault();
  compareToggle($("#choose select").value, true);
});
document.addEventListener("click", async (e) => {
  const b = e.target.closest("[data-fav],[data-compare]");
  if (!b) return;
  if (b.dataset.compare) return compareToggle(b.dataset.compare);
  const id = b.dataset.fav,
    active = !likes.includes(id);
  b.disabled = true;
  try {
    if (user) await api("favorites", { id, active });
    likes = active ? [...likes, id] : likes.filter((s) => s !== id);
    if (!user) put("likes", likes.join(","));
    syncLinks();
    if (path === "/favorites") reloadGroup();
    else toast(active ? "Ajouté aux favoris" : "Retiré des favoris");
  } finally {
    b.disabled = false;
  }
});
let focus = -1;
function modelNumber() {
  if ($("#modelNum"))
    $("#modelNum").textContent =
      focus + 1 + " / " + $$("#results .card").length;
}
click("#prevModel", () => highlight(focus - 1));
click("#nextModel", () => highlight(focus + 1));
function highlight(i) {
  const all = $$("#results .card");
  if (!all.length) return;
  focus = (i + all.length) % all.length;
  all.forEach((e, j) => e.classList.toggle("focus", j === focus));
  modelNumber();
  all[focus].scrollIntoView({ block: "nearest", inline: "nearest" });
}
if ($("#filters")) {
  let ctrl, delay;
  function layout(n) {
    $("#results").dataset.mode = n;
    $$("[data-layout]").forEach((b) =>
      b.classList.toggle("on", b.dataset.layout === n),
    );
    $(".mode-controls").hidden = n !== "3" || !$("#results .card");
    $$("#results .card").forEach((e) => e.classList.remove("focus"));
    if (n === "3") {
      focus = 0;
      $("#results .card")?.classList.add("focus");
      modelNumber();
    }
  }
  layout(local("layout", "0"));
  $$("[data-layout]").forEach(
    (b) =>
      (b.onclick = () => {
        put("layout", b.dataset.layout);
        layout(b.dataset.layout);
      }),
  );
  on("#filters", "submit", (e) => e.preventDefault());
  on("#filters", "input", () => {
    clearTimeout(delay);
    ctrl?.abort();
    ctrl = new AbortController();
    delay = setTimeout(async () => {
      const q = new URLSearchParams(new FormData($("#filters")));
      for (const [k, s] of [...q]) if (!s) q.delete(k);
      const r = await api(
        "vehicles?html=1&" + q,
        undefined,
        "GET",
        ctrl.signal,
      );
      history.replaceState(null, "", path + "?" + q);
      $("#results").innerHTML = r.html;
      $("#count").textContent = r.count + " modèles";
      focus = -1;
      layout(local("layout", "0"));
      syncLinks();
    }, 140);
  });
}
document.addEventListener("keydown", (e) => {
  if (e.ctrlKey || e.altKey || e.metaKey || $("dialog[open]")) return;
  if (e.key === "Escape") {
    if ($(".photo")) return $("#exitPhoto").click();
    if (!$(".drop").hidden) return $("#open-cat").click();
    if ($("nav.open")) return $("#menu").click();
    if (e.target.matches("input,textarea,select")) return e.target.blur();
    if (path !== "/")
      location.href = path.startsWith("/configure/")
        ? path.replace("/configure/", "/showroom/")
        : path.startsWith("/showroom/")
          ? "/catalogue"
          : "/";
    return;
  }
  if (
    e.target.matches("input,textarea,select,summary") ||
    (e.key === "Enter" && e.target.matches("button,a"))
  )
    return;
  const d = { ArrowRight: 1, ArrowLeft: -1 }[e.key];
  if (d && slides.length) move(slide + d);
  if (d && $("#filters")) highlight(focus < 0 ? 0 : focus + d);
  if (e.key === "Enter")
    (
      $(".slide:not([hidden]) a.primary") ||
      $("#results .focus a") ||
      $("#results .card a")
    )?.click();
  if (
    ["q", "e"].includes(e.key.toLowerCase()) &&
    ($("#filters") || slides.length)
  ) {
    const urls = ["/catalogue", "/cars", "/motorcycles", "/bicycles"];
    location.href =
      urls[
        (Math.max(0, urls.indexOf(path)) +
          (e.key.toLowerCase() === "q" ? 3 : 1)) %
          4
      ];
  }
});
if ($(".stage")) {
  const stage = $(".stage"),
    asset = JSON.parse(stage.dataset.assets),
    view = $("#viewport"),
    img = $("#car");
  let zoom = 1,
    x = 0,
    y = 0,
    frame = 0,
    last,
    spin = false,
    engine;
  function position() {
    if (engine) return engine.zoom(zoom);
    img.style.transform =
      "translate(" + x + "px," + y + "px) scale(" + zoom + ")";
    if (asset.frames.length) img.src = asset.frames[frame];
  }
  function scale(delta) {
    zoom = Math.min(3, Math.max(0.65, zoom + delta));
    position();
  }
  function rotate(n) {
    frame = (frame + n + asset.frames.length) % asset.frames.length;
    position();
  }
  if (asset.frames.length) position();
  if (asset.model) {
    try {
      engine = await (await import("/engine.js")).boot(view, asset.model);
      img.hidden = true;
    } catch {
      toast("Vue 3D indisponible. Affichage photo.");
    }
  }
  view.onwheel = (e) => {
    e.preventDefault();
    scale(-0.1 * Math.sign(e.deltaY));
  };
  view.onpointerdown = (e) => {
    if (engine) return;
    last = [e.clientX, e.clientY];
    view.setPointerCapture(e.pointerId);
  };
  view.onpointerup = view.onpointercancel = () => (last = null);
  view.onpointermove = (e) => {
    if (!last || engine) return;
    const dx = e.clientX - last[0];
    if (asset.frames.length) {
      if (Math.abs(dx) < 9) return;
      rotate(Math.sign(dx));
    } else {
      x = Math.min(
        view.clientWidth * 0.4,
        Math.max(-view.clientWidth * 0.4, x + dx),
      );
      y = Math.min(
        view.clientHeight * 0.4,
        Math.max(-view.clientHeight * 0.4, y + e.clientY - last[1]),
      );
      position();
    }
    last = [e.clientX, e.clientY];
  };
  $$("[data-zoom]").forEach(
    (b) => (b.onclick = () => scale(Number(b.dataset.zoom) * 0.2)),
  );
  click("#reset", () => {
    x = y = frame = 0;
    zoom = 1;
    engine?.reset();
    img.src = asset.image;
    position();
  });
  click("[data-scene]", (e) => {
    img.src =
      img.getAttribute("src") === asset.image
        ? e.currentTarget.dataset.scene
        : asset.image;
  });
  click("#spin", () => {
    spin = !spin;
    $("#spin").classList.toggle("on", spin);
    engine?.spin(spin);
  });
  if (asset.frames.length)
    setInterval(() => {
      if (spin && !engine) rotate(1);
    }, 130);
  on(
    "#light",
    "input",
    (e) => (view.style.filter = "brightness(" + e.target.value + "%)"),
  );
  on(
    "#env",
    "change",
    (e) =>
      (stage.style.background = [
        "",
        "linear-gradient(#eef2fa,#aab0bd)",
        "radial-gradient(#9b377a,#301451,#11131d)",
        "linear-gradient(#b7dbf7,#dcab7b 55%,#5e3b2a)",
        "linear-gradient(#020711,#275597 52%,#090b0f)",
        "linear-gradient(#1b1511,#b29365,#23190d)",
        "repeating-linear-gradient(130deg,#171923 0 50px,#242938 50px 90px)",
        "radial-gradient(#92462b,#19100e)",
      ][e.target.selectedIndex]),
  );
}
if ($("#config")) {
  const form = $("#config"),
    id = form.dataset.id;
  let seq = 0;
  async function quote() {
    const now = ++seq,
      opts = data(form);
    if ($("#buy")) $("#buy").removeAttribute("href");
    const colors = {
      "Bleu saphir": "#2472ff",
      "Rouge course": "#ed2640",
      "Blanc polaire": "#eeeeee",
      "Noir obsidienne": "#141619",
      "Or solaire": "#f1b738",
    };
    const img = $("#car");
    const color = colors[opts.paint];
    img.style.filter =
      "drop-shadow(0 26px 18px #000b) " +
      (color ? "grayscale(1) brightness(1.7)" : "") +
      (opts.finish === "Mate"
        ? " contrast(.78)"
        : opts.finish === "Nacrée"
          ? " brightness(1.17)"
          : "");
    if (color && !img.hidden) {
      const canvas = document.createElement("canvas"),
        source = new Image();
      source.src = JSON.parse($(".stage").dataset.assets).image;
      await source.decode();
      if (now !== seq) return;
      canvas.width = source.naturalWidth;
      canvas.height = source.naturalHeight;
      const c = canvas.getContext("2d");
      c.drawImage(source, 0, 0);
      const pixels = c.getImageData(0, 0, canvas.width, canvas.height),
        p = pixels.data;
      const rgb = color
        .slice(1)
        .match(/../g)
        .map((s) => parseInt(s, 16));
      for (let i = 0; i < p.length; i += 4) {
        const l = (p[i] + p[i + 1] + p[i + 2]) / 3;
        if (l < 28 || l > 235) continue;
        for (let j = 0; j < 3; j++)
          p[i + j] = rgb[j] * Math.min(1, l / 125) + Math.max(0, l - 125) * 1.5;
      }
      c.putImageData(pixels, 0, 0);
      img.src = canvas.toDataURL("image/webp", 0.9);
      img.style.filter = img.style.filter.replace(
        "grayscale(1) brightness(1.7)",
        "",
      );
    } else img.src = JSON.parse($(".stage").dataset.assets).image;
    const result = await api("quotes", { id, options: opts });
    if (now !== seq) return;
    $("#price").textContent = fmt(result.total);
    if ($("#buy"))
      $("#buy").href = "/checkout?" + new URLSearchParams({ id, ...opts });
  }
  const draft = JSON.parse(sessionStorage.getItem("config-" + id) || "null");
  if (draft) {
    for (const [k, v] of Object.entries(draft))
      if (form.elements.namedItem(k)) form.elements.namedItem(k).value = v;
    sessionStorage.removeItem("config-" + id);
  }
  form.onchange = quote;
  quote();
  click("#save", async () => {
    if (!user) {
      sessionStorage.setItem("config-" + id, JSON.stringify(data(form)));
      return gotoProfile();
    }
    await api("configurations", { id, options: data(form) });
    toast("Configuration enregistrée dans le garage");
  });
  click("#copy", async () => {
    const text = [
      $("h1").textContent,
      ...Object.values(data(form)),
      $("#price").textContent,
    ].join(" · ");
    try {
      await navigator.clipboard.writeText(text);
      toast("Configuration copiée");
    } catch {
      prompt("Copiez cette configuration", text);
    }
  });
}
click("#order", async (e) => {
  const b = e.currentTarget;
  b.disabled = true;
  try {
    await api("orders", {
      ...JSON.parse(b.dataset.payload),
      request: crypto.randomUUID(),
    });
    location.href = "/orders";
  } catch (err) {
    b.disabled = false;
    throw err;
  }
});
$$("[data-cancel]").forEach(
  (b) =>
    (b.onclick = async () => {
      if (confirm("Annuler cette réservation et libérer le stock ?")) {
        await api("orders/" + b.dataset.cancel + "/cancel", {});
        location.reload();
      }
    }),
);
click("#register", () => {
  const show = $("#rp").hidden;
  $("#rp").hidden = !show;
  $("#rp input").required = show;
  $("#auth .primary").textContent = show ? "Créer mon compte" : "Se connecter";
  $("#register").textContent = show ? "J’ai déjà un compte" : "Créer un compte";
  $("#auth [name=password]").autocomplete = show
    ? "new-password"
    : "current-password";
});
on("#auth", "submit", async (e) => {
  e.preventDefault();
  await api($("#rp").hidden ? "login" : "register", data(e.target));
  for (const id of likes.slice(0, 60))
    await api("favorites", { id, active: true }).catch(() => {});
  put("likes", "");
  const next = params.get("next");
  location.href =
    next &&
    /^\/(?:configure\/[a-z0-9_]+|checkout|garage|orders|appointments)(?:\?[^\\]*)?$/.test(
      next,
    )
      ? next
      : next === "admin"
        ? "/admin"
        : here();
});
click("#logout", async () => {
  await api("logout", {});
  location.href = "/";
});
on("#rdv", "submit", async (e) => {
  e.preventDefault();
  const obj = data(e.target);
  obj.slot = new Date(obj.slot).toISOString();
  await api("appointments", obj);
  location.reload();
});
if (path === "/admin") import("/admin.js?v=2").then((m) => m.setup(api, toast));
