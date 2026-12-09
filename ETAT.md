# SMOUT — état du projet

_Mis à jour à la fin de chaque tâche (voir `CLAUDE.md`, « Méthode de travail »). Historique détaillé des versions : `claude/feuille-de-route.md`._

**Dernière mise à jour : 09/12/2026**

## En ligne
- Version : **11.11** (09/12/2026) : relevé de l'état des notifications de chaque appareil (`push/<uid>/diag`, lu par « Inspecter un compte ») et réparation de l'abonnement réessayée au retour de l'appli. Pixel 9a de Victor : autorisation gardée mais abonnement perdu aux mises à jour, réparation automatique ratée (cause à lire dans le relevé). 11.10 (09/12/2026) : socle 1.9 (couleur des joueurs dessinée par le salon du socle, règle `players/<uid>/theme`) ; notifications : un abonnement mort (410, effacé par le serveur) est remplacé par un neuf au lancement. Enquête en cours : le téléphone de Victor perd son abonnement aux mises à jour (7 abonnements refusés depuis le 07/12) ; l'autorisation reste accordée (l'interrupteur se rallume sans question). 11.9 (09/12/2026) : salons du socle (`Socle.Salons`, socle 1.8 = 25c8712) : créer, rejoindre, spectateur, mot de passe, invitations et liste des salons ; SMOUT ne fournit que ses modes, réglages, la partie et les résultats ; données de la partie sous `lobbies/<code>/partie` ; `database.rules.json` généré par `outils/regles.py` (modèle du socle) ; bouton « Lancer la partie » ; 🔥 série du mot du jour dans la liste d'amis (`amis.nom`). Contrôles de règles perdus (frappe, thème, auto-piège) demandés au socle via `SOCLE_JEUX/demandes/`. 11.8 (09/12/2026) : compte branché sur le socle commun (`Socle.brancher`) : connexion, pseudo, profil et amis = ceux de la plateforme ; avancement sous `/socle/comptes/<uid>/smout` (reprise auto depuis `/smout/comptes`) ; session existante importée sans reconnexion ; panneau Amis avec « Dans un salon », Rejoindre / Inviter, invitations ; outils d'administration adaptés (`outils/avancement.py`). Tests : site ouvert avec `?test=1&fb=http://127.0.0.1:9000/`. 11.7 (09/12/2026) : socle embarqué (`socle.lock` = socle 1.6, publié en `socle/socle.js`). 11.6 (08/12/2026) : les données de SMOUT sont sous `/smout` (avant `/v7`) ; `/v7` gardé en lecture seule (archive, reprise des anciens comptes) ; copie unique /v7 → /smout faite à la publication des règles (70 enregistrements, vérifiée) ; Worker de notifications sous `/smout`. Prompt envoyé à Victor pour l'agent RÉMOMY. 11.5 (08/12/2026) : plateforme commune, étape 1 : compte public (pseudo, code ami, profil, amis, demandes) sous `/socle`, commun avec RÉMOMY ; reprise des anciens comptes depuis `/v7` (inchangé) ; « Joue à RÉMOMY » ; règles `/v7` de transition publiées ; Worker de notifications redéployé. À tester par Victor : ajouter un ami depuis RÉMOMY puis l'accepter dans SMOUT. Étapes suivantes de la migration : attendre le prompt de l'agent RÉMOMY. 11.4 (08/12/2026) : plus aucune sélection de texte au clic sur aucune page (+ batterie `selection_web.js`) ; règles pour le dépôt `socle_jeux` dans CLAUDE.md (rien tant qu'une action y est en cours ; l'agent REMOMY met en place la plateforme commune). 11.3 (08/12/2026) : classements (semaine et marathon) affichés aussitôt avec la dernière version reçue, mis à jour en arrière-plan. 11.2 (08/12/2026) : page Statistiques en liste (style Réglages), parties jouées au total, statistiques multijoueur (parties, victoires, podiums, mode préféré ; comptées à partir de la 11.2). 11.1 (08/12/2026) : multijoueur en temps réel (flux Firebase au lieu de relire le salon toutes les 0,8 s), textes sans « PC » ; à vérifier par Victor : une vraie partie à deux appareils. 11.0 (08/12/2026, release sans fichier) : le jeu est uniquement web (code PC archivé dans `archive/pc/`, tests en 11 jobs). Base Firebase partagée avec REMOMY : règles publiées en fusion (SMOUT ne gère que /lobbies, /v5, /v7). Avant : **10.13** (`SMOUT.10.13.exe`, 08/12/2026 ; temps des résumés = moment de chaque mot, mm:ss complet, jamais coupé ; test des thèmes PC sans blocage) (10.12 : 07/12/2026 ; site à jour). Icône de notification en silhouette (plus de carré blanc dans la barre d'état Android). 10.11 : plus de sélection de texte au toucher des listes ; bouton « Tester » dans Réglages > Notifications. 10.10 : notifications réparées (réabonnement automatique), confirmation d'« Abandonner », classement marathon Score/Mots/Temps. Outils d'administration (Actions) : Corriger un jour du mot du jour, Débloquer le mot du jour, Inspecter un compte (avec les notifications), Nettoyer les branches. À tester par Victor (Pixel 9a) : icône de notification après « Tester » ; rappel du mot du jour à 8 h.
- Protocole multi : salons du socle (version = `VERSION_APP`), données sous `/smout` (depuis la 11.6 ; `/v7` en lecture seule), compte public sous `/socle`

## À faire par Victor
- [x] E-mail/Mot de passe activé et règles Firebase republiées (fait par Victor le 24/11/2026).
- [x] 8.19 testée par Victor (comptes, téléphone).
- [x] Idées 9.1 à 9.3 décrites et décisions prises : voir `claude/passations/2026-11-24-plan-9.1-9.3.md`.
- [x] Règles 9.1 (spectateurs, demandes) et 9.2 (amis) republiées par Victor.
- [x] Règles 9.4 (classements) republiées par Victor (25/11/2026).
- [x] Règles 9.6 publiées à la main par Victor (25/11/2026).
- [x] Secret GitHub `FIREBASE_SA` ajouté par Victor (25/11/2026) : les règles sont publiées automatiquement ; règles 9.7 publiées et vérifiées par le workflow « Règles Firebase ».
- [x] Copine de Victor (PC) : 9.5 installée, classement du mot du jour vérifié par Victor.
- [x] Fenêtre « Version obsolète » et « Mettre à jour » vérifiées par Victor (9.7, 25/11/2026) ; classement marathon en points vérifié.
- [ ] 11.11 : après la mise à jour, attendre 5 s puis Réglages → Notifications : interrupteur allumé ou éteint ? (Claude lit ensuite le relevé avec « Inspecter un compte »)
- [ ] 11.9 : une vraie partie multijoueur à deux appareils (créer, inviter un ami, rejoindre, jouer une partie, revenir au salon, en relancer une).
- [ ] 11.8 : sur ton téléphone, vérifier que tu es toujours connecté (même pseudo, amis, séries du mot du jour) ; ajouter un ami depuis RÉMOMY et l'accepter dans SMOUT.
- [ ] Vérifier sur téléphone le défilement des classements au doigt et la ligne épinglée (9.8), et le classement du marathon (9.10).
- [ ] 9.14 : réserver son pseudo (bouton ✓), vérifier qu'un 2e appareil ne peut pas prendre le même ; vérifier le bouton « ‹ Accueil » sur PC et la touche ↵ dans plusieurs thèmes.
- [ ] Tester à plusieurs : spectateurs et demandes (9.1), amis et invitations (9.2, avec deux comptes), classements et profil sur téléphone (9.4).
- [x] Branches inutiles supprimées (24/11/2026).

## En cours
- Configuration de l'espace de travail : terminée (PR #1), Claude fusionne désormais lui-même les PR.

## Prochaines pistes (non commencées)
- Corriger `tests/README.md` (dit encore que les tests tournent sur `main`).
- Test automatique d'équivalence PC ↔ web des constantes (`REGLES_MODES`, `RUSHS`, `COULEURS_MODES`).
- Règles Firebase : empêcher l'hôte d'écrire n'importe quel score.
- README public (lien du site et des releases).

## Points ouverts
- CI : 8 jobs de tests (base PC, base web, 6 tranches de parties), environ 4 min ; objectif 10 min au plus entre validation et release.
- GitHub Pages doit rester sur la source « GitHub Actions » (incident du 24/11 : passée en « Deploy from a branch », site cassé puis rétabli).
- Zoom au double appui : bloqué et testé dans Chrome sans écran ; à confirmer sur un vrai iPhone et un vrai Android.
- Téléphone très petit (360×640) à 8 joueurs : la page de jeu dépasse encore d'environ 60 px.
- Les fils cloud poussent sur des branches `claude/...` alors que le CI ne teste que `travail-*` : à trancher.

## Notes techniques
- Tests PC : `tests/test_solo_base.py` et `tests/test_solo_72.py` affichent « RAPPEL TK EN ECHEC » (fonction, arguments, pile) si un rappel Tkinter plante. `design.py` ignore les appels Tk sans événement (parasites, vus sur le CI quand une fenêtre sous le pointeur est recréée).
