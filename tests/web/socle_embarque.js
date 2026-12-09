// 11.7 : le site embarque le socle commun (socle.lock) sans rien changer pour le joueur : socle.js chargé et en cache hors ligne,
// version du socle = celle de socle.lock, aucun écouteur ni écran posé par le socle, couleurs des 40 thèmes identiques à celles de SMOUT.
const puppeteer = require("puppeteer-core"), fs = require("fs"), path = require("path");
const sleep = ms => new Promise(r => setTimeout(r, ms));
const SITE = process.env.SMOUT_SITE || "http://127.0.0.1:8000/?test=1&fb=http://127.0.0.1:9000/";
const res = []; const ok = (n, c, i = "") => { res.push(!!c); console.log((c ? "OK    " : "ÉCHEC ") + n + (i && !c ? "  — " + i : "")); };
const verrou = JSON.parse(fs.readFileSync(path.join(__dirname, "..", "..", "socle.lock"), "utf8"));
(async () => {
  const b = await puppeteer.launch({ executablePath: process.env.CHROME || "/usr/bin/google-chrome", headless: "new", args: ["--no-sandbox"] });
  const err = [];
  const p = await (await b.createBrowserContext()).newPage(); await p.setViewport({ width: 1280, height: 860 });
  p.on("pageerror", e => err.push(e.message)); p.on("dialog", d => d.accept());
  await p.setRequestInterception(true);
  p.on("request", r => r.url().includes("firebasedatabase.app") || r.url().includes("googleapis.com") ? r.respond({ status: 200, headers: { "Access-Control-Allow-Origin": "*" }, contentType: "application/json", body: "null" }) : r.continue());
  await p.evaluateOnNewDocument(() => { localStorage.setItem("smout_config", JSON.stringify({ pseudo: "EMBARQUE", theme: "CLASSIQUE TV" })); });
  await p.goto(SITE, { waitUntil: "networkidle0" }); await sleep(800);

  ok("socle.lock : commit complet et version", /^[0-9a-f]{40}$/.test(verrou.commit) && /^\d+\.\d+$/.test(verrou.version));
  const v = await p.evaluate(() => ({ ver: Socle.version, jeu: Socle.jeu ? { id: Socle.jeu.id } : null, th: Object.keys(Socle.THEMES).length, dom: typeof Socle.dom.h, brancher: typeof Socle.brancher, demarrer: typeof Socle.demarrer }));
  ok(`socle.js chargé : version ${verrou.version} (celle de socle.lock)`, v.ver === verrou.version, JSON.stringify(v));
  ok("le socle expose ses briques (dom, brancher, demarrer) et 40 thèmes", v.dom === "function" && v.brancher === "function" && v.demarrer === "function" && v.th === 40, JSON.stringify(v));
  ok("11.8 : SMOUT branché au socle (Socle.jeu = smout)", v.jeu && v.jeu.id === "smout", JSON.stringify(v.jeu && v.jeu.id));
  const ses = await p.evaluate(() => ({ s: JSON.parse(localStorage.getItem("socle_session") || "{}"), c: JSON.parse(localStorage.getItem("smout_config") || "{}") }));
  ok("11.8 : pseudo de smout_config importé dans la session du socle, puis retiré de smout_config", ses.s.pseudo === "EMBARQUE" && !("pseudo" in ses.c) && ses.c.theme === "CLASSIQUE TV", JSON.stringify(ses));
  ok("le jeu s'affiche toujours (accueil de SMOUT)", await p.evaluate(() => /SMOUT/.test(document.getElementById("app").textContent) && !!document.querySelector(".page")));
  // le socle ne pose ni écouteur de retour ni entrée d'historique : un seul retour du téléphone, celui de SMOUT
  const h = await p.evaluate(() => ({ n: history.length, etat: history.state }));
  ok("historique : le socle n'a posé aucune entrée (état de SMOUT seulement)", h.etat === null || (h.etat && h.etat.socle === undefined), JSON.stringify(h));
  await p.mouse.click(300, 400); await sleep(200);
  ok("après un clic : toujours aucun état « socle » dans l'historique", await p.evaluate(() => !(history.state && history.state.socle)));
  ok("aucun style du socle chargé (socle.css pas encore utilisé)", await p.evaluate(() => ![...document.styleSheets].some(s => /socle/.test(s.href || ""))));
  // couleurs : les 40 thèmes donnent les mêmes couleurs avec le code du socle et avec celui de SMOUT
  const diff = await p.evaluate(() => {
    const mal = [];
    for (const n of Object.keys(THEMES)) {
      const a = calculerPalette(THEMES[n]), b = Socle.couleurs.calculerPalette(Socle.THEMES[n]);
      const ks = new Set([...Object.keys(a), ...Object.keys(b)]);
      for (const k of ks) if (typeof a[k] === "string" && a[k].toLowerCase() !== String(b[k]).toLowerCase()) mal.push(n + "." + k + ": " + a[k] + " ≠ " + b[k]);
    }
    return mal.slice(0, 8);
  });
  ok("palettes des 40 thèmes identiques (SMOUT et socle)", diff.length === 0, diff.join(" ; "));
  // le thème enregistré n'a pas bougé
  ok("réglages : thème de smout_config intact, pseudo dans la session du socle", await p.evaluate(() => { const c = JSON.parse(localStorage.smout_config); return c.theme === "CLASSIQUE TV" && Socle.pseudo() === "EMBARQUE"; }));
  // hors ligne : socle.js est dans le cache du service worker
  await p.evaluate(async () => { const r = await navigator.serviceWorker.ready; return r.active && r.active.state; });
  await sleep(1500);
  const cache = await p.evaluate(async () => { const noms = await caches.keys(); for (const n of noms) { const c = await caches.open(n); if (await c.match("socle/socle.js", { ignoreSearch: true })) return n; } return null; });
  ok("appli installable : socle.js mis en cache par le service worker", !!cache, String(cache));
  ok("aucune erreur JavaScript", !err.length, err.join(" | "));
  await b.close(); console.log(`${res.filter(Boolean).length}/${res.length} conformes`); process.exit(res.every(Boolean) ? 0 : 1);
})();
