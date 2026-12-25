// 11.33 : la série de Marathon en cours est gardée sur le compte : reprise sur un autre appareil au même mot, avec ses essais, son temps et son total.
// Une seule série par compte, la plus avancée (choisi par Victor) ; elle ne disparaît que si elle est vraiment finie, et une série finie ne revient pas.
// Chaque essai a son propre compte et deux appareils. Un seul : node marathon_compte_web.js "nom"
const puppeteer = require("puppeteer-core");
const sleep = ms => new Promise(r => setTimeout(r, ms));
const BASE = "http://127.0.0.1:9000", SITE = process.env.SMOUT_SITE || "http://127.0.0.1:8000/?test=1&fb=http://127.0.0.1:9000/";
const res = []; const ok = (n, c, i = "") => { res.push(!!c); console.log((c ? "OK    " : "ÉCHEC ") + n + (i !== "" && !c ? "  — " + i : "")); };
(async () => {
  const b = await puppeteer.launch({ executablePath: process.env.CHROME || "/usr/bin/google-chrome", headless: "new", args: ["--no-sandbox"] });
  const err = [], ev = (p, f, ...a) => p.evaluate(f, ...a), J = JSON.stringify; let num = 0;
  const attendre = async (p, f, t = 8000, ...a) => { const fin = Date.now() + t; while (Date.now() < fin) { try { if (await ev(p, f, ...a)) return true; } catch (e) {} await sleep(80); } return false; };
  const appareil = async (nom, conf = {}) => {
    const p = await (await b.createBrowserContext()).newPage(); await p.setViewport({ width: 390, height: 844, isMobile: true, hasTouch: true }); p.on("pageerror", e => err.push(e.message));
    await p.evaluateOnNewDocument(() => { const f = window.fetch; window.fetch = async (u, o) => { if (window.localStorage.getItem("lent") && /socle\/comptes\//.test(u)) await new Promise(r => setTimeout(r, 3000)); return f(u, o); }; });
    p.envois = []; p.on("request", r => { if (r.method() === "PUT") p.envois.push(r.url()); });
    await p.evaluateOnNewDocument((n, c) => { if (!localStorage.getItem("i_test")) { localStorage.setItem("smout_config", JSON.stringify(Object.assign({ pseudo: n }, c))); localStorage.setItem("i_test", "1"); } }, nom, conf);
    await p.goto(SITE, { waitUntil: "networkidle2" }); await ev(p, () => FB.jeton()); return p;
  };
  const adresse = () => `mc${++num}x${Date.now()}@test.fr`, creer = (p, m) => ev(p, m => Compte.creer(m, "secret1"), m), connecter = (p, m) => ev(p, m => Compte.connecter(m, "secret1"), m);
  const duo = async () => { const nom = `MC${++num}${Date.now() % 1e4}`, mail = adresse(), A = await appareil(nom); await creer(A, mail); await ev(A, () => { enregistrerPartie("solo", true, 3, 900, "SALON", "", 50); return Compte.pousser(); }); const B = await appareil(nom); await connecter(B, mail); await sleep(300); A.mail = B.mail = mail; return [A, B]; };
  const envoyer = p => ev(p, () => Compte.pousser()), relire = p => ev(p, () => Compte.actualiser());
  const menu = p => ev(p, () => menuSolo()), carte = p => ev(p, () => document.querySelector(".carte-menu.marathon .s").textContent.replace(/\s/g, " "));
  const jouer = async p => { await ev(p, () => { solo("marathon"); }); await attendre(p, () => !!document.querySelector(".clavier")); await sleep(200); };
  const serie = p => ev(p, () => { const s = lireConfig().marathon_en_cours; return s ? { id: s.etat.id, mots: s.etat.mots, score: Math.trunc(s.etat.score), mot: s.mot, lignes: s.lignes || [] } : null; });
  const ecran = p => ev(p, () => { const g = document.querySelector(".grille"), f = document.querySelector(".voile:not(.cache)"); return { partie: !!g, mots: marathon && marathon.mots, rempli: g ? g.cases.filter(l => l[1].textContent).length : 0, fenetre: f ? f.textContent : "" }; });
  const taper = (p, m) => ev(p, m => { for (const key of [...m.slice(1), "Enter"]) document.onkeydown(new KeyboardEvent("keydown", { key })); }, m);
  const trouver = async p => { const m = (await serie(p)).mot; await taper(p, m); await attendre(p, x => { const s = lireConfig().marathon_en_cours; return s && s.mot && s.mot !== x && !!document.querySelector(".clavier"); }, 6000, m); await sleep(150); };
  const rater = async p => { const f = await ev(p, () => { const s = lireConfig().marathon_en_cours; return MOTS.liste.find(x => x.length === s.mot.length && x[0] === s.mot[0] && x !== s.mot && !(s.lignes || []).includes(x)); }); await taper(p, f); await sleep(150); return f; };
  const abandonner = async p => { await ev(p, () => document.querySelector("button.abandonner").click()); await sleep(150); await ev(p, () => document.querySelector(".voile:not(.cache) .dlg-oui").click()); await sleep(250); };
  const stats = p => ev(p, () => { const s = lireStats(); return { parties: s.marathon.parties, hist: s.historique.filter(x => x.g === "marathon").map(x => `${x.id}:${x.e}${x.c ? "c" : ""}`) }; });
  const live = async p => { const u = await ev(p, () => FB.uid); return (((await (await fetch(BASE + "/__admin.json")).json()).smout || {}).classements || {}).marathon_live?.[u] || null; };

  const essais = {
    async "reprise sur l'autre appareil"() {
      const [A, B] = await duo(); await jouer(A); await trouver(A); const faux = await rater(A); await sleep(1200); await ev(A, () => window.dispatchEvent(new Event("blur"))); await sleep(400); const a = await serie(A);
      await menu(B); ok("autre appareil, menu Solo : la série y est « En cours », sans rien recharger", await attendre(B, () => /En cours · 1 mot ·/.test(document.querySelector(".carte-menu.marathon .s").textContent)), await carte(B));
      await jouer(B); const s = await serie(B), e = await ecran(B), t = await ev(B, () => lireConfig().marathon_en_cours.ecoule);
      ok("reprise au même mot, avec l'essai déjà joué, le même total et le temps passé", J(s) === J(a) && s.lignes[0] === faux && e.rempli === 1 && e.mots === 1 && t >= 1, J([a, s, e, t]));
      await trouver(B); await sleep(200); await envoyer(B); const b2 = await serie(B); await ev(A, () => window.dispatchEvent(new Event("focus")));
      ok("mot trouvé sur l'un : l'autre, resté ouvert, passe au même mot suivant dès qu'on y revient", await attendre(A, () => marathon && marathon.mots === 2 && document.querySelector(".grille").cases.every(l => !l[1].textContent)) && J(await serie(A)) === J(b2), J([await serie(A), b2]));
      await abandonner(B); await envoyer(B); await ev(A, () => window.dispatchEvent(new Event("focus")));
      ok("série perdue sur l'un : elle s'arrête sur l'autre, avec un message", await attendre(A, () => !document.querySelector(".grille") && /autre appareil/.test((document.querySelector(".voile:not(.cache)") || {}).textContent || "")) && !(await serie(A)), J(await ecran(A)));
      const [sa, sb] = [await stats(A), await stats(B)]; ok("série comptée une seule fois, une seule ligne, terminée", sa.parties === 1 && sb.parties === 1 && sa.hist.length === 1 && J(sa.hist) === J([`${a.id}:2`]) && J(sa.hist) === J(sb.hist), J([sa, sb])); ok("plus en cours dans le classement", !(await live(A)));
    },
    async "deux séries"() {
      const [A, B] = await duo(); await B.setOfflineMode(true); await jouer(A); await trouver(A); await trouver(A); await envoyer(A); const a = await serie(A);
      await jouer(B); await trouver(B); await rater(B); const z = await serie(B); await B.setOfflineMode(false); await envoyer(B);
      ok("deux séries différentes : la plus avancée reste, l'autre s'arrête avec un message", await attendre(B, () => /plus avancée/.test((document.querySelector(".voile:not(.cache)") || {}).textContent || "")) && z.id !== a.id && J(await serie(B)) === J(a), J([a, z, await serie(B), await ecran(B)]));
      await relire(A); ok("l'autre appareil garde sa partie, sans être dérangé", J(await serie(A)) === J(a) && (await ecran(A)).partie && !(await ecran(A)).fenetre, J([await serie(A), await ecran(A)]));
      const h = await stats(B); ok("dernières parties : la série arrêtée n'est plus « en cours », celle qui reste l'est", J(h.hist.sort()) === J([`${a.id}:2c`, `${z.id}:1`].sort()) && !h.parties, J(h));
      ok("classement : la série annoncée est celle qui reste", (await live(A))?.mots === 2, J(await live(A)));
    },
    async "appareil en retard"() {
      const [A, B] = await duo(); await jouer(A); await trouver(A); await envoyer(A); await relire(B); await B.setOfflineMode(true); await abandonner(A); await envoyer(A); await ev(A, () => { const s = lireStats(); s.historique = []; majConfig({ stats: s }); return Compte.pousser(); });
      await jouer(B); await rater(B); await B.setOfflineMode(false); await envoyer(B); await sleep(1300); await relire(A);
      ok("série finie ailleurs, même sortie des dernières parties : elle ne revient pas", !(await serie(A)) && !(await serie(B)), J([await serie(A), await serie(B)]));
    },
    async "abandon sur un appareil en retard"() {
      const [A, B] = await duo(); await jouer(A); await envoyer(A); await relire(B); await B.setOfflineMode(true); await trouver(A); await trouver(A); await envoyer(A); const a = await serie(A);
      await jouer(B); await abandonner(B); await B.setOfflineMode(false); await envoyer(B); await relire(A); ok("vieille copie abandonnée sans réseau : la série, plus avancée ailleurs, continue", J(await serie(A)) === J(a) && J(await serie(B)) === J(a) && (await ecran(A)).partie, J([a, await serie(A), await serie(B)]));
      ok("elle est de nouveau annoncée dans le classement", await (async () => { for (let i = 0; i < 30; i++) { await ev(B, () => Classements.suivreDirect()); if ((await live(A))?.mots === 2) return true; await sleep(100); } return false; })(), J(await live(A)));
    },
    async "compte sans la série"() {  // un envoi qui ne connaît pas la série (appli pas encore à jour, avancement corrigé) ne la coupe pas
      const [A] = await duo(); await jouer(A); await trouver(A); await envoyer(A); const a = await serie(A);
      await ev(A, async () => { const r = await FB.get(`/socle/comptes/${FB.uid}/smout`), d = JSON.parse(r.donnees); delete d.smout_config.marathon_en_cours; delete d.smout_config.marathon_finies; d.smout_config.user_zoom = 1.1; return FB.ok("PUT", `/socle/comptes/${FB.uid}/smout`, { maj: SV, donnees: JSON.stringify(d) }); });
      await relire(A); await sleep(300); await envoyer(A); const c = await ev(A, async () => (JSON.parse((await FB.get(`/socle/comptes/${FB.uid}/smout`)).donnees).smout_config.marathon_en_cours || {}).etat);
      ok("série absente du compte sans être finie : la partie continue, et elle y est remise", J(await serie(A)) === J(a) && (await ecran(A)).partie && !(await ecran(A)).fenetre && !!c && c.id === a.id && (await ev(A, () => lireConfig().user_zoom)) === 1.1, J([a, await serie(A), c]));
    },
    async "connexion et déconnexion"() {
      const nom = `CO${Date.now() % 1e5}`, mail = adresse(), A = await appareil(nom); await jouer(A); await trouver(A); const a = await serie(A); await menu(A); await creer(A, mail); await sleep(300);
      ok("compte créé pendant une série : elle continue", J(await serie(A)) === J(a)); await envoyer(A);
      await ev(A, () => Compte.deconnecter()); ok("déconnexion : la série reste sur le compte, pas sur l'appareil", !(await serie(A)), J(await serie(A)));
      await jouer(A); await rater(A); await menu(A); await connecter(A, mail); await sleep(300); ok("reconnexion : elle est de retour, au même mot", J(await serie(A)) === J(a), J([a, await serie(A)]));
      const m2 = adresse(), C = await appareil("AU" + Date.now() % 1e5); await creer(C, m2); await ev(A, () => { const f = FB.req.bind(FB); window.COUPE = true; FB.req = (m, c, ...r) => COUPE && m === "PUT" && /^comptes\//.test(c) ? Promise.resolve({ ok: false, statut: 0 }) : f(m, c, ...r); });
      await jouer(A); await rater(A); await menu(A); await ev(A, () => Compte.deconnecter()); const reste = !!(await serie(A)); await ev(A, () => { COUPE = false; }); await connecter(A, m2); await sleep(400);
      ok("autre compte sur le même appareil : il ne reçoit pas la série du premier", !(await serie(A)), J([reste, await serie(A)]));
      const D = await appareil("DD" + Date.now() % 1e5); await jouer(D); await trouver(D); const d = await serie(D); await menu(D); await connecter(D, m2); await sleep(400); ok("série commencée sans compte, puis connexion à un compte qui n'en a pas : elle continue", J(await serie(D)) === J(d), J([d, await serie(D)]));
    },
    async "envois"() {
      const [A, B] = await duo(); await jouer(A); await sleep(2600); A.envois.length = 0; await sleep(5000); ok("mot en cours, sans rien taper : aucun envoi du compte (le temps reste sur l'appareil)", !A.envois.some(u => /socle\/comptes\//.test(u)), J(A.envois));
      const t = await ev(A, () => document.querySelector(".stat").textContent); await A.reload({ waitUntil: "networkidle2" }); await attendre(A, () => !!document.querySelector(".clavier")); await sleep(200); const s = x => { const m = /(\d+):(\d+)/.exec(x); return m[1] * 60 + +m[2]; }, t2 = await ev(A, () => document.querySelector(".stat").textContent);
      ok("page rechargée : le temps du mot continue", s(t2) >= s(t) && s(t2) <= s(t) + 4, J([t, t2]));
      await ev(A, () => localStorage.setItem("lent", "1")); await A.reload({ waitUntil: "domcontentloaded" }); ok("réseau lent, page rechargée en pleine série : reprise aussitôt, sans attendre le compte", await attendre(A, () => !!document.querySelector(".clavier"), 2000)); await ev(A, () => localStorage.removeItem("lent")); await A.reload({ waitUntil: "networkidle2" }); await attendre(A, () => !!document.querySelector(".clavier")); await sleep(300);
      await trouver(A); await envoyer(A); await relire(B); B.envois.length = 0; await ev(B, () => Classements.suivreDirect()); ok("série reçue du compte : l'autre appareil ne la réannonce pas au classement", !B.envois.some(u => /marathon_live/.test(u)), J(B.envois));
      await relire(A); await relire(B); await relire(A); A.envois.length = B.envois.length = 0; for (let i = 0; i < 4; i++) await relire(i % 2 ? A : B); ok("deux appareils à jour : aucun envoi en boucle", !A.envois.concat(B.envois).some(u => /socle\/comptes\//.test(u)), J([A.envois, B.envois]));
    },
    async "calculs"() {
      const p = await appareil("CALC"), r = await ev(p, () => { const s = (id, mots, score, mot, lignes, ecoule, inconnus) => ({ etat: { id, mots, score, temps: 0, detail: [] }, mot, essais: 7, difficile: false, lignes: lignes || [], tc: [], inconnus: inconnus || 0, ecoule: ecoule || 0 });
        const f = (l, c, fl, fc) => { const un = (x, y, fx, fy) => { const r = fusionSeries({ marathon_en_cours: x, marathon_finies: fx }, { marathon_en_cours: y, marathon_finies: fy }), z = r.marathon_en_cours; return z ? `${z.etat.id} ${z.etat.mots} ${z.mot} ${z.lignes.length} ${z.ecoule} ${z.inconnus}` : "–"; }; const u = un(l, c, fl, fc), v = un(c, l, fc, fl); return u === v ? u : `${u} / ${v}`; };
        return [f(s("a", 3, 3000, "SALON", ["X"], 20), s("a", 3, 3000, "SALON", ["X", "Y"], 9, 2)), f(s("a", 4, 3500, "TABLE"), s("a", 3, 3000, "SALON", ["X"])), f(s("a", 9, 5000, "TABLE"), s("b", 7, 8000, "SALON")), f(s("a", 3, 3000, "SALON"), null, null, [{ id: "a", e: 3 }]), f(s("a", 5, 5000, "SALON"), null, null, [{ id: "a", e: 3 }]), f(s("a", 5, 5000, "SALON"), null), f(null, null)]; });
      ok("calcul : même résultat dans les deux sens (essais les plus nombreux, temps et mots inconnus jamais en baisse ; séries différentes : le plus de points)", J(r) === J(["a 3 SALON 2 20 2", "a 4 TABLE 0 0 0", "b 7 SALON 0 0 0", "–", "a 5 SALON 0 0 0", "a 5 SALON 0 0 0", "–"]), J(r));
    },
  };
  const noms = process.argv[2] ? Object.keys(essais).filter(n => n.includes(process.argv[2])) : Object.keys(essais);
  const file = [...noms], un = async () => { let n; while ((n = file.shift())) await essais[n]().catch(e => ok(n + " : essai interrompu", false, e.message)); }; await Promise.all([un(), un(), un(), un()]);  // quatre à la fois
  ok("aucune erreur JavaScript", !err.length, err.join(" | "));
  console.log(`${res.filter(Boolean).length}/${res.length} conformes`); await b.close(); process.exit(res.every(Boolean) ? 0 : 1);
})().catch(e => { console.log("EXCEPTION", e); process.exit(1); });
