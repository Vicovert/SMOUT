// 11.35 : serveur de notifications : « quelqu'un passe devant toi au Marathon » (serveur/notifs/worker.js, toutes les 5 min).
// Le vrai serveur tourne ici sur une fausse base ; la notification est déchiffrée comme par le téléphone (RFC 8291).
const fs = require("fs"), os = require("os"), path = require("path"), crypto = require("crypto"); const w = crypto.webcrypto;
const res = []; const ok = (n, c, i = "") => { res.push(!!c); console.log((c ? "OK    " : "ÉCHEC ") + n + (!c ? "  — " + JSON.stringify(i) : "")); };
const JOUR = 86400000, b64 = b => Buffer.from(b).toString("base64url");
let base = {}, recus = [], ecrits = [], panne = null;
const lire = c => c.split("/").reduce((o, k) => o == null ? null : o[k] ?? null, base);
const ecrire = (c, v) => { const k = c.split("/"), f = k.pop(); let o = base; for (const x of k) o = o[x] = o[x] || {}; if (v === null) delete o[f]; else o[f] = v; };
const appareils = {};
async function appareil(uid, prefs) {
  const p = await w.subtle.generateKey({ name: "ECDH", namedCurve: "P-256" }, true, ["deriveBits"]), pub = new Uint8Array(await w.subtle.exportKey("raw", p.publicKey)), a = crypto.randomBytes(16);
  appareils[uid] = { prive: p.privateKey, pub, a }; ecrire(`smout/push/${uid}`, { abos: { t1: { e: `https://push.test/${uid}`, k: b64(pub), a: b64(a) } }, ...(prefs ? { prefs } : {}) });
}
async function dechiffrer(uid, corps) {
  const d = appareils[uid], c = Buffer.from(corps), sel = c.subarray(0, 16), n = c[20], as = c.subarray(21, 21 + n);
  const hk = async (s, ikm, info, o) => new Uint8Array(await w.subtle.deriveBits({ name: "HKDF", hash: "SHA-256", salt: s, info }, await w.subtle.importKey("raw", ikm, "HKDF", false, ["deriveBits"]), o * 8));
  const z = new Uint8Array(await w.subtle.deriveBits({ name: "ECDH", public: await w.subtle.importKey("raw", as, { name: "ECDH", namedCurve: "P-256" }, false, []) }, d.prive, 256));
  const ikm = await hk(d.a, z, Buffer.concat([Buffer.from("WebPush: info\0"), d.pub, as]), 32), cek = await hk(sel, ikm, Buffer.from("Content-Encoding: aes128gcm\0"), 16), nonce = await hk(sel, ikm, Buffer.from("Content-Encoding: nonce\0"), 12);
  const t = Buffer.from(await w.subtle.decrypt({ name: "AES-GCM", iv: nonce }, await w.subtle.importKey("raw", cek, "AES-GCM", false, ["decrypt"]), c.subarray(21 + n)));
  return JSON.parse(t.subarray(0, t.lastIndexOf(2)).toString());
}
globalThis.fetch = async (u, o = {}) => {
  u = new URL(u); const rep = (d, s = 200) => new Response(JSON.stringify(d), { status: s });
  if (u.host === "oauth2.googleapis.com") return rep({ access_token: "admin", expires_in: 3600 });
  if (u.host === "push.test") { const uid = u.pathname.slice(1); recus.push({ uid, m: await dechiffrer(uid, o.body) }); return new Response("", { status: 201 }); }
  if (!u.host.endsWith("firebasedatabase.app")) throw new Error("adresse inattendue : " + u.host);
  const c = decodeURIComponent(u.pathname).slice(1).replace(/\.json$/, "");
  if (panne && c.endsWith(panne)) return rep({ error: "panne" }, 503);
  if ((o.method || "GET") === "GET") return rep(lire(c));
  ecrits.push(c); ecrire(c, o.method === "DELETE" ? null : JSON.parse(o.body)); return rep({});
};
(async () => {
  const dossier = fs.mkdtempSync(path.join(os.tmpdir(), "smout-notifs-")), f = path.join(dossier, "worker.mjs"); fs.copyFileSync(path.join(__dirname, "../../serveur/notifs/worker.js"), f);
  const serveur = (await import("file://" + f)).default; fs.rmSync(dossier, { recursive: true });
  const crons = JSON.parse(/crons = (\[.*\])/.exec(fs.readFileSync(path.join(__dirname, "../../serveur/notifs/wrangler.toml"), "utf8"))[1]);
  const env = { FIREBASE_SA: JSON.stringify({ client_email: "x@y", private_key: crypto.generateKeyPairSync("rsa", { modulusLength: 2048, publicKeyEncoding: { type: "spki", format: "pem" }, privateKeyEncoding: { type: "pkcs8", format: "pem" } }).privateKey }) };
  const vraie = Date.now; let decalage = 0; Date.now = () => vraie() + decalage;
  const passer = async (cron = "*/5 * * * *") => { recus = []; ecrits = []; const l = []; await serveur.scheduled({ cron }, env, { waitUntil: p => l.push(p) }); await Promise.all(l); return recus; };
  const record = (uid, score, o = {}) => ecrire(`smout/classements/marathon/${uid}`, score === null ? null : { pseudo: uid.toUpperCase(), record: 5, score, mots: 5, essais: 7, lmin: 6, lmax: 10, difficile: false, maj: 1, ...o });
  const direct = (uid, score, mots) => ecrire(`smout/classements/marathon_live/${uid}`, score === null ? null : { pseudo: uid.toUpperCase(), score, mots, maj: 1 });
  const qui = () => recus.map(r => r.uid).sort().join(), photo = () => lire("smout/serveur/marathon") || {};
  for (const u of ["alice", "bob", "chloe", "dan"]) await appareil(u); await appareil("eve", { marathon: false });

  ok("le serveur compare le classement toutes les 5 min, sans changer le rappel du mot du jour", crons.includes("*/5 * * * *") && crons.includes("*/15 * * * *"), crons);
  record("alice", 5000); record("bob", 3000); record("chloe", 1000); record("eve", 2000);
  ok("premier passage : le classement est noté, personne n'est prévenu", !(await passer()).length && photo().alice?.s === 5000, [recus, photo()]);
  ok("rien n'a changé : aucune notification, rien de réécrit", !(await passer()).length && !ecrits.length, [recus, ecrits]);
  record("chloe", 1500); ok("un meilleur score qui ne double personne : aucune notification", !(await passer()).length, recus);
  record("chloe", 4000); ok("Chloé double Bob, qui n'était pas premier : personne n'est prévenu", !(await passer()).length, recus);
  record("chloe", 5500); await passer();
  ok("Chloé prend la première place : Alice seule est prévenue", qui() === "alice", recus);
  const m = (recus[0] || {}).m || {};
  ok("la notification dit qui, avec combien de points, et la nouvelle place ; elle ouvre le Marathon", /CHLOE/.test(m.texte) && /5\s500 pts/.test(m.texte) && /2e/.test(m.texte) && m.lien === "?ouvrir=marathon" && m.type === "marathon", m);
  ok("prévenu une seule fois", !(await passer()).length, recus);
  direct("bob", 0, 0); ok("série commencée, 0 mot : rien", !(await passer()).length, recus);
  direct("bob", 5200, 4); ok("série en cours qui passe 2e : rien", !(await passer()).length, recus);
  direct("bob", 6000, 5); await passer(); ok("série en cours qui prend la première place : Chloé, première, est prévenue", qui() === "chloe", recus);
  direct("bob", null); ok("série finie, record pas encore envoyé : rien", !(await passer()).length, recus);
  record("bob", 6000); ok("puis record envoyé : Chloé n'est pas prévenue une deuxième fois", !(await passer()).length, recus);
  record("chloe", 6000); ok("égalité : personne n'est passé devant", !(await passer()).length, recus);
  record("chloe", 6100); await passer(); ok("premiers ex aequo, puis Chloé passe devant : Bob est prévenu", qui() === "bob", recus);
  record("dan", 9000); await passer(); ok("nouveau joueur directement premier : seule Chloé, première, est prévenue", qui() === "chloe", recus);
  record("bob", 9100); record("chloe", 9200); await passer();
  ok("deux joueurs passent devant en même temps : une seule notification, avec les deux", qui() === "dan" && /CHLOE et BOB/.test(recus[0].m.texte) && /3e/.test(recus[0].m.texte), recus);
  record("alice", 99000, { essais: 8 }); ok("ligne faite avec d'autres réglages (pas affichée dans le classement) : ignorée", !(await passer()).length, recus); record("alice", 5000); await passer();
  record("alice", 50000); panne = "classements/marathon_live"; ok("base en panne : rien envoyé, rien réécrit", !(await passer()).length && !ecrits.length, [recus, ecrits]);
  panne = null; await passer(); ok("et la première est prévenue au passage suivant", qui() === "chloe", recus);
  record("eve", 70000); await passer(); record("bob", 71000); ok("la première a coupé ce choix : pas de notification", !(await passer()).length, recus);
  ecrire("smout/classements/mdj", { alice: { pseudo: "ALICE", trouves: 1 }, bob: { pseudo: "BOB", trouves: 90 } }); ecrire("smout/classements/hebdo", { "2026-12-28": { bob: { mots: 7 } } });
  ok("mot du jour : jamais de notification de dépassement", !(await passer()).length, recus);
  record("dan", null); await passer(); decalage = 9 * JOUR; await passer(); ok("joueur retiré du classement : oublié au bout de quelques jours", !photo().dan && !!photo().bob, photo());
  decalage = 0; const essai = { a: "alice", pseudo: "VICTOR", score: 1234, rang: 2, t: Date.now() }; ecrire("smout/serveur/essai_marathon", { ...essai }); await passer();
  ok("essai demandé par Victor : reçu par la bonne personne", qui() === "alice" && /VICTOR passe devant toi/.test(recus[0].m.texte), recus); ok("envoyé une seule fois", !(await passer()).length, recus);
  ecrire("smout/serveur/essai_marathon", { ...essai, t: Date.now() - 2 * 3600000 }); ok("essai périmé : effacé sans envoi", !(await passer()).length && !lire("smout/serveur/essai_marathon"), recus);
  ok("le passage de 5 min n'envoie pas le rappel du mot du jour, et l'autre ne compare pas le classement", await (async () => { decalage = 0; record("dan", 60000); await passer("*/15 * * * *"); return !recus.some(r => r.m.type === "marathon"); })(), recus);
  console.log(`${res.filter(Boolean).length}/${res.length} conformes`);
})().catch(e => { console.log("EXCEPTION", e.stack); process.exit(1); });
