"""9.4 côté PC (Tk sous Xvfb, faux serveur) : classements (accueil, menu Solo, marathon en direct) et fiche joueur.
Usage : test_classements_pc.py <repo>"""
import sys, os, time, json, tempfile, urllib.request
repo = sys.argv[1]; os.environ["HOME"] = tempfile.mkdtemp(); os.chdir(repo); sys.path.insert(0, repo)
import requests
class Sess(requests.Session):
    def request(self, method, url, *a, **k):
        if "firebasedatabase.app" in url: url = "http://127.0.0.1:9000/" + url.split(".app/", 1)[1]
        elif "securetoken" in url: url = "http://127.0.0.1:9000/token"
        elif "identitytoolkit" in url: url = "http://127.0.0.1:9000/signup?op=" + url.split("accounts:")[1].split("?")[0]
        return super().request(method, url, *a, **k)
requests.Session = Sess
import tkinter as tk, design; design.charger_polices()
import main as Mn, classements, compte, amis
res = []
def ok(nom, c, info=""): res.append(bool(c)); print(("OK    " if c else "ÉCHEC ") + nom + (f"  — {info}" if info and not c else ""), flush=True)
B = "http://127.0.0.1:9000"; SV = {".sv": "timestamp"}
def req(m, chemin, uid, corps=None):
    r = urllib.request.Request(f"{B}/{chemin}.json?auth=tok-{uid}", method=m, data=json.dumps(corps).encode() if corps is not None else None)
    try: return urllib.request.urlopen(r).status
    except urllib.error.HTTPError as e: return e.code
def db(): return json.loads(urllib.request.urlopen(B + "/__admin.json").read() or b"null") or {}
def inscrire(): return json.loads(urllib.request.urlopen(urllib.request.Request(B + "/signup", method="POST", data=b"{}")).read())["localId"]
uz = inscrire(); SEM = design.lundi_de(); SEMP = design.lundi_precedent(SEM)
req("PUT", f"v7/classements/hebdo/{SEM}/{uz}", uz, {"pseudo": "ZEBULON", "mots": 6, "moyenne": 4, "temps": 90, "actuelle": 3, "maj": SV})
req("PUT", f"v7/classements/hebdo/{SEMP}/{uz}", uz, {"pseudo": "ZEBULON", "mots": 7, "moyenne": 3, "actuelle": 3, "maj": SV})
req("PUT", f"v7/classements/marathon/{uz}", uz, {"pseudo": "ZEBULON", "record": 58, "score": 58000, "maj": SV}); req("PUT", f"v7/classements/mdj/{uz}", uz, {"pseudo": "ZEBULON", "meilleure": 40, "trouves": 55, "maj": SV})
req("PUT", f"v7/profils/{uz}", uz, {"pseudo": "ZEBULON", "code": "", "vu": SV, "salon": "", "cree": 1790000000000})
design.maj_config(pseudo="ZOE", stats={"mdj": {"parties": 9, "victoires": 9, "repartition": {}, "serie": 0, "meilleure_serie": 6, "meilleur_score": 0, "temps_total": 918, "temps_nb": 9}, "mdj_sem": {"sem": design.lundi_de(), "parties": 5, "mots": 4, "essais_total": 18, "temps_total": 408, "temps_nb": 4}, "marathon": {"parties": 2, "record": 11, "record_score": 0, "mots": 20, "meilleur_points": 11000}})
ok("compte créé", compte.creer(f"zoe{int(time.time())}@test.fr", "secret1") is None)
classements.pousser(); moi = compte.auth().uid; d = db()["v7"]["classements"]
ok("envoyé à la base (mot du jour 6, 9 trouvés, marathon 11)", d["mdj"][moi]["meilleure"] == 6 and d["mdj"][moi].get("trouves") == 9 and d["marathon"][moi]["record"] == 11 and d["marathon"][moi].get("score") == 11000)
ok("9.24 : temps moyen envoyé à la base (102 s) et relu", d["mdj"][moi].get("temps") == 102 and next(e for e in classements.lire("mdj") if e["uid"] == moi)["temps"] == 102 and classements.texte_temps(102) == "1:42" and classements.texte_temps(None) == "–")
h = db()["v7"]["classements"]["hebdo"][SEM][moi]
ok("9.25 : ma ligne de la semaine envoyée (4 mots, moyenne 3,6, temps 102 s)", h["mots"] == 4 and h["moyenne"] == 3.6 and h["temps"] == 102, h)
lh = classements.lire_hebdo(SEM)
ok("9.25 : classement de la semaine trié (Zebulon 6 mots devant Zoé 4)", [e["pseudo"] for e in lh][:2] == ["ZEBULON", "ZOE"], [e["pseudo"] for e in lh])
_a = {"mdj_sem": {"mots": 2, "temps_nb": 0, "temps_total": 0}, "mdj": {"temps_nb": 2, "temps_total": 180}}; _r1 = design.rattraper_temps(_a); _r2 = design.rattraper_temps(_a)
_b = {"mdj_sem": {"mots": 2, "temps_nb": 0, "temps_total": 0}, "mdj": {"temps_nb": 3, "temps_total": 270}}; design.rattraper_temps(_b)
_c = {"mdj_sem": {"mots": 2, "temps_nb": 1, "temps_total": 60}, "mdj": {"temps_nb": 2, "temps_total": 180}}; design.rattraper_temps(_c)
ok("9.26 : temps déjà enregistrés (depuis la 9.24) rattrapés une seule fois dans la semaine", _r1 and not _r2 and (_a["mdj_sem"]["temps_nb"], _a["mdj_sem"]["temps_total"]) == (2, 180) and (_b["mdj_sem"]["temps_nb"], _b["mdj_sem"]["temps_total"]) == (2, 180) and (_c["mdj_sem"]["temps_nb"], _c["mdj_sem"]["temps_total"]) == (2, 150))
sp = classements.semaine_precedente()
ok("9.25 : semaine dernière : Zebulon 1er ; le podium est enregistré une seule fois", sp and sp["liste"][0]["pseudo"] == "ZEBULON" and db()["v7"]["podiums"][SEMP]["p1"]["pseudo"] == "ZEBULON", sp)
ok("9.25 : Zebulon a 1 première place", classements.premieres().get(uz) == 1, classements.premieres())
l = classements.lire("marathon")
ok("lecture triée", [e["valeur"] for e in l] == sorted([e["valeur"] for e in l], reverse=True) and l[0]["valeur"] >= 58)
app = Mn.MenuPrincipal()
def pump(t):
    end = time.time() + t
    while time.time() < end: app.update(); time.sleep(0.01)
