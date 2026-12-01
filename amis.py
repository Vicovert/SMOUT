"""Amis (9.2) côté PC : même logique que l'objet Amis de web/smout.js.
Réservé aux comptes e-mail (même joueur sur tous les appareils). Code ami (codes_amis/<CODE> → uid), profil public
(profils/<uid> : pseudo, code, vu, salon), liste (amis/<uid>/<ami>), demandes (amis_demandes/<cible>/<de>),
invitations (invitations/<cible>/<code du salon>) : on rejoint sans taper le code, le mot de passe reste demandé."""
import json, random, sys, threading, time, traceback, email.utils
import design, compte

ALPHA = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"
SV = {".sv": "timestamp"}
E = {"code": "", "uid_code": None, "liste": {}, "profils": {}, "demandes": {}, "invitations": {}, "vues": set(), "n": 0, "decalage": 0.0}


def _req(methode, chemin, donnees=None):
    """(ok, json) d'une requête REST sous /v7 avec la connexion du compte."""
    try:
        jeton = compte.auth().jeton()
        if not jeton: return False, None
        kw = {"params": {"auth": jeton}, "timeout": 5}
        if donnees is not None: kw["json"] = donnees
        r = getattr(compte.session(), methode)(f"{compte.FIREBASE_URL}{compte.RACINE}/{chemin}.json", **kw)
        if "Date" in r.headers:
            try: E["decalage"] = email.utils.parsedate_to_datetime(r.headers["Date"]).timestamp() - time.time()
            except Exception: pass
        try: j = r.json()
        except Exception: j = None
        return r.status_code == 200, j
    except Exception:
        traceback.print_exc(); return False, None

def lire(chemin): return _req("get", chemin)[1]
def ok(methode, chemin, donnees=None): return _req(methode, chemin, donnees)[0]
def maintenant_ms(): return (time.time() + E["decalage"]) * 1000
def uid(): return compte.auth().uid
def pseudo(): return design.nettoyer_pseudo(design.lire_config().get("pseudo", "")).strip() or "ANONYME"
def actif(): return bool(compte.email()) and bool(uid())


# 9.14 : pseudos uniques (comme l'objet Pseudos du site). pseudos/<PSEUDO> = uid de celui qui l'a réservé en l'enregistrant dans son profil
PAS_DE_RESEAU = "Connexion au serveur impossible. Vérifie ta connexion internet."


def _cle_pseudo(p):
    from urllib.parse import quote
    return quote(design.nettoyer_pseudo(p).strip(), safe="")


def pseudo_libre(p):
    """True si personne d'autre n'a réservé ce pseudo (hors ligne : on ne bloque pas)."""
    k = design.nettoyer_pseudo(p).strip()
    if not k or k == "ANONYME" or not compte.auth().jeton(): return True
    v = lire(f"pseudos/{_cle_pseudo(k)}")
    return not v or v == uid()


def reserver_pseudo(p):
    """Réserve le pseudo pour ce joueur et libère l'ancien ; renvoie un message d'erreur ou None."""
    k = design.nettoyer_pseudo(p).strip()
    if not k: return "Choisis un pseudo."
    if not compte.auth().jeton(): return PAS_DE_RESEAU
    okl, v = _req("get", f"pseudos/{_cle_pseudo(k)}")
    if not okl: return PAS_DE_RESEAU
    if v and v != uid(): return "Ce pseudo est déjà pris."
    if not ok("put", f"pseudos/{_cle_pseudo(k)}", uid()): return "Ce pseudo est déjà pris."
    ancien = design.lire_config().get("pseudo_reserve")
    if ancien and ancien != k: ok("delete", f"pseudos/{_cle_pseudo(ancien)}")
    design.maj_config(pseudo=k, pseudo_reserve=k); return None


def assurer_profil(salon=""):
    u = uid(); pr = lire(f"profils/{u}") or {}
    code = pr.get("code") or ""
    if not code or lire(f"codes_amis/{code}") != u:
        code = ""
        for _ in range(8):
            c = "".join(random.choice(ALPHA) for _ in range(6))
            if ok("put", f"codes_amis/{c}", u): code = c; break
    E["code"], E["uid_code"] = code, u
    maj = {"pseudo": pseudo(), "code": code, "vu": SV, "salon": salon or ""}
    if not pr.get("cree"): maj["cree"] = SV
    ok("patch", f"profils/{u}", maj)


def tic(salon=""):
    """Signe de vie (toutes les 30 s) et relève des demandes et invitations (appelé toutes les 10 s, dans un fil)."""
    if not compte.email(): E["code"] = ""; return
    if not compte.auth().jeton(): return
    u = uid()
    if not E["code"] or E["uid_code"] != u: assurer_profil(salon)  # (autre compte : autre code)
    elif E["n"] % 3 == 0: ok("patch", f"profils/{u}", {"pseudo": pseudo(), "vu": SV, "salon": salon or ""})
    E["n"] += 1
    E["demandes"] = lire(f"amis_demandes/{u}") or {}
    inv, now = lire(f"invitations/{u}") or {}, maintenant_ms()
    E["invitations"] = {c: v for c, v in inv.items() if isinstance(v, dict) and now - (v.get("t") or 0) < 10 * 60000}
    if E["n"] % 3 == 2:  # 10.2 : correction faite par l'administrateur appliquée sans relancer (le compte est relu s'il a changé)
        try: compte.tirer()
        except Exception: pass
    if E["n"] % 3 == 1:  # 10.0 : préférences de notifications du compte (gardées pour la page Paramètres et les notifications Windows)
        p = lire(f"push/{u}/prefs")
        if isinstance(p, dict): design.maj_config(notifs_prefs=p)
    ecouter()


