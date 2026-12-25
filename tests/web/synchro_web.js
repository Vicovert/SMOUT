// 11.27 : même compte sur deux appareils. Un appareil en retard (téléphone resté en veille, partie jouée sans réseau, appli fermée avant l'envoi) n'efface
// plus ce que l'autre a envoyé, et ne perd plus ce qu'il a joué : les deux avancements sont réunis, une seule fois, sans échanges sans fin.
const puppeteer = require("puppeteer-core");
const sleep = ms => new Promise(r => setTimeout(r, ms));
const SITE = process.env.SMOUT_SITE || "http://127.0.0.1:8000/?test=1&fb=http://127.0.0.1:9000/";
const res = []; const ok = (n, c, i = "") => { res.push(!!c); console.log((c ? "OK    " : "ÉCHEC ") + n + (i !== "" ? "  — " + i : "")); };
(async () => {
  const b = await puppeteer.launch({ executablePath: process.env.CHROME || "/usr/bin/google-chrome", headless: "new", args: ["--no-sandbox"] });
  const err = [], ev = (p, f, ...a) => p.evaluate(f, ...a); let num = 0;
  const attendre = async (p, f, t = 10000, ...a) => { const fin = Date.now() + t; while (Date.now() < fin) { try { if (await ev(p, f, ...a)) return true; } catch (e) {} await sleep(100); } return false; };
  const appareil = async (nom, conf = {}) => {
    const p = await (await b.createBrowserContext()).newPage(); await p.setViewport({ width: 390, height: 844, isMobile: true, hasTouch: true }); p.on("pageerror", e => err.push(e.message));
    await p.evaluateOnNewDocument((n, c) => { if (!localStorage.getItem("i_test")) { localStorage.setItem("smout_config", JSON.stringify(Object.assign({ pseudo: n }, c))); localStorage.setItem("i_test", "1"); } window.SANS_TACHES = true; }, nom, conf);
    await p.goto(SITE, { waitUntil: "networkidle2" }); await ev(p, () => FB.jeton()); return p;
  };
  // deux appareils du même compte, à jour, avec 4 mots du jour gagnés d'affilée jusqu'à hier et 10 parties Solo
  const duo = async () => {
    const k = ++num, mail = `sync${k}x${Date.now()}@test.fr`, nom = `S${k}${Date.now() % 1e5}`, A = await appareil(nom); await ev(A, m => Compte.creer(m, "secret1"), mail);
    await ev(A, () => { const j = veilleDe(aujourdhui()), s = lireStats(); Object.assign(s.mdj, { parties: 4, victoires: 4, serie: 4, meilleure_serie: 4, repartition: { 3: 4 }, temps_total: 200, temps_nb: 4 }); Object.assign(s.solo, { parties: 10, victoires: 8, serie: 2, meilleure_serie: 5, meilleur_score: 900, repartition: { 3: 8 } }); majConfig({ mdj_serie: 4, mdj_dernier_gagne: j, last_mdj: j, stats: s }); return Compte.pousser(); });
    const B = await appareil(nom); await ev(B, m => Compte.connecter(m, "secret1"), mail); await sleep(600); A.mail = B.mail = mail; return [A, B];
  };
  const etat = p => ev(p, () => { const s = lireStats(), c = lireConfig(); return { mdj: s.mdj.parties, serie: serieMotDuJour()[0], joue: c.last_mdj === aujourdhui(), grille: !!(c.mdj_resultat && c.mdj_resultat.d === aujourdhui()), semaine: (s.mdj_sem || {}).parties || 0, solo: s.solo.parties, essais: ((c.mdj_en_cours || {}).lignes || []).length, hist: s.historique.map(x => x.m).join(","), regle: c.nb_essais || 0 }; });
  const relire = async p => { await ev(p, () => Compte.tirer()); await sleep(700); return etat(p); };
  const J = x => JSON.stringify(x), jouerSolo = (p, mot, v = true) => ev(p, (m, v) => { enregistrerPartie("solo", v, 3, 900, m, "", 50); }, mot, v), envoyer = p => ev(p, () => Compte.pousser());
  const gagnerMdj = (p, e = 3) => ev(p, async e => { const j = aujourdhui(), m = await motGraine(trier(MOTS.liste), "mdj:" + j); majConfig({ last_mdj: j, mdj_en_cours: null, mdj_temps: null }); enregistrerResultatMdj(true, j); enregistrerPartie("mdj", true, e, 0, m, "", 61, { l: [], tl: [], t: 61 }, j); majConfig({ mdj_resultat: { d: j, v: true, e, max: 7, t: 61, lignes: [], tl: [] } }); }, e);

  const essais = {
    // 1. téléphone en veille depuis hier : mot du jour fait sur le PC, puis une partie Solo sur le téléphone dès le réveil
    async "appareil en retard"() {
      const [PC, T] = await duo(); await gagnerMdj(PC); await envoyer(PC); await jouerSolo(T, "BATEAU"); await envoyer(T); await sleep(900);
      const t = await etat(T), pc = await relire(PC);
      for (const [n, e] of [["téléphone", t], ["PC", pc]]) ok(`appareil en retard : ${n} : mot du jour, série et partie Solo gardés`, e.mdj === 5 && e.serie === 5 && e.joue && e.grille && e.solo === 11 && e.semaine >= 1, J(e));
    },
    // 2. mot du jour fini sans réseau pendant que l'autre appareil change un réglage et joue
    async "sans réseau"() {
      const [A, B] = await duo(); await A.setOfflineMode(true); await gagnerMdj(A); await jouerSolo(A, "BANANE"); await jouerSolo(A, "CERISE"); await envoyer(A);
      await ev(B, () => majConfig({ nb_essais: 5 })); await jouerSolo(B, "FOURMI", false); await envoyer(B); await A.setOfflineMode(false); await envoyer(A); await sleep(900); const a = await etat(A), bb = await relire(B);
      for (const [n, e] of [["A", a], ["B", bb]]) ok(`sans réseau : ${n} : tout est réuni (mot du jour, 3 parties Solo, réglage)`, e.mdj === 5 && e.serie === 5 && e.joue && e.grille && e.solo === 13 && e.regle === 5 && ["BANANE", "CERISE", "FOURMI"].every(m => e.hist.includes(m)), J(e));
      for (const p of [A, B, A, B]) await relire(p); const [a2, b2] = [await etat(A), await etat(B)]; ok("sans réseau : rien n'est compté deux fois après plusieurs échanges", a2.solo === 13 && b2.solo === 13 && a2.mdj === 5 && b2.mdj === 5 && a2.hist === b2.hist, J([a2, b2]));
    },
    // 11.33 : réglages du dernier salon repris sur l'autre appareil ; taille de la grille propre à chaque appareil
    async "réglages de salon, taille de grille"() {
      const [A, B] = await duo(), clic = (p, t) => ev(p, t => { [...document.querySelectorAll("button")].find(x => x.textContent === t).click(); }, t), salon = async p => { await ev(p, () => M.ecranCreer()); await sleep(200); await clic(p, "Créer le salon"); return attendre(p, () => !!document.querySelector(".mode:not([disabled])")); };
      const reglages = p => ev(p, () => { const c = lireConfig().salon_reglages || {}; return `${c.game_mode} ${c.rounds} ${c.timer}`; }), affiche = p => ev(p, () => [...document.querySelectorAll(".mode")].filter(x => /sel|actif|on\b/.test(x.className)).map(x => x.querySelector("*")?.textContent).join());
      await salon(A); await ev(A, () => [...document.querySelectorAll(".mode")].find(x => /Blast/i.test(x.textContent)).click()); await sleep(300); const a = await reglages(A);
      const parti = await attendre(A, async () => { const d = await FB.get(`/socle/comptes/${FB.uid}/smout`); return !!(JSON.parse(d.donnees).smout_config.salon_reglages || {}).game_mode; }, 6000); await relire(B); await salon(B); await sleep(1200);
      const lobby = await ev(B, async () => (await FB.get(`lobbies/${M.lobby}/settings`)).game_mode);
      ok("mode et réglages du dernier salon : envoyés au compte, repris en créant un salon sur l'autre appareil", parti && a === "BLAST 3 60" && (await reglages(B)) === a && lobby === "BLAST", J([parti, a, await reglages(B), lobby, await affiche(B)]));
      await ev(A, () => majConfig({ user_zoom: 1.4, nb_essais: 5 })); await ev(B, () => majConfig({ user_zoom: 0.8 })); await envoyer(A); await relire(B); await envoyer(B); await relire(A); const z = p => ev(p, () => [lireZoom(), lireConfig().nb_essais]);
      ok("taille de la grille : chaque appareil garde la sienne, les autres réglages suivent", J([await z(A), await z(B)]) === J([[1.4, 5], [0.8, 5]]), J([await z(A), await z(B)]));
      await ev(B, async () => { await Compte.deconnecter(); }); await ev(B, m => Compte.connecter(m, "secret1"), B.mail); await sleep(500); ok("reconnexion : la taille de la grille de l'appareil ne change pas", (await z(B))[0] === 0.8, J(await z(B)));
      const f = await ev(A, () => { const c = { nb_essais: 5, stats: { solo: { parties: 11 } } }; noterEchange({ d: { user_zoom: 1.2, stats: { solo: { parties: 10 } } }, t: { user_zoom: 1.2, ...c } }); const r = fusionnerCompte(c, c); return r.stats.solo.parties; });
      ok("mise à jour faite alors qu'un envoi était sans réponse : rien n'est compté deux fois", f === 11, f);
    },
    // 3. essais du mot du jour joués sans réseau : pas de grille vierge au retour (indices connus)
    async "essais"() {
      const [A, B] = await duo(); await A.setOfflineMode(true); await ev(A, () => majConfig({ mdj_en_cours: { date: aujourdhui(), lignes: ["XXXXXX", "YYYYYY"], tc: [10, 30], penalite: 0, ecoule: 42 } })); await envoyer(A);
      await ev(B, () => majConfig({ nb_essais: 8 })); await envoyer(B); await A.setOfflineMode(false); const e = await relire(A), b2 = await relire(B);
      ok("essais joués sans réseau : gardés, et repris sur l'autre appareil", e.essais === 2 && b2.essais === 2 && e.regle === 8, J([e, b2]));
    },
    // 4. même mot du jour joué sur les deux appareils (l'un sans réseau) : compté une seule fois
    async "deux fois"() {
      const [A, B] = await duo(); await A.setOfflineMode(true); await gagnerMdj(A, 2); await gagnerMdj(B, 4); await envoyer(B); await A.setOfflineMode(false); const a = await relire(A), bb = await relire(B);
      ok("même mot du jour joué sur les deux appareils : compté une seule fois, le premier envoyé fait foi", [a, bb].every(e => e.mdj === 5 && e.serie === 5 && e.semaine === bb.semaine) && (await ev(A, () => lireConfig().mdj_resultat.e)) === 4, J([a, bb]));
    },
    // 5. deux appareils ouverts : plus d'envois sans fin ni d'accueil redessiné toutes les 30 secondes
    async "sans fin"() {
      const [A, B] = await duo(); for (const p of [A, B, A]) await relire(p); for (const p of [A, B]) { p.envois = 0; p.on("request", r => { if (r.method() === "PUT" && /socle\/comptes\//.test(r.url())) p.envois++; }); }
      await ev(A, () => { window.DESSINS = 0; const f = accueil; accueil = () => { DESSINS++; f(); }; }); for (let i = 0; i < 6; i++) await relire(i % 2 ? A : B);
      ok("deux appareils ouverts sans rien toucher : aucun envoi, accueil jamais redessiné", !A.envois && !B.envois && (await ev(A, () => DESSINS)) === 0, `envois ${A.envois} et ${B.envois}, accueil redessiné ${await ev(A, () => DESSINS)} fois`);
    },
    // 6. appli fermée juste après la partie : elle part à l'ouverture suivante
    async "appli fermée"() {
      const [A, B] = await duo(); await jouerSolo(A, "TIROIR"); await A.reload({ waitUntil: "networkidle2" }); await sleep(300); await envoyer(A); await sleep(300); const e = await relire(B);
      ok("appli fermée avant l'envoi : la partie part à l'ouverture suivante", e.solo === 11 && e.hist.includes("TIROIR"), J(e));
    },
    // 7. envoi arrivé mais réponse perdue (tunnel, appli fermée) : pas compté deux fois
    async "réponse perdue"() {
      const [A, B] = await duo(); await ev(A, () => { const f = window.fetch; window.fetch = async (u, o) => { const r = await f(u, o); if (o && o.method === "PUT" && /socle\/comptes\//.test(u) && !window.PERDUE) { window.PERDUE = true; throw new TypeError("réseau"); } return r; }; });
      await jouerSolo(A, "VOITURE"); await envoyer(A); await jouerSolo(A, "MAISON"); await envoyer(A); await sleep(700); const a = await etat(A), e = await relire(B);
      ok("réponse du serveur perdue : la partie n'est pas comptée deux fois", (await ev(A, () => window.PERDUE)) && a.solo === 12 && e.solo === 12, J([a, e]));
    },
    // 8. connexion sur un appareil qui a déjà servi : le compte remplace, rien ne s'ajoute
    async "connexion"() {
      const [A] = await duo(), C = await appareil("AUTRE" + Date.now() % 1000); await jouerSolo(C, "INCONNU"); await ev(C, m => Compte.connecter(m, "secret1"), A.mail); await sleep(700); const c = await etat(C), a = await relire(A);
      ok("connexion sur un autre appareil : l'avancement du compte remplace celui de l'appareil", c.solo === 10 && a.solo === 10 && !c.hist.includes("INCONNU"), J([c, a]));
    },
    // 9. calculs : records, thèmes personnels, séries
    async "calculs"() {
      const p = await appareil("CALC");
      const r = await ev(p, () => { const base = { theme: "A", custom_themes: { UN: { x: 1 }, DEUX: { x: 2 } }, last_mdj: "2026-12-20", mdj_serie: 5, mdj_dernier_gagne: "2026-12-20", stats: { solo: { parties: 10, repartition: { 3: 4 }, meilleur_score: 100 }, marathon: { parties: 2, record: 5, record_score: 500, meilleur_points: 500, meilleur_detail: { mots: 5, essais: 6, lmin: 6, lmax: 10 } }, multi: { parties: 1, vues: ["a"], modes: { RUSH: 1 } }, historique: [] } };
        const cp = o => JSON.parse(JSON.stringify(o)), l = cp(base), c = cp(base);
        Object.assign(l.stats.marathon, { parties: 3, record: 9, record_score: 700, meilleur_points: 900, meilleur_detail: { mots: 9, essais: 7, lmin: 6, lmax: 10 } }); Object.assign(c.stats.marathon, { parties: 4, record: 7, record_score: 990, meilleur_points: 990, meilleur_detail: { mots: 7, essais: 7, lmin: 6, lmax: 10 } });
        l.stats.multi = { parties: 2, vues: ["b", "a"], modes: { RUSH: 1, COOP: 1 } }; c.stats.multi = { parties: 2, vues: ["c", "a"], modes: { RUSH: 2 } };
        delete l.custom_themes.UN; c.custom_themes.TROIS = { x: 3 }; l.theme = "B";
        Object.assign(l, { last_mdj: "2026-12-21", mdj_serie: 6, mdj_dernier_gagne: "2026-12-21" }); Object.assign(c, { last_mdj: "2026-12-22", mdj_serie: 1, mdj_dernier_gagne: "2026-12-22" });
        return { f: fusionAvancement(base, l, c), pareil: fusionAvancement(base, base, c).stats.marathon.meilleur_points, correction: fusionAvancement(base, base, Object.assign(cp(base), { mdj_serie: 2 })).mdj_serie }; });
      const f = r.f, m = f.stats.marathon;
      ok("fusion : records du marathon (le meilleur des deux, avec son détail), parties additionnées", m.parties === 5 && m.record === 9 && m.record_score === 700 && m.meilleur_points === 990 && m.meilleur_detail.mots === 7, J(m));
      ok("fusion : parties multijoueurs de chaque appareil", f.stats.multi.parties === 3 && f.stats.multi.modes.RUSH === 2 && f.stats.multi.modes.COOP === 1 && ["a", "b", "c"].every(x => f.stats.multi.vues.includes(x)), J(f.stats.multi));
      ok("fusion : thème choisi ici, thèmes personnels ajoutés et supprimés", f.theme === "B" && J(Object.keys(f.custom_themes).sort()) === J(["DEUX", "TROIS"]), J([f.theme, f.custom_themes]));
      ok("fusion : jours gagnés sur deux appareils → la série continue (5 + 21 + 22 déc. = 7)", f.mdj_serie === 7 && f.last_mdj === "2026-12-22" && f.mdj_dernier_gagne === "2026-12-22", J([f.mdj_serie, f.last_mdj]));
      const h = await ev(p, () => { const x = (id, e, c) => Object.assign({ d: "2026-12-22", g: "marathon", m: "SALON", v: true, e, s: e * 100, x: "", id }, c ? { c: 1 } : {}), hist = (b, l, c) => fusionStats({ historique: b }, { historique: l, solo: { parties: 1 } }, { historique: c, solo: { parties: 2 } }).historique.map(y => `${y.id}:${y.e}${y.c ? "c" : ""}`).join(" ");
        return [hist([x("a", 3, 1)], [x("a", 4, 1)], [x("b", 1, 1), x("a", 3, 1)]), hist([x("a", 3, 1)], [x("a", 3)], [x("a", 3, 1)]), hist([], [x("a", 2, 1)], [x("a", 5)])]; });
      ok("fusion : série de marathon complétée au fur et à mesure → une seule ligne, la plus avancée (11.32)", J(h) === J(["a:4c b:1c", "a:3", "a:5"]), J(h));
      ok("fusion : rien de nouveau sur l'appareil → le compte fait foi (corrections de l'administrateur comprises)", r.pareil === 990 && r.correction === 2, J([r.pareil, r.correction]));
    },
  };
  const noms = process.argv[2] ? Object.keys(essais).filter(n => n.includes(process.argv[2])) : Object.keys(essais);
  await Promise.all(noms.map(n => essais[n]().catch(e => ok(n + " : essai interrompu", false, e.message))));
  ok("aucune erreur JavaScript", !err.length, err.join(" | "));
  console.log(`${res.filter(Boolean).length}/${res.length} conformes`); await b.close(); process.exit(res.every(Boolean) ? 0 : 1);
})().catch(e => { console.log("EXCEPTION", e); process.exit(1); });
