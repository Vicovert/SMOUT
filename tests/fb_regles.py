"""Faux serveur Firebase (REST + connexion anonyme) qui APPLIQUE les règles de database.rules.json (11.6 : /smout ; /v7 en lecture seule ; 11.9 : modèle des salons du socle + regles/partie.json)
(réécrites en Python, mêmes conditions), et celles de /socle (11.5 : SOCLE_JEUX/database.rules.json, compte public commun aux jeux). Journal des refus dans /tmp/fb_refus.log.
Admin : POST /__ecrire?chemin=a/b (corps = valeur, sans règles : anciennes données /v7) ; POST /__vieillir?ms=N recule tous les horodatages ; GET /__admin.json lit tout ; POST /__reset vide."""
import json, threading, time, sys, itertools, copy, re
from http.server import ThreadingHTTPServer, BaseHTTPRequestHandler
from urllib.parse import urlparse, parse_qs, unquote

DATA, LOCK, UIDS = {}, threading.Lock(), itertools.count(1)
COMPTES = {}  # comptes e-mail / mot de passe : e-mail -> [mot de passe, uid] (comme Firebase Authentication)
EMIS = set()  # jetons de rafraîchissement émis par CE serveur (comme Firebase : un jeton inconnu est refusé)
JOURNAL = open("/tmp/fb_refus.log", "a")
import os
TRACE = open("/tmp/fb_trace.log", "a") if os.environ.get("FB_TRACE") else None  # FB_TRACE=1 : journal de toutes les requêtes
maintenant = lambda: int(time.time() * 1000)

def resoudre(v):
    if isinstance(v, dict):
        if v == {".sv": "timestamp"}: return maintenant()
        return {k: resoudre(x) for k, x in v.items() if x is not None}
    return v

def lire(racine, parts):
    n = racine
    for k in parts:
        if not isinstance(n, dict) or k not in n: return None
        n = n[k]
    return n

def ecrire(racine, parts, val):
    if not parts: return val
    n = racine
    for k in parts[:-1]:
        if not isinstance(n.get(k), dict): n[k] = {}
        n = n[k]
    if val is None or val == {}: n.pop(parts[-1], None)
    else: n[parts[-1]] = val
    return racine

def nettoyer(n):
    if isinstance(n, dict):
        for k in list(n.keys()):
            nettoyer(n[k])
            if n[k] == {} or n[k] is None: del n[k]

existe = lambda v: v is not None and v != {}

# ---------------------------------------------------------------- règles v7 (traduction de database.rules.json)
def peut_lire(uid, p):
    if not uid: return False
    if p[:1] == ["socle"]: return peut_lire_socle(uid, p)
    if p[:1] == ["v7"]: return peut_lire_racine(uid, p, "v7")
    if p[:1] != ["smout"]: return False
    return peut_lire_racine(uid, p, "smout")

PUBLICS = ("pseudos", "codes_amis", "profils", "amis", "amis_demandes")  # compte public : sous /socle depuis la 11.5 (anciens sous /v7)
def peut_lire_racine(uid, p, R):
    if R == "smout" and p[1:2] and p[1] in PUBLICS: return False
    if p == [R, "index"] or (len(p) >= 3 and p[1] == "index"): return True
    if len(p) >= 3 and p[1] == "lobbies":  # joueurs et spectateurs (9.1) ; un spectateur peut toujours lire sa propre fiche
        if len(p) >= 5 and p[3] == "spectateurs" and p[4] == uid: return True
        return existe(lire(DATA, [R, "lobbies", p[2], "players", uid])) or existe(lire(DATA, [R, "lobbies", p[2], "spectateurs", uid]))
    if len(p) >= 3 and p[1] == "demandes":  # demandes pour regarder une partie en cours : l'hôte les lit toutes, chacun la sienne
        if len(p) >= 4 and p[3] == uid: return True
        return lire(DATA, [R, "lobbies", p[2], "settings", "host_id"]) == uid
    if len(p) >= 3 and p[1] == "comptes": return p[2] == uid  # compte : lisible par son seul propriétaire
    if p[1:2] in (["codes_amis"], ["classements"], ["pseudos"], ["podiums"]) or (len(p) >= 3 and p[1] == "profils"): return True  # 9.4 : classements publics  # 9.2 : codes amis et profils publics
    if len(p) >= 4 and p[1] == "amis_demandes" and p[3] == uid: return True  # 9.15 : on peut relire la demande qu'on a envoyée
    if len(p) >= 3 and p[1] in ("amis", "amis_demandes", "invitations"): return p[2] == uid  # 9.2 : sa liste, ses demandes, ses invitations
    if len(p) >= 3 and p[1] == "push": return p[2] == uid  # 10.0 : ses abonnements aux notifications
    if len(p) >= 4 and p[1] == "mdj_grilles":  # 10.6 : grille du jour d'un ami, seulement quand on a soi-même fini
        return p[3] == uid or ((existe(lire(DATA, ["socle", "amis", uid, p[3]])) or (R == "v7" and existe(lire(DATA, ["v7", "amis", uid, p[3]])))) and existe(lire(DATA, [R, "mdj_grilles", p[2], uid])))  # 11.6 : /smout : ami sous /socle
    if len(p) >= 5 and p[1] == "pieges":  # mot piégé : lisible par les participants de la manche, sauf par celui qui doit le deviner
        return (uid != p[4] and participant(DATA, p[2], uid)) or existe(lire(DATA, [R, "lobbies", p[2], "spectateurs", uid]))  # les spectateurs voient tout
    return False

