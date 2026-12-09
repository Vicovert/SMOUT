"""Débloque le mot du jour d'un joueur (par pseudo) pour qu'il puisse le rejouer aujourd'hui, depuis GitHub Actions (debloquer-mdj.yml).
Cas typique : il l'a joué sans être connecté, puis s'est connecté : son compte est marqué « déjà joué » sans résultat enregistré.
Le compte (/socle/comptes/<uid>/smout, ou l'ancien comptes/<uid>) repasse à « pas joué » et reçoit mdj_deblocage = <le jour bloqué> : à sa prochaine ouverture du jeu (10.1 ou plus),
l'appareil oublie sa partie de ce jour-là (au lieu de re-bloquer le compte). Efface aussi push/<uid>/joue (rappel du soir).
La clé du compte de service est dans le secret GitHub FIREBASE_SA : jamais dans le dépôt ni dans une conversation.
Usage : FIREBASE_SA='{...}' python outils/debloquer_mdj.py PSEUDO [--simulation]"""
import json, os, sys
from urllib.parse import quote
import requests
import avancement  # 11.8 : avancement sous /socle/comptes/<uid>/smout (ou l'ancien /smout/comptes/<uid>)
from google.oauth2 import service_account
from google.auth.transport.requests import Request

RACINE_BASE = "https://smout-multi-default-rtdb.europe-west1.firebasedatabase.app"
BASE = RACINE_BASE + "/smout"  # 11.6 : dossier de SMOUT (avant /v7, en lecture seule)
cle = os.environ.get("FIREBASE_SA", "").strip()
if not cle: sys.exit("Secret FIREBASE_SA absent.")
args = [a for a in sys.argv[1:] if not a.startswith("--")]
simulation = "--simulation" in sys.argv
pseudo = (args[0] if args else "").strip().upper()
if not pseudo: sys.exit("Usage : debloquer_mdj.py PSEUDO [--simulation]")
cred = service_account.Credentials.from_service_account_info(json.loads(cle), scopes=[
    "https://www.googleapis.com/auth/firebase.database", "https://www.googleapis.com/auth/userinfo.email"])
cred.refresh(Request()); h = {"Authorization": f"Bearer {cred.token}"}
def req(m, chemin, data=None):
    r = requests.request(m, (RACINE_BASE + chemin if chemin.startswith("/") else f"{BASE}/{chemin}") + ".json", headers=h, timeout=30, data=None if data is None else json.dumps(data))
    if r.status_code != 200: sys.exit(f"{m} {chemin} : {r.status_code} {r.text[:200]}")
    return r.json()

# le joueur : pseudo réservé (pseudos/<PSEUDO>), sinon profils publics portant ce pseudo
uids = set()
u = req("GET", f"/socle/pseudos/{quote(pseudo, safe='')}") or req("GET", f"/v7/pseudos/{quote(pseudo, safe='')}")  # pseudo réservé sous /socle, sinon (ancien compte) sous /v7
if isinstance(u, str): uids.add(u)
for k, v in list((req("GET", "/socle/profils") or {}).items()) + list((req("GET", "/v7/profils") or {}).items()):
    if isinstance(v, dict) and str(v.get("pseudo", "")).strip().upper() == pseudo: uids.add(k)
avec_compte = []
for u in sorted(uids):
    try: c = avancement.lire(req, u)
    except ValueError: sys.exit("Données du compte illisibles : rien n'est modifié.")
    if c: avec_compte.append((u, c))
print(f"Pseudo {pseudo} : {len(uids)} joueur(s), dont {len(avec_compte)} avec un compte.")
if not avec_compte: sys.exit("Aucun compte trouvé pour ce pseudo : vérifie l'orthographe (le pseudo affiché dans le jeu).")
if len(avec_compte) > 1: sys.exit("Plusieurs comptes portent ce pseudo : rien n'est modifié (demande à Claude de vérifier).")
u, c = avec_compte[0]
d = c["d"]
jour = d.get("last_mdj") or ""
print(f"Compte {u[:6]}… : dernier mot du jour joué = {jour or 'aucun'}")
if not jour: sys.exit("Ce compte n'est pas bloqué (aucun mot du jour joué).")
d.update(last_mdj="", mdj_en_cours=None, mdj_resultat=None, mdj_deblocage=jour)
d = {k: v for k, v in d.items() if v is not None}
if simulation:
    print(f"SIMULATION : le mot du jour du {jour} serait débloqué (rien n'est écrit)."); sys.exit(0)
avancement.ecrire(req, c, d)
requests.delete(f"{BASE}/push/{u}/joue.json", headers=h, timeout=30)
requests.delete(f"{BASE}/serveur/rappels/{u}.json", headers=h, timeout=30)
requests.delete(f"{BASE}/mdj_grilles/{jour}/{u}.json", headers=h, timeout=30)  # 10.6 : sa grille du jour (sinon il lirait celles de ses amis sans avoir rejoué)
print(f"Débloqué : {pseudo} peut rejouer le mot du jour du {jour}. Il doit rouvrir le jeu (site rechargé, version 10.1 ou plus) en étant connecté.")
