"""(outil) Captures RÉELLES du classement hebdomadaire sur l'appli PC (faux serveur), pour validation. Usage : capt_hebdo_pc.py <repo> <dossier de sortie> [thème]"""
import sys, os, time, json, tempfile, datetime, urllib.request
repo, sortie = sys.argv[1], sys.argv[2]; theme = sys.argv[3] if len(sys.argv) > 3 else "PLATEAU DE NUIT"
os.environ["HOME"] = tempfile.mkdtemp(); os.chdir(repo); sys.path.insert(0, repo)
import requests
class Sess(requests.Session):
    def request(self, method, url, *a, **k):
        if "firebasedatabase.app" in url: url = "http://127.0.0.1:9000/" + url.split(".app/", 1)[1]
        elif "securetoken" in url: url = "http://127.0.0.1:9000/token"
        elif "identitytoolkit" in url: url = "http://127.0.0.1:9000/signup?op=" + url.split("accounts:")[1].split("?")[0]
        return super().request(method, url, *a, **k)
requests.Session = Sess
import tkinter as tk, design; design.charger_polices()
import main as Mn, classements, compte
B = "http://127.0.0.1:9000"; SV = {".sv": "timestamp"}
def put(chemin, u, data):
    r = urllib.request.Request(f"{B}/v7/{chemin}.json?auth=tok-{u}", method="PUT", data=json.dumps(data).encode()); urllib.request.urlopen(r).read()
def inscrire(): return json.loads(urllib.request.urlopen(urllib.request.Request(B + "/signup", method="POST", data=b"{}")).read())["localId"]
SEM = design.lundi_de(); lundi = lambda n: (datetime.date.fromisoformat(SEM) - datetime.timedelta(days=7 * n)).isoformat()
ids = {}
for n, m, moy, tps, ser, prec, gagnees in [("ZEBULON", 6, 3.3, 72, 6, 6, 2), ("YANN", 6, 3.8, 96, 3, 7, 4), ("WALTER", 5, 2.5, 48, 12, 5, 1), ("EVA", 5, 3.2, 65, 4, 6, 0), ("JORIS", 3, 4, 125, 2, 5, 0), ("MAYA", 2, 3.5, 80, 1, 4, 0), ("LEO", 1, 4, 140, 1, 3, 0)]:
    u = inscrire(); ids[n] = u
    put(f"classements/hebdo/{lundi(0)}/{u}", u, {"pseudo": n, "mots": m, "moyenne": moy, "temps": tps, "actuelle": ser, "maj": SV})
    put(f"classements/hebdo/{lundi(1)}/{u}", u, {"pseudo": n, "mots": prec, "moyenne": 3.4, "actuelle": ser, "maj": SV})
    put(f"classements/mdj/{u}", u, {"pseudo": n, "meilleure": 15, "actuelle": ser, "trouves": 40 + m * 7, "maj": SV})
    put(f"profils/{u}", u, {"pseudo": n, "code": "", "vu": SV, "salon": "", "cree": 1790000000000})
    for k in range(gagnees):
        sem = lundi(2 + k + (0 if n == "YANN" else 4 if n == "ZEBULON" else 8))
        put(f"classements/hebdo/{sem}/{u}", u, {"pseudo": n, "mots": 7, "moyenne": 2.9, "actuelle": 5, "maj": SV}); put(f"podiums/{sem}", u, {"nb": 5, "p1": {"uid": u, "pseudo": n, "mots": 7}})
auj = datetime.date.today().isoformat()
design.maj_config(pseudo="ALICE", last_mdj=auj, mdj_serie=4, mdj_dernier_gagne=auj, theme=theme,
                  stats={"historique": [{"d": auj, "g": "mdj", "m": "MAISON", "v": True, "e": 3, "s": 0}], "mdj": {"parties": 12, "victoires": 11, "repartition": {"3": 4, "4": 7}, "serie": 4, "meilleure_serie": 7, "meilleur_score": 0, "temps_total": 918, "temps_nb": 9},
                         "mdj_sem": {"sem": SEM, "parties": 5, "mots": 4, "essais_total": 18, "temps_total": 408, "temps_nb": 4}, "marathon": {"parties": 3, "record": 12, "record_score": 0, "mots": 30, "meilleur_points": 1234}})
compte.creer(f"alice{int(time.time())}@test.fr", "secret1")
put(f"classements/hebdo/{lundi(1)}/{compte.auth().uid}", compte.auth().uid, {"pseudo": "ALICE", "mots": 3, "moyenne": 3.5, "actuelle": 1, "maj": SV})
app = Mn.MenuPrincipal()
def pump(t):
    end = time.time() + t
    while time.time() < end: app.update(); time.sleep(0.01)
app.geometry("1280x900+0+0"); pump(1); app.apply_theme(theme, save=False); app.creer_menu_accueil(); pump(4)
os.system(f"import -window root {sortie}/pc_accueil.png 2>/dev/null")
f = classements.fiche_joueur(app, ids["YANN"]); pump(1.5)
os.system(f"import -window root {sortie}/pc_fiche.png 2>/dev/null"); app.destroy()