def participant(D, code, uid):
    return lire(D, ["smout", "lobbies", code, "settings", "piege_de", uid]) is not None

def regle_ecriture(uid, niveau, D, N):
    """niveau = chemin d'une règle .write ; D = données actuelles, N = nouvelles données (racine complète)."""
    if uid and niveau[:1] == ["socle"]: return regle_socle(uid, niveau, D, N)
    if not uid or niveau[:1] != ["smout"]: return False  # 11.6 : /v7 en lecture seule
    if len(niveau) >= 2 and niveau[1] in PUBLICS: return False  # compte public : sous /socle
    if len(niveau) == 3 and niveau[1] == "comptes": return niveau[2] == uid  # compte : modifiable par son seul propriétaire
    if len(niveau) == 3 and niveau[1] == "index":
        d = lire(D, niveau)
        code = niveau[2]
        return (not existe(d) or d.get("owner") == uid or (d.get("maj") or 0) < maintenant() - 20000
                or lire(D, ["smout", "lobbies", code, "settings", "host_id"]) == uid  # l'hôte actuel (après une reprise d'hôte)
                or (not existe(lire(N, niveau)) and not existe(lire(D, ["smout", "lobbies", code]))))  # annonce d'un salon disparu
    if len(niveau) == 3 and niveau[1] == "horloge":  # synchronisation de l'horloge : chacun écrit l'heure du serveur sur son propre chemin
        return niveau[2] == uid
    if len(niveau) == 3 and niveau[1] == "secrets":
        code = niveau[2]
        if not re.fullmatch(r"[0-9]{4}", code): return False
        lob = lire(D, ["smout", "lobbies", code])
        return not existe(lob) or (lire(lob, ["settings", "host_id"]) == uid)
    if len(niveau) == 3 and niveau[1] == "codes_amis":  # 9.2 : code ami → joueur (créé ou effacé par son propriétaire)
        d, n = lire(D, niveau), lire(N, niveau)
        return (not existe(d) and n == uid and lire(D, ["socle", "codes_amis", niveau[2]]) in (None, uid)) or (not existe(n) and d == uid)  # 11.5 : pas déjà pris sous /socle
    if len(niveau) == 3 and niveau[1] == "pseudos":  # 9.14 : pseudo réservé → joueur (pris par un seul, libéré par lui seul)
        d, n = lire(D, niveau), lire(N, niveau)
        return (not existe(d) and n == uid and lire(D, ["socle", "pseudos", niveau[2]]) in (None, uid)) or (not existe(n) and d == uid) or (d == uid and n == uid)  # 11.5 : pas déjà pris sous /socle
    if len(niveau) == 3 and niveau[1] == "profils": return niveau[2] == uid
    if len(niveau) == 3 and niveau[1] == "push": return niveau[2] == uid  # 10.0
    if len(niveau) == 4 and niveau[1] == "classements" and niveau[2] in ("mdj", "marathon", "marathon_live"): return niveau[3] == uid  # 9.4
    if len(niveau) == 5 and niveau[1] == "classements" and niveau[2] == "hebdo": return niveau[4] == uid  # 9.25 : ma ligne de la semaine
    if len(niveau) == 4 and niveau[1] == "mdj_grilles": return niveau[3] == uid  # 10.6
    if len(niveau) == 3 and niveau[1] == "podiums": return not existe(lire(D, niveau)) and existe(lire(N, niveau))  # 9.25 : un podium s'écrit une seule fois
    if len(niveau) == 4 and niveau[1] == "amis":
        u, a = niveau[2], niveau[3]
        if uid == u: return True
        return uid == a and (not existe(lire(N, niveau)) or existe(lire(D, ["smout", "amis_demandes", a, u])))
    if len(niveau) == 4 and niveau[1] == "amis_demandes":
        cible, de = niveau[2], niveau[3]
        return (uid == de and de != cible and (not existe(lire(N, niveau)) or not existe(lire(D, ["smout", "amis", cible, de])))) or (uid == cible and not existe(lire(N, niveau)))  # 9.15 : pas de demande à un ami
    if len(niveau) == 4 and niveau[1] == "invitations":
        cible, code = niveau[2], niveau[3]; d, n = lire(D, niveau), lire(N, niveau)
        if uid == cible and not existe(n): return True
        if existe(n) and (n or {}).get("de") == uid and existe(lire(D, ["smout", "lobbies", code, "players", uid])) and existe(lire(D, ["socle", "amis", cible, uid])): return True  # 11.6 : ami sous /socle
        return not existe(n) and (d or {}).get("de") == uid
    if len(niveau) == 4 and niveau[1] == "demandes":  # 9.1 : demande pour regarder une partie en cours
        code, pid = niveau[2], niveau[3]; d, n = lire(D, niveau), lire(N, niveau)
        if uid == pid:
            if not existe(n): return True
            if not existe(lire(D, ["smout", "lobbies", code, "settings"])): return False
            sec = lire(D, ["smout", "secrets", code])
            return existe(d) or sec is None or (n or {}).get("preuve") == sec
        return not existe(n) and lire(D, ["smout", "lobbies", code, "settings", "host_id"]) == uid
    if len(niveau) == 3 and niveau[1] == "pieges":  # nettoyage des mots d'un salon disparu
        return not existe(lire(N, niveau)) and not existe(lire(D, ["smout", "lobbies", niveau[2]]))
    if len(niveau) == 5 and niveau[1] == "pieges":
        code, pid, cible = niveau[2], niveau[3], niveau[4]
        reg = lire(D, ["smout", "lobbies", code, "settings"]) or {}
        if existe(lire(D, niveau)) or uid == cible or pid != reg.get("piege_id"): return False
        if uid == (reg.get("piege_de") or {}).get(cible): return True
        fin = reg.get("piege_fin_choix")
        return participant(D, code, uid) and isinstance(fin, (int, float)) and maintenant() > fin
    if len(niveau) >= 3 and niveau[1] == "lobbies":
        code = niveau[2]; d_lob = lire(D, ["smout", "lobbies", code]) or {}; n_lob = lire(N, ["smout", "lobbies", code]) or {}
        if len(niveau) == 3:
            if not re.fullmatch(r"[0-9]{4}", code): return False
            if not existe(d_lob) and lire(n_lob, ["settings", "host_id"]) == uid and existe(lire(n_lob, ["players", uid])): return True
            if lire(d_lob, ["settings", "host_id"]) == uid: return True
            if not existe(n_lob) and (not existe(d_lob.get("players")) or (d_lob.get("maj") or 0) < maintenant() - 1800000): return True
            return False
        sous = niveau[3:]
        if sous == ["maj"]: return existe(lire(d_lob, ["players", uid]))
        if sous == ["settings", "host_id"]:
            nv, av = lire(n_lob, ["settings", "host_id"]), lire(d_lob, ["settings", "host_id"])
            if nv != uid or not existe(lire(d_lob, ["players", uid])): return False
            ancien = lire(d_lob, ["players", av]) if av else None
            return not existe(ancien) or (ancien.get("last_seen") or 0) < maintenant() - 15000
        if len(sous) == 2 and sous[0] == "players":
            pid = sous[1]; d, n = lire(d_lob, ["players", pid]), lire(n_lob, ["players", pid])
            if uid == pid:
                if existe(d) or not existe(n): return True
                if not existe(d_lob.get("settings")): return False
                sec = lire(D, ["smout", "secrets", code])
                return sec is None or (n or {}).get("preuve") == sec
            return not existe(n) and existe(d) and (d.get("last_seen") or 0) < maintenant() - 25000
        if len(sous) == 2 and sous[0] == "spectateurs":  # 9.1 : spectateurs (entrée libre seulement dans le salon, avant la partie)
            pid = sous[1]; d, n = lire(d_lob, ["spectateurs", pid]), lire(n_lob, ["spectateurs", pid])
            if uid == pid:
                if existe(d) or not existe(n): return True
                if d_lob.get("status") != "waiting" and not existe(lire(D, ["smout", "invitations", pid, code])): return False  # 9.2 : invité par un ami
                sec = lire(D, ["smout", "secrets", code])
                return sec is None or (n or {}).get("preuve") == sec
            return not existe(n) and existe(d) and (d.get("last_seen") or 0) < maintenant() - 25000
        joueur = existe(lire(d_lob, ["players", uid]))
        if len(sous) == 2 and sous[0] == "chat": return joueur and existe(lire(d_lob, sous)) != existe(lire(n_lob, sous))  # 11.28 : message d'un joueur, jamais réécrit
        if len(sous) == 2 and sous[0] == "donnees": return uid == sous[1] and joueur  # 11.9 (modèle du socle) : données d'un joueur, écrites par lui
        if sous[:1] == ["partie"]:  # 11.9 : règles de la partie SMOUT (regles/partie.json)
            sous = sous[1:]; d_par = d_lob.get("partie") or {}
            if len(sous) == 2 and sous[0] in ("match_data", "fini_states"): return uid == sous[1] and joueur
            if len(sous) == 3 and sous[0] == "round_wins": return uid == sous[2] and joueur
            if len(sous) == 2 and sous[0] == "piege_pret": return uid != sous[1] and participant(D, code, uid)
            if len(sous) == 3 and sous[0] == "piege_essais": return uid == sous[1] and not existe(lire(d_par, sous))
            if len(sous) == 3 and sous[0] == "piege_verdicts": return uid != sous[1] and not existe(lire(d_par, sous)) and participant(D, code, uid)
            if len(sous) == 3 and sous[0] == "piege_recap": return uid != sous[2] and not existe(lire(d_par, sous)) and participant(D, code, uid)
    return False

