"""Essai de la notification de dépassement au Marathon (11.35), depuis GitHub Actions, à la demande de Victor : le vrai serveur de notifications
l'envoie à DESTINATAIRE à son prochain passage (5 min), comme si DEVANT venait de le dépasser ; la réponse du service de notifications est affichée.
Usage : FIREBASE_SA='{...}' python outils/essai_depassement.py DEVANT DESTINATAIRE [--simulation]"""
import json, os, sys, time
import requests

BASE = "https://smout-multi-default-rtdb.europe-west1.firebasedatabase.app/smout"


def classement(records, series):  # comme dans le jeu : record, ou série en cours (au moins un mot) si elle le dépasse ; du premier au dernier
    l = {}
    def voir(u, d):
        s = d.get("score") or 0
        if s > l.get(u, ("", 0))[1]: l[u] = (str(d.get("pseudo") or "?")[:30], s)
    for u, d in (records or {}).items():
        if isinstance(d, dict) and d.get("essais") in (6, 7) and d.get("lmin") == 6 and d.get("lmax") == 10 and not d.get("difficile"): voir(u, d)
    for u, d in (series or {}).items():
        if isinstance(d, dict) and (d.get("mots") or 0) > 0: voir(u, d)
    return sorted(((u, p, s) for u, (p, s) in l.items()), key=lambda x: -x[2])


def trouver(cl, pseudo):
    t = [x for x in cl if x[1].upper() == pseudo.strip().upper()]
    if len(t) != 1: sys.exit(f"{len(t)} joueur(s) au pseudo {pseudo.strip().upper()} dans le classement du Marathon : rien n'est envoyé.")
    return t[0]


def main():
    from google.oauth2 import service_account
    from google.auth.transport.requests import Request
    args = [a for a in sys.argv[1:] if not a.startswith("--")]; simulation = "--simulation" in sys.argv
    cle = os.environ.get("FIREBASE_SA", "").strip()
    if not cle: sys.exit("Secret FIREBASE_SA absent.")
    if len(args) != 2: sys.exit("Usage : essai_depassement.py DEVANT DESTINATAIRE [--simulation]")
    cred = service_account.Credentials.from_service_account_info(json.loads(cle), scopes=["https://www.googleapis.com/auth/firebase.database", "https://www.googleapis.com/auth/userinfo.email"])
    cred.refresh(Request()); h = {"Authorization": f"Bearer {cred.token}"}
    def base(methode, chemin, corps=None):
        r = requests.request(methode, f"{BASE}/{chemin}.json", headers=h, json=corps, timeout=30)
        if r.status_code != 200: sys.exit(f"{methode} {chemin} : {r.status_code}")
        return r.json()
    cl = classement(base("GET", "classements/marathon"), base("GET", "classements/marathon_live"))
    devant, dest = trouver(cl, args[0]), trouver(cl, args[1]); rang = lambda x: 1 + sum(y[2] > x[2] for y in cl)
    print(f"{devant[1]} : {rang(devant)}e avec {devant[2]} pts ; {dest[1]} : {rang(dest)}e avec {dest[2]} pts")
    if devant[0] == dest[0]: sys.exit("Même joueur.")
    push = base("GET", f"push/{dest[0]}") or {}; abos = push.get("abos") or {}
    print(f"{dest[1]} : {len(abos)} appareil(s) abonné(s), choix « Dépassement au Marathon » : {'coupé' if (push.get('prefs') or {}).get('marathon') is False else 'activé'}")
    if not abos: sys.exit("Aucun appareil abonné : la notification ne peut pas arriver.")
    vrai = devant[2] > dest[2]
    if not vrai: print("Attention : il n'est pas devant en réalité, la notification est marquée « Essai ».")
    if simulation: return print("Simulation : rien n'est envoyé.")
    debut = int(time.time() * 1000)
    base("PUT", "serveur/essai_marathon", {"a": dest[0], "pseudo": devant[1] if vrai else f"Essai : {devant[1]}", "score": devant[2], "rang": max(2, rang(dest)), "t": debut})
    print("Demande déposée ; envoi au prochain passage du serveur…", flush=True)
    for _ in range(42):
        time.sleep(10)
        if base("GET", "serveur/essai_marathon"): continue
        time.sleep(8); recus = [d for d in (base("GET", f"serveur/diag/{dest[0]}") or {}).values() if isinstance(d, dict) and d.get("type") == "marathon" and d.get("t", 0) >= debut]
        for d in recus: print(f"- {d.get('service')} : réponse {d.get('statut')} {d.get('detail') or ''}")
        if any(200 <= (d.get("statut") or 0) < 300 for d in recus): return print("Notification acceptée par le service de notifications du téléphone.")
        sys.exit("Le serveur est passé, mais aucun appareil n'a accepté la notification.")
    sys.exit("Le serveur n'est pas encore passé (la demande reste valable 1 h).")


if __name__ == "__main__": main()
