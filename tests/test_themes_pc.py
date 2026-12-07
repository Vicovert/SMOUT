"""Lisibilité des 40 thèmes côté PC (Tk sous Xvfb, faux serveur) : sur chaque page, tout texte (étiquettes et textes dessinés sur les canevas)
doit se détacher de son fond réel (rapport de contraste WCAG ; moins de 3:1 = texte caché, ÉCHEC ; entre 3 et 4,5 = faible, signalé).
Usage : test_themes_pc.py <repo> [thème ...]   (sans thème : les 40)"""
import sys, os, time, json, tempfile, urllib.request, collections
repo = sys.argv[1]; os.environ["HOME"] = tempfile.mkdtemp(); os.chdir(repo); sys.path.insert(0, repo)
import requests
class Sess(requests.Session):
    def request(self, method, url, *a, **k):
        if "firebasedatabase.app" in url: url = "http://127.0.0.1:9000/" + url.split(".app/", 1)[1]
        elif "securetoken" in url: url = "http://127.0.0.1:9000/token"
        elif "identitytoolkit" in url: url = "http://127.0.0.1:9000/signup"
        return super().request(method, url, *a, **k)
requests.Session = Sess
import tkinter as tk, design; design.charger_polices()
import main as Mn, page_multi as pm
SEUIL, FAIBLE = 3.0, 4.5
import signal, threading, faulthandler
def _delai(*_): raise TimeoutError("page bloquée plus de 45 s")
signal.signal(signal.SIGALRM, _delai)  # une page qui se bloque devient une erreur nommée, pas un job qui n'en finit pas
Mn.MDJ_SANS_COMPTE = True  # 10.1 : pages du mot du jour mesurées sans compte
app = Mn.MenuPrincipal()
def pump(t):
    end = time.time() + t
    while time.time() < end: app.update(); time.sleep(0.01)
