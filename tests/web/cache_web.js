// 11.27 : le jeu s'ouvre toujours sans connexion après une mise à jour, et ne touche pas aux fichiers d'un autre jeu de la même adresse (RÉMOMY).
// Le site testé est recopié en mémoire et servi sur un port à part, sans cache du navigateur : une version suivante peut y être « publiée ».
const puppeteer = require("puppeteer-core"), http = require("http");
const sleep = ms => new Promise(r => setTimeout(r, ms));
const SITE = (process.env.SMOUT_SITE || "http://127.0.0.1:8000/").split("?")[0];
const res = []; const ok = (n, c, i = "") => { res.push(!!c); console.log((c ? "OK    " : "ÉCHEC ") + n + (i !== "" ? "  — " + i : "")); };
const TYPES = { html: "text/html", js: "text/javascript", css: "text/css", json: "application/json", webmanifest: "application/manifest+json", txt: "text/plain", png: "image/png" };
async function serveur() {
  const lire = async f => Buffer.from(await (await fetch(SITE + f)).arrayBuffer()), sw = String(await lire("sw.js")), noms = JSON.parse(sw.match(/const FICHIERS = (\[.*?\]);/s)[1]).filter(f => f !== "./");
  const f = { "sw.js": Buffer.from(sw), "version.json": await lire("version.json"), "index.html": await lire("") }; await Promise.all(noms.map(async n => { f[n] = await lire(n); }));
  const v0 = JSON.parse(String(f["version.json"])).version; let v = v0;
  const o = { coupe: false }, s = http.createServer((q, r) => { if (o.coupe) return q.socket.destroy();  // vraie coupure : « hors ligne » simulé ne concerne pas le service worker
    const n = decodeURIComponent(q.url.split("?")[0].slice(1)) || "index.html"; const c = f[n]; r.writeHead(c ? 200 : 404, { "Content-Type": TYPES[n.split(".").pop()] || "application/octet-stream", "Cache-Control": "no-store" }); r.end(c || "absent"); });
  await new Promise(r => s.listen(0, "127.0.0.1", r));
  return Object.assign(o, { url: `http://127.0.0.1:${s.address().port}/?test=1`, v0, publier(n) { for (const x of ["donnees.js", "sw.js", "index.html", "version.json"]) f[x] = Buffer.from(String(f[x]).replaceAll(v, n)); v = n; }, fermer: () => s.close() });
}
(async () => {
  const b = await puppeteer.launch({ executablePath: process.env.CHROME || "/usr/bin/google-chrome", headless: "new", args: ["--no-sandbox"] }), err = [], ev = (p, f, ...a) => p.evaluate(f, ...a);
  const attendre = async (p, f, t = 12000, ...a) => { const fin = Date.now() + t; while (Date.now() < fin) { try { if (await ev(p, f, ...a)) return true; } catch (e) {} await sleep(100); } return false; };
  const visite = async s => { const p = await (await b.createBrowserContext()).newPage(); await p.setViewport({ width: 390, height: 844 }); p.on("pageerror", e => err.push(e.message)); await p.goto(s.url, { waitUntil: "networkidle2" }); await attendre(p, async () => !!(await navigator.serviceWorker.ready).active && !!navigator.serviceWorker.controller); return p; };
  const nb = p => ev(p, async () => { const o = {}; for (const k of await caches.keys()) o[k] = (await (await caches.open(k)).keys()).length; return JSON.stringify(o); });
  const autreJeu = p => ev(p, async () => { const c = await caches.open("remomy-2.4-abc"); await c.put("/REMOMY/remomy.js", new Response("x")); }), resteAutre = p => ev(p, async () => !!(await caches.match("/REMOMY/remomy.js")));
  const horsLigne = async (p, s, v) => { s.coupe = true; await p.setOfflineMode(true); await p.reload({ waitUntil: "domcontentloaded" }).catch(() => {}); const r = await attendre(p, v => typeof VERSION_APP !== "undefined" && VERSION_APP === v && enAccueil, 5000, v) && !!(await ev(p, () => { solo("libre"); return true; })) && await attendre(p, () => !!document.querySelector(".clavier"), 5000); await p.setOfflineMode(false); s.coupe = false; await ev(p, () => { accueil(); }).catch(() => {}); return r; };
  const essais = {
    async bouton() {  // fenêtre « Version obsolète » → « Mettre à jour »
      const s = await serveur(), p = await visite(s); ok("première visite : le jeu s'ouvre ensuite sans connexion", await horsLigne(p, s, s.v0)); await p.goto(s.url, { waitUntil: "networkidle2" }); await autreJeu(p);
      s.publier("99.1"); await ev(p, () => { MiseAJour.verifier(); }); await attendre(p, () => /99\.1/.test(document.querySelector(".voile:not(.cache)")?.textContent || "")); await ev(p, () => document.querySelector(".voile:not(.cache) .dlg-oui").click()).catch(() => {});
      ok("« Mettre à jour » : la nouvelle version est chargée", await attendre(p, () => VERSION_APP === "99.1" && enAccueil)); await sleep(1500); ok("puis elle s'ouvre sans connexion", await horsLigne(p, s, "99.1"), await nb(p)); ok("les fichiers de l'autre jeu sont toujours là", await resteAutre(p)); s.fermer();
    },
    async seule() {  // mise à jour en arrière-plan, sans rien toucher
      const s = await serveur(), p = await visite(s); await autreJeu(p); s.publier("99.2"); await p.goto(s.url, { waitUntil: "networkidle2" }); ok("mise à jour en arrière-plan : la nouvelle version arrive toute seule", await attendre(p, () => VERSION_APP === "99.2" && enAccueil)); await sleep(1500);
      ok("elle s'ouvre sans connexion, et l'autre jeu garde ses fichiers", (await horsLigne(p, s, "99.2")) && await resteAutre(p), await nb(p)); ok("un seul cache de SMOUT (l'ancien est retiré)", (await ev(p, async () => (await caches.keys()).filter(k => k.startsWith("smout-")).length)) === 1); s.fermer();
    },
    async vide() {  // tout effacé (autre jeu mis à jour, navigateur à court de place)
      const s = await serveur(), p = await visite(s); await ev(p, async () => { for (const k of await caches.keys()) await caches.delete(k); }); await p.goto(s.url, { waitUntil: "networkidle2" }); await sleep(1500);
      ok("cache effacé par ailleurs : refait à l'ouverture suivante, le jeu s'ouvre de nouveau sans connexion", await horsLigne(p, s, s.v0), await nb(p)); s.fermer();
    },
  };
  await Promise.all(Object.keys(essais).map(n => essais[n]().catch(e => ok(n + " : essai interrompu", false, e.message))));
  ok("aucune erreur JavaScript", !err.length, err.join(" | "));
  console.log(`${res.filter(Boolean).length}/${res.length} conformes`); await b.close(); process.exit(res.every(Boolean) ? 0 : 1);
})().catch(e => { console.log("EXCEPTION", e); process.exit(1); });
