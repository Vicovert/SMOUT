const puppeteer = require("puppeteer-core");
const sleep = ms => new Promise(r => setTimeout(r, ms));
const BASE = "http://127.0.0.1:9000", SITE = process.env.SMOUT_SITE || "http://127.0.0.1:8000/", OUT = process.env.OUT || "/tmp";
(async () => {
  const b = await puppeteer.launch({ executablePath: process.env.CHROME || "/usr/bin/google-chrome", headless: "new", args: ["--no-sandbox"] });
  const err = [], t0 = Date.now();
  for (const [n, m, r, moy, tr] of [["ZEBULON", 12, 58, 4, 98], ["YANN", 30, 44, 5, 30], ["WALTER", 7, 10, 2.5, 9], ["JORIS", 5, 20, 4, 6], ["EVA", 9, 22, 3.2, 12]]) {
    const u = (await (await fetch(BASE + "/signup", { method: "POST", body: "{}" })).json()).localId;
    await fetch(`${BASE}/v7/classements/mdj/${u}.json?auth=tok-${u}`, { method: "PUT", body: JSON.stringify({ pseudo: n, meilleure: m, actuelle: 3, moyenne: moy, trouves: tr, maj: { ".sv": "timestamp" } }) });
    await fetch(`${BASE}/v7/classements/marathon/${u}.json?auth=tok-${u}`, { method: "PUT", body: JSON.stringify({ pseudo: n, record: r, score: r * 1000, mots: r, essais: 6, lmin: 6, lmax: 10, maj: { ".sv": "timestamp" } }) });
    await fetch(`${BASE}/v7/profils/${u}.json?auth=tok-${u}`, { method: "PUT", body: JSON.stringify({ pseudo: n, code: "", vu: { ".sv": "timestamp" }, salon: "", cree: Date.UTC(2026, 9, 3) }) });
  }
  async function joueur(nom, tel) {
    const p = await (await b.createBrowserContext()).newPage(); await p.setViewport(tel ? { width: 390, height: 844, isMobile: true, hasTouch: true } : { width: 1280, height: 860 });
    p.on("pageerror", e => err.push(nom + ": " + e.message)); p.on("dialog", d => d.accept());
    await p.setRequestInterception(true);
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
  // Données fictives : [pseudo, mots cette semaine, moyenne, temps moyen, position la semaine dernière, premières places, série]
  const DONNEES = [["Zebulon", 6, "3,3", "1:12", 2, 4, 6], ["Yann", 6, "3,8", "1:36", 1, 7, 3], ["Walter", 5, "2,5", "0:48", 5, 1, 12], ["Eva", 5, "3,2", "1:05", 3, 0, 4], ["Alice", 4, "3,6", "1:42", 8, 2, 4], ["Joris", 3, "4,0", "2:05", null, 0, 2]];
  const ordinal = n => n === 1 ? "1er" : n + "e";
  const maquette = async (p, option, tel) => {
    await ev(p, () => accueil()); await sleep(1600);
    await ev(p, (D, option, tel) => {
      const ordinal = n => n === 1 ? "1er" : n + "e";
      const css = document.createElement("style");
      css.textContent = `.cl-ct { width: 58px; text-align: right; flex: none; } .p-temps { background: color-mix(in srgb, var(--texte) 10%, transparent); color: var(--texte); }
        .mq-evo { display: block; font-size: 10px; font-weight: 700; line-height: 1; margin-top: 2px; } .mq-evo.haut { color: var(--succes); } .mq-evo.bas { color: var(--danger); } .mq-evo.egal, .mq-evo.neuf { color: var(--texte2); }
        .mq-coupe { display: inline-flex; align-items: center; font-size: 11px; font-weight: 700; padding: 0 6px; border-radius: 9px; background: color-mix(in srgb, var(--mal) 18%, transparent); color: var(--mal-t); margin-left: 4px; }
        .mq-bloc { margin: 0 0 10px; padding: 8px 10px; border-radius: 12px; background: var(--tuile); font-size: 12px; } .mq-bloc b { color: var(--texte); } .mq-pod { display: flex; gap: 12px; flex-wrap: wrap; margin-top: 4px; color: var(--texte2); }
        .mq-s1 { width: 30px; text-align: center; flex: none; font-size: 11px; color: var(--texte2); font-weight: 600; } .mq-titre { font-size: 12px; color: var(--texte2); margin: -2px 0 6px; } @media (max-width: 760px) { .cl-ct { width: 40px; } }`;
      document.head.append(css);
      const c = document.querySelector(".classement-mdj"); c.querySelector(".tt").childNodes.forEach(n => { if (n.nodeType === 3) n.textContent = ""; });
      const tt = c.querySelector(".tt"); tt.append("Classement de la semaine"); const s = tt.querySelector(".s"); if (s) s.textContent = "1 – 7 déc.";
      const lignes = [...c.querySelectorAll(".cl-l")];
      lignes.forEach((l, i) => {
        const d = D[i % D.length], rang = i + 1;
        l.querySelector(".n").firstChild.textContent = d[0];
        l.querySelector(".p-mots").textContent = d[1]; const m = l.querySelector(".cl-cm .puce"); if (m) m.textContent = d[2];
        const x = l.querySelector(".cl-ct .puce"); if (x) x.textContent = d[3];
        const prec = d[4], r = l.querySelector(".r");
        const evo = prec === null ? ["neuf", "nouveau"] : prec > rang ? ["haut", "▲ " + (prec - rang)] : prec < rang ? ["bas", "▼ " + (rang - prec)] : ["egal", "="];
        if (option === 1) { r.innerHTML = `${rang}<span class="mq-evo ${evo[0]}">${evo[1]}</span>`; }
        if (option === 2) { const det = l.querySelector(".det"); det.textContent = det.textContent + " · S-1 : " + (prec === null ? "–" : ordinal(prec)); }
        if (option !== 0 && d[5] > 0 && !tel) { const n = l.querySelector(".n"); const e = document.createElement("span"); e.className = "mq-coupe"; e.textContent = "🏆 " + d[5]; n.append(e); }
      });
      if (option === 4 || option === 5) {
        const b = document.createElement("div"); b.className = "mq-bloc";
        b.innerHTML = `<b>Semaine dernière</b> · 24 – 30 nov.<div class="mq-pod"><span>🥇 Yann</span><span>🥈 Zebulon</span><span>🥉 Eva</span></div><div class="mq-pod" style="color:var(--texte)">Toi : <b>8e</b> la semaine dernière <span style="color:var(--texte2)">→</span> <b>5e</b> cette semaine <b style="color:var(--succes)">▲ 3 places</b></div>`;
        c.querySelector(".cl-corps").before(b);
      }
      if (option === 5) {
        const te = c.querySelector(".cl-tete"); const sp = document.createElement("span"); sp.className = "mq-s1"; sp.textContent = "S-1"; te.querySelector(".n").after(sp);
        lignes.forEach((l, i) => { const d = D[i % D.length]; const x = document.createElement("span"); x.className = "mq-s1"; x.textContent = d[4] === null ? "–" : ordinal(d[4]); l.querySelector(".nm").after(x); });
      }
      if (option === 3) {
        const b = document.createElement("div"); b.className = "mq-bloc";
        b.innerHTML = `<b>Semaine dernière</b> · 24 – 30 nov.<div class="mq-pod"><span>🥇 Yann</span><span>🥈 Zebulon</span><span>🥉 Eva</span></div><div class="mq-pod">Ta place : <b>8e</b> sur 14</div>`;
        c.querySelector(".cl-corps").before(b);
      }
    }, DONNEES, option, tel);
    await sleep(300);
  };
  const fiche = async p => {
    await ev(p, () => accueil()); await sleep(1500);
    await ev(p, () => { const l = [...document.querySelectorAll(".classement-mdj .cl-l")][0]; l.click(); }); await sleep(1500);
    await ev(p, () => {
      const f = document.querySelector(".fiche-joueur:not(.cache)"); if (!f) return;
      const stats = [...f.querySelectorAll(".stat")]; const nom = s => s.querySelector(".caps")?.textContent || "";
      const mots = stats.find(s => /Mots du jour/i.test(nom(s))), moy = stats.find(s => /Moyenne/i.test(nom(s)));
      if (mots) { mots.querySelector(".caps").textContent = "MOTS TROUVÉS AU TOTAL"; mots.querySelector(".v").textContent = "98"; }
      if (moy) { const c = moy.cloneNode(true); c.querySelector(".caps").textContent = "PREMIÈRES PLACES"; c.querySelector(".v").textContent = "🏆 4"; c.querySelector(".v").style.color = "var(--mal-t)"; moy.replaceWith(c); }
    });
    await sleep(300);
  };
  for (const [p, tag] of [[A, "pc"], [T, "tel"]]) {
    for (const option of [4, 5]) { await maquette(p, option, tag === "tel"); await p.screenshot({ path: `${OUT}/hebdo_opt${option}_${tag}.png`, fullPage: true }); }
  }
  await b.close();
})().catch(e => { console.log("EXCEPTION", e); process.exit(1); });
