/* SMOUT — le jeu (web seulement depuis la 11.0 ; l'ancienne appli PC est archivée dans archive/pc). */
"use strict";
const D = window.SMOUT_DONNEES;
const VERSION_APP = D.version;
const RACINE = "smout";  // 11.6 : dossier de SMOUT (avant : /v7, gardé en lecture seule)
// 11.5 : compte public commun aux jeux de la plateforme (pseudo, code ami, profil, amis, demandes) : dossier /socle (dépôt SOCLE_JEUX).
// Un chemin qui commence par « / » est absolu (/socle/…, /v7/…) ; sinon il est sous /smout. On n'écrit hors de /smout que sous /socle.
// 11.6 : /v7 (ancien dossier de SMOUT, copié dans /smout) est en lecture seule : ses anciens comptes publics servent à la reprise (V7).
const SOCLE = "/socle/", V7 = "/v7/";
// 11.8 : adresses du projet Firebase, jeton et session : ceux du socle (Socle.FB ; les tests visent le faux serveur avec ?test=1&fb=…)
// Session de SMOUT d'avant la 11.8 (connexion et pseudo dans smout_config) : importée une fois dans la session du socle, puis retirée.
{
  const CHAMPS = ["auth_refresh", "compte_email", "pseudo", "pseudo_reserve", "compte_sync", "compte_expire"];
  let c = {}; try { c = JSON.parse(localStorage.getItem("smout_config")) || {}; } catch (e) {}
  if (CHAMPS.some(k => k in c)) {
    const autre = Socle.session.lireAutre("smout_config");
    Socle.session.importer(autre, { ecraserAnonyme: !!autre.compte_email });  // une session déjà là (autre jeu) est gardée
    for (const k of CHAMPS) delete c[k]; try { localStorage.setItem("smout_config", JSON.stringify(c)); } catch (e) {}
  }
}
const NOTIFS_URL = "https://smout-notifs.vicdosreis.workers.dev";  // 10.0 : serveur des vraies notifications (serveur/notifs, Cloudflare)
const DELAI_ABANDON_MS = 1800000;  // salon sans signe de vie depuis 30 min : supprimable par n'importe qui (pas de déconnexion pour simple inactivité)
const ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZ";
const THEMES = Object.assign({}, D.themes);
const MODES = [
  ["CLASSIQUE", "Classique", "1 point par mot trouvé"],
  ["BLAST", "Blast", "Les rapides marquent"],
  ["PRECISION", "Précision", "Peu d'essais, + de pts"],
  ["MYSTERE", "Mystère", "1re lettre cachée"],
  ["RUSH", "Rush", "Max de mots avant la fin"],
  ["ELIMINATION", "Élimination", "Le dernier est éliminé"],
  ["CHAINE", "Chaîne", "Les mots s'enchaînent"],
  ["COOP", "Coopératif", "Une grille pour tous"],
  ["PIEGE", "Mot piégé", "Choisis le mot d'un autre"],
];
const RUSHS = ["RUSH", "CHAINE"];
const TEMPS_POSSIBLES = [15, 30, 45, 60, 90, 120, 150, 180, 240, 300, 360, 420, 480, 540, 600];  // pas du réglage du temps (s)
// chaque mode a sa couleur (identique à COULEURS_MODES de page_multi.py) et une règle en une phrase
const COULEURS_MODES = { CLASSIQUE: "#F5B83D", BLAST: "#FF6B6B", PRECISION: "#4CC9F0", MYSTERE: "#A78BFA", RUSH: "#FF8FC7", ELIMINATION: "#FF9F43", CHAINE: "#2DD4BF", COOP: "#7ED957", PIEGE: "#5B7CFA" };
const REGLES_MODES = {
  CLASSIQUE: "Chacun cherche le mot : 1 point par mot trouvé.", BLAST: "Les plus rapides marquent le plus de points à chaque manche.",
  PRECISION: "Moins tu utilises d'essais, plus tu marques.", MYSTERE: "Même la première lettre est cachée.",
  RUSH: "Un maximum de mots avant la fin du temps.", ELIMINATION: "Qui ne trouve pas, ou le plus lent, est éliminé. Le dernier gagne.",
  CHAINE: "Chaque mot commence par la dernière lettre du précédent.", COOP: "Une seule grille pour l'équipe, essais partagés.",
  PIEGE: "Choisis en secret le mot qu'un autre joueur devra deviner. 1 point si tu trouves le tien." };  // modes « un maximum de mots avant la fin du temps »
const NOM_MODE = Object.fromEntries(MODES.map(m => [m[0], m[1]]));
const COULEURS_AVATAR = ["#F5B83D", "#8FB3FF", "#7ED6A8", "#F2A1C5", "#C4A7FF", "#FFB38A", "#7FD8F0", "#D6E58A"];

/* ------------------------------------------------------------------ couleurs (identique à design.py) */
const hexRgb = h => { h = h.replace("#", ""); return [0, 2, 4].map(i => parseInt(h.substr(i, 2), 16)); };
const rgbHex = c => "#" + c.map(v => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, "0")).join("");
function melanger(a, b, t) { try { const x = hexRgb(a), y = hexRgb(b); return rgbHex(x.map((v, i) => v + (y[i] - v) * t)); } catch (e) { return a; } }
function luminance(h) { const [r, g, b] = hexRgb(h); return (0.299 * r + 0.587 * g + 0.114 * b) / 255; }
// 9.22 : lisibilité (WCAG). rapport(a, b) : de 1 (identiques) à 21 ; contraste(fond) : la couleur de texte (claire ou foncée) qui se détache le mieux de ce fond ;
// lisible(couleur, fonds) : la couleur (même teinte) assombrie ou éclaircie juste ce qu'il faut pour se lire sur tous ces fonds (identique à design.py)
function luminanceRel(h) { const f = v => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }; const [r, g, b] = hexRgb(h); return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b); }
function rapport(a, b) { const x = luminanceRel(a), y = luminanceRel(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); }
const contraste = (h, clair = "#ffffff", fonce = "#16130a") => rapport(h, fonce) > rapport(h, clair) ? fonce : clair;
function lisible(c, fonds, mini = 5) {
  const bon = x => fonds.every(f => rapport(x, f) >= mini);
  if (bon(c)) return c;
  const [h, l, s] = rgbToHls(...hexRgb(c).map(v => v / 255)); let meilleur = null, ecart = 9;
  for (const sens of [1, -1]) {
    let ll = l;
    for (let i = 0; i < 50; i++) {
      ll = Math.max(0, Math.min(1, ll + sens * 0.02)); const x = rgbHex(hlsToRgb(h, ll, s).map(v => v * 255));
      if (bon(x)) { if (Math.abs(ll - l) < ecart) { ecart = Math.abs(ll - l); meilleur = x; } break; }
      if (ll <= 0 || ll >= 1) break;
    }
  }
  if (meilleur) return meilleur;
  return fonds.reduce((acc, f) => acc + luminanceRel(f), 0) / fonds.length > 0.3 ? "#000000" : "#ffffff";
}
function rgbToHls(r, g, b) {
  const mx = Math.max(r, g, b), mn = Math.min(r, g, b), l = (mn + mx) / 2;
  if (mn === mx) return [0, l, 0];
  const s = l <= 0.5 ? (mx - mn) / (mx + mn) : (mx - mn) / (2 - mx - mn);
  const rc = (mx - r) / (mx - mn), gc = (mx - g) / (mx - mn), bc = (mx - b) / (mx - mn);
  let h = r === mx ? bc - gc : g === mx ? 2 + rc - bc : 4 + gc - rc;
  h = ((h / 6) % 1 + 1) % 1; return [h, l, s];
}
function hlsToRgb(h, l, s) {
  if (s === 0) return [l, l, l];
  const m2 = l <= 0.5 ? l * (1 + s) : l + s - l * s, m1 = 2 * l - m2;
  const v = hue => { hue = ((hue % 1) + 1) % 1; if (hue < 1 / 6) return m1 + (m2 - m1) * hue * 6; if (hue < 0.5) return m2; if (hue < 2 / 3) return m1 + (m2 - m1) * (2 / 3 - hue) * 6; return m1; };
  return [v(h + 1 / 3), v(h), v(h - 1 / 3)];
}
function eclaircir(h, f) {
  const [r, g, b] = hexRgb(h).map(v => v / 255); let [hh, l, s] = rgbToHls(r, g, b);
  l = Math.max(0, Math.min(1, f < 1 ? l * f : l + (1 - l) * (f - 1)));
  return rgbHex(hlsToRgb(hh, l, s).map(v => v * 255));
}
function calculerPalette(t) {
  const fond = t.bg; let texte = t.txt1 || "#EAF0FF";
  if (Math.abs(luminance(texte) - luminance(fond)) < 0.35) texte = luminance(fond) < 0.5 ? "#EAF0FF" : "#1b1a22";
  const sombre = luminance(fond) < 0.5;
  const p = { fond, texte, panneau: t.panel || melanger(fond, texte, 0.06), tuile: t.tuile || melanger(fond, texte, 0.12),
    vide: t.vide || melanger(fond, texte, 0.035), bordure: t.bordure || melanger(fond, texte, 0.24),
    bien: t.accent1, mal: t.accent2, absent: t.muted || melanger(fond, texte, 0.06), accent: t.btn1 || t.accent2 };
  const t2 = t.txt3;
  p.texte2 = t2 && Math.abs(luminance(t2) - luminance(fond)) > 0.25 ? t2 : melanger(texte, fond, 0.35);
  if (Math.abs(luminance(p.absent) - luminance(fond)) > 0.35) p.absent = melanger(fond, texte, 0.07);
  p.texte_absent = melanger(p.absent, texte, 0.38);
  p.sur_accent = contraste(p.accent); p.sur_bien = contraste(p.bien); p.sur_mal = contraste(p.mal);
  p.danger = sombre ? "#F28B8B" : "#B42318"; p.succes = sombre ? "#4ADE80" : "#15803D";
  p.ombre_bien = eclaircir(p.bien, 0.72); p.ombre_mal = eclaircir(p.mal, 0.72);
  p.survol = melanger(p.panneau, texte, 0.06); p.sombre = sombre;
  p.valider = couleurValider(p); p.sur_valider = contraste(p.valider);
  // 9.22 : variantes « texte » des couleurs du thème (même teinte, juste assez sombre ou claire pour se lire sur le fond, les panneaux et les tuiles)
  const fonds = [p.fond, p.panneau, p.tuile];
  p.texte2 = lisible(p.texte2, fonds, 4.5);
  p.mal_t = lisible(p.mal, fonds); p.bien_t = lisible(p.bien, fonds); p.accent_t = lisible(p.accent, fonds); p.bleu_t = lisible("#4CC9F0", fonds);
  p.texte_absent_t = lisible(p.texte_absent, fonds, 3);
  p.texte_absent = lisible(p.texte_absent, [p.absent, p.vide], 3.2);  // lettre d'une tuile « absent » ou « vide » lisible sur sa tuile
  p.texte = lisible(p.texte, fonds, 4.5); p.danger = lisible(p.danger, fonds, 5.5); p.succes = lisible(p.succes, fonds, 5.5);
  // carte principale : dégradé de « bien » vers un mélange bien / mal, resserré jusqu'à ce que le texte s'y lise partout
  const cl = "#ffffff", fo = "#16130a"; let fin = p.bien, claire = true;
  for (let k = 9; k >= 0; k--) {
    fin = melanger(p.bien, p.mal, k * 0.05); const rc = Math.min(rapport(p.bien, cl), rapport(fin, cl)), rf = Math.min(rapport(p.bien, fo), rapport(fin, fo));
    claire = rc >= rf; if (Math.max(rc, rf) >= 4.5) break;
  }
  p.hero_fin = fin; p.sur_hero = claire ? cl : fo;
  return p;
}
// 9.14 : couleur de la touche « Valider » du clavier, adaptée au thème : la teinte la plus éloignée de celles des lettres bien placées,
// mal placées et absentes, bien visible sur le fond (identique à couleur_valider de design.py)
function couleurValider(p) {
  const evitees = [];
  for (const k of ["bien", "mal", "absent"]) { const [h, l, s] = rgbToHls(...hexRgb(p[k]).map(v => v / 255)); if (s > 0.25 && l > 0.12 && l < 0.92) evitees.push(h * 360); }
  let meilleure = 0, ecart = -1;
  for (let t = 0; t < 360; t += 5) { const d = evitees.length ? Math.min(...evitees.map(e => Math.min(Math.abs(t - e), 360 - Math.abs(t - e)))) : 180; if (d > ecart) { meilleure = t; ecart = d; } }
  return rgbHex(hlsToRgb(meilleure / 360, p.sombre ? 0.6 : 0.42, 0.7).map(v => v * 255));
}
let P = {};
const teinteLisible = c => /^#[0-9a-fA-F]{6}$/.test(c || "") ? lisible(c, [P.fond, P.panneau, P.tuile]) : /^var\(--(mal|bien|accent)\)$/.test(c || "") ? c.replace(")", "-t)") : c;  // une couleur fixe (mode de jeu…) lisible sur le thème actuel
// texte posé sur une couleur de mode (carte sélectionnée) : sombre ou clair selon la couleur réelle, qui peut venir du thème (var(--succes)…)
const surCouleur = c => { const v = { "var(--succes)": P.succes, "var(--mal)": P.mal, "var(--bien)": P.bien, "var(--accent)": P.accent }[c] || c; return /^#[0-9a-fA-F]{6}$/.test(v || "") ? contraste(v, "#ffffff", "#14182a") : "#14182a"; };
const PALETTE_DALTONIEN = ["#F5793A", "#85C0F9"];  // orange = bien placée, bleu = mal placée (identique à design.py)
function appliquerTheme(nom) {
  let t = THEMES[nom];  // 9.14 : plus de mode daltonien
  P = calculerPalette(t); Socle.P = P;  // 11.8 : avatars du panneau du socle
  const r = document.documentElement.style;
  for (const [k, v] of Object.entries(P)) if (typeof v === "string") r.setProperty("--" + k.replace(/_/g, "-"), v);
  document.querySelector('meta[name="theme-color"]')?.setAttribute("content", P.fond);
}
// Thème de chaque joueur : ses couleurs sont publiées avec son pseudo (players/<uid>/theme) et dessinent SA grille chez les autres (identique à CLES_THEME de page_multi.py)
const CLES_THEME = { f: "fond", v: "vide", t: "tuile", b: "bien", m: "mal", a: "absent", x: "texte", y: "texte_absent", s: "sur_bien", u: "sur_mal", c: "accent" };  // c (9.16) : couleur principale du thème, autour du nom dans le salon
const palettePublique = () => Object.fromEntries(Object.entries(CLES_THEME).filter(([, v]) => typeof P[v] === "string").map(([k, v]) => [k, P[v]]));
const nomTheme = n => D.noms_themes[n] || (n === n.toUpperCase() ? n.charAt(0) + n.slice(1).toLowerCase() : n);
const espacer = t => t.toUpperCase();
const nombre = n => Math.trunc(n).toString().replace(/\B(?=(\d{3})+(?!\d))/g, " ");
const mmss = v => `${String(Math.floor(v / 60)).padStart(2, "0")}:${String(Math.floor(v % 60)).padStart(2, "0")}`;
const capitaliser = s => s ? s.charAt(0).toUpperCase() + s.slice(1).toLowerCase() : s;

/* ------------------------------------------------------------------ configuration (équivalent de config.json) */
const CLE_CONFIG = "smout_config";
const lireConfig = () => { try { return JSON.parse(localStorage.getItem(CLE_CONFIG)) || {}; } catch (e) { return {}; } };
const MEMOIRE = (() => { try { localStorage.setItem("smout_essai", "1"); localStorage.removeItem("smout_essai"); return true; } catch (e) { return false; } })();  // l'appareil enregistre (faux : stockage bloqué par le navigateur)
const APRES_MAJ_CONFIG = [];  // fonctions appelées avec les clés modifiées (Compte : envoi de l'avancement au compte)
function majConfig(v) { const c = Object.assign(lireConfig(), v); try { localStorage.setItem(CLE_CONFIG, JSON.stringify(c)); } catch (e) {} for (const f of APRES_MAJ_CONFIG) { try { f(Object.keys(v)); } catch (e) {} } return c; }
const aujourdhui = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; };
const hier = () => { const d = new Date(); d.setDate(d.getDate() - 1); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; };
// 10.5 : série d'un autre joueur lue dans la base : elle ne vaut que si son dernier mot du jour gagné date d'aujourd'hui ou d'hier
// (sinon la flamme restait affichée chez ceux qui ne jouent plus). Anciennes lignes sans « gagne » : date de la dernière mise à jour.
const dateDe = t => { const d = new Date(t); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; };
function serieEnCours(v) {
  const n = Number((v || {}).actuelle) || 0; if (n <= 0) return 0;
  const d = typeof v.gagne === "string" ? v.gagne : typeof v.maj === "number" ? dateDe(v.maj) : "";
  return [aujourdhui(), hier()].includes(d) ? n : 0;
}
function serieMotDuJour() {
  const c = lireConfig(); const joue = c.last_mdj === aujourdhui();
  let serie = c.mdj_serie || 0;
  if (!c.mdj_dernier_gagne || ![aujourdhui(), hier()].includes(c.mdj_dernier_gagne)) serie = 0;
  return [serie, joue];
}
// 11.12 : jour = jour du mot joué (un mot du jour commencé avant minuit et fini après compte pour son jour, pas pour le lendemain)
const veilleDe = j => { const d = new Date(j + "T12:00:00"); d.setDate(d.getDate() - 1); return dateIso(d); };
function enregistrerResultatMdj(victoire, jour = aujourdhui()) {
  const c = lireConfig();
  if (victoire) majConfig({ mdj_serie: c.mdj_dernier_gagne === veilleDe(jour) ? (c.mdj_serie || 0) + 1 : 1, mdj_dernier_gagne: jour });
  else majConfig({ mdj_serie: 0 });
}
function configSolo() {
  const c = lireConfig();
  return { nb_essais: c.nb_essais ?? 6, nb_lettres_min: c.nb_lettres_min ?? 6, nb_lettres_max: c.nb_lettres_max ?? 10, last_mdj: c.last_mdj || "", difficile: !!c.difficile };
}

/* 11.30 : Marathon : une seule règle pour tout le monde (demandé par Victor), les Paramètres ne servent plus qu'à la partie normale.
   Un score fait avec d'autres réglages ne compte plus (appareil, compte, classement), sauf l'ancien réglage par défaut : 6 essais, 6 à 10 lettres. */
const REGLE_MARATHON = { essais: 7, lmin: 6, lmax: 10, difficile: false };
const marathonConforme = d => !!d && [6, 7].includes(Number(d.essais)) && Number(d.lmin) === 6 && Number(d.lmax) === 10 && !d.difficile;
function sansAncienMarathon(st) {  // stats sans le record fait avec d'autres réglages (les parties jouées restent comptées)
  const m = st && st.marathon; if (!m || !(m.meilleur_points > 0) || marathonConforme(m.meilleur_detail)) return st;
  const { meilleur_detail, ...reste } = m; return Object.assign({}, st, { marathon: Object.assign(reste, { meilleur_points: 0, record: 0, record_score: 0 }) });
}

/* ------------------------------------------------------------------ mots */
const sommeil = ms => new Promise(r => setTimeout(r, ms));
const MOTS = { liste: [], banque: new Set(), multiListe: [], multiBanque: new Set(), pret: null,
  // 11.27 : un fichier raté (réseau, page d'erreur) est redemandé, 3 essais ; après un échec complet, le prochain appel recommence
  // (avant : un seul essai au lancement ; raté, plus aucune partie ne s'ouvrait, sans message, jusqu'au rechargement)
  charger() { return this.pret ||= this.lire().catch(e => { this.pret = null; throw e; }); },
  async lire() {
    const lire = async f => {
      for (let n = 1; ; n++) {
        try {
          const r = await fetch("fichiers/" + f); if (!r.ok) throw new Error(`${f} : ${r.status}`);
          const l = (await r.text()).split(/\r?\n/).map(l => l.trim().toUpperCase()).filter(Boolean); if (l.length < 1000) throw new Error(`${f} : ${l.length} lignes`);
          return l;
        } catch (e) { if (n === 3) throw e; await sommeil(600 * n); }
      }
    };
    const [liste, banque] = await Promise.all([lire("mots_trouver.txt"), lire("banque_mots.txt")]);
    this.liste = liste; this.banque = new Set(banque);
    this.multiListe = liste.filter(m => m.length >= 4);
    this.multiBanque = new Set([...this.multiListe, ...banque.filter(m => m.length >= 4)]);
  },
};
MOTS.charger().catch(() => {});
async function sha256hex(t) {
  const b = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(t));
  return [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, "0")).join("");
}
/* Identique à design.mot_graine : même mot sur PC et sur le web */
async function motGraine(listeTriee, graine, index = 0) {
  const h = (await sha256hex(`${graine}:${index}`)).slice(0, 12);
  return listeTriee[parseInt(h, 16) % listeTriee.length];
}
const trier = l => [...l].sort((a, b) => a < b ? -1 : a > b ? 1 : 0);
/* Mode Chaîne : chaque mot commence par la dernière lettre du précédent (identique à design.mots_chaine) */
async function motsChaine(listeTriee, graine, n = 100) {
  const initiales = new Set(listeTriee.map(m => m[0]));
  let jouables = listeTriee.filter(m => initiales.has(m[m.length - 1])); if (!jouables.length) jouables = listeTriee;
  const parLettre = {}; for (const m of jouables) (parLettre[m[0]] ||= []).push(m);
  const mots = [await motGraine(jouables, graine, 0)];
  for (let i = 1; i < n; i++) mots.push(await motGraine(parLettre[mots[i - 1][mots[i - 1].length - 1]] || jouables, graine, i));
  return mots;
}
/* 9.18 : réglages d'une partie reçus du salon ; les clés propres à une partie (éliminés, Mot piégé) absentes sont oubliées,
   sinon un joueur éliminé dans une partie le restait dans toutes les suivantes (même calcul que adopter_reglages de page_multi.py) */
function adopterReglages(s) {
  for (const k of Object.keys(M.reglages)) if ((k === "elimines" || k.startsWith("piege_")) && !(k in s)) delete M.reglages[k];
  Object.assign(M.reglages, s);
}
/* Élimination (identique à calcul_elimination de page_multi.py) */
function calculElimination(d, manche) {
  const p = d.players || {}, s = d.settings || {}, deja = new Set(s.elimines || []);
  const vivants = Object.keys(p).filter(x => !deja.has(x)).sort();
  const rw = d.round_wins || {}, r = (!Array.isArray(rw) && rw[`r${manche}`]) || {};
  const trouves = Object.fromEntries(Object.entries(r).filter(([pid, t]) => vivants.includes(pid) && typeof t === "number"));
  const nb = Object.keys(trouves).length; let elim;
  if (!nb || vivants.length <= 1) elim = [];
  else if (nb < vivants.length) elim = vivants.filter(x => !(x in trouves));
  else elim = [Object.keys(trouves).sort((a, b) => trouves[b] - trouves[a] || (a < b ? 1 : -1))[0]];
  return [elim, vivants.filter(x => !elim.includes(x))];
}
/* Coopératif : propositions de tous les joueurs dans l'ordre d'arrivée sur le serveur (identique à fusion_coop) */
function fusionCoop(md, essais) {
  const tout = [];
  for (const [pid, lignes] of Object.entries(md || {})) {
    const items = Array.isArray(lignes) ? lignes.map((v, i) => [i, v]) : Object.entries(lignes || {});
    for (const [k, v] of items) if (v && typeof v === "object" && v.c) tout.push([typeof v.t === "number" ? v.t : 9e15, pid, Number(k), v]);
  }
  tout.sort((a, b) => a[0] - b[0] || (a[1] < b[1] ? -1 : a[1] > b[1] ? 1 : 0) || a[2] - b[2]);
  return tout.slice(0, essais);
}

/* joueur qui reprend le rôle d'hôte : le premier arrivé dans le salon (heure « arrivee »), hors « exclu » ; même calcul que successeur() de page_multi.py */
function successeur(joueurs, exclu = null, actifs = null) {
  const c = (actifs || Object.keys(joueurs)).filter(p => p !== exclu && p in joueurs);
  if (!c.length) return null;
  const cle = p => ((joueurs[p] || {}).arrivee || 9e15);
  return c.sort((a, b) => cle(a) - cle(b) || (a < b ? -1 : a > b ? 1 : 0))[0];
}
/* adversaires (mini-grilles) : [colonnes, taille de case, dense] qui remplissent au mieux la zone larg x haut (px) ; même calcul que disposition_adv de page_multi.py
   (dense : nom et score au-dessus de la grille, à partir de 3 adversaires si cela permet des cases plus grandes) */
function dispositionAdv(nb, essais, longueur, larg, haut, plafondMax = 0, denses = nb >= 3 ? [false, true] : [false]) {  // plafondMax : cases plus grandes permises (vue spectateur, 9.1) ; denses : présentations permises
  if (nb <= 0) return [1, 14, false];
  const plafond = plafondMax || { 1: 30, 2: 24 }[nb] || 20; let meilleur = null;
  for (const dense of denses) for (let cols = 1; cols <= Math.min(nb, 4); cols++) {
    const rangs = Math.ceil(nb / cols);
    for (let t = plafond; t > 5; t--) {
      const lb = longueur * (t + 3) + (dense ? 8 : 124), hb = Math.max(essais * (t + 3) + (dense ? 52 : 0), 66);
      if (cols * lb + (cols - 1) * 18 <= larg && rangs * hb + (rangs - 1) * 14 <= haut) { if (!meilleur || t > meilleur[1]) meilleur = [cols, t, dense]; break; }
    }
  }
  return meilleur || [Math.min(nb, 2), 6, nb >= 3];
}

// Téléphone (8.18) : les mini-grilles des adversaires en haut de l'écran, jusqu'à 4 par ligne, dans larg × haut.
function dispositionAdvTel(nb, essais, longueur, larg, haut, plafondMax = 0) {  // plafondMax : Mot piégé (9.4), cases plus grandes pour lire les lettres
  if (nb <= 0) return [1, 8, true];
  const cols = nb <= 3 ? nb : 4, rangs = Math.ceil(nb / cols), plafond = plafondMax || { 1: 12, 2: 11, 3: 10 }[nb] || 8;
  const parLarg = Math.floor(((larg - (cols - 1) * 8) / cols - 10) / longueur) - 3;   // case + écart (3 px) ; 10 = marge du cadre
  const parHaut = Math.floor((haut - rangs * 30 - (rangs - 1) * 6) / rangs / essais) - 3;  // 30 = nom + score, marges
  return [cols, Math.max(4, Math.min(plafond, parLarg, parHaut)), true];
}

/* Mot piégé (identique aux fonctions piege_* de page_multi.py) */
const PIEGE_FIN_INFINIE = 32503680000000;  // fin du choix (ms, an 3000) tant que l'hôte ne l'a pas fixée : on choisit sans limite de temps
// {cible: choisisseur} pour la manche : ordre circulaire tiré au lancement, décalage différent à chaque manche
function piegePaires(ordre, joueurs, manche) {
  ordre = ordre || []; joueurs = [...joueurs];
  const part = ordre.filter(u => joueurs.includes(u)).concat(joueurs.filter(u => !ordre.includes(u)).sort());
  const n = part.length; if (n < 2) return {};
  const d = 1 + (Number(manche) - 1) % (n - 1), r = {};
  for (let i = 0; i < n; i++) r[part[i]] = part[((i - d) % n + n) % n];
  return r;
}
// réglages d'une manche (écrits par l'hôte) : paires tirées au hasard à chaque manche (en évitant celles de la manche précédente quand c'est possible),
// identifiant de manche, fin du choix (infinie : l'hôte la fixe quand tous ont choisi, ou en forçant). Les paires sont écrites dans le salon : tout le monde les lit.
function piegeReglages(ordre, joueurs, manche, graine, debut, precedent) {
  joueurs = [...joueurs]; ordre = ordre || [];
  const part = ordre.filter(u => joueurs.includes(u)).concat(joueurs.filter(u => !ordre.includes(u)).sort());
  let mel = part, paires = {};
  for (let essai = 0; essai < 30 && part.length > 1; essai++) {
    mel = [...part]; for (let i = mel.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [mel[i], mel[j]] = [mel[j], mel[i]]; }
    paires = piegePaires(mel, joueurs, 1);
    if (!precedent || part.length < 3 || Object.entries(paires).every(([c, ch]) => precedent[c] !== ch)) break;
  }
  return { piege_ordre: [...mel], piege_de: paires, piege_id: `p${graine}`, piege_fin_choix: PIEGE_FIN_INFINIE };
}
// [points du devineur, points du choisisseur] : k = essai gagnant (1…), 0 si le mot n'est pas trouvé
function piegePointsPaire(essaisMax, k) { return [k > 0 ? 1 : 0, 0]; }  // 1 point à celui qui trouve son mot, 0 sinon ; le choisisseur ne marque rien
// total d'un joueur sur toutes les manches, recalculé à partir du récapitulatif
function piegePoints(recap, uid, essaisMax) {
  let total = 0;
  for (const r of Object.values(recap || {})) {
    if (!r || typeof r !== "object") continue;
    for (const [cible, x] of Object.entries(r)) {
      if (!x || typeof x !== "object") continue;
      const [dev, cho] = piegePointsPaire(Number(essaisMax), Number(x.essais) || 0);
      if (cible === uid) total += dev;
      if (x.de === uid && !x.auto) total += cho;
    }
  }
  return total;
}
// paires d'une manche : { de, pour, mot, essais, auto, annulee } (identique à piege_recap_entrees de page_multi.py)
function piegeRecapEntrees(recapManche, deMap, noms) {
  recapManche = recapManche || {};
  if (!deMap) deMap = Object.fromEntries(Object.entries(recapManche).filter(([, x]) => x && typeof x === "object").map(([c, x]) => [c, x.de]));
  const nom = u => noms[u] || "?";
  return Object.entries(deMap).sort((a, b) => { const x = noms[a[1]] || "", y = noms[b[1]] || ""; return x < y ? -1 : x > y ? 1 : 0; }).map(([cible, cho]) => {
    const x = recapManche[cible], e = { de: capitaliser(nom(cho)), pour: capitaliser(nom(cible)) };
    if (!x || typeof x !== "object") return Object.assign(e, { annulee: true });
    return Object.assign(e, { mot: String(x.mot ?? "?"), essais: Number(x.essais) || 0, auto: !!x.auto });
  });
}
// lignes « Alice → Bob : MOT · trouvé en 3 » d'une manche (fin de manche)
function piegeLignesRecap(recapManche, deMap, noms) {
  return piegeRecapEntrees(recapManche, deMap, noms).map(e => e.annulee ? `${e.de} → ${e.pour} : paire annulée`
    : `${e.de} → ${e.pour} : ${e.mot} · ${e.essais ? `trouvé en ${e.essais}` : "pas trouvé"}` + (e.auto ? " (mot au hasard)" : ""));
}
// 9.0 : récapitulatif d'une manche (modes hors Rush/Chaîne/Mot piégé), écrit par l'hôte quand il passe à la suite :
// { mot, res: { uid: essais du premier essai gagnant, 0 = pas trouvé } } (identique à recap_manche_calc de page_multi.py)
function recapMancheCalc(d, mode, mot) {
  const md = d.match_data || {}, res = {};
  for (const pid of Object.keys(d.players || {})) {
    const rows = md[pid] || {}, cles = Object.keys(rows).map(Number).filter(n => !isNaN(n)).sort((a, b) => a - b);
    const k = cles.find(n => { const c = ((rows[n] || {}).c || []).slice(mode === "MYSTERE" ? 1 : 0); return c.length > 0 && c.every(x => x === "B"); });  // Mystère : case 0 = lettre cachée
    res[pid] = k === undefined ? 0 : k + 1;
  }
  const r = { mot: String(mot || ""), res };
  if (mode === "COOP") {  // 10.3 : qui a proposé le mot gagnant, en combien de propositions de l'équipe
    const lignes = fusionCoop(md, Number((d.settings || {}).essais) || 6), i = lignes.findIndex(([, , , v]) => (v.c || []).length > 0 && v.c.every(x => x === "B"));
    r.coop = { par: i >= 0 ? lignes[i][1] : "", e: i >= 0 ? i + 1 : 0, n: lignes.length };
  }
  return r;
}
// 10.3 : fin de partie du Coopératif : bandeau d'équipe, chiffres, manche par manche (qui a trouvé, en combien d'essais)
function finCoop(dd) {
  const s = dd.settings || {}, p = dd.players || {}, rm = dd.recap_manches || {}, manches = trierManches(rm).map(k => rm[k] || {});
  const n = Number(s.rounds) || manches.length || 1, trouves = manches.filter(r => (r.coop || {}).e > 0).length;
  const parQui = {}; manches.forEach(r => { const q = (r.coop || {}).par; if (q && r.coop.e) parQui[q] = (parQui[q] || 0) + 1; });
  const meilleurs = Object.entries(parQui).sort((a, b) => b[1] - a[1]), meilleur = meilleurs.length && (meilleurs.length === 1 || meilleurs[0][1] > meilleurs[1][1]) ? capitaliser((p[meilleurs[0][0]] || {}).name || "?") : "—";
  const essais = manches.reduce((t, r) => t + ((r.coop || {}).n || 0), 0);
  const ids = Object.keys(p), idx = pid => Math.max(0, ids.indexOf(pid));
  const titre = trouves === n ? "Sans faute !" : trouves ? "Bravo l'équipe !" : "Pas cette fois…";
  const hero = h("div.fin-coop-hero" + (trouves ? "" : ".rate"), {}, h("div.ico", {}, trouves ? "🏆" : "🤝"), h("div.titre.t", {}, titre),
    h("div.chiffres.sc", {}, `${trouves} / ${n}`), h("div.st", {}, trouves > 1 ? "mots trouvés ensemble" : "mot trouvé ensemble"),
    h("div.ligne.av", {}, ids.map(pid => avatar((p[pid] || {}).name || "?", 38, idx(pid)))));
  const stats = h("div.stats.fin-coop-stats", {}, stat("Essais", String(essais), null, 28), stat("Joueurs", String(ids.length), null, 28), stat("Meilleur", meilleur, null, 24));
  const liste = h("div.rg-carte.fin-coop-manches", {}, manches.map((r, k) => { const c = r.coop || {}, qui = c.par && p[c.par];
    return h("div.rg-l", {}, h("div.caps", {}, `Manche ${k + 1}`), r.mot ? motEnCases(r.mot, c.e ? "bien" : "", 26) : null,
      h("div.qui", {}, c.e && qui ? [avatar(qui.name || "?", 24, idx(c.par)), h("span", {}, `${capitaliser(qui.name || "?")} · ${c.e} essai${c.e > 1 ? "s" : ""}`)] : h("span.t2", {}, "Pas trouvé"))); }));
  return h("div.rg.fin-coop", {}, hero, stats, manches.length ? liste : null);
}
const trierManches = o => Object.keys(o || {}).filter(k => /^r\d+$/.test(k)).sort((a, b) => parseInt(a.slice(1)) - parseInt(b.slice(1)));
const motEnCases = (mot, etat, t = 22) => { const m = h("div.mot"); for (const ch of String(mot)) { const x = tuile(t, true); x.maj(ch, etat); m.append(x); } return m; };
// récapitulatif de fin de partie (tous les modes) : un bandeau par manche, défilant si la liste est longue
function recapBloc(dd) {
  const s = dd.settings || {}, mode = s.game_mode || "CLASSIQUE", noms = Object.fromEntries(Object.entries(dd.players || {}).map(([pid, v]) => [pid, v.name || "?"]));
  if (mode === "PIEGE") return Object.keys(dd.piege_recap || {}).length ? piegeRecapBloc(dd.piege_recap, noms) : null;
  if (RUSHS.includes(mode)) {  // les mots de chaque manche
    const rc = dd.rush_recap || {}, b = h("div.recap-piege.recap-mots");
    const ent = Array.isArray(rc) ? rc.map((w, i) => [`r${i}`, w]) : trierManches(rc).map(k => [k, rc[k]]);
    for (const [k, w] of ent) if (Array.isArray(w) && w.length) b.append(h("div.manche", {}, `Manche ${k.slice(1)}`), h("div.mots", {}, w.map(m => motEnCases(m, "bien", 20))));
    return b.children.length ? b : null;
  }
  const rm = dd.recap_manches || {}, b = h("div.recap-piege.recap-joueurs");
  for (const k of trierManches(rm)) {
    const r = rm[k] || {}, res = r.res || {}, trouve = Object.values(res).some(n => n > 0);
    b.append(h("div.manche.avec-mot", {}, h("span", {}, `Manche ${k.slice(1)}`), r.mot ? motEnCases(r.mot, trouve ? "bien" : "", 20) : null));
    for (const pid of Object.keys(res).sort((a, c) => (res[a] || 99) - (res[c] || 99) || String(noms[a]).localeCompare(String(noms[c]))))
      b.append(h("div.qui", {}, capitaliser(noms[pid] || "?")), h("div.res" + (res[pid] ? ".ok" : ".ko"), {}, res[pid] ? `trouvé en ${res[pid]}` : "pas trouvé"));
  }
  return b.children.length ? b : null;
}
// 9.0 : récapitulatif de fin de partie du Mot piégé, manche par manche : « Alice → Bob », le mot en cases, le résultat
function piegeRecapBloc(rec, noms) {
  const b = h("div.recap-piege");
  for (const k of Object.keys(rec || {}).sort((a, c) => (parseInt(a.slice(1)) || 0) - (parseInt(c.slice(1)) || 0))) {
    const lignes = piegeRecapEntrees(rec[k], null, noms); if (!lignes.length) continue;
    b.append(h("div.manche", {}, `Manche ${k.slice(1)}`));
    for (const e of lignes) {
      const mot = h("div.mot");
      if (!e.annulee) for (const ch of e.mot) { const t = tuile(22, true); t.maj(ch, e.essais ? "bien" : ""); mot.append(t); }  // trouvé : cases « bien placé » ; raté : cases neutres
      b.append(h("div.paire", {}, h("div.qui", {}, h("span", {}, e.de), h("span.fl", {}, "→"), h("span", {}, e.pour)), mot,
        h("div.res" + (e.annulee ? "" : e.essais ? ".ok" : ".ko"), {}, e.annulee ? "annulée" : e.essais ? `trouvé en ${e.essais}` : "pas trouvé", e.auto ? h("span.auto", {}, "au hasard") : null)));
    }
  }
  return b;
}

/* ------------------------------------------------------------------ DOM */
function h(tag, attrs, ...enfants) {
  const [nom, ...classes] = tag.split(".");
  const e = document.createElement(nom || "div");
  if (classes.length) e.className = classes.join(" ");
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v === undefined || v === null || v === false) continue;
    if (k.startsWith("on")) e.addEventListener(k.slice(2), v);
    else if (k === "style" && typeof v === "object") { for (const [sk, sv] of Object.entries(v)) { if (sv === null || sv === undefined) continue; if (sk.startsWith("--")) e.style.setProperty(sk, sv); else e.style[sk] = sv; } }
    else if (k === "class") e.className += " " + v;
    else if (k === "html") e.innerHTML = v;
    else e.setAttribute(k, v === true ? "" : v);
  }
  for (const c of enfants.flat()) if (c !== null && c !== undefined && c !== false) e.append(c.nodeType ? c : document.createTextNode(c));
  return e;
}
const APP = () => document.getElementById("app");
// 11.9 : nettoyages d'écran rangés dans la liste du socle : ses écrans (salon, multijoueur) les lancent aussi en remplaçant un écran de SMOUT
const nettoyageEcran = { push: f => Socle.dom.ajouterNettoyage(f) };
/* 11.18 : page à retrouver après un rechargement (F5, tirer vers le bas sur téléphone). À la sortie de la page on note où l'on était
   (sessionStorage : survit au rechargement, pas à la fermeture de l'onglet) ; au démarrage on y retourne si c'était il y a moins de 5 minutes.
   Partie normale (11.34), mot du jour et Marathon reprennent leur partie sauvegardée (temps compris), le multijoueur rejoint son salon par « Reprendre ». */
let pageActuelle = null;
const noterPage = p => { pageActuelle = p; };
addEventListener("pagehide", () => { try { sessionStorage.setItem("smout_page", JSON.stringify({ p: M.lobby && !M.spectateur ? "multi" : pageActuelle, t: Date.now() })); } catch (e) {} });
let pageARestaurer = null;  // lu une fois au démarrage : si une page est à retrouver, l'accueil n'est pas dessiné d'abord (sinon il apparaît une fraction de seconde)
{ let x = null; try { x = JSON.parse(sessionStorage.getItem("smout_page") || "null"); sessionStorage.removeItem("smout_page"); } catch (e) {}
  if (x && x.p && Date.now() - x.t <= 300000 && !/[?&](ouvrir|salon)=/.test(location.search)) pageARestaurer = x; }
function restaurerPage() {
  const x = pageARestaurer; if (!x) return;
  const pages = { menuSolo, statistiques, parametres, reglages, themes, mdj: () => solo("mdj"), marathon: () => solo("marathon"), libre: () => solo("libre"),
    multi: () => { multiAccueil(); setTimeout(() => { const b = document.querySelector(".reprise button"); if (b) b.click(); }, 600); } };
  try { if (pages[x.p]) pages[x.p](); else accueil(); } catch (e) { accueil(); }
}
let rafraichir = null;  // 11.15 : écran (accueil, menu Solo) redessiné au retour sur le jeu pour remettre les classements à jour
let enAccueil = false, enJeu = false;  // enAccueil : le retour du téléphone y quitte la page ; enJeu : partie en cours (le retour demande confirmation)
// 11.27 : endroit où est le joueur : sur un réseau lent, une partie ou une fiche demandée ne s'ouvre plus s'il est parti ailleurs entre-temps
const endroit = () => JSON.stringify([enAccueil, enJeu, pageActuelle, M.lobby || ""]);
function ecran(...enfants) {
  Socle.dom.ecran();  // 11.8 : ferme aussi les fenêtres du socle (panneau Profil / Amis, Mon compte) ; 11.9 : lance les nettoyages
  enAccueil = false; enJeu = false;
  document.onkeydown = null;
  const a = APP(); a.innerHTML = ""; const p = h("div.page", {}, ...enfants); a.append(p); window.scrollTo(0, 0); return p;
}
const SVG = {
  retour: '<path d="M14 6l-6 6 6 6"/>',
  aide: '<circle cx="12" cy="12" r="10"/><path d="M9.5 9a2.5 2.5 0 1 1 3.5 2.3c-.7.3-1 .8-1 1.5v.7"/><circle cx="12" cy="17.2" r=".6" fill="currentColor"/>',
  palette: '<circle cx="12" cy="12" r="10"/><circle cx="7.5" cy="10.5" r="1.4" fill="currentColor"/><circle cx="12" cy="7" r="1.4" fill="currentColor"/><circle cx="16.5" cy="10.5" r="1.4" fill="currentColor"/><circle cx="15" cy="16" r="2.2"/>',
  reglages: '<circle cx="12" cy="12" r="3.5"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3M4.9 4.9l2.1 2.1M17 17l2.1 2.1M4.9 19.1L7 17M17 7l2.1-2.1"/>',
  copier: '<rect x="9" y="9" width="12" height="12" rx="3"/><path d="M5 15V5a2 2 0 0 1 2-2h8"/>',
  rafraichir: '<path d="M20 12a8 8 0 1 1-2.3-5.7"/><path d="M20 4v5h-5"/>',
  plus: '<path d="M12 5v14M5 12h14"/>', moins: '<path d="M5 12h14"/>',
  engrenage: '<circle cx="12" cy="12" r="3.2"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/>', jouer: '<path d="M8 5l11 7-11 7z"/>', infini: '<path d="M5 12c0-2.5 1.8-4 3.8-4 3.5 0 3.5 8 7.2 8 2 0 3-1.7 3-4s-1-4-3-4c-3.7 0-3.7 8-7.2 8-2 0-3.8-1.5-3.8-4z"/>',
  chevron: '<path d="M9 6l6 6-6 6"/>', bas: '<path d="M6 9l6 6 6-6"/>', drapeau: '<path d="M5 21V4"/><path d="M5 4h12l-2.5 4L17 12H5"/>', check: '<path d="M5 12l5 5 9-10"/>', deconnexion: '<path d="M10 4H6a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h4"/><path d="M15 16l4-4-4-4"/><path d="M19 12H9"/>',
  couronne: '<path d="M3 18h18l-2-10-5 5-2-7-2 7-5-5z"/>',
  cloche: '<path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9"/><path d="M10.3 21a1.9 1.9 0 0 0 3.4 0"/>', fermer: '<path d="M6 6l12 12M18 6L6 18"/>',
  amis: '<circle cx="9" cy="8" r="3.2"/><path d="M3 20c0-3.3 2.7-6 6-6s6 2.7 6 6"/><circle cx="17" cy="9" r="2.5"/><path d="M16 14.2c2.8.3 5 2.7 5 5.8"/>',
  salon: '<path d="M9 14L4 9l5-5"/><path d="M4 9h10.5a5.5 5.5 0 0 1 0 11H11"/>',  // flèche de retour (bouton « Lobby »)
  stats: '<path d="M6 20v-7M12 20V6M18 20v-10"/>',
  entrer: '<path d="M14 4h4a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-4"/><path d="M4 12h11M11 8l4 4-4 4"/>', oeil: '<path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>',
  // 10.0 : icônes des pages de réglages (mêmes dessins dans design.py, ICONES_REGLAGES)
  enveloppe: '<rect x="3" y="5" width="18" height="14" rx="2.5"/><path d="M4 7l8 6 8-6"/>', horloge: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  ami_ok: '<circle cx="9" cy="8" r="3.5"/><path d="M3 20c.6-3.4 3-5.5 6-5.5 1.6 0 3 .5 4 1.3"/><path d="M15 18l2.2 2.2L22 15.5"/>',
  calendrier: '<rect x="3.5" y="5" width="17" height="15" rx="2.5"/><path d="M3.5 10h17M8 3v4M16 3v4M9.5 15l2 2 3.5-3.5"/>',
  lignes: '<rect x="4" y="4" width="16" height="4" rx="1.2"/><rect x="4" y="10" width="16" height="4" rx="1.2"/><rect x="4" y="16" width="16" height="4" rx="1.2"/>',
  regle: '<path d="M3 16.5L16.5 3 21 7.5 7.5 21z"/><path d="M7 12.5l2 2M10 9.5l2 2M13 6.5l2 2"/>', eclair: '<path d="M13 2L4.5 13.5H11L10 22l8.5-11.5H12z"/>',
  crayon: '<path d="M4 20h4L19 9l-4-4L4 16z M14 6l4 4"/>',
  cadenas: '<rect x="5" y="11" width="14" height="10" rx="2.5" fill="currentColor"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>',
};
const svg = (nom, taille) => `<svg viewBox="0 0 24 24"${taille ? ` style="width:${taille}px;height:${taille}px"` : ""}>${SVG[nom]}</svg>`;
const icone = (nom, onclick, cadre = false, titre = "") => h("button.icone" + (cadre ? ".cadre" : ""), { onclick, html: svg(nom), "aria-label": titre || nom, title: titre });
function bouton(texte, onclick, opts = {}) {
  const b = h("button.btn" + (opts.variante ? "." + opts.variante : "") + (opts.grand ? ".grand" : ""), { onclick: e => { if (!b.disabled) onclick(e); }, style: { width: opts.largeur ? opts.largeur + "px" : null, height: opts.hauteur ? opts.hauteur + "px" : null, maxWidth: "100%" } }, texte);
  return b;
}
function tuile(taille, mini = false) {
  const t = h("div.tuile" + (mini ? ".mini" : ""), { style: { "--t": taille + "px" } });
  t.etat = ""; t.lettre = "";
  t.maj = (lettre, etat, curseur = false) => {
    if (lettre !== undefined && lettre !== t.lettre) { t.lettre = lettre; t.textContent = mini && taille < 9 ? "" : lettre; }  // (taille : la taille actuelle, voir t.taille)
    if (etat !== undefined) { t.etat = etat; }
    const cls = "tuile" + (mini ? " mini" : "") + (t.etat ? " " + t.etat : (t.lettre ? " saisie" : "")) + (curseur ? " curseur" : "");
    if (t.className !== cls) t.className = cls;
  };
  t.taille = n => { t.style.setProperty("--t", n + "px"); const avant = taille; taille = n; if ((avant < 9) !== (n < 9) && mini) t.textContent = taille < 9 ? "" : t.lettre; };  // 9.3 : agrandie → lettre affichée
  return t;
}
function grille(lignes, colonnes, taille, mini = false) {
  const g = h("div.grille" + (mini ? ".mini" : ""), { style: { gridTemplateColumns: `repeat(${colonnes}, auto)` } });
  const cases = [];
  for (let r = 0; r < lignes; r++) { const l = []; for (let c = 0; c < colonnes; c++) { const t = tuile(taille, mini); g.append(t); l.push(t); } cases.push(l); }
  g.cases = cases; return g;
}
function logo(taille = 88, ecart = 14) {
  const etats = ["mal", "mal", "mal", "bien", "mal"];  // comme MOTUS : U bien placé, le reste mal placé
  return h("div.logo", { style: { gap: ecart + "px" } }, [..."SMOUT"].map((ch, i) => { const t = tuile(taille); t.maj(ch, etats[i]); t.style.boxShadow = "none"; return t; }));
}
// 9.16 : couleurs des avatars tirées du thème (6 teintes, la 1re = couleur principale du thème) ; identique à couleur_avatar de design.py
function couleurAvatar(index) {
  if (!P.accent) return COULEURS_AVATAR[index % 6];
  return [P.accent, P.bien, P.valider, melanger(P.mal, P.texte, 0.35), melanger(P.bien, P.fond, 0.35), melanger(P.valider, P.texte, 0.4)][((index % 6) + 6) % 6];
}
function avatar(nom, taille = 44, index = 0, onclick = null) {
  const c = couleurAvatar(index);
  return h("div.avatar", { onclick, style: { width: taille + "px", height: taille + "px", background: c, color: contraste(c), cursor: onclick ? "pointer" : null, fontSize: Math.round(taille * 0.42) + "px" } }, (nom || "?").charAt(0).toUpperCase());
}
// 9.6 : la barre Temps / Score / Essai / Total tient toujours sur une ligne : les chiffres rétrécissent si elle est trop large
function ajusterStats(barre) {
  if (!barre || !barre.classList.contains("stats") || !barre.isConnected) return;
  barre.style.setProperty("--k", "1"); barre.style.gap = "";
  const dispo = Math.min(barre.parentElement.clientWidth || innerWidth, innerWidth) - 16, vus = [...barre.children].filter(e => e.offsetWidth); if (!vus.length) return;
  // 11.27 : vraie largeur, du premier au dernier (barre centrée : scrollWidth ignorait ce qui dépassait à gauche, elle rétrécissait trop peu et restait coupée des deux côtés dans un long Marathon)
  const large = () => vus[vus.length - 1].getBoundingClientRect().right - vus[0].getBoundingClientRect().left;
  if (large() <= dispo) return;
  barre.style.gap = "min(" + getComputedStyle(barre).columnGap + ", 4vw)";
  for (let k = 1, i = 0; i < 8 && k > 0.5 && large() > dispo; i++) { k = Math.max(0.5, Math.floor(k * dispo / large() * 100) / 100); barre.style.setProperty("--k", String(k)); }  // plusieurs passes : les titres ne rétrécissent pas
}
addEventListener("resize", () => document.querySelectorAll(".stats").forEach(ajusterStats));
function stat(titre, valeur, couleur, taille = 44) {
  // taille réduite sur les petits écrans (sinon la ligne Temps / Score / Essai déborde sur téléphone)
  const v = h("span.v", { style: { color: couleur || null, fontSize: `calc(min(${taille}px, ${(taille / 5.2).toFixed(2)}vw) * var(--k, 1))` } }, valeur);
  const s = h("span.s", { style: { fontSize: `calc(min(${Math.round(taille * 0.55)}px, ${(taille * 0.55 / 5.2).toFixed(2)}vw) * var(--k, 1))` } });
  const e = h("div.stat", {}, h("div.caps", {}, titre), h("div", { style: { whiteSpace: "nowrap" } }, v, s));
  e.set = (val, coul, suff) => { const avant = v.textContent.length + s.textContent.length; v.textContent = val; if (coul) v.style.color = coul; if (suff !== undefined) s.textContent = suff;
    if (v.textContent.length + s.textContent.length !== avant) ajusterStats(e.parentElement); };
  setTimeout(() => ajusterStats(e.parentElement), 0);
  return e;
}
function chips(valeurs, valeur, onchange) {
  const e = h("div.chips"); e.valeur = valeur; e.actif = true;
  const bs = valeurs.map(v => h("button.chip", { onclick: () => { if (!e.actif || v === e.valeur) return; e.set(v); onchange && onchange(v); } }, String(v)));
  e.append(...bs);
  e.set = v => { e.valeur = v; bs.forEach((b, i) => b.classList.toggle("sel", valeurs[i] === v)); };
  e.activer = s => { e.actif = s; bs.forEach(b => b.disabled = !s); };
  e.set(valeur); return e;
}
function stepper(mini, maxi, valeur, pas, onchange, fmt = String) {
  const e = h("div.stepper"); e.valeur = valeur; e.actif = true;
  const v = h("span.v");
  const m = icone("moins", () => chg(-1), true), p = icone("plus", () => chg(1), true);
  function chg(s) { if (!e.actif) return; const n = Math.max(mini, Math.min(maxi, e.valeur + s * pas)); if (n !== e.valeur) { e.set(n); onchange && onchange(n); } }
  e.set = n => { e.valeur = n; v.textContent = fmt(n); };
  e.activer = s => { e.actif = s; m.disabled = !s; p.disabled = !s; v.style.color = s ? "" : "var(--texte2)"; };
  e.append(m, v, p); e.set(valeur); return e;
}
function curseur(mini, maxi, valeur, pas, onchange, fmt = String) {
  const inp = h("input", { type: "range", min: mini, max: maxi, step: pas, value: valeur }), v = h("span.val");
  const e = h("div.curseur", {}, inp, v); e.valeur = valeur; e.actif = true;
  const aff = () => { v.textContent = fmt(e.valeur); inp.style.setProperty("--p", `${(e.valeur - mini) / (maxi - mini) * 100}%`); };
  inp.addEventListener("input", () => { e.valeur = +inp.value; aff(); onchange && onchange(e.valeur); });
  e.set = n => { e.valeur = n; inp.value = n; aff(); };
  e.activer = s => { e.actif = s; inp.disabled = !s; };
  aff(); return e;
}
/* valeur suivante (s = +1) ou précédente (s = -1) : dans `valeurs` si donné (ex. temps), sinon de `pas` en `pas` */
function pasSuivant(v, s, mini, maxi, pas = 1, valeurs = null) {
  if (valeurs) { const l = valeurs.filter(x => s > 0 ? x > v : x < v); return l.length ? (s > 0 ? Math.min(...l) : Math.max(...l)) : v; }
  return Math.max(mini, Math.min(maxi, v + s * pas));
}
/* réglage en tuile : libellé, grande valeur, boutons − / + (masqués en lecture seule : activer(false)) ;
   plage : deux valeurs (min, max), chacune avec ses boutons, une valeur qui dépasse l'autre la pousse */
function tuileReglage(libelle, mini, maxi, valeur, onchange, o = {}) {
  const fmt = o.fmt || String, lib = h("div.caps", {}, libelle), e = h("div.tuile-reglage" + (o.plage ? ".plage" : ""), {}, lib);
  e.actif = true; e.v = o.plage ? [...valeur] : [valeur];
  const vals = [], btns = [];
  const groupe = i => {
    const v = h("span.v"), m = h("button.pas", { html: svg("moins"), "aria-label": "Moins", onclick: () => chg(i, -1) }), p = h("button.pas", { html: svg("plus"), "aria-label": "Plus", onclick: () => chg(i, 1) });
    vals.push(v); btns.push([m, p]); return h("div.groupe", {}, m, v, p);
  };
  const lt = h("span.v.seul");
  e.append(o.plage ? h("div.valeurs", {}, groupe(0), h("span.a", {}, "à"), groupe(1), lt) : h("div.valeurs", {}, groupe(0)));
  function chg(i, s) {
    if (!e.actif) return; const nv = [...e.v]; nv[i] = pasSuivant(nv[i], s, mini, maxi, o.pas || 1, o.valeurs);
    if (o.plage) { if (i === 0 && nv[0] > nv[1]) nv[1] = nv[0]; if (i === 1 && nv[1] < nv[0]) nv[0] = nv[1]; }
    if (nv.join() !== e.v.join()) { e.set(...nv); onchange && onchange(e.get()); }
  }
  const aff = () => {
    e.v.forEach((x, i) => { vals[i].textContent = o.plage ? String(x) : fmt(x); btns[i].forEach((b, k) => b.disabled = pasSuivant(x, k ? 1 : -1, mini, maxi, o.pas || 1, o.valeurs) === x); });
    lt.textContent = e.v[0] === e.v[1] ? String(e.v[0]) : `${e.v[0]} à ${e.v[1]}`;
    if (o.plage) { e.vmin = e.v[0]; e.vmax = e.v[1]; } else e.valeur = e.v[0];
  };
  e.get = () => o.plage ? [...e.v] : e.v[0];
  e.set = (...a) => { e.v = (o.plage ? a.slice(0, 2) : [a[0]]).map(x => Math.max(mini, Math.min(maxi, +x))); aff(); };
  e.fixer = (...a) => { e.set(...a); onchange && onchange(e.get()); };  // (tests) comme un réglage à la main
  e.activer = s => { e.actif = s; e.classList.toggle("lecture", !s); };
  e.libelle = t => { lib.textContent = t; };
  e.set(...(o.plage ? valeur : [valeur])); return e;
}
/* plage à deux poignées (ex. nombre de lettres) : une poignée qui dépasse l'autre la pousse */
function plage(mini, maxi, [a, b], onchange) {
  const mk = x => h("input", { type: "range", min: mini, max: maxi, step: 1, value: x }), lo = mk(a), hi = mk(b), v = h("span.val");
  const rempli = h("div.rempli"), e = h("div.curseur.plage", {}, h("div.duo", {}, h("div.piste", {}, rempli), lo, hi), v); e.actif = true;
  const aff = () => { v.textContent = e.vmin === e.vmax ? String(e.vmin) : `${e.vmin} à ${e.vmax}`; rempli.style.setProperty("--pa", `${(e.vmin - mini) / (maxi - mini) * 100}%`); rempli.style.setProperty("--pb", `${(e.vmax - mini) / (maxi - mini) * 100}%`); };
  lo.addEventListener("input", () => { e.vmin = +lo.value; if (e.vmin > e.vmax) { e.vmax = e.vmin; hi.value = e.vmax; } aff(); onchange && onchange(); });
  hi.addEventListener("input", () => { e.vmax = +hi.value; if (e.vmax < e.vmin) { e.vmin = e.vmax; lo.value = e.vmin; } aff(); onchange && onchange(); });
  e.set = (x, y) => { e.vmin = x; e.vmax = y; lo.value = x; hi.value = y; aff(); };
  e.activer = s => { e.actif = s; lo.disabled = hi.disabled = !s; };
  e.set(a, b); return e;
}
function choix(titre, desc, onclick, largeur, couleur, ico) {
  const b = h("button.choix" + (couleur ? ".mode" : ""), { onclick: () => !b.disabled && onclick(), style: { width: largeur ? largeur + "px" : null, "--mc": couleur || null, "--mc-t": couleur ? teinteLisible(couleur) : null, "--mc-sur": couleur ? surCouleur(couleur) : null } }, h("div.t", {}, titre), h("div.d", {}, desc), ico ? h("span.ico", { html: svg(ico, 24) }) : null);
  b.sel = s => b.classList.toggle("sel", s); return b;
}
function caseACocher(texte, valeur, onchange) {
  const e = h("div.case" + (valeur ? ".on" : ""), { onclick: () => { e.valeur = !e.valeur; e.classList.toggle("on", e.valeur); onchange && onchange(e.valeur); } }, h("div.b", { html: svg("check") }), texte);
  e.valeur = valeur; return e;
}
function clavier(onLettre, onEffacer, onValider, hauteurTouche = 50) {
  const e = h("div.clavier", { style: { "--kh": hauteurTouche + "px" } });
  const touches = {}, rangs = h("div.rangs");
  // appui immédiat (pas d'attente du « click » ni de zoom au double appui) ; le « click » reste actif pour le clavier physique (detail = 0)
  const touche = (cls, contenu, action, etiquette) => {
    const t = h("button" + cls, { "aria-label": etiquette || contenu, type: "button" }, contenu);
    t.onpointerdown = ev => { ev.preventDefault(); action(); try { navigator.vibrate && navigator.vibrate(6); } catch (x) {} };
    t.onclick = ev => { if (ev.detail === 0) action(); };
    return t;
  };
  ["AZERTYUIOP", "QSDFGHJKLM", "WXCVBN"].forEach((rang, i) => {
    const r = h("div.rang");
    if (i === 2) r.append(touche(".touche.large", "⌫", onEffacer, "Effacer"));
    for (const ch of rang) { const t = touche(".touche", ch, () => onLettre(ch)); touches[ch] = t; r.append(t); }
    if (i === 2) r.append(touche(".touche.large.valider", "↵", onValider, "Valider"));
    rangs.append(r);
  });
  e.append(rangs);
  e.setCouleur = (ch, etat) => { const t = touches[ch]; if (t) t.className = "touche" + (etat ? " " + etat : ""); };
  e.zoom = z => e.style.setProperty("--kz", z); e.zoom(lireZoom());  // le réglage « taille » (− 100 % +) agrandit aussi le clavier
  return e;
}
function superposition(contenu, largeur = 520) {
  const v = h("div.voile.cache", {}, h("div.panneau", { style: { width: largeur + "px" } }, contenu));
  v.montrer = () => v.classList.remove("cache"); v.cacher = () => v.classList.add("cache");
  document.body.append(v); nettoyageEcran.push(() => v.remove()); return v;
}
// 9.1 : fenêtres maison (plus de confirm / alert du navigateur). boutons : [[texte, valeur, variante]] ; renvoie la valeur du bouton choisi.
function dialogue(titre, texte, boutons, largeur = 480) {
  return new Promise(fin => {
    let fait = false; const choisir = v => { if (fait) return; fait = true; o.remove(); fin(v); };
    const o = superposition(h("div.col.dialogue", {}, h("div.titre", { style: { fontSize: "25px" } }, titre),
      texte ? h("div.t2", { style: { margin: "6px 0 18px", whiteSpace: "pre-line" } }, texte) : h("div", { style: { height: "14px" } }),
      h("div.ligne", { style: { gap: "10px", justifyContent: "flex-end", flexWrap: "wrap" } },
        boutons.map(([t, v, variante], i) => { const b = bouton(t, () => choisir(v), { variante, largeur: Math.max(120, 14 + t.length * 9) }); b.classList.add(i === boutons.length - 1 ? "dlg-oui" : "dlg-non"); return b; }))), largeur);
    nettoyageEcran.push(() => choisir(boutons[0][1]));  // écran changé : comme « Annuler »
    o.montrer();
  });
}
const confirmer = (titre, texte, oui = "Confirmer", non = "Annuler") => dialogue(titre, texte, [[non, false, "discret"], [oui, true]]);
const informer = (texte, titre = "SMOUT") => dialogue(titre, texte, [["OK", true]]);
// 10.0 : bouton retour avec le nom de la page où l'on revient (« ‹ Accueil »), comme BoutonRetour du PC
function boutonRetour(onRetour, nom, aria = "Retour") {
  return h("button.icone.retour-pill", { type: "button", "aria-label": aria, onclick: () => onRetour(), html: `${svg("retour")}<span>${nom}</span>` });
}
const nomRetour = f => f === accueil ? "Accueil" : f === menuSolo ? "Solo" : f === multiAccueil ? "Multijoueur" : f === themes ? "Thèmes" : "Retour";
function entete(titre, onRetour, droite, nom) {
  return h("div.entete", {}, onRetour ? boutonRetour(onRetour, nom || nomRetour(onRetour)) : h("div", { style: { width: "40px" } }), h("div.milieu", {}, titre), droite || h("div", { style: { width: "40px" } }));
}
function fenetreAide() {
  const ex = etat => { const t = tuile(38); t.maj("A", etat); return t; };
  let o;
  o = superposition(h("div.col", {},
    h("div.titre", { style: { fontSize: "28px" } }, "Comment jouer"),
    h("div.t2", { style: { margin: "6px 0 16px", fontSize: "15px" } }, "Trouvez le mot caché. La première lettre est donnée (sauf en mode Mystère)."),
    ...[["bien", "Lettre bien placée"], ["mal", "Lettre présente mais mal placée"], ["absent", "Lettre absente du mot"]].map(([e, t]) => h("div.ligne", { style: { gap: "12px", margin: "4px 0" } }, ex(e), t)),
    h("div.t2", { style: { margin: "16px 0 18px", fontSize: "13px" } }, "Clavier : tapez les lettres, Entrée pour valider, Retour arrière pour effacer."),
    h("div", { style: { textAlign: "right" } }, bouton("Compris", () => o.cacher(), { largeur: 160 }))), 560);
  return o;
}
const hauteurFenetre = () => Math.max(560, window.innerHeight);
// 11.27 : fenêtre redimensionnée ou téléphone tourné pendant une partie : f() remet les cases à la bonne taille (elles restaient trop grandes, donc coupées, jusqu'au mot suivant)
function surLargeur(f) { let l = innerWidth; const r = () => { if (innerWidth !== l) { l = innerWidth; f(); } }; addEventListener("resize", r); nettoyageEcran.push(() => removeEventListener("resize", r)); }

/* ------------------------------------------------------------------ accueil */
let themeActuel = D.theme_defaut;
function chargerTheme() {
  const c = lireConfig();
  for (let [n, t] of Object.entries(c.custom_themes || {})) { if (THEMES[n] && THEMES[n].type !== "PERSO") n += " PERSO"; THEMES[n] = Object.assign({}, THEMES[D.theme_defaut], t, { type: "PERSO" }); }  // ne jamais écraser un thème intégré ; clés manquantes : celles du thème par défaut
  themeActuel = THEMES[c.theme] ? c.theme : D.theme_defaut;
  appliquerTheme(themeActuel);
}
function changerTheme(nom, sauver = true) { themeActuel = nom; appliquerTheme(nom); if (sauver) majConfig({ theme: nom }); }
// 11.8 : pseudo du joueur : dans la session du socle (socle_session, commune aux jeux), plus dans smout_config
const nettoyerPseudo = p => Socle.nettoyerPseudo(p);
const pseudo = () => Socle.pseudo();
const pseudoAnonyme = () => Socle.pseudoAnonyme();
// 11.27 : écran refait (retour sur le jeu, avancement reçu du compte) sans remonter en haut de la page ; l'accueil attend qu'une fenêtre ouverte dessus soit fermée (il la fermait)
const redessiner = f => { const y = scrollY; f(); scrollTo(0, y); };
let accueilPlusTard = null;
function actualiserAccueil() {
  clearTimeout(accueilPlusTard); if (!enAccueil) return;
  if (document.querySelector(".voile:not(.cache), .tiroir:not(.cache)")) accueilPlusTard = setTimeout(actualiserAccueil, 700); else redessiner(accueil);
}
function accueil() {
  clearTimeout(accueilPlusTard); noterPage(null);
  if (window.majEnAttente && rechargerNouvelle()) return;  // 11.15 : nouvelle version arrivée pendant un menu : rechargée ici, pas sous les doigts du joueur
  setTimeout(() => Socle.exigerPseudo(), 400);  // 10.8 : compte sans pseudo : on en choisit un (fenêtre du socle)
  const [serie, joue] = serieMotDuJour();
  const badge = (serie || joue) ? [serie ? `Série ${serie}` : "", joue ? "Joué ✓" : ""].filter(Boolean).join(" · ") : null;
  const carte = (t, s, f, b, cls = "") => h("button.carte-menu" + cls, { onclick: f }, h("div", {}, h("div.t", {}, t), h("div.s", {}, s)), b ? h("div.d", {}, b) : h("span.chevron", { html: svg("chevron", 22) }));
  ecran(
    h("div.ligne", { style: { justifyContent: "flex-end", gap: "16px", padding: "22px 28px 0" } },
      h("div.t2.version", { style: { marginRight: "auto", fontSize: "14px" } }, `v${VERSION_APP}`),  // 9.9 : numéro de version en haut à gauche
      icone("palette", () => themes(), true, "Thèmes"), icone("stats", () => statistiques(), true, "Statistiques"), icone("engrenage", () => reglages(), true, "Réglages"), h("div.avatar-accueil.bouton-amis", {}, avatar(pseudo(), 46, 0, () => panneauProfil()), serieMotDuJour()[0] ? flamme(serieMotDuJour()[0], ".sur-avatar") : null, h("span.badge.cache"))),  // 9.13 : l'avatar ouvre le panneau profil + amis (pastille rouge : demandes d'amis)  // 9.12 : ma série à côté de l'avatar
    h("div.centre", { style: { flex: 1, justifyContent: "safe center", gap: "12px", padding: "16px 0 28px" } },
      logo(Math.min(88, Math.floor((window.innerWidth - 80) / 5.8)), 14),
      h("div.t2", { style: { fontSize: "19px", margin: "0 0 22px" } }, "Trouvez le mot caché."),
      // Solo et Multijoueur côte à côte, chacun de sa couleur ; le Mot du jour, à part, dessous, d'une troisième couleur
      h("div.menu-ligne", {}, carte("Solo", "Normal, marathon, réglages", menuSolo, null, ".solo"), carte("Multijoueur", "Salons publics ou entre amis", multiAccueil, null, ".multi")),
      h("div.menu-ligne.mdj", {}, carte("Mot du jour", "Un mot, une partie par jour", () => solo("mdj"), badge, ".mdj")), h("div.cl-place")));
  enAccueil = true; rafraichir = accueil; nettoyageEcran.push(() => { enAccueil = false; rafraichir = null; }); setTimeout(() => MiseAJour.proposer(), 300); majPastilleAmis();
  placerClassement(classementBloc("mdj"), "droite");  // 9.4
}
/* page intermédiaire du solo : titre en tuiles, grand bouton « Jouer », puis Marathon et Paramètres (chacun avec son icône) */
const COULEUR_MARATHON = "#A78BFA";  // couleur propre au Marathon (même que COULEUR_MARATHON de page_solo.py)
function resumeReglages(c) {
  const l = c.nb_lettres_min === c.nb_lettres_max ? `${c.nb_lettres_min} lettres` : `${c.nb_lettres_min} à ${c.nb_lettres_max} lettres`;
  return `${c.nb_essais} essais · ${l}` + (c.difficile ? " · difficile" : "");
}
function menuSolo() {
  noterPage("menuSolo");
  const rec = lireStats().marathon.meilleur_points || 0, c = configSolo();
  const carte = (cls, icone, t, sub, f) => h("button.carte-menu" + cls, { onclick: f }, h("span.ico", { html: svg(icone) }), h("div", {}, h("div.t", {}, t), h("div.s", {}, sub)));
  const taille = Math.min(60, Math.floor((window.innerWidth - 80) / 4.8));
  const titre = h("div.logo.titre-solo", {}, [..."SOLO"].map((ch, i) => { const t = tuile(taille); t.maj(ch, ["bien", "mal", "bien", "mal"][i]); t.style.boxShadow = "none"; return t; }));
  const enCours = (lireConfig().marathon_en_cours || {}).etat, libre = lireConfig().libre_en_cours;  // 11.12 : série interrompue, reprise au même mot ; 11.34 : partie normale aussi. « En cours » à partir du premier mot trouvé (Marathon, demandé par Victor) ou du premier essai joué
  const marathon = carte(".marathon", "infini", "Marathon", enCours && enCours.mots > 0 ? `En cours · ${enCours.mots} mot${enCours.mots > 1 ? "s" : ""} · ${nombre(enCours.score || 0)} pts` : rec ? `Record ${nombre(rec)} pts` : "Jusqu'à l'erreur", () => solo("marathon"));
  marathon.style.setProperty("--mc", COULEUR_MARATHON); marathon.style.setProperty("--mc-t", teinteLisible(COULEUR_MARATHON));
  ecran(entete("", accueil),
    h("div.centre", { style: { flex: 1, justifyContent: "safe center", gap: "12px", padding: "0 0 40px" } },
      titre,
      h("div.t2", { style: { fontSize: "18px", margin: "6px 0 14px", textAlign: "center" } }, "À votre rythme"),
      h("div.menu-ligne", {}, carte(".hero", "jouer", "Jouer", partieValide(libre) && libre.lignes.length ? `En cours · ${libre.mot.length} lettres · essai ${libre.lignes.length + 1} / ${libre.essais}` : "Partie normale · un mot, à votre rythme", () => solo("libre"))),
      h("div.menu-ligne.petites", {}, marathon, carte(".params", "engrenage", "Paramètres", resumeReglages(c), parametres)), h("div.cl-place")));
  rafraichir = menuSolo; nettoyageEcran.push(() => { rafraichir = null; });  // 11.15
  if (Compte.email() && navigator.onLine) Compte.actualiser().catch(() => {});  // 11.33 : série de Marathon (11.34 : ou partie normale) avancée sur un autre appareil (l'écran est refait si elle a changé : apresSynchro)
  placerClassement(classementBloc("marathon"), "gauche");  // 9.4
}
// 9.9 : menus (accueil, Solo) : le classement sous les cartes, centré ; en partie (marathon), colonne sur le côté sur grand écran
function placerClassement(b, cote, surLeCote = false) {
  const page = document.querySelector(".page"), place = page && page.querySelector(".cl-place");
  if (surLeCote && page) { b.classList.add("cl-cote", "cl-" + cote); page.classList.add("avec-cl", "cl-a-" + cote); page.append(b); }
  else if (place) { b.classList.add("cl-dessous"); place.replaceWith(b); }
}
// 11.8 : panneau Profil / Amis, fenêtre « Mon compte » et pseudo obligatoire : ceux du socle (SOCLE_JEUX), avec les options de SMOUT (voir Amis)
function changerPseudo(apres) { Socle.panneauProfil("profil", typeof apres === "function" ? apres : null); }  // (appelée aussi comme gestionnaire de clic)
function ecranAmis(retour) { Socle.panneauProfil("amis", typeof retour === "function" ? retour : null); }
function panneauProfil(onglet = null, apres = null) { Socle.panneauProfil(onglet || "amis", typeof apres === "function" ? apres : null); }
function ouvrirCompte(apres) { Socle.ouvrirCompte(typeof apres === "function" ? apres : accueil); }

/* ------------------------------------------------------------------ solo (modes : libre, mdj, marathon) */
const TITRES = { libre: "Solo", mdj: "Mot du jour", marathon: "Marathon" };
let marathon = null;
// 11.27 : réseau lent : la carte touchée affiche « Chargement… » en attendant (avant : rien ne se passait) ; renvoie la fonction qui remet son texte
function chargementCarte(mode) {
  const s = document.querySelector(`.carte-menu.${mode === "libre" ? "hero" : mode} .s`); if (!s) return () => {};
  const texte = s.dataset.texte ||= s.textContent, m = setTimeout(() => { s.textContent = "Chargement…"; }, 300);
  return () => { clearTimeout(m); s.textContent = texte; };
}
/* 11.34 : partie normale gardée (libre_en_cours, sur le compte aussi), comme le Marathon : reprise au même mot, avec ses essais, son temps et ses réglages.
   Aucun essai joué et réglages changés depuis : elle est oubliée, la nouvelle suit les nouveaux réglages. */
const partieValide = p => !!p && typeof p.id === "string" && typeof p.mot === "string" && Array.isArray(p.lignes);
function partieGardee(conf) {
  const p = lireConfig().libre_en_cours; if (!partieValide(p) || !MOTS.liste.includes(p.mot)) return null;
  return p.lignes.length || (p.essais === conf.nb_essais && !!p.difficile === !!conf.difficile && p.mot.length >= conf.nb_lettres_min && p.mot.length <= conf.nb_lettres_max) ? p : null;
}
async function solo(mode = "libre") {
  if (mode === true) mode = "mdj"; if (mode === false) mode = "libre";
  if (mode === "mdj" && !Compte.email() && !window.MDJ_SANS_COMPTE) return demanderCompteMdj();  // (MDJ_SANS_COMPTE : certains tests hors ligne)  // 10.1 : le mot du jour se joue avec un compte
  // 9.17 : mot du jour : déjà joué sur un autre appareil du compte ? 11.27 : 4 s d'attente au plus (une réponse plus tardive est prise en compte pendant la partie)
  const la = endroit(), pretes = chargementCarte(mode), lecture = Compte.email() && navigator.onLine ? Compte.actualiser().catch(() => false) : null;  // 11.33 : le Marathon aussi, 11.34 : la partie normale aussi (attendu en entrant dans la partie ; d'un mot à l'autre, la réponse est prise en compte pendant la partie)
  const entree = mode === "mdj" || (mode === "marathon" ? !marathon : !document.querySelector(".jeu-solo")), gardee = mode !== "mdj" && lireConfig()[mode === "marathon" ? "marathon_en_cours" : "libre_en_cours"];
  try { await MOTS.charger(); if (lecture && entree && (!gardee || APP().querySelector(".page > *"))) await Promise.race([lecture, sommeil(mode === "libre" ? 1500 : 4000)]); /* (page rechargée en pleine série : reprise aussitôt) */ } catch (e) {
    if (endroit() !== la) return; if (!APP().querySelector(".page > *")) accueil();  // (encore sur « Chargement de SMOUT… »)
    return informer("La liste des mots n'a pas pu être chargée. Vérifie ta connexion, puis réessaie.", "Pas de réseau");
  } finally { pretes(); }
  if (endroit() !== la) return;
  // 11.12 : Marathon gardé sur l'appareil, et sur le compte depuis la 11.33 (appli tuée en arrière-plan, autre écran) : on reprend la série au même mot, avec ses essais et son temps
  // 11.27 : relue sur l'appareil à chaque mot : la série a pu avancer dans un autre onglet (id : la même série, pas une nouvelle)
  let repM = null;
  if (mode === "marathon" && (MEMOIRE || !marathon)) {
    const sv = lireConfig().marathon_en_cours;
    if (sv && sv.etat && typeof sv.etat === "object" && Number.isFinite(sv.etat.score)) { marathon = Object.assign({ mots: 0, score: 0, temps: 0, detail: [] }, sv.etat); if (typeof sv.mot === "string" && MOTS.liste.includes(sv.mot)) repM = sv; }
    else marathon = { mots: 0, score: 0, temps: 0, detail: [], r: 1 };  // 11.30 : r = série commencée avec la règle unique
    marathon.id ||= Math.random().toString(36).slice(2, 10);
  }
  if (mode !== "marathon") marathon = null;
  const conf = configSolo(); const auj = aujourdhui();
  const repL = mode === "libre" && MEMOIRE ? partieGardee(conf) : null, rep = repM || repL;  // 11.34
  const difficile = mode === "libre" && !!(repL || conf).difficile;  // 11.30 : jamais au Marathon
  if (mode === "mdj" && conf.last_mdj === auj) {  // 11.22 : plus de page « déjà joué » : le résumé de la partie du jour s'ouvre sur l'accueil
    const surPage = !!document.querySelector(".page"), x = (lireStats().historique || []).find(x => x.g === "mdj" && x.d === auj);
    if (!enAccueil) accueil();  // (fini sur un autre appareil pendant la partie, ou rechargement juste après la fin)
    if (surPage && x) resumePartie(x); return;
  }
  let mot, essais;
  if (mode === "mdj") { mot = await motGraine(trier(MOTS.liste), "mdj:" + auj); essais = 7; }  // la journée ne compte comme jouée que lorsque le mot est vu (victoire, défaite ou abandon) : en quittant avant, on reprend avec ses essais
  else {
    const g = mode === "marathon" ? REGLE_MARATHON : { essais: conf.nb_essais, lmin: conf.nb_lettres_min, lmax: conf.nb_lettres_max };
    const f = MOTS.liste.filter(m => m.length >= g.lmin && m.length <= g.lmax);
    const l = f.length ? f : MOTS.liste; mot = l[Math.floor(Math.random() * l.length)]; essais = g.essais;
    if (rep) { mot = rep.mot; essais = Number(rep.essais) || essais; }
  }
  const S = { id: repL ? repL.id : Math.random().toString(36).slice(2, 10), t: repL ? repL.t : Date.now(), mot, essais, ligne: 0, tape: [mot[0]], penalite: 0, inconnus: 0, historique: [], lignes: [], temps: [], fini: false, statut: {}, debut: Date.now(), vu: Date.now(), pause: document.hidden ? Date.now() : null };  // 10.9 : temps = secondes écoulées à chaque essai validé
  /* 11.27 : le chrono compte le temps JOUÉ (demandé par Victor) : il s'arrête quand la page n'est plus à l'écran (autre onglet, autre appli, téléphone
     éteint : S.pause = moment du départ) et repart au retour. Un trou entre deux relevés (ordinateur en veille, appli figée sans prévenir) ou l'heure de
     l'appareil reculée ne comptent pas non plus. Le multijoueur garde son chrono commun. */
  const tempsJoue = () => {
    const t = Date.now(), trou = t - S.vu;
    if (!S.pause) { if (trou > 3000) S.debut += trou - 1000; else if (trou < 0) S.debut += trou; S.vu = t; }
    return Math.max(0, Math.floor(((S.pause || t) - S.debut) / 1000));
  };
  const placerChrono = s => { S.vu = Date.now(); S.debut = (S.pause || S.vu) - s * 1000; };
  const arreterChrono = () => { if (!S.pause && !S.fini) { tempsJoue(); S.pause = Date.now(); } };
  const repartirChrono = () => {
    if (!S.pause || document.hidden) return;
    S.vu = Date.now(); S.debut += S.vu - S.pause; S.pause = null;
    const s = tempsGarde(); if (s > tempsJoue()) placerChrono(s);  // temps joué pendant ce temps dans un autre onglet : il compte
  };
  // temps déjà joué sur ce mot, gardé sur l'appareil chaque seconde
  const tempsGarde = () => {
    const c = lireConfig(), n = x => Math.max(0, Number(x) || 0), e = c.mdj_en_cours, t = c.mdj_temps, m = c.marathon_en_cours, tm = c.marathon_temps;
    if (mode === "mdj") return Math.max(e && e.date === auj ? n(e.ecoule) : 0, t && t.date === auj ? n(t.ecoule) : 0);
    if (mode === "libre") return Math.max(...[c.libre_en_cours, c.libre_temps].map(x => x && x.id === S.id ? n(x.ecoule) : 0));
    if (!marathon) return 0;
    return Math.max(m && m.mot === mot ? n(m.ecoule) : 0, tm && tm.id === marathon.id && tm.n === marathon.mots && tm.mot === mot ? n(tm.ecoule) : 0);
  };
  const score = ec => scoreMot(mot.length, essais, S.ligne + 1, difficile, ec, S.inconnus);  // 9.7 : points si le mot est trouvé à cet essai
  const kh = hauteurFenetre() >= 760 ? 50 : 40;
  const mini = () => Math.max(18, Math.min(24, (hauteurFenetre() - 222 - (mode === "marathon" && innerWidth < 1180 ? 42 : 0) - 3 * (kh + 8)) / essais - 8));  // 11.27 : 24, ou un peu moins si l'écran est trop petit pour tout montrer (18 au minimum)
  const taille = () => Math.floor(Math.min((innerWidth - 8) / mot.length - 8, Math.max(mini(), Math.min(80, Math.min(58, (hauteurFenetre() - 300 - (mode === "marathon" && innerWidth < 1180 ? 36 : 0) - 3 * (kh + 8)) / essais - 8, (Math.min(window.innerWidth, 640) - 40) / mot.length - 8) * lireZoom()))));  // 11.27 : jamais plus large que l'écran (agrandie, un mot long était coupé des deux côtés du téléphone)
  let aide = null;
  const sT = stat("Temps", "00:00"), sS = stat("Score", "0", "var(--mal-t)"), sE = stat("Essai", "1");
  sE.set("1", null, ` / ${essais}`);
  const sTot = mode === "marathon" ? stat("Total", nombre(marathon.score), "var(--bien-t)") : null;
  const sMots = mode === "marathon" ? stat("Mots", String(marathon.mots)) : null;  // 11.21 : mots déjà trouvés dans la série (le titre était trop petit sur téléphone)
  const g = grille(essais, mot.length, taille());
  const msg = h("div.msg", { style: { color: "var(--danger)", margin: "8px 0 4px", textAlign: "center" } });
  const kb = clavier(ajouter, effacer, valider, kh);
  // 10.10 : « Abandonner » demande confirmation (un appui de trop dévoilait le mot)
  const abandon = h("button.lien.abandonner", { onclick: async () => { if (S.fini || S.confirme) return; S.confirme = true;
    const ok = await confirmer("Abandonner ?", TEXTE_ABANDON[mode], "Abandonner", "Continuer"); S.confirme = false; if (ok && !S.fini && !autreOnglet()) fin(false); } }, "Abandonner");
  abandon.classList.add("gros"); abandon.innerHTML = svg("drapeau") + "<span>Abandonner</span>";  // 11.12 : bien visible (encadré, couleur du thème) dans tous les modes solo
  const titre = TITRES[mode] + (mode === "marathon" ? ` · mot ${marathon.mots + 1}` : "") + ` · ${mot.length} lettres` + (difficile ? " · difficile" : "");
  // taille de la grille (− 100 % +) et aide
  const zm = h("span.t2", { style: { fontSize: "13px", minWidth: "44px", textAlign: "center" } }, `${Math.round(lireZoom() * 100)} %`);
  const retailler = () => g.cases.flat().forEach(t => t.taille(taille()));
  const zoom = d => { const z = Math.round(Math.max(0.6, Math.min(1.6, lireZoom() + d)) * 100) / 100; majConfig({ user_zoom: z }); zm.textContent = `${Math.round(z * 100)} %`; retailler(); kb.zoom(z); };
  // Flèche de retour : on peut partir et reprendre plus tard (mot du jour ; Marathon depuis la 11.13 ; partie normale depuis la 11.34, si l'appareil enregistre)
  ecran(entete(titre, mode !== "libre" || MEMOIRE ? quitter : null, h("div.ligne", {}, icone("moins", () => zoom(-0.1), false, "Réduire"), zm, icone("plus", () => zoom(0.1), false, "Agrandir"), icone("aide", () => aide.montrer(), false, "Aide")), mode === "mdj" ? "Accueil" : "Solo"),
    h("div.centre.jeu-solo", { style: { gap: "0" } }, h("div.stats", { style: { marginTop: "10px" } }, sT, mode === "mdj" ? null : sS, sE, sMots, sTot), h("div.zone-grille", { style: { marginTop: "18px" } }, g), msg, kb, h("div", { style: { margin: "14px 0 20px" } }, abandon)));  // 10.0 : sur téléphone, grille centrée et clavier en bas
  enJeu = true; surLargeur(retailler);
  if (mode !== "libre" || MEMOIRE) { const r = document.querySelector('button.icone[aria-label="Retour"], button.icone[aria-label="Quitter"]'); if (r) r.dataset.dialogue = "1"; }  // 11.14 : retour du téléphone sans « partie perdue » : la partie est gardée
  if (mode === "marathon") {  // 9.4 : classement en direct (colonne à gauche sur grand écran ; une ligne sous les stats sinon : 11.27, choisi par style.css, donc aussi quand la fenêtre change de largeur)
    const b = classementBloc("marathon", { valeur: marathon.score }); placerClassement(b, "gauche", true);
    { const lg = h("div.cl-l.moi.cl-direct", { style: { justifyContent: "center", width: "fit-content", margin: "4px auto 0", padding: "0 12px", cursor: "pointer" }, onclick: () => panneauClassement(b) }, h("span", { html: svg("infini", 16) }), h("span.n", {}, "Classement : …"), h("span.t2", { style: { fontSize: "12px" } }), h("span", { html: svg("bas", 16) }));
      document.querySelector(".stats")?.after(lg);
      b.addEventListener("pret", () => { lg.children[1].textContent = `Classement : ${b.rang}${b.rang === 1 ? "er" : "e"}`; lg.children[2].textContent = b.devant ? `· ${nombre(b.devant.valeur - b.moi + 1)} pts pour dépasser ${capitaliser(b.devant.pseudo)}` : "· en tête !"; }); }
  }
  aide = fenetreAide();  // après ecran() : sinon le nettoyage de l'écran la supprimerait
  const minuteur = setInterval(() => { if (S.fini) return; if (document.hidden) arreterChrono(); else repartirChrono(); /* (si le téléphone n'a pas prévenu) */ if (S.pause) return; const ec = tempsJoue(); sT.set(mmss(ec)); sS.set(nombre(score(ec))); if (mode === "mdj") majConfig({ mdj_temps: { date: auj, ecoule: ec } }); if (mode === "libre") { if (autreOnglet()) return; majConfig({ libre_temps: { id: S.id, ecoule: ec } }); } if (mode === "marathon") { if (autreOnglet()) return; majConfig({ marathon_temps: { id: marathon.id, n: marathon.mots, mot, ecoule: ec } }); /* 11.33 : seul le temps, gardé sur l'appareil (la série, elle, part au compte à chaque changement) */ if (ec > 0 && ec % 60 === 0 && marathon && marathon.mots > 0) Classements.direct(marathon.score, marathon.mots, marathon.temps); } }, 1000);  // 9.22 : temps retenu chaque seconde (local) : le chrono reprend là où on l'a quitté
  // 11.12 : mot du jour sur plusieurs appareils du compte. En quittant l'appli (arrière-plan, autre fenêtre), le temps et les essais partent au compte :
  // l'autre appareil reprend au bon temps (avant, seul le temps du dernier essai validé partait : changer d'appareil faisait perdre le temps passé depuis
  // et le temps enregistré était trop court). En revenant, l'appareil relit le compte : partie avancée ou finie ailleurs → l'écran est refait.
  let relecture = false;
  const partir = () => { if (S.fini || !Compte.email()) return; garder(); Compte.pousser(); };  // 11.33 : le Marathon aussi ; 11.34 : la partie normale aussi
  // 11.12 : autre onglet du même appareil (appli installée + navigateur partagent leurs données) : partie finie ou plus avancée là-bas → écran refait
  // (avant, on pouvait finir le mot dans un onglet puis le retaper dans l'autre : partie comptée deux fois). 11.27 : le Marathon aussi
  const ailleurs = () => {
    const c = lireConfig(), plus = x => x && Array.isArray(x.lignes) && x.lignes.length > S.lignes.length;
    if (mode === "mdj") return c.last_mdj === auj ? "finie" : (c.mdj_en_cours || {}).date === auj && plus(c.mdj_en_cours) ? "avancee" : null;
    if (!MEMOIRE || (mode === "marathon" && !marathon)) return null;
    if (mode === "libre") { const p = c.libre_en_cours; return !partieValide(p) ? "finie" : p.id !== S.id ? "autre" : plus(p) ? "avancee" : null; }
    const sv = c.marathon_en_cours, et = sv && sv.etat; if (!et) return "finie"; if (et.id !== marathon.id) return "autre";
    return et.mots > marathon.mots || (sv.mot && sv.mot !== mot) || plus(sv) ? "avancee" : null;
  };
  // 11.33 : série finie ailleurs, ou remplacée par une autre plus avancée (une seule série par compte, choisi par Victor)
  const arretee = etat => {  // (11.34 : la partie normale aussi)
    const m = marathon, c = lireConfig(), sv = m ? (c.marathon_en_cours || {}).etat : c.libre_en_cours, nom = m ? "série" : "partie"; marathon = null;
    if (etat === "autre" && !(m ? m.mots : S.lignes.length)) return solo(mode);  // aucun mot trouvé (partie normale : aucun essai joué) ici : on passe directement à l'autre
    const mieux = etat === "autre" && sv && (m ? sv.score >= m.score : sv.lignes.length >= S.lignes.length);
    menuSolo(); informer(mieux ? `Une ${nom} plus avancée est en cours sur ton compte : elle remplace celle-ci.` : `Cette ${nom} s'est terminée sur un autre appareil ou dans un autre onglet.`, TITRES[mode]);
  };
  const autreOnglet = () => {
    const etat = S.fini ? null : ailleurs(); if (!etat) return false;
    S.fini = true; if (mode !== "mdj" && etat !== "avancee") arretee(etat); else solo(mode); return true;
  };
  let attente = null; const stockage = e => { if (e.key === "smout_config" && !attente) attente = setTimeout(() => { attente = null; autreOnglet(); }, 400); };  // la fin d'une partie écrit en plusieurs fois : on attend la dernière
  const revenir = () => {
    if (autreOnglet() || S.fini || relecture || !Compte.email()) return; relecture = true;
    Compte.actualiser().then(change => { if (!change || S.fini || !document.body.contains(g)) return; if (mode !== "mdj") { autreOnglet(); return; } S.fini = true; solo("mdj"); }).catch(() => {}).finally(() => { relecture = false; });
  };
  // 11.26 : plus de vérification de connexion avant chaque essai du mot du jour (demandé par Victor)
  const vue = () => { if (document.hidden) { arreterChrono(); partir(); } else { repartirChrono(); revenir(); } };
  document.addEventListener("visibilitychange", vue); window.addEventListener("blur", partir); window.addEventListener("focus", revenir); window.addEventListener("storage", stockage);
  nettoyageEcran.push(() => { clearInterval(minuteur); document.removeEventListener("visibilitychange", vue); window.removeEventListener("blur", partir); window.removeEventListener("focus", revenir); window.removeEventListener("storage", stockage); });
  sS.set(nombre(score(0)));
  if (mode === "marathon" && marathon) Classements.direct(marathon.score, marathon.mots, marathon.temps);  // 11.34 : « en cours » à partir du premier mot trouvé (demandé par Victor)
  noterPage(mode);  // 11.18 : page à retrouver après un rechargement
  { const sortie = () => { arreterChrono(); if (!S.fini) garder(); };  // rechargement (F5, tirer la page) : temps et essais gardés, sinon on gagnerait le temps de réflexion en cours
    addEventListener("pagehide", sortie); addEventListener("pageshow", repartirChrono); nettoyageEcran.push(() => { removeEventListener("pagehide", sortie); removeEventListener("pageshow", repartirChrono); }); }
  if (mode === "mdj") reprendreMdj();
  if (lecture) lecture.then(() => { if (S.fini || autreOnglet()) return; const s = tempsGarde(); if (!S.pause && s > tempsJoue()) placerChrono(s); });  // réponse du compte arrivée après l'ouverture : partie finie ou plus avancée ailleurs
  if (mode !== "mdj") { reprendre(); if (mode === "marathon") ecrireMarathon(); else ecrireLibre(); }
  document.onkeydown = e => {
    if (S.fini || S.confirme || ecritTexte(e) || e.ctrlKey || e.metaKey || e.altKey || !aide.classList.contains("cache")) return;
    const c = e.key.length === 1 ? e.key.normalize("NFD")[0].toUpperCase() : "";  // 11.12 : é, è, à, ç… → E, E, A, C (clavier d'ordinateur)
    if (c && ALPHABET.includes(c)) ajouter(c); else if (e.key === "Backspace") effacer(); else if (e.key === "Enter") valider(); else return;
    e.preventDefault();
  };
  // 11.12 : un appui sur la ligne du classement ouvre le classement complet, centré sur moi (le clavier est bloqué le temps de la lecture)
  function panneauClassement(b) {
    if (S.fini || S.confirme || !b.liste) return; S.confirme = true;
    const lignes = b.liste.map((e, k) => h("div.cl-l" + (e.vivant ? ".moi" : ""), { style: { position: "static", cursor: "default" } }, h("span.r", {}, String(b.rangs[k])), avatar(e.pseudo, 24, k), h("span.n", {}, e.vivant ? "Toi" : capitaliser(e.pseudo)), h("span.v", {}, nombre(e.valeur)), e.vivant ? null : texteDirect(e, false)));
    const fermer = () => { o.remove(); S.confirme = false; };
    const ok = bouton("Fermer", fermer, { largeur: 120 }); ok.classList.add("dlg-oui");
    const o = superposition(h("div.col", {}, h("div.titre", { style: { fontSize: "22px", marginBottom: "10px" } }, "Classement du marathon"), h("div.cl-liste", { style: { maxHeight: "60vh", overflowY: "auto" } }, lignes), h("div.ligne", { style: { justifyContent: "flex-end", marginTop: "14px" } }, ok)), 380);
    o.classList.add("voile-resume"); o.addEventListener("click", e => { if (e.target === o) fermer(); }); o.montrer();
    const moi = lignes.find(x => x.classList.contains("moi")); if (moi) moi.scrollIntoView({ block: "center" });
  }
  function quitter() { garder(); S.fini = true;  /* 11.13 : flèche rendue au Marathon : la série est gardée (reprise au même mot) */ marathon = null; if (mode === "mdj") accueil(); else menuSolo(); }
  function maj() {
    if (S.fini) return;
    g.cases[S.ligne].forEach((t, i) => t.maj(i < S.tape.length ? S.tape[i] : "", i === 0 ? "bien" : "", i === S.tape.length));
  }
  function message(t, coul, duree = 1600) { msg.textContent = t; msg.style.color = coul || "var(--danger)"; setTimeout(() => { if (!S.fini && msg.textContent === t) msg.textContent = ""; }, duree); }
  function ajouter(c) { if (S.tape.length < mot.length && !S.fini) { S.tape.push(c); maj(); } }
  function effacer() { if (S.fini) return; if (S.tape.length > 1) S.tape.pop(); maj(); }
  function valider() {
    if (S.tape.length !== mot.length || S.fini || autreOnglet()) return;
    jouerEssai();
  }
  function jouerEssai() {
    const cle = S.ligne + ":" + S.tape.join(""); if (S.fini || S.derniere === cle) return; S.derniere = cle;  // un même essai ne se joue qu'une fois (deux validations rapprochées)
    const t = S.tape.join("");
    if (!MOTS.banque.has(t) && t !== mot) { if (mode === "mdj") return message("Mot inconnu"); S.inconnus++; garder(); sS.set(nombre(score(tempsJoue()))); return message("Mot inconnu  ·  −5 %"); }  // 9.6 : mot du jour sans points
    if (difficile) { const err = verifierDifficile(S.tape, S.lignes); if (err) return message(err, null, 2200); }
    const res = evaluer(S.tape, mot);
    majStatuts(S.statut, S.tape, res); for (const ch of ALPHABET) kb.setCouleur(ch, S.statut[ch]);
    S.historique.push(res); S.lignes.push([t, res]); S.temps.push(tempsJoue());
    g.cases[S.ligne].forEach((c, i) => c.maj(S.tape[i], res[i], false));
    if (t === mot) fin(true);
    else if (S.ligne + 1 >= essais) fin(false);
    else { S.ligne++; S.tape = [mot[0]]; sE.set(String(S.ligne + 1)); if (mode !== "mdj") sS.set(nombre(score(tempsJoue()))); maj(); garder(); if (mode === "mdj") Compte.pousser(); }  // 11.12 : chaque essai part aussitôt au compte (pas seulement sur l'appareil)
  }
  function ecrireMarathon(ec = tempsJoue()) { majConfig({ marathon_en_cours: { etat: marathon, mot, essais, difficile, lignes: S.lignes.map(([t]) => t), tc: S.temps, inconnus: S.inconnus, ecoule: ec } }); }
  function sauverMarathon(ec) { if (mode === "marathon" && marathon && !S.fini && !ailleurs()) ecrireMarathon(ec); }  // (jamais par-dessus une série finie ou plus avancée dans un autre onglet)
  function ecrireLibre() { majConfig({ libre_en_cours: { id: S.id, t: S.t, mot, essais, difficile, lignes: S.lignes.map(([t]) => t), tc: S.temps, inconnus: S.inconnus, ecoule: tempsJoue() } }); }
  function garder() { if (S.fini) return; if (mode === "mdj") sauverMdj(); else if (mode === "marathon") sauverMarathon(); else if (!ailleurs()) ecrireLibre(); }
  function reprendre() {  // Marathon et partie normale
    const sv = rep; if (!sv) return;
    const ec = tempsGarde(); placerChrono(ec); sT.set(mmss(ec)); S.inconnus = Number(sv.inconnus) || 0;
    for (const [k, t] of (Array.isArray(sv.lignes) ? sv.lignes : []).slice(0, essais - 1).entries()) {
      if (typeof t !== "string" || t.length !== mot.length) continue;
      S.tape = [...t]; const res = evaluer(S.tape, mot);
      majStatuts(S.statut, S.tape, res); S.historique.push(res); S.lignes.push([t, res]); S.temps.push(Array.isArray(sv.tc) && Number.isFinite(sv.tc[k]) ? sv.tc[k] : null);
      g.cases[S.ligne].forEach((c, i) => c.maj(S.tape[i], res[i], false)); S.ligne++;
    }
    for (const ch of ALPHABET) kb.setCouleur(ch, S.statut[ch]);
    S.tape = [mot[0]]; sE.set(String(S.ligne + 1)); sS.set(nombre(score(ec))); maj();
  }
  // Mot du jour en cours : essais validés, pénalités et temps écoulé (relus par reprendreMdj)
  function sauverMdj() { if (!ailleurs()) majConfig({ mdj_en_cours: { date: auj, lignes: S.lignes.map(([t]) => t), tc: S.temps, penalite: S.penalite, ecoule: tempsJoue() } }); }
  // Mot du jour quitté avant d'avoir vu le mot : on retrouve ses essais, son score et son temps (jamais une grille vierge avec les indices en poche)
  function reprendreMdj() {
    const sauve = lireConfig().mdj_en_cours || {}, ecoule = tempsGarde();
    if (ecoule) { placerChrono(ecoule); sT.set(mmss(ecoule)); }  // même sans essai validé : le chrono ne repart pas de zéro
    if (sauve.date !== auj || !Array.isArray(sauve.lignes) || !sauve.lignes.length) return;
    for (const [k, t] of sauve.lignes.slice(0, essais - 1).entries()) {
      if (typeof t !== "string" || t.length !== mot.length) continue;
      S.tape = [...t]; const res = evaluer(S.tape, mot);
      majStatuts(S.statut, S.tape, res); S.historique.push(res); S.lignes.push([t, res]); S.temps.push(Array.isArray(sauve.tc) && Number.isFinite(sauve.tc[k]) ? sauve.tc[k] : null);
      g.cases[S.ligne].forEach((c, i) => c.maj(S.tape[i], res[i], false));
      S.ligne++;
    }
    for (const ch of ALPHABET) kb.setCouleur(ch, S.statut[ch]);
    S.tape = [mot[0]]; S.penalite = Number(sauve.penalite) || 0;
    sE.set(String(S.ligne + 1)); maj();
  }
  function fin(victoire) {
    enJeu = false;
    S.fini = true; const ec = tempsJoue();
    const sc = victoire && mode !== "mdj" ? score(ec) : 0, nEssais = S.ligne + 1;  // 9.6 : pas de score au mot du jour
    const detail = { l: codeLignes(S.lignes), tl: tempsParEssai(S.temps), t: ec };  // 10.9 : mots tentés et temps de chaque essai (résumé des dernières parties)
    let titreFin, stats, rejouer = () => solo(mode), partage = null, note = null;
    if (mode === "marathon") {
      marathon.temps += ec; marathon.detail = [...(marathon.detail || []), Object.assign({ m: mot, v: !!victoire, e: nEssais, s: Math.trunc(sc) }, detail)].slice(-60);
      if (victoire) {
        marathon.mots++; marathon.score += sc; sTot.set(nombre(marathon.score)); Classements.direct(marathon.score, marathon.mots, marathon.temps);  // 11.18 : score en cours visible dans le classement
        const st = lireStats(); noterSerie(st, marathon, mot);  // 11.32 : résumé complété à chaque mot trouvé
        majConfig({ marathon_en_cours: { etat: marathon }, stats: st });  // 11.12 : mot trouvé gardé (appli tuée avant le mot suivant : un nouveau mot, pas le même)
        message(`Trouvé ! +${nombre(sc)} pts · mot suivant…`, "var(--succes)", 5000);
        setTimeout(() => { if (!marathon || !document.body.contains(msg)) return; const etat = ailleurs(); if (etat === "finie" || etat === "autre") arretee(etat); else solo("marathon"); }, 1300); return;
      }
      majConfig({ marathon_en_cours: null, marathon_temps: null, marathon_finies: noterFinie(lireConfig().marathon_finies, marathon.id, marathon.mots) }); Classements.finDirect(); setTimeout(() => Classements.pousser().catch(() => {}), 300);  // 11.21 : record envoyé tout de suite (fiche et classement à jour)
      const m = marathon, ancien = lireStats().marathon.meilleur_points || 0, record = enregistrerMarathon(m.mots, m.score, mot, REGLE_MARATHON, { t: m.temps, w: m.detail, id: m.id }); if (Compte.email()) Compte.pousser();  // 11.33 : fin envoyée aussitôt (les autres appareils arrêtent cette série)
      note = record && m.score ? "Nouveau record !" : `Record : ${nombre(Math.max(ancien, m.score))} pts`;
      titreFin = "Marathon terminé"; stats = [["Mots trouvés", String(m.mots)], ["Score total", nombre(m.score), "var(--mal-t)"], ["Temps", mmss(m.temps)]];
      partage = `SMOUT · Marathon · ${m.mots} mot${m.mots > 1 ? "s" : ""} · ${nombre(m.score)} pts` + (difficile ? " · difficile" : "") + `\n${D.url_web}`;
      rejouer = () => { marathon = null; solo("marathon"); }; marathon = null; noterPage("menuSolo");  // 11.27 : page rechargée après la fin : menu Solo (une nouvelle série partait toute seule)
    } else {
      if (mode === "mdj") { majConfig({ last_mdj: auj, mdj_en_cours: null, mdj_temps: null }); enregistrerResultatMdj(victoire, auj); Notifs.publierJoue(); }  // 11.12 : auj = jour du mot (pas l'heure de la fin)
      else { majConfig({ libre_en_cours: null, libre_temps: null, libre_finies: noterFinie(lireConfig().libre_finies, S.id, S.lignes.length, 50) }); noterPage("menuSolo"); }  // 11.34 : finie : elle ne revient pas
      const essaisTxt = victoire ? `${nEssais} / ${essais}` : `– / ${essais}`;
      enregistrerPartie({ libre: "solo", mdj: "mdj" }[mode], victoire, nEssais, sc, mot, "", ec, detail, mode === "mdj" ? auj : aujourdhui()); if (mode === "libre" && Compte.email()) Compte.pousser();
      if (mode === "mdj") {
        const d = new Date(auj + "T12:00:00"); const t = `Mot du jour ${String(d.getDate()).padStart(2, "0")}/${String(d.getMonth() + 1).padStart(2, "0")}` + (difficile ? " (difficile)" : "");
        partage = textePartage(t, S.historique, essaisTxt.replace(/ /g, ""), null, D.url_web);
        // 10.0 : grille du jour gardée (lue par les amis dans le classement)
        majConfig({ mdj_resultat: { d: auj, v: !!victoire, e: nEssais, max: essais, t: ec, partage, lignes: detail.l, tl: detail.tl } }); Compte.pousser();  // 11.12 : résultat envoyé aussitôt
      }
      titreFin = victoire ? (mode === "mdj" ? "Bravo, mot du jour trouvé !" : "Bravo, mot trouvé !") : "Perdu…";
      stats = mode === "mdj" ? [["Temps", mmss(ec)], ["Essais", essaisTxt]] : [["Temps", mmss(ec)], ["Score", nombre(sc), "var(--mal-t)"], ["Essais", essaisTxt]];
      if (mode === "mdj") rejouer = null;
    }
    const tt = Math.max(18, Math.min(56, Math.floor((Math.min(window.innerWidth, 700) - 30) / mot.length) - 8));
    const tl = h("div.ligne", { style: { gap: "8px", margin: "10px 0 20px" } }, [...mot].map(ch => { const t = tuile(tt); t.maj(ch, victoire ? "bien" : ""); return t; }));
    const hist = grilleTemps(detail.l, detail.tl, { derniers: 8, taille: 22, lettres: true, largeur: Math.min(innerWidth, 560) - 60 });  // 10.9 : temps de chaque essai à droite
    hist.style.marginBottom = "20px";
    const msgCopie = h("div.gras", { style: { color: "var(--succes)", minHeight: "22px", fontSize: "14px", marginBottom: "6px", textAlign: "center" } });
    const bRetour = bouton("Retour", mode === "mdj" ? accueil : menuSolo, { largeur: 230, grand: true, variante: "discret" }); bRetour.classList.add("dlg-non");  // 11.27 : aussi le « retour » du téléphone (il cachait seulement le résultat : on restait devant une grille morte)
    const v = h("div.voile", {}, h("div.centre", {},
      h("div.t2", { style: { fontSize: "17px" } }, "Le mot était"), tl,
      h("div.titre", { style: { fontSize: "min(52px, 10vw)", textAlign: "center" } }, titreFin),
      note ? h("div.t2", { style: { fontSize: "17px", marginTop: "6px" } }, note) : null,
      h("div.stats", { style: { margin: "22px 0", gap: "min(68px, 7.5vw)" } }, stats.map(([a, b, c]) => stat(a, b, c, 34))),
      hist, msgCopie,
      h("div.ligne", { style: { gap: "16px", flexWrap: "wrap", justifyContent: "center" } },
        rejouer ? bouton("Rejouer", rejouer, { largeur: 210, grand: true }) : null, bRetour)));
    document.body.append(v); nettoyageEcran.push(() => v.remove());
  }
  maj();
}
const TEXTE_ABANDON = { libre: "Le mot sera dévoilé et la partie comptée comme perdue.", mdj: "Le mot du jour sera dévoilé et compté comme perdu : tu ne pourras plus le rejouer aujourd'hui.",
  marathon: "Le marathon s'arrête ici et le mot sera dévoilé." };

/* ------------------------------------------------------------------ mode difficile, défis, statistiques (identiques à design.py) */
function verifierDifficile(tape, lignes) {
  for (const [motP, etats] of lignes) {
    for (let i = 0; i < etats.length; i++) if (etats[i] === "bien" && tape[i] !== motP[i]) return `Mode difficile : la ${i + 1}${i === 0 ? "re" : "e"} lettre doit être un ${motP[i]}`;
    const besoin = {};
    etats.forEach((e, i) => { if (e === "bien" || e === "mal") besoin[motP[i]] = (besoin[motP[i]] || 0) + 1; });
    for (const ch of Object.keys(besoin).sort()) { const n = besoin[ch]; if (tape.filter(x => x === ch).length < n) return `Mode difficile : le mot doit contenir ${n === 1 ? "un" : n + " ×"} ${ch}`; }
  }
  return null;
}
const EMOJI = { bien: "🟥", mal: "🟡", absent: "🟦" };
const textePartage = (titre, lignes, essais, score, lien = "") => [`SMOUT · ${titre} · ${essais}` + (score === null ? "" : ` · ${score} pts`), ...lignes.map(l => l.map(e => EMOJI[e]).join("")), lien].filter(Boolean).join("\n");
const statsVides = () => ({ parties: 0, victoires: 0, repartition: {}, serie: 0, meilleure_serie: 0, meilleur_score: 0, temps_total: 0, temps_nb: 0 });  // 9.24 : temps_* = durée des mots trouvés (temps moyen du mot du jour)
/* 9.25 : classement HEBDOMADAIRE du mot du jour, remis à zéro chaque lundi (heure locale, comme le mot du jour).
   stats.mdj_sem = { sem (lundi, AAAA-MM-JJ), parties, mots, essais_total (raté = 8), temps_total, temps_nb } ; identique à design.py (lundi_de, synchro_semaine, ajouter_semaine_mdj) */
const dateIso = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
function lundiDe(d = new Date()) { const x = new Date(d.getFullYear(), d.getMonth(), d.getDate()); x.setDate(x.getDate() - ((x.getDay() + 6) % 7)); return dateIso(x); }
function lundiPrecedent(sem) { const x = new Date(sem + "T12:00:00"); x.setDate(x.getDate() - 7); return dateIso(x); }
const MOIS_COURTS = ["janv.", "févr.", "mars", "avr.", "mai", "juin", "juil.", "août", "sept.", "oct.", "nov.", "déc."];
function texteSemaine(sem) {  // « 1 – 7 déc. » ou « 24 nov. – 30 nov. » (à cheval sur deux mois)
  const a = new Date(sem + "T12:00:00"), b = new Date(sem + "T12:00:00"); b.setDate(b.getDate() + 6);
  return a.getMonth() === b.getMonth() ? `${a.getDate()} – ${b.getDate()} ${MOIS_COURTS[b.getMonth()]}` : `${a.getDate()} ${MOIS_COURTS[a.getMonth()]} – ${b.getDate()} ${MOIS_COURTS[b.getMonth()]}`;
}
const semaineVide = sem => ({ sem, parties: 0, mots: 0, essais_total: 0, temps_total: 0, temps_nb: 0 });
// remet la semaine à zéro si on a changé de semaine ; la 1re fois, elle reprend les mots du jour de la semaine déjà dans l'historique (le temps n'y est pas)
function synchroSemaine(st) {
  const sem = lundiDe(); if (st.mdj_sem && st.mdj_sem.sem === sem) return false;
  const w = semaineVide(sem), vus = new Set();
  for (const x of [...(st.historique || [])].reverse()) if (x.g === "mdj" && x.d >= sem && !vus.has(x.d)) { vus.add(x.d); w.parties++; if (x.v) { w.mots++; w.essais_total += Number(x.e) || 8; } else w.essais_total += 8; }
  st.mdj_sem = w; return true;
}
// 9.26 : les temps des mots du jour trouvés avant la 9.25 (stats.mdj.temps_*, depuis la 9.24) comptent aussi dans la semaine en cours, une seule fois (identique à rattraper_temps de design.py)
function rattraperTemps(st) {
  const w = st.mdj_sem, L = st.mdj || {}; if (!w || !w.mots || w.temps_rattrape || !(L.temps_nb > 0) || !(L.temps_total > 0)) return false;
  const manque = Math.min(L.temps_nb - (w.temps_nb || 0), w.mots - (w.temps_nb || 0)); if (manque <= 0) return false;
  w.temps_total = (w.temps_total || 0) + Math.round(L.temps_total / L.temps_nb * manque); w.temps_nb = (w.temps_nb || 0) + manque; w.temps_rattrape = true; return true;
}
const moyenneSemaine = w => w && w.parties > 0 ? Math.max(1, Math.min(8, Math.round(w.essais_total / w.parties * 100) / 100)) : null;
const tempsMoyenSemaine = w => w && w.temps_nb > 0 && w.temps_total > 0 ? Math.min(86400, Math.round(w.temps_total / w.temps_nb)) : null;
function lireStats() {
  const st = lireConfig().stats || {};
  for (const k of ["solo", "mdj"]) st[k] = Object.assign(statsVides(), st[k] || {});
  st.marathon = Object.assign({ parties: 0, record: 0, record_score: 0, mots: 0, meilleur_points: 0 }, sansAncienMarathon(st).marathon || {});
  st.multi = Object.assign({ parties: 0, vues: [], victoires: 0, podiums: 0, classees: 0, modes: {} }, st.multi || {});  // 11.2 : parties multijoueurs terminées (vues = dernières parties déjà comptées)
  st.historique = st.historique || []; return st;
}
/* 9.21 : réparation des mots du jour comptés deux fois le même jour (bug d'avant la 9.17 : partie jouée avant la connexion au compte, puis rejouée).
   On garde la 1re partie du jour, on retire les suivantes des statistiques et on recalcule les séries. Sans effet s'il n'y a pas de doublon
   (identique à reparer_doublons_mdj de design.py). Renvoie le nombre de parties retirées. */
function reparerDoublonsMdj() {
  const st = lireStats(), h = st.historique, vus = new Set(), retirer = [];
  for (let i = h.length - 1; i >= 0; i--) if (h[i].g === "mdj") { if (vus.has(h[i].d)) retirer.push(i); else vus.add(h[i].d); }
  if (!retirer.length) return 0;
  const s = st.mdj; let gagnes = 0;
  for (const i of retirer) {
    const x = h[i]; s.parties = Math.max(0, s.parties - 1);
    if (x.v) { gagnes++; s.victoires = Math.max(0, s.victoires - 1); const k = String(x.e); if (s.repartition[k]) { s.repartition[k]--; if (s.repartition[k] <= 0) delete s.repartition[k]; } }
  }
  st.historique = h.filter((_, i) => !retirer.includes(i));
  const mdj = st.historique.filter(x => x.g === "mdj");  // du plus récent au plus ancien
  let enTete = 0; while (enTete < mdj.length && mdj[enTete].v) enTete++;
  s.serie = enTete === mdj.length ? Math.max(enTete, s.serie - gagnes) : enTete;  // historique limité à 30 parties : si tout est gagné, la série peut être plus longue
  s.meilleure_serie = Math.max(s.serie, s.meilleure_serie - gagnes);
  // série du jour : jours consécutifs gagnés jusqu'au dernier mot du jour gagné
  const jours = [...new Set(mdj.filter(x => x.v).map(x => x.d))].sort().reverse(), maj = { stats: st };
  if (jours.length) {
    let n = 1; for (let i = 1; i < jours.length; i++) { const a = new Date(jours[i - 1] + "T12:00:00"); a.setDate(a.getDate() - 1); const veille = `${a.getFullYear()}-${String(a.getMonth() + 1).padStart(2, "0")}-${String(a.getDate()).padStart(2, "0")}`; if (jours[i] === veille) n++; else break; }
    maj.mdj_dernier_gagne = jours[0]; maj.mdj_serie = Math.max(n, lireConfig().mdj_dernier_gagne === jours[0] ? lireConfig().mdj_serie || 0 : 0);
  }
  majConfig(maj); return retirer.length;
}
function enregistrerPartie(genre, victoire, essais = 0, score = 0, mot = "", detail = "", temps = 0, plus = null, jour = aujourdhui()) {
  const st = lireStats(), s = st[genre];
  s.parties++;
  if (victoire && temps > 0) { s.temps_total = (s.temps_total || 0) + Math.trunc(temps); s.temps_nb = (s.temps_nb || 0) + 1; }  // 9.24
  if (victoire) { s.victoires++; s.serie++; s.repartition[essais] = (s.repartition[essais] || 0) + 1; s.meilleur_score = Math.max(s.meilleur_score, Math.trunc(score)); } else s.serie = 0;
  s.meilleure_serie = Math.max(s.meilleure_serie, s.serie);
  if (genre === "mdj" && lundiDe(new Date(jour + "T12:00:00")) === lundiDe()) {  // 9.25 : classement de la semaine (11.12 : un mot du dimanche fini lundi après minuit ne compte pas dans la nouvelle semaine)
    synchroSemaine(st); const w = st.mdj_sem; w.parties++; w.essais_total += victoire ? Number(essais) || 8 : 8;
    if (victoire) { w.mots++; if (temps > 0) { w.temps_total += Math.trunc(temps); w.temps_nb++; } }
    // 10.2 : résultat de chaque jour (trouvé, essais, temps) : permet de corriger un jour précis (outil corriger-jour-mdj.yml)
    const j = jour; w.jours = w.jours || {}; if (!w.jours[j]) w.jours[j] = { v: !!victoire, e: victoire ? Number(essais) || 0 : 0, t: victoire && temps > 0 ? Math.trunc(temps) : 0 };
  }
  st.historique = [Object.assign({ d: jour, g: genre, m: mot, v: !!victoire, e: essais, s: Math.trunc(score), x: detail }, plus || {}), ...st.historique].slice(0, 30);
  majConfig({ stats: st }); return st;
}
/* 9.7 : score d'un mot (solo et marathon ; identique à score_mot de design.py)
   Base 100 par lettre × (1 + essais restants / essais permis) × réglages (8 essais ×1, 6 ×1,3, 4 ×1,6 ; difficile ×1,25)
   × rapidité (−10 % par minute, au plus −50 %) × (−5 % par mot inconnu) */
function scoreMot(lettres, permis, utilises, difficile, secondes, inconnus) {
  const essais = 1 + Math.max(0, permis - utilises) / permis, reglages = (1 + (8 - permis) * 0.15) * (difficile ? 1.25 : 1);
  const rapidite = Math.max(0.5, 1 - secondes / 600), malus = Math.max(0, 1 - 0.05 * inconnus);
  return Math.round(100 * lettres * essais * reglages * rapidite * malus);
}
// 11.2 : une partie multijoueur terminée compte une fois, même si l'écran de fin s'affiche plusieurs fois (reprise, rechargement)
// o : { mode, rang (0 = 1er, ex aequo compris), n (joueurs) } ; le Coopératif n'a pas de classement (ni victoire ni podium)
function enregistrerMulti(cle, o = {}) {
  const st = lireStats(), m = st.multi;
  if (m.vues.includes(cle)) return;
  m.parties++; m.vues = [cle, ...m.vues].slice(0, 20);
  if (o.mode) m.modes[o.mode] = (m.modes[o.mode] || 0) + 1;
  if (o.mode && o.mode !== "COOP" && o.n > 1 && Number.isInteger(o.rang)) { m.classees++; if (o.rang === 0) m.victoires++; if (o.rang <= 2) m.podiums++; }
  majConfig({ stats: st });
}
const partiesTotales = st => st.solo.parties + st.mdj.parties + st.marathon.parties + st.multi.parties;
/* 11.32 : série de Marathon dans les dernières parties (demandé par Victor) : une seule ligne par série (id), complétée et remontée en tête à chaque mot trouvé, jamais autrement (c = 1 : encore en cours).
   Fin de la série : la ligne est terminée sur place ; si elle n'est plus parmi les 10 affichées, elle est remise en tête (son résumé serait introuvable). */
function noterSerie(st, m, dernier, finie = false) {
  const x = { d: aujourdhui(), g: "marathon", m: dernier, v: m.mots > 0, e: m.mots, s: Math.trunc(m.score), x: "" }, i = m.id ? st.historique.findIndex(y => y.g === "marathon" && y.id === m.id) : -1;
  if (Number.isFinite(m.temps)) x.t = m.temps; if (Array.isArray(m.detail)) x.w = m.detail; if (m.id) x.id = m.id; if (!finie) x.c = 1;
  if (finie && i >= 0 && i < 10) st.historique[i] = Object.assign(x, { d: st.historique[i].d });
  else st.historique = [x, ...st.historique.filter((_, k) => k !== i)].slice(0, 30);
}
function enregistrerMarathon(nb, score, dernier = "", reglages = null, plus = null) {
  const st = lireStats(), m = st.marathon;
  m.parties++; m.mots += nb;
  if (nb > m.record || (nb === m.record && score > m.record_score)) { m.record = nb; m.record_score = Math.trunc(score); }
  const nouveau = Math.trunc(score) > (m.meilleur_points || 0);  // 9.7 : le record du marathon est en points (nouveau calcul, repart de zéro)
  if (nouveau) { m.meilleur_points = Math.trunc(score); m.meilleur_detail = Object.assign({ mots: nb }, reglages || {}, plus && Number.isFinite(plus.t) ? { temps: Math.trunc(plus.t) } : {}); }  // 10.10 : temps de la partie  // 9.10 : mots et réglages de cette partie
  noterSerie(st, { mots: nb, score, temps: (plus || {}).t, detail: (plus || {}).w, id: (plus || {}).id }, dernier, true);
  majConfig({ stats: st }); return nouveau;
}

/* 10.9 : grille d'une partie avec le temps de chaque essai à droite (fin de partie, mot du jour déjà joué, résumé des dernières parties).
   lignes = [[mot, "bmaa…"]] (b bien placée, m mal placée, a absente) ; tl = secondes passées sur chaque essai (null si inconnu) */
const codeLignes = lignes => lignes.map(([t, r]) => [Array.isArray(t) ? t.join("") : String(t), r.map(x => ({ bien: "b", mal: "m" }[x] || "a")).join("")]);
const tempsParEssai = tc => tc.map((c, i) => c == null || (i && tc[i - 1] == null) ? null : Math.max(0, c - (i ? tc[i - 1] : 0)));
/* 10.13 : moment (temps écoulé depuis le début) où chaque mot a été tenté ; vide dès qu'un essai est inconnu */
const momentsEssais = tl => { let c = 0, ok = true; return (tl || []).map(x => { if (!ok || !Number.isFinite(x)) { ok = false; return null; } c += x; return c; }); };
function grilleTemps(lignes, tl, o = {}) {
  const n0 = o.derniers ? Math.max(0, lignes.length - o.derniers) : 0, mo = momentsEssais(tl).slice(n0); lignes = lignes.slice(n0);
  const avecTemps = mo.some(x => x != null), LT = 44, nb = Math.max(1, ...lignes.map(l => l[1].length));
  let taille = o.taille || 24;
  if (o.largeur) taille = Math.max(14, Math.min(taille, Math.floor((o.largeur - (avecTemps ? LT + 8 : 0)) / nb) - 4));  // tient toujours dans la largeur
  return h("div.grille-temps", {}, ...lignes.map(([m, e], k) => h("div.gt-l", {},
    h("div.ligne", {}, [...e].map((c, i) => { const t = tuile(taille, true); t.maj(o.lettres ? (m[i] || "") : "", { b: "bien", m: "mal" }[c] || "absent"); return t; })),
    avecTemps ? h("span.gt-t.chiffres", { style: { width: LT + "px" } }, mo[k] != null ? mmss(mo[k]) : "") : null)));
}
const NOMS_GENRES = { solo: "Solo", mdj: "Mot du jour", defi: "Défi", marathon: "Marathon" };
const dateLongue = d => new Date(d + "T12:00:00").toLocaleDateString("fr-FR", { weekday: "long", day: "numeric", month: "long" });
// 10.9 : résumé d'une partie des « Dernières parties » (mots tentés, temps, essais, score ; chaque mot pour un marathon)
function resumePartie(x) {
  const largeur = Math.min(460, window.innerWidth - 24), interieur = Math.min(460, Math.floor(window.innerWidth * 0.94)) - 60;
  const tailleDe = n => Math.max(16, Math.min(30, Math.floor((interieur - 2 * 40) / Math.max(1, n)) - 4));
  const motTuiles = (m, v) => h("div.ligne", { style: { gap: "4px", justifyContent: "center" } }, [...m].map(ch => { const t = tuile(tailleDe(m.length), true); t.maj(ch, v ? "bien" : ""); return t; }));
  const corps = [h("div.caps", {}, `${NOMS_GENRES[x.g] || x.g} · ${dateLongue(x.d)}${x.c ? " · en cours" : ""}`)];
  if (x.g === "marathon") {
    const n0 = Array.isArray(x.w) && x.w.length ? Math.max(0, x.e + (x.w[x.w.length - 1].v ? 0 : 1) - x.w.length) : 0;  // 11.32 : longue série : seuls les 60 derniers mots sont gardés, numérotés à leur vraie place
    corps.push(h("div.titre", { style: { fontSize: "26px" } }, `${x.e} mot${x.e > 1 ? "s" : ""} trouvé${x.e > 1 ? "s" : ""}`),
      h("div.stats", { style: { gap: "28px" } }, stat("Score", nombre(x.s), "var(--mal-t)", 24), Number.isFinite(x.t) ? stat("Temps", mmss(x.t), null, 24) : null));
    if (Array.isArray(x.w) && x.w.length) corps.push(h("div.rp-mots", {}, ...x.w.map((w, i) => h("div.rp-mot", {},
      h("div.rp-tete", {}, h("span.gras", {}, `${n0 + i + 1}. `, h("span.chiffres", {}, w.m)), h("span.t2", {}, [w.v ? `${w.e} essai${w.e > 1 ? "s" : ""}` : "raté", Number.isFinite(w.t) ? mmss(w.t) : null, w.v ? `${nombre(w.s)} pts` : null].filter(Boolean).join(" · "))),
      grilleTemps(w.l || [], w.tl, { taille: Math.min(22, tailleDe(w.m.length)), lettres: true, largeur: interieur })))));
    else corps.push(h("div.t2", {}, `Dernier mot : ${x.m}`), h("div.t2.rp-ancien", {}, "Détail non enregistré (partie jouée avant la 10.9)"));
  } else {
    corps.push(motTuiles(x.m, x.v), h("div.titre", { style: { fontSize: "26px" } }, x.v ? `Trouvé en ${x.e} essai${x.e > 1 ? "s" : ""} ✓` : "Perdu"));
    if (Array.isArray(x.l) && x.l.length) corps.push(grilleTemps(x.l, x.tl, { taille: tailleDe(x.m.length), lettres: true, largeur: interieur }));
    else corps.push(h("div.t2.rp-ancien", {}, "Mots tentés non enregistrés (partie jouée avant la 10.9)"));
    corps.push(h("div.stats", { style: { gap: "28px" } }, Number.isFinite(x.t) ? stat("Temps", mmss(x.t), null, 24) : null, stat("Essais", x.v ? String(x.e) : "–", null, 24), x.g === "mdj" ? null : stat("Score", nombre(x.s), "var(--mal-t)", 24)));
  }
  let o; corps.push(bouton("Fermer", () => o.remove(), { variante: "discret", largeur: 140 }));
  o = superposition(h("div.resume-partie", {}, ...corps), largeur); o.classList.add("voile-resume"); o.onclick = e => { if (e.target === o) o.remove(); }; o.montrer();
}
// 10.1 : mot du jour réservé aux comptes (un joueur qui jouait sans être connecté restait bloqué pour la journée en se connectant)
async function demanderCompteMdj() {
  if (await dialogue("Mot du jour", "Le mot du jour se joue avec un compte : ton résultat compte dans le classement de la semaine et te suit sur tous tes appareils.",
    [["Annuler", false, "discret"], ["Se connecter", true]])) ouvrirCompte(() => (Compte.email() ? solo("mdj") : accueil()));
}

/* ------------------------------------------------------------------ statistiques */
// 11.2 : page en liste, comme les Réglages (titre de groupe, cartes, une ligne par statistique : icône, intitulé, valeur à droite)
function statistiques() {
  noterPage("statistiques");
  const st = lireStats();
  const val = t => h("div.st-v.chiffres", {}, t);
  const ligne = (ic, nom, v, desc) => ligneReglage(ic, nom, val(v), desc ? { desc } : {});
  const genre = (titre, s) => groupeReglages(titre,
    ligne("calendrier", "Parties", nombre(s.parties)),
    ligne("couronne", "Réussite", `${s.parties ? Math.round(100 * s.victoires / s.parties) : 0} %`),
    ligne("stats", "Série actuelle", nombre(s.serie)),
    ligne("stats", "Meilleure série", nombre(s.meilleure_serie)));
  const m = st.marathon;
  const hist = st.historique.slice(0, 10).map(x => {
    const g = NOMS_GENRES[x.g] || x.g, d = `${x.d.slice(8, 10)}/${x.d.slice(5, 7)}/${x.d.slice(0, 4)}`;
    const res = x.g === "marathon" ? `${x.e} mot${x.e > 1 ? "s" : ""}` : x.v ? `${x.e} ess.` : "perdu";
    return h("div.rg-l.hist-l" + (x.g === "marathon" ? ".hist-m" : ""), { title: "Voir le résumé", onclick: () => resumePartie(x), style: { color: x.v ? null : "var(--texte2)" } },
      h("div.rg-t", {}, h("div.rg-n", {}, h("span.hist-g", {}, g), x.m ? h("span.chiffres", {}, x.m) : null), h("div.rg-d", {}, x.c ? `${d} · en cours` : d)),
      x.v || x.g === "marathon" ? h("div.st-v.chiffres", {}, h("span", {}, res), h("i", {}, " · "), h("span", {}, `${nombre(x.s || 0)} pts`)) : val(res), h("span.hist-ch", { html: svg("chevron", 16) }));
  });
  ecran(entete("", accueil), h("div.rg.page-stats", {}, h("div.rg-titre", {}, "Statistiques"),
    ...groupeReglages("Total", ligne("stats", "Parties jouées", nombre(partiesTotales(st)),
      `Solo ${nombre(st.solo.parties)} · Mot du jour ${nombre(st.mdj.parties)} · Marathon ${nombre(st.marathon.parties)} · Multijoueur ${nombre(st.multi.parties)}`)),
    ...genre("Solo", st.solo), ...genre("Mot du jour", st.mdj),
    ...groupeReglages("Multijoueur", ligne("calendrier", "Parties", nombre(st.multi.parties)),
      ligne("couronne", "Victoires", nombre(st.multi.victoires)),
      ligne("stats", "Podiums", nombre(st.multi.podiums)),
      (() => { const e = Object.entries(st.multi.modes).sort((a, b) => b[1] - a[1])[0]; return e ? ligne("amis", "Mode préféré", (MODES.find(x => x[0] === e[0]) || [, e[0]])[1], `${nombre(e[1])} partie${e[1] > 1 ? "s" : ""}`) : null; })()),
    ...groupeReglages("Marathon", ligne("couronne", "Record", nombre(m.meilleur_points) + " pts"), ligne("lignes", "Plus de mots", nombre(m.record)), ligne("calendrier", "Parties", nombre(m.parties))),
    ...(hist.length ? groupeReglages("Dernières parties", ...hist) : [h("div.rg-gt", {}, "Dernières parties"), h("div.rg-carte", {}, h("div.rg-l", {}, h("div.rg-d", {}, "Aucune partie pour le moment.")))])));
}

function evaluer(tape, mot) {
  const res = Array(mot.length).fill("absent"), secret = [...mot];
  for (let i = 0; i < mot.length; i++) if (tape[i] === mot[i]) { res[i] = "bien"; secret[i] = null; }
  for (let i = 0; i < mot.length; i++) if (res[i] !== "bien") { const j = secret.indexOf(tape[i]); if (j >= 0) { res[i] = "mal"; secret[j] = null; } }
  return res;
}
function majStatuts(statut, lettres, res) {
  lettres.forEach((ch, i) => {
    const cur = statut[ch];
    if (res[i] === "bien") statut[ch] = "bien";
    else if (res[i] === "mal" && cur !== "bien") statut[ch] = "mal";
    else if (res[i] === "absent" && cur !== "bien" && cur !== "mal") statut[ch] = "absent";
  });
}

/* ------------------------------------------------------------------ paramètres */
/* ------------------------------------------------------------------ 10.0 : pages de réglages en liste (Paramètres du solo, Réglages)
   Chaque ligne : icône, intitulé, contrôle à droite (ou dessous) ; enregistrement immédiat, sans bouton. Identique à design.py (LigneReglage…). */
function interrupteur(valeur, onchange) {
  const e = h("button.rg-sw", { type: "button", role: "switch", onclick: () => { e.set(!e.valeur); onchange && onchange(e.valeur); } });
  e.set = v => { e.valeur = !!v; e.classList.toggle("on", e.valeur); e.setAttribute("aria-checked", String(e.valeur)); };
  e.set(valeur); return e;
}
function segments(valeurs, valeur, onchange) {
  const e = h("div.rg-seg");
  const bs = valeurs.map(v => h("button", { type: "button", onclick: () => { if (v === e.valeur) return; e.set(v); onchange && onchange(v); } }, String(v)));
  e.set = v => { e.valeur = v; bs.forEach((b, i) => b.classList.toggle("on", valeurs[i] === v)); };
  e.append(...bs); e.set(valeur); return e;
}
function pasPlage(mini, maxi, valeur, onchange) {  // longueur des mots : « − 6 + à − 10 + » (une valeur qui dépasse l'autre la pousse)
  const v = [h("b"), h("b")], btn = (i, d) => h("button", { type: "button", "aria-label": (d < 0 ? "Moins" : "Plus") + (i ? " (maximum)" : " (minimum)"), onclick: () => {
    const n = [...e.v]; n[i] = Math.max(mini, Math.min(maxi, n[i] + d)); if (i === 0 && n[0] > n[1]) n[1] = n[0]; if (i === 1 && n[1] < n[0]) n[0] = n[1]; e.choisir(n); } }, d < 0 ? "−" : "+");
  const b = [[btn(0, -1), btn(0, 1)], [btn(1, -1), btn(1, 1)]];
  const e = h("div.rg-plage", {}, h("div.rg-pas", {}, b[0][0], v[0], b[0][1]), h("span.rg-a", {}, "à"), h("div.rg-pas", {}, b[1][0], v[1], b[1][1]));
  e.set = n => { e.v = [...n]; v.forEach((x, i) => x.textContent = String(e.v[i])); b[0][0].disabled = e.v[0] <= mini; b[1][1].disabled = e.v[1] >= maxi; b[0][1].disabled = e.v[0] >= maxi; b[1][0].disabled = e.v[1] <= mini; };
  e.choisir = n => { if (n[0] === e.v[0] && n[1] === e.v[1]) return; e.set(n); onchange && onchange([...e.v]); };
  e.set(valeur); return e;
}
function choixHeure(valeur, onchange) {  // heure du rappel : petit menu « 19 h ▾ »
  const s = h("select", { "aria-label": "Heure du rappel", onchange: () => onchange(Number(s.value)) });
  for (let n = 8; n <= 22; n++) s.append(h("option", { value: String(n) }, `${n} h`));
  s.value = String(valeur); return h("label.rg-heure", {}, s, h("span", { html: svg("chevron", 14) }));
}
function ligneReglage(ic, nom, controle, o = {}) {  // o.desc : texte (ou élément) sous l'intitulé ; o.dessous : contrôle sous l'intitulé
  const d = o.desc == null ? null : typeof o.desc === "string" ? h("div.rg-d", {}, o.desc) : o.desc;
  const tete = [h("div.rg-ico", { html: svg(ic) }), h("div.rg-t", {}, h("div.rg-n", {}, nom), d)];
  return o.dessous ? h("div.rg-l.dessous", {}, h("div.rg-r", {}, ...tete), controle) : h("div.rg-l" + (o.large ? ".large" : ""), {}, ...tete, controle);  // large : contrôle passé dessous sur téléphone
}
const groupeReglages = (titre, ...lignes) => [h("div.rg-gt", {}, titre), h("div.rg-carte", {}, ...lignes.filter(Boolean))];

function parametres() {  // Paramètres du solo (la taille de la grille se règle en jeu : − 100 % +)
  noterPage("parametres");
  const c = configSolo();
  if (lireConfig().daltonien) { majConfig({ daltonien: false }); appliquerTheme(themeActuel); }  // 9.14 : plus de mode daltonien
  ecran(entete("", menuSolo), h("div.rg.page-parametres", {}, h("div.rg-titre", {}, "Paramètres"),
    ...groupeReglages("Partie normale",
      ligneReglage("lignes", "Essais par mot", segments([4, 5, 6, 7, 8], c.nb_essais, v => majConfig({ nb_essais: v })), { dessous: true }),
      ligneReglage("regle", "Longueur des mots", pasPlage(6, 10, [c.nb_lettres_min, c.nb_lettres_max], v => majConfig({ nb_lettres_min: v[0], nb_lettres_max: v[1] })), { large: true })),
    ...groupeReglages("Difficulté",
      ligneReglage("eclair", "Mode difficile", interrupteur(!!c.difficile, v => majConfig({ difficile: v })), { desc: "Les lettres trouvées doivent être réutilisées" })),
    ...groupeReglages("Marathon", ligneReglage("infini", "Même règle pour tout le monde", null, { desc: "7 essais, mots de 6 à 10 lettres" }))));
}

// 10.0 : page Réglages (engrenage de l'accueil) : pour l'instant les notifications (préférences du compte, communes au PC)
const TYPES_NOTIFS = [["ami", "Demandes d'ami", "amis"], ["invitation", "Invitations à une partie", "enveloppe"], ["accepte", "Ami accepté", "ami_ok"], ["marathon", "Dépassement au Marathon", "infini"], ["rappel", "Rappel du mot du jour", "calendrier"]];
function reglages() {
  noterPage("reglages");
  const page = h("div.rg.page-reglages", {}, h("div.rg-titre", {}, "Réglages"));
  ecran(entete("", accueil), page);
  if (!Compte.email()) {
    page.append(...groupeReglages("Notifications", ligneReglage("cloche", "Notifications", h("button.rg-puce", { type: "button", onclick: () => panneauProfil("profil") }, "Créer un compte"), { desc: "Avec un compte seulement" })));
    return;
  }
  const appareil = h("div.rg-carte"), tPrev = h("div.rg-gt", {}, "Me prévenir pour"), prevenir = h("div.rg-carte");
  page.append(h("div.rg-gt", {}, "Cet appareil"), appareil, tPrev, prevenir);
  const griser = g => [tPrev, prevenir].forEach(x => { x.classList.toggle("grise", g); x.setAttribute("aria-disabled", String(g)); });  // notifications coupées sur l'appareil : choix inactifs
  // 10.11 : notification de test envoyée par le serveur après un délai : on peut fermer l'appli pour voir si elle arrive « appli fermée »
  const ligneTest = () => {
    const d = h("div.rg-d", {}, "Une notification arrive dans quelques secondes : tu peux fermer l'appli"), b = bouton("Tester", async () => {
      b.disabled = true; d.textContent = "Envoi de la demande…";
      const r = await Notifs.tester();
      if (r.erreur) { d.textContent = r.erreur; b.disabled = false; return; }
      let reste = r.delai; d.textContent = `Notification dans ${reste} s… tu peux fermer l'appli`;
      const tic = setInterval(() => { reste--; if (!document.body.contains(d)) return clearInterval(tic);
        if (reste > 0) d.textContent = `Notification dans ${reste} s… tu peux fermer l'appli`; else { clearInterval(tic); d.textContent = "Envoyée. Si rien n'est arrivé : vérifie que les notifications ne sont pas bloquées pour SMOUT dans Android."; b.disabled = false; } }, 1000);
    }, { variante: "discret", largeur: 100 });
    return ligneReglage("cloche", "Test", b, { desc: d });
  };
  const dessinerAppareil = async () => {
    const raison = !Notifs.possible() ? (Notifs.iosNavigateur() ? "Sur iPhone : ajoute SMOUT à l'écran d'accueil (Partager → « Sur l'écran d'accueil »)" : "Ce navigateur ne les reçoit pas")
      : Notifs.bloquees() ? "Bloquées : autorise-les pour ce site dans les réglages du navigateur" : null;
    if (raison) { griser(true); return appareil.replaceChildren(ligneReglage("cloche", "Notifications", h("span"), { desc: raison })); }
    const on = await Notifs.actives(); griser(!on);
    appareil.replaceChildren(ligneReglage("cloche", "Notifications", interrupteur(on, async v => {
      const err = v ? await Notifs.activer() : (await Notifs.desactiver(), null);
      if (err) informer(err, "Notifications"); dessinerAppareil();
    })), ...(on ? [ligneTest()] : []));
  };
  dessinerAppareil();
  document.addEventListener("smout-notifs", dessinerAppareil); nettoyageEcran.push(() => document.removeEventListener("smout-notifs", dessinerAppareil));  // 11.36
  // 11.17 : les choix s'affichent aussitôt (valeurs par défaut) puis se mettent à jour quand la base répond : plus de zone vide si elle tarde ou échoue
  let touche = false;
  const dessinerPrefs = p => {
    p.heure = Math.max(8, Math.min(22, Math.round(Number(p.heure) || 19)));
    let attente = null; const sauver = () => { touche = true; clearTimeout(attente); attente = setTimeout(() => Notifs.enregistrerPrefs(p), 300); };
    prevenir.replaceChildren(...TYPES_NOTIFS.map(([k, t, ic]) => ligneReglage(ic, t, interrupteur(p[k] !== false, v => { p[k] = v; sauver(); }))),
      ligneReglage("horloge", "Heure du rappel", choixHeure(p.heure, v => { p.heure = v; sauver(); })));
  };
  dessinerPrefs(Object.assign({}, PREFS_NOTIFS));
  Notifs.lirePrefs().then(p => { if (!touche && document.body.contains(prevenir)) dessinerPrefs(p); }).catch(() => {});
}
// taille de la grille choisie par le joueur (commune au solo et au multijoueur)
function lireZoom() { const z = +lireConfig().user_zoom; return z ? Math.max(0.6, Math.min(1.6, z)) : 1; }

/* ------------------------------------------------------------------ thèmes */
function miniTheme(nom, t, choisi, actuel, onclick, onSuppr) {
  const p = calculerPalette(t);
  const etats = [["S", "bien"], ["M", "tuile"], ["O", "mal"], ["U", "vide"], ["T", "bien"]];
  const fg = e => e === "bien" ? p.sur_bien : e === "mal" ? p.sur_mal : e === "vide" ? p.texte_absent : p.texte;
  const c = h("div.carte-theme" + (choisi ? ".choisi" : ""), { onclick, style: { background: p.fond, boxShadow: p.fond === P.fond ? `inset 0 0 0 1px ${p.bordure}` : null } },
    h("div.mt", {}, etats.map(([ch, e]) => h("span", { style: { background: p[e], color: fg(e) } }, ch))),
    h("div.nm", { style: { color: p.texte } }, nomTheme(nom)),
    actuel ? h("span.ok", { html: `<svg viewBox="0 0 24 24" style="width:20px;height:20px;stroke:${p.texte};stroke-width:2.5;fill:none;stroke-linecap:round;stroke-linejoin:round">${SVG.check}</svg>` }) : null);
  if (onSuppr) c.append(h("button.x", { style: { background: p.panneau, color: p.texte }, onclick: e => { e.stopPropagation(); onSuppr(); } }, "×"));
  return c;
}
function dessinerApercu(cv, p, x0, y0, taille, ecart) {
  const ctx = cv.getContext("2d"); const lignes = [["STORE", "bmmaa"], ["SOUPE", "bmmaa"], ["SMO", "sss"]];
  for (let r = 0; r < 4; r++) for (let c = 0; c < 5; c++) {
    const [mot, et] = lignes[r] || ["", ""]; const ch = mot[c] || "", e = et[c] || "";
    const [fill, fg] = e === "b" ? [p.bien, p.sur_bien] : e === "m" ? [p.mal, p.sur_mal] : e === "a" ? [p.absent, p.texte_absent] : e === "s" ? [p.tuile, p.texte] : [p.vide, p.texte];
    const x = x0 + c * (taille + ecart), y = y0 + r * (taille + ecart);
    ctx.fillStyle = fill; ctx.beginPath(); ctx.roundRect(x, y, taille, taille, 8); ctx.fill();
    if (r === 2 && c === 3) { ctx.strokeStyle = p.mal; ctx.lineWidth = 2; ctx.beginPath(); ctx.roundRect(x + 1, y + 1, taille - 2, taille - 2, 8); ctx.stroke(); }
    if (ch) { ctx.fillStyle = fg; ctx.font = `700 ${taille * 0.5}px ${getComputedStyle(document.body).getPropertyValue("--f-chiffres")}`; ctx.textAlign = "center"; ctx.textBaseline = "middle"; ctx.fillText(ch, x + taille / 2, y + taille / 2 + 1); }
  }
}
function themes(choix) {
  noterPage("themes");
  const yAvant = document.querySelector(".carte-theme") ? window.scrollY : 0;  // choisir un thème ne ramène pas en haut de page
  if (typeof choix !== "string" || !THEMES[choix]) choix = themeActuel;  // appelée aussi comme gestionnaire de clic
  const t = THEMES[choix], p = calculerPalette(t);
  const cv = h("canvas", { width: 294, height: 330, style: { borderRadius: "14px", margin: "14px 0 18px" } });
  const ctx = cv.getContext("2d"); ctx.fillStyle = p.fond; ctx.beginPath(); ctx.roundRect(0, 0, 294, 330, 14); ctx.fill();
  const f = getComputedStyle(document.body);
  ctx.textAlign = "center"; ctx.fillStyle = p.texte2; ctx.font = `600 11px ${f.getPropertyValue("--f-texte")}`;
  ctx.fillText("TEMPS", 90, 32); ctx.fillText("SCORE", 204, 32);
  ctx.font = `700 28px ${f.getPropertyValue("--f-chiffres")}`; ctx.fillStyle = p.texte; ctx.fillText("01:42", 90, 66); ctx.fillStyle = p.mal; ctx.fillText("2 450", 204, 66);
  dessinerApercu(cv, p, 22, 96, 46, 7);
  const actuel = choix === themeActuel;
  const btn = bouton(actuel ? "Thème actuel ✓" : "Appliquer ce thème", () => { changerTheme(choix); themes(choix); }, { largeur: 294, hauteur: 50, variante: actuel ? "discret" : null });
  btn.disabled = actuel;
  const liste = h("div", { style: { flex: 1, minWidth: "240px" } });
  const cats = {}; for (const [n, th] of Object.entries(THEMES)) (cats[th.type || "CLASSIQUE"] ||= []).push(n);
  const nbPerso = (cats.PERSO || []).length;
  for (const cat of D.ordre_categories) {
    const noms = cats[cat] || []; if (!noms.length && cat !== "PERSO") continue;
    liste.append(h("div.caps", { style: { margin: "10px 0 8px" } }, D.categories[cat] || cat));
    const g = h("div.cartes-themes");
    noms.forEach(n => g.append(miniTheme(n, THEMES[n], n === choix, n === themeActuel, () => themes(n), cat === "PERSO" ? () => supprimerTheme(n) : null)));
    if (cat === "PERSO") g.append(h("button.carte-ajout", { onclick: () => nbPerso < 4 && createurTheme(), style: { cursor: nbPerso < 4 ? "pointer" : "default" } }, nbPerso < 4 ? "+ Créer mon thème" : "Limite de 4 thèmes perso"));
    liste.append(g);
  }
  btn.style.width = "100%";
  ecran(entete("", accueil), h("div", { style: { padding: "0 4vw 30px" } },
    h("div.titre", { style: { fontSize: "46px", margin: "0 0 22px" } }, "Thèmes"),
    h("div.ligne.themes-corps", {},
      h("div.panneau.centre.theme-apercu", {}, h("div.caps", {}, `Aperçu · ${nomTheme(choix)}`), cv, btn), liste)));
  if (yAvant) window.scrollTo(0, yAvant);
}
function supprimerTheme(n) {
  delete THEMES[n]; if (themeActuel === n) changerTheme(D.theme_defaut);
  majConfig({ custom_themes: Object.fromEntries(Object.entries(THEMES).filter(([, t]) => t.type === "PERSO")) }); themes();
}
function createurTheme() {
  const PROPS = [["bg", "Fond"], ["tuile", "Tuile"], ["accent1", "Bien placée"], ["accent2", "Mal placée"], ["muted", "Absente"], ["btn1", "Bouton principal"], ["txt1", "Texte"], ["txt3", "Texte secondaire"]];
  const cur = Object.assign({}, THEMES[themeActuel]); cur.tuile = cur.tuile || P.tuile; ["panel", "vide", "bordure"].forEach(k => delete cur[k]); cur.type = "PERSO";
  let sel = "bg";
  const cv = h("canvas", { width: 286, height: 300, style: { borderRadius: "14px", marginTop: "12px" } });
  const lignes = PROPS.map(([k, l]) => { const sw = h("div", { style: { width: "30px", height: "30px", borderRadius: "8px" } }); const lb = h("span", {}, l);
    const r = h("div.ligne", { style: { gap: "10px", padding: "4px 0", cursor: "pointer", fontSize: "15px" }, onclick: () => { sel = k; hex.value = cur[k]; picker.set(cur[k]); rafraichir(); } }, sw, lb); r.sw = sw; r.lb = lb; r.k = k; return r; });
  const hex = h("input.champ.mono", { style: { width: "240px", height: "44px", fontSize: "15px" }, maxlength: 7 });
  hex.addEventListener("input", () => { if (/^#[0-9a-fA-F]{6}$/.test(hex.value)) { cur[sel] = hex.value.toLowerCase(); picker.set(cur[sel]); rafraichir(); } });
  const nom = h("input.champ", { style: { width: "240px", height: "44px", fontSize: "15px" }, value: "MON THÈME" });
  const picker = nuancier(c => { cur[sel] = c; hex.value = c; rafraichir(); });
  function rafraichir() {
    lignes.forEach(r => { r.sw.style.background = cur[r.k] || "#000"; r.sw.style.boxShadow = `inset 0 0 0 ${r.k === sel ? 2.5 : 1}px ${r.k === sel ? P.mal : P.bordure}`; r.lb.style.color = r.k === sel ? P.texte : P.texte2; });
    const p = calculerPalette(cur), ctx = cv.getContext("2d"); ctx.clearRect(0, 0, 286, 300);
    ctx.fillStyle = p.fond; ctx.beginPath(); ctx.roundRect(0, 0, 286, 300, 14); ctx.fill(); dessinerApercu(cv, p, 18, 22, 44, 8);
    ctx.fillStyle = p.accent; ctx.beginPath(); ctx.roundRect(18, 242, 250, 42, 10); ctx.fill();
    ctx.fillStyle = p.sur_accent; ctx.font = `600 14px ${getComputedStyle(document.body).getPropertyValue("--f-texte")}`; ctx.textAlign = "center"; ctx.textBaseline = "middle"; ctx.fillText("Bouton principal", 143, 264);
  }
  ecran(entete("", () => themes()), h("div", { style: { padding: "0 4vw 30px" } },
    h("div.titre", { style: { fontSize: "46px", margin: "0 0 20px" } }, "Créer mon thème"),
    h("div.ligne", { style: { alignItems: "flex-start", gap: "24px", flexWrap: "wrap" } },
      h("div.panneau", { style: { width: "280px" } }, h("div.gras", { style: { fontSize: "17px", marginBottom: "10px" } }, "Couleurs"), lignes),
      h("div.panneau.centre", { style: { width: "330px" } }, h("div.caps", {}, "Aperçu"), cv),
      h("div.panneau", {}, picker, h("div.t2", { style: { margin: "14px 0 4px", fontSize: "13px" } }, "Code hexadécimal"), hex, h("div.t2", { style: { margin: "14px 0 4px", fontSize: "13px" } }, "Nom du thème"), nom)),
    h("div.ligne", { style: { gap: "12px", marginTop: "24px" } },
      bouton("Enregistrer", () => { const n = nom.value.trim().toUpperCase(); if (!n) return;
        if (THEMES[n] && THEMES[n].type !== "PERSO") return informer("Ce nom est déjà celui d'un thème intégré. Choisis-en un autre.", "Nom déjà pris"); THEMES[n] = Object.assign({}, cur);
        majConfig({ custom_themes: Object.fromEntries(Object.entries(THEMES).filter(([, t]) => t.type === "PERSO")) }); changerTheme(n); themes(n); }, { largeur: 200, hauteur: 50 }),
      bouton("Annuler", () => themes(), { largeur: 160, hauteur: 50, variante: "discret" }))));
  hex.value = cur[sel]; picker.set(cur[sel]); rafraichir();
}
function nuancier(onchange) {
  const sv = h("canvas", { width: 200, height: 150, style: { cursor: "crosshair", borderRadius: "6px", display: "block" } });
  const hu = h("canvas", { width: 200, height: 20, style: { cursor: "pointer", borderRadius: "6px", display: "block", marginTop: "10px" } });
  const e = h("div", {}, sv, hu); let H = 0, S = 1, V = 1;
  const hsvHex = (hh, s, v) => { const f = n => { const k = (n + hh * 6) % 6; return v - v * s * Math.max(0, Math.min(k, 4 - k, 1)); }; return rgbHex([f(5), f(3), f(1)].map(x => x * 255)); };
  function dessiner() {
    const c = sv.getContext("2d"); c.fillStyle = hsvHex(H, 1, 1); c.fillRect(0, 0, 200, 150);
    let g = c.createLinearGradient(0, 0, 200, 0); g.addColorStop(0, "#fff"); g.addColorStop(1, "rgba(255,255,255,0)"); c.fillStyle = g; c.fillRect(0, 0, 200, 150);
    g = c.createLinearGradient(0, 0, 0, 150); g.addColorStop(0, "rgba(0,0,0,0)"); g.addColorStop(1, "#000"); c.fillStyle = g; c.fillRect(0, 0, 200, 150);
    c.strokeStyle = V > 0.5 ? "#000" : "#fff"; c.lineWidth = 2; c.beginPath(); c.arc(S * 200, (1 - V) * 150, 6, 0, 7); c.stroke();
    const k = hu.getContext("2d"); for (let x = 0; x < 200; x++) { k.fillStyle = hsvHex(x / 200, 1, 1); k.fillRect(x, 0, 1, 20); }
    k.strokeStyle = "#fff"; k.lineWidth = 2; k.strokeRect(H * 200 - 2, 1, 4, 18);
  }
  const glisser = (cible, f) => { let actif = false; const m = ev => { const r = cible.getBoundingClientRect(); f(Math.max(0, Math.min(1, (ev.clientX - r.left) / r.width)), Math.max(0, Math.min(1, (ev.clientY - r.top) / r.height))); dessiner(); onchange(hsvHex(H, S, V)); };
    cible.addEventListener("pointerdown", ev => { actif = true; cible.setPointerCapture(ev.pointerId); m(ev); }); cible.addEventListener("pointermove", ev => actif && m(ev)); cible.addEventListener("pointerup", () => actif = false); };
  glisser(sv, (x, y) => { S = x; V = 1 - y; }); glisser(hu, x => { H = x; });
  e.set = hex => { try { const [r, g, b] = hexRgb(hex).map(v => v / 255); const mx = Math.max(r, g, b), mn = Math.min(r, g, b), d = mx - mn; V = mx; S = mx ? d / mx : 0;
    H = !d ? H : mx === r ? ((g - b) / d + 6) % 6 / 6 : mx === g ? ((b - r) / d + 2) / 6 : ((r - g) / d + 4) / 6; dessiner(); } catch (e) {} };
  dessiner(); return e;
}

/* ------------------------------------------------------------------ Firebase */
// 9.19 : requête limitée dans le temps. Sur téléphone, une requête en cours quand on quitte la page pouvait ne jamais se terminer :
// la partie restait figée au retour (boucle de lecture du salon bloquée). Au retour sur la page, les requêtes lancées avant sont abandonnées.
const enVol = new Set();
async function fetchLimite(url, opts = {}, ms = 12000) {
  const ac = new AbortController(), e = { ac, t: Date.now() }, minuterie = setTimeout(() => ac.abort(), ms);
  enVol.add(e);
  try { return await fetch(url, { ...opts, signal: ac.signal }); } finally { clearTimeout(minuterie); enVol.delete(e); }
}
let cacheeDepuis = 0;
document.addEventListener("visibilitychange", () => {
  if (document.hidden) { cacheeDepuis = Date.now(); return; }
  for (const e of [...enVol]) if (e.t <= cacheeDepuis + 500) e.ac.abort();
});
window.addEventListener("pageshow", ev => { if (ev.persisted) for (const e of [...enVol]) e.ac.abort(); });
// 11.8 : jeton, identifiant et heure du serveur : ceux du socle (Socle.FB, session socle_session commune aux jeux).
// SMOUT garde ses requêtes : chemins sous /smout (ou absolus : /socle/…, /v7/… en lecture), garde du spectateur, keepalive.
const FB = {
  get uid() { return Socle.FB.uid; }, get jetonId() { return Socle.FB.jetonId; },
  get offset() { return Socle.FB.offset; }, set offset(v) { Socle.FB.offset = v; },
  base() { return Socle.FB.urls.base; },  // vrai projet, ou faux serveur des tests (?test=1&fb=…)
  jeton() { return Socle.FB.jeton(); },
  async req(method, path, data, keepalive = false) {
    if (!path || path.endsWith("/") || path.includes("//")) return { ok: false };  // salon déjà quitté : rien à lire
    if (method !== "GET" && path.startsWith("/") && !path.startsWith(SOCLE)) return { ok: false };  // 11.6 : /v7 en lecture seule
    try {
      const t = await this.jeton(); if (!t) return { ok: false };
      // 9.1 : un spectateur n'écrit rien dans la partie (seulement sa fiche de spectateur, ses demandes, son horloge, son compte)
      if (method !== "GET" && typeof M !== "undefined" && M.spectateur && !/^(horloge|comptes|demandes|profils|amis|amis_demandes|invitations|codes_amis|pseudos)\/|^\/socle\/|\/spectateurs\//.test(path)) return { ok: false };
      const avant = Date.now();
      const r = await (keepalive ? fetch : fetchLimite)(`${this.base()}${path.startsWith("/") ? path.slice(1) : RACINE + "/" + path}.json?auth=${t}`, { method, keepalive, headers: { "Content-Type": "application/json" }, body: data === undefined ? undefined : JSON.stringify(data) });
      let j = null; try { j = await r.json(); } catch (e) {}
      if (method !== "GET" && typeof M !== "undefined" && M.lobby && path.startsWith(`lobbies/${M.lobby}`)) M.ecrit = Date.now();  // 11.1 : le flux doit d'abord montrer cette écriture
      return { ok: r.ok, data: j, rtt: Date.now() - avant, avant };
    } catch (e) { return { ok: false }; }
  },
  // aligne l'horloge locale sur celle du serveur (écriture d'horodatage sur son propre chemin) : sans cela, un appareil dont l'heure est décalée
  // de plus de 30 s ne voyait plus aucun salon (ni dans la liste, ni par le code). Sans effet si les règles ne l'autorisent pas encore.
  async synchro() {
    try { const r = await this.req("PUT", `horloge/${this.uid}`, SV); if (r.ok && typeof r.data === "number") this.offset = (r.data - (r.avant + r.rtt / 2)) / 1000; } catch (e) {}
  },
  async get(path) { const r = await this.req("GET", path); return r.ok ? r.data : null; },
  async ok(method, path, data) { return (await this.req(method, path, data)).ok; },
  patch(path, data) { this.req("PATCH", path, data); }, put(path, data) { this.req("PUT", path, data); }, del(path) { this.req("DELETE", path); },
  maintenant() { return Socle.FB.maintenant(); },
};
const SV = { ".sv": "timestamp" };

/* ------------------------------------------------------------------ compte (11.8 : celui du socle)
   Sans compte : un joueur anonyme par appareil. « Créer un compte » rattache ce joueur à l'e-mail (même identifiant) ;
   « Se connecter » ailleurs reprend ce joueur et son avancement (le compte remplace les données de l'appareil).
   L'avancement (champs CLES_SYNCHRO de smout_config) est copié sous /socle/comptes/<uid>/smout par le socle, envoyé après chaque
   changement, relu au chargement ; l'ancien emplacement /smout/comptes/<uid> est repris par le socle (lu, jamais modifié). */
// 11.33 : la taille de la grille (user_zoom) reste propre à chaque appareil ; les réglages du dernier salon (salon_reglages, écrits par le socle) suivent le compte
const CLES_SYNCHRO = ["theme", "custom_themes", "daltonien", "nb_essais", "nb_lettres_min", "nb_lettres_max", "difficile",
  "stats", "last_mdj", "mdj_serie", "mdj_dernier_gagne", "mdj_en_cours", "partie_en_cours", "mdj_resultat", "marathon_en_cours", "marathon_finies", "libre_en_cours", "libre_finies", "salon_reglages"];  // (11.8 : le pseudo est dans la session du socle)
const PAS_DE_RESEAU = Socle.Compte.PAS_DE_RESEAU;
const Compte = Socle.Compte;
/* 11.27 : un compte ouvert sur plusieurs appareils : ce qui a été joué sur un appareil en retard (téléphone en veille, partie sans réseau) s'ajoute au
   compte au lieu de l'écraser ou de disparaître. 11.28 : le socle (1.21, reunir) relit le compte avant chaque envoi, un échange à la fois ; SMOUT garde
   en plus le contenu du dernier échange, pour additionner les compteurs (smout_echange : d ; t = envoi parti dont la réponse n'est peut-être pas revenue). */
const CLE_ECHANGE = "smout_echange";
const champsCompte = o => Object.fromEntries(CLES_SYNCHRO.filter(k => k in o).map(k => [k, o[k]]));
const lireEchange = () => { try { const x = JSON.parse(localStorage.getItem(CLE_ECHANGE)); return x && x.d && x.uid === FB.uid && (Socle.session.lire().compte_sync || {}).smout ? x : null; } catch (e) { return null; } };  // (connexion : pas d'échange précédent, le compte remplace l'appareil)
const noterEchange = v => { try { localStorage.setItem(CLE_ECHANGE, JSON.stringify(Object.assign({ uid: FB.uid }, v))); } catch (e) {} };
const egal = (x, y) => JSON.stringify(x === undefined ? null : x) === JSON.stringify(y === undefined ? null : y);
// b = dernier échange, l = appareil, c = compte : ce qui n'a changé que d'un côté est gardé ; compteurs changés des deux côtés : additionnés ; records : le meilleur
const RECORDS = ["meilleure_serie", "meilleur_score", "record", "meilleur_points"];
function fusionObjet(b, l, c) {
  b = b || {}; l = l || {}; c = c || {}; const r = {}, n = x => Number(x) || 0;
  for (const k of new Set([...Object.keys(c), ...Object.keys(l)])) {
    const x = b[k], y = l[k], z = c[k], objet = v => v && typeof v === "object" && !Array.isArray(v);
    const v = egal(y, x) ? z : egal(z, x) ? y : typeof y === "number" || typeof z === "number" ? (RECORDS.includes(k) ? Math.max(n(y), n(z)) : Math.max(0, n(z) + n(y) - n(x))) : objet(y) && objet(z) ? fusionObjet(x, y, z) : z ?? y;
    if (v !== undefined && v !== null) r[k] = v;
  }
  return r;
}
function fusionStats(b, l, c, memeJour) {
  [b, l, c] = [b, l, c].map(x => sansAncienMarathon(x || {})); const r = fusionObjet(b, l, c), txt = x => JSON.stringify(x), liste = x => Array.isArray(x) ? x : [];
  const hb = liste(b.historique).map(txt), hc = liste(c.historique), dejaC = hc.map(txt);
  const neufs = liste(l.historique).filter(x => !hb.includes(txt(x)) && !dejaC.includes(txt(x)) && !(x.g === "mdj" && hc.some(y => y.g === "mdj" && y.d === x.d)));  // un mot du jour par jour
  const toutes = [...neufs, ...hc], avance = x => 2 * (Number(x.e) || 0) + (x.c ? 0 : 1), double = (x, i) => x.g === "marathon" && x.id && toutes.some((y, j) => y.id === x.id && (avance(y) > avance(x) || (avance(y) === avance(x) && j < i)));  // 11.32 : une ligne par série, la plus avancée
  r.historique = toutes.filter((x, i) => !double(x, i)).sort((p, q) => p.d < q.d ? 1 : p.d > q.d ? -1 : 0).slice(0, 30);
  if (r.multi) r.multi.vues = [...new Set([...liste((l.multi || {}).vues), ...liste((c.multi || {}).vues)])].slice(0, 20);
  if (r.marathon) {  // un record garde ses propres détails
    const m = r.marathon, lm = l.marathon || {}, cm = c.marathon || {}, dl = m.meilleur_points === lm.meilleur_points && m.meilleur_points !== cm.meilleur_points ? lm.meilleur_detail : cm.meilleur_detail || (m.meilleur_points === lm.meilleur_points ? lm.meilleur_detail : null);
    if (dl) m.meilleur_detail = dl; else delete m.meilleur_detail;
    m.record_score = Math.max(m.record === lm.record ? lm.record_score || 0 : 0, m.record === cm.record ? cm.record_score || 0 : 0);
  }
  const wl = l.mdj_sem, wc = c.mdj_sem;  // semaine du classement
  if (wl && wc) r.mdj_sem = wl.sem !== wc.sem ? (wl.sem > wc.sem ? wl : wc) : Object.assign(fusionObjet(b.mdj_sem && b.mdj_sem.sem === wl.sem ? b.mdj_sem : semaineVide(wl.sem), wl, wc), { sem: wl.sem });
  if (memeJour) { r.mdj = c.mdj; r.mdj_sem = wc; }  // même mot du jour joué sur les deux appareils : compté une fois, le premier envoyé fait foi
  return r;
}
/* 11.33 : série de Marathon gardée sur le compte. Une seule par compte, la plus avancée (choisi par Victor) : même série sur deux appareils : le plus de mots, puis d'essais ;
   deux séries différentes : le plus de points (comme le classement). marathon_finies = [{ id, e }] : les 20 dernières séries finies ou remplacées, à e mots trouvés. Une série ne
   disparaît que si elle y est (jamais parce qu'un appareil ou le compte ne la connaissait pas) et n'en revient pas, sauf si elle est allée plus loin sur un autre appareil. */
const noterFinie = (liste, id, e, max = 20) => { const l = Array.isArray(liste) ? liste : []; return id ? [{ id, e }, ...l.filter(x => x.id !== id)].slice(0, max) : l; };
const unirFinies = (fl, fc) => {
  [fl, fc] = [fl, fc].map(x => Array.isArray(x) ? x : []); const n = x => Number(x) || 0;
  return [...fl.filter(x => !fc.some(y => y.id === x.id)), ...fc.map(x => ({ id: x.id, e: Math.max(n(x.e), ...fl.filter(y => y.id === x.id).map(y => n(y.e))) }))];
};
const devant = (a, b) => { const i = a.findIndex((x, k) => x !== b[k]); return i >= 0 && a[i] > b[i]; };
const sansRecul = (r, autre) => { const n = x => Number(x) || 0; return n(autre.ecoule) > n(r.ecoule) || n(autre.inconnus) > n(r.inconnus) ? Object.assign({}, r, { ecoule: Math.max(n(r.ecoule), n(autre.ecoule)), inconnus: Math.max(n(r.inconnus), n(autre.inconnus)) }) : r; };  // ni le temps ni les mots inconnus ne reculent
/* 11.34 : partie normale gardée sur le compte : mêmes règles (une seule, celle qui a le plus d'essais joués ; à égalité, la dernière commencée), mais finie sur un
   appareil, elle l'est partout : elle ne se rejoue pas et n'est comptée qu'une fois. */
function fusionLibre(l, c) {
  const n = x => Number(x) || 0; let finies = unirFinies(l.libre_finies, c.libre_finies);
  const [pl, pc] = [l.libre_en_cours, c.libre_en_cours].map(p => partieValide(p) && !finies.some(x => x.id === p.id) ? p : null); let r = pl || pc;
  if (pl && pc) {
    const meme = pl.id === pc.id, rang = p => [p.lignes.length, meme ? 0 : n(p.t), n(p.inconnus), n(p.ecoule)], autre = devant(rang(pl), rang(pc)) ? pc : pl; r = autre === pc ? pl : pc;
    if (meme) r = sansRecul(r, autre); else finies = noterFinie(finies, autre.id, autre.lignes.length, 50);
  }
  return { libre_en_cours: r, libre_finies: finies.length ? finies.slice(0, 50) : null };
}
function fusionSeries(l, c) {
  const n = x => Number(x) || 0, liste = x => Array.isArray(x) ? x : []; let finies = unirFinies(l.marathon_finies, c.marathon_finies);
  const [sl, sc] = [l.marathon_en_cours, c.marathon_en_cours].map(s => s && s.etat && Number.isFinite(s.etat.score) && !finies.some(x => x.id === s.etat.id && x.e >= n(s.etat.mots)) ? s : null);
  let r = sl || sc;
  if (sl && sc) {
    const meme = sl.etat.id === sc.etat.id, rang = ({ etat: e, ...s }) => [...(meme ? [n(e.mots), n(e.score)] : [n(e.score), n(e.mots)]), liste(s.lignes).length, s.mot ? 1 : 0, n(s.inconnus), n(s.ecoule)];
    r = devant(rang(sl), rang(sc)) ? sl : sc; const autre = r === sl ? sc : sl;
    if (!meme) finies = noterFinie(finies, autre.etat.id, n(autre.etat.mots));
    else if (r.mot && r.mot === autre.mot && n(r.etat.mots) === n(autre.etat.mots)) r = sansRecul(r, autre);
  }
  return { marathon_en_cours: r, marathon_finies: finies.length ? finies.slice(0, 20) : null };
}
// dernières parties : une série finie ou remplacée n'est plus « en cours »
function lignesFinies(st, finies) {
  const fin = x => x.c && (finies || []).some(y => y.id === x.id && y.e >= x.e); if (!st || !Array.isArray(st.historique) || !st.historique.some(fin)) return st;
  return Object.assign({}, st, { historique: st.historique.map(x => { if (!fin(x)) return x; const y = Object.assign({}, x); delete y.c; return y; }) });
}
function fusionAvancement(b, l, c) {
  const r = {}, txt = x => String(x || ""), deux = k => !egal(l[k], b[k]) && !egal(c[k], b[k]);  // deux : changé des deux côtés
  for (const k of CLES_SYNCHRO) r[k] = egal(l[k], b[k]) || deux(k) ? c[k] : l[k];
  if (deux("custom_themes")) r.custom_themes = fusionObjet(b.custom_themes, l.custom_themes, c.custom_themes);
  if (deux("partie_en_cours")) r.partie_en_cours = [l.partie_en_cours, c.partie_en_cours].filter(Boolean).sort((p, q) => (q.t || 0) - (p.t || 0))[0];
  // mot du jour : le dernier jour joué l'emporte, et la série compte les jours gagnés sur l'un et l'autre appareil
  const jl = txt(l.last_mdj), jc = txt(c.last_mdj), memeJour = jl === jc && jl > txt(b.last_mdj), [rec, anc] = jl > jc ? [l, c] : [c, l];
  if (deux("last_mdj") || deux("mdj_serie") || deux("mdj_dernier_gagne")) {
    const gr = txt(rec.mdj_dernier_gagne), ga = txt(anc.mdj_dernier_gagne);
    r.last_mdj = rec.last_mdj; r.mdj_dernier_gagne = (gr >= ga ? gr : ga) || null; r.mdj_serie = rec.mdj_serie || 0;
    if (r.mdj_serie > 0 && gr && !memeJour && ga === veilleDe(gr)) r.mdj_serie = Math.max(r.mdj_serie, (anc.mdj_serie || 0) + 1);
  }
  if (deux("mdj_resultat")) r.mdj_resultat = txt((l.mdj_resultat || {}).d) > txt((c.mdj_resultat || {}).d) ? l.mdj_resultat : c.mdj_resultat;
  if (deux("mdj_en_cours")) { const el = l.mdj_en_cours, ec = c.mdj_en_cours, nb = e => (e && e.lignes || []).length; r.mdj_en_cours = !ec || (el && (el.date > ec.date || (el.date === ec.date && nb(el) > nb(ec)))) ? el : ec; }
  if (r.mdj_en_cours && txt(r.mdj_en_cours.date) <= txt(r.last_mdj)) r.mdj_en_cours = null;
  if (deux("stats")) r.stats = fusionStats(b.stats, l.stats, c.stats, memeJour);
  Object.assign(r, fusionSeries(l, c), fusionLibre(l, c)); r.stats = lignesFinies(r.stats, r.marathon_finies);  // 11.33
  return r;
}
// avancement du compte relu (socle : jeu.fusionner) : champs à écrire dans smout_config ; le mot du jour de l'appareil est protégé
let suiteSerie = null;  // 11.33 : ce que la dernière relecture a fait de la série de l'appareil (« recue », « gardee », « finie », null : rien), pour l'annonce au classement
let libreChange = false;  // 11.34 : la partie normale de l'appareil a changé à la dernière relecture (menu Solo à redessiner)
function fusionnerCompte(local, donnees, infos = {}) {
  const compte = champsCompte(donnees), ech = lireEchange(), base = ech && (ech.t && egal(champsCompte(ech.t), compte) ? ech.t : ech.d), vu = base ? fusionAvancement(base, champsCompte(local), compte) : Object.assign({}, compte);
  if (!base && !infos.autreJoueur) { Object.assign(vu, fusionSeries(local, compte), fusionLibre(local, compte)); vu.stats = lignesFinies(vu.stats, vu.marathon_finies); }  // 11.33 : connexion : la série commencée sans compte continue, sauf si celle du compte est plus avancée
  const maj = Object.fromEntries(CLES_SYNCHRO.map(k => [k, vu[k] === undefined ? null : vu[k]]));
  { const av = local.marathon_en_cours, ap = maj.marathon_en_cours, connue = ap && (local.marathon_finies || []).some(x => x.id === ap.etat.id);
    suiteSerie = !ap ? (av ? "finie" : null) : egal(ap, av) ? (egal(ap, compte.marathon_en_cours) ? null : "gardee") : connue ? "gardee" : "recue"; libreChange = !egal(local.libre_en_cours, maj.libre_en_cours); }
  // 9.17 : un mot du jour déjà joué sur cet appareil (même avant de se connecter) reste joué : pas de 2e partie le même jour
  const jour = local.last_mdj || "";
  // 10.1 : mot du jour débloqué par l'outil d'administration (debloquer-mdj.yml) : la partie de ce jour-là sur cet appareil ne bloque plus
  const debloque = !!donnees.mdj_deblocage && donnees.mdj_deblocage === jour && local.mdj_debloque_vu !== donnees.mdj_deblocage;
  const plusRecent = !debloque && jour > (maj.last_mdj || "");
  const rl = local.mdj_resultat;  // 10.7 : grille du jour gardée si le compte n'en a pas et qu'elle est du jour joué
  if (!maj.mdj_resultat && rl && rl.d && rl.d === (maj.last_mdj || jour)) maj.mdj_resultat = rl;
  if (debloque) { maj.mdj_debloque_vu = donnees.mdj_deblocage; maj.mdj_resultat = null; maj.mdj_en_cours = null; maj.mdj_temps = null; }
  if (plusRecent) { maj.last_mdj = jour; maj.mdj_en_cours = null; }
  // 11.12 : mot du jour en cours le même jour sur l'appareil et dans le compte : le temps ne recule jamais (le plus grand des deux), les essais les plus nombreux sont gardés
  const ec = maj.mdj_en_cours, el = local.mdj_en_cours, tl = local.mdj_temps;
  if (!debloque && !plusRecent && ec && ec.date && ec.date !== maj.last_mdj) {
    const t = Math.max(Number(ec.ecoule) || 0, el && el.date === ec.date ? Number(el.ecoule) || 0 : 0, tl && tl.date === ec.date ? Number(tl.ecoule) || 0 : 0);
    const base = el && el.date === ec.date && Array.isArray(el.lignes) && el.lignes.length > (Array.isArray(ec.lignes) ? ec.lignes.length : 0) ? el : ec;
    maj.mdj_en_cours = Object.assign({}, base, { ecoule: t });
  }
  return maj;  // (le socle renvoie ensuite le résultat au compte)
}
{  // dernier échange avec le compte : gardé dès que le socle le note (envoi reçu, ou relecture), et juste avant chaque envoi
  const noter = Compte.noter, dejaVu = Compte.dejaVu, appareil = () => Compte.avancement().smout_config || {};
  Compte.noter = function (maj, contenu) { noter.call(this, maj, contenu); noterEchange({ d: contenu.smout_config || {}, t: appareil() }); };
  // 11.33 : déconnexion : la série de Marathon (11.34 : la partie normale aussi) reste sur le compte et quitte l'appareil (sinon elle s'y jouerait une deuxième fois) ; pas encore envoyée : elle est gardée ici
  const deconnecter = Compte.deconnecter;
  Compte.deconnecter = async function () {
    await Notifs.journal("deconnexion", true); const r = await deconnecter.call(this); let ech = null; try { ech = JSON.parse(localStorage.getItem(CLE_ECHANGE)); } catch (e) {}
    const c = lireConfig(), envoyee = k => c[k] && ech && ech.d && egal(ech.d[k], c[k]);
    if (envoyee("marathon_en_cours")) majConfig({ marathon_en_cours: null, marathon_temps: null }); if (envoyee("libre_en_cours")) majConfig({ libre_en_cours: null, libre_temps: null }); return r;
  };
  Compte.dejaVu = async function () { const vu = await dejaVu.call(this), ech = vu && lireEchange(); if (ech) noterEchange({ d: ech.d, t: appareil() }); return vu; };
}
let envoiCompte = null;
const envoyerBientot = cles => {  // envoi automatique, regroupé (au plus un envoi toutes les 2 s ; le socle renvoie aussi toutes les 10 s hors partie)
  if (Compte.bloque || !Compte.email() || !cles.some(k => CLES_SYNCHRO.includes(k)) || envoiCompte) return;
  envoiCompte = setTimeout(() => { envoiCompte = null; Compte.pousser(); }, 2000);
};
APRES_MAJ_CONFIG.push(envoyerBientot);
Socle.config.apresMaj(cles => { if (cles.includes("salon_reglages")) envoyerBientot(cles); });  // 11.33

/* ------------------------------------------------------------------ multijoueur (11.9 : salons du socle)
   Créer, rejoindre, liste des salons, salon, spectateurs, demandes pour regarder, invitations, reprise : module Salons du socle
   (Socle.Salons, données sous /smout : index, secrets, lobbies, demandes, invitations). SMOUT fournit ses réglages (modes de jeu),
   la partie et les résultats (multi, plus bas) ; les données de la partie sont sous lobbies/<code>/partie (règles : regles/partie.json). */
const M = Socle.Salons;
const preuveSalon = M.preuveSalon;
{  // un salon supprimé emporte ses mots piégés (pieges/<code> : effaçable seulement une fois le salon disparu)
  const supprimer = M.supprimerSalon;
  M.supprimerSalon = async function (code) { const ok = await supprimer.call(this, code); if (ok) FB.ok("DELETE", `pieges/${code}`); return ok; };
}
// données de la partie (sous lobbies/<code>/partie) lues comme avant, à la racine du salon
const aplatirPartie = d => { if (d && d.partie && typeof d.partie === "object") for (const [k, v] of Object.entries(d.partie)) if (!(k in d)) d[k] = v; return d; };
const lirePartie = async () => aplatirPartie(await M.lireSalon());
const multiAccueil = () => M.accueil();
const enCodes = res => res.map(e => e === "bien" ? "B" : e === "mal" ? "M" : "A");
const deCode = c => c === "B" ? "bien" : c === "M" ? "mal" : "absent";
// 9.0 : bouton de l'hôte « Retour au salon » (en haut à gauche, à côté de la flèche) : ramène tous les joueurs au salon, après confirmation
function boutonSalon(question) {
  return h("button.btn-salon.cache", { type: "button", title: "Ramener tous les joueurs au salon", onclick: async () => { if (M.estHote && await confirmer("Retour au salon ?", question, "Ramener tout le monde")) M.ramenerAuSalon(); } },
    h("span.ico", { html: svg("salon", 18) }), "Lobby");
}
function barreHaut(onRetour, droite = "") {
  const d = h("div.droite", {}, droite);
  const e = h("div.barre-haut", {}, boutonRetour(onRetour, "Quitter"), h("div.titre", { style: { fontSize: "24px" } }, "SMOUT"), d); e.droite = d; return e;
}

/* ------------------------------------------------------------------ amis (9.2 ; 11.8 : ceux du socle)
   Réservé aux comptes e-mail. Code ami, profil public, liste, demandes : module Amis du socle (sous /socle, panneau Profil / Amis).
   SMOUT y ajoute ses options : salon de l'ami (Rejoindre), Inviter dans son salon, fiche joueur, invitations reçues
   (smout/invitations/<cible>/<code du salon> : on rejoint sans taper le code, le mot de passe reste demandé), série 🔥, notifications. */
const Amis = Socle.Amis;
{  // 10.0 : vraie notification à l'ami (demande d'ami, demande acceptée)
  const demander = Amis.demander, accepter = Amis.accepter;
  Amis.demander = async function (uid) { const r = await demander.call(this, uid); if (r === null) Notifs.envoyer("ami", uid); return r; };
  Amis.accepter = async function (de) { const r = await accepter.call(this, de); if (r === null) Notifs.envoyer("accepte", de); return r; };
}
// 11.9 : tâches de fond des comptes, toutes les 10 s : classements (si les valeurs ont changé), corrections de l'administrateur
// (les invitations reçues sont relevées par le socle)
const Taches = {
  n: 0,
  demarrer() { setInterval(() => { if (!Amis.actif()) return; const n = this.n++; if (n % 3 === 1) Classements.pousser(); if (n % 3 === 2 && !enJeu) Compte.actualiser().catch(() => {}); }, 10000); },
};
// 9.14 : série du mot du jour de chaque ami (🔥 après son nom dans le panneau Amis ; 11.9 : option amis.nom du socle 1.8)
let seriesAmis = {}, lectureSeries = 0;
function seriesAJour(ctx) {
  if (Date.now() - lectureSeries < 7000) return; lectureSeries = Date.now();
  Classements.lire("mdj").then(l => {
    const n = Object.fromEntries(l.filter(e => e.actuelle > 0).map(e => [e.uid, e.actuelle]));
    if (JSON.stringify(n) === JSON.stringify(seriesAmis)) return; seriesAmis = n; if (ctx && ctx.rafraichir) ctx.rafraichir();
  }).catch(() => {});
}
// options de SMOUT pour le panneau Amis du socle (Socle.brancher({ amis })) ; le reste (salon de l'ami, invitations) vient du module Salons
const OPTIONS_AMIS = {
  statut(p) {  // ami en ligne dans SMOUT : « En ligne » ou « Dans un salon · CODE » (pas « Joue à SMOUT ») ; sinon le statut du socle (autre jeu, hors ligne)
    if (FB.maintenant() * 1000 - (p.vu || 0) >= 75000 || (p.jeu && p.jeu !== "smout")) return null;
    return p.salon ? [`Dans un salon · ${p.salon}`, "jeu", true] : ["En ligne", "on", true];
  },
  ouvrir(u) { ficheJoueur(u); },  // un ami, ou soi-même en touchant son nom en haut du panneau
  nom(u, p, ctx) { seriesAJour(ctx); return seriesAmis[u] ? flamme(seriesAmis[u]) : null; },
};
/* ------------------------------------------------------------------ classements et fiche joueur (9.4)
   classements/mdj/<uid> = { pseudo, meilleure, actuelle, maj } ; classements/marathon/<uid> = { pseudo, record, maj }.
   Seuls les comptes y écrivent (leur ligne). Même logique que classements.py côté PC. */
// 9.8 : moyenne d'essais au mot du jour (raté = 8), arrondie au centième ; null si aucune partie (identique à moyenne_mdj de classements.py)
/* 9.24 : temps moyen des mots du jour trouvés, en secondes (null si aucun) ; « 1:42 » (identique à temps_moyen_mdj / texte_temps de classements.py) */
function tempsMoyenMdj(s) { const n = Number(s.temps_nb) || 0; return n > 0 && s.temps_total > 0 ? Math.round(s.temps_total / n) : null; }
const texteTemps = t => t === null || t === undefined ? "–" : `${Math.floor(t / 60)}:${String(t % 60).padStart(2, "0")}`;
function moyenneMdj(s) {
  let total = 0, trouves = 0; for (const [e, c] of Object.entries(s.repartition || {})) { total += Number(e) * Number(c); trouves += Number(c); }
  const rates = Math.max(0, (Number(s.parties) || 0) - (Number(s.victoires) || 0)), n = trouves + rates;  // parties connues seulement
  return n ? Math.round((total + rates * 8) / n * 100) / 100 : null;
}
// 9.10 : mots et réglages de la meilleure partie de marathon, tels qu'envoyés à la base (identique à detail_marathon de classements.py)
function detailMarathon(d) {
  if (!d || typeof d.mots !== "number") return {};
  const n = (x, a, b) => Math.max(a, Math.min(b, Math.trunc(Number(x) || a)));
  return Object.assign({ mots: n(d.mots, 0, 500), essais: n(d.essais, 4, 8), lmin: n(d.lmin, 6, 10), lmax: n(d.lmax, 6, 10), difficile: !!d.difficile }, Number.isFinite(d.temps) ? { temps: n(d.temps, 0, 86400) } : {});  // 10.10 : temps
}
// 10.10 : record d'avant la 10.10 sans temps : repris de l'historique si la partie record y est (temps gardé depuis la 10.9)
function avecTempsMarathon(st) {
  const d = st.marathon.meilleur_detail; if (!d || Number.isFinite(d.temps)) return d;
  const x = (st.historique || []).find(x => x.g === "marathon" && x.s === st.marathon.meilleur_points && Number.isFinite(x.t));
  return x ? Object.assign({}, d, { temps: x.t }) : d;
}
// 11.30 : série de Marathon en cours, sous la ligne du joueur ; 11.31 : même texte pour tous (mots, points, temps), même quand la série a pris la place du record dans les colonnes (sans le temps dans la liste étroite affichée pendant la partie)
const texteDirect = (e, avecTemps = true) => { const d = e.direct; return d ? h("span.cl-direct-tag", {}, ["● en cours", `${d.mots} mot${d.mots > 1 ? "s" : ""}`, d.score ? `${nombre(d.score)} pts` : "", avecTemps && d.temps ? texteTemps(d.temps) : ""].filter(Boolean).join(" · ")) : null; };
// 9.12 : série actuelle du mot du jour en petite pastille 🔥, à droite d'un pseudo (classement, fiche joueur, avatar de l'accueil)
const flamme = (n, cls = "") => h("span.flamme" + cls + (n ? "" : ".zero"), {}, n ? "🔥 " + n : "0");
/* 9.14 : pseudos uniques. pseudos/<PSEUDO> = uid de celui qui l'a réservé (en l'enregistrant dans le profil) ;
   au multijoueur, un pseudo réservé par quelqu'un d'autre est refusé (identique à reserver_pseudo / pseudo_libre de amis.py) */
// 11.8 : réservation par le socle (pseudos/<PSEUDO> sous /socle, en tenant compte de /v7) ; « libre » reste pour le multijoueur (sans compte aussi)
const Pseudos = {
  async libre(p) {
    const k = nettoyerPseudo(p).trim(); if (!k || k === "ANONYME") return true;
    if (!(await FB.jeton())) return true;  // hors ligne : on ne bloque pas
    const [v, s] = await Promise.all([FB.get(`${SOCLE}pseudos/${encodeURIComponent(k)}`), FB.get(`${V7}pseudos/${encodeURIComponent(k)}`)]);  // 11.5 : /socle et /v7
    return (!v || v === FB.uid) && (!s || s === FB.uid);
  },
  reserver: p => Socle.Pseudos.reserver(p),
};
const Classements = {
  envoye: {},
  async lire(type) {
    const [l, lv] = await Promise.all([this.lireBase(type), type === "marathon" ? FB.get("classements/marathon_live").catch(() => null) : null]);
    return type === "marathon" ? this.fusionnerDirect(l, lv) : l;
  },
  /* 11.18 : Marathon en cours : la série de chacun (classements/marathon_live/<uid>). 11.30 : elle reste affichée tant qu'elle n'est ni perdue ni abandonnée
     (avant : effacée après 3 minutes sans mot trouvé), même sous le record ; 11.34 : seulement à partir du premier mot trouvé (demandé par Victor) ; au-dessus du record, elle prend sa place dans le classement. */
  fusionnerDirect(l, lv) {
    for (const [uid, v] of Object.entries(lv || {})) {
      if (!v || typeof v !== "object" || !(Number(v.mots) > 0)) continue;
      const sc = Number(v.score) || 0, mots = Number(v.mots), temps = Number(v.temps) > 0 ? Number(v.temps) : null, direct = { score: sc, mots, temps }; let e = l.find(x => x.uid === uid);
      if (!e) l.push(e = { uid, pseudo: v.pseudo || "?", valeur: -1 });
      e.direct = direct; if (sc > e.valeur) Object.assign(e, { valeur: sc, enCours: true, det: { mots, temps } });
    }
    return l.sort((a, b) => b.valeur - a.valeur || String(a.pseudo).localeCompare(String(b.pseudo)));
  },
  directEnvoye: null, sigDirect: (score, mots) => `${FB.uid}:${score}:${mots}`,
  apresSynchro() {  // 11.33 : série relue du compte : l'appareil qui l'a jouée l'a déjà annoncée (la réannoncer effacerait une annonce plus récente) ; gardée contre celle du compte : à réannoncer ; finie ailleurs : plus annoncée
    const s = suiteSerie, e = (lireConfig().marathon_en_cours || {}).etat, change = s || libreChange; suiteSerie = null; libreChange = false;
    if (s === "recue" && e) this.directEnvoye = this.sigDirect(e.score, e.mots || 0); else if (s === "gardee") this.directEnvoye = null; else if (s === "finie" && this.directEnvoye) this.finDirect();
    if (change && rafraichir === menuSolo && !document.querySelector(".voile:not(.cache), .tiroir:not(.cache)")) redessiner(menuSolo);
  },
  async direct(score, mots, temps) {
    if (!(mots > 0)) { if (lireConfig().marathon_direct_fini) await this.finDirect(); return; }  // 11.34 : pas annoncée avant le premier mot trouvé (la série d'avant, finie sans réseau, est quand même retirée)
    // ma série en cours (compte seulement), envoyée quand elle a changé ; temps (11.31) : secondes passées sur les mots déjà joués
    const sig = this.sigDirect(score, mots); if (!Compte.email() || !FB.uid || this.directEnvoye === sig) return;
    if (!(await FB.ok("PUT", `classements/marathon_live/${FB.uid}`, { pseudo: pseudo(), score: Math.min(10000000, Math.max(0, Math.trunc(score))), mots: Math.min(500, Math.max(0, Math.trunc(mots))), temps: Math.min(86400, Math.max(0, Math.trunc(Number(temps) || 0))), maj: SV }))) return;
    this.directEnvoye = sig; if (MEMOIRE && !lireConfig().marathon_en_cours) await this.finDirect();  // perdue pendant l'envoi
  },
  async finDirect() {  // série finie : plus « en cours » ; sans réseau, noté sur l'appareil et refait plus tard
    this.directEnvoye = null; majConfig({ marathon_direct_fini: true });
    if (Compte.email() && FB.uid && await FB.ok("DELETE", `classements/marathon_live/${FB.uid}`)) majConfig({ marathon_direct_fini: null });
  },
  async suivreDirect() {  // la série gardée sur cet appareil est annoncée dès l'ouverture de l'appli, sans attendre qu'on y rejoue
    const e = (lireConfig().marathon_en_cours || {}).etat;
    if (e && Number.isFinite(e.score)) await this.direct(e.score, e.mots || 0, e.temps); else if (lireConfig().marathon_direct_fini) await this.finDirect();
  },
  async lireBase(type) {
    const d = await FB.get(`classements/${type}`) || {};
    return Object.entries(d).filter(([, v]) => v && typeof v === "object" && (type !== "marathon" || marathonConforme(v))).map(([uid, v]) => ({ uid, pseudo: v.pseudo || "?", valeur: Number(type === "mdj" ? v.trouves : v.score) || 0, actuelle: serieEnCours(v),  // 9.11 : mot du jour classé par mots trouvés
      jour: v.jour === aujourdhui() ? Math.max(0, Number(v.essais) || 0) : null, moy: typeof v.moyenne === "number" && v.moyenne > 0 ? v.moyenne : null, temps: typeof v.temps === "number" && v.temps > 0 ? v.temps : null,
      det: type === "marathon" && typeof v.mots === "number" ? { mots: v.mots, essais: v.essais, lmin: v.lmin, lmax: v.lmax, difficile: !!v.difficile, temps: typeof v.temps === "number" ? v.temps : null } : null }))  // 9.10 : mots et réglages de la meilleure partie  // 9.6 : essais du mot du jour d'aujourd'hui (0 = raté, null = pas joué)
      .filter(e => e.valeur > 0).sort((a, b) => b.valeur - a.valeur || (a.moy ?? 9) - (b.moy ?? 9) || String(a.pseudo).localeCompare(String(b.pseudo)));  // 9.11 : égalité de mots trouvés → moyenne d'essais la plus basse
  },
  // 9.25 : classement de la semaine (classements/hebdo/<lundi>/<uid>) : mots trouvés, puis moyenne d'essais, puis temps moyen
  async lireHebdo(sem) {
    const d = await FB.get(`classements/hebdo/${sem}`) || {};
    return Object.entries(d).filter(([, v]) => v && typeof v === "object").map(([uid, v]) => ({ uid, pseudo: v.pseudo || "?", valeur: Number(v.mots) || 0, actuelle: serieEnCours(v),
      jour: v.jour === aujourdhui() ? Math.max(0, Number(v.essais) || 0) : null, moy: typeof v.moyenne === "number" && v.moyenne > 0 ? v.moyenne : null, temps: typeof v.temps === "number" && v.temps > 0 ? v.temps : null }))
      .filter(e => e.valeur > 0 || e.jour !== null).sort(Classements.comparer);
  },
  comparer: (a, b) => b.valeur - a.valeur || (a.moy ?? 9) - (b.moy ?? 9) || (a.temps ?? 1e9) - (b.temps ?? 1e9) || String(a.pseudo).localeCompare(String(b.pseudo)),
  memeRang: (a, b) => a.valeur === b.valeur && (a.moy ?? 9) === (b.moy ?? 9) && (a.temps ?? 1e9) === (b.temps ?? 1e9),  // ex aequo : même rang
  // la semaine dernière : podium + ma place ; la 1re personne qui ouvre le jeu après le lundi enregistre le podium (écrit une seule fois : règle de la base)
  async semainePrecedente() {
    const sem = lundiPrecedent(lundiDe()), l = await Classements.lireHebdo(sem).catch(() => []);
    if (!l.length) return null;
    if (Compte.email() && FB.uid && l[0].valeur > 0 && !(await FB.get(`podiums/${sem}`))) {
      const p = { nb: l.length }; l.slice(0, 3).forEach((e, i) => { p["p" + (i + 1)] = Object.assign({ uid: e.uid, pseudo: String(e.pseudo).slice(0, 30), mots: Math.min(7, e.valeur) }, e.moy ? { moyenne: e.moy } : {}, e.temps ? { temps: e.temps } : {}); });
      await FB.ok("PUT", `podiums/${sem}`, p); Classements.podiumsCache = null;
    }
    const i = l.findIndex(e => e.uid === FB.uid), rang = i < 0 ? null : 1 + l.findIndex(e => Classements.memeRang(e, l[i]));
    return { sem, liste: l, rang, nb: l.length };
  },
  // nombre de semaines gagnées par chacun (podiums/<lundi>/p1/uid)
  podiumsCache: null,
  async places() {  // 10.5 : nombre de 1res, 2es et 3es places de chacun : { uid: [n1, n2, n3] }
    if (this.podiumsCache && Date.now() - this.podiumsCache.t < 60000) return this.podiumsCache.p;
    const d = await FB.get("podiums") || {}, p = {};
    for (const v of Object.values(d)) for (let k = 0; k < 3; k++) { const u = v && v["p" + (k + 1)] && v["p" + (k + 1)].uid; if (u) (p[u] = p[u] || [0, 0, 0])[k]++; }
    this.podiumsCache = { t: Date.now(), p }; return p;
  },
  async premieres() { const p = await this.places(), n = {}; for (const [u, v] of Object.entries(p)) if (v[0]) n[u] = v[0]; return n; },
  async pousser() {  // nos valeurs (compte seulement), quand elles ont changé
    if (!Compte.email() || !FB.uid) return;
    await this.suivreDirect().catch(() => {});
    // 11.12 : mot du jour fini sans réseau : la marque « déjà joué » (pas de rappel du soir) n'était jamais renvoyée
    { const j = lireConfig().last_mdj; if (j === aujourdhui() && this.envoye["joue:" + j] !== 1 && await Notifs.publierJoue()) this.envoye["joue:" + j] = 1; }
    reparerDoublonsMdj();  // 9.21 : mots du jour comptés en double
    { const st0 = lireStats(), a = synchroSemaine(st0), b = rattraperTemps(st0); if (a || b) majConfig({ stats: st0 }); }  // 9.25 : nouvelle semaine → compteurs de la semaine à zéro ; 9.26 : temps déjà enregistrés
    const st = lireStats(), serie = serieMotDuJour()[0], m = Math.max(st.mdj.meilleure_serie || 0, serie);
    const auj = aujourdhui(), dj = lireConfig().last_mdj === auj ? st.historique.find(x => x.g === "mdj" && x.d === auj) : null;  // 9.6 : résultat du jour (depuis les stats)
    const jour = dj ? { jour: auj, essais: dj.v ? Math.min(8, Number(dj.e) || 1) : 0 } : {};
    const tps = tempsMoyenMdj(st.mdj); if (tps) jour.temps = Math.min(86400, tps);  // 9.24 : temps moyen
    const moy = moyenneMdj(st.mdj); if (moy) jour.moyenne = moy;  // 9.8 : moyenne d'essais (raté = 8)
    const trouves = Math.max(0, Math.trunc(Number(st.mdj.victoires) || 0));  // 9.11 : nombre total de mots du jour trouvés
    const gagne = serie > 0 ? { gagne: String(lireConfig().mdj_dernier_gagne).slice(0, 10) } : {};  // 10.5 : date du dernier mot gagné (la série expire sans elle)
    const lignes = { mdj: m > 0 || dj || trouves > 0 ? Object.assign({ pseudo: pseudo(), meilleure: m, actuelle: Math.min(serie, m), trouves: Math.min(100000, trouves), maj: SV }, jour, gagne) : null, marathon: st.marathon.meilleur_points > 0 ? Object.assign({ pseudo: pseudo(), record: Math.min(500, st.marathon.record), score: Math.min(10000000, st.marathon.meilleur_points), maj: SV }, detailMarathon(avecTempsMarathon(st))) : null };
    const w = st.mdj_sem;  // 9.25 : ma ligne de la semaine
    if (w && w.parties > 0) {
      const lh = { pseudo: pseudo(), mots: Math.min(7, w.mots), moyenne: moyenneSemaine(w), actuelle: Math.min(365, serie), maj: SV, ...jour, ...gagne }; delete lh.temps; delete lh.moyenne;
      lh.moyenne = moyenneSemaine(w); const tw = tempsMoyenSemaine(w); if (tw) lh.temps = tw;
      const sig = JSON.stringify(Object.assign({}, lh, { maj: 0 })), cle = "hebdo:" + w.sem;
      if (this.envoye[cle] !== sig && await FB.ok("PUT", `classements/hebdo/${w.sem}/${FB.uid}`, lh)) this.envoye[cle] = sig;
    }
    const rg = lireConfig().mdj_resultat;  // 10.6 : ma grille du jour (lisible par mes amis qui ont fini le leur, règle de la base)
    // 10.7 : grille absente de l'appareil (effacée par la synchro d'une ancienne version) mais mot du jour joué : on envoie au moins le résultat
    const hj = !(rg && rg.d === auj && Array.isArray(rg.lignes)) && lireConfig().last_mdj === auj ? st.historique.find(x => x.g === "mdj" && x.d === auj) : null;
    if ((rg && rg.d === auj && Array.isArray(rg.lignes)) || hj) {
      const g = hj ? { v: !!hj.v, e: Math.max(0, Math.min(8, Number(hj.e) || 0)), l: "" } : { v: !!rg.v, e: Math.max(0, Math.min(8, Number(rg.e) || 0)), l: rg.lignes.map(([m, e]) => `${m}:${e}`).join(",").slice(0, 300) }, sig = JSON.stringify(!hj && Array.isArray(rg.tl) && rg.tl.some(x => x != null) ? Object.assign(g, { t: rg.tl.map(x => x == null ? "" : Math.round(x)).join(",").slice(0, 80) }) : g), cle = "grille:" + auj;
      if (this.envoye[cle] !== sig && await FB.ok("PUT", `mdj_grilles/${auj}/${FB.uid}`, g)) this.envoye[cle] = sig;
    }
    for (const [type, l] of Object.entries(lignes)) {
      if (!l) continue; const sig = JSON.stringify(Object.assign({}, l, { maj: 0 }));
      if (this.envoye[type] === sig) continue;
      if (await FB.ok("PUT", `classements/${type}/${FB.uid}`, l)) { this.envoye[type] = sig; continue; }
      if (type === "mdj") {  // série montée trop vite pour la base (autre appareil) : on envoie le maximum permis
        const srv = await FB.get(`classements/mdj/${FB.uid}`) || {}, jours = Math.floor((FB.maintenant() * 1000 - (srv.maj || 0)) / 86400000);
        l.meilleure = Math.min(l.meilleure, (srv.meilleure || 0) + 1 + jours); l.actuelle = Math.min(l.actuelle, l.meilleure);
        if (await FB.ok("PUT", `classements/mdj/${FB.uid}`, l)) this.envoye[type] = sig;
      }
    }
  },
};
// bloc « Top 5 + ma place » ; toucher une ligne ouvre la fiche du joueur. live (marathon en cours) : { valeur } = mon score actuel
function classementBloc(type, live = null) {
  const titre = type === "mdj" ? "Classement de la semaine" : "Marathon", sous = live ? "en direct" : type === "mdj" ? "" : "meilleur score";  // 9.26 : plus de dates à droite du titre du classement de la semaine
  const corps = h("div.cl-corps", {}, h("div.t2", { style: { fontSize: "13px", padding: "6px 8px" } }, "Chargement…")), note = h("div.cl-note");
  const tete = type === "mdj" && !live ? h("div.cl-tete", {}, h("span.n", {}), h("span.cl-sp", {}, "Sem. dernière"), h("span.cl-tr", {}, "Mots"), h("span.cl-cm", {}, "Moyenne"), h("span.cl-ct", {}, "Temps moy."))  // 9.12 ; 9.25 : place de la semaine dernière
    : !live ? h("div.cl-tete", {}, h("span.n", {}), h("span.cl-meil", {}, "Score"), h("span.cl-mots", {}, "Mots"), h("span.cl-tps", {}, "Temps")) : null;  // 9.10 : marathon ; 10.10 : score, mots, temps
  const moyTxt = m => m === null || m === undefined ? ["–", "pas"] : [m.toFixed(1).replace(".", ","), m <= 3.5 ? "ok" : m <= 4.5 ? "moyen" : "rate"];  // 9.8 : vert ≤ 3,5, jaune ≤ 4,5, rouge au-delà
  const b = h("div.classement.classement-" + type, {}, h("div.tt", {}, h("span", { html: svg(type === "mdj" ? "stats" : "infini", 18) }), titre, tete && type !== "mdj" ? null : h("span.s", {}, sous)), tete, corps, note);
  const mdj = type === "mdj" && !live;  // 9.6 : deux colonnes, meilleure série (pastille 🔥) et résultat du jour (pastille de couleur)
  const jourTxt = e => e.jour === null || e.jour === undefined ? ["pas joué", "pas"] : e.jour > 0 ? [`${e.jour} essai${e.jour > 1 ? "s" : ""}`, "ok"] : ["raté", "rate"];
  const ligneMarathon = (e, rang, moi) => h("div.cl-l.cl-2l" + (rang === 1 ? ".top1" : "") + (moi ? ".moi" : ""), { onclick: () => e.uid && ficheJoueur(e.uid) },  // 11.30 : série en cours sous le pseudo (les réglages, les mêmes pour tous, ne sont plus affichés)
    h("span.r", {}, String(rang)), avatar(e.pseudo, 24, rang - 1), h("div.nm", {}, h("span.n", {}, capitaliser(e.pseudo))),
    h("span.cl-meil", {}, h("span.puce.p-serie", {}, nombre(e.valeur))), h("span.cl-mots", {}, h("span.puce.p-neutre", {}, e.det ? String(e.det.mots) : "–")), h("span.cl-tps", {}, h("span.puce.p-temps", {}, texteTemps(e.det ? e.det.temps : null))), texteDirect(e));
  const ligneMdj = (e, rang, moi) => h("div.cl-l.cl-2l" + (rang === 1 ? ".top1" : "") + (moi ? ".moi" : ""), { onclick: () => e.uid && ficheJoueur(e.uid) },  // 9.11 : « Aujourd'hui » sous le pseudo
    h("span.r", {}, String(rang)), avatar(e.pseudo, 24, rang - 1), h("div.nm", {}, h("span.n", {}, h("span.pn", {}, capitaliser(e.pseudo)), flamme(e.actuelle), e.coupes ? h("span.coupe", { title: "Semaines gagnées" }, "🏆 " + e.coupes) : null), h("span.det.j-" + jourTxt(e)[1], {}, "Aujourd'hui : " + jourTxt(e)[0])),
    h("span.cl-sp", {}, e.prec && e.prec <= 3 ? h("span.med", {}, ["🥇", "🥈", "🥉"][e.prec - 1]) : null, e.prec ? (e.prec === 1 ? "1er" : e.prec + "e") : "–"),  // 9.25 : médaille pour les 3 premiers
    h("span.cl-tr", {}, h("span.puce.p-mots", {}, String(e.valeur))), h("span.cl-cm", {}, h("span.puce.p-" + moyTxt(e.moy)[1], {}, moyTxt(e.moy)[0])), h("span.cl-ct", {}, h("span.puce.p-temps", {}, texteTemps(e.temps))));  // 9.12 : série 🔥 à droite du pseudo
  const ligne = (e, rang, moi) => mdj ? ligneMdj(e, rang, moi) : type === "marathon" && !live ? ligneMarathon(e, rang, moi) : h("div.cl-l" + (rang === 1 ? ".top1" : "") + (moi ? ".moi" : ""), { onclick: () => e.uid && ficheJoueur(e.uid) },
    h("span.r", {}, String(rang)), avatar(e.pseudo, 24, rang - 1), h("span.n", {}, moi && live ? "Toi" : capitaliser(e.pseudo)),
    ...(mdj ? [h("span.cl-c1", {}, h("span.puce.p-serie", {}, "🔥 " + e.valeur)), h("span.cl-cm", {}, h("span.puce.p-" + moyTxt(e.moy)[1], {}, moyTxt(e.moy)[0])), h("span.cl-c2", {}, h("span.puce.p-" + jourTxt(e)[1], {}, jourTxt(e)[0]))] : [h("span.v", {}, nombre(e.valeur)), moi ? null : texteDirect(e, false)]));
  // 11.3 : la dernière version reçue s'affiche tout de suite (plus de « Chargement… » à chaque passage sur la page) ;
  // le classement à jour est relu en arrière-plan et la remplace dès qu'il arrive
  let blocPrec = null, ro = null;
  const dessiner = d => {
    const r = d.r, coupes = d.coupes || {};
    let l = (d.l || []).map(e => ({ ...e }));
    const precDe = {}; if (r) r.liste.forEach((e, k) => { precDe[e.uid] = 1 + r.liste.findIndex(x => Classements.memeRang(x, e)); });
    if (blocPrec) { blocPrec.remove(); blocPrec = null; }
    if (r) {
      const med = ["🥇", "🥈", "🥉"];
      blocPrec = h("div.cl-prec", {}, h("div.cl-prec-t", {}, h("b", {}, "Semaine dernière")),
        h("div.cl-prec-p", {}, h("div.cl-prec-g", {}, ...r.liste.slice(0, 3).map((e, k) => h("span", {}, med[k] + " " + capitaliser(e.pseudo)))), r.rang ? h("span.cl-prec-m", {}, "Toi : ", h("b", {}, r.rang === 1 ? "1er" : r.rang + "e")) : null));  // 9.26 : « Toi » sur la ligne du podium, à droite
      (tete || corps).before(blocPrec);  // le résumé d'abord, puis les intitulés de colonnes et le tableau (les intitulés ne coupent pas la lecture)
    }
    const moiUid = Compte.email() ? FB.uid : null;
    // 11.13 : ma ligne garde mon score déjà établi (record) tant que la série en cours ne l'a pas dépassé (avant : « Toi » repartait de 0, rang et points à dépasser faux)
    if (live) { const rec = Math.max(Number((l.find(e => moiUid && e.uid === moiUid) || {}).valeur) || 0, Number(lireStats().marathon.meilleur_points) || 0); l = l.filter(e => !moiUid || e.uid !== moiUid); l.push({ uid: moiUid, pseudo: pseudo(), valeur: Math.max(live.valeur, rec), vivant: true }); l.sort((a, b) => b.valeur - a.valeur || (a.vivant ? -1 : 1)); }
    const rangDe = i => 1 + l.findIndex(x => x.valeur === l[i].valeur && (live || type !== "mdj" || (x.moy ?? 9) === (l[i].moy ?? 9) && (x.temps ?? 1e9) === (l[i].temps ?? 1e9)));  // ex aequo : même rang
    const i = l.findIndex(e => (live ? e.vivant : e.uid === moiUid) && (live || moiUid));
    const lignes = l.map((e, k) => ligne(Object.assign(e, { coupes: coupes[e.uid] || 0, prec: precDe[e.uid] || null }), rangDe(k), k === i));  // 9.8 : tout le classement (5 lignes visibles, on fait défiler ; ma ligne reste collée en haut ou en bas)
    const defil = corps.scrollTop;
    corps.replaceChildren(...(lignes.length ? lignes : [h("div.t2", { style: { fontSize: "13px", padding: "6px 8px" } }, "Personne pour le moment.")]));
    corps.scrollTop = defil;  // remplacé sans faire sauter la liste
    // 10.0 : cadre de 5 lignes exactement (sinon le haut de la 5e dépassait derrière ma ligne collée en bas)
    // 10.8 : hauteur réelle des 5 premières lignes (lignes de hauteurs différentes, polices chargées après coup, bloc affiché plus tard…), recalculée à chaque changement de taille
    const ajuster = () => {
      if (lignes.length <= 5) { corps.style.maxHeight = "none"; return; }
      // 11.21 : somme des hauteurs des 5 premières lignes (avant : écart des offsetTop, faussé quand ma ligne collée y figure et que la liste défile → cadre réduit à 2 lignes)
      const cs = getComputedStyle(corps), ecart = parseFloat(cs.rowGap) || 0, hs = lignes.slice(0, 5).map(x => x.offsetHeight);
      if (hs.every(x => x > 0)) corps.style.maxHeight = `${Math.ceil(hs.reduce((a, x) => a + x, 0) + 4 * ecart)}px`;
    };
    ajuster(); requestAnimationFrame(ajuster); setTimeout(ajuster, 400); setTimeout(ajuster, 1500);
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(ajuster);
    if (ro) ro.disconnect();
    if (window.ResizeObserver) { ro = new ResizeObserver(() => ajuster()); lignes.slice(0, 5).forEach(x => ro.observe(x)); const r0 = ro; nettoyageEcran.push(() => r0.disconnect()); }
    if (live) { const devant = i > 0 ? l[i - 1] : null; note.textContent = devant ? `Encore ${nombre(devant.valeur - l[i].valeur + 1)} pts pour dépasser ${capitaliser(devant.pseudo)}` : "Tu es en tête !";
      b.rang = i + 1; b.devant = devant; b.moi = l[i].valeur; b.liste = l; b.rangs = l.map((_, k) => rangDe(k)); setTimeout(() => b.dispatchEvent(new Event("pret")), 0); }  // 11.3 : après coup (le dessin depuis la mémoire se fait avant que l'appelant écoute)
    else if (!Compte.email()) note.textContent = "Crée un compte pour apparaître dans le classement.";
    else note.textContent = "";  // 9.6 : « Ta série en cours » et « Ton record » retirés (doublons avec le tableau)
  };
  const cle = `smout_cl_${type}${mdj ? "_" + lundiDe() : ""}`;  // semaine du classement hebdo : pas d'ancienne semaine affichée un lundi
  let cache = null; try { cache = JSON.parse(localStorage.getItem(cle) || "null"); } catch (e) {}
  if (mdj) try { Object.keys(localStorage).filter(k => k.startsWith("smout_cl_mdj_") && k !== cle).forEach(k => localStorage.removeItem(k)); } catch (e) {}  // semaines passées
  if (cache && cache.l) { dessiner(cache); b.classList.add("cl-cache"); }
  (async () => {
    if (!(await FB.jeton())) { if (!cache) corps.replaceChildren(h("div.t2", { style: { fontSize: "13px", padding: "6px 8px" } }, "Hors ligne")); return; }
    await Classements.pousser();
    const r = mdj ? await Classements.semainePrecedente().catch(() => null) : null;  // 9.25 : semaine dernière (podium, ma place, place de chacun)
    let l; try { l = mdj ? await Classements.lireHebdo(lundiDe()) : await Classements.lire(type); } catch (e) { if (!cache) corps.replaceChildren(h("div.t2", { style: { fontSize: "13px", padding: "6px 8px" } }, "Hors ligne")); return; }
    const coupes = mdj ? await Classements.premieres().catch(() => ({})) : {};
    const d = { l, r, coupes };
    try { localStorage.setItem(cle, JSON.stringify(d)); } catch (e) {}
    if (!cache || JSON.stringify(cache) !== JSON.stringify(d)) dessiner(d);  // rien ne bouge si rien n'a changé
    b.classList.remove("cl-cache"); b.dataset.frais = "1";
  })();
  return b;
}
// 10.5 : « Podium » de la fiche joueur : coupes or, argent et bronze en colonne, nombre de 1res, 2es et 3es places hebdo à droite
const COULEURS_COUPES = ["#E8B730", "#AEB6BF", "#C4793A"];
function coupe(couleur, t = 17) {
  return `<svg width="${t}" height="${t}" viewBox="0 0 24 24" aria-hidden="true"><path fill="${couleur}" stroke="rgba(0,0,0,.25)" stroke-width=".8" d="M6 3h12v2h3v2.5c0 2.6-1.9 4.7-4.4 5A6 6 0 0 1 13 15.9V18h3.5v3h-9v-3H11v-2.1a6 6 0 0 1-3.6-3.4C4.9 12.2 3 10.1 3 7.5V5h3V3Zm0 4H5v.5c0 1.4.8 2.6 2 3.1A6 6 0 0 1 6 9V7Zm12 0v2c0 .6-.1 1.1-.2 1.6 1.2-.5 2.2-1.7 2.2-3.1V7h-2Z"/></svg>`;
}
function statPodium(n) {
  const col = h("div.podium-coupes", {}, ...[0, 1, 2].map(k => h("div.pc-l", {}, h("span.pc-c", { html: coupe(COULEURS_COUPES[k]) }), h("span.pc-n", {}, String(n[k] || 0)))));
  return h("div.stat", {}, h("div.caps", {}, "Podium"), col);
}
// 10.6 : grille du jour d'un ami dans sa fiche : les couleurs, les lettres sur demande
function blocGrilleAmi(g, moi = false) {
  const lignes = g.l.split(",").map(x => x.split(":")).filter(x => x.length === 2);
  const grille = h("div.mdj-grille.grille-ami"); let montre = false;
  const tl = typeof g.t === "string" && g.t ? g.t.split(",").map(x => x === "" ? null : Number(x)) : [];  // 11.16 : temps de chaque essai
  const dessiner = () => grille.replaceChildren(grilleTemps(lignes, tl, { taille: 24, lettres: montre, largeur: Math.min(innerWidth, 560) - 70 }));
  const voir = bouton("Afficher les lettres", () => { montre = !montre; dessiner(); voir.textContent = montre ? "Masquer les lettres" : "Afficher les lettres"; }, { variante: "discret", largeur: 200 });
  dessiner();
  return h("div.bloc-grille-ami", {}, h("div.caps", {}, moi ? "Ta grille du jour" : "Sa grille du jour"), h("div.gras", {}, g.v ? `Trouvé en ${g.e} essai${g.e > 1 ? "s" : ""} ✓` : "Pas trouvé aujourd'hui"),
    ...(lignes.length ? [grille, voir] : [h("div.t2", {}, "Grille non enregistrée (jouée sur une ancienne version)")]));
}
// fiche joueur : ancienneté, meilleure série, record marathon ; « Ajouter en ami »
let ficheJeton = 0, ficheOuverte = null;  // 11.16 : une seule fiche à la fois (plusieurs clics de suite : la dernière gagne)
async function ficheJoueur(uid) {
  const mon = ++ficheJeton, la = endroit(); if (ficheOuverte) { ficheOuverte.remove(); ficheOuverte = null; }
  const [pr, cm, cr, places, cd] = await Promise.all([FB.get(`${SOCLE}profils/${uid}`).then(x => x || FB.get(`${V7}profils/${uid}`)), FB.get(`classements/mdj/${uid}`), FB.get(`classements/marathon/${uid}`), Classements.places().catch(() => ({})), FB.get(`classements/marathon_live/${uid}`).catch(() => null)]);
  if (mon !== ficheJeton || endroit() !== la) return;  // (11.27 : partie lancée entre-temps : la fiche ne s'ouvre pas dessus)
  const p = pr || {}, nom = capitaliser(p.pseudo || (cm || {}).pseudo || (cr || {}).pseudo || "?");
  const depuis = p.cree ? new Date(p.cree).toLocaleDateString("fr-FR", { month: "long", year: "numeric" }) : null;
  const moi = uid === FB.uid, msg = h("div.gras", { style: { fontSize: "14px", minHeight: "18px", color: "var(--succes)" } });
  // 9.15 : déjà ami ou demande déjà envoyée → vérifié dans la base avant de proposer « Ajouter en ami »
  const [ami, envoyee] = moi || !Compte.email() ? [false, false] : await Promise.all([FB.get(`${SOCLE}amis/${FB.uid}/${uid}`), FB.get(`${SOCLE}amis_demandes/${uid}/${FB.uid}`)]);
  // 11.31 : marathon : le plus haut entre le record terminé et la série en cours (choisi par Victor), comme dans le classement (sans la mention « en cours », demandé par Victor)
  const record = Math.max(marathonConforme(cr) ? Number(cr.score) || 0 : 0, moi ? Number(lireStats().marathon.meilleur_points) || 0 : 0), maSerie = moi ? (lireConfig().marathon_en_cours || {}).etat : null;
  const serie = Math.max(maSerie ? Number(maSerie.score) || 0 : 0, moi && lireConfig().marathon_direct_fini ? 0 : Number((cd || {}).score) || 0);  // (série finie sans réseau : sa ligne n'est pas encore effacée)
  const statMarathon = stat("Record marathon", nombre(Math.max(record, serie)), "var(--mal-t)", 28);
  // 10.6 : grille du jour d'un ami, visible seulement quand j'ai moi aussi fini le mot du jour (vérifié par la base)
  let grilleAmi = null;
  if (ami || moi) {  // 11.16 : sa propre fiche montre aussi la grille du jour
    const auj = aujourdhui(), fini = lireConfig().last_mdj === auj;  // 10.7 : « fini » = mot du jour joué aujourd'hui (toujours synchronisé), plus seulement la grille gardée sur l'appareil
    if (fini) await Classements.pousser().catch(() => {});
    const g = fini ? await FB.get(`mdj_grilles/${auj}/${uid}`).catch(() => null) : null;
    if (g && typeof g.l === "string") grilleAmi = blocGrilleAmi(g, moi);
    else if (moi) grilleAmi = h("div.t2.grille-ami-verrou", {}, fini ? "Ta grille apparaîtra dans un instant" : "Tu n'as pas encore joué le mot du jour");
    else if (!fini && (cm || {}).jour === auj) grilleAmi = h("div.t2.grille-ami-verrou", {}, "🔒 Finis le mot du jour pour voir sa grille");
    else if (fini && (cm || {}).jour === auj) grilleAmi = h("div.t2.grille-ami-verrou", {}, "Sa grille apparaîtra à sa prochaine connexion");
  }
  if (mon !== ficheJeton || endroit() !== la) return;  // (11.27 : partie lancée entre-temps : la fiche ne s'ouvre pas dessus)
  let o;
  const btns = [bouton("Fermer", () => { o.remove(); if (ficheOuverte === o) ficheOuverte = null; }, { variante: "discret", largeur: 120 })];
  if (ami) msg.textContent = "Vous êtes amis ✓";
  else if (envoyee) msg.textContent = "Demande d'ami envoyée ✓";
  else if (!moi && Compte.email()) { const b = bouton("Ajouter en ami", async () => { const e = await Amis.demander(uid);
      msg.style.color = e && !e.startsWith("✓") ? "var(--danger)" : "var(--succes)"; msg.textContent = e ? (e.startsWith("✓") ? e.slice(2) + " ✓" : e) : "Demande envoyée ✓"; b.remove(); }, { largeur: 180 }); btns.push(b); }
  o = superposition(h("div.fiche", {}, avatar(nom, 64, 3), h("div.titre", { style: { fontSize: "26px" } }, nom, flamme(serieEnCours(cm), ".grande")), h("div.t2", {}, depuis ? `Joueur depuis ${depuis}` : "Ancienneté inconnue"),
    h("div.stats2", {}, stat("Total de mots du jour trouvés", String((cm || {}).trouves || 0), "var(--bleu-t)", 28), statPodium(places[uid] || [0, 0, 0]), statMarathon), grilleAmi, msg,
    h("div.ligne", { style: { gap: "10px", justifyContent: "center" } }, btns)), 420);
  o.classList.add("fiche-joueur", "voile-resume"); o.montrer(); ficheOuverte = o;  // 11.16 : fenêtre sur la page (fond voilé), un appui à côté la ferme
  o.addEventListener("click", ev => { if (ev.target === o) { o.remove(); if (ficheOuverte === o) ficheOuverte = null; } });
}
/* 10.0 : vraies notifications (Web Push), même appli fermée : demande d'ami, ami accepté, invitation, dépassement au Marathon (11.35), rappel du mot du jour.
   L'appareil s'abonne (push/<uid>/abos) ; après une demande, une acceptation ou une invitation, l'expéditeur prévient le serveur
   (NOTIFS_URL), qui vérifie l'événement dans la base avant d'envoyer. Préférences du compte : push/<uid>/prefs (communes au PC). */
const PREFS_NOTIFS = { ami: true, accepte: true, invitation: true, marathon: true, rappel: true, heure: 19 };
const Notifs = {
  possible() { return "serviceWorker" in navigator && "PushManager" in window && "Notification" in window && window.isSecureContext; },
  iosNavigateur() { return /iPhone|iPad|iPod/.test(navigator.userAgent) && !navigator.standalone && !matchMedia("(display-mode: standalone)").matches; },
  bloquees() { return "Notification" in window && Notification.permission === "denied"; },
  id(e) { let x = 0; for (const c of e) x = (x * 31 + c.charCodeAt(0)) >>> 0; return "a" + x.toString(36) + e.length.toString(36); },
  async abonnement() {
    try { const r = await navigator.serviceWorker.getRegistration(); return r ? await r.pushManager.getSubscription() : null; } catch (e) { return null; }
  },
  async actives() { return this.possible() && Notification.permission === "granted" && !!(await this.abonnement()); },
  async activer() {  // renvoie null (activées) ou un message d'erreur
    try {
      if (await Notification.requestPermission() !== "granted") return "Notifications refusées : autorise-les pour ce site dans les réglages du navigateur.";
      const reg = await Promise.race([navigator.serviceWorker.ready, new Promise(r => setTimeout(r, 8000))]);
      if (!reg) return "Le jeu n'est pas encore installé sur cet appareil : recharge la page puis réessaie.";
      if (!(await this.abonner(reg))) return PAS_DE_RESEAU;
      majConfig({ notifs_voulues: true }); await this.journal("active", true); this.noter("active"); this.publierJoue(); return null;
    } catch (e) { return "Impossible d'activer les notifications sur cet appareil."; }
  },
  // abonnement de l'appareil (le même s'il existe déjà) enregistré dans la base : true si c'est fait
  async abonner(reg, neuf = false) {
    let abo = await reg.pushManager.getSubscription();
    if (abo && neuf) { try { await abo.unsubscribe(); } catch (e) {} abo = null; }  // 11.10 : abonnement mort (refusé par le service de notifications)
    if (!abo) {
      const cle = (await (await fetchLimite(`${NOTIFS_URL}/cle`)).json()).cle;
      const brut = atob(cle.replace(/-/g, "+").replace(/_/g, "/") + "=".repeat((4 - cle.length % 4) % 4));
      abo = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: Uint8Array.from(brut, c => c.charCodeAt(0)) });
    }
    const j = abo.toJSON(), id = this.id(j.endpoint);
    const ok = await FB.ok("PUT", `push/${FB.uid}/abos/${id}`, { e: j.endpoint, k: j.keys.p256dh, a: j.keys.auth, t: SV });
    if (ok) {  // abonnement enregistré par cet appareil ; 11.36 : le précédent, remplacé, ne reste plus sur le compte (le serveur y envoyait pour rien)
      const vieux = lireConfig().notifs_abo; majConfig({ notifs_abo: id });
      if (vieux && vieux !== id) FB.ok("DELETE", `push/${FB.uid}/abos/${vieux}`);
    }
    return ok;
  },
  /* 11.10 : le serveur efface un abonnement que le service de notifications refuse (410 : désabonné ou expiré). Si c'est celui que cet
     appareil avait enregistré, le renvoyer ne sert à rien : on en prend un neuf. */
  async mort(reg) {
    const abo = await reg.pushManager.getSubscription(); if (!abo) return false;
    const id = this.id(abo.toJSON().endpoint); if (lireConfig().notifs_abo !== id) return false;
    const r = await FB.req("GET", `push/${FB.uid}/abos/${id}`); return !!r.ok && r.data === null;
  },
  /* 10.10 : notifications activées sur cet appareil (ou autorisées avant la 10.10) mais abonnement perdu (« Mettre à jour » le supprimait)
     ou effacé par le serveur : on se réabonne sans rien demander, au lancement puis au premier geste si le navigateur l'exige */
  /* 11.36 : l'autorisation de l'appareil peut disparaître puis revenir (cause inconnue), parfois après notre contrôle du lancement : on se réabonne dès qu'elle
     revient, seulement si le joueur a activé les notifications dans SMOUT. */
  async surveiller() {
    try { this.etat = await navigator.permissions.query({ name: "notifications" }); this.etat.addEventListener("change", () => { this.repare = false; this.signaler(); this.journal("autorisation"); this.revenue(); }); } catch (e) {}
    await this.journal("ouverture");
  },
  revenue() { if (lireConfig().notifs_voulues !== true || !("Notification" in window) || Notification.permission !== "granted") return false; this.reparer("autorisation"); return true; },
  attendre() {  // au cas où le navigateur ne signale pas le changement : contrôlée pendant 30 s
    if (this.attente || lireConfig().notifs_voulues !== true) return; let n = 0;
    this.attente = setInterval(() => { if (this.revenue() || ++n >= 20) { clearInterval(this.attente); this.attente = null; } }, 1500);
  },
  async retour() { await this.journal("retour"); if (!this.repare || (lireConfig().notifs_voulues === true && !(await this.abonnement()))) this.reparer("retour"); },
  signaler() { document.dispatchEvent(new Event("smout-notifs")); },  // Réglages ouverts : interrupteur à jour
  async reparer(quand = "lancement") {
    if (this.enReparation || !this.possible() || !Compte.email()) return;
    const perm = Notification.permission, voulues = lireConfig().notifs_voulues;
    if (perm !== "granted" || voulues === false) { if (quand === "lancement") this.noter(voulues === false ? "coupees" : "perm"); if (perm !== "granted") this.attendre(); return; }
    this.enReparation = true; let etape = "jeton", avant = "?";
    try {
      if (!FB.uid) await FB.jeton();
      etape = "sw"; const reg = await Promise.race([navigator.serviceWorker.ready, new Promise(r => setTimeout(r, 8000))]);
      if (!reg) throw new Error("service worker pas prêt");
      etape = "lecture"; const abo = await reg.pushManager.getSubscription(), mort = abo ? await this.mort(reg) : false;
      avant = !abo ? "absent" : mort ? "mort" : "present";
      etape = "abonner"; if (!(await this.abonner(reg, mort))) throw new Error("enregistrement refusé ou réseau");
      this.repare = true; this.signaler(); await this.journal("abonne:" + quand); if (avant !== "present" || quand === "lancement") this.noter(`ok:${quand}`, avant);
      return;
    } catch (e) { this.noter(`echec:${etape}:${quand}`, avant, String((e && e.message) || e)); } finally { this.enReparation = false; }
    if (!this.geste) { this.geste = true; document.addEventListener("pointerdown", () => { if (!this.repare) this.reparer("geste"); }, { once: true }); }
  },
  /* 11.11 : relevé de l'état des notifications de cet appareil (push/<uid>/diag/<appareil>), lu par « Inspecter un compte » :
     autorisation, abonnement trouvé (présent / absent / mort), étape réussie ou ratée. Sert à comprendre les abonnements perdus. */
  /* 11.36 : historique de l'appareil (gardé sur l'appareil, envoyé avec le relevé, champ h) pour dater une coupure : une ligne par état, « première fois>dernière fois
     événement autorisation abonnement appli|navigateur choix » (secondes ; 30 dernières lignes). Rien d'autre que l'état des notifications n'y est noté. */
  suite: Promise.resolve(),
  journal(ev, toujours = false) {
    return this.suite = this.suite.then(async () => {
      if (!this.possible() || (lireConfig().notifs_voulues === undefined && !lireConfig().notifs_journal && Notification.permission !== "granted")) return;  // jamais activées ici : rien à suivre
      const a = await Promise.race([this.abonnement(), sommeil(2000)]), t = Math.floor(Date.now() / 1000), c = lireConfig(), appli = navigator.standalone || matchMedia("(display-mode: standalone)").matches;
      const etat = [Notification.permission, a ? this.id(a.endpoint || a.toJSON().endpoint).slice(0, 8) : "-", appli ? "appli" : "navigateur", c.notifs_voulues === true ? "oui" : c.notifs_voulues === false ? "non" : "?"].join(" ");
      const l = Array.isArray(c.notifs_journal) ? c.notifs_journal.slice() : [], d = String(l.at(-1) || "").match(/^(\d+)>\d+ (\S+) (.*)$/);
      if (d && d[3] === etat && !toujours) l[l.length - 1] = `${d[1]}>${t} ${d[2]} ${etat}`; else l.push(`${t}>${t} ${String(ev).slice(0, 22)} ${etat}`);
      majConfig({ notifs_journal: l.slice(-30) });
    }).catch(() => {});
  },
  async noter(etape, abo, err) {
    if (!FB.uid || !Compte.email()) return;
    await this.suite;
    let app = lireConfig().notifs_appareil; if (!app) { app = "p" + Math.random().toString(36).slice(2, 12); majConfig({ notifs_appareil: app }); }
    const d = { t: SV, v: String(VERSION_APP).slice(0, 10), perm: String(("Notification" in window && Notification.permission) || "?").slice(0, 10), etape: String(etape).slice(0, 30) };
    const h = lireConfig().notifs_journal; if (Array.isArray(h) && h.length) d.h = h.join("\n").slice(-3000);
    if (abo) d.abo = String(abo).slice(0, 12); if (err) d.err = String(err).slice(0, 120);
    FB.ok("PUT", `push/${FB.uid}/diag/${app}`, d);
  },
  async desactiver() {
    majConfig({ notifs_voulues: false });
    const a = await this.abonnement(); if (!a) return;
    await FB.ok("DELETE", `push/${FB.uid}/abos/${this.id(a.endpoint)}`); try { await a.unsubscribe(); } catch (e) {}
    await this.journal("coupe", true);
  },
  async lirePrefs() { return Object.assign({}, PREFS_NOTIFS, Compte.email() ? await FB.get(`push/${FB.uid}/prefs`) || {} : {}); },
  enregistrerPrefs(p) {
    let fuseau = "Europe/Paris"; try { fuseau = Intl.DateTimeFormat().resolvedOptions().timeZone || fuseau; } catch (e) {}
    return FB.ok("PUT", `push/${FB.uid}/prefs`, { ami: !!p.ami, accepte: !!p.accepte, invitation: !!p.invitation, marathon: p.marathon !== false, rappel: !!p.rappel, heure: p.heure, fuseau: fuseau.slice(0, 60) });
  },
  // l'expéditeur prévient le serveur (sans attendre : le jeu continue même s'il ne répond pas)
  async envoyer(type, cible, code) {
    if (!Compte.email() || !cible) return;
    try { const t = await FB.jeton(); if (t) fetch(`${NOTIFS_URL}/notifier`, { method: "POST", headers: { Authorization: `Bearer ${t}`, "Content-Type": "application/json" }, body: JSON.stringify({ type, cible, code: code ? String(code) : undefined }) }).catch(() => {}); } catch (e) {}
  },
  async tester() {  // 10.11 : { delai } (secondes avant la notification) ou { erreur }
    try {
      if (!(await this.abonnement())) return { erreur: "Cet appareil n'est pas abonné : coupe puis réactive l'interrupteur." };
      await this.reparer("test"); const t = await FB.jeton(); if (!t) return { erreur: PAS_DE_RESEAU };
      const r = await fetchLimite(`${NOTIFS_URL}/tester`, { method: "POST", headers: { Authorization: `Bearer ${t}` } }), j = await r.json().catch(() => ({}));
      if (r.ok) return { delai: Number(j.delai) || 20 };
      return { erreur: j.erreur === "trop_vite" ? "Attends quelques secondes avant de retester." : j.erreur === "aucun_abonnement" ? "Le serveur n'a aucun abonnement pour cet appareil : coupe puis réactive l'interrupteur." : "Le serveur de notifications ne répond pas." };
    } catch (e) { return { erreur: PAS_DE_RESEAU }; }
  },
  publierJoue() {  // pas de rappel du mot du jour s'il est déjà joué aujourd'hui (sur n'importe quel appareil)
    const c = lireConfig(); if (!Compte.email() || !FB.uid || !c.last_mdj) return Promise.resolve(false);
    return FB.ok("PUT", `push/${FB.uid}/joue`, { date: c.last_mdj, serie: Math.max(0, Number(c.mdj_serie) || 0) });
  },
  // notification touchée : ouvre la bonne page (sauf en pleine partie, le bandeau suffit)
  ouvrir(lien) {
    const q = new URLSearchParams(String(lien || "").replace(/^.*\?/, "")), salon = q.get("salon"), page = q.get("ouvrir");
    if (enJeu || !(salon || page)) return;
    if (salon && /^[0-9A-Z]{3,10}$/.test(salon)) { if (Compte.email()) M.entrerParCode(salon, true); }
    else if (page === "amis") panneauProfil("amis");
    else if (page === "marathon") menuSolo();  // 11.35 : le classement du Marathon y est
    else if (page === "mdj" && lireConfig().last_mdj !== aujourdhui()) solo("mdj");
  },
};
if ("serviceWorker" in navigator) navigator.serviceWorker.addEventListener("message", e => { if (e.data && e.data.smout === "ouvrir") Notifs.ouvrir(e.data.lien); });

const notificationsAmis = () => Amis.nbNotifications();
const majPastilleAmis = () => Amis.signaler();  // 11.8 : pastille, bandeau et panneau du socle
// panneau « Inviter des amis » pendant la partie (celui du salon est celui du socle) : amis en ligne d'abord
function panneauInviter() {
  const liste = h("div.liste-inv"), t = h("div.tiroir.tiroir-inviter.cache", {}, h("div.tete-tiroir", {}, h("span", {}, "Inviter des amis"), icone("fermer", () => t.classList.add("cache"), false, "Fermer")), liste,
    );  // 9.14 : plus de « Ils rejoignent sans taper le code… »
  const invites = new Set();
  t.ouvrir = async () => {
    t.classList.remove("cache"); await Amis.charger();
    const ids = Object.keys(Amis.liste).sort((a, b) => Number(Amis.statut(Amis.profils[b])[2]) - Number(Amis.statut(Amis.profils[a])[2]));
    liste.replaceChildren(...(ids.length ? ids.map((u, i) => { const p = Amis.profils[u] || {}, [st, cls, on] = Amis.statut(p);
      const zone = h("div.act");
      const maj = () => zone.replaceChildren(invites.has(u) ? h("span.t2.invite-ok", { style: { fontSize: "14px", color: "var(--succes)" } }, "Invité ✓")
        : (b => { b.classList.add("btn-inviter"); return b; })(bouton("Inviter", async () => { if (await M.inviter(u)) { invites.add(u); maj(); } }, { variante: on ? undefined : "discret", largeur: 92 })));
      maj(); return h("div.ami", {}, avatar(p.pseudo || "?", 32, i), h("div", {}, h("div.n", {}, capitaliser(p.pseudo || "?")), h("div.st", {}, h("span.pt." + cls), st)), zone); })
      : [h("div.t2", { style: { fontSize: "14px" } }, Compte.email() ? "Pas encore d'amis : ajoute-les depuis l'écran Amis." : "Crée un compte pour avoir des amis.")]));
  };
  document.body.append(t); nettoyageEcran.push(() => t.remove()); return t;
}

/* ---------- salon (11.9 : écran du socle) : panneau « Réglages de la partie » de SMOUT (mode de jeu et tuiles) */
const REGLAGES_SALON = { game_mode: "CLASSIQUE", rounds: 3, essais: 8, min: 6, max: 7, timer: 180, piege_cache: false };
const DEFAUTS_MODE = { MYSTERE: [180, 3], RUSH: [120, 1], BLAST: [60, 3], PRECISION: [180, 3], CLASSIQUE: [180, 3], ELIMINATION: [90, 10], CHAINE: [150, 1], COOP: [180, 3], PIEGE: [180, 3] };
function panneauSalon({ valeurs, changer }) {
  const v0 = Object.assign({}, REGLAGES_SALON, valeurs);
  let modeActif = v0.game_mode || "CLASSIQUE", hote = false, vu = false;
  const cartes = {};
  const gm = h("div.grille-modes", {}, MODES.map(([m, n, d]) => { const c = cartes[m] = choix(n, d, () => setMode(m)); c.classList.add("mode"); c.style.setProperty("--mc", COULEURS_MODES[m]); c.style.setProperty("--mc-t", teinteLisible(COULEURS_MODES[m])); c.style.setProperty("--mc-sur", surCouleur(COULEURS_MODES[m])); return c; }));
  // bandeau du mode choisi par l'hôte (vu par les autres joueurs)
  const bNom = h("div.n"), bRegle = h("div.r");
  const bandeau = h("div.bandeau-mode", {}, h("div.caps", {}, "Mode de jeu"), bNom, bRegle);
  // réglages en tuiles « − valeur + » : l'hôte les modifie, les autres joueurs voient les mêmes tuiles sans boutons
  const cRounds = tuileReglage("Manches", 1, 10, v0.rounds ?? 3, sync), sEssais = tuileReglage("Essais", 4, 10, v0.essais ?? 8, sync);
  const sTemps = tuileReglage("Temps par manche", 15, 600, v0.timer ?? 180, sync, { fmt: mmss, valeurs: TEMPS_POSSIBLES });
  const cLettres = tuileReglage("Lettres par mot", 6, 10, [v0.min ?? 6, v0.max ?? 7], sync, { plage: true });
  [["rounds", cRounds], ["timer", sTemps], ["essais", sEssais], ["lettres", cLettres]].forEach(([k, w]) => w.dataset.cle = k);
  const regle = h("div.regle"), noteChoix = h("div.t2.note-choix"), cCache = caseACocher("Cible cachée : on choisit son mot sans savoir pour qui", !!v0.piege_cache, () => sync());
  const zoneHote = h("div", {}, h("div.caps.section", {}, "Mode de jeu"), gm, regle);
  const zoneReglages = h("div", {}, h("div.caps.section", {}, "Réglages de la partie"), h("div.grille-reglages", {}, cRounds, sTemps, sEssais, cLettres), h("div", { style: { marginTop: "10px" } }, cCache), noteChoix);
  const e = h("div.reglages-smout", {}, bandeau, zoneHote, zoneReglages);
  function majModes() {
    for (const [m, c] of Object.entries(cartes)) c.sel(m === modeActif);
    const coul = COULEURS_MODES[modeActif] || COULEURS_MODES.CLASSIQUE, zone = e.closest(".salon-partie") || e;  // couleur du mode : réglages et bouton « Lancer »
    zone.style.setProperty("--mc", coul); zone.style.setProperty("--mc-t", teinteLisible(coul));
    bNom.textContent = NOM_MODE[modeActif] || modeActif; bRegle.textContent = regle.textContent = REGLES_MODES[modeActif] || "";
    const rush = RUSHS.includes(modeActif);
    cRounds.classList.toggle("cache", rush); zone.classList.toggle("rush", rush);
    sTemps.libelle(rush ? "Temps de jeu" : modeActif === "PIEGE" ? "Temps pour deviner" : "Temps par manche");
    cRounds.libelle(modeActif === "ELIMINATION" ? "Manches max" : "Manches");
    cCache.classList.toggle("cache", modeActif !== "PIEGE" || !hote);
    noteChoix.classList.toggle("cache", modeActif !== "PIEGE" || hote);  // 9.14 : plus de « Choix du mot : sans limite de temps… »
    noteChoix.textContent = hote ? "" : cCache.valeur ? "La cible est cachée : tu ne sauras pas pour qui tu choisis." : "La cible est visible : tu sais pour qui tu choisis.";
    [cRounds, sEssais, cLettres, sTemps].forEach(w => w.activer(hote)); Object.values(cartes).forEach(c => c.disabled = !hote);
    zoneHote.classList.toggle("cache", !hote); bandeau.classList.toggle("cache", hote);
  }
  function valeursPanneau() { return { game_mode: modeActif, rounds: cRounds.valeur, essais: sEssais.valeur, min: cLettres.vmin, max: cLettres.vmax, timer: sTemps.valeur, piege_cache: cCache.valeur && modeActif === "PIEGE" }; }
  function sync() { if (hote) changer(valeursPanneau()); }
  function setMode(m) {
    if (!hote || modeActif === m) return;
    modeActif = m; sEssais.set(8); cLettres.set(6, 7);
    const [t, r] = DEFAUTS_MODE[m]; sTemps.set(t); cRounds.set(r); majModes(); sync();
  }
  [cLettres, cRounds, sEssais, sTemps].forEach(w => { const s0 = w.set; w.set = (...a) => { s0(...a); majModes(); }; });  // le bandeau suit les réglages
  // relecture du salon : les autres joueurs suivent les réglages de l'hôte ; l'hôte garde les siens (la base peut avoir un temps de retard),
  // sauf à la première lecture (réglages du salon, ex. après « Rejouer dans ce salon »)
  e.maj = (v, estHote) => {
    if (!estHote || !vu) {
      modeActif = v.game_mode || "CLASSIQUE";
      cRounds.set(v.rounds ?? 3); sEssais.set(v.essais ?? 8); cLettres.set(v.min ?? 6, v.max ?? 7); sTemps.set(v.timer ?? 180); cCache.valeur = !!v.piege_cache; cCache.classList.toggle("on", cCache.valeur);
    }
    vu = true; hote = estHote; majModes();
  };
  majModes(); return e;
}
// lancement (hôte) : ce qui s'ajoute aux réglages ; les valeurs d'une partie précédente (éliminés, paires du Mot piégé…) sont effacées
function lancerSalon(v, joueurs) {
  const ns = {}; for (const k of Object.keys(v)) if (!(k in REGLAGES_SALON)) ns[k] = null;
  Object.assign(ns, { rush_seed: 1000 + Math.floor(Math.random() * 999000), current_round: 1, start_time: FB.maintenant(), piege_cache: !!v.piege_cache && v.game_mode === "PIEGE" });
  if (v.game_mode === "PIEGE") {  // ordre circulaire tiré au hasard, puis paires « qui choisit pour qui » de la 1re manche
    const ordre = [...joueurs]; for (let i = ordre.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [ordre[i], ordre[j]] = [ordre[j], ordre[i]]; }
    Object.assign(ns, piegeReglages(ordre, joueurs, 1, ns.rush_seed, ns.start_time));
  }
  const raz = {}; for (const u of joueurs) raz[`players/${u}/rush_index`] = null;  // Rush / Chaîne : chacun repart du premier mot
  if (M.lobby) FB.patch(`lobbies/${M.lobby}`, raz);
  return ns;
}
/* 11.28 : chat pendant une manche : ni le mot, ni des indices sur ses lettres (libre dans le salon, une fois la manche finie pour tous, sur les résultats, et
   en Coopératif). Deux contrôles :
   - pour tous, sans regarder le mot à trouver (sinon un refus dirait « c'est bien ce mot », sans perdre d'essai) : lettres isolées, « commence par »…, mot du
     dictionnaire qui pourrait être la réponse (même longueur, même 1re lettre) ;
   - pour qui connaît déjà un mot (trouvé, ou choisi pour un autre) : ce mot, même déguisé : espacé, à l'envers, avec des chiffres, une faute, en plusieurs messages.
   Un client modifié peut passer outre (aucun serveur ne connaît le mot) : on ne va pas plus loin. */
const CHIFFRE_LETTRE = { 0: "O", 1: "I", 3: "E", 4: "A", 5: "S", 6: "G", 7: "T", 8: "B", 9: "G", "@": "A", "$": "S", "€": "E", "|": "I", "!": "I", L: "I" };  // (1 vaut I ou L : les deux sont confondus)
const cleChat = t => t.normalize("NFKD").toUpperCase().replace(/Œ/g, "OE").replace(/Æ/g, "AE").replace(/[013-9@$€|!L]/g, c => CHIFFRE_LETTRE[c]).replace(/[^A-Z]/g, "");
const sansDoubles = t => t.replace(/(.)\1+/g, "$1");
// nombre de fautes entre deux mots (lettre changée, oubliée, ajoutée ou deux lettres inversées)
function fautes(a, b) {
  const d = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array(b.length).fill(0)]); for (let j = 1; j <= b.length; j++) d[0][j] = j;
  for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++) {
    d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1);
  }
  return d[a.length][b.length];
}
// texte à envoyer → null, ou la raison du refus. connus : mots que ce joueur connaît ; longueur, premiere (null : inconnue) : mot qu'il cherche ; avant : ses messages de la manche
function raisonChat(texte, { connus = [], longueur = 0, premiere = null, avant = [], dico = new Set() } = {}) {
  const INDICE = "Pendant la manche, pas de lettres ni d'indices sur le mot.";
  const propre = t => t.replace(/[:;=8xX]['-]?[)(DPpOo3*|\\/]+(?![\p{L}\d])|\b[xX]+[dD]+\b|<3/gu, " ").replace(/!+(?!\p{L})/gu, " ");  // émoticônes et ponctuation
  const decouper = t => propre(t).split(/[^\p{L}\p{M}\d@$€|!'’]+/u).flatMap(m => m.split(/(?<=['’])/)).filter(m => /\p{L}/u.test(m));
  if (/[\u{1F100}-\u{1F1FF}\u249C-\u24E9]/u.test(texte) || [...texte.normalize("NFKD")].some(c => /\p{L}/u.test(c) && !/\p{Script=Latin}|ª|º/u.test(c))) return INDICE;  // lettres dessinées (🇲 🅰 ⓜ) ou d'un autre alphabet
  const mots = decouper(texte), cles = mots.map(cleChat), nets = mots.map(m => m.normalize("NFD").replace(/\p{M}/gu, "").toUpperCase());
  const plat = nets.map(m => m.replace(/['’]/g, "")).join(" ");
  if (/\b(LETTRE|VOYELLE|CONSONNE|SYLLABE|RIME|ANAGRAMME)S?\b|\b(COMMENCE|DEBUTE|FINI|TERMINE)[A-Z]* (PAR|EN)\b/.test(plat)) return INDICE;
  for (let i = 0; i < nets.length; i++) {  // lettre isolée : « un R », « R en 3 », « M A I S O N » ; pas « j'ai », « c est », « il y a »
    if (nets[i].length !== 1) continue;
    const avantLui = nets[i - 1] || "", apres = nets[i + 1] || "";
    if (/^(LE|LA|LES|UN|DU|DE|DES|DEUX|ET|AVEC|SANS)$/.test(avantLui) || apres.length === 1 && avantLui.length === 1 || !(/[AYO]/.test(nets[i]) || (/[CDJLMNST]/.test(nets[i]) && /^[AEIOUYH]./.test(apres)))) return INDICE;
  }
  // mots écrits tels quels, ou coupés en deux ou trois morceaux qui se suivent
  const suites = cles.flatMap((_, i) => [1, 2, 3].map(n => cles.slice(i, i + n)).filter(x => x.length && i + x.length <= cles.length).map(x => x.join("")));
  if (longueur) {
    const memes = new Set(); for (const m of dico) if (m.length === longueur && (!premiere || m[0] === premiere)) memes.add(cleChat(m));
    if (suites.some(x => memes.has(x) || memes.has([...x].reverse().join("")))) return `Pendant la manche, pas de mot de ${longueur} lettres${premiere ? ` en ${premiere}` : ""}.`;
  }
  const tout = [...avant.flatMap(decouper).map(cleChat), ...cles].join(""), ici = cles.join("");
  for (const c of connus.filter(Boolean)) {
    const m = cleChat(c), envers = [...m].reverse().join(""), morceau = Math.max(5, m.length - 2);
    if ([tout, ici].some(t => t.includes(m) || t.includes(envers) || sansDoubles(t).includes(sansDoubles(m)))
      || suites.some(x => (x.length >= morceau && m.includes(x)) || (Math.abs(x.length - m.length) <= 1 && x.length >= 5 && fautes(x, m) <= 1))) return "Trop proche du mot : attends la fin de la manche.";
  }
  return null;
}
function filtrerChat(texte) {
  const G = M.G, mode = (M.reglages || {}).game_mode || "CLASSIQUE"; if (!enJeu || !G || G.mancheFinie || mode === "COOP") return null;
  const piege = mode === "PIEGE", finie = G.fini || G.elimine, mot = piege ? "" : G.mot;
  const connus = piege ? [G.monMot, finie ? G.motReel : "", ...Object.values(G.mots || {}).map(x => x && x.mot)] : [...G.dejaTrouves(), finie ? mot : ""];
  return raisonChat(texte, { connus, longueur: piege ? G.piegeN : mot.length, premiere: mode === "MYSTERE" ? null : piege ? G.premiere || null : mot[0], dico: MOTS.multiBanque,
    avant: Socle.Chat.messages.filter(x => x.uid === FB.uid && x.t >= G.debut * 1000).map(x => x.texte) });
}

const MULTI = {
  reglages: REGLAGES_SALON,
  panneau: panneauSalon,
  lancer: lancerSalon,
  partie: () => { adopterReglages(M.reglages); M.reglages.round_num = Number(M.reglages.current_round || 1); partie(); },
  reprise: () => M.G && M.G.rush && M.lobby ? { rush: M.G.rush, graine: M.reglages.rush_seed } : undefined,  // Rush / Chaîne : mot en cours
  chat: { filtrer: filtrerChat, bas: 8, droite: 10 },  // 11.28 : chat du salon (socle), bouton sous la touche Entrée
  apresInvitation: (ami, code) => Notifs.envoyer("invitation", ami, code),  // vraie notification sur le téléphone de l'ami
};

/* ---------- partie */
// 11.12 : score mémorisé pour « Reprendre » dès qu'il change (avant : toutes les 5 s seulement ; appli tuée juste après un point → ancien score
// remis à la reprise, y compris celui de la partie précédente)
function noterScore() { try { if (M.lobby && !M.spectateur) M.memoriser(); } catch (e) {} }
// 11.27 : lecture redemandée tant qu'elle rate (réseau) et que l'écran attendu n'a pas changé. Avant, une seule lecture ratée au début d'une manche :
// adversaires absents jusqu'à la suivante ; en fin de partie : résultats jamais affichés
async function lirePartieSure(gen) { let d = null; while (gen === M.gen && !(d = await lirePartie())) await sommeil(400); return d; }
// 11.28 : ordinateur : ce qu'on tape dans le chat ne va pas dans la grille ; message parti pendant une partie (ou Échap) : le clavier revient au jeu
const ecritTexte = e => !!(e.target && e.target.closest && e.target.closest("input, textarea"));
document.addEventListener("keydown", e => {
  const c = e.target; if (!c || !c.classList || !c.classList.contains("chat-champ")) return;
  if (e.key === "Escape") { c.blur(); if (Socle.Chat.ouvert) Socle.Chat.basculer(false); }
  else if (e.key === "Enter") setTimeout(() => { if (enJeu && Socle.Chat.pc() && !c.value) c.blur(); }, 0);
});
// 11.28 : largeur laissée au jeu dans un salon : sur ordinateur, le chat occupe 290 px à droite
const largeurJeu = () => innerWidth - (Socle.Chat.pc() ? 290 : 0);
async function partie() {
  const gen = ++M.gen;
  while (gen === M.gen) { try { await MOTS.charger(); break; } catch (e) { await sommeil(1000); } }
  const dm = await lirePartieSure(gen);
  if (gen !== M.gen) return;
  if (dm && dm.settings) adopterReglages(dm.settings);
  const conf = M.reglages, mode = conf.game_mode || "CLASSIQUE", piege = mode === "PIEGE";
  const fl = trier(MOTS.multiListe.filter(m => m.length >= (conf.min || 6) && m.length <= (conf.max || 10)));
  const fList = fl.length ? fl : trier(MOTS.multiListe);
  const graine = conf.rush_seed || 12345;
  const motsRush = piege ? ["?".repeat(conf.max || 7)] : mode === "CHAINE" ? await motsChaine(fList, graine) : await Promise.all(Array.from({ length: 100 }, (_, i) => motGraine(fList, graine, i)));
  if (gen !== M.gen) return;
  const G = { mot: motsRush[0], rush: 0, ligne: 0, fini: false, statut: {}, round: Number(conf.round_num || 1), debut: conf.start_time || FB.maintenant(), reste: conf.timer || 180, minuteur: true, scoresBlast: M._scoresBlast || new Set() };
  G.dejaTrouves = () => RUSHS.includes(mode) ? motsRush.slice(0, G.rush) : [];  // Rush / Chaîne : les autres les cherchent peut-être encore (filtre du chat)
  M.G = G;  // état de la partie en cours (lu par les tests, comme PageJeu côté PC)
  M.dernierMot = piege ? "" : G.mot;
  G.tape = mode === "MYSTERE" ? [] : [G.mot[0]];
  const reprise = M.reprise; M.reprise = false;
  if (G.round === 1 && !reprise) { M.score = 0; G.scoresBlast = new Set(); FB.patch(`lobbies/${M.lobby}/players/${FB.uid}`, { score: 0 }); noterScore(); }
  M._scoresBlast = G.scoresBlast;
  if (reprise && mode === "BLAST") {  // 11.12 : page rechargée (appli tuée) puis « Reprendre » : les points Blast de la manche déjà gagnée sont dans le score repris, on ne les recompte pas
    const rw = (dm || {}).round_wins || {}, r = (!Array.isArray(rw) && (rw[`r${G.round}`] || rw[String(G.round)])) || {};
    if (FB.uid in r) G.scoresBlast.add(G.round);
  }
  // 9.20 : en reprenant une partie quittée, on retrouve où on en était (mot en cours, essais, manche finie) : plus de mot remis à zéro ni de point regagné
  const dejaMoi = (((dm || {}).players || {})[FB.uid]) || {}, dejaFini = !!(((dm || {}).fini_states || {})[FB.uid]);
  if (RUSHS.includes(mode)) {
    const px = M.repriseExtra || {}, memo = px.graine === conf.rush_seed ? Number(px.rush) || 0 : 0;  // 11.9 : mémorisé par le socle (multi.reprise)  // la page a pu se fermer (fiche du joueur effacée)
    const ri0 = reprise ? Math.max(memo, Number.isInteger(dejaMoi.rush_index) ? dejaMoi.rush_index : 0) : 0, ri = ri0 > 0 && ri0 < motsRush.length ? ri0 : 0;
    if (ri) { G.rush = ri; G.mot = M.dernierMot = motsRush[ri]; G.tape = [G.mot[0]]; }
    else FB.patch(`lobbies/${M.lobby}/players/${FB.uid}`, { rush_index: 0 });
  }
  G.elimine = mode === "ELIMINATION" && (conf.elimines || []).includes(FB.uid);
  if (mode === "ELIMINATION" && G.round > 1 && !G.elimine) { M.score = G.round - 1; FB.patch(`lobbies/${M.lobby}/players/${FB.uid}`, { score: M.score }); noterScore(); }  // 1 point par manche survécue
  G.coopN = 0; G.coopAttente = []; G.coopMd = {}; G.coopSig = "";
  if (piege) {  // Mot piégé : chacun choisit le mot de sa cible, puis devine celui qu'on lui a choisi
    G.piegeDe = Object.assign({}, conf.piege_de || {}); G.piegeId = conf.piege_id || ""; G.piegeFin = Number(conf.piege_fin_choix || PIEGE_FIN_INFINIE) / 1000;
    G.piegeCible = Object.keys(G.piegeDe).find(t => G.piegeDe[t] === FB.uid) || null;
    G.mots = {}; G.lectures = {}; G.envoyes = new Set(); G.recaps = new Set(); G.secours = new Set(); G.essaisTxt = {}; G.pretEnvoye = {};
    G.monMot = ""; G.choix = []; G.choixEnvoi = false; G.attenteVerdict = null; G.motReel = ""; G.premiere = ""; G.piegeN = 0; G.attenteRecap = null; G.casesChoix = [];
    G.phase = G.piegeCible && FB.uid in G.piegeDe ? "choix" : "spectateur"; G.etatPiege = null;
  }

  const spect = M.spectateur;  // 9.1 : on regarde la partie (pas de grille à soi ni de clavier ; les grilles de tous les joueurs occupent la place)
  // 9.18 : qui ne joue plus (spectateur, éliminé, hors manche de Mot piégé) voit tout : le mot, les lettres de chacun, qui a choisi le mot de qui
  const omni = spect || G.elimine || (piege && G.phase === "spectateur");
  const bMot = h("div.mot-omni.cache");
  function majMotOmni() {
    if (!omni || piege || RUSHS.includes(mode)) return;
    bMot.replaceChildren("Mot à trouver : ", ...(mode === "MYSTERE" ? [h("span.lettre-cachee", { title: "Lettre cachée aux joueurs" }, G.mot[0]), G.mot.slice(1)] : [G.mot]));
    bMot.classList.remove("cache");
  }
  majMotOmni();
  const kh = hauteurFenetre() >= 760 ? 50 : 40, large = largeurJeu() > 900 || spect;
  let zoneMoi = null, hautTel = null;  // téléphone : hauteur laissée à ma grille par les adversaires (en haut) et le clavier (en bas), mesurée par ajusterTel
  const place = () => large && largeurJeu() > 900 ? Math.min(largeurJeu() - 330, zoneMoi && zoneMoi.isConnected && !spect ? zoneMoi.parentNode.clientWidth - 4 : 1e4) : largeurJeu() - 8;  // largeur pour ma grille : sa colonne, à côté des adversaires (11.28 : mesurée), ou toute la fenêtre
  const tailleMoi = () => Math.floor(Math.min(place() / Math.max(G.mot.length, 5) - (large ? 8 : 5), Math.max(large ? 24 : 18, Math.min(70, Math.min(58, (hautTel === null ? hauteurFenetre() - 250 - 3 * (kh + 8) : hautTel) / (conf.essais || 6) - (large ? 8 : 5), (large ? (Math.min(place(), 640) - 30) / Math.max(G.mot.length, 5) - 8 : (Math.min(largeurJeu(), 640) - 24) / Math.max(G.mot.length, 5) - 5)) * (lireConfig().user_zoom || 1)))));  // (11.27 : jamais plus large que la place)
  const info = h("div.milieu"), sM = stat("Manche", "1"), sT = stat("Temps", "00:00"), sS = stat("Score", nombre(M.score), "var(--mal-t)");
  const sCode = stat("Salon", M.lobby, "var(--texte2)");  // 9.1 : le code, pour le donner à quelqu'un qui veut regarder
  sM.set(String(G.round), null, ` / ${conf.rounds || 1}`);
  zoneMoi = h("div", { style: { marginTop: "16px" } }); let gMoi = grille(conf.essais || 6, G.mot.length, tailleMoi()); zoneMoi.append(gMoi);
  const msg = h("div.msg", { style: { margin: "10px 0 6px", fontSize: "15px" } });
  const lienDef = h("button.lien.cache", { onclick: () => window.open(`https://www.google.com/search?q=D%C3%A9finition+du+mot+${G.mot}`, "_blank") }, "Définition ↗");
  const suivant = bouton("Manche suivante", clicSuivant, { largeur: 300, hauteur: 52 }); suivant.classList.add("cache");
  const kb = clavier(ajouter, effacer, valider, kh);
  // l'hôte peut ramener tout le monde au salon en cours de partie (avec confirmation)
  const btnSalon = boutonSalon("Ramener tous les joueurs au salon ?\nLa partie en cours sera annulée.");
  const advZone = h("div" + (large ? "" : ".adv-tel"), { style: large ? { display: "grid", gap: "14px 18px", padding: spect ? "14px 12px 0" : "20px 40px 0 10px", alignContent: "start", justifyContent: spect ? "center" : null } : {} });
  const adv = {};
  const opp = Object.entries((dm || {}).players || {}).filter(([pid]) => pid !== FB.uid);
  const lignesAdv = mode === "COOP" ? 1 : conf.essais || 6;  // 10.3 : Coopératif : une ligne par joueur, tuiles plus grandes
  const dispoLarge = denses => spect ? dispositionAdv(opp.length, lignesAdv, Math.max(G.mot.length, conf.max || 7), Math.min(largeurJeu() - 32, 1500), hauteurFenetre() - 200, 44, denses)
    : dispositionAdv(opp.length, lignesAdv, Math.max(G.mot.length, conf.max || 7), Math.max(300, largeurJeu() - 640), hauteurFenetre() - 140, 0, denses);  // adaptée au nombre de joueurs
  const [colsAdv, tAdv, denseAdv] = large ? dispoLarge()
    : dispositionAdvTel(opp.length, lignesAdv, Math.max(G.mot.length, conf.max || 7), Math.min(largeurJeu(), 640) - 24, hauteurFenetre() * (piege ? (opp.length > 4 ? 0.34 : 0.3) : opp.length > 4 ? 0.25 : 0.2) * (hauteurFenetre() < 700 ? 0.7 : 1), piege ? 16 : 0);
  if (large) { advZone.style.gridTemplateColumns = `repeat(${colsAdv}, auto)`; advZone.style.rowGap = opp.length > 2 ? "14px" : "26px"; }
  else advZone.style.gridTemplateColumns = `repeat(${colsAdv}, minmax(0, 1fr))`;
  function construireAdv(pid, nom, longueur) {
    const g = grille(mode === "COOP" ? 1 : conf.essais || 6, longueur, G.tAdv || tAdv, true);  // 10.3 : Coopératif : une seule ligne (ce que le joueur tape en direct)
    if (!adv[pid]) {
      const f = !large ? [12, 12, 10] : denseAdv ? [14, 15, 12] : [17, 22, 14];
      const nm = h("div.gras", { style: { fontSize: f[0] + "px" } }, nom), sc = h("div.chiffres", { style: { fontSize: f[1] + "px", color: "var(--mal-t)" } }, "0"), et = h("div.t2", { style: { fontSize: f[2] + "px" } }), mm = h("div.gras", { style: { fontSize: (denseAdv ? 12 : 14) + "px", color: "var(--mal-t)", marginTop: denseAdv ? "0" : "4px" } });
      const slot = h("div");
      const bloc = !large ? h("div.adv", {}, h("div.ligne", { style: { gap: "6px", alignItems: "baseline", justifyContent: "center" } }, nm, sc), slot, et, mm)  // téléphone : cadre compact
        : denseAdv ? h("div", { style: { display: "flex", flexDirection: "column", gap: "3px" } }, h("div.ligne", { style: { gap: "8px", alignItems: "baseline" } }, nm, sc), slot, et, mm)
        : h("div.ligne", { style: { alignItems: "flex-start", gap: "16px" } }, slot, h("div", {}, nm, sc, et, mm));
      advZone.append(bloc); adv[pid] = { bloc, slot, nm, sc, et, mm };
    }
    adv[pid].slot.replaceChildren(g); adv[pid].g = g; adv[pid].longueur = longueur;
    if (enJeu) ajusterTel();
  }
  opp.forEach(([pid, p]) => construireAdv(pid, capitaliser(p.name), G.mot.length));
  // thème de chaque joueur : la grille de l'adversaire garde SES couleurs (variables CSS posées sur sa grille)
  function themeAdv(a, th) {
    const sig = JSON.stringify(th || null); if (!th || typeof th !== "object" || a.thS === sig) return; a.thS = sig;
    for (const [k, v] of Object.entries(CLES_THEME)) { const c = th[k]; if (typeof c === "string" && /^#[0-9a-fA-F]{6}$/.test(c)) a.slot.style.setProperty("--" + v.replace(/_/g, "-"), c); }
    for (const [v, base] of [["ombre-bien", "bien"], ["ombre-mal", "mal"]]) a.slot.style.setProperty("--" + v, a.slot.style.getPropertyValue("--" + base));
    a.slot.style.background = a.slot.style.getPropertyValue("--fond"); a.slot.style.padding = "4px"; a.slot.style.borderRadius = "8px";
  }
  opp.forEach(([pid, p]) => themeAdv(adv[pid], p.theme));
  FB.patch(`lobbies/${M.lobby}/players/${FB.uid}`, { theme: palettePublique(), frappe: null });  // mon thème, pour les autres joueurs
  let frappeEnv = null, frappeProg = null, frappeVoulue = "";
  // publie (au plus 5 fois par seconde) la ligne en cours de frappe : Mot piégé (devinette) et, depuis la 9.3, tous les modes
  // sauf Rush/Chaîne (chacun son mot) et Coopératif (grille commune). Les autres ne la voient qu'une fois LEUR manche finie (pas de triche).
  function piegeFrappe() {
    if (spect || RUSHS.includes(mode) || (piege && G.phase !== "devine")) return;  // 10.3 : en Coopératif aussi (chacun voit ce que l'équipe tape)
    frappeVoulue = (G.attenteVerdict == null && !G.fini) ? G.tape.join("") : "";
    if (frappeProg === null && frappeVoulue !== frappeEnv) frappeProg = setTimeout(() => { frappeProg = null; if (frappeVoulue !== frappeEnv && enJeu && gen === M.gen) { frappeEnv = frappeVoulue; FB.patch(`lobbies/${M.lobby}/players/${FB.uid}`, { frappe: frappeVoulue || null }); } }, 200);
  }
  // une fois la devinette lancée, le mot à trouver de chaque autre joueur s'affiche sous sa grille (jamais le nôtre : la base le refuse)
  function piegeMajMotsAutres(d) {
    if (!piegeFinConnue()) return;
    const cache = !!conf.piege_cache, pret = d.piege_pret || {};
    for (const [pid, a] of Object.entries(adv)) {
      if (!(pid in pret)) continue;
      if (pid === G.piegeCible && !cache && G.monMot) continue;  // « Ton mot : … » est déjà affiché sous sa grille
      const sec = piegeMot(pid); if (!sec) continue;
      const de = omni ? capitaliser(piegeNoms(d)[G.piegeDe[pid]] || "?") : "";  // 9.18 : qui a choisi ce mot (vue omnisciente)
      const txt = de ? `${de} → ${capitaliser(piegeNoms(d)[pid] || "?")} : ${sec.mot}` : (denseAdv ? "Mot : " : "Mot à trouver : ") + sec.mot; if (a.mm.textContent !== txt) a.mm.textContent = txt;
    }
  }
  const zm = h("span.t2.zm-pct", { style: { fontSize: "13px", minWidth: "44px", textAlign: "center" } }, `${Math.round((lireConfig().user_zoom || 1) * 100)} %`);
  const retailler = () => { const c = tailleMoi(); gMoi.cases.flat().forEach(t => t.taille(c)); G.casesChoix?.forEach?.(t => t.taille(c)); };
  const zoom = d => { const z = Math.round(Math.max(0.6, Math.min(1.6, (lireConfig().user_zoom || 1) + d)) * 100) / 100; majConfig({ user_zoom: z }); zm.textContent = `${Math.round(z * 100)} %`; retailler(); kb.zoom(z); };
  // 9.1 : cloche de l'hôte (demandes pour regarder la partie) et panneau latéral, sans voile : le jeu reste utilisable
  const badge = h("span.badge.cache"), cloche = h("button.icone.cloche.cache", { type: "button", title: "Demandes pour regarder la partie", "aria-label": "Demandes", html: svg("cloche", 22), onclick: () => tiroir.classList.toggle("cache") });
  cloche.append(badge);
  const listeDem = h("div.liste-dem"), titreDem = h("span", {}, "Demandes");
  const tiroir = h("div.tiroir.cache", {}, h("div.tete-tiroir", {}, titreDem, icone("fermer", () => tiroir.classList.add("cache"), false, "Fermer")), listeDem,
    h("div.t2", { style: { fontSize: "12px", marginTop: "auto" } }, "Le jeu continue : tu peux jouer pendant que ce panneau est ouvert."));
  let tInviter = null;  // 9.2 : inviter des amis pendant la partie (ils entrent en spectateurs) ; panneau créé au 1er clic, après ecran()
  const basTel = h("div.bas-tel", {}, large ? null : kb);
  const barreDroite = spect ? h("div", { style: { width: "40px" } }) : h("div.ligne", {}, icone("moins", () => zoom(-0.1), false, "Réduire"), zm, icone("plus", () => zoom(0.1), false, "Agrandir"), icone("amis", () => (tInviter = tInviter || panneauInviter()).ouvrir(), false, "Inviter des amis"), cloche);
  ecran(h("div.entete", {}, h("div.ligne.gauche", {}, (e => { e.dataset.dialogue = "1"; return e; })(boutonRetour(quitterJeu, "Quitter", "Quitter")), btnSalon), info, barreDroite),
    spect ? h("div.centre.vue-spect", {}, h("div.stats", { style: { marginTop: "4px", gap: "min(68px, 7.5vw)" } }, sM, sT, sCode), h("div.bandeau-spect", {}, "👁  Spectateur · tu regardes la partie"), bMot, advZone) :
    large ? h("div.ligne", { style: { alignItems: "flex-start", flexWrap: "wrap", justifyContent: "center" } },
      h("div.centre.jeu-large", {}, h("div.stats", { style: { marginTop: "4px", gap: "min(68px, 7.5vw)" } }, sM, sT, mode === "COOP" ? null : sS, sCode), bMot, zoneMoi, h("div.ligne", { style: { gap: "8px", margin: "8px 0 4px" } }, msg, lienDef), suivant, h("div", { style: { margin: "4px 0 16px" } }, kb)),
      advZone)
    // téléphone (8.18) : tout sur un écran, sans défiler : adversaires en haut, ma grille au milieu, clavier en bas (11.28 : puis le bouton du chat)
    : h("div.centre.jeu-tel", {}, h("div.stats", { style: { gap: "min(68px, 7.5vw)" } }, sM, sT, mode === "COOP" ? null : sS, sCode), bMot, advZone, zoneMoi, h("div.ligne", { style: { gap: "8px", margin: "4px 0 2px" } }, msg, lienDef), suivant, basTel));
  if (!large) zoneMoi.style.marginTop = "6px"; else retailler();
  // 11.28 : repères du chat (style.css) : message reçu affiché juste au-dessus de ma grille ; haut du clavier, pour le bouton quand l'écran est trop petit pour sa bande
  const reperes = () => { if (!zoneMoi.isConnected) return; const s = document.body.style; s.setProperty("--bulle", `${Math.round(Math.max(70, zoneMoi.getBoundingClientRect().top - 2))}px`); s.setProperty("--clavier", `${Math.round(basTel.getBoundingClientRect().top + window.scrollY)}px`); };
  if (!spect) { document.body.classList.add("chat-partie"); reperes(); nettoyageEcran.push(() => document.body.classList.remove("chat-partie", "chat-serre")); }
  // téléphone : ma grille prend la hauteur qui reste entre les adversaires et le clavier, suivi de la bande du chat (60 px) si les cases restent lisibles
  function ajusterTel() {
    if (large || !zoneMoi.isConnected || G.agrandi) return;
    const bande = parseFloat(getComputedStyle(basTel).paddingBottom) || 0, autres = basTel.getBoundingClientRect().bottom + window.scrollY - bande - zoneMoi.offsetHeight;
    const libre = b => Math.max(120, hauteurFenetre() - autres - b), avant = hautTel, taille = h => { hautTel = h; return tailleMoi(); };
    const t60 = taille(libre(60)), serre = t60 < 24 && t60 < taille(9999); hautTel = avant;  // cases sous 24 px faute de hauteur : on se passe de la bande
    document.body.classList.toggle("chat-serre", serre);
    const h0 = libre(serre ? 8 : 60);
    if (hautTel === null || Math.abs(h0 - hautTel) >= 4) { hautTel = h0; retailler(); }
    reperes();
  }
  ajusterTel();
  surLargeur(() => {  // 11.27 : les grilles des adversaires aussi (sur ordinateur, elles gardaient toute leur place et coupaient la mienne)
    if (large) { const [c, t] = dispoLarge([denseAdv]); G.tAdv = t; advZone.style.gridTemplateColumns = `repeat(${c}, auto)`; Object.values(adv).forEach(a => a.g.cases.flat().forEach(x => x.taille(t))); }
    retailler();
  });
  if (!large && window.ResizeObserver) { const ro = new ResizeObserver(() => requestAnimationFrame(ajusterTel)); ro.observe(zoneMoi.parentNode); nettoyageEcran.push(() => ro.disconnect()); }  // textes qui apparaissent, mot piégé…
  document.body.append(tiroir); nettoyageEcran.push(() => tiroir.remove());
  async function majDemandes() {
    if (gen !== M.gen) return;
    cloche.classList.toggle("cache", !M.estHote); if (!M.estHote) { tiroir.classList.add("cache"); return; }
    const dd = await FB.get(`demandes/${M.lobby}`) || {}; if (gen !== M.gen) return;
    const now = FB.maintenant() * 1000, act = Object.entries(dd).filter(([, v]) => v && typeof v === "object" && now - (v.t || 0) < 30000);
    badge.textContent = String(act.length); badge.classList.toggle("cache", !act.length); cloche.classList.toggle("active", act.length > 0);
    titreDem.textContent = act.length ? `Demandes (${act.length})` : "Demandes";
    const sig = act.map(([u]) => u).join(); if (listeDem.dataset.sig === sig) return; listeDem.dataset.sig = sig;
    listeDem.replaceChildren(...(act.length ? act.map(([u, v], i) => h("div.demande", { "data-uid": u },
      h("div.ligne", { style: { gap: "10px" } }, avatar(v.name || "?", 32, i + 3), h("div", {}, h("div.gras", {}, capitaliser(v.name || "?")), h("div.t2", { style: { fontSize: "13px" } }, "veut regarder la partie"))),
      h("div.btns", {}, (b => { b.classList.add("dem-oui"); return b; })(bouton("Accepter", () => repondre(u, v, true), {})), (b => { b.classList.add("dem-non"); return b; })(bouton("Refuser", () => repondre(u, v, false), { variante: "discret" })))))
      : [h("div.t2", { style: { fontSize: "14px" } }, "Aucune demande pour le moment.")]));
  }
  async function repondre(u, v, oui) {
    if (oui) await FB.ok("PUT", `lobbies/${M.lobby}/spectateurs/${u}`, { name: String(v.name || "?").slice(0, 30), last_seen: SV, arrivee: SV });  // accepté : spectateur
    await FB.ok("DELETE", `demandes/${M.lobby}/${u}`); listeDem.dataset.sig = ""; majDemandes();
  }
  const tDem = setInterval(majDemandes, 2000); nettoyageEcran.push(() => clearInterval(tDem)); majDemandes();
  if (spect) sS.classList.add("cache");
  enJeu = true; nettoyageEcran.push(() => { enJeu = false; }); Amis.signaler();  // pas de bandeau d'invitation en pleine partie
  info.textContent = "";  // 9.0 : plus de « mode · n lettres » (doublon avec le salon et la grille)
  document.onkeydown = e => {
    if (spect || G.fini || ecritTexte(e) || e.ctrlKey || e.metaKey || e.altKey) return;  // le spectateur ne joue pas
    const c = e.key.length === 1 ? e.key.normalize("NFD")[0].toUpperCase() : "";  // 11.12 : é, è, à, ç… → E, E, A, C (clavier d'ordinateur)
    if (c && ALPHABET.includes(c)) ajouter(c); else if (e.key === "Backspace") effacer(); else if (e.key === "Enter") valider(); else return;
    e.preventDefault();
  };
  // retour pendant la partie : mettre en pause (on garde sa place et on revient par « Reprendre ») ou quitter définitivement
  function quitterJeu() {
    if (spect) { confirmer("Quitter ?", "Tu ne regardes plus la partie.", "Quitter").then(ok => { if (ok) { enJeu = false; M.quitter(); multiAccueil(); } }); return; }
    const o = superposition(h("div.col", {}, h("div.titre", { style: { fontSize: "26px" } }, "Quitter la partie ?"),
      h("div.t2", { style: { margin: "6px 0 18px" } }, "En pause, tu gardes ta place dans le salon : « Reprendre » (accueil du multijoueur) te ramène dans la partie, aussi depuis un autre appareil connecté à ton compte."),
      h("div.ligne", { style: { justifyContent: "flex-end", gap: "8px", flexWrap: "wrap" } },
        bouton("Continuer", () => o.cacher(), { variante: "discret", largeur: 120 }),
        bouton("Quitter la partie", () => { o.cacher(); enJeu = false; M.quitter(); accueil(); }, { variante: "secondaire", largeur: 170 }),
        bouton("Mettre en pause", () => { o.cacher(); enJeu = false; M.pause(); multiAccueil(); }, { largeur: 170 }))), 500);
    o.montrer();
  }
  const maxTape = () => mode === "MYSTERE" ? G.mot.length - 1 : G.mot.length;
  // 9.3, téléphone : manche finie → ma grille et le clavier s'effacent, les grilles des autres prennent la place (lettres et frappe lisibles)
  function agrandirAdv() {
    G.agrandi = true; if (large || !opp.length) return;
    zoneMoi.classList.add("cache"); kb.parentNode && kb.parentNode.classList.add("cache");
    const moi = gMoi instanceof Element && gMoi.cases.length;  // 9.20 : ma grille reste visible, en premier, à la taille des autres
    const [cols, t] = dispositionAdv(opp.length + (moi ? 1 : 0), conf.essais || 6, Math.max(G.mot.length, conf.max || 7), Math.min(largeurJeu(), 640) - 24, hauteurFenetre() - 230, 44);
    G.tAdv = t; advZone.style.gridTemplateColumns = `repeat(${cols}, minmax(0, 1fr))`; advZone.classList.add("adv-grand");
    Object.values(adv).forEach(a => a.g && a.g.cases.flat().forEach(x => x.taille(t)));
    if (moi) {
      gMoi.cases.flat().forEach(x => x.taille(t));
      advZone.prepend(h("div.adv.adv-moi", {}, h("div.ligne", { style: { gap: "6px", alignItems: "baseline", justifyContent: "center" } },
        h("div.gras", { style: { fontSize: "12px" } }, capitaliser(pseudo()) + " (toi)"), (G.scMoi = h("div.chiffres", { style: { fontSize: "12px", color: "var(--mal-t)" } }, nombre(M.score)))), gMoi));
    }
  }
  function maj() {
    piegeFrappe();
    if (G.fini && !G.agrandi && !spect) agrandirAdv();
    if (G.fini) return;
    if (piege && G.phase !== "devine") { if (G.phase === "choix") piegeRendreChoix(); return; }
    const l = gMoi.cases[G.ligne];
    if (mode === "MYSTERE") {
      l[0].maj("?", "", false); l[0].classList.add("saisie");
      for (let i = 1; i < l.length; i++) l[i].maj(G.tape[i - 1] || "", "", i === G.tape.length + 1);
    } else l.forEach((t, i) => t.maj(i < G.tape.length ? G.tape[i] : "", i === 0 ? "bien" : "", i === G.tape.length));
  }
  function ajouter(c) {
    if (G.fini) return;
    if (piege && G.phase !== "devine") { if (G.phase === "choix" && !G.choixEnvoi && G.choix.length < (conf.max || 7)) { G.choix.push(c); piegeRendreChoix(); } return; }
    if (piege && G.attenteVerdict !== null) return;
    if (G.tape.length < maxTape()) G.tape.push(c); maj();
  }
  function effacer() {
    if (G.fini) return;
    if (piege && G.phase !== "devine") { if (G.phase === "choix" && !G.choixEnvoi && G.choix.length) { G.choix.pop(); piegeRendreChoix(); } return; }
    if (piege && G.attenteVerdict !== null) return;
    if (G.tape.length > (mode === "MYSTERE" ? 0 : 1)) G.tape.pop(); maj();
  }
  function messageTemp(t, coul, duree = 1200) { msg.textContent = t; msg.style.color = coul; setTimeout(() => { if (!G.fini && msg.textContent === t) msg.textContent = ""; }, duree); }
  const pj = `lobbies/${M.lobby}/players/${FB.uid}`;
  function valider() {
    if (G.fini) return;
    if (piege) { if (G.phase === "choix") validerChoix(); else if (G.phase === "devine") validerPiege(); return; }
    if (G.tape.length !== maxTape()) return;
    const essais = conf.essais || 6;
    if (mode === "MYSTERE") {
      const suf = G.tape.join(""), cible = G.mot.slice(1);
      const ok = suf === cible || [...ALPHABET].some(ch => MOTS.multiBanque.has(ch + suf));
      if (!ok) return messageTemp("Mot inconnu", "var(--danger)");
      const res = Array(cible.length).fill("absent"), secret = [...G.mot];
      for (let i = 0; i < cible.length; i++) if (G.tape[i] === cible[i]) { res[i] = "bien"; secret[i + 1] = null; }
      for (let i = 0; i < cible.length; i++) if (res[i] !== "bien") { const j = secret.indexOf(G.tape[i]); if (j >= 0) { res[i] = "mal"; secret[j] = null; } }
      majStatuts(G.statut, G.tape, res); for (const ch of ALPHABET) kb.setCouleur(ch, G.statut[ch]);
      res.forEach((e, i) => gMoi.cases[G.ligne][i + 1].maj(G.tape[i], e, false));
      gMoi.cases[G.ligne].forEach(t => t.classList.remove("curseur"));
      FB.put(`lobbies/${M.lobby}/partie/match_data/${FB.uid}/${G.ligne}`, { c: enCodes(["absent", ...res]), l: ["?", ...G.tape] });
      if (res.every(e => e === "bien")) { gMoi.cases[G.ligne][0].maj(G.mot[0], "bien"); finirRound(true); }
      else if (G.ligne >= essais - 1) finirRound(false);
      else { G.ligne++; G.tape = []; maj(); }
      return;
    }
    const t = G.tape.join("");
    if (!MOTS.multiBanque.has(t) && t !== G.mot) return messageTemp("Mot inconnu", "var(--danger)");
    if (mode === "COOP") return validerCoop();
    const res = evaluer(G.tape, G.mot);
    majStatuts(G.statut, G.tape, res); for (const ch of ALPHABET) kb.setCouleur(ch, G.statut[ch]);
    gMoi.cases[G.ligne].forEach((c, i) => c.maj(G.tape[i], res[i], false));
    const payload = { c: enCodes(res), l: G.tape };
    if (RUSHS.includes(mode)) payload.w_idx = G.rush;
    if (!(RUSHS.includes(mode) && t === G.mot)) FB.put(`lobbies/${M.lobby}/partie/match_data/${FB.uid}/${G.ligne}`, payload);
    if (t === G.mot) {
      if (RUSHS.includes(mode)) { M.score++; FB.patch(pj, { score: M.score, rush_index: G.rush + 1 }); noterScore(); sS.set(nombre(M.score)); motSuivantRush(); messageTemp("+1 point · mot suivant !", "var(--succes)"); }
      else finirRound(true);
    } else if (G.ligne >= essais - 1) {
      if (RUSHS.includes(mode)) {
        const c = gMoi.cases;
        for (let r = 0; r < essais - 1; r++) c[r].forEach((x, i) => x.maj(c[r + 1][i].lettre, c[r + 1][i].etat));
        c[essais - 1].forEach(x => x.maj("", ""));
        G.ligne = essais - 1; G.tape = [G.mot[0]]; maj();
      } else finirRound(false);
    } else { G.ligne++; G.tape = [G.mot[0]]; maj(); }
  }
  // 9.20 : mes essais déjà joués dans cette manche (partie quittée puis reprise) ; manche déjà finie → on ne rejoue pas
  function restaurer() {
    if (!reprise || spect || piege || G.elimine) return;  // seulement en reprenant une partie quittée
    let lignes = ((dm || {}).match_data || {})[FB.uid] || {};
    lignes = Array.isArray(lignes) ? lignes.map((v, i) => [i, v]) : Object.entries(lignes).filter(([k]) => /^\d+$/.test(k)).map(([k, v]) => [Number(k), v]);
    lignes = lignes.filter(([i, v]) => v && typeof v === "object" && Array.isArray(v.c) && i < (conf.essais || 6) && (!RUSHS.includes(mode) || v.w_idx === G.rush)).sort((a, b) => a[0] - b[0]);
    if (mode === "COOP") G.coopN = lignes.length ? lignes[lignes.length - 1][0] + 1 : 0;
    else for (const [i, v] of lignes) {
      const res = v.c.map(deCode), l = (v.l || []).map(String);
      gMoi.cases[i].forEach((t, j) => l[j] === "?" ? t.maj("?", "", false) : t.maj(l[j] || "", res[j] || "", false));
      majStatuts(G.statut, mode === "MYSTERE" ? l.slice(1) : l, mode === "MYSTERE" ? res.slice(1) : res);
    }
    for (const ch of ALPHABET) kb.setCouleur(ch, G.statut[ch]);
    const essais = conf.essais || 6, trouve = lignes.some(([, v]) => v.c.slice(mode === "MYSTERE" ? 1 : 0).every(x => x === "B"));
    if (mode !== "COOP" && lignes.length) { G.ligne = Math.min(lignes[lignes.length - 1][0] + 1, essais - 1); G.tape = mode === "MYSTERE" ? [] : [G.mot[0]]; }
    if (dejaFini || (!RUSHS.includes(mode) && mode !== "COOP" && (trouve || lignes.length >= essais))) {
      G.fini = true; G.agrandi = false; (gMoi.cases[Math.min(G.ligne, gMoi.cases.length - 1)] || []).forEach(t => t.classList.remove("curseur"));
      if (!dejaFini) FB.put(`lobbies/${M.lobby}/partie/fini_states/${FB.uid}`, true);
      msg.textContent = trouve ? "Bien joué !" : "Manche terminée"; msg.style.color = trouve ? "var(--succes)" : "var(--texte2)";
      lienDef.classList.remove("cache");
    }
  }
  /* coopératif : une grille commune remplie par tous les joueurs */
  function validerCoop() {
    const k = G.coopN++, res = evaluer(G.tape, G.mot);
    const v = { c: enCodes(res), l: [...G.tape], t: SV };
    FB.put(`lobbies/${M.lobby}/partie/match_data/${FB.uid}/${k}`, v);
    G.coopAttente.push([FB.uid, k, Object.assign({}, v, { t: null })]);  // affiché tout de suite, en attendant le serveur
    G.tape = [G.mot[0]]; rendreCoop();
  }
  function rendreCoop() {
    const essais = conf.essais || 6, serveur = fusionCoop(G.coopMd, essais);
    const connus = new Set(serveur.map(([, pid, k]) => pid + "/" + k));
    G.coopAttente = G.coopAttente.filter(([pid, k]) => !connus.has(pid + "/" + k));
    const lignes = [...serveur, ...G.coopAttente.map(([pid, k, v]) => [9e15, pid, k, v])].slice(0, essais);
    const sig = lignes.map(([, pid, k]) => pid + "/" + k).join(",");
    if (sig !== G.coopSig) {
      G.coopSig = sig; G.statut = {};
      gMoi.cases.forEach((row, r) => {
        if (r < lignes.length) { const v = lignes[r][3]; row.forEach((t, c) => t.maj((v.l || [])[c] || "", deCode((v.c || [])[c] || "A"), false));
          majStatuts(G.statut, v.l || [], (v.c || []).map(x => ({ B: "bien", M: "mal" })[x] || "absent")); }
        else if (!(G.fini && r === G.ligne)) row.forEach(t => t.maj("", "", false));
      });
      for (const ch of ALPHABET) kb.setCouleur(ch, G.statut[ch]);
    }
    if (G.fini) return;
    G.ligne = Math.min(lignes.length, essais - 1);
    if (lignes.some(([, , , v]) => (v.c || ["A"]).every(x => x === "B"))) finirRound(true);
    else if (lignes.length >= essais) finirRound(false);
    else maj();
  }
  /* ---- Mot piégé : le mot n'est jamais lisible par celui qui le devine (règles Firebase) ; ses essais sont évalués par son
     choisisseur ou, s'il est parti, par le premier autre joueur présent, qui révèle aussi le mot en fin de paire. */
  let nomsPiege = Object.fromEntries(Object.entries((dm || {}).players || {}).map(([pid, v]) => [pid, v.name || "?"]));
  const piegeNoms = d => { if (d && d.players) nomsPiege = Object.fromEntries(Object.entries(d.players).map(([pid, v]) => [pid, v.name || "?"])); return nomsPiege; };
  const piegeFinConnue = () => G.piegeFin < 3e10;  // la fin du choix est fixée (tous ont choisi, ou l'hôte a forcé)
  const piegeTexteLongueur = (mi, ma) => mi === ma ? `${mi} lettres` : ma === mi + 1 ? `${mi} ou ${ma} lettres` : `de ${mi} à ${ma} lettres`;
  function piegeVider() { zoneMoi.innerHTML = ""; gMoi = { cases: [] }; G.casesChoix = []; G.etiqMonMot = null; }
  function piegeDemarrer(d) {
    d = d || {}; piegeNoms(d);
    if (G.phase === "spectateur") {
      piegeVider(); G.fini = true; kb.remove(); FB.put(`lobbies/${M.lobby}/partie/fini_states/${FB.uid}`, true);
      msg.textContent = "Tu regardes cette manche"; msg.style.color = "var(--texte2)"; return;
    }
    const pret = d.piege_pret || {};
    if (pret[G.piegeCible]) G.phase = "attente";  // reprise : le mot de notre cible est déjà choisi
    if (G.phase === "attente" && pret[FB.uid] && typeof pret[FB.uid] === "object" && piegeFinConnue()) piegeDevine(pret[FB.uid], d);
    else if (G.phase === "attente") piegeConstruireAttente();
    else piegeConstruireChoix(d);
  }
  function piegeConstruireChoix(d) {
    piegeVider();
    const mi = conf.min || 6, ma = conf.max || 7, cache = !!conf.piege_cache, nom = cache ? "un autre joueur" : capitaliser(piegeNoms(d)[G.piegeCible] || "?");  // option du salon : cible cachée
    info.textContent = "";  // doublon avec « Choisis le mot que … devra deviner »
    const rg = h("div.ligne", { style: { gap: "8px", justifyContent: "center", margin: "12px 0 4px", flexWrap: "wrap" } });
    G.casesChoix = Array.from({ length: ma }, () => { const t = tuile(tailleMoi()); rg.append(t); return t; });
    zoneMoi.append(h("div.centre", {}, h("div.gras", { style: { fontSize: "19px" } }, cache ? "Choisis le mot que devra deviner un autre joueur (tu ne sais pas qui)" : `Choisis le mot que ${nom} devra deviner`),
      rg));  // 9.0 : plus de ligne d'explication (longueur, dictionnaire, secret…) : les cases et les messages d'erreur suffisent
    G.ligne = 0; piegeRendreChoix(); piegeZoneHote();
  }
  function piegeRendreChoix() {
    const mi = conf.min || 6;  // toutes les cases sont affichées ; celles au-delà du minimum sont facultatives (pointillés)
    G.casesChoix.forEach((t, i) => { t.classList.toggle("facultative", i >= mi && !G.choix[i]); t.maj(G.choix[i] || "", "", i === G.choix.length && !G.choixEnvoi); if (i >= mi && !G.choix[i]) t.classList.add("facultative"); });
  }
  // avancement du choix des mots, et pour l'hôte le bouton qui force le démarrage (mot au hasard pour ceux qui n'ont pas choisi)
  function piegeZoneHote() {
    G.etatPiege = h("div.t2", { style: { fontSize: "14px", marginTop: "14px", textAlign: "center" } });
    G.zoneForcer = h("div.centre.cache", { style: { marginTop: "10px" } }, bouton("Forcer le démarrage", () => piegeForcer(), { variante: "discret", largeur: 240 }));
    zoneMoi.append(G.etatPiege, G.zoneForcer);
    piegeMajEtat();
  }
  function piegeMajEtat(d) {
    if (!G.etatPiege || !G.etatPiege.isConnected) return;
    const pret = (d || M._dernierSalon || {}).piege_pret || {};
    G.etatPiege.textContent = "";  // 9.0 : plus de « n sur m mots choisis » (chaque grille adverse dit déjà « Choisit un mot… »)
    G.zoneForcer.classList.toggle("cache", !(M.estHote && !piegeFinConnue()));  // seul l'hôte peut forcer le démarrage
  }
  // affiche le mot qu'on a choisi pour sa cible (jamais ceux choisis par ou pour les autres)
  function piegeMajMonMot(d) {
    if (!G.monMot && G.piegeCible && (((d || M._dernierSalon || {}).piege_pret) || {})[G.piegeCible]) {
      const sec = G.mots[G.piegeCible] || piegeMot(G.piegeCible);  // reprise : relu en arrière-plan (autorisé : on est son choisisseur)
      if (sec && sec.de === FB.uid) G.monMot = sec.mot;
    }
    const a = conf.piege_cache ? null : adv[G.piegeCible];  // affiché sous la mini-grille du joueur concerné (sauf cible cachée)
    if (G.monMot && a && a.mm.textContent !== `Ton mot : ${G.monMot}`) a.mm.textContent = `Ton mot : ${G.monMot}`;
  }
  // hôte : fixe la fin du choix à maintenant ; chacun passe à la devinette, ceux qui n'ont rien choisi ont un mot au hasard
  function piegePoserFin() {
    const ms = Math.floor(FB.maintenant() * 1000); G.piegeFin = ms / 1000; conf.piege_fin_choix = ms;
    FB.patch(`lobbies/${M.lobby}/settings`, { piege_fin_choix: ms });
  }
  // hôte : démarre la devinette tout de suite ; ceux qui n'ont pas encore choisi reçoivent un mot au hasard
  function piegeForcer() {
    if (!M.estHote || piegeFinConnue()) return;
    piegePoserFin(); piegeMajEtat();
  }
  function piegeConstruireAttente(texte = "Mot envoyé ✓") {
    piegeVider();
    zoneMoi.append(h("div.centre", { style: { padding: "30px 0 0" } }, h("div.titre", { style: { fontSize: "26px", marginBottom: "6px" } }, texte),
      h("div.t2", { style: { fontSize: "15px" } }, "En attente des autres joueurs…")));
    piegeMajMonMot(); piegeZoneHote();
  }
  function piegeMotHasard() {
    const mi = conf.min || 6, ma = conf.max || 7, l = MOTS.multiListe.filter(m => m.length >= mi && m.length <= ma && /^[A-Z]+$/.test(m));
    const src = l.length ? l : MOTS.multiListe; return src[Math.floor(Math.random() * src.length)];
  }
  function validerChoix() {
    if (G.choixEnvoi) return;
    const mi = conf.min || 6, ma = conf.max || 7, mot = G.choix.join("");
    if (mot.length < mi || mot.length > ma) return messageTemp(`Le mot doit faire ${piegeTexteLongueur(mi, ma)}`, "var(--danger)", 1800);
    if (!MOTS.multiBanque.has(mot)) return messageTemp("Mot inconnu", "var(--danger)");
    piegeEnvoyer(G.piegeCible, mot, FB.uid, false);
  }
  // enregistre le mot secret de « cible » puis annonce sa longueur et sa 1re lettre (comme dans les autres modes)
  async function piegeEnvoyer(cible, mot, de, auto) {
    const moiChoix = cible === G.piegeCible && de === FB.uid;
    if (moiChoix) { G.choixEnvoi = true; piegeRendreChoix(); }
    const ok = await FB.ok("PUT", `pieges/${M.lobby}/${G.piegeId}/${cible}`, { mot, de, auto });
    if (ok) await FB.ok("PUT", `lobbies/${M.lobby}/partie/piege_pret/${cible}`, { n: mot.length, p: mot[0] });
    if (gen !== M.gen) return;
    if (ok) G.mots[cible] = { mot, de, auto };
    else if (!moiChoix) G.secours.delete(cible);  // mot de secours refusé (horloge) : on réessaiera
    if (ok && cible === G.piegeCible && de === FB.uid) G.monMot = mot;
    if (!moiChoix || G.phase !== "choix") return;
    if (ok || FB.maintenant() > G.piegeFin) {  // refusé après la fin du décompte : un mot au hasard a déjà été attribué
      G.phase = "attente"; piegeConstruireAttente(auto || !ok ? "Mot tiré au hasard" : "Mot envoyé ✓");
    } else { G.choixEnvoi = false; piegeRendreChoix(); messageTemp("Envoi impossible, réessaie", "var(--danger)", 1800); }
  }
  function piegeDevine(inf, d) {
    const n = Number(inf.n) || 0, prem = String(inf.p || "?").slice(0, 1);
    piegeVider(); G.phase = "devine"; G.piegeN = n; G.premiere = prem; G.mot = prem + "?".repeat(Math.max(0, n - 1));
    G.ligne = 0; G.tape = [prem]; G.attenteVerdict = null; G.statut = {};
    gMoi = grille(conf.essais || 6, n, tailleMoi()); zoneMoi.append(gMoi);
    info.textContent = conf.piege_cache ? "" : `Mot choisi par ${capitaliser(piegeNoms(d)[G.piegeDe[FB.uid]] || "?")}`;
    const essais = (d.piege_essais || {})[FB.uid] || {};
    for (let k = 0; k < (conf.essais || 6); k++) {  // reprise : on rejoue les essais déjà envoyés
      const t = essais[`e${k}`]; if (typeof t !== "string") break;
      G.essaisTxt[k] = t; G.ligne = k; G.tape = [...t]; G.attenteVerdict = k;
      if (!piegeAppliquerVerdict(d) || G.fini) break;
    }
    for (const ch of ALPHABET) kb.setCouleur(ch, G.statut[ch]);
    maj(); piegeMajMonMot(d);
    if (G.attenteVerdict !== null) { gMoi.cases[G.attenteVerdict].forEach(t => t.classList.remove("curseur")); msg.textContent = "Vérification…"; msg.style.color = "var(--texte2)"; }
  }
  function validerPiege() {
    if (G.attenteVerdict !== null || G.tape.length !== G.piegeN) return;
    const t = G.tape.join("");
    if (!MOTS.multiBanque.has(t)) return messageTemp("Mot inconnu", "var(--danger)");
    const k = G.ligne; G.essaisTxt[k] = t; G.attenteVerdict = k;
    FB.put(`lobbies/${M.lobby}/partie/piege_essais/${FB.uid}/e${k}`, t);
    gMoi.cases[k].forEach(c => c.classList.remove("curseur"));
    msg.textContent = "Vérification…"; msg.style.color = "var(--texte2)";
  }
  // applique le verdict (couleurs) de l'essai en attente, s'il est arrivé ; renvoie true s'il a été appliqué
  function piegeAppliquerVerdict(d) {
    const k = G.attenteVerdict; if (k === null) return false;
    const v = (((d.piege_verdicts || {})[FB.uid]) || {})[`e${k}`], t = [...(G.essaisTxt[k] || "")];
    if (typeof v !== "string" || v.length !== G.piegeN || t.length !== G.piegeN) return false;
    const res = [...v].map(c => ({ B: "bien", M: "mal" })[c] || "absent");
    G.attenteVerdict = null;
    majStatuts(G.statut, t, res); for (const ch of ALPHABET) kb.setCouleur(ch, G.statut[ch]);
    res.forEach((e, i) => gMoi.cases[k][i].maj(t[i], e, false));
    gMoi.cases[k].forEach(c => c.classList.remove("curseur"));
    FB.put(`lobbies/${M.lobby}/partie/match_data/${FB.uid}/${k}`, { c: [...v], l: t });
    if (msg.textContent === "Vérification…") msg.textContent = "";
    if (res.every(e => e === "bien")) { G.motReel = G.mot = M.dernierMot = t.join(""); finirRound(true); }
    else if (k >= (conf.essais || 6) - 1) finirRound(false);
    else { G.ligne = k + 1; G.tape = [G.premiere]; maj(); }
    return true;
  }
  // mot secret de « cible » (pour l'évaluer) : en cache, sinon lu en arrière-plan (refusé par la base si c'est le nôtre)
  function piegeMot(cible) {
    if (G.mots[cible]) return G.mots[cible];
    if (Date.now() - (G.lectures[cible] || 0) > 1500) {
      G.lectures[cible] = Date.now();
      FB.get(`pieges/${M.lobby}/${G.piegeId}/${cible}`).then(x => { if (gen === M.gen && x && typeof x.mot === "string") G.mots[cible] = x; });
    }
    return null;
  }
  // qui évalue les essais de « cible » : son choisisseur s'il est là, sinon le premier autre participant présent
  function piegeEvaluateur(cible, actifs) {
    const c = G.piegeDe[cible]; if (actifs.includes(c)) return c;
    return actifs.filter(u => u !== cible && u in G.piegeDe).sort()[0] || null;
  }
  function piegeTick(d, s, p, actifs, fs) {
    const essaisMax = Number(s.essais || 8), maintenant = FB.maintenant(), pret = d.piege_pret || {};
    const recapR = ((d.piege_recap || {})[`r${G.round}`]) || {};
    const fin = Number(s.piege_fin_choix || PIEGE_FIN_INFINIE) / 1000;  // fixée par l'hôte (tous ont choisi, ou démarrage forcé)
    if (fin !== G.piegeFin) G.piegeFin = fin;
    // 0. hôte : tous les mots (des joueurs présents) sont choisis → la devinette commence
    if (M.estHote && !piegeFinConnue()) {
      const attendus = Object.entries(G.piegeDe).filter(([t, c]) => actifs.includes(t) && actifs.includes(c)).map(([t]) => t);
      if (attendus.length && attendus.every(t => t in pret)) piegePoserFin();
    }
    piegeMajEtat(d); piegeMajMonMot(d); piegeMajMotsAutres(d); piegeFrappe();
    // 1. notre choix : mot au hasard si l'hôte a forcé le démarrage
    if (G.phase === "choix" && !G.choixEnvoi && piegeFinConnue() && maintenant > G.piegeFin) {
      if (pret[G.piegeCible]) { G.phase = "attente"; piegeConstruireAttente("Mot tiré au hasard"); }
      else piegeEnvoyer(G.piegeCible, piegeMotHasard(), FB.uid, true);
    }
    // 2. notre mot est prêt, la fin du choix est fixée : place à la devinette
    if (G.phase === "attente" && pret[FB.uid] && typeof pret[FB.uid] === "object" && piegeFinConnue()) piegeDevine(pret[FB.uid], d);
    // 3. verdict de notre dernier essai
    if (G.phase === "devine" && G.attenteVerdict !== null && !G.fini) piegeAppliquerVerdict(d);
    // 4. mot au hasard pour un choisisseur parti avant d'avoir choisi
    if (piegeFinConnue() && maintenant > G.piegeFin + 5) {
      for (const [t, c] of Object.entries(G.piegeDe)) {
        if (t in pret || !actifs.includes(t) || G.secours.has(t)) continue;
        if (piegeEvaluateur(t, actifs.filter(u => u !== c)) === FB.uid) { G.secours.add(t); piegeEnvoyer(t, piegeMotHasard(), c, true); }
      }
    }
    // 5. évaluation des essais des cibles dont on a la charge, puis révélation du mot en fin de paire
    const tousEssais = d.piege_essais || {}, tousVerdicts = d.piege_verdicts || {};
    const num = k => /^\d+$/.test(String(k).slice(1)) ? Number(String(k).slice(1)) : 99;
    for (const [t, c] of Object.entries(G.piegeDe)) {
      if (t === FB.uid || !(t in p) || t in recapR || G.recaps.has(t)) continue;
      if (piegeEvaluateur(t, actifs) !== FB.uid) continue;
      const sec = piegeMot(t); if (!sec) continue;
      const mot = sec.mot;
      if (!(t in pret) && Date.now() / 1000 - (G.pretEnvoye[t] || 0) > 3) {  // annonce perdue : on la renvoie
        G.pretEnvoye[t] = Date.now() / 1000; FB.put(`lobbies/${M.lobby}/partie/piege_pret/${t}`, { n: mot.length, p: mot[0] });
      }
      const et = tousEssais[t] && typeof tousEssais[t] === "object" ? tousEssais[t] : {};
      const vt = tousVerdicts[t] && typeof tousVerdicts[t] === "object" ? Object.assign({}, tousVerdicts[t]) : {};
      for (const k of Object.keys(et).sort((a, b) => num(a) - num(b))) {
        const g = et[k];
        if (k in vt || G.envoyes.has(`${t}|${k}`) || typeof g !== "string" || g.length !== mot.length) continue;
        const v = enCodes(evaluer([...g], mot)).join("");
        FB.put(`lobbies/${M.lobby}/partie/piege_verdicts/${t}/${k}`, v); G.envoyes.add(`${t}|${k}`); vt[k] = v;
      }
      const cle = Object.keys(vt).sort((a, b) => num(a) - num(b)).find(k => vt[k].length && [...vt[k]].every(x => x === "B"));
      const gagne = cle === undefined ? 0 : num(cle) + 1;
      if (gagne || Object.keys(vt).length >= essaisMax || fs[t] || G.reste <= 0) {
        G.recaps.add(t);
        FB.put(`lobbies/${M.lobby}/partie/piege_recap/r${G.round}/${t}`, { de: c, mot, essais: gagne, auto: !!sec.auto });
      }
    }
    // 6. notre mot révélé et notre score (recalculé à partir du récapitulatif de toutes les manches)
    const mien = recapR[FB.uid];
    if (mien && typeof mien === "object" && typeof mien.mot === "string" && !G.motReel) G.motReel = G.mot = M.dernierMot = mien.mot;
    const total = piegePoints(d.piege_recap, FB.uid, essaisMax);
    if (total !== M.score) { M.score = total; sS.set(nombre(total)); FB.patch(pj, { score: total }); noterScore(); }
  }
  // la manche ne se clôt qu'une fois chaque mot révélé (8 s de délai au plus, si un évaluateur manque)
  function piegeRecapsComplets(d, actifs) {
    const recapR = ((d.piege_recap || {})[`r${G.round}`]) || {};
    const attendus = Object.keys(G.piegeDe).filter(t => actifs.includes(t) && piegeEvaluateur(t, actifs) && !(t in recapR));
    if (!attendus.length) return true;
    if (G.attenteRecap === null) G.attenteRecap = Date.now();
    return Date.now() - G.attenteRecap > 8000;
  }
  // état d'un adversaire pendant une manche de Mot piégé
  function piegeEtatAdv(pid, d, nbEssais) {
    const pret = d.piege_pret || {};
    if (!(pid in G.piegeDe)) return "Spectateur";
    const saCible = Object.keys(G.piegeDe).find(t => G.piegeDe[t] === pid);
    if (saCible && !(saCible in pret)) return "Choisit un mot…";
    if (!(pid in pret)) return "Attend son mot…";
    return "";  // 11.12 : plus de « Essai n » sous les adversaires
  }
  function motSuivantRush() {
    G.rush++; G.mot = motsRush[G.rush] || fList[Math.floor(Math.random() * fList.length)]; M.dernierMot = G.mot;
    G.ligne = 0; G.tape = [G.mot[0]]; G.statut = {};
    FB.del(`lobbies/${M.lobby}/partie/match_data/${FB.uid}`); FB.put(`lobbies/${M.lobby}/partie/match_data/${FB.uid}`, {});
    FB.patch(pj, { rush_index: G.rush, score: M.score });
    const ng = grille(conf.essais || 6, G.mot.length, tailleMoi()); gMoi.replaceWith(ng); gMoi = ng;
    for (const ch of ALPHABET) kb.setCouleur(ch, null);
    info.textContent = `Mot n° ${G.rush + 1}`; maj();
    noterScore();  // 11.12 : mot en cours mémorisé tout de suite (appli tuée juste après : on ne revient plus au mot déjà trouvé)
  }
  function finirRound(vic) {
    G.fini = true; (gMoi.cases[Math.min(G.ligne, gMoi.cases.length - 1)] || []).forEach(t => t.classList.remove("curseur"));
    if (vic) {
      if (mode === "CLASSIQUE" || mode === "MYSTERE" || mode === "COOP") { M.score++; FB.patch(pj, { score: M.score }); noterScore(); }
      else if (mode === "PRECISION") { const base = Math.max(1, (conf.essais || 6) - G.ligne); M.score += G.ligne === 0 ? base * 2 : base; FB.patch(pj, { score: M.score }); noterScore(); }
      else if (mode === "BLAST" || mode === "ELIMINATION") FB.put(`lobbies/${M.lobby}/partie/round_wins/r${G.round}/${FB.uid}`, SV);
    }
    sS.set(nombre(M.score));
    FB.put(`lobbies/${M.lobby}/partie/fini_states/${FB.uid}`, true);
    msg.textContent = vic ? "Bien joué !" : "Manche terminée"; msg.style.color = vic ? "var(--succes)" : "var(--texte2)";
    lienDef.classList.remove("cache");
  }
  // 11.27 : une seule fois par manche (réseau lent : le bouton revenait avant la réponse ; un 2e appui relançait la manche suivante avec un autre mot) ; envoi raté : le bouton revient
  async function clicSuivant() {
    if (G.passe) return; G.passe = true; suivant.classList.add("cache");
    const envoyer = async maj => { if (!(await FB.ok("PATCH", `lobbies/${M.lobby}`, maj))) G.passe = false; else if (maj.status === "finished") M.statut = "finished"; };
    const d = await lirePartie(); if (!d) { G.passe = false; return; }
    const s = d.settings;
    if (RUSHS.includes(mode)) {
      const maxIdx = Math.max(0, G.rush, ...Object.values(d.players || {}).map(p => p.rush_index || 0));
      FB.patch(`lobbies/${M.lobby}/partie/rush_recap`, { [`r${G.round}`]: motsRush.slice(0, maxIdx + 1) });
    }
    const fin = { status: "finished" };
    if (!RUSHS.includes(mode) && !piege) fin[`partie/recap_manches/r${G.round}`] = recapMancheCalc(d, mode, G.mot);  // 9.0 : récapitulatif de la manche
    if (mode === "ELIMINATION") {
      const [elim, vivants] = calculElimination(d, Number(s.current_round));
      s.elimines = [...(s.elimines || []), ...elim];
      // scores finaux écrits avec la fin de partie : 1 point par manche survécue (les survivants ont survécu à toutes)
      fin["settings/elimines"] = s.elimines; for (const v of vivants) fin[`players/${v}/score`] = Number(s.current_round);
      if (vivants.length <= 1) return envoyer(fin);
    }
    let actifsP = [];
    if (piege && Number(s.current_round) < Number(s.rounds)) {
      const pl = d.players || {}, maxMs = Math.max(0, ...Object.values(pl).map(v => v.last_seen || 0));
      actifsP = Object.keys(pl).filter(pid => maxMs - (pl[pid].last_seen || 0) <= 90000);
      if (actifsP.length < 2) return envoyer(fin);  // plus assez de joueurs pour former des paires
    }
    if (Number(s.current_round) < Number(s.rounds)) {
      Object.assign(s, { rush_seed: 1000 + Math.floor(Math.random() * 999000), current_round: Number(s.current_round) + 1, start_time: FB.maintenant() });
      const maj = { settings: s, status: "playing", "partie/match_data": null, "partie/fini_states": null };
      if (fin[`partie/recap_manches/r${G.round}`]) maj[`partie/recap_manches/r${G.round}`] = fin[`partie/recap_manches/r${G.round}`];
      if (piege) { Object.assign(s, piegeReglages(s.piege_ordre || [], actifsP, s.current_round, s.rush_seed, s.start_time, s.piege_de)); Object.assign(maj, { "partie/piege_pret": null, "partie/piege_essais": null, "partie/piege_verdicts": null }); }
      return envoyer(maj);
    }
    return envoyer(fin);
  }
  function pointsBlast(d) {
    const rw = d.round_wins || {}; let r = {};
    if (Array.isArray(rw)) r = rw[G.round] || {}; else r = rw[`r${G.round}`] || rw[String(G.round)] || {};
    return Object.entries(r).sort((a, b) => (typeof a[1] === "number" ? a[1] : 0) - (typeof b[1] === "number" ? b[1] : 0));
  }
  function traiter(d) {
    if (d.status === "waiting") { G.minuteur = false; M.salon(); return false; }
    if (d.status === "finished") {
      const sf = d.settings || {};
      if (sf.game_mode === "ELIMINATION" && !(sf.elimines || []).includes(FB.uid)) { M.score = Number(sf.current_round || 1); FB.patch(pj, { score: M.score }); noterScore(); }  // a survécu jusqu'au bout
      G.minuteur = false; resultats(); return false;
    }
    const s = d.settings || {}, p = d.players || {};
    const serverNow = Math.max(0, ...Object.values(p).map(x => x.last_seen || 0));
    // nouvelle manche, ou nouvelle partie lancée après la manche en cours (une lecture en retard est ignorée)
    if (Number(s.current_round || 1) > G.round || (s.rush_seed && s.rush_seed !== conf.rush_seed && Number(s.start_time || 0) > G.debut + 0.5)) {
      adopterReglages(s); M.reglages.round_num = Number(s.current_round || 1); partie(); return false;
    }
    let hid = s.host_id;
    let actifs = Object.keys(p).filter(pid => serverNow === 0 || (serverNow - (p[pid].last_seen || 0)) / 1000 <= 90);
    if (!actifs.length) actifs = Object.keys(p);
    if (actifs.length && !actifs.includes(hid)) { const nh = successeur(p, null, actifs); if (nh === FB.uid) FB.patch(`lobbies/${M.lobby}/settings`, { host_id: nh }); hid = nh; }
    M.estHote = s.host_id === FB.uid; M.nbJoueurs = Object.keys(p).length; M._dernierSalon = d;
    btnSalon.classList.toggle("cache", !M.estHote);
    sM.set(String(s.current_round || 1), null, ` / ${s.rounds || 1}`);
    const moi = p[FB.uid] || {}; sS.set(nombre(Math.max(M.score, typeof moi.score === "number" ? moi.score : 0)));
    if (G.scMoi) G.scMoi.textContent = nombre(Math.max(M.score, typeof moi.score === "number" ? moi.score : 0));
    if (RUSHS.includes(mode)) info.textContent = `Mot n° ${G.rush + 1}`;
    const fs = d.fini_states || {}, md = d.match_data || {};
    if (mode === "COOP") { G.coopMd = md; rendreCoop(); }
    const fc = actifs.filter(pid => fs[pid]).length;
    if (piege) piegeTick(d, s, p, actifs, fs);
    let roundFini = fc >= actifs.length || G.reste <= 0;
    if (mode === "ELIMINATION" && !roundFini) {  // 9.18 : tous ont trouvé sauf un → il est éliminé de toute façon, la manche s'arrête
      const [, vivants] = calculElimination({ players: p, settings: s }, Number(s.current_round || 1));
      const rw = d.round_wins || {}, r = (!Array.isArray(rw) && rw[`r${Number(s.current_round || 1)}`]) || {};
      if (vivants.length >= 2 && vivants.filter(x => typeof r[x] === "number").length >= vivants.length - 1) {
        roundFini = true;
        if (!G.fini && !G.elimine) { (gMoi.cases[G.ligne] || []).forEach(t => t.maj("", "", false)); G.tape = []; finirRound(false); }  // la ligne en cours (non validée) s'efface, comme après une reprise
      }
    }
    if (piege && roundFini && !piegeRecapsComplets(d, actifs)) roundFini = false;
    G.mancheFinie = roundFini; if (roundFini) G.minuteur = false;
    if (G.fini && !G.agrandi && !spect) agrandirAdv();  // 9.3, téléphone : manche finie → les grilles des autres prennent la place
    for (const [pid, a] of Object.entries(adv)) {
      const pd = p[pid] || {}; const deco = !(p[pid] && (serverNow === 0 || (serverNow - (pd.last_seen || 0)) / 1000 <= 90));
      const absent = !deco && serverNow !== 0 && (serverNow - (pd.last_seen || 0)) / 1000 > 12;  // 11.12 : a quitté la page SMOUT (verrouillage, autre appli) mais n'est pas encore déconnecté
      a.nm.textContent = capitaliser(pd.name || a.nm.textContent) + (pid === hid ? " ♛" : "");
      themeAdv(a, pd.theme);  // sa grille garde SES couleurs
      a.sc.textContent = mode === "COOP" ? "" : nombre(typeof pd.score === "number" ? pd.score : 0);  // 10.3 : pas de score individuel en Coopératif
      const advIdx = pd.rush_index ?? pd.score ?? 0;
      if (piege) { const nAdv = (((d.piege_pret || {})[pid]) || {}).n; if (typeof nAdv === "number" && a.longueur !== nAdv) construireAdv(pid, a.nm.textContent, nAdv); }
      if (RUSHS.includes(mode) && advIdx < motsRush.length && a.longueur !== motsRush[advIdx].length) construireAdv(pid, a.nm.textContent, motsRush[advIdx].length);
      let lignes = md[pid] || {}; lignes = Array.isArray(lignes) ? lignes.map((v, i) => [i, v]) : Object.entries(lignes).filter(([k]) => /^\d+$/.test(k)).map(([k, v]) => [Number(k), v]);
      lignes = lignes.filter(([, v]) => v && (!RUSHS.includes(mode) || v.w_idx === advIdx));
      const trouve = lignes.some(([, v]) => { const c = (v.c || []).slice(mode === "MYSTERE" ? 1 : 0); return c.length > 0 && c.every(x => x === "B"); });  // Mystère : la case 0 (lettre cachée) est toujours "A"
      let etat, coul = "var(--texte2)";
      if (deco) { etat = "Déconnecté"; coul = "var(--danger)"; }
      else if (absent) { etat = "A quitté la page"; coul = "var(--mal-t)"; }
      else if (mode === "ELIMINATION" && (s.elimines || []).includes(pid)) etat = "Éliminé";
      else if (mode === "COOP") etat = `${lignes.length} proposition${lignes.length > 1 ? "s" : ""}`;
      else if (piege && !fs[pid]) etat = piegeEtatAdv(pid, d, lignes.length);
      else if (RUSHS.includes(mode)) etat = `Mot n° ${advIdx + 1}` + (!omni && advIdx < G.rush ? ` · ${motsRush[advIdx]}` : "");
      else if (fs[pid]) etat = "";  // 11.12 : « Trouvé en n » / « Pas trouvé » retirés (la grille le montre)
      else etat = "";
      a.et.textContent = etat; a.et.style.color = coul;
      if (omni && RUSHS.includes(mode)) { const t = (denseAdv || !large ? "Mot : " : "Mot à trouver : ") + (motsRush[advIdx] || ""); if (a.mm.textContent !== t) a.mm.textContent = t; }  // 9.18 : vue omnisciente, le mot en cours
      const voir = omni || (RUSHS.includes(mode) ? advIdx < G.rush : (G.fini || mode === "COOP" || piege));  // le spectateur voit tout  // Mot piégé : on voit les lettres de tout le monde
      const cible = a.g.cases.map(r => r.map(() => ["", ""]));
      if (mode === "COOP") {  // 10.3 : une ligne : ce qu'il tape en direct (ses propositions arrivent dans la grille commune)
        if (typeof pd.frappe === "string") [...pd.frappe.slice(0, cible[0].length)].forEach((ch, j) => { cible[0][j] = [ch, j === 0 ? "bien" : ""]; });
        a.g.cases.forEach((r, i) => r.forEach((t, j) => t.maj(cible[i][j][0], cible[i][j][1]))); continue;
      }
      for (const [i, v] of lignes) { if (i >= cible.length) continue; (v.c || []).forEach((c, j) => { if (j < cible[i].length) cible[i][j] = [voir ? ((v.l || [])[j] || "") : "", deCode(c)]; }); }
      if ((piege || (voir && !RUSHS.includes(mode) && mode !== "COOP")) && !fs[pid] && typeof pd.frappe === "string") {  // frappe en direct : la ligne qu'il est en train de remplir
        const ligne = Math.max(-1, ...lignes.map(([i]) => i)) + 1;
        if (ligne < cible.length) [...pd.frappe.slice(0, cible[ligne].length)].forEach((ch, j) => { cible[ligne][j] = [ch, j === 0 && mode !== "MYSTERE" ? "bien" : ""]; });
      }
      a.g.cases.forEach((r, i) => r.forEach((t, j) => t.maj(cible[i][j][0], cible[i][j][1])));
    }
    if (mode === "BLAST" && !G.scoresBlast.has(G.round)) {
      const sw = pointsBlast(d);
      if (sw.length) { const rang = sw.findIndex(([pid]) => pid === FB.uid); if (rang >= 0 && rang < 4) { M.score += [4, 3, 2, 1][rang]; FB.patch(pj, { score: M.score }); noterScore(); G.scoresBlast.add(G.round); } }
      else if (roundFini) G.scoresBlast.add(G.round);
    }
    if (G.fini) {
      lienDef.classList.remove("cache");
      if (roundFini) {
        let t = `Le mot était ${G.mot}`;
        if (piege) t = piegeLignesRecap(((d.piege_recap || {})[`r${G.round}`]) || {}, G.piegeDe, piegeNoms(d)).join("\n");
        if (mode === "BLAST") { const parts = pointsBlast(d).slice(0, 4).map(([pid], r) => `${capitaliser((p[pid] || {}).name || "Joueur")} +${[4, 3, 2, 1][r]}`); if (parts.length) t += "\n" + parts.join("   ·   "); }
        let derniere = Number(s.current_round) >= Number(s.rounds);
        if (mode === "ELIMINATION") {
          const [elim, vivants] = calculElimination(d, Number(s.current_round || 1));
          t += elim.length ? `\nÉliminé${elim.length > 1 ? "s" : ""} : ${elim.map(x => capitaliser((p[x] || {}).name || "?")).join(", ")}` : "\nPersonne n'est éliminé";
          derniere = derniere || vivants.length <= 1;
        }
        msg.textContent = t; msg.style.color = "var(--mal-t)";
        if (M.estHote && !G.passe && suivant.classList.contains("cache")) { suivant.textContent = derniere ? "Voir les résultats" : "Manche suivante"; suivant.classList.remove("cache"); }
      } else { msg.textContent = (G.elimine ? "Tu es éliminé : tu regardes la fin de la partie\n" : "") + `En attente des autres joueurs (${fc}/${actifs.length})`; msg.style.color = "var(--texte2)"; }
    }
    return true;
  }
  if (piege) piegeDemarrer(dm);
  (async () => {
    while (gen === M.gen) {
      const d = await lirePartie();
      if (gen !== M.gen) return;
      if (d && !traiter(d)) return;
      await M.attendre(piege ? 350 : 800);  // 11.1 : réveillé dès qu'un changement arrive par le flux ; Mot piégé : le verdict d'un essai passe par un autre joueur, on rafraîchit plus vite
    }
  })();
  const minuteur = setInterval(() => {
    if (gen !== M.gen || !G.minuteur) return;
    if (piege) {  // le temps ne court qu'une fois le choix des mots terminé
      G.reste = piegeFinConnue() ? Math.max(0, Math.floor((conf.timer || 180) - (FB.maintenant() - G.piegeFin))) : (conf.timer || 180);
      if (!piegeFinConnue()) { sT.set("--:--", "var(--texte)"); return; }
    } else G.reste = Math.max(0, Math.floor((conf.timer || 180) - (FB.maintenant() - G.debut)));
    sT.set(mmss(G.reste), G.reste > 30 ? "var(--texte)" : "var(--danger)");
    if (G.reste <= 0) { if (!G.fini) finirRound(false); G.minuteur = false; }
  }, 500);
  nettoyageEcran.push(() => clearInterval(minuteur));
  restaurer();
  maj();
  if (G.elimine) {  // spectateur jusqu'à la fin de la partie
    G.fini = true; kb.remove(); gMoi.cases[0].forEach(t => t.classList.remove("curseur"));
    FB.put(`lobbies/${M.lobby}/partie/fini_states/${FB.uid}`, true);
    msg.textContent = "Tu es éliminé : tu regardes la fin de la partie"; msg.style.color = "var(--texte2)";
  }
}

/* ---------- résultats */
async function resultats() {
  const gen = ++M.gen;
  const d = await lirePartieSure(gen);
  if (!d || gen !== M.gen) return;
  const p = d.players || {}; if (!Object.keys(p).length) return;
  const s = d.settings || {}, mode = s.game_mode || "CLASSIQUE";
  const hote = (p[s.host_id] || {}).name;
  const classement = Object.entries(p).sort((a, b) => (b[1].score || 0) - (a[1].score || 0));
  const top = classement[0][1].score || 0, gagnants = classement.filter(([, v]) => (v.score || 0) === top).map(([, v]) => capitaliser(v.name));
  const rang = {}; let r = 0; classement.forEach(([pid, v], i) => { if (i > 0 && (v.score || 0) < (classement[i - 1][1].score || 0)) r = i; rang[pid] = r; });
  if (!M.spectateur && p[FB.uid]) enregistrerMulti(`${M.lobby}:${s.rush_seed || 0}`, { mode, rang: rang[FB.uid], n: classement.length });  // 11.2 : statistiques multijoueur
  const ordre = classement.length >= 3 ? [1, 0, 2] : classement.length === 2 ? [1, 0] : [0];
  const coop = mode === "COOP";  // 10.3 : Coopératif : résultat de l'équipe (finCoop), pas de classement
  const zoneCoop = h("div.zone-fin-coop"), majCoop = dd => { const sig = JSON.stringify([dd.recap_manches, Object.keys(dd.players || {})]); if (zoneCoop.dataset.sig === sig) return; zoneCoop.dataset.sig = sig; zoneCoop.replaceChildren(finCoop(dd)); };
  if (coop) majCoop(d);
  // 9.0 : « (hôte) » reste à côté du nom de l'hôte (en gris : la couronne est réservée au gagnant), mis à jour si l'hôte change
  const icoHote = pid => h("span.ico-hote", { "data-pid": pid }, pid === s.host_id ? "(hôte)" : "");
  const hauteurs = [150, 110, 84];  // indexées par le rang : ex aequo = même marche
  const podium = h("div.podium", {}, ordre.map(k => { const [pid, v] = classement[k]; const premier = rang[pid] === 0;
    return h("div.centre", {}, premier ? h("div", { style: { color: "var(--mal-t)" }, html: `<svg viewBox="0 0 24 24" style="width:30px;height:30px;stroke:currentColor;fill:none;stroke-width:1.6;stroke-linejoin:round">${SVG.couronne}</svg>` }) : null,
      h("div.gras.nom-podium", { style: { fontSize: "17px", margin: "6px 0 12px" } }, capitaliser(v.name), icoHote(pid)),
      h("div.marche", { style: { height: hauteurs[rang[pid]] + "px", background: premier ? "var(--mal)" : "var(--tuile)", color: premier ? "var(--sur-mal)" : "var(--texte)" } }, h("div.rang", {}, String(rang[pid] + 1)), h("div.gras", { style: { fontSize: "16px" } }, `${nombre(v.score || 0)} pt${(v.score || 0) > 1 ? "s" : ""}`))); }));
  const tab = h("div.tableau", {}, h("div.r.h", {}, h("span", { style: { width: "62px" } }, "#"), h("span", {}, "Joueur"), h("span.p", {}, "Points")),
    classement.map(([pid, v]) => h("div.r" + (pid === FB.uid ? ".moi" : ""), {}, h("span", { style: { width: "62px" } }, String(rang[pid] + 1)), h("span.nom", {}, capitaliser(v.name) + (pid === FB.uid ? " (vous)" : ""), icoHote(pid)), h("span.p", {}, nombre(v.score || 0)))));
  const recap = h("div.t2", { style: { textAlign: "center", fontSize: "14px", whiteSpace: "pre-line" } });
  const majRecap = dd => {  // 9.0 : un récapitulatif par manche pour tous les modes
    const sig = JSON.stringify([dd.piege_recap, dd.rush_recap, dd.recap_manches, Object.keys(dd.players || {})]); if (recap.dataset.sig === sig) return; recap.dataset.sig = sig;
    const b = recapBloc(dd); recap.replaceChildren(...(b ? [b] : []));
  };
  majRecap(d);
  const mot = mode === "PIEGE" ? "" : M.dernierMot;
  const btnSalonFin = boutonSalon("Ramener tous les joueurs au salon ?"), haut = barreHaut(() => { M.quitter(); accueil(); });  // 9.0 : plus de « Salon de … · mode · Partie terminée »
  haut.firstChild.after(btnSalonFin); btnSalonFin.classList.toggle("cache", !M.estHote);
  ecran(haut,
    h("div.centre", { style: { padding: "18px 0 30px", gap: "0" } },
      coop ? zoneCoop : null,
      !coop && mot ? h("div.t2", { style: { fontSize: "17px" } }, "Le dernier mot était") : null,
      !coop && mot ? h("div.ligne", { style: { gap: "8px", margin: "8px 0 12px" } }, [...mot].map(ch => { const t = tuile(46); t.maj(ch, "bien"); return t; })) : null,
      coop ? null : h("div.titre", { style: { fontSize: "min(46px, 10vw)", margin: "0 0 14px", textAlign: "center" } }, gagnants.length === 1 ? `${gagnants[0]} remporte la partie` : "Égalité : " + gagnants.join(" et ")),
      coop ? null : podium, coop ? null : h("div", { style: { height: "18px" } }), coop ? null : tab, coop ? null : h("div", { style: { height: "14px" } }), coop ? null : recap,
      h("div.ligne", { style: { gap: "16px", marginTop: "10px", flexWrap: "wrap", justifyContent: "center" } },
        M.estHote ? bouton("Rejouer dans ce salon", rejouer, { largeur: 280, grand: true }) : (() => { const b = bouton("En attente de l'hôte…", () => {}, { largeur: 280, grand: true, variante: "discret" }); b.disabled = true; return b; })(),
        bouton("Retour à l'accueil", () => { M.quitter(); accueil(); }, { largeur: 240, grand: true, variante: "discret" }))));
  function rejouer() { return M.ramenerAuSalon(); }
  while (gen === M.gen) {
    await M.attendre(1000);
    if (gen !== M.gen) return;
    const dd = await lirePartie();
    if (gen !== M.gen) return;
    if (dd && dd.status === "waiting") { M.score = 0; M.salon(); return; }
    if (dd && dd.settings) {  // l'hôte a pu changer
      M.estHote = dd.settings.host_id === FB.uid; btnSalonFin.classList.toggle("cache", !M.estHote);
      document.querySelectorAll(".ico-hote").forEach(e => { e.textContent = e.dataset.pid === dd.settings.host_id ? "(hôte)" : ""; });
    }
    if (dd && (dd.settings || {}).game_mode === "PIEGE") {  // dernier mot révélé après la fin : récapitulatif et score à jour
      majRecap(dd);
      const total = piegePoints(dd.piege_recap, FB.uid, Number((dd.settings || {}).essais || 8));
      if (total !== M.score) { M.score = total; FB.patch(`lobbies/${M.lobby}/players/${FB.uid}`, { score: total }); noterScore(); }
    } else if (dd) { majRecap(dd); if (coop) majCoop(dd); }  // le récapitulatif de la dernière manche peut arriver juste après
  }
}

/* ------------------------------------------------------------------ retour du téléphone
   Le bouton « retour » du téléphone (ou Alt+←) revient à l'écran précédent comme la flèche de l'écran, au lieu de fermer la page.
   Une entrée d'historique est ajoutée dès la première interaction (les navigateurs ignorent celles ajoutées sans geste de l'utilisateur) et après chaque retour. */
{
  const armer = () => { if (!history.state || history.state.smout !== 1) history.pushState({ smout: 1 }, ""); };
  addEventListener("pointerdown", armer, { once: true, capture: true });
  addEventListener("keydown", armer, { once: true, capture: true });
  addEventListener("popstate", () => {
    if (history.state && history.state.smout === 1) return;  // avance : rien à faire
    const ouvert = [...document.querySelectorAll(".voile:not(.cache), .tiroir:not(.cache)")].pop(), chat = Socle.Chat.ouvert && !Socle.Chat.pc();  // 11.27 : panneaux de côté aussi (« retour » quittait le salon ou la partie derrière eux)
    if (enAccueil && !ouvert) { history.back(); return; }  // sur l'accueil : le retour quitte vraiment la page
    armer();
    if (ouvert) {  // une fenêtre ouverte : on la ferme d'abord, par son propre bouton (11.27 : le panneau Profil / Amis était seulement caché : plus de bandeau d'invitation ensuite)
      if (ouvert.fermer) { ouvert.fermer(); return; }  // fermeture propre à une fenêtre du socle
      const d = ouvert.querySelector(".dlg-non") || [...ouvert.querySelectorAll("button")].find(x => (x.getAttribute("aria-label") || x.textContent) === "Fermer") || ouvert.querySelector(".dlg-oui");
      if (d) d.click(); else ouvert.classList.add("cache"); return;
    }
    if (chat) { Socle.Chat.basculer(false); return; }
    const b = document.querySelector('button.icone[aria-label="Retour"], button.icone[aria-label="Quitter"]');
    const ab = !b && document.querySelector("button.abandonner");  // 11.12 : marathon (pas de flèche) : « Abandonner », confirmé et compté
    if (ab) { ab.click(); return; }
    const suite = () => { if (b) b.click(); else accueil(); };
    if (enJeu && !(b && b.dataset.dialogue)) { confirmer("Quitter la partie ?", "La partie en cours sera perdue.", "Quitter").then(ok => ok && suite()); return; }  // multijoueur : la fenêtre « Quitter la partie ? » s'en charge
    suite();
  });
}

/* ------------------------------------------------------------------ pas de zoom de la page (double appui, pincement)
   touch-action: manipulation (style.css) suffit sur Android et iOS récents ; ceci couvre les navigateurs qui l'ignorent. */
{
  let dernier = 0, x0 = 0, y0 = 0;
  document.addEventListener("touchstart", e => { x0 = e.touches[0].clientX; y0 = e.touches[0].clientY; }, { passive: true, capture: true });
  document.addEventListener("touchend", e => {
    const t = Date.now(), cible = e.target, p = e.changedTouches[0];
    if (Math.hypot(p.clientX - x0, p.clientY - y0) > 10) { dernier = 0; return; }  // 11.27 : un glissé n'est pas un appui (deux glissés rapides dans une liste ouvraient la ligne sous le doigt)
    if (t - dernier < 350 && cible && !cible.closest("input, textarea, select, .touche")) { e.preventDefault(); ((cible.closest("svg") || {}).parentElement || cible).click(); }  // 2e appui rapide : un clic, pas un zoom (11.27 : sur une icône aussi, il était perdu)
    dernier = t;
  }, { passive: false });
  document.addEventListener("touchmove", e => { if (e.touches.length > 1) e.preventDefault(); }, { passive: false });
  for (const g of ["gesturestart", "gesturechange", "dblclick"]) document.addEventListener(g, e => e.preventDefault(), { passive: false });
}

/* ------------------------------------------------------------------ 9.5 : version obsolète */
// version.json (jamais en cache) donne la dernière version publiée ; si elle est plus récente, l'accueil propose de recharger
const versionPlusRecente = (a, b) => { const x = String(a).split(".").map(Number), y = String(b).split(".").map(Number); for (let i = 0; i < Math.max(x.length, y.length); i++) { if ((x[i] || 0) !== (y[i] || 0)) return (x[i] || 0) > (y[i] || 0); } return false; };
const MiseAJour = {
  derniere: null, montree: false,
  async verifier() {
    try {
      const r = await fetch("version.json?t=" + Date.now(), { cache: "no-store" }); if (!r.ok) return;
      const v = (await r.json()).version; if (v && versionPlusRecente(v, VERSION_APP)) { this.derniere = v; this.proposer(); }
    } catch (e) {}
  },
  async proposer() {  // seulement sur l'accueil (jamais en pleine partie), une fois par lancement
    if (!this.derniere || this.montree || !enAccueil || document.querySelector(".voile:not(.cache)")) return;
    this.montree = true;
    if (await dialogue("Version obsolète", `La version ${this.derniere} est disponible (tu as la ${VERSION_APP}).`, [["Plus tard", false, "discret"], ["Mettre à jour", true]])) this.charger();
  },
  async charger() {  // recharge la page : la nouvelle version vient du site (11.28 : les anciens fichiers gardés hors ligne restent jusqu'à ce que les nouveaux soient prêts)
    // 10.10 : on ne désinscrit plus le service worker : cela supprimait aussi l'abonnement aux notifications (plus jamais reçues, interrupteur désactivé au retour)
    try { const r = await navigator.serviceWorker?.getRegistration(); if (r) await Promise.race([r.update(), new Promise(f => setTimeout(f, 3000))]); } catch (e) {}
    await Notifs.journal("maj", true); sessionStorage.setItem("sw_recharge", VERSION_APP); location.replace(location.pathname + "?maj=" + Date.now());
  },
};
let masqueDepuis = 0;
document.addEventListener("visibilitychange", () => { if (document.hidden) { masqueDepuis = Date.now(); Notifs.journal("quitte"); return; }
  if (masqueDepuis && Date.now() - masqueDepuis > 15000 && rafraichir && !document.querySelector(".voile:not(.cache), .tiroir:not(.cache)")) redessiner(rafraichir);  // 11.15 : classement remis à jour au retour (avancement et amis : le socle)
  { MiseAJour.verifier(); Notifs.retour(); } });  // appli restée ouverte en arrière-plan ; 11.11 : notifications réessayées au retour

/* ------------------------------------------------------------------ démarrage */
chargerTheme();
{
  if (!pageARestaurer) accueil();
  // 11.8 : socle branché (compte, pseudo, amis, synchronisation) ; SMOUT garde ses écrans, son thème, son accueil et le retour du téléphone
  Object.defineProperty(Socle, "enAccueil", { get: () => enAccueil, set() {}, configurable: true });
  Object.defineProperty(Socle, "enJeu", { get: () => enJeu, set() {}, configurable: true });
  Socle.accueil = accueil; Socle.chargerTheme = chargerTheme;
  Socle.brancher({ id: "smout", nom: "SMOUT", version: VERSION_APP, synchroCles: CLES_SYNCHRO, fusionner: fusionnerCompte, reunir: true,
    reprise: { chemin: uid => `/${RACINE}/comptes/${uid}` },  // avancement d'avant la 11.8 (/smout/comptes/<uid>), relu une fois
    apresSynchro: () => { chargerTheme(); actualiserAccueil(); Classements.apresSynchro(); }, amis: OPTIONS_AMIS, multi: MULTI });  // 11.9 : salons du socle
  // 11.30 : à la demande de Victor, sa série commencée avant la règle unique est retirée sans compter (les séries commencées depuis ont r = 1) ; gardée de côté sur l'appareil, au cas où. Celles des autres joueurs continuent
  { const sv = lireConfig().marathon_en_cours, e = (sv || {}).etat; if (e && !e.r && pseudo().toUpperCase() === "VICTOR") { majConfig({ marathon_en_cours: null, marathon_mis_de_cote: sv }); Classements.finDirect(); } }
  restaurerPage();  // 11.18 : page rechargée (F5, tirer vers le bas) : on y retourne
  Taches.demarrer();  // classements et corrections de l'administrateur (comptes seulement)
  Notifs.surveiller(); setTimeout(() => Notifs.reparer(), 2500);  // 10.10 : abonnement aux notifications perdu → refait
  if (/[?&](ouvrir|salon)=/.test(location.search)) { const l = location.search; setTimeout(() => Notifs.ouvrir(l), 600); }  // 10.0 : ouvert depuis une notification
  if (/[?&](maj|ouvrir|salon)=/.test(location.search)) { const q = new URLSearchParams(location.search), fb = q.get("test") === "1" && q.get("fb"); history.replaceState(null, "", location.pathname + (fb ? "?test=1&fb=" + encodeURIComponent(fb) : "")); }  // (11.8 : tests : faux serveur gardé)  // adresse propre après une mise à jour
  MiseAJour.verifier();  // 9.5 : version obsolète → proposer de charger la nouvelle
}
