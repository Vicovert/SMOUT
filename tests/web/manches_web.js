// 11.27 : changement de manche et fin de partie quand le réseau est lent ou rate une lecture (deux salons de deux joueurs, en parallèle).
const puppeteer = require("puppeteer-core");
const sleep = ms => new Promise(r => setTimeout(r, ms));
const SITE = process.env.SMOUT_SITE || "http://127.0.0.1:8000/?test=1&fb=http://127.0.0.1:9000/";
const res = []; const ok = (n, c, i = "") => { res.push(!!c); console.log((c ? "OK    " : "ÉCHEC ") + n + (i !== "" ? "  — " + i : "")); };
(async () => {
  const b = await puppeteer.launch({ executablePath: process.env.CHROME || "/usr/bin/google-chrome", headless: "new", args: ["--no-sandbox", "--disable-background-timer-throttling", "--disable-backgrounding-occluded-windows", "--disable-renderer-backgrounding"] });
  const err = [], ev = (p, f, ...a) => p.evaluate(f, ...a);
  const attendre = async (p, f, t = 12000, ...a) => { const fin = Date.now() + t; while (Date.now() < fin) { try { if (await ev(p, f, ...a)) return true; } catch (e) {} await sleep(80); } return false; };
  const joueur = async (nom, tel) => {
    const p = await (await b.createBrowserContext()).newPage(); await p.setViewport(tel ? { width: 390, height: 844, isMobile: true, hasTouch: true } : { width: 1280, height: 860 }); p.on("pageerror", e => err.push(e.message));
    await p.evaluateOnNewDocument(n => { if (!localStorage.getItem("i_test")) { localStorage.setItem("smout_config", JSON.stringify({ pseudo: n })); localStorage.setItem("i_test", "1"); } }, nom); await p.goto(SITE, { waitUntil: "networkidle2" }); await ev(p, () => FB.jeton()); return p;
  };
  const partieADeux = async (n, manches, lettres = 0) => {
    const s = Math.random().toString(36).slice(2, 6).toUpperCase(), A = await joueur("ALI" + s, false), B = await joueur("BOB" + s, true);
    await ev(A, () => multiAccueil()); await attendre(A, () => !!document.querySelector("button.a-creer")); await ev(A, () => document.querySelector("button.a-creer").click()); await sleep(300);
    await ev(A, () => [...document.querySelectorAll("button")].find(x => x.textContent === "Créer le salon").click()); await attendre(A, () => !!M.lobby && !!document.querySelector('[data-cle="rounds"]:not(.lecture) button'));  // (en lecture seule jusqu'à la première relecture du salon)
    await ev(A, r => { for (let i = 0; i < 12; i++) { const t = document.querySelector('[data-cle="rounds"]'), bs = [...t.querySelectorAll("button")]; if (t.valeur === r) break; (t.valeur > r ? bs[0] : bs[bs.length - 1]).click(); } }, manches); if (lettres) await ev(A, l => document.querySelector('[data-cle="lettres"]').fixer(l, l), lettres); await sleep(300);
    const code = await ev(A, () => M.lobby); await ev(B, c => M.entrerParCode(c), code); await attendre(A, () => M.nbJoueurs >= 2 && !document.querySelector(".salon-partie button.lancer")?.disabled); await ev(A, () => document.querySelector(".salon-partie button.lancer").click());
    const lance = (await Promise.all([A, B].map(p => attendre(p, () => !!M.G && !!document.querySelector(".clavier"))))).every(Boolean); if (!lance) throw new Error("partie non lancée"); return [A, B];
  };
  const trouver = p => ev(p, () => { for (const key of [...M.G.mot.slice(1), "Enter"]) document.onkeydown(new KeyboardEvent("keydown", { key })); });
  const visible = (p, t) => attendre(p, t => [...document.querySelectorAll("button")].some(x => x.textContent === t && x.offsetParent), 12000, t), clic = (p, t) => ev(p, t => [...document.querySelectorAll("button")].find(x => x.textContent === t).click(), t);

  const essais = {
    async "fenêtre redimensionnée"() {
      const [A, B] = await partieADeux("fen", 1, 9), r = [];
      for (const [p, tel, tailles] of [[A, false, [[960, 860], [700, 700], [420, 700], [320, 700], [1500, 860]]], [B, true, [[844, 390], [390, 844]]]]) for (const [l, h] of tailles) {
        await p.setViewport({ width: l, height: h, isMobile: tel, hasTouch: tel }); await sleep(400);
        const x = await ev(p, () => { const q = e => e.getBoundingClientRect(), g = q([...document.querySelectorAll(".grille:not(.mini)")].find(x => x.offsetParent)), k = q(document.querySelector(".clavier")); return g.left < 0 || g.right > innerWidth || g.width < 150 || k.left < 0 || k.right > innerWidth || document.scrollingElement.scrollWidth > innerWidth ? `${innerWidth} px : grille ${Math.round(g.left)} → ${Math.round(g.right)}, clavier ${Math.round(k.left)} → ${Math.round(k.right)}` : ""; }); if (x) r.push(x);
      }
      ok("fenêtre de l'ordinateur réduite, téléphone tourné en pleine manche : rien n'est coupé", !r.length, r.join(" ; "));
    },
    async "grille agrandie"() {
      const [A, B] = await partieADeux("zoom", 1, 10);
      for (const [p, ou] of [[A, "ordinateur"], [B, "téléphone"]]) {
        await ev(p, () => { for (let i = 0; i < 6; i++) document.querySelector('button[aria-label="Agrandir"]').click(); }); await sleep(400);
        const r = await ev(p, () => { const g = [...document.querySelectorAll(".grille:not(.mini)")].find(x => x.offsetParent).getBoundingClientRect(), a = document.querySelector(".adversaires")?.getBoundingClientRect(); return { g: Math.round(g.left), d: Math.round(g.right), L: innerWidth, sw: document.scrollingElement.scrollWidth, adv: a && a.width ? [a.left, a.top, a.right, a.bottom].map(Math.round) : null, haut: Math.round(g.top), bas: Math.round(g.bottom) }; });
        ok(`taille 160 % en partie (${ou}) : la grille reste entière à l'écran`, r.g >= 0 && r.d <= r.L && r.sw <= r.L, JSON.stringify(r));
      }
    },
    async "hôte sur un réseau lent"() {
      const [A, B] = await partieADeux("lent", 5); await trouver(A); await trouver(B); await visible(A, "Manche suivante");
      await A.setRequestInterception(true); A.on("request", async r => { if (r.url().includes(":9000/") && r.method() !== "GET") await sleep(1500); r.continue().catch(() => {}); });  // ses écritures mettent 1,5 s à arriver
      await ev(B, () => { window.VUS = []; setInterval(() => { const x = M.G && `${M.G.round} ${M.G.mot}`; if (x && VUS[VUS.length - 1] !== x) VUS.push(x); }, 20); });
      await ev(A, () => { window.CLICS = 0; setInterval(() => { const x = [...document.querySelectorAll("button")].find(x => x.textContent === "Manche suivante"); if (x && x.offsetParent && M.G.round === 1) { CLICS++; x.click(); } }, 100); });
      await attendre(B, () => VUS.length >= 2); await sleep(4000); const vus = await ev(B, () => VUS);
      ok("hôte sur un réseau lent : « Manche suivante » ne compte qu'une fois", (await ev(A, () => CLICS)) === 1 && vus.length === 2 && vus[1].startsWith("2 "), `${await ev(A, () => CLICS)} appui(s), l'autre joueur voit : ${vus.join(" → ")}`);
      ok("les deux joueurs ont le même mot à la manche 2", (await ev(A, () => M.G.round + " " + M.G.mot)) === vus[vus.length - 1]);
    },
    async "envoi raté"() {
      const [A, B] = await partieADeux("rate", 5); await ev(B, () => { dispatchEvent(new PointerEvent("pointerdown")); document.querySelector('button[aria-label="Inviter des amis"]').click(); }); await sleep(400); await ev(B, () => history.back()); await sleep(400);
      ok("en partie, panneau « Inviter des amis » : « retour » du téléphone ferme le panneau, sans demander de quitter", await ev(B, () => !!document.querySelector(".clavier") && !document.querySelector(".tiroir:not(.cache), .voile:not(.cache)"))); await ev(B, () => { document.querySelector(".voile:not(.cache) .dlg-non")?.click(); });
      await trouver(A); await trouver(B); await visible(A, "Manche suivante");
      let rater = 1; await A.setRequestInterception(true); A.on("request", r => { if (rater && r.method() === "PATCH" && /current_round/.test(r.postData() || "")) { rater--; return r.abort(); } r.continue().catch(() => {}); });
      await clic(A, "Manche suivante"); ok("changement de manche raté (réseau) : le bouton revient et marche au 2e appui", await visible(A, "Manche suivante") && !(await clic(A, "Manche suivante")) && await attendre(B, () => M.G.round === 2), `manche ${await ev(B, () => M.G.round)}`);
    },
    async "lecture ratée"() {
      const [A, B] = await partieADeux("lecture", 2); await ev(B, () => { window.RATER = 0; const lire = M.lireSalon; M.lireSalon = async function () { if (RATER > 0) { RATER--; return null; } return lire.call(M); }; const p0 = partie, r0 = resultats; partie = function () { RATER = 2; return p0(); }; resultats = function () { RATER = 2; return r0(); }; });
      await trouver(A); await trouver(B); await visible(A, "Manche suivante"); await clic(A, "Manche suivante"); await attendre(B, () => M.G.round === 2);
      ok("lecture ratée au début d'une manche : les adversaires s'affichent quand même", await attendre(B, () => document.querySelectorAll(".adv").length === 1, 4000), `${await ev(B, () => document.querySelectorAll(".adv").length)} affiché`);
      await attendre(A, () => M.G.round === 2 && !!document.querySelector(".clavier")); await trouver(A); await trouver(B); await visible(A, "Voir les résultats"); await clic(A, "Voir les résultats"); ok("lecture ratée en fin de partie : les résultats s'affichent quand même", await attendre(B, () => /remporte la partie|Égalité/i.test(document.querySelector("#app").textContent), 6000));
    },
  };
  await Promise.all(Object.keys(essais).filter(n => !process.argv[2] || n.includes(process.argv[2])).map(n => essais[n]().catch(e => ok(n + " : essai interrompu", false, e.message))));
  ok("aucune erreur JavaScript", !err.length, err.join(" | "));
  console.log(`${res.filter(Boolean).length}/${res.length} conformes`); await b.close(); process.exit(res.every(Boolean) ? 0 : 1);
})().catch(e => { console.log("EXCEPTION", e); process.exit(1); });
