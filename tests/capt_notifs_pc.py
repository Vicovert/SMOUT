"""(outil) Capture de la page Paramètres de l'appli PC avec la section Notifications (10.0). Usage : capt_notifs_pc.py <repo> <dossier de sortie>"""
import sys, os, time, tempfile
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
design.maj_config(pseudo="VICTOR", theme="PLATEAU DE NUIT")
compte.creer(f"victor{int(time.time())}@test.fr", "secret1")
app = Mn.MenuPrincipal()
def pump(t):
    end = time.time() + t
    while time.time() < end: app.update(); time.sleep(0.01)
app.geometry("1280x900+0+0"); pump(1); app.creer_menu_accueil(); pump(2)
os.system(f"import -window root {sortie}/accueil-pc.png 2>/dev/null")
app.ouvrir_parametres(); pump(1.5); os.system(f"import -window root {sortie}/params-pc.png 2>/dev/null")
app.ouvrir_reglages(); pump(2)
os.system(f"import -window root {sortie}/notifs-pc.png 2>/dev/null")
# enregistrer : préférences envoyées au compte
p = [w for w in app.container.winfo_children()][-1]
p.notifs["accepte"].basculer(); pump(1.5)
import amis; print("préférences relues :", amis.lire(f"push/{compte.auth().uid}/prefs"))
app.ouvrir_reglages(); pump(1); p = app.container.winfo_children()[-1]; p.i_win.basculer(); pump(1.5)
os.system(f"import -window root {sortie}/notifs-pc-off.png 2>/dev/null")
p = app.container.winfo_children()[-1]; print("grisé :", not p.notifs["ami"].actif)
app.destroy()
