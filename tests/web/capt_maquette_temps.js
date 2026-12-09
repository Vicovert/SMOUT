const puppeteer = require("puppeteer-core");
const sleep = ms => new Promise(r => setTimeout(r, ms));
const BASE = "http://127.0.0.1:9000", SITE = process.env.SMOUT_SITE || "http://127.0.0.1:8000/?test=1&fb=http://127.0.0.1:9000/", OUT = process.env.OUT || "/tmp";
(async () => {
  const b = await puppeteer.launch({ executablePath: process.env.CHROME || "/usr/bin/google-chrome", headless: "new", args: ["--no-sandbox"] });
  const err = [], t0 = Date.now();
  for (const [n, m, r, moy, tr] of [["ZEBULON", 12, 58, 4, 98], ["YANN", 30, 44, 5, 30], ["WALTER", 7, 10, 2.5, 9]]) {
    const u = (await (await fetch(BASE + "/signup", { method: "POST", body: "{}" })).json()).localId;
    await fetch(`${BASE}/smout/classements/mdj/${u}.json?auth=tok-${u}`, { method: "PUT", body: JSON.stringify({ pseudo: n, meilleure: m, actuelle: 3, moyenne: moy, trouves: tr, maj: { ".sv": "timestamp" } }) });
    await fetch(`${BASE}/smout/classements/marathon/${u}.json?auth=tok-${u}`, { method: "PUT", body: JSON.stringify({ pseudo: n, record: r, score: r * 1000, mots: r, essais: 6, lmin: 6, lmax: 10, maj: { ".sv": "timestamp" } }) });
    await fetch(`${BASE}/socle/profils/${u}.json?auth=tok-${u}`, { method: "PUT", body: JSON.stringify({ pseudo: n, code: "", vu: { ".sv": "timestamp" }, salon: "", cree: Date.UTC(2026, 9, 3) }) });
  }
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
    await p.evaluateOnNewDocument(n => { if (!sessionStorage.getItem("i")) { const d = new Date(), auj = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
      localStorage.setItem("smout_config", JSON.stringify({ pseudo: n, last_mdj: auj, mdj_serie: 4, mdj_dernier_gagne: auj, stats: { historique: [{ d: auj, g: "mdj", m: "MAISON", v: true, e: 3, s: 0 }, { d: auj, g: "solo", m: "SALON", v: false, e: 6, s: 120 }],
        mdj: { parties: 9, victoires: 9, repartition: { 3: 4, 4: 5 }, serie: 4, meilleure_serie: 7, meilleur_score: 0 }, solo: { parties: 5, victoires: 3, repartition: { 4: 2, 5: 1 }, serie: 1, meilleure_serie: 2, meilleur_score: 900 },
        marathon: { parties: 3, record: 12, record_score: 800, mots: 30, meilleur_points: 1234, meilleur_detail: { mots: 12, essais: 6, lmin: 6, lmax: 10, difficile: false } } } })); sessionStorage.setItem("i", "1"); } }, nom);
    await p.goto(SITE, { waitUntil: "networkidle0" }); await p.evaluate(() => FB.jeton()); return p;
  }
  const ev = (p, f, ...a) => p.evaluate(f, ...a);
  const A = await joueur("ALICE", false), T = await joueur("ALICE", true);
  for (const p of [A, T]) await ev(p, async m => { await Compte.creer(m, "secret1"); }, `alice${t0}${Math.random().toString(36).slice(2, 6)}@test.fr`);
  await sleep(800);
  const maquette = async p => {
    await ev(p, () => accueil()); await sleep(1500);
    await ev(p, () => {
      const temps = ["1:12", "2:05", "0:48", "1:36", "1:42"]; const css = document.createElement("style");
      css.textContent = ".cl-ct { width: 74px; text-align: right; flex: none; } .p-temps { background: color-mix(in srgb, var(--texte) 10%, transparent); color: var(--texte); } @media (max-width: 760px) { .cl-ct { width: 44px; } }";
      document.head.append(css);
      const c = document.querySelector(".classement-mdj"); const tete = c.querySelector(".cl-tete");
      if (tete) { const t = document.createElement("span"); t.className = "cl-ct"; t.textContent = "Temps moy."; tete.append(t); }
      [...c.querySelectorAll(".cl-l")].forEach((l, i) => { const s = document.createElement("span"); s.className = "cl-ct"; s.innerHTML = `<span class="puce p-temps">${temps[i % temps.length]}</span>`; l.append(s); });
    });
    await sleep(300);
  };
  for (const n of process.argv.slice(2)) for (const [p, tag] of [[A, "pc"], [T, "tel"]]) { await ev(p, n => changerTheme(n), n); await maquette(p); await p.screenshot({ path: `${OUT}/temps_${n.replace(/ /g, "_")}_${tag}.png`, fullPage: true }); }
  await b.close();
})().catch(e => { console.log("EXCEPTION", e); process.exit(1); });
