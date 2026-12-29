/* SMOUT — serveur de notifications (Cloudflare Worker, déployé par .github/workflows/notifs.yml).
   - GET  /cle       : clé publique VAPID (les navigateurs s'abonnent avec elle).
   - POST /notifier  : { type: "ami" | "accepte" | "invitation", cible, code? } avec « Authorization: Bearer <jeton Firebase> ».
                       L'expéditeur est celui du jeton ; l'événement doit exister dans la base (sinon refusé) : pas de spam possible.
   - toutes les 15 min : rappel du mot du jour à l'heure choisie par chaque joueur, s'il ne l'a pas encore joué.
   - toutes les 5 min : classement du Marathon comparé au passage précédent ; le premier est prévenu quand il perd sa place (11.35).
   Lit la base en administrateur (secret FIREBASE_SA, posé par le workflow) : abonnements smout/push/<uid>, clé VAPID smout/serveur/vapid (11.6 : avant /v7)
   (créée au premier appel, illisible par les joueurs). Notifications chiffrées selon RFC 8291 (aes128gcm) et signées VAPID (RFC 8292). */
const PROJET = "smout-multi";
const RACINE_BASE = "https://smout-multi-default-rtdb.europe-west1.firebasedatabase.app", BASE = RACINE_BASE + "/smout";  // 11.6 : dossier de SMOUT ; chemin commençant par « / » = depuis la racine (/socle/…, /v7/…)
const SITE = "https://vicovert.github.io/SMOUT/";

const enc = s => new TextEncoder().encode(s);
const dec = b => new TextDecoder().decode(b);
const b64 = {
  vers(buf) { let s = ""; for (const c of new Uint8Array(buf)) s += String.fromCharCode(c); return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, ""); },
  depuis(t) { t = String(t).replace(/-/g, "+").replace(/_/g, "/"); while (t.length % 4) t += "="; return Uint8Array.from(atob(t), c => c.charCodeAt(0)); },
};
const joindre = (...l) => { const r = new Uint8Array(l.reduce((n, x) => n + x.length, 0)); let o = 0; for (const x of l) { r.set(x, o); o += x.length; } return r; };
const CORS = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Methods": "GET, POST, OPTIONS", "Access-Control-Allow-Headers": "Authorization, Content-Type", "Access-Control-Max-Age": "86400" };
const reponse = (d, statut = 200) => new Response(JSON.stringify(d), { status: statut, headers: { "Content-Type": "application/json", ...CORS } });