def ajouter(code_brut):
    """None ou un message d'erreur."""
    code = "".join(c for c in str(code_brut or "").upper() if c.isalnum())
    if len(code) != 6: return "Un code ami fait 6 caractères."
    cible = lire(f"codes_amis/{code}")
    if not cible: return "Aucun joueur avec ce code."
    if cible == uid(): return "C'est ton propre code."
    return demander(cible)


def demander(cible):
    """9.15 : demande d'ami vérifiée dans la base (plus dans des listes locales parfois pas encore chargées), comme Amis.demander du site :
    déjà amis → refusé ; il m'avait déjà demandé → on devient amis ; demande déjà envoyée → pas de doublon.
    None (demande envoyée), message commençant par « ✓ » (réussite) ou message d'erreur."""
    u = uid()
    if not cible or cible == u: return "C'est toi."
    if lire(f"amis/{u}/{cible}"): E["liste"][cible] = True; return "Vous êtes déjà amis."
    if lire(f"amis_demandes/{u}/{cible}"): accepter(cible); return "✓ Vous êtes maintenant amis"
    if lire(f"amis_demandes/{cible}/{u}"): return "Demande déjà envoyée : elle attend sa réponse."
    if not ok("put", f"amis_demandes/{cible}/{u}", {"pseudo": pseudo(), "t": SV}): return "Connexion au serveur impossible. Vérifie ta connexion internet."
    envoyer_notif("ami", cible); return None

def accepter(de):
    u = uid(); ok("put", f"amis/{u}/{de}", True); ok("put", f"amis/{de}/{u}", True); ok("delete", f"amis_demandes/{u}/{de}")
    E["demandes"].pop(de, None); E["liste"][de] = True; envoyer_notif("accepte", de)

def refuser(de): ok("delete", f"amis_demandes/{uid()}/{de}"); E["demandes"].pop(de, None)

def retirer(ami):
    u = uid(); ok("delete", f"amis/{u}/{ami}"); ok("delete", f"amis/{ami}/{u}"); E["liste"].pop(ami, None)

def charger():
    E["liste"] = lire(f"amis/{uid()}") or {}
    for a in list(E["liste"]): E["profils"][a] = lire(f"profils/{a}") or {}
    E["demandes"] = lire(f"amis_demandes/{uid()}") or {}

