// 9.21 « parcours » (web, faux serveur) : pour chaque mode multijoueur, un joueur fait les trajets que les tests de parties normales ne couvrent pas :
// partie → ramener au salon → 2e partie dans le même salon (rien ne reste de la précédente), pause puis reprise, rechargement de la page puis reprise.
// Usage : node parcours_web.js [MODE ...]   (sans argument : tous les modes sauf Mot piégé, couvert par les parties croisées)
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
  const clic = (p, t) => ev(p, t => { const e = [...document.querySelectorAll("button")].find(x => x.textContent.trim() === t && x.offsetParent); if (e) e.click(); return !!e; }, t);
  const MODES = (process.argv.slice(2).length ? process.argv.slice(2) : ["CLASSIQUE", "BLAST", "PRECISION", "MYSTERE", "RUSH", "CHAINE", "COOP", "ELIMINATION"]);
  const A = await joueur("ALICE"), C = await joueur("CHLOE");
  await ev(A, () => multiAccueil()); await sleep(400); await ev(A, () => document.querySelector("button.a-creer").click()); await sleep(400);
  await clic(A, "Créer le salon"); await sleep(1500);
  const code = await ev(A, () => M.lobby);
  await ev(C, () => multiAccueil()); await sleep(400); await ev(C, () => document.querySelector("button.a-rejoindre").click()); await sleep(600);
  await C.type('input[placeholder="CODE"]', code); await C.keyboard.press("Enter"); await attendre(A, () => M.nbJoueurs >= 2, 15000);
  const uC = await ev(C, () => FB.uid), uA = await ev(A, () => FB.uid);
  const taper = async (p, m) => { await p.keyboard.type(m, { delay: 30 }); await p.keyboard.press("Enter"); await sleep(800); };
  const lancer = async code => {
    await ev(A, c => { const nom = MODES.find(m => m[0] === c)[1]; [...document.querySelectorAll(".choix")].find(x => x.textContent.includes(nom)).click(); }, code); await sleep(1000);
    await attendre(A, () => !document.querySelector(".salon-partie button.lancer")?.disabled, 8000);
    await ev(A, () => document.querySelector(".salon-partie button.lancer").click());
    return (await attendre(A, () => !!document.querySelector(".clavier") && M.G, 15000)) && (await attendre(C, () => !!document.querySelector(".clavier") && M.G, 15000));
  };
  const etat = p => ev(p, () => ({ ligne: M.G.ligne, fini: !!M.G.fini, score: M.score, mot: M.G.mot, rush: M.G.rush, elimine: !!M.G.elimine, essais: [...document.querySelectorAll(".grille")][0].textContent.replace(/\s/g, "").length }));
  // Instantané de TOUT ce qui se voit : chiffres du haut (manche, temps, score…), toutes les grilles (lettres et couleurs), clavier (couleur de chaque touche), message, boutons.
  const instantane = p => ev(p, () => {
    const etat = e => ["bien", "mal", "absent"].find(c => e.classList.contains(c)) || "";
    return { stats: Object.fromEntries([...document.querySelectorAll(".stat")].map(s => [s.querySelector(".caps")?.textContent, (s.querySelector(".v")?.textContent || "") + (s.querySelector(".s")?.textContent || "")])),
      grilles: [...document.querySelectorAll(".grille")].map(g => [...g.querySelectorAll(".tuile")].map(t => (t.textContent || "·") + etat(t)).join(",")),
      clavier: [...document.querySelectorAll(".clavier .touche")].map(k => (k.textContent || "?") + etat(k)).join(","), msg: (document.querySelector(".msg")?.textContent || "").trim(),
      boutons: [...document.querySelectorAll("button")].filter(b => b.offsetParent && /^(Manche suivante|Voir les résultats|Définition)/.test(b.textContent.trim())).map(b => b.textContent.trim()).join("|") };
  });
  const sec = t => { const m = /^(\d+):(\d+)$/.exec(t || ""); return m ? +m[1] * 60 + +m[2] : null; };
  // différences entre deux instantanés ; en multijoueur le temps est un compte à rebours : il peut baisser, jamais remonter (ni repartir du début) ; les grilles des autres joueurs peuvent avoir avancé (on ne compare que la 1re : la mienne)
  const diff = (a, b) => { const d = [];
    for (const k of new Set([...Object.keys(a.stats), ...Object.keys(b.stats)])) { if (k === "Temps") { const x = sec(a.stats[k]), y = sec(b.stats[k]); if (x !== null && y !== null && y > x + 1) d.push(`Temps ${a.stats[k]} → ${b.stats[k]}`); } else if (a.stats[k] !== b.stats[k]) d.push(`${k} : ${a.stats[k]} → ${b.stats[k]}`); }
    if (a.grilles[0] !== b.grilles[0]) d.push(`ma grille : ${a.grilles[0]} → ${b.grilles[0]}`);
    if (a.clavier !== b.clavier) d.push("clavier : couleurs des touches différentes");
    if (a.msg !== b.msg && !(/Temps|^$/.test(a.msg) && /Temps|^$/.test(b.msg))) d.push(`message : « ${a.msg} » → « ${b.msg} »`);
    if (a.boutons !== b.boutons) d.push(`boutons : « ${a.boutons} » → « ${b.boutons} »`);
    return d; };
  const salonDB = async () => (await db()).smout.lobbies[code];
  const retourSalon = async () => { await ev(A, () => M.ramenerAuSalon()); return attendre(C, () => !!document.querySelector(".salon-joueurs") && !M.G?.minuteur, 15000) && attendre(A, () => !!document.querySelector(".salon-partie button.lancer"), 15000); };
  const pauseReprise = async p => {
    await ev(p, () => document.querySelector('button.icone[aria-label="Quitter"]').click()); await sleep(300); await clic(p, "Mettre en pause"); await sleep(800);
    await attendre(p, () => /Reprendre/.test(document.body.innerText), 5000); await clic(p, "Reprendre");
    return attendre(p, () => !!document.querySelector(".clavier") && M.G && M.lobby, 15000);
  };
  const recharger = async p => {  // la page se ferme (le jeu retient la partie), puis on revient avec « Reprendre »
    await ev(p, () => { M.memoriser(); }); const cfg = await ev(p, () => localStorage.getItem("smout_config")), tok = await ev(p, () => sessionStorage.getItem("i"));
    await p.reload({ waitUntil: "networkidle2" }); await ev(p, () => FB.jeton()); await ev(p, () => multiAccueil()); await sleep(800);
    await attendre(p, () => /Reprendre/.test(document.body.innerText), 5000); await clic(p, "Reprendre");
    return attendre(p, () => !!document.querySelector(".clavier") && M.G && M.lobby, 15000);
  };
  for (const mode of MODES) {
    console.log(`--- ${mode}`);
    const lance = await lancer(mode), base = lance ? (await etat(A)).essais : 0;  // grille neuve : seule la 1re lettre est affichée
    ok(`${mode} : 1re partie lancée, scores à zéro, grille vide`, lance && (await etat(A)).score === 0 && (await etat(C)).score === 0 && (await etat(C)).essais === base, JSON.stringify(await etat(A)));
    // C joue un essai (mot valide, mauvais), A trouve le mot
    const faux = await ev(C, () => { const m = M.G.mot, n = m.length; return MOTS.multiBanque.has(m) && [...MOTS.multiBanque].find(x => x.length === n && x[0] === m[0] && x !== m) || null; });
    if (faux) await taper(C, faux.slice(1));
    ok(`${mode} : essai joué par CHLOE`, faux && (mode === "COOP" ? true : (await etat(C)).ligne === 1 || (await etat(C)).fini), JSON.stringify(await etat(C)));
    const motA = await ev(A, () => M.G.mot); await taper(A, motA.slice(1)); await sleep(500);
    const eA = await etat(A);
    ok(`${mode} : mot trouvé par ALICE`, mode === "RUSH" || mode === "CHAINE" ? eA.score >= 1 : eA.fini, JSON.stringify(eA));
    // pause puis reprise de C : on retrouve ses essais
    const avant = await etat(C), iAvant = await instantane(C);
    ok(`${mode} : pause puis reprise de CHLOE`, await pauseReprise(C)); await sleep(1500);
    { const d = diff(iAvant, await instantane(C)); ok(`${mode} : après la reprise, tout ce qui se voit est identique (chiffres, grille, clavier, message, boutons)`, !d.length, d.join(" ; ")); }
    const apres = await etat(C);
    ok(`${mode} : après la reprise, CHLOE retrouve ses essais (${avant.essais} lettres) et son score`, apres.essais === avant.essais && apres.score === avant.score && apres.mot === avant.mot, JSON.stringify([avant, apres]));
    // rechargement de la page de C
    ok(`${mode} : rechargement de la page de CHLOE, puis « Reprendre »`, await recharger(C)); await sleep(1500);
    { const d = diff(iAvant, await instantane(C)); ok(`${mode} : après rechargement, tout ce qui se voit est identique`, !d.length, d.join(" ; ")); }
    const apres2 = await etat(C);
    ok(`${mode} : après rechargement, mêmes essais et même score`, apres2.essais === avant.essais && apres2.score === avant.score && apres2.mot === avant.mot, JSON.stringify([avant, apres2]));
    // retour au salon puis 2e partie : rien ne reste de la précédente
    ok(`${mode} : retour au salon pour tous`, await retourSalon());
    const s = await salonDB();
    ok(`${mode} : salon remis à zéro (scores, manches, essais)`, Object.values(s.players).every(p => !p.score) && !s.match_data && !s.fini_states && !s.round_wins, JSON.stringify([Object.values(s.players).map(p => p.score), !!s.match_data, !!s.fini_states]));
    ok(`${mode} : 2e partie lancée`, await lancer(mode));
    const a2 = await etat(A), c2 = await etat(C);
    ok(`${mode} : 2e partie : scores à zéro, grilles vides, personne éliminé, aucune manche finie`, a2.score === 0 && c2.score === 0 && a2.essais === base && c2.essais === base && !a2.fini && !c2.fini && !a2.elimine && !c2.elimine && a2.ligne === 0, JSON.stringify([a2, c2]));
    ok(`${mode} : 2e partie : pas d'élimination héritée`, !((await salonDB()).settings.elimines || []).length);
    await retourSalon();
  }
  ok("aucune erreur JavaScript", !err.length, err.join(" | "));
  console.log(`${res.filter(Boolean).length}/${res.length} conformes`); await b.close(); process.exit(res.every(Boolean) ? 0 : 1);
})().catch(e => { console.log("EXCEPTION", e); process.exit(1); });