def valider(N, cible, uid=None):
    """Règles .validate touchées par l'écriture."""
    if cible[:1] == ["socle"]: return valider_socle(N, cible)
    if len(cible) >= 3 and cible[1] == "pseudos":  # 9.14
        n = lire(N, cible[:3])
        if existe(n) and not (isinstance(n, str) and len(cible[2]) <= 10): return False
    if len(cible) >= 3 and cible[1] == "horloge" and not isinstance(lire(N, cible[:3]), (int, float)): return False
    if len(cible) >= 3 and cible[1] == "index":
        n = lire(N, cible[:3])
        if existe(n):
            if not re.fullmatch(r"[0-9]{4}", cible[2]) or not all(k in n for k in ("owner", "maj", "version")): return False
            if set(n) - {"owner", "hote", "nb", "prive", "visible", "status", "version", "maj"}: return False
            if "nb" in n and not (isinstance(n["nb"], (int, float)) and 0 <= n["nb"] <= 8): return False  # 8 joueurs au plus (database.rules.json)
    if len(cible) >= 3 and cible[1] == "lobbies":
        lob = lire(N, cible[:3])
        if existe(lob):
            s = lob.get("settings")
            if s is not None and not all(k in s for k in ("host_id", "version")): return False  # 11.9 : modèle du socle
            for pid, p in (lob.get("players") or {}).items():
                if not isinstance(p, dict) or not isinstance(p.get("name"), str) or len(p["name"]) > 30: return False
                if "score" in p and not isinstance(p["score"], (int, float)): return False
                if "appareil" in p and not (isinstance(p["appareil"], str) and len(p["appareil"]) <= 16): return False  # 11.21 : socle 1.15
                if "theme" in p and not (isinstance(p["theme"], dict) and all(isinstance(v, str) and len(v) <= 9 for v in p["theme"].values())): return False  # 11.10 : socle 1.9
            for pid, sp in (lob.get("spectateurs") or {}).items():
                if not isinstance(sp, dict) or not isinstance(sp.get("name"), str) or len(sp["name"]) > 30: return False
            sous = cible[3:]
            if sous[:1] == ["chat"]:  # 11.28 : chat du salon (socle 1.18) : signé par son auteur, 1 à 120 caractères
                for i, m in (lob.get("chat") or {}).items():
                    if len(sous) > 1 and sous[1] != i: continue
                    if not isinstance(m, dict) or set(m) != {"uid", "pseudo", "texte", "t"} or m["uid"] != uid: return False
                    if not isinstance(m["pseudo"], str) or len(m["pseudo"]) > 30 or not isinstance(m["texte"], str) or not 1 <= len(m["texte"]) <= 120: return False
                    if not isinstance(m["t"], (int, float)) or isinstance(m["t"], bool) or m["t"] > maintenant() + 5000: return False
            if sous[:1] == ["partie"]: sous, lob = sous[1:], lob.get("partie") or {}  # 11.9 : données de la partie sous lobbies/<code>/partie
            v = lire(lob, sous) if sous else None
            if sous[:1] == ["piege_pret"] and len(sous) >= 2 and existe(lire(lob, sous[:2])) and not all(k in lire(lob, sous[:2]) for k in ("n", "p")): return False
            if sous[:1] == ["piege_essais"] and len(sous) == 3 and v is not None and not (isinstance(v, str) and re.fullmatch(r"[A-Z]+", v)): return False
            if sous[:1] == ["piege_verdicts"] and len(sous) == 3 and v is not None and not (isinstance(v, str) and re.fullmatch(r"[BMA]+", v)): return False
            if sous[:1] == ["piege_recap"] and len(sous) >= 3 and existe(lire(lob, sous[:3])) and not all(k in lire(lob, sous[:3]) for k in ("de", "mot")): return False
    if len(cible) >= 4 and cible[1] == "demandes":
        n = lire(N, cible[:4])
        if existe(n):
            if not isinstance(n, dict) or set(n) - {"name", "t", "preuve"} or not isinstance(n.get("name"), str) or len(n["name"]) > 30: return False
            if not isinstance(n.get("t"), (int, float)) or n["t"] > maintenant() + 5000: return False
    if len(cible) >= 3 and cible[1] == "codes_amis":
        n = lire(N, cible[:3])
        if existe(n) and (not re.fullmatch(r"[A-Z2-9]{6}", cible[2]) or not isinstance(n, str)): return False
    if len(cible) >= 3 and cible[1] == "profils":
        n = lire(N, cible[:3])
        if existe(n):
            if not isinstance(n, dict) or set(n) - {"pseudo", "code", "vu", "salon", "cree"}: return False
            if "pseudo" in n and not (isinstance(n["pseudo"], str) and len(n["pseudo"]) <= 30): return False
            if "vu" in n and not (isinstance(n["vu"], (int, float)) and n["vu"] <= maintenant() + 5000): return False
            if "salon" in n and not (isinstance(n["salon"], str) and len(n["salon"]) <= 4): return False
    if len(cible) >= 4 and cible[1] == "classements" and cible[2] in ("mdj", "marathon", "marathon_live"):  # 9.4
        n, d = lire(N, cible[:4]), lire(D := DATA, cible[:4])
        if existe(n):
            cles = {"mdj": ({"pseudo", "meilleure", "maj"}, {"actuelle", "jour", "gagne", "essais", "moyenne", "trouves", "temps"}), "marathon": ({"pseudo", "record", "score", "mots", "essais", "lmin", "lmax", "maj"}, {"difficile", "temps"}), "marathon_live": ({"pseudo", "score", "mots", "maj"}, {"temps"})}.get(cible[2])
            if not cles or not isinstance(n, dict) or not cles[0] <= set(n) or set(n) - cles[0] - cles[1]: return False
            if not isinstance(n["pseudo"], str) or len(n["pseudo"]) > 30 or not isinstance(n["maj"], (int, float)) or n["maj"] > maintenant() + 5000: return False
            if cible[2] == "marathon" and not (isinstance(n["record"], (int, float)) and 0 <= n["record"] <= 500): return False
            if cible[2] == "marathon" and "score" in n and not (isinstance(n["score"], (int, float)) and 0 <= n["score"] <= 10000000): return False  # 9.7
            if cible[2] == "marathon_live" and not (all(isinstance(n[k], (int, float)) and not isinstance(n[k], bool) for k in ("score", "mots")) and 0 <= n["score"] <= 10000000 and 0 <= n["mots"] <= 500): return False  # 11.18
            if cible[2] == "marathon_live" and "temps" in n and not (isinstance(n["temps"], (int, float)) and not isinstance(n["temps"], bool) and 0 <= n["temps"] <= 86400): return False  # 11.31
            if cible[2] == "marathon":  # 9.10 : mots et réglages de la meilleure partie
                for k, (a, b) in {"mots": (0, 500), "essais": (6, 7), "lmin": (6, 6), "lmax": (10, 10), "temps": (0, 86400)}.items():  # 10.10 : temps ; 11.30 : règle unique
                    if k in n and not (isinstance(n[k], (int, float)) and not isinstance(n[k], bool) and a <= n[k] <= b): return False
                if n["essais"] not in (6, 7) or ("difficile" in n and n["difficile"] is not False): return False
            if cible[2] == "mdj":
                m = n["meilleure"]
                if not isinstance(m, (int, float)) or m < 0: return False
                if existe(d): 
                    if m > d.get("meilleure", 0) + 1 + (maintenant() - (d.get("maj") or 0)) / 86400000: return False
                elif m > 365: return False
                if "actuelle" in n and not (isinstance(n["actuelle"], (int, float)) and 0 <= n["actuelle"] <= m): return False
                if any(k in n and not (isinstance(n[k], str) and len(n[k]) <= 10) for k in ("jour", "gagne")): return False  # 9.6
                if "gagne" in n and not (isinstance(n["gagne"], str) and len(n["gagne"]) <= 10): return False  # 10.5
                if "essais" in n and not (isinstance(n["essais"], (int, float)) and 0 <= n["essais"] <= 8): return False
                if "moyenne" in n and not (isinstance(n["moyenne"], (int, float)) and 1 <= n["moyenne"] <= 8): return False  # 9.8
                if "trouves" in n and not (isinstance(n["trouves"], (int, float)) and 0 <= n["trouves"] <= 100000): return False  # 9.11
                if "temps" in n and not (isinstance(n["temps"], (int, float)) and 0 < n["temps"] <= 86400): return False  # 9.24
    if len(cible) >= 5 and cible[1] == "classements" and cible[2] == "hebdo":  # 9.25
        n = lire(N, cible[:5])
        if not re.fullmatch(r"[0-9]{4}-[0-9]{2}-[0-9]{2}", cible[3]): return False
        if existe(n):
            if not isinstance(n, dict) or not {"pseudo", "mots", "maj"} <= set(n) or set(n) - {"pseudo", "mots", "maj", "moyenne", "temps", "actuelle", "jour", "gagne", "essais"}: return False
            if not isinstance(n["pseudo"], str) or len(n["pseudo"]) > 30 or not isinstance(n["maj"], (int, float)) or n["maj"] > maintenant() + 5000: return False
            nb = lambda k, a, b, ouvert=False: k not in n or (isinstance(n[k], (int, float)) and not isinstance(n[k], bool) and (a < n[k] if ouvert else a <= n[k]) and n[k] <= b)
            if not (nb("mots", 0, 7) and nb("moyenne", 1, 8) and nb("temps", 0, 86400, True) and nb("actuelle", 0, 365) and nb("essais", 0, 8)): return False
            if "jour" in n and not (isinstance(n["jour"], str) and len(n["jour"]) <= 10): return False
    if len(cible) >= 4 and cible[1] == "mdj_grilles":  # 10.6
        n = lire(N, cible[:4])
        if existe(n):
            if not re.fullmatch(r"[0-9]{4}-[0-9]{2}-[0-9]{2}", cible[2]) or not isinstance(n, dict) or not {"v", "e", "l"} <= set(n) or set(n) - {"v", "e", "l", "t"}: return False
            if "t" in n and not (isinstance(n["t"], str) and len(n["t"]) <= 80): return False  # 11.16 : temps de chaque essai
            if not isinstance(n["v"], bool) or not (isinstance(n["e"], (int, float)) and not isinstance(n["e"], bool) and 0 <= n["e"] <= 8) or not (isinstance(n["l"], str) and len(n["l"]) <= 300): return False
    if len(cible) >= 3 and cible[1] == "podiums":  # 9.25
        n = lire(N, cible[:3])
        if existe(n):
            if not re.fullmatch(r"[0-9]{4}-[0-9]{2}-[0-9]{2}", cible[2]) or not isinstance(n, dict) or not {"p1", "nb"} <= set(n) or set(n) - {"p1", "p2", "p3", "nb"}: return False
            if not (isinstance(n["nb"], (int, float)) and 1 <= n["nb"] <= 100000): return False
            for k in ("p1", "p2", "p3"):
                if k not in n: continue
                p = n[k]
                if not isinstance(p, dict) or not {"uid", "pseudo", "mots"} <= set(p) or set(p) - {"uid", "pseudo", "mots", "moyenne", "temps"} or not isinstance(p["uid"], str) or not isinstance(p["pseudo"], str) or len(p["pseudo"]) > 30: return False
                if "moyenne" in p and not (isinstance(p["moyenne"], (int, float)) and 1 <= p["moyenne"] <= 8): return False  # 9.26
                if "temps" in p and not (isinstance(p["temps"], (int, float)) and 0 < p["temps"] <= 86400): return False
                if not (isinstance(p["mots"], (int, float)) and 0 <= p["mots"] <= 7) or not existe(lire(N, ["smout", "classements", "hebdo", cible[2], p["uid"]])): return False
            if lire(N, ["smout", "classements", "hebdo", cible[2], n["p1"]["uid"], "mots"]) != n["p1"]["mots"]: return False
    if len(cible) >= 4 and cible[1] == "amis":
        n = lire(N, cible[:4])
        if existe(n) and (n is not True or cible[2] == cible[3]): return False
    if len(cible) >= 4 and cible[1] in ("amis_demandes", "invitations"):
        n = lire(N, cible[:4])
        if existe(n):
            cles = {"pseudo", "t"} if cible[1] == "amis_demandes" else {"de", "pseudo", "t"}
            if not isinstance(n, dict) or set(n) != cles or not isinstance(n.get("pseudo"), str) or len(n["pseudo"]) > 30: return False
            if not isinstance(n.get("t"), (int, float)) or n["t"] > maintenant() + 5000: return False
    if len(cible) >= 3 and cible[1] == "push":  # 10.0 : abonnements, préférences et dernier mot du jour joué
        n = lire(N, cible[:3])
        if existe(n):
            if not isinstance(n, dict) or set(n) - {"abos", "prefs", "joue", "diag"}: return False
            for i, d in (n.get("diag") or {}).items():  # 11.11 : état des notifications relevé par chaque appareil au lancement
                if not isinstance(d, dict) or not {"t", "v", "etape"} <= set(d) or set(d) - {"t", "v", "perm", "abo", "etape", "err", "h"} or len(str(i)) > 20: return False
                if not (isinstance(d["t"], (int, float)) and d["t"] <= maintenant() + 5000): return False
                if any(k in d and not (isinstance(d[k], str) and len(d[k]) <= m) for k, m in (("v", 10), ("perm", 10), ("abo", 12), ("etape", 30), ("err", 120), ("h", 3000))): return False
            abos = n.get("abos")
            if abos is not None and not isinstance(abos, dict): return False
            for i, a in (abos or {}).items():
                if not isinstance(a, dict) or not {"e", "k", "a"} <= set(a) or set(a) - {"e", "k", "a", "t"} or len(str(i)) > 40: return False
                if not (isinstance(a["e"], str) and a["e"].startswith("https://") and len(a["e"]) <= 800 and isinstance(a["k"], str) and len(a["k"]) <= 120 and isinstance(a["a"], str) and len(a["a"]) <= 40): return False
                if "t" in a and not (isinstance(a["t"], (int, float)) and a["t"] <= maintenant() + 5000): return False
            pr = n.get("prefs")
            if pr is not None:
                if not isinstance(pr, dict) or set(pr) - {"ami", "accepte", "invitation", "marathon", "rappel", "heure", "fuseau"}: return False
                if any(k in pr and not isinstance(pr[k], bool) for k in ("ami", "accepte", "invitation", "marathon", "rappel")): return False
                if "heure" in pr and not (isinstance(pr["heure"], (int, float)) and not isinstance(pr["heure"], bool) and 0 <= pr["heure"] <= 23): return False
                if "fuseau" in pr and not (isinstance(pr["fuseau"], str) and len(pr["fuseau"]) <= 60): return False
            j = n.get("joue")
            if j is not None:
                if not isinstance(j, dict) or "date" not in j or set(j) - {"date", "serie"} or not (isinstance(j["date"], str) and len(j["date"]) == 10): return False
                if "serie" in j and not (isinstance(j["serie"], (int, float)) and not isinstance(j["serie"], bool) and 0 <= j["serie"] <= 100000): return False
    if len(cible) >= 3 and cible[1] == "comptes":
        n = lire(N, cible[:3])
        if existe(n) and not (isinstance(n, dict) and "maj" in n and isinstance(n.get("donnees"), str)): return False
    if len(cible) >= 5 and cible[1] == "pieges":
        n = lire(N, cible[:5])
        if existe(n):
            reg = lire(N, ["smout", "lobbies", cible[2], "settings"]) or {}
            if not isinstance(n, dict) or set(n) - {"mot", "de", "auto"} or "mot" not in n or "de" not in n: return False
            m = n["mot"]
            if not isinstance(m, str) or not re.fullmatch(r"[A-Z]+", m) or not isinstance(n["de"], str): return False
            if not (reg.get("min", 0) <= len(m) <= reg.get("max", 0)): return False
            if "auto" in n and not isinstance(n["auto"], bool): return False
    return True

