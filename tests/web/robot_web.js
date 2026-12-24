// Robot joueur web (vraie page SMOUT dans Chrome sans écran) sur le faux serveur à règles. node robot_web.js '<json scénario>'
const puppeteer = require("puppeteer-core");
const fs = require("fs");
const S = JSON.parse(process.argv[2]);
const R = { nom: S.nom, support: "WEB", mots: [], evenements: [], erreurs: [] };
const log = (...a) => { console.log(`[WEB ${S.nom}]`, ...a); R.evenements.push(a.join(" ")); };
const sleep = ms => new Promise(r => setTimeout(r, ms));
const db = async () => (await (await fetch("http://127.0.0.1:9000/__admin.json")).json()) || {};
let b, p;
async function fin(ok) {
  R.ok = ok && !R.erreurs.length;
  try { const d = await db(); const lb = d.smout.lobbies[R.code]; R.scores_base = Object.fromEntries(Object.values(lb.players).map(x => [x.name, x.score]));
    if ((lb.partie || {}).piege_recap) { R.recap_piege = lb.partie.piege_recap; R.uids = Object.fromEntries(Object.entries(lb.players).map(([u, v]) => [u, v.name])); } } catch (e) {}
  fs.writeFileSync(S.sortie, JSON.stringify(R, null, 1)); log("fin", R.ok ? "OK" : "ÉCHEC");
  try { await p.evaluate(() => M.quitter()); await sleep(1500); await b.close(); } catch (e) {}
  process.exit(0);
}
const ev = (f, ...a) => p.evaluate(f, ...a);
async function attendre(f, t = 60000, ...a) { const end = Date.now() + t; while (Date.now() < end) { try { if (await ev(f, ...a)) return true; } catch (e) {} await sleep(200); } return false; }
async function clicTexte(sel, txt) { return ev((s, t) => { const e = [...document.querySelectorAll(s)].find(x => x.textContent.includes(t) && !x.closest(".cache")); if (!e) return false; e.click(); return true; }, sel, txt); }
// Mot piégé : choisit le mot de sa cible (S.choix : valide | invalide | rien), puis devine le sien (S.jeu : gagne | perd)
async function jeuPiege(manche) {
  const [mi, ma] = await ev(() => [M.reglages.min || 6, M.reglages.max || 7]);
  const txt = () => ev(() => texteJeu()), msg = () => ev(() => document.querySelector(".msg")?.textContent || "");
  const enChoix = () => ev(() => texteJeu().includes("Choisis le mot que")), enDevine = () => ev(() => (M.G && M.G.phase === "devine"));
  if (!(await attendre(() => /Choisis le mot que|Mot envoyé|Temps écoulé|Mot choisi par|Tu regardes/.test(texteJeu()), 30000))) { log("ÉCHEC pas de phase de choix"); return fin(false); }
  let choix = S.choix || "valide"; if (!(await enChoix())) { choix = "deja"; log(`manche ${manche} : mot de sa cible déjà choisi (reprise)`); }
  const effacer = async n => { for (let i = 0; i < n; i++) await p.keyboard.press("Backspace"); };
  if (choix === "invalide") {  // trop court, puis inconnu : refusés avec un message, sans rien envoyer
    for (const essai of ["ab", "z".repeat(mi)]) {
      await p.keyboard.type(essai, { delay: 15 }); await p.keyboard.press("Enter"); await sleep(400);
      const m = await msg(); (R.refus_choix ||= []).push(m); log("mot", essai, "refusé :", m);
      if (!(await enChoix())) { log("ÉCHEC mot invalide accepté"); return fin(false); }
      await effacer(essai.length);
    }
  }
  if (choix === "valide" || choix === "invalide") {
    const lg = manche % 2 ? mi : ma;  // alterne la longueur choisie (mini, puis maxi) : toute longueur permise est possible
    const mot = await ev((lg) => { const l = MOTS.multiListe.filter(m => m.length === lg && /^[A-Z]+$/.test(m)); return l[Math.floor(Math.random() * l.length)]; }, lg);
    await p.keyboard.type(mot.toLowerCase(), { delay: 15 }); await p.keyboard.press("Enter");
    if (!(await attendre(() => !texteJeu().includes("Choisis le mot que"), 20000))) { log("ÉCHEC envoi du mot choisi"); return fin(false); }
    (R.choisis ||= []).push(mot); log(`manche ${manche} : mot choisi pour sa cible`, mot);
    // on voit le mot qu'on a choisi, sous la mini-grille de sa cible
    if (S.cache) {  // cible cachée : le mot choisi n'est affiché sous la grille de personne
      await sleep(1500);
      if (await ev(() => [...document.querySelectorAll("div.gras")].some(x => /^Ton mot/.test(x.textContent)))) { log("ÉCHEC cible cachée : « Ton mot » révèle la cible"); return fin(false); }
      log("cible cachée : rien n'est affiché sous la grille de la cible");
    } else if (!(await attendre(m => [...document.querySelectorAll("div.gras")].some(x => x.textContent === "Ton mot : " + m), 10000, mot))) { log("ÉCHEC le mot choisi n'est pas affiché sous la grille de sa cible", mot); return fin(false); }
  } else if (choix === "rien") log(`manche ${manche} : ne choisit rien (mot au hasard à la fin du décompte)`);
  if (S.forcer_apres != null && S.role === "host") {  // l'hôte force le démarrage (mot au hasard pour ceux qui n'ont pas choisi)
    await sleep(S.forcer_apres * 1000); log("démarrage forcé par l'hôte"); await clicTexte("button", "Forcer le démarrage");
  }
  if (S.planter_apres_choix === manche) { log("PLANTAGE simulé après le choix"); R.config = await ev(() => JSON.stringify(Object.assign(JSON.parse(localStorage.getItem("smout_config") || "{}"), JSON.parse(localStorage.getItem("socle_session") || "{}"))));  /* 11.8 : session (même joueur) dans socle_session */ fs.writeFileSync(S.sortie, JSON.stringify(Object.assign(R, { ok: true, plante: true }))); b.process().kill("SIGKILL"); process.exit(0); }
  if (!(await attendre(() => (M.G && M.G.phase === "devine") || /Manche terminée|Bien joué|Tu regardes/.test(texteJeu()), 90000))) { log("ÉCHEC pas de mot à deviner"); return fin(false); }
  if (!(await enDevine())) return;
  const uid = await ev(() => FB.uid), pid = await ev(() => M.reglages.piege_id), code = R.code;
  const secret = (await db()).smout.pieges[code][pid][uid].mot;  // le robot « triche » via l'admin du faux serveur
  R.mots.push(secret);
  if (manche === 1) {  // frappe en direct, mots à trouver des autres et thèmes des autres (vérifiés dans la base et à l'écran)
    await p.keyboard.type(secret.slice(1, 3).toLowerCase(), { delay: 15 }); await sleep(1300);
    const d0 = await db(), pl = d0.smout.lobbies[code].players, fr = (pl[uid] || {}).frappe;
    if (fr !== secret.slice(0, 3).toUpperCase()) { log("ÉCHEC frappe en direct non publiée", fr, secret.slice(0, 3)); return fin(false); }
    log("frappe en direct publiée :", fr); await p.keyboard.press("Backspace"); await p.keyboard.press("Backspace");
    const autres = Object.keys(pl).filter(u => u !== uid);
    for (const u of autres) {
      const motAdv = ((d0.smout.pieges[code][pid] || {})[u] || {}).mot, th = (pl[u] || {}).theme || {};
      if (motAdv && !(await attendre(m => [...document.querySelectorAll("div.gras")].some(x => /^(Mot à trouver|Mot|Ton mot) : /.test(x.textContent) && x.textContent.endsWith(m)), 20000, motAdv))) { log("ÉCHEC le mot à trouver de l'adversaire n'est pas affiché", motAdv); return fin(false); }
      if (th.b && !(await attendre(b => [...document.querySelectorAll(".grille.mini")].some(g => g.parentElement.style.getPropertyValue("--bien").toLowerCase() === b.toLowerCase()), 10000, th.b))) { log("ÉCHEC thème de l'adversaire non appliqué à sa grille", JSON.stringify(th)); return fin(false); }
    }
    log("mots à trouver et thèmes des autres affichés");
  }
  const essais = await ev(() => M.reglages.essais || 6);
  const coups = (S.jeu || "gagne") === "gagne" ? [secret]
    : await ev((m, n) => [...MOTS.multiBanque].filter(x => x.length === m.length && x[0] === m[0] && x !== m).sort().slice(0, n), secret, essais);
  let trouve = false, nb = 0;
  for (let k = 0; k < coups.length; k++) {
    await p.keyboard.type(coups[k].slice(1).toLowerCase(), { delay: 15 }); await p.keyboard.press("Enter");
    let verdict = "";
    for (let i = 0; i < 750 && !verdict; i++) { const lb = (await db()).smout.lobbies[code] || {}; verdict = (((lb.partie || {}).piege_verdicts || {})[uid] || {})[`e${k}`] || ""; if (!verdict) await sleep(200); }
    if (!verdict) { log("ÉCHEC pas de verdict pour", coups[k]); return fin(false); }
    nb = k + 1; if (/^B+$/.test(verdict)) trouve = true;
    await sleep(900);
    if (await ev(() => /Manche terminée|Bien joué/.test(texteJeu()))) break;
  }
  (R.devinettes ||= []).push([secret, trouve ? nb : 0]);
  log(`manche ${manche} : mot`, secret, trouve ? "trouvé en" : "pas trouvé ·", nb);
}
(async () => {
  b = await puppeteer.launch({ executablePath: process.env.CHROME || "/usr/bin/google-chrome", headless: "new", args: ["--no-sandbox"] });
  p = await b.newPage(); await p.setViewport({ width: S.largeur || 1200, height: S.hauteur || 860 });
  p.on("pageerror", e => { R.erreurs.push(e.message); log("ERREUR PAGE", e.message); });
  p.on("console", m => { if (m.type() === "error" && !/401|Failed to load resource/.test(m.text())) { R.erreurs.push(m.text()); log("console", m.text()); } });
  p.on("dialog", async d => { R.evenements.push("alerte: " + d.message()); log("alerte", d.message()); if (d.type() === "confirm") await d.accept(); else await d.dismiss(); });  // « Forcer le démarrage », « Retour au salon » : on confirme
  // 11.28 : texte de l'écran sans le chat du salon (ses messages rapides, « Bien joué »…, ne disent rien de la partie)
  await p.evaluateOnNewDocument(() => { window.texteJeu = () => [...document.body.children].filter(x => !x.classList.contains("chat-racine")).map(x => x.innerText || "").join("\n"); });
  await p.evaluateOnNewDocument(() => { window.SMOUT_FLUX_URL = "http://127.0.0.1:9000/"; }); await p.setRequestInterception(true);  // 11.1 : flux temps réel vers le faux serveur
  p.on("request", async r => {
    const u = r.url(); let c = null;
    if (u.includes("firebasedatabase.app")) c = "http://127.0.0.1:9000/" + u.split(".app/")[1];
    else if (u.includes("securetoken")) c = "http://127.0.0.1:9000/token";
    else if (u.includes("identitytoolkit")) c = "http://127.0.0.1:9000/signup";
    if (!c) return r.continue();
    if (r.method() === "OPTIONS") return r.respond({ status: 204, headers: { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Methods": "*", "Access-Control-Allow-Headers": "*" } });
    try { const res = await fetch(c, { method: r.method(), body: r.postData(), headers: { "Content-Type": "application/json" } });
      r.respond({ status: res.status, headers: { "Access-Control-Allow-Origin": "*" }, contentType: "application/json", body: await res.text() }); } catch (e) { try { r.abort(); } catch (e2) {} }
  });
  let confInit = { pseudo: S.nom };
  if (S.config_depuis) {  // reprise : configuration (identité, partie en cours) laissée par un robot qui a planté
    for (let i = 0; i < 600 && !(fs.existsSync(S.config_depuis) && JSON.parse(fs.readFileSync(S.config_depuis)).config); i++) await sleep(500);
    const prec = fs.existsSync(S.config_depuis) ? JSON.parse(fs.readFileSync(S.config_depuis)) : {};
    if (!prec.config) { log("ÉCHEC pas de configuration à reprendre"); R.erreurs.push("pas de configuration"); fs.writeFileSync(S.sortie, JSON.stringify(R)); process.exit(0); }
    confInit = JSON.parse(prec.config); await sleep((S.attente_reprise || 0) * 1000);
  }
  await p.evaluateOnNewDocument(c => { if (!sessionStorage.getItem("i")) { localStorage.setItem("smout_config", c); sessionStorage.setItem("i", "1"); } }, JSON.stringify(confInit));
  await p.goto((process.env.SMOUT_SITE || "http://127.0.0.1:8000/?test=1&fb=http://127.0.0.1:9000/"), { waitUntil: "networkidle0" });
  await clicTexte(".carte-menu", "Multijoueur"); await sleep(1200);
  if (S.role === "reprise") {
    if (!(await attendre(() => [...document.querySelectorAll("button")].some(b => b.textContent === "Reprendre"), 15000))) { log("ÉCHEC pas de proposition de reprise"); return fin(false); }
    await clicTexte("button", "Reprendre");
    if (!(await attendre(() => M.lobby !== "", 15000))) { log("ÉCHEC reprise"); return fin(false); }
    R.code = await ev(() => M.lobby); log("partie reprise", R.code, "score", await ev(() => M.score));
  } else if (S.role === "host") {
    await clicTexte("button", "Créer un salon"); await sleep(400);
    if (S.prive) await clicTexte(".rg-seg button", "Privé");
    if (S.mdp) { await ev(() => [...document.querySelectorAll(".rg-l")].find(x => x.textContent.includes("Mot de passe")).querySelector(".rg-sw").click()); await p.type('input[placeholder="Mot de passe"]', S.mdp); }
    await clicTexte("button", "Créer le salon");
    if (!(await attendre(() => M.lobby !== "", 20000))) { log("ÉCHEC création"); return fin(false); }
    R.code = await ev(() => M.lobby); log("salon créé", R.code);
  } else {
    const trouver = async () => { const idx = ((await db()).smout || {}).index || {}; const c = Object.entries(idx).filter(([k, v]) => v.status === "waiting" && v.hote === S.hote).sort((a, b) => b[1].maj - a[1].maj); return c.length ? c[0][0] : null; };
    await clicTexte("button", "Rejoindre un salon"); await sleep(500);
    let code = null; for (let i = 0; i < 300 && !(code = await trouver()); i++) await sleep(300);
    if (!code) { log("ÉCHEC salon introuvable"); return fin(false); }
    await p.type('input[placeholder="CODE"]', code); await p.keyboard.press("Enter"); await sleep(1500);
    if (S.mdp || S.mdp_faux) {
      if (!(await attendre(() => !document.querySelector(".voile").classList.contains("cache"), 8000))) { log("ÉCHEC pas de demande de mot de passe"); return fin(false); }
      if (S.mdp_faux) {
        await attendre(() => document.activeElement && document.activeElement.type === "password", 8000) || await p.click('input[type="password"]');
        await p.type('input[type="password"]', S.mdp_faux); await p.keyboard.press("Enter");
        await attendre(() => document.body.textContent.includes("Mot de passe incorrect") || M.lobby !== "", 8000);  // la machine peut être chargée
        const refus = await ev(() => document.body.textContent.includes("Mot de passe incorrect") && M.lobby === "");
        R.mdp_faux_refuse = refus; log(refus ? "mauvais mot de passe refusé" : "BUG: mauvais mot de passe accepté");
        if (!refus) return fin(false);
        await ev(() => { document.querySelector('input[type="password"]').value = ""; });
      }
      await attendre(() => document.activeElement && document.activeElement.type === "password", 8000) || await p.click('input[type="password"]');
      await p.type('input[type="password"]', S.mdp || ""); await p.keyboard.press("Enter");
    }
    if (!(await attendre(() => M.lobby !== "", 15000))) { log("ÉCHEC rejoindre"); return fin(!!S.attendu_refus); }
    R.code = await ev(() => M.lobby); log("a rejoint", R.code);
    await sleep(1500);  // l'invité voit les réglages de l'hôte (en lecture seule : pas de curseurs)
    const inv = await ev(() => ({ salon: !!document.querySelector(".salon-partie"), t: texteJeu(), curseurs: [...document.querySelectorAll(".salon-partie input[type=range], .salon-partie .tuile-reglage .pas")].filter(x => x.offsetParent !== null).length }));
    R.reglages_invite = !inv.salon || ((/manches/i.test(inv.t) || /temps de jeu/i.test(inv.t)) && /essais/i.test(inv.t) && /lettres/i.test(inv.t) && inv.curseurs === 0);  // (partie déjà lancée : rien à vérifier)
    log(R.reglages_invite ? "réglages de l hôte visibles sans curseurs" : "ÉCHEC réglages de l hôte non visibles", JSON.stringify({ curseurs: inv.curseurs, t: inv.t.slice(0, 400) }));
    if (!R.reglages_invite && !S.attendu_refus) return fin(false);
    if (S.capture_salon) { await sleep(2500); await p.screenshot({ path: S.capture_salon }); }
  }
  for (let partie = 1; partie <= (S.parties || 1); partie++) {
    if (S.role === "host") {
      if (!(await attendre(n => M.nbJoueurs >= n && document.querySelector(".joueur"), 120000, S.nb || 2))) { log("ÉCHEC joueurs manquants"); return fin(false); }
      if (partie === 1) {
        if (S.mode !== "CLASSIQUE") await clicTexte(".choix", ({ BLAST: "Blast", PRECISION: "Précision", MYSTERE: "Mystère", RUSH: "Rush", ELIMINATION: "Élimination", CHAINE: "Chaîne", COOP: "Coopératif", PIEGE: "Mot piégé" })[S.mode]);
        await sleep(300);
        if (S.cache) await clicTexte(".case", "Cible cachée");
        const regler = (cle, v) => ev((cle, v) => document.querySelector(`.salon-partie .tuile-reglage[data-cle=${cle}]`).fixer(v), cle, v);
        await regler("rounds", S.manches || 1);
        if (S.timer) await regler("timer", S.timer);
        if (S.essais) await regler("essais", S.essais);
      }
      await sleep(1500);
      if (!(await clicTexte("button.lancer", "Lancer"))) { log("ÉCHEC lancer"); return fin(false); }
      log("partie lancée", partie);
    }
    let debut = 1;
    if (S.role === "reprise") { await attendre(() => document.querySelector(".clavier") && document.querySelector(".stat .v"), 90000); debut = await ev(() => +document.querySelector(".stat .v").textContent || 1); log("reprend à la manche", debut); }
    for (let manche = debut; manche <= (S.manches || 1); manche++) {
      if (manche > 1 && await ev(() => !!document.querySelector(".podium, .fin-coop"))) { log("partie terminée avant la manche", manche); break; }
      if (!(await attendre(m => document.querySelector(".podium, .fin-coop") || (document.querySelector(".clavier") || texteJeu().includes("Tu es éliminé")) && document.querySelector(".stat .v")?.textContent === String(m) && (M.reglages.game_mode === "PIEGE" || M.dernierMot), 90000, manche))) { log("ÉCHEC manche pas commencée", manche, JSON.stringify(await ev(() => ({ t: texteJeu().slice(0, 200), clavier: !!document.querySelector(".clavier"), v: document.querySelector(".stat .v")?.textContent, mot: M.dernierMot })))); return fin(false); }
      if (await ev(() => !!document.querySelector(".podium, .fin-coop"))) { log("partie terminée avant la manche", manche, "(fin anticipée)"); break; }  // 10.4 : Élimination : la manche peut finir très vite
      if (await ev(() => texteJeu().includes("Tu es éliminé"))) { log(`manche ${manche} : éliminé, spectateur`); R.elimine = manche; await attendre(m => document.querySelector(".podium, .fin-coop") || +document.querySelector(".stat .v").textContent > m, 300000, manche); continue; }
      await sleep(1200);
      const mot = S.mode === "PIEGE" ? "" : await ev(() => M.dernierMot); if (mot) R.mots.push(mot);
      if (S.capture_jeu && manche === 1) { await p.keyboard.type("ab"); await sleep(200); await p.screenshot({ path: S.capture_jeu }); await p.keyboard.press("Backspace"); await p.keyboard.press("Backspace");
        R.deborde = await ev(() => { const w = document.documentElement.clientWidth; return [...document.querySelectorAll("body *")].filter(e => { const r = e.getBoundingClientRect(); return r.width > 0 && (r.right > w + 1 || r.left < -1); }).slice(0, 4).map(e => e.className); }); log("débordements", JSON.stringify(R.deborde)); } log(`partie ${partie} manche ${manche} mot ${mot}`);
      if (S.retour_salon) {  // l'hôte ramène tout le monde au salon en cours de partie (avec confirmation)
        await sleep(3000); await clicTexte("button", "Lobby"); await sleep(400); await ev(() => document.querySelector(".voile:not(.cache) .dlg-oui")?.click());  // 9.0 : bouton de l'hôte en haut à gauche ; 9.1 : confirmation dans une fenêtre du jeu
        if (!(await attendre(() => document.querySelector(".joueur"), 30000))) { log("ÉCHEC pas de retour au salon"); return fin(false); }
        log("retour au salon (demandé par l'hôte)"); R.retour_salon = true; await sleep(2000); return fin(true);
      }
      if (S.attend_retour_salon) {
        if (!(await attendre(() => document.querySelector(".joueur"), 90000))) { log("ÉCHEC pas de retour au salon"); return fin(false); }
        log("retour au salon (demandé par l'hôte)"); R.retour_salon = true; await sleep(2000); return fin(true);
      }
      if (S.planter_manche === manche) { log("PLANTAGE simulé"); R.config = await ev(() => JSON.stringify(Object.assign(JSON.parse(localStorage.getItem("smout_config") || "{}"), JSON.parse(localStorage.getItem("socle_session") || "{}"))));  /* 11.8 : session (même joueur) dans socle_session */ fs.writeFileSync(S.sortie, JSON.stringify(Object.assign(R, { ok: true, plante: true }))); b.process().kill("SIGKILL"); process.exit(0); }
      const jeu = S.jeu || "gagne";
      if (S.mode === "PIEGE") await jeuPiege(manche);
      else if (jeu === "gagne") { await p.keyboard.type(mot.slice(1).toLowerCase(), { delay: 15 }); await p.keyboard.press("Enter"); }
      else if (jeu === "perd") {
        const faux = await ev((m, mys) => [...MOTS.multiBanque].filter(x => x.length === m.length && x !== m && (mys || x[0] === m[0])).sort().slice(0, 12), mot, S.mode === "MYSTERE");
        const essais = await ev(() => M.reglages.essais || 6);
        for (let k = 0; k < essais; k++) { await p.keyboard.type(faux[k].slice(1).toLowerCase(), { delay: 5 }); await p.keyboard.press("Enter"); await sleep(250); }
      } else if (jeu === "rush") {
        let n = 0;
        while (true) {
          const reste = await ev(() => { const v = document.querySelectorAll(".stat .v")[1].textContent.split(":"); return +v[0] * 60 + +v[1]; });
          if (reste <= 2) break;
          const m = await ev(() => M.dernierMot); await p.keyboard.type(m.slice(1).toLowerCase(), { delay: 5 }); await p.keyboard.press("Enter"); n++; await sleep(600);
        }
        (R.rush_trouves ||= []).push(n); log("rush trouvés", n);
      }
      await sleep(1000);
      await ev(() => { window.__clic = false; });
      const ok = await attendre(m => { if (document.querySelector(".podium, .fin-coop") || (document.querySelector(".stat .v") && +document.querySelector(".stat .v").textContent > m)) return true;
        const b = [...document.querySelectorAll(".btn")].find(x => !x.classList.contains("cache") && /Manche suivante|Voir les résultats/.test(x.textContent));
        if (b && M.estHote && !window.__clic) { window.__clic = true; b.click(); } return false; }, 300000, manche);
      if (!ok) { log("ÉCHEC manche suivante / résultats"); return fin(false); }
    }
    if (!(await attendre(() => document.querySelector(".podium, .fin-coop"), 90000))) { log("ÉCHEC pas de résultats"); return fin(false); }
    await sleep(2500);
    const d = await db(); const res = Object.fromEntries(Object.values(d.smout.lobbies[R.code].players).map(x => [x.name, x.score]));
    (R.resultats ||= []).push(res); log("résultats", JSON.stringify(res));
    R.texte_podium = await ev(() => document.querySelector(".titre").textContent + " | " + [...document.querySelectorAll(".tableau .r:not(.h)")].map(r => r.textContent).join(" ; "));
    if (S.capture) await p.screenshot({ path: S.capture });
    if (partie < (S.parties || 1)) {
      if (await ev(() => M.estHote)) await clicTexte("button", "Rejouer dans ce salon");
      if (!(await attendre(() => document.querySelector(".joueur"), 60000))) { log("ÉCHEC retour au salon"); return fin(false); }
      log("retour au salon");
    }
  }
  // 11.2 : chaque partie terminée compte une fois dans « Parties jouées » (jamais deux fois, même si l'écran de fin revient)
  R.multi = await ev(() => { const m = lireStats().multi; return { parties: m.parties, victoires: m.victoires, podiums: m.podiums, classees: m.classees, modes: m.modes }; });
  R.multi_parties = R.multi.parties; log("statistiques multi", JSON.stringify(R.multi));
  if (R.multi.victoires > R.multi.classees || R.multi.podiums > R.multi.classees || R.multi.classees > R.multi.parties) R.erreurs.push("statistiques multi incohérentes " + JSON.stringify(R.multi));
  if (S.mode && S.role !== "reprise" && !S.planter_manche && (R.multi.modes[S.mode] || 0) !== (S.parties || 1)) R.erreurs.push(`mode ${S.mode} compté ${R.multi.modes[S.mode] || 0} fois`);
  if (S.role !== "reprise" && !S.planter_manche && R.multi_parties !== (S.parties || 1)) R.erreurs.push(`parties multi comptées : ${R.multi_parties} au lieu de ${S.parties || 1}`);
  await sleep((S.rester ?? 6) * 1000);
  await fin(true);
})().catch(e => { R.erreurs.push(String(e)); log("EXCEPTION", e.message); fin(false); });
