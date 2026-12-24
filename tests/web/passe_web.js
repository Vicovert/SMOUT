// 11.27 : bugs trouvés pendant la passe globale (écrans, retour du téléphone, défilement, deux onglets, réseau lent). Chaque essai a sa propre page, tous en parallèle.
// Un seul essai : node passe_web.js "mot de son nom"
const puppeteer = require("puppeteer-core");
const sleep = ms => new Promise(r => setTimeout(r, ms));
const SITE = process.env.SMOUT_SITE || "http://127.0.0.1:8000/?test=1&fb=http://127.0.0.1:9000/";
const res = []; const ok = (n, c, i = "") => { res.push(!!c); console.log((c ? "OK    " : "ÉCHEC ") + n + (i !== "" ? "  — " + i : "")); };
(async () => {
  const b = await puppeteer.launch({ executablePath: process.env.CHROME || "/usr/bin/google-chrome", headless: "new", args: ["--no-sandbox"] });
  const err = [], ev = (p, f, ...a) => p.evaluate(f, ...a), J = JSON.stringify;
  const attendre = async (p, f, t = 10000, ...a) => { const fin = Date.now() + t; while (Date.now() < fin) { try { if (await ev(p, f, ...a)) return true; } catch (e) {} await sleep(80); } return false; };
  const ouvrir = async ({ ctx, conf = {}, tel = true, haut = 844, compteMdj = true, site = SITE, avant } = {}) => {
    const p = await (ctx || await b.createBrowserContext()).newPage(); await p.setViewport(tel ? { width: 390, height: haut, isMobile: true, hasTouch: true } : { width: 1280, height: haut }); p.on("pageerror", e => err.push(e.message)); p.on("dialog", d => d.accept());
    await p.evaluateOnNewDocument((c, m) => { if (m) window.MDJ_SANS_COMPTE = true; if (!localStorage.getItem("i_test")) { localStorage.setItem("smout_config", JSON.stringify(Object.assign({ pseudo: "TEST" }, c))); localStorage.setItem("i_test", "1"); } }, conf, compteMdj);
    if (avant) await avant(p); await p.goto(site, { waitUntil: "networkidle2" }); return p;
  };
  const enJeu = p => attendre(p, () => !!document.querySelector(".clavier")), jouer = async (p, m) => { await ev(p, m => { solo(m); }, m); return enJeu(p); };
  const ecranActuel = p => ev(p, () => { const v = [...document.querySelectorAll(".voile:not(.cache)")].pop(), t = document.querySelector("#app").textContent; return v ? (/Le mot était/.test(v.textContent) ? "résultat" : "fenêtre") : document.querySelector(".clavier") ? "partie" : enAccueil ? "accueil" : /Partie normale/.test(t) ? "menu Solo" : /Statistiques/.test(t) ? "statistiques" : /Thèmes/.test(t) ? "thèmes" : t.slice(0, 40); });
  const abandonner = async p => { await ev(p, () => document.querySelector("button.abandonner").click()); await sleep(150); await ev(p, () => document.querySelector(".voile:not(.cache) .dlg-oui").click()); await sleep(250); };
  const taper = (p, m) => ev(p, m => { for (const key of [...m.slice(1), "Enter"]) document.onkeydown(new KeyboardEvent("keydown", { key })); }, m);
  const geste = async (p, y0, y1) => { const c = p.cdp ||= await p.createCDPSession(), pt = y => [{ x: 190, y, id: 1 }]; await c.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: pt(y0) }); for (let i = 1; i <= 6; i++) { await c.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: pt(y0 + (y1 - y0) * i / 6) }); await sleep(12); } await c.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] }); };
  // un doigt posé sur le sous-titre de l'accueil (rien à ouvrir) : un point fixe tombait parfois sur la carte « Solo » quand le classement rempli décale l'accueil
  const toucher = async p => { const [x, y] = await ev(p, () => { const q = [...document.querySelectorAll("div.t2")].find(e => e.textContent === "Trouvez le mot caché.").getBoundingClientRect(); return [q.left + q.width / 2, q.top + q.height / 2]; }); await p.touchscreen.tap(x, y); };
  // plus rien à envoyer au compte : « l'autre appareil » n'écrit pas pendant un envoi de celui-ci (deux écritures dans la même demi-seconde : la dernière l'emporte)
  const calme = p => attendre(p, () => { const e = lireEchange(); return !envoiCompte && !!e && !e.t && egal(e.d, champsCompte(lireConfig())); });
  const retour = async p => { await ev(p, () => history.back()); await sleep(350); };
  const ralentir = async (p, ms, filtre = () => true) => { p.lent = ms; await p.setRequestInterception(true); p.on("request", async r => { if (p.lent && r.url().includes(":9000/") && filtre(r)) await sleep(p.lent); r.continue().catch(() => {}); }); };
  const hist = Array.from({ length: 12 }, (_, i) => ({ d: "2026-12-" + String(20 - i).padStart(2, "0"), g: "solo", m: "BATEAU", v: true, e: 3, s: 900, x: "", l: [["BARQUE", "bbaaam"], ["BATEAU", "bbbbbb"]], tl: [10, 20], t: 30 }));
  const compte = async p => { await ev(p, () => FB.jeton()); await ev(p, m => Compte.creer(m, "secret1"), `passe${Math.random().toString(36).slice(2)}@test.fr`); await sleep(700); await ev(p, () => accueil()); await sleep(500); };

  const essais = {
    async "retour du téléphone sur le résultat"() {
      const p = await ouvrir(); await toucher(p); await ev(p, () => menuSolo());
      for (const [mode, attendu] of [["libre", "menu Solo"], ["mdj", "accueil"], ["marathon", "menu Solo"]]) {
        await jouer(p, mode); await sleep(200); await abandonner(p); const avant = await ecranActuel(p); await retour(p); const apres = await ecranActuel(p);
        ok(`résultat (${mode}) : « retour » du téléphone = bouton Retour`, avant === "résultat" && apres === attendu, `${avant} → ${apres}`);
      }
    },
    async "retour du téléphone et panneaux"() {
      const p = await ouvrir(); await compte(p); await ev(p, () => { dispatchEvent(new PointerEvent("pointerdown")); panneauProfil("amis"); }); await sleep(400); await retour(p);
      ok("panneau Amis : « retour » du téléphone le ferme vraiment (sinon le bandeau des invitations ne s'affiche plus)", await ev(p, () => enAccueil && !document.querySelector(".tiroir-profil")));
      await ev(p, () => multiAccueil()); await attendre(p, () => !!document.querySelector("button.a-creer")); await ev(p, () => document.querySelector("button.a-creer").click()); await sleep(300); await ev(p, () => [...document.querySelectorAll("button")].find(x => x.textContent === "Créer le salon").click()); await attendre(p, () => !!M.lobby && !!document.querySelector(".salon-partie"));
      await ev(p, () => [...document.querySelectorAll("button")].find(x => x.textContent === "Inviter des amis").click()); await sleep(400); const ouvert = await ev(p, () => !!document.querySelector(".tiroir-inviter:not(.cache)")); await retour(p);
      ok("salon, panneau « Inviter des amis » : « retour » du téléphone ferme le panneau, sans quitter le salon", ouvert && await ev(p, () => !!M.lobby && !!document.querySelector(".salon-partie") && !document.querySelector(".tiroir-inviter:not(.cache)")));
    },
    async "défilement gardé"() {
      for (const tel of [true, false]) {
        const p = await ouvrir({ conf: { stats: { historique: hist } }, tel, haut: tel ? 844 : 700 }), y = () => ev(p, () => Math.round(scrollY)); await ev(p, () => statistiques()); await sleep(200); await ev(p, () => scrollTo(0, 99999)); await sleep(150);
        const avant = await y(); await ev(p, () => [...document.querySelectorAll(".hist-l")].pop().click()); await sleep(250); const pendant = await y(); if (tel) { await geste(p, 300, 640); await geste(p, 60, 300); } else { await p.mouse.move(200, 60); await p.mouse.wheel({ deltaY: -400 }); } await sleep(400); const molette = await y();
        await ev(p, () => [...document.querySelectorAll(".voile:not(.cache) button")].find(x => x.textContent === "Fermer").click()); await sleep(250); const apres = await y();
        ok(`${tel ? "téléphone" : "ordinateur"} : ouvrir puis fermer une fenêtre garde la position dans la page`, avant > 100 && pendant === avant && apres === avant, `${avant} → ${pendant} → ${apres}`);
        ok(`${tel ? "téléphone" : "ordinateur"} : la page ne défile pas derrière la fenêtre`, molette === avant, `${avant} → ${molette}`); await p.close();
      }
    },
    async "glissés rapides"() {
      const p = await ouvrir({ conf: { stats: { historique: hist } } }); await ev(p, () => { statistiques(); window.OUV = 0; const r = resumePartie; resumePartie = x => { OUV++; r(x); }; scrollTo(0, 500); }); await sleep(200);
      for (let i = 0; i < 3; i++) { await geste(p, 640, 500); await sleep(50); } await sleep(400); ok("glissés rapides : aucune partie ne s'ouvre sans appui", (await ev(p, () => OUV)) === 0, `${await ev(p, () => OUV)} ouverture(s)`);
      await ev(p, () => { document.querySelectorAll(".voile").forEach(v => v.remove()); }); await jouer(p, "libre"); await sleep(200);
      const z = () => ev(p, () => Math.round((lireConfig().user_zoom || 1) * 100)), pos = await ev(p, () => { const r = document.querySelector('[aria-label="Agrandir"] svg').getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; });
      const z0 = await z(); await p.touchscreen.tap(...pos); await sleep(60); await p.touchscreen.tap(...pos); await sleep(400); ok("deux appuis rapides sur « + » : les deux comptent, sans zoom de la page", (await z()) === z0 + 20 && (await ev(p, () => visualViewport.scale)) === 1, `${z0} → ${await z()} %`);
    },
    async "rechargement après la fin"() {
      const p = await ouvrir(); await jouer(p, "marathon"); await sleep(200); await abandonner(p); await p.reload({ waitUntil: "networkidle2" }); await sleep(600);
      ok("marathon terminé puis page rechargée : menu Solo, pas de nouvelle série lancée toute seule", (await ecranActuel(p)) === "menu Solo" && !(await ev(p, () => lireConfig().marathon_en_cours)), await ecranActuel(p));
      await jouer(p, "mdj"); await sleep(200); await abandonner(p); await p.reload({ waitUntil: "networkidle2" }); await sleep(600); ok("mot du jour terminé puis page rechargée : accueil et résumé de la partie", (await ev(p, () => enAccueil && !!document.querySelector(".voile-resume:not(.cache) .resume-partie"))), await ecranActuel(p));
    },
    async "marathon dans deux onglets"() {
      const ctx = await b.createBrowserContext(), A = await ouvrir({ ctx, tel: false, haut: 860 }), motDe = p => ev(p, () => (lireConfig().marathon_en_cours || {}).mot), mots = p => ev(p, () => marathon && marathon.mots);
      await jouer(A, "marathon"); await sleep(300); const m1 = await motDe(A), B = await ouvrir({ ctx, tel: false, haut: 860 }); await jouer(B, "marathon"); await sleep(300);
      ok("deux onglets : le second reprend la même série, au même mot", (await motDe(B)) === m1);
      await taper(B, m1); await attendre(B, m => (lireConfig().marathon_en_cours || {}).mot && lireConfig().marathon_en_cours.mot !== m, 5000, m1); await sleep(300); await A.bringToFront(); await sleep(900);
      const m2 = await motDe(A), grilleA = await ev(A, () => document.querySelector(".grille").cases[0][0].textContent + document.querySelector(".grille").cases[0].length); ok("mot trouvé dans l'un : l'autre passe au même mot suivant (pas de mot joué deux fois)", (await mots(A)) === 1 && grilleA === m2[0] + m2.length, `${await mots(A)} mot, ${grilleA} pour ${m2}`);
      await B.bringToFront(); await sleep(900); await abandonner(B); const parties = await ev(B, () => lireStats().marathon.parties); await A.bringToFront(); await sleep(1500);
      const e = await ecranActuel(A); ok("série perdue dans l'un : elle s'arrête aussi dans l'autre", e !== "partie" && !(await ev(A, () => lireConfig().marathon_en_cours)), e);
      if (e === "fenêtre") await ev(A, () => document.querySelector(".voile:not(.cache) .dlg-oui").click()); await sleep(200); ok("série comptée une seule fois, puis menu Solo", parties === 1 && (await ev(A, () => lireStats().marathon.parties)) === 1 && (await ecranActuel(A)) === "menu Solo", `${parties} partie, ${await ecranActuel(A)}`);
    },
    async "stockage bloqué"() {
      const p = await ouvrir({ avant: p => p.evaluateOnNewDocument(() => { Storage.prototype.setItem = () => { throw new Error("bloqué"); }; }) });
      await ev(p, () => { const e0 = evaluer; evaluer = (t, m) => { window.MOT = m; return e0(t, m); }; }); await jouer(p, "marathon"); await sleep(2300); const avant = await ecranActuel(p);
      const essai = await ev(p, () => { const l = document.querySelector(".grille").cases[0]; return MOTS.liste.find(m => m[0] === l[0].textContent && m.length === l.length); }); await taper(p, essai); await sleep(200); const m = await ev(p, () => MOT); if (m !== essai) await taper(p, m); await sleep(2000);
      ok("navigateur qui bloque l'enregistrement : le marathon continue quand même, mot après mot", avant === "partie" && (await ecranActuel(p)) === "partie" && (await ev(p, () => marathon && marathon.mots)) === 1, `${avant}, ${await ecranActuel(p)}, ${await ev(p, () => marathon && marathon.mots)} mot`);
    },
    async "ne plus me demander"() {
      for (const cas of ["retour du téléphone", "appli fermée", "Plus tard"]) {
        const ctx = await b.createBrowserContext(), p = await ouvrir({ ctx, site: SITE + "&invite=1" }); await toucher(p);
        await ev(p, () => { Notifs.possible = () => true; Notifs.bloquees = () => false; Notifs.actives = async () => false; Notifs.invitee = false; Notifs.inviter(); }); await attendre(p, () => /Activer les notifications/.test(document.querySelector(".voile:not(.cache)")?.textContent || ""), 6000);
        await ev(p, () => document.querySelector(".voile:not(.cache) .rg-sw").click()); await sleep(100);
        if (cas === "retour du téléphone") await retour(p); else if (cas === "Plus tard") await ev(p, () => [...document.querySelectorAll(".voile:not(.cache) button")].find(x => x.textContent === "Plus tard").click());
        const ferme = cas === "appli fermée" || (await ecranActuel(p)) === "accueil"; await p.close(); const q = await ouvrir({ ctx }); ok(`« Ne plus me demander » puis ${cas} : le choix est gardé`, ferme && await ev(q, () => !!lireConfig().notifs_invite_non));
      }
    },
    async "réseau lent"() {
      const p = await ouvrir({ compteMdj: false }); await compte(p); await ralentir(p, 9000, r => r.method() === "GET" && /socle\/comptes\//.test(r.url()));
      await ev(p, () => document.querySelector(".menu-ligne.mdj button, .mdj button, button.mdj")?.click()); const attente = await attendre(p, () => enAccueil && /Chargement/.test(document.querySelector("#app").textContent), 4000); ok("réseau lent : « Chargement… » pendant l'ouverture du mot du jour", attente);
      await ev(p, () => themes()); await sleep(5500); ok("réseau lent : parti ailleurs entre-temps → le mot du jour ne s'ouvre pas par-dessus", (await ecranActuel(p)) === "thèmes", await ecranActuel(p));
      await ev(p, () => accueil()); const t0 = Date.now(); await ev(p, () => { solo("mdj"); }); await enJeu(p); const d = Date.now() - t0; ok("réseau très lent : le mot du jour s'ouvre en moins de 6 s", d < 6000, `${d} ms`);
      const t1 = Date.now(); await p.reload({ waitUntil: "domcontentloaded" }); await enJeu(p); ok("réseau très lent : page rechargée en pleine partie, reprise en moins de 7 s", Date.now() - t1 < 7000, `${Date.now() - t1} ms`);
    },
    async "fiche en retard"() {
      const p = await ouvrir(); await ev(p, () => FB.jeton()); await ralentir(p, 1500, r => r.method() === "GET"); await ev(p, () => { ficheJoueur("quelquun"); }); await jouer(p, "libre"); await sleep(6500);
      ok("réseau lent : une fiche demandée avant la partie ne s'ouvre pas pendant la partie", (await ecranActuel(p)) === "partie", await ecranActuel(p));
      await ev(p, () => accueil()); await ev(p, () => { ficheJoueur("quelquun"); }); ok("réseau lent : la fiche s'ouvre si on est resté sur la page", await attendre(p, () => !!document.querySelector(".fiche-joueur:not(.cache), .voile:not(.cache) .fiche"), 9000));
    },
    async "petit téléphone"() {
      const p = await ouvrir({ conf: { nb_essais: 8, nb_lettres_min: 7, nb_lettres_max: 7 } }); await p.setViewport({ width: 360, height: 640, isMobile: true, hasTouch: true });
      for (const m of ["marathon", "libre", "mdj"]) {
        await ev(p, () => accueil()); await jouer(p, m); await sleep(400); const r = await ev(p, () => { const q = s => document.querySelector(s)?.getBoundingClientRect(); const c = q(".cl-direct"), g = q(".zone-grille .grille"), k = q(".clavier"), a = q("button.abandonner"); return [c ? c.bottom : 0, g.top, g.bottom, k.top, k.bottom, a.top, a.bottom, innerHeight].map(Math.round); });
        ok(`petit téléphone (360 × 640, 8 essais), ${m} : grille, clavier et « Abandonner » tiennent sans se toucher`, r.every((x, i) => !i || x > r[i - 1]), r.join(" < "));
      }
      for (const l of [320, 360]) { await p.setViewport({ width: l, height: 740, isMobile: true, hasTouch: true }); await ev(p, () => themes()); await sleep(300); const [b, c] = await ev(p, () => [".theme-apercu .btn", ".theme-apercu"].map(s => Math.round(document.querySelector(s).getBoundingClientRect().right))); ok(`page Thèmes à ${l} px : le bouton reste dans son cadre`, b < c, `${b} pour ${c}`); }
    },
    async "thème personnel sur téléphone"() {
      const p = await ouvrir({ conf: { custom_themes: { "Mon thème": { fond: "#101020", texte: "#ffffff" } } } }), r = [];
      for (const l of [320, 390, 412]) { await p.setViewport({ width: l, height: 844, isMobile: true, hasTouch: true }); await ev(p, () => themes()); await sleep(250); const [d, sw] = await ev(p, () => [Math.round(document.querySelector(".carte-ajout").getBoundingClientRect().right), document.scrollingElement.scrollWidth]); if (d > l || sw > l) r.push(`${l} px : bouton jusqu'à ${d}, page de ${sw}`); }
      ok("page Thèmes avec un thème personnel : « + Créer mon thème » reste dans l'écran (toute la page glissait sur le côté)", !r.length, r.join(" ; "));
    },
    async "gros scores"() {
      const serie = { etat: { id: "abc", mots: 128, score: 234567, temps: 5000, detail: [] }, mot: "ABANDONNER", essais: 10, difficile: false, lignes: [], tc: [], inconnus: 0, ecoule: 3590 }, r = [];
      await Promise.all([[320, 568], [360, 640], [390, 844], [430, 932]].map(async ([l, h]) => {
        const p = await ouvrir({ conf: { nb_essais: 10, marathon_en_cours: serie } }); await p.setViewport({ width: l, height: h, isMobile: true, hasTouch: true }); await jouer(p, "marathon"); await sleep(400);
        const bords = f => ev(p, f).then(([a, z]) => { if (a < 0 || z > l) r.push(`${l} px : ${Math.round(a)} → ${Math.round(z)}`); });
        await bords(() => { const s = document.querySelector(".stats"); return [s.firstElementChild.getBoundingClientRect().left, s.lastElementChild.getBoundingClientRect().right]; });
        await abandonner(p); await sleep(200); await bords(() => { const t = [...document.querySelectorAll(".voile:not(.cache) .tuile")].map(e => e.getBoundingClientRect()); return [Math.min(...t.map(q => q.left)), Math.max(...t.map(q => q.right))]; });
      }));
      ok("long Marathon : les chiffres (temps, score, essai, mots, total) et le mot de l'écran de résultat tiennent dans l'écran", !r.length, r.join(" ; "));
    },
    async "grille agrandie"() {
      await Promise.all([[390, 844, 6], [360, 640, 10], [768, 1024, 10]].map(async ([l, h, n]) => {
        const p = await ouvrir({ conf: { nb_lettres_min: n, nb_lettres_max: n, user_zoom: 1.6 } }); await p.setViewport({ width: l, height: h, isMobile: true, hasTouch: true });
        for (const m of ["libre", "marathon"]) { await ev(p, () => accueil()); await jouer(p, m); await sleep(300); const [g, d, L] = await ev(p, () => { const r = document.querySelector(".zone-grille .grille").getBoundingClientRect(); return [r.left, r.right, Math.max(innerWidth, document.scrollingElement.scrollWidth)]; }); ok(`taille 160 %, ${m}, mot de ${n} lettres à ${l} px : la grille reste entière à l'écran`, g >= 0 && d <= l && L === l, `${Math.round(g)} → ${Math.round(d)}`); }
      }));
    },
    async "fenêtre redimensionnée"() {
      await Promise.all(["libre", "marathon"].map(async m => {
        const p = await ouvrir({ tel: false, haut: 900, conf: { nb_lettres_min: 9, nb_lettres_max: 9 } }); await p.setViewport({ width: 1500, height: 900 }); await jouer(p, m); const r = [];
        for (const l of [960, 700, 420, 1500]) {
          await p.setViewport({ width: l, height: 900 }); await sleep(400);
          r.push(...await ev(p, () => { const q = s => { const e = document.querySelector(s), x = e && e.getBoundingClientRect(); return x && x.width ? x : null; }, g = q(".zone-grille .grille"), k = q(".clavier"), c = q(".cl-cote"), d = q(".cl-direct"), x = [];
            if (g.left < 0 || g.right > innerWidth || k.left < 0 || k.right > innerWidth || document.scrollingElement.scrollWidth > innerWidth) x.push(`${innerWidth} px : coupé (grille ${Math.round(g.left)} → ${Math.round(g.right)}, clavier ${Math.round(k.left)} → ${Math.round(k.right)})`);
            if (c && c.right > Math.min(g.left, k.left) && c.bottom > g.top) x.push(`${innerWidth} px : classement sur la grille`); if (document.querySelector(".cl-l.moi") && !c === !d) x.push(`${innerWidth} px : classement affiché ${c ? "deux fois" : "nulle part"}`); return x; }));
        }
        ok(`fenêtre de l'ordinateur réduite puis agrandie en pleine partie (${m}) : rien n'est coupé ni recouvert`, !r.length, r.join(" ; "));
      }));
    },
    async "mots ratés"() {
      let rater = 2; const p = await ouvrir({ avant: async p => { await p.setRequestInterception(true); p.on("request", r => { if (/mots.*\.txt/.test(r.url()) && rater > 0) { rater--; return r.respond({ status: 503, contentType: "text/html", body: "<html>\nindisponible\n</html>" }); } r.continue().catch(() => {}); }); } });
      await ev(p, () => { solo("libre").catch(() => {}); }); ok("liste des mots ratée au premier essai : la partie s'ouvre quand même", await enJeu(p) && await ev(p, () => MOTS.liste.length > 20000), await ev(p, () => MOTS.liste.length));
      let coupe = true; const q = await ouvrir({ avant: async p => { await p.setBypassServiceWorker(true); await p.setRequestInterception(true); p.on("request", r => { if (coupe && /mots.*\.txt/.test(r.url())) return r.abort(); r.continue().catch(() => {}); }); } }); await ev(q, () => { solo("libre").catch(() => {}); });
      ok("liste des mots impossible à charger : un message l'explique", await attendre(q, () => /mots/i.test(document.querySelector(".voile:not(.cache)")?.textContent || ""), 9000), await ecranActuel(q));
      await ev(q, () => document.querySelector(".voile:not(.cache) .dlg-oui")?.click()); coupe = false; await ev(q, () => { solo("libre").catch(() => {}); }); ok("réseau revenu : la partie s'ouvre à l'appui suivant, sans recharger la page", await enJeu(q));
    },
    async "fenêtre ouverte sur l'accueil"() {
      const p = await ouvrir(); await compte(p); await calme(p); await ev(p, () => { informer("Test", "Fenêtre"); }); await sleep(150);
      await ev(p, async () => { const d = JSON.parse(Compte.donnees()); Object.assign(d.smout_config, { user_zoom: 1.3, mdj_serie: 7, mdj_dernier_gagne: aujourdhui() }); await FB.ok("PUT", `/socle/comptes/${FB.uid}/smout`, { maj: { ".sv": "timestamp" }, donnees: JSON.stringify(d) }); await Compte.tirer(); }); await sleep(400);
      ok("avancement reçu d'un autre appareil : la fenêtre ouverte sur l'accueil ne se ferme pas toute seule", (await ecranActuel(p)) === "fenêtre" && (await ev(p, () => lireConfig().user_zoom)) === 1.3, await ecranActuel(p));
      await ev(p, () => document.querySelector(".voile:not(.cache) .dlg-oui")?.click()); ok("fenêtre fermée : l'accueil se met à jour (série)", await attendre(p, () => enAccueil && /Série 7/.test(document.querySelector("#app").textContent), 2500));
    },
    async "retour sur l'appli"() {
      const cacher = (p, v) => ev(p, v => { Object.defineProperty(document, "hidden", { value: v, configurable: true }); const heure = Date.now; if (!v) Date.now = () => heure() + 20000; document.dispatchEvent(new Event("visibilitychange")); Date.now = heure; }, v);  // retour après 20 s d'absence
      const p = await ouvrir({ haut: 420 }); await compte(p); await sleep(500); await ev(p, () => scrollTo(0, 250)); await sleep(150); const y0 = await ev(p, () => Math.round(scrollY)); await cacher(p, true); await sleep(100); await cacher(p, false); await sleep(300);
      ok("retour sur le jeu après une absence : l'accueil se rafraîchit sans remonter en haut", y0 > 50 && (await ev(p, () => Math.round(scrollY))) === y0, `${y0} → ${await ev(p, () => Math.round(scrollY))}`);
      const lu = () => ev(p, async () => JSON.parse((await FB.get(`/socle/comptes/${FB.uid}/smout`)).donnees).smout_config.user_zoom); await sleep(2500); const envoi = p.waitForRequest(r => r.method() === "PUT" && /socle\/comptes\/\w+\/smout\./.test(r.url()), { timeout: 1200 }).then(() => true, () => false); await ev(p, () => { majConfig({ user_zoom: 1.4 }); }); await cacher(p, true); const parti = await envoi; let z; for (let i = 0; i < 40 && (z = await lu()) !== 1.4; i++) await sleep(150); ok("appli quittée juste après un changement : il part au compte tout de suite", parti && z === 1.4, `${parti ? "parti" : "en attente"}, ${z}`);
      await ev(p, async () => { const d = JSON.parse(Compte.donnees()); d.smout_config.user_zoom = 0.8; await FB.ok("PUT", `/socle/comptes/${FB.uid}/smout`, { maj: { ".sv": "timestamp" }, donnees: JSON.stringify(d) }); }); await cacher(p, false);
      ok("retour sur le jeu : ce qui a changé sur un autre appareil arrive aussitôt", await attendre(p, () => lireConfig().user_zoom === 0.8, 2500));
    },
  };
  const noms = Object.keys(essais).filter(n => !process.argv[2] || n.includes(process.argv[2]));
  await Promise.all(noms.map(n => essais[n]().catch(e => ok(n + " : essai interrompu", false, e.message))));
  ok("aucune erreur JavaScript", !err.length, err.join(" | "));
  console.log(`${res.filter(Boolean).length}/${res.length} conformes`); await b.close(); process.exit(res.every(Boolean) ? 0 : 1);
})().catch(e => { console.log("EXCEPTION", e); process.exit(1); });
