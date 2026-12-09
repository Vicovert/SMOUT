"""Écrit database.rules.json (11.9) : règles du dossier /smout = modèle commun du socle (salons, liste publique, mots de passe,
demandes, invitations ; outils/regles_jeu.py de SOCLE_JEUX, au commit de socle.lock) + règles de la partie SMOUT
(regles/partie.json, sous lobbies/<code>/partie) + dossiers propres à SMOUT (regles/smout.json : comptes, classements, pièges…).
Les anciens dossiers racine (/lobbies, /v5, /v7 : regles/racine.json) sont recopiés tels quels.
Usage : python3 outils/regles.py            → écrit database.rules.json
        python3 outils/regles.py --verifier → échoue si database.rules.json n'est pas à jour (CI)"""
import json, os, subprocess, sys

RACINE = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, os.path.join(RACINE, "outils"))


def lire(nom):
    return json.load(open(os.path.join(RACINE, "regles", nom), encoding="utf-8"))


def generer():
    from export_web import trouver_socle
    socle = trouver_socle()
    r = subprocess.run([sys.executable, os.path.join(socle, "outils", "regles_jeu.py"), "smout", "--partie", os.path.join(RACINE, "regles", "partie.json")],
                       check=True, capture_output=True, text=True)
    bloc = json.loads(r.stdout)["rules"]["smout"]
    propres = lire("smout.json")
    communs = sorted(set(bloc) & set(propres))
    if communs: raise SystemExit(f"regles/smout.json redéfinit des dossiers du modèle du socle : {', '.join(communs)}")
    bloc.update(propres)
    regles = dict(lire("racine.json")); regles["smout"] = bloc
    return json.dumps({"rules": regles}, ensure_ascii=False, indent=2) + "\n"


def main():
    texte, chemin = generer(), os.path.join(RACINE, "database.rules.json")
    if "--verifier" in sys.argv:
        if open(chemin, encoding="utf-8").read() != texte:
            sys.exit("ÉCHEC : database.rules.json n'est pas à jour (lancer python3 outils/regles.py)")
        print("database.rules.json à jour"); return
    open(chemin, "w", encoding="utf-8").write(texte); print("database.rules.json écrit")


if __name__ == "__main__":
    main()
