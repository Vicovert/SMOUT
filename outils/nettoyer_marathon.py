"""11.30 : classement du Marathon, règle unique (7 essais, 6 à 10 lettres) : supprime de la base les scores faits avec d'autres réglages, sauf
6 essais, 6 à 10 lettres ; et, si un pseudo est donné, sa série « en cours ». Depuis GitHub Actions (nettoyer-marathon.yml), à la demande.
Ne touche qu'à smout/classements/marathon et marathon_live ; l'appareil de chaque joueur retire lui-même son ancien record de ses statistiques.
Tout ce qui est supprimé est écrit dans le journal (de quoi le remettre). La clé reste dans le secret GitHub FIREBASE_SA.
Usage : FIREBASE_SA='{...}' python outils/nettoyer_marathon.py [PSEUDO_DE_LA_SERIE] [--simulation]"""
import json, os, sys

BASE = "https://smout-multi-default-rtdb.europe-west1.firebasedatabase.app/smout/classements"


def conforme(v):
    """Même règle que marathonConforme de smout.js."""
    return isinstance(v, dict) and v.get("essais") in (6, 7) and v.get("lmin") == 6 and v.get("lmax") == 10 and not v.get("difficile")


def a_supprimer(marathon, live, serie=""):
    """Chemins (sous smout/classements) à supprimer, avec leur contenu."""
    out = [(f"marathon/{u}", v) for u, v in (marathon or {}).items() if not conforme(v)]
    serie = serie.strip().upper()
    if serie: out += [(f"marathon_live/{u}", v) for u, v in (live or {}).items() if isinstance(v, dict) and str(v.get("pseudo", "")).upper() == serie]
    return out


def main():
    import requests
    from google.oauth2 import service_account
    from google.auth.transport.requests import Request
    simulation = "--simulation" in sys.argv
    args = [a for a in sys.argv[1:] if not a.startswith("--")]
    cle = os.environ.get("FIREBASE_SA", "").strip()
    if not cle: sys.exit("Secret FIREBASE_SA absent.")
    cred = service_account.Credentials.from_service_account_info(json.loads(cle), scopes=[
        "https://www.googleapis.com/auth/firebase.database", "https://www.googleapis.com/auth/userinfo.email"])
    cred.refresh(Request()); h = {"Authorization": f"Bearer {cred.token}"}

    def lire(chemin):
        r = requests.get(f"{BASE}/{chemin}.json", headers=h, timeout=30)
        if r.status_code != 200: sys.exit(f"Lecture {chemin} : {r.status_code} {r.text[:200]}")
        return r.json() or {}
    marathon, live = lire("marathon"), lire("marathon_live")
    liste = a_supprimer(marathon, live, args[0] if args else "")
    print(f"{len(marathon)} score(s), {len(live)} série(s) en cours ; à supprimer : {len(liste)}")
    for u, v in marathon.items():
        if conforme(v): print("gardé    :", v.get("pseudo"), v.get("score"), "pts,", v.get("essais"), "essais")
    for chemin, v in liste:
        print("supprimé :", chemin.split("/")[0], json.dumps(v, ensure_ascii=False))
        if simulation: continue
        r = requests.delete(f"{BASE}/{chemin}.json", headers=h, timeout=30)
        if r.status_code != 200: sys.exit(f"Suppression refusée : {r.status_code} {r.text[:200]}")
    print("Simulation : rien n'a été écrit." if simulation else "Terminé.")


if __name__ == "__main__": main()
