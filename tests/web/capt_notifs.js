// (outil) Captures de la page Paramètres avec la section Notifications (10.0), téléphone et ordinateur, compte connecté.
const puppeteer = require("puppeteer-core");
const sleep = ms => new Promise(r => setTimeout(r, ms));
const BASE = "http://127.0.0.1:9000", SITE = process.env.SMOUT_SITE || "http://127.0.0.1:8000/?test=1&fb=http://127.0.0.1:9000/", OUT = process.env.OUT || "/tmp";
(async () => {
  const b = await puppeteer.launch({ executablePath: process.env.CHROME || "/usr/bin/google-chrome", headless: "new", args: ["--no-sandbox"] });
  const err = [];
  for (const [nom, tel, compte] of [["tel", true, true], ["web", false, true], ["tel-sans-compte", true, false]]) {
    const p = await (await b.createBrowserContext()).newPage();
    await p.setViewport(tel ? { width: 390, height: 844, isMobile: true, hasTouch: true, deviceScaleFactor: 2 } : { width: 1280, height: 860, deviceScaleFactor: 2 });
    p.on("pageerror", e => err.push(nom + ": " + e.message)); p.on("dialog", d => d.accept());
    await p.evaluateOnNewDocument(() => { window.SMOUT_FLUX_URL = "http://127.0.0.1:9000/"; }); await p.setRequestInterception(true);  // 11.1 : flux temps réel vers le faux serveur
    p.on("request", async r => { const u = r.url(); let c = null;
      if (u.includes("firebasedatabase.app")) c = BASE + "/" + u.split(".app/")[1]; else if (u.includes("securetoken")) c = BASE + "/token"; else if (u.includes("identitytoolkit")) c = BASE + "/signup?op=" + u.split("accounts:")[1].split("?")[0];
      if (!c) return r.continue();
      if (r.method() === "OPTIONS") return r.respond({ status: 204, headers: { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Methods": "*", "Access-Control-Allow-Headers": "*" } });
      try { const x = await fetch(c, { method: r.method(), body: r.postData(), headers: { "Content-Type": r.headers()["content-type"] || "application/json" } });
        await r.respond({ status: x.status, headers: { "Access-Control-Allow-Origin": "*" }, contentType: "application/json", body: await x.text() }); } catch (e) {} });
    await p.evaluateOnNewDocument(c => { if (!sessionStorage.getItem("i")) { localStorage.setItem("smout_config", JSON.stringify(Object.assign({ pseudo: "VICTOR" }, c ? { compte_email: "test@exemple.fr" } : {}))); sessionStorage.setItem("i", "1"); } }, compte);
    await p.goto(SITE, { waitUntil: "networkidle0" }); await p.evaluate(() => FB.jeton());
    await p.screenshot({ path: `${OUT}/accueil-${nom}.png`, fullPage: true });
    await p.evaluate(() => [...document.querySelectorAll("[aria-label]")].find(x => x.getAttribute("aria-label") === "Réglages").click()); await sleep(1500);
    console.log(nom, JSON.stringify(await p.evaluate(() => document.querySelector(".page-reglages").innerText)));
    await p.screenshot({ path: `${OUT}/notifs-${nom}.png`, fullPage: true });
    await p.evaluate(() => parametres()); await sleep(500);
    await p.screenshot({ path: `${OUT}/params-${nom}.png`, fullPage: true });
  }
  console.log(err.length ? "ERREURS " + err.join(" | ") : "aucune erreur de page");
  await b.close();
})();
