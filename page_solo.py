import tkinter as tk
import json, random, os, sys, time, datetime
import design
from design import (P, police, etiquette, espacer, Tuile, Bouton, Panneau, Icone, Clavier, Stat, Chips, Superposition, entete, fenetre_aide,
                    Champ, Interrupteur, CarteMenu, Curseur, melanger, TuileReglage, Bascule, Segments, PasPlage, ChoixHeure, CarteReglages)


def get_data_path(filename):
    return os.path.join(design.dossier_config(), filename)

def resource_path(relative_path):
    return design.resource_path(relative_path)

def nombre(n):
    """2450 -> « 2 450 » (espace fine insécable)."""
    return f"{int(n):,}".replace(",", " ")

def mmss(s): return f"{int(s) // 60:02d}:{int(s) % 60:02d}"
def lire_zoom():  # taille de la grille choisie par le joueur (commune au solo et au multijoueur)
    try: return max(0.6, min(1.6, float(design.lire_config().get("user_zoom", 1.0))))
    except (TypeError, ValueError): return 1.0

# --- Couleurs du thème (mises à jour par apply_theme_solo) ---
BG = ACCENT1 = ACCENT2 = MUTED = KEY_BG = TXT1 = None
ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZ"

def apply_theme_solo(theme_data):
    global BG, ACCENT1, ACCENT2, MUTED, KEY_BG, TXT1
    if not P: design.appliquer_theme(theme_data)
    BG, ACCENT1, ACCENT2, MUTED, KEY_BG, TXT1 = P["fond"], P["bien"], P["mal"], P["absent"], P["tuile"], P["texte"]


def charger_config_solo():
    config = {"nb_essais": 6, "nb_lettres_min": 6, "nb_lettres_max": 10, "last_mdj": "", "difficile": False}
    cfg = design.lire_config()
    for k in config:
        if k in cfg: config[k] = cfg[k]
    return config

_MOTS = None
def charger_mots():
    global _MOTS
    if _MOTS: return _MOTS
    def lire(p):
        p = resource_path(p)
        if not os.path.exists(p): return []
        for enc in ['utf-8', 'latin-1']:
            try:
                with open(p, 'r', encoding=enc) as f: return [l.strip().upper() for l in f if l.strip()]
            except Exception: continue
        return []
    liste = lire('fichiers/mots_trouver.txt')
    _MOTS = (liste, set(lire('fichiers/banque_mots.txt')) or set(liste))
    return _MOTS

TITRES = {"libre": "Solo", "mdj": "Mot du jour", "marathon": "Marathon"}
TEXTE_ABANDON = {"libre": "Le mot sera dévoilé et la partie comptée comme perdue.", "mdj": "Le mot du jour sera dévoilé et compté comme perdu : tu ne pourras plus le rejouer aujourd'hui.",
                 "marathon": "Le marathon s'arrête ici et le mot sera dévoilé."}


