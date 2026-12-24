"""Construit la version web dans le dossier donné (par défaut _site) : pages, thèmes et version (donnees_jeu.py)."""
import ast, json, os, shutil, subprocess, sys, tempfile

RACINE = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))

def valeur_ast(fichier, nom):
    arbre = ast.parse(open(os.path.join(RACINE, fichier), encoding="utf-8").read())
    for n in arbre.body:
        if isinstance(n, ast.Assign) and any(getattr(t, "id", None) == nom for t in n.targets):
            return ast.literal_eval(n.value)
    raise KeyError(nom)

def trouver_socle():
    """Dossier du socle commun (Vicovert/SOCLE_JEUX) : $SOCLE_DIR, sinon un clone léger au commit de socle.lock."""
    d = os.environ.get("SOCLE_DIR")
    if d: return os.path.abspath(d)
    verrou = json.load(open(os.path.join(RACINE, "socle.lock"), encoding="utf-8"))
    d = tempfile.mkdtemp(prefix="socle_jeux_")
    subprocess.run(["git", "init", "-q", d], check=True)
    subprocess.run(["git", "-C", d, "fetch", "-q", "--depth", "1", "https://github.com/Vicovert/SOCLE_JEUX", verrou["commit"]], check=True)
    subprocess.run(["git", "-C", d, "checkout", "-q", "FETCH_HEAD"], check=True)
    return d

def construire(sortie):
    os.makedirs(sortie, exist_ok=True)
    shutil.copytree(os.path.join(RACINE, "web"), sortie, dirs_exist_ok=True)
    os.makedirs(os.path.join(sortie, "fichiers", "polices"), exist_ok=True)
    for f in ("mots_trouver.txt", "banque_mots.txt"):
        shutil.copy2(os.path.join(RACINE, "fichiers", f), os.path.join(sortie, "fichiers", f))
    for f in os.listdir(os.path.join(RACINE, "fichiers", "polices")):
        shutil.copy2(os.path.join(RACINE, "fichiers", "polices", f), os.path.join(sortie, "fichiers", "polices", f))
    for f in ("logo.ico", "logo.png"):
        p = os.path.join(RACINE, "fichiers", f)
        if os.path.exists(p): shutil.copy2(p, os.path.join(sortie, "fichiers", f))
    # 11.7 : copie du socle commun (socle.js seulement : le jeu garde ses styles et ses polices jusqu'à l'étape « compte »)
    tmp = tempfile.mkdtemp(prefix="socle_site_")
    subprocess.run([sys.executable, os.path.join(trouver_socle(), "outils", "construire.py"), tmp], check=True, stdout=subprocess.DEVNULL)
    os.makedirs(os.path.join(sortie, "socle"), exist_ok=True)
    for f in ("socle.js", "VERSION"): shutil.copy2(os.path.join(tmp, f), os.path.join(sortie, "socle", f))
    shutil.rmtree(tmp, ignore_errors=True)
    donnees = {
        "version": valeur_ast("donnees_jeu.py", "VERSION_APP"),
        "url_web": valeur_ast("donnees_jeu.py", "URL_WEB"),
        "themes": valeur_ast("donnees_jeu.py", "THEMES"),
        "categories": valeur_ast("donnees_jeu.py", "THEMES_CAT_LIB"),
        "ordre_categories": valeur_ast("donnees_jeu.py", "ORDRE_CATEGORIES"),
        "noms_themes": valeur_ast("donnees_jeu.py", "NOMS_THEMES"),
        "theme_defaut": valeur_ast("donnees_jeu.py", "THEME_PAR_DEFAUT"),
    }
    with open(os.path.join(sortie, "donnees.js"), "w", encoding="utf-8") as f:
        f.write("// Généré automatiquement depuis donnees_jeu.py (outils/export_web.py) : ne pas modifier à la main.\n")
        f.write("window.SMOUT_DONNEES = " + json.dumps(donnees, ensure_ascii=False) + ";\n")
    open(os.path.join(sortie, ".nojekyll"), "w").close()
    # 9.5 : dernière version publiée, lue par le jeu (jamais en cache) pour proposer la mise à jour
    with open(os.path.join(sortie, "version.json"), "w", encoding="utf-8") as f: json.dump({"version": donnees["version"]}, f)
    # 9.5 : fichiers appelés avec la version, pour qu'un rechargement prenne bien les nouveaux (pas l'ancien cache du navigateur)
    ip = os.path.join(sortie, "index.html"); html = open(ip, encoding="utf-8").read()
    for f in ("style.css", "donnees.js", "smout.js", "socle/socle.js"): html = html.replace(f'"{f}"', f'"{f}?v={donnees["version"]}"')
    open(ip, "w", encoding="utf-8").write(html)
    # Service worker (jeu installable et solo hors ligne) : liste des fichiers + empreinte du contenu pour forcer la mise à jour
    import hashlib
    fichiers, empreinte = [], hashlib.sha256()
    for d, _, fs in sorted(os.walk(sortie)):
        for f in sorted(fs):
            chemin = os.path.relpath(os.path.join(d, f), sortie).replace(os.sep, "/")
            if chemin in ("sw.js", ".nojekyll", "version.json") or chemin.endswith((".ico", ".txt")) and "LICENCE" in chemin: continue
            fichiers.append(chemin); empreinte.update(chemin.encode()); empreinte.update(open(os.path.join(d, f), "rb").read())
    cache = f"smout-{donnees['version']}-{empreinte.hexdigest()[:10]}"
    with open(os.path.join(sortie, "sw.js"), "w", encoding="utf-8") as f:
        f.write(SW.replace("__CACHE__", cache).replace("__VERSION__", donnees["version"]).replace("__FICHIERS__", json.dumps(["./"] + [x for x in fichiers if x != "index.html"])))
    print("Version web construite dans", sortie, "- version", donnees["version"], "-", len(donnees["themes"]), "thèmes")

