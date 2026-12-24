// Lisibilité des 40 thèmes (web, faux serveur) : sur chaque page du jeu, tout texte (et toute icône) doit se détacher de son fond.
// Pour chaque thème et chaque page, on mesure le contraste (WCAG) entre la couleur du texte et le fond réellement dessiné derrière
// (fonds semi-transparents, dégradés et opacité compris). Moins de 3:1 = texte caché (ÉCHEC) ; entre 3:1 et 4,5:1 = faible (signalé).
// Usage : node themes_contraste.js [nom_du_theme ...]  (sans argument : tous les thèmes)
const puppeteer = require("puppeteer-core");
const sleep = ms => new Promise(r => setTimeout(r, ms));
const BASE = "http://127.0.0.1:9000", SITE = process.env.SMOUT_SITE || "http://127.0.0.1:8000/?test=1&fb=http://127.0.0.1:9000/";
const SEUIL = 3, FAIBLE = 4.5;
const SCAN = () => {
  const cv = document.createElement("canvas"); cv.width = cv.height = 1; const cx = cv.getContext("2d", { willReadFrequently: true });
  const parse = s => { cx.clearRect(0, 0, 1, 1); cx.fillStyle = "#000"; cx.fillStyle = s; cx.fillRect(0, 0, 1, 1); const d = cx.getImageData(0, 0, 1, 1).data; return [d[0], d[1], d[2], d[3] / 255]; };
  const sur = (f, b) => { const a = f[3]; return [f[0] * a + b[0] * (1 - a), f[1] * a + b[1] * (1 - a), f[2] * a + b[2] * (1 - a), 1]; };
  const lum = c => { const f = v => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }; return 0.2126 * f(c[0]) + 0.7152 * f(c[1]) + 0.0722 * f(c[2]); };
  const rapport = (a, b) => { const x = lum(a), y = lum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
  const hex = c => "#" + c.slice(0, 3).map(v => Math.round(v).toString(16).padStart(2, "0")).join("");
  const visible = e => { const r = e.getBoundingClientRect(); if (r.width < 1 || r.height < 1) return false;
    for (let x = e; x && x !== document.documentElement; x = x.parentElement) { const s = getComputedStyle(x); if (s.display === "none" || s.visibility === "hidden" || parseFloat(s.opacity) < 0.05) return false; } return true; };
  const chemin = e => { const t = []; for (let x = e; x && x !== document.body && t.length < 3; x = x.parentElement) t.unshift(x.tagName.toLowerCase() + (x.className && typeof x.className === "string" ? "." + x.className.trim().split(/\s+/).slice(0, 2).join(".") : "")); return t.join(" > "); };
  const fonds = e => {  // fonds possibles derrière l'élément (plusieurs si dégradé)
    const chaine = []; for (let x = e; x; x = x.parentElement) chaine.unshift(x);
    let cand = [[255, 255, 255, 1]];
    for (const x of chaine) { const s = getComputedStyle(x), bg = parse(s.backgroundColor), img = s.backgroundImage;
      if (img && img !== "none" && /gradient/.test(img)) { const cs = (img.match(/rgba?\([^)]*\)|#[0-9a-fA-F]{3,8}|color\([^)]*\)/g) || []).map(parse); if (cs.length) cand = cs.flatMap(c => cand.map(b => sur(c, b))); }
      else if (bg[3] > 0) cand = cand.map(b => sur(bg, b)); }
    return cand; };
  const opacite = e => { let o = 1; for (let x = e; x; x = x.parentElement) o *= parseFloat(getComputedStyle(x).opacity); return o; };
  const out = [], vus = new Set();
  const noter = (e, texte, couleur) => {
    const c = parse(couleur); if (c[3] === 0) return; c[3] *= opacite(e);
    let pire = 99, fg = null, bg = null;
    for (const b of fonds(e)) { const f = sur(c, b), r = rapport(f, b); if (r < pire) { pire = r; fg = f; bg = b; } }
    const cle = chemin(e) + "|" + texte; if (vus.has(cle)) return; vus.add(cle);
    out.push({ el: chemin(e), texte: texte.slice(0, 40), r: Math.round(pire * 100) / 100, fg: hex(fg), bg: hex(bg) });
  };
  const racine = document.querySelector(".voile:not(.cache)") || document.body;  // fenêtre ouverte : on ne mesure qu'elle (le reste est assombri derrière)
  for (const e of racine.querySelectorAll("*")) {
    if (e.closest('.cache, script, style, noscript, [aria-disabled="true"]') || e.disabled || !visible(e)) continue;  // 10.0 : réglages grisés (inactifs) exclus, comme les boutons désactivés
    const tag = e.tagName.toLowerCase();
    if (tag === "svg") { const s = getComputedStyle(e); const c = s.stroke !== "none" ? s.stroke : s.fill !== "none" ? s.fill : null; if (c) noter(e, "[icône]", c); continue; }
    if (e.closest("svg")) continue;
    if (tag === "input" || tag === "textarea") { if (e.value) noter(e, e.value, getComputedStyle(e).color); else if (e.placeholder) noter(e, e.placeholder, getComputedStyle(e, "::placeholder").color); continue; }
    const propre = [...e.childNodes].filter(n => n.nodeType === 3).map(n => n.textContent).join("").replace(/\s+/g, " ").trim();
    if (propre) noter(e, propre, getComputedStyle(e).color);
  }
  return out;
};
(async () => {
  const b = await puppeteer.launch({ executablePath: process.env.CHROME || "/usr/bin/google-chrome", headless: "new", args: ["--no-sandbox"] });
  const err = [], t0 = Date.now();
  for (const [n, m, r, moy, tr] of [["ZEBULON", 12, 58, 4, 98], ["YANN", 30, 44, 5, 30], ["WALTER", 7, 10, 2.5, 9]]) {
    const u = (await (await fetch(BASE + "/signup", { method: "POST", body: "{}" })).json()).localId;
    await fetch(`${BASE}/smout/classements/mdj/${u}.json?auth=tok-${u}`, { method: "PUT", body: JSON.stringify({ pseudo: n, meilleure: m, actuelle: 3, moyenne: moy, trouves: tr, maj: { ".sv": "timestamp" } }) });
    await fetch(`${BASE}/smout/classements/marathon/${u}.json?auth=tok-${u}`, { method: "PUT", body: JSON.stringify({ pseudo: n, record: r, score: r * 1000, mots: r, essais: 6, lmin: 6, lmax: 10, maj: { ".sv": "timestamp" } }) });
    await fetch(`${BASE}/smout/classements/marathon_live/${u}.json?auth=tok-${u}`, { method: "PUT", body: JSON.stringify({ pseudo: n, score: r * 100, mots: 2, maj: { ".sv": "timestamp" } }) });  // 11.30 : « en cours » sous le pseudo
    await fetch(`${BASE}/socle/profils/${u}.json?auth=tok-${u}`, { method: "PUT", body: JSON.stringify({ pseudo: n, code: "", vu: { ".sv": "timestamp" }, salon: "", cree: Date.UTC(2026, 9, 3) }) });
  }
  async function joueur(nom, tel) {
    const p = await (await b.createBrowserContext()).newPage(); await p.setViewport(tel ? { width: 390, height: 844, isMobile: true, hasTouch: true } : { width: 1280, height: 860 });
    p.on("pageerror", e => err.push(nom + ": " + e.message)); p.on("dialog", d => d.accept());
    await p.evaluateOnNewDocument(() => { window.SMOUT_FLUX_URL = "http://127.0.0.1:9000/"; }); await p.setRequestInterception(true);  // 11.1 : flux temps réel vers le faux serveur
    p.on("request", async r => { const u = r.url(); let c = null;
      if (u.includes("firebasedatabase.app")) c = BASE + "/" + u.split(".app/")[1]; else if (u.includes("securetoken")) c = BASE + "/token"; else if (u.includes("identitytoolkit")) c = BASE + "/signup?op=" + u.split("accounts:")[1].split("?")[0];
      if (!c) return r.continue();
      if (r.method() === "OPTIONS") return r.respond({ status: 204, headers: { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Methods": "*", "Access-Control-Allow-Headers": "*" } });
      try { const x = await fetch(c, { method: r.method(), body: r.postData(), headers: { "Content-Type": r.headers()["content-type"] || "application/json" } });
        await r.respond({ status: x.status, headers: { "Access-Control-Allow-Origin": "*" }, contentType: "application/json", body: await x.text() }); } catch (e) {} });
    await p.evaluateOnNewDocument(n => { if (!sessionStorage.getItem("i")) { const d = new Date(), auj = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
      localStorage.setItem("smout_config", JSON.stringify({ pseudo: n, last_mdj: auj, mdj_serie: 4, mdj_dernier_gagne: auj, stats: { historique: [{ d: auj, g: "mdj", m: "MAISON", v: true, e: 3, s: 0 }, { d: auj, g: "solo", m: "SALON", v: false, e: 6, s: 120 }],
        mdj: { parties: 9, victoires: 9, repartition: { 3: 4, 4: 5 }, serie: 4, meilleure_serie: 7, meilleur_score: 0 }, solo: { parties: 5, victoires: 3, repartition: { 4: 2, 5: 1 }, serie: 1, meilleure_serie: 2, meilleur_score: 900 },
        marathon: { parties: 3, record: 12, record_score: 800, mots: 30, meilleur_points: 1234, meilleur_detail: { mots: 12, essais: 6, lmin: 6, lmax: 10, difficile: false } } } })); sessionStorage.setItem("i", "1"); } }, nom);
    await p.goto(SITE, { waitUntil: "networkidle0" }); await p.evaluate(() => FB.jeton()); return p;
  }
  const ev = (p, f, ...a) => p.evaluate(f, ...a);
  const attendre = async (p, f, t = 10000, ...a) => { const fin = Date.now() + t; while (Date.now() < fin) { try { if (await ev(p, f, ...a)) return true; } catch (e) {} await sleep(200); } return false; };
  const A = await joueur("ALICE", process.env.TEL === "1"), B = await joueur("BOB", false);
  await ev(A, async m => { await Compte.creer(m, "secret1"); }, `alice${t0}@test.fr`); await sleep(800);
  const noms = await ev(A, () => Object.keys(THEMES).filter(n => THEMES[n].type !== "PERSO"));
  const [pk, pn] = (process.env.THEMES_PART || "0/1").split("/").map(Number);  // THEMES_PART=k/n : un thème sur n (répartition entre jobs)
  const choisis = process.argv.slice(2).length ? process.argv.slice(2) : noms.filter((_, i) => i % pn === pk);
  const problemes = {}, faibles = {}; let nbPages = 0; const sansEcran = new Set();
  const theme = async n => { for (const p of [A, B]) await ev(p, n => changerTheme(n), n); };
  // salon à deux joueurs
  await ev(A, () => multiAccueil()); await sleep(400); await ev(A, () => document.querySelector("button.a-creer").click()); await sleep(400);
  await ev(A, () => [...document.querySelectorAll("button")].find(x => x.textContent === "Créer le salon").click()); await sleep(1500);
  const code = await ev(A, () => M.lobby);
  await ev(B, () => multiAccueil()); await sleep(400); await ev(B, () => document.querySelector("button.a-rejoindre").click()); await sleep(600);
  await B.type('input[placeholder="CODE"]', code); await B.keyboard.press("Enter"); await attendre(A, () => M.nbJoueurs >= 2);
  // 11.28 : chat du salon : un message de chacun (le panneau est affiché sur toutes les pages du salon)
  for (const p of [A, B]) { await attendre(p, () => !!(window.Socle && Socle.Chat && Socle.Chat.racine)); await ev(p, () => Socle.Chat.envoyer("Bien joué", false)); }
  if (!(await attendre(A, () => document.querySelectorAll(".chat-msg").length === 2 && document.querySelectorAll(".chat-msg.moi").length === 1))) sansEcran.add("chat : les deux messages ne sont pas affichés");
  const pages = [  // [nom, préparation (sur Alice)]
    ["accueil", () => accueil()], ["solo (menu)", () => menuSolo()], ["statistiques", () => statistiques()], ["paramètres", () => parametres()], ["réglages", () => reglages()], ["thèmes", () => themes()],
    ["profil", () => panneauProfil("profil")], ["amis", () => panneauProfil("amis")], ["compte", () => ouvrirCompte()], ["aide", () => fenetreAide()],
    ["fiche joueur", async () => { accueil(); await new Promise(r => setTimeout(r, 900)); const l = [...document.querySelectorAll(".classement-mdj .cl-l")].find(x => /Zebulon/.test(x.textContent)); if (l) l.click(); }],
    ["solo : partie", async () => { await solo("libre"); }], ["marathon : partie", async () => { await solo("marathon"); }],
    ["multi (accueil)", () => multiAccueil()], ["créer un salon", () => Socle.Salons.ecranCreer()],
    ["salon", () => Socle.Salons.salon()], ["multi : partie", async () => { await partie(); }], ["multi : résultats", async () => { await resultats(); }],
    ["salon : chat (refus, lecture seule)", async () => { await Socle.Salons.salon(); await new Promise(r => setTimeout(r, 300)); const e = Socle.Chat.el; e.err.textContent = "Trop proche du mot : attends la fin de la manche."; e.lectureSeule.classList.remove("cache"); }],
    ["mot du jour : déjà joué (résumé)", async () => { accueil(); await solo("mdj"); }],
    ["mot du jour : partie", async () => { majConfig({ last_mdj: "" }); await solo("mdj"); }],
    ["solo : fin de partie", async () => { await solo("libre"); await new Promise(r => setTimeout(r, 600)); [...document.querySelectorAll("button.lien")].find(x => x.textContent === "Abandonner").click(); document.querySelector(".voile:not(.cache) .dlg-oui").click(); }],
    ["marathon : fin de partie", async () => { await solo("marathon"); await new Promise(r => setTimeout(r, 600)); [...document.querySelectorAll("button.lien")].find(x => x.textContent === "Abandonner").click(); document.querySelector(".voile:not(.cache) .dlg-oui").click(); }],
    ["solo : mot inconnu", async () => { await solo("libre"); await new Promise(r => setTimeout(r, 500)); const l = document.querySelector(".grille").querySelectorAll(".tuile").length / (configSolo().nb_essais); for (const ch of "ZQXWVJKB".slice(0, l - 1)) document.dispatchEvent(new KeyboardEvent("keydown", { key: ch })); document.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter" })); }],
    ["bandeau invitation", async () => { accueil(); const b = h("div.bandeau-inv", {}, avatar("Zebulon", 34, 1), h("div.txt", {}, h("b", {}, "Zebulon"), " t'invite dans son salon"), h("button.btn", {}, "Rejoindre")); document.body.append(b); }],
    ["multi : quitter la partie", async () => { await partie(); for (let i = 0; i < 20 && !document.querySelector('button.icone[aria-label="Quitter"]'); i++) await new Promise(r => setTimeout(r, 300)); document.querySelector('button.icone[aria-label="Quitter"]').click(); }],
    ["statistiques : résumé d'une partie", () => { statistiques(); resumePartie({"d": "2026-12-05", "g": "marathon", "m": "CITRON", "v": true, "e": 1, "s": 1530, "t": 106, "w": [{"m": "GIRAFE", "v": true, "e": 2, "s": 1530, "t": 41, "l": [["GAMINE", "bmaama"], ["GIRAFE", "bbbbbb"]], "tl": [22, 19]}, {"m": "CITRON", "v": false, "e": 2, "s": 0, "t": 65, "l": [["CANTON", "bamabb"], ["CARTON", "bambbb"]], "tl": [15, 12]}]}); }],  // 10.9
    ["fenêtre info", () => { accueil(); informer("Message de test pour vérifier la lisibilité du texte.", "Information"); }],
    ["fenêtre choix", () => { accueil(); dialogue("Quitter ?", "Veux-tu vraiment quitter cette partie en cours ?", [["Annuler", false, "discret"], ["Quitter", true]]); }],
  ];
  const jouerMots = async (p, n) => { for (let i = 0; i < n; i++) { const mot = await ev(p, () => { const l = document.querySelector(".grille"); if (!l) return null; const rows = [...l.children], cols = rows[0] ? rows[0].children.length : 0, init = rows[0]?.children[0]?.textContent || "";
      return [...MOTS.multiBanque].find(m => m.length === cols && (!init || m[0] === init) && m !== window.__dernier) || null; }); if (!mot) break; await p.keyboard.type(mot.slice(await ev(p, () => document.querySelector(".grille").children[0].children[0].textContent ? 1 : 0)), { delay: 15 }); await p.keyboard.press("Enter"); await sleep(250); } };
  const rapport = {};
  for (const n of choisis) {
    await theme(n);
    for (const [nom, prep] of pages) {
      try {
        if (process.env.DEBUG) console.log("  >", n, nom);
        await Promise.race([ev(A, prep), sleep(8000).then(() => { throw new Error("délai dépassé (préparation)"); })]); await sleep(nom.includes("partie") ? 1400 : 550);
        if (nom === "solo : partie" || nom === "marathon : partie") { await jouerMots(A, 2); await ev(A, () => { document.activeElement && document.activeElement.blur && document.activeElement.blur(); }); await A.keyboard.type("ZZZZ", { delay: 10 }); await A.keyboard.press("Enter"); await sleep(400); }
        if (nom === "multi : partie") { await jouerMots(B, 2); await sleep(1500); }
        if (nom === "salon") { await sleep(600); }
        const l = await Promise.race([ev(A, SCAN), sleep(15000).then(() => { throw new Error("délai dépassé (mesure)"); })]); nbPages++;
        for (const x of l) {
          if (x.r < SEUIL) (problemes[`${nom} · ${x.el} · « ${x.texte} »`] ||= []).push([n, x.r, x.fg, x.bg]);
          else if (x.r < FAIBLE) (faibles[`${nom} · ${x.el} · « ${x.texte} »`] ||= []).push([n, x.r]);
        }
        await ev(A, () => { document.querySelectorAll(".bandeau-inv").forEach(x => x.remove()); majConfig({ last_mdj: new Date().toISOString().slice(0, 10) }); document.querySelectorAll(".voile:not(.cache) .dlg-non, .voile:not(.cache) button").forEach((x, i) => { if (!i) x.click(); }); });
      } catch (e) { sansEcran.add(`${nom} : ${String(e && e.stack || e).slice(0, 300)}`); }
    }
    await ev(A, () => { if (M.lobby === "") return; }); 
    process.stdout.write(`${n} `);
  }
  console.log("\n");
  const tri = o => Object.entries(o).sort((a, b) => b[1].length - a[1].length);
  console.log(`=== ${choisis.length} thèmes · ${nbPages} pages mesurées`);
  if (sansEcran.size) console.log("Pages non mesurées :\n  " + [...sansEcran].join("\n  "));
  console.log(`\n=== TEXTES CACHÉS (contraste < ${SEUIL}:1) : ${Object.keys(problemes).length} éléments`);
  for (const [k, v] of tri(problemes)) console.log(`ÉCHEC ${k}\n        ${v.length} thème(s) : ` + v.slice(0, 12).map(([t, r, f, bg]) => `${t} ${r} (${f} sur ${bg})`).join(" ; ") + (v.length > 12 ? " …" : ""));
  console.log(`\n=== FAIBLES (entre ${SEUIL} et ${FAIBLE}:1) : ${Object.keys(faibles).length} éléments (info)`);
  for (const [k, v] of tri(faibles).slice(0, 15)) console.log(`  ${k} — ${v.length} thème(s)`);
  console.log(err.length ? "ERREURS JS : " + err.join(" | ") : "aucune erreur JavaScript");
  console.log(Object.keys(problemes).length ? "RÉSULTAT : ÉCHEC" : "RÉSULTAT : 0 texte caché");
  await b.close(); process.exit(Object.keys(problemes).length ? 1 : 0);
})().catch(e => { console.log("EXCEPTION", e); process.exit(1); });