# ---------------------------------------------------------------- règles /socle (11.5 : traduction de SOCLE_JEUX/database.rules.json)
def peut_lire_socle(uid, p):
    if len(p) >= 2 and p[1] in ("pseudos", "codes_amis"): return True
    if len(p) >= 3 and p[1] == "profils": return True
    if len(p) >= 3 and p[1] in ("amis", "comptes"): return p[2] == uid
    if len(p) >= 3 and p[1] == "amis_demandes": return p[2] == uid or (len(p) >= 4 and p[3] == uid)  # ses demandes ; celle qu'on a envoyée
    return False

def regle_socle(uid, niveau, D, N):
    d, n = lire(D, niveau), lire(N, niveau)
    if len(niveau) == 3 and niveau[1] in ("pseudos", "codes_amis"):  # pris par un seul (et pas réservé par un autre dans /v7), libéré par lui seul
        v7 = lire(D, ["v7", niveau[1], niveau[2]])
        return ((not existe(d) and n == uid and v7 in (None, uid)) or (not existe(n) and d == uid)
                or (niveau[1] == "pseudos" and d == uid and n == uid))
    if len(niveau) == 3 and niveau[1] in ("profils", "comptes", "horloge"): return niveau[2] == uid
    if len(niveau) == 4 and niveau[1] == "amis":
        u, a = niveau[2], niveau[3]
        if uid == u: return (not existe(n) or existe(lire(D, ["socle", "amis_demandes", u, a])) or existe(lire(D, ["socle", "amis", a, u]))
                             or existe(lire(D, ["v7", "amis", u, a])))
        return uid == a and (not existe(n) or existe(lire(D, ["socle", "amis_demandes", a, u])))
    if len(niveau) == 4 and niveau[1] == "amis_demandes":
        cible, de = niveau[2], niveau[3]
        return ((uid == de and de != cible and (not existe(n) or not existe(lire(D, ["socle", "amis", cible, de]))))
                or (uid == cible and (not existe(n) or existe(lire(D, ["v7", "amis_demandes", cible, de])))))  # recopie d'une demande reçue dans /v7
    return False

