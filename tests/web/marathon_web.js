// 11.30 : Marathon : série « en cours » affichée tant qu'elle n'est ni finie ni perdue (même sous le record ; 11.34 : à partir du premier mot trouvé), règle unique 7 essais, 6 à 10 lettres,
// scores faits avec d'autres réglages retirés (sauf 6 essais, 6 à 10 lettres). Chaque essai a sa propre page, tous en parallèle. Un seul : node marathon_web.js "nom"
const puppeteer = require("puppeteer-core");
const sleep = ms => new Promise(r => setTimeout(r, ms));
const BASE = "http://127.0.0.1:9000", SITE = process.env.SMOUT_SITE || "http://127.0.0.1:8000/?test=1&fb=http://127.0.0.1:9000/";
const res = []; const ok = (n, c, i = "") => { res.push(!!c); console.log((c ? "OK    " : "ÉCHEC ") + n + (i !== "" && !c ? "  — " + i : "")); };
(async () => {
  const b = await puppeteer.launch({ executablePath: process.env.CHROME || "/usr/bin/google-chrome", headless: "new", args: ["--no-sandbox"] });
  const err = [], ev = (p, f, ...a) => p.evaluate(f, ...a), J = JSON.stringify;
  const attendre = async (p, f, t = 10000, ...a) => { const fin = Date.now() + t; while (Date.now() < fin) { try { if (await ev(p, f, ...a)) return true; } catch (e) {} await sleep(80); } return false; };
  const cl = async () => ((await (await fetch(BASE + "/__admin.json")).json()).smout || {}).classements || {};
  const base = async (f, t = 6000) => { const fin = Date.now() + t; while (Date.now() < fin) { if (f(await cl())) return true; await sleep(120); } return false; };
  const ouvrir = async (conf = {}, tel = true) => {
    const p = await (await b.createBrowserContext()).newPage(); await p.setViewport(tel ? { width: 390, height: 844, isMobile: true, hasTouch: true } : { width: 1280, height: 800 }); p.on("pageerror", e => err.push(e.message));
    await p.evaluateOnNewDocument(c => { if (!localStorage.getItem("i_test")) { localStorage.setItem("smout_config", JSON.stringify(Object.assign({ pseudo: "TEST" }, c))); localStorage.setItem("i_test", "1"); } }, conf);
    await p.goto(SITE, { waitUntil: "networkidle2" }); return p;
  };
  const compte = async p => { await ev(p, () => FB.jeton()); await ev(p, m => Compte.creer(m, "secret1"), `mar${Math.random().toString(36).slice(2)}@test.fr`); await sleep(500); await ev(p, () => accueil()); await sleep(400); return ev(p, () => FB.uid); };
  const jouer = async (p, m) => { await ev(p, m => { solo(m); }, m); await attendre(p, () => !!document.querySelector(".clavier")); await sleep(250); };
  const conf = p => ev(p, () => lireConfig());
  const taper = (p, m) => ev(p, m => { for (const key of [...m.slice(1), "Enter"]) document.onkeydown(new KeyboardEvent("keydown", { key })); }, m);
  const abandonner = async p => { await ev(p, () => document.querySelector("button.abandonner").click()); await sleep(150); await ev(p, () => document.querySelector(".voile:not(.cache) .dlg-oui").click()); await sleep(250); };
  const menu = async p => { await ev(p, () => menuSolo()); await attendre(p, () => document.querySelector(".classement-marathon")?.dataset.frais === "1"); };
  const ligne = (p, nom) => ev(p, n => { const l = [...document.querySelectorAll(".classement-marathon .cl-l")].find(x => x.querySelector(".n").textContent.trim() === n); return l && { score: l.querySelector(".cl-meil").textContent.replace(/\s/g, ""), mots: l.querySelector(".cl-mots").textContent, temps: l.querySelector(".cl-tps").textContent, texte: l.textContent.replace(/\s/g, " ") }; }, nom);
  // record affiché sur la fiche d'un joueur (ouverte en touchant sa ligne du classement)
  const fiche = async (p, nom) => {
    await ev(p, n => [...document.querySelectorAll(".classement-marathon .cl-l")].find(x => x.querySelector(".n").textContent.trim() === n).click(), nom); if (!(await attendre(p, () => !!document.querySelector(".fiche-joueur:not(.cache)")))) return null;
    const r = await ev(p, () => { const f = document.querySelector(".fiche-joueur:not(.cache)"), s = [...f.querySelectorAll(".stat")].find(x => /Record marathon/i.test(x.textContent)); const t = s.textContent.replace(/\s/g, " ").replace(/^.*marathon/i, ""); f.click(); return t; }); await attendre(p, () => !document.querySelector(".fiche-joueur:not(.cache)")); return r;
  };
  // un joueur déjà classé : écrit par lui-même (les règles de la base s'appliquent) ; renvoie false si elle refuse
  const joueur = async (nom, record, direct, jours = 0) => {
    const u = (await (await fetch(BASE + "/signup", { method: "POST", body: "{}" })).json()).localId, put = (d, v) => fetch(`${BASE}/smout/classements/${d}/${u}.json?auth=tok-${u}`, { method: "PUT", body: J(Object.assign({ pseudo: nom, maj: Date.now() - jours * 864e5 }, v)) }).then(r => r.ok);
    const r = record ? await put("marathon", { record: record[1], score: record[0], mots: record[1], essais: record[2], lmin: record[3], lmax: record[4], difficile: !!record[5], temps: 900 }) : null;
    if (direct) await put("marathon_live", Object.assign({ score: direct[0], mots: direct[1] }, direct[2] == null ? {} : { temps: direct[2] })); return r;
  };

  const essais = {
    async "classement"() {
      await joueur("JOANA", [20391, 22, 7, 6, 10], [3120, 4, 130], 2); await joueur("LULA", [13320, 14, 6, 6, 10]); await joueur("CYRIA", [9513, 13, 6, 6, 10], [0, 0, 0], 5); await joueur("JORICE", [6790, 7, 7, 6, 10], [21239, 22, 3725], 1); await joueur("SANSTEMPS", [500, 1, 7, 6, 10], [800, 2], 1); await joueur("NOUVELLE", null, [0, 0], 1);
      const p = await ouvrir(); await menu(p); const [a, l, c, j, n, x] = await Promise.all(["Joana", "Lula", "Cyria", "Jorice", "Nouvelle", "Sanstemps"].map(x => ligne(p, x)));
      ok("série en cours sous le record, sans nouvelle depuis 2 jours : le record reste, « en cours · 4 mots · 3 120 pts · 2:10 » dessous", !!a && a.score === "20391" && a.mots === "22" && a.temps === "15:00" && /● en cours · 4 mots · 3 120 pts · 2:10$/.test(a.texte), J(a));
      ok("série à 0 mot : pas de « en cours », record gardé (11.34)", !!c && c.score === "9513" && !/en cours/.test(c.texte), J(c));
      ok("série au-dessus du record, sans nouvelle depuis un jour : elle prend sa place (temps compris), avec le même texte dessous (11.31)", !!j && j.score === "21239" && j.mots === "22" && j.temps === "62:05" && /● en cours · 22 mots · 21 239 pts · 62:05$/.test(j.texte), J(j));
      ok("série envoyée par une version sans le temps : mots et points quand même", !!x && x.temps === "–" && /● en cours · 2 mots · 800 pts$/.test(x.texte), J(x));
      ok("premier marathon, 0 mot, aucun record : pas encore dans le classement (11.34)", !n, J(n));
      ok("personne en cours : rien sous le pseudo, plus de réglages affichés", !!l && l.score === "13320" && !/en cours|essais|lettres/.test(l.texte), J(l));
      ok("téléphone : le texte « en cours » ne touche pas la pastille du score (11.31)", await ev(p, () => [...document.querySelectorAll(".classement-marathon .cl-direct-tag")].every(t => t.getBoundingClientRect().top >= t.closest(".cl-l").querySelector(".cl-meil .puce").getBoundingClientRect().bottom + 1)));
      ok("téléphone : le texte « en cours » n'est pas coupé et ne touche rien", await ev(p, () => [...document.querySelectorAll(".classement-marathon .cl-direct-tag")].every(t => { const r = t.getBoundingClientRect(), l = t.closest(".cl-l").getBoundingClientRect(); return t.scrollWidth <= t.clientWidth + 1 && r.left >= l.left && r.right <= l.right && r.bottom <= l.bottom + 1 && r.height < 20; })));
      const f = {}; for (const x of ["Joana", "Jorice", "Lula", "Cyria"]) f[x] = await fiche(p, x);  // 11.31 : le plus haut entre record terminé et série en cours (choisi par Victor)
      ok("fiche : série en cours plus haute que le record → c'est elle, sans « en cours »", /^21.?239$/.test(f.Jorice), J(f)); ok("fiche : record plus haut que la série en cours → le record, sans rien d'autre", /^20.?391$/.test(f.Joana) && /^13.?320$/.test(f.Lula), J(f));
      ok("fiche : série à 0 mot → le record", /^9.?513$/.test(f.Cyria), J(f));
      for (const [nom, tel] of [["ordinateur (colonne)", false], ["téléphone (fenêtre)", true]]) {
        const q = await ouvrir({}, tel); await jouer(q, "marathon"); if (tel) { await attendre(q, () => /Classement : \d/.test(document.querySelector(".cl-direct")?.textContent || "")); await ev(q, () => document.querySelector(".cl-direct").click()); }
        ok(`pendant la partie, ${nom} : on voit aussi où en sont les autres`, await attendre(q, s => { const x = [...document.querySelectorAll(s)].find(e => /Joana/.test(e.textContent)); const t = x && x.querySelector(".cl-direct-tag"); return !!t && /^● en cours · 4 mots · 3\s120 pts$/.test(t.textContent) && t.getBoundingClientRect().height < 20; }, 6000, tel ? ".voile:not(.cache) .cl-l" : ".classement-marathon .cl-l"));
      }
    },
    async "ma série"() {
      const p = await ouvrir({ pseudo: "SERIE" }), u = await compte(p); await jouer(p, "marathon");
      const carte = () => ev(p, () => document.querySelector(".carte-menu.marathon .s").textContent); await sleep(700);
      await menu(p); ok("série commencée, 0 mot trouvé : « en cours » ni dans le classement ni sur la carte du menu (11.34)", !((await cl()).marathon_live || {})[u] && !(await ligne(p, "Serie")) && !/En cours/.test(await carte()), J([(await cl()).marathon_live, await carte()]));
      const m0 = (await conf(p)).marathon_en_cours.mot; await jouer(p, "marathon"); ok("elle est gardée quand même : reprise au même mot", (await conf(p)).marathon_en_cours.mot === m0); await sleep(1100); await taper(p, m0); await sleep(1700);
      await menu(p); let l = await ligne(p, "Serie"); ok("premier mot trouvé, retour au menu sans abandonner : ma ligne et la carte sont en cours", !!l && /● en cours · 1 mot/.test(l.texte) && /^En cours · 1 mot ·/.test(await carte()), J([l, await carte()]));
      await fetch(BASE + `/__supprimer?chemin=smout/classements/marathon_live/${u}`, { method: "POST" }); await p.reload({ waitUntil: "networkidle2" });
      ok("appli rouverte : la série gardée sur l'appareil est de nouveau annoncée, sans avoir à y rejouer", await base(c => !!(c.marathon_live || {})[u]));
      await jouer(p, "marathon"); await sleep(1100); await taper(p, (await conf(p)).marathon_en_cours.mot); ok("mot trouvé : score, mots et temps à jour", await base(c => c.marathon_live[u].mots === 2 && c.marathon_live[u].score > 0 && c.marathon_live[u].temps >= 1), J((await cl()).marathon_live[u]));
      await sleep(1800); { const sc = Math.trunc((await conf(p)).marathon_en_cours.etat.score); await menu(p); const f = await fiche(p, "Serie"); ok("ma fiche : ma série en cours, plus haute que mon record", !!f && f.replace(/\D/g, "") === String(sc) && !/en cours/.test(f), J([sc, f])); await jouer(p, "marathon"); }
      await abandonner(p); await menu(p); { const f = await fiche(p, "Serie"); ok("ma fiche, série terminée : mon record", !!f && +f.replace(/\D/g, "") > 0 && !/en cours/.test(f), J(f)); } ok("série abandonnée : plus en cours", await base(c => !(c.marathon_live || {})[u]));
      const d = (await conf(p)).stats.marathon.meilleur_detail; ok("record enregistré avec la règle unique, et envoyé au classement", d.essais === 7 && d.lmin === 6 && d.lmax === 10 && !d.difficile && await base(c => (c.marathon || {})[u]?.essais === 7 && c.marathon[u].mots === 2), J(d));
    },
    // 11.32 : dernières parties : le résumé de la série se complète à chaque mot trouvé, et ne remonte en tête qu'à ce moment-là
    async "résumé au fur et à mesure"() {
      const solos = n => Array.from({ length: n }, (_, i) => ({ d: "2026-12-01", g: "solo", m: "SALON", v: true, e: 3, s: 100 + i })), p = await ouvrir({ stats: { historique: solos(3) } });
      const lignes = async () => { await ev(p, () => statistiques()); return ev(p, () => [...document.querySelectorAll(".hist-l")].map(x => x.textContent.replace(/\s/g, " "))); }, rang = l => l.findIndex(x => /^Marathon/.test(x));
      const trouver = async () => { await jouer(p, "marathon"); const m = (await conf(p)).marathon_en_cours.mot; await taper(p, m); await sleep(1700); return m; };
      await jouer(p, "marathon"); let l = await lignes(); ok("série commencée, aucun mot trouvé : rien dans les dernières parties", l.length === 3 && rang(l) === -1, J(l));
      const m1 = await trouver(), enJeu = (await conf(p)).marathon_en_cours.mot; l = await lignes(); let st = (await conf(p)).stats;
      ok("1er mot trouvé : la série apparaît en tête, en cours, sans attendre la fin", rang(l) === 0 && l.length === 4 && l[0].includes(m1) && /1 mot · [\d ]+ pts/.test(l[0]) && /en cours/.test(l[0]), J(l[0]));
      ok("le mot suivant, pas encore trouvé, n'est écrit nulle part ; la série n'est pas comptée comme finie", !!enJeu && !J(st).includes(enJeu) && !((st.marathon || {}).parties > 0), J([enJeu, st.marathon]));
      await jouer(p, "libre"); await abandonner(p); l = await lignes(); ok("partie normale jouée ensuite : elle passe devant, la série n'est pas épinglée", rang(l) === 1 && l.length === 5, J(l));
      await jouer(p, "marathon"); const faux = await ev(p, n => MOTS.liste.find(x => x.length === n.length && x[0] === n[0] && x !== n), (await conf(p)).marathon_en_cours.mot); await taper(p, faux); await sleep(300); l = await lignes();
      ok("série reprise, essai raté : elle ne remonte pas et ne change pas", rang(l) === 1 && /1 mot ·/.test(l[1]), J(l));
      const m2 = await trouver(); l = await lignes(); ok("2e mot trouvé : elle remonte en tête, une seule ligne, complétée", rang(l) === 0 && l.length === 5 && l[0].includes(m2) && /2 mots · [\d ]+ pts/.test(l[0]), J(l));
      await ev(p, () => document.querySelector(".hist-l").click()); await sleep(200); const r = await ev(p, () => { const v = document.querySelector(".resume-partie"), t = v.textContent.replace(/\s/g, " "), n = v.querySelectorAll(".rp-mot").length; v.closest(".voile").click(); return [t, n]; });
      ok("résumé ouvert : les 2 mots, leurs essais, le score, « en cours »", r[1] === 2 && r[0].includes(m1) && r[0].includes(m2) && /2 mots trouvés/.test(r[0]) && /en cours/i.test(r[0]), J(r));
      await jouer(p, "libre"); await abandonner(p); await jouer(p, "marathon"); await abandonner(p); l = await lignes(); st = (await conf(p)).stats;
      ok("série perdue : même ligne terminée sur place, sans doublon, comptée une fois", rang(l) === 1 && l.filter(x => /^Marathon/.test(x)).length === 1 && /2 mots/.test(l[1]) && !/en cours/.test(l[1]) && st.marathon.parties === 1 && st.historique[1].w.length === 3, J(l));
      await trouver(); await ev(p, s => { const st = lireStats(); st.historique = [...s, ...st.historique]; majConfig({ stats: st }); }, solos(10)); l = await lignes(); ok("10 autres parties depuis : la série en cours sort de la liste", l.length === 10 && rang(l) === -1, J(l));
      for (const large of [320, 360, 390]) { await p.setViewport({ width: large, height: 740, isMobile: true, hasTouch: true }); const g = await ev(p, () => { const st = lireStats(); st.historique = []; for (const [id, mots, score] of [["a", 128, 234567], ["b", 27, 26707]]) noterSerie(st, { id, mots, score, temps: 3190, detail: [] }, "MAGNIFIQUE"); st.historique.push({ d: "2026-12-01", g: "mdj", m: "MAGNIFIQUE", v: true, e: 3, s: 0 }); const av = lireStats(); majConfig({ stats: st }); statistiques(); majConfig({ stats: av });
          return [...document.querySelectorAll(".hist-l")].map(e => { const v = e.querySelector(".st-v").getBoundingClientRect(), t = [...e.querySelectorAll(".rg-n span")].map(x => x.getBoundingClientRect()); return t.every(r => r.right <= v.left || r.bottom <= v.top || r.top >= v.bottom) && v.right <= e.getBoundingClientRect().right; }); });
        ok(`dernières parties, écran de ${large} px : un mot de 10 lettres ne passe pas sous les points`, g.length === 3 && g.every(Boolean), J(g)); } await p.setViewport({ width: 390, height: 844, isMobile: true, hasTouch: true });
      await jouer(p, "marathon"); await abandonner(p); l = await lignes(); ok("série perdue alors qu'elle n'était plus dans la liste : son résumé est en tête", rang(l) === 0 && l.length === 10 && !/en cours/.test(l[0]) && /1 mot ·/.test(l[0]), J(l));
    },
    async "finie sans réseau"() {
      const p = await ouvrir({ pseudo: "COUPURE" }), u = await compte(p); await jouer(p, "marathon"); await taper(p, (await conf(p)).marathon_en_cours.mot); await base(c => !!(c.marathon_live || {})[u]); await sleep(1700);
      await p.setOfflineMode(true); await abandonner(p); await sleep(400); await menu(p).catch(() => {}); await jouer(p, "marathon"); const reste = !!((await cl()).marathon_live || {})[u]; await p.setOfflineMode(false); await sleep(200); await menu(p);
      ok("série perdue sans réseau, nouvelle série à 0 mot : l'ancienne n'est plus en cours dès que le réseau revient", reste && (await conf(p)).marathon_en_cours.etat.mots === 0 && await base(c => !(c.marathon_live || {})[u]), `encore là pendant la coupure : ${reste}`);
    },
    async "règle unique"() {
      const p = await ouvrir({ nb_essais: 4, nb_lettres_min: 10, nb_lettres_max: 10, difficile: true }), tailles = new Set(); let lignes = 0, titre = "";
      for (let i = 0; i < 14; i++) { await ev(p, () => { majConfig({ marathon_en_cours: null }); menuSolo(); }); await jouer(p, "marathon"); const r = await ev(p, () => [document.querySelector(".grille").cases.length, document.querySelector(".grille").cases[0].length, document.querySelector("#app").textContent]); lignes = r[0]; tailles.add(r[1]); titre += r[2]; if (tailles.size > 1 && i > 3) break; }
      ok("Marathon : 7 essais, mots de 6 à 10 lettres, sans mode difficile, quels que soient mes paramètres", lignes === 7 && tailles.size > 1 && !/difficile/.test(titre), `${lignes} essais, ${[...tailles]} lettres`);
      await ev(p, () => { majConfig({ marathon_en_cours: null }); menuSolo(); }); await jouer(p, "libre"); const r = await ev(p, () => [document.querySelector(".grille").cases.length, document.querySelector(".grille").cases[0].length, /difficile/.test(document.querySelector("#app").textContent)]);
      ok("partie normale : mes paramètres servent toujours", r[0] === 4 && r[1] === 10 && r[2], J(r));
      await ev(p, () => parametres()); ok("page Paramètres : dit que le Marathon a sa règle à lui", await ev(p, () => /Marathon/.test(document.querySelector("#app").textContent) && /7 essais/.test(document.querySelector("#app").textContent)));
    },
    async "anciens scores"() {
      const st = d => ({ stats: { marathon: { parties: 5, record: 25, record_score: 16533, mots: 60, meilleur_points: 16533, meilleur_detail: Object.assign({ mots: 25, temps: 800 }, d) } } });
      await Promise.all([["7 essais, 7 lettres", { essais: 7, lmin: 7, lmax: 7 }, false], ["6 essais, 6 à 7 lettres", { essais: 6, lmin: 6, lmax: 7 }, false], ["6 essais, 6 à 10 lettres, difficile", { essais: 6, lmin: 6, lmax: 10, difficile: true }, false], ["6 essais, 6 à 10 lettres", { essais: 6, lmin: 6, lmax: 10 }, true], ["7 essais, 6 à 10 lettres", { essais: 7, lmin: 6, lmax: 10 }, true]].map(async ([nom, d, garde], i) => {
        const p = await ouvrir(Object.assign({ pseudo: "ANCIEN" + "ABCDE"[i] }, st(d))), u = await compte(p); await menu(p); const pts = await ev(p, () => lireStats().marathon.meilleur_points), l = ((await cl()).marathon || {})[u], carte = await ev(p, () => document.querySelector(".carte-menu.marathon .s").textContent.replace(/\s/g, ""));
        ok(`score en ${nom} : ${garde ? "gardé" : "supprimé (appareil, menu et classement)"}`, garde ? pts === 16533 && l?.score === 16533 && /16533/.test(carte) : pts === 0 && !l && !/16533/.test(carte), J([pts, l, carte]));
        if (i) return;
        ok("score supprimé : les parties jouées restent comptées", (await ev(p, () => lireStats().marathon.parties)) === 5);
        ok("autre appareil resté sur l'ancien score : il ne revient pas, le nouveau est gardé", await ev(p, a => { const n = { marathon: { parties: 6, record: 3, record_score: 2000, meilleur_points: 2000, meilleur_detail: { mots: 3, essais: 7, lmin: 6, lmax: 10 } } }; return [fusionStats(a, a, n), fusionStats(a, n, a), fusionStats({}, a, n)].every(r => r.marathon.meilleur_points === 2000 && r.marathon.meilleur_detail.lmin === 6 && r.marathon.record === 3); }, st(d).stats));
      }));
      ok("la base refuse un score fait avec d'autres réglages", !(await joueur("TRICHE", [99999, 90, 8, 6, 6])) && !(await joueur("TRICHE", [99999, 90, 7, 6, 10, true])) && await joueur("CORRECTE", [900, 1, 7, 6, 10]));
    },
    async "série des autres jamais coupée"() {  // demandé par Victor (« très important ») : une série commencée en 11.29, avec n'importe quels réglages, continue au même mot
      await Promise.all([["4 essais, 7 lettres, difficile", 4, true, 7, 7], ["8 essais, 6 à 10 lettres", 8, false, 6, 10], ["7 essais, 6 à 7 lettres", 7, false, 6, 7], ["6 essais, 6 à 10 lettres", 6, false, 6, 10]].map(async ([nom, n, dur, a, z], i) => {
        const p = await ouvrir({ pseudo: "SUITE" + "ABCD"[i], nb_essais: n, nb_lettres_min: a, nb_lettres_max: z, difficile: dur, marathon_en_cours: { etat: { id: "vieille", mots: 12, score: 9000, temps: 700, detail: [] }, mot: "BALEINE", essais: n, difficile: dur, lignes: ["BATEAUX", "BARRAGE"], tc: [10, 25], inconnus: 1, ecoule: 40 } }), u = await compte(p);
        const annonce = await base(c => (c.marathon_live || {})[u]?.score === 9000 && c.marathon_live[u].mots === 12); await jouer(p, "marathon");
        const e = await ev(p, () => { const g = document.querySelector(".grille").cases; return [g.length, g.slice(0, 2).map(l => l.map(t => t.textContent).join("")).join(), document.querySelector("#app").textContent.replace(/\s/g, "")]; }), c0 = (await conf(p)).marathon_en_cours;
        ok(`série en ${nom} : reprise au même mot, mêmes essais, même total`, annonce && (await cl()).marathon_live[u].temps === 700 && e[0] === n && e[1] === "BATEAUX,BARRAGE" && /mot13/.test(e[2]) && /9000/.test(e[2]) && c0.mot === "BALEINE" && c0.etat.mots === 12 && c0.ecoule >= 40, J([annonce, e.slice(0, 2), c0]));
        await taper(p, "BALEINE"); await sleep(1900); const c1 = (await conf(p)).marathon_en_cours, suite = await ev(p, () => document.querySelector(".grille").cases.length); await p.reload({ waitUntil: "networkidle2" }); const c2 = (await conf(p)).marathon_en_cours;
        ok(`série en ${nom} : mot suivant avec la règle unique, série gardée au rechargement`, suite === 7 && c1.etat.mots === 13 && c2.etat.mots === 13 && c2.mot === c1.mot && c1.etat.score > 9000, J([suite, c1?.etat, c2?.etat]));
        await attendre(p, () => !!document.querySelector(".clavier")); await sleep(300); await abandonner(p); ok(`série en ${nom} : à la fin, elle compte au classement`, await base(c => (c.marathon || {})[u]?.mots === 13 && c.marathon[u].score === Math.trunc(c1.etat.score)), J(((await cl()).marathon || {})[u]));
      }));
    },
    async "série de Victor"() {
      const serie = r => ({ marathon_en_cours: { etat: Object.assign({ id: "abc", mots: 26, score: 22911, temps: 900, detail: [] }, r), mot: "BATEAUX", essais: 7, difficile: false, lignes: [], tc: [], inconnus: 0, ecoule: 5 } });
      const [v, j, n] = await Promise.all([ouvrir(Object.assign({ pseudo: "VICTOR" }, serie())), ouvrir(Object.assign({ pseudo: "JORIS" }, serie())), ouvrir(Object.assign({ pseudo: "VICTOR" }, serie({ r: 1 })))]);
      ok("la série de Victor commencée avant la 11.30 est retirée, et mise de côté sur son appareil", !(await conf(v)).marathon_en_cours && (await conf(v)).marathon_mis_de_cote?.etat.mots === 26); ok("celles des autres continuent", (await conf(j)).marathon_en_cours?.etat.mots === 26); ok("les nouvelles séries de Victor ne sont pas touchées", (await conf(n)).marathon_en_cours?.etat.mots === 26);
      const u = await compte(v); await jouer(v, "marathon"); await base(c => !!(c.marathon_live || {})[u]); await v.reload({ waitUntil: "networkidle2" }); ok("sa nouvelle série survit au rechargement de la page", (await conf(v)).marathon_en_cours?.etat.mots === 0);
    },
  };
  const choix = Object.entries(essais).filter(([n]) => !process.argv[2] || n.includes(process.argv[2]));
  await Promise.all(choix.map(([n, f]) => f().catch(e => ok(`essai « ${n} » interrompu`, false, e.message))));
  ok("aucune erreur JavaScript", !err.length, err.join(" | "));
  console.log(`${res.filter(Boolean).length}/${res.length} conformes`); await b.close(); process.exit(res.every(Boolean) ? 0 : 1);
})().catch(e => { console.log("EXCEPTION", e); process.exit(1); });
