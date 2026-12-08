/* SMOUT — le jeu (web seulement depuis la 11.0 ; l'ancienne appli PC est archivée dans archive/pc). */
"use strict";
const D = window.SMOUT_DONNEES;
const VERSION_APP = D.version;
const FIREBASE_URL = "https://smout-multi-default-rtdb.europe-west1.firebasedatabase.app/";
const FIREBASE_API_KEY = "AIzaSyCUliQiMhKmHZzxrMK6k35Gt0z7zBfZP3g";
const RACINE = "smout";  // 11.6 : dossier de SMOUT (avant : /v7, gardé en lecture seule)
// 11.5 : compte public commun aux jeux de la plateforme (pseudo, code ami, profil, amis, demandes) : dossier /socle (dépôt SOCLE_JEUX).
// Un chemin qui commence par « / » est absolu (/socle/…, /v7/…) ; sinon il est sous /smout. On n'écrit hors de /smout que sous /socle.
// 11.6 : /v7 (ancien dossier de SMOUT, copié dans /smout) est en lecture seule : ses anciens comptes publics servent à la reprise (V7).
const SOCLE = "/socle/", V7 = "/v7/";
const FLUX_URL = window.SMOUT_FLUX_URL || FIREBASE_URL;  // 11.1 : flux temps réel (les tests le dirigent vers le faux serveur)
const NOTIFS_URL = "https://smout-notifs.vicdosreis.workers.dev";  // 10.0 : serveur des vraies notifications (serveur/notifs, Cloudflare)
const VERSION_JEU = "9.1";  // 9.1 : spectateurs et demandes pour regarder une partie en cours (les clients plus anciens entraient en joueur)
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
const MAX_JOUEURS = 8;
const DELAI_REPRISE = 7200;  // « Reprendre » est proposé pendant 2 h après la pause ou l'interruption (tant que le salon existe)  // joueurs par salon (identique au PC et aux règles Firebase : index/nb ≤ 8)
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
  P = calculerPalette(t);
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
function enregistrerResultatMdj(victoire) {
  const c = lireConfig();
  if (victoire) majConfig({ mdj_serie: c.mdj_dernier_gagne === hier() ? (c.mdj_serie || 0) + 1 : 1, mdj_dernier_gagne: aujourdhui() });
  else majConfig({ mdj_serie: 0 });
}
function configSolo() {
  const c = lireConfig();
  return { nb_essais: c.nb_essais ?? 6, nb_lettres_min: c.nb_lettres_min ?? 6, nb_lettres_max: c.nb_lettres_max ?? 10, last_mdj: c.last_mdj || "", difficile: !!c.difficile };
}