def valider_socle(N, cible):
    t_ok = lambda x: isinstance(x, (int, float)) and not isinstance(x, bool) and x <= maintenant() + 5000
    s_ok = lambda x, m: isinstance(x, str) and len(x) <= m
    if len(cible) >= 3 and cible[1] == "pseudos":
        n = lire(N, cible[:3])
        if existe(n) and not (isinstance(n, str) and len(cible[2]) <= 10): return False
    if len(cible) >= 3 and cible[1] == "codes_amis":
        n = lire(N, cible[:3])
        if existe(n) and (not re.fullmatch(r"[A-Z2-9]{6}", cible[2]) or not isinstance(n, str)): return False
    if len(cible) >= 3 and cible[1] == "profils":
        n = lire(N, cible[:3])
        if existe(n):
            if not isinstance(n, dict) or set(n) - {"pseudo", "code", "vu", "cree", "jeu", "salon"}: return False
            if "pseudo" in n and not s_ok(n["pseudo"], 30): return False
            if "code" in n and not s_ok(n["code"], 8): return False
            if "vu" in n and not t_ok(n["vu"]): return False
            if "cree" in n and not isinstance(n["cree"], (int, float)): return False
            if "jeu" in n and not (isinstance(n["jeu"], str) and re.fullmatch(r"[a-z0-9_]{0,20}", n["jeu"])): return False
            if "salon" in n and not s_ok(n["salon"], 8): return False
    if len(cible) >= 4 and cible[1] == "amis":
        n = lire(N, cible[:4])
        if existe(n) and (n is not True or cible[2] == cible[3]): return False
    if len(cible) >= 4 and cible[1] == "amis_demandes":
        n = lire(N, cible[:4])
        if existe(n) and (not isinstance(n, dict) or set(n) != {"pseudo", "t"} or not s_ok(n["pseudo"], 30) or not t_ok(n["t"])): return False
    if len(cible) >= 3 and cible[1] == "horloge":
        n = lire(N, cible[:3])
        if existe(n) and not t_ok(n): return False
    return True

