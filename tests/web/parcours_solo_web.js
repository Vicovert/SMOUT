// 9.21 « parcours » solo (web, faux serveur) : mot du jour joué déconnecté puis connecté, sur un autre appareil, rechargé en cours de partie ;
// jamais deux mots du jour le même jour, jamais compté deux fois dans les statistiques ni le classement.
const puppeteer = require("puppeteer-core");
const sleep = ms => new Promise(r => setTimeout(r, ms));
const BASE = "http://127.0.0.1:9000", SITE = process.env.SMOUT_SITE || "http://127.0.0.1:8000/?test=1&fb=http://127.0.0.1:9000/";
const res = []; const ok = (n, c, i = "") => { res.push(!!c); console.log((c ? "OK    " : "ÉCHEC ") + n + (i && !c ? "  — " + i : "")); };
const db = async () => (await (await fetch(BASE + "/__admin.json")).json()) || {};
(async () => {
  const b = await puppeteer.launch({ executablePath: process.env.CHROME || "/usr/bin/google-chrome", headless: "new", args: ["--no-sandbox"] });
  const err = [];
  async function joueur(nom) {
    const p = await (await b.createBrowserContext()).newPage(); await p.setViewport({ width: 1280, height: 860 });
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
  const attendre = async (p, f, t = 15000, ...a) => { const fin = Date.now() + t; while (Date.now() < fin) { try { if (await ev(p, f, ...a)) return true; } catch (e) {} await sleep(250); } return false; };
  
  const mel = `parcours${Date.now()}@test.fr`;
  const motDuJour = p => ev(p, async () => { await MOTS.pret; return motGraine(trier(MOTS.liste), "mdj:" + aujourdhui()); });
  const taper = async (p, m) => { await p.keyboard.type(m, { delay: 25 }); await p.keyboard.press("Enter"); await sleep(700); };
  const motValide = (p, essais) => ev(p, e => { const t = [...document.querySelector(".grille").querySelectorAll(".tuile")], c = t.length / e, i = t[0].textContent; return [...MOTS.banque].find(m => m.length === c && m[0] === i) || null; }, essais);
  const lettres = p => ev(p, () => [...document.querySelector(".grille").querySelectorAll(".tuile")].map(t => t.textContent).join("").length);
  const dejaJoue = async p => { await ev(p, () => { accueil(); solo("mdj"); }); const r = await attendre(p, () => !!document.querySelector(".voile-resume:not(.cache) .resume-partie") && !document.querySelector(".clavier"), 6000); await ev(p, () => document.querySelector(".voile-resume")?.remove()); return r; };  // 11.22 : plus de page « déjà joué », résumé sur l'accueil
  const stats = p => ev(p, () => { const s = lireStats(); return { parties: s.mdj.parties, vic: s.mdj.victoires, hist: s.historique.filter(x => x.g === "mdj").length, last: lireConfig().last_mdj === aujourdhui() }; });
  const classement = async uid => ((await db()).smout.classements?.mdj || {})[uid];

  // --- 1. appareil A, déconnecté : le mot du jour demande un compte (10.1) ; A crée son compte puis le gagne du premier coup
  const A = await joueur("ALICE");
  const mot = await motDuJour(A);
  await ev(A, () => { solo("mdj"); }); await sleep(600);
  ok("A déconnecté : le mot du jour demande un compte (pas de grille)", await ev(A, () => /se joue avec un compte/.test(document.querySelector(".voile:not(.cache)")?.textContent || "") && !document.querySelector(".grille")));
  await ev(A, () => { document.querySelectorAll(".voile:not(.cache) button").forEach(b => { if (b.textContent === "Annuler") b.click(); }); accueil(); });
  await ev(A, async m => { await Compte.creer(m, "secret1"); }, mel); await sleep(1500);
  await ev(A, () => { solo("mdj"); }); await attendre(A, () => !!document.querySelector(".clavier"), 10000); await sleep(400);
  await taper(A, mot.slice(1));
  ok("A connecté : mot du jour gagné", await attendre(A, () => /Bravo/.test(document.body.innerText), 6000));
  let s = await stats(A);
  ok("A : une seule partie comptée", s.parties === 1 && s.vic === 1 && s.hist === 1 && s.last, JSON.stringify(s));
  ok("A : impossible de rejouer", await dejaJoue(A));
  // 10.9 : la partie garde ses mots tentés et le temps de chaque essai ; une ligne des « Dernières parties » ouvre son résumé
  ok("A : mots tentés et temps enregistrés", await ev(A, m => { const x = lireStats().historique[0]; return x.l?.[0]?.[0] === m && x.l[0][1] === "b".repeat(m.length) && Number.isFinite(x.tl?.[0]) && Number.isFinite(x.t); }, mot));
  await ev(A, () => { statistiques(); document.querySelector(".hist-l").click(); });
  ok("A : résumé de la partie (grille, temps de l'essai)", await attendre(A, () => !!document.querySelector(".resume-partie .grille-temps .gt-t") && /Trouvé en 1 essai/.test(document.querySelector(".resume-partie").innerText), 4000));
  ok("A : temps du résumé = moment cumulé en mm:ss, jamais coupé (mot de 10 lettres)", await ev(A, () => { const g = grilleTemps([["ABRICOTIER", "amaammaama"], ["TRAMPOLINE", "bbbbbbbbbb"]], [75, 80], { taille: 32, lettres: true, largeur: 300 }); const w = document.createElement("div"); w.style.cssText = "width:300px"; w.append(g); document.body.append(w); const t = [...g.querySelectorAll(".gt-t")], r = w.getBoundingClientRect(); const bon = t[0].textContent === "01:15" && t[1].textContent === "02:35" && t.every(e => e.scrollWidth <= e.clientWidth && e.getBoundingClientRect().right <= r.left + 300 + 1); w.remove(); return bon; }));
  await ev(A, () => { document.querySelector(".voile-resume")?.remove(); accueil(); });
  await sleep(3000);  // envoi au compte (regroupé toutes les 2 s) avant de recharger
  // --- 2. A recharge la page
  await A.reload({ waitUntil: "networkidle2" }); await ev(A, () => FB.jeton());
  ok("A rechargé : toujours « Déjà joué »", await dejaJoue(A));
  s = await stats(A); ok("A rechargé : toujours une seule partie comptée", s.parties === 1 && s.vic === 1, JSON.stringify(s));
  const uA = await ev(A, () => FB.uid); await ev(A, () => accueil()); await sleep(2500);
  const cl = await classement(uA);
  ok("classement : 1 mot trouvé (pas 2)", cl && cl.trouves === 1, JSON.stringify(cl));
  // --- 3. appareil B (neuf), connecté au même compte : le compte dit « déjà joué »
  const B = await joueur("ALICE");
  await ev(B, async m => { await Compte.connecter(m, "secret1"); }, mel); await sleep(1500);
  ok("B (autre appareil) : mot du jour déjà joué sur le compte", await dejaJoue(B));
  ok("B : le résumé de la partie a suivi le compte", await ev(B, () => Array.isArray(lireStats().historique.find(x => x.g === "mdj")?.l)));
  s = await stats(B); ok("B : statistiques du compte retrouvées (1 partie)", s.parties === 1 && s.vic === 1, JSON.stringify(s));
  // --- 4. déblocage par l'outil d'administration (debloquer_mdj.py) : le compte repasse à « pas joué » avec mdj_deblocage = le jour bloqué
  const cpt = (await db()).socle.comptes[uA].smout; const dd = JSON.parse(cpt.donnees).smout_config, jourA = dd.last_mdj;  // 11.8 : compte du socle
  Object.assign(dd, { last_mdj: "", mdj_deblocage: jourA }); delete dd.mdj_en_cours; delete dd.mdj_resultat;
  await fetch(`${BASE}/socle/comptes/${uA}/smout.json?auth=tok-${uA}`, { method: "PUT", body: JSON.stringify({ donnees: JSON.stringify({ smout_config: dd }), maj: { ".sv": "timestamp" } }) });
  await A.reload({ waitUntil: "networkidle2" }); await ev(A, () => FB.jeton()); await sleep(1500);
  await ev(A, () => { solo("mdj"); }); 
  ok("10.1 : mot du jour débloqué par l'administrateur : A peut le rejouer (grille vierge)", await attendre(A, () => !!document.querySelector(".clavier") && !document.querySelector(".voile-resume"), 8000));
  await ev(A, () => accueil()); await A.reload({ waitUntil: "networkidle2" }); await sleep(1500);
  ok("10.1 : déblocage appliqué une seule fois (noté sur l'appareil), toujours jouable après rechargement", await ev(A, j => lireConfig().mdj_debloque_vu === j && lireConfig().last_mdj !== aujourdhui(), jourA));
  // --- 4b. appareil D (neuf, déconnecté) : quitter le mot du jour puis revenir ne remet pas le chrono à zéro (même sans essai validé, même après un rechargement)
  const D = await joueur("DAVID"); await ev(D, async m => { await Compte.creer(m, "secret1"); }, "d" + mel); await sleep(1200);
  const chrono = p => ev(p, () => { const t = [...document.querySelectorAll(".stat")].find(x => /Temps/i.test(x.textContent)); const [m, s] = t.querySelector(".v").textContent.split(":").map(Number); return m * 60 + s; });
  await ev(D, () => { solo("mdj"); }); await attendre(D, () => !!document.querySelector(".clavier"), 10000); await sleep(4200);
  const c1 = await chrono(D); ok("D : le chrono du mot du jour tourne", c1 >= 3, c1);
  await ev(D, () => accueil()); await sleep(1500); await ev(D, () => { solo("mdj"); }); await attendre(D, () => !!document.querySelector(".clavier"), 10000); await sleep(600);
  const c2 = await chrono(D); ok("D : quitté sans essai puis revenu : le chrono reprend (pas 00:00)", c2 >= c1, JSON.stringify([c1, c2]));
  const fx = await motValide(D, 7); await taper(D, fx.slice(1)); await sleep(2200); const c3 = await chrono(D);
  await D.reload({ waitUntil: "networkidle2" }); await ev(D, () => FB.jeton()); await ev(D, () => { solo("mdj"); }); await attendre(D, () => !!document.querySelector(".clavier"), 10000); await sleep(600);
  const c4 = await chrono(D); ok("D : page rechargée en cours de mot du jour : le chrono reprend (pas 00:00)", c4 >= c3 && c4 > 0, JSON.stringify([c3, c4]));
  // --- 4c. appareil E : mot du jour avec 2 essais, puis sortie / retour / rechargement : TOUT ce qui se voit est identique (essai en cours, grille, clavier, chiffres)
  const E = await joueur("EVA"); await ev(E, async m => { await Compte.creer(m, "secret1"); }, "e" + mel); await sleep(1200);
  const instantane = p => ev(p, () => { const etat = e => ["bien", "mal", "absent"].find(c => e.classList.contains(c)) || "";
    return { stats: Object.fromEntries([...document.querySelectorAll(".stat")].map(s => [s.querySelector(".caps")?.textContent, (s.querySelector(".v")?.textContent || "") + (s.querySelector(".s")?.textContent || "")])),
      grille: [...document.querySelector(".grille").querySelectorAll(".tuile")].map(t => (t.textContent || "·") + etat(t)).join(","),
      clavier: [...document.querySelectorAll(".clavier .touche")].map(k => (k.textContent || "?") + etat(k)).join(","), msg: (document.querySelector(".msg")?.textContent || "").trim() }; });
  const sec = t => { const m = /^(\d+):(\d+)$/.exec(t || ""); return m ? +m[1] * 60 + +m[2] : null; };
  const diff = (a, b) => { const d = [];
    for (const k of new Set([...Object.keys(a.stats), ...Object.keys(b.stats)])) { if (k === "Temps") { const x = sec(a.stats[k]), y = sec(b.stats[k]); if (x !== null && y !== null && y < x - 1) d.push(`Temps ${a.stats[k]} → ${b.stats[k]}`); } else if (a.stats[k] !== b.stats[k]) d.push(`${k} : ${a.stats[k]} → ${b.stats[k]}`); }
    if (a.grille !== b.grille) d.push(`grille : ${a.grille} → ${b.grille}`); if (a.clavier !== b.clavier) d.push("clavier : couleurs des touches différentes"); return d; };
  await ev(E, () => { solo("mdj"); }); await attendre(E, () => !!document.querySelector(".clavier"), 10000); await sleep(500);
  const mdjE = await motDuJour(E), vus = new Set();
  for (let i = 0; i < 2; i++) { const m = await ev(E, (e, vus) => [...MOTS.banque].find(x => x.length === e.length && x[0] === e[0] && x !== e && !vus.includes(x)), mdjE, [...vus]); vus.add(m); await taper(E, m.slice(1)); }
  await sleep(2500); const iE = await instantane(E);
  ok("E : 2 essais joués (essai 3 en cours)", iE.stats.Essai === "3" || /3/.test(JSON.stringify(iE.stats)), JSON.stringify(iE.stats));
  await ev(E, () => accueil()); await sleep(1200); await ev(E, () => { solo("mdj"); }); await attendre(E, () => !!document.querySelector(".clavier"), 10000); await sleep(800);
  { const d = diff(iE, await instantane(E)); ok("E : mot du jour quitté puis revenu : tout ce qui se voit est identique (chiffres, grille, clavier)", !d.length, d.join(" ; ")); }
  await E.reload({ waitUntil: "networkidle2" }); await ev(E, () => FB.jeton()); await ev(E, () => { solo("mdj"); }); await attendre(E, () => !!document.querySelector(".clavier"), 10000); await sleep(800);
  { const d = diff(iE, await instantane(E)); ok("E : mot du jour : page rechargée : tout ce qui se voit est identique", !d.length, d.join(" ; ")); }
  // --- 5. marathon : une partie, une seule entrée dans les statistiques et le classement
  await A.setViewport({ width: 390, height: 844 });  // 11.12 : format téléphone : classement en direct sur une ligne dépliable (sur grand écran : colonne de côté)
  await ev(A, () => { solo("marathon"); }); await attendre(A, () => !!document.querySelector(".clavier"), 10000); await sleep(400);
  // 11.13 : flèche de retour rendue au Marathon : on peut partir sans abandonner, la série est gardée et reprise (11.12)
  ok("marathon : bouton de retour présent", await ev(A, () => !!document.querySelector(".entete .retour-pill")));
  await ev(A, () => document.querySelector(".entete .retour-pill").click()); await sleep(500);
  ok("marathon : retour → menu Solo, série gardée « En cours »", await ev(A, () => /Partie normale/.test(document.body.innerText) && !!(lireConfig().marathon_en_cours || {}).etat));
  await ev(A, () => { solo("marathon"); }); await attendre(A, () => !!document.querySelector(".clavier"), 10000); await sleep(400);
  ok("marathon : reprise de la série", await ev(A, () => !!document.querySelector(".clavier") && /Marathon/.test(document.body.innerText)));
  // 11.12 : « Abandonner » encadré et bien visible ; un appui sur la ligne du classement ouvre le classement complet (clavier bloqué), « Fermer » reprend
  ok("marathon : « Abandonner » encadré (drapeau)", await ev(A, () => { const a = document.querySelector("button.abandonner.gros"); return !!a && !!a.querySelector("svg") && a.textContent.trim() === "Abandonner" && getComputedStyle(a).boxShadow !== "none"; }));
  ok("marathon : classement en direct prêt", await attendre(A, () => /Classement : \d/.test(document.querySelector(".cl-direct")?.textContent || ""), 8000));
  await ev(A, () => document.querySelector(".cl-direct").click()); await sleep(400);
  ok("marathon : un appui sur le classement ouvre la liste complète, moi en surbrillance", await ev(A, () => { const v = document.querySelector(".voile:not(.cache)"); return !!v && /Classement du marathon/.test(v.innerText) && !!v.querySelector(".cl-l.moi") && /Toi/.test(v.querySelector(".cl-l.moi").innerText); }));
  await ev(A, () => [...document.querySelectorAll(".voile:not(.cache) button")].find(x => x.textContent === "Fermer").click()); await sleep(300);
  ok("marathon : « Fermer » : la partie reprend (aucune fenêtre ouverte)", await ev(A, () => !document.querySelector(".voile:not(.cache)") && !!document.querySelector(".clavier")));
  const ess = await ev(A, () => configSolo().nb_essais);
  for (let i = 0; i < ess; i++) { const m = await motValide(A, ess); if (!m) break; await taper(A, m.slice(1)); if (/Marathon terminé/.test(await ev(A, () => document.body.innerText))) break; }
  ok("marathon : terminé", await attendre(A, () => /Marathon terminé/.test(document.body.innerText), 8000));
  const st = await ev(A, () => lireStats().marathon.parties);
  ok("marathon : une seule partie comptée", st === 1, st);
  ok("aucune erreur JavaScript", !err.length, err.join(" | "));
  console.log(`${res.filter(Boolean).length}/${res.length} conformes`); await b.close(); process.exit(res.every(Boolean) ? 0 : 1);
})().catch(e => { console.log("EXCEPTION", e); process.exit(1); });