def statut(p):
    """(texte, état : on | jeu | off, en ligne ?)"""
    p = p or {}; age = maintenant_ms() - (p.get("vu") or 0)
    if age < 75000: return (f"Dans un salon · {p['salon']}", "jeu", True) if p.get("salon") else ("En ligne", "on", True)
    j, h, mn = int(age // 86400000), int(age // 3600000), max(1, int(age // 60000))
    return (f"Hors ligne · il y a {f'{j} j' if j else f'{h} h' if h else f'{mn} min'}" if p.get("vu") else "Hors ligne"), "off", False

def amis_tries():
    return sorted(E["liste"], key=lambda a: not statut(E["profils"].get(a))[2])

def inviter(ami, code):
    r = bool(code) and ok("put", f"invitations/{ami}/{code}", {"de": uid(), "pseudo": pseudo(), "t": SV})
    if r: envoyer_notif("invitation", ami, code)
    return r
def effacer_invitation(code): ok("delete", f"invitations/{uid()}/{code}")


# ---------------------------------------------------------------- 10.0 : notifications (comme l'objet Notifs du site)
NOTIFS_URL = "https://smout-notifs.vicdosreis.workers.dev"  # serveur des vraies notifications (serveur/notifs, Cloudflare)
PREFS_NOTIFS = {"ami": True, "accepte": True, "invitation": True, "rappel": True, "heure": 19}
TYPES_NOTIFS = [("ami", "Demandes d'ami", "amis"), ("invitation", "Invitations à une partie", "enveloppe"), ("accepte", "Ami accepté", "ami_ok"), ("rappel", "Rappel du mot du jour", "calendrier")]  # (clé, intitulé, icône)


def prefs_notifs():
    """Préférences du compte (dernières lues), complétées par les valeurs par défaut."""
    p = dict(PREFS_NOTIFS); c = design.lire_config().get("notifs_prefs")
    if isinstance(c, dict): p.update({k: v for k, v in c.items() if k in PREFS_NOTIFS})
    return p


def enregistrer_prefs(p):
    """Communes à tous les appareils du compte (le téléphone reçoit les notifications selon elles)."""
    fuseau = "Europe/Paris"
    try:
        import tzlocal; fuseau = str(tzlocal.get_localzone())  # facultatif : sinon l'heure de Paris
    except Exception: pass
    p = {"ami": bool(p["ami"]), "accepte": bool(p["accepte"]), "invitation": bool(p["invitation"]), "rappel": bool(p["rappel"]), "heure": int(p["heure"]), "fuseau": fuseau[:60]}
    design.maj_config(notifs_prefs=p)
    threading.Thread(target=lambda: ok("put", f"push/{uid()}/prefs", p), daemon=True).start()


def envoyer_notif(type_, cible, code=None):
    """L'expéditeur prévient le serveur, qui vérifie l'événement dans la base avant d'envoyer (sans attendre la réponse)."""
    if not compte.email() or not cible: return
    def fil():
        try:
            jeton = compte.auth().jeton()
            if jeton: compte.session().post(f"{NOTIFS_URL}/notifier", json={"type": type_, "cible": cible, **({"code": str(code)} if code else {})},
                                            headers={"Authorization": f"Bearer {jeton}"}, timeout=8)
        except Exception: pass
    threading.Thread(target=fil, daemon=True).start()


def publier_joue():
    """Pas de rappel du mot du jour s'il est déjà joué aujourd'hui (sur n'importe quel appareil)."""
    c = design.lire_config()
    if not compte.email() or not c.get("last_mdj"): return
    threading.Thread(target=lambda: ok("put", f"push/{uid()}/joue", {"date": c["last_mdj"], "serie": max(0, int(c.get("mdj_serie") or 0))}), daemon=True).start()


# flux Firebase (connexion ouverte) : une demande ou une invitation arrive aussitôt ; le relevé toutes les 10 s reste en secours
FLUX = {"uid": None, "fils": [], "frais": False}


def ecouter():
    u = uid()
    if not actif() or (FLUX["uid"] == u and any(f.is_alive() for f in FLUX["fils"])): return
    FLUX["uid"] = u
    FLUX["fils"] = [threading.Thread(target=_flux, args=(c, u), daemon=True) for c in ("amis_demandes", "invitations")]
    for f in FLUX["fils"]: f.start()


def _flux(chemin, u):
    try:
        jeton = compte.auth().jeton()
        if not jeton: return
        with compte.session().get(f"{compte.FIREBASE_URL}{compte.RACINE}/{chemin}/{u}.json", params={"auth": jeton},
                                  headers={"Accept": "text/event-stream"}, stream=True, timeout=(5, 75)) as r:
            if r.status_code != 200 or "event-stream" not in r.headers.get("Content-Type", ""): return
            evt = ""
            for ligne in r.iter_lines(decode_unicode=True):
                if FLUX["uid"] != u or not actif(): return
                if ligne.startswith("event:"): evt = ligne[6:].strip()
                if evt in ("auth_revoked", "cancel"): return  # rouvert au prochain relevé avec un jeton neuf
                if ligne.startswith("data:") and evt in ("put", "patch"):
                    releve_rapide(); FLUX["frais"] = True  # l'interface met à jour le bandeau et prévient (main.surveiller_flux)
    except Exception: pass


def releve_rapide():
    """Relit demandes et invitations (appelé par le flux)."""
    u = uid()
    if not actif(): return
    E["demandes"] = lire(f"amis_demandes/{u}") or {}
    inv, now = lire(f"invitations/{u}") or {}, maintenant_ms()
    E["invitations"] = {c: v for c, v in inv.items() if isinstance(v, dict) and now - (v.get("t") or 0) < 10 * 60000}


def notifier_windows(titre, texte, fenetre=None):
    """Notification Windows (SMOUT ouvert mais pas au premier plan) et icône qui clignote dans la barre des tâches."""
    if sys.platform != "win32": return
    try:
        import base64, ctypes, subprocess
        if fenetre is not None:
            try: ctypes.windll.user32.FlashWindow(int(fenetre.wm_frame(), 16), True)
            except Exception: pass
        q = lambda t: str(t).replace("'", "''")
        ps = ("[Windows.UI.Notifications.ToastNotificationManager, Windows.UI.Notifications, ContentType = WindowsRuntime] > $null;"
              "$x = [Windows.UI.Notifications.ToastNotificationManager]::GetTemplateContent([Windows.UI.Notifications.ToastTemplateType]::ToastText02);"
              f"$t = $x.GetElementsByTagName('text'); $t.Item(0).AppendChild($x.CreateTextNode('{q(titre)}')) > $null; $t.Item(1).AppendChild($x.CreateTextNode('{q(texte)}')) > $null;"
              "$id = '{1AC14E77-02E7-4E5D-B744-2EB1AE5198B7}\\WindowsPowerShell\\v1.0\\powershell.exe';"
              "[Windows.UI.Notifications.ToastNotificationManager]::CreateToastNotifier($id).Show([Windows.UI.Notifications.ToastNotification]::new($x))")
        subprocess.Popen(["powershell", "-NoProfile", "-NonInteractive", "-EncodedCommand", base64.b64encode(ps.encode("utf-16-le")).decode()],
                         creationflags=0x08000000, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    except Exception: traceback.print_exc()
