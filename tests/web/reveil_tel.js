// 9.19 : téléphone qui quitte la page pendant une partie multi puis revient : une requête restée bloquée pendant l'absence
// ne doit plus figer la partie (elle est abandonnée au retour et la partie se remet à jour).
const puppeteer = require("puppeteer-core");
const sleep = ms => new Promise(r => setTimeout(r, ms));
const BASE = "http://127.0.0.1:9000", SITE = process.env.SMOUT_SITE || "http://127.0.0.1:8000/?test=1&fb=http://127.0.0.1:9000/";
const res = []; const ok = (n, c, i = "") => { res.push(!!c); console.log((c ? "OK    " : "ÉCHEC ") + n + (i && !c ? "  — " + i : "")); };
(async () => {
  const b = await puppeteer.launch({ executablePath: process.env.CHROME || "/usr/bin/google-chrome", headless: "new", args: ["--no-sandbox"] });
  const err = [];
  async function joueur(nom, tel) {
    const p = await (await b.createBrowserContext()).newPage(); await p.setViewport(tel ? { width: 390, height: 844, isMobile: true, hasTouch: true } : { width: 1280, height: 860 });
    p.on("pageerror", e => err.push(nom + ": " + e.message)); p.on("dialog", d => d.accept());
    p.bloquer = false;
    await p.evaluateOnNewDocument(() => { window.SMOUT_FLUX_URL = "http://127.0.0.1:9000/"; }); await p.setRequestInterception(true);  // 11.1 : flux temps réel vers le faux serveur
    p.on("request", async r => { const u = r.url(); let c = null;
      if (u.includes("firebasedatabase.app")) c = BASE + "/" + u.split(".app/")[1]; else if (u.includes("securetoken")) c = BASE + "/token"; else if (u.includes("identitytoolkit")) c = BASE + "/signup";
      if (p.bloquer && u.includes("/lobbies/") && (c || u.startsWith(BASE))) return;  // réseau coupé pendant l'absence (11.8 : en mode test, les requêtes vont directement au faux serveur)
      if (!c) return r.continue();
      if (r.method() === "OPTIONS") return r.respond({ status: 204, headers: { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Methods": "*", "Access-Control-Allow-Headers": "*" } });
      if (p.bloquer && u.includes("/lobbies/")) return;  // réseau coupé pendant l'absence : la requête ne reçoit jamais de réponse
      try { const x = await fetch(c, { method: r.method(), body: r.postData(), headers: { "Content-Type": r.headers()["content-type"] || "application/json" } });
        await r.respond({ status: x.status, headers: { "Access-Control-Allow-Origin": "*" }, contentType: "application/json", body: await x.text() }); } catch (e) {} });
    await p.evaluateOnNewDocument(n => { if (!sessionStorage.getItem("i")) { localStorage.setItem("smout_config", JSON.stringify({ pseudo: n })); sessionStorage.setItem("i", "1"); } }, nom);
    await p.goto(SITE, { waitUntil: "networkidle0" }); await p.evaluate(() => FB.jeton()); return p;
  }
  const ev = (p, f, ...a) => p.evaluate(f, ...a);
  const attendre = async (p, f, t = 15000) => { const fin = Date.now() + t; while (Date.now() < fin) { try { if (await ev(p, f)) return true; } catch (e) {} await sleep(250); } return false; };
  const visible = (p, v) => ev(p, v => { Object.defineProperty(document, "hidden", { configurable: true, get: () => !v }); Object.defineProperty(document, "visibilityState", { configurable: true, get: () => v ? "visible" : "hidden" }); document.dispatchEvent(new Event("visibilitychange")); }, v);
  const A = await joueur("ALICE"), B = await joueur("BOB", true);
  await ev(A, () => multiAccueil()); await sleep(400); await ev(A, () => document.querySelector("button.a-creer").click()); await sleep(400);
  await ev(A, () => [...document.querySelectorAll("button")].find(x => x.textContent === "Créer le salon").click()); await sleep(1500);
  const code = await ev(A, () => M.lobby);
  await ev(B, () => multiAccueil()); await sleep(400); await ev(B, () => document.querySelector("button.a-rejoindre").click()); await sleep(600);
  await B.type('input[placeholder="CODE"]', code); await B.keyboard.press("Enter");
  ok("BOB (téléphone) est dans le salon", await attendre(A, () => M.nbJoueurs >= 2));
  await attendre(A, () => !document.querySelector(".salon-partie button.lancer")?.disabled, 8000);
  await ev(A, () => document.querySelector(".salon-partie button.lancer").click());
  ok("la partie commence pour BOB", await attendre(B, () => !!M.G && !!document.querySelector(".clavier")));
  // BOB quitte la page : ses requêtes restent sans réponse ; pendant ce temps, l'hôte ramène tout le monde au salon
  await visible(B, false); B.bloquer = true; await sleep(2500);
  await ev(A, () => FB.patch(`lobbies/${M.lobby}`, { status: "waiting" })); await sleep(3000);
  ok("pendant l'absence, une lecture du salon est restée bloquée", await ev(B, () => typeof enVol === "undefined" || enVol.size > 0));
  B.bloquer = false; await visible(B, true);
  ok("au retour, la partie de BOB se remet à jour (retour au salon)", await attendre(B, () => !!document.querySelector(".salon-joueurs"), 8000));
  ok("aucune erreur JavaScript", !err.length, err.join(" | "));
  console.log(`${res.filter(Boolean).length}/${res.length} conformes`); await b.close(); process.exit(res.every(Boolean) ? 0 : 1);
})().catch(e => { console.log("EXCEPTION", e); process.exit(1); });
