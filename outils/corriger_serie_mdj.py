"""Remet la série du mot du jour (flammes) d'un joueur, depuis GitHub Actions (corriger-serie-mdj.yml).
S'il a gagné le mot du jour aujourd'hui (heure de Paris), la série vaut N aujourd'hui ; sinon elle vaut N depuis hier
(affichée N aujourd'hui, N+1 s'il gagne aujourd'hui). Met à jour le compte (mdj_serie, mdj_dernier_gagne, stats.mdj.serie
et meilleure_serie) et ses lignes de classement (actuelle) ; l'appareil reprend ces valeurs dans les 30 s (10.2 ou plus).
La clé du compte de service est dans le secret GitHub FIREBASE_SA : jamais dans le dépôt ni dans une conversation.
Usage : FIREBASE_SA='{...}' python outils/corriger_serie_mdj.py PSEUDO SERIE [--simulation]"""
import datetime, json, os, sys
from urllib.parse import quote
from zoneinfo import ZoneInfo
import requests
from google.oauth2 import service_account
from google.auth.transport.requests import Request

BASE = "https://smout-multi-default-rtdb.europe-west1.firebasedatabase.app/v7"
args = [a for a in sys.argv[1:] if not a.startswith("--")]; simulation = "--simulation" in sys.argv
if len(args) < 2 or not args[1].strip().isdigit(): sys.exit(__doc__)
pseudo, serie = args[0].strip().upper(), int(args[1])
if not 0 <= serie <= 365: sys.exit("Série entre 0 et 365.")
cle = os.environ.get("FIREBASE_SA", "").strip()
if not cle: sys.exit("Secret FIREBASE_SA absent.")
cred = service_account.Credentials.from_service_account_info(json.loads(cle), scopes=[
    "https://www.googleapis.com/auth/firebase.database", "https://www.googleapis.com/auth/userinfo.email"])
cred.refresh(Request()); h = {"Authorization": f"Bearer {cred.token}"}
def req(m, chemin, data=None):
    r = requests.request(m, f"{BASE}/{chemin}.json", headers=h, timeout=30, data=None if data is None else json.dumps(data))
    if r.status_code != 200: sys.exit(f"{m} {chemin} : {r.status_code} {r.text[:200]}")
    return r.json()

uids = set(); u = req("GET", f"pseudos/{quote(pseudo, safe='')}")
if isinstance(u, str): uids.add(u)
for k, v in (req("GET", "profils") or {}).items():
    if isinstance(v, dict) and str(v.get("pseudo", "")).strip().upper() == pseudo: uids.add(k)
comptes = [(x, c) for x in sorted(uids) for c in [req("GET", f"comptes/{x}") or {}] if isinstance(c, dict) and c.get("donnees")]
if not comptes: sys.exit(f"Aucun compte pour le pseudo {pseudo} : vérifie l'orthographe.")
if len(comptes) > 1: sys.exit("Plusieurs comptes portent ce pseudo : rien n'est modifié (demande à Claude).")
uid, c = comptes[0]; d = json.loads(c["donnees"])
auj = datetime.datetime.now(ZoneInfo("Europe/Paris")).date(); hier = (auj - datetime.timedelta(days=1)).isoformat(); auj = auj.isoformat()
st = d.setdefault("stats", {}); L = st.setdefault("mdj", {})
gagne_auj = any(x.get("g") == "mdj" and x.get("d") == auj and x.get("v") for x in st.get("historique") or [])
print(f"{pseudo} (compte {uid[:6]}…) avant : mdj_serie={d.get('mdj_serie')}, dernier gagné={d.get('mdj_dernier_gagne')}, dernier joué={d.get('last_mdj')}, "
      f"stats.serie={L.get('serie')}, meilleure={L.get('meilleure_serie')} ; mot du jour gagné aujourd'hui : {'oui' if gagne_auj else 'non'}")
d["mdj_serie"] = serie; d["mdj_dernier_gagne"] = auj if gagne_auj else hier
L["serie"] = serie; L["meilleure_serie"] = max(int(L.get("meilleure_serie") or 0), serie)
print(f"après : mdj_serie={serie}, dernier gagné={d['mdj_dernier_gagne']} → {serie} flamme(s) aujourd'hui" + ("" if gagne_auj else f" ({serie + 1} s'il gagne le mot du jour aujourd'hui)"))
if simulation: print("SIMULATION : rien n'est écrit."); sys.exit(0)
req("PATCH", f"comptes/{uid}", {"donnees": json.dumps(d, ensure_ascii=False), "maj": {".sv": "timestamp"}})
cl = req("GET", f"classements/mdj/{uid}")
if isinstance(cl, dict): req("PATCH", f"classements/mdj/{uid}", {"actuelle": serie, "meilleure": max(int(cl.get("meilleure") or 0), serie)})
lundi = (datetime.date.fromisoformat(auj) - datetime.timedelta(days=datetime.date.fromisoformat(auj).weekday())).isoformat()
if isinstance(req("GET", f"classements/hebdo/{lundi}/{uid}"), dict): req("PATCH", f"classements/hebdo/{lundi}/{uid}", {"actuelle": serie})
print("Série corrigée.")