/* ---------- base Firebase en administrateur (compte de service) */
let jetonAdmin = null, finAdmin = 0;
async function admin(env) {
  if (jetonAdmin && Date.now() < finAdmin) return jetonAdmin;
  const sa = JSON.parse(env.FIREBASE_SA), t = Math.floor(Date.now() / 1000);
  const tete = b64.vers(enc(JSON.stringify({ alg: "RS256", typ: "JWT" })));
  const corps = b64.vers(enc(JSON.stringify({ iss: sa.client_email, aud: "https://oauth2.googleapis.com/token", iat: t, exp: t + 3600,
    scope: "https://www.googleapis.com/auth/firebase.database https://www.googleapis.com/auth/userinfo.email" })));
  const der = Uint8Array.from(atob(sa.private_key.replace(/-----[^-]+-----/g, "").replace(/\s+/g, "")), c => c.charCodeAt(0));
  const cle = await crypto.subtle.importKey("pkcs8", der, { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" }, false, ["sign"]);
  const sig = await crypto.subtle.sign("RSASSA-PKCS1-v1_5", cle, enc(`${tete}.${corps}`));
  const r = await fetch("https://oauth2.googleapis.com/token", { method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: `grant_type=${encodeURIComponent("urn:ietf:params:oauth:grant-type:jwt-bearer")}&assertion=${tete}.${corps}.${b64.vers(sig)}` });
  if (!r.ok) throw new Error(`jeton administrateur refusé (${r.status})`);
  const d = await r.json(); jetonAdmin = d.access_token; finAdmin = Date.now() + (Number(d.expires_in || 3600) - 300) * 1000;
  return jetonAdmin;
}
async function base(env, methode, chemin, donnees, entetes = {}) {
  return fetch(`${chemin.startsWith("/") ? RACINE_BASE : BASE + "/"}${chemin}.json`, { method: methode, body: donnees === undefined ? undefined : JSON.stringify(donnees),
    headers: { Authorization: `Bearer ${await admin(env)}`, "Content-Type": "application/json", ...entetes } });
}
async function lire(env, chemin) { const r = await base(env, "GET", chemin); return r.ok ? r.json() : null; }

/* ---------- jeton Firebase du joueur qui appelle (signé par Google) */
let clesGoogle = null, finCles = 0;
async function joueur(jeton) {
  const [t, c, s] = String(jeton || "").split("."); if (!s) return null;
  let tete, p; try { tete = JSON.parse(dec(b64.depuis(t))); p = JSON.parse(dec(b64.depuis(c))); } catch (e) { return null; }
  if (tete.alg !== "RS256") return null;
  for (let essai = 0; essai < 2; essai++) {
    if (!clesGoogle || Date.now() > finCles || essai) {
      const r = await fetch("https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com");
      clesGoogle = (await r.json()).keys || []; finCles = Date.now() + 3600000;
    }
    const jwk = clesGoogle.find(k => k.kid === tete.kid); if (!jwk) continue;
    const cle = await crypto.subtle.importKey("jwk", { kty: jwk.kty, n: jwk.n, e: jwk.e, alg: "RS256", ext: true }, { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" }, false, ["verify"]);
    if (!(await crypto.subtle.verify("RSASSA-PKCS1-v1_5", cle, b64.depuis(s), enc(`${t}.${c}`)))) return null;
    const n = Date.now() / 1000;
    if (p.aud !== PROJET || p.iss !== `https://securetoken.google.com/${PROJET}` || !(p.exp > n) || !(p.iat < n + 300) || !p.sub) return null;
    return String(p.sub);
  }
  return null;
}

/* ---------- clé VAPID : créée une fois, gardée dans la base (chemin interdit aux joueurs) */
let vapid = null;
async function cleVapid(env) {
  if (vapid) return vapid;
  let k = await lire(env, "serveur/vapid");
  if (!k || !k.d) {
    const paire = await crypto.subtle.generateKey({ name: "ECDSA", namedCurve: "P-256" }, true, ["sign", "verify"]);
    const j = await crypto.subtle.exportKey("jwk", paire.privateKey), neuve = { d: j.d, x: j.x, y: j.y };
    const r = await base(env, "PUT", "serveur/vapid", neuve, { "if-match": "null_etag" });  // seulement si personne ne l'a créée entre-temps
    k = r.ok ? neuve : await lire(env, "serveur/vapid");
  }
  const prive = await crypto.subtle.importKey("jwk", { kty: "EC", crv: "P-256", d: k.d, x: k.x, y: k.y }, { name: "ECDSA", namedCurve: "P-256" }, false, ["sign"]);
  vapid = { prive, publique: b64.vers(joindre(new Uint8Array([4]), b64.depuis(k.x), b64.depuis(k.y))) };
  return vapid;
}

/* ---------- envoi d'une notification à un abonnement { e: adresse, k: clé p256dh, a: secret auth } */
async function hkdf(sel, ikm, info, octets) {
  const cle = await crypto.subtle.importKey("raw", ikm, "HKDF", false, ["deriveBits"]);
  return new Uint8Array(await crypto.subtle.deriveBits({ name: "HKDF", hash: "SHA-256", salt: sel, info }, cle, octets * 8));
}
async function pousser(env, abo, message) {
  const { prive, publique } = await cleVapid(env), t = Math.floor(Date.now() / 1000);
  const tete = b64.vers(enc(JSON.stringify({ typ: "JWT", alg: "ES256" })));
  const corps = b64.vers(enc(JSON.stringify({ aud: new URL(abo.e).origin, exp: t + 12 * 3600, sub: SITE })));
  const sig = await crypto.subtle.sign({ name: "ECDSA", hash: "SHA-256" }, prive, enc(`${tete}.${corps}`));
  const uaPub = b64.depuis(abo.k), secret = b64.depuis(abo.a);
  const eph = await crypto.subtle.generateKey({ name: "ECDH", namedCurve: "P-256" }, true, ["deriveBits"]);
  const asPub = new Uint8Array(await crypto.subtle.exportKey("raw", eph.publicKey));
  const uaCle = await crypto.subtle.importKey("raw", uaPub, { name: "ECDH", namedCurve: "P-256" }, false, []);
  const partage = new Uint8Array(await crypto.subtle.deriveBits({ name: "ECDH", public: uaCle }, eph.privateKey, 256));
  const ikm = await hkdf(secret, partage, joindre(enc("WebPush: info\0"), uaPub, asPub), 32);
  const sel = crypto.getRandomValues(new Uint8Array(16));
  const cek = await crypto.subtle.importKey("raw", await hkdf(sel, ikm, enc("Content-Encoding: aes128gcm\0"), 16), "AES-GCM", false, ["encrypt"]);
  const nonce = await hkdf(sel, ikm, enc("Content-Encoding: nonce\0"), 12);
  const chiffre = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv: nonce }, cek, joindre(enc(JSON.stringify(message)), new Uint8Array([2]))));
  return fetch(abo.e, { method: "POST", body: joindre(sel, new Uint8Array([0, 0, 16, 0, asPub.length]), asPub, chiffre),
    headers: { "Content-Encoding": "aes128gcm", "Content-Type": "application/octet-stream", TTL: "86400", Urgency: "high",
      Authorization: `vapid t=${tete}.${corps}.${b64.vers(sig)}, k=${publique}` } });
}
async function notifier(env, uid, message, push) {
  push = push || await lire(env, `push/${uid}`) || {};
  if ((push.prefs || {})[message.type] === false) return 0;
  let n = 0;
  for (const [id, abo] of Object.entries(push.abos || {})) {
    if (!abo || !/^https:\/\//.test(abo.e || "")) continue;
    try {
      const r = await pousser(env, abo, message);
      if (r.status === 404 || r.status === 410) await base(env, "DELETE", `push/${uid}/abos/${id}`);  // abonnement expiré
      else if (r.ok) n++;
      // 10.10 : réponse du service de notifications gardée pour le diagnostic (outil « Inspecter un compte »)
      await base(env, "PUT", `serveur/diag/${uid}/${id}`, { statut: r.status, service: new URL(abo.e).host, type: message.type, t: Date.now(), detail: r.ok ? "" : (await r.text()).slice(0, 200) });
    } catch (e) { try { await base(env, "PUT", `serveur/diag/${uid}/${id}`, { statut: 0, type: message.type, t: Date.now(), detail: String(e).slice(0, 200) }); } catch (x) {} }
  }
  return n;
}

/* ---------- POST /notifier */
async function routeNotifier(req, env) {
  const de = await joueur((req.headers.get("Authorization") || "").replace(/^Bearer\s+/, ""));
  if (!de) return reponse({ erreur: "jeton" }, 401);
  let q; try { q = await req.json(); } catch (e) { return reponse({ erreur: "corps" }, 400); }
  const { type, cible } = q || {}, code = String((q || {}).code || "");
  if (!/^[A-Za-z0-9]{6,64}$/.test(cible || "") || cible === de) return reponse({ erreur: "cible" }, 400);
  let existe = false, lien = "?ouvrir=amis";
  if (type === "ami") existe = !!(await lire(env, `/socle/amis_demandes/${cible}/${de}`));  // 11.5 : amis et demandes sous /socle (communs aux jeux)
  else if (type === "accepte") existe = (await lire(env, `/socle/amis/${cible}/${de}`)) === true;
  else if (type === "invitation" && /^[0-9A-Z]{3,10}$/.test(code)) { const inv = await lire(env, `invitations/${cible}/${code}`); existe = !!inv && inv.de === de; lien = `?salon=${code}`; }
  else return reponse({ erreur: "type" }, 400);
  if (!existe) return reponse({ erreur: "absent" }, 403);
  // anti-répétition : la même notification au plus une fois par minute
  const cle = `${type}_${de}_${code}`.replace(/[^A-Za-z0-9_]/g, ""), dernier = await lire(env, `serveur/envois/${cible}/${cle}`);
  if (typeof dernier === "number" && Date.now() - dernier < 60000) return reponse({ envoye: 0, repete: true });
  await base(env, "PUT", `serveur/envois/${cible}/${cle}`, Date.now());
  const pseudo = String((await lire(env, `/socle/profils/${de}/pseudo`)) || (await lire(env, `/v7/profils/${de}/pseudo`)) || "Un joueur").slice(0, 30);
  const texte = type === "ami" ? `${pseudo} veut être ton ami` : type === "accepte" ? `${pseudo} a accepté ta demande d'ami` : `${pseudo} t'invite dans son salon`;
  return reponse({ envoye: await notifier(env, cible, { type, titre: "SMOUT", texte, lien, etiquette: `${type}-${de}` }) });
}

/* ---------- POST /tester : notification de test après un délai (Réglages > Tester la notification, 10.11)
   Le délai est côté serveur : le joueur peut fermer l'appli pour vérifier que la notification arrive bien « appli fermée ». */
const DELAI_TEST_S = 20;
async function routeTester(req, env, ctx) {
  const uid = await joueur((req.headers.get("Authorization") || "").replace(/^Bearer\s+/, ""));
  if (!uid) return reponse({ erreur: "jeton" }, 401);
  const push = await lire(env, `push/${uid}`) || {};
  if (!push.abos || !Object.keys(push.abos).length) return reponse({ erreur: "aucun_abonnement" }, 409);
  const dernier = await lire(env, `serveur/envois/${uid}/test`);
  if (typeof dernier === "number" && Date.now() - dernier < 30000) return reponse({ erreur: "trop_vite" }, 429);  // pas d'envois en rafale
  await base(env, "PUT", `serveur/envois/${uid}/test`, Date.now());
  ctx.waitUntil((async () => {
    await new Promise(r => setTimeout(r, DELAI_TEST_S * 1000));
    await notifier(env, uid, { type: "test", titre: "SMOUT", texte: "Notification de test : tout fonctionne ✓", lien: "", etiquette: "test" }, await lire(env, `push/${uid}`) || push);
  })());
  return reponse({ delai: DELAI_TEST_S });
}

/* ---------- rappels du mot du jour (toutes les 15 min) */
function heureLocale(fuseau, date) {
  const p = {}; for (const x of new Intl.DateTimeFormat("en-CA", { timeZone: fuseau, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", hourCycle: "h23" }).formatToParts(date)) p[x.type] = x.value;
  return { jour: `${p.year}-${p.month}-${p.day}`, heure: Number(p.hour) };
}
async function rappels(env) {
  const tout = await lire(env, "push") || {}, envoyes = await lire(env, "serveur/rappels") || {}, maintenant = new Date();
  for (const [uid, push] of Object.entries(tout)) {
    const pr = push.prefs || {}; if (pr.rappel === false || !push.abos) continue;
    let ici, hier; try { ici = heureLocale(pr.fuseau || "Europe/Paris", maintenant); hier = heureLocale(pr.fuseau || "Europe/Paris", new Date(maintenant - 86400000)).jour; } catch (e) { continue; }
    const voulu = Number.isInteger(pr.heure) ? pr.heure : 19;
    if (ici.heure < voulu || envoyes[uid] === ici.jour) continue;  // pas encore l'heure, ou déjà rappelé aujourd'hui
    const joue = push.joue || {};
    if (joue.date === ici.jour) continue;  // déjà joué aujourd'hui
    if (ici.heure > voulu + 2) continue;  // heure passée depuis longtemps (serveur indisponible) : pas de rappel en pleine nuit
    await base(env, "PUT", `serveur/rappels/${uid}`, ici.jour);
    const serie = joue.date === hier && joue.serie >= 2 ? ` 🔥 Série de ${joue.serie} jours` : "";
    await notifier(env, uid, { type: "rappel", titre: "SMOUT", texte: `Le mot du jour t'attend${serie}`, lien: "?ouvrir=mdj", etiquette: "rappel" }, push);
  }
}

/* ---------- 11.35 : quelqu'un prend la première place du Marathon (toutes les 5 min ; seul l'ancien premier est prévenu, jamais pour le mot du jour : demandé par Victor)
   Même classement que dans le jeu : le record, ou la série en cours (au moins un mot trouvé) si elle le dépasse. Le classement du passage précédent est gardé dans
   serveur/marathon/<uid> = { s: meilleur score vu, t: vu à ce score } ; les joueurs n'envoient rien. Un score qui baisse (série finie, record pas encore envoyé) ou
   disparaît est gardé quelques jours : quand il revient, personne n'est prévenu une deuxième fois. */
const CRON_MARATHON = "*/5 * * * *", OUBLI_MS = 7 * 86400000;
const ligneMarathonValide = d => !!d && [6, 7].includes(Number(d.essais)) && Number(d.lmin) === 6 && Number(d.lmax) === 10 && !d.difficile;  // = marathonConforme (smout.js)
async function depassements(env) {
  const lus = await Promise.all(["classements/marathon", "classements/marathon_live", "serveur/marathon"].map(c => base(env, "GET", c)));
  if (lus.some(r => !r.ok)) return;  // base en panne : on compare au passage suivant
  const [records, series, avant] = await Promise.all(lus.map(r => r.json())), t = Date.now(), n = x => Number(x) || 0;
  const ici = {}, voir = (uid, d) => { if (n(d.score) > (ici[uid] ? ici[uid].score : 0)) ici[uid] = { score: n(d.score), pseudo: String(d.pseudo || "Un joueur").slice(0, 30) }; };
  for (const [uid, d] of Object.entries(records || {})) if (ligneMarathonValide(d)) voir(uid, d);
  for (const [uid, d] of Object.entries(series || {})) if (d && n(d.mots) > 0) voir(uid, d);
  const apres = {};
  for (const uid of new Set([...Object.keys(avant || {}), ...Object.keys(ici)])) {
    const p = (avant || {})[uid], c = ici[uid];
    if (p && (!c || c.score < p.s)) { if (t - p.t < OUBLI_MS) apres[uid] = p; else if (c) apres[uid] = { s: c.score, t }; }
    else apres[uid] = p && p.s === c.score && t - p.t < 86400000 ? p : { s: c.score, t };
  }
  if (JSON.stringify(apres) === JSON.stringify(avant || {})) return;
  if (!(await base(env, "PUT", "serveur/marathon", apres)).ok || !avant) return;  // noté avant l'envoi : jamais deux fois la même notification ; tout premier passage : rien à comparer
  const montes = Object.keys(ici).filter(u => ici[u].score > (avant[u] ? avant[u].s : 0)).sort((a, b) => ici[b].score - ici[a].score), doubles = {};
  const tete = Math.max(...Object.keys(ici).map(u => avant[u] ? avant[u].s : 0));  // score du premier au passage précédent
  for (const v of Object.keys(ici)) {
    const l = avant[v] && avant[v].s === tete ? montes.filter(u => u !== v && (avant[u] ? avant[u].s : 0) <= avant[v].s && apres[u].s > apres[v].s) : [];
    if (l.length) doubles[v] = l;
  }
  if (!Object.keys(doubles).length) return;
  const abonnes = await lire(env, "push") || {};
  for (const [v, l] of Object.entries(doubles)) {
    if (!(abonnes[v] || {}).abos) continue;
    await prevenirDoublement(env, v, l.map(u => ici[u]), 1 + Object.values(ici).filter(x => x.score > ici[v].score).length, abonnes[v]);
  }
}
function prevenirDoublement(env, uid, devant, rang, push) {  // devant : [{ pseudo, score }]
  const noms = devant.map(x => x.pseudo);
  const qui = noms.length === 1 ? noms[0] : noms.length === 2 ? noms.join(" et ") : `${noms[0]}, ${noms[1]} et ${noms.length - 2} autre${noms.length > 3 ? "s" : ""}`;
  const texte = `${qui} ${noms.length > 1 ? "passent" : "passe"} devant toi au Marathon${noms.length === 1 ? ` avec ${devant[0].score.toLocaleString("fr-FR")} pts` : ""} : tu es maintenant ${rang}e`;
  return notifier(env, uid, { type: "marathon", titre: "SMOUT", texte, lien: "?ouvrir=marathon", etiquette: "marathon" }, push);
}
/* essai demandé par Victor (outils/essai_depassement.py) : serveur/essai_marathon = { a: uid prévenu, pseudo, score, rang, t }, chemin interdit aux joueurs ; envoyé une fois, périmé après 1 h */
async function essaiMarathon(env) {
  const e = await lire(env, "serveur/essai_marathon"); if (!e) return;
  if (!(await base(env, "DELETE", "serveur/essai_marathon")).ok || !e.a || !(Date.now() - e.t < 3600000)) return;
  await prevenirDoublement(env, e.a, [{ pseudo: String(e.pseudo), score: Number(e.score) || 0 }], Number(e.rang) || 2);
}

export default {
  async fetch(req, env, ctx) {
    const u = new URL(req.url);
    if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: CORS });
    try {
      if (req.method === "GET" && u.pathname === "/cle") return reponse({ cle: (await cleVapid(env)).publique });
      if (req.method === "POST" && u.pathname === "/notifier") return await routeNotifier(req, env);
      if (req.method === "POST" && u.pathname === "/tester") return await routeTester(req, env, ctx);
      return reponse({ erreur: "introuvable" }, 404);
    } catch (e) { return reponse({ erreur: "serveur" }, 500); }
  },
  async scheduled(evt, env, ctx) { ctx.waitUntil(evt.cron === CRON_MARATHON ? Promise.all([depassements(env), essaiMarathon(env)]) : rappels(env)); },
};
