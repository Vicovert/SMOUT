"""Corrige le mot du jour d'un joueur pour un jour de la semaine en cours, depuis GitHub Actions (corriger-jour-mdj.yml) :
trouvé / raté / supprimé, nombre d'essais, temps. Met à jour ensemble :
- le compte (comptes/<uid> : stats.mdj_sem et son détail par jour, historique, statistiques du mot du jour) : l'appareil du joueur
  relit le compte (au plus 30 s, version 10.2 ou plus) et repart des valeurs corrigées ;
- sa ligne du classement de la semaine (classements/hebdo/<lundi>/<uid>) : mots, moyenne d'essais, temps moyen.
Temps d'un jour joué avant la 10.2 (non enregistré jour par jour) : remplacé par le temps moyen de la semaine pour le calcul.
La clé du compte de service est dans le secret GitHub FIREBASE_SA : jamais dans le dépôt ni dans une conversation.
Usage : FIREBASE_SA='{...}' python outils/corriger_jour_mdj.py PSEUDO DATE ACTION [ESSAIS] [TEMPS] [SERIE] [--simulation]
  DATE : AAAA-MM-JJ ou « aujourd'hui » ; ACTION : trouve | rate | supprimer | inchange (le jour ne change pas : seulement la série) ;
  ESSAIS : 1 à 7 ; TEMPS : mm:ss ou secondes (facultatif) ; SERIE : flammes à afficher aujourd'hui (facultatif, même règle que corriger_serie_mdj.py)"""
import datetime, json, os, sys
from urllib.parse import quote
from zoneinfo import ZoneInfo
import requests
from google.oauth2 import service_account
from google.auth.transport.requests import Request

RACINE_BASE = "https://smout-multi-default-rtdb.europe-west1.firebasedatabase.app"
BASE = RACINE_BASE + "/smout"  # 11.6 : dossier de SMOUT (avant /v7, en lecture seule)
args = [a for a in sys.argv[1:] if not a.startswith("--")]; simulation = "--simulation" in sys.argv
if len(args) < 3: sys.exit(__doc__)
pseudo, date, action = args[0].strip().upper(), args[1].strip().lower(), args[2].strip().lower()
essais = args[3].strip() if len(args) > 3 else ""; temps_txt = args[4].strip() if len(args) > 4 else ""
serie_txt = args[5].strip() if len(args) > 5 else ""
if serie_txt and (not serie_txt.isdigit() or not 0 <= int(serie_txt) <= 365): sys.exit("SERIE : un nombre de flammes entre 0 et 365.")
serie = int(serie_txt) if serie_txt else None
auj = datetime.datetime.now(ZoneInfo("Europe/Paris")).date()
if date in ("", "aujourd'hui", "aujourdhui", "auj"): date = auj.isoformat()
try: jour = datetime.date.fromisoformat(date)
except ValueError: sys.exit(f"Date invalide : {date} (format AAAA-MM-JJ).")
lundi = (auj - datetime.timedelta(days=auj.weekday())).isoformat()
if not (lundi <= jour.isoformat() <= auj.isoformat()): sys.exit(f"Le {date} n'est pas dans la semaine en cours (du {lundi} à aujourd'hui).")
action = {"trouvé": "trouve", "trouve": "trouve", "raté": "rate", "rate": "rate", "supprimer": "supprimer", "supprimé": "supprimer", "inchangé": "inchange", "inchange": "inchange"}.get(action)
if not action: sys.exit("ACTION : trouve, rate, supprimer ou inchange.")
if action == "inchange" and serie is None: sys.exit("« inchangé » ne sert qu'à corriger la série : indique la SERIE.")
e_new = None
if action == "trouve":
    if not essais.isdigit() or not 1 <= int(essais) <= 7: sys.exit("Pour « trouvé », indique le nombre d'essais (1 à 7).")
    e_new = int(essais)
t_new = None
if temps_txt and action == "trouve":
    try:
        if ":" in temps_txt: m, s_ = temps_txt.split(":"); t_new = int(m) * 60 + int(s_)
        else: t_new = int(temps_txt)
    except ValueError: sys.exit("Temps invalide : mm:ss ou un nombre de secondes.")
    if not 1 <= t_new <= 86400: sys.exit("Temps invalide (entre 1 s et 24 h).")

cle = os.environ.get("FIREBASE_SA", "").strip()
if not cle: sys.exit("Secret FIREBASE_SA absent.")
cred = service_account.Credentials.from_service_account_info(json.loads(cle), scopes=[
    "https://www.googleapis.com/auth/firebase.database", "https://www.googleapis.com/auth/userinfo.email"])
cred.refresh(Request()); h = {"Authorization": f"Bearer {cred.token}"}
def req(m, chemin, data=None):
    r = requests.request(m, (RACINE_BASE + chemin if chemin.startswith("/") else f"{BASE}/{chemin}") + ".json", headers=h, timeout=30, data=None if data is None else json.dumps(data))
    if r.status_code != 200: sys.exit(f"{m} {chemin} : {r.status_code} {r.text[:200]}")
    return r.json()

