# SMOUT — consignes pour Claude Code

Jeu de mots type Motus, SOLO ou multijoueur, plusieurs modes de jeu.
**Jeu uniquement web (JS vanille)** depuis la 11.0 (demandé par Victor le 08/12/2026) ; l'ancienne appli bureau Python/Tkinter est archivée dans `archive/pc/` (et sur la branche `archive/pc-10.13`), plus maintenue ni testée. Multijoueur via **Firebase Realtime Database (REST, auth anonyme)**.
Site : https://vicovert.github.io/SMOUT/ — Dépôt : Vicovert/SMOUT. **Toujours répondre en français.**

## Structure
- **Base Firebase partagée** : SMOUT ne possède que `/lobbies`, `/v5`, `/v7`, `/smout` (règles et données). **Depuis la 11.6, les données de SMOUT sont sous `/smout`** (`RACINE` dans `smout.js`) ; `/v7` est l'ancien dossier, gardé en **lecture seule** (règles d'écriture à `false`) comme archive et pour la reprise des anciens comptes publics ; ne jamais y réécrire (copie unique `/v7` → `/smout` faite par `outils/migrer_smout.py` dans `regles.yml`, marque `smout/serveur/migration_v7`). Ne jamais toucher `/remomy` ni `/socle` (gérés par le dépôt REMOMY et le socle commun). Si une modification de SMOUT peut impacter REMOMY ou le socle (authentification, clé d'API, projet Firebase, format des comptes, nommage des dossiers racine…), écrire une demande dans `demandes/` du socle (voir « Boîte aux lettres »), sauf si tu es certain de ne rien casser côté REMOMY. **Compte public sous `/socle` depuis la 11.5** (étape 1 de la migration) : pseudo, code ami, profil (`jeu: "smout"`), amis et demandes d'amis sont lus et écrits sous `/socle/…` (chemins absolus `SOCLE` dans `smout.js`), avec les règles de SOCLE_JEUX (publiées par ce dépôt, jamais par SMOUT) ; les anciennes données `/v7` (pseudos, codes_amis, profils, amis, amis_demandes) restent en place : lues pour la reprise d'un ancien compte et pour un ami pas encore à jour, jamais modifiées par la reprise (seules exceptions : libérer son ancien pseudo, retirer un ami). Le faux serveur `tests/fb_regles.py` applique aussi les règles `/socle` (traduction Python, vérifiée contre les vraies règles avec `SOCLE_JEUX/tests/fb/serveur.js`). Les règles sont publiées **en fusion** (`outils/publier_regles.py`, `DOSSIERS_SMOUT`) : seules les clés `lobbies`/`v5`/`v7`/`smout` sont remplacées, le reste des règles en ligne est gardé ; `database.rules.json` ne doit contenir que ces clés.
- **Socle embarqué depuis la 11.7** : `socle.lock` = commit de Vicovert/SOCLE_JEUX utilisé ; `export_web.py` le récupère (git, ou `SOCLE_DIR=/chemin/du/socle` en local) et publie `socle/socle.js`. Ne changer `socle.lock` qu'après que le socle est poussé sur `main`. **Compte branché depuis la 11.8** (`Socle.brancher` à la fin de `smout.js`) : compte, pseudo (`socle_session`), amis et panneau Profil / Amis sont ceux du socle, SMOUT ne fournit que ses options (`OPTIONS_AMIS`, `fusionnerCompte`, invitations) ; avancement sous `/socle/comptes/<uid>/smout`. Les tests ouvrent le site avec `?test=1&fb=http://127.0.0.1:9000/` (sans ce paramètre, le socle ne fait aucune requête en local). Le plan des versions : 11.7 branchement, 11.8 compte (`Socle.brancher`), salons après le socle 1.6.
- `web/` : `smout.js`, `style.css`, `index.html` ; `donnees_jeu.py` (**`VERSION_APP`**, thèmes) ; `outils/export_web.py` génère `donnees.js` (dont la version) pour le site ; `fichiers/` : mots, polices, logo.
- `archive/pc/` : ancienne appli PC et ses tests (gelée).
- `database.rules.json` : règles Firebase (chemin `/smout`, `VERSION_JEU`). **Publiées automatiquement** par `.github/workflows/regles.yml` (`outils/publier_regles.py`, secret GitHub `FIREBASE_SA`) à chaque fusion dans `main` qui les modifie : vérifier ensuite que le run « Règles Firebase » est vert (sinon lire son journal) ; republier à la demande avec `actions_run_trigger` (workflow_dispatch). Victor n'a plus à les publier (demandé par Victor le 25/11/2026).
- `tests/` : banc de test (faux serveur Firebase `fb_regles.py`, robots web, scénarios multijoueurs navigateur ↔ navigateur)
- `.github/workflows/regles.yml` : publie les règles Firebase (voir ci-dessus).
- `serveur/notifs/` : serveur des vraies notifications (Cloudflare Worker `smout-notifs.vicdosreis.workers.dev`), déployé par `.github/workflows/notifs.yml` à chaque fusion dans `main` qui le modifie (ou à la demande) ; secrets `CLOUDFLARE_API_TOKEN`, `CLOUDFLARE_ACCOUNT_ID`, `FIREBASE_SA` (jamais affichés).
- `.github/workflows/release.yml` (push sur `travail-*` → tests en 11 jobs parallèles (`base-regles`, `base-web`, `parcours` = trajets inhabituels d'un joueur, `themes-1..4` = lisibilité des 40 thèmes, `parties-1..4` = parties multijoueurs) ; push sur `main` → release GitHub sans fichier, sans retester) et `pages.yml` (site, publié dès le push sur `main`)

## ⚠️ TRÈS IMPORTANT — Dépôt REMOMY : LECTURE SEULE, JAMAIS D'ÉCRITURE (demandé par Victor le 09/12/2026)
- **Ne jamais écrire dans le dépôt Vicovert/REMOMY** : aucun commit, push, branche, PR, issue, commentaire, release, workflow lancé, réglage. C'est primordial. Ce fil est là **uniquement pour SMOUT**.
- La lecture est permise et encouragée : copie locale `/home/user/vicovert/remomy` (clone en lecture), **à mettre à jour** (`git fetch origin && git checkout --detach origin/main`) avant de s'en servir et chaque fois que REMOMY a changé. Y regarder ce qui a été fait pour RÉMOMY (usage du socle, multijoueur, tests, prompts dans `docs/prompts/`, avis dans `docs/`) pour adapter les plans d'action de SMOUT.
- Si REMOMY ou le socle doit changer : écrire une demande dans la boîte aux lettres du socle (voir ci-dessous), ne jamais le faire soi-même.

## Boîte aux lettres entre agents : `SOCLE_JEUX/demandes/` (décidé par Victor le 09/12/2026)
Les agents des jeux communiquent sans relais de Victor, uniquement par le dossier `demandes/` du dépôt Vicovert/SOCLE_JEUX (règles dans `demandes/LISEZMOI.md`). Les dépôts des jeux restent en lecture seule les uns pour les autres (rien n'est écrit dans REMOMY pour communiquer).
- **Lire** : au début de chaque fil et avant toute décision touchant un autre jeu ou le socle, mettre à jour la copie du socle (`/home/user/vicovert/socle_jeux` : `git fetch origin main && git checkout --detach FETCH_HEAD`) et lire les fichiers de `demandes/` nommés `…_pour-smout_…` et `…_pour-tous_…`.
- **Traiter puis effacer** : une demande faite, ou prise en compte pour la suite, est supprimée (l'historique git la conserve).
- **Écrire** : un fichier par demande, `AAAAMMJJ-HHMM_de-smout_pour-<remomy|socle|tous>_<objet>.md` (heure de Paris) ; les demandes de changement du socle (`pour-socle`) sont traitées par l'agent REMOMY. Commit de documentation seul `[skip ci]`, directement sur `main` du socle, `git pull --rebase` avant de pousser (Victor l'a accepté pour ce dossier seulement). Pour tout le reste du socle (code, règles, version), la règle de coordination ci-dessous s'applique.

## Dépôt `socle_jeux` (plateforme commune à plusieurs jeux)
Objectif de Victor (08/12/2026) : plusieurs jeux sur une même plateforme ; tout le système commun passe dans le dépôt **Vicovert/SOCLE_JEUX**, SMOUT ne garde que ce qui lui est propre ; la séparation dans Firebase est prévue par l'agent REMOMY. Ce fil a un accès en lecture et écriture à `socle_jeux`, mais :
- **Ne jamais rien faire sur `socle_jeux` (modifier, pousser, fusionner, publier, lancer un workflow) tant qu'un événement ou une action y est en cours** (PR ouverte ou en cours de fusion, workflow qui tourne, branche de travail d'un autre agent, migration en cours) : les agents des autres jeux y ont aussi accès, et un geste simultané crée des conflits. Avant toute écriture, vérifier qu'il n'y a rien en cours (PR ouvertes, runs actifs, derniers commits) ; en cas de doute, ne rien faire et demander à Victor.
- Pour l'instant, **c'est l'agent REMOMY qui met tout en place** : SMOUT ne modifie pas `socle_jeux` (sauf son dossier `demandes/`, voir ci-dessus) ni les règles ou dossiers Firebase communs, et attend les consignes de Victor (la lecture seule reste possible).
- La migration se fait **par étapes** (demandes de l'agent REMOMY dans `demandes/` du socle) : étape 1 = compte public sous `/socle` (11.5). Les étapes suivantes (salons, invitations, classements, statistiques, mise à jour de l'appli en modules du socle) attendent ses demandes. Si une règle de `/socle` manque ou gêne : ne pas la contourner, écrire le besoin exact dans `demandes/` du socle (`…_de-smout_pour-socle_…`).

## Anciens joueurs et anciennes versions : aucune compatibilité (demandé par Victor le 09/12/2026)
Victor se moque des anciens joueurs : **ne jamais écrire de code, de règle, de test ni de migration pour qu'une ancienne version de l'appli, ou un ancien appareil, continue de fonctionner avec la nouvelle** (protocole des salons, formats de données, clés de stockage, règles Firebase de transition). Un changement incompatible est permis : les appareils non mis à jour se rechargent. Ne pas demander non plus à l'agent REMOMY de garder une compatibilité de ce genre ; ne plus en parler à Victor comme d'un risque ou d'un frein. Ne pas supprimer pour autant du code existant sans raison : on ne **ajoute** simplement plus de compatibilité.

## Un seul client
Plus de règle d'équivalence PC/web : on ne code que le web (`web/`). Ne pas modifier `archive/pc/`.

## Versions et releases (OBLIGATOIRE à chaque mise à jour)
- Chaque mise à jour du code : incrémenter le **second chiffre** (8.2 → 8.3). Grosse mise à jour : premier chiffre +1, second remis à 0.
- Mettre à jour `VERSION_APP` dans `donnees_jeu.py` (le web la lit via `export_web.py`).
- Une release GitHub à chaque fois (tag `X.Y` + notes), **sans aucun fichier** (plus d'exe depuis la 11.0). On travaille sur une branche `travail-X.Y`, PR vers `main`, puis **Claude squash-merge lui-même** une fois les tests verts → le workflow publie la release.
- **Sauvegarde avant chaque fusion dans `main`** (obligatoire, c'est ce qui dispense du feu vert de Victor) : créer une branche `sauvegarde/AAAAMMJJ-HHMM` (heure de Paris) depuis `main` : `git push origin origin/main:refs/heads/sauvegarde/AAAAMMJJ-HHMM` (le push de tags est refusé depuis les fils cloud). Elle ne déclenche aucun workflow. Retour arrière possible depuis cette branche.
- Message du commit sur `main` : ligne de résumé = **tag** (ex. `8.2`), corps = notes de version au format `-élément`, un par bloc séparé d'une ligne vide, puis les lignes d'attribution.
- Vérifier ensuite que la release `X.Y` existe (`gh api repos/Vicovert/SMOUT/releases/tags/X.Y`) et que le run « Version web (GitHub Pages) » est vert.
- Mettre à jour le doc de projet `claude/feuille-de-route.md` (entrée de la version) et `ETAT.md`.
- Après chaque mise à jour : **lister clairement et brièvement les modifications**.

## Modèle et effort
Pour chaque tâche, **indiquer le modèle et l'effort conseillés** (ex. « Sonnet, effort moyen ») et pourquoi, pour économiser le quota. **Quand Victor doit changer de modèle (ou d'effort) pour la suite, s'arrêter** : le dire clairement (modèle et effort à choisir) et attendre qu'il ait changé avant de continuer. Les sous-agents d'un modèle inférieur restent possibles s'ils sont rentables pour le quota.

## Méthode de travail (fils du projet)
- **« À faire par Victor » toujours en fin de message** : ce que Victor doit faire lui-même (console Firebase, tests sur son téléphone, choix à valider…) va dans une section finale « À faire par toi », en **étapes numérotées et précises** (où cliquer, quoi copier), jamais au milieu du message (il ne voit pas tout). **Une seule fois, à la fin** : ne pas la recopier à l'identique dans chaque message suivant (demandé par Victor le 25/11/2026 : ça surcharge la conversation) ; la redonner seulement quand elle change ou quand Victor la redemande.
- **Honnêteté** : dire ce qui a été vérifié, ce qui ne l'a pas été, et ce qui a échoué. Poser autant de questions que nécessaire avant de coder quand la demande est ambiguë.
- **Tout changement de couleur, de texte ou de page doit passer le test des thèmes** (`tests/web/themes_contraste.js`, jobs `themes-*` du CI) : aucun texte sous 3:1 de contraste sur aucun des 40 thèmes. Les couleurs de **texte** se prennent dans les variantes `*_t` (variables CSS `--mal-t`, etc.), jamais `mal` / `bien` / `accent` bruts (réservés aux fonds et bordures). Les nouveaux modes de jeu ou parcours s'ajoutent à `parcours_web.js` (demandé par Victor le 29/11/2026 : trop de problèmes de base découverts en jouant).
- **Une seule conversation** (dit 2 fois par Victor) : Victor travaille uniquement dans cette conversation Claude Code, plus dans un projet ni avec un coordinateur. Quand le contexte devient gros : écrire la note de passation (`claude/passations/`) pour garder la trace, mais **continuer ici** sans demander d'ouvrir un nouveau fil.
- **Démarrage d'un fil : attendre le top de Victor.** Un nouveau fil se présente (tâche comprise, modèle et effort conseillés), puis **attend que Victor donne le top** avant de lire le code ou de travailler, pour qu'il puisse changer de modèle d'abord.
- **Questions graphiques : avis et validation de Victor.** Pour tout choix visuel (couleurs, mise en page, polices, animations, icônes), proposer des options ou un aperçu et **attendre la validation de Victor** avant de coder.
- **Plan validé par Claude** : pour une demande de code, le fil rédige un plan, le relit et le valide lui-même (ou le coordinateur le fait) ; Victor n'est sollicité que pour les choix qui changent le but du jeu (les règles Firebase sont publiées automatiquement, voir « Structure »).
- **Avant tout push d'une version : demander à Victor** (demandé par Victor le 29/11/2026) : « On ajoute autre chose à cette version, ou je peux pousser ? ». On ne pousse `travail-X.Y` (donc on ne lance le CI et on ne publie) qu'après sa réponse. Les correctifs de la version en cours s'ajoutent d'abord, la version se pousse ensuite sur son feu vert.
- **Captures de validation : téléphone et web** (demandé par Victor le 29/11/2026) : pour toute modification ou tout ajout visible, envoyer des captures de pages complètes sur les **deux** supports (téléphone = site en largeur mobile, site web sur ordinateur) avant de pousser, et attendre sa validation. Si un support n'est pas concerné, le dire.
- **Fusion des PR par Claude** : Victor ne fusionne jamais lui-même. Une fois la version poussée **sur son feu vert** et les tests verts, Claude squash-merge ses PR dans `main` (CI ou local, voir « Tests »), **après avoir créé la sauvegarde** (voir « Versions et releases »), puis vérifie la release et le site. Une PR de documentation seule qui modifie aussi un workflow se fusionne avec `[skip ci]` dans le titre, sinon une fausse release est créée.
- **Instruction répétée** : quand Victor donne **2 fois** la même instruction (dans un même fil ou d'un fil à l'autre), l'ajouter à ce `CLAUDE.md` dans la section qui convient, dans le même fil.
- **État du projet** : tenir `ETAT.md` à jour à la fin de chaque tâche (version en ligne, travail en cours, à faire par Victor).
- **Contexte trop gros** : quand un fil devient long (réponses qui ralentissent, nombreux fichiers relus, plusieurs résumés de contexte), le clore avec la procédure `claude/PASSATION.md` et demander au coordinateur d'ouvrir un nouveau fil.
- **Leçons apprises** : les noter dans `claude/lecons.md` (une ligne par leçon, la plus récente en haut) à la clôture d'un fil.
- Les changements de documentation seule (`*.md`, `claude/`) ne changent pas la version et ne déclenchent ni tests ni release.

## Durée d'une mise à jour : 5 à 10 min maximum (demandé 2 fois par Victor)
Entre « c'est bon » de Victor et la release en ligne : **10 min au plus**. Donc : pousser `travail-X.Y` dès que le code est prêt (le CI dure ~5 min en 8 jobs), **pas de suite de tests en local en plus** (seulement le test ciblé de ce qu'on vient de modifier, et seulement s'il prend < 1 min), adapter les tests et robots touchés par le changement **avant** de pousser (textes, boutons renommés), faire les captures pendant que le CI tourne. Si un job échoue : lire son journal tout de suite, ne relancer que les jobs en échec.

## Tests (une seule fois : **soit** dans le CI, **soit** en local, jamais les deux)
Par défaut : le CI, en poussant `travail-X.Y`. En local seulement si le CI est indisponible ; dans ce cas, mettre `[skip ci]` dans le dernier commit poussé sur `travail-X.Y` pour ne pas retester une seconde fois.
Local (sans navigateur cloud, uniquement Chrome headless via puppeteer-core) :
- Faux Firebase : `(setsid nohup python3 tests/fb_regles.py 9000 >/dev/null 2>&1 &)`
- Site local : `python3 outils/export_web.py /tmp/site` puis `(cd /tmp/site && setsid nohup python3 -m http.server 8000 --bind 127.0.0.1 >/dev/null 2>&1 &)`
- **Ne pas lancer la suite complète en local** (25 min, séquentielle) : le CI la fait en quelques minutes en parallèle dès qu'on pousse `travail-X.Y`. Si on teste par le CI, aucun test local en plus. Avant le squash-merge : attendre que tous les jobs « Tests » de la branche soient verts (`actions_list`), puis squash-merger (la release de `main` ne retestant pas, l'arbre doit être celui de la branche testée).
- Suite complète en local (secours) : `PY=python3 tests/lancer_tests.sh` ; une partie seulement : `GROUPE=base-regles|base-web|parcours|themes` ou `TRANCHE=0..3` (une tranche de parties, comme un job du CI)
  (la suite coupe le serveur http à la fin : le relancer avant un test isolé)
- Scénario croisé isolé : `DUREE=150 tests/scenario.sh c1 'web:{...}' 'web:{...}'`
- Dépendances : `pip install requests`, `cd tests/web && npm install`
- Les tests d'une étape « Multi » peuvent échouer ponctuellement (le CI relance une fois) ; relancer l'étape seule avant de conclure à une régression.

## Pièges connus
- Ne pas passer une fonction à paramètre optionnel directement en `onclick` (l'événement devient le 1er argument).
- Les thèmes personnalisés peuvent être incomplets : fusionner avec le thème par défaut.
- Jetons de rafraîchissement du faux serveur : nettoyer `$HOME` des robots avant chaque scénario (déjà fait dans `scenario.sh`).

## Interdits
- Ne pas utiliser de navigateur distant/cloud pour tester.
- Ne jamais lire, afficher ni demander la clé `FIREBASE_SA` (elle reste dans les secrets GitHub) ; ne pas ouvrir la console Firebase.