class EcranFin(tk.Frame):
    """Fin de partie solo : mot, résultat, statistiques, résumé de la grille, partage."""
    def __init__(self, parent, rejouer_cmd, menu_cmd):
        super().__init__(parent, bg=P["fond"])
        self.rejouer_cmd, self.menu_cmd = rejouer_cmd, menu_cmd

    def afficher(self, victoire, mot, historique, titre, stats, rejouer=True, partage=None, note=None, temps=None):
        """historique = [[(lettre, etat)]] ; stats = [(libellé, valeur, couleur)] ; partage = texte à copier."""
        for w in self.winfo_children(): w.destroy()
        c = tk.Frame(self, bg=P["fond"]); c.place(relx=0.5, rely=0.46, anchor="center")
        etiquette(c, "Le mot était", "texte", 17, P["texte2"]).pack()
        tl = tk.Frame(c, bg=P["fond"]); tl.pack(pady=(10, 22))
        t_tuile = max(30, min(56, 640 // max(1, len(mot)) - 8))
        for ch in mot:
            # 10.0 : perdu → lettres bien lisibles (comme une lettre tapée), plus en tuiles « absentes » pâles
            t = Tuile(tl, t_tuile); t.config(text=ch, bg=P["bien"] if victoire else P["tuile"], fg=P["sur_bien"] if victoire else P["texte"]); t.pack(side="left", padx=4)
        etiquette(c, titre, "titre", 46).pack()
        if note: etiquette(c, note, "texte", 17, P["texte2"]).pack(pady=(6, 0))
        st = tk.Frame(c, bg=P["fond"]); st.pack(pady=22)
        for lib, val, coul in stats: Stat(st, lib, val, coul, taille=34).pack(side="left", padx=30)
        if historique:  # 10.9 : temps de chaque essai à droite
            grille_temps(c, code_lignes(historique), temps or [], 22, False, derniers=8, largeur=560).pack(pady=(0, 22))
        self.msg = etiquette(c, "", "texte", 14, P["succes"], True); self.msg.pack(pady=(0, 6))
        bf = tk.Frame(c, bg=P["fond"]); bf.pack()
        if rejouer: Bouton(bf, "Rejouer", self._rejouer, largeur=210, hauteur=54, taille=17).pack(side="left", padx=8)
        Bouton(bf, "Retour", self.menu_cmd, largeur=230, hauteur=54, variante="discret", taille=17).pack(side="left", padx=8)
        self.place(relx=0, rely=0, relwidth=1, relheight=1); self.tkraise()

    def _copier(self, texte):
        try:
            self.clipboard_clear(); self.clipboard_append(texte); self.msg.config(text="Résultat copié ✓ — colle-le à tes amis")
        except tk.TclError: self.msg.config(text=texte)

    def _rejouer(self): self.place_forget(); self.rejouer_cmd()


class PageSolo(tk.Frame):
    """mode : libre, mdj, marathon."""
    def __init__(self, parent, controller, mdj=False, mode=None):
        super().__init__(parent, bg=P["fond"])
        self.controller, self.mode = controller, mode or ("mdj" if mdj else "libre")
        self.mdj = self.mode == "mdj"
        self.config = charger_config_solo(); self.config["mdj"] = self.mdj
        self.difficile = bool(self.config.get("difficile")) and self.mode != "mdj"
        self.liste_mots, self.banque_verif = charger_mots()
        self.marathon = {"mots": 0, "score": 0, "temps": 0, "detail": []}
        self.jeu = PageJeu(self, self); self.jeu.pack(fill="both", expand=True)
        self.jeu.initialiser_partie()

    def sauver_parametres(self):
        design.maj_config(**{k: self.config[k] for k in ("nb_essais", "nb_lettres_min", "nb_lettres_max", "last_mdj")})

    def nouvelle_partie(self):
        """« Rejouer » : nouveau mot (libre) ou nouveau marathon."""
        if self.mode == "marathon": self.marathon = {"mots": 0, "score": 0, "temps": 0, "detail": []}
        self.jeu.initialiser_partie()

    def retour_accueil(self):
        self.jeu.timer_actif = False
        self.winfo_toplevel().unbind("<Key>")
        if self.mode == "mdj": self.controller.creer_menu_accueil()
        else: self.controller.ouvrir_menu_solo()


class PageJeu(tk.Frame):
    def __init__(self, parent, controller):
        super().__init__(parent, bg=P["fond"]); self.controller, self.timer_actif = controller, False
        self.timer_gen = 0

    def initialiser_partie(self):
        self.timer_actif = False
        for w in self.winfo_children(): w.destroy()
        ctl = self.controller; conf, mots, mode = ctl.config, ctl.liste_mots, ctl.mode
        auj = datetime.date.today().isoformat()
        if mode == "mdj":
            import compte  # 9.17 : déjà joué sur un autre appareil du compte (ou avant de se connecter) ?
            if compte.email():
                try: compte.tirer()
                except Exception: pass
            l = design.lire_config().get("last_mdj") or ""
            if l > (conf.get("last_mdj") or ""): conf["last_mdj"] = l
            if conf.get("last_mdj") == auj:
                mdj_deja_joue(self, ctl); return  # 10.0 : résultat du jour, compte à rebours, classement
            self.mot = design.mot_graine(sorted(mots), "mdj:" + auj); self.nb_essais_partie = 7  # même mot sur PC et sur le web
            # la journée ne compte comme jouée que lorsque le mot a été vu (victoire, défaite ou abandon) : en quittant avant, on reprend avec ses essais
        else:
            mi, ma = conf["nb_lettres_min"], conf["nb_lettres_max"]; filtre = [m for m in mots if mi <= len(m) <= ma]
            self.mot = random.choice(filtre if filtre else mots); self.nb_essais_partie = conf["nb_essais"]

        self.penalite_dict, self.inconnus, self.historique_complet, self.fini_local = 0, 0, [], False
        self.temps_essais = []  # 10.9 : secondes écoulées à chaque essai validé
        self.statut_lettres = {l: None for l in ALPHABET}
        titre = TITRES[mode] + (f" · mot {ctl.marathon['mots'] + 1}" if mode == "marathon" else "") \
            + f" · {len(self.mot)} lettres" + (" · difficile" if ctl.difficile else "")
        def droite(h):  # taille de la grille (− 100 % +) et aide
            f = tk.Frame(h, bg=P["fond"])
            Icone(f, "moins", lambda: self.zoomer(-0.1), 32).pack(side="left")
            self.lbl_zoom = etiquette(f, f"{round(lire_zoom() * 100)} %", "texte", 13, P["texte2"], width=5); self.lbl_zoom.pack(side="left")
            Icone(f, "plus", lambda: self.zoomer(0.1), 32).pack(side="left", padx=(0, 14))
            Icone(f, "aide", lambda: self.aide.montrer()).pack(side="left")
            return f
        entete(self, titre, ctl.retour_accueil, droite=droite, retour_nom="Accueil" if mode == "mdj" else "Solo")

        stats = tk.Frame(self, bg=P["fond"]); stats.pack(pady=(10, 0))
        self.s_temps = Stat(stats, "Temps", "00:00"); self.s_temps.pack(side="left", padx=40)
        self.s_score = Stat(stats, "Score", "0", P["mal"])
        if mode != "mdj": self.s_score.pack(side="left", padx=40)  # 9.6 : pas de score au mot du jour
        self.s_essai = Stat(stats, "Essai", "1"); self.s_essai.pack(side="left", padx=40)
        self.s_essai.set("1", suffixe=f" / {self.nb_essais_partie}")
        if mode == "marathon":
            self.s_total = Stat(stats, "Total", nombre(ctl.marathon["score"]), P["bien"]); self.s_total.pack(side="left", padx=40)

        taille = self.taille_tuile()
        self.grid_frame = tk.Frame(self, bg=P["fond"]); self.grid_frame.pack(pady=(18, 0))
        self.ligne_actuelle, self.mot_tape, self.grille_labels = 0, [self.mot[0]], []
        for l in range(self.nb_essais_partie):
            ligne = []
            for c in range(len(self.mot)):
                case = Tuile(self.grid_frame, taille)
                case.grid(row=l, column=c, padx=4, pady=4); ligne.append(case)
            self.grille_labels.append(ligne)
        self.label_message = etiquette(self, "", "texte", 15, P["danger"], True); self.label_message.pack(pady=(8, 4))
        self.clavier = Clavier(self, self.ajouter_lettre, self.effacer, self.valider, hauteur=self.hauteur_touche(), zoom=lire_zoom()); self.clavier.pack(pady=(0, 16))
        lien = etiquette(self, "Abandonner", "texte", 14, P["texte2"], cursor="hand2"); lien.pack()
        lien.bind("<Button-1>", lambda e: self.abandonner())
        self.overlay_fin = EcranFin(self, ctl.nouvelle_partie, ctl.retour_accueil)
        self.aide = fenetre_aide(self)
        self.timer_gen = getattr(self, "timer_gen", 0) + 1
        self.debut_temps, self.timer_actif = time.time(), True; self.update_loop(self.timer_gen)
        self.winfo_toplevel().bind("<Key>", self.clavier_physique); self.maj_affichage()
        if mode == "mdj": self.reprendre_mdj()
        if mode == "marathon" and (ctl.winfo_width() if ctl.winfo_width() > 200 else 1200) >= 1180:  # 9.4 : classement en direct, à gauche
            import classements
            classements.PanneauClassement(self, "marathon", live=ctl.marathon["score"], largeur=260, on_fiche=lambda u: classements.fiche_joueur(ctl, u)).place(x=24, y=110, anchor="nw")

    def reprendre_mdj(self):
        """Mot du jour quitté avant d'avoir vu le mot : on retrouve ses essais, son score et son temps (jamais une grille vierge avec les indices en poche)."""
        sauve = design.lire_config().get("mdj_en_cours") or {}; tps = design.lire_config().get("mdj_temps") or {}; auj = datetime.date.today().isoformat()
        ecoule = max(int(sauve.get("ecoule") or 0) if sauve.get("date") == auj else 0, int(tps.get("ecoule") or 0) if tps.get("date") == auj else 0)
        if ecoule: self.debut_temps = time.time() - ecoule; self.s_temps.set(mmss(ecoule))  # même sans essai validé : le chrono ne repart pas de zéro
        if sauve.get("date") != auj or not sauve.get("lignes"): return
        tc = sauve.get("tc") if isinstance(sauve.get("tc"), list) else []
        for k, tentative in enumerate(sauve["lignes"][:self.nb_essais_partie - 1]):
            if len(tentative) != len(self.mot): continue
            self.mot_tape = list(tentative)
            for i, ch in enumerate(tentative): self.grille_labels[self.ligne_actuelle][i].config(text=ch)
            self.appliquer_essai(tentative)
            self.temps_essais.append(tc[k] if k < len(tc) and isinstance(tc[k], (int, float)) else None)
            self.ligne_actuelle += 1; self.mot_tape = [self.mot[0]]
        self.penalite_dict = int(sauve.get("penalite") or 0)
        self.s_essai.set(str(self.ligne_actuelle + 1)); self.maj_affichage()

    def sauver_mdj(self):
        """Mot du jour en cours : essais validés, pénalités et temps écoulé (relus par reprendre_mdj)."""
        lignes = ["".join(ch for ch, _ in l) for l in self.historique_complet]
        design.maj_config(mdj_en_cours={"date": datetime.date.today().isoformat(), "lignes": lignes, "tc": self.temps_essais, "penalite": self.penalite_dict, "ecoule": int(time.time() - self.debut_temps)})

    def hauteur_fenetre(self):
        try: h = self.winfo_toplevel().winfo_height()
        except Exception: h = 860
        return 860 if h < 200 else h

    def hauteur_touche(self):
        return 50 if self.hauteur_fenetre() >= 760 else 40

    def taille_tuile(self):
        h = self.hauteur_fenetre()
        dispo = h - 300 - 3 * (self.hauteur_touche() + 8)
        return int(max(24, min(80, min(58, dispo / self.nb_essais_partie - 8, 560 / len(self.mot) - 8) * lire_zoom())))

    def zoomer(self, d):
        z = round(max(0.6, min(1.6, lire_zoom() + d)), 2)
        design.maj_config(user_zoom=z); self.lbl_zoom.config(text=f"{round(z * 100)} %")
        t = self.taille_tuile()
        for ligne in self.grille_labels:
            for case in ligne: case.set_taille(t)
        if getattr(self, "clavier", None): self.clavier.set_zoom(z)  # le clavier suit la taille de la grille

    def score_actuel(self, ecoule):
        # 9.7 : points si le mot est trouvé à cet essai
        return design.score_mot(len(self.mot), self.nb_essais_partie, self.ligne_actuelle + 1, self.controller.difficile, ecoule, self.inconnus)

    def update_loop(self, gen):
        if self.timer_actif and gen == self.timer_gen:
            ecoule = int(time.time() - self.debut_temps)
            if ecoule > 0 and self.controller.mode == "mdj": design.maj_config(mdj_temps={"date": datetime.date.today().isoformat(), "ecoule": ecoule})  # 9.22 : temps retenu chaque seconde (local) : le chrono reprend là où on l'a quitté
            self.s_temps.set(mmss(ecoule))
            self.s_score.set(nombre(self.score_actuel(ecoule))); self.after(1000, lambda: self.update_loop(gen))

    def message(self, texte, couleur=None, duree=1600):
        self.label_message.config(text=texte, fg=couleur or P["danger"])
        self.after(duree, lambda: self.label_message.config(text="") if not self.fini_local and self.label_message.cget("text") == texte else None)

    def valider(self):
        if len(self.mot_tape) != len(self.mot) or self.fini_local: return
        tentative = "".join(self.mot_tape)
        if tentative not in self.controller.banque_verif and tentative != self.mot:
            if self.controller.mode == "mdj": self.message("Mot inconnu"); return  # 9.6 : mot du jour sans points
            self.inconnus += 1; self.s_score.set(nombre(self.score_actuel(int(time.time() - self.debut_temps))))
            self.message("Mot inconnu  ·  −5 %"); return
        if self.controller.difficile:
            err = design.verifier_difficile(self.mot_tape, [("".join(ch for ch, _ in l), [e for _, e in l]) for l in self.historique_complet])
            if err: self.message(err, duree=2200); return
        self.appliquer_essai(tentative); self.temps_essais.append(int(time.time() - self.debut_temps))
        if tentative == self.mot: self.fini_local = True; self.gestion_fin("VICTOIRE")
        elif self.ligne_actuelle + 1 >= self.nb_essais_partie: self.fini_local = True; self.gestion_fin("PERDU")
        else:
            self.ligne_actuelle += 1; self.mot_tape = [self.mot[0]]
            self.s_essai.set(str(self.ligne_actuelle + 1)); self.maj_affichage()
            if self.controller.mode != "mdj": self.s_score.set(nombre(self.score_actuel(int(time.time() - self.debut_temps))))
            if self.controller.mode == "mdj": self.sauver_mdj()

    def appliquer_essai(self, tentative):
        """Évalue l'essai (mot_tape) : couleurs de la ligne, clavier, historique."""
        res = design.evaluer(self.mot_tape, self.mot)
        for i, char in enumerate(self.mot_tape):
            cur = self.statut_lettres.get(char)
            if res[i] == "bien": self.statut_lettres[char] = "bien"
            elif res[i] == "mal" and cur != "bien": self.statut_lettres[char] = "mal"
            elif res[i] == "absent" and cur not in ("bien", "mal"): self.statut_lettres[char] = "absent"
        self.maj_clavier(); self.historique_complet.append([(self.mot_tape[i], res[i]) for i in range(len(self.mot))])
        for i, etat in enumerate(res): self.grille_labels[self.ligne_actuelle][i].config(bg=P[etat])
        for case in self.grille_labels[self.ligne_actuelle]: case.set_curseur(False)

    def gestion_fin(self, statut):
        ctl = self.controller; mode = ctl.mode
        victoire = statut == "VICTOIRE"
        ecoule = int(time.time() - self.debut_temps)
        score = self.score_actuel(ecoule) if victoire and mode != "mdj" else 0  # 9.6 : pas de score au mot du jour
        self.timer_actif = False; self.fini_local = True
        essais_n = self.ligne_actuelle + 1
        etats = [[e for _, e in l] for l in self.historique_complet]
        detail = {"l": code_lignes(self.historique_complet), "tl": temps_par_essai(self.temps_essais), "t": ecoule}  # 10.9 : mots tentés et temps de chaque essai
        if mode == "marathon":
            ctl.marathon["temps"] += ecoule
            ctl.marathon["detail"] = (ctl.marathon.get("detail", []) + [dict({"m": self.mot, "v": victoire, "e": essais_n, "s": int(score)}, **detail)])[-60:]
            if victoire:  # mot suivant
                ctl.marathon["mots"] += 1; ctl.marathon["score"] += score
                self.s_total.set(nombre(ctl.marathon["score"]))
                self.label_message.config(text=f"Trouvé ! +{nombre(score)} pts · mot suivant…", fg=P["succes"])
                self.after(1300, lambda: self.initialiser_partie() if self.winfo_exists() else None)
                return
            self.winfo_toplevel().unbind("<Key>")
            m = ctl.marathon; ancien = design.lire_stats()["marathon"].get("meilleur_points", 0)
            cf = ctl.config
            record = design.enregistrer_marathon(m["mots"], m["score"], self.mot, {"essais": cf["nb_essais"], "lmin": cf["nb_lettres_min"], "lmax": cf["nb_lettres_max"], "difficile": bool(ctl.difficile)}, {"t": m["temps"], "w": m.get("detail", [])})
            note = "Nouveau record !" if record and m["score"] else f"Record : {nombre(max(ancien, m['score']))} pts"
            partage = f"SMOUT · Marathon · {m['mots']} mot{'s' if m['mots'] > 1 else ''} · {nombre(m['score'])} pts" + (" · difficile" if ctl.difficile else "") + f"\n{design.URL_WEB}"
            self.overlay_fin.afficher(False, self.mot, self.historique_complet, "Marathon terminé",
                                      [("Mots trouvés", str(m["mots"]), None), ("Score total", nombre(m["score"]), P["mal"]), ("Temps", mmss(m["temps"]), None)],
                                      partage=partage, note=note, temps=detail["tl"])
            return
        self.winfo_toplevel().unbind("<Key>")
        if mode == "mdj":
            ctl.config["last_mdj"] = datetime.date.today().isoformat(); ctl.sauver_parametres()
            design.maj_config(mdj_en_cours=None, mdj_temps=None)  # le mot est vu : plus rien à reprendre
            design.enregistrer_resultat_mdj(victoire)
            import amis; amis.publier_joue()  # 10.0 : pas de rappel du mot du jour s'il est déjà joué
        essais_txt = f"{essais_n} / {self.nb_essais_partie}" if victoire else f"– / {self.nb_essais_partie}"
        design.enregistrer_partie({"libre": "solo", "mdj": "mdj"}[mode], victoire, essais_n, score, self.mot, "", ecoule, detail)
        partage = None
        if mode == "mdj":
            t = f"Mot du jour {datetime.date.today().strftime('%d/%m')}"
            if ctl.difficile: t += " (difficile)"
            partage = design.texte_partage(t, etats, essais_txt.replace(" ", ""), None, design.URL_WEB)
            # 10.0 : grille du jour gardée pour la page « déjà joué » (lettres masquées tant qu'on ne demande pas à les voir)
            design.maj_config(mdj_resultat={"d": datetime.date.today().isoformat(), "v": bool(victoire), "e": essais_n, "max": self.nb_essais_partie, "t": int(ecoule), "partage": partage,
                                            "lignes": detail["l"], "tl": detail["tl"]})
        titre = ("Bravo, mot du jour trouvé !" if mode == "mdj" else "Bravo, mot trouvé !") if victoire else "Perdu…"
        self.overlay_fin.afficher(victoire, self.mot, self.historique_complet, titre,
                                  [("Temps", mmss(ecoule), None), ("Essais", essais_txt, None)] if mode == "mdj" else
                                  [("Temps", mmss(ecoule), None), ("Score", nombre(score), P["mal"]), ("Essais", essais_txt, None)],
                                  rejouer=mode != "mdj", partage=partage, temps=detail["tl"])

    def maj_clavier(self):
        for char, etat in self.statut_lettres.items(): self.clavier.set_couleur(char, P[etat] if etat else None)

    def abandonner(self):
        """10.10 : « Abandonner » demande confirmation (comme le site)."""
        if self.fini_local or getattr(self, "confirmation", False): return
        self.confirmation = True
        ok = design.confirmer(self, "Abandonner ?", TEXTE_ABANDON[self.controller.mode], "Abandonner", "Continuer")
        self.confirmation = False
        if ok and not self.fini_local and self.winfo_exists(): self.gestion_fin("PERDU")

    def clavier_physique(self, e):
        if not self.winfo_viewable() or self.fini_local or getattr(self, "confirmation", False): return
        c = e.char.upper()
        if c and c in ALPHABET: self.ajouter_lettre(c)
        elif e.keysym == "BackSpace": self.effacer()
        elif e.keysym in ("Return", "KP_Enter"): self.valider()

    def ajouter_lettre(self, c):
        if len(self.mot_tape) < len(self.mot) and not self.fini_local:
            self.mot_tape.append(c); self.maj_affichage()

    def effacer(self):
        if self.fini_local: return
        if len(self.mot_tape) > 1: self.mot_tape.pop()
        self.maj_affichage()

    def maj_affichage(self):
        if self.fini_local: return
        ligne = self.grille_labels[self.ligne_actuelle]
        for i, case in enumerate(ligne):
            if i < len(self.mot_tape):
                case.config(text=self.mot_tape[i], bg=ACCENT1 if i == 0 else BG)
            else:
                case.config(text="", bg=BG)
            case.set_curseur(i == len(self.mot_tape))


COULEUR_MARATHON = "#A78BFA"  # couleur propre au Marathon (même que COULEUR_MARATHON de smout.js)

def resume_reglages(c):
    mn, mx = c["nb_lettres_min"], c["nb_lettres_max"]
    longueur = f"{mn} lettres" if mn == mx else f"{mn} à {mx} lettres"
    return f"{c['nb_essais']} essais · {longueur}" + (" · difficile" if c.get("difficile") else "")


class PageMenuSolo(tk.Frame):
    """Page intermédiaire du solo : titre en tuiles, grand bouton « Jouer », puis Marathon et Paramètres (chacun avec son icône)."""
    def __init__(self, parent, controller):
        super().__init__(parent, bg=P["fond"]); self.controller = controller
        entete(self, "", controller.creer_menu_accueil, retour_nom="Accueil")
        rec = design.lire_stats()["marathon"].get("meilleur_points", 0)
        centre = tk.Frame(self, bg=P["fond"])
        centre.place(relx=0.5, rely=0.5, anchor="center")
        titre = tk.Frame(centre, bg=P["fond"]); titre.pack(pady=(0, 4))
        for ch, e in zip("SOLO", ("bien", "mal", "bien", "mal")):
            t = Tuile(titre, 60); t.config(text=ch, bg=P[e]); t.pack(side="left", padx=4)
        etiquette(centre, "À votre rythme", "texte", 18, P["texte2"]).pack(pady=(6, 14))
        CarteMenu(centre, "Jouer", "Partie normale · un mot, à votre rythme", lambda: controller.ouvrir_solo(False), largeur=796, hauteur=170,
                  couleur=P["bien"], texte=P["sur_hero"], degrade=P["hero_fin"], icone="jouer", rond=True, grand=True).pack()
        ligne = tk.Frame(centre, bg=P["fond"]); ligne.pack(pady=(14, 0))
        CarteMenu(ligne, "Marathon", f"Record {nombre(rec)} pts" if rec else "Jusqu'à l'erreur", controller.ouvrir_marathon, largeur=390, hauteur=96,
                  couleur=COULEUR_MARATHON, texte="#14182A", icone="infini").pack(side="left", padx=(0, 16))
        CarteMenu(ligne, "Paramètres", resume_reglages(charger_config_solo()), controller.ouvrir_parametres, largeur=390, hauteur=96,
                  couleur=melanger(P["panneau"], P["mal"], 0.2), texte=P["texte"], texte2=P["texte2"], contour=melanger(P["panneau"], P["mal"], 0.6),
                  fond_icone=P["mal"], encre_icone=P["sur_mal"], icone="engrenage").pack(side="left")  # 10.0 : aux couleurs du thème, plus voyante (plus de blanc fixe)
        import classements  # 9.9 : classement du marathon sous les cartes, centré
        classements.PanneauClassement(centre, "marathon", largeur=440, on_fiche=lambda u: classements.fiche_joueur(controller, u)).pack(pady=(22, 0))


class PageStats(tk.Frame):
    """Statistiques enregistrées sur cet appareil."""
    def __init__(self, parent, controller):
        super().__init__(parent, bg=P["fond"]); self.controller = controller
        st = design.lire_stats()
        entete(self, "", controller.creer_menu_accueil, retour_nom="Accueil")
        c = tk.Frame(self, bg=P["fond"]); c.pack(pady=(0, 0), padx=60, fill="x")
        etiquette(c, "Statistiques", "titre", 46).pack(anchor="w", pady=(0, 16))
        haut = tk.Frame(c, bg=P["fond"]); haut.pack(anchor="w")
        for col, (cle, nom) in enumerate((("solo", "Solo"), ("mdj", "Mot du jour"))):
            s = st[cle]; p = Panneau(haut, padding=20, largeur=330); p.grid(row=0, column=col, padx=(0, 16), sticky="n")
            i = p.interieur
            etiquette(i, nom, "texte", 18, gras=True).pack(anchor="w")
            l = tk.Frame(i, bg=i["bg"]); l.pack(anchor="w", pady=(8, 10))
            taux = round(100 * s["victoires"] / s["parties"]) if s["parties"] else 0
            for k, (lib, v) in enumerate((("Parties", s["parties"]), ("Réussite", f"{taux} %"), ("Série", s["serie"]), ("Max", s["meilleure_serie"]))):
                Stat(l, lib, str(v), taille=22).grid(row=0, column=k, padx=(0, 14))
            rep = s["repartition"]; mx = max([1] + list(rep.values()))
            for n in range(1, 9):
                v = rep.get(str(n), 0)
                if n > 7 and not v: continue
                r = tk.Frame(i, bg=i["bg"]); r.pack(anchor="w", pady=1)
                etiquette(r, str(n), "chiffres", 13, P["texte2"], width=2).pack(side="left")
                w = 18 + int(200 * v / mx)
                b = tk.Canvas(r, width=w + 30, height=20, bg=i["bg"], highlightthickness=0); b.pack(side="left")
                if not v:  # 10.0 : plus de pastille « 0 », juste un petit trait
                    design.arrondi(b, 0, 7, 10, 13, 3, fill=P["tuile"], outline=""); continue
                design.arrondi(b, 0, 1, w, 19, 5, fill=P["bien"] if v == mx else P["tuile"], outline="")
                b.create_text(w - 6, 10, text=str(v), anchor="e", fill=P["sur_bien"] if v == mx else P["texte"], font=police("chiffres", 11))
        bas = tk.Frame(c, bg=P["fond"]); bas.pack(anchor="w", pady=16)
        m = st["marathon"]; p = Panneau(haut, padding=20, largeur=330); p.grid(row=0, column=2, sticky="n")
        i = p.interieur
        etiquette(i, "Marathon", "texte", 18, gras=True).pack(anchor="w")
        l = tk.Frame(i, bg=i["bg"]); l.pack(anchor="w", pady=(8, 0))
        for k, (lib, v) in enumerate((("Record", nombre(m.get("meilleur_points", 0)) + " pts"), ("Plus de mots", m["record"]), ("Parties", m["parties"]))):
            Stat(l, lib, str(v), taille=22).grid(row=0, column=k, padx=(0, 14))
        p = Panneau(bas, padding=20, largeur=1022); p.grid(row=0, column=0, sticky="n")
        i = p.interieur
        etiquette(i, "Dernières parties", "texte", 18, gras=True).pack(anchor="w", pady=(0, 6))
        if not st["historique"]: etiquette(i, "Aucune partie pour le moment.", "texte", 15, P["texte2"]).pack(anchor="w")
        tab = tk.Frame(i, bg=i["bg"]); tab.pack(anchor="w")
        for r, h in enumerate(st["historique"][:7]):
            g = TITRES.get({"solo": "libre"}.get(h["g"], h["g"]), h["g"])
            if h["g"] == "marathon": res = f"{h['e']} mot" + ("s" if h["e"] > 1 else "")
            else: res = f"{h['e']} essai" + ("s" if h["e"] > 1 else "") if h["v"] else "perdu"
            coul = P["texte"] if h["v"] else P["texte2"]
            for col, (txt, role) in enumerate(((f"{h['d'][8:10]}/{h['d'][5:7]}", "chiffres"), (g, "texte"), (h["m"], "chiffres"), (res, "texte"), (f"{nombre(h['s'])} pts", "chiffres"))):
                e = etiquette(tab, txt, role, 13, coul); e.grid(row=r, column=col, sticky="e" if col == 4 else "w", padx=(0, 18), pady=1)
                e.config(cursor="hand2"); e.bind("<Button-1>", lambda ev, h=h: resume_partie(self, h))  # 10.9 : résumé de la partie


class PageParametres(tk.Frame):
    """Paramètres du solo (ouverts depuis le menu Solo), en liste comme parametres() du site (10.0) : enregistrés à chaque changement.
    La taille de la grille se règle en jeu (− 100 % +), comme en multijoueur."""
    def __init__(self, parent, controller):
        super().__init__(parent, bg=P["fond"]); self.controller = controller
        self.config = charger_config_solo()
        entete(self, "", controller.ouvrir_menu_solo, retour_nom="Solo")
        corps = page_reglages(self, "Paramètres")
        g = CarteReglages(corps, "Partie"); g.pack(anchor="w")
        g.ligne("lignes", "Essais par mot", lambda p, L: self._mem("c_essais", Segments(p, [4, 5, 6, 7, 8], self.config["nb_essais"], lambda v: self.save(), largeur=L)), dessous=True)
        g.ligne("regle", "Longueur des mots", lambda p, L: self._mem("c_lettres", PasPlage(p, 6, 10, (self.config["nb_lettres_min"], self.config["nb_lettres_max"]), lambda v: self.save())))
        g = CarteReglages(corps, "Difficulté"); g.pack(anchor="w")
        g.ligne("eclair", "Mode difficile", lambda p, L: self._mem("i_diff", Bascule(p, bool(self.config.get("difficile")), lambda v: self.save())),
                desc="Les lettres trouvées doivent être réutilisées")

    def _mem(self, nom, w): setattr(self, nom, w); return w

    def save(self):
        a, b = self.c_lettres.get()
        design.maj_config(nb_essais=self.c_essais.get(), nb_lettres_min=a, nb_lettres_max=b, difficile=self.i_diff.valeur, daltonien=False)  # 9.14 : plus de mode daltonien


def page_reglages(page, titre):
    """10.0 : colonne de 560 px en haut de la page, titre à gauche (pages en liste, comme .rg du site)."""
    corps = tk.Frame(page, bg=P["fond"]); corps.pack(anchor="n", pady=(2, 30))
    etiquette(corps, titre, "titre", 34).pack(anchor="w", padx=4)
    return corps


class PageReglages(tk.Frame):
    """10.0 : page Réglages (engrenage de l'accueil), comme reglages() du site : pour l'instant les notifications,
    enregistrées à chaque changement (préférences du compte, communes au site) + notifications Windows de cet appareil."""
    def __init__(self, parent, controller):
        import amis, compte
        super().__init__(parent, bg=P["fond"]); self.controller = controller; self.notifs = None; self._attente = None
        entete(self, "", controller.creer_menu_accueil, retour_nom="Accueil")
        corps = page_reglages(self, "Réglages")
        if not compte.email():
            g = CarteReglages(corps, "Notifications"); g.pack(anchor="w")
            g.ligne("cloche", "Notifications", lambda p, L: Bouton(p, "Créer un compte", controller.ouvrir_compte, largeur=150, hauteur=36, taille=13, variante="discret"),
                    desc="Avec un compte seulement")
            return
        g = CarteReglages(corps, "Cet appareil"); g.pack(anchor="w")
        on = bool(design.lire_config().get("notifs_windows", True))
        g.ligne("cloche", "Notifications Windows", lambda p, L: self._mem("i_win", Bascule(p, on, self.basculer_appareil)))
        g = CarteReglages(corps, "Me prévenir pour", grise=not on); g.pack(anchor="w")  # notifications coupées sur cet appareil : choix grisés
        pr = amis.prefs_notifs(); self.notifs = {}
        for k, t, ic in amis.TYPES_NOTIFS:
            g.ligne(ic, t, lambda p, L, k=k: self.notifs.setdefault(k, Bascule(p, bool(pr[k]), lambda v: self.save(), actif=on)))
        g.ligne("horloge", "Heure du rappel", lambda p, L: self._mem("c_heure", ChoixHeure(p, max(8, min(22, int(pr.get("heure") or 19))), lambda v: self.save(), actif=on)))

    def basculer_appareil(self, v):
        self.save(); self.after(10, self.controller.ouvrir_reglages)  # redessinée : choix grisés ou non

    def _mem(self, nom, w): setattr(self, nom, w); return w

    def save(self):
        if self.notifs is None: return
        import amis
        design.maj_config(notifs_windows=self.i_win.valeur)
        if self._attente: self.after_cancel(self._attente)
        p = {**{k: c.valeur for k, c in self.notifs.items()}, "heure": self.c_heure.get()}
        self._attente = self.after(300, lambda: amis.enregistrer_prefs(p))


def temps_avant_demain():
    """« 7 h 12 » (ou « 25 min ») jusqu'au prochain mot du jour, comme tempsAvantDemain du site."""
    m = (datetime.datetime.combine(datetime.date.today() + datetime.timedelta(days=1), datetime.time()) - datetime.datetime.now()).total_seconds() / 60
    h, mn = int(m // 60), int(m % 60)
    return f"{h} h {mn:02d}" if h else f"{max(1, mn)} min"


def mdj_deja_joue(page, ctl):
    """10.0 : mot du jour déjà joué (comme mdjDejaJoue du site) : ma grille (lettres cachées par défaut, pour ne pas divulgâcher),
    temps, essais, série, compte à rebours jusqu'au prochain mot, copie du résultat et classement de la semaine."""
    import classements
    from design import Defilant
    entete(page, "", ctl.retour_accueil, retour_nom="Accueil")
    zone = Defilant(page, hauteur=200); zone.pack(fill="both", expand=True)
    corps = tk.Frame(zone.interieur, bg=P["fond"]); corps.pack(anchor="n", pady=(2, 30))
    etiquette(corps, "Mot du jour", "titre", 34).pack(anchor="w", padx=4, pady=(0, 14))
    r = design.lire_config().get("mdj_resultat") or {}
    ok = r.get("d") == datetime.date.today().isoformat() and isinstance(r.get("lignes"), list)
    serie, _ = design.serie_mot_du_jour()
    p = Panneau(corps, padding=20, rayon=16, largeur=560); p.pack(anchor="w")
    i = p.interieur; col = tk.Frame(i, bg=i["bg"], width=520); col.pack()
    if ok:
        etiquette(col, (f"Trouvé en {r['e']} essai{'s' if r['e'] > 1 else ''} ✓" if r.get("v") else "Pas trouvé aujourd'hui"), "texte", 19, gras=True).pack()
        grille = tk.Frame(col, bg=i["bg"]); grille.pack(pady=14)
        etat = {"montre": False}
        def dessiner():
            for w in grille.winfo_children(): w.destroy()
            grille_temps(grille, r["lignes"], r.get("tl"), 32, etat["montre"], mini=False, largeur=500).pack()  # 10.9 : temps de chaque essai à droite
        def basculer():
            etat["montre"] = not etat["montre"]; dessiner()
            voir.texte = "Masquer les lettres" if etat["montre"] else "Afficher les lettres"; voir._dessiner()
        dessiner()
        voir = Bouton(col, "Afficher les lettres", basculer, largeur=220, hauteur=44, variante="discret"); voir.pack()
    else:
        etiquette(col, "Déjà joué aujourd'hui", "texte", 19, gras=True).pack()
    st = tk.Frame(col, bg=i["bg"]); st.pack(pady=(16, 0))
    if ok:
        Stat(st, "Temps", mmss(r.get("t", 0)), taille=26).pack(side="left", padx=18)
        Stat(st, "Essais", f"{r['e']} / {r['max']}" if r.get("v") else f"– / {r.get('max', 7)}", taille=26).pack(side="left", padx=18)
    Stat(st, "Série", f"{serie or 0}", taille=26).pack(side="left", padx=18)
    pro = tk.Frame(col, bg=i["bg"]); pro.pack(pady=(14, 0))
    etiquette(pro, "Prochain mot dans ", "texte", 14, P["texte2"]).pack(side="left")
    compte_l = etiquette(pro, temps_avant_demain(), "texte", 14, None, True); compte_l.pack(side="left")
    def tic():
        if compte_l.winfo_exists(): compte_l.config(text=temps_avant_demain()); compte_l.after(20000, tic)
    compte_l.after(20000, tic)
    classements.PanneauClassement(corps, "mdj", largeur=560, on_fiche=lambda u: classements.fiche_joueur(ctl.controller if hasattr(ctl, "controller") else ctl, u)).pack(pady=(20, 0))


# 10.9 : grille d'une partie avec le temps de chaque essai à droite (comme grilleTemps du site)
def code_lignes(historique):
    """[[(lettre, etat)]] -> [[mot, "bmaa…"]] (b bien placée, m mal placée, a absente)."""
    return [["".join(l for l, _ in li), "".join({"bien": "b", "mal": "m"}.get(e, "a") for _, e in li)] for li in historique]


def temps_par_essai(tc):
    """Secondes écoulées à chaque essai -> secondes passées sur chaque essai (None si inconnu)."""
    return [None if c is None or (i and tc[i - 1] is None) else max(0, c - (tc[i - 1] if i else 0)) for i, c in enumerate(tc)]


def moments_essais(tl):
    """10.13 : moment (temps écoulé depuis le début) où chaque mot a été tenté ; vide dès qu'un essai est inconnu."""
    c = 0; ok = True; r = []
    for x in (tl or []):
        if not ok or not isinstance(x, (int, float)): ok = False; r.append(None)
        else: c += x; r.append(c)
    return r


def grille_temps(parent, lignes, tl, taille=24, lettres=True, mini=True, largeur=None, derniers=None):
    bg = design.fond_parent(parent); f = tk.Frame(parent, bg=bg)
    mo = moments_essais(tl); n0 = max(0, len(lignes) - derniers) if derniers else 0; mo = mo[n0:]; lignes = lignes[n0:]
    avec = any(x is not None for x in mo); LT = 44; nb = max([1] + [len(c) for _, c in lignes])
    if largeur: taille = max(14, min(taille, (largeur - (LT + 8 if avec else 0)) // nb - 4))  # tient toujours dans la largeur
    for k, (mot, cod) in enumerate(lignes):
        l = tk.Frame(f, bg=bg); l.pack(pady=2)
        for i, c in enumerate(cod):
            t = Tuile(l, taille, mini=mini); t.config(text=(mot[i] if lettres and i < len(mot) else ""), bg=P[{"b": "bien", "m": "mal"}.get(c, "absent")]); t.pack(side="left", padx=2)
            if c not in "bm": design.arrondi(t, 1, 1, taille - 1, taille - 1, t.rayon, fill="", outline=P["bordure"], width=1.5)  # cases grises visibles sur le panneau
        if avec:
            v = mo[k] if k < len(mo) else None
            z = tk.Frame(l, bg=bg, width=LT, height=taille); z.pack(side="left", padx=(8, 0)); z.pack_propagate(False)
            etiquette(z, mmss(v) if v is not None else "", "chiffres", 13, P["texte2"]).pack(side="left")
    return f


NOMS_GENRES = {"solo": "Solo", "mdj": "Mot du jour", "defi": "Défi", "marathon": "Marathon"}
JOURS_FR = ["lundi", "mardi", "mercredi", "jeudi", "vendredi", "samedi", "dimanche"]
MOIS_FR = ["janvier", "février", "mars", "avril", "mai", "juin", "juillet", "août", "septembre", "octobre", "novembre", "décembre"]


def date_longue(d):
    j = datetime.date.fromisoformat(d); return f"{JOURS_FR[j.weekday()]} {j.day} {MOIS_FR[j.month - 1]}"


def resume_partie(page, x):
    """10.9 : résumé d'une partie des « Dernières parties » (comme resumePartie du site) : mots tentés, temps, essais, score ; chaque mot d'un marathon."""
    o = Superposition(page.winfo_toplevel(), largeur=500); i = o.interieur
    col = tk.Frame(i, bg=i["bg"]); col.pack()
    etiquette(col, design.espacer(f"{NOMS_GENRES.get(x['g'], x['g'])} · {date_longue(x['d'])}"), "texte", 12, P["texte2"], True).pack()
    taille = lambda n: max(16, min(30, (440 - 2 * 46) // max(1, n) - 4))
    def stats(liste):
        st = tk.Frame(col, bg=i["bg"]); st.pack(pady=(14, 0))
        for lib, val, coul in liste: Stat(st, lib, val, coul, taille=24).pack(side="left", padx=14)
    if x["g"] == "marathon":
        etiquette(col, f"{x['e']} mot{'s' if x['e'] > 1 else ''} trouvé{'s' if x['e'] > 1 else ''}", "titre", 26).pack(pady=(10, 0))
        stats([("Score", nombre(x["s"]), P["mal_t"])] + ([("Temps", mmss(x["t"]), None)] if isinstance(x.get("t"), (int, float)) else []))
        w = x.get("w") or []
        if w:
            zone = design.Defilant(col, largeur=440, hauteur=min(380, sum(40 + 26 * len(m.get("l") or []) for m in w))); zone.pack(pady=(14, 0))
            for n, m in enumerate(w):
                b = tk.Frame(zone.interieur, bg=i["bg"], width=440); b.pack(fill="x", pady=(0, 12))
                t = tk.Frame(b, bg=i["bg"]); t.pack()
                etiquette(t, f"{n + 1}. {m['m']}", "chiffres", 15, None, True).pack(side="left")
                inf = [f"{m['e']} essai{'s' if m['e'] > 1 else ''}" if m.get("v") else "raté"] + ([mmss(m["t"])] if isinstance(m.get("t"), (int, float)) else []) + ([f"{nombre(m['s'])} pts"] if m.get("v") else [])
                etiquette(t, "  " + " · ".join(inf), "texte", 14, P["texte2"]).pack(side="left")
                grille_temps(b, m.get("l") or [], m.get("tl"), min(22, taille(len(m["m"]))), largeur=420).pack(pady=(6, 0))
        else:
            etiquette(col, f"Dernier mot : {x['m']}", "texte", 14, P["texte2"]).pack(pady=(14, 0))
            etiquette(col, "Détail non enregistré (partie jouée avant la 10.9)", "texte", 14, P["texte2"]).pack(pady=(6, 0))
    else:
        tl = tk.Frame(col, bg=i["bg"]); tl.pack(pady=(12, 0))
        for ch in x["m"]:
            t = Tuile(tl, taille(len(x["m"])), mini=True); t.config(text=ch, bg=P["bien"] if x["v"] else P["tuile"], fg=P["sur_bien"] if x["v"] else P["texte"]); t.pack(side="left", padx=2)
        etiquette(col, f"Trouvé en {x['e']} essai{'s' if x['e'] > 1 else ''} ✓" if x["v"] else "Perdu", "titre", 26).pack(pady=(10, 0))
        if x.get("l"): grille_temps(col, x["l"], x.get("tl"), taille(len(x["m"])), largeur=440).pack(pady=(14, 0))
        else: etiquette(col, "Mots tentés non enregistrés (partie jouée avant la 10.9)", "texte", 14, P["texte2"]).pack(pady=(14, 0))
        stats(([("Temps", mmss(x["t"]), None)] if isinstance(x.get("t"), (int, float)) else []) + [("Essais", str(x["e"]) if x["v"] else "–", None)]
              + ([] if x["g"] == "mdj" else [("Score", nombre(x["s"]), P["mal_t"])]))
    Bouton(col, "Fermer", o.destroy, largeur=140, hauteur=44, variante="discret").pack(pady=(18, 0))
    o.montrer(); return o
