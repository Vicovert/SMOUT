# Banc de test SMOUT (web seulement depuis la 11.0)

`tests/lancer_tests.sh` lance les tests en local, sans toucher à la vraie base Firebase :

- `fb_regles.py` : faux serveur Firebase qui applique les règles v7 (`database.rules.json`) — `test_regles.py` vérifie les règles ;
- `web/robot_web.js` : joueur web (vraie page, Chrome sans écran) ; `scenario.sh` lance un robot par joueur : parties multijoueurs entre navigateurs (les 8 modes, mot de passe, plusieurs joueurs, plantage, « Rejouer ») dont `verif_scores.py` contrôle les scores selon la règle de chaque mode ;
- `web/*.js` : solo, téléphone, hors ligne, parcours, thèmes (contraste des 40 thèmes), comptes, amis, classements, notifications.

Tout tourne sur GitHub à chaque push sur `travail-*` (11 jobs en parallèle) ; `main` publie le site (`pages.yml`) et la release (tag + notes, sans fichier).
Prérequis en local : Python avec `requests`, Node.js, Chrome (`CHROME=…`), puis `cd tests/web && npm install`.
L'ancien code PC (Tkinter) et ses tests sont archivés dans `archive/pc/` (et sur la branche `archive/pc-10.13`).