def autorise(uid, ecritures):
    """ecritures = [(chemin, valeur)] appliquées ensemble (PATCH multi-chemins)."""
    N = copy.deepcopy(DATA)
    for p, v in ecritures: ecrire(N, p, resoudre(v))
    nettoyer(N)
    for p, v in ecritures:
        if not any(regle_ecriture(uid, p[:i], DATA, N) for i in range(1, len(p) + 1)): return None, p
        if not valider(N, p, uid): return None, p
    return N, None

class H(BaseHTTPRequestHandler):
    def log_message(self, *a): pass
    def rep(self, code, obj):
        if TRACE and self.command != "OPTIONS":
            TRACE.write(f"{time.strftime('%H:%M:%S')}.{int(time.time()*1000)%1000:03d} {code} {self.command} {urlparse(self.path).path} {json.dumps(obj)[:120]}\n"); TRACE.flush()
        b = json.dumps(obj).encode()
        self.send_response(code); self.send_header("Content-Type", "application/json"); self.send_header("Access-Control-Allow-Origin", "*")
        self.send_header("Content-Length", str(len(b))); self.end_headers(); self.wfile.write(b)
    def corps(self):
        n = int(self.headers.get("Content-Length") or 0); return self.rfile.read(n).decode() if n else ""
    def chemin(self):
        u = urlparse(self.path); q = parse_qs(u.query)
        tok = (q.get("auth") or [""])[0]
        uid = tok[4:] if tok.startswith("tok-") else None
        return [unquote(x) for x in u.path.rsplit(".json", 1)[0].split("/") if x], uid  # (comme Firebase : clés décodées)
    def refus(self, m, p, uid):
        JOURNAL.write(f"{time.strftime('%H:%M:%S')} REFUS {m} /{'/'.join(p)} uid={uid}\n"); JOURNAL.flush(); self.rep(401, {"error": "Permission denied"})
    def do_OPTIONS(self):
        self.send_response(204); self.send_header("Access-Control-Allow-Origin", "*"); self.send_header("Access-Control-Allow-Methods", "*"); self.send_header("Access-Control-Allow-Headers", "*"); self.end_headers()
    def do_POST(self):
        global DATA
        b = self.corps(); u = urlparse(self.path)
        if u.path == "/__vieillir":
            ms = int(parse_qs(u.query)["ms"][0])
            def v(n):
                if isinstance(n, dict):
                    for k, x in n.items():
                        if k in ("maj", "last_seen") and isinstance(x, (int, float)): n[k] = x - ms
                        else: v(x)
            with LOCK: v(DATA)
            return self.rep(200, True)
        if u.path == "/__supprimer":  # admin : retire un nœud (ex. joueur exclu)
            ch = [x for x in parse_qs(u.query)["chemin"][0].split("/") if x]
            with LOCK:
                n = DATA
                for k in ch[:-1]: n = n.get(k, {})
                n.pop(ch[-1], None)
            return self.rep(200, True)
        if u.path == "/__ecrire":  # admin : écriture sans règles (anciennes données /v7 des tests)
            ch = [x for x in parse_qs(u.query)["chemin"][0].split("/") if x]
            with LOCK: DATA = ecrire(DATA, ch, resoudre(json.loads(b or "null")))
            return self.rep(200, True)
        if u.path == "/__reset":
            with LOCK: DATA = {}
            return self.rep(200, True)
        if "token" in self.path:  # renouvellement : même joueur (comme Firebase), à partir du jeton de rafraîchissement
            ancien = (parse_qs(b).get("refresh_token") or [""])[0]
            if ancien in EMIS: uid = ancien[2:]; return self.rep(200, {"id_token": "tok-" + uid, "refresh_token": ancien, "user_id": uid, "expires_in": "3600"})
            return self.rep(400, {"error": "INVALID_REFRESH_TOKEN"})
        try: corps = json.loads(b or "{}")
        except ValueError: corps = {}
        err = lambda m: self.rep(400, {"error": {"code": 400, "message": m}})
        jeton = lambda uid, **x: self.rep(200, dict({"idToken": "tok-" + uid, "refreshToken": "r-" + uid, "localId": uid, "expiresIn": "3600"}, **x))
        email = str(corps.get("email") or "").strip().lower()
        if corps.get("requestType") == "PASSWORD_RESET":  # mot de passe oublié (Firebase répond 200 même si l'adresse est inconnue)
            return self.rep(200, {"email": email}) if "@" in email else err("INVALID_EMAIL")
        if (parse_qs(u.query).get("op") or [""])[0] == "update" and corps.get("email"):  # comme le vrai projet (protection contre l'énumération des e-mails)
            return err("OPERATION_NOT_ALLOWED : Please verify the new email before changing email.")
        if corps.get("idToken") and "password" in corps:  # création du compte = rattachement du joueur anonyme (même uid)
            uid = str(corps["idToken"])[4:]
            if "@" not in email or "." not in email.split("@")[-1]: return err("INVALID_EMAIL")
            if len(str(corps["password"])) < 6: return err("WEAK_PASSWORD : Password should be at least 6 characters")
            if email in COMPTES and COMPTES[email][1] != uid: return err("EMAIL_EXISTS")
            COMPTES[email] = [str(corps["password"]), uid]; EMIS.add("r-" + uid)
            return jeton(uid, email=email)
        if "password" in corps:  # connexion à un compte existant
            c = COMPTES.get(email)
            if "@" not in email: return err("INVALID_EMAIL")
            if not c or c[0] != str(corps["password"]): return err("INVALID_LOGIN_CREDENTIALS")
            EMIS.add("r-" + c[1]); return jeton(c[1], email=email, registered=True)
        uid = f"uid{next(UIDS):03d}"; EMIS.add("r-" + uid)
        jeton(uid)
    def do_GET(self):
        p, uid = self.chemin()
        if p[:1] == ["__admin"] or (not p and not uid):
            with LOCK: return self.rep(200, copy.deepcopy(DATA))
        if not peut_lire(uid, p): return self.refus("GET", p, uid)
        if "text/event-stream" in (self.headers.get("Accept") or ""): return self.flux(p, uid)
        with LOCK: self.rep(200, copy.deepcopy(lire(DATA, p)))
    def flux(self, p, uid):
        """Flux temps réel comme Firebase (EventSource) : « put » du nœud entier, puis un « put » par enfant direct modifié
        (ou « patch » quand plusieurs changent ensemble), « keep-alive » toutes les 15 s, « cancel » si la lecture n'est plus permise."""
        self.send_response(200); self.send_header("Content-Type", "text/event-stream"); self.send_header("Cache-Control", "no-cache")
        self.send_header("Access-Control-Allow-Origin", "*"); self.end_headers()
        def ev(nom, data): self.wfile.write(f"event: {nom}\ndata: {json.dumps(data)}\n\n".encode()); self.wfile.flush()
        try:
            with LOCK: avant = copy.deepcopy(lire(DATA, p))
            ev("put", {"path": "/", "data": avant}); vu = time.time()
            while True:
                time.sleep(0.05)
                if not peut_lire(uid, p): ev("cancel", None); return
                with LOCK: n = copy.deepcopy(lire(DATA, p))
                if n != avant:
                    if isinstance(n, dict) and isinstance(avant, dict):
                        ch = {k: n.get(k) for k in set(n) | set(avant) if n.get(k) != avant.get(k)}
                        if len(ch) == 1: k, v = next(iter(ch.items())); ev("put", {"path": "/" + k, "data": v})
                        else: ev("patch", {"path": "/", "data": ch})
                    else: ev("put", {"path": "/", "data": n})
                    avant = n; vu = time.time()
                elif time.time() - vu > 15: ev("keep-alive", None); vu = time.time()
        except (BrokenPipeError, ConnectionResetError, OSError): return
    def ecrire_req(self, m, ecritures, p, uid, reponse):
        global DATA
        with LOCK:
            N, bloque = autorise(uid, ecritures)
            if N is None: return self.refus(m, bloque, uid)
            DATA = N; self.rep(200, reponse)
    def do_PUT(self):
        p, uid = self.chemin(); v = json.loads(self.corps() or "null"); self.ecrire_req("PUT", [(p, v)], p, uid, resoudre(v))
    def do_PATCH(self):
        p, uid = self.chemin(); v = json.loads(self.corps() or "{}")
        self.ecrire_req("PATCH", [(p + [x for x in k.split("/") if x], x2) for k, x2 in v.items()], p, uid, resoudre(v))
    def do_DELETE(self):
        p, uid = self.chemin(); self.ecrire_req("DELETE", [(p, None)], p, uid, None)

if __name__ == "__main__":
    port = int(sys.argv[1]) if len(sys.argv) > 1 else 9000
    ThreadingHTTPServer.daemon_threads = True  # les flux ouverts ne bloquent pas l'arrêt
    ThreadingHTTPServer(("127.0.0.1", port), H).serve_forever()
