// 11.4 : aucun texte ne se sélectionne au clic, double clic, triple clic, glissé ou Ctrl+A, sur aucun écran (champs de saisie exceptés).
// Pour chaque écran : (1) style calculé « user-select » de tous les éléments ; (2) vrais clics souris sur des textes ; (3) sélection vide.
const puppeteer = require("puppeteer-core");
const sleep = ms => new Promise(r => setTimeout(r, ms));
const BASE = "http://127.0.0.1:9000", SITE = process.env.SMOUT_SITE || "http://127.0.0.1:8000/?test=1&fb=http://127.0.0.1:9000/";
const SEL = "const selTexte = () => { const a = document.activeElement; return a && /^(INPUT|TEXTAREA)$/.test(a.tagName) ? \"\" : String(getSelection()); };";
const res = []; const ok = (n, c, i = "") => { res.push(!!c); console.log((c ? "OK    " : "ÉCHEC ") + n + (i && !c ? "  — " + i : "")); };
(async () => {
  const b = await puppeteer.launch({ executablePath: process.env.CHROME || "/usr/bin/google-chrome", headless: "new", args: ["--no-sandbox"] });
  const err = [];
  async function ouvrir(largeur, hauteur, mobile) {
    const p = await (await b.createBrowserContext()).newPage();
    await p.setViewport({ width: largeur, height: hauteur, isMobile: !!mobile, hasTouch: !!mobile });
    p.on("pageerror", e => err.push(e.message)); p.on("dialog", d => d.accept());
    await p.evaluateOnNewDocument(() => { window.SMOUT_FLUX_URL = "http://127.0.0.1:9000/"; }); await p.setRequestInterception(true);
    p.on("request", async r => { const u = r.url(); let c = null;
      if (u.includes("firebasedatabase.app")) c = BASE + "/" + u.split(".app/")[1]; else if (u.includes("securetoken")) c = BASE + "/token"; else if (u.includes("identitytoolkit")) c = BASE + "/signup";
      if (!c) return r.continue();
      if (r.method() === "OPTIONS") return r.respond({ status: 204, headers: { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Methods": "*", "Access-Control-Allow-Headers": "*" } });
      const x = await fetch(c, { method: r.method(), body: r.postData(), headers: { "Content-Type": r.headers()["content-type"] || "application/json" } });
      r.respond({ status: x.status, headers: { "Access-Control-Allow-Origin": "*" }, contentType: "application/json", body: await x.text() }); });
    await p.evaluateOnNewDocument(() => { if (!sessionStorage.getItem("i")) { localStorage.setItem("smout_config", JSON.stringify({ pseudo: "SELEC" })); sessionStorage.setItem("i", "1"); } });
    await p.evaluateOnNewDocument(SEL); await p.goto(SITE, { waitUntil: "networkidle0" }); await p.evaluate(() => FB.jeton()); return p;
  }
  // un écran : ouvrir, puis contrôler le style, puis cliquer pour de vrai
  async function verifier(p, nom, ouvrirEcran) {
    try { await p.evaluate("void (" + ouvrirEcran + ")()"); } catch (e) { ok(nom + " : écran ouvert", false, e.message); return; }
    await sleep(700);
    // (1) style : tout élément hors champs de saisie est « user-select: none »
    const mauvais = await p.evaluate(() => {
      const sel = e => getComputedStyle(e).userSelect, res = [];
      document.body.querySelectorAll("*").forEach(e => { if (e.closest("input, textarea, [contenteditable=true]") || /^(SCRIPT|STYLE|SVG|PATH)$/i.test(e.tagName) || e instanceof SVGElement) return; if (sel(e) !== "none" && (e.textContent || "").trim()) res.push(e.tagName + "." + e.className); });
      return res.slice(0, 5);
    });
    ok(nom + " : aucun élément sélectionnable (style)", mauvais.length === 0, mauvais.join(", "));
    // (2) vrais clics : simple, double, triple, glissé sur des textes visibles
    const cibles = await p.evaluate(() => {
      const t = [], vus = new Set();
      const w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
      for (let n = w.nextNode(); n && t.length < 6; n = w.nextNode()) {
        const e = n.parentElement; if (!e || vus.has(e) || !n.textContent.trim() || e.closest("input, textarea")) continue;
        const r = e.getBoundingClientRect(); if (r.width < 8 || r.height < 8 || r.bottom < 0 || r.top > innerHeight) continue;
        vus.add(e); t.push({ x: Math.round(r.left + Math.min(r.width / 2, 40)), y: Math.round(r.top + r.height / 2) });
      }
      return t;
    });
    // pas de vrais clics qui changeraient d'écran : les clics sont posés sur place puis on revient si l'écran a changé
    const avant = await p.evaluate(() => document.body.innerText.length);
    let sel = "";
    for (const c of cibles) {
      await p.mouse.move(c.x, c.y);
      await p.mouse.down(); await p.mouse.move(c.x + 60, c.y + 4, { steps: 3 }); await p.mouse.up();   // glissé
      sel += await p.evaluate(() => selTexte());
      await p.evaluate(() => getSelection().removeAllRanges());
      await p.mouse.click(c.x, c.y, { clickCount: 2 }); sel += await p.evaluate(() => selTexte());
      await p.mouse.click(c.x, c.y, { clickCount: 3 }); sel += await p.evaluate(() => selTexte());
      const aChange = await p.evaluate(a => Math.abs(document.body.innerText.length - a) > 40, avant);
      if (aChange) { await p.evaluate("void (" + ouvrirEcran + ")()").catch(() => {}); await sleep(500); }
    }
    await p.evaluate(() => { if (document.activeElement && document.activeElement.blur) document.activeElement.blur(); });
    await p.keyboard.down("Control"); await p.keyboard.press("a"); await p.keyboard.up("Control");
    sel += await p.evaluate(() => selTexte());
    ok(nom + " : clic, double clic, triple clic, glissé et Ctrl+A ne sélectionnent rien (" + cibles.length + " textes essayés)", sel === "", JSON.stringify(sel.slice(0, 80)));
    await p.evaluate(() => getSelection().removeAllRanges());
  }
  const ECRANS = [
    ["accueil", () => accueil()], ["menu Solo", () => menuSolo()], ["statistiques", () => statistiques()], ["réglages", () => reglages()],
    ["thèmes", () => themes()], ["paramètres du solo", () => parametres()], ["configuration solo", () => configSolo()], ["amis", () => ecranAmis(() => accueil())],
    ["aide", () => fenetreAide()], ["multijoueur", () => multiAccueil()], ["création de salon", () => { multiAccueil().then(() => document.querySelector("button.a-creer").click()); }],
    ["compte", () => ouvrirCompte()], ["mot du jour", () => solo("mdj")], ["partie libre", () => solo("libre")], ["marathon", () => solo("marathon")],
  ];
  for (const [nomVue, l, h, mobile] of [["ordinateur", 1280, 860, false], ["téléphone", 390, 800, true]]) {
    const p = await ouvrir(l, h, mobile);
    for (const [n, f] of ECRANS) await verifier(p, nomVue + " · " + n, f);
    // une vraie partie : taper des essais puis fin (résumé) : on joue un mot faux jusqu'à la fin pour atteindre l'écran de résultat
    await p.close();
  }
  ok("aucune erreur JavaScript", err.length === 0, err.slice(0, 3).join(" | "));
  await b.close();
  const n = res.filter(Boolean).length; console.log(`${n}/${res.length} conformes`); process.exit(n === res.length ? 0 : 1);
})();
