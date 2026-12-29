// 10.10 : notifications : abonnement perdu (« Mettre à jour » désinscrivait le service worker) ou effacé par le serveur → refait au lancement ; jamais si désactivé
// (faux service de notifications : pushManager simulé, faux serveur Firebase)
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
  const A = await joueur("ALICE");
  await ev(A, async m => { await Compte.creer(m, "secret1"); }, `notif${Date.now()}@test.fr`); await sleep(1200);
  const prep = async (voulu) => ev(A, async v => {
    Object.defineProperty(Notification, "permission", { get: () => "granted", configurable: true });
    window.__abo = { endpoint: "https://fcm.googleapis.com/fcm/send/xyz" + Math.random(), toJSON() { return { endpoint: this.endpoint, keys: { p256dh: "k".repeat(87), auth: "a".repeat(22) } }; } };
    const pm = { getSubscription: async () => window.__abo, subscribe: async () => (window.__abo = { endpoint: "https://fcm.googleapis.com/fcm/send/xyz" + Math.random(), toJSON() { return { endpoint: this.endpoint, keys: { p256dh: "k".repeat(87), auth: "a".repeat(22) } }; } }) };
    Object.defineProperty(navigator.serviceWorker, "ready", { get: () => Promise.resolve({ pushManager: pm }), configurable: true });

    if (v !== undefined) majConfig({ notifs_voulues: v }); Notifs.repare = false;
    await Notifs.reparer(); return Object.keys((await FB.get(`push/${FB.uid}/abos`)) || {}).length;
  }, voulu);
  ok("ancien joueur (autorisé, pas de choix noté) : réabonné", (await prep(undefined)) === 1);
  ok("désactivé sur l'appareil : pas de réabonnement", await ev(A, async () => { await FB.ok("DELETE", `push/${FB.uid}/abos`); majConfig({ notifs_voulues: false }); Notifs.repare = false; await Notifs.reparer(); return !(await FB.get(`push/${FB.uid}/abos`)); }));
  ok("activé, abonnement effacé par le serveur : remis", (await prep(true)) === 1);
  // 11.10 : l'abonnement que l'appareil avait enregistré a été effacé par le serveur (refusé : désabonné ou expiré) → un neuf, pas le même
  ok("abonnement mort (effacé par le serveur après un refus) : remplacé par un neuf", await ev(A, async () => {
    const f = window.fetch; window.fetch = (u, o) => String(u).endsWith("/cle") ? Promise.resolve(new Response(JSON.stringify({ cle: "BA".repeat(43) }))) : f(u, o);  // clé du serveur (simulée)
    const avant = window.__abo.endpoint; await FB.ok("DELETE", `push/${FB.uid}/abos`); Notifs.repare = false; try { await Notifs.reparer(); } finally { window.fetch = f; }
    const abos = Object.values((await FB.get(`push/${FB.uid}/abos`)) || {}); return abos.length === 1 && abos[0].e !== avant && window.__abo.endpoint !== avant; }));
  ok("abonnement présent sur le serveur : gardé tel quel", await ev(A, async () => {
    const avant = window.__abo.endpoint; Notifs.repare = false; await Notifs.reparer();
    const abos = Object.values((await FB.get(`push/${FB.uid}/abos`)) || {}); return abos.length === 1 && abos[0].e === avant && window.__abo.endpoint === avant; }));
  // 11.11 : relevé de l'état des notifications de l'appareil (lu par « Inspecter un compte »)
  const diag = () => ev(A, async () => Object.values((await FB.get(`push/${FB.uid}/diag`)) || {})[0] || null);
  await ev(A, async () => { const f = window.fetch; window.fetch = (u, o) => String(u).endsWith("/cle") ? Promise.resolve(new Response(JSON.stringify({ cle: "BA".repeat(43) }))) : f(u, o);
    await FB.ok("DELETE", `push/${FB.uid}/abos`); Notifs.repare = false; try { await Notifs.reparer(); } finally { window.fetch = f; } });
  let d = await diag();
  ok("relevé au lancement : réparé, abonnement trouvé mort, autorisation accordée", d && d.etape === "ok:lancement" && d.abo === "mort" && d.perm === "granted" && typeof d.t === "number", JSON.stringify(d));
  await ev(A, async () => { Notifs.repare = false; navigator.serviceWorker.__pm = null; const pm = (await navigator.serviceWorker.ready).pushManager; pm.getSubscription = async () => { throw new Error("panne simulée"); }; await Notifs.reparer(); });
  d = await diag();
  ok("relevé d'un échec : étape et message", d && d.etape === "echec:lecture:lancement" && /panne simulée/.test(d.err || ""), JSON.stringify(d));
  await ev(A, async () => { Object.defineProperty(Notification, "permission", { get: () => "default", configurable: true }); Notifs.repare = false; await Notifs.reparer(); });
  d = await diag();
  ok("relevé quand le téléphone a retiré l'autorisation", d && d.etape === "perm" && d.perm === "default", JSON.stringify(d));
  await ev(A, () => Object.defineProperty(Notification, "permission", { get: () => "granted", configurable: true }));
  // 10.11 : « Tester » : le serveur (simulé) répond avec le délai, ou refuse (trop vite / aucun abonnement)
  const tester = (statut, corps) => ev(A, async (st, c) => { const f = window.fetch; window.fetch = (u, o) => String(u).includes("/tester") ? Promise.resolve(new Response(JSON.stringify(c), { status: st })) : f(u, o);
    Notifs.abonnement = async () => window.__abo;  // appareil abonné (simulé)
    try { Notifs.repare = false; return await Notifs.tester(); } finally { window.fetch = f; } }, statut, corps);
  await prep(true);
  ok("test de notification : le serveur donne le délai (20 s)", (await tester(200, { delai: 20 })).delai === 20);
  ok("test de notification : trop rapproché → message clair", /Attends/.test((await tester(429, { erreur: "trop_vite" })).erreur || ""));
  ok("test de notification : sans abonnement côté serveur → message clair", /n'a aucun abonnement/.test((await tester(409, { erreur: "aucun_abonnement" })).erreur || ""));
  ok("« Mettre à jour » ne supprime plus le service worker", await ev(A, () => !/unregister\(\)/.test(MiseAJour.charger.toString())));
  // 10.12 : icône de la barre d'état Android : silhouette (fond transparent), sinon elle s'affiche en carré blanc
  ok("icône de notification : badge monochrome transparent référencé par le service worker", await ev(A, async () => { const sw = await (await fetch("sw.js")).text(); if (!/badge: "icones\/badge-96\.png"/.test(sw)) return false;
    const im = new Image(); im.src = "icones/badge-96.png"; await im.decode(); const c = document.createElement("canvas"); c.width = c.height = 96; const x = c.getContext("2d"); x.drawImage(im, 0, 0);
    const d = x.getImageData(0, 0, 96, 96).data; let transp = 0, plein = 0, couleur = 0; for (let i = 0; i < d.length; i += 4) { if (d[i + 3] === 0) transp++; else if (d[i + 3] > 200) plein++; if (d[i + 3] > 0 && (d[i] < 250 || d[i + 1] < 250 || d[i + 2] < 250)) couleur++; }
    return transp > 1000 && plein > 3000 && couleur === 0; }));
  // 11.35 : « Dépassement au Marathon » : choix dans les Réglages, enregistré sur le compte ; la notification ouvre le menu Solo (classement)
  await ev(A, () => reglages()); await sleep(500);
  const ligne = () => ev(A, () => { const l = [...document.querySelectorAll(".page-reglages .rg-l")].find(x => /Dépassement au Marathon/.test(x.textContent)), i = l && l.querySelector('[role="switch"]'); return i ? i.getAttribute("aria-checked") : null; });
  ok("Réglages : « Dépassement au Marathon », activé d'office", (await ligne()) === "true", String(await ligne()));
  await ev(A, () => { const l = [...document.querySelectorAll(".page-reglages .rg-l")].find(x => /Dépassement au Marathon/.test(x.textContent)); l.querySelector('[role="switch"]').click(); }); await sleep(900);
  const prefs = await ev(A, () => FB.get(`push/${FB.uid}/prefs`));
  ok("coupé : enregistré sur le compte, les autres choix gardés", prefs && prefs.marathon === false && prefs.ami === true && prefs.rappel === true, JSON.stringify(prefs));
  await ev(A, () => { accueil(); reglages(); }); await sleep(700);
  ok("toujours coupé en rouvrant les Réglages", (await ligne()) === "false", String(await ligne()));
  ok("notification touchée : ouvre le menu Solo, avec le classement du Marathon", await ev(A, () => { accueil(); Notifs.ouvrir("?ouvrir=marathon"); return !!document.querySelector(".classement-marathon"); }));
  ok("en pleine partie, elle ne quitte pas la partie", await ev(A, async () => { await solo("libre"); Notifs.ouvrir("?ouvrir=marathon"); return !!document.querySelector(".clavier"); }));
  // 11.36 : autorisation (et abonnement) retirée puis rendue par l'appareil : SMOUT se réabonne
  const autorisation = async (v, evenement = true) => ev(A, async (v, evenement) => {
    const st = await navigator.permissions.query({ name: "notifications" }); window.__perm = v; if (v !== "granted") window.__abo = null;
    if (evenement) (Notifs.etat || st).dispatchEvent(new Event("change")); }, v, evenement);
  const abos = () => ev(A, async () => Object.keys((await FB.get(`push/${FB.uid}/abos`)) || {}).length);
  await ev(A, () => { accueil(); window.__perm = "granted"; Object.defineProperty(Notification, "permission", { get: () => window.__perm, configurable: true });
    const f = window.fetch; window.fetch = (u, o) => String(u).endsWith("/cle") ? Promise.resolve(new Response(JSON.stringify({ cle: "BA".repeat(43) }))) : f(u, o); Notifs.abonnement = async () => window.__abo;
    Object.defineProperty(navigator.serviceWorker, "ready", { get: () => Promise.resolve({ pushManager: { getSubscription: async () => window.__abo,
      subscribe: async () => (window.__abo = { endpoint: "https://fcm.googleapis.com/fcm/send/xyz" + Math.random(), toJSON() { return { endpoint: this.endpoint, keys: { p256dh: "k".repeat(87), auth: "a".repeat(22) } }; } }) } }), configurable: true }); });
  await prep2(true);
  async function prep2(v) { await ev(A, async v => { await FB.ok("DELETE", `push/${FB.uid}/abos`); majConfig({ notifs_voulues: v, notifs_abo: null }); window.__abo = null; Notifs.repare = false; await Notifs.reparer(); }, v); }
  const e1 = await ev(A, () => window.__abo && window.__abo.endpoint); await autorisation("default"); await ev(A, () => reglages()); await sleep(400);
  const inter = () => ev(A, () => { const i = document.querySelector('.page-reglages [role="switch"]'); return i && i.getAttribute("aria-checked"); }), avant = await inter();
  await autorisation("granted"); await sleep(1200);
  ok("autorisation retirée puis rendue pendant que le jeu est ouvert : réabonné tout seul", await ev(A, e => !!window.__abo && window.__abo.endpoint !== e, e1));
  ok("l'ancien abonnement, mort, est retiré du compte : un seul reste", (await abos()) === 1, String(await abos()));
  ok("Réglages ouverts : l'interrupteur se rallume sans quitter la page", avant === "false" && (await inter()) === "true", `${avant} ${await inter()}`);
  await autorisation("default", false); await ev(A, () => { Notifs.repare = false; return Notifs.reparer(); }); await autorisation("granted", false); await sleep(4500);
  ok("absente à l'ouverture, rendue un peu après sans que le navigateur le signale : réabonné", await ev(A, () => !!window.__abo) && (await abos()) === 1);
  await autorisation("default", false); await autorisation("granted", false); await ev(A, () => document.dispatchEvent(new Event("visibilitychange"))); await sleep(1200);
  ok("retour sur SMOUT après l'autre jeu : réabonné", await ev(A, () => !!window.__abo) && (await abos()) === 1);
  await prep2(false); await autorisation("default"); await autorisation("granted"); await sleep(4000);
  ok("notifications coupées par le joueur : jamais réactivées", !(await ev(A, () => !!window.__abo)) && (await abos()) === 0);
  await prep2(undefined); await ev(A, async () => { await FB.ok("DELETE", `push/${FB.uid}/abos`); majConfig({ notifs_voulues: null }); }); await autorisation("default"); await autorisation("granted"); await sleep(1200);
  ok("jamais activées dans SMOUT (autorisées pour l'autre jeu seulement) : rien ne s'active en cours de jeu", (await abos()) === 0);
  // 11.36 : historique de l'appareil, pour dater une coupure
  await ev(A, () => majConfig({ notifs_journal: null, notifs_voulues: null })); await prep2(true); await ev(A, () => Notifs.journal("ouverture")); await sleep(1100); await ev(A, () => Notifs.journal("quitte"));
  const h1 = await ev(A, () => lireConfig().notifs_journal), t1 = (h1.at(-1).match(/^(\d+)>(\d+) /) || []).map(Number);
  ok("historique : même état → une seule ligne, dont l'heure de fin avance", h1.length === 1 && t1[2] > t1[1] && / granted a\w+ navigateur oui$/.test(h1[0]), JSON.stringify(h1));
  await autorisation("default"); await sleep(300); await autorisation("granted"); await sleep(900);
  const h2 = await ev(A, () => lireConfig().notifs_journal);
  ok("une coupure puis un retour : l'autorisation perdue, puis l'abonnement refait", h2.some(l => / autorisation default - /.test(l)) && / abonne:\S+ granted a\w+ /.test(h2.at(-1)), JSON.stringify(h2));
  const dh = await ev(A, async () => (await FB.get(`push/${FB.uid}/diag/${lireConfig().notifs_appareil}`)).h);
  ok("envoyé avec le relevé", dh && dh.split("\n").length >= 2 && /default/.test(dh), String(dh));
  await ev(A, () => Notifs.desactiver()); ok("coupure voulue par le joueur : notée comme telle", / coupe .* non$/.test(await ev(A, () => lireConfig().notifs_journal.at(-1))));
  ok("jamais plus de 30 lignes", await ev(A, async () => { for (let i = 0; i < 40; i++) await Notifs.journal("x" + i, true); return lireConfig().notifs_journal.length === 30; }));
  ok("jamais activées sur cet appareil : rien n'est noté", await ev(A, async () => { const c = lireConfig(); delete c.notifs_journal; delete c.notifs_voulues; localStorage.setItem("smout_config", JSON.stringify(c)); window.__perm = "default"; await Notifs.journal("ouverture"); return !lireConfig().notifs_journal; }));
  ok("aucune erreur JavaScript", !err.length, err.join(" | "));
  console.log(`${res.filter(Boolean).length}/${res.length} conformes`);
  await b.close();
})();
