// 9.4 (web, faux serveur) : classements (mot du jour sur l'accueil, marathon dans le menu Solo et en partie), fiche joueur,
// et lettres lisibles DANS les mini-grilles (dès 9 px).
const puppeteer = require("puppeteer-core");
const sleep = ms => new Promise(r => setTimeout(r, ms));
const BASE = "http://127.0.0.1:9000", SITE = process.env.SMOUT_SITE || "http://127.0.0.1:8000/?test=1&fb=http://127.0.0.1:9000/";
const res = []; const ok = (n, c, i = "") => { res.push(!!c); console.log((c ? "OK    " : "ÉCHEC ") + n + (i && !c ? "  — " + i : "")); };
const db = async () => (await (await fetch(BASE + "/__admin.json")).json()) || {};
(async () => {
  const b = await puppeteer.launch({ executablePath: process.env.CHROME || "/usr/bin/google-chrome", headless: "new", args: ["--no-sandbox"] });
  const err = [], t0 = Date.now();
  const autres = [];
  const iso = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  const lundi = (n = 0) => { const d = new Date(); d.setDate(d.getDate() - ((d.getDay() + 6) % 7) - 7 * n); return iso(d); };  // lundi de cette semaine (n = 0) ou d'il y a n semaines
  const SEM = lundi(0), SEMP = lundi(1);
  for (const [n, m, r, moy, tr] of [["ZEBULON", 900 % 401, 58, 4, 98], ["YANN", 30, 44, 5, 30], ["WALTER", 7, 10, 2.5, 9]]) {  // joueurs déjà classés (Walter : autant de mots trouvés qu'Alice, meilleure moyenne)
    const u = (await (await fetch(BASE + "/signup", { method: "POST", body: "{}" })).json()).localId; autres.push(u);
    await fetch(`${BASE}/smout/classements/mdj/${u}.json?auth=tok-${u}`, { method: "PUT", body: JSON.stringify({ pseudo: n, meilleure: m, actuelle: 1, moyenne: moy, trouves: tr, maj: { ".sv": "timestamp" } }) });
    const hebdo = { ZEBULON: [6, 4, 90], YANN: [5, 5, 120], WALTER: [4, 2.5, 60] }[n], prec = { ZEBULON: 6, YANN: 7, WALTER: 5 }[n];  // cette semaine : mots, moyenne, temps ; la semaine dernière : mots
    await fetch(`${BASE}/smout/classements/hebdo/${SEM}/${u}.json?auth=tok-${u}`, { method: "PUT", body: JSON.stringify({ pseudo: n, mots: hebdo[0], moyenne: hebdo[1], temps: hebdo[2], actuelle: 1, maj: { ".sv": "timestamp" } }) });
    await fetch(`${BASE}/smout/classements/hebdo/${SEMP}/${u}.json?auth=tok-${u}`, { method: "PUT", body: JSON.stringify({ pseudo: n, mots: prec, moyenne: 3, actuelle: 1, maj: { ".sv": "timestamp" } }) });
    await fetch(`${BASE}/smout/classements/marathon/${u}.json?auth=tok-${u}`, { method: "PUT", body: JSON.stringify({ pseudo: n, record: r, score: r * 1000, mots: r, essais: 7, lmin: 6, lmax: 10, maj: { ".sv": "timestamp" } }) });
    await fetch(`${BASE}/socle/profils/${u}.json?auth=tok-${u}`, { method: "PUT", body: JSON.stringify({ pseudo: n, code: "", vu: { ".sv": "timestamp" }, salon: "", cree: Date.UTC(2026, 9, 3) }) });
  }
  const p = await (await b.createBrowserContext()).newPage(); await p.setViewport({ width: 390, height: 844, isMobile: true, hasTouch: true });
  p.on("pageerror", e => err.push(e.message));
  await p.evaluateOnNewDocument(() => { window.SMOUT_FLUX_URL = "http://127.0.0.1:9000/"; }); await p.setRequestInterception(true);  // 11.1 : flux temps réel vers le faux serveur
  p.on("request", async r => { const u = r.url(); let c = null;
    if (u.includes("firebasedatabase.app")) c = BASE + "/" + u.split(".app/")[1]; else if (u.includes("securetoken")) c = BASE + "/token"; else if (u.includes("identitytoolkit")) c = BASE + "/signup?op=" + u.split("accounts:")[1].split("?")[0];
    if (!c) return r.continue();
    if (r.method() === "OPTIONS") return r.respond({ status: 204, headers: { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Methods": "*", "Access-Control-Allow-Headers": "*" } });
    const x = await fetch(c, { method: r.method(), body: r.postData(), headers: { "Content-Type": r.headers()["content-type"] || "application/json" } });
    r.respond({ status: x.status, headers: { "Access-Control-Allow-Origin": "*" }, contentType: "application/json", body: await x.text() }); });
  await p.evaluateOnNewDocument(sem => { if (!sessionStorage.getItem("i")) { const d = new Date(), auj = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
    localStorage.setItem("smout_config", JSON.stringify({ pseudo: "ALICE", last_mdj: auj, stats: { historique: [{ d: auj, g: "mdj", m: "MAISON", v: true, e: 3, s: 0 }],  mdj: { parties: 9, victoires: 9, repartition: { 3: 4, 4: 5 }, serie: 0, meilleure_serie: 7, meilleur_score: 0, temps_total: 918, temps_nb: 9 }, mdj_sem: { sem, parties: 5, mots: 4, essais_total: 18, temps_total: 408, temps_nb: 4 }, marathon: { parties: 3, record: 12, record_score: 0, mots: 30, meilleur_points: 12345, meilleur_detail: { mots: 12, essais: 6, lmin: 6, lmax: 10, difficile: false } } } })); sessionStorage.setItem("i", "1"); } }, SEM);
  await p.goto(SITE, { waitUntil: "networkidle0" });
  const ev = (f, ...a) => p.evaluate(f, ...a);
  const attendre = async (f, t = 12000, ...a) => { const fin = Date.now() + t; while (Date.now() < fin) { try { if (await ev(f, ...a)) return true; } catch (e) {} await sleep(250); } return false; };
  ok("sans compte : classement affiché, invitation à créer un compte", await attendre(() => document.querySelectorAll(".classement-mdj .cl-l").length >= 2 && /Crée un compte/.test(document.querySelector(".classement-mdj").textContent)));
  await ev(async m => { await FB.jeton(); await Compte.creer(m, "secret1"); }, `alice${t0}@test.fr`); await ev(() => accueil());
  ok("avec compte : ma ligne apparaît (4 mots trouvés cette semaine)", await attendre(() => [...document.querySelectorAll(".classement-mdj .cl-l.moi")].some(x => /Alice/.test(x.textContent) && x.querySelector(".cl-tr")?.textContent === "4")));
  // 10.11 : toucher une ligne du classement n'en sélectionne pas le texte (double clic = sélection du mot sur téléphone et ordinateur)
  ok("classement : un double clic sur une ligne ne sélectionne pas le texte", await (async () => { const bb = await (await p.$(".classement-mdj .cl-l .pn")).boundingBox(); await p.mouse.click(bb.x + 4, bb.y + 4, { clickCount: 2 }); await sleep(200);
    const sel = await ev(() => String(getSelection())); await ev(() => document.querySelector(".fiche-joueur") && document.querySelectorAll(".voile").forEach(v => v.remove())); return sel === ""; })());
  const uid = await ev(() => FB.uid), d = (await db()).smout.classements;
  ok("envoyé à la base : mot du jour (avec le résultat du jour) et marathon", d.mdj[uid].meilleure === 7 && d.mdj[uid].essais === 3 && d.mdj[uid].moyenne === 3.56 && d.mdj[uid].trouves === 9 && d.marathon[uid].record === 12 && d.marathon[uid].score === 12345 && d.marathon[uid].mots === 12 && d.marathon[uid].essais === 6, JSON.stringify([d.mdj[uid], d.marathon[uid]]));
  ok("classement trié (le plus de mots du jour trouvés en premier, 9.11)", await ev(() => { const v = [...document.querySelectorAll(".classement-mdj .cl-l .cl-tr")].map(x => +x.textContent); return v.length >= 2 && v.every((x, i) => !i || v[i - 1] >= x); }));
  ok("autant de mots trouvés : la meilleure moyenne passe devant (Walter 2,5 avant Alice 3,6)", await ev(() => { const n = [...document.querySelectorAll(".classement-mdj .cl-l .n")].map(x => x.firstChild.textContent); return n.indexOf("Walter") >= 0 && n.indexOf("Walter") < n.indexOf("Alice"); }));
  ok("colonne « moy. essais » : 3,6 en jaune pour moi (vert jusqu'à 3,5), 2,5 en vert pour Walter", await ev(() => { const c = document.querySelector(".classement-mdj"); return /Moyenne/.test(c.textContent) && c.querySelector(".cl-l.moi .cl-cm .p-moyen")?.textContent === "3,6" && [...c.querySelectorAll(".cl-cm .p-ok")].some(x => x.textContent === "2,5"); }));
  ok("colonnes trouvés / moy. essais / série, « Aujourd'hui » sous le pseudo (3 essais pour moi, pas joué pour les autres)", await ev(() => { const c = document.querySelector(".classement-mdj"); return /Mots/.test(c.textContent) && /Moyenne/.test(c.textContent) && c.querySelector(".cl-l.moi .det")?.textContent === "Aujourd'hui : 3 essais" && c.querySelector(".cl-l.moi .cl-tr")?.textContent === "4" && [...c.querySelectorAll(".det")].some(x => x.textContent === "Aujourd'hui : pas joué") && !/série en cours/.test(c.textContent); }));
  ok("9.24 : colonne « Temps moy. » : mon temps moyen 1:42 (102 s)", await ev(() => { const c = document.querySelector(".classement-mdj"); return /Temps moy\./.test(c.querySelector(".cl-tete").textContent) && c.querySelector(".cl-l.moi .cl-ct")?.textContent === "1:42"; }));
  ok("9.24 : temps moyen envoyé à la base (102 s)", ((await db()).smout.classements.mdj[uid] || {}).temps === 102);
  // 9.25 : classement de la semaine
  { const h = ((await db()).smout.classements.hebdo || {})[SEM] || {};
    ok("9.25 : ma ligne de la semaine envoyée (4 mots, moyenne 3,6, temps 102 s)", (h[uid] || {}).mots === 4 && h[uid].moyenne === 3.6 && h[uid].temps === 102, JSON.stringify(h[uid])); }
  ok("9.25 : titre « Classement de la semaine » sans date (9.26)", await ev(() => { const t = document.querySelector(".classement-mdj .tt"); return /Classement de la semaine/.test(t.textContent) && !/\d/.test(t.textContent); }));
  // la semaine dernière : Yann 7, Zebulon 6, Walter 5 (Alice n'a pas joué)
  await ev(async u => { await FB.ok("PUT", `classements/hebdo/${lundiPrecedent(lundiDe())}/${u}`, { pseudo: "ALICE", mots: 3, moyenne: 3.5, actuelle: 1, maj: SV }); }, uid);
  await ev(() => accueil());
  ok("9.25 : bloc « Semaine dernière » : podium Yann, Zebulon, Walter et « Toi : 4e »", await attendre(() => { const p = document.querySelector(".classement-mdj .cl-prec"); return p && /Semaine dernière/.test(p.textContent) && /🥇 Yann/.test(p.textContent) && /🥈 Zebulon/.test(p.textContent) && /🥉 Walter/.test(p.textContent) && /Toi : 4e/.test(p.textContent); }));
  ok("9.25 : colonne « Sem. dernière » : place de la semaine dernière (🥇 Yann 1er, 🥈 Zebulon 2e, 🥉 Walter 3e, Alice 4e sans médaille)", await ev(() => { const c = document.querySelector(".classement-mdj"), v = n => [...c.querySelectorAll(".cl-l")].find(x => new RegExp(n).test(x.textContent))?.querySelector(".cl-sp")?.textContent;
    return /Sem\. dernière/.test(c.querySelector(".cl-tete").textContent) && v("Yann") === "🥇1er" && v("Zebulon") === "🥈2e" && v("Walter") === "🥉3e" && v("Alice") === "4e"; }));
  ok("9.25 : le bloc n'a pas de dates ; il est AVANT les intitulés de colonnes", await ev(() => { const c = document.querySelector(".classement-mdj"), p = c.querySelector(".cl-prec"); return !/\d/.test(p.textContent.replace("Toi : 4e", "")) && !!(p.compareDocumentPosition(c.querySelector(".cl-tete")) & Node.DOCUMENT_POSITION_FOLLOWING); }));
  { const pod = ((await db()).smout.podiums || {})[SEMP] || {};
    ok("9.25 : podium de la semaine dernière enregistré une seule fois (Yann 1er, 7 mots)", pod.p1 && pod.p1.pseudo === "YANN" && pod.p1.mots === 7 && pod.nb >= 3, JSON.stringify(pod)); }
  await ev(() => { Classements.podiumsCache = null; accueil(); });
  ok("9.25 : pastille 🏆 1 sur la ligne de Yann (ordinateur)", await attendre(() => { const l = [...document.querySelectorAll(".classement-mdj .cl-l")].find(x => /Yann/.test(x.textContent)); return l && /🏆 1/.test(l.querySelector(".coupe")?.textContent || ""); }));
  await ev(() => [...document.querySelectorAll(".classement-mdj .cl-l")].find(x => /Yann/.test(x.textContent)).click());
  ok("10.5 : fiche joueur : « Total de mots du jour trouvés » et « Podium » 1 / 0 / 0, plus de « Moyenne »", await attendre(() => { const f = document.querySelector(".fiche-joueur:not(.cache)"); return f && /Total de mots du jour trouvés/i.test(f.textContent) && /Podium/i.test(f.textContent) && [...f.querySelectorAll(".pc-n")].map(x => x.textContent).join("/") === "1/0/0" && !/Moyenne/i.test(f.textContent); }));
  await ev(() => document.querySelector(".fiche-joueur:not(.cache) button")?.click()); await sleep(400);
  ok("9.26 : temps déjà enregistrés (depuis la 9.24) rattrapés une seule fois dans la semaine", await ev(() => {
    const mk = (w, L) => ({ mdj_sem: w, mdj: L });
    const a = mk({ mots: 2, temps_nb: 0, temps_total: 0 }, { temps_nb: 2, temps_total: 180 }), r1 = rattraperTemps(a), r2 = rattraperTemps(a);
    const b = mk({ mots: 2, temps_nb: 0, temps_total: 0 }, { temps_nb: 3, temps_total: 270 }); rattraperTemps(b);  // 3 temps mais 2 mots cette semaine : 2 comptés
    const c = mk({ mots: 2, temps_nb: 1, temps_total: 60 }, { temps_nb: 2, temps_total: 180 }); rattraperTemps(c);  // 1 déjà dans la semaine, 1 manquant (moyenne 90)
    return r1 && !r2 && a.mdj_sem.temps_nb === 2 && a.mdj_sem.temps_total === 180 && b.mdj_sem.temps_nb === 2 && b.mdj_sem.temps_total === 180 && c.mdj_sem.temps_nb === 2 && c.mdj_sem.temps_total === 150; }));
  await ev(() => menuSolo());
  ok("menu Solo : classement du marathon", await attendre(() => document.querySelectorAll(".classement-marathon .cl-l").length >= 3));
  ok("marathon : mots de ma meilleure partie, sans les réglages (les mêmes pour tous, 11.30)", await ev(() => { const l = document.querySelector(".classement-marathon .cl-l.moi"); return !!l && l.querySelector(".cl-mots")?.textContent === "12" && !/essais|lettres/.test(l.textContent); }));
  await ev(() => solo("marathon"));
  ok("marathon en cours : ma place en direct", await attendre(() => /Classement : \d+/.test(document.querySelector(".cl-direct")?.textContent || "")));
  await ev(() => menuSolo()); await attendre(() => !!document.querySelector(".classement-marathon .cl-l"));
  await ev(() => [...document.querySelectorAll(".classement-marathon .cl-l")].find(x => /Zebulon/.test(x.textContent)).click());
  ok("fiche joueur : ancienneté, meilleure série, record, « Ajouter en ami »", await attendre(() => { const f = document.querySelector(".fiche-joueur:not(.cache)"); return f && /Joueur depuis octobre 2026/.test(f.textContent) && /58/.test(f.textContent) && /Ajouter en ami/.test(f.textContent); }));
  await ev(() => [...document.querySelectorAll(".fiche-joueur button")].find(x => x.textContent === "Ajouter en ami").click()); await sleep(600);
  ok("fiche : demande d'ami envoyée (sous /socle, 11.5)", !!(((await db()).socle || {}).amis_demandes?.[autres[0]] || {})[uid]);
  ok("mini-grilles : lettres affichées dès 9 px (police plus grande)", await ev(() => { const t = tuile(10, true); t.maj("A", "bien"); document.body.append(t); const r = t.textContent === "A" && parseFloat(getComputedStyle(t).fontSize) >= 7; t.remove(); return r; }));
  // 11.3 : en revenant sur une page, le dernier classement reçu s'affiche aussitôt (pas de « Chargement… »), puis il est remplacé par le classement à jour
  await ev(() => { document.querySelectorAll(".voile").forEach(v => v.remove()); menuSolo(); }); await attendre(() => document.querySelector(".classement-marathon")?.dataset.frais === "1");
  ok("11.3 : retour à l'accueil : classement affiché tout de suite (dernière version reçue)", await ev(() => { accueil(); const c = document.querySelector(".classement-mdj"); return c && c.querySelectorAll(".cl-l").length >= 2 && !/Chargement/.test(c.textContent); }));
  const zeb = Object.entries((await db()).smout.classements.marathon).find(([, v]) => /zebulon/i.test(v.pseudo || ""));
  await fetch(BASE + "/__supprimer?chemin=smout/classements/marathon/" + zeb[0], { method: "POST" });
  ok("11.3 : menu Solo : ancien classement marathon affiché aussitôt", await ev(() => { menuSolo(); return [...document.querySelectorAll(".classement-marathon .cl-l")].some(x => /Zebulon/.test(x.textContent)); }));
  ok("11.3 : puis remplacé par le classement à jour (Zebulon retiré)", await attendre(() => { const c = document.querySelector(".classement-marathon"); return c.dataset.frais === "1" && c.querySelectorAll(".cl-l").length >= 1 && ![...c.querySelectorAll(".cl-l")].some(x => /Zebulon/.test(x.textContent)); }));
  ok("11.4 : aucun texte sélectionnable au clic (corps de page), sauf les champs de saisie", await ev(() => { const c = e => getComputedStyle(e).userSelect, i = document.createElement("input"); document.body.append(i); const r = c(document.body) === "none" && c(i) === "text"; i.remove(); return r; }));
  ok("aucune erreur JavaScript", !err.length, err.join(" | "));
  console.log(`${res.filter(Boolean).length}/${res.length} conformes`); await b.close(); process.exit(res.every(Boolean) ? 0 : 1);
})().catch(e => { console.log("EXCEPTION", e); process.exit(1); });
