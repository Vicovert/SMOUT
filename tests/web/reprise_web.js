// 9.20 (web, faux serveur) : en reprenant une partie mise en pause, on retrouve où on en était : manche déjà gagnée (pas de point regagné),
// essais déjà joués, mot en cours en Rush (pas de retour au 1er mot).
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
  const A = await joueur("ALICE"), C = await joueur("CHLOE");
  await ev(A, () => multiAccueil()); await sleep(400); await ev(A, () => document.querySelector("button.a-creer").click()); await sleep(400);
  await clic(A, "Créer le salon"); await sleep(1500);
  const code = await ev(A, () => M.lobby);
  await ev(C, () => multiAccueil()); await sleep(400); await ev(C, () => document.querySelector("button.a-rejoindre").click()); await sleep(600);
  await C.type('input[placeholder="CODE"]', code); await C.keyboard.press("Enter"); await sleep(1800);
  const taper = async m => { await C.keyboard.type(m, { delay: 40 }); await C.keyboard.press("Enter"); await sleep(900); };
  const pauseReprise = async () => {
    await ev(C, () => document.querySelector('button.icone[aria-label="Quitter"]').click()); await sleep(300);
    await clic(C, "Mettre en pause"); await sleep(800);
    await attendre(C, () => /Reprendre/.test(document.body.innerText), 5000); await clic(C, "Reprendre");
    return attendre(C, () => !!document.querySelector(".clavier") && M.G && M.lobby, 15000);
  };
  const lancer = async nom => {
    if (nom) { await ev(A, n => [...document.querySelectorAll(".choix")].find(x => x.textContent.includes(n)).click(), nom); await sleep(1200); }
    await attendre(A, () => !document.querySelector(".salon-partie button.lancer")?.disabled, 8000);
    await ev(A, () => document.querySelector(".salon-partie button.lancer").click());
    return attendre(C, () => !!document.querySelector(".clavier") && M.G, 15000);
  };
  const autre = () => ev(C, () => MOTS.multiListe.find(m => m.length === M.G.mot.length && m[0] === M.G.mot[0] && m !== M.G.mot));
  // Classique : un essai raté, pause, reprise → l'essai est toujours là
  ok("Classique : partie lancée", await lancer());
  const essai = await autre(); await taper(essai.slice(1));
  ok("un essai joué", await ev(C, () => M.G.ligne === 1));
  ok("pause puis « Reprendre »", await pauseReprise());
  ok("reprise : l'essai déjà joué est toujours dans la grille (pas de grille vierge)", await ev(C, e => M.G.ligne === 1 && [...document.querySelectorAll(".grille")][0].textContent.startsWith(e), essai), await ev(C, () => M.G.ligne));
  // le mot trouvé, pause, reprise → manche finie, pas de point en plus
  const mot = await ev(C, () => M.G.mot); await taper(mot.slice(1));
  ok("mot trouvé : 1 point", await attendre(C, () => M.G.fini && M.score === 1, 5000));
  ok("pause puis « Reprendre » (mot trouvé)", await pauseReprise()); await sleep(1500);
  ok("reprise : la manche reste gagnée, le mot ne repart pas à zéro", await ev(C, m => M.G.fini && M.G.mot === m && [...document.querySelectorAll(".grille")][0].textContent.includes(m), mot));
  await taper(mot.slice(1)); await sleep(800);
  ok("reprise : impossible de regagner le point", await ev(C, () => M.score === 1) && (await db()).smout.lobbies[code].players[await ev(C, () => FB.uid)].score === 1);
  // Rush : 2 mots trouvés, pause, reprise → 3e mot, toujours 2 points
  await ev(A, () => FB.patch(`lobbies/${M.lobby}`, { status: "waiting" })); await attendre(A, () => !!document.querySelector(".salon-partie button.lancer"), 10000); await sleep(1500);
  ok("Rush : partie lancée", await lancer("Rush"));
  for (let i = 0; i < 2; i++) { const m = await ev(C, () => M.G.mot); await taper(m.slice(1)); }
  ok("Rush : 2 mots trouvés", await ev(C, () => M.G.rush === 2 && M.score === 2));
  const mot3 = await ev(C, () => M.G.mot);
  ok("pause puis « Reprendre » (Rush)", await pauseReprise()); await sleep(1000);
  ok("reprise Rush : on reste au 3e mot (pas de retour au 1er), toujours 2 points", await ev(C, m => M.G.rush === 2 && M.G.mot === m && M.score === 2, mot3), await ev(C, () => [M.G.rush, M.score]));
  ok("aucune erreur JavaScript", !err.length, err.join(" | "));
  console.log(`${res.filter(Boolean).length}/${res.length} conformes`); await b.close(); process.exit(res.every(Boolean) ? 0 : 1);
})().catch(e => { console.log("EXCEPTION", e); process.exit(1); });
