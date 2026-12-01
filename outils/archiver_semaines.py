"""Reconstitue le classement hebdomadaire du mot du jour à partir de l'historique des comptes, pour une semaine ARCHIVÉE (positions de la semaine dernière + podium)
et pour la semaine EN COURS (recommencée depuis son lundi). Lancé à la main depuis GitHub Actions ; simulation par défaut (rien n'est écrit sans --appliquer).
La clé du compte de service est dans le secret GitHub FIREBASE_SA : jamais dans le dépôt ni dans une conversation.
Usage : FIREBASE_SA='{...}' python outils/archiver_semaines.py LUNDI_ARCHIVE LUNDI_COURANT [--appliquer] [--maj] [--surcharge PSEUDO=mots/moyenne ...]   (ex. 2026-11-23 2026-11-30)
--surcharge : remplace les valeurs reconstituées d'un joueur de la semaine archivée (jours disparus de son historique, connus autrement) ;
--maj : réécrit les lignes et le podium déjà archivés (sans --maj, ce qui existe n'est pas touché).
Règles : on garde la 1re partie de chaque jour (comme synchroSemaine du jeu), raté = 8 essais ; la semaine en cours ne remplace jamais une ligne déjà envoyée par un joueur ;
le podium de la semaine archivée n'est écrit que s'il n'existe pas."""
import datetime, json, os, sys
from zoneinfo import ZoneInfo
import requests
from google.oauth2 import service_account
from google.auth.transport.requests import Request

BASE = "https://smout-multi-default-rtdb.europe-west1.firebasedatabase.app/v7"
cle = os.environ.get("FIREBASE_SA", "").strip()
if not cle: sys.exit("Secret FIREBASE_SA absent.")
surcharges = {}
for i, a in enumerate(sys.argv):
    if a == "--surcharge" and i + 1 < len(sys.argv):
        p, v = sys.argv[i + 1].split("="); mots, moy = v.split("/"); surcharges[p.strip().upper()] = (int(mots), float(moy))
args = [a for k, a in enumerate(sys.argv[1:], 1) if not a.startswith("--") and not (sys.argv[k - 1] == "--surcharge")]; appliquer = "--appliquer" in sys.argv; maj = "--maj" in sys.argv
if len(args) != 2: sys.exit("Usage : archiver_semaines.py LUNDI_ARCHIVE LUNDI_COURANT [--appliquer]")
archive, courante = args
for d in (archive, courante):
    if datetime.date.fromisoformat(d).weekday() != 0: sys.exit(f"{d} n'est pas un lundi.")
cred = service_account.Credentials.from_service_account_info(json.loads(cle), scopes=[
    "https://www.googleapis.com/auth/firebase.database", "https://www.googleapis.com/auth/userinfo.email"])
cred.refresh(Request()); h = {"Authorization": f"Bearer {cred.token}"}
def req(m, chemin, **kw):
    r = requests.request(m, f"{BASE}/{chemin}.json", headers=h, timeout=60, **kw)
    if r.status_code != 200: sys.exit(f"{m} {chemin} : {r.status_code} {r.text[:200]}")
    return r.json()
auj = datetime.datetime.now(ZoneInfo("Europe/Paris")).date().isoformat()
comptes = req("GET", "comptes") or {}; cl = req("GET", "classements/mdj") or {}
def semaine(historique, lundi):
    fin = (datetime.date.fromisoformat(lundi) + datetime.timedelta(days=6)).isoformat(); vus = {}; essais_jour = None
    for x in reversed(historique or []):  # du plus ancien au plus récent : la 1re partie du jour est gardée
        if x.get("g") == "mdj" and lundi <= (x.get("d") or "") <= fin and x["d"] not in vus: vus[x["d"]] = x
    w = {"parties": 0, "mots": 0, "essais_total": 0}
    for x in vus.values():
        w["parties"] += 1
        if x.get("v"): w["mots"] += 1; w["essais_total"] += int(x.get("e") or 8)
        else: w["essais_total"] += 8
    x = vus.get(auj)
    return w, (({"jour": auj, "essais": min(8, int(x.get("e") or 1)) if x.get("v") else 0}) if x else {})
