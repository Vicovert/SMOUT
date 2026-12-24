"""11.30 : ce que outils/nettoyer_marathon.py supprimerait (sans base ni réseau)."""
import os, sys
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "outils"))
from nettoyer_marathon import a_supprimer
res = []
def t(nom, c): res.append(bool(c)); print(("OK    " if c else "ÉCHEC ") + nom)
def s(e, a, b, d=False): return {"pseudo": "X", "score": 10, "essais": e, "lmin": a, "lmax": b, "difficile": d}
M = {"neuf": s(7, 6, 10), "ancien": s(6, 6, 10), "sept": s(7, 7, 7), "court": s(6, 6, 7), "huit": s(8, 6, 10), "dur": s(6, 6, 10, True), "inconnu": {"pseudo": "X", "score": 10}}
L = {"a": {"pseudo": "VICTOR", "score": 22911, "mots": 26}, "b": {"pseudo": "JORIS", "score": 21239, "mots": 22}}
sup = [c for c, _ in a_supprimer(M, L, "victor")]
t("gardés : 7 essais et 6 essais, 6 à 10 lettres", "marathon/neuf" not in sup and "marathon/ancien" not in sup)
t("supprimés : tous les autres réglages", {"marathon/sept", "marathon/court", "marathon/huit", "marathon/dur", "marathon/inconnu"} <= set(sup))
t("série en cours : seulement celle du pseudo demandé", "marathon_live/a" in sup and "marathon_live/b" not in sup)
t("sans pseudo : aucune série en cours touchée", not [c for c, _ in a_supprimer(M, L) if c.startswith("marathon_live")])
t("base vide : rien à faire", a_supprimer(None, None, "VICTOR") == [])
print(f"{sum(res)}/{len(res)} conformes"); sys.exit(0 if all(res) else 1)
