#!/bin/bash
# Banc de test SMOUT (11.0 : web seulement) : règles Firebase, solo web (ordinateur, téléphone, hors ligne), parcours, thèmes et parties multijoueurs entre navigateurs.
# Tout tourne en local : faux serveur Firebase qui applique les vraies règles (tests/fb_regles.py), site web local, Chrome sans écran.
# Variables : PY (python), CHROME (chemin de Chrome). Code de sortie 1 si un test échoue.
ICI=$(cd "$(dirname "$0")" && pwd); DEPOT=$(dirname "$ICI"); export PY=${PY:-python3}
SITE=/tmp/smout_site; rm -rf $SITE; $PY "$DEPOT/outils/export_web.py" $SITE >/dev/null || exit 1
pkill -f "http.server 8000" 2>/dev/null; sleep 0.3; (cd $SITE && exec $PY -m http.server 8000 --bind 127.0.0.1 >/dev/null 2>&1) & P1=$!
pkill -f "fb_regles.py 9000" 2>/dev/null; $PY "$ICI/fb_regles.py" 9000 >/tmp/fb_regles.log 2>&1 & P2=$!
trap "kill $P1 $P2 2>/dev/null" EXIT
sleep 1.5; [ -d "$ICI/web/node_modules" ] || (cd "$ICI/web" && npm install --silent >/dev/null 2>&1)
ECHECS=0
etape() { echo; echo "=== $1"; }
verifier() { if grep -qE "ÉCHEC|EXCEPTION|Traceback|: False|ok=False|sans rapport" "$1"; then echo "  >>> ÉCHEC"; ECHECS=$((ECHECS+1)); else echo "  >>> OK"; fi; }
# Découpage pour les jobs parallèles du CI :
#   GROUPE=base-regles | base-web : les tests de base (base = les deux) ;
#   TRANCHE=0..NB_TRANCHES-1 : les parties croisées et Mot piégé, réparties à tour de rôle (chaque job dure ~3-4 min).
#   Sans GROUPE ni TRANCHE : toute la suite. GROUPE=croise-a|croise-b|piege reste possible en local.
groupe() { [ -z "$TRANCHE" ] && { [ -z "$GROUPE" ] || [ "$GROUPE" = "$1" ] || { [ "$GROUPE" = base ] && [ "${1#base-}" != "$1" ]; }; }; }
pages() { for t in "$@"; do etape "Web : $t"; (cd "$ICI/web" && timeout 400 node $t.js) 2>&1 | tee /tmp/t_$t.txt | grep -E "ÉCHEC|conformes|EXCEPTION"; verifier /tmp/t_$t.txt; done; }  # un test web par nom
N_BLOC=0
bloc() { N_BLOC=$((N_BLOC+1)); if [ -n "$TRANCHE" ]; then [ $(( (N_BLOC - 1) % ${NB_TRANCHES:-4} )) -eq "$TRANCHE" ]; else groupe "$1"; fi; }
if groupe base-regles; then
etape "Règles générées : modèle des salons du socle + regles/ (11.9)"; $PY "$ICI/../outils/regles.py" --verifier 2>&1 | tee /tmp/t_gen.txt | tail -n 1; verifier /tmp/t_gen.txt
etape "Règles Firebase (/smout, /v7 en lecture seule, /socle)"; $PY "$ICI/test_regles.py" 2>&1 | tee /tmp/t1.txt | tail -n 1; verifier /tmp/t1.txt
etape "Copie /v7 → /smout (11.6)"; $PY "$ICI/test_migrer_smout.py" 2>&1 | tee /tmp/t_migr.txt | grep -E "ÉCHEC|conformes|Traceback"; verifier /tmp/t_migr.txt
etape "Publication des règles en fusion (SMOUT ne touche que /lobbies, /v5, /v7, /smout)"; $PY "$ICI/test_fusion_regles.py" 2>&1 | tee /tmp/t_fusion.txt | grep -E "ÉCHEC|conformes|Traceback"; verifier /tmp/t_fusion.txt
etape "Nettoyage du classement du Marathon (11.30)"; $PY "$ICI/test_nettoyer_marathon.py" 2>&1 | tee /tmp/t_nm.txt | grep -E "ÉCHEC|conformes|Traceback"; verifier /tmp/t_nm.txt
etape "Notification de dépassement au Marathon (11.35)"; timeout 60 node "$ICI/web/depassement_serveur.js" 2>&1 | tee /tmp/t_dep.txt | grep -E "ÉCHEC|conformes|EXCEPTION"; verifier /tmp/t_dep.txt
etape "Comptes"; (cd "$ICI/web" && timeout 300 node compte_web.js) 2>&1 | tee /tmp/t_compte.txt | grep -E "ÉCHEC|conformes|EXCEPTION"; verifier /tmp/t_compte.txt
etape "Salon et partie : donner l'hôte, pause et reprise, relais au premier arrivé"; (cd "$ICI/web" && timeout 300 node hote_web.js) 2>&1 | tee /tmp/t_hote.txt | grep -E "ÉCHEC|conformes|EXCEPTION"; verifier /tmp/t_hote.txt
# 11.27 : chrono en pause, compte sur plusieurs appareils, passe de bugs, manches sur réseau lent, fichiers hors ligne, chat du salon (ici plutôt que dans base-web : ce job est le plus court)
pages chrono_pause synchro_web passe_web manches_web cache_web chat_web marathon_web marathon_compte_web solo_reprise_web
fi
if groupe base-web; then
pages flux_web solo_web solo72_web hors_ligne captures_multi clavier_tel jeu_tel spectateur_web amis_web socle_web socle_embarque frappe_web classements_web selection_web retour_tel horloge_decalee reveil_tel reprise_web repar_mdj
fi
if groupe parcours; then
# Parcours : les trajets inhabituels d'un joueur (2e partie dans le même salon, pause, rechargement, mot du jour avant/après connexion…) pour chaque mode et fonctionnalité
etape "Parcours solo : mot du jour (déconnecté, connecté, autre appareil), marathon"; (cd "$ICI/web" && timeout 400 node parcours_solo_web.js) 2>&1 | tee /tmp/t_pso.txt | grep -E "ÉCHEC|conformes|EXCEPTION"; verifier /tmp/t_pso.txt
etape "Notifications : abonnement perdu refait (10.10)"; (cd "$ICI/web" && timeout 120 node notifs_web.js) 2>&1 | tee /tmp/t_notifs.txt | grep -E "ÉCHEC|conformes|EXCEPTION"; verifier /tmp/t_notifs.txt
etape "Parcours multi : 4 modes"; (cd "$ICI/web" && timeout 500 node parcours_web.js CLASSIQUE BLAST PRECISION MYSTERE) 2>&1 | tee /tmp/t_pm1.txt | grep -E "ÉCHEC|conformes|EXCEPTION"; verifier /tmp/t_pm1.txt
etape "Parcours multi : 4 autres modes"; (cd "$ICI/web" && timeout 500 node parcours_web.js RUSH CHAINE COOP ELIMINATION) 2>&1 | tee /tmp/t_pm2.txt | grep -E "ÉCHEC|conformes|EXCEPTION"; verifier /tmp/t_pm2.txt
fi
if groupe themes; then
# Lisibilité des 40 thèmes : aucun texte ne doit se perdre dans son fond, sur chaque page ; THEMES_PART=k/n répartit les thèmes entre jobs
# sans ligne « RÉSULTAT » le test s'est arrêté avant la fin (bloqué, tué par le délai) : c'est un ÉCHEC, jamais un « OK »
sans_resultat() { grep -q "RÉSULTAT" "$1" || echo "ÉCHEC : le test s'est arrêté sans résultat (bloqué ou interrompu)" >> "$1"; }
etape "Thèmes lisibles (web)"; (cd "$ICI/web" && timeout 900 node themes_contraste.js) 2>&1 | tee /tmp/t_th_web.txt | grep -E "^ÉCHEC|RÉSULTAT|EXCEPTION|Pages non mesurées"; sans_resultat /tmp/t_th_web.txt; verifier /tmp/t_th_web.txt
fi
S="$ICI/scenario.sh"
if bloc croise-a; then
etape "Multi : Précision, hôte protégé, joueur (mauvais puis bon mot de passe)"
DUREE=220 $S c1 'web:{"nom":"ALICE","role":"host","mode":"PRECISION","manches":2,"mdp":"chat","nb":2}' 'web:{"nom":"BOB","role":"join","hote":"ALICE","mode":"PRECISION","manches":2,"mdp":"chat","mdp_faux":"chien"}' 2>&1 | tee /tmp/t_c1.txt; $PY "$ICI/verif_scores.py" c1 | tee -a /tmp/t_c1.txt; verifier /tmp/t_c1.txt
fi
if bloc croise-a; then
etape "Multi : Blast 3 joueurs, hôte"
DUREE=260 PAUSE=6 $S c2 'web:{"nom":"BOB","role":"host","mode":"BLAST","manches":2,"nb":3}' 'web:{"nom":"ALICE","role":"join","hote":"BOB","mode":"BLAST","manches":2}' 'web:{"nom":"DAVID","role":"join","hote":"BOB","mode":"BLAST","manches":2,"jeu":"perd"}' 2>&1 | tee /tmp/t_c2.txt; $PY "$ICI/verif_scores.py" c2 | tee -a /tmp/t_c2.txt; verifier /tmp/t_c2.txt
fi
if bloc croise-a; then
etape "Multi : Rejouer dans ce salon, hôte"
DUREE=300 $S c3 'web:{"nom":"BOB","role":"host","mode":"CLASSIQUE","manches":1,"nb":2,"parties":2}' 'web:{"nom":"ALICE","role":"join","hote":"BOB","mode":"CLASSIQUE","manches":1,"parties":2}' 2>&1 | tee /tmp/t_c3.txt; $PY "$ICI/verif_scores.py" c3 | tee -a /tmp/t_c3.txt; verifier /tmp/t_c3.txt
fi
if bloc croise-a; then
etape "Multi : Élimination à 3, hôte (le joueur perd et devient spectateur)"
DUREE=320 PAUSE=5 $S c4 'web:{"nom":"ALICE","role":"host","mode":"ELIMINATION","manches":3,"nb":3}' 'web:{"nom":"BOB","role":"join","hote":"ALICE","mode":"ELIMINATION","manches":3,"jeu":"perd"}' 'web:{"nom":"CHLOE","role":"join","hote":"ALICE","mode":"ELIMINATION","manches":3}' 2>&1 | tee /tmp/t_c4.txt; $PY "$ICI/verif_scores.py" c4 | tee -a /tmp/t_c4.txt; verifier /tmp/t_c4.txt
fi
if bloc croise-a; then
etape "Multi : Coopératif, hôte"
DUREE=220 $S c5 'web:{"nom":"BOB","role":"host","mode":"COOP","manches":2,"nb":2}' 'web:{"nom":"ALICE","role":"join","hote":"BOB","mode":"COOP","manches":2,"jeu":"perd"}' 2>&1 | tee /tmp/t_c5.txt; $PY "$ICI/verif_scores.py" c5 | tee -a /tmp/t_c5.txt; verifier /tmp/t_c5.txt
fi
if bloc croise-a; then
etape "Multi : Chaîne 30 s, hôte"
DUREE=220 $S c6 'web:{"nom":"ALICE","role":"host","mode":"CHAINE","manches":1,"nb":2,"jeu":"rush","timer":30}' 'web:{"nom":"BOB","role":"join","hote":"ALICE","mode":"CHAINE","manches":1,"jeu":"rush"}' 2>&1 | tee /tmp/t_c6.txt; $PY "$ICI/verif_scores.py" c6 | tee -a /tmp/t_c6.txt; verifier /tmp/t_c6.txt
fi
if bloc croise-b; then
etape "Multi : le joueur plante en manche 2 et reprend la partie"
DUREE=440 PAUSE=4 $S c8 'web:{"nom":"ALICE","role":"host","mode":"CLASSIQUE","manches":3,"nb":2}' 'web:{"nom":"BOB","role":"join","hote":"ALICE","mode":"CLASSIQUE","manches":3,"planter_manche":2}' 'web:{"nom":"BOB","role":"reprise","mode":"CLASSIQUE","manches":3,"config_depuis":"/tmp/sc/c8/r2.json","attente_reprise":3}' 2>&1 | tee /tmp/t_c8.txt; $PY "$ICI/verif_scores.py" c8 | tee -a /tmp/t_c8.txt; verifier /tmp/t_c8.txt
fi
if bloc croise-b; then
etape "Multi : Mystère 3 joueurs, hôte (le joueur perd)"
DUREE=300 PAUSE=6 $S c9 'web:{"nom":"BOB","role":"host","mode":"MYSTERE","manches":2,"nb":3}' 'web:{"nom":"ALICE","role":"join","hote":"BOB","mode":"MYSTERE","manches":2}' 'web:{"nom":"DAVID","role":"join","hote":"BOB","mode":"MYSTERE","manches":2,"jeu":"perd"}' 2>&1 | tee /tmp/t_c9.txt; $PY "$ICI/verif_scores.py" c9 | tee -a /tmp/t_c9.txt; verifier /tmp/t_c9.txt
fi
if bloc croise-b; then
etape "Multi : Rush 30 s, hôte, 2 manches"
DUREE=300 $S c12 'web:{"nom":"BOB","role":"host","mode":"RUSH","manches":2,"nb":2,"jeu":"rush","timer":30}' 'web:{"nom":"ALICE","role":"join","hote":"BOB","mode":"RUSH","manches":2,"jeu":"rush"}' 2>&1 | tee /tmp/t_c12.txt; $PY "$ICI/verif_scores.py" c12 | tee -a /tmp/t_c12.txt; verifier /tmp/t_c12.txt
fi
if bloc croise-b; then
etape "Multi : Précision, hôte (le joueur perd)"
DUREE=240 $S c13 'web:{"nom":"BOB","role":"host","mode":"PRECISION","manches":2,"nb":2}' 'web:{"nom":"ALICE","role":"join","hote":"BOB","mode":"PRECISION","manches":2,"jeu":"perd"}' 2>&1 | tee /tmp/t_c13.txt; $PY "$ICI/verif_scores.py" c13 | tee -a /tmp/t_c13.txt; verifier /tmp/t_c13.txt
fi
if bloc croise-b; then
etape "Multi : l'hôte ramène tout le monde au salon en cours de partie"
DUREE=150 $S r1 'web:{"nom":"BOB","role":"host","mode":"CLASSIQUE","manches":3,"nb":2,"retour_salon":true}' 'web:{"nom":"ALICE","role":"join","hote":"BOB","mode":"CLASSIQUE","manches":3,"attend_retour_salon":true}' 2>&1 | tee /tmp/t_r1.txt; verifier /tmp/t_r1.txt
fi
if bloc piege; then
etape "Multi : Mot piégé, hôte, joueur (choix invalide puis valide, devinette ratée)"
DUREE=300 $S q1 'web:{"nom":"ALICE","role":"host","mode":"PIEGE","manches":2,"nb":2}' 'web:{"nom":"BOB","role":"join","hote":"ALICE","mode":"PIEGE","manches":2,"choix":"invalide","jeu":"perd"}' 2>&1 | tee /tmp/t_q1.txt; $PY "$ICI/verif_scores.py" q1 | tee -a /tmp/t_q1.txt; verifier /tmp/t_q1.txt
fi
if bloc piege; then
etape "Multi : Mot piégé, hôte, joueur (mot au hasard après démarrage forcé, devinette ratée)"
DUREE=330 $S q2 'web:{"nom":"BOB","role":"host","mode":"PIEGE","manches":2,"nb":2,"choix":"rien","forcer_apres":15}' 'web:{"nom":"ALICE","role":"join","hote":"BOB","mode":"PIEGE","manches":2,"jeu":"perd"}' 2>&1 | tee /tmp/t_q2.txt; $PY "$ICI/verif_scores.py" q2 | tee -a /tmp/t_q2.txt; verifier /tmp/t_q2.txt
fi
if bloc piege; then
etape "Multi : Mot piégé à 3, hôte, un joueur part après son choix (évaluation de secours), mot au hasard"
DUREE=330 PAUSE=5 $S q3 'web:{"nom":"ALICE","role":"host","mode":"PIEGE","manches":2,"nb":3,"forcer_apres":20}' 'web:{"nom":"BOB","role":"join","hote":"ALICE","mode":"PIEGE","manches":2,"choix":"rien"}' 'web:{"nom":"CHLOE","role":"join","hote":"ALICE","mode":"PIEGE","manches":2,"planter_apres_choix":1}' 2>&1 | tee /tmp/t_q3.txt; $PY "$ICI/verif_scores.py" q3 | tee -a /tmp/t_q3.txt; verifier /tmp/t_q3.txt
fi
if bloc piege; then
etape "Multi : Mot piégé, cible cachée (hôte, joueur) : rien ne révèle la cible"
DUREE=300 $S x1 'web:{"nom":"ALICE","role":"host","mode":"PIEGE","manches":2,"nb":2,"cache":true}' 'web:{"nom":"BOB","role":"join","hote":"ALICE","mode":"PIEGE","manches":2,"cache":true,"jeu":"perd"}' 2>&1 | tee /tmp/t_x1.txt; $PY "$ICI/verif_scores.py" x1 | tee -a /tmp/t_x1.txt; verifier /tmp/t_x1.txt
fi
echo; if [ $ECHECS -eq 0 ]; then echo "TOUS LES TESTS SONT PASSÉS"; else echo "$ECHECS ÉTAPE(S) EN ÉCHEC"; fi
exit $([ $ECHECS -eq 0 ] && echo 0 || echo 1)
