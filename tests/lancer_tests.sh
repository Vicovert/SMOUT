#!/bin/bash
# Banc de test SMOUT : règles Firebase, solo PC, solo web (PC et téléphone, hors ligne) et parties croisées PC ↔ web.
# Tout tourne en local : faux serveur Firebase qui applique les vraies règles (tests/fb_regles.py), site web local, Chrome sans écran, Tk sous Xvfb.
# Variables : PY (python avec tkinter + requests), CHROME (chemin de Chrome). Code de sortie 1 si un test échoue.
ICI=$(cd "$(dirname "$0")" && pwd); DEPOT=$(dirname "$ICI"); export PY=${PY:-python3}
SITE=/tmp/smout_site; rm -rf $SITE; $PY "$DEPOT/outils/export_web.py" $SITE >/dev/null || exit 1
pkill -f "http.server 8000" 2>/dev/null; sleep 0.3; (cd $SITE && exec $PY -m http.server 8000 --bind 127.0.0.1 >/dev/null 2>&1) & P1=$!
pkill -f "fb_regles.py 9000" 2>/dev/null; $PY "$ICI/fb_regles.py" 9000 >/tmp/fb_regles.log 2>&1 & P2=$!
trap "kill $P1 $P2 2>/dev/null" EXIT
sleep 1.5; [ -d "$ICI/web/node_modules" ] || (cd "$ICI/web" && npm install --silent >/dev/null 2>&1)
ECHECS=0
etape() { echo; echo "=== $1"; }
verifier() { if grep -qE "ÉCHEC|EXCEPTION|Traceback|: False|ok=False|sans rapport" "$1"; then echo "  >>> ÉCHEC"; ECHECS=$((ECHECS+1)); else echo "  >>> OK"; fi; }
xpy() { HOME=$(mktemp -d) xvfb-run -a -s "-screen 0 1200x860x24" $PY "$@"; }
# Découpage pour les jobs parallèles du CI (9.0 : 8 jobs courts au lieu de 4 longs) :
#   GROUPE=base-pc | base-web : les tests de base (base = les deux) ;
#   TRANCHE=0..NB_TRANCHES-1 : les parties croisées et Mot piégé, réparties à tour de rôle (chaque job dure ~3-4 min).
#   Sans GROUPE ni TRANCHE : toute la suite. GROUPE=croise-a|croise-b|piege reste possible en local.
groupe() { [ -z "$TRANCHE" ] && { [ -z "$GROUPE" ] || [ "$GROUPE" = "$1" ] || { [ "$GROUPE" = base ] && [ "${1#base-}" != "$1" ]; }; }; }
N_BLOC=0
bloc() { N_BLOC=$((N_BLOC+1)); if [ -n "$TRANCHE" ]; then [ $(( (N_BLOC - 1) % ${NB_TRANCHES:-6} )) -eq "$TRANCHE" ]; else groupe "$1"; fi; }
if groupe base-pc; then
etape "Règles Firebase v7"; $PY "$ICI/test_regles.py" 2>&1 | tee /tmp/t1.txt | tail -n 1; verifier /tmp/t1.txt
etape "Solo PC"; (xpy "$ICI/test_solo_base.py" "$DEPOT"; xpy "$ICI/test_solo_72.py" "$DEPOT") 2>&1 | tee /tmp/t2.txt | grep -E -A14 "ÉCHEC|False|conformes|Traceback|RAPPEL"; verifier /tmp/t2.txt
etape "Publication des règles en fusion (SMOUT ne touche que /lobbies, /v5, /v7)"; $PY "$ICI/test_fusion_regles.py" 2>&1 | tee /tmp/t_fusion.txt | grep -E "ÉCHEC|conformes|Traceback"; verifier /tmp/t_fusion.txt
etape "Comptes (web puis PC, compte créé sur le web relu sur PC)"; CROISE="croise$(date +%s)@test.fr"; ((cd "$ICI/web" && COMPTE_CROISE=$CROISE timeout 300 node compte_web.js); COMPTE_CROISE=$CROISE $PY "$ICI/test_compte.py" "$DEPOT") 2>&1 | tee /tmp/t_compte.txt | grep -E "ÉCHEC|conformes|EXCEPTION|Traceback"; verifier /tmp/t_compte.txt
etape "Salon et partie : donner l'hôte, pause et reprise, relais au premier arrivé (web puis PC)"; ((cd "$ICI/web" && timeout 300 node hote_web.js); xpy "$ICI/test_hote_pc.py" "$DEPOT") 2>&1 | tee /tmp/t_hote.txt | grep -E "ÉCHEC|conformes|EXCEPTION|Traceback"; verifier /tmp/t_hote.txt
etape "Classements et fiche joueur (PC)"; xpy "$ICI/test_classements_pc.py" "$DEPOT" 2>&1 | tee /tmp/t_classements_pc.txt | grep -E "ÉCHEC|conformes|Traceback"; verifier /tmp/t_classements_pc.txt
etape "Amis (PC)"; xpy "$ICI/test_amis_pc.py" "$DEPOT" 2>&1 | tee /tmp/t_amis_pc.txt | grep -E "ÉCHEC|conformes|Traceback"; verifier /tmp/t_amis_pc.txt
etape "Spectateurs et demandes pour regarder (PC)"; xpy "$ICI/test_spectateur_pc.py" "$DEPOT" 2>&1 | tee /tmp/t_spect_pc.txt | grep -E "ÉCHEC|conformes|Traceback"; verifier /tmp/t_spect_pc.txt
fi
if groupe base-web; then
for t in solo_web solo72_web hors_ligne captures_multi clavier_tel jeu_tel spectateur_web amis_web frappe_web classements_web retour_tel horloge_decalee reveil_tel reprise_web repar_mdj; do etape "Web : $t"; (cd "$ICI/web" && timeout 400 node $t.js) 2>&1 | tee /tmp/t_$t.txt | grep -E "ÉCHEC|conformes|EXCEPTION"; verifier /tmp/t_$t.txt; done
fi
if groupe parcours; then
# Parcours : les trajets inhabituels d'un joueur (2e partie dans le même salon, pause, rechargement, mot du jour avant/après connexion…) pour chaque mode et fonctionnalité
etape "Parcours solo : mot du jour (déconnecté, connecté, autre appareil), marathon"; (cd "$ICI/web" && timeout 400 node parcours_solo_web.js) 2>&1 | tee /tmp/t_pso.txt | grep -E "ÉCHEC|conformes|EXCEPTION"; verifier /tmp/t_pso.txt
etape "Notifications : abonnement perdu refait (10.10)"; (cd "$ICI/web" && timeout 120 node notifs_web.js) 2>&1 | tee /tmp/t_notifs.txt | grep -E "ÉCHEC|conformes|EXCEPTION"; verifier /tmp/t_notifs.txt
etape "Parcours multi : 4 modes"; (cd "$ICI/web" && timeout 500 node parcours_web.js CLASSIQUE BLAST PRECISION MYSTERE) 2>&1 | tee /tmp/t_pm1.txt | grep -E "ÉCHEC|conformes|EXCEPTION"; verifier /tmp/t_pm1.txt
etape "Parcours multi : 4 autres modes"; (cd "$ICI/web" && timeout 500 node parcours_web.js RUSH CHAINE COOP ELIMINATION) 2>&1 | tee /tmp/t_pm2.txt | grep -E "ÉCHEC|conformes|EXCEPTION"; verifier /tmp/t_pm2.txt
fi
if groupe themes; then
# Lisibilité des 40 thèmes : aucun texte ne doit se perdre dans son fond, sur chaque page (web puis PC) ; THEMES_PART=k/n répartit les thèmes entre jobs
# 10.13 : sans ligne « RÉSULTAT » le test s'est arrêté avant la fin (bloqué, tué par le délai) : c'est un ÉCHEC, jamais un « OK » (le 07/12 le test PC a été tué au bout de 10 min et le job est resté vert) ;
# le test PC, qui dure ~3,5 min, est relancé tout de suite une fois s'il se bloque
sans_resultat() { grep -q "RÉSULTAT" "$1" || echo "ÉCHEC : le test s'est arrêté sans résultat (bloqué ou interrompu)" >> "$1"; }
etape "Thèmes lisibles (web)"; (cd "$ICI/web" && timeout 900 node themes_contraste.js) 2>&1 | tee /tmp/t_th_web.txt | grep -E "^ÉCHEC|RÉSULTAT|EXCEPTION|Pages non mesurées"; sans_resultat /tmp/t_th_web.txt; verifier /tmp/t_th_web.txt
etape "Thèmes lisibles (PC)"
for essai in 1 2; do
  timeout 420 xvfb-run -a -s "-screen 0 1280x900x24" $PY "$ICI/test_themes_pc.py" "$DEPOT" 2>&1 | tee /tmp/t_th_pc.txt | grep -E "^ÉCHEC|RÉSULTAT|Traceback|BLOQUÉ"
  grep -q "RÉSULTAT" /tmp/t_th_pc.txt && break; [ "$essai" = 1 ] && echo "  [pas de résultat : nouvel essai du test PC]"
