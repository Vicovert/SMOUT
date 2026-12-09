// Captures de la vue omnisciente (9.18) : spectateur en Mystère, Rush, Mot piégé ; ordinateur et téléphone.
const puppeteer = require("puppeteer-core");
const sleep = ms => new Promise(r => setTimeout(r, ms));
const BASE = "http://127.0.0.1:9000", SITE = process.env.SMOUT_SITE || "http://127.0.0.1:8000/?test=1&fb=http://127.0.0.1:9000/", OUT = process.env.OUT || "/tmp";
(async () => {
  const b = await puppeteer.launch({ executablePath: process.env.CHROME || "/usr/bin/google-chrome", headless: "new", args: ["--no-sandbox"] });
  const err = [];
  async function joueur(nom, l = 1280, hh = 860) {
    const p = await (await b.createBrowserContext()).newPage(); await p.setViewport({ width: l, height: hh, isMobile: l < 600, hasTouch: l < 600 });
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
  const attendre = async (p, f, t = 15000) => { const fin = Date.now() + t; while (Date.now() < fin) { try { if (await ev(p, f)) return true; } catch (e) {} await sleep(250); } return false; };
  const entrer = async (p, code) => { await ev(p, () => multiAccueil()); await sleep(400); await ev(p, () => document.querySelector("button.a-rejoindre").click()); await sleep(600);
    await p.type('input[placeholder="CODE"]', code); await p.keyboard.press("Enter"); };
  const A = await joueur("ALICE"), B = await joueur("BOB"), D = await joueur("DAVID");
  const C = await joueur("CHLOE", +(process.env.LARG || 1280), +(process.env.HAUT || 860));
  await ev(A, () => multiAccueil()); await sleep(400); await ev(A, () => document.querySelector("button.a-creer").click()); await sleep(400);
  await ev(A, () => [...document.querySelectorAll("button")].find(x => x.textContent === "Créer le salon").click()); await sleep(1500);
  const code = await ev(A, () => M.lobby);
  for (const p of [B, D, C]) { await entrer(p, code); await sleep(1500); }
  await attendre(C, () => [...document.querySelectorAll(".action-place")].some(x => x.textContent === "Passer spectateur"));
  await ev(C, () => [...document.querySelectorAll(".action-place")].find(x => x.textContent === "Passer spectateur").click()); await attendre(C, () => M.spectateur);
  const mot = (p, n, k = 0) => ev(p, (n, k) => MOTS.multiListe.filter(m => m.length === n && m !== M.G?.mot && (M.G?.phase || M.reglages.game_mode === "MYSTERE" || m[0] === M.G?.mot[0]))[37 * k + 11], n, k);
  const taper = async (p, m) => { await p.keyboard.type(m, { delay: 90 }); await p.keyboard.press("Enter"); await sleep(700); };
  for (const [modeNom, fic] of (process.env.MODES || "Mystère:mystere,Rush:rush,Mot piégé:piege").split(",").map(x => x.split(":"))) {
    await ev(A, n => [...document.querySelectorAll(".choix")].find(x => x.textContent.includes(n)).click(), modeNom); await sleep(1500);
    await attendre(A, () => !document.querySelector(".salon-partie button.lancer")?.disabled, 8000);
    await ev(A, () => document.querySelector(".salon-partie button.lancer").click());
    await attendre(C, () => !!document.querySelector(".vue-spect"), 15000); await sleep(1500);
    if (fic === "piege") {
      let k = 1; for (const p of [A, B, D]) { await attendre(p, () => M.G?.phase === "choix", 8000); const m = await mot(p, 6, k++); await taper(p, m); }
      await attendre(A, () => M.G?.phase === "devine", 15000); await sleep(1500);
      for (const p of [A, B]) { const n = await ev(p, () => M.G.mot.length); await taper(p, (await mot(p, n, 5)).slice(1)); }
    } else {
      let k = 2; for (const p of [A, B]) { const n = await ev(p, () => M.G.mot.length); const m = await mot(p, n, k++); await taper(p, fic === "mystere" ? m : m.slice(1)); }
      if (fic === "rush") { for (let i = 0; i < 2; i++) { const m = await ev(A, () => M.G.mot); await taper(A, m.slice(1)); await sleep(800); } const n = await ev(A, () => M.G.mot.length); await taper(A, (await mot(A, n, 3)).slice(1)); }
      await ev(D, () => { const t = M.G.mot; }); await D.keyboard.type(fic === "mystere" ? "CAR" : "AR", { delay: 90 });
    }
    await sleep(3500);
    await C.screenshot({ path: `${OUT}/omni_${fic}_${process.env.LARG || 1280}.png`, fullPage: true });
    console.log(fic, await ev(C, () => document.querySelector(".mot-omni")?.textContent + " | " + [...document.querySelectorAll(".vue-spect .t2, .vue-spect .gras")].map(x => x.textContent).filter(Boolean).join(" / ")));
    await ev(A, () => M.G && document.querySelector(".salon-retour, [data-dialogue]") && 0);
    await ev(A, () => FB.patch(`lobbies/${M.lobby}`, { status: "waiting" })); await sleep(3000);
  }
  console.log("erreurs :", err.join(" | ") || "aucune");
  await b.close(); process.exit(0);
})().catch(e => { console.log("EXCEPTION", e); process.exit(1); });
