"""11.6 : copie les données de SMOUT de /v7 (ancien dossier, désormais en lecture seule) vers /smout, depuis GitHub Actions
(lancé par regles.yml juste après la publication des règles, ou à la main). Sans danger à relancer : un enregistrement déjà
présent sous /smout (écrit par un appareil à jour) n'est jamais écrasé ; /v7 n'est jamais modifié.
Non copié : les salons et ce qui va avec (éphémères), l'horloge, les envois récents du serveur de notifications, et le compte
public (pseudos, codes amis, profils, amis, demandes), passé sous /socle à la 11.5 et repris depuis /v7 par chaque joueur.
Une seule fois : une fois la copie vérifiée, la marque /smout/serveur/migration_v7 est posée et les lancements suivants
(nouvelle publication des règles) ne copient plus rien, pour ne pas faire revenir des données effacées depuis (--forcer : recopier).
Usage : FIREBASE_SA='{...}' python outils/migrer_smout.py [--simulation] [--forcer]"""
import json, os, sys

BASE = "https://smout-multi-default-rtdb.europe-west1.firebasedatabase.app"
EXCLUS = {"lobbies", "index", "secrets", "pieges", "demandes", "invitations", "horloge",
          "pseudos", "codes_amis", "profils", "amis", "amis_demandes"}
# profondeur d'un « enregistrement » (copié en entier s'il est absent de /smout) ; ce qui n'est pas listé : le dossier entier
PROFONDEUR = {"comptes": 1, "push": 1, "podiums": 1, "mdj_grilles": 2, "classements/mdj": 1, "classements/marathon": 1,
              "classements/hebdo": 2, "serveur/vapid": 0, "serveur/envois": None,
              "serveur/migration_v7": None}  # None : pas copié


def lire(n, chemin):
    for k in chemin:
        if not isinstance(n, dict) or k not in n: return None
        n = n[k]
    return n


def copies(v7, smout):
    """Liste des (chemin sous /smout, valeur) à écrire : chaque enregistrement de /v7 absent de /smout."""
    v7, smout, out = v7 or {}, smout or {}, []

    def descendre(prefixe, n, profondeur):
        if profondeur == 0:
            if lire(smout, prefixe) is None and n is not None: out.append(("/".join(prefixe), n))
            return
        if isinstance(n, dict):
            for k, x in n.items(): descendre(prefixe + [k], x, profondeur - 1)

    def parcourir(prefixe, n):
        cle = "/".join(prefixe)
        if cle in PROFONDEUR:
            if PROFONDEUR[cle] is not None: descendre(prefixe, n, PROFONDEUR[cle])
            return
        if isinstance(n, dict) and any(p.startswith(cle + "/") for p in PROFONDEUR):  # dossier qui contient des règles plus fines
            for k, x in n.items(): parcourir(prefixe + [k], x)
            return
        descendre(prefixe, n, 0)  # dossier inconnu : copié en entier s'il est absent

    for k, x in v7.items():
        if k not in EXCLUS: parcourir([k], x)
    return sorted(out)


def main():
    import requests
    from google.oauth2 import service_account
    from google.auth.transport.requests import Request
    simulation = "--simulation" in sys.argv
    cle = os.environ.get("FIREBASE_SA", "").strip()
    if not cle: sys.exit("Secret FIREBASE_SA absent.")
    cred = service_account.Credentials.from_service_account_info(json.loads(cle), scopes=[
        "https://www.googleapis.com/auth/firebase.database", "https://www.googleapis.com/auth/userinfo.email"])
    cred.refresh(Request()); h = {"Authorization": f"Bearer {cred.token}"}

    def get(chemin):
        r = requests.get(f"{BASE}/{chemin}.json", headers=h, timeout=60)
        if r.status_code != 200: sys.exit(f"Lecture /{chemin} impossible ({r.status_code}) : rien n'est copié.")
        return r.json()
    if get("smout/serveur/migration_v7") and "--forcer" not in sys.argv:
        return print("Copie /v7 → /smout déjà faite (marque smout/serveur/migration_v7) : rien à faire.")
    v7, smout = get("v7"), get("smout")
    a_copier = copies(v7, smout)
    resume = {}
    for c, _ in a_copier: resume[c.split("/")[0]] = resume.get(c.split("/")[0], 0) + 1
    print("À copier de /v7 vers /smout :", ", ".join(f"{k} {n}" for k, n in sorted(resume.items())) or "rien (déjà fait)")
    if simulation: return
    for i in range(0, len(a_copier), 50):  # mise à jour multiple, par paquets
        lot = dict(a_copier[i:i + 50])
        r = requests.patch(f"{BASE}/smout.json", headers=h, data=json.dumps(lot, ensure_ascii=False).encode("utf-8"), timeout=60)
        if r.status_code != 200: sys.exit(f"Écriture refusée ({r.status_code}) : {r.text[:200]}")
    reste = copies(v7, get("smout"))
    if reste: sys.exit(f"Vérification : {len(reste)} enregistrement(s) toujours absents de /smout.")
    r = requests.put(f"{BASE}/smout/serveur/migration_v7.json", headers=h, data=json.dumps({".sv": "timestamp"}), timeout=60)
    if r.status_code != 200: sys.exit(f"Marque de fin non posée ({r.status_code}).")
    print(f"Copié et vérifié : {len(a_copier)} enregistrement(s). /v7 n'a pas été modifié.")


if __name__ == "__main__":
    main()
