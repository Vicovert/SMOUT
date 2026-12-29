"""Lecture seule : affiche les données de classement et de statistiques d'un joueur (par pseudo), depuis GitHub Actions, pour préparer une correction.
La clé du compte de service est dans le secret GitHub FIREBASE_SA : jamais dans le dépôt ni dans une conversation.
Usage : FIREBASE_SA='{...}' python outils/inspecter_compte.py PSEUDO"""
import json, os, sys
import requests
import avancement  # 11.8 : avancement sous /socle/comptes/<uid>/smout (ou l'ancien /smout/comptes/<uid>)
from google.oauth2 import service_account
from google.auth.transport.requests import Request

BASE = "https://smout-multi-default-rtdb.europe-west1.firebasedatabase.app/smout"  # 11.6 : avant /v7
cle = os.environ.get("FIREBASE_SA", "").strip()
if not cle: sys.exit("Secret FIREBASE_SA absent.")
pseudo = (sys.argv[1] if len(sys.argv) > 1 else "").strip().upper()
if not pseudo: sys.exit("Usage : inspecter_compte.py PSEUDO")
cred = service_account.Credentials.from_service_account_info(json.loads(cle), scopes=[
    "https://www.googleapis.com/auth/firebase.database", "https://www.googleapis.com/auth/userinfo.email"])
cred.refresh(Request()); h = {"Authorization": f"Bearer {cred.token}"}
def lire(chemin):
    r = requests.get(f"{BASE}/{chemin}.json", headers=h, timeout=30)
    if r.status_code != 200: sys.exit(f"Lecture {chemin} : {r.status_code} {r.text[:200]}")
    return r.json()
def lire_absolu(chemin):  # 11.8 : chemin absolu (/socle/…)
    r = requests.get(f"{BASE.rsplit('/', 1)[0]}{chemin}.json", headers=h, timeout=30)
    if r.status_code != 200: sys.exit(f"Lecture {chemin} : {r.status_code} {r.text[:200]}")
    return r.json()
def heure(x):
    from datetime import datetime
    from zoneinfo import ZoneInfo
    return datetime.fromtimestamp(int(x), ZoneInfo("Europe/Paris")).strftime("%d/%m %H:%M:%S") if x.isdigit() else x
cl = lire("classements/mdj") or {}
trouves = {u: v for u, v in cl.items() if isinstance(v, dict) and str(v.get("pseudo", "")).upper() == pseudo}
print(f"Classement mot du jour : {len(trouves)} entrée(s) au pseudo {pseudo}")
for u, v in trouves.items():
    print(f"- uid {u[:6]}… : {json.dumps(v, ensure_ascii=False)}")
    try: compte = avancement.lire(lambda m, ch: lire(ch) if not ch.startswith("/") else lire_absolu(ch), u)
    except ValueError: compte = None
    print("  compte :", (("sous /socle" if compte["socle"] else "ancien emplacement /smout") + " | maj = " + str(compte["maj"])) if compte else "aucune donnée lisible")
    d = compte["d"] if compte else {}
    st = d.get("stats") or {}; mdj = st.get("mdj") or {}
    print("  stats mot du jour :", json.dumps({k: mdj.get(k) for k in ("parties", "victoires", "repartition", "serie", "meilleure_serie", "temps_total", "temps_nb")}, ensure_ascii=False))
    print("  config :", json.dumps({k: d.get(k) for k in ("last_mdj", "mdj_serie", "mdj_dernier_gagne")} | {"grille_gardee_du": (d.get("mdj_resultat") or {}).get("d")}, ensure_ascii=False))
    print("  historique mot du jour (du plus récent au plus ancien) :")
    for x in (st.get("historique") or []):
        if x.get("g") == "mdj": print("   ", x.get("d"), "gagné" if x.get("v") else "perdu", "en", x.get("e"), "essai(s)")
    # 10.10 : notifications : abonnements des appareils (seulement le service et la date, jamais les clés), préférences, rappels envoyés
    push = lire(f"push/{u}") or {}
    abos = push.get("abos") or {}
    print(f"  notifications : {len(abos)} abonnement(s)")
    from urllib.parse import urlparse
    for i, a in abos.items():
        if isinstance(a, dict): print(f"    - {i[:8]}… {urlparse(a.get('e', '')).netloc}  (enregistré {a.get('t')})")
    for i, d in (push.get("diag") or {}).items():  # 11.11 : état relevé par chaque appareil à son dernier lancement
        print(f"  appareil {i} :", json.dumps({k: v for k, v in d.items() if k != "h"} if isinstance(d, dict) else d, ensure_ascii=False))
        for l in str((d or {}).get("h") or "").splitlines() if isinstance(d, dict) else []:  # 11.36 : historique : première fois > dernière fois, événement, autorisation, abonnement, appli ou navigateur, choix du joueur
            temps, _, reste = l.partition(" "); print("     ", " > ".join(heure(x) for x in temps.split(">")), reste)
    print("  préférences :", json.dumps(push.get("prefs"), ensure_ascii=False), "| joué :", json.dumps(push.get("joue"), ensure_ascii=False))
    print("  dernier rappel envoyé le :", lire(f"serveur/rappels/{u}"))
    for i, d in (lire(f"serveur/diag/{u}") or {}).items():  # 10.10 : réponse du service de notifications au dernier envoi
        print(f"  dernier envoi ({i[:8]}…) :", json.dumps(d, ensure_ascii=False))
    env = lire(f"serveur/envois/{u}") or {}
    print("  dernières notifications d'amis reçues :", {k.split("_")[0]: v for k, v in env.items()} if isinstance(env, dict) else env)
print("Clé VAPID du serveur présente :", bool((lire("serveur/vapid") or {}).get("d")))
