// 11.5 (web, faux serveur) : compte public commun aux jeux sous /socle (pseudo, code ami, profil, amis, demandes).
// Ancien joueur (données seulement sous /v7) repris à la 1re ouverture sans toucher /v7 ; ami qui n'a que /v7 affiché avec son pseudo ;
// demande envoyée sous /socle par RÉMOMY reçue et acceptée ; ami « Joue à RÉMOMY » ; pseudo réservé dans /v7 par un autre refusé.
const puppeteer = require("puppeteer-core");
const sleep = ms => new Promise(r => setTimeout(r, ms));
const BASE = "http://127.0.0.1:9000", SITE = process.env.SMOUT_SITE || "http://127.0.0.1:8000/?test=1&fb=http://127.0.0.1:9000/";
const res = []; const ok = (n, c, i = "") => { res.push(!!c); console.log((c ? "OK    " : "ÉCHEC ") + n + (i && !c ? "  — " + i : "")); };
const db = async () => (await (await fetch(BASE + "/__admin.json")).json()) || {};
const SV = { ".sv": "timestamp" };
const put = async (chemin, uid, v) => { const r = await fetch(`${BASE}/${chemin}.json?auth=tok-${uid}`, { method: "PUT", body: JSON.stringify(v) }); if (!r.ok) throw new Error("PUT refusé : " + chemin); };
const admin = async (chemin, v) => { const r = await fetch(`${BASE}/__ecrire?chemin=${chemin}`, { method: "POST", body: JSON.stringify(v) }); if (!r.ok) throw new Error("écriture admin refusée : " + chemin); };  // 11.6 : /v7 en lecture seule, anciennes données semées sans règles
const inscrire = async () => (await (await fetch(BASE + "/signup", { method: "POST", body: "{}" })).json()).localId;
const V7 = ["pseudos", "codes_amis", "profils", "amis", "amis_demandes"];
const v7De = d => JSON.stringify(V7.map(k => (d.v7 || {})[k] || null));
(async () => {
  const b = await puppeteer.launch({ executablePath: process.env.CHROME || "/usr/bin/google-chrome", headless: "new", args: ["--no-sandbox"] });
  const err = [], t0 = Date.now();
  // joueur : page ouverte (joueur anonyme), données d'avant le socle semées sous /v7 par « avant », puis création du compte
  async function joueur(nom, avant) {
    const p = await (await b.createBrowserContext()).newPage(); await p.setViewport({ width: 1280, height: 860 });
    p.on("pageerror", e => err.push(nom + ": " + e.message)); p.on("dialog", d => { err.push(nom + ": fenêtre native"); d.accept(); });
    await p.evaluateOnNewDocument(() => { window.SMOUT_FLUX_URL = "http://127.0.0.1:9000/"; }); await p.setRequestInterception(true);
    p.on("request", async r => { const u = r.url(); let c = null;
      if (u.includes("firebasedatabase.app")) c = BASE + "/" + u.split(".app/")[1]; else if (u.includes("securetoken")) c = BASE + "/token"; else if (u.includes("identitytoolkit")) c = BASE + "/signup?op=" + u.split("accounts:")[1].split("?")[0];
      if (u.includes("workers.dev")) return r.respond({ status: r.method() === "OPTIONS" ? 204 : 200, headers: { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "*" }, contentType: "application/json", body: '{"envoye":0}' });
      if (!c) return r.continue();
      if (r.method() === "OPTIONS") return r.respond({ status: 204, headers: { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Methods": "*", "Access-Control-Allow-Headers": "*" } });
      const x = await fetch(c, { method: r.method(), body: r.postData(), headers: { "Content-Type": r.headers()["content-type"] || "application/json" } });
      r.respond({ status: x.status, headers: { "Access-Control-Allow-Origin": "*" }, contentType: "application/json", body: await x.text() }); });
    await p.evaluateOnNewDocument(n => { if (!sessionStorage.getItem("i")) { localStorage.setItem("smout_config", JSON.stringify({ pseudo: n })); sessionStorage.setItem("i", "1"); } }, nom);
    await p.goto(SITE, { waitUntil: "networkidle0" });
    const uid = await p.evaluate(async () => { await FB.jeton(); return FB.uid; });
    if (avant) await avant(uid);
    p.v7Avant = v7De(await db());
    await p.evaluate(async m => { await Compte.creer(m, "secret1"); await Amis.tic(); }, `${nom.toLowerCase()}${t0}@test.fr`);
    p.uid = uid; return p;
  }
  const ev = (p, f, ...a) => p.evaluate(f, ...a);
  const attendre = async (p, f, t = 15000, ...a) => { const fin = Date.now() + t; while (Date.now() < fin) { try { if (await ev(p, f, ...a)) return true; } catch (e) {} await sleep(300); } return false; };

  // autres joueurs, seulement par la base : Xavier (n'a que /v7), Yves (demande envoyée dans /v7), Zoé (a réservé CLONE dans /v7), Rémi (RÉMOMY, /socle)
  const uX = await inscrire(), uY = await inscrire(), uZ = await inscrire(), uR = await inscrire();
  await admin(`v7/profils/${uX}`, { pseudo: "XAVIER", code: "XAV234", vu: SV, salon: "", cree: Date.UTC(2026, 0, 2) });
  await admin(`v7/pseudos/XAVIER`, uX); await admin(`v7/codes_amis/XAV234`, uX);
  await admin(`v7/pseudos/CLONE`, uZ);
  const CREE = Date.UTC(2025, 2, 9);

  // 1. ancien joueur : pseudo réservé, code, date d'arrivée, un ami (Xavier) et une demande reçue (Yves), tout sous /v7
  const A = await joueur("ANCIEN", async u => {
    await admin(`v7/profils/${u}`, { pseudo: "ANCIEN", code: "ANC234", vu: SV, salon: "", cree: CREE });
    await admin(`v7/pseudos/ANCIEN`, u); await admin(`v7/codes_amis/ANC234`, u);
    await admin(`v7/amis/${u}/${uX}`, true);
    await admin(`v7/amis_demandes/${u}/${uY}`, { pseudo: "YVES", t: SV });
  });
  let d = await db(); const uA = A.uid, s = d.socle || {};
  ok("ancien joueur : pseudo repris sous /socle", (s.pseudos || {}).ANCIEN === uA, JSON.stringify(s.pseudos));
  ok("ancien joueur : code ami repris (ANC234)", (s.codes_amis || {}).ANC234 === uA && await ev(A, () => Amis.code) === "ANC234");
  ok("ancien joueur : profil /socle (pseudo, code, date d'arrivée gardée, jeu smout)", ((p) => p && p.pseudo === "ANCIEN" && p.code === "ANC234" && p.cree === CREE && p.jeu === "smout" && typeof p.vu === "number")((s.profils || {})[uA]), JSON.stringify((s.profils || {})[uA]));
  ok("ancien joueur : ami de /v7 repris", ((s.amis || {})[uA] || {})[uX] === true);
  ok("ancien joueur : demande reçue dans /v7 reprise", (((s.amis_demandes || {})[uA] || {})[uY] || {}).pseudo === "YVES");
  ok("ancien joueur : /v7 inchangé (pseudos, codes, profils, amis, demandes)", v7De(d) === A.v7Avant);
  await ev(A, () => ecranAmis()); await sleep(1500);
  ok("liste : ami qui n'a que /v7 affiché avec son pseudo (« Xavier », jamais « ? »)", await attendre(A, () => [...document.querySelectorAll(".ti-ami .n")].some(x => /Xavier/.test(x.textContent)) && ![...document.querySelectorAll(".ti-ami .n")].some(x => x.textContent.trim() === "?")));
  ok("demande reçue (reprise) affichée : « Yves veut être ton ami »", await attendre(A, () => [...document.querySelectorAll(".ti-ami")].some(x => /Yves/.test(x.textContent) && /veut être ton ami/.test(x.textContent))));
  ok("panneau : « Joueur depuis mars 2025 » (date de /v7)", await ev(A, () => /Joueur depuis mars 2025/.test(document.querySelector(".tiroir-profil .ti-tete").textContent)));
  ok("fiche d'un ami qui n'a que /v7 : son pseudo", await (async () => { await ev(A, u => ficheJoueur(u), uX); return attendre(A, () => /Xavier/.test(document.querySelector(".voile:not(.cache)")?.textContent || "")); })());
  await ev(A, () => document.querySelectorAll(".voile:not(.tiroir-profil)").forEach(x => x.remove()));
  // page rechargée et écran Amis ouvert avant d'être reconnecté : rien ne doit être réécrit (avant : nouveau code ami, date d'arrivée écrasée)
  await A.reload({ waitUntil: "domcontentloaded" }); await ev(A, () => { try { ecranAmis(); } catch (e) {} }); await sleep(3000); await ev(A, () => Amis.tic()); await sleep(800);
  d = await db();
  ok("rechargement + écran Amis aussitôt : même code ami, date d'arrivée gardée", d.socle.profils[uA].code === "ANC234" && d.socle.profils[uA].cree === CREE && await ev(A, () => Amis.code) === "ANC234", JSON.stringify(d.socle.profils[uA]));
  ok("rouvrir le jeu : pas de 2e reprise (profil /socle déjà là, même code)", await ev(A, async () => { Amis.code = ""; await Amis.assurerProfil(); return Amis.code === "ANC234"; }));

  // 2. demande envoyée sous /socle par RÉMOMY : reçue, acceptée, amis des deux côtés ; Rémi « Joue à RÉMOMY »
  await put(`socle/pseudos/REMI`, uR, uR);
  await put(`socle/profils/${uR}`, uR, { pseudo: "REMI", code: "", vu: SV, cree: SV, jeu: "remomy", salon: "" });
  await put(`socle/amis_demandes/${uA}/${uR}`, uR, { pseudo: "REMI", t: SV });
  await ev(A, () => accueil()); await ev(A, () => Amis.tic());
  ok("demande de RÉMOMY reçue dans SMOUT (relevé des demandes, bandeau « veut être ton ami »)", await attendre(A, u => (Amis.demandes[u] || {}).pseudo === "REMI" && /veut être ton ami/.test(document.querySelector(".bandeau-inv")?.textContent || ""), 15000, uR));
  await ev(A, () => ecranAmis()); await sleep(1200);
  await ev(A, () => [...document.querySelectorAll(".ti-ami")].find(x => /Remi/.test(x.textContent))?.querySelector("button")?.click()); await sleep(1500);
  d = await db();
  ok("demande de RÉMOMY acceptée : amis des deux côtés sous /socle, demande effacée", d.socle.amis[uA][uR] === true && d.socle.amis[uR][uA] === true && !((d.socle.amis_demandes || {})[uA] || {})[uR]);
  ok("liste : Rémi « Joue à RÉMOMY », pastille verte, sans « Rejoindre »", await attendre(A, () => { const l = [...document.querySelectorAll(".ti-ami")].find(x => /Remi/.test(x.textContent)); return !!l && /Joue à RÉMOMY/.test(l.textContent) && !!l.querySelector(".pt.on") && ![...l.querySelectorAll("button")].some(x => /Rejoindre|Inviter/.test(x.textContent)); }));
  ok("toujours rien de modifié sous /v7", v7De(d) === A.v7Avant);
  if (process.env.CAPT) {  // captures de validation (ordinateur et téléphone) : liste d'amis avec un ami qui joue à RÉMOMY
    await A.screenshot({ path: process.env.CAPT + "/amis_ordinateur.png" });
    await A.setViewport({ width: 390, height: 844, deviceScaleFactor: 2, isMobile: true, hasTouch: true }); await ev(A, () => ecranAmis()); await sleep(1800);
    await A.screenshot({ path: process.env.CAPT + "/amis_telephone.png" }); await A.setViewport({ width: 1280, height: 860 });
  }

  // 3. pseudo jamais réservé dans /v7 : repris ; 4. pseudo réservé dans /v7 par un autre : refusé
  const Bp = await joueur("BERTHE", async u => { await admin(`v7/profils/${u}`, { pseudo: "BERTHE", code: "", vu: SV, salon: "", cree: CREE }); });
  d = await db();
  ok("pseudo non réservé dans /v7 : repris sous /socle", ((d.socle || {}).pseudos || {}).BERTHE === Bp.uid);
  const C = await joueur("CLONE", async u => { await admin(`v7/profils/${u}`, { pseudo: "CLONE", code: "", vu: SV, salon: "", cree: CREE }); });
  d = await db();
  ok("pseudo réservé dans /v7 par un autre : pas repris", !((d.socle || {}).pseudos || {}).CLONE);
  ok("pseudo réservé dans /v7 par un autre : « déjà pris » (multijoueur et réservation)", await ev(C, async () => !(await Pseudos.libre("CLONE")) && (await Pseudos.reserver("CLONE")) === "Ce pseudo est déjà pris."));
  ok("nouveau pseudo libre : réservé sous /socle (et pas sous /v7)", await ev(C, () => Pseudos.reserver("CLAUDINE")) === null && ((await db()).socle.pseudos.CLAUDINE === C.uid) && !((await db()).v7.pseudos || {}).CLAUDINE);
  ok("aucune fenêtre native ni erreur JavaScript", !err.length, err.join(" | "));
  console.log(`${res.filter(Boolean).length}/${res.length} conformes`); await b.close(); process.exit(res.every(Boolean) ? 0 : 1);
})().catch(e => { console.log("EXCEPTION", e); process.exit(1); });