def hexa(w, c):
    try:
        r, g, b = w.winfo_rgb(c); return "#%02x%02x%02x" % (r // 257, g // 257, b // 257)
    except Exception: return None
def visible(w):
    try: return w.winfo_viewable() and w.winfo_width() > 1 and w.winfo_height() > 1
    except Exception: return False
def chemin(w):
    t = []
    while w is not None and len(t) < 3:
        t.insert(0, w.winfo_class() if not type(w).__name__ else type(w).__name__); w = w.master
        if isinstance(w, tk.Tk): break
    return " > ".join(t)
def mesurer(racine):
    out, vus = [], set()
    def noter(w, texte, fg, bg):
        fg, bg = hexa(w, fg), hexa(w, bg)
        if not fg or not bg or not str(texte).strip(): return
        r = design.rapport(fg, bg); cle = (chemin(w), str(texte))
        if cle in vus: return
        vus.add(cle); out.append((chemin(w), str(texte).strip()[:36], round(r, 2), fg, bg))
    def parcourir(w):
        if not visible(w): return
        if isinstance(w, (tk.Label, tk.Button)) and w.cget("text"):
            noter(w, w.cget("text"), w.cget("fg"), w.cget("bg"))
        elif isinstance(w, (tk.Entry,)):
            noter(w, w.get() or "·", w.cget("fg"), w.cget("bg"))
        elif isinstance(w, tk.Canvas):
            ids = w.find_all()
            for i in ids:
                if w.type(i) != "text" or w.itemcget(i, "state") == "hidden": continue
                txt = w.itemcget(i, "text")
                if not txt.strip(): continue
                bb = w.bbox(i)
                if not bb: continue
                x1, y1, x2, y2 = bb; pire = None
                if y2 < 0: continue  # texte hors du canevas (mesure de largeur, jamais affiché)
                for px, py in ((x1 + 2, (y1 + y2) / 2), ((x1 + x2) / 2, (y1 + y2) / 2), (x2 - 2, (y1 + y2) / 2)):  # un dégradé : on mesure au pire endroit
                    bg = w.cget("bg")
                    for j in w.find_overlapping(px, py, px + 1, py + 1):
                        if j != i and w.type(j) in ("polygon", "rectangle", "oval") and w.itemcget(j, "fill") and ids.index(j) < ids.index(i): bg = w.itemcget(j, "fill")
                    fgx, bgx = hexa(w, w.itemcget(i, "fill")), hexa(w, bg)
                    if fgx and bgx:
                        r = design.rapport(fgx, bgx)
                        if pire is None or r < pire[0]: pire = (r, bg)
                if pire: noter(w, txt, w.itemcget(i, "fill"), pire[1])
        for c in w.winfo_children(): parcourir(c)
    parcourir(racine); return out
res, problemes, faibles = [], collections.defaultdict(list), collections.defaultdict(list)
pk, pn = [int(x) for x in os.environ.get("THEMES_PART", "0/1").split("/")]  # THEMES_PART=k/n : un thème sur n (répartition entre jobs)
noms = sys.argv[2:] or [n for i, n in enumerate(n for n in Mn.THEMES if Mn.THEMES[n].get("type") != "PERSO") if i % pn == pk]
def salon_multi(nom):
    """Salon multijoueur (faux serveur) : on y est hôte ; la page demandée est affichée."""
    app.ouvrir_multi(); m = app._multi
    m.frames["PageAccueil"].champ_pseudo.set("ALICE"); m.assurer_connexion(); m.settings_config.update({"password": "", "visible": True})
    m.is_host, m.lobby_code = True, ""; m.show_frame("PageLobby"); pump(1.5)
    if nom == "PageJeu": m.frames["PageLobby"].lancer(); pump(2)
    elif nom == "PageScoreFinal": m.show_frame("PageScoreFinal"); pump(0.5)

RESUME = {"d": "2026-12-05", "g": "marathon", "m": "CITRON", "v": True, "e": 1, "s": 1530, "t": 106, "w": [{"m": "GIRAFE", "v": True, "e": 2, "s": 1530, "t": 41, "l": [["GAMINE", "bmaama"], ["GIRAFE", "bbbbbb"]], "tl": [22, 19]}, {"m": "CITRON", "v": False, "e": 2, "s": 0, "t": 65, "l": [["CANTON", "bamabb"], ["CARTON", "bambbb"]], "tl": [15, 12]}]}


def pages():
    return [("accueil", lambda: app.creer_menu_accueil()), ("solo (menu)", lambda: app.ouvrir_menu_solo()), ("statistiques", lambda: app.ouvrir_stats()),
            ("paramètres", lambda: app.ouvrir_parametres()), ("réglages", lambda: app.ouvrir_reglages()), ("thèmes", lambda: app.show_skins()), ("solo : partie", lambda: app.ouvrir_solo()), ("marathon : partie", lambda: app.ouvrir_marathon()),
            ("multi (accueil)", lambda: app.ouvrir_multi()), ("multi : rejoindre", lambda: (app.ouvrir_multi(), app._multi.show_frame("PageRejoindre"))),
            ("multi : créer un salon", lambda: (app.ouvrir_multi(), app._multi.show_frame("PageHostSetup"))),
            ("mot du jour : déjà joué", lambda: (design.maj_config(last_mdj=__import__("datetime").date.today().isoformat()), app.ouvrir_solo(True))),
            ("mot du jour : partie", lambda: (design.maj_config(last_mdj=""), app.ouvrir_solo(True))),
            ("solo : fin de partie", lambda: (app.ouvrir_solo(False), pump(0.5), app.container.winfo_children()[0].jeu.gestion_fin("PERDU"))),
            ("marathon : fin de partie", lambda: (app.ouvrir_marathon(), pump(0.5), app.container.winfo_children()[0].jeu.gestion_fin("PERDU"))),
            ("solo : mot inconnu", lambda: (app.ouvrir_solo(False), pump(0.5), app.container.winfo_children()[0].jeu.message("Mot inconnu"))),
            ("multi : salon", lambda: salon_multi("PageLobby")), ("multi : partie", lambda: salon_multi("PageJeu")), ("multi : scores finaux", lambda: salon_multi("PageScoreFinal")),
            ("statistiques : résumé d'une partie", lambda: (app.ouvrir_stats(), pump(0.3), __import__("page_solo").resume_partie(app.container, RESUME))),  # 10.9
            ("profil", lambda: (app.creer_menu_accueil(), app.panneau_profil("profil"))), ("amis", lambda: (app.creer_menu_accueil(), app.panneau_profil("amis")))]
def _bloque(nom, theme):
    """10.13 : une page qui ne répond plus (blocage dans Tk, où l'alarme Python ne passe pas) : on écrit où ça bloque et la pile, puis on s'arrête
    tout de suite (le banc relance ; avant, le job attendait 10 min puis finissait « OK » sans résultat)."""
    print(f"\n  [BLOQUÉ : {nom} / {theme} : plus de réponse depuis {DELAI_PAGE} s]", flush=True); faulthandler.dump_traceback(all_threads=True); sys.stdout.flush(); os._exit(3)
DELAI_PAGE = int(os.environ.get("SMOUT_DELAI_PAGE", "75"))
pump(0.6); nb = 0
for n in noms:
    app.apply_theme(n, save=False); pump(0.2)
    for nom, prep in pages():
        try:
            garde = threading.Timer(DELAI_PAGE, _bloque, (nom, n)); garde.daemon = True; garde.start()
            signal.alarm(45); t0 = time.time(); prep(); pump(0.7); nb += 1; signal.alarm(0); garde.cancel()
            if time.time() - t0 > 6: print(f"  [lent : {nom} / {n} : {time.time() - t0:.1f} s]", flush=True)
            for el, txt, r, fg, bg in mesurer(app):
                if r < SEUIL: problemes[f"{nom} · {el} · « {txt} »"].append((n, r, fg, bg))
                elif r < FAIBLE: faibles[f"{nom} · {el} · « {txt} »"].append((n, r))
        except BaseException as e:
            signal.alarm(0); garde.cancel(); problemes[f"{nom} : erreur {type(e).__name__} {str(e)[:80]}"].append((n, 0, "", ""))
            print(f"  [ERREUR : {nom} / {n} : {type(e).__name__}]", flush=True)
    print(n, end=" ", flush=True)
print(f"\n=== {len(noms)} thèmes · {nb} pages mesurées")
print(f"=== TEXTES CACHÉS (contraste < {SEUIL}:1) : {len(problemes)} éléments")
for k, v in sorted(problemes.items(), key=lambda x: -len(x[1])): print(f"ÉCHEC {k}\n        {len(v)} thème(s) : " + " ; ".join(f"{t} {r} ({f} sur {b})" for t, r, f, b in v[:10]))
print(f"=== FAIBLES (entre {SEUIL} et {FAIBLE}:1) : {len(faibles)} éléments (info)")
print("RÉSULTAT : " + ("ÉCHEC" if problemes else "0 texte caché"))
sys.exit(1 if problemes else 0)
