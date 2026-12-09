// (outil) Captures RÉELLES du classement hebdomadaire (données de test dans le faux serveur), pour validation.
const puppeteer = require("puppeteer-core");
const sleep = ms => new Promise(r => setTimeout(r, ms));
const BASE = "http://127.0.0.1:9000", SITE = process.env.SMOUT_SITE || "http://127.0.0.1:8000/?test=1&fb=http://127.0.0.1:9000/", OUT = process.env.OUT || "/tmp";
(async () => {
  const b = await puppeteer.launch({ executablePath: process.env.CHROME || "/usr/bin/google-chrome", headless: "new", args: ["--no-sandbox"] });
  const err = [], t0 = Date.now();
  const iso = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  const lundi = n => { const d = new Date(); d.setDate(d.getDate() - ((d.getDay() + 6) % 7) - 7 * n); return iso(d); };
  const put = (chemin, u, data) => fetch(`${BASE}/smout/${chemin}.json?auth=tok-${u}`, { method: "PUT", body: JSON.stringify(data) });
  const SV = { ".sv": "timestamp" };
  // [pseudo, mots cette semaine, moyenne, temps, série, mots semaine dernière, semaines gagnées avant]
  for (const [n, m, moy, tps, ser, prec, gagnees] of [["ZEBULON", 6, 3.3, 72, 6, 6, 2], ["YANN", 6, 3.8, 96, 3, 7, 4], ["WALTER", 5, 2.5, 48, 12, 5, 1], ["EVA", 5, 3.2, 65, 4, 6, 0], ["JORIS", 3, 4, 125, 2, 5, 0], ["MAYA", 2, 3.5, 80, 1, 4, 0], ["LEO", 1, 4, 140, 1, 3, 0]]) {
    const u = (await (await fetch(BASE + "/signup", { method: "POST", body: "{}" })).json()).localId;
    await put(`classements/hebdo/${lundi(0)}/${u}`, u, { pseudo: n, mots: m, moyenne: moy, temps: tps, actuelle: ser, maj: SV });
    await put(`classements/hebdo/${lundi(1)}/${u}`, u, { pseudo: n, mots: prec, moyenne: 3.4, actuelle: ser, maj: SV });
    await put(`classements/mdj/${u}`, u, { pseudo: n, meilleure: 15, actuelle: ser, trouves: 40 + m * 7, maj: SV });
    await put(`../socle/profils/${u}`, u, { pseudo: n, code: "", vu: SV, salon: "", cree: Date.UTC(2026, 9, 3) });
    for (let k = 0; k < gagnees; k++) {  // victoires des semaines d'avant (podiums)
      const sem = lundi(2 + k + (n === "YANN" ? 0 : n === "ZEBULON" ? 4 : 8));
      await put(`classements/hebdo/${sem}/${u}`, u, { pseudo: n, mots: 7, moyenne: 2.9, actuelle: 5, maj: SV }); await put(`podiums/${sem}`, u, { nb: 5, p1: { uid: u, pseudo: n, mots: 7 } });
    }
  }
  const SEM = lundi(0);
  async function joueur(nom, tel) {
    const p = await (await b.createBrowserContext()).newPage(); await p.setViewport(tel ? { width: 390, height: 844, isMobile: true, hasTouch: true } : { width: 1280, height: 860 });
    p.on("pageerror", e => err.push(nom + ": " + e.message)); p.on("dialog", d => d.accept());
    await p.evaluateOnNewDocument(() => { window.SMOUT_FLUX_URL = "http://127.0.0.1:9000/"; }); await p.setRequestInterception(true);  // 11.1 : flux temps réel vers le faux serveur
    p.on("request", async r => { const u = r.url(); let c = null;
      if (u.includes("firebasedatabase.app")) c = BASE + "/" + u.split(".app/")[1]; else if (u.includes("securetoken")) c = BASE + "/token"; else if (u.includes("identitytoolkit")) c = BASE + "/signup?op=" + u.split("accounts:")[1].split("?")[0];
      if (!c) return r.continue();
      if (r.method() === "OPTIONS") return r.respond({ status: 204, headers: { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Methods": "*", "Access-Control-Allow-Headers": "*" } });
      try { const x = await fetch(c, { method: r.method(), body: r.postData(), headers: { "Content-Type": r.headers()["content-type"] || "application/json" } });
        await r.respond({ status: x.status, headers: { "Access-Control-Allow-Origin": "*" }, contentType: "application/json", body: await x.text() }); } catch (e) {} });
    await p.evaluateOnNewDocument((n, sem) => { if (!sessionStorage.getItem("i")) { const d = new Date(), auj = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
      localStorage.setItem("smout_config", JSON.stringify({ pseudo: n, last_mdj: auj, mdj_serie: 4, mdj_dernier_gagne: auj, stats: { historique: [{ d: auj, g: "mdj", m: "MAISON", v: true, e: 3, s: 0 }, { d: auj, g: "solo", m: "SALON", v: false, e: 6, s: 120 }],
        mdj: { parties: 9, victoires: 9, repartition: { 3: 4, 4: 5 }, serie: 4, meilleure_serie: 7, meilleur_score: 0 }, mdj_sem: { sem, parties: 5, mots: 4, essais_total: 18, temps_total: 408, temps_nb: 4 }, solo: { parties: 5, victoires: 3, repartition: { 4: 2, 5: 1 }, serie: 1, meilleure_serie: 2, meilleur_score: 900 },
        marathon: { parties: 3, record: 12, record_score: 800, mots: 30, meilleur_points: 1234, meilleur_detail: { mots: 12, essais: 6, lmin: 6, lmax: 10, difficile: false } } } })); sessionStorage.setItem("i", "1"); } }, nom, SEM);
    await p.goto(SITE, { waitUntil: "networkidle0" }); await p.evaluate(() => FB.jeton()); return p;
  }
  const ev = (p, f, ...a) => p.evaluate(f, ...a), pause = ms => new Promise(r => setTimeout(r, ms));
  const A = await joueur("ALICE", false), T = await joueur("ALICE", true);
  for (const p of [A, T]) await ev(p, async m => { await Compte.creer(m, "secret1"); }, `alice${t0}${Math.random().toString(36).slice(2, 6)}@test.fr`);
  for (const p of [A, T]) await ev(p, async lp => { await FB.ok("PUT", `classements/hebdo/${lp}/${FB.uid}`, { pseudo: "ALICE", mots: 3, moyenne: 3.5, actuelle: 1, maj: { ".sv": "timestamp" } }); }, lundi(1));  // Alice aussi classée la semaine dernière (8e)
  await pause(500);
  const OPTIONS = {
    base: () => {},
    A: () => { document.querySelectorAll(".classement-mdj .det").forEach(d => { d.textContent = d.textContent.replace("Aujourd'hui", "Auj."); }); },
    B: () => { document.querySelectorAll(".classement-mdj .det").forEach(d => { const ok = /essai/.test(d.textContent), pas = /pas joué/.test(d.textContent); d.textContent = (ok ? "● " : "○ ") + d.textContent.replace("Aujourd'hui : ", ""); }); },
    C: () => { document.querySelectorAll(".classement-mdj .det").forEach(d => { d.textContent = d.textContent.replace("Aujourd'hui", "Auj."); });
      const css = document.createElement("style"); css.textContent = ".classement-mdj .cl-l { gap: 4px; padding: 0 2px; } .classement-mdj .cl-l .avatar { width: 20px !important; height: 20px !important; font-size: 10px; } .cl-sp { width: 36px !important; } .cl-tr { width: 28px !important; } .classement-mdj .cl-cm { width: 36px !important; } .classement-mdj .cl-ct { width: 36px !important; }"; document.head.append(css); },
  };
  for (const [nom, fn] of Object.entries(OPTIONS)) {
    await ev(T, n => changerTheme(n), "PLATEAU DE NUIT"); await ev(T, () => accueil()); await pause(2200); await ev(T, fn); await pause(300);
    await T.screenshot({ path: `${OUT}/tel_${nom}.png`, fullPage: true });
  }
  console.log(err.length ? "ERREURS JS : " + err.join(" | ") : "aucune erreur JS");
  await b.close();
})().catch(e => { console.log("EXCEPTION", e); process.exit(1); });
