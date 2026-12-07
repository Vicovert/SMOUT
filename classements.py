"""Classements (9.4) côté PC : même logique que l'objet Classements de web/smout.js.
classements/mdj/<uid> = {pseudo, meilleure, actuelle, maj} ; classements/marathon/<uid> = {pseudo, record, maj}.
Seuls les comptes y écrivent (leur ligne) ; tout le monde lit."""
import os, time, threading, tkinter as tk
import design, compte, amis
import datetime
from design import P, police, etiquette, Panneau, Avatar, arrondi, melanger

SV = {".sv": "timestamp"}
ENVOYE = {}


def temps_moyen_mdj(s):
    """9.24 : temps moyen des mots du jour trouvés, en secondes ; None si aucun (identique à tempsMoyenMdj du site)."""
    n = int(s.get("temps_nb") or 0)
    return int(s["temps_total"] / n + 0.5) if n > 0 and (s.get("temps_total") or 0) > 0 else None


def texte_temps(t):
    """9.24 : « 1:42 » (identique à texteTemps du site)."""
    return "–" if t is None else f"{t // 60}:{t % 60:02d}"


def moyenne_mdj(s):
    """9.8 : moyenne d'essais au mot du jour (raté = 8), arrondie au centième ; None si aucune partie (identique à moyenneMdj du site)."""
    total = trouves = 0
    for e, c in (s.get("repartition") or {}).items(): total += int(e) * int(c); trouves += int(c)
    rates = max(0, int(s.get("parties") or 0) - int(s.get("victoires") or 0)); n = trouves + rates  # parties connues seulement
    return int((total + rates * 8) / n * 100 + 0.5) / 100 if n else None


def avec_temps_marathon(st):
    """10.10 : record d'avant la 10.10 sans temps : repris de l'historique si la partie record y est (comme avecTempsMarathon du site)."""
    d = st["marathon"].get("meilleur_detail")
    if not isinstance(d, dict) or isinstance(d.get("temps"), (int, float)): return d
    x = next((x for x in st.get("historique") or [] if x.get("g") == "marathon" and x.get("s") == st["marathon"].get("meilleur_points") and isinstance(x.get("t"), (int, float))), None)
    return dict(d, temps=x["t"]) if x else d


def detail_marathon(d):
    """9.10 : mots et réglages de la meilleure partie de marathon, tels qu'envoyés à la base (identique à detailMarathon du site)."""
    if not isinstance(d, dict) or not isinstance(d.get("mots"), (int, float)): return {}
    n = lambda x, a, b: max(a, min(b, int(x or a)))
    r = {"mots": n(d["mots"], 0, 500), "essais": n(d.get("essais"), 4, 8), "lmin": n(d.get("lmin"), 6, 10), "lmax": n(d.get("lmax"), 6, 10), "difficile": bool(d.get("difficile"))}
    if isinstance(d.get("temps"), (int, float)) and not isinstance(d.get("temps"), bool): r["temps"] = n(d["temps"], 0, 86400)  # 10.10 : temps de la partie
    return r


def texte_reglages(d):
    if not d: return ""
    lg = str(d["lmin"]) if d["lmin"] == d["lmax"] else f"{d['lmin']}–{d['lmax']}"
    return f"{d['essais']} essais · {lg} lettres" + (" · difficile" if d.get("difficile") else "")


def serie_en_cours(v):
    """10.5 : série d'un autre joueur lue dans la base : elle ne vaut que si son dernier mot du jour gagné date d'aujourd'hui ou d'hier
    (sinon la flamme restait affichée chez ceux qui ne jouent plus). Anciennes lignes sans « gagne » : date de la dernière mise à jour (comme serieEnCours du site)."""
    v = v if isinstance(v, dict) else {}
    try: n = int(v.get("actuelle") or 0)
    except (TypeError, ValueError): n = 0
    if n <= 0: return 0
    d = v["gagne"] if isinstance(v.get("gagne"), str) else datetime.date.fromtimestamp(v["maj"] / 1000).isoformat() if isinstance(v.get("maj"), (int, float)) else ""
    auj = datetime.date.today()
    return n if d in (auj.isoformat(), (auj - datetime.timedelta(days=1)).isoformat()) else 0