def attendre(c, t=15):
    end = time.time() + t
    while time.time() < end:
        pump(0.1)
        try:
            if c(): return True
        except Exception: pass
    return False
app.geometry("1200x840+0+0"); pump(1); app.creer_menu_accueil(); pump(0.5)  # le classement sur le côté demande ≥ 1180 px
def nb_lignes(p):  # 9.8 : lignes dans la zone qui défile
    z = [w for w in p.corps.winfo_children() if isinstance(w, design.Defilant)]
    return len(z[0].interieur.winfo_children()) if z else 0
def pan(racine):  # panneaux de classement, à toute profondeur
    l = []
    for w in racine.winfo_children(): l += [w] if isinstance(w, classements.PanneauClassement) else pan(w)
    return l
page = app.container.winfo_children()[0]
ok("accueil : classement du mot du jour à droite", attendre(lambda: pan(page) and pan(page)[0].fait.is_set() and nb_lignes(pan(page)[0]) >= 2))
app.ouvrir_menu_solo(); pump(0.5); ms = app.container.winfo_children()[0]
ok("menu Solo : classement du marathon", attendre(lambda: pan(ms) and pan(ms)[0].fait.is_set() and nb_lignes(pan(ms)[0]) >= 2))
app.ouvrir_marathon(); pump(1); ps = app.container.winfo_children()[0]
ok("marathon : classement en direct", attendre(lambda: pan(ps) and pan(ps)[0].fait.is_set() and "dépasser" in pan(ps)[0].note.cget("text"), 15), pan(ps)[0].note.cget("text") if pan(ps) else "")
f = classements.fiche_joueur(app, uz); pump(0.5)
def tous(w): return [w] + [x for c in w.winfo_children() for x in tous(c)]
txt = " ".join(w.cget("text") for w in tous(f.interieur) if isinstance(w, tk.Label))  # (9.12 : le pseudo est dans une ligne avec la pastille 🔥)
ok("fiche joueur : pseudo et ancienneté", "Zebulon" in txt and "Joueur depuis" in txt, txt)
import re as _re; sans = _re.sub(r"[\s\u200a]", "", txt.upper())  # les intitulés sont espacés (fines espaces)
ok("9.25 : fiche : « Total de mots du jour trouvés », « Premières places 🏆 1 », plus de « Moyenne »", "TOTALDEMOTSDUJOURTROUVÉS" in sans and "PREMIÈRESPLACES" in sans and "🏆1" in sans and "MOYENNE" not in sans, (sans[-120:], "TOTALDEMOTSDUJOURTROUVÉS" in sans, "PREMIÈRESPLACES" in sans, "🏆1" in sans))
f.destroy() if hasattr(f, "destroy") else None
app.creer_menu_accueil(); pump(0.5); page = app.container.winfo_children()[0]
ok("9.25 : accueil : bloc « Semaine dernière » (podium, « Toi ») avant les intitulés de colonnes", attendre(lambda: pan(page) and pan(page)[0].fait.is_set() and getattr(pan(page)[0], "prec", None) and len(pan(page)[0].zone_prec.winfo_children()) > 0), "")
tp = " ".join(w.cget("text") for w in tous(pan(page)[0].zone_prec) if isinstance(w, tk.Label))
ok("9.25 : colonne « Sem. dernière » : Zebulon 1er la semaine dernière", getattr(pan(page)[0], "prec_de", {}).get(uz) == 1, getattr(pan(page)[0], "prec_de", None))
ok("9.25 : le bloc montre le podium, sans date", "Semaine dernière" in tp and "Zebulon" in tp and not any(c.isdigit() for c in tp.replace("Toi", "")), tp)
print(f"{sum(res)}/{len(res)} conformes"); app.destroy()
