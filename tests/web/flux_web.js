// 11.1 : flux temps réel du salon (EventSource) : les changements arrivent aussitôt, sans relire le salon en boucle ;
// relecture classique en secours si le flux est coupé ; flux fermé en quittant le salon.
const puppeteer = require("puppeteer-core");
const sleep = ms => new Promise(r => setTimeout(r, ms));
const BASE = "http://127.0.0.1:9000", SITE = process.env.SMOUT_SITE || "http://127.0.0.1:8000/?test=1&fb=http://127.0.0.1:9000/";
const res = []; const ok = (n, c, i = "") => { res.push(!!c); console.log((c ? "OK    " : "ÉCHEC ") + n + (i && !c ? "  — " + i : "")); };
const db = async () => (await (await fetch(BASE + "/__admin.json")).json()) || {};
(async () => {
  const b = await puppeteer.launch({ executablePath: process.env.CHROME || "/usr/bin/google-chrome", headless: "new", args: ["--no-sandbox"] });
  const err = [];
  async function joueur(nom) {
    const p = await (await b.createBrowserContext()).newPage(); await p.setViewport({ width: 1280, height: 860 });
    p.on("pageerror", e => err.push(nom + ": " + e.message)); p.on("dialog", d => d.accept());
    await p.evaluateOnNewDocument(() => { window.SMOUT_FLUX_URL = "http://127.0.0.1:9000/"; }); await p.setRequestInterception(true);  // 11.1 : flux temps réel vers le faux serveur
    p.on("request", async r => { const u = r.url(); let c = null;
      if (u.includes("firebasedatabase.app")) c = BASE + "/" + u.split(".app/")[1]; else if (u.includes("securetoken")) c = BASE + "/token"; else if (u.includes("identitytoolkit")) c = BASE + "/signup";
      if (!c) return r.continue();
      if (r.method() === "OPTIONS") return r.respond({ status: 204, headers: { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Methods": "*", "Access-Control-Allow-Headers": "*" } });
      const x = await fetch(c, { method: r.method(), body: r.postData(), headers: { "Content-Type": r.headers()["content-type"] || "application/json" } });
      r.respond({ status: x.status, headers: { "Access-Control-Allow-Origin": "*" }, contentType: "application/json", body: await x.text() }); });
    await p.evaluateOnNewDocument(n => { if (!sessionStorage.getItem("i")) { localStorage.setItem("smout_config", JSON.stringify({ pseudo: n })); sessionStorage.setItem("i", "1"); } }, nom);
    await p.goto(SITE, { waitUntil: "networkidle0" }); await p.evaluate(() => FB.jeton()); return p;
  }
  const ev = (p, f, ...a) => p.evaluate(f, ...a);
  const attendre = async (p, f, t = 15000, ...a) => { const fin = Date.now() + t; while (Date.now() < fin) { try { if (await ev(p, f, ...a)) return true; } catch (e) {} await sleep(250); } return false; };
  const clic = (p, t) => ev(p, t => { const e = [...document.querySelectorAll("button")].find(x => x.textContent.trim() === t && x.offsetParent); if (e) e.click(); return !!e; }, t);
  const salon = async () => (await db()).smout.lobbies[code];

  const A = await joueur("ALICE"), B = await joueur("BOB");
  await ev(A, () => multiAccueil()); await sleep(400); await ev(A, () => document.querySelector("button.a-creer").click()); await sleep(400);
  await clic(A, "Créer le salon"); await sleep(1500);
  const code = await ev(A, () => M.lobby);
  await ev(B, () => multiAccueil()); await sleep(400); await ev(B, () => document.querySelector("button.a-rejoindre").click()); await sleep(600);
  await B.type('input[placeholder="CODE"]', code); await B.keyboard.press("Enter");
  ok("B est dans le salon", await attendre(B, c => M.lobby === c && document.querySelector(".salon-partie"), 10000, code));
  ok("flux du salon ouvert et prêt chez l'invité", await attendre(B, () => M.flux && M.flux.pret, 8000));
  ok("flux du salon ouvert et prêt chez l'hôte", await attendre(A, () => M.flux && M.flux.pret, 8000));
  // relectures complètes du salon par l'invité pendant 4 s (avant : une toutes les 0,8 s)
  let lectures = 0; const compter = r => { if (r.method() === "GET" && r.url().includes(`/lobbies/${code}.json`) && !(r.headers().accept || "").includes("event-stream")) lectures++; };
  B.on("request", compter); await sleep(4000); B.off("request", compter);
  console.log(`      (relectures complètes en 4 s : ${lectures})`); ok("presque plus de relecture complète du salon (flux)", lectures <= 2, lectures + " lectures en 4 s");
  // délai d'arrivée d'un changement de l'hôte chez l'invité
  const t0 = Date.now(); await ev(A, () => FB.ok("PATCH", `lobbies/${M.lobby}/settings`, { rounds: 5 }));
  const vu = await attendre(B, () => M.flux && M.flux.data && M.flux.data.settings && M.flux.data.settings.rounds === 5, 3000); const delai = Date.now() - t0;
  console.log(`      (délai du flux : ${delai} ms)`);   ok("changement de l'hôte reçu par le flux en moins de 0,6 s", vu && delai < 600, delai + " ms");
  ok("la lecture du salon donne la valeur du flux", (await ev(B, () => M.lireSalon().then(d => d.settings.rounds))) === 5);
  // une écriture de l'invité : la lecture suivante la contient (pas de copie du flux en retard)
  ok("lecture juste après sa propre écriture : à jour", await ev(B, async () => { await FB.ok("PATCH", `lobbies/${M.lobby}/players/${FB.uid}`, { score: 7 }); const d = await M.lireSalon(); return d.players[FB.uid].score === 7; }));
  // flux coupé : la relecture classique prend le relais, puis le flux se rouvre
  await ev(B, () => { M.fluxEchec = Date.now(); M.fermerFlux(); });
  await ev(A, () => FB.ok("PATCH", `lobbies/${M.lobby}/settings`, { rounds: 4 }));
  ok("flux coupé : le changement arrive quand même (relecture)", await ev(B, () => M.lireSalon().then(d => d.settings.rounds)) === 4);
  ok("flux coupé : rouvert tout seul", await attendre(B, () => M.flux && M.flux.pret, 10000));
  // lancement de la partie : l'invité passe en jeu aussitôt
  await attendre(A, () => !document.querySelector(".salon-partie button.lancer")?.disabled, 8000);
  const t1 = Date.now(); await ev(A, () => document.querySelector(".salon-partie button.lancer").click());
  ok("partie lancée : l'invité est en jeu", await attendre(B, () => !!document.querySelector(".clavier"), 15000));
  ok("délai de lancement chez l'invité sous 2,5 s", Date.now() - t1 < 2500, (Date.now() - t1) + " ms");
  ok("flux toujours ouvert en partie", await ev(B, () => !!(M.flux && M.flux.pret)));
  // départ : flux fermé
  await ev(B, () => M.quitter()); await sleep(300);
  ok("salon quitté : flux fermé", await ev(B, () => M.flux === null));
  ok("aucune erreur JavaScript", !err.length, err.join(" | "));
  await b.close();
  console.log(`${res.filter(x => x).length}/${res.length} conformes`); process.exit(res.every(x => x) ? 0 : 1);
})();
