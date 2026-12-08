"""11.6 : copie /v7 → /smout (outils/migrer_smout.py) : quoi copier, sans jamais écraser ce qui est déjà sous /smout."""
import os, sys
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "outils"))
import migrer_smout as M

res = []
def ok(n, c): res.append(bool(c)); print(("OK   " if c else "ÉCHEC"), n)

v7 = {
    "comptes": {"u1": {"maj": 1, "donnees": "a"}, "u2": {"maj": 2, "donnees": "b"}},
    "push": {"u1": {"abos": {"x": 1}}},
    "classements": {"mdj": {"u1": {"pseudo": "A"}}, "marathon": {"u2": {"score": 5}}, "hebdo": {"2026-12-07": {"u1": {"mots": 3}, "u2": {"mots": 1}}}},
    "mdj_grilles": {"2026-12-08": {"u1": {"v": True}}},
    "podiums": {"2026-11-30": {"nb": 2}},
    "serveur": {"vapid": {"pub": "k"}, "envois": {"u1": {"ami_x": 5}}},
    "lobbies": {"1234": {}}, "index": {"1234": {}}, "secrets": {"1234": "s"}, "horloge": {"u1": 1},
    "pseudos": {"A": "u1"}, "codes_amis": {"ABC234": "u1"}, "profils": {"u1": {}}, "amis": {"u1": {"u2": True}}, "amis_demandes": {"u1": {"u3": {}}},
    "invitations": {"u1": {}}, "demandes": {"1234": {}}, "pieges": {"1234": {}},
    "nouveau": {"z": 1},
}
c = dict(M.copies(v7, {}))
ok("comptes, push, classements, grilles, podiums copiés par enregistrement",
   {"comptes/u1", "comptes/u2", "push/u1", "classements/mdj/u1", "classements/marathon/u2", "classements/hebdo/2026-12-07/u1",
    "classements/hebdo/2026-12-07/u2", "mdj_grilles/2026-12-08/u1", "podiums/2026-11-30"} <= set(c))
ok("clé VAPID du serveur de notifications copiée", c.get("serveur/vapid") == {"pub": "k"})
ok("envois récents des notifications non copiés", not any(k.startswith("serveur/envois") for k in c))
ok("salons, index, secrets, pièges, demandes, invitations, horloge non copiés", not any(k.split("/")[0] in ("lobbies", "index", "secrets", "pieges", "demandes", "invitations", "horloge") for k in c))
ok("compte public (pseudos, codes, profils, amis, demandes) non copié : il est sous /socle", not any(k.split("/")[0] in ("pseudos", "codes_amis", "profils", "amis", "amis_demandes") for k in c))
ok("dossier inconnu copié en entier", c.get("nouveau") == {"z": 1})
smout = {"comptes": {"u1": {"maj": 9, "donnees": "neuf"}}, "classements": {"hebdo": {"2026-12-07": {"u2": {"mots": 4}}}}, "serveur": {"vapid": {"pub": "autre"}}}
c2 = dict(M.copies(v7, smout))
ok("déjà sous /smout (appareil à jour) : jamais écrasé", "comptes/u1" not in c2 and "classements/hebdo/2026-12-07/u2" not in c2 and "serveur/vapid" not in c2)
ok("le reste est copié quand même", "comptes/u2" in c2 and "classements/hebdo/2026-12-07/u1" in c2)
fini = {}
for k, v in M.copies(v7, {}):
    n = fini
    for x in k.split("/")[:-1]: n = n.setdefault(x, {})
    n[k.split("/")[-1]] = v
ok("relancé après la copie : plus rien à copier", M.copies(v7, fini) == [])
ok("rien sous /v7 : rien à copier", M.copies({}, {}) == [] and M.copies(None, None) == [])
print(f"{sum(res)}/{len(res)} conformes"); sys.exit(0 if all(res) else 1)