def lire(type_):
    d = amis.lire(f"classements/{type_}") or {}
    auj = datetime.date.today().isoformat()
    l = [{"uid": u, "pseudo": v.get("pseudo") or "?", "valeur": int(v.get("trouves" if type_ == "mdj" else "score") or 0), "actuelle": serie_en_cours(v),  # 9.11 : mot du jour classé par mots trouvés
          "jour": max(0, int(v.get("essais") or 0)) if v.get("jour") == auj else None,
          "moy": v["moyenne"] if isinstance(v.get("moyenne"), (int, float)) and v["moyenne"] > 0 else None,
          "temps": int(v["temps"]) if isinstance(v.get("temps"), (int, float)) and v["temps"] > 0 else None,  # 9.24
          "det": {"mots": v["mots"], "essais": v.get("essais"), "lmin": v.get("lmin"), "lmax": v.get("lmax"), "difficile": bool(v.get("difficile")), "temps": v.get("temps") if isinstance(v.get("temps"), (int, float)) else None}
                 if type_ == "marathon" and isinstance(v.get("mots"), (int, float)) else None}  # 9.10  # 9.6 : essais du mot du jour d'aujourd'hui (0 = raté, None = pas joué)
         for u, v in d.items() if isinstance(v, dict)]
    # 9.11 : égalité de mots trouvés → moyenne d'essais la plus basse
    return sorted([e for e in l if e["valeur"] > 0], key=lambda e: (-e["valeur"], e["moy"] if e["moy"] is not None else 9, str(e["pseudo"]).lower()))


def lire_hebdo(sem):
    """9.25 : classement de la semaine (classements/hebdo/<lundi>/<uid>) : mots trouvés, puis moyenne d'essais, puis temps moyen (identique à lireHebdo du site)."""
    d = amis.lire(f"classements/hebdo/{sem}") or {}
    auj = datetime.date.today().isoformat()
    l = [{"uid": u, "pseudo": v.get("pseudo") or "?", "valeur": int(v.get("mots") or 0), "actuelle": serie_en_cours(v),
          "jour": max(0, int(v.get("essais") or 0)) if v.get("jour") == auj else None,
          "moy": v["moyenne"] if isinstance(v.get("moyenne"), (int, float)) and v["moyenne"] > 0 else None,
          "temps": int(v["temps"]) if isinstance(v.get("temps"), (int, float)) and v["temps"] > 0 else None}
         for u, v in d.items() if isinstance(v, dict)]
    return sorted([e for e in l if e["valeur"] > 0 or e["jour"] is not None], key=cle_tri)


def cle_tri(e): return (-e["valeur"], e["moy"] if e["moy"] is not None else 9, e["temps"] if e["temps"] is not None else 10 ** 9, str(e["pseudo"]).lower())
def meme_rang(a, b): return cle_tri(a)[:3] == cle_tri(b)[:3]


def semaine_precedente():
    """La semaine dernière : podium + ma place ; la 1re personne qui ouvre le jeu après le lundi enregistre le podium (écrit une seule fois : règle de la base)."""
    sem = design.lundi_precedent(design.lundi_de()); l = lire_hebdo(sem)
    if not l: return None
    if compte.email() and amis.uid() and l[0]["valeur"] > 0 and amis.lire(f"podiums/{sem}") is None:
        p = {"nb": len(l)}
        for i, e in enumerate(l[:3]): p[f"p{i + 1}"] = dict({"uid": e["uid"], "pseudo": str(e["pseudo"])[:30], "mots": min(7, e["valeur"])}, **({"moyenne": e["moy"]} if e.get("moy") else {}), **({"temps": e["temps"]} if e.get("temps") else {}))  # 9.26 : moyenne et temps archivés aussi
        amis.ok("put", f"podiums/{sem}", p); _PODIUMS.clear()
    moi = amis.uid() if compte.email() else None
    i = next((k for k, e in enumerate(l) if moi and e["uid"] == moi), -1)
    rang = (1 + next(k for k, e in enumerate(l) if meme_rang(e, l[i]))) if i >= 0 else None
    return {"sem": sem, "liste": l, "rang": rang, "nb": len(l)}


_PODIUMS = {}
def places():
    """10.5 : nombre de 1res, 2es et 3es places de chacun ({uid: [n1, n2, n3]}, podiums/<lundi>/p1..p3), relu au plus une fois par minute."""
    if _PODIUMS.get("t", 0) > time.time() - 60: return _PODIUMS["p"]
    p = {}
    for v in (amis.lire("podiums") or {}).values():
        if not isinstance(v, dict): continue
        for k in range(3):
            u = (v.get(f"p{k + 1}") or {}).get("uid") if isinstance(v.get(f"p{k + 1}"), dict) else None
            if u: p.setdefault(u, [0, 0, 0])[k] += 1
    _PODIUMS.update({"t": time.time(), "p": p}); return p


def premieres():
    """Nombre de semaines gagnées par chacun (1res places)."""
    return {u: v[0] for u, v in places().items() if v[0]}


COULEURS_COUPES = ["#E8B730", "#AEB6BF", "#C4793A"]
def coupe(parent, couleur, t=17):
    """10.5 : petite coupe dessinée (or, argent ou bronze)."""
    c = tk.Canvas(parent, width=t, height=t, bg=parent["bg"], highlightthickness=0, bd=0); k = t / 24
    o = melanger(couleur, "#000000", 0.25)
    c.create_arc(3 * k, 5 * k, 10 * k, 13 * k, start=90, extent=180, style="arc", outline=couleur, width=max(2, 2 * k))
    c.create_arc(14 * k, 5 * k, 21 * k, 13 * k, start=270, extent=180, style="arc", outline=couleur, width=max(2, 2 * k))
    c.create_polygon(6 * k, 3 * k, 18 * k, 3 * k, 18 * k, 9 * k, 16.5 * k, 13 * k, 13.5 * k, 15.5 * k, 10.5 * k, 15.5 * k, 7.5 * k, 13 * k, 6 * k, 9 * k, fill=couleur, outline=o, smooth=False)
    c.create_rectangle(11 * k, 15 * k, 13 * k, 18 * k, fill=couleur, outline="")
    c.create_rectangle(7.5 * k, 18 * k, 16.5 * k, 21 * k, fill=couleur, outline=o)
    return c


