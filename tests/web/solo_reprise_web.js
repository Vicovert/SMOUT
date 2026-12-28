// 11.34 : partie normale (Solo) gardée quand on la quitte, qu'on recharge ou qu'on ferme la page : reprise au même mot, avec ses essais, son temps et ses réglages,
// sur l'appareil et, avec un compte, sur les autres. Une seule partie par compte, la plus avancée ; finie, elle ne revient pas et n'est comptée qu'une fois.
// Chaque essai a ses propres appareils. Un seul : node solo_reprise_web.js "nom"
const puppeteer = require("puppeteer-core");
const sleep = ms => new Promise(r => setTimeout(r, ms));
const SITE = process.env.SMOUT_SITE || "http://127.0.0.1:8000/?test=1&fb=http://127.0.0.1:9000/";
const res = []; const ok = (n, c, i = "") => { res.push(!!c); console.log((c ? "OK    " : "ÉCHEC ") + n + (i !== "" && !c ? "  — " + i : "")); };
(async () => {
  const b = await puppeteer.launch({ executablePath: process.env.CHROME || "/usr/bin/google-chrome", headless: "new", args: ["--no-sandbox"] });
  const err = [], ev = (p, f, ...a) => p.evaluate(f, ...a), J = JSON.stringify; let num = 0;
  const attendre = async (p, f, t = 8000, ...a) => { const fin = Date.now() + t; while (Date.now() < fin) { try { if (await ev(p, f, ...a)) return true; } catch (e) {} await sleep(80); } return false; };
  const page = async ctx => { const p = await ctx.newPage(); await p.setViewport({ width: 390, height: 844, isMobile: true, hasTouch: true }); p.on("pageerror", e => err.push(e.message)); p.envois = []; p.on("request", r => { if (r.method() === "PUT") p.envois.push(r.url()); }); return p; };
  const appareil = async (nom, conf = {}) => {
    const p = await page(await b.createBrowserContext());
    await p.evaluateOnNewDocument((n, c) => { if (!localStorage.getItem("i_test")) { localStorage.setItem("smout_config", JSON.stringify(Object.assign({ pseudo: n }, c))); localStorage.setItem("i_test", "1"); } }, nom, conf);
    await p.goto(SITE, { waitUntil: "networkidle2" }); await ev(p, () => FB.jeton()); return p;
  };
  const adresse = () => `sr${++num}x${Date.now()}@test.fr`, creer = (p, m) => ev(p, m => Compte.creer(m, "secret1"), m), connecter = (p, m) => ev(p, m => Compte.connecter(m, "secret1"), m);
  const duo = async () => { const nom = `SR${++num}${Date.now() % 1e4}`, mail = adresse(), A = await appareil(nom); await creer(A, mail); await ev(A, () => { enregistrerPartie("mdj", true, 3, 0, "SALON", "", 50); return Compte.pousser(); }); const B = await appareil(nom); await connecter(B, mail); await sleep(300); A.mail = B.mail = mail; return [A, B]; };
  const envoyer = p => ev(p, () => Compte.pousser()), relire = p => ev(p, () => Compte.actualiser()), retour = p => ev(p, () => window.dispatchEvent(new Event("focus")));
  const menu = p => ev(p, () => menuSolo()), carte = p => ev(p, () => document.querySelector(".carte-menu.hero .s").textContent.replace(/\s/g, " "));
  const jouer = async p => { await ev(p, () => { document.querySelector(".carte-menu.hero") ? document.querySelector(".carte-menu.hero").click() : solo("libre"); }); await attendre(p, () => !!document.querySelector(".clavier")); await sleep(150); };
  const partie = p => ev(p, () => { const s = lireConfig().libre_en_cours; return s ? { id: s.id, mot: s.mot, lignes: s.lignes, essais: s.essais } : null; });
  const ecran = p => ev(p, () => { const g = document.querySelector(".grille"), f = document.querySelector(".voile:not(.cache)"), st = n => { const x = [...document.querySelectorAll(".stat")].find(e => e.textContent.startsWith(n)); return x ? x.querySelector(".v").textContent : ""; };
    return { partie: !!g, rempli: g ? g.cases.filter(l => l[1].textContent).map(l => l.map(t => t.textContent).join("")) : [], lignes: g ? g.cases.length : 0, temps: st("Temps"), essai: st("Essai"), fenetre: f ? f.textContent : "" }; });
  const sec = x => { const m = /(\d+):(\d+)/.exec(x) || [0, 0, 0]; return m[1] * 60 + +m[2]; };
  const taper = (p, m) => ev(p, m => { for (const key of [...m.slice(1), "Enter"]) document.onkeydown(new KeyboardEvent("keydown", { key })); }, m);
  const rater = async p => { const f = await ev(p, () => { const s = lireConfig().libre_en_cours; return MOTS.liste.find(x => x.length === s.mot.length && x[0] === s.mot[0] && x !== s.mot && !s.lignes.includes(x)); }); await taper(p, f); await sleep(120); return f; };
  const abandonner = async p => { await ev(p, () => document.querySelector("button.abandonner").click()); await sleep(150); await ev(p, () => document.querySelector(".voile:not(.cache) .dlg-oui").click()); await sleep(200); };
  const fleche = p => ev(p, () => { const r = document.querySelector('button.icone[aria-label="Retour"]'); if (r) r.click(); return r ? r.textContent.trim() : null; });
  const stats = p => ev(p, () => { const s = lireStats(); return [s.solo.parties, s.solo.victoires, s.historique.filter(x => x.g === "solo").length]; });

  const essais = {
    async "sur l'appareil"() {
      const p = await appareil("SEUL"); await menu(p); const neuve = await carte(p); await jouer(p); const f1 = await rater(p), f2 = await rater(p); await sleep(1300); const a = await partie(p), t1 = sec((await ecran(p)).temps);
      const r = await fleche(p); await sleep(150); const c = await carte(p); ok("flèche « Solo » : retour au menu sans rien demander, la partie y est « En cours »", r === "Solo" && c === `En cours · ${a.mot.length} lettres · essai 3 / ${a.essais}` && neuve === "Partie normale · un mot, à votre rythme", J([r, neuve, c]));
      await sleep(1500); await jouer(p); let e = await ecran(p); ok("reprise : même mot, mêmes essais, temps gardé sans l'absence", J(await partie(p)) === J(a) && J(e.rempli) === J([f1, f2]) && /^3/.test(e.essai) && sec(e.temps) >= t1 && sec(e.temps) <= t1 + 1, J([a, e, t1]));
      await p.reload({ waitUntil: "networkidle2" }); await attendre(p, () => !!document.querySelector(".clavier"), 4000); e = await ecran(p); ok("page rechargée en pleine partie : elle se rouvre aussitôt, au même point", e.partie && J(await partie(p)) === J(a) && J(e.rempli) === J([f1, f2]), J(e));
      const q = await page(p.browserContext()); await p.close(); await q.goto(SITE, { waitUntil: "networkidle2" }); await menu(q); await jouer(q); e = await ecran(q); ok("appli fermée puis rouverte : la partie est toujours là", J(await partie(q)) === J(a) && J(e.rempli) === J([f1, f2]), J(e));
      await q.touchscreen.tap(8, 8); await sleep(150); await ev(q, () => history.back()); await sleep(500); ok("retour du téléphone : menu Solo, sans « partie perdue », la partie est gardée", /^En cours/.test(await carte(q).catch(() => "")) && !(await ecran(q)).fenetre && J(await partie(q)) === J(a), J(await ecran(q)));
      await jouer(q); await taper(q, a.mot); await sleep(250); ok("mot trouvé : comptée une fois, avec le bon nombre d'essais", J(await stats(q)) === J([1, 1, 1]) && (await ev(q, () => lireStats().historique[0].e)) === 3 && !(await partie(q)), J([await stats(q), await partie(q)]));
      await q.reload({ waitUntil: "networkidle2" }); await sleep(300); ok("page rechargée après la fin : menu Solo, pas une nouvelle partie", !(await ecran(q)).partie && (await carte(q)) === neuve, J(await ecran(q)));
      await jouer(q); const n = await partie(q); await abandonner(q); await ev(q, () => [...document.querySelectorAll("button")].find(x => x.textContent === "Rejouer").click()); await sleep(400); const n2 = await partie(q); ok("abandon puis « Rejouer » : un autre mot, une autre partie", !!n && !!n2 && n.id !== n2.id && n2.lignes.length === 0 && J(await stats(q)) === J([2, 1, 2]), J([n, n2, await stats(q)]));
    },
    async "réglages"() {
      const p = await appareil("REGL", { nb_essais: 6, nb_lettres_min: 6, nb_lettres_max: 6 }); await jouer(p); const a = await partie(p); await fleche(p); await sleep(100); ok("aucun essai joué : pas de « En cours »", !/En cours/.test(await carte(p)), await carte(p));
      await jouer(p); ok("aucun essai joué, mêmes réglages : le même mot (pas de tirage au choix)", (await partie(p)).mot === a.mot, J([a, await partie(p)])); await fleche(p);
      await ev(p, () => majConfig({ nb_essais: 8, nb_lettres_min: 9, nb_lettres_max: 9 })); await menu(p); await jouer(p); const c = await partie(p); ok("aucun essai joué, réglages changés : nouvelle partie avec les nouveaux réglages", c.id !== a.id && c.mot.length === 9 && (await ecran(p)).lignes === 8, J(c));
      await rater(p); await fleche(p); await ev(p, () => majConfig({ nb_essais: 5, nb_lettres_min: 6, nb_lettres_max: 6 })); await menu(p); await jouer(p); ok("un essai joué, réglages changés : la partie se finit avec les siens", (await partie(p)).id === c.id && (await ecran(p)).lignes === 8 && (await ecran(p)).rempli.length === 1, J(await ecran(p)));
      const d = await appareil("DUR", { difficile: true }); await jouer(d); await ev(d, () => { const s = lireConfig().libre_en_cours; for (const key of ["Z".repeat(s.mot.length - 1)].join("").split("").concat("Enter")) document.onkeydown(new KeyboardEvent("keydown", { key })); }); const inc = await ev(d, () => lireConfig().libre_en_cours.inconnus);
      await ev(d, () => { for (let i = 0; i < 12; i++) document.onkeydown(new KeyboardEvent("keydown", { key: "Backspace" })); }); await rater(d); await fleche(d); await ev(d, () => majConfig({ difficile: false })); await menu(d); await jouer(d); ok("mode difficile et mots inconnus (score) gardés aussi", inc === 1 && await ev(d, () => /difficile/.test(document.querySelector(".entete").textContent) && lireConfig().libre_en_cours.inconnus === 1), J(inc));
    },
    async "deux appareils"() {
      const [A, B] = await duo(); await jouer(A); const f = await rater(A); await sleep(1100); await ev(A, () => window.dispatchEvent(new Event("blur"))); await sleep(300); const a = await partie(A);
      await menu(B); ok("autre appareil, menu Solo : la partie y est « En cours », sans rien recharger", await attendre(B, () => /^En cours/.test(document.querySelector(".carte-menu.hero .s").textContent)), await carte(B));
      await jouer(B); const e = await ecran(B); ok("reprise au même mot, avec l'essai et le temps", J(await partie(B)) === J(a) && J(e.rempli) === J([f]) && sec(e.temps) >= 1, J([a, e]));
      const f2 = await rater(B); await envoyer(B); await retour(A); ok("essai joué sur l'un : l'autre, resté ouvert, le montre dès qu'on y revient", await attendre(A, m => document.querySelector(".grille").cases[1].map(t => t.textContent).join("") === m, 4000, f2), J(await ecran(A)));
      await taper(B, a.mot); await sleep(300); await envoyer(B); await retour(A); ok("partie finie sur l'un : elle s'arrête sur l'autre, avec un message", await attendre(A, () => !document.querySelector(".grille") && /autre appareil/.test((document.querySelector(".voile:not(.cache)") || {}).textContent || ""), 4000) && !(await partie(A)), J(await ecran(A)));
      ok("comptée une seule fois", J(await stats(A)) === J([1, 1, 1]) && J(await stats(B)) === J([1, 1, 1]), J([await stats(A), await stats(B)]));
    },
    async "deux parties"() {
      const [A, B] = await duo(); await B.setOfflineMode(true); await jouer(A); await rater(A); await rater(A); await envoyer(A); const a = await partie(A); await jouer(B); await rater(B); await B.setOfflineMode(false); await envoyer(B);
      ok("deux parties différentes : la plus avancée reste, l'autre s'arrête avec un message", await attendre(B, () => /plus avancée/.test((document.querySelector(".voile:not(.cache)") || {}).textContent || ""), 4000) && J(await partie(B)) === J(a), J([a, await partie(B), await ecran(B)]));
      await relire(A); ok("l'autre appareil n'est pas dérangé, rien n'est compté", (await ecran(A)).partie && !(await ecran(A)).fenetre && J(await partie(A)) === J(a) && J(await stats(B)) === J([0, 0, 0]), J([await ecran(A), await stats(B)]));
    },
    async "appareil en retard"() {
      const [A, B] = await duo(); await jouer(A); await rater(A); await envoyer(A); await relire(B); await B.setOfflineMode(true); await abandonner(A); await envoyer(A); await jouer(B); await rater(B); await B.setOfflineMode(false); await envoyer(B); await sleep(400); await relire(A);
      ok("partie finie ailleurs, continuée sans réseau : elle ne revient pas et n'est comptée qu'une fois", !(await partie(A)) && !(await partie(B)) && J(await stats(A)) === J([1, 0, 1]) && J(await stats(B)) === J([1, 0, 1]), J([await partie(A), await partie(B), await stats(A), await stats(B)]));
    },
    async "compte sans la partie"() {  // un envoi qui ne connaît pas la partie (appareil pas encore à jour) ne la coupe pas
      const [A] = await duo(); await jouer(A); await rater(A); await envoyer(A); const a = await partie(A);
      await ev(A, async () => { const r = await FB.get(`/socle/comptes/${FB.uid}/smout`), d = JSON.parse(r.donnees); delete d.smout_config.libre_en_cours; delete d.smout_config.libre_finies; d.smout_config.nb_essais = 5; return FB.ok("PUT", `/socle/comptes/${FB.uid}/smout`, { maj: SV, donnees: JSON.stringify(d) }); });
      await relire(A); await sleep(300); ok("partie absente du compte sans être finie : elle continue", J(await partie(A)) === J(a) && (await ecran(A)).partie && !(await ecran(A)).fenetre && (await ev(A, () => lireConfig().nb_essais)) === 5, J([a, await partie(A)]));
    },
    async "connexion et déconnexion"() {
      const nom = `CD${Date.now() % 1e5}`, mail = adresse(), A = await appareil(nom); await jouer(A); await rater(A); const a = await partie(A); await menu(A); await creer(A, mail); await sleep(300); ok("compte créé pendant une partie : elle continue", J(await partie(A)) === J(a)); await envoyer(A);
      await ev(A, () => Compte.deconnecter()); ok("déconnexion : la partie reste sur le compte, pas sur l'appareil", !(await partie(A)), J(await partie(A))); await connecter(A, mail); await sleep(300); ok("reconnexion : elle est de retour", J(await partie(A)) === J(a), J([a, await partie(A)]));
      const m2 = adresse(), C = await appareil("AU" + Date.now() % 1e5); await creer(C, m2); await ev(C, () => { enregistrerPartie("solo", true, 3, 900, "SALON", "", 50); return Compte.pousser(); }); await ev(A, () => Compte.deconnecter()); await connecter(A, m2); await sleep(300); ok("autre compte sur le même appareil : il ne reçoit pas la partie du premier", !(await partie(A)), J(await partie(A)));
    },
    async "envois et onglets"() {
      const [A] = await duo(); await jouer(A); await sleep(2600); A.envois.length = 0; await sleep(4000); ok("sans rien taper : aucun envoi du compte (le temps reste sur l'appareil)", !A.envois.some(u => /socle\/comptes\//.test(u)), J(A.envois));
      const p = await appareil("ONGL"); await jouer(p); await rater(p); const a = await partie(p), q = await page(p.browserContext()); await q.goto(SITE, { waitUntil: "networkidle2" }); await menu(q); await jouer(q); const f2 = await rater(q); await p.bringToFront();
      ok("deux onglets : l'essai joué dans l'un arrive dans l'autre", await attendre(p, m => document.querySelector(".grille")?.cases[1].map(t => t.textContent).join("") === m, 4000, f2), J(await ecran(p))); await q.bringToFront(); await taper(q, a.mot); await p.bringToFront();
      ok("deux onglets : finie dans l'un, elle s'arrête dans l'autre et n'est comptée qu'une fois", await attendre(p, () => !document.querySelector(".grille") && !!document.querySelector(".voile:not(.cache)"), 4000) && J(await stats(p)) === J([1, 1, 1]), J([await ecran(p), await stats(p)]));
    },
    async "calculs"() {
      const p = await appareil("CALC"), r = await ev(p, () => { const s = (id, n, t, ecoule, inconnus) => ({ id, t, mot: "SALON", essais: 6, difficile: false, lignes: ["SABLE", "SABOT", "SALLE"].slice(0, n), tc: [], inconnus: inconnus || 0, ecoule: ecoule || 0 });
        const f = (l, c, fl, fc) => { const un = (x, y, fx, fy) => { const z = fusionLibre({ libre_en_cours: x, libre_finies: fx }, { libre_en_cours: y, libre_finies: fy }).libre_en_cours; return z ? `${z.id} ${z.lignes.length} ${z.ecoule} ${z.inconnus}` : "–"; }; const u = un(l, c, fl, fc), v = un(c, l, fc, fl); return u === v ? u : `${u} / ${v}`; };
        return [f(s("a", 1, 5, 20), s("a", 2, 5, 9, 2)), f(s("a", 2, 1), s("b", 1, 9)), f(s("a", 1, 1), s("b", 1, 9)), f(s("a", 3, 1), null, null, [{ id: "a", e: 1 }]), f(s("a", 1, 1), null), f(null, null), f({ id: "a", mot: 3 }, s("b", 0, 1))]; });
      ok("calcul : même résultat dans les deux sens (le plus d'essais, puis la plus récente ; temps jamais en baisse ; finie : jamais de retour)", J(r) === J(["a 2 20 2", "a 2 0 0", "b 1 0 0", "–", "a 1 0 0", "–", "b 0 0 0"]), J(r));
    },
  };
  const noms = process.argv[2] ? Object.keys(essais).filter(n => n.includes(process.argv[2])) : Object.keys(essais);
  const file = [...noms], un = async () => { let n; while ((n = file.shift())) await essais[n]().catch(e => ok(n + " : essai interrompu", false, e.message)); }; await Promise.all([un(), un(), un(), un()]);  // quatre à la fois
  ok("aucune erreur JavaScript", !err.length, err.join(" | "));
  console.log(`${res.filter(Boolean).length}/${res.length} conformes`); await b.close(); process.exit(res.every(Boolean) ? 0 : 1);
})().catch(e => { console.log("EXCEPTION", e); process.exit(1); });