done; sans_resultat /tmp/t_th_pc.txt; verifier /tmp/t_th_pc.txt
fi
S="$ICI/scenario.sh"
if bloc croise-a; then
etape "Croisé : Précision, hôte PC protégé, joueur web (mauvais puis bon mot de passe)"
DUREE=220 $S c1 'pc:{"nom":"ALICE","role":"host","mode":"PRECISION","manches":2,"mdp":"chat","nb":2}' 'web:{"nom":"BOB","role":"join","hote":"ALICE","mode":"PRECISION","manches":2,"mdp":"chat","mdp_faux":"chien"}' 2>&1 | tee /tmp/t_c1.txt; $PY "$ICI/verif_scores.py" c1 | tee -a /tmp/t_c1.txt; verifier /tmp/t_c1.txt
fi
if bloc croise-a; then
etape "Croisé : Blast 3 joueurs, hôte web"
DUREE=260 PAUSE=6 $S c2 'web:{"nom":"BOB","role":"host","mode":"BLAST","manches":2,"nb":3}' 'pc:{"nom":"ALICE","role":"join","hote":"BOB","mode":"BLAST","manches":2}' 'web:{"nom":"DAVID","role":"join","hote":"BOB","mode":"BLAST","manches":2,"jeu":"perd"}' 2>&1 | tee /tmp/t_c2.txt; $PY "$ICI/verif_scores.py" c2 | tee -a /tmp/t_c2.txt; verifier /tmp/t_c2.txt
fi
if bloc croise-a; then
etape "Croisé : Rejouer dans ce salon, hôte web"
DUREE=300 $S c3 'web:{"nom":"BOB","role":"host","mode":"CLASSIQUE","manches":1,"nb":2,"parties":2}' 'pc:{"nom":"ALICE","role":"join","hote":"BOB","mode":"CLASSIQUE","manches":1,"parties":2}' 2>&1 | tee /tmp/t_c3.txt; $PY "$ICI/verif_scores.py" c3 | tee -a /tmp/t_c3.txt; verifier /tmp/t_c3.txt
fi
if bloc croise-a; then
etape "Croisé : Élimination à 3, hôte PC (le joueur web perd et devient spectateur)"
DUREE=320 PAUSE=5 $S c4 'pc:{"nom":"ALICE","role":"host","mode":"ELIMINATION","manches":3,"nb":3}' 'web:{"nom":"BOB","role":"join","hote":"ALICE","mode":"ELIMINATION","manches":3,"jeu":"perd"}' 'pc:{"nom":"CHLOE","role":"join","hote":"ALICE","mode":"ELIMINATION","manches":3}' 2>&1 | tee /tmp/t_c4.txt; $PY "$ICI/verif_scores.py" c4 | tee -a /tmp/t_c4.txt; verifier /tmp/t_c4.txt
fi
if bloc croise-a; then
etape "Croisé : Coopératif, hôte web"
DUREE=220 $S c5 'web:{"nom":"BOB","role":"host","mode":"COOP","manches":2,"nb":2}' 'pc:{"nom":"ALICE","role":"join","hote":"BOB","mode":"COOP","manches":2,"jeu":"perd"}' 2>&1 | tee /tmp/t_c5.txt; $PY "$ICI/verif_scores.py" c5 | tee -a /tmp/t_c5.txt; verifier /tmp/t_c5.txt
fi
if bloc croise-a; then
etape "Croisé : Chaîne 30 s, hôte PC"
DUREE=220 $S c6 'pc:{"nom":"ALICE","role":"host","mode":"CHAINE","manches":1,"nb":2,"jeu":"rush","timer":30}' 'web:{"nom":"BOB","role":"join","hote":"ALICE","mode":"CHAINE","manches":1,"jeu":"rush"}' 2>&1 | tee /tmp/t_c6.txt; $PY "$ICI/verif_scores.py" c6 | tee -a /tmp/t_c6.txt; verifier /tmp/t_c6.txt
fi
if bloc croise-b; then
etape "Croisé : le joueur web plante en manche 2 et reprend la partie"
DUREE=440 PAUSE=4 $S c8 'pc:{"nom":"ALICE","role":"host","mode":"CLASSIQUE","manches":3,"nb":2}' 'web:{"nom":"BOB","role":"join","hote":"ALICE","mode":"CLASSIQUE","manches":3,"planter_manche":2}' 'web:{"nom":"BOB","role":"reprise","mode":"CLASSIQUE","manches":3,"config_depuis":"/tmp/sc/c8/r2.json","attente_reprise":3}' 2>&1 | tee /tmp/t_c8.txt; $PY "$ICI/verif_scores.py" c8 | tee -a /tmp/t_c8.txt; verifier /tmp/t_c8.txt
fi
if bloc croise-b; then
etape "Croisé : Mystère 3 joueurs, hôte web (le joueur web perd)"
DUREE=300 PAUSE=6 $S c9 'web:{"nom":"BOB","role":"host","mode":"MYSTERE","manches":2,"nb":3}' 'pc:{"nom":"ALICE","role":"join","hote":"BOB","mode":"MYSTERE","manches":2}' 'web:{"nom":"DAVID","role":"join","hote":"BOB","mode":"MYSTERE","manches":2,"jeu":"perd"}' 2>&1 | tee /tmp/t_c9.txt; $PY "$ICI/verif_scores.py" c9 | tee -a /tmp/t_c9.txt; verifier /tmp/t_c9.txt
fi
if bloc croise-b; then
etape "Croisé : Mystère, hôte PC (le joueur PC perd)"
DUREE=260 $S c10 'pc:{"nom":"ALICE","role":"host","mode":"MYSTERE","manches":2,"nb":2,"jeu":"perd"}' 'web:{"nom":"BOB","role":"join","hote":"ALICE","mode":"MYSTERE","manches":2}' 2>&1 | tee /tmp/t_c10.txt; $PY "$ICI/verif_scores.py" c10 | tee -a /tmp/t_c10.txt; verifier /tmp/t_c10.txt
fi
if bloc croise-b; then
etape "Croisé : Rush 30 s, hôte PC"
DUREE=220 $S c11 'pc:{"nom":"ALICE","role":"host","mode":"RUSH","manches":1,"nb":2,"jeu":"rush","timer":30}' 'web:{"nom":"BOB","role":"join","hote":"ALICE","mode":"RUSH","manches":1,"jeu":"rush"}' 2>&1 | tee /tmp/t_c11.txt; $PY "$ICI/verif_scores.py" c11 | tee -a /tmp/t_c11.txt; verifier /tmp/t_c11.txt
fi
if bloc croise-b; then
etape "Croisé : Rush 30 s, hôte web, 2 manches"
DUREE=300 $S c12 'web:{"nom":"BOB","role":"host","mode":"RUSH","manches":2,"nb":2,"jeu":"rush","timer":30}' 'pc:{"nom":"ALICE","role":"join","hote":"BOB","mode":"RUSH","manches":2,"jeu":"rush"}' 2>&1 | tee /tmp/t_c12.txt; $PY "$ICI/verif_scores.py" c12 | tee -a /tmp/t_c12.txt; verifier /tmp/t_c12.txt
fi
if bloc croise-b; then
etape "Croisé : Précision, hôte web (le joueur PC perd)"
DUREE=240 $S c13 'web:{"nom":"BOB","role":"host","mode":"PRECISION","manches":2,"nb":2}' 'pc:{"nom":"ALICE","role":"join","hote":"BOB","mode":"PRECISION","manches":2,"jeu":"perd"}' 2>&1 | tee /tmp/t_c13.txt; $PY "$ICI/verif_scores.py" c13 | tee -a /tmp/t_c13.txt; verifier /tmp/t_c13.txt
fi
if bloc croise-b; then
etape "Croisé : l'hôte web ramène tout le monde au salon en cours de partie (joueur PC)"
DUREE=150 $S r1 'web:{"nom":"BOB","role":"host","mode":"CLASSIQUE","manches":3,"nb":2,"retour_salon":true}' 'pc:{"nom":"ALICE","role":"join","hote":"BOB","mode":"CLASSIQUE","manches":3,"attend_retour_salon":true}' 2>&1 | tee /tmp/t_r1.txt; verifier /tmp/t_r1.txt
etape "Croisé : l'hôte PC ramène tout le monde au salon en cours de partie (joueur web)"
DUREE=150 $S r2 'pc:{"nom":"ALICE","role":"host","mode":"CLASSIQUE","manches":3,"nb":2,"retour_salon_hote":true}' 'web:{"nom":"BOB","role":"join","hote":"ALICE","mode":"CLASSIQUE","manches":3,"attend_retour_salon":true}' 2>&1 | tee /tmp/t_r2.txt; verifier /tmp/t_r2.txt
fi
if bloc piege; then
etape "Mot piégé PC : choix valide et invalide, devinette réussie et ratée"
DUREE=300 $S p1 'pc:{"nom":"ALICE","role":"host","mode":"PIEGE","manches":2,"nb":2}' 'pc:{"nom":"BOB","role":"join","hote":"ALICE","mode":"PIEGE","manches":2,"choix":"invalide","jeu":"perd"}' 2>&1 | tee /tmp/t_p1.txt; $PY "$ICI/verif_scores.py" p1 | tee -a /tmp/t_p1.txt; verifier /tmp/t_p1.txt
fi
if bloc piege; then
etape "Mot piégé PC : 3 joueurs, mot au hasard après démarrage forcé, un joueur part (évaluation de secours)"
DUREE=330 PAUSE=5 $S p2 'pc:{"nom":"ALICE","role":"host","mode":"PIEGE","manches":2,"nb":3,"forcer_apres":20}' 'pc:{"nom":"BOB","role":"join","hote":"ALICE","mode":"PIEGE","manches":2,"choix":"rien"}' 'pc:{"nom":"CHLOE","role":"join","hote":"ALICE","mode":"PIEGE","manches":2,"planter_apres_choix":1}' 2>&1 | tee /tmp/t_p2.txt; $PY "$ICI/verif_scores.py" p2 | tee -a /tmp/t_p2.txt; verifier /tmp/t_p2.txt
fi
if bloc piege; then
etape "Croisé : Mot piégé, hôte PC, joueur web (choix invalide puis valide, devinette ratée)"
DUREE=300 $S q1 'pc:{"nom":"ALICE","role":"host","mode":"PIEGE","manches":2,"nb":2}' 'web:{"nom":"BOB","role":"join","hote":"ALICE","mode":"PIEGE","manches":2,"choix":"invalide","jeu":"perd"}' 2>&1 | tee /tmp/t_q1.txt; $PY "$ICI/verif_scores.py" q1 | tee -a /tmp/t_q1.txt; verifier /tmp/t_q1.txt
fi
if bloc piege; then
etape "Croisé : Mot piégé, hôte web, joueur PC (mot au hasard après démarrage forcé, devinette ratée côté PC)"
DUREE=330 $S q2 'web:{"nom":"BOB","role":"host","mode":"PIEGE","manches":2,"nb":2,"choix":"rien","forcer_apres":15}' 'pc:{"nom":"ALICE","role":"join","hote":"BOB","mode":"PIEGE","manches":2,"jeu":"perd"}' 2>&1 | tee /tmp/t_q2.txt; $PY "$ICI/verif_scores.py" q2 | tee -a /tmp/t_q2.txt; verifier /tmp/t_q2.txt
fi
if bloc piege; then
etape "Croisé : Mot piégé à 3, hôte PC, un joueur web part après son choix (évaluation de secours), mot au hasard"
DUREE=330 PAUSE=5 $S q3 'pc:{"nom":"ALICE","role":"host","mode":"PIEGE","manches":2,"nb":3,"forcer_apres":20}' 'web:{"nom":"BOB","role":"join","hote":"ALICE","mode":"PIEGE","manches":2,"choix":"rien"}' 'web:{"nom":"CHLOE","role":"join","hote":"ALICE","mode":"PIEGE","manches":2,"planter_apres_choix":1}' 2>&1 | tee /tmp/t_q3.txt; $PY "$ICI/verif_scores.py" q3 | tee -a /tmp/t_q3.txt; verifier /tmp/t_q3.txt
fi
if bloc piege; then
etape "Croisé : Mot piégé, cible cachée (hôte PC, joueur web) : rien ne révèle la cible"
DUREE=300 $S x1 'pc:{"nom":"ALICE","role":"host","mode":"PIEGE","manches":2,"nb":2,"cache":true}' 'web:{"nom":"BOB","role":"join","hote":"ALICE","mode":"PIEGE","manches":2,"cache":true,"jeu":"perd"}' 2>&1 | tee /tmp/t_x1.txt; $PY "$ICI/verif_scores.py" x1 | tee -a /tmp/t_x1.txt; verifier /tmp/t_x1.txt
etape "Croisé : Mot piégé, cible cachée (hôte web, joueur PC) : rien ne révèle la cible"
DUREE=300 $S x2 'web:{"nom":"BOB","role":"host","mode":"PIEGE","manches":2,"nb":2,"cache":true}' 'pc:{"nom":"ALICE","role":"join","hote":"BOB","mode":"PIEGE","manches":2,"cache":true,"jeu":"perd"}' 2>&1 | tee /tmp/t_x2.txt; $PY "$ICI/verif_scores.py" x2 | tee -a /tmp/t_x2.txt; verifier /tmp/t_x2.txt
etape "Mot piégé PC : le joueur plante après son choix et reprend la partie"
DUREE=400 $S p3 'pc:{"nom":"ALICE","role":"host","mode":"PIEGE","manches":2,"nb":2}' 'pc:{"nom":"BOB","role":"join","hote":"ALICE","mode":"PIEGE","manches":2,"jeu":"perd","planter_apres_choix":2}' 'pc:{"nom":"BOB","role":"reprise","mode":"PIEGE","manches":2,"jeu":"perd","home":"/tmp/hp32","apres_fichier":"/tmp/sc/p3/r2.json"}' 2>&1 | tee /tmp/t_p3.txt; $PY "$ICI/verif_scores.py" p3 | tee -a /tmp/t_p3.txt; verifier /tmp/t_p3.txt
fi
echo; if [ $ECHECS -eq 0 ]; then echo "TOUS LES TESTS SONT PASSÉS"; else echo "$ECHECS ÉTAPE(S) EN ÉCHEC"; fi
exit $([ $ECHECS -eq 0 ] && echo 0 || echo 1)
