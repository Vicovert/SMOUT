// 11.27 : en Solo, en Marathon et au mot du jour, le chrono s'arrête quand la page n'est plus à l'écran (autre onglet, autre appli, écran éteint)
// et repart au même temps au retour. Vrais changements d'onglet (document.hidden), page figée sans événement (mise en veille), rechargement, deux onglets.
const puppeteer = require("puppeteer-core");
const sleep = ms => new Promise(r => setTimeout(r, ms));
const SITE = process.env.SMOUT_SITE || "http://127.0.0.1:8000/?test=1&fb=http://127.0.0.1:9000/";
const res = []; const ok = (n, c, i = "") => { res.push(!!c); console.log((c ? "OK    " : "ÉCHEC ") + n + (i !== "" ? "  — " + i : "")); };
(async () => {
  const b = await puppeteer.launch({ executablePath: process.env.CHROME || "/usr/bin/google-chrome", headless: "new", args: ["--no-sandbox"] });
  const err = [], ev = (p, f, ...a) => p.evaluate(f, ...a);
  const attendre = async (p, f, t = 10000, ...a) => { const fin = Date.now() + t; while (Date.now() < fin) { try { if (await ev(p, f, ...a)) return true; } catch (e) {} await sleep(100); } return false; };
  const ouvrir = async (ctx, tel = true) => {
    const p = await ctx.newPage(); await p.setViewport(tel ? { width: 390, height: 844, isMobile: true, hasTouch: true } : { width: 1280, height: 860 }); p.on("pageerror", e => err.push(e.message)); p.on("dialog", d => d.accept());
    await p.evaluateOnNewDocument(() => { window.MDJ_SANS_COMPTE = true; if (!localStorage.getItem("i_test")) { localStorage.setItem("smout_config", JSON.stringify({ pseudo: "TEST" })); localStorage.setItem("i_test", "1"); } });
    await p.goto(SITE, { waitUntil: "networkidle2" }); return p;
  };
  const jouer = async (p, mode) => { await ev(p, m => { solo(m); }, mode); return attendre(p, () => !!document.querySelector(".clavier")); };
  const chrono = p => ev(p, () => { const [m, s] = [...document.querySelectorAll(".stat")].find(x => /Temps/i.test(x.textContent)).querySelector(".v").textContent.split(":").map(Number); return m * 60 + s; });
  // un autre onglet passe devant : la page est vraiment cachée (comme une autre appli ou un écran éteint)
  const quitter = async p => { p.autre = p.autre || await p.browserContext().newPage(); await p.autre.bringToFront(); return attendre(p, () => document.hidden, 3000); };
  const revenir = async p => { await p.bringToFront(); await attendre(p, () => !document.hidden, 3000); await sleep(1100); return chrono(p); };
  const taper = (p, m) => ev(p, m => { for (const key of [...m.slice(1), "Enter"]) document.onkeydown(new KeyboardEvent("keydown", { key })); }, m);
  const motDuJour = p => ev(p, () => motGraine(trier(MOTS.liste), "mdj:" + aujourdhui()));
  const autreMot = (p, mot) => ev(p, m => [...MOTS.banque].filter(x => x.length === m.length && x[0] === m[0] && x !== m).sort()[0], mot);
  const conf = p => ev(p, () => lireConfig());

  const parMode = async mode => {
    const p = await ouvrir(await b.createBrowserContext()); await jouer(p, mode); await sleep(2200);
    const t1 = await chrono(p), cachee = await quitter(p); await sleep(5000); const t2 = await revenir(p);
    ok(`${mode} : page quittée 5 s → le chrono n'a pas avancé`, cachee && t1 >= 1 && t2 >= t1 && t2 <= t1 + 2, `${t1} s avant, ${t2} s au retour`);
    await sleep(2100); const t3 = await chrono(p); ok(`${mode} : au retour, il repart`, t3 >= t2 + 1 && t3 <= t2 + 4, `${t2} → ${t3} s`);
    if (mode === "libre") {  // temps affiché à la fin
      await ev(p, () => document.querySelector("button.abandonner").click()); await sleep(200); await ev(p, () => document.querySelector(".voile:not(.cache) .dlg-oui").click()); await sleep(300);
      const t = await ev(p, () => { const x = lireStats().historique[0]; return x && x.t; }); ok("libre : temps de la partie = temps joué, sans l'absence", t >= t3 && t <= t3 + 2, `${t} s pour ${t3} s joués`); return;
    }
    const mot = mode === "mdj" ? await motDuJour(p) : (await conf(p)).marathon_en_cours.mot; await taper(p, await autreMot(p, mot)); await sleep(150);
    const c = await conf(p), e = mode === "mdj" ? c.mdj_en_cours : c.marathon_en_cours;
    ok(`${mode} : temps de l'essai sans l'absence`, e.tc[0] >= t3 && e.tc[0] <= t3 + 2, `${e.tc[0]} s pour ${t3} s joués`);
    if (mode === "mdj") {
      // rechargement pendant l'absence : même temps au retour
      const t4 = await chrono(p); await quitter(p); await sleep(4500); await p.reload({ waitUntil: "networkidle2" }); await p.bringToFront(); await attendre(p, () => !!document.querySelector(".clavier")); const t5 = await chrono(p);
      ok("mdj : rechargé pendant l'absence → reprise au même temps", t5 >= t4 && t5 <= t4 + 3, `${t4} → ${t5} s`);
      await quitter(p); await sleep(4000); const t6 = await revenir(p); await taper(p, mot); await sleep(300);
      const r = (await conf(p)).mdj_resultat; ok("mdj : temps du résultat (classement) sans les absences", r && r.v && r.t >= t6 && r.t <= t6 + 2, `${r && r.t} s pour ${t6} s joués`);
      ok("mdj : temps moyen de la semaine sans les absences", (await ev(p, () => lireStats().mdj.temps_total)) === r.t);
    } else {
      // mot trouvé puis page quittée avant le mot suivant : il attend le retour pour démarrer
      const m2 = (await conf(p)).marathon_en_cours.mot; await taper(p, m2); await quitter(p); await sleep(5500); await p.bringToFront(); await attendre(p, () => !document.hidden && !!(lireConfig().marathon_en_cours || {}).mot, 4000); await sleep(1100);
      const t = await chrono(p); ok("marathon : mot suivant arrivé pendant l'absence → il commence à 0", t <= 2, `${t} s`);
    }
  };
  // mise en veille de l'ordinateur, page figée par iOS : le code s'arrête sans que la page ne soit déclarée « cachée »
  const figee = async () => {
    const p = await ouvrir(await b.createBrowserContext(), false); await jouer(p, "libre"); await sleep(2200); const t1 = await chrono(p);
    await ev(p, () => { const t = Date.now(); while (Date.now() - t < 6000); }); await sleep(300); const t2 = await chrono(p);
    ok("page figée 6 s sans événement (mise en veille) → le chrono n'a pas avancé", t2 >= t1 && t2 <= t1 + 3, `${t1} → ${t2} s`);
    await ev(p, () => { const d = Date.now; Date.now = () => d() - 3600000; }); await sleep(2100); const t3 = await chrono(p);
    ok("heure de l'appareil reculée d'une heure : le chrono ne revient pas à 0", t3 >= t2 && t3 <= t2 + 4, `${t2} → ${t3} s`);
  };
  // deux onglets sur le même mot du jour : l'onglet resté en pause ne fait pas gagner le temps joué dans l'autre
  const deuxOnglets = async () => {
    const ctx = await b.createBrowserContext(), p = await ouvrir(ctx); await jouer(p, "mdj"); await sleep(1200); const q = await ouvrir(ctx); await jouer(q, "mdj"); await sleep(5200); const tq = await chrono(q);
    const t = await revenir(p); ok("deux onglets : au retour sur le premier, le temps joué dans le second compte", t >= tq && t <= tq + 3, `${tq} s joués, ${t} s au retour`);
  };
  await Promise.all([...["libre", "mdj", "marathon"].map(parMode), figee(), deuxOnglets()]);
  ok("aucune erreur JavaScript", !err.length, err.join(" | "));
  console.log(`${res.filter(Boolean).length}/${res.length} conformes`); await b.close(); process.exit(res.every(Boolean) ? 0 : 1);
})().catch(e => { console.log("EXCEPTION", e); process.exit(1); });
