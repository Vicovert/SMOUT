"""Retire UN mot du jour (par date) des données d'un joueur (par pseudo) : historique, statistiques du compte et classement. Lancé à la main depuis GitHub Actions.
Sans --appliquer : affiche seulement ce qui serait fait (rien n'est écrit). La clé du compte de service est dans le secret GitHub FIREBASE_SA.
Usage : FIREBASE_SA='{...}' python outils/corriger_mdj.py PSEUDO AAAA-MM-JJ [--appliquer]"""
import json, os, sys
import requests
from google.oauth2 import service_account
from google.auth.transport.requests import Request

BASE = "https://smout-multi-default-rtdb.europe-west1.firebasedatabase.app/v7"
cle = os.environ.get("FIREBASE_SA", "").strip()
if not cle: sys.exit("Secret FIREBASE_SA absent.")
args = [a for a in sys.argv[1:] if not a.startswith("--")]
appliquer = "--appliquer" in sys.argv
if len(args) != 2: sys.exit("Usage : corriger_mdj.py PSEUDO AAAA-MM-JJ [--appliquer]")
pseudo, date = args[0].strip().upper(), args[1].strip()
cred = service_account.Credentials.from_service_account_info(json.loads(cle), scopes=[
    "https://www.googleapis.com/auth/firebase.database", "https://www.googleapis.com/auth/userinfo.email"])
cred.refresh(Request()); h = {"Authorization": f"Bearer {cred.token}"}
def req(m, chemin, **kw):
    r = requests.request(m, f"{BASE}/{chemin}.json", headers=h, timeout=30, **kw)
    if r.status_code != 200: sys.exit(f"{m} {chemin} : {r.status_code} {r.text[:200]}")
    return r.json()
cl = req("GET", "classements/mdj") or {}
cand = [u for u, v in cl.items() if isinstance(v, dict) and str(v.get("pseudo", "")).upper() == pseudo]
if len(cand) != 1: sys.exit(f"{len(cand)} entrée(s) au pseudo {pseudo} : on s'arrête (il en faut exactement une).")
uid = cand[0]; compte = req("GET", f"comptes/{uid}") or {}; d = json.loads(compte.get("donnees") or "{}")
st = d.get("stats") or {}; mdj = st.get("mdj") or {}; hist = st.get("historique") or []
cibles = [i for i, x in enumerate(hist) if x.get("g") == "mdj" and x.get("d") == date]
if len(cibles) != 1: sys.exit(f"{len(cibles)} partie(s) du mot du jour à la date {date} : on s'arrête (il en faut exactement une).")
x = hist[cibles[0]]; print(f"Partie retirée : {date}, {'gagnée' if x.get('v') else 'perdue'} en {x.get('e')} essai(s)")
avant = {k: mdj.get(k) for k in ("parties", "victoires", "repartition", "serie", "meilleure_serie")}
mdj["parties"] = max(0, int(mdj.get("parties") or 0) - 1)
if x.get("v"):
    mdj["victoires"] = max(0, int(mdj.get("victoires") or 0) - 1); k = str(x.get("e")); rep = mdj.get("repartition") or {}
    if rep.get(k): rep[k] -= 1
    if rep.get(k, 1) <= 0: rep.pop(k, None)
    mdj["repartition"] = rep
hist.pop(cibles[0]); restant = [y for y in hist if y.get("g") == "mdj"]  # du plus récent au plus ancien
n = 0
while n < len(restant) and restant[n].get("v"): n += 1
mdj["serie"] = n; mdj["meilleure_serie"] = max(n, min(int(mdj.get("meilleure_serie") or 0), n)); st["mdj"] = mdj; st["historique"] = hist; d["stats"] = st
total = sum(int(e) * int(c) for e, c in (mdj.get("repartition") or {}).items()); trouves = sum(int(c) for c in (mdj.get("repartition") or {}).values())
rates = max(0, mdj["parties"] - mdj["victoires"]); nn = trouves + rates
moyenne = int((total + rates * 8) / nn * 100 + 0.5) / 100 if nn else None
c = cl[uid]; nouveau = {"trouves": mdj["victoires"], "meilleure": min(int(c.get("meilleure") or 0), max(n, mdj["meilleure_serie"])), "actuelle": min(int(c.get("actuelle") or 0), mdj["victoires"])}
nouveau["actuelle"] = min(nouveau["actuelle"], nouveau["meilleure"])
if moyenne: nouveau["moyenne"] = moyenne
print("Statistiques mot du jour :", json.dumps(avant, ensure_ascii=False), "→", json.dumps({k: mdj.get(k) for k in avant}, ensure_ascii=False))
print("Classement :", json.dumps({k: c.get(k) for k in ("trouves", "meilleure", "actuelle", "moyenne")}, ensure_ascii=False), "→", json.dumps(nouveau, ensure_ascii=False))
if not appliquer: print("(simulation : rien n'a été écrit ; relancer avec « appliquer » pour écrire)"); sys.exit(0)
req("PATCH", f"comptes/{uid}", data=json.dumps({"donnees": json.dumps(d, ensure_ascii=False), "maj": {".sv": "timestamp"}}))
req("PATCH", f"classements/mdj/{uid}", data=json.dumps(dict(nouveau, maj={".sv": "timestamp"})))
print("Écrit.")