/* ------------------------------------------------------------------ mots */
const MOTS = { liste: [], banque: new Set(), multiListe: [], multiBanque: new Set(), pret: null };
MOTS.pret = (async () => {
  const lire = async f => (await (await fetch("fichiers/" + f)).text()).split(/\r?\n/).map(l => l.trim().toUpperCase()).filter(Boolean);
  const [liste, banque] = await Promise.all([lire("mots_trouver.txt"), lire("banque_mots.txt")]);
  MOTS.liste = liste; MOTS.banque = new Set(banque.length ? banque : liste);
  MOTS.multiListe = liste.filter(m => m.length >= 4);
  MOTS.multiBanque = new Set([...MOTS.multiListe, ...banque.filter(m => m.length >= 4)]);
})();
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
function dispositionAdv(nb, essais, longueur, larg, haut, plafondMax = 0) {  // plafondMax : cases plus grandes permises (vue spectateur, 9.1)
  if (nb <= 0) return [1, 14, false];
  const plafond = plafondMax || { 1: 30, 2: 24 }[nb] || 20; let meilleur = null;
  for (const dense of nb >= 3 ? [false, true] : [false]) for (let cols = 1; cols <= Math.min(nb, 4); cols++) {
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
let nettoyageEcran = [];
let enAccueil = false, enJeu = false;  // enAccueil : le retour du téléphone y quitte la page ; enJeu : partie en cours (le retour demande confirmation)
function ecran(...enfants) {
  enAccueil = false; enJeu = false;
  nettoyageEcran.forEach(f => { try { f(); } catch (e) {} }); nettoyageEcran = [];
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
  chevron: '<path d="M9 6l6 6-6 6"/>', check: '<path d="M5 12l5 5 9-10"/>', deconnexion: '<path d="M10 4H6a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h4"/><path d="M15 16l4-4-4-4"/><path d="M19 12H9"/>',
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
  const dispo = Math.min(barre.parentElement.clientWidth || innerWidth, innerWidth) - 16;
  if (barre.scrollWidth <= dispo) return;
  barre.style.gap = "min(" + getComputedStyle(barre).columnGap + ", 4vw)";
  if (barre.scrollWidth > dispo) barre.style.setProperty("--k", String(Math.max(0.5, Math.floor(dispo / barre.scrollWidth * 100) / 100)));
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

/* ------------------------------------------------------------------ accueil */
let themeActuel = D.theme_defaut;
function chargerTheme() {
  const c = lireConfig();
  for (let [n, t] of Object.entries(c.custom_themes || {})) { if (THEMES[n] && THEMES[n].type !== "PERSO") n += " PERSO"; THEMES[n] = Object.assign({}, THEMES[D.theme_defaut], t, { type: "PERSO" }); }  // ne jamais écraser un thème intégré ; clés manquantes : celles du thème par défaut
  themeActuel = THEMES[c.theme] ? c.theme : D.theme_defaut;
  appliquerTheme(themeActuel);
}
function changerTheme(nom, sauver = true) { themeActuel = nom; appliquerTheme(nom); if (sauver) majConfig({ theme: nom }); }
// 9.0 : pseudo en lettres (accents compris), chiffres et espaces uniquement, en majuscules, 10 caractères au plus (9.10 ; comme nettoyer_pseudo de design.py)
const nettoyerPseudo = p => String(p || "").toUpperCase().normalize("NFC").replace(/[^\p{L}0-9 ]/gu, "").replace(/ {2,}/g, " ").replace(/^ +/, "").slice(0, 10);
const pseudo = () => nettoyerPseudo(lireConfig().pseudo).trim() || "ANONYME";

// 10.8 : compte sans pseudo (« Anonyme ») : on demande d'en choisir un, libre, avant de continuer
const pseudoAnonyme = () => { const p = nettoyerPseudo(lireConfig().pseudo || "").trim(); return !p || p === "ANONYME"; };
function exigerPseudo() {
  if (!Compte.email() || !pseudoAnonyme() || document.querySelector(".voile:not(.cache) .pseudo-oblig")) return;
  const ch = h("input.champ.mono", { maxlength: 10, autocomplete: "nickname", style: { width: "100%", fontSize: "18px", height: "48px" } });
  const msg = h("div.gras", { style: { fontSize: "14px", minHeight: "20px", color: "var(--danger)" } });
  ch.addEventListener("input", () => { const x = nettoyerPseudo(ch.value); if (x !== ch.value) ch.value = x; msg.textContent = ""; });
  let o;
  const valider = async () => {
    const t = nettoyerPseudo(ch.value).trim();
    if (!t || t === "ANONYME") { msg.textContent = "Choisis un pseudo."; return; }
    b.disabled = true; msg.style.color = "var(--texte2)"; msg.textContent = "Vérification…";
    const err = await Pseudos.reserver(t); b.disabled = false;
    if (err) { msg.style.color = "var(--danger)"; msg.textContent = err; return; }
    o.remove(); Amis.assurerProfil?.(); Classements.envoye = {}; if (enAccueil) accueil();
  };
  ch.addEventListener("keydown", e => e.key === "Enter" && valider());
  const b = bouton("Valider", valider, { largeur: 160 });
  o = superposition(h("div.col.pseudo-oblig", { style: { gap: "10px" } }, h("div.titre", { style: { fontSize: "26px" } }, "Choisis ton pseudo"),
    h("div.t2", {}, "Il apparaît dans les classements et auprès de tes amis. Deux joueurs ne peuvent pas avoir le même."), ch, msg,
    h("div.ligne", { style: { justifyContent: "flex-end" } }, b)), 420);
  o.montrer(); ch.focus();
}
function accueil() {
  setTimeout(exigerPseudo, 400);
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
  enAccueil = true; setTimeout(() => MiseAJour.proposer(), 300); majPastilleAmis();
  placerClassement(classementBloc("mdj"), "droite");  // 9.4
}
/* page intermédiaire du solo : titre en tuiles, grand bouton « Jouer », puis Marathon et Paramètres (chacun avec son icône) */
const COULEUR_MARATHON = "#A78BFA";  // couleur propre au Marathon (même que COULEUR_MARATHON de page_solo.py)
function resumeReglages(c) {
  const l = c.nb_lettres_min === c.nb_lettres_max ? `${c.nb_lettres_min} lettres` : `${c.nb_lettres_min} à ${c.nb_lettres_max} lettres`;
  return `${c.nb_essais} essais · ${l}` + (c.difficile ? " · difficile" : "");
}
function menuSolo() {
  const rec = lireStats().marathon.meilleur_points || 0, c = configSolo();
  const carte = (cls, icone, t, sub, f) => h("button.carte-menu" + cls, { onclick: f }, h("span.ico", { html: svg(icone) }), h("div", {}, h("div.t", {}, t), h("div.s", {}, sub)));
  const taille = Math.min(60, Math.floor((window.innerWidth - 80) / 4.8));
  const titre = h("div.logo.titre-solo", {}, [..."SOLO"].map((ch, i) => { const t = tuile(taille); t.maj(ch, ["bien", "mal", "bien", "mal"][i]); t.style.boxShadow = "none"; return t; }));
  const marathon = carte(".marathon", "infini", "Marathon", rec ? `Record ${nombre(rec)} pts` : "Jusqu'à l'erreur", () => solo("marathon"));
  marathon.style.setProperty("--mc", COULEUR_MARATHON); marathon.style.setProperty("--mc-t", teinteLisible(COULEUR_MARATHON));
  ecran(entete("", accueil),
    h("div.centre", { style: { flex: 1, justifyContent: "safe center", gap: "12px", padding: "0 0 40px" } },
      titre,
      h("div.t2", { style: { fontSize: "18px", margin: "6px 0 14px", textAlign: "center" } }, "À votre rythme"),
      h("div.menu-ligne", {}, carte(".hero", "jouer", "Jouer", "Partie normale · un mot, à votre rythme", () => solo("libre"))),
      h("div.menu-ligne.petites", {}, marathon, carte(".params", "engrenage", "Paramètres", resumeReglages(c), parametres)), h("div.cl-place")));
  placerClassement(classementBloc("marathon"), "gauche");  // 9.4
}
// 9.9 : menus (accueil, Solo) : le classement sous les cartes, centré ; en partie (marathon), colonne sur le côté sur grand écran
function placerClassement(b, cote, surLeCote = false) {
  const page = document.querySelector(".page"), place = page && page.querySelector(".cl-place");
  if (surLeCote && window.innerWidth >= 1180 && page) { b.classList.add("cl-cote", "cl-" + cote); page.classList.add("avec-cl", "cl-a-" + cote); page.append(b); }
  else if (place) { b.classList.add("cl-dessous"); place.replaceWith(b); }
}
// 9.13 : panneau sur le côté qui réunit le profil (pseudo, compte) et les amis, ouvert par l'avatar (plus d'écran Amis ni de fenêtre « Ton pseudo »)
function changerPseudo(apres) { panneauProfil("profil", typeof apres === "function" ? apres : null); }  // (appelée aussi comme gestionnaire de clic)
function ecranAmis(retour) { panneauProfil("amis", typeof retour === "function" ? retour : null); }
function panneauProfil(onglet = null, apres = null) {
  document.querySelector(".tiroir-profil")?.remove();
  if (!onglet) onglet = "amis";  // 9.14 : le panneau s'ouvre sur les amis
  let ouvert = true;
  const fermer = () => { if (!ouvert) return; ouvert = false; v.remove(); clearInterval(minuteur); if (apres) apres(); else if (enAccueil) accueil(); };
  const corps = h("div.ti-corps");
  const nomTete = h("div.nom"), sousTete = h("div.s");
  const tete = h("div.ti-tete", {}, avatar(pseudo(), 52, 0), h("div", { style: { minWidth: 0 } }, nomTete, sousTete), h("span.ti-x", {}, icone("fermer", fermer, false, "Fermer")));
  const majTete = () => { nomTete.textContent = capitaliser(pseudo()); tete.firstChild.replaceWith(avatar(pseudo(), 52, 0)); };
  const bProfil = h("button.ti-onglet", { onclick: () => montrer("profil") }, "Profil"), badge = h("span.bd.cache");
  const bAmis = h("button.ti-onglet", { onclick: () => montrer("amis") }, "Amis", badge);
  const v = h("div.voile.tiroir-profil", { onclick: e => { if (e.target === v) fermer(); } }, h("div.ti", {}, tete, h("div.ti-onglets", {}, bAmis, bProfil), corps));
  document.body.append(v); nettoyageEcran.push(() => { ouvert = false; v.remove(); clearInterval(minuteur); });
  nomTete.textContent = capitaliser(pseudo());
  if (Compte.email() && FB.uid) FB.get(`${SOCLE}profils/${FB.uid}`).then(pr => { const c = pr && pr.cree; if (c && ouvert) sousTete.textContent = "Joueur depuis " + new Date(c).toLocaleDateString("fr-FR", { month: "long", year: "numeric" }); }).catch(() => {});
  const majBadge = () => { const n = notificationsAmis(); badge.textContent = String(n); badge.classList.toggle("cache", !n); };
  let dessinerAmis = null;
  function montrer(o) {
    onglet = o; bProfil.classList.toggle("on", o === "profil"); bAmis.classList.toggle("on", o === "amis"); majBadge(); dessinerAmis = null;
    corps.replaceChildren(...(o === "profil" ? contenuProfil() : contenuAmis()).filter(Boolean));
  }
  function contenuProfil() {
    // 9.14 : petit bouton pour enregistrer le pseudo (plus d'enregistrement automatique) ; deux joueurs ne peuvent pas avoir le même pseudo
    const ch = h("input.champ.mono", { maxlength: 10, style: { flex: 1, minWidth: 0, height: "48px" }, value: nettoyerPseudo(lireConfig().pseudo) });
    const bulle = h("div.bulle-pseudo.cache");
    const dire = (t, ok) => { bulle.textContent = t; bulle.classList.toggle("ok", !!ok); bulle.classList.remove("cache"); clearTimeout(dire.t); dire.t = setTimeout(() => bulle.classList.add("cache"), ok ? 1600 : 3500); };
    const enregistrer = async () => {
      const t = nettoyerPseudo(ch.value).trim(); if (!t) return dire("Choisis un pseudo.");
      if (t === pseudo() && lireConfig().pseudo_reserve === t) return dire("Enregistré ✓", true);
      bEnr.disabled = true; const err = await Pseudos.reserver(t); bEnr.disabled = false;
      if (err) return dire(err);
      majTete(); dire("Enregistré ✓", true);
    };
    ch.addEventListener("input", () => { const x = nettoyerPseudo(ch.value); if (x !== ch.value) ch.value = x; bulle.classList.add("cache"); });
    ch.addEventListener("keydown", e => e.key === "Enter" && enregistrer());
    const bEnr = h("button.btn-enr-pseudo", { onclick: enregistrer, title: "Enregistrer le pseudo", "aria-label": "Enregistrer le pseudo", html: svg("check", 22) });
    const cfg = lireConfig(), em = cfg.compte_email;
    const compte = em
      ? [h("div.ligne", { style: { gap: "10px", alignItems: "center" } }, h("div", { style: { fontSize: "14px", flex: 1, minWidth: 0, overflow: "hidden", textOverflow: "ellipsis" } }, `Connecté : ${em}`),
          h("button.btn-deconnexion", { title: "Se déconnecter", "aria-label": "Se déconnecter", html: svg("deconnexion", 22),
            onclick: async () => { if (await confirmer("Se déconnecter ?", "Tu quittes le compte sur cet appareil. Ton avancement reste enregistré sur le compte.", "Se déconnecter")) { Compte.deconnecter(); montrer("profil"); } } }))]
      : [cfg.compte_expire ? h("div.gras", { style: { color: "var(--danger)", fontSize: "14px" } }, "Ta session a expiré : reconnecte-toi.") : null,
         h("div.t2", { style: { fontSize: "12.5px" } }, "Crée un compte pour retrouver ton avancement (statistiques, série, thèmes, partie en cours) sur tous tes appareils, et pour avoir des amis."),
         bouton("Se connecter ou créer un compte", () => { fermer(); ouvrirCompte(apres || accueil); }, { variante: "secondaire", largeur: 290, hauteur: 42 })];
    return [h("div.ti-sect", {}, "Pseudo"), h("div.zone-pseudo", {}, h("div.ligne", { style: { gap: "8px" } }, ch, bEnr), bulle), h("div.ti-sect", {}, "Compte"), ...compte];
  }
  function contenuAmis() {
    if (!Compte.email()) return [h("div.titre", { style: { fontSize: "20px", marginTop: "6px" } }, "Crée un compte pour avoir des amis"),
      h("div.t2", { style: { fontSize: "13px" } }, "Les amis suivent ton compte : tu les retrouves sur tous tes appareils."),
      bouton("Se connecter ou créer un compte", () => { fermer(); ouvrirCompte(apres || accueil); }, { largeur: 290, hauteur: 42 })];
    const lblCode = h("div.c", {}, Amis.code || "······"), champ = h("input.champ.mono", { placeholder: "CODE AMI", maxlength: 6, style: { flex: 1, minWidth: 0, height: "44px" } });
    const msg = h("div.gras", { style: { minHeight: "18px", fontSize: "13px" } }), zoneInv = h("div.col", { style: { gap: "4px" } }), zoneDem = h("div.col", { style: { gap: "4px" } }), zoneAmis = h("div.col", { style: { gap: "4px" } });
    champ.addEventListener("input", () => { champ.value = champ.value.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 6); });
    const ajouter = async () => { if (!champ.value) return; msg.style.color = "var(--danger)"; const e = await Amis.ajouter(champ.value);
      if (e && !e.startsWith("✓")) msg.textContent = e; else { msg.style.color = "var(--succes)"; msg.textContent = e ? e.slice(2) + " ✓" : "Demande envoyée ✓"; champ.value = ""; dessiner(); } };
    champ.addEventListener("keydown", e => e.key === "Enter" && ajouter());
    let series = {};  // 9.14 : série du mot du jour de chaque ami (🔥 à côté du pseudo)
    const ligne = (n, i, st, cls, act, u) => h("div.ti-ami", {}, avatar(n, 34, i), h("div", { style: { minWidth: 0 } }, h("div.n", {}, capitaliser(n), u && series[u] ? flamme(series[u]) : null), h("div.st", {}, h("span.pt." + cls), st)), h("div.act", {}, act));
    async function dessiner() {
      if (!Amis.code) await Amis.assurerProfil(); lblCode.textContent = Amis.code || "······";
      await Amis.charger(); Amis.demandes = await FB.get(`${SOCLE}amis_demandes/${FB.uid}`) || {};
      { const iv = await FB.get(`invitations/${FB.uid}`) || {}, now = FB.maintenant() * 1000; Amis.invitations = Object.fromEntries(Object.entries(iv).filter(([, x]) => x && now - (x.t || 0) < 10 * 60000)); }
      majPastilleAmis(); majBadge();
      try { series = Object.fromEntries((await Classements.lire("mdj")).map(e => [e.uid, e.actuelle])); } catch (e) {}
      if (!ouvert || dessinerAmis !== dessiner) return;
      const inv = invitationsRecues();  // 9.14 : invitations à rejoindre une partie
      zoneInv.replaceChildren(...(inv.length ? [h("div.ti-sect", {}, `Invitations (${inv.length})`), ...inv.map(([c, x], i) => ligne(x.pseudo || "?", i + 4, `t'invite · salon ${c}`, "jeu",
        [bouton("Rejoindre", () => { fermer(); rejoindreInvitation(c); }, { largeur: 92 }), bouton("Ignorer", () => { Amis.vues.add("i" + c); delete Amis.invitations[c]; FB.ok("DELETE", `invitations/${FB.uid}/${c}`); majPastilleAmis(); dessiner(); }, { variante: "discret", largeur: 86 })]))] : []));
      const dem = Object.entries(Amis.demandes);
      zoneDem.replaceChildren(...(dem.length ? [h("div.ti-sect", {}, `Demandes reçues (${dem.length})`), ...dem.map(([u, x], i) => ligne(x.pseudo || "?", i + 2, "veut être ton ami", "off",
        [bouton("Accepter", async () => { await Amis.accepter(u); dessiner(); }, { largeur: 92 }), bouton("Refuser", async () => { await Amis.refuser(u); dessiner(); }, { variante: "discret", largeur: 86 })]))] : []));
      const ids = Object.keys(Amis.liste).sort((a, b) => Number(Amis.statut(Amis.profils[b])[2]) - Number(Amis.statut(Amis.profils[a])[2]));
      zoneAmis.replaceChildren(h("div.ti-sect", {}, `Mes amis (${ids.length})`), ...(ids.length ? ids.map((u, i) => { const p = Amis.profils[u] || {}, [st, cls] = Amis.statut(p);
        const act = cls === "jeu" ? bouton("Rejoindre", () => { fermer(); rejoindreSalonAmi(p.salon); }, { variante: "discret", largeur: 100 })
          : M.lobby && cls === "on" && !autreJeu(p) ? bouton("Inviter", () => Amis.inviter(u), { largeur: 90 })
          : h("button.lien.retirer-ami", { style: { color: "var(--texte2)", fontSize: "13px" }, onclick: async () => { if (await confirmer("Retirer cet ami ?", `${capitaliser(p.pseudo || "?")} ne sera plus dans ta liste (et toi plus dans la sienne).`, "Retirer")) { await Amis.retirer(u); dessiner(); } } }, "Retirer");
        const l = ligne(p.pseudo || "?", i, st, cls, act, u); l.style.cursor = "pointer"; l.addEventListener("click", e => { if (!e.target.closest("button")) ficheJoueur(u); }); return l; }) : [h("div.t2", { style: { fontSize: "13px" } }, "Pas encore d'amis : donne ton code ou entre le leur.")]));
    }
    dessinerAmis = dessiner; dessiner();
    return [h("div.ti-code.code-ami", {}, h("div", { style: { flex: 1 } }, h("div.ti-sect", { style: { margin: 0 } }, "Mon code ami"), lblCode),
        icone("copier", () => { navigator.clipboard?.writeText(Amis.code); msg.style.color = "var(--succes)"; msg.textContent = "Code copié ✓"; }, true, "Copier")),
      h("div.ligne.ecran-amis", { style: { gap: "8px" } }, champ, bouton("Ajouter", ajouter, { largeur: 96, hauteur: 44 })), msg, zoneInv, zoneDem, zoneAmis];
  }
  const minuteur = setInterval(() => { if (ouvert && dessinerAmis) dessinerAmis(); }, 8000);
  montrer(onglet);
}
// connexion à un compte existant, création d'un compte (le joueur de cet appareil y est rattaché) ou mot de passe oublié
function ouvrirCompte(apres) {
  if (typeof apres !== "function") apres = accueil;
  const champ = (type, auto) => h("input.champ", { type, autocomplete: auto, style: { width: "420px", maxWidth: "80vw", fontSize: "16px" } });
  const mail = champ("email", "email"), mdp = champ("password", "current-password");
  // 10.8 : pseudo choisi à la création du compte (unique) ; demandé seulement si le joueur n'en a pas encore
  const chPseudo = h("input.champ.mono", { maxlength: 10, autocomplete: "nickname", style: { width: "420px", maxWidth: "80vw", fontSize: "16px" } });
  chPseudo.addEventListener("input", () => { const x = nettoyerPseudo(chPseudo.value); if (x !== chPseudo.value) chPseudo.value = x; });
  const blocPseudo = h("div.col.cache", {}, h("div.t2.gras", { style: { fontSize: "14px", margin: "10px 0 2px" } }, "Pseudo (visible dans les classements)"), chPseudo);
  const montrerPseudo = v => { blocPseudo.classList.remove("cache"); if (v !== undefined) chPseudo.value = nettoyerPseudo(v); chPseudo.focus(); };
  async function creer() {
    const p = nettoyerPseudo(blocPseudo.classList.contains("cache") ? pseudo() : chPseudo.value).trim();
    if (!p || p === "ANONYME") { montrerPseudo(""); return dire("Choisis ton pseudo : deux joueurs ne peuvent pas avoir le même."); }
    dire("Vérification du pseudo…", "var(--texte2)");
    const e = await Pseudos.reserver(p); if (e) { montrerPseudo(p); return dire(e); }
    agir(Compte.creer);
  }
  const msg = h("div.gras", { style: { fontSize: "14px", minHeight: "20px", marginTop: "6px", color: "var(--danger)" } });
  const dire = (t, c = "var(--danger)") => { msg.textContent = t; msg.style.color = c; };
  async function agir(action) {
    dire("Connexion…", "var(--texte2)");
    const err = await action.call(Compte, mail.value, mdp.value);
    if (err) return dire(err);
    o.cacher(); chargerTheme(); apres();
  }
  async function oublie() {
    if (!mail.value.includes("@")) return dire("Entre d'abord ton adresse e-mail.");
    const err = await Compte.reinitialiser(mail.value);
    dire(err || `Un e-mail pour choisir un nouveau mot de passe a été envoyé à ${mail.value.trim()}.`, err ? "var(--danger)" : "var(--succes)");
  }
  mdp.addEventListener("keydown", e => e.key === "Enter" && agir(Compte.connecter));
  const lab = t => h("div.t2.gras", { style: { fontSize: "14px", margin: "10px 0 2px" } }, t);
  const o = superposition(h("div.col", {}, h("div.titre", { style: { fontSize: "28px" } }, "Mon compte"),
    h("div.t2", { style: { margin: "4px 0 6px" } }, "Le même compte sur ton téléphone, ta tablette et ton ordinateur : tu retrouves partout ton avancement."),
    blocPseudo, lab("E-mail"), mail, lab("Mot de passe (6 caractères minimum)"), mdp, msg,
    h("button.lien", { style: { alignSelf: "flex-start", marginTop: "6px" }, onclick: oublie }, "Mot de passe oublié ?"),
    h("div.ligne", { style: { justifyContent: "flex-end", gap: "8px", marginTop: "18px", flexWrap: "wrap" } },
      bouton("Annuler", () => o.cacher(), { variante: "discret", largeur: 110 }),
      bouton("Créer le compte", creer, { variante: "secondaire", largeur: 160 }),
      bouton("Se connecter", () => agir(Compte.connecter), { largeur: 150 }))), 480);
  o.montrer(); mail.focus();
}

/* ------------------------------------------------------------------ solo (modes : libre, mdj, marathon) */
const TITRES = { libre: "Solo", mdj: "Mot du jour", marathon: "Marathon" };
let marathon = null;
async function solo(mode = "libre") {
  if (mode === true) mode = "mdj"; if (mode === false) mode = "libre";
  if (mode === "mdj" && !Compte.email() && !window.MDJ_SANS_COMPTE) return demanderCompteMdj();  // (MDJ_SANS_COMPTE : certains tests hors ligne)  // 10.1 : le mot du jour se joue avec un compte
  await MOTS.pret;
  if (mode === "marathon" && !marathon) marathon = { mots: 0, score: 0, temps: 0, detail: [] };
  if (mode !== "marathon") marathon = null;
  if (mode === "mdj" && Compte.email()) { try { await Compte.tirer(); } catch (e) {} }  // 9.17 : déjà joué sur un autre appareil du compte ?
  const conf = configSolo(); const auj = aujourdhui();
  const difficile = !!conf.difficile && mode !== "mdj";
  if (mode === "mdj" && conf.last_mdj === auj) { mdjDejaJoue(); return; }  // 10.0 : résultat du jour, compte à rebours, classement
  let mot, essais;
  if (mode === "mdj") { mot = await motGraine(trier(MOTS.liste), "mdj:" + auj); essais = 7; }  // la journée ne compte comme jouée que lorsque le mot est vu (victoire, défaite ou abandon) : en quittant avant, on reprend avec ses essais
  else {
    const f = MOTS.liste.filter(m => m.length >= conf.nb_lettres_min && m.length <= conf.nb_lettres_max);
    const l = f.length ? f : MOTS.liste; mot = l[Math.floor(Math.random() * l.length)]; essais = conf.nb_essais;
  }
  const S = { mot, essais, ligne: 0, tape: [mot[0]], penalite: 0, inconnus: 0, historique: [], lignes: [], temps: [], fini: false, statut: {}, debut: Date.now() };  // 10.9 : temps = secondes écoulées à chaque essai validé
  const score = ec => scoreMot(mot.length, essais, S.ligne + 1, difficile, ec, S.inconnus);  // 9.7 : points si le mot est trouvé à cet essai
  const kh = hauteurFenetre() >= 760 ? 50 : 40;
  const taille = () => Math.floor(Math.max(24, Math.min(80, Math.min(58, (hauteurFenetre() - 300 - 3 * (kh + 8)) / essais - 8, (Math.min(window.innerWidth, 640) - 40) / mot.length - 8) * lireZoom())));
  let aide = null;
  const sT = stat("Temps", "00:00"), sS = stat("Score", "0", "var(--mal-t)"), sE = stat("Essai", "1");
  sE.set("1", null, ` / ${essais}`);
  const sTot = mode === "marathon" ? stat("Total", nombre(marathon.score), "var(--bien-t)") : null;
  const g = grille(essais, mot.length, taille());
  const msg = h("div.msg", { style: { color: "var(--danger)", margin: "8px 0 4px", textAlign: "center" } });
  const kb = clavier(ajouter, effacer, valider, kh);
  // 10.10 : « Abandonner » demande confirmation (un appui de trop dévoilait le mot)
  const abandon = h("button.lien", { onclick: async () => { if (S.fini || S.confirme) return; S.confirme = true;
    const ok = await confirmer("Abandonner ?", TEXTE_ABANDON[mode], "Abandonner", "Continuer"); S.confirme = false; if (ok && !S.fini) fin(false); } }, "Abandonner");
  const titre = TITRES[mode] + (mode === "marathon" ? ` · mot ${marathon.mots + 1}` : "") + ` · ${mot.length} lettres` + (difficile ? " · difficile" : "");
  // taille de la grille (− 100 % +) et aide
  const zm = h("span.t2", { style: { fontSize: "13px", minWidth: "44px", textAlign: "center" } }, `${Math.round(lireZoom() * 100)} %`);
  const zoom = d => { const z = Math.round(Math.max(0.6, Math.min(1.6, lireZoom() + d)) * 100) / 100; majConfig({ user_zoom: z }); zm.textContent = `${Math.round(z * 100)} %`; g.cases.flat().forEach(t => t.taille(taille())); kb.zoom(z); };
  ecran(entete(titre, quitter, h("div.ligne", {}, icone("moins", () => zoom(-0.1), false, "Réduire"), zm, icone("plus", () => zoom(0.1), false, "Agrandir"), icone("aide", () => aide.montrer(), false, "Aide")), mode === "mdj" ? "Accueil" : "Solo"),
    h("div.centre.jeu-solo", { style: { gap: "0" } }, h("div.stats", { style: { marginTop: "10px" } }, sT, mode === "mdj" ? null : sS, sE, sTot), h("div.zone-grille", { style: { marginTop: "18px" } }, g), msg, kb, h("div", { style: { margin: "14px 0 20px" } }, abandon)));  // 10.0 : sur téléphone, grille centrée et clavier en bas
  enJeu = true;
  if (mode === "marathon") {  // 9.4 : classement en direct (colonne à gauche sur grand écran ; une ligne sous les stats sinon)
    const b = classementBloc("marathon", { valeur: marathon.score });
    if (window.innerWidth >= 1180) placerClassement(b, "gauche", true);
    else { const lg = h("div.cl-l.moi.cl-direct", { style: { justifyContent: "center", width: "fit-content", margin: "4px auto 0", padding: "0 12px", cursor: "default" } }, h("span", { html: svg("infini", 16) }), h("span.n", {}, "Classement : …"), h("span.t2", { style: { fontSize: "12px" } }));
      document.querySelector(".stats")?.after(lg);
      b.addEventListener("pret", () => { lg.children[1].textContent = `Classement : ${b.rang}${b.rang === 1 ? "er" : "e"}`; lg.children[2].textContent = b.devant ? `· ${nombre(b.devant.valeur - marathon.score + 1)} pts pour dépasser ${capitaliser(b.devant.pseudo)}` : "· en tête !"; }); }
  }
  aide = fenetreAide();  // après ecran() : sinon le nettoyage de l'écran la supprimerait
  const minuteur = setInterval(() => { if (S.fini) return; const ec = Math.floor((Date.now() - S.debut) / 1000); sT.set(mmss(ec)); sS.set(nombre(score(ec))); if (mode === "mdj") majConfig({ mdj_temps: { date: auj, ecoule: ec } }); }, 1000);  // 9.22 : temps retenu chaque seconde (local) : le chrono reprend là où on l'a quitté
  nettoyageEcran.push(() => clearInterval(minuteur));
  sS.set(nombre(score(0)));
  if (mode === "mdj") reprendreMdj();
  document.onkeydown = e => {
    if (S.fini || S.confirme || e.ctrlKey || e.metaKey || e.altKey || !aide.classList.contains("cache")) return;
    const c = e.key.length === 1 ? e.key.toUpperCase() : "";
    if (c && ALPHABET.includes(c)) ajouter(c); else if (e.key === "Backspace") effacer(); else if (e.key === "Enter") valider(); else return;
    e.preventDefault();
  };
  function quitter() { S.fini = true; marathon = null; if (mode === "mdj") accueil(); else menuSolo(); }
  function maj() {
    if (S.fini) return;
    g.cases[S.ligne].forEach((t, i) => t.maj(i < S.tape.length ? S.tape[i] : "", i === 0 ? "bien" : "", i === S.tape.length));
  }
  function message(t, coul, duree = 1600) { msg.textContent = t; msg.style.color = coul || "var(--danger)"; setTimeout(() => { if (!S.fini && msg.textContent === t) msg.textContent = ""; }, duree); }
  function ajouter(c) { if (S.tape.length < mot.length && !S.fini) { S.tape.push(c); maj(); } }
  function effacer() { if (S.fini) return; if (S.tape.length > 1) S.tape.pop(); maj(); }
  function valider() {
    if (S.tape.length !== mot.length || S.fini) return;
    const t = S.tape.join("");
    if (!MOTS.banque.has(t) && t !== mot) { if (mode === "mdj") return message("Mot inconnu"); S.inconnus++; sS.set(nombre(score(Math.floor((Date.now() - S.debut) / 1000)))); return message("Mot inconnu  ·  −5 %"); }  // 9.6 : mot du jour sans points
    if (difficile) { const err = verifierDifficile(S.tape, S.lignes); if (err) return message(err, null, 2200); }
    const res = evaluer(S.tape, mot);
    majStatuts(S.statut, S.tape, res); for (const ch of ALPHABET) kb.setCouleur(ch, S.statut[ch]);
    S.historique.push(res); S.lignes.push([t, res]); S.temps.push(Math.floor((Date.now() - S.debut) / 1000));
    g.cases[S.ligne].forEach((c, i) => c.maj(S.tape[i], res[i], false));
    if (t === mot) fin(true);
    else if (S.ligne + 1 >= essais) fin(false);
    else { S.ligne++; S.tape = [mot[0]]; sE.set(String(S.ligne + 1)); if (mode !== "mdj") sS.set(nombre(score(Math.floor((Date.now() - S.debut) / 1000)))); maj(); if (mode === "mdj") sauverMdj(); }
  }
  // Mot du jour en cours : essais validés, pénalités et temps écoulé (relus par reprendreMdj)
  function sauverMdj() { majConfig({ mdj_en_cours: { date: auj, lignes: S.lignes.map(([t]) => t), tc: S.temps, penalite: S.penalite, ecoule: Math.floor((Date.now() - S.debut) / 1000) } }); }
  // Mot du jour quitté avant d'avoir vu le mot : on retrouve ses essais, son score et son temps (jamais une grille vierge avec les indices en poche)
  function reprendreMdj() {
    const sauve = lireConfig().mdj_en_cours || {}, tps = lireConfig().mdj_temps || {};
    const ecoule = Math.max(sauve.date === auj ? Number(sauve.ecoule) || 0 : 0, tps.date === auj ? Number(tps.ecoule) || 0 : 0);
    if (ecoule) { S.debut = Date.now() - ecoule * 1000; sT.set(mmss(ecoule)); }  // même sans essai validé : le chrono ne repart pas de zéro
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
    S.fini = true; const ec = Math.floor((Date.now() - S.debut) / 1000);
    const sc = victoire && mode !== "mdj" ? score(ec) : 0, nEssais = S.ligne + 1;  // 9.6 : pas de score au mot du jour
    const detail = { l: codeLignes(S.lignes), tl: tempsParEssai(S.temps), t: ec };  // 10.9 : mots tentés et temps de chaque essai (résumé des dernières parties)
    let titreFin, stats, rejouer = () => solo(mode), partage = null, note = null;
    if (mode === "marathon") {
      marathon.temps += ec; marathon.detail = [...(marathon.detail || []), Object.assign({ m: mot, v: !!victoire, e: nEssais, s: Math.trunc(sc) }, detail)].slice(-60);
      if (victoire) {
        marathon.mots++; marathon.score += sc; sTot.set(nombre(marathon.score));
        message(`Trouvé ! +${nombre(sc)} pts · mot suivant…`, "var(--succes)", 5000);
        setTimeout(() => { if (marathon && document.body.contains(msg)) solo("marathon"); }, 1300); return;
      }
      const m = marathon, ancien = lireStats().marathon.meilleur_points || 0, record = enregistrerMarathon(m.mots, m.score, mot, { essais: conf.nb_essais, lmin: conf.nb_lettres_min, lmax: conf.nb_lettres_max, difficile: !!difficile }, { t: m.temps, w: m.detail });
      note = record && m.score ? "Nouveau record !" : `Record : ${nombre(Math.max(ancien, m.score))} pts`;
      titreFin = "Marathon terminé"; stats = [["Mots trouvés", String(m.mots)], ["Score total", nombre(m.score), "var(--mal-t)"], ["Temps", mmss(m.temps)]];
      partage = `SMOUT · Marathon · ${m.mots} mot${m.mots > 1 ? "s" : ""} · ${nombre(m.score)} pts` + (difficile ? " · difficile" : "") + `\n${D.url_web}`;
      rejouer = () => { marathon = null; solo("marathon"); }; marathon = null;
    } else {
      if (mode === "mdj") { majConfig({ last_mdj: aujourdhui(), mdj_en_cours: null, mdj_temps: null }); enregistrerResultatMdj(victoire); Notifs.publierJoue(); }
      const essaisTxt = victoire ? `${nEssais} / ${essais}` : `– / ${essais}`;
      enregistrerPartie({ libre: "solo", mdj: "mdj" }[mode], victoire, nEssais, sc, mot, "", ec, detail);
      if (mode === "mdj") {
        const d = new Date(); const t = `Mot du jour ${String(d.getDate()).padStart(2, "0")}/${String(d.getMonth() + 1).padStart(2, "0")}` + (difficile ? " (difficile)" : "");
        partage = textePartage(t, S.historique, essaisTxt.replace(/ /g, ""), null, D.url_web);
        // 10.0 : grille du jour gardée pour la page « déjà joué » (lettres masquées tant qu'on ne demande pas à les voir)
        majConfig({ mdj_resultat: { d: auj, v: !!victoire, e: nEssais, max: essais, t: ec, partage, lignes: detail.l, tl: detail.tl } });
      }
      titreFin = victoire ? (mode === "mdj" ? "Bravo, mot du jour trouvé !" : "Bravo, mot trouvé !") : "Perdu…";
      stats = mode === "mdj" ? [["Temps", mmss(ec)], ["Essais", essaisTxt]] : [["Temps", mmss(ec)], ["Score", nombre(sc), "var(--mal-t)"], ["Essais", essaisTxt]];
      if (mode === "mdj") rejouer = null;
    }
    const tt = Math.max(26, Math.min(56, Math.floor((Math.min(window.innerWidth, 700) - 30) / mot.length) - 8));
    const tl = h("div.ligne", { style: { gap: "8px", margin: "10px 0 20px" } }, [...mot].map(ch => { const t = tuile(tt); t.maj(ch, victoire ? "bien" : ""); return t; }));
    const hist = grilleTemps(detail.l, detail.tl, { derniers: 8, taille: 22, lettres: false, largeur: Math.min(innerWidth, 560) - 60 });  // 10.9 : temps de chaque essai à droite
    hist.style.marginBottom = "20px";
    const msgCopie = h("div.gras", { style: { color: "var(--succes)", minHeight: "22px", fontSize: "14px", marginBottom: "6px", textAlign: "center" } });
    const v = h("div.voile", {}, h("div.centre", {},
      h("div.t2", { style: { fontSize: "17px" } }, "Le mot était"), tl,
      h("div.titre", { style: { fontSize: "min(52px, 10vw)", textAlign: "center" } }, titreFin),
      note ? h("div.t2", { style: { fontSize: "17px", marginTop: "6px" } }, note) : null,
      h("div.stats", { style: { margin: "22px 0", gap: "min(68px, 7.5vw)" } }, stats.map(([a, b, c]) => stat(a, b, c, 34))),
      hist, msgCopie,
      h("div.ligne", { style: { gap: "16px", flexWrap: "wrap", justifyContent: "center" } },
        rejouer ? bouton("Rejouer", rejouer, { largeur: 210, grand: true }) : null,
        bouton("Retour", mode === "mdj" ? accueil : menuSolo, { largeur: 230, grand: true, variante: "discret" }))));
    document.body.append(v); nettoyageEcran.push(() => v.remove());
  }
  maj();
}
const TEXTE_ABANDON = { libre: "Le mot sera dévoilé et la partie comptée comme perdue.", mdj: "Le mot du jour sera dévoilé et compté comme perdu : tu ne pourras plus le rejouer aujourd'hui.",
  marathon: "Le marathon s'arrête ici et le mot sera dévoilé." };
async function partager(texte, cible) {
  try { if (navigator.share && matchMedia("(pointer: coarse)").matches) { await navigator.share({ text: texte }); return; } } catch (e) { if (e.name === "AbortError") return; }
  try { await navigator.clipboard.writeText(texte); cible.textContent = "Résultat copié ✓ — colle-le à tes amis"; }
  catch (e) { cible.style.whiteSpace = "pre-line"; cible.textContent = texte; }
}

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
  st.marathon = Object.assign({ parties: 0, record: 0, record_score: 0, mots: 0, meilleur_points: 0 }, st.marathon || {});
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
function enregistrerPartie(genre, victoire, essais = 0, score = 0, mot = "", detail = "", temps = 0, plus = null) {
  const st = lireStats(), s = st[genre];
  s.parties++;
  if (victoire && temps > 0) { s.temps_total = (s.temps_total || 0) + Math.trunc(temps); s.temps_nb = (s.temps_nb || 0) + 1; }  // 9.24
  if (victoire) { s.victoires++; s.serie++; s.repartition[essais] = (s.repartition[essais] || 0) + 1; s.meilleur_score = Math.max(s.meilleur_score, Math.trunc(score)); } else s.serie = 0;
  s.meilleure_serie = Math.max(s.meilleure_serie, s.serie);
  if (genre === "mdj") {  // 9.25 : classement de la semaine
    synchroSemaine(st); const w = st.mdj_sem; w.parties++; w.essais_total += victoire ? Number(essais) || 8 : 8;
    if (victoire) { w.mots++; if (temps > 0) { w.temps_total += Math.trunc(temps); w.temps_nb++; } }
    // 10.2 : résultat de chaque jour (trouvé, essais, temps) : permet de corriger un jour précis (outil corriger-jour-mdj.yml)
    const j = aujourdhui(); w.jours = w.jours || {}; if (!w.jours[j]) w.jours[j] = { v: !!victoire, e: victoire ? Number(essais) || 0 : 0, t: victoire && temps > 0 ? Math.trunc(temps) : 0 };
  }
  st.historique = [Object.assign({ d: aujourdhui(), g: genre, m: mot, v: !!victoire, e: essais, s: Math.trunc(score), x: detail }, plus || {}), ...st.historique].slice(0, 30);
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
function enregistrerMarathon(nb, score, dernier = "", reglages = null, plus = null) {
  const st = lireStats(), m = st.marathon;
  m.parties++; m.mots += nb;
  if (nb > m.record || (nb === m.record && score > m.record_score)) { m.record = nb; m.record_score = Math.trunc(score); }
  const nouveau = Math.trunc(score) > (m.meilleur_points || 0);  // 9.7 : le record du marathon est en points (nouveau calcul, repart de zéro)
  if (nouveau) { m.meilleur_points = Math.trunc(score); m.meilleur_detail = Object.assign({ mots: nb }, reglages || {}, plus && Number.isFinite(plus.t) ? { temps: Math.trunc(plus.t) } : {}); }  // 10.10 : temps de la partie  // 9.10 : mots et réglages de cette partie
  st.historique = [Object.assign({ d: aujourdhui(), g: "marathon", m: dernier, v: nb > 0, e: nb, s: Math.trunc(score), x: "" }, plus || {}), ...st.historique].slice(0, 30);
  majConfig({ stats: st }); return nouveau;
}

/* 10.0 : mot du jour déjà joué : ma grille (lettres cachées par défaut pour ne pas divulgâcher), temps, essais, série,
   compte à rebours jusqu'au prochain mot, partage et classement de la semaine (comme mdj_deja_joue de page_solo.py) */
function tempsAvantDemain() {
  const d = new Date(), m = new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1) - d, hh = Math.floor(m / 3600000), mn = Math.floor(m % 3600000 / 60000);
  return hh ? `${hh} h ${String(mn).padStart(2, "0")}` : `${Math.max(1, mn)} min`;
}
function mdjDejaJoue() {
  const r = lireConfig().mdj_resultat, [serie] = serieMotDuJour(), ok = r && r.d === aujourdhui() && Array.isArray(r.lignes);
  const carte = h("div.rg-carte.mdj-fini"), msg = h("div.gras.msg-copie");
  const compte = h("b"), prochain = h("div.t2.prochain", {}, "Prochain mot dans ", compte);
  const majCompte = () => { compte.textContent = tempsAvantDemain(); if (enAccueil === false && !document.body.contains(compte)) clearInterval(minuteur); };
  const minuteur = setInterval(majCompte, 20000); nettoyageEcran.push(() => clearInterval(minuteur)); majCompte();
  const stats = h("div.stats", {}, ...(ok ? [stat("Temps", mmss(r.t || 0), null, 26), stat("Essais", r.v ? `${r.e} / ${r.max}` : `– / ${r.max}`, null, 26)] : []), stat("Série", `🔥 ${serie || 0}`, null, 26));
  if (ok) {
    const grille = h("div.mdj-grille"); let montre = false;
    const dessiner = () => grille.replaceChildren(grilleTemps(r.lignes, r.tl, { taille: 32, lettres: montre, largeur: Math.min(innerWidth, 560) - 70 }));  // 10.9 : temps de chaque essai à droite
    const voir = bouton("Afficher les lettres", () => { montre = !montre; dessiner(); voir.textContent = montre ? "Masquer les lettres" : "Afficher les lettres"; }, { variante: "discret", largeur: 220 });
    dessiner();
    carte.append(h("div.gras.mdj-titre", {}, r.v ? `Trouvé en ${r.e} essai${r.e > 1 ? "s" : ""} ✓` : "Pas trouvé aujourd'hui"), grille, voir, stats, prochain,
      msg);
  } else carte.append(h("div.gras.mdj-titre", {}, "Déjà joué aujourd'hui"), stats, prochain);
  ecran(entete("", accueil), h("div.rg.page-mdj-fini", {}, h("div.rg-titre", {}, "Mot du jour"), carte), h("div.centre", { style: { padding: "0 0 30px" } }, h("div.cl-place")));
  placerClassement(classementBloc("mdj"), "droite");  // même place et même largeur que sur l'accueil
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
  const corps = [h("div.caps", {}, `${NOMS_GENRES[x.g] || x.g} · ${dateLongue(x.d)}`)];
  if (x.g === "marathon") {
    corps.push(h("div.titre", { style: { fontSize: "26px" } }, `${x.e} mot${x.e > 1 ? "s" : ""} trouvé${x.e > 1 ? "s" : ""}`),
      h("div.stats", { style: { gap: "28px" } }, stat("Score", nombre(x.s), "var(--mal-t)", 24), Number.isFinite(x.t) ? stat("Temps", mmss(x.t), null, 24) : null));
    if (Array.isArray(x.w) && x.w.length) corps.push(h("div.rp-mots", {}, ...x.w.map((w, i) => h("div.rp-mot", {},
      h("div.rp-tete", {}, h("span.gras", {}, `${i + 1}. `, h("span.chiffres", {}, w.m)), h("span.t2", {}, [w.v ? `${w.e} essai${w.e > 1 ? "s" : ""}` : "raté", Number.isFinite(w.t) ? mmss(w.t) : null, w.v ? `${nombre(w.s)} pts` : null].filter(Boolean).join(" · "))),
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
    return h("div.rg-l.hist-l", { title: "Voir le résumé", onclick: () => resumePartie(x), style: { color: x.v ? null : "var(--texte2)" } },
      h("div.rg-t", {}, h("div.rg-n", {}, g, x.m ? h("span.chiffres", { style: { marginLeft: "8px" } }, x.m) : null), h("div.rg-d", {}, d)),
      val(x.v || x.g === "marathon" ? `${res} · ${nombre(x.s || 0)} pts` : res), h("span.hist-ch", { html: svg("chevron", 16) }));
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
  const c = configSolo();
  if (lireConfig().daltonien) { majConfig({ daltonien: false }); appliquerTheme(themeActuel); }  // 9.14 : plus de mode daltonien
  ecran(entete("", menuSolo), h("div.rg.page-parametres", {}, h("div.rg-titre", {}, "Paramètres"),
    ...groupeReglages("Partie",
      ligneReglage("lignes", "Essais par mot", segments([4, 5, 6, 7, 8], c.nb_essais, v => majConfig({ nb_essais: v })), { dessous: true }),
      ligneReglage("regle", "Longueur des mots", pasPlage(6, 10, [c.nb_lettres_min, c.nb_lettres_max], v => majConfig({ nb_lettres_min: v[0], nb_lettres_max: v[1] })), { large: true })),
    ...groupeReglages("Difficulté",
      ligneReglage("eclair", "Mode difficile", interrupteur(!!c.difficile, v => majConfig({ difficile: v })), { desc: "Les lettres trouvées doivent être réutilisées" }))));
}

// 10.0 : page Réglages (engrenage de l'accueil) : pour l'instant les notifications (préférences du compte, communes au PC)
const TYPES_NOTIFS = [["ami", "Demandes d'ami", "amis"], ["invitation", "Invitations à une partie", "enveloppe"], ["accepte", "Ami accepté", "ami_ok"], ["rappel", "Rappel du mot du jour", "calendrier"]];
function reglages() {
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
  Notifs.lirePrefs().then(p => {
    p.heure = Math.max(8, Math.min(22, Math.round(Number(p.heure) || 19)));
    let attente = null; const sauver = () => { clearTimeout(attente); attente = setTimeout(() => Notifs.enregistrerPrefs(p), 300); };
    prevenir.replaceChildren(...TYPES_NOTIFS.map(([k, t, ic]) => ligneReglage(ic, t, interrupteur(p[k] !== false, v => { p[k] = v; sauver(); }))),
      ligneReglage("horloge", "Heure du rappel", choixHeure(p.heure, v => { p.heure = v; sauver(); })));
  });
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
const FB = {
  uid: "", jetonId: null, refresh: lireConfig().auth_refresh || null, expire: 0, offset: 0, enCours: null,  // même joueur d'une visite à l'autre (reprise de partie)
  async jeton() {
    const rt = lireConfig().auth_refresh || null;
    if (rt !== this.refresh) { this.refresh = rt; this.jetonId = null; this.expire = 0; }  // connexion / déconnexion faite sur la page Compte
    if (this.jetonId && Date.now() / 1000 < this.expire - 120) return this.jetonId;
    if (this.enCours) return this.enCours;
    this.enCours = (async () => {
      try {
        if (this.refresh) {
          const r = await fetchLimite(`https://securetoken.googleapis.com/v1/token?key=${FIREBASE_API_KEY}`, { method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" }, body: `grant_type=refresh_token&refresh_token=${encodeURIComponent(this.refresh)}` });
          if (r.ok) { const d = await r.json(); this.appliquer(d.id_token, d.refresh_token, d.user_id, d.expires_in); return this.jetonId; }
          if (lireConfig().compte_email) majConfig({ compte_email: null, compte_sync: null, compte_expire: true });  // session du compte refusée (mot de passe changé…) : déconnecté
        }
        const r = await fetchLimite(`https://identitytoolkit.googleapis.com/v1/accounts:signUp?key=${FIREBASE_API_KEY}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ returnSecureToken: true }) });
        if (r.ok) { const d = await r.json(); this.appliquer(d.idToken, d.refreshToken, d.localId, d.expiresIn); }
      } catch (e) { console.error(e); }
      return this.jetonId;
    })();
    try { return await this.enCours; } finally { this.enCours = null; }
  },
  appliquer(t, r, uid, exp) { if (r && r !== this.refresh) majConfig({ auth_refresh: r }); this.jetonId = t; this.refresh = r; this.uid = uid; this.expire = Date.now() / 1000 + Number(exp); },
  async req(method, path, data, keepalive = false) {
    if (!path || path.endsWith("/") || path.includes("//")) return { ok: false };  // salon déjà quitté : rien à lire
    if (method !== "GET" && path.startsWith("/") && !path.startsWith(SOCLE)) return { ok: false };  // 11.6 : /v7 en lecture seule
    try {
      const t = await this.jeton(); if (!t) return { ok: false };
      // 9.1 : un spectateur n'écrit rien dans la partie (seulement sa fiche de spectateur, ses demandes, son horloge, son compte)
      if (method !== "GET" && typeof M !== "undefined" && M.spectateur && !/^(horloge|comptes|demandes|profils|amis|amis_demandes|invitations|codes_amis|pseudos)\/|^\/socle\/|\/spectateurs\//.test(path)) return { ok: false };
      const avant = Date.now();
      const r = await (keepalive ? fetch : fetchLimite)(`${FIREBASE_URL}${path.startsWith("/") ? path.slice(1) : RACINE + "/" + path}.json?auth=${t}`, { method, keepalive, headers: { "Content-Type": "application/json" }, body: data === undefined ? undefined : JSON.stringify(data) });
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
  maintenant() { return Date.now() / 1000 + this.offset; },
};
const SV = { ".sv": "timestamp" };
// 11.1 : applique un événement du flux Firebase (« put » sur un chemin) à la copie locale ; renvoie la nouvelle racine
function appliquerFlux(racine, chemin, val) {
  const k = String(chemin).split("/").filter(Boolean);
  if (!k.length) return val === undefined ? null : val;
  if (!racine || typeof racine !== "object") racine = {};
  let n = racine;
  for (const x of k.slice(0, -1)) { if (!n[x] || typeof n[x] !== "object") n[x] = {}; n = n[x]; }
  if (val === null || val === undefined) delete n[k[k.length - 1]]; else n[k[k.length - 1]] = val;
  return racine;
}

/* ------------------------------------------------------------------ compte (identique à compte.py)
   Sans compte : un joueur anonyme par appareil. « Créer un compte » rattache ce joueur à l'e-mail (même identifiant) ;
   « Se connecter » ailleurs reprend ce joueur et son avancement (le compte remplace les données de l'appareil).
   L'avancement est copié sous /smout/comptes/<uid> (lisible par son seul propriétaire), envoyé après chaque changement, relu au chargement. */
const CLES_SYNCHRO = ["pseudo", "theme", "custom_themes", "daltonien", "user_zoom", "nb_essais", "nb_lettres_min", "nb_lettres_max", "difficile",
  "stats", "last_mdj", "mdj_serie", "mdj_dernier_gagne", "mdj_en_cours", "partie_en_cours", "mdj_resultat"];
const ERREURS_COMPTE = {
  EMAIL_EXISTS: "Cette adresse a déjà un compte : utilise « Se connecter ».", INVALID_EMAIL: "Adresse e-mail invalide.", MISSING_PASSWORD: "Entre un mot de passe.",
  WEAK_PASSWORD: "Mot de passe trop court (6 caractères minimum).", INVALID_LOGIN_CREDENTIALS: "E-mail ou mot de passe incorrect.",
  INVALID_PASSWORD: "E-mail ou mot de passe incorrect.", EMAIL_NOT_FOUND: "E-mail ou mot de passe incorrect.", USER_DISABLED: "Ce compte est désactivé.",
  TOO_MANY_ATTEMPTS_TRY_LATER: "Trop d'essais : réessaie dans quelques minutes.", OPERATION_NOT_ALLOWED: "Les comptes ne sont pas encore activés sur le serveur.",
  CREDENTIAL_TOO_OLD_LOGIN_AGAIN: "Reconnecte-toi puis réessaie." };
const PAS_DE_RESEAU = "Connexion au serveur impossible. Vérifie ta connexion internet.";
const Compte = {
  minuteur: null, bloque: false,
  email() { return lireConfig().compte_email || null; },
  async identite(op, corps) {
    const r = await fetch(`https://identitytoolkit.googleapis.com/v1/accounts:${op}?key=${FIREBASE_API_KEY}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(corps) });
    let d = null; try { d = await r.json(); } catch (e) {} return { ok: r.ok, d };
  },
  erreur(d) { const c = String((((d || {}).error) || {}).message || "").split(" ")[0]; return ERREURS_COMPTE[c] || (c ? "Erreur du serveur : " + c : PAS_DE_RESEAU); },
  // crée le compte en y rattachant le joueur de cet appareil (même identifiant, avancement conservé) ; renvoie null ou un message d'erreur
  async creer(mail, mdp) {
    mail = (mail || "").trim().toLowerCase();
    try {
      const t = await FB.jeton(); if (!t) return PAS_DE_RESEAU;
      // signUp + idToken = rattachement (même identifiant) ; « update » est refusé quand la protection contre l'énumération des e-mails est active
      const { ok, d } = await this.identite("signUp", { idToken: t, email: mail, password: mdp || "", returnSecureToken: true });
      if (!ok) return this.erreur(d);
      if (d.idToken) FB.appliquer(d.idToken, d.refreshToken, d.localId, d.expiresIn || 3600);
      majConfig({ compte_email: mail, compte_expire: null }); await this.pousser(); return null;
    } catch (e) { return PAS_DE_RESEAU; }
  },
  // connexion : l'avancement du compte remplace celui de l'appareil (s'il n'en a pas, celui de l'appareil est envoyé)
  async connecter(mail, mdp) {
    mail = (mail || "").trim().toLowerCase();
    try {
      const { ok, d } = await this.identite("signInWithPassword", { email: mail, password: mdp || "", returnSecureToken: true });
      if (!ok) return this.erreur(d);
      FB.appliquer(d.idToken, d.refreshToken, d.localId, d.expiresIn || 3600);
      majConfig({ compte_email: mail, compte_sync: null, compte_expire: null });
      if (!(await this.tirer())) await this.pousser(); return null;
    } catch (e) { return PAS_DE_RESEAU; }
  },
  async reinitialiser(mail) {
    try { const { ok, d } = await this.identite("sendOobCode", { requestType: "PASSWORD_RESET", email: (mail || "").trim().toLowerCase() }); return ok ? null : this.erreur(d); }
    catch (e) { return PAS_DE_RESEAU; }
  },
  // quitte le compte sur cet appareil : l'avancement local reste, un nouveau joueur anonyme sera créé au besoin
  deconnecter() { majConfig({ compte_email: null, compte_sync: null, auth_refresh: null }); FB.jetonId = null; FB.refresh = null; FB.uid = ""; FB.expire = 0; },
  async pousser() {
    if (!this.email() || !(await FB.jeton())) return false;
    const c = lireConfig(), donnees = Object.fromEntries(CLES_SYNCHRO.filter(k => k in c).map(k => [k, c[k]]));
    if (!(await FB.ok("PUT", `comptes/${FB.uid}`, { maj: SV, donnees: JSON.stringify(donnees) }))) return false;
    const m = await FB.get(`comptes/${FB.uid}/maj`); if (typeof m === "number") majConfig({ compte_sync: m }); return true;
  },
  // relit le compte : s'il est plus récent que la dernière synchronisation, il remplace l'avancement de l'appareil (true si appliqué)
  async tirer() {
    if (!this.email() || !(await FB.jeton())) return false;
    const d = await FB.get(`comptes/${FB.uid}`);
    if (!d || typeof d.maj !== "number" || d.maj <= (lireConfig().compte_sync || 0)) return false;
    let donnees = {}; try { donnees = JSON.parse(d.donnees || "{}"); } catch (e) {}
    const maj = Object.fromEntries(CLES_SYNCHRO.map(k => [k, k in donnees ? donnees[k] : null])); maj.compte_sync = d.maj;
    // 9.17 : un mot du jour déjà joué sur cet appareil (même avant de se connecter) reste joué : pas de 2e partie le même jour
    const local = lireConfig().last_mdj || "";
    // 10.1 : mot du jour débloqué par l'outil d'administration (debloquer-mdj.yml) : la partie de ce jour-là sur cet appareil ne bloque plus
    const debloque = !!donnees.mdj_deblocage && donnees.mdj_deblocage === local && lireConfig().mdj_debloque_vu !== donnees.mdj_deblocage;
    const plusRecent = !debloque && local > (maj.last_mdj || "");
    const rl = lireConfig().mdj_resultat;  // 10.7 : grille du jour gardée si le compte n'en a pas (synchro d'une ancienne version) et qu'elle est du jour joué
    if (!maj.mdj_resultat && rl && rl.d && rl.d === (maj.last_mdj || local)) maj.mdj_resultat = rl;
    if (debloque) { maj.mdj_debloque_vu = donnees.mdj_deblocage; maj.mdj_resultat = null; maj.mdj_en_cours = null; maj.mdj_temps = null; }
    if (plusRecent) { maj.last_mdj = local; maj.mdj_en_cours = null; }
    this.bloque = true; try { majConfig(maj); } finally { this.bloque = false; }
    if (plusRecent) this.pousser();
    return true;
  },
  apresMaj(cles) {  // envoi automatique, regroupé (au plus un envoi toutes les 2 s)
    if (this.bloque || !this.email() || !cles.some(k => CLES_SYNCHRO.includes(k)) || this.minuteur) return;
    this.minuteur = setTimeout(() => { this.minuteur = null; this.pousser(); }, 2000);
  },
  async demarrer() { if (this.email() && (await this.tirer())) { chargerTheme(); if (enAccueil) accueil(); } },
};
APRES_MAJ_CONFIG.push(cles => Compte.apresMaj(cles));

/* ------------------------------------------------------------------ multijoueur : état commun (équivalent de PageMulti) */
const M = {
  lobby: "", estHote: false, score: 0, reglages: { essais: 8, min: 6, max: 7, rounds: 3, round_num: 1, timer: 180, password: "", visible: true, game_mode: "CLASSIQUE" },
  nbJoueurs: 1, statut: "waiting", dernierMot: "", gen: 0, battement: null,
  spectateur: false,  // 9.1 : on regarde (fiche dans spectateurs/<uid>), on ne joue pas
  pseudo() { return pseudo(); },
  vuOk: 0,
  // Lecture du salon. Si on n'y figure plus (exclu après une mise en veille, salon fermé) pendant 10 s, retour au menu multijoueur.
  async lireSalon() {
    if (!this.lobby) return null;
    const lobby = this.lobby, d = await this.lireDonnees(lobby);
    if (lobby !== this.lobby) return null;
    if (d && d.players && d.players[FB.uid]) { this.vuOk = Date.now(); return d; }
    if (this.spectateur) {  // spectateur : jamais de réinscription comme joueur
      if (d && d.spectateurs && d.spectateurs[FB.uid]) { this.vuOk = Date.now(); return d; }
      if (this.vuOk && Date.now() - this.vuOk > 10000) { this.lobby = ""; this.gen++; this.spectateur = false; this.vuOk = 0; ecran(); setTimeout(() => { multiAccueil(); informer("Ce salon n'existe plus.", "Salon fermé"); }, 0); return null; }
      return d;
    }
    // retiré du salon (ancien client, longue mise en veille) : on s'y réinscrit tout seul, sans déconnexion
    if (Date.now() - (this.dernierRetour || 0) > 3000) {
      this.dernierRetour = Date.now();
      const moi = { name: this.pseudo(), score: this.score, last_seen: SV, arrivee: SV, theme: palettePublique() }, preuve = await preuveSalon(lobby, this.reglages.password || "");
      if (preuve) moi.preuve = preuve;
      if (await FB.ok("PUT", `lobbies/${lobby}/players/${FB.uid}`, moi)) {
        const d2 = await FB.get(`lobbies/${lobby}`);
        if (lobby === this.lobby && d2 && d2.players && d2.players[FB.uid]) { this.vuOk = Date.now(); return d2; }
      }
    }
    if (this.vuOk && Date.now() - this.vuOk > 10000) {
      this.lobby = ""; this.gen++; this.estHote = false; this.vuOk = 0;
      ecran(); setTimeout(() => { multiAccueil(); informer("Ce salon n'existe plus.", "Salon fermé"); }, 0);
      return null;
    }
    return d;
  },
  /* 11.1 : flux temps réel du salon (EventSource sur lobbies/<code>) : chaque changement arrive aussitôt, sans relire tout le salon
     toutes les 0,8 s (héritage de l'appli PC). Relecture classique en secours : flux pas encore prêt, coupé, muet, ou juste après
     une de nos écritures que le flux n'a pas encore montrée. */
  flux: null, ecrit: 0, reveils: new Set(),
  async lireDonnees(lobby) {
    const f = this.flux;
    if (f && f.code !== lobby) this.fermerFlux();
    else if (f && f.pret && Date.now() - f.vu < 70000 && (f.vu > this.ecrit || Date.now() - this.ecrit > 1500)) return structuredClone(f.data);
    this.ouvrirFlux(lobby);
    return FB.get(`lobbies/${lobby}`);
  },
  async ouvrirFlux(code) {
    if (!window.EventSource || this.flux || Date.now() - (this.fluxEchec || 0) < 3000) return;
    const f = this.flux = { code, pret: false, vu: 0, data: null, es: null };
    const t = await FB.jeton(); if (!t || this.flux !== f || this.lobby !== code) { if (this.flux === f) this.flux = null; return; }
    const es = f.es = new EventSource(`${FLUX_URL}${RACINE}/lobbies/${code}.json?auth=${t}`);
    const recevoir = (ev, patch) => {
      if (this.flux !== f) return;
      if (this.lobby !== f.code) return this.fermerFlux();  // salon quitté
      let m; try { m = JSON.parse(ev.data); } catch (e) { return; }
      if (!m || typeof m.path !== "string") return;
      if (patch) for (const k in m.data || {}) f.data = appliquerFlux(f.data, m.path + "/" + k, m.data[k]);
      else f.data = appliquerFlux(f.data, m.path, m.data);
      f.pret = true; f.vu = Date.now(); this.reveiller();
    };
    es.addEventListener("put", ev => recevoir(ev, false)); es.addEventListener("patch", ev => recevoir(ev, true));
    es.addEventListener("keep-alive", () => { if (this.flux === f) f.vu = Date.now(); });
    const couper = () => { if (this.flux === f) { this.fluxEchec = Date.now(); this.fermerFlux(); } };
    es.addEventListener("cancel", couper); es.addEventListener("auth_revoked", couper); es.onerror = couper;  // rouvert à la lecture suivante (jeton renouvelé)
  },
  fermerFlux() { if (this.flux) { try { this.flux.es && this.flux.es.close(); } catch (e) {} this.flux = null; } this.reveiller(); },
  // attente entre deux lectures du salon : écourtée dès que le flux apporte un changement (au plus tôt après `mini` ms)
  attendre(ms, mini = 150) {
    const debut = Date.now();
    return new Promise(r => {
      const fin = () => { const reste = mini - (Date.now() - debut); if (reste > 0) { setTimeout(fin, reste); return; } clearTimeout(t); this.reveils.delete(fin); r(); };
      const t = setTimeout(() => { this.reveils.delete(fin); r(); }, ms);
      if (this.flux && this.flux.pret) this.reveils.add(fin);
    });
  },
  reveiller() { if (this.reveilProg) return; this.reveilProg = setTimeout(() => { this.reveilProg = null; const r = [...this.reveils]; this.reveils.clear(); r.forEach(f => f()); }, 20); },
  async demarrerBattement() {
    if (this.battement) return;
    const tic = async () => {
      if (this.lobby && this.spectateur) { FB.req("PATCH", `lobbies/${this.lobby}/spectateurs/${FB.uid}`, { last_seen: SV, name: this.pseudo() }); return; }
      if (this.lobby) {
        const uid = FB.uid; this.memoriser();
        const r = await FB.req("PATCH", `lobbies/${this.lobby}`, { maj: SV, [`players/${uid}/last_seen`]: SV, [`players/${uid}/name`]: this.pseudo(), [`players/${uid}/score`]: this.score });
        if (r.ok && r.data && typeof r.data.maj === "number") FB.offset = (r.data.maj - (r.avant + r.rtt / 2)) / 1000;
        if (this.estHote) this.majIndex();
      }
    };
    this.battement = setInterval(tic, 5000); tic();
  },
  majIndex() {
    if (!this.lobby) return; const sc = this.reglages;
    FB.patch(`index/${this.lobby}`, { owner: FB.uid, hote: this.pseudo().slice(0, 20), nb: this.nbJoueurs, prive: !!sc.password, visible: !!sc.visible, status: this.statut, version: VERSION_JEU, maj: SV });
  },
  async supprimerSalon(code) {
    if (await FB.ok("DELETE", `lobbies/${code}`)) { await FB.ok("DELETE", `secrets/${code}`); await FB.ok("DELETE", `pieges/${code}`); await FB.ok("DELETE", `index/${code}`); return true; }
    return false;
  },
  // garde le salon en mémoire : si la page se ferme ou plante, « Reprendre » permet d'y revenir
  memoriser() { if (this.lobby && !this.spectateur) majConfig({ partie_en_cours: { code: this.lobby, mdp: this.reglages.password || "", t: Date.now() / 1000, score: this.score, ...(this.G && this.G.rush ? { rush: this.G.rush, graine: this.reglages.rush_seed } : {}) } }); },
  oublier() { majConfig({ partie_en_cours: null }); },
  // hôte : tout le monde retourne au salon (partie annulée, scores remis à zéro) ; les clients le voient au prochain rafraîchissement
  async ramenerAuSalon() {
    const dd = await this.lireSalon(); if (!dd) return;
    this.score = 0; const pp = dd.players || {}; for (const pid in pp) { pp[pid].score = 0; pp[pid].rush_index = 0; }
    const ss = dd.settings || {}; ss.rush_seed = 1000 + Math.floor(Math.random() * 999000); this.statut = "waiting";
    FB.put(`lobbies/${this.lobby}`, { status: "waiting", maj: SV, players: pp, settings: ss, match_data: null, fini_states: null, round_wins: null, rush_recap: null, recap_manches: null, piege_pret: null, piege_essais: null, piege_verdicts: null, piege_recap: null });
  },
  // mise en pause : on garde sa place dans le salon (rien n'est supprimé) ; « Reprendre » y ramène, depuis n'importe quel appareil
  // connecté au même compte. Un hôte en pause est relayé par le premier arrivé, comme un hôte inactif.
  pause() { if (!this.lobby) return; this.memoriser(); this.lobby = ""; this.gen++; this.fermerFlux(); },
  async quitter(keepalive = false) {
    if (!this.lobby) return; const code = this.lobby; this.lobby = ""; this.gen++; this.fermerFlux(); if (!keepalive) this.oublier();  // départ volontaire
    if (this.spectateur) { this.spectateur = false; await FB.req("DELETE", `lobbies/${code}/spectateurs/${FB.uid}`, undefined, keepalive); return; }
    const d = await FB.get(`lobbies/${code}`);
    if (!d) return;
    const joueurs = d.players || {};
    if ((d.settings || {}).host_id === FB.uid && Object.keys(joueurs).length > 1) {
      const nouvel = successeur(joueurs, FB.uid);
      await FB.ok("PATCH", `lobbies/${code}/settings`, { host_id: nouvel }); await FB.ok("PATCH", `index/${code}`, { owner: nouvel });
    }
    if (joueurs[FB.uid]) { await FB.req("DELETE", `lobbies/${code}/players/${FB.uid}`, undefined, keepalive); delete joueurs[FB.uid]; }
    if (!Object.keys(joueurs).length) await this.supprimerSalon(code);
  },
};
window.addEventListener("pagehide", () => { if (M.lobby && FB.jetonId) fetch(`${FIREBASE_URL}${RACINE}/lobbies/${M.lobby}/${M.spectateur ? "spectateurs" : "players"}/${FB.uid}.json?auth=${FB.jetonId}`, { method: "DELETE", keepalive: true }); });
const preuveSalon = async (code, mdp) => mdp ? (await sha256hex(`${code}:${mdp}`)).slice(0, 32) : null;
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

/* ---------- Multijoueur : créer ou rejoindre */
const pseudoDefini = () => pseudo() && pseudo() !== "ANONYME";
const pseudoOk = retour => { if (pseudoDefini()) return true; changerPseudo(retour); return false; };
// 9.14 : avant de créer ou rejoindre un salon, le pseudo ne doit pas être réservé par un autre joueur
async function pseudoLibreOuProfil(retour) {
  if (await Pseudos.libre(pseudo())) return true;
  await informer(`Le pseudo « ${capitaliser(pseudo())} » est déjà pris : choisis-en un autre dans ton profil.`, "Pseudo déjà pris"); changerPseudo(retour); return false;
}
async function rejoindre(c, motDePasse, silencieux = false, score = null) {
  const joueur = { name: pseudo(), score: score || 0, last_seen: SV, arrivee: SV }; const preuve = await preuveSalon(c, motDePasse);
  if (preuve) joueur.preuve = preuve;
  if (score === null) {  // 9.1 (pas pour « Reprendre » : on y a gardé sa place) : partie en cours → demande à l'hôte ; salon plein → spectateur
    const idx = await FB.get(`index/${c}`) || {};
    if (idx.status === "playing") return demanderARegarder(c, motDePasse, preuve);
    if ((idx.nb || 0) >= MAX_JOUEURS) return entrerSpectateur(c, motDePasse, preuve, silencieux);
  }
  if (!(await FB.ok("PUT", `lobbies/${c}/players/${FB.uid}`, joueur))) { if (!silencieux) informer("Ce salon est introuvable.", "Salon introuvable"); return false; }
  const d = await FB.get(`lobbies/${c}`) || {};
  if (Object.keys(d.players || {}).length > MAX_JOUEURS) { await FB.ok("DELETE", `lobbies/${c}/players/${FB.uid}`); return entrerSpectateur(c, motDePasse, preuve, silencieux); }  // complet entre-temps
  M.spectateur = false; M.estHote = false; M.lobby = c; M.score = score || 0; M.reprise = score !== null; M.vuOk = Date.now();
  Object.assign(M.reglages, { password: motDePasse, visible: (d.settings || {}).visible !== false });
  M.demarrerBattement(); salon();
  return true;
}
async function multiAccueil() {
  M.gen++;
  const puce = h("button.puce-pseudo.bouton-amis", { onclick: () => panneauProfil(null, multiAccueil), title: "Profil et amis" },
    pseudoDefini() ? avatar(pseudo(), 30, 0) : null, h("span", {}, pseudoDefini() ? capitaliser(pseudo()) : "Choisir un pseudo"), h("span.crayon", { html: svg("crayon", 16) }), h("span.badge.cache"));
  const zoneReprise = h("div");
  function afficherReprise() {
    zoneReprise.innerHTML = ""; const pe = lireConfig().partie_en_cours;
    if (!pe || Date.now() / 1000 - (pe.t || 0) > DELAI_REPRISE) return;
    zoneReprise.append(h("div.panneau.ligne", { style: { marginBottom: "18px", padding: "14px 18px", gap: "10px", flexWrap: "wrap", boxShadow: "inset 0 0 0 1.5px var(--mal)" } },
      h("div.gras", { style: { fontSize: "16px", flex: 1, minWidth: "190px" } }, `Partie interrompue · salon ${pe.code}`),
      bouton("Reprendre", () => reprendre(pe), { largeur: 150, hauteur: 44 }), bouton("Ignorer", () => { M.oublier(); afficherReprise(); }, { variante: "discret", largeur: 110, hauteur: 44 })));
  }
  async function reprendre(pe) {
    if (!(await FB.jeton())) return informer("Connexion au serveur impossible.", "Pas de connexion");
    if (!(await rejoindre(pe.code, pe.mdp || "", true, Number(pe.score) || 0))) { M.oublier(); afficherReprise(); informer("Cette partie est terminée ou le salon n'existe plus.", "Partie terminée"); }
  }
  // 10.0 : titre à gauche en haut, cartes compactes avec une icône
  const tuileAction = (cls, ic, t, st, f) => h("button.action." + cls, { onclick: f }, h("span.ico", { html: svg(ic, 24) }), h("div", {}, h("div.t", {}, t), h("div.s", {}, st)));
  ecran(h("div.entete", {}, boutonRetour(accueil, "Accueil"), h("div.milieu"), h("div.ligne", { style: { gap: "10px" } }, puce)),  // 9.13 : plus de bouton Amis (le pseudo ouvre le panneau profil + amis)
    h("div.centre", { style: { paddingBottom: "40px" } }, h("div.page-multi", { style: { width: "min(800px, 94vw)" } },
      h("div.rg-titre", {}, "Multijoueur"),
      zoneReprise,
      h("div.actions", {},
        tuileAction("a-creer", "plus", "Créer un salon", "Choisis le mode et invite tes amis", async () => pseudoOk(multiAccueil) && await pseudoLibreOuProfil(multiAccueil) && creerSalon()),
        tuileAction("a-rejoindre", "entrer", "Rejoindre un salon", "Avec un code ou depuis la liste", async () => pseudoOk(multiAccueil) && await pseudoLibreOuProfil(multiAccueil) && rejoindreSalon())))));
  afficherReprise();
}

// 9.1 : salon plein (avant la partie) → on entre comme spectateur ; « Prendre la place » dès qu'une place se libère
async function entrerSpectateur(c, motDePasse, preuve, silencieux = false) {
  const fiche = { name: pseudo(), last_seen: SV, arrivee: SV }; if (preuve) fiche.preuve = preuve;
  if (!(await FB.ok("PUT", `lobbies/${c}/spectateurs/${FB.uid}`, fiche))) { if (!silencieux) informer("Impossible d'entrer dans ce salon.", "Salon introuvable"); return false; }
  M.spectateur = true; M.estHote = false; M.lobby = c; M.score = 0; M.reprise = false; M.vuOk = Date.now();
  Object.assign(M.reglages, { password: motDePasse });
  M.demarrerBattement(); salon();
  return true;
}
// 9.1 : partie en cours → demande à l'hôte de la regarder ; fenêtre d'attente jusqu'à sa réponse
async function demanderARegarder(c, motDePasse, preuve) {
  const chemin = `demandes/${c}/${FB.uid}`, dem = { name: pseudo(), t: SV }; if (preuve) dem.preuve = preuve;
  if (!(await FB.ok("PUT", chemin, dem))) return false;  // mauvais mot de passe ou salon disparu
  const idx = await FB.get(`index/${c}`) || {};
  let fini = false, annule = false;
  const quitter = bouton("Quitter", async () => {
    if (!(await confirmer("Annuler la demande ?", "L'hôte ne verra plus ta demande.", "Annuler la demande", "Attendre"))) return;
    annule = true; fini = true; o.remove(); FB.ok("DELETE", chemin);
  }, { variante: "discret", largeur: 200 });
  quitter.classList.add("quitter-attente");
  const o = superposition(h("div.attente", {}, h("div.rond"), h("div.titre", { style: { fontSize: "24px" } }, "En attente de l'hôte"),
    h("div.t2", {}, `${capitaliser(idx.hote || "L'hôte")} doit accepter ta demande. Tu regarderas la partie en spectateur, puis tu pourras prendre une place au retour au salon.`), quitter), 440);
  document.querySelectorAll(".voile:not(.cache)").forEach(v => v !== o && v.classList.add("cache"));  // ferme la fenêtre du mot de passe
  o.classList.add("attente-hote"); o.montrer();
  const gen = M.gen; let n = 0;
  while (!fini) {
    await new Promise(r => setTimeout(r, 1500)); if (fini) break;
    if (gen !== M.gen) { fini = true; FB.ok("DELETE", chemin); break; }  // on a quitté l'écran
    if (await FB.get(`lobbies/${c}/spectateurs/${FB.uid}`)) {  // accepté
      fini = true; o.remove(); M.spectateur = true; M.estHote = false; M.lobby = c; M.score = 0; M.reprise = false; M.vuOk = Date.now();
      Object.assign(M.reglages, { password: motDePasse }); M.demarrerBattement(); salon(); return true;
    }
    const encore = await FB.get(chemin);
    if (fini) break;
    if (!encore) { fini = true; o.remove(); informer("L'hôte a refusé ta demande, ou la partie est terminée.", "Demande refusée"); return true; }
    const ix = await FB.get(`index/${c}`) || {};
    if (ix.status === "waiting") { fini = true; o.remove(); await FB.ok("DELETE", chemin); return rejoindre(c, motDePasse); }  // partie finie : on entre dans le salon
    if (++n % 3 === 0) FB.patch(chemin, { t: SV });  // la demande reste « active » pour l'hôte
  }
  return true;
}

/* ------------------------------------------------------------------ amis (9.2)
   Réservé aux comptes e-mail (même joueur sur tous les appareils). Code ami (codes_amis/<CODE> → uid), profil public
   (profils/<uid> : pseudo, code, vu, salon), liste (amis/<uid>/<ami>), demandes (amis_demandes/<cible>/<de>),
   invitations (invitations/<cible>/<code du salon>) : on rejoint sans taper le code, le mot de passe reste demandé.
   Même logique que amis.py côté PC. */
const ALPHA_AMI = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
// 11.5 : nom de l'autre jeu de la plateforme auquel joue un ami (profil /socle : jeu = "remomy"…), sinon null
const NOMS_JEUX = { remomy: "RÉMOMY" };
const autreJeu = p => p && p.jeu && p.jeu !== "smout" ? NOMS_JEUX[p.jeu] || String(p.jeu).toUpperCase() : null;
const Amis = {
  code: "", liste: {}, profils: {}, demandes: {}, invitations: {}, vues: new Set(), minuteur: null, n: 0,
  actif() { return !!Compte.email() && !!FB.uid; },
  assurerProfil() {  // 11.5 : un seul à la fois (minuteur et écran Amis en même temps : la reprise ne se fait qu'une fois)
    if (!this.profilEnCours) this.profilEnCours = this.assurerProfil1().finally(() => { this.profilEnCours = null; });
    return this.profilEnCours;
  },
  async assurerProfil1() {
    // 11.5 : une lecture qui échoue (pas encore connecté, hors ligne) n'est jamais prise pour « pas de profil » : rien n'est écrit
    // (avant, un nouveau code ami était tiré et la date d'arrivée écrasée)
    if (!(await FB.jeton()) || !FB.uid) return;
    const lu = await FB.req("GET", `${SOCLE}profils/${FB.uid}`); if (!lu.ok) return;
    const existant = lu.data;
    let pr = existant;
    if (!pr) { pr = await this.reprendreV7(); if (pr === undefined) return; }  // 11.5 : première ouverture depuis le passage au socle : reprise de /v7
    pr = pr || {};
    if (existant && existant.pseudo && pseudoAnonyme()) majConfig({ pseudo: nettoyerPseudo(existant.pseudo), pseudo_reserve: nettoyerPseudo(existant.pseudo) });  // pseudo choisi dans un autre jeu de la plateforme
    let code = pr.code || "";
    if (code) { const c = await FB.req("GET", `${SOCLE}codes_amis/${code}`); if (!c.ok) return; if (c.data !== FB.uid) code = ""; }
    if (!code) {
      code = "";
      for (let i = 0; i < 8 && !code; i++) { const c = Array.from({ length: 6 }, () => ALPHA_AMI[Math.floor(Math.random() * ALPHA_AMI.length)]).join(""); if (!(await FB.get(`${V7}codes_amis/${c}`)) && await FB.ok("PUT", `${SOCLE}codes_amis/${c}`, FB.uid)) code = c; }  // libre sous /socle et sous /v7
    }
    this.code = code;
    await FB.ok("PATCH", `${SOCLE}profils/${FB.uid}`, Object.assign({ pseudo: pseudo(), code, vu: SV, salon: M.lobby || "", jeu: "smout" }, existant && existant.cree ? {} : { cree: pr.cree || SV }));
  },
  // 11.5 : compte de SMOUT d'avant le socle (données seulement sous /v7) : pseudo (s'il est à lui ou réservé par personne), code ami, date d'arrivée,
  // amis et demandes reçues recopiés sous /socle (les règles de /socle vérifient ces copies contre /v7). /v7 n'est ni modifié ni supprimé.
  async reprendreV7() {  // undefined si la lecture de /v7 échoue (on réessaiera), null s'il n'y a rien à reprendre
    const l7 = await FB.req("GET", `${V7}profils/${FB.uid}`); if (!l7.ok) return undefined;
    const p7 = l7.data;
    if (!p7) return null;
    const pr = {}, ps = pseudoAnonyme() ? nettoyerPseudo(p7.pseudo || "").trim() : pseudo(), k = encodeURIComponent(ps);
    if (ps && ps !== "ANONYME") {
      const [v7, sc] = await Promise.all([FB.get(`${V7}pseudos/${k}`), FB.get(`${SOCLE}pseudos/${k}`)]);
      if ((!v7 || v7 === FB.uid) && (sc === FB.uid || (!sc && await FB.ok("PUT", `${SOCLE}pseudos/${k}`, FB.uid)))) { pr.pseudo = ps; majConfig({ pseudo: ps, pseudo_reserve: ps }); }
    }
    if (p7.code) { const sc = await FB.get(`${SOCLE}codes_amis/${p7.code}`); if (sc === FB.uid || (!sc && await FB.ok("PUT", `${SOCLE}codes_amis/${p7.code}`, FB.uid))) pr.code = p7.code; }
    if (typeof p7.cree === "number") pr.cree = p7.cree;
    const [amis, dem] = await Promise.all([FB.get(`${V7}amis/${FB.uid}`), FB.get(`${V7}amis_demandes/${FB.uid}`)]);
    await Promise.all(Object.keys(amis || {}).map(u => FB.ok("PUT", `${SOCLE}amis/${FB.uid}/${u}`, true)));
    await Promise.all(Object.entries(dem || {}).filter(([, x]) => x && x.pseudo && typeof x.t === "number").map(([u, x]) => FB.ok("PUT", `${SOCLE}amis_demandes/${FB.uid}/${u}`, { pseudo: String(x.pseudo).slice(0, 30), t: x.t })));
    return pr;
  },
  async tic() {  // signe de vie (toutes les 30 s) et relève des demandes et invitations (toutes les 10 s)
    if (!Compte.email()) { this.code = ""; this.couper(); this.majBandeau(); return; }  // sans compte : rien (pas de connexion ouverte pour rien)
    if (!FB.uid && !(await FB.jeton())) return;
    if (!this.code || this.uidCode !== FB.uid) { this.uidCode = FB.uid; await this.assurerProfil(); }  // (autre compte : autre code)
    else if (this.n++ % 3 === 0) FB.patch(`${SOCLE}profils/${FB.uid}`, { pseudo: pseudo(), vu: SV, salon: M.lobby || "", jeu: "smout" });
    if (this.n % 3 === 1) Classements.pousser();  // 9.4 : classements (seulement si les valeurs ont changé)
    if (this.n % 3 === 2 && !enJeu) Compte.tirer().then(neuf => { if (neuf) { chargerTheme(); if (enAccueil) accueil(); } }).catch(() => {});  // 10.2 : correction faite par l'administrateur appliquée sans relancer
    await this.relever(); this.ecouter();
  },
  async relever() {  // demandes d'amis et invitations reçues
    this.demandes = await FB.get(`${SOCLE}amis_demandes/${FB.uid}`) || {};
    const inv = await FB.get(`invitations/${FB.uid}`) || {}, now = FB.maintenant() * 1000;
    this.invitations = Object.fromEntries(Object.entries(inv).filter(([, v]) => v && now - (v.t || 0) < 10 * 60000));
    this.majBandeau(); majPastilleAmis();
  },
  // 10.0 : flux Firebase (connexion ouverte) : une demande ou une invitation s'affiche aussitôt ; le relevé toutes les 10 s reste en secours
  async ecouter() {
    if (this.flux && this.uidFlux === FB.uid) return;
    this.couper(); if (!window.EventSource || !Compte.email()) return;
    const t = await FB.jeton(); if (!t || this.flux) return;
    const vite = () => { clearTimeout(this.attente); this.attente = setTimeout(() => this.relever(), 150); };
    this.uidFlux = FB.uid;
    this.flux = ["socle/amis_demandes", `${RACINE}/invitations`].map(c => {  // 11.5 : demandes d'amis sous /socle
      const es = new EventSource(`${FIREBASE_URL}${c}/${FB.uid}.json?auth=${t}`);
      es.addEventListener("put", vite); es.addEventListener("patch", vite);
      es.addEventListener("auth_revoked", () => this.couper()); es.addEventListener("cancel", () => this.couper());
      es.onerror = () => this.couper();  // coupé (jeton expiré, réseau…) : rouvert au prochain relevé
      return es;
    });
  },
  couper() { (this.flux || []).forEach(e => e.close()); this.flux = null; },
  demarrer() { if (!this.minuteur) { this.minuteur = setInterval(() => this.tic(), 10000); this.tic(); } },
  async ajouter(codeBrut) {
    const code = String(codeBrut || "").toUpperCase().replace(/[^A-Z0-9]/g, "");
    if (code.length !== 6) return "Un code ami fait 6 caractères.";
    const uid = await FB.get(`${SOCLE}codes_amis/${code}`) || await FB.get(`${V7}codes_amis/${code}`);  // 11.5 : ou ancien code (joueur pas encore passé au socle)
    if (!uid) return "Aucun joueur avec ce code.";
    if (uid === FB.uid) return "C'est ton propre code.";
    return this.demander(uid);
  },
  // 9.15 : demande d'ami vérifiée dans la base (et plus dans des listes locales parfois pas encore chargées) :
  // déjà amis → refusé ; il m'avait déjà demandé → on devient amis ; demande déjà envoyée → pas de doublon.
  // Renvoie null (demande envoyée), un message commençant par « ✓ » (réussite) ou un message d'erreur.
  async demander(uid) {
    if (!uid || uid === FB.uid) return "C'est toi.";
    const [deja, recue, envoyee] = await Promise.all([FB.get(`${SOCLE}amis/${FB.uid}/${uid}`), FB.get(`${SOCLE}amis_demandes/${FB.uid}/${uid}`), FB.get(`${SOCLE}amis_demandes/${uid}/${FB.uid}`)]);
    if (deja) { this.liste[uid] = true; return "Vous êtes déjà amis."; }
    if (recue) { await this.accepter(uid); return "✓ Vous êtes maintenant amis"; }
    if (envoyee) return "Demande déjà envoyée : elle attend sa réponse.";
    if (!(await FB.ok("PUT", `${SOCLE}amis_demandes/${uid}/${FB.uid}`, { pseudo: pseudo(), t: SV }))) return PAS_DE_RESEAU;
    Notifs.envoyer("ami", uid); return null;
  },
  async accepter(de) {
    await FB.ok("PUT", `${SOCLE}amis/${FB.uid}/${de}`, true); await FB.ok("PUT", `${SOCLE}amis/${de}/${FB.uid}`, true);
    await FB.ok("DELETE", `${SOCLE}amis_demandes/${FB.uid}/${de}`); delete this.demandes[de]; this.liste[de] = true; majPastilleAmis(); Notifs.envoyer("accepte", de);
  },
  async refuser(de) { await FB.ok("DELETE", `${SOCLE}amis_demandes/${FB.uid}/${de}`); delete this.demandes[de]; majPastilleAmis(); },
  async retirer(ami) {
    await FB.ok("DELETE", `${SOCLE}amis/${FB.uid}/${ami}`); await FB.ok("DELETE", `${SOCLE}amis/${ami}/${FB.uid}`); delete this.liste[ami];  // 11.6 : les règles /smout ne regardent plus que /socle
  },
  async charger() {
    this.liste = await FB.get(`${SOCLE}amis/${FB.uid}`) || {};
    const ids = Object.keys(this.liste); const pr = await Promise.all(ids.map(u => FB.get(`${SOCLE}profils/${u}`)));
    // 11.5 : ami qui n'a pas encore ouvert un jeu à jour (pas de profil sous /socle) : son profil de SMOUT (/v7)
    const v7 = await Promise.all(ids.map((u, i) => pr[i] ? null : FB.get(`${V7}profils/${u}`)));
    ids.forEach((u, i) => this.profils[u] = pr[i] || (v7[i] ? { pseudo: v7[i].pseudo, vu: v7[i].vu, salon: v7[i].salon || "" } : {}));
  },
  statut(p) {  // [texte, classe de la pastille, en ligne ?]
    const age = FB.maintenant() * 1000 - ((p || {}).vu || 0);
    if (age < 75000) return autreJeu(p) ? [`Joue à ${autreJeu(p)}`, "on", true] : p.salon ? [`Dans un salon · ${p.salon}`, "jeu", true] : ["En ligne", "on", true];  // 11.5 : ami dans un autre jeu de la plateforme
    const j = Math.floor(age / 86400000), hh = Math.floor(age / 3600000), mn = Math.max(1, Math.floor(age / 60000));
    return [(p && p.vu) ? `Hors ligne · il y a ${j ? j + " j" : hh ? hh + " h" : mn + " min"}` : "Hors ligne", "off", false];
  },
  async inviter(ami) {
    const code = M.lobby, ok = code && await FB.ok("PUT", `invitations/${ami}/${code}`, { de: FB.uid, pseudo: pseudo(), t: SV });
    if (ok) Notifs.envoyer("invitation", ami, code); return ok;
  },
  // bandeau en haut de tous les écrans (sauf en pleine partie) : invitation ou demande d'ami
  majBandeau() {
    let b = document.querySelector(".bandeau-inv"); const fermer = () => { if (b) b.remove(); };
    if (enJeu || !this.actif()) return fermer();
    const inv = Object.entries(this.invitations).find(([c]) => !this.vues.has("i" + c) && c !== M.lobby);
    const dem = !inv && Object.entries(this.demandes).find(([u]) => !this.vues.has("d" + u));
    if (!inv && !dem) return fermer();
    const cle = inv ? "i" + inv[0] : "d" + dem[0]; if (b && b.dataset.cle === cle) return; fermer();
    const nom = capitaliser((inv ? inv[1] : dem[1]).pseudo || "?");
    b = h("div.bandeau-inv", { "data-cle": cle }, avatar(nom, 34, 1), h("div.txt", {}, h("b", {}, nom), inv ? " t'invite dans son salon" : " veut être ton ami"),
      bouton(inv ? "Rejoindre" : "Voir", () => { this.vues.add(cle); b.remove(); if (inv) rejoindreInvitation(inv[0]); else ecranAmis(); }, { largeur: 110 }),
      bouton("Ignorer", () => { this.vues.add(cle); b.remove(); if (inv) FB.ok("DELETE", `invitations/${FB.uid}/${inv[0]}`); this.majBandeau(); }, { variante: "discret", largeur: 96 }));
    b.querySelector(".btn").classList.add("inv-oui"); document.body.append(b);
  },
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
const texteReglages = d => !d ? "" : `${d.essais} essais · ${d.lmin === d.lmax ? d.lmin : d.lmin + "–" + d.lmax} lettres` + (d.difficile ? " · difficile" : "");
// 9.12 : série actuelle du mot du jour en petite pastille 🔥, à droite d'un pseudo (classement, fiche joueur, avatar de l'accueil)
const flamme = (n, cls = "") => h("span.flamme" + cls + (n ? "" : ".zero"), {}, n ? "🔥 " + n : "0");
/* 9.14 : pseudos uniques. pseudos/<PSEUDO> = uid de celui qui l'a réservé (en l'enregistrant dans le profil) ;
   au multijoueur, un pseudo réservé par quelqu'un d'autre est refusé (identique à reserver_pseudo / pseudo_libre de amis.py) */
const Pseudos = {
  async libre(p) {
    const k = nettoyerPseudo(p).trim(); if (!k || k === "ANONYME") return true;
    if (!(await FB.jeton())) return true;  // hors ligne : on ne bloque pas
    const [v, s] = await Promise.all([FB.get(`${SOCLE}pseudos/${encodeURIComponent(k)}`), FB.get(`${V7}pseudos/${encodeURIComponent(k)}`)]);  // 11.5 : /socle et /v7
    return (!v || v === FB.uid) && (!s || s === FB.uid);
  },
  async reserver(p) {
    const k = nettoyerPseudo(p).trim(); if (!k) return "Choisis un pseudo.";
    if (!(await FB.jeton())) return PAS_DE_RESEAU;
    const [v, v7] = await Promise.all([FB.get(`${SOCLE}pseudos/${encodeURIComponent(k)}`), FB.get(`${V7}pseudos/${encodeURIComponent(k)}`)]);  // 11.5 : pris sous /socle ou sous /v7
    if ((v && v !== FB.uid) || (v7 && v7 !== FB.uid)) return "Ce pseudo est déjà pris.";
    if (v !== FB.uid && !(await FB.ok("PUT", `${SOCLE}pseudos/${encodeURIComponent(k)}`, FB.uid))) return "Ce pseudo est déjà pris.";
    const ancien = lireConfig().pseudo_reserve;
    if (ancien && ancien !== k) FB.ok("DELETE", `${SOCLE}pseudos/${encodeURIComponent(ancien)}`);  // 11.6 : /v7 en lecture seule
    majConfig({ pseudo: k, pseudo_reserve: k }); return null;
  },
};
const Classements = {
  envoye: {},
  async lire(type) {
    const d = await FB.get(`classements/${type}`) || {};
    return Object.entries(d).filter(([, v]) => v && typeof v === "object").map(([uid, v]) => ({ uid, pseudo: v.pseudo || "?", valeur: Number(type === "mdj" ? v.trouves : v.score) || 0, actuelle: serieEnCours(v),  // 9.11 : mot du jour classé par mots trouvés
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
      const g = hj ? { v: !!hj.v, e: Math.max(0, Math.min(8, Number(hj.e) || 0)), l: "" } : { v: !!rg.v, e: Math.max(0, Math.min(8, Number(rg.e) || 0)), l: rg.lignes.map(([m, e]) => `${m}:${e}`).join(",").slice(0, 300) }, sig = JSON.stringify(g), cle = "grille:" + auj;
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
  const ligneMarathon = (e, rang, moi) => h("div.cl-l.cl-2l" + (rang === 1 ? ".top1" : "") + (moi ? ".moi" : ""), { onclick: () => e.uid && ficheJoueur(e.uid) },  // 9.10 : 2 lignes, réglages sous le pseudo
    h("span.r", {}, String(rang)), avatar(e.pseudo, 24, rang - 1), h("div.nm", {}, h("span.n", {}, capitaliser(e.pseudo)), h("span.det", {}, texteReglages(e.det))),
    h("span.cl-meil", {}, h("span.puce.p-serie", {}, nombre(e.valeur))), h("span.cl-mots", {}, h("span.puce.p-neutre", {}, e.det ? String(e.det.mots) : "–")), h("span.cl-tps", {}, h("span.puce.p-temps", {}, texteTemps(e.det ? e.det.temps : null))));
  const ligneMdj = (e, rang, moi) => h("div.cl-l.cl-2l" + (rang === 1 ? ".top1" : "") + (moi ? ".moi" : ""), { onclick: () => e.uid && ficheJoueur(e.uid) },  // 9.11 : « Aujourd'hui » sous le pseudo
    h("span.r", {}, String(rang)), avatar(e.pseudo, 24, rang - 1), h("div.nm", {}, h("span.n", {}, h("span.pn", {}, capitaliser(e.pseudo)), flamme(e.actuelle), e.coupes ? h("span.coupe", { title: "Semaines gagnées" }, "🏆 " + e.coupes) : null), h("span.det.j-" + jourTxt(e)[1], {}, "Aujourd'hui : " + jourTxt(e)[0])),
    h("span.cl-sp", {}, e.prec && e.prec <= 3 ? h("span.med", {}, ["🥇", "🥈", "🥉"][e.prec - 1]) : null, e.prec ? (e.prec === 1 ? "1er" : e.prec + "e") : "–"),  // 9.25 : médaille pour les 3 premiers
    h("span.cl-tr", {}, h("span.puce.p-mots", {}, String(e.valeur))), h("span.cl-cm", {}, h("span.puce.p-" + moyTxt(e.moy)[1], {}, moyTxt(e.moy)[0])), h("span.cl-ct", {}, h("span.puce.p-temps", {}, texteTemps(e.temps))));  // 9.12 : série 🔥 à droite du pseudo
  const ligne = (e, rang, moi) => mdj ? ligneMdj(e, rang, moi) : type === "marathon" && !live ? ligneMarathon(e, rang, moi) : h("div.cl-l" + (rang === 1 ? ".top1" : "") + (moi ? ".moi" : ""), { onclick: () => e.uid && ficheJoueur(e.uid) },
    h("span.r", {}, String(rang)), avatar(e.pseudo, 24, rang - 1), h("span.n", {}, moi && live ? "Toi" : capitaliser(e.pseudo)),
    ...(mdj ? [h("span.cl-c1", {}, h("span.puce.p-serie", {}, "🔥 " + e.valeur)), h("span.cl-cm", {}, h("span.puce.p-" + moyTxt(e.moy)[1], {}, moyTxt(e.moy)[0])), h("span.cl-c2", {}, h("span.puce.p-" + jourTxt(e)[1], {}, jourTxt(e)[0]))] : [h("span.v", {}, nombre(e.valeur))]));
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
    if (live) { l = l.filter(e => e.uid !== moiUid); l.push({ uid: moiUid, pseudo: pseudo(), valeur: live.valeur, vivant: true }); l.sort((a, b) => b.valeur - a.valeur || (a.vivant ? -1 : 1)); }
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
      const h0 = lignes[0].getBoundingClientRect(), h4 = lignes[4].offsetTop - lignes[0].offsetTop + lignes[4].offsetHeight;
      if (h0.height > 0 && h4 > 0) corps.style.maxHeight = `${Math.ceil(h4)}px`;
    };
    ajuster(); requestAnimationFrame(ajuster); setTimeout(ajuster, 400); setTimeout(ajuster, 1500);
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(ajuster);
    if (ro) ro.disconnect();
    if (window.ResizeObserver) { ro = new ResizeObserver(() => ajuster()); lignes.slice(0, 5).forEach(x => ro.observe(x)); const r0 = ro; nettoyageEcran.push(() => r0.disconnect()); }
    if (live) { const devant = i > 0 ? l[i - 1] : null; note.textContent = devant ? `Encore ${nombre(devant.valeur - live.valeur + 1)} pts pour dépasser ${capitaliser(devant.pseudo)}` : "Tu es en tête !";
      b.rang = i + 1; b.devant = devant; setTimeout(() => b.dispatchEvent(new Event("pret")), 0); }  // 11.3 : après coup (le dessin depuis la mémoire se fait avant que l'appelant écoute)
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
function blocGrilleAmi(g) {
  const lignes = g.l.split(",").map(x => x.split(":")).filter(x => x.length === 2);
  const grille = h("div.mdj-grille.grille-ami"); let montre = false;
  const dessiner = () => grille.replaceChildren(...lignes.map(([m, e]) => h("div.ligne", {}, [...e].map((c, i) => { const t = tuile(24, true); t.maj(montre ? (m[i] || "") : "", { b: "bien", m: "mal" }[c] || "absent"); return t; }))));
  const voir = bouton("Afficher les lettres", () => { montre = !montre; dessiner(); voir.textContent = montre ? "Masquer les lettres" : "Afficher les lettres"; }, { variante: "discret", largeur: 200 });
  dessiner();
  return h("div.bloc-grille-ami", {}, h("div.caps", {}, "Sa grille du jour"), h("div.gras", {}, g.v ? `Trouvé en ${g.e} essai${g.e > 1 ? "s" : ""} ✓` : "Pas trouvé aujourd'hui"),
    ...(lignes.length ? [grille, voir] : [h("div.t2", {}, "Grille non enregistrée (jouée sur une ancienne version)")]));
}
// fiche joueur : ancienneté, meilleure série, record marathon ; « Ajouter en ami »
async function ficheJoueur(uid) {
  const [pr, cm, cr, places] = await Promise.all([FB.get(`${SOCLE}profils/${uid}`).then(x => x || FB.get(`${V7}profils/${uid}`)), FB.get(`classements/mdj/${uid}`), FB.get(`classements/marathon/${uid}`), Classements.places().catch(() => ({}))]);
  const p = pr || {}, nom = capitaliser(p.pseudo || (cm || {}).pseudo || (cr || {}).pseudo || "?");
  const depuis = p.cree ? new Date(p.cree).toLocaleDateString("fr-FR", { month: "long", year: "numeric" }) : null;
  const moi = uid === FB.uid, msg = h("div.gras", { style: { fontSize: "14px", minHeight: "18px", color: "var(--succes)" } });
  // 9.15 : déjà ami ou demande déjà envoyée → vérifié dans la base avant de proposer « Ajouter en ami »
  const [ami, envoyee] = moi || !Compte.email() ? [false, false] : await Promise.all([FB.get(`${SOCLE}amis/${FB.uid}/${uid}`), FB.get(`${SOCLE}amis_demandes/${uid}/${FB.uid}`)]);
  // 10.6 : grille du jour d'un ami, visible seulement quand j'ai moi aussi fini le mot du jour (vérifié par la base)
  let grilleAmi = null;
  if (ami && !moi) {
    const auj = aujourdhui(), fini = lireConfig().last_mdj === auj;  // 10.7 : « fini » = mot du jour joué aujourd'hui (toujours synchronisé), plus seulement la grille gardée sur l'appareil
    if (fini) await Classements.pousser().catch(() => {});
    const g = fini ? await FB.get(`mdj_grilles/${auj}/${uid}`).catch(() => null) : null;
    if (g && typeof g.l === "string") grilleAmi = blocGrilleAmi(g);
    else if (!fini && (cm || {}).jour === auj) grilleAmi = h("div.t2.grille-ami-verrou", {}, "🔒 Finis le mot du jour pour voir sa grille");
    else if (fini && (cm || {}).jour === auj) grilleAmi = h("div.t2.grille-ami-verrou", {}, "Sa grille apparaîtra à sa prochaine connexion");
  }
  let o;
  const btns = [bouton("Fermer", () => o.remove(), { variante: "discret", largeur: 120 })];
  if (ami) msg.textContent = "Vous êtes amis ✓";
  else if (envoyee) msg.textContent = "Demande d'ami envoyée ✓";
  else if (!moi && Compte.email()) { const b = bouton("Ajouter en ami", async () => { const e = await Amis.demander(uid);
      msg.style.color = e && !e.startsWith("✓") ? "var(--danger)" : "var(--succes)"; msg.textContent = e ? (e.startsWith("✓") ? e.slice(2) + " ✓" : e) : "Demande envoyée ✓"; b.remove(); }, { largeur: 180 }); btns.push(b); }
  o = superposition(h("div.fiche", {}, avatar(nom, 64, 3), h("div.titre", { style: { fontSize: "26px" } }, nom, flamme(serieEnCours(cm), ".grande")), h("div.t2", {}, depuis ? `Joueur depuis ${depuis}` : "Ancienneté inconnue"),
    h("div.stats2", {}, stat("Total de mots du jour trouvés", String((cm || {}).trouves || 0), "var(--bleu-t)", 28), statPodium(places[uid] || [0, 0, 0]), stat("Record marathon", nombre((cr || {}).score || 0), "var(--mal-t)", 28)), grilleAmi, msg,
    h("div.ligne", { style: { gap: "10px", justifyContent: "center" } }, btns)), 420);
  o.classList.add("fiche-joueur"); o.montrer();
}
/* 10.0 : vraies notifications (Web Push), même appli fermée : demande d'ami, ami accepté, invitation, rappel du mot du jour.
   L'appareil s'abonne (push/<uid>/abos) ; après une demande, une acceptation ou une invitation, l'expéditeur prévient le serveur
   (NOTIFS_URL), qui vérifie l'événement dans la base avant d'envoyer. Préférences du compte : push/<uid>/prefs (communes au PC). */
const PREFS_NOTIFS = { ami: true, accepte: true, invitation: true, rappel: true, heure: 19 };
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
      majConfig({ notifs_voulues: true }); this.publierJoue(); return null;
    } catch (e) { return "Impossible d'activer les notifications sur cet appareil."; }
  },
  // abonnement de l'appareil (le même s'il existe déjà) enregistré dans la base : true si c'est fait
  async abonner(reg) {
    let abo = await reg.pushManager.getSubscription();
    if (!abo) {
      const cle = (await (await fetchLimite(`${NOTIFS_URL}/cle`)).json()).cle;
      const brut = atob(cle.replace(/-/g, "+").replace(/_/g, "/") + "=".repeat((4 - cle.length % 4) % 4));
      abo = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: Uint8Array.from(brut, c => c.charCodeAt(0)) });
    }
    const j = abo.toJSON();
    return FB.ok("PUT", `push/${FB.uid}/abos/${this.id(j.endpoint)}`, { e: j.endpoint, k: j.keys.p256dh, a: j.keys.auth, t: SV });
  },
  /* 10.10 : notifications activées sur cet appareil (ou autorisées avant la 10.10) mais abonnement perdu (« Mettre à jour » le supprimait)
     ou effacé par le serveur : on se réabonne sans rien demander, au lancement puis au premier geste si le navigateur l'exige */
  async reparer() {
    if (this.enReparation || !this.possible() || Notification.permission !== "granted" || !Compte.email() || lireConfig().notifs_voulues === false) return;
    this.enReparation = true;
    try {
      if (!FB.uid) await FB.jeton();
      const reg = await Promise.race([navigator.serviceWorker.ready, new Promise(r => setTimeout(r, 8000))]);
      if (reg && await this.abonner(reg)) { this.repare = true; return; }
    } catch (e) {} finally { this.enReparation = false; }
    if (!this.geste) { this.geste = true; document.addEventListener("pointerdown", () => { if (!this.repare) this.reparer(); }, { once: true }); }
  },
  async desactiver() {
    majConfig({ notifs_voulues: false });
    const a = await this.abonnement(); if (!a) return;
    await FB.ok("DELETE", `push/${FB.uid}/abos/${this.id(a.endpoint)}`); try { await a.unsubscribe(); } catch (e) {}
  },
  async lirePrefs() { return Object.assign({}, PREFS_NOTIFS, Compte.email() ? await FB.get(`push/${FB.uid}/prefs`) || {} : {}); },
  enregistrerPrefs(p) {
    let fuseau = "Europe/Paris"; try { fuseau = Intl.DateTimeFormat().resolvedOptions().timeZone || fuseau; } catch (e) {}
    return FB.ok("PUT", `push/${FB.uid}/prefs`, { ami: !!p.ami, accepte: !!p.accepte, invitation: !!p.invitation, rappel: !!p.rappel, heure: p.heure, fuseau: fuseau.slice(0, 60) });
  },
  // l'expéditeur prévient le serveur (sans attendre : le jeu continue même s'il ne répond pas)
  async envoyer(type, cible, code) {
    if (!Compte.email() || !cible) return;
    try { const t = await FB.jeton(); if (t) fetch(`${NOTIFS_URL}/notifier`, { method: "POST", headers: { Authorization: `Bearer ${t}`, "Content-Type": "application/json" }, body: JSON.stringify({ type, cible, code: code ? String(code) : undefined }) }).catch(() => {}); } catch (e) {}
  },
  async tester() {  // 10.11 : { delai } (secondes avant la notification) ou { erreur }
    try {
      if (!(await this.abonnement())) return { erreur: "Cet appareil n'est pas abonné : coupe puis réactive l'interrupteur." };
      await this.reparer(); const t = await FB.jeton(); if (!t) return { erreur: PAS_DE_RESEAU };
      const r = await fetchLimite(`${NOTIFS_URL}/tester`, { method: "POST", headers: { Authorization: `Bearer ${t}` } }), j = await r.json().catch(() => ({}));
      if (r.ok) return { delai: Number(j.delai) || 20 };
      return { erreur: j.erreur === "trop_vite" ? "Attends quelques secondes avant de retester." : j.erreur === "aucun_abonnement" ? "Le serveur n'a aucun abonnement pour cet appareil : coupe puis réactive l'interrupteur." : "Le serveur de notifications ne répond pas." };
    } catch (e) { return { erreur: PAS_DE_RESEAU }; }
  },
  publierJoue() {  // pas de rappel du mot du jour s'il est déjà joué aujourd'hui (sur n'importe quel appareil)
    const c = lireConfig(); if (!Compte.email() || !FB.uid || !c.last_mdj) return;
    FB.ok("PUT", `push/${FB.uid}/joue`, { date: c.last_mdj, serie: Math.max(0, Number(c.mdj_serie) || 0) });
  },
  // notification touchée : ouvre la bonne page (sauf en pleine partie, le bandeau suffit)
  ouvrir(lien) {
    const q = new URLSearchParams(String(lien || "").replace(/^.*\?/, "")), salon = q.get("salon"), page = q.get("ouvrir");
    if (enJeu || !(salon || page)) return;
    if (salon && /^[0-9A-Z]{3,10}$/.test(salon)) { if (Compte.email()) rejoindreInvitation(salon); }
    else if (page === "amis") panneauProfil("amis");
    else if (page === "mdj" && lireConfig().last_mdj !== aujourdhui()) solo("mdj");
  },
};
if ("serviceWorker" in navigator) navigator.serviceWorker.addEventListener("message", e => { if (e.data && e.data.smout === "ouvrir") Notifs.ouvrir(e.data.lien); });

// 9.14 : notifications du profil = demandes d'amis + invitations à rejoindre une partie (sauf le salon où l'on est déjà)
const invitationsRecues = () => Compte.email() ? Object.entries(Amis.invitations || {}).filter(([c]) => c !== M.lobby) : [];
const notificationsAmis = () => Compte.email() ? Object.keys(Amis.demandes || {}).length + invitationsRecues().length : 0;
function majPastilleAmis() {
  const n = notificationsAmis();
  document.querySelectorAll(".bouton-amis .badge").forEach(e => { e.textContent = String(n); e.classList.toggle("cache", !n); });
}
async function demanderMotDePasse(code) {
  return new Promise(fin => {
    const ch = h("input.champ", { type: "password", style: { width: "100%" } }), err = h("div.gras", { style: { color: "var(--danger)", minHeight: "20px", marginTop: "6px", fontSize: "14px" } });
    let fait = false; const finir = v => { if (fait) return; fait = true; o.remove(); fin(v); };
    const o = superposition(h("div.col", {}, h("div.titre", { style: { fontSize: "25px" } }, "Salon protégé"), h("div.t2", { style: { margin: "4px 0 14px" } }, `Entre le mot de passe du salon ${code}.`), ch, err,
      h("div.ligne", { style: { justifyContent: "flex-end", gap: "10px", marginTop: "12px" } }, (b => { b.classList.add("dlg-non"); return b; })(bouton("Annuler", () => finir(null), { variante: "discret", largeur: 130 })),
        (b => { b.classList.add("dlg-oui"); return b; })(bouton("Rejoindre", () => finir(ch.value.trim()), { largeur: 150 })))), 440);
    ch.addEventListener("keydown", e => e.key === "Enter" && finir(ch.value.trim()));
    nettoyageEcran.push(() => finir(null)); o.montrer(); ch.focus();
  });
}
// rejoindre depuis une invitation : sans taper le code ; mot de passe demandé si le salon en a un ; partie en cours → spectateur directement
async function rejoindreInvitation(code) {
  if (!(await FB.jeton())) return informer(PAS_DE_RESEAU, "Pas de connexion");
  await FB.synchro();
  const idx = await FB.get(`index/${code}`);
  if (!idx || FB.maintenant() * 1000 - (idx.maj || 0) > 30000) { FB.ok("DELETE", `invitations/${FB.uid}/${code}`); return informer("Ce salon n'existe plus.", "Salon fermé"); }
  if (idx.version !== VERSION_JEU) return informer(`Ce salon utilise une autre version du jeu (${idx.version || "?"}). Mets SMOUT à jour.`, "Autre version");
  if (M.lobby) await M.quitter();
  let mdp = "";
  for (;;) {
    if (idx.prive) { mdp = await demanderMotDePasse(code); if (mdp === null) return; }
    const preuve = await preuveSalon(code, mdp);
    const ok = idx.status === "playing" ? await entrerSpectateur(code, mdp, preuve, true) : await rejoindre(code, mdp, true);
    if (ok) { FB.ok("DELETE", `invitations/${FB.uid}/${code}`); return; }
    if (!idx.prive) return informer("Impossible de rejoindre ce salon.", "Salon");
    await informer("Mot de passe incorrect.", "Salon protégé");
  }
}
// écran Amis : mon code, ajouter par code, demandes reçues, liste avec statut
async function rejoindreSalonAmi(code) {  // salon d'un ami : comme avec le code (demande à l'hôte si la partie a commencé)
  if (!code) return; const idx = await FB.get(`index/${code}`) || {};
  let mdp = ""; if (idx.prive) { mdp = await demanderMotDePasse(code); if (mdp === null) return; }
  if (!(await rejoindre(code, mdp))) informer(idx.prive ? "Mot de passe incorrect." : "Impossible de rejoindre ce salon.", "Salon");
}
// panneau « Inviter des amis » (salon et partie) : amis en ligne d'abord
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
        : (b => { b.classList.add("btn-inviter"); return b; })(bouton("Inviter", async () => { if (await Amis.inviter(u)) { invites.add(u); maj(); } }, { variante: on ? undefined : "discret", largeur: 92 })));
      maj(); return h("div.ami", {}, avatar(p.pseudo || "?", 32, i), h("div", {}, h("div.n", {}, capitaliser(p.pseudo || "?")), h("div.st", {}, h("span.pt." + cls), st)), zone); })
      : [h("div.t2", { style: { fontSize: "14px" } }, Compte.email() ? "Pas encore d'amis : ajoute-les depuis l'écran Amis." : "Crée un compte pour avoir des amis.")]));
  };
  document.body.append(t); nettoyageEcran.push(() => t.remove()); return t;
}

/* ---------- rejoindre un salon : code ou liste des salons publics */
async function rejoindreSalon() {
  M.gen++;
  const code = h("input.champ.mono", { placeholder: "CODE", inputmode: "numeric", style: { flex: 1, minWidth: "0", height: "52px", fontSize: "22px" }, maxlength: 4 });
  code.addEventListener("input", () => { code.value = code.value.replace(/\D/g, "").slice(0, 4); });
  code.addEventListener("keydown", e => e.key === "Enter" && code.value && tenterRejoindre(code.value));
  const liste = h("div", { style: { width: "100%" } });
  // mot de passe
  const mdp = h("input.champ", { type: "password", style: { width: "400px", maxWidth: "80vw" } });
  const erreurMdp = h("div.gras", { style: { color: "var(--danger)", minHeight: "22px", marginTop: "8px", fontSize: "14px" } });
  let codeCible = "";
  const contenuMdp = (h("div.col", {}, h("div.titre", { style: { fontSize: "28px" } }, "Salon protégé"), h("div.t2", { style: { margin: "4px 0 14px" } }, "Entre le mot de passe donné par l'hôte."), mdp, erreurMdp,
    h("div.ligne", { style: { justifyContent: "flex-end", gap: "10px", marginTop: "12px" } }, bouton("Annuler", () => vueMdp.cacher(), { variante: "discret", largeur: 130 }), bouton("Rejoindre", verifierMdp, { largeur: 150 }))));
  let vueMdp = null;
  mdp.addEventListener("keydown", e => e.key === "Enter" && verifierMdp());
  async function verifierMdp() { if (!(await rejoindre(codeCible, mdp.value.trim(), true))) erreurMdp.textContent = "Mot de passe incorrect"; }
  ecran(h("div.entete", {}, boutonRetour(multiAccueil, "Multijoueur")),
    h("div.centre", {}, h("div", { style: { width: "min(748px, 94vw)" } },
      h("div.titre", { style: { fontSize: "min(46px, 10vw)", margin: "6px 0 20px" } }, "Rejoindre un salon"),
      h("div.ligne.rejoindre", { style: { marginTop: "0" } }, h("span.gras", {}, "Code du salon"), code,
        bouton("Rejoindre", () => code.value && tenterRejoindre(code.value), { variante: "tuile-b", largeur: 130, hauteur: 52 })),
      h("div.ligne", { style: { margin: "30px 0 10px" } }, h("div.caps", {}, "Salons publics"), h("div", { style: { marginLeft: "auto" } }, icone("rafraichir", charger, false, "Actualiser"))),
      liste)));
  vueMdp = superposition(contenuMdp, 460);  // après ecran()
  async function charger() {
    liste.innerHTML = ""; liste.append(h("div.t2", { style: { padding: "10px 0", fontSize: "15px" } }, "Chargement…"));
    await MOTS.pret;
    if (!(await FB.jeton())) { liste.innerHTML = ""; liste.append(h("div.t2", { style: { padding: "10px 0", fontSize: "16px" } }, "Pas de connexion au serveur : le multijoueur a besoin d'internet. Le solo, le marathon et le mot du jour restent jouables.")); return; }
    await FB.synchro();
    const data = await FB.get("index") || {};
    liste.innerHTML = ""; let n = 0, autres = 0;
    for (const [c, v] of Object.entries(data).sort()) {
      if (!v || typeof v !== "object") continue;
      const age = FB.maintenant() * 1000 - (v.maj || 0);
      if (age > DELAI_ABANDON_MS + 10000) { M.supprimerSalon(c); continue; }  // salon abandonné : n'importe quel joueur le supprime
      if (v.visible && v.status === "waiting" && v.version !== VERSION_JEU && age < 30000) autres++;
      if (v.visible && v.status === "waiting" && v.version === VERSION_JEU && age < 30000) {
        liste.append(h("button.carte-salon", { onclick: () => tenterRejoindre(c) }, h("div", {}, h("div.t", {}, salonDe(capitaliser(v.hote || "ANONYME"))), h("div.s", {}, `Code ${c}` + (v.prive ? "  ·  mot de passe" : ""))), h("div.d", {}, `${v.nb || 1}/4`)));
        n++;
      }
    }
    if (!n) liste.append(h("div.t2", { style: { padding: "10px 0", fontSize: "16px" } }, "Aucun salon public pour le moment. Crée le tien !"));
    if (autres) liste.append(h("div.t2", { style: { padding: "6px 0", fontSize: "14px", color: "var(--danger)" } }, `${autres} salon${autres > 1 ? "s" : ""} d'une autre version du jeu (la tienne : ${VERSION_JEU}). Recharge la page (Ctrl+F5) ou mets SMOUT à jour.`));
  }
  async function tenterRejoindre(c) {
    if (!(await FB.jeton())) return informer("Connexion au serveur impossible.", "Pas de connexion");
    await FB.synchro();
    const idx = await FB.get(`index/${c}`);
    if (!idx || FB.maintenant() * 1000 - (idx.maj || 0) > 30000) return informer("Aucun salon actif avec ce code.", "Salon introuvable");
    if (idx.version !== VERSION_JEU) return informer(`Ce salon utilise une autre version du jeu (${idx.version || "?"}). Mets SMOUT à jour.`, "Autre version");
    codeCible = c;
    if (idx.prive) { mdp.value = ""; erreurMdp.textContent = ""; vueMdp.montrer(); mdp.focus(); } else rejoindre(c, "");
  }
  FB.jeton().then(charger);
}

/* ---------- création */
function creerSalon() {  // 10.0 : en liste, comme les Paramètres (visibilité en sélecteur, cadenas sur « Privé » ; mot de passe en interrupteur)
  let pub = true;
  const vis = segments(["Public", "Privé"], "Public", v => { pub = v === "Public"; });
  vis.classList.add("rg-seg-texte"); vis.querySelectorAll("button")[1].insertAdjacentHTML("afterbegin", svg("cadenas", 16));
  const champ = h("input.champ", { placeholder: "Mot de passe", style: { width: "100%" } });
  const ligneMdp = h("div.rg-l.cache", {}, champ);
  const caseMdp = interrupteur(false, v => { ligneMdp.classList.toggle("cache", !v); if (v) champ.focus(); else champ.value = ""; });
  ecran(h("div.entete", {}, boutonRetour(multiAccueil, "Multijoueur")), h("div.rg.page-creer", {}, h("div.rg-titre", {}, "Créer un salon"),
    h("div.rg-gt", {}, "Salon"), h("div.rg-carte", {}, ligneReglage("oeil", "Visibilité", vis), ligneReglage("cadenas", "Mot de passe", caseMdp), ligneMdp),
    h("div", { style: { height: "22px" } }), (b => { b.style.width = "100%"; return b; })(bouton("Créer le salon", valider, { grand: true, largeur: 9999 }))));
  async function valider() {
    Object.assign(M.reglages, { password: caseMdp.valeur ? champ.value.trim() : "", visible: pub, game_mode: "CLASSIQUE", rounds: 3, essais: 8, min: 6, max: 7, timer: 180 });
    if (!(await FB.jeton())) return informer("Connexion au serveur impossible.", "Pas de connexion");
    const sc = M.reglages, uid = FB.uid;
    for (let i = 0; i < 10; i++) {
      const code = String(1000 + Math.floor(Math.random() * 9000));
      const idx = await FB.get(`index/${code}`);
      if (idx && FB.maintenant() * 1000 - (idx.maj || 0) < 30000) continue;
      if (!(await FB.ok("DELETE", `lobbies/${code}`))) continue;  // refusé si le salon existe et est actif
      const preuve = await preuveSalon(code, sc.password);
      if (!(preuve ? await FB.ok("PUT", `secrets/${code}`, preuve) : await FB.ok("DELETE", `secrets/${code}`))) continue;
      const hote = { name: pseudo(), score: 0, last_seen: SV, arrivee: SV, theme: palettePublique() }; if (preuve) hote.preuve = preuve;
      if (await FB.ok("PUT", `lobbies/${code}`, { status: "waiting", maj: SV, settings: { game_mode: sc.game_mode, rounds: 3, essais: 8, min: 6, max: 7, timer: 180, host_id: uid, visible: sc.visible, version: VERSION_JEU }, players: { [uid]: hote } })) {
        M.lobby = code; M.estHote = true; M.score = 0; M.vuOk = Date.now(); M.nbJoueurs = 1; M.statut = "waiting"; M.majIndex(); M.demarrerBattement(); salon(); return;
      }
    }
    informer("Impossible de créer le salon. Vérifie ta connexion internet.", "Pas de connexion");
  }
}

/* ---------- salon */
function salon() {
  const gen = ++M.gen; let modeActif = M.reglages.game_mode || "CLASSIQUE";
  const barre = barreHaut(() => { M.quitter(); multiAccueil(); });
  const titre = h("div.titre", { style: { fontSize: "34px" } }, "Salon"), statut = h("div.t2", { style: { fontSize: "15px", marginTop: "2px" } });
  const lblCode = h("div.caps", {}, "Code du salon");
  const boite = h("div.code-boite", {}, h("div", {}, lblCode, h("div.chiffres", { style: { fontSize: "40px", color: "var(--mal-t)" } }, M.lobby)),
    icone("copier", () => { navigator.clipboard?.writeText(M.lobby); lblCode.textContent = "Code copié ✓"; setTimeout(() => lblCode.textContent = "Code du salon", 1500); }, true, "Copier le code"));
  const slots = Array.from({ length: MAX_JOUEURS }, () => h("div.joueur"));
  const nbSpect = h("div.nb-spect.t2.cache");  // 9.1 : « 👁 x spectateurs » (non listés)
  let tInviter = null; const btnInviter = bouton("Inviter des amis", () => (tInviter = tInviter || panneauInviter()).ouvrir(), { variante: "secondaire", largeur: 190, hauteur: 44 });  // 9.2 (panneau créé au 1er clic, après ecran())
  btnInviter.classList.add("btn-inviter-amis");
  const cartes = {};
  const gm = h("div.grille-modes", {}, MODES.map(([m, n, d]) => { const c = cartes[m] = choix(n, d, () => setMode(m)); c.classList.add("mode"); c.style.setProperty("--mc", COULEURS_MODES[m]); c.style.setProperty("--mc-t", teinteLisible(COULEURS_MODES[m])); c.style.setProperty("--mc-sur", surCouleur(COULEURS_MODES[m])); return c; }));
  // bandeau du mode choisi par l'hôte (vu par les autres joueurs)
  const bNom = h("div.n"), bRegle = h("div.r");
  const bandeau = h("div.bandeau-mode", {}, h("div.caps", {}, "Mode de jeu"), bNom, bRegle);
  const R0 = M.reglages;  // réglages en cours (conservés après « Rejouer dans ce salon »)
  // réglages en tuiles « − valeur + » : l'hôte les modifie, les autres joueurs voient les mêmes tuiles sans boutons
  const cRounds = tuileReglage("Manches", 1, 10, R0.rounds ?? 3, sync), sEssais = tuileReglage("Essais", 4, 10, R0.essais ?? 8, sync);
  const sTemps = tuileReglage("Temps par manche", 15, 600, R0.timer ?? 180, sync, { fmt: mmss, valeurs: TEMPS_POSSIBLES });
  const cLettres = tuileReglage("Lettres par mot", 6, 10, [R0.min ?? 6, R0.max ?? 7], sync, { plage: true });
  [["rounds", cRounds], ["timer", sTemps], ["essais", sEssais], ["lettres", cLettres]].forEach(([k, w]) => w.dataset.cle = k);
  const lancer = bouton("Lancer la partie", lancerPartie, { grand: true, largeur: 9999 }); lancer.style.width = "100%"; lancer.disabled = true;
  const regle = h("div.regle"), noteChoix = h("div.t2.note-choix"), cCache = caseACocher("Cible cachée : on choisit son mot sans savoir pour qui", !!R0.piege_cache, () => sync());
  const zoneHote = h("div", {}, h("div.caps.section", {}, "Mode de jeu"), gm, regle);
  const zoneReglages = h("div", {}, h("div.caps.section", {}, "Réglages de la partie"), h("div.grille-reglages", {}, cRounds, sTemps, sEssais, cLettres), h("div", { style: { marginTop: "10px" } }, cCache), noteChoix);
  const noteInvite = h("div.t2", { style: { fontSize: "14px", marginTop: "14px" } }, "L'hôte choisit le mode et les réglages.");
  const panneauPartie = h("div.panneau.salon-partie", { style: { flex: 1, minWidth: "min(300px, 100%)", padding: "22px" } }, bandeau, zoneHote, zoneReglages, noteInvite, h("div.barre-lancer", { style: { marginTop: "18px" } }, lancer));  // 10.0 : sur téléphone, « Lancer » reste en bas de l'écran
  ecran(barre, h("div", { style: { padding: "18px 4vw 30px" } },
    h("div.ligne.salon-tete", {}, h("div", { style: { minWidth: "0" } }, titre, statut), h("div.ligne", { style: { marginLeft: "auto", gap: "12px", flexWrap: "wrap", justifyContent: "flex-end" } }, btnInviter, boite)),
    h("div.ligne", { style: { marginTop: "20px", gap: "20px", alignItems: "flex-start", flexWrap: "wrap" } },
      h("div.panneau.salon-joueurs", { style: { width: "320px", maxWidth: "100%" } }, h("div.gras", { style: { fontSize: "18px", marginBottom: "4px" } }, "Joueurs"), slots, nbSpect),
      panneauPartie)));
  majModes();
  function majModes() {
    for (const [m, c] of Object.entries(cartes)) c.sel(m === modeActif);
    const coul = COULEURS_MODES[modeActif] || COULEURS_MODES.CLASSIQUE;
    panneauPartie.style.setProperty("--mc", coul); panneauPartie.style.setProperty("--mc-t", teinteLisible(coul));
    bNom.textContent = NOM_MODE[modeActif] || modeActif; bRegle.textContent = regle.textContent = REGLES_MODES[modeActif] || "";
    const rush = RUSHS.includes(modeActif);
    cRounds.classList.toggle("cache", rush); panneauPartie.classList.toggle("rush", rush);
    sTemps.libelle(rush ? "Temps de jeu" : modeActif === "PIEGE" ? "Temps pour deviner" : "Temps par manche");
    cRounds.libelle(modeActif === "ELIMINATION" ? "Manches max" : "Manches");
    noteChoix.classList.toggle("cache", modeActif !== "PIEGE"); cCache.classList.toggle("cache", modeActif !== "PIEGE" || !M.estHote);
    noteChoix.classList.toggle("cache", modeActif !== "PIEGE" || M.estHote);  // 9.14 : plus de « Choix du mot : sans limite de temps… »
    noteChoix.textContent = M.estHote ? "" : cCache.valeur ? "La cible est cachée : tu ne sauras pas pour qui tu choisis." : "La cible est visible : tu sais pour qui tu choisis.";
    if (M.estHote) lancer.textContent = M.nbJoueurs > 1 ? `Lancer · ${NOM_MODE[modeActif]}` : "En attente d'un 2e joueur…";
  }
  function valeurs() { return { rounds: cRounds.valeur, essais: sEssais.valeur, min: cLettres.vmin, max: cLettres.vmax, timer: sTemps.valeur, piege_cache: cCache.valeur && modeActif === "PIEGE" }; }
  function sync() {
    if (!M.estHote || gen !== M.gen) return;
    FB.patch(`lobbies/${M.lobby}/settings`, Object.assign({ game_mode: modeActif, host_id: FB.uid, visible: M.reglages.visible, version: VERSION_JEU }, valeurs()));
  }
  function setMode(m) {
    if (!M.estHote || modeActif === m) return;
    modeActif = m; M.reglages.game_mode = m;
    sEssais.set(8); cLettres.set(6, 7);
    const [t, r] = { MYSTERE: [180, 3], RUSH: [120, 1], BLAST: [60, 3], PRECISION: [180, 3], CLASSIQUE: [180, 3], ELIMINATION: [90, 10], CHAINE: [150, 1], COOP: [180, 3], PIEGE: [180, 3] }[m];
    sTemps.set(t); cRounds.set(r); majModes(); sync();
  }
  [cLettres, cRounds, sEssais, sTemps].forEach(w => { const s0 = w.set; w.set = (...a) => { s0(...a); majModes(); }; });  // le bandeau suit les réglages
  // action (9.1) : [texte, fonction] → « Passer spectateur » sur sa propre ligne, « Prendre la place » sur une place libre (spectateur)
  function dessinerJoueur(slot, i, nom, hote, deco, moi, donner, action, couleur, libres) {  // donner : « Donner l'hôte » (affiché pour l'hôte sur la ligne des autres joueurs)
    // 9.16 : couleur du thème du joueur (sa couleur principale publiée en entrant), autour de son nom et sur son avatar
    const cj = nom && /^#[0-9a-fA-F]{6}$/.test(couleur || "") ? couleur : couleurAvatar(i);
    slot.className = "joueur" + (nom ? " plein" : ""); slot.innerHTML = ""; slot.style.setProperty("--jc", cj); slot.style.boxShadow = nom ? `inset 0 0 0 2px ${cj}` : "";
    const avatar = (n, t, k) => { const e = window.avatar(n, t, k); e.style.background = cj; e.style.color = contraste(cj); return e; };
    const lienAction = action ? h("button.lien.action-place", { style: { color: "var(--mal-t)", fontWeight: 600, fontSize: "14px", marginLeft: "auto" }, onclick: action[1] }, action[0]) : null;
    if (!nom) { slot.className = "joueur libre"; slot.append(h("span.n", { style: { color: "var(--texte-absent-t)" } }, libres > 1 ? `+ ${libres} places libres` : "+ 1 place libre"), lienAction || ""); return; }  // 10.0 : une seule ligne pour les places libres
    if (lienAction && !hote && !donner && !deco) { slot.append(avatar(nom, 36, i), h("span.n", {}, capitaliser(nom) + (moi ? " (vous)" : "")), lienAction); return; }
    slot.append(...[avatar(nom, 36, i), h("span.n", {}, capitaliser(nom) + (moi ? " (vous)" : "")),
      donner ? h("button.lien.r.donner-hote", { style: { color: "var(--mal-t)", fontWeight: 600, fontSize: "14px" }, onclick: donner }, "Donner l'hôte") :
      deco ? h("span.r", { style: { color: "var(--danger)", fontWeight: 400 } }, "Déconnecté") : hote ? h("span.r.ligne", { style: { color: "var(--mal-t)", gap: "6px" }, html: `<svg viewBox="0 0 24 24" style="width:18px;height:18px;stroke:currentColor;fill:none;stroke-width:1.8;stroke-linejoin:round">${SVG.couronne}</svg>Hôte` }) : null].filter(Boolean));
  }
  // l'hôte passe son rôle à un autre joueur du salon (après confirmation)
  async function donnerHote(pid, nom) {
    if (!M.estHote || !(await confirmer("Donner l'hôte ?", `${capitaliser(nom)} devient l'hôte : c'est lui qui choisira le mode et lancera la partie.`, "Donner l'hôte"))) return;
    if (await FB.ok("PATCH", `lobbies/${M.lobby}/settings`, { host_id: pid })) { M.estHote = false; FB.patch(`index/${M.lobby}`, { owner: pid }); }
  }
  async function boucle() {
    while (gen === M.gen && M.lobby) {
      const d = await M.lireSalon();
      if (gen !== M.gen) return;
      if (d) {
        const s = d.settings || {}, p = d.players || {};
        const serverNow = Math.max(0, ...Object.values(p).map(x => x.last_seen || 0));
        if (!Object.keys(p).length) { M.quitter(); multiAccueil(); return; }
        // un joueur inactif reste dans le salon (affiché « Déconnecté ») : pas d'exclusion pour inactivité
        let actifsL = Object.keys(p).filter(pid => !serverNow || serverNow - (p[pid].last_seen || 0) <= 25000); if (!actifsL.length) actifsL = Object.keys(p);
        let hid = s.host_id;
        if (!actifsL.includes(hid)) { hid = successeur(p, null, actifsL); if (hid === FB.uid) FB.patch(`lobbies/${M.lobby}/settings`, { host_id: hid }); }  // hôte parti ou inactif : relais
        M.estHote = s.host_id === FB.uid; M.nbJoueurs = Object.keys(p).length; M.statut = d.status || "waiting";
        const hn = (p[hid] || {}).name;
        titre.textContent = hn ? salonDe(capitaliser(hn)) : "Salon";
        btnInviter.classList.toggle("cache", M.spectateur);
        barre.droite.textContent = M.spectateur ? "Tu es spectateur" : M.estHote ? "Vous êtes l'hôte" : "L'hôte règle la partie";
        if (!M.estHote) {  // l'hôte garde ses propres réglages (la base peut avoir un temps de retard)
          modeActif = s.game_mode || "CLASSIQUE"; M.reglages.game_mode = modeActif;
          cRounds.set(s.rounds ?? 3); sEssais.set(s.essais ?? 8); cLettres.set(s.min ?? 6, s.max ?? 7); sTemps.set(s.timer ?? 180); cCache.valeur = !!s.piege_cache; cCache.classList.toggle("on", cCache.valeur);
        }
        majModes();
        if (d.status === "playing") { adopterReglages(s); M.reglages.round_num = s.current_round || 1; partie(); return; }
        const pids = Object.keys(p), n = pids.length;
        const sp = Object.entries(d.spectateurs || {}).filter(([, v]) => !serverNow || serverNow - ((v || {}).last_seen || 0) <= 25000).length;
        nbSpect.textContent = `👁  ${sp} spectateur${sp > 1 ? "s" : ""}`; nbSpect.classList.toggle("cache", !sp);
        let libreVu = false; const nLibres = slots.length - pids.length;
        slots.forEach((sl, i) => { const pid = pids[i]; if (pid) dessinerJoueur(sl, i, p[pid].name, pid === hid, serverNow > 0 && (serverNow - (p[pid].last_seen || 0)) / 1000 > 12, pid === FB.uid,
          M.estHote && pid !== FB.uid && pid !== hid ? () => donnerHote(pid, p[pid].name) : null, pid === FB.uid && !M.estHote ? ["Passer spectateur", passerSpectateur] : null,
          (p[pid].theme || {}).c || (pid === FB.uid ? P.accent : null));
          else if (libreVu) { sl.className = "joueur cache"; sl.innerHTML = ""; }
          else { dessinerJoueur(sl, i, null, false, false, false, null, M.spectateur ? ["Prendre la place", prendrePlace] : null, null, nLibres); libreVu = true; } });
        statut.textContent = `En attente des joueurs · ${n} sur ${MAX_JOUEURS}` + (M.reglages.visible ? "" : "  ·  salon privé");
        [cRounds, sEssais, cLettres, sTemps].forEach(w => w.activer(M.estHote)); Object.values(cartes).forEach(c => c.disabled = !M.estHote);
        zoneHote.classList.toggle("cache", !M.estHote); noteInvite.classList.toggle("cache", M.estHote); bandeau.classList.toggle("cache", M.estHote);
        if (M.estHote) { lancer.className = n < 2 ? "btn grand discret" : "btn grand lancer"; lancer.disabled = n < 2; majModes(); }
        else { lancer.className = "btn grand discret"; lancer.textContent = M.spectateur ? "Tu regarderas la partie en spectateur" : "En attente du lancement par l'hôte…"; lancer.disabled = true; }
      }
      await M.attendre(800);
    }
  }
  // 9.1 : un joueur (pas l'hôte) laisse sa place et regarde ; un spectateur prend une place libre
  async function passerSpectateur() {
    if (M.estHote || M.spectateur) return;
    const preuve = await preuveSalon(M.lobby, M.reglages.password || ""), fiche = { name: pseudo(), last_seen: SV, arrivee: SV }; if (preuve) fiche.preuve = preuve;
    if (!(await FB.ok("PUT", `lobbies/${M.lobby}/spectateurs/${FB.uid}`, fiche))) return informer("Impossible de passer spectateur pour le moment.", "Spectateur");
    M.dernierRetour = Date.now();  // pas de réinscription automatique comme joueur pendant le changement
    await FB.ok("DELETE", `lobbies/${M.lobby}/players/${FB.uid}`); M.spectateur = true; M.oublier();
  }
  async function prendrePlace() {
    if (!M.spectateur) return;
    const d = await FB.get(`lobbies/${M.lobby}`) || {};
    if (d.status !== "waiting" || Object.keys(d.players || {}).length >= MAX_JOUEURS) return informer("Plus de place libre pour le moment.", "Salon complet");
    const preuve = await preuveSalon(M.lobby, M.reglages.password || ""), j = { name: pseudo(), score: 0, last_seen: SV, arrivee: SV }; if (preuve) j.preuve = preuve;
    M.spectateur = false;
    if (!(await FB.ok("PUT", `lobbies/${M.lobby}/players/${FB.uid}`, j))) { M.spectateur = true; return informer("Impossible de prendre la place.", "Salon"); }
    await FB.ok("DELETE", `lobbies/${M.lobby}/spectateurs/${FB.uid}`); M.score = 0;
  }
  async function lancerPartie() {
    const v = valeurs(), sc = M.reglages;
    let joueurs = [FB.uid];
    if (modeActif === "PIEGE") { const dd = await M.lireSalon(); if (gen !== M.gen) return; if (dd && Object.keys(dd.players || {}).length) { const pl = dd.players, mx = Math.max(0, ...Object.values(pl).map(v => v.last_seen || 0)); joueurs = Object.keys(pl).filter(pid => mx - (pl[pid].last_seen || 0) <= 25000); if (!joueurs.length) joueurs = [FB.uid]; } }
    const ns = { game_mode: modeActif, rush_seed: 1000 + Math.floor(Math.random() * 999000), version: VERSION_JEU, rounds: v.rounds, current_round: 1, essais: v.essais, min: v.min, max: v.max,
      timer: v.timer, host_id: FB.uid, visible: sc.visible !== false, piege_cache: !!v.piege_cache, start_time: FB.maintenant() };
    if (modeActif === "PIEGE") {  // ordre circulaire tiré au hasard, puis paires « qui choisit pour qui » de la 1re manche
      const ordre = [...joueurs]; for (let i = ordre.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [ordre[i], ordre[j]] = [ordre[j], ordre[i]]; }
      Object.assign(ns, piegeReglages(ordre, joueurs, 1, ns.rush_seed, ns.start_time));
    }
    adopterReglages(ns); M.statut = "playing"; M.majIndex();
    FB.patch(`lobbies/${M.lobby}`, { status: "playing", settings: ns, match_data: null, fini_states: null, round_wins: null, rush_recap: null, recap_manches: null, piege_pret: null, piege_essais: null, piege_verdicts: null, piege_recap: null });
  }
  boucle();
}

/* ---------- partie */
async function partie() {
  const gen = ++M.gen;
  await MOTS.pret;
  const dm = await M.lireSalon();
  if (gen !== M.gen) return;
  if (dm && dm.settings) adopterReglages(dm.settings);
  const conf = M.reglages, mode = conf.game_mode || "CLASSIQUE", piege = mode === "PIEGE";
  const fl = trier(MOTS.multiListe.filter(m => m.length >= (conf.min || 6) && m.length <= (conf.max || 10)));
  const fList = fl.length ? fl : trier(MOTS.multiListe);
  const graine = conf.rush_seed || 12345;
  const motsRush = piege ? ["?".repeat(conf.max || 7)] : mode === "CHAINE" ? await motsChaine(fList, graine) : await Promise.all(Array.from({ length: 100 }, (_, i) => motGraine(fList, graine, i)));
  if (gen !== M.gen) return;
  const G = { mot: motsRush[0], rush: 0, ligne: 0, fini: false, statut: {}, round: Number(conf.round_num || 1), debut: conf.start_time || FB.maintenant(), reste: conf.timer || 180, minuteur: true, scoresBlast: M._scoresBlast || new Set() };
  M.G = G;  // état de la partie en cours (lu par les tests, comme PageJeu côté PC)
  M.dernierMot = piege ? "" : G.mot;
  G.tape = mode === "MYSTERE" ? [] : [G.mot[0]];
  const reprise = M.reprise; M.reprise = false;
  if (G.round === 1 && !reprise) { M.score = 0; G.scoresBlast = new Set(); FB.patch(`lobbies/${M.lobby}/players/${FB.uid}`, { score: 0 }); }
  M._scoresBlast = G.scoresBlast;
  // 9.20 : en reprenant une partie quittée, on retrouve où on en était (mot en cours, essais, manche finie) : plus de mot remis à zéro ni de point regagné
  const dejaMoi = (((dm || {}).players || {})[FB.uid]) || {}, dejaFini = !!(((dm || {}).fini_states || {})[FB.uid]);
  if (RUSHS.includes(mode)) {
    const pc = lireConfig().partie_en_cours || {}, memo = pc.code === M.lobby && pc.graine === conf.rush_seed ? Number(pc.rush) || 0 : 0;  // la page a pu se fermer (fiche du joueur effacée)
    const ri0 = reprise ? Math.max(memo, Number.isInteger(dejaMoi.rush_index) ? dejaMoi.rush_index : 0) : 0, ri = ri0 > 0 && ri0 < motsRush.length ? ri0 : 0;
    if (ri) { G.rush = ri; G.mot = M.dernierMot = motsRush[ri]; G.tape = [G.mot[0]]; }
    else FB.patch(`lobbies/${M.lobby}/players/${FB.uid}`, { rush_index: 0 });
  }
  G.elimine = mode === "ELIMINATION" && (conf.elimines || []).includes(FB.uid);
  if (mode === "ELIMINATION" && G.round > 1 && !G.elimine) { M.score = G.round - 1; FB.patch(`lobbies/${M.lobby}/players/${FB.uid}`, { score: M.score }); }  // 1 point par manche survécue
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
  const kh = hauteurFenetre() >= 760 ? 50 : 40, large = window.innerWidth > 900 || spect;
  let hautTel = null;  // téléphone : hauteur laissée à ma grille par les adversaires (en haut) et le clavier (en bas), mesurée par ajusterTel
  const tailleMoi = () => Math.floor(Math.max(large ? 24 : 18, Math.min(70, Math.min(58, (hautTel === null ? hauteurFenetre() - 250 - 3 * (kh + 8) : hautTel) / (conf.essais || 6) - (large ? 8 : 5), (large ? (Math.min(window.innerWidth - 330, 640) - 30) / Math.max(G.mot.length, 5) - 8 : (Math.min(window.innerWidth, 640) - 24) / Math.max(G.mot.length, 5) - 5)) * (lireConfig().user_zoom || 1))));
  const info = h("div.milieu"), sM = stat("Manche", "1"), sT = stat("Temps", "00:00"), sS = stat("Score", nombre(M.score), "var(--mal-t)");
  const sCode = stat("Salon", M.lobby, "var(--texte2)");  // 9.1 : le code, pour le donner à quelqu'un qui veut regarder
  sM.set(String(G.round), null, ` / ${conf.rounds || 1}`);
  const zoneMoi = h("div", { style: { marginTop: "16px" } }); let gMoi = grille(conf.essais || 6, G.mot.length, tailleMoi()); zoneMoi.append(gMoi);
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
  const [colsAdv, tAdv, denseAdv] = spect ? dispositionAdv(opp.length, lignesAdv, Math.max(G.mot.length, conf.max || 7), Math.min(window.innerWidth - 32, 1500), hauteurFenetre() - 200, 44)
    : large ? dispositionAdv(opp.length, lignesAdv, Math.max(G.mot.length, conf.max || 7), Math.max(300, window.innerWidth - 640), hauteurFenetre() - 140)  // adaptée au nombre de joueurs
    : dispositionAdvTel(opp.length, lignesAdv, Math.max(G.mot.length, conf.max || 7), Math.min(window.innerWidth, 640) - 24, hauteurFenetre() * (piege ? (opp.length > 4 ? 0.34 : 0.3) : opp.length > 4 ? 0.25 : 0.2) * (hauteurFenetre() < 700 ? 0.8 : 1), piege ? 16 : 0);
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
  const zoom = d => { const z = Math.round(Math.max(0.6, Math.min(1.6, (lireConfig().user_zoom || 1) + d)) * 100) / 100; majConfig({ user_zoom: z }); zm.textContent = `${Math.round(z * 100)} %`; gMoi.cases.flat().forEach(t => t.taille(tailleMoi())); G.casesChoix?.forEach?.(t => t.taille(tailleMoi())); kb.zoom(z); };
  // 9.1 : cloche de l'hôte (demandes pour regarder la partie) et panneau latéral, sans voile : le jeu reste utilisable
  const badge = h("span.badge.cache"), cloche = h("button.icone.cloche.cache", { type: "button", title: "Demandes pour regarder la partie", "aria-label": "Demandes", html: svg("cloche", 22), onclick: () => tiroir.classList.toggle("cache") });
  cloche.append(badge);
  const listeDem = h("div.liste-dem"), titreDem = h("span", {}, "Demandes");
  const tiroir = h("div.tiroir.cache", {}, h("div.tete-tiroir", {}, titreDem, icone("fermer", () => tiroir.classList.add("cache"), false, "Fermer")), listeDem,
    h("div.t2", { style: { fontSize: "12px", marginTop: "auto" } }, "Le jeu continue : tu peux jouer pendant que ce panneau est ouvert."));
  let tInviter = null;  // 9.2 : inviter des amis pendant la partie (ils entrent en spectateurs) ; panneau créé au 1er clic, après ecran()
  const barreDroite = spect ? h("div", { style: { width: "40px" } }) : h("div.ligne", {}, icone("moins", () => zoom(-0.1), false, "Réduire"), zm, icone("plus", () => zoom(0.1), false, "Agrandir"), icone("amis", () => (tInviter = tInviter || panneauInviter()).ouvrir(), false, "Inviter des amis"), cloche);
  ecran(h("div.entete", {}, h("div.ligne.gauche", {}, (e => { e.dataset.dialogue = "1"; return e; })(boutonRetour(quitterJeu, "Quitter", "Quitter")), btnSalon), info, barreDroite),
    spect ? h("div.centre.vue-spect", {}, h("div.stats", { style: { marginTop: "4px", gap: "min(68px, 7.5vw)" } }, sM, sT, sCode), h("div.bandeau-spect", {}, "👁  Spectateur · tu regardes la partie"), bMot, advZone) :
    large ? h("div.ligne", { style: { alignItems: "flex-start", flexWrap: "wrap", justifyContent: "center" } },
      h("div.centre", { style: { flex: 1, minWidth: "320px" } }, h("div.stats", { style: { marginTop: "4px", gap: "min(68px, 7.5vw)" } }, sM, sT, mode === "COOP" ? null : sS, sCode), bMot, zoneMoi, h("div.ligne", { style: { gap: "8px", margin: "8px 0 4px" } }, msg, lienDef), suivant, h("div", { style: { margin: "4px 0 16px" } }, kb)),
      advZone)
    // téléphone (8.18) : tout sur un écran, sans défiler : adversaires en haut, ma grille au milieu, clavier en bas
    : h("div.centre.jeu-tel", {}, h("div.stats", { style: { gap: "min(68px, 7.5vw)" } }, sM, sT, mode === "COOP" ? null : sS, sCode), bMot, advZone, zoneMoi, h("div.ligne", { style: { gap: "8px", margin: "4px 0 2px" } }, msg, lienDef), suivant, h("div.bas-tel", {}, kb)));
  if (!large) zoneMoi.style.marginTop = "6px";
  // téléphone : ma grille prend la hauteur qui reste entre les adversaires et le clavier
  function ajusterTel() {
    if (large || !zoneMoi.isConnected || G.agrandi) return;
    const bas = kb.getBoundingClientRect().bottom + window.scrollY + 6, prise = bas - zoneMoi.offsetHeight;
    const h0 = Math.max(120, hauteurFenetre() - prise);
    if (hautTel !== null && Math.abs(h0 - hautTel) < 4) return;
    hautTel = h0; gMoi.cases.flat().forEach(t => t.taille(tailleMoi())); G.casesChoix?.forEach?.(t => t.taille(tailleMoi()));
  }
  ajusterTel();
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
  enJeu = true; Amis.majBandeau();  // pas de bandeau d'invitation en pleine partie
  info.textContent = "";  // 9.0 : plus de « mode · n lettres » (doublon avec le salon et la grille)
  document.onkeydown = e => {
    if (spect || G.fini || e.ctrlKey || e.metaKey || e.altKey) return;  // le spectateur ne joue pas
    const c = e.key.length === 1 ? e.key.toUpperCase() : "";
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
    const [cols, t] = dispositionAdv(opp.length + (moi ? 1 : 0), conf.essais || 6, Math.max(G.mot.length, conf.max || 7), Math.min(window.innerWidth, 640) - 24, hauteurFenetre() - 230, 44);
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
      FB.put(`lobbies/${M.lobby}/match_data/${FB.uid}/${G.ligne}`, { c: enCodes(["absent", ...res]), l: ["?", ...G.tape] });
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
    if (!(RUSHS.includes(mode) && t === G.mot)) FB.put(`lobbies/${M.lobby}/match_data/${FB.uid}/${G.ligne}`, payload);
    if (t === G.mot) {
      if (RUSHS.includes(mode)) { M.score++; FB.patch(pj, { score: M.score, rush_index: G.rush + 1 }); sS.set(nombre(M.score)); motSuivantRush(); messageTemp("+1 point · mot suivant !", "var(--succes)"); }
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
      if (!dejaFini) FB.put(`lobbies/${M.lobby}/fini_states/${FB.uid}`, true);
      msg.textContent = trouve ? "Bien joué !" : "Manche terminée"; msg.style.color = trouve ? "var(--succes)" : "var(--texte2)";
      lienDef.classList.remove("cache");
    }
  }
  /* coopératif : une grille commune remplie par tous les joueurs */
  function validerCoop() {
    const k = G.coopN++, res = evaluer(G.tape, G.mot);
    const v = { c: enCodes(res), l: [...G.tape], t: SV };
    FB.put(`lobbies/${M.lobby}/match_data/${FB.uid}/${k}`, v);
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
      piegeVider(); G.fini = true; kb.remove(); FB.put(`lobbies/${M.lobby}/fini_states/${FB.uid}`, true);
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
    if (ok) await FB.ok("PUT", `lobbies/${M.lobby}/piege_pret/${cible}`, { n: mot.length, p: mot[0] });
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
    FB.put(`lobbies/${M.lobby}/piege_essais/${FB.uid}/e${k}`, t);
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
    FB.put(`lobbies/${M.lobby}/match_data/${FB.uid}/${k}`, { c: [...v], l: t });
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
        G.pretEnvoye[t] = Date.now() / 1000; FB.put(`lobbies/${M.lobby}/piege_pret/${t}`, { n: mot.length, p: mot[0] });
      }
      const et = tousEssais[t] && typeof tousEssais[t] === "object" ? tousEssais[t] : {};
      const vt = tousVerdicts[t] && typeof tousVerdicts[t] === "object" ? Object.assign({}, tousVerdicts[t]) : {};
      for (const k of Object.keys(et).sort((a, b) => num(a) - num(b))) {
        const g = et[k];
        if (k in vt || G.envoyes.has(`${t}|${k}`) || typeof g !== "string" || g.length !== mot.length) continue;
        const v = enCodes(evaluer([...g], mot)).join("");
        FB.put(`lobbies/${M.lobby}/piege_verdicts/${t}/${k}`, v); G.envoyes.add(`${t}|${k}`); vt[k] = v;
      }
      const cle = Object.keys(vt).sort((a, b) => num(a) - num(b)).find(k => vt[k].length && [...vt[k]].every(x => x === "B"));
      const gagne = cle === undefined ? 0 : num(cle) + 1;
      if (gagne || Object.keys(vt).length >= essaisMax || fs[t] || G.reste <= 0) {
        G.recaps.add(t);
        FB.put(`lobbies/${M.lobby}/piege_recap/r${G.round}/${t}`, { de: c, mot, essais: gagne, auto: !!sec.auto });
      }
    }
    // 6. notre mot révélé et notre score (recalculé à partir du récapitulatif de toutes les manches)
    const mien = recapR[FB.uid];
    if (mien && typeof mien === "object" && typeof mien.mot === "string" && !G.motReel) G.motReel = G.mot = M.dernierMot = mien.mot;
    const total = piegePoints(d.piege_recap, FB.uid, essaisMax);
    if (total !== M.score) { M.score = total; sS.set(nombre(total)); FB.patch(pj, { score: total }); }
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
    return `Essai ${Math.min(nbEssais + 1, conf.essais || 6)}`;
  }
  function motSuivantRush() {
    G.rush++; G.mot = motsRush[G.rush] || fList[Math.floor(Math.random() * fList.length)]; M.dernierMot = G.mot;
    G.ligne = 0; G.tape = [G.mot[0]]; G.statut = {};
    FB.del(`lobbies/${M.lobby}/match_data/${FB.uid}`); FB.put(`lobbies/${M.lobby}/match_data/${FB.uid}`, {});
    FB.patch(pj, { rush_index: G.rush, score: M.score });
    const ng = grille(conf.essais || 6, G.mot.length, tailleMoi()); gMoi.replaceWith(ng); gMoi = ng;
    for (const ch of ALPHABET) kb.setCouleur(ch, null);
    info.textContent = `Mot n° ${G.rush + 1}`; maj();
  }
  function finirRound(vic) {
    G.fini = true; (gMoi.cases[Math.min(G.ligne, gMoi.cases.length - 1)] || []).forEach(t => t.classList.remove("curseur"));
    if (vic) {
      if (mode === "CLASSIQUE" || mode === "MYSTERE" || mode === "COOP") { M.score++; FB.patch(pj, { score: M.score }); }
      else if (mode === "PRECISION") { const base = Math.max(1, (conf.essais || 6) - G.ligne); M.score += G.ligne === 0 ? base * 2 : base; FB.patch(pj, { score: M.score }); }
      else if (mode === "BLAST" || mode === "ELIMINATION") FB.put(`lobbies/${M.lobby}/round_wins/r${G.round}/${FB.uid}`, SV);
    }
    sS.set(nombre(M.score));
    FB.put(`lobbies/${M.lobby}/fini_states/${FB.uid}`, true);
    msg.textContent = vic ? "Bien joué !" : "Manche terminée"; msg.style.color = vic ? "var(--succes)" : "var(--texte2)";
    lienDef.classList.remove("cache");
  }
  async function clicSuivant() {
    suivant.classList.add("cache");
    const d = await M.lireSalon(); if (!d) return;
    const s = d.settings;
    if (RUSHS.includes(mode)) {
      const maxIdx = Math.max(0, G.rush, ...Object.values(d.players || {}).map(p => p.rush_index || 0));
      FB.patch(`lobbies/${M.lobby}/rush_recap`, { [`r${G.round}`]: motsRush.slice(0, maxIdx + 1) });
    }
    const fin = { status: "finished" };
    if (!RUSHS.includes(mode) && !piege) fin[`recap_manches/r${G.round}`] = recapMancheCalc(d, mode, G.mot);  // 9.0 : récapitulatif de la manche
    if (mode === "ELIMINATION") {
      const [elim, vivants] = calculElimination(d, Number(s.current_round));
      s.elimines = [...(s.elimines || []), ...elim];
      // scores finaux écrits avec la fin de partie : 1 point par manche survécue (les survivants ont survécu à toutes)
      fin["settings/elimines"] = s.elimines; for (const v of vivants) fin[`players/${v}/score`] = Number(s.current_round);
      if (vivants.length <= 1) { M.statut = "finished"; FB.patch(`lobbies/${M.lobby}`, fin); return; }
    }
    let actifsP = [];
    if (piege && Number(s.current_round) < Number(s.rounds)) {
      const pl = d.players || {}, maxMs = Math.max(0, ...Object.values(pl).map(v => v.last_seen || 0));
      actifsP = Object.keys(pl).filter(pid => maxMs - (pl[pid].last_seen || 0) <= 15000);
      if (actifsP.length < 2) { M.statut = "finished"; FB.patch(`lobbies/${M.lobby}`, fin); return; }  // plus assez de joueurs pour former des paires
    }
    if (Number(s.current_round) < Number(s.rounds)) {
      Object.assign(s, { rush_seed: 1000 + Math.floor(Math.random() * 999000), current_round: Number(s.current_round) + 1, start_time: FB.maintenant() });
      const maj = { settings: s, status: "playing", match_data: null, fini_states: null };
      if (fin[`recap_manches/r${G.round}`]) maj[`recap_manches/r${G.round}`] = fin[`recap_manches/r${G.round}`];
      if (piege) { Object.assign(s, piegeReglages(s.piege_ordre || [], actifsP, s.current_round, s.rush_seed, s.start_time, s.piege_de)); Object.assign(maj, { piege_pret: null, piege_essais: null, piege_verdicts: null }); }
      adopterReglages(s);
      FB.patch(`lobbies/${M.lobby}`, maj);
    } else { M.statut = "finished"; FB.patch(`lobbies/${M.lobby}`, fin); }
  }
  function pointsBlast(d) {
    const rw = d.round_wins || {}; let r = {};
    if (Array.isArray(rw)) r = rw[G.round] || {}; else r = rw[`r${G.round}`] || rw[String(G.round)] || {};
    return Object.entries(r).sort((a, b) => (typeof a[1] === "number" ? a[1] : 0) - (typeof b[1] === "number" ? b[1] : 0));
  }
  function traiter(d) {
    if (d.status === "waiting") { G.minuteur = false; salon(); return false; }
    if (d.status === "finished") {
      const sf = d.settings || {};
      if (sf.game_mode === "ELIMINATION" && !(sf.elimines || []).includes(FB.uid)) { M.score = Number(sf.current_round || 1); FB.patch(pj, { score: M.score }); }  // a survécu jusqu'au bout
      G.minuteur = false; resultats(); return false;
    }
    const s = d.settings || {}, p = d.players || {};
    const serverNow = Math.max(0, ...Object.values(p).map(x => x.last_seen || 0));
    // nouvelle manche, ou nouvelle partie lancée après la manche en cours (une lecture en retard est ignorée)
    if (Number(s.current_round || 1) > G.round || (s.rush_seed && s.rush_seed !== conf.rush_seed && Number(s.start_time || 0) > G.debut + 0.5)) {
      adopterReglages(s); M.reglages.round_num = Number(s.current_round || 1); partie(); return false;
    }
    let hid = s.host_id;
    let actifs = Object.keys(p).filter(pid => serverNow === 0 || (serverNow - (p[pid].last_seen || 0)) / 1000 <= 15);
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
    if (roundFini) G.minuteur = false;
    if (G.fini && !G.agrandi && !spect) agrandirAdv();  // 9.3, téléphone : manche finie → les grilles des autres prennent la place
    for (const [pid, a] of Object.entries(adv)) {
      const pd = p[pid] || {}; const deco = !(p[pid] && (serverNow === 0 || (serverNow - (pd.last_seen || 0)) / 1000 <= 12));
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
      else if (mode === "ELIMINATION" && (s.elimines || []).includes(pid)) etat = "Éliminé";
      else if (mode === "COOP") etat = `${lignes.length} proposition${lignes.length > 1 ? "s" : ""}`;
      else if (piege && !fs[pid]) etat = piegeEtatAdv(pid, d, lignes.length);
      else if (RUSHS.includes(mode)) etat = `Mot n° ${advIdx + 1}` + (!omni && advIdx < G.rush ? ` · ${motsRush[advIdx]}` : "");
      else if (fs[pid]) { etat = trouve ? `Trouvé en ${lignes.length}` : "Pas trouvé"; if (trouve) coul = "var(--succes)"; }
      else etat = `Essai ${Math.min(lignes.length + 1, conf.essais || 6)}`;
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
      if (sw.length) { const rang = sw.findIndex(([pid]) => pid === FB.uid); if (rang >= 0 && rang < 4) { M.score += [4, 3, 2, 1][rang]; FB.patch(pj, { score: M.score }); G.scoresBlast.add(G.round); } }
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
        if (M.estHote && suivant.classList.contains("cache")) { suivant.textContent = derniere ? "Voir les résultats" : "Manche suivante"; suivant.classList.remove("cache"); }
      } else { msg.textContent = (G.elimine ? "Tu es éliminé : tu regardes la fin de la partie\n" : "") + `En attente des autres joueurs (${fc}/${actifs.length})`; msg.style.color = "var(--texte2)"; }
    }
    return true;
  }
  if (piege) piegeDemarrer(dm);
  (async () => {
    while (gen === M.gen) {
      const d = await M.lireSalon();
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
    FB.put(`lobbies/${M.lobby}/fini_states/${FB.uid}`, true);
    msg.textContent = "Tu es éliminé : tu regardes la fin de la partie"; msg.style.color = "var(--texte2)";
  }
}

/* ---------- résultats */
// 10.0 : « Salon d'Alice », « Salon de Bob » (élision devant une voyelle ou un h, comme salon_de de design.py)
const salonDe = nom => (/^[aeiouyhàâäéèêëîïôöùûü]/i.test(nom) ? "Salon d'" : "Salon de ") + nom;
async function resultats() {
  const gen = ++M.gen;
  const d = await M.lireSalon();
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
      coop ? null : h("div.titre", { style: { fontSize: "46px", margin: "0 0 14px", textAlign: "center" } }, gagnants.length === 1 ? `${gagnants[0]} remporte la partie` : "Égalité : " + gagnants.join(" et ")),
      coop ? null : podium, coop ? null : h("div", { style: { height: "18px" } }), coop ? null : tab, coop ? null : h("div", { style: { height: "14px" } }), coop ? null : recap,
      h("div.ligne", { style: { gap: "16px", marginTop: "10px", flexWrap: "wrap", justifyContent: "center" } },
        M.estHote ? bouton("Rejouer dans ce salon", rejouer, { largeur: 280, grand: true }) : (() => { const b = bouton("En attente de l'hôte…", () => {}, { largeur: 280, grand: true, variante: "discret" }); b.disabled = true; return b; })(),
        bouton("Retour à l'accueil", () => { M.quitter(); accueil(); }, { largeur: 240, grand: true, variante: "discret" }))));
  function rejouer() { return M.ramenerAuSalon(); }
  while (gen === M.gen) {
    await M.attendre(1000);
    if (gen !== M.gen) return;
    const dd = await M.lireSalon();
    if (gen !== M.gen) return;
    if (dd && dd.status === "waiting") { M.score = 0; salon(); return; }
    if (dd && dd.settings) {  // l'hôte a pu changer
      M.estHote = dd.settings.host_id === FB.uid; btnSalonFin.classList.toggle("cache", !M.estHote);
      document.querySelectorAll(".ico-hote").forEach(e => { e.textContent = e.dataset.pid === dd.settings.host_id ? "(hôte)" : ""; });
    }
    if (dd && (dd.settings || {}).game_mode === "PIEGE") {  // dernier mot révélé après la fin : récapitulatif et score à jour
      majRecap(dd);
      const total = piegePoints(dd.piege_recap, FB.uid, Number((dd.settings || {}).essais || 8));
      if (total !== M.score) { M.score = total; FB.patch(`lobbies/${M.lobby}/players/${FB.uid}`, { score: total }); }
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
    const ouvert = [...document.querySelectorAll(".voile:not(.cache)")].pop();
    if (enAccueil && !ouvert) { history.back(); return; }  // sur l'accueil : le retour quitte vraiment la page
    armer();
    if (ouvert) { const d = ouvert.querySelector(".dlg-non") || ouvert.querySelector(".dlg-oui"); if (d) d.click(); else ouvert.classList.add("cache"); return; }  // une fenêtre ouverte : on la ferme d'abord
    const b = document.querySelector('button.icone[aria-label="Retour"], button.icone[aria-label="Quitter"]');
    const suite = () => { if (b) b.click(); else accueil(); };
    if (enJeu && !(b && b.dataset.dialogue)) { confirmer("Quitter la partie ?", "La partie en cours sera perdue.", "Quitter").then(ok => ok && suite()); return; }  // multijoueur : la fenêtre « Quitter la partie ? » s'en charge
    suite();
  });
}

/* ------------------------------------------------------------------ pas de zoom de la page (double appui, pincement)
   touch-action: manipulation (style.css) suffit sur Android et iOS récents ; ceci couvre les navigateurs qui l'ignorent. */
{
  let dernier = 0;
  document.addEventListener("touchend", e => {
    const t = Date.now(), cible = e.target;
    if (t - dernier < 350 && cible && !cible.closest("input, textarea, select, .touche")) { e.preventDefault(); cible.click && cible.click(); }  // 2e appui rapide : un clic, pas un zoom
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
  async charger() {  // vide le cache du jeu hors ligne puis recharge : la nouvelle version est téléchargée
    // 10.10 : on ne désinscrit plus le service worker : cela supprimait aussi l'abonnement aux notifications (plus jamais reçues, interrupteur désactivé au retour)
    try { const r = await navigator.serviceWorker?.getRegistration(); if (r) await Promise.race([r.update(), new Promise(f => setTimeout(f, 3000))]); } catch (e) {}
    try { for (const k of await caches.keys()) await caches.delete(k); } catch (e) {}
    sessionStorage.setItem("sw_recharge", "1"); location.replace(location.pathname + "?maj=" + Date.now());
  },
};
document.addEventListener("visibilitychange", () => { if (!document.hidden) MiseAJour.verifier(); });  // appli restée ouverte en arrière-plan

/* ------------------------------------------------------------------ démarrage */
chargerTheme();
{
  accueil();
  Compte.demarrer();  // compte : relit l'avancement plus récent enregistré depuis un autre appareil
  Amis.demarrer();  // 9.2 : amis (comptes seulement) : signe de vie, demandes, invitations
  setTimeout(() => Notifs.reparer(), 2500);  // 10.10 : abonnement aux notifications perdu → refait
  if (/[?&](ouvrir|salon)=/.test(location.search)) { const l = location.search; setTimeout(() => Notifs.ouvrir(l), 600); }  // 10.0 : ouvert depuis une notification
  if (/[?&](maj|ouvrir|salon)=/.test(location.search)) history.replaceState(null, "", location.pathname);  // adresse propre après une mise à jour
  MiseAJour.verifier();  // 9.5 : version obsolète → proposer de charger la nouvelle
}
