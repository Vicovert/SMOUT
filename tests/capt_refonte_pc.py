"""(outil) Captures PC de la refonte 10.0 (menu solo, multijoueur, créer un salon, salon, mot du jour déjà joué, statistiques, partie).
Usage : capt_refonte_pc.py <repo> <dossier de sortie>  (faux serveur sur 9000)"""
import sys, os, time, json, tempfile, datetime, urllib.request
repo, sortie = sys.argv[1], sys.argv[2]
os.environ["HOME"] = tempfile.mkdtemp(); os.chdir(repo); sys.path.insert(0, repo)
import requests
class Sess(requests.Session):
    def request(self, method, url, *a, **k):
        if "firebasedatabase.app" in url: url = "http://127.0.0.1:9000/" + url.split(".app/", 1)[1]
        elif "securetoken" in url: url = "http://127.0.0.1:9000/token"
        elif "identitytoolkit" in url: url = "http://127.0.0.1:9000/signup?op=" + url.split("accounts:")[1].split("?")[0]
        elif "workers.dev" in url: raise requests.ConnectionError("pas de serveur de notifications en test")
        return super().request(method, url, *a, **k)
requests.Session = Sess
import design; design.charger_polices()
import main as Mn, compte
B = "http://127.0.0.1:9000"; SV = {".sv": "timestamp"}
def put(chemin, u, data):
    r = urllib.request.Request(f"{B}/v7/{chemin}.json?auth=tok-{u}", method="PUT", data=json.dumps(data).encode()); urllib.request.urlopen(r).read()
def inscrire(): return json.loads(urllib.request.urlopen(urllib.request.Request(B + "/signup", method="POST", data=b"{}")).read())["localId"]
SEM = design.lundi_de(); ids = {}
for n, m, moy, tps, ser in [("ZEBULON", 7, 3.1, 64, 9), ("YANN", 6, 3.4, 88, 6), ("WALTER", 6, 3.8, 102, 12), ("EVA", 5, 3.2, 71, 4), ("JORIS", 5, 4.0, 125, 2), ("MAYA", 4, 3.5, 80, 3),
                            ("LEO", 4, 4.2, 140, 1), ("NINA", 3, 3.0, 55, 5), ("OSCAR", 3, 4.7, 160, 1), ("PAUL", 2, 3.5, 95, 2)]:
    u = inscrire(); ids[n] = u
    put(f"classements/hebdo/{SEM}/{u}", u, {"pseudo": n, "mots": m, "moyenne": moy, "temps": tps, "actuelle": ser, "maj": SV})
    put(f"profils/{u}", u, {"pseudo": n, "code": "", "vu": SV, "salon": "", "cree": 1790000000000})
auj = datetime.date.today().isoformat()
design.maj_config(pseudo="ALICE", theme="PLATEAU DE NUIT", last_mdj=auj, mdj_serie=4, mdj_dernier_gagne=auj,
                  mdj_resultat={"d": auj, "v": True, "e": 3, "max": 7, "t": 102, "partage": "SMOUT", "lignes": [["MAISON", "maabaa"], ["MOUTON", "bambam"], ["MELONS", "bbbbbb"]]},
                  stats={"historique": [{"d": auj, "g": "mdj", "m": "MELONS", "v": True, "e": 3, "s": 0}], "mdj": {"parties": 9, "victoires": 9, "repartition": {"3": 4, "4": 5}, "serie": 4, "meilleure_serie": 7, "meilleur_score": 0},
                         "solo": {"parties": 5, "victoires": 3, "repartition": {"4": 2, "5": 1}, "serie": 1, "meilleure_serie": 2, "meilleur_score": 900},
                         "mdj_sem": {"sem": SEM, "parties": 2, "mots": 2, "essais_total": 7, "temps_total": 190, "temps_nb": 2}})
compte.creer(f"alice{int(time.time())}@test.fr", "secret1")
app = Mn.MenuPrincipal()
def pump(t):
    end = time.time() + t
    while time.time() < end: app.update(); time.sleep(0.01)
def capt(nom): pump(1.2); os.system(f"import -window root {sortie}/pc-{nom}.png 2>/dev/null")
app.geometry("1280x900+0+0"); pump(1); app.apply_theme("PLATEAU DE NUIT", save=False)
app.ouvrir_menu_solo(); capt("menu-solo")
app.ouvrir_stats(); capt("stats")
app.ouvrir_solo(True); pump(1.5); capt("mdj-deja-joue")
w = app.container.winfo_children()[0]
try:
    b = [x for x in w.jeu.winfo_children()]
except Exception: pass
design.maj_config(last_mdj=""); app.ouvrir_solo(False); capt("partie")
app.ouvrir_multi(); m = app._multi; capt("multi")
m.show_frame("PageHostSetup"); capt("creer"); m.frames["PageHostSetup"].set_vis(False); m.frames["PageHostSetup"].inter.basculer(); capt("creer-prive")
m.frames["PageAccueil"].champ_pseudo.set("ALICE"); m.assurer_connexion(); m.settings_config.update({"password": "", "visible": True})
m.is_host, m.lobby_code = True, ""; m.show_frame("PageLobby"); pump(2.5)
code = m.lobby_code
put(f"lobbies/{code}/players/{ids['ZEBULON']}", ids["ZEBULON"], {"name": "ZEBULON", "score": 0, "last_seen": SV}); pump(3); capt("salon-2j")
app.destroy()
