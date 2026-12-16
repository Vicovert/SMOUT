// Compte SMOUT côté web (11.8 : compte du socle, Socle.Compte, branché par smout.js) sur le faux serveur : création par l'interface (rattachement du joueur anonyme),
// erreurs, connexion sur un 2e appareil, synchronisation dans les deux sens (envoi automatique, relecture au chargement), déconnexion.
// Laisse le compte COMPTE_CROISE (mot de passe « croise1 ») pour le test PC (connexion d'un compte créé sur le web).
const puppeteer = require("puppeteer-core");
const sleep = ms => new Promise(r => setTimeout(r, ms));
const BASE = "http://127.0.0.1:9000", SITE = process.env.SMOUT_SITE || "http://127.0.0.1:8000/?test=1&fb=http://127.0.0.1:9000/";
const MAIL = process.env.COMPTE_CROISE || "croise@test.fr";
const res = []; const ok = (n, c, i = "") => { res.push(!!c); console.log((c ? "OK    " : "ÉCHEC ") + n + (i ? "  — " + i : "")); };
const db = async () => (await (await fetch(BASE + "/__admin.json")).json()) || {};
// 11.8 : avancement de SMOUT sous /socle/comptes/<uid>/smout = { maj, donnees: JSON({ smout_config }) } ; session dans socle_session
const avancement = async uid => { const c = ((((await db()).socle || {}).comptes || {})[uid] || {}).smout || {}; try { return (JSON.parse(c.donnees || "{}").smout_config) || {}; } catch (e) { return {}; } };
(async () => {
  const b = await puppeteer.launch({ executablePath: process.env.CHROME || "/usr/bin/google-chrome", headless: "new", args: ["--no-sandbox"] });
  const err = [];
  async function appareil(nom, config) {  // un nouvel appareil = un nouveau contexte de navigateur (stockage vide)
    const p = await (await b.createBrowserContext()).newPage(); await p.setViewport({ width: 390, height: 844, isMobile: true, hasTouch: true });
    p.on("pageerror", e => err.push(nom + ": " + e.message)); p.on("dialog", d => d.accept());
    await p.evaluateOnNewDocument(() => { window.SMOUT_FLUX_URL = "http://127.0.0.1:9000/"; }); await p.setRequestInterception(true);  // 11.1 : flux temps réel vers le faux serveur
    p.on("request", async r => { const u = r.url(); let c = null;
      if (u.includes("firebasedatabase.app")) c = BASE + "/" + u.split(".app/")[1]; else if (u.includes("securetoken")) c = BASE + "/token"; else if (u.includes("identitytoolkit")) c = BASE + "/signup?op=" + u.split("accounts:")[1].split("?")[0];
      if (!c) return r.continue();
      if (r.method() === "OPTIONS") return r.respond({ status: 204, headers: { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Methods": "*", "Access-Control-Allow-Headers": "*" } });
      const x = await fetch(c, { method: r.method(), body: r.postData(), headers: { "Content-Type": r.headers()["content-type"] || "application/json" } });
      r.respond({ status: x.status, headers: { "Access-Control-Allow-Origin": "*" }, contentType: "application/json", body: await x.text() }); });
    await p.evaluateOnNewDocument(c => { if (!sessionStorage.getItem("i")) { localStorage.setItem("smout_config", JSON.stringify(c)); sessionStorage.setItem("i", "1"); } }, config);
    await p.goto(SITE, { waitUntil: "networkidle2" }); return p;
  }
  const ev = (p, f, ...a) => p.evaluate(f, ...a);
  const clic = (p, t) => ev(p, t => { const e = [...document.querySelectorAll("button")].find(x => x.textContent.trim() === t && x.offsetParent); if (e) e.click(); return !!e; }, t);
  const saisir = async (p, mail, mdp) => { await ev(p, (m, w) => { const [a, c] = document.querySelectorAll('.voile:not(.cache) input[type=email], .voile:not(.cache) input[type=password]'); a.value = m; c.value = w; }, mail, mdp); };
  const message = p => ev(p, () => [...document.querySelectorAll(".voile:not(.cache) div.gras")].map(x => x.textContent).filter(Boolean).pop() || "");

  // appareil A : avancement local, puis création du compte par l'interface (pseudo → Compte)
  const a = await appareil("A", { pseudo: "CAMILLE", mdj_serie: 3, theme: "AURORE", stats: { solo: { parties: 5, victoires: 4 } } });
  await ev(a, () => FB.jeton()); const uidA = await ev(a, () => FB.uid);
  await ev(a, () => changerPseudo()); await sleep(200);
  ok("pseudo : section Compte avec « Se connecter ou créer un compte »", await clic(a, "Se connecter ou créer un compte")); await sleep(200);
  await saisir(a, MAIL, "abc"); await clic(a, "Créer le compte"); await sleep(500);
  ok("mot de passe trop court refusé", (await message(a)).includes("trop court"), await message(a));
  await saisir(a, MAIL, "croise1"); await clic(a, "Créer le compte"); await sleep(1200);
  const cA = await ev(a, () => Socle.session.lire());
  ok("compte créé, joueur anonyme rattaché (même identifiant)", cA.compte_email === MAIL && (await ev(a, () => FB.uid)) === uidA, JSON.stringify(cA).slice(0, 160));
  const enr = await avancement(uidA), prA = (((await db()).socle || {}).profils || {})[uidA] || {};
  ok("avancement envoyé au compte (sous /socle), pseudo dans le profil public", enr.mdj_serie === 3 && enr.stats && enr.stats.solo.parties === 5 && !("pseudo" in enr) && prA.pseudo === "CAMILLE", JSON.stringify(enr).slice(0, 160) + " " + JSON.stringify(prA));
  await ev(a, () => changerPseudo()); await sleep(200);
  ok("pseudo : « Connecté : adresse » et l'icône « Se déconnecter »", await ev(a, m => document.body.innerText.includes("Connecté : " + m), MAIL) && await ev(a, () => !!document.querySelector('button[aria-label="Se déconnecter"]')));
  await ev(a, () => document.querySelector('.voile:not(.cache) button[aria-label="Fermer"]')?.click());

  // appareil B : erreurs, puis connexion
  const jour = (d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`)(new Date());
  const bb = await appareil("B", { pseudo: "BOBBY", mdj_serie: 0, last_mdj: jour });  // 9.17 : mot du jour déjà joué ici avant de se connecter
  await ev(bb, () => ouvrirCompte()); await sleep(200);
  await saisir(bb, MAIL, "faux123"); await clic(bb, "Se connecter"); await sleep(600);
  ok("mauvais mot de passe refusé", (await message(bb)).includes("incorrect"), await message(bb));
  await saisir(bb, MAIL, "autre12"); await clic(bb, "Créer le compte"); await sleep(600);
  ok("adresse déjà utilisée refusée à la création", (await message(bb)).includes("déjà un compte"), await message(bb));
  await ev(bb, () => { [...document.querySelectorAll(".voile:not(.cache) button.lien")].find(x => x.textContent.includes("oublié")).click(); }); await sleep(500);
  ok("mot de passe oublié : e-mail envoyé", (await message(bb)).includes("a été envoyé"), await message(bb));
  await saisir(bb, MAIL, "croise1"); await clic(bb, "Se connecter"); await sleep(1500);
  const cB = await ev(bb, () => lireConfig());
  ok("connexion sur un 2e appareil : même joueur", (await ev(bb, () => FB.uid)) === uidA);
  ok("l'avancement du compte remplace celui de l'appareil (pseudo du compte)", (await ev(bb, () => pseudo())) === "CAMILLE" && cB.mdj_serie === 3 && cB.theme === "AURORE", JSON.stringify(cB).slice(0, 160));
  ok("mot du jour joué avant de se connecter : toujours marqué joué (pas de 2e partie, 9.17)", cB.last_mdj === jour, String(cB.last_mdj));
  ok("l'accueil affiche le pseudo du compte", (await ev(bb, () => document.body.innerText)).includes("C") && (await ev(bb, () => pseudo())) === "CAMILLE");

  // changement sur B → compte → relu par A au chargement
  await ev(bb, () => majConfig({ mdj_serie: 9 })); await sleep(3500);
  const enr2 = await avancement(uidA);
  ok("un changement est envoyé automatiquement au compte", enr2.mdj_serie === 9, String(enr2.mdj_serie));
  await a.reload({ waitUntil: "networkidle2" }); await sleep(1500);
  ok("au chargement, l'autre appareil relit l'avancement plus récent", (await ev(a, () => lireConfig().mdj_serie)) === 9);
  ok("on reste connecté après rechargement", (await ev(a, () => Socle.session.lire().compte_email)) === MAIL);

  // déconnexion sur B (le compte reste pour le test PC)
  await ev(bb, () => Compte.deconnecter()); await ev(bb, () => FB.jeton());
  const cB2 = await ev(bb, () => Object.assign({}, lireConfig(), { session: Socle.session.lire(), ps: pseudo() }));
  ok("déconnexion : compte oublié (pseudo compris), avancement local gardé, nouveau joueur anonyme", !cB2.session.compte_email && cB2.ps === "ANONYME" && cB2.mdj_serie === 9 && (await ev(bb, () => FB.uid)) !== uidA, JSON.stringify(cB2.session));
  // 11.8 : joueur connecté avant la 11.8 : session dans smout_config, avancement sous /smout/comptes/<uid> (pas encore sous /socle)
  const e = await appareil("E", {}); await ev(e, () => FB.jeton()); const uidE = await ev(e, () => FB.uid);
  ok("(préparation) compte E créé", (await ev(e, () => Compte.creer("elise@test.fr", "elise1"))) === null);
  await sleep(500); await fetch(`${BASE}/__supprimer?chemin=socle/comptes/${uidE}`, { method: "POST" });
  await fetch(`${BASE}/__ecrire?chemin=smout/comptes/${uidE}`, { method: "POST", body: JSON.stringify({ maj: Date.now(), donnees: JSON.stringify({ pseudo: "ELISE", mdj_serie: 42, theme: "AURORE" }) }) });
  const f = await appareil("F", { auth_refresh: "r-" + uidE, compte_email: "elise@test.fr", pseudo: "ELISE", pseudo_reserve: "ELISE", compte_sync: 5, mdj_serie: 1 }); await sleep(2500);
  const cF = await ev(f, () => ({ s: Socle.session.lire(), c: lireConfig(), uid: FB.uid }));
  ok("ancienne session de smout_config importée dans le socle (toujours connecté, même joueur), puis retirée", cF.s.compte_email === "elise@test.fr" && cF.s.pseudo === "ELISE" && cF.uid === uidE && !("auth_refresh" in cF.c) && !("compte_email" in cF.c) && !("pseudo" in cF.c), JSON.stringify(cF.s));
  const dF = await db();
  ok("avancement de /smout/comptes repris (appliqué, copié sous /socle, ancien gardé)", cF.c.mdj_serie === 42 && !!((((dF.socle || {}).comptes || {})[uidE] || {}).smout) && !!((dF.smout.comptes || {})[uidE]), String(cF.c.mdj_serie));
  // 11.12 : mot du jour commencé sur un appareil, continué sur un autre (retour d'un joueur : le chrono reprenait au temps du dernier essai validé,
  // le temps passé depuis était perdu et le temps enregistré trop court)
  {
    const mailM = `mdj${Date.now()}@test.fr`, taper = async (p, m) => { await p.keyboard.type(m.slice(1).toLowerCase(), { delay: 5 }); await p.keyboard.press("Enter"); await sleep(300); };
    const lignes = p => ev(p, () => [...document.querySelector(".grille").cases].filter(l => l[1].textContent).length);
    const chrono = p => ev(p, () => { const [m, s] = document.querySelector(".stats").innerText.match(/(\d\d):(\d\d)/).slice(1); return +m * 60 + +s; });
    const g = await appareil("G", {}); await ev(g, async m => { await FB.jeton(); await Compte.creer(m, "secret1"); }, mailM);
    await ev(g, () => solo(true)); await sleep(500);
    const motM = await ev(g, () => motGraine(trier(MOTS.liste), "mdj:" + aujourdhui()));
    const essM = await ev(g, m => [...MOTS.banque].filter(x => x.length === m.length && x[0] === m[0] && x !== m).sort().slice(0, 2), motM);
    await sleep(2000); await taper(g, essM[0]); await sleep(6000);
    const tG = await chrono(g); await ev(g, () => window.dispatchEvent(new Event("blur"))); await sleep(1500);  // on passe à l'autre appareil
    const hh = await appareil("H", {}); await ev(hh, async m => { await FB.jeton(); return Compte.connecter(m, "secret1"); }, mailM);
    await ev(hh, () => solo(true)); await sleep(1200);
    const tH = await chrono(hh);
    ok("mot du jour sur un 2e appareil : essais repris et chrono au temps quitté (pas au temps du dernier essai)", (await lignes(hh)) === 1 && tH >= tG, `G ${tG} s, H ${tH} s`);
    await taper(hh, essM[1]); await sleep(2000); await ev(hh, () => window.dispatchEvent(new Event("blur"))); await sleep(1500);
    await ev(g, () => window.dispatchEvent(new Event("focus"))); await sleep(2000);
    ok("retour sur le 1er appareil : l'essai joué ailleurs apparaît", (await lignes(g)) === 2, String(await lignes(g)));
    await ev(g, () => window.dispatchEvent(new Event("blur"))); await sleep(1500); await ev(hh, () => window.dispatchEvent(new Event("focus"))); await sleep(1500);
    await taper(hh, motM); await sleep(3500);
    const tFin = await ev(hh, () => lireStats().mdj.temps_total);
    ok("mot trouvé sur le 2e appareil : temps enregistré = temps total joué", tFin >= tG + 3, `${tFin} s (quitté à ${tG} s)`);
    await ev(g, () => window.dispatchEvent(new Event("focus"))); await sleep(2500);
    ok("retour sur le 1er appareil après la fin : accueil + résumé du mot du jour (11.22)", await ev(g, () => !!document.querySelector(".menu-ligne.mdj") && /Mot du jour/.test(document.querySelector(".voile-resume:not(.cache) .resume-partie")?.textContent || "")));
  }
  ok("aucune erreur JavaScript", !err.length, err.join(" | "));
  console.log(`${res.filter(Boolean).length}/${res.length} conformes`); await b.close(); process.exit(res.every(Boolean) ? 0 : 1);
})().catch(e => { console.log("EXCEPTION", e); process.exit(1); });