def stat_podium(parent, n):
    """10.5 : « Podium » de la fiche joueur : coupes or, argent, bronze en colonne, nombre de places à droite."""
    f = tk.Frame(parent, bg=parent["bg"])
    etiquette(f, design.espacer("Podium"), "texte", 13, P["texte2"], True).pack(pady=(0, 10))
    col = tk.Frame(f, bg=parent["bg"]); col.pack()
    for k in range(3):
        l = tk.Frame(col, bg=parent["bg"]); l.pack(anchor="w", pady=1)
        coupe(l, COULEURS_COUPES[k]).pack(side="left")
        etiquette(l, str(n[k] if k < len(n) else 0), "chiffres", 14, P["texte"]).pack(side="left", padx=(6, 0))
    return f


def pousser():
    """Nos valeurs (compte seulement), quand elles ont changé."""
    if not compte.email() or not compte.auth().jeton(): return
    design.reparer_doublons_mdj()  # 9.21 : mots du jour comptés en double
    st0 = design.lire_stats()
    if design.synchro_semaine(st0) | design.rattraper_temps(st0): design.maj_config(stats=st0)  # 9.25 : nouvelle semaine → compteurs de la semaine à zéro ; 9.26 : temps déjà enregistrés
    st = design.lire_stats(); serie = design.serie_mot_du_jour()[0]; m = max(st["mdj"].get("meilleure_serie", 0), serie)
    ps = amis.pseudo(); u = amis.uid()
    auj = datetime.date.today().isoformat()  # 9.6 : résultat du jour (depuis les stats)
    dj = next((x for x in st["historique"] if x.get("g") == "mdj" and x.get("d") == auj), None) if design.lire_config().get("last_mdj") == auj else None
    jour = {"jour": auj, "essais": min(8, int(dj.get("e") or 1)) if dj.get("v") else 0} if dj else {}
    tps = temps_moyen_mdj(st["mdj"])
    if tps: jour["temps"] = min(86400, tps)  # 9.24 : temps moyen
    moy = moyenne_mdj(st["mdj"])
    if moy: jour["moyenne"] = moy  # 9.8 : moyenne d'essais (raté = 8)
    trouves = max(0, int(st["mdj"].get("victoires") or 0))  # 9.11 : nombre total de mots du jour trouvés
    gagne = {"gagne": str(design.lire_config().get("mdj_dernier_gagne"))[:10]} if serie > 0 else {}  # 10.5 : date du dernier mot gagné (la série expire sans elle)
    lignes = {"mdj": dict({"pseudo": ps, "meilleure": m, "actuelle": min(serie, m), "trouves": min(100000, trouves), "maj": SV}, **jour, **gagne) if (m > 0 or dj or trouves > 0) else None,
              "marathon": dict({"pseudo": ps, "record": min(500, st["marathon"].get("record", 0)), "score": min(10000000, st["marathon"].get("meilleur_points", 0)), "maj": SV},
                               **detail_marathon(avec_temps_marathon(st)))
                          if st["marathon"].get("meilleur_points", 0) > 0 else None}  # 9.7 : marathon en points (nouveau calcul, repart de zéro)
    w = st.get("mdj_sem")  # 9.25 : ma ligne de la semaine
    if w and w.get("parties"):
        lh = {"pseudo": ps, "mots": min(7, w["mots"]), "moyenne": design.moyenne_semaine(w), "actuelle": min(365, serie), "maj": SV, **gagne}
        if jour.get("jour"): lh["jour"], lh["essais"] = jour["jour"], jour["essais"]
        tw = design.temps_moyen_semaine(w)
        if tw: lh["temps"] = tw
        sig = repr(sorted((k, v) for k, v in lh.items() if k != "maj")); cle = "hebdo:" + w["sem"]
        if ENVOYE.get(cle) != sig and amis.ok("put", f"classements/hebdo/{w['sem']}/{u}", lh): ENVOYE[cle] = sig
    rg = design.lire_config().get("mdj_resultat") or {}  # 10.6 : ma grille du jour (lisible par mes amis qui ont fini le leur, règle de la base)
    complet = rg.get("d") == auj and isinstance(rg.get("lignes"), list)
    # 10.7 : grille absente de l'appareil (effacée par la synchro d'une ancienne version) mais mot du jour joué : on envoie au moins le résultat
    hj = next((x for x in st["historique"] if x.get("g") == "mdj" and x.get("d") == auj), None) if not complet and design.lire_config().get("last_mdj") == auj else None
    if complet or hj:
        g = ({"v": bool(hj.get("v")), "e": max(0, min(8, int(hj.get("e") or 0))), "l": ""} if hj else
             {"v": bool(rg.get("v")), "e": max(0, min(8, int(rg.get("e") or 0))), "l": ",".join(f"{m}:{e}" for m, e in rg["lignes"])[:300]})
        sig = repr(sorted(g.items())); cle = "grille:" + auj
        if ENVOYE.get(cle) != sig and amis.ok("put", f"mdj_grilles/{auj}/{u}", g): ENVOYE[cle] = sig
    for t, l in lignes.items():
        if not l: continue
        sig = repr(sorted((k, v) for k, v in l.items() if k != "maj"))
        if ENVOYE.get(t) == sig: continue
        if amis.ok("put", f"classements/{t}/{u}", l): ENVOYE[t] = sig; continue
        if t == "mdj":  # série montée trop vite pour la base (autre appareil) : on envoie le maximum permis
            srv = amis.lire(f"classements/mdj/{u}") or {}
            jours = int((amis.maintenant_ms() - (srv.get("maj") or 0)) // 86400000)
            l["meilleure"] = min(l["meilleure"], int(srv.get("meilleure") or 0) + 1 + jours); l["actuelle"] = min(l["actuelle"], l["meilleure"])
            if amis.ok("put", f"classements/mdj/{u}", l): ENVOYE[t] = sig


class PanneauClassement(tk.Frame):
    """« Top 5 + ma place » ; toucher une ligne ouvre la fiche du joueur. live (marathon en cours) : mon score actuel."""
    def __init__(self, parent, type_, live=None, largeur=300, on_fiche=None):
        super().__init__(parent, bg=P["fond"])
        self.type, self.live, self.on_fiche, self.l = type_, live, on_fiche, largeur
        self.p = Panneau(self, padding=14, rayon=16, contour=P["bordure"], largeur=largeur); self.p.pack()
        t = tk.Frame(self.p.interieur, bg=P["panneau"]); t.pack(fill="x")
        etiquette(t, "Classement de la semaine" if type_ == "mdj" else "Marathon", "texte", 15, P["texte"], True).pack(side="left")
        etiquette(t, "en direct" if live is not None else ("" if type_ == "mdj" else "meilleur score"), "texte", 11, P["texte2"], True).pack(side="right")
        self.deux = type_ == "mdj" and live is None  # 9.6 : colonnes « série max » (pastille 🔥) et « aujourd'hui » (pastille de couleur)
        if self.deux:
            self.zone_prec = tk.Frame(self.p.interieur, bg=P["panneau"]); self.zone_prec.pack(fill="x")  # 9.25 : « Semaine dernière », AVANT les intitulés de colonnes
            tt = tk.Frame(self.p.interieur, bg=P["panneau"]); tt.pack(fill="x", pady=(4, 0))
            etiquette(tt, "Temps moy.", "texte", 11, P["texte2"], True, width=9, anchor="e").pack(side="right", padx=(0, 4))  # 9.24
            etiquette(tt, "Moyenne", "texte", 11, P["texte2"], True, width=8, anchor="e").pack(side="right", padx=(0, 4))  # 9.12
            etiquette(tt, "Mots", "texte", 11, P["texte2"], True, width=7, anchor="e").pack(side="right")
            etiquette(tt, "Sem. dernière", "texte", 11, P["texte2"], True, width=11, anchor="e").pack(side="right")  # 9.25 : place de la semaine dernière
        self.mar = type_ == "marathon" and live is None  # 9.10 : 2 lignes (pseudo puis réglages), colonnes « mots » et « meilleur »
        if self.mar:
            t.winfo_children()[-1].pack_forget()
            tt = tk.Frame(self.p.interieur, bg=P["panneau"]); tt.pack(fill="x", pady=(4, 0))
            etiquette(tt, "Temps", "texte", 11, P["texte2"], True, width=7, anchor="e").pack(side="right", padx=(0, 4))  # 10.10 : score, mots, temps
            etiquette(tt, "Mots", "texte", 11, P["texte2"], True, width=5, anchor="e").pack(side="right")
            etiquette(tt, "Score", "texte", 11, P["texte2"], True, width=9, anchor="e").pack(side="right")
        self.corps = tk.Frame(self.p.interieur, bg=P["panneau"]); self.corps.pack(fill="x", pady=(6, 0))
        etiquette(self.corps, "Chargement…", "texte", 12, P["texte2"]).pack(anchor="w")
        self.note = etiquette(self.p.interieur, "", "texte", 11, P["texte2"], wraplength=largeur - 30, justify="left"); self.note.pack(anchor="w", pady=(6, 0))
        self.res, self.fait = None, threading.Event()
        threading.Thread(target=self._charger, daemon=True).start(); self.after(150, self._attendre)

    def _charger(self):
        try:
            pousser()
            if self.type == "mdj" and self.live is None:
                self.res = lire_hebdo(design.lundi_de())
                try:
                    self.prec = semaine_precedente(); self.coupes = premieres()
                    self.prec_de = {e["uid"]: 1 + next(k for k, x in enumerate(self.prec["liste"]) if meme_rang(x, e)) for e in self.prec["liste"]} if self.prec else {}
                except Exception: self.prec, self.coupes = None, {}
            else: self.res = lire(self.type)
        except Exception: self.res = None
        self.fait.set()

    def _attendre(self):
        try:
            if not self.winfo_exists(): return
        except tk.TclError: return
        if self.fait.is_set(): self.remplir()
        else: self.after(150, self._attendre)

    def remplir_prec(self):
        """9.25 : « Semaine dernière » : podium des 3 premiers et ma place (sans dates)."""
        pr = getattr(self, "prec", None)
        if not self.deux or not pr: return
        f = tk.Frame(self.zone_prec, bg=P["tuile"]); f.pack(fill="x", pady=(2, 4))
        etiquette(f, "Semaine dernière", "texte", 11, P["texte"], True).pack(anchor="w", padx=10, pady=(6, 0))
        pod = tk.Frame(f, bg=P["tuile"]); pod.pack(fill="x", padx=10)
        for k, e in enumerate(pr["liste"][:3]):
            c = tk.Frame(pod, bg=P["tuile"]); c.pack(side="left", padx=(0, 12))
            etiquette(c, "●", "texte", 11, ("#F5B83D", "#C3CAD6", "#CD7F32")[k], True).pack(side="left"); etiquette(c, " " + str(e["pseudo"]).capitalize(), "texte", 11, P["texte2"], True).pack(side="left")
        tk.Frame(f, bg=P["tuile"], height=6).pack()
        if pr["rang"]:  # 9.26 : « Toi : 8e » sur la ligne du podium, à droite
            m = tk.Frame(pod, bg=P["tuile"]); m.pack(side="right")
            etiquette(m, "Toi : ", "texte", 11, P["texte"]).pack(side="left"); etiquette(m, "1er" if pr["rang"] == 1 else f"{pr['rang']}e", "texte", 11, P["texte"], True).pack(side="left")

    def remplir(self):
        for w in self.corps.winfo_children(): w.destroy()
        if self.res is None: etiquette(self.corps, "Hors ligne", "texte", 12, P["texte2"]).pack(anchor="w"); return
        self.remplir_prec()
        l = list(self.res); moi = amis.uid() if compte.email() else None
        if self.live is not None:
            l = [e for e in l if e["uid"] != moi] + [{"uid": moi, "pseudo": amis.pseudo(), "valeur": self.live, "vivant": True}]
            l.sort(key=lambda e: (-e["valeur"], 0 if e.get("vivant") else 1))
        rang = lambda i: 1 + next(k for k, e in enumerate(l) if e["valeur"] == l[i]["valeur"] and (not self.deux or (e.get("moy") == l[i].get("moy") and e.get("temps") == l[i].get("temps"))))  # ex aequo : même rang
        i = next((k for k, e in enumerate(l) if (e.get("vivant") if self.live is not None else (moi and e["uid"] == moi))), -1)
        if not l: etiquette(self.corps, "Personne pour le moment.", "texte", 12, P["texte2"]).pack(anchor="w")
        def ligne(parent, k):
            e, est_moi = l[k], k == i
            f = tk.Frame(parent, bg=P["tuile"] if est_moi else P["panneau"], cursor="hand2")
            etiquette(f, str(rang(k)), "chiffres", 13, P["mal"] if rang(k) == 1 else P["texte2"]).pack(side="left", padx=(6, 8))
            Avatar(f, e["pseudo"], 22, index=k).pack(side="left")
            if self.mar or self.deux:  # 2 lignes : pseudo, puis réglages (marathon) ou « Aujourd'hui » (mot du jour, 9.11)
                nm = tk.Frame(f, bg=f["bg"]); nm.pack(side="left", padx=8)
                l1 = tk.Frame(nm, bg=f["bg"]); l1.pack(anchor="w")
                etiquette(l1, str(e["pseudo"]).capitalize(), "texte", 13, P["texte"], True).pack(side="left")
                if self.deux: pastille_flamme(l1, e.get("actuelle") or 0).pack(side="left", padx=(6, 0))  # 9.12 : série à droite du pseudo
                if self.deux and (getattr(self, "coupes", None) or {}).get(e["uid"]): puce(l1, "🏆 " + str(self.coupes[e["uid"]]), P["mal"], 44).pack(side="left", padx=(4, 0))  # 9.25 : semaines gagnées
                if self.mar: etiquette(nm, texte_reglages(e.get("det")).replace(" · difficile", " · diff."), "texte", 10, P["texte2"], True).pack(anchor="w")  # 10.10 : place pour la colonne Temps
                else:
                    j = e.get("jour")
                    txt, coul = ("pas joué", P["texte2"]) if j is None else ((f"{j} essai" + ("s" if j > 1 else ""), P["succes"]) if j > 0 else ("raté", P["danger"]))
                    etiquette(nm, "Aujourd'hui : " + txt, "texte", 10, coul, True).pack(anchor="w")
            else: etiquette(f, "Toi" if (est_moi and self.live is not None) else str(e["pseudo"]).capitalize(), "texte", 13, P["texte"], True).pack(side="left", padx=8)
            if self.deux:
                m = e.get("moy")  # 9.12 : mots trouvés (bleu) et moyenne  # 9.8 : vert ≤ 3,5, jaune ≤ 4,5, rouge au-delà
                mc = P["texte2"] if m is None else P["succes"] if m <= 3.5 else P["mal"] if m <= 4.5 else P["danger"]
                puce(f, texte_temps(e.get("temps")), P["texte"], 64, gras=e.get("temps") is not None).pack(side="right", padx=(4, 2))  # 9.24 : temps moyen
                puce(f, "–" if m is None else f"{m:.1f}".replace(".", ","), mc, 64, gras=m is not None).pack(side="right", padx=(4, 2))
                puce(f, str(e["valeur"]), BLEU_MDJ, 56).pack(side="right", padx=4)
                p_prec = (getattr(self, "prec_de", None) or {}).get(e["uid"])  # 9.25 : place la semaine dernière (« 1er », « 2e », « – »)
                cp = tk.Frame(f, bg=f["bg"]); cp.pack(side="right", padx=(0, 6))
                etiquette(cp, "–" if not p_prec else "1er" if p_prec == 1 else f"{p_prec}e", "texte", 11, P["texte2"], True).pack(side="right")
                if p_prec and p_prec <= 3: etiquette(cp, "●", "texte", 10, ("#F5B83D", "#C3CAD6", "#CD7F32")[p_prec - 1], True).pack(side="right", padx=(0, 3))  # 9.25 : médaille (pastille or, argent, bronze)
            elif self.mar:
                puce(f, texte_temps((e.get("det") or {}).get("temps")), P["texte"], 56, gras=(e.get("det") or {}).get("temps") is not None).pack(side="right", padx=(4, 2))  # 10.10
                puce(f, str(e["det"]["mots"]) if e.get("det") else "–", P["texte"], 48).pack(side="right", padx=4)
                puce(f, design.nombre(e["valeur"]), P["mal"], 78).pack(side="right", padx=4)
                nm.pack_forget(); nm.pack(side="left", padx=8)  # 10.10 : colonnes placées d'abord, les réglages longs sont coupés (plus la case du score)
            else: etiquette(f, design.nombre(e["valeur"]), "chiffres", 13, P["mal"]).pack(side="right", padx=6)
            if e.get("uid") and self.on_fiche:
                for w in [f] + f.winfo_children() + [x for c in f.winfo_children() for x in c.winfo_children()]: w.bind("<Button-1>", lambda ev, u=e["uid"]: self.on_fiche(u))
            return f
        if l:
            # 9.8 : tout le classement, 5 lignes visibles, le reste en faisant défiler ; ma ligne reste visible
            # (collée en bas si ma place est plus bas, en haut si on a défilé plus loin), comme position: sticky sur le site
            HL = 42 if (self.mar or self.deux) else 28
            zone = design.Defilant(self.corps, hauteur=min(5, len(l)) * HL); zone.pack(fill="x")
            lignes = []
            for k in range(len(l)):
                f = ligne(zone.interieur, k); f.configure(height=HL - 2); f.pack_propagate(False); f.pack(fill="x", pady=1); lignes.append(f)
            if i >= 0 and len(l) > 5:
                epingle = ligne(zone, i); epingle.configure(height=HL - 2); epingle.pack_propagate(False)
                cv = zone.canvas
                def suivre(premier, dernier):
                    try:
                        haut = float(premier) * zone.interieur.winfo_height(); vue = cv.winfo_height()
                        y = lignes[i].winfo_y()
                        if y < haut: epingle.place(x=0, y=0, relwidth=1)
                        elif y + HL - 2 > haut + vue: epingle.place(x=0, rely=1, y=-(HL - 2), relwidth=1)
                        else: epingle.place_forget()
                    except tk.TclError: pass
                cv.configure(yscrollcommand=suivre)
                self.after(50, lambda: suivre(*cv.yview()))
        if self.live is not None:
            devant = l[i - 1] if i > 0 else None
            self.note.config(text=f"Encore {design.nombre(devant['valeur'] - self.live + 1)} pts pour dépasser {str(devant['pseudo']).capitalize()}" if devant else "Tu es en tête !")
        elif not compte.email(): self.note.config(text="Crée un compte pour apparaître dans le classement.")
        elif self.type == "mdj": self.note.config(text="")  # 9.6 : « Ta série en cours » retirée (doublon avec le tableau)
        else: self.note.config(text="")  # 9.6 : « Ton record » retiré (doublon avec le tableau)


_FLAMME = {}


def image_flamme():
    """9.6 : le 🔥 en couleur (Tk n'affiche les émojis qu'en noir et blanc)."""
    if "img" not in _FLAMME:
        try: _FLAMME["img"] = tk.PhotoImage(file=design.resource_path(os.path.join("fichiers", "flamme14.png")))
        except Exception: _FLAMME["img"] = None
    return _FLAMME["img"]


BLEU_MDJ = "#4CC9F0"  # couleur de la carte Mot du jour (« Mots » trouvés)


def pastille_flamme(parent, n, grande=False):
    """9.12 : série actuelle en petite pastille 🔥 (ajustée à son contenu), à droite d'un pseudo."""
    import tkinter.font as tkfont
    f = police("chiffres", 16 if grande else 12, True); txt = str(n); img = image_flamme() if n else None
    w = tkfont.Font(font=f).measure(txt) + (34 if img else 18); h = 30 if grande else 20
    c = tk.Canvas(parent, width=w, height=h, bg=parent["bg"], highlightthickness=0, bd=0)
    coul = P["mal"] if n else P["texte2"]; fond = melanger(parent["bg"], coul, 0.18); txt_c = design.teinte(coul, [parent["bg"], fond], 5)
    arrondi(c, 0, 0, w, h, h / 2, fill=fond, outline="")
    if img: c.create_image(7, h / 2, image=img, anchor="w"); c.create_text(w - 8, h / 2, text=txt, font=f, fill=txt_c, anchor="e")
    else: c.create_text(w / 2, h / 2, text=txt, font=f, fill=txt_c)
    return c


def puce(parent, texte, couleur, largeur, gras=True, flamme=False):
    """9.6 : pastille arrondie (fond teinté de la couleur, texte de la couleur), calée à droite dans une colonne de largeur fixe."""
    import tkinter.font as tkfont
    fond = parent["bg"]; f = police("chiffres", 12, gras); h = 24
    c = tk.Canvas(parent, width=largeur, height=h, bg=fond, highlightthickness=0, bd=0)
    img = image_flamme() if flamme else None
    if flamme and not img: texte = "🔥 " + texte
    tw = tkfont.Font(font=f).measure(texte) + 18 + (18 if img else 0); x2 = largeur - 1; x1 = max(0, x2 - tw)
    fond_p = melanger(fond, couleur, 0.18); coul_t = design.teinte(couleur, [fond, fond_p], 5)
    arrondi(c, x1, 1, x2, h - 1, 11, fill=fond_p, outline="")
    if img: c.create_image(x1 + 9, h / 2, image=img, anchor="w"); c.create_text(x1 + 9 + 18, h / 2, text=texte, font=f, fill=coul_t, anchor="w")
    else: c.create_text((x1 + x2) / 2, h / 2, text=texte, font=f, fill=coul_t)
    return c


def bloc_grille_ami(parent, g):
    """10.6 : grille du jour d'un ami dans sa fiche : les couleurs, les lettres sur demande (comme blocGrilleAmi du site)."""
    from design import Tuile, Bouton
    lignes = [x.split(":") for x in g["l"].split(",")]; lignes = [x for x in lignes if len(x) == 2]
    f = tk.Frame(parent, bg=parent["bg"]); f.pack(pady=(4, 2))
    etiquette(f, design.espacer("Sa grille du jour"), "texte", 12, P["texte2"], True).pack()
    e = int(g.get("e") or 0)
    etiquette(f, f"Trouvé en {e} essai{'s' if e > 1 else ''} ✓" if g.get("v") else "Pas trouvé aujourd'hui", "texte", 14, gras=True).pack(pady=(4, 6))
    grille = tk.Frame(f, bg=f["bg"]); grille.pack()
    etat = {"montre": False}
    def dessiner():
        for w in grille.winfo_children(): w.destroy()
        for mot, cod in lignes:
            l = tk.Frame(grille, bg=f["bg"]); l.pack(pady=2)
            for k, c in enumerate(cod):
                t = Tuile(l, 24, mini=True); t.config(text=(mot[k] if etat["montre"] and k < len(mot) else ""), bg=P[{"b": "bien", "m": "mal"}.get(c, "absent")]); t.pack(side="left", padx=2)
                if c not in "bm": arrondi(t, 1, 1, 23, 23, t.rayon, fill="", outline=P["bordure"], width=1.5)  # cases grises visibles même quand elles ont la couleur du fond
    def basculer():
        etat["montre"] = not etat["montre"]; dessiner()
        voir.texte = "Masquer les lettres" if etat["montre"] else "Afficher les lettres"; voir._dessiner()
    if not lignes:
        etiquette(f, "Grille non enregistrée (jouée sur une ancienne version)", "texte", 13, P["texte2"]).pack(); return f
    dessiner()
    voir = Bouton(f, "Afficher les lettres", basculer, largeur=200, hauteur=40, variante="discret", taille=13); voir.pack(pady=(8, 0))
    return f


def fiche_joueur(fenetre, uid):
    """Fiche joueur : ancienneté, meilleure série, record marathon ; « Ajouter en ami » (comme ficheJoueur du site)."""
    import datetime
    pr, cm, cr = amis.lire(f"profils/{uid}") or {}, amis.lire(f"classements/mdj/{uid}") or {}, amis.lire(f"classements/marathon/{uid}") or {}
    nom = str(pr.get("pseudo") or cm.get("pseudo") or cr.get("pseudo") or "?").capitalize()
    mois = ["janvier", "février", "mars", "avril", "mai", "juin", "juillet", "août", "septembre", "octobre", "novembre", "décembre"]
    depuis = None
    if pr.get("cree"):
        d = datetime.datetime.fromtimestamp(pr["cree"] / 1000); depuis = f"{mois[d.month - 1]} {d.year}"
    o = design.Superposition(getattr(fenetre, "container", fenetre), largeur=480); i = o.interieur  # (dans la page : fermée avec elle)
    Avatar(i, nom, 64, index=3).pack()
    tl = tk.Frame(i, bg=i["bg"]); tl.pack(pady=(8, 0))
    etiquette(tl, nom, "titre", 26).pack(side="left")
    pastille_flamme(tl, serie_en_cours(cm), grande=True).pack(side="left", padx=(8, 0))  # 9.12
    etiquette(i, f"Joueur depuis {depuis}" if depuis else "Ancienneté inconnue", "texte", 14, P["texte2"]).pack()
    st = tk.Frame(i, bg=i["bg"]); st.pack(pady=(10, 6))
    design.Stat(st, "Total de mots du jour trouvés", str(cm.get("trouves") or 0), BLEU_MDJ, 28, wrap=120, ecart=10).pack(side="left", padx=8, anchor="center")
    try: nb_places = places().get(uid, [0, 0, 0])
    except Exception: nb_places = [0, 0, 0]
    stat_podium(st, nb_places).pack(side="left", padx=8, anchor="center")  # 10.5
    design.Stat(st, "Record marathon", design.nombre(cr.get("score") or 0), P["mal"], 28, wrap=100, ecart=10).pack(side="left", padx=8, anchor="center")
    # 10.6 : grille du jour d'un ami, visible seulement quand j'ai moi aussi fini le mot du jour (vérifié par la base)
    moi_ = amis.uid()
    if uid != moi_ and compte.email() and amis.lire(f"amis/{moi_}/{uid}"):
        auj = datetime.date.today().isoformat(); fini = design.lire_config().get("last_mdj") == auj  # 10.7 : mot du jour joué aujourd'hui (toujours synchronisé)
        if fini:
            try: pousser()
            except Exception: pass
        g = amis.lire(f"mdj_grilles/{auj}/{uid}") if fini else None
        if isinstance(g, dict) and isinstance(g.get("l"), str): bloc_grille_ami(i, g)
        elif not fini and cm.get("jour") == auj: etiquette(i, "🔒 Finis le mot du jour pour voir sa grille", "texte", 13, P["texte2"]).pack(pady=(4, 0))
        elif fini and cm.get("jour") == auj: etiquette(i, "Sa grille apparaîtra à sa prochaine connexion", "texte", 13, P["texte2"]).pack(pady=(4, 0))
    msg = etiquette(i, "", "texte", 13, P["succes"], True); msg.pack()
    bf = tk.Frame(i, bg=i["bg"]); bf.pack(pady=(8, 0))
    design.Bouton(bf, "Fermer", o.destroy, largeur=120, hauteur=44, variante="discret", taille=14).pack(side="left")
    # 9.15 : déjà ami ou demande déjà envoyée → vérifié dans la base avant de proposer « Ajouter en ami »
    moi = amis.uid()
    ami = uid != moi and compte.email() and amis.lire(f"amis/{moi}/{uid}")
    envoyee = uid != moi and compte.email() and not ami and amis.lire(f"amis_demandes/{uid}/{moi}")
    if ami: msg.config(text="Vous êtes amis ✓")
    elif envoyee: msg.config(text="Demande d'ami envoyée ✓")
    elif uid != moi and compte.email():
        def ajouter():
            e = amis.demander(uid)
            msg.config(text=(e[2:] + " ✓" if e.startswith("✓") else e) if e else "Demande envoyée ✓", fg=P["danger"] if e and not e.startswith("✓") else P["succes"])
            try: bouton_ajout.destroy()
            except tk.TclError: pass
        bouton_ajout = design.Bouton(bf, "Ajouter en ami", ajouter, largeur=180, hauteur=44, taille=14); bouton_ajout.pack(side="left", padx=(10, 0))
    o.montrer(); o.fiche = True
    return o
