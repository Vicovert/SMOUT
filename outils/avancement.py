"""11.8 : avancement d'un joueur de SMOUT (son smout_config synchronisé), pour les outils d'administration.
Depuis la 11.8, le compte du socle le garde sous /socle/comptes/<uid>/smout = { maj, donnees: JSON({"smout_config": {...}}) }.
Un joueur qui n'a pas encore ouvert la 11.8 l'a encore à l'ancien emplacement /smout/comptes/<uid> = { maj, donnees: JSON({...}) } :
on le corrige là, et le socle le reprendra à sa prochaine connexion (avec la date « maj » de la correction).
req(méthode, chemin, données) : chemin absolu (« /socle/… ») ou relatif à /smout, comme dans les outils."""
import json


def lire(req, uid):
    """{"chemin", "socle", "d"} (d = réglages du joueur), ou None s'il n'a pas d'avancement enregistré. ValueError si illisible."""
    s = req("GET", f"/socle/comptes/{uid}/smout")
    if isinstance(s, dict) and s.get("donnees"):
        d = json.loads(s["donnees"]).get("smout_config")
        if not isinstance(d, dict): raise ValueError("smout_config absent")
        return {"chemin": f"/socle/comptes/{uid}/smout", "socle": True, "d": d, "maj": s.get("maj")}
    a = req("GET", f"comptes/{uid}")
    if isinstance(a, dict) and a.get("donnees"):
        return {"chemin": f"comptes/{uid}", "socle": False, "d": json.loads(a["donnees"]), "maj": a.get("maj")}
    return None


def ecrire(req, c, d):
    """Réécrit l'avancement (même emplacement) avec une date « maj » du serveur : l'appareil du joueur l'applique à sa prochaine ouverture."""
    donnees = json.dumps({"smout_config": d} if c["socle"] else d, ensure_ascii=False)
    req("PATCH", c["chemin"], {"donnees": donnees, "maj": {".sv": "timestamp"}})