SW = """// Généré par outils/export_web.py : met le jeu en cache pour qu'il s'ouvre sans connexion (le multijoueur, lui, a besoin d'internet).
const CACHE = "__CACHE__", VERSION = "__VERSION__";
const FICHIERS = __FICHIERS__;
// 11.28 : « reload » : fichiers pris sur le site, jamais dans ceux que le navigateur garde 10 min (GitHub Pages) : la nouvelle version se remplissait avec l'ancien code, et y restait
self.addEventListener("install", e => { e.waitUntil(caches.open(CACHE).then(c => c.addAll(FICHIERS.map(f => new Request(f, { cache: "reload" })))).then(() => self.skipWaiting())); });
self.addEventListener("message", e => { if (e.data === "relais") self.skipWaiting(); });
// 11.27 : seulement les anciens caches de SMOUT (tous étaient effacés, y compris ceux de RÉMOMY, à la même adresse)
self.addEventListener("activate", e => { e.waitUntil(caches.keys().then(k => Promise.all(k.filter(n => n.startsWith("smout-") && n !== CACHE).map(n => caches.delete(n)))).then(() => self.clients.claim())); });
const garder = (cle, r) => { if (r.ok) { const c = r.clone(); caches.open(CACHE).then(x => x.put(cle, c)).catch(() => {}); } return r; };
self.addEventListener("fetch", e => {
  const u = new URL(e.request.url);
  if (e.request.method !== "GET" || u.origin !== location.origin || u.pathname.endsWith("/version.json")) return;  // Firebase, connexion et numéro de version : toujours en ligne
  const garde = (q = e.request) => caches.match(q, { ignoreSearch: true, cacheName: CACHE });
  // pages : réseau d'abord (dernière version), cache si hors ligne ou site en panne ; gardée seulement si elle est de cette version (11.28 : hors ligne, une page neuve s'ouvrait avec l'ancien code)
  if (e.request.mode === "navigate") return e.respondWith(fetch(u.href, { cache: "no-cache" }).then(r => {
    if (r.status >= 500) return garde("./").then(c => c || r);
    if (r.ok) e.waitUntil(r.clone().text().then(t => t.includes(`smout.js?v=${VERSION}"`) && caches.open(CACHE).then(x => x.put("./", new Response(t, { headers: r.headers })))).catch(() => {}));
    return r;
  }).catch(() => garde("./")));
  // fichiers : cache d'abord, sauf ceux d'une autre version (?v=…), demandés par une page plus récente que ce cache : pris sur le site (11.28 : la nouvelle page recevait l'ancien code)
  const v = u.searchParams.get("v"); if (v && v !== VERSION) return e.respondWith(fetch(e.request).catch(() => garde()));
  // 11.27 : un fichier absent du cache y est rangé dès qu'il est relu (cache effacé par une mise à jour, un autre jeu ou le navigateur : le jeu ne s'ouvrait plus hors ligne)
  e.respondWith(garde().then(r => r || fetch(e.request).then(r => garder(e.request, r))));
});
// 10.0 : vraies notifications (envoyées par le serveur serveur/notifs) : affichées même appli fermée
self.addEventListener("push", e => {
  let d = {}; try { d = e.data ? e.data.json() : {}; } catch (x) {}
  e.waitUntil(self.registration.showNotification(d.titre || "SMOUT", { body: d.texte || "", icon: "icones/icone-192.png", badge: "icones/badge-96.png",
    tag: d.etiquette || "smout", renotify: true, data: { lien: d.lien || "" } }));
});
self.addEventListener("notificationclick", e => {
  e.notification.close(); const lien = (e.notification.data || {}).lien || "";
  e.waitUntil(self.clients.matchAll({ type: "window", includeUncontrolled: true }).then(l => {
    const c = l.find(x => x.url.startsWith(self.registration.scope));
    if (c) { c.postMessage({ smout: "ouvrir", lien }); return c.focus(); }  // jeu déjà ouvert : il ouvre la bonne page
    return self.clients.openWindow(self.registration.scope + lien);
  }));
});
"""

if __name__ == "__main__":
    construire(sys.argv[1] if len(sys.argv) > 1 else os.path.join(RACINE, "_site"))