# --- le joueur (pseudo réservé, sinon profils publics) et son compte
uids = set(); u = req("GET", f"/socle/pseudos/{quote(pseudo, safe='')}") or req("GET", f"/v7/pseudos/{quote(pseudo, safe='')}")  # pseudo réservé sous /socle, sinon (ancien compte) sous /v7
if isinstance(u, str): uids.add(u)
for k, v in list((req("GET", "/socle/profils") or {}).items()) + list((req("GET", "/v7/profils") or {}).items()):
    if isinstance(v, dict) and str(v.get("pseudo", "")).strip().upper() == pseudo: uids.add(k)
comptes = [(x, c) for x in sorted(uids) for c in [req("GET", f"comptes/{x}") or {}] if isinstance(c, dict) and c.get("donnees")]
if not comptes: sys.exit(f"Aucun compte pour le pseudo {pseudo} : vérifie l'orthographe.")
if len(comptes) > 1: sys.exit("Plusieurs comptes portent ce pseudo : rien n'est modifié (demande à Claude).")
uid, c = comptes[0]; d = json.loads(c["donnees"]); st = d.setdefault("stats", {})

def appliquer_serie(d):
    """Série du mot du jour = SERIE aujourd'hui : dernier gagné = aujourd'hui s'il l'a gagné (après correction), sinon hier."""
    st = d.setdefault("stats", {}); L = st.setdefault("mdj", {}); a = auj.isoformat()
    gagne = any(x.get("g") == "mdj" and x.get("d") == a and x.get("v") for x in st.get("historique") or [])
    print(f"Série avant : {d.get('mdj_serie')} (dernier gagné {d.get('mdj_dernier_gagne')}) → après : {serie} flamme(s) aujourd'hui" + ("" if gagne else f" ({serie + 1} s'il gagne aujourd'hui)"))
    d["mdj_serie"] = serie; d["mdj_dernier_gagne"] = a if gagne else (auj - datetime.timedelta(days=1)).isoformat()
    L["serie"] = serie; L["meilleure_serie"] = max(int(L.get("meilleure_serie") or 0), serie)
def ecrire_serie_classements():
    cl = req("GET", f"classements/mdj/{uid}")
    if isinstance(cl, dict): req("PATCH", f"classements/mdj/{uid}", {"actuelle": serie, "gagne": d["mdj_dernier_gagne"], "meilleure": max(int(cl.get("meilleure") or 0), serie)})
    if isinstance(req("GET", f"classements/hebdo/{lundi}/{uid}"), dict): req("PATCH", f"classements/hebdo/{lundi}/{uid}", {"actuelle": serie, "gagne": d["mdj_dernier_gagne"]})

if action == "inchange":  # seulement la série
    appliquer_serie(d)
    if simulation: print("SIMULATION : rien n'est écrit."); sys.exit(0)
    req("PATCH", f"comptes/{uid}", {"donnees": json.dumps(d, ensure_ascii=False), "maj": {".sv": "timestamp"}}); ecrire_serie_classements()
    print("Série corrigée."); sys.exit(0)
hist = st.setdefault("historique", []); L = st.setdefault("mdj", {})

# --- la semaine (reconstruite depuis l'historique si besoin, comme synchroSemaine)
w = st.get("mdj_sem")
if not isinstance(w, dict) or w.get("sem") != lundi:
    w = {"sem": lundi, "parties": 0, "mots": 0, "essais_total": 0, "temps_total": 0, "temps_nb": 0}; vus = set()
    for x in reversed(hist):
        if x.get("g") == "mdj" and x.get("d", "") >= lundi and x["d"] not in vus:
            vus.add(x["d"]); w["parties"] += 1
            if x.get("v"): w["mots"] += 1; w["essais_total"] += int(x.get("e") or 8)
            else: w["essais_total"] += 8
    st["mdj_sem"] = w
for k in ("parties", "mots", "essais_total", "temps_total", "temps_nb"): w[k] = int(w.get(k) or 0)
jours = w.setdefault("jours", {})
avant = dict(parties=w["parties"], mots=w["mots"], moyenne=round(w["essais_total"] / w["parties"], 2) if w["parties"] else None,
             temps=round(w["temps_total"] / w["temps_nb"]) if w["temps_nb"] else None)

# --- l'ancien résultat du jour
hx = next((x for x in hist if x.get("g") == "mdj" and x.get("d") == date), None)
if date in jours: old = dict(jours[date])
elif hx: old = {"v": bool(hx.get("v")), "e": int(hx.get("e") or 0) if hx.get("v") else 0, "t": None}
else: old = None
moy_t = round(w["temps_total"] / w["temps_nb"]) if w["temps_nb"] else 0
print(f"Joueur {pseudo} (compte {uid[:6]}…), {date} : avant = " + (("trouvé en %d essai(s)" % old["e"] if old["v"] else "raté") + (f", temps {old['t']} s" if old.get("t") else ", temps du jour inconnu") if old else "pas joué"))
if old is None and action == "supprimer": sys.exit("Rien à supprimer : pas de mot du jour joué ce jour-là.")

