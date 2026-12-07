// 10.10 : notifications : abonnement perdu (« Mettre à jour » désinscrivait le service worker) ou effacé par le serveur → refait au lancement ; jamais si désactivé
// (faux service de notifications : pushManager simulé, faux serveur Firebase)
const puppeteer = require("puppeteer-core");
const sleep = ms => new Promise(r => setTimeout(r, ms));
const BASE = "http://127.0.0.1:9000", SITE = process.env.SMOUT_SITE || "http://127.0.0.1:8000/";
const res = []; const ok = (n, c, i = "") => { res.push(!!c); console.log((c ? "OK    " : "ÉCHEC ") + n + (i && !c ? "  — " + i : "")); };
const db = async () => (await (await fetch(BASE + "/__admin.json")).json()) || {};
(async () => {
  const b = await puppeteer.launch({ executablePath: process.env.CHROME || "/usr/bin/google-chrome", headless: "new", args: ["--no-sandbox"] });
  const err = [];
  async function joueur(nom) {
    const p = await (await b.createBrowserContext()).newPage(); await p.setViewport({ width: 1280, height: 860 });
    p.on("pageerror", e => err.push(nom + ": " + e.message)); p.on("dialog", d => d.accept());
    await p.setRequestInterception(true);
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
  ok("« Mettre à jour » ne supprime plus le service worker", await ev(A, () => !/unregister\(\)/.test(MiseAJour.charger.toString())));
  ok("aucune erreur JavaScript", !err.length, err.join(" | "));
  console.log(`${res.filter(Boolean).length}/${res.length} conformes`);
  await b.close();
})();
