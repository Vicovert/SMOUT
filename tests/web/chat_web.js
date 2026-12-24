// 11.28 : chat du salon (web, faux serveur qui applique les règles).
// 1. filtre pendant une manche : table de messages (déguisements refusés, phrases ordinaires acceptées, jamais de « oui c'est le mot » à qui ne l'a pas trouvé)
// 2. vrai salon : A (ordinateur, hôte), B (téléphone), C (téléphone, dans le navigateur), S (spectateur) : bulle, pastille, place du bouton, clavier, retour du téléphone, lecture seule
const puppeteer = require("puppeteer-core");
const sleep = ms => new Promise(r => setTimeout(r, ms));
const SITE = process.env.SMOUT_SITE || "http://127.0.0.1:8000/?test=1&fb=http://127.0.0.1:9000/";
const res = []; const ok = (n, c, i = "") => { res.push(!!c); console.log((c ? "OK    " : "ÉCHEC ") + n + (i && !c ? "  — " + i : "")); };
(async () => {
  const b = await puppeteer.launch({ executablePath: process.env.CHROME || "/usr/bin/google-chrome", headless: "new", args: ["--no-sandbox", "--disable-background-timer-throttling", "--disable-backgrounding-occluded-windows", "--disable-renderer-backgrounding"] });
  const err = [], ev = (p, f, ...a) => p.evaluate(f, ...a);
  const joueur = async (nom, l, h, tel) => {
    const p = await (await b.createBrowserContext()).newPage(); await p.setViewport({ width: l, height: h, isMobile: tel, hasTouch: tel });
    p.on("pageerror", e => err.push(nom + ": " + e.message)); p.on("dialog", d => d.accept());
    await p.evaluateOnNewDocument(n => { if (!sessionStorage.getItem("i")) { localStorage.setItem("smout_config", JSON.stringify({ pseudo: n })); sessionStorage.setItem("i", "1"); } }, nom);
    await p.goto(SITE, { waitUntil: "networkidle2" }); await ev(p, () => FB.jeton()); return p;
  };
  const attendre = async (p, f, t = 12000, ...a) => { const fin = Date.now() + t; while (Date.now() < fin) { if (await ev(p, f, ...a).catch(() => false)) return true; await sleep(100); } return false; };
  const [A, B, C, S] = await Promise.all([joueur("ALICE", 1440, 860, false), joueur("BOB", 390, 844, true), joueur("CHLOE", 390, 664, true), joueur("SAM", 390, 844, true)]);

  // ---------- 1. filtre
  const passe = (texte, o) => ev(A, (t, o) => raisonChat(t, Object.assign({}, o, { dico: MOTS.multiBanque })), texte, o);
  const SAIT = { connus: ["MAISON"], longueur: 6, premiere: "M" }, CHERCHE = { connus: [], longueur: 6, premiere: "M" };
  const refuses = async (nom, l, o) => { const r = []; for (const t of l) if (!(await passe(t, o))) r.push(t); ok(`${nom} (${l.length})`, !r.length, "passés : " + r.join(" | ")); };
  const acceptes = async (nom, l, o) => { const r = []; for (const t of l) { const x = await passe(t, o); if (x) r.push(`${t} → ${x}`); } ok(`${nom} (${l.length})`, !r.length, "bloqués : " + r.join(" | ")); };
  await refuses("celui qui a trouvé : le mot, écrit de toutes les façons", ["maison", "MAISON", "c'est maison !", "m a i s o n", "m.a.i.s.o.n", "m-a-i-s-o-n", "mai son", "ma iso n", "nosiam", "ma1son", "m@ison", "m4i50n", "maaaison", "maisson", "maizon", "miason", "maisons", "maiso", "ｍａｉｓｏｎ", "𝐦𝐚𝐢𝐬𝐨𝐧", "ⓜⓐⓘⓢⓞⓝ", "🇲🇦🇮🇸🇴🇳", "🅼🅰🅸🆂🅾🅽", "мaison", "le mot c'est lamaisonverte"], SAIT);
  await refuses("celui qui a trouvé : le mot en plusieurs messages", ["son", "S O N"], { ...SAIT, avant: ["GG", "mai"] });
  await refuses("indices sur les lettres", ["il y a un r", "ça commence par ma", "R en 3", "la lettre b", "deux voyelles", "ça rime avec raison", "e i e", "fini par on", "avec un s"], CHERCHE);
  const normales = ["salut", "ça va ?", "bien joué", "gg", "GG !", "merci", "allez !!", "trop dur", "j'ai presque fini", "il y a trop de monde", "c'est pas facile", "t'es nul", "ah non", "lol", "mdr", "xD", ":D", ":p", "<3", "😂😂", "👍", "on refait une partie après ?", "je vais perdre", "tu joues bien", "j en ai marre", "à demain", "5 min et j'arrive", "2 secondes", "trop fort", "j'y crois pas", "oh la la", "n'importe quoi", "attends moi", "vite vite", "qui a gagné ?", "encore une", "je suis à la bourre", "ok", "haha", "ouf !", "c'est parti", "bravo à tous", "où t'es ?", "on t'attend", "à toi"];
  await acceptes("phrases ordinaires, pendant une manche", normales, CHERCHE); await acceptes("phrases ordinaires, pour celui qui a trouvé", normales, SAIT);
  await acceptes("première lettre cachée (Mystère) : phrases ordinaires", ["gg", "merci", "trop dur", "allez", "bien joué"], { connus: [], longueur: 6, premiere: null });
  const reponses = await ev(A, () => { const l = [...MOTS.multiBanque].filter(m => m.length === 6 && m[0] === "M").slice(0, 60), d = MOTS.multiBanque; return new Set(l.map(m => raisonChat(m.toLowerCase(), { connus: [], longueur: 6, premiere: "M", dico: d }))).size; });
  ok("celui qui cherche : même réponse pour tous les mots possibles (rien n'indique le bon)", reponses === 1, reponses);
  ok("celui qui cherche : un mot presque juste n'est pas signalé", !(await passe("maizon", CHERCHE)));

  // ---------- 2. salon
  await ev(A, () => multiAccueil()); await attendre(A, () => !!document.querySelector("button.a-creer")); await ev(A, () => document.querySelector("button.a-creer").click()); await sleep(300);
  await ev(A, () => [...document.querySelectorAll("button")].find(x => x.textContent === "Créer le salon").click()); await attendre(A, () => !!M.lobby && !!document.querySelector(".salon-partie"));
  const code = await ev(A, () => M.lobby); for (const p of [B, C, S]) { await ev(p, c => { M.entrerParCode(c); }, code); await attendre(p, () => !!M.lobby && !!Socle.Chat.racine); }
  await attendre(A, () => M.nbJoueurs === 4);
  await ev(S, () => { [...document.querySelectorAll("button")].find(x => /Passer spectateur/.test(x.textContent)).click(); }); await attendre(S, () => M.spectateur);
  const rect = (p, sel) => ev(p, s => { const e = [...document.querySelectorAll(s)].filter(x => x.offsetParent !== null || getComputedStyle(x).position === "fixed").pop(), r = e && e.getBoundingClientRect(); return r && r.width ? { g: r.left, d: r.right, h: r.top, b: r.bottom } : null; }, sel);
  ok("ordinateur : panneau de 290 px à droite, le salon s'arrête avant", await ev(A, () => { const c = document.querySelector(".chat").getBoundingClientRect(), s = document.querySelector(".salon-partie").getBoundingClientRect(); return Math.round(c.width) === 290 && Math.round(c.right) === innerWidth && s.right <= c.left; }));
  ok("téléphone : bouton du chat, sans panneau ouvert", !!(await rect(B, ".chat-bouton")) && await ev(B, () => !Socle.Chat.ouvert));
  const ecrire = async (p, texte) => { await attendre(p, () => Date.now() - Socle.Chat.dernierEnvoi > 2050, 3000); return ev(p, async t => { await Socle.Chat.envoyer(t, true); return Socle.Chat.el.err.textContent; }, texte); };
  ok("salon : message libre envoyé", (await ecrire(A, "Salut, prêts ?")) === "");
  ok("téléphone : le message reçu s'affiche avec le pseudo", await attendre(B, () => { const x = document.querySelector(".chat-bulle:not(.cache)"); return !!x && x.textContent === "Alice · Salut, prêts ?"; }));
  ok("téléphone : le message reçu ne recouvre pas « Quitter »", await ev(B, () => { const x = document.querySelector(".chat-bulle").getBoundingClientRect(), q = [...document.querySelectorAll("#app button")].find(b => b.textContent.trim() === "Quitter").getBoundingClientRect(); return x.width > 0 && x.left >= q.right && x.right <= innerWidth; }));
  ok("téléphone : pastille « 1 »", await attendre(B, () => { const x = document.querySelector(".chat-pastille:not(.cache)"); return !!x && x.textContent === "1"; }));
  await B.click(".chat-bouton"); await sleep(400);
  ok("téléphone : le fil s'ouvre par le bas, la pastille s'efface", await ev(B, () => { const r = document.querySelector(".chat").getBoundingClientRect(); return Socle.Chat.ouvert && Math.abs(r.bottom - innerHeight) < 2 && Math.abs(r.height - innerHeight * 0.6) < 3 && !document.querySelector(".chat-pastille:not(.cache)"); }));
  await ev(B, () => history.back()); await sleep(500);
  ok("téléphone : le bouton retour ferme le chat sans quitter le salon", await ev(B, () => !Socle.Chat.ouvert && !!M.lobby && !document.querySelector(".voile:not(.cache) .dlg-oui")));
  ok("spectateur : il lit, sans pouvoir écrire", await attendre(S, () => Socle.Chat.messages.length === 1 && document.querySelector(".chat-saisie").classList.contains("cache") && document.querySelector(".chat-rapides").classList.contains("cache")));

  // partie
  await ev(A, () => { document.querySelector('[data-cle="lettres"]').fixer(7, 7); }); await sleep(500); await ev(A, () => document.querySelector(".salon-partie button.lancer").click());
  for (const p of [A, B, C]) await attendre(p, () => !!M.G && !!document.querySelector(".clavier"));
  await attendre(S, () => !!M.G); await sleep(1500);
  const place = p => ev(p, () => { const r = e => e.getBoundingClientRect(), e = r([...document.querySelectorAll(".clavier .touche")].pop()), b = r(document.querySelector(".chat-bouton")), g = r([...document.querySelectorAll(".grille:not(.mini)")].find(x => x.offsetParent)); return { entree: e.bottom, haut: b.top, bas: b.bottom, gauche: b.left, grille: [g.right, g.bottom], page: document.scrollingElement.scrollHeight, ecran: innerHeight, serre: document.body.classList.contains("chat-serre") }; });
  for (const [n, p] of [["390×844", B], ["390×664 (navigateur)", C]]) { const x = await place(p);
    ok(`téléphone ${n} : bouton sous Entrée ou à droite de la grille, jamais sur une touche ni sur une case`, x.serre ? (x.gauche >= x.grille[0] - 1 || x.haut >= x.grille[1] - 1) && x.bas <= x.entree : x.haut >= x.entree - 1 && x.bas <= x.ecran, JSON.stringify(x));
    ok(`téléphone ${n} : la page de jeu tient sans défiler`, x.page <= x.ecran, JSON.stringify(x)); }
  ok("ordinateur : grille, clavier et adversaires à gauche du chat", await ev(A, () => { const l = document.querySelector(".chat").getBoundingClientRect().left; return [...document.querySelectorAll(".grille, .clavier")].filter(x => x.offsetParent).every(x => x.getBoundingClientRect().right <= l); }));
  await A.setViewport({ width: 1110, height: 760 });
  ok("petite fenêtre d'ordinateur (1110 px) : rien ne sort de la place laissée par le chat", await attendre(A, () => { const l = document.querySelector(".chat").getBoundingClientRect().left; return l < 830 && [...document.querySelectorAll("#app *")].filter(x => x.offsetParent).every(x => { const r = x.getBoundingClientRect(); return r.right <= l + 1 && r.left >= -1; }); }, 4000));
  for (const l of [1200, 1280, 1440]) { await A.setViewport({ width: l, height: 860 }); await sleep(300); await ev(A, () => { for (let i = 0; i < 8; i++) document.querySelector('button[aria-label="Agrandir"]').click(); }); await sleep(300);
    const x = await ev(A, () => { const l = document.querySelector(".chat").getBoundingClientRect().left, m = [...document.querySelectorAll("#app .touche, #app .tuile, #app button")].filter(x => x.offsetParent).map(x => x.getBoundingClientRect()); return [Math.round(Math.min(...m.map(r => r.left))), Math.round(Math.max(...m.map(r => r.right))), l, lireConfig().user_zoom]; });
    ok(`ordinateur ${l} px, taille au maximum : grille et clavier entiers`, x[0] >= 0 && x[1] <= x[2] && x[3] >= 1.5, JSON.stringify(x)); }
  await ev(A, () => { for (let i = 0; i < 12 && lireConfig().user_zoom > 1; i++) document.querySelector('button[aria-label="Réduire"]').click(); });
  await A.setViewport({ width: 1440, height: 860 }); await sleep(300);
  ok("téléphone 390×664 (navigateur) : la bande du chat ne rend pas ma grille illisible (cases ≥ 24 px)", (await ev(C, () => document.querySelector(".grille:not(.mini) .tuile").getBoundingClientRect().width)) >= 23.5);
  for (const [l, h] of [[375, 667], [360, 640], [412, 780]]) { await C.setViewport({ width: l, height: h, isMobile: true, hasTouch: true }); await sleep(500); const x = await place(C);
    ok(`téléphone redimensionné en ${l}×${h} : page sans défiler, bouton sur rien`, x.page <= x.ecran && (x.serre ? x.haut >= x.grille[1] - 1 || x.gauche >= x.grille[0] - 1 : x.haut >= x.entree - 1), JSON.stringify(x)); }
  await C.setViewport({ width: 390, height: 664, isMobile: true, hasTouch: true }); await sleep(300);
  // clavier de l'ordinateur : dans le chat puis de nouveau dans la grille
  const saisi = () => ev(A, () => [...document.querySelectorAll(".grille:not(.mini) .tuile")].map(x => x.textContent.trim()).join(""));
  const avant = await saisi(); await A.focus(".chat-champ"); await attendre(A, () => Date.now() - Socle.Chat.dernierEnvoi > 2050, 3000); await A.keyboard.type("trop dur"); await sleep(200);
  ok("ordinateur : ce qui est tapé dans le chat ne va pas dans la grille", (await saisi()) === avant && (await ev(A, () => document.querySelector(".chat-champ").value)) === "trop dur", avant + " / " + (await saisi()));
  await A.keyboard.press("Enter"); await sleep(400);
  ok("ordinateur : message parti, aucun essai joué, le clavier revient au jeu", await ev(A, () => document.activeElement !== document.querySelector(".chat-champ") && Socle.Chat.messages.some(m => m.texte === "trop dur")) && (await saisi()) === avant);
  await A.keyboard.type("a"); await sleep(250); ok("ordinateur : la lettre suivante va dans la grille", (await saisi()) !== avant);
  ok("en partie : le message reçu s'affiche juste au-dessus de ma grille", await attendre(B, () => { const x = document.querySelector(".chat-bulle:not(.cache)"), g = [...document.querySelectorAll(".grille:not(.mini)")].find(x => x.offsetParent); if (!x || !g) return false; const r = x.getBoundingClientRect(), y = g.getBoundingClientRect(); return r.bottom <= y.top + 1 && y.top - r.bottom < 40; }, 5000));
  // filtre branché : le premier qui trouve
  const mot = await ev(A, () => M.G.mot); ok("un mot est en jeu (7 lettres)", mot && mot.length === 7, mot);
  await A.keyboard.press("Backspace"); await A.keyboard.type(mot.slice(1).toLowerCase()); await A.keyboard.press("Enter"); ok("A trouve le mot", await attendre(A, () => M.G.fini, 8000));
  const n0 = await ev(A, () => Socle.Chat.messages.length); const r1 = await ecrire(A, mot.toLowerCase());
  ok("celui qui a trouvé ne peut pas donner le mot", r1.length > 0 && (await ev(A, () => Socle.Chat.messages.length)) === n0, r1);
  ok("… mais il peut parler", (await ecrire(A, "allez les autres")) === "");
  ok("celui qui cherche : le bon mot et un autre mot possible reçoivent la même réponse", await ev(B, mot => { const autre = [...MOTS.multiBanque].find(m => m.length === mot.length && m[0] === mot[0] && m !== mot), x = filtrerChat(mot), y = filtrerChat(autre); return !!x && x === y; }, mot));
  // fin de la manche : on peut parler du mot ; puis résultats et sortie
  await ev(A, () => { M.G.mancheFinie = true; }); ok("manche finie : on peut parler du mot", (await ev(A, m => filtrerChat(m), mot)) === null);
  await ev(A, () => { resultats(); }); await ev(B, () => { resultats(); });
  ok("résultats : le fil est toujours là, le classement s'arrête avant le panneau", await attendre(A, () => { const t = document.querySelector(".tableau"), c = document.querySelector(".chat"); return !!t && !!c && Socle.Chat.messages.length >= 3 && t.getBoundingClientRect().right <= c.getBoundingClientRect().left; }));
  ok("résultats (téléphone) : en bas de page, le bouton ne cache aucun bouton", await attendre(B, () => { if (!document.querySelector(".tableau")) return false; scrollTo(0, 1e6); const c = document.querySelector(".chat-bouton").getBoundingClientRect(); return [...document.querySelectorAll("#app button")].filter(x => x.offsetParent).every(x => { const r = x.getBoundingClientRect(); return r.right <= c.left || r.left >= c.right || r.bottom <= c.top || r.top >= c.bottom; }); }));
  await ev(A, () => { M.quitter(); accueil(); }); await ev(B, () => { M.quitter(); accueil(); });
  ok("sortie du salon : plus de chat, l'écran reprend toute sa largeur", await attendre(A, () => !document.querySelector(".chat-racine") && getComputedStyle(document.body).paddingRight === "0px") && await attendre(B, () => !document.querySelector(".chat-racine")));
  ok("aucune erreur JavaScript", !err.length, err.join(" | "));
  console.log(`\n${res.filter(Boolean).length}/${res.length} conformes`); await b.close(); process.exit(res.every(Boolean) ? 0 : 1);
})().catch(e => { console.log("EXCEPTION", e.message); process.exit(1); });