# --- retirer l'ancien, ajouter le nouveau
def contribution(r, signe):
    if not r: return
    w["parties"] += signe; w["essais_total"] += signe * (int(r["e"]) if r["v"] else 8)
    L["parties"] = max(0, int(L.get("parties") or 0) + signe)
    if r["v"]:
        w["mots"] += signe; L["victoires"] = max(0, int(L.get("victoires") or 0) + signe)
        rep = L.setdefault("repartition", {}); k = str(int(r["e"])); rep[k] = max(0, int(rep.get(k) or 0) + signe)
        t = r.get("t")
        if t is None and signe < 0: t = moy_t  # temps d'avant la 10.2 : inconnu, on retire le temps moyen
        if t: w["temps_total"] += signe * int(t); w["temps_nb"] += signe; L["temps_total"] = max(0, int(L.get("temps_total") or 0) + signe * int(t)); L["temps_nb"] = max(0, int(L.get("temps_nb") or 0) + signe)
new = None if action == "supprimer" else {"v": action == "trouve", "e": e_new or 0, "t": (t_new if t_new is not None else (old.get("t") if old and old.get("v") else None)) if action == "trouve" else 0}
if new and new["v"] and new["t"] is None and old and old["v"]: new["t"] = None  # temps inchangé (inconnu) : on garde la contribution actuelle
garder_temps = new and old and new["v"] and old["v"] and new["t"] is None
if garder_temps:  # même temps : seuls les essais changent
    w["essais_total"] += int(new["e"]) - int(old["e"])
    rep = L.setdefault("repartition", {}); rep[str(old["e"])] = max(0, int(rep.get(str(old["e"])) or 0) - 1); rep[str(new["e"])] = int(rep.get(str(new["e"])) or 0) + 1
else:
    contribution(old, -1); contribution(new, +1)
for k in ("parties", "mots", "essais_total", "temps_total", "temps_nb"): w[k] = max(0, w[k])
if new: jours[date] = {"v": new["v"], "e": new["e"], "t": None if new["t"] is None else int(new["t"])}  # None : temps inconnu (joué avant la 10.2)
else: jours.pop(date, None)
# historique : la partie de ce jour-là
if hx and new: hx["v"], hx["e"] = new["v"], (new["e"] if new["v"] else hx.get("e", 7))
elif hx and not new: hist.remove(hx)
elif new and not hx: hist.insert(0, {"d": date, "g": "mdj", "m": "", "v": new["v"], "e": new["e"], "s": 0, "x": ""}); st["historique"] = hist[:30]
if not new and date == d.get("last_mdj"): d.update(last_mdj="", mdj_en_cours=None, mdj_resultat=None, mdj_deblocage=date)  # supprimé aujourd'hui : il peut le rejouer
d = {k: v for k, v in d.items() if v is not None}
if serie is not None: appliquer_serie(d)

ligne = req("GET", f"classements/hebdo/{lundi}/{uid}") or {}
if w["parties"]:
    ligne.update(pseudo=ligne.get("pseudo") or pseudo, mots=min(7, w["mots"]), moyenne=max(1, min(8, round(w["essais_total"] / w["parties"] * 100) / 100)), maj={".sv": "timestamp"})
    if w["temps_nb"] and w["temps_total"]: ligne["temps"] = min(86400, round(w["temps_total"] / w["temps_nb"]))
    else: ligne.pop("temps", None)
    if date == auj.isoformat():
        if new: ligne.update(jour=date, essais=min(8, new["e"]) if new["v"] else 0)
        else: ligne.pop("jour", None); ligne.pop("essais", None)
apres = dict(parties=w["parties"], mots=w["mots"], moyenne=round(w["essais_total"] / w["parties"], 2) if w["parties"] else None, temps=ligne.get("temps") if w["parties"] else None)
print(f"Semaine du {lundi} : avant {avant} → après {apres}")
if simulation: print("SIMULATION : rien n'est écrit."); sys.exit(0)
req("PATCH", f"comptes/{uid}", {"donnees": json.dumps(d, ensure_ascii=False), "maj": {".sv": "timestamp"}})
if w["parties"]:
    if serie is not None: ligne["actuelle"] = serie; ligne["gagne"] = d["mdj_dernier_gagne"]
    req("PUT", f"classements/hebdo/{lundi}/{uid}", ligne)
else: requests.delete(f"{BASE}/classements/hebdo/{lundi}/{uid}.json", headers=h, timeout=30)
if serie is not None: ecrire_serie_classements()
print(f"Corrigé. Le classement est à jour ; l'appareil de {pseudo} reprend ces valeurs dans les 30 s s'il a le jeu ouvert (version 10.2 ou plus), sinon à sa prochaine ouverture.")