def lignes(lundi):
    out = {}
    surcharge = surcharges if lundi == archive else {}
    for uid, c in comptes.items():
        try: d = json.loads((c or {}).get("donnees") or "{}")
        except Exception: continue
        w, jour = semaine((d.get("stats") or {}).get("historique"), lundi)
        if not w["parties"]: continue
        pseudo = ((cl.get(uid) or {}).get("pseudo") or d.get("pseudo") or "?")
        l = {"pseudo": str(pseudo)[:30], "mots": min(7, w["mots"]), "moyenne": max(1, min(8, round(w["essais_total"] / w["parties"], 2)))}
        L = (d.get("stats") or {}).get("mdj") or {}  # temps des mots du jour trouvés depuis la 9.24 (pas de temps par partie dans l'historique) : seulement pour la semaine en cours
        if lundi == courante and (L.get("temps_nb") or 0) > 0 and (L.get("temps_total") or 0) > 0 and w["mots"] > 0: l["temps"] = max(1, min(86400, round(L["temps_total"] / L["temps_nb"])))
        if l["pseudo"].upper() in surcharge: l["mots"], l["moyenne"] = min(7, surcharge[l["pseudo"].upper()][0]), surcharge[l["pseudo"].upper()][1]
        out[uid] = (l, jour)
    return out
def diagnostic():
    """Joueurs dont l'historique (30 dernières parties) est plus court que leur nombre de mots du jour joués : des jours anciens ont pu disparaître."""
    print("\n=== VÉRIFICATION DE L'HISTORIQUE (parties du mot du jour connues / dans l'historique)")
    for uid, c in comptes.items():
        try: d = json.loads((c or {}).get("donnees") or "{}")
        except Exception: continue
        st = d.get("stats") or {}; m = st.get("mdj") or {}; hist = [x for x in (st.get("historique") or []) if x.get("g") == "mdj"]
        dates = sorted({x.get("d") for x in hist})
        pseudo = ((cl.get(uid) or {}).get("pseudo") or d.get("pseudo") or "?")
        manque = int(m.get("parties") or 0) - len(dates)
        print(f"  {pseudo} : {m.get('parties')} partie(s) en tout, {len(dates)} jour(s) dans l'historique ({dates[0] if dates else '–'} → {dates[-1] if dates else '–'})" + (f"  ⚠ {manque} jour(s) plus ancien(s) absent(s)" if manque > 0 else ""))
def classement(l): return sorted(l.items(), key=lambda kv: (-kv[1][0]["mots"], kv[1][0]["moyenne"], kv[1][0]["pseudo"]))
for titre, lundi in (("SEMAINE ARCHIVÉE", archive), ("SEMAINE EN COURS", courante)):
    print(f"\n=== {titre} (lundi {lundi})")
    for i, (u, (l, _)) in enumerate(classement(lignes(lundi)), 1): print(f"  {i}. {l['pseudo']} — {l['mots']} mot(s), moyenne {l['moyenne']}" + (f", temps moyen {l['temps']} s" if l.get("temps") else ", temps moyen inconnu"))
diagnostic()
if not appliquer: print("\n(simulation : rien n'a été écrit ; relancer avec « appliquer » pour écrire)"); sys.exit(0)
# --- écriture
a = classement(lignes(archive)); existants = req("GET", f"classements/hebdo/{archive}") or {}
for u, (l, _) in a:
    if maj or u not in existants: req("PUT", f"classements/hebdo/{archive}/{u}", data=json.dumps(dict(l, maj={".sv": "timestamp"})))
if a and a[0][1][0]["mots"] > 0 and (maj or req("GET", f"podiums/{archive}") is None):
    p = {"nb": len(a)}
    for i, (u, (l, _)) in enumerate(a[:3]): p[f"p{i + 1}"] = dict({"uid": u, "pseudo": l["pseudo"], "mots": l["mots"], "moyenne": l["moyenne"]}, **({"temps": l["temps"]} if l.get("temps") else {}))
    req("PUT", f"podiums/{archive}", data=json.dumps(p)); print("Podium archivé :", [x["pseudo"] for k, x in p.items() if k != "nb"])
existants = req("GET", f"classements/hebdo/{courante}") or {}
for u, (l, jour) in lignes(courante).items():
    if u in existants:  # le joueur a déjà envoyé sa ligne : on ne l'écrase pas ; on y ajoute seulement le temps moyen s'il manque
        if l.get("temps") and not (existants[u] or {}).get("temps"): req("PATCH", f"classements/hebdo/{courante}/{u}", data=json.dumps({"temps": l["temps"]}))
        continue
    ligne = dict(l, maj={".sv": "timestamp"}, **jour); serie = (cl.get(u) or {}).get("actuelle")
    if isinstance(serie, (int, float)): ligne["actuelle"] = min(365, int(serie))
    req("PUT", f"classements/hebdo/{courante}/{u}", data=json.dumps(ligne))
print("Écrit.")
